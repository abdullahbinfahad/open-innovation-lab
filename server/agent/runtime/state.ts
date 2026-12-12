import { TERMINAL_RUN_STATUSES, type RunStatus } from "@shared/agent/runs";

/**
 * Run state machine (spec section 7.1).
 * queued -> running -> (awaiting_approval -> running)* -> terminal.
 * Only the runtime mutates run status. Terminal states are final.
 */

const TRANSITIONS: Record<RunStatus, RunStatus[]> = {
  queued: ["running", "cancelled", "failed"],
  running: [
    "awaiting_approval",
    "succeeded",
    "failed",
    "cancelled",
    "budget_exceeded",
    "step_limit",
    "timed_out",
  ],
  awaiting_approval: [
    "running",
    "cancelled",
    "failed",
    "budget_exceeded",
    "step_limit",
    "timed_out",
  ],
  succeeded: [],
  failed: [],
  cancelled: [],
  budget_exceeded: [],
  step_limit: [],
  timed_out: [],
};

export function canTransition(from: RunStatus, to: RunStatus): boolean {
  return TRANSITIONS[from].includes(to);
}

export function assertTransition(from: RunStatus, to: RunStatus): void {
  if (!canTransition(from, to)) {
    throw new Error(`Invalid run status transition: ${from} -> ${to}`);
  }
}

export function isTerminal(status: RunStatus): boolean {
  return TERMINAL_RUN_STATUSES.includes(status);
}

/** Map a runtime error code to its terminal run status (spec 6.3). */
export function terminalStatusForError(code: string): RunStatus {
  switch (code) {
    case "E_BUDGET":
      return "budget_exceeded";
    case "E_STEP_LIMIT":
      return "step_limit";
    case "E_TIMEOUT":
      return "timed_out";
    case "E_CANCELLED":
      return "cancelled";
    default:
      return "failed";
  }
}
