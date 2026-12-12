import { humanAskInputSchema, humanAskOutputSchema } from "@shared/agent/tools";
import type { ToolDef } from "../types";

/**
 * Clarifying question tool (spec sections 8.4 and 12.3 step 1).
 * The runtime intercepts this tool: it pauses the run with a
 * clarification approval and synthesizes the result from the human
 * answer. The run() body is a guard and is never the normal path.
 * Maximum 2 questions per run, enforced by the runtime.
 */
export const humanAskTool: ToolDef = {
  name: "human.ask",
  description:
    "Ask the human one clarifying question when the goal is ambiguous. Maximum 2 questions per run. Prefer proceeding with stated assumptions when the question is already clear.",
  inputSchema: humanAskInputSchema,
  outputSchema: humanAskOutputSchema,
  permission: "read",
  needsApproval: true,
  timeoutMs: 5_000,
  maxOutputBytes: 4 * 1024,
  costHint: "free",
  async run() {
    throw new Error(
      "human.ask is handled by the runtime approval flow, not executed directly."
    );
  },
};

export const MAX_HUMAN_ASKS_PER_RUN = 2;
