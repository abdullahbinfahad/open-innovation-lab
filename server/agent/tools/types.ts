import type { z } from "zod";
import type { Permission } from "@shared/agent/tools";
import type { AgentConfig } from "../config";
import type { AgentStore } from "../store/types";

/** Tool definition and execution context (spec section 8.1). */

export interface ToolCtx {
  runId: string;
  ownerId: string;
  ownerKind: "guest" | "user";
  store: AgentStore;
  config: AgentConfig;
  signal: AbortSignal;
  /** Fetch implementation, injectable for fixture-based tests. */
  fetchFn: typeof fetch;
  /**
   * Set by the runtime when this call is executing after a human
   * approval. output.publish checks it: no approval, no publish.
   */
  approval?: {
    approvalId: string;
    decidedBy: string;
    reviewer: boolean;
  };
  /** Counters the runtime maintains, readable by tools. */
  counters: { humanAsks: number };
}

export interface ToolDef<I = unknown, O = unknown> {
  name: string;
  description: string;
  inputSchema: z.ZodType<I>;
  outputSchema: z.ZodType<O>;
  permission: Permission;
  needsApproval: boolean | ((args: I, ctx: ToolCtx) => boolean);
  timeoutMs: number;
  maxOutputBytes: number;
  costHint?: "free" | "low" | "high";
  run(args: I, ctx: ToolCtx): Promise<O>;
}

export function toolNeedsApproval(
  tool: ToolDef,
  args: unknown,
  ctx: ToolCtx
): boolean {
  if (typeof tool.needsApproval === "function") {
    return tool.needsApproval(args, ctx);
  }
  return tool.needsApproval;
}
