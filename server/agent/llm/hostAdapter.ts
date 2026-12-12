import { invokeLLM, type Message, type Tool } from "../../_core/llm";
import {
  estimateCostUsd,
  type ChatMessage,
  type GenerateRequest,
  type GenerateResult,
  type LlmAdapter,
  type Usage,
} from "./adapter";

/**
 * Host adapter (spec section 7.5, Task T6). Wraps the repository's
 * existing server-side LLM call (OpenAI-compatible chat completions
 * through the hosted proxy). Tool calling is supported by that API
 * and verified in the T0 audit. Streaming is not exposed by
 * invokeLLM, so supportsStreaming is false; run events still stream
 * to the client over SSE, model text arrives per step.
 * Credentials stay on the server inside invokeLLM. Nothing here is
 * imported by client code.
 */

function toHostMessage(message: ChatMessage): Message {
  if (message.role === "tool") {
    return {
      role: "tool",
      content: message.content,
      name: message.name,
      tool_call_id: message.toolCallId,
    };
  }
  return { role: message.role, content: message.content };
}

function parseArgs(raw: string): unknown {
  try {
    return JSON.parse(raw) as unknown;
  } catch {
    return { __unparseableArguments: raw };
  }
}

export class HostLlmAdapter implements LlmAdapter {
  readonly name = "host";
  readonly supportsToolCalling = true;
  readonly supportsStreaming = false;

  constructor(
    private readonly invoke: typeof invokeLLM = invokeLLM,
    private readonly model?: string
  ) {}

  async generate(req: GenerateRequest): Promise<GenerateResult> {
    const tools: Tool[] | undefined = req.tools?.map(tool => ({
      type: "function",
      function: {
        name: tool.name,
        description: tool.description,
        parameters: tool.parameters,
      },
    }));
    const result = await this.invoke({
      messages: req.messages.map(toHostMessage),
      tools,
      toolChoice: tools && tools.length > 0 ? "auto" : undefined,
      maxTokens: req.maxOutputTokens,
      model: this.model,
    });
    const choice = result.choices[0];
    const content = choice?.message.content;
    const text =
      typeof content === "string"
        ? content
        : Array.isArray(content)
          ? content
              .map(part => (part.type === "text" ? part.text : ""))
              .join("")
          : "";
    const toolCalls = (choice?.message.tool_calls ?? []).map(call => ({
      id: call.id,
      name: call.function.name,
      args: parseArgs(call.function.arguments),
    }));
    const finish = choice?.finish_reason;
    return {
      text,
      toolCalls,
      usage: {
        promptTokens: result.usage?.prompt_tokens ?? 0,
        completionTokens: result.usage?.completion_tokens ?? 0,
      },
      finishReason:
        toolCalls.length > 0
          ? "tool_calls"
          : finish === "length"
            ? "length"
            : "stop",
      modelName: result.model,
    };
  }

  estimateCost(usage: Usage): number {
    return estimateCostUsd(usage);
  }
}
