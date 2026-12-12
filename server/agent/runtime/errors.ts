import type { ErrorCode } from "@shared/agent/runs";

/** Typed error taxonomy (spec section 6.3). */

export class AgentError extends Error {
  constructor(
    readonly code: ErrorCode,
    message: string
  ) {
    super(message);
    this.name = "AgentError";
  }
}

export class OutputInvalidError extends AgentError {
  constructor(readonly problems: string[]) {
    super("E_OUTPUT_INVALID", problems.join("; "));
    this.name = "OutputInvalidError";
  }
}
