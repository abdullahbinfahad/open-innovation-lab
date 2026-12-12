import type { RunEvent, StoredRunEvent } from "@shared/agent/events";
import type {
  AgentMode,
  ApprovalKind,
  ApprovalStatus,
  Limits,
  OutputReviewStatus,
  RunStatus,
  Spent,
} from "@shared/agent/runs";
import type {
  MemoryScope,
  Permission,
  ScholarRecord,
} from "@shared/agent/tools";

/**
 * Persistence boundary for the agent runtime (ADR 0002).
 * Two implementations: in-memory (tests and mock mode without a
 * database, goal G6) and Drizzle/MySQL (when DATABASE_URL is set).
 * Records mirror the tables in spec section 5.1, plus agent_events
 * for SSE replay and run state needed to resume after a restart.
 */

export interface RunRecord {
  id: string;
  ownerId: string;
  ownerKind: "guest" | "user";
  agentKey: string;
  goal: string;
  input: unknown;
  status: RunStatus;
  budget: Limits;
  spent: Spent;
  mode: AgentMode;
  promptHash: string;
  /** Serialized loop state: history, counters, pending call. */
  state: unknown;
  cancelRequested: boolean;
  errorCode: string | null;
  errorMessage: string | null;
  startedAt: Date;
  finishedAt: Date | null;
}

export interface StepRecord {
  id: string;
  runId: string;
  idx: number;
  modelName: string;
  promptTokens: number;
  completionTokens: number;
  latencyMs: number;
  assistantText: string;
  finishReason: string;
  createdAt: Date;
}

export interface ToolCallRecord {
  id: string;
  runId: string;
  stepId: string | null;
  toolName: string;
  args: unknown;
  result: unknown;
  resultTruncated: boolean;
  permission: Permission;
  approvalId: string | null;
  status: "requested" | "succeeded" | "failed" | "rejected" | "blocked";
  durationMs: number;
  errorCode: string | null;
  createdAt: Date;
}

export interface ApprovalRecord {
  id: string;
  runId: string;
  toolCallId: string | null;
  kind: ApprovalKind;
  payload: unknown;
  status: ApprovalStatus;
  decidedBy: string | null;
  decidedAt: Date | null;
  note: string | null;
  createdAt: Date;
  expiresAt: Date | null;
}

export interface MemoryRecord {
  id: string;
  ownerId: string;
  scope: MemoryScope;
  key: string;
  content: string;
  sourceRunId: string | null;
  createdAt: Date;
  expiresAt: Date | null;
}

export interface SourceRecord {
  id: string;
  runId: string;
  sourceType: string;
  externalId: string | null;
  url: string | null;
  title: string;
  authors: string[];
  year: number | null;
  venue: string | null;
  doi: string | null;
  abstract: string | null;
  raw: ScholarRecord;
  retrievedAt: Date;
}

export interface OutputRecord {
  id: string;
  runId: string;
  kind: string;
  content: unknown;
  reviewStatus: OutputReviewStatus;
  reviewedBy: string | null;
  reviewedAt: Date | null;
  disclosureText: string;
  createdAt: Date;
}

export interface EvalRunRecord {
  id: string;
  agentKey: string;
  gitSha: string;
  adapterMode: AgentMode;
  startedAt: Date;
  summary: unknown;
}

export interface EvalCaseResultRecord {
  id: string;
  evalRunId: string;
  caseKey: string;
  scores: unknown;
  passed: boolean;
  notes: string;
  grader: string;
}

export interface AgentStore {
  readonly kind: "memory" | "drizzle";

  createRun(run: RunRecord): Promise<void>;
  getRun(runId: string): Promise<RunRecord | undefined>;
  updateRun(runId: string, patch: Partial<RunRecord>): Promise<void>;
  listRunsByOwner(ownerId: string, limit: number): Promise<RunRecord[]>;
  countRunsSince(ownerId: string, since: Date): Promise<number>;
  countActiveRuns(ownerId: string): Promise<number>;
  sumSpentCostSince(since: Date): Promise<number>;
  deleteRunsByOwner(ownerId: string): Promise<number>;

  addStep(step: StepRecord): Promise<void>;
  listSteps(runId: string): Promise<StepRecord[]>;

  addToolCall(call: ToolCallRecord): Promise<void>;
  updateToolCall(id: string, patch: Partial<ToolCallRecord>): Promise<void>;
  listToolCalls(runId: string): Promise<ToolCallRecord[]>;

  createApproval(approval: ApprovalRecord): Promise<void>;
  getApproval(id: string): Promise<ApprovalRecord | undefined>;
  updateApproval(id: string, patch: Partial<ApprovalRecord>): Promise<void>;
  listApprovals(runId: string): Promise<ApprovalRecord[]>;

  addMemory(memory: MemoryRecord): Promise<void>;
  searchMemories(
    ownerId: string,
    scope: MemoryScope,
    query: string,
    limit: number
  ): Promise<MemoryRecord[]>;

  addSource(source: SourceRecord): Promise<void>;
  getSource(id: string): Promise<SourceRecord | undefined>;
  listSources(runId: string): Promise<SourceRecord[]>;

  addOutput(output: OutputRecord): Promise<void>;
  getOutput(id: string): Promise<OutputRecord | undefined>;
  updateOutput(id: string, patch: Partial<OutputRecord>): Promise<void>;
  listOutputs(runId: string): Promise<OutputRecord[]>;

  appendEvent(runId: string, event: RunEvent): Promise<StoredRunEvent>;
  listEvents(runId: string, afterSeq: number): Promise<StoredRunEvent[]>;

  createEvalRun(record: EvalRunRecord): Promise<void>;
  updateEvalRun(id: string, patch: Partial<EvalRunRecord>): Promise<void>;
  getEvalRun(id: string): Promise<EvalRunRecord | undefined>;
  addEvalCaseResult(record: EvalCaseResultRecord): Promise<void>;
  listEvalCaseResults(evalRunId: string): Promise<EvalCaseResultRecord[]>;
}
