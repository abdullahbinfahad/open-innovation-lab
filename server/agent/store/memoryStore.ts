import type { RunEvent, StoredRunEvent } from "@shared/agent/events";
import type {
  AgentStore,
  ApprovalRecord,
  EvalCaseResultRecord,
  EvalRunRecord,
  MemoryRecord,
  OutputRecord,
  RunRecord,
  SourceRecord,
  StepRecord,
  ToolCallRecord,
} from "./types";

const ACTIVE = new Set(["queued", "running", "awaiting_approval"]);

/**
 * In-memory store. Used by tests and by mock mode when DATABASE_URL is
 * not set, so a new contributor can run the agent with no secrets and
 * no database (goal G6). Data does not survive a server restart in
 * this mode; that limitation is documented in the README.
 */
export class MemoryAgentStore implements AgentStore {
  readonly kind = "memory" as const;
  private runs = new Map<string, RunRecord>();
  private steps: StepRecord[] = [];
  private toolCalls: ToolCallRecord[] = [];
  private approvals = new Map<string, ApprovalRecord>();
  private memories: MemoryRecord[] = [];
  private sources = new Map<string, SourceRecord>();
  private outputs = new Map<string, OutputRecord>();
  private events = new Map<string, StoredRunEvent[]>();
  private evalRuns = new Map<string, EvalRunRecord>();
  private evalResults: EvalCaseResultRecord[] = [];

  async createRun(run: RunRecord): Promise<void> {
    this.runs.set(run.id, structuredClone(run));
  }
  async getRun(runId: string): Promise<RunRecord | undefined> {
    const run = this.runs.get(runId);
    return run ? structuredClone(run) : undefined;
  }
  async updateRun(runId: string, patch: Partial<RunRecord>): Promise<void> {
    const run = this.runs.get(runId);
    if (run) Object.assign(run, structuredClone(patch));
  }
  async listRunsByOwner(ownerId: string, limit: number): Promise<RunRecord[]> {
    return Array.from(this.runs.values())
      .filter(run => run.ownerId === ownerId)
      .sort((a, b) => b.startedAt.getTime() - a.startedAt.getTime())
      .slice(0, limit)
      .map(run => structuredClone(run));
  }
  async countRunsSince(ownerId: string, since: Date): Promise<number> {
    return Array.from(this.runs.values()).filter(
      run => run.ownerId === ownerId && run.startedAt >= since
    ).length;
  }
  async countActiveRuns(ownerId: string): Promise<number> {
    return Array.from(this.runs.values()).filter(
      run => run.ownerId === ownerId && ACTIVE.has(run.status)
    ).length;
  }
  async sumSpentCostSince(since: Date): Promise<number> {
    return Array.from(this.runs.values())
      .filter(run => run.startedAt >= since)
      .reduce((sum, run) => sum + run.spent.costUsd, 0);
  }
  async deleteRunsByOwner(ownerId: string): Promise<number> {
    const ids = Array.from(this.runs.values())
      .filter(run => run.ownerId === ownerId)
      .map(run => run.id);
    for (const id of ids) {
      this.runs.delete(id);
      this.events.delete(id);
    }
    this.steps = this.steps.filter(step => !ids.includes(step.runId));
    this.toolCalls = this.toolCalls.filter(call => !ids.includes(call.runId));
    for (const [id, approval] of Array.from(this.approvals)) {
      if (ids.includes(approval.runId)) this.approvals.delete(id);
    }
    for (const [id, source] of Array.from(this.sources)) {
      if (ids.includes(source.runId)) this.sources.delete(id);
    }
    for (const [id, output] of Array.from(this.outputs)) {
      if (ids.includes(output.runId)) this.outputs.delete(id);
    }
    return ids.length;
  }

  async addStep(step: StepRecord): Promise<void> {
    this.steps.push(structuredClone(step));
  }
  async listSteps(runId: string): Promise<StepRecord[]> {
    return this.steps
      .filter(step => step.runId === runId)
      .sort((a, b) => a.idx - b.idx)
      .map(step => structuredClone(step));
  }

  async addToolCall(call: ToolCallRecord): Promise<void> {
    this.toolCalls.push(structuredClone(call));
  }
  async updateToolCall(
    id: string,
    patch: Partial<ToolCallRecord>
  ): Promise<void> {
    const call = this.toolCalls.find(item => item.id === id);
    if (call) Object.assign(call, structuredClone(patch));
  }
  async listToolCalls(runId: string): Promise<ToolCallRecord[]> {
    return this.toolCalls
      .filter(call => call.runId === runId)
      .map(call => structuredClone(call));
  }

  async createApproval(approval: ApprovalRecord): Promise<void> {
    this.approvals.set(approval.id, structuredClone(approval));
  }
  async getApproval(id: string): Promise<ApprovalRecord | undefined> {
    const approval = this.approvals.get(id);
    return approval ? structuredClone(approval) : undefined;
  }
  async updateApproval(
    id: string,
    patch: Partial<ApprovalRecord>
  ): Promise<void> {
    const approval = this.approvals.get(id);
    if (approval) Object.assign(approval, structuredClone(patch));
  }
  async listApprovals(runId: string): Promise<ApprovalRecord[]> {
    return Array.from(this.approvals.values())
      .filter(approval => approval.runId === runId)
      .sort((a, b) => a.createdAt.getTime() - b.createdAt.getTime())
      .map(approval => structuredClone(approval));
  }

  async addMemory(memory: MemoryRecord): Promise<void> {
    this.memories.push(structuredClone(memory));
  }
  async searchMemories(
    ownerId: string,
    scope: MemoryRecord["scope"],
    query: string,
    limit: number
  ): Promise<MemoryRecord[]> {
    const terms = query.toLowerCase().split(/\s+/).filter(Boolean);
    return this.memories
      .filter(memory => memory.ownerId === ownerId && memory.scope === scope)
      .filter(memory => !memory.expiresAt || memory.expiresAt > new Date())
      .map(memory => {
        const haystack = `${memory.key} ${memory.content}`.toLowerCase();
        const score = terms.filter(term => haystack.includes(term)).length;
        return { memory, score };
      })
      .filter(item => item.score > 0)
      .sort((a, b) => b.score - a.score)
      .slice(0, limit)
      .map(item => structuredClone(item.memory));
  }

  async addSource(source: SourceRecord): Promise<void> {
    if (!this.sources.has(source.id)) {
      this.sources.set(source.id, structuredClone(source));
    }
  }
  async getSource(id: string): Promise<SourceRecord | undefined> {
    const source = this.sources.get(id);
    return source ? structuredClone(source) : undefined;
  }
  async listSources(runId: string): Promise<SourceRecord[]> {
    return Array.from(this.sources.values())
      .filter(source => source.runId === runId)
      .map(source => structuredClone(source));
  }

  async addOutput(output: OutputRecord): Promise<void> {
    this.outputs.set(output.id, structuredClone(output));
  }
  async getOutput(id: string): Promise<OutputRecord | undefined> {
    const output = this.outputs.get(id);
    return output ? structuredClone(output) : undefined;
  }
  async updateOutput(id: string, patch: Partial<OutputRecord>): Promise<void> {
    const output = this.outputs.get(id);
    if (output) Object.assign(output, structuredClone(patch));
  }
  async listOutputs(runId: string): Promise<OutputRecord[]> {
    return Array.from(this.outputs.values())
      .filter(output => output.runId === runId)
      .map(output => structuredClone(output));
  }

  async appendEvent(runId: string, event: RunEvent): Promise<StoredRunEvent> {
    const list = this.events.get(runId) ?? [];
    const stored: StoredRunEvent = {
      seq: list.length + 1,
      event: structuredClone(event),
      at: new Date().toISOString(),
    };
    list.push(stored);
    this.events.set(runId, list);
    return structuredClone(stored);
  }
  async listEvents(runId: string, afterSeq: number): Promise<StoredRunEvent[]> {
    return (this.events.get(runId) ?? [])
      .filter(item => item.seq > afterSeq)
      .map(item => structuredClone(item));
  }

  async createEvalRun(record: EvalRunRecord): Promise<void> {
    this.evalRuns.set(record.id, structuredClone(record));
  }
  async updateEvalRun(
    id: string,
    patch: Partial<EvalRunRecord>
  ): Promise<void> {
    const record = this.evalRuns.get(id);
    if (record) Object.assign(record, structuredClone(patch));
  }
  async getEvalRun(id: string): Promise<EvalRunRecord | undefined> {
    const record = this.evalRuns.get(id);
    return record ? structuredClone(record) : undefined;
  }
  async addEvalCaseResult(record: EvalCaseResultRecord): Promise<void> {
    this.evalResults.push(structuredClone(record));
  }
  async listEvalCaseResults(
    evalRunId: string
  ): Promise<EvalCaseResultRecord[]> {
    return this.evalResults
      .filter(item => item.evalRunId === evalRunId)
      .map(item => structuredClone(item));
  }
}
