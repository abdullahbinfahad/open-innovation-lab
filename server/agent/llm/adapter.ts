/**
 * Provider-agnostic LLM adapter contract (spec section 7.5).
 * No provider SDK types leak outside server/agent/llm/.
 */

export interface ChatMessage {
  role: "system" | "user" | "assistant" | "tool";
  content: string;
  /** Tool name, for tool result messages. */
  name?: string;
  toolCallId?: string;
  /** Tool calls made by an assistant message, when replaying history. */
  toolCalls?: Array<{ id: string; name: string; args: unknown }>;
}

export interface ToolSchema {
  name: string;
  description: string;
  /** JSON Schema for the tool input. */
  parameters: Record<string, unknown>;
}

export interface GenerateRequest {
  messages: ChatMessage[];
  tools?: ToolSchema[];
  temperature?: number;
  maxOutputTokens?: number;
  signal?: AbortSignal;
}

export interface Usage {
  promptTokens: number;
  completionTokens: number;
}

export interface GenerateResult {
  text: string;
  toolCalls: Array<{ id: string; name: string; args: unknown }>;
  usage: Usage;
  finishReason: "stop" | "tool_calls" | "length" | "error";
  modelName: string;
}

export interface GenerateChunk {
  text: string;
  done: boolean;
}

export interface LlmAdapter {
  name: string;
  supportsToolCalling: boolean;
  supportsStreaming: boolean;
  generate(req: GenerateRequest): Promise<GenerateResult>;
  stream?(req: GenerateRequest): AsyncIterable<GenerateChunk>;
  /** Estimated USD cost from a configured price table. */
  estimateCost(usage: Usage): number;
}

/**
 * Provisional price table. Source: placeholder rates in the range of
 * small hosted models, recorded 2026-12-12. These numbers are
 * estimates for budget enforcement only. The owner replaces them with
 * the real provider prices before enabling live mode publicly
 * (Task T13).
 */
export const PRICE_TABLE = {
  recordedAt: "2026-12-12",
  source: "provisional placeholder, owner to confirm",
  promptUsdPerMillionTokens: 0.5,
  completionUsdPerMillionTokens: 1.5,
} as const;

export function estimateCostUsd(usage: Usage): number {
  return (
    (usage.promptTokens / 1_000_000) * PRICE_TABLE.promptUsdPerMillionTokens +
    (usage.completionTokens / 1_000_000) *
      PRICE_TABLE.completionUsdPerMillionTokens
  );
}
