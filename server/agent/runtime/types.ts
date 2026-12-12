import type { z } from "zod";
import type { RunEvent } from "@shared/agent/events";
import type { AgentMode, Limits, RunStatus } from "@shared/agent/runs";
import type { AgentConfig } from "../config";
import type { ChatMessage, LlmAdapter } from "../llm/adapter";
import type { AgentStore } from "../store/types";
import type { ToolRegistry } from "../tools/registry";

/** Agent definition and runtime context (spec section 7.2). */

export interface AgentDef {
  key: string;
  name: string;
  description: string;
  status: "Planned" | "In progress";
  systemPrompt: string;
  promptVersion: string;
  allowedTools: readonly string[];
  temperature: number;
  maxParallelTools: number;
  inputSchema: z.ZodType<unknown>;
  goalFromInput: (input: never) => string;
  /**
   * Validate the final model text. Return an outputId when a draft
   * was saved. Throw OutputInvalidError to trigger one repair turn.
   */
  validateFinalOutput?: (
    text: string,
    helpers: {
      store: AgentStore;
      runId: string;
      savedOutputId?: string;
    }
  ) => Promise<{ outputId?: string }>;
}

export interface RunOwner {
  ownerId: string;
  ownerKind: "guest" | "user";
  /** Reviewer role: signed-in owner/admin identity (ADR 0001). */
  reviewer: boolean;
}

export interface RunCtx {
  store: AgentStore;
  config: AgentConfig;
  llm: LlmAdapter;
  registry: ToolRegistry;
  owner: RunOwner;
  mode: AgentMode;
  fetchFn: typeof fetch;
  signal: AbortSignal;
  emit: (event: RunEvent) => Promise<void>;
  isCancelled: (runId: string) => Promise<boolean>;
  sleep: (ms: number) => Promise<void>;
  limitsOverride?: Partial<Limits>;
}

export interface PendingCall {
  callId: string;
  toolName: string;
  args: unknown;
  approvalId: string;
  kind: "tool" | "clarification" | "publish";
  stepId: string | null;
}

export interface LoopState {
  history: ChatMessage[];
  stepIdx: number;
  queue: Array<{ id: string; name: string; args: unknown; stepId: string }>;
  pending: PendingCall | null;
  counters: {
    humanAsks: number;
    argErrors: number;
    unknownTools: number;
    identicalCalls: Record<string, number>;
    toolFailures: Record<string, number>;
  };
  savedOutputId?: string;
  repairAttempted: boolean;
  startedAtMs: number;
}

export interface RunResult {
  runId: string;
  status: RunStatus;
  outputId?: string;
  approvalId?: string;
  errorCode?: string;
  errorMessage?: string;
}
