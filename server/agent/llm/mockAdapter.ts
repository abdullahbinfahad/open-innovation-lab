import {
  estimateCostUsd,
  type GenerateRequest,
  type GenerateResult,
  type LlmAdapter,
  type Usage,
} from "./adapter";

/**
 * Deterministic mock adapter (spec sections 7.5 and 16.3).
 * Replays scripted turns so every runtime behavior (tool errors,
 * approvals, budget exhaustion, injection) is testable offline with
 * no network and no secrets. A script is either a fixed list of
 * turns or a function of the request, which lets scenarios react to
 * tool results (for example generated source ids).
 */

export interface MockTurn {
  text?: string;
  toolCalls?: Array<{ id?: string; name: string; args: unknown }>;
  usage?: Usage;
  finishReason?: GenerateResult["finishReason"];
  /** Throw this error instead of returning a turn (failure tests). */
  throwError?: string;
}

export type MockScript =
  | MockTurn[]
  | ((req: GenerateRequest, turnIndex: number) => MockTurn);

export class MockLlmAdapter implements LlmAdapter {
  readonly name = "mock";
  readonly supportsToolCalling = true;
  readonly supportsStreaming = false;
  private turnIndex = 0;
  readonly requests: GenerateRequest[] = [];

  constructor(private readonly script: MockScript) {}

  async generate(req: GenerateRequest): Promise<GenerateResult> {
    this.requests.push(req);
    const index = this.turnIndex;
    this.turnIndex += 1;
    const turn =
      typeof this.script === "function"
        ? this.script(req, index)
        : this.script[index];
    if (!turn) {
      return {
        text: "Mock script exhausted. Finishing without further action.",
        toolCalls: [],
        usage: { promptTokens: 10, completionTokens: 10 },
        finishReason: "stop",
        modelName: "mock-model",
      };
    }
    if (turn.throwError) {
      throw new Error(turn.throwError);
    }
    const toolCalls = (turn.toolCalls ?? []).map((call, callIndex) => ({
      id: call.id ?? `mock-call-${index}-${callIndex}`,
      name: call.name,
      args: call.args,
    }));
    return {
      text: turn.text ?? "",
      toolCalls,
      usage: turn.usage ?? { promptTokens: 100, completionTokens: 50 },
      finishReason:
        turn.finishReason ?? (toolCalls.length > 0 ? "tool_calls" : "stop"),
      modelName: "mock-model",
    };
  }

  estimateCost(usage: Usage): number {
    return estimateCostUsd(usage);
  }
}
