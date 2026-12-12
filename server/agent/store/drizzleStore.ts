import { and, asc, desc, eq, gt, gte, inArray } from "drizzle-orm";
import type { MySql2Database } from "drizzle-orm/mysql2";
import {
  agentApprovals,
  agentEvents,
  agentMemories,
  agentOutputs,
  agentRuns,
  agentSources,
  agentSteps,
  agentToolCalls,
  evalCaseResults,
  evalRuns,
} from "../../../drizzle/schema";
import type { RunEvent, StoredRunEvent } from "@shared/agent/events";
import type { Limits, Spent } from "@shared/agent/runs";
import type { ScholarRecord } from "@shared/agent/tools";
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

/**
 * Drizzle/MySQL store, used when DATABASE_URL is set. The migration
 * is drizzle/0002_agent_runtime.sql. This path is type-checked and
 * unit-tested for record mapping, but CI has no MySQL service, so
 * live database behavior is recorded as unverified in
 * docs/AGENT_VALIDATION.md until the owner runs it.
 */

type Db = MySql2Database<Record<string, never>>;

function runToRow(run: RunRecord) {
  return {
    id: run.id,
    ownerId: run.ownerId,
    ownerKind: run.ownerKind,
    agentKey: run.agentKey,
    goal: run.goal,
    inputJson: run.input,
    status: run.status,
    budgetJson: run.budget,
    spentJson: run.spent,
    mode: run.mode,
    promptHash: run.promptHash,
    stateJson: run.state,
    cancelRequested: run.cancelRequested,
    errorCode: run.errorCode,
    errorMessage: run.errorMessage,
    startedAt: run.startedAt,
    finishedAt: run.finishedAt,
  };
}

function rowToRun(row: typeof agentRuns.$inferSelect): RunRecord {
  return {
    id: row.id,
    ownerId: row.ownerId,
    ownerKind: row.ownerKind,
    agentKey: row.agentKey,
    goal: row.goal,
    input: row.inputJson,
    status: row.status,
    budget: row.budgetJson as Limits,
    spent: row.spentJson as Spent,
    mode: row.mode,
    promptHash: row.promptHash,
    state: row.stateJson,
    cancelRequested: row.cancelRequested,
    errorCode: row.errorCode,
    errorMessage: row.errorMessage,
    startedAt: row.startedAt,
    finishedAt: row.finishedAt,
  };
}

export class DrizzleAgentStore implements AgentStore {
  readonly kind = "drizzle" as const;
  constructor(private readonly db: Db) {}

  async createRun(run: RunRecord): Promise<void> {
    await this.db.insert(agentRuns).values(runToRow(run));
  }
  async getRun(runId: string): Promise<RunRecord | undefined> {
    const rows = await this.db
      .select()
      .from(agentRuns)
      .where(eq(agentRuns.id, runId))
      .limit(1);
    return rows[0] ? rowToRun(rows[0]) : undefined;
  }
  async updateRun(runId: string, patch: Partial<RunRecord>): Promise<void> {
    const current = await this.getRun(runId);
    if (!current) return;
    const merged = { ...current, ...patch };
    await this.db
      .update(agentRuns)
      .set(runToRow(merged))
      .where(eq(agentRuns.id, runId));
  }
  async listRunsByOwner(ownerId: string, limit: number): Promise<RunRecord[]> {
    const rows = await this.db
      .select()
      .from(agentRuns)
      .where(eq(agentRuns.ownerId, ownerId))
      .orderBy(desc(agentRuns.startedAt))
      .limit(limit);
    return rows.map(rowToRun);
  }
  async countRunsSince(ownerId: string, since: Date): Promise<number> {
    const rows = await this.db
      .select({ id: agentRuns.id })
      .from(agentRuns)
      .where(
        and(eq(agentRuns.ownerId, ownerId), gte(agentRuns.startedAt, since))
      );
    return rows.length;
  }
  async countActiveRuns(ownerId: string): Promise<number> {
    const rows = await this.db
      .select({ id: agentRuns.id })
      .from(agentRuns)
      .where(
        and(
          eq(agentRuns.ownerId, ownerId),
          inArray(agentRuns.status, ["queued", "running", "awaiting_approval"])
        )
      );
    return rows.length;
  }
  async sumSpentCostSince(since: Date): Promise<number> {
    const rows = await this.db
      .select({ spentJson: agentRuns.spentJson })
      .from(agentRuns)
      .where(gte(agentRuns.startedAt, since));
    return rows.reduce(
      (sum, row) => sum + ((row.spentJson as Spent)?.costUsd ?? 0),
      0
    );
  }
  async deleteRunsByOwner(ownerId: string): Promise<number> {
    const runs = await this.listRunsByOwner(ownerId, 10000);
    for (const run of runs) {
      await this.db.delete(agentSteps).where(eq(agentSteps.runId, run.id));
      await this.db
        .delete(agentToolCalls)
        .where(eq(agentToolCalls.runId, run.id));
      await this.db
        .delete(agentApprovals)
        .where(eq(agentApprovals.runId, run.id));
      await this.db.delete(agentSources).where(eq(agentSources.runId, run.id));
      await this.db.delete(agentOutputs).where(eq(agentOutputs.runId, run.id));
      await this.db.delete(agentEvents).where(eq(agentEvents.runId, run.id));
      await this.db.delete(agentRuns).where(eq(agentRuns.id, run.id));
    }
    return runs.length;
  }

  async addStep(step: StepRecord): Promise<void> {
    await this.db.insert(agentSteps).values(step);
  }
  async listSteps(runId: string): Promise<StepRecord[]> {
    return this.db
      .select()
      .from(agentSteps)
      .where(eq(agentSteps.runId, runId))
      .orderBy(asc(agentSteps.idx));
  }

  async addToolCall(call: ToolCallRecord): Promise<void> {
    await this.db.insert(agentToolCalls).values({
      id: call.id,
      runId: call.runId,
      stepId: call.stepId,
      toolName: call.toolName,
      argsJson: call.args,
      resultJson: call.result,
      resultTruncated: call.resultTruncated,
      permission: call.permission,
      approvalId: call.approvalId,
      status: call.status,
      durationMs: call.durationMs,
      errorCode: call.errorCode,
      createdAt: call.createdAt,
    });
  }
  async updateToolCall(
    id: string,
    patch: Partial<ToolCallRecord>
  ): Promise<void> {
    await this.db
      .update(agentToolCalls)
      .set({
        status: patch.status,
        resultJson: patch.result,
        errorCode: patch.errorCode,
        durationMs: patch.durationMs,
      })
      .where(eq(agentToolCalls.id, id));
  }
  async listToolCalls(runId: string): Promise<ToolCallRecord[]> {
    const rows = await this.db
      .select()
      .from(agentToolCalls)
      .where(eq(agentToolCalls.runId, runId))
      .orderBy(asc(agentToolCalls.createdAt));
    return rows.map(row => ({
      id: row.id,
      runId: row.runId,
      stepId: row.stepId,
      toolName: row.toolName,
      args: row.argsJson,
      result: row.resultJson,
      resultTruncated: row.resultTruncated,
      permission: row.permission,
      approvalId: row.approvalId,
      status: row.status as ToolCallRecord["status"],
      durationMs: row.durationMs,
      errorCode: row.errorCode,
      createdAt: row.createdAt,
    }));
  }

  async createApproval(approval: ApprovalRecord): Promise<void> {
    await this.db.insert(agentApprovals).values({
      id: approval.id,
      runId: approval.runId,
      toolCallId: approval.toolCallId,
      kind: approval.kind,
      payloadJson: approval.payload,
      status: approval.status,
      decidedBy: approval.decidedBy,
      decidedAt: approval.decidedAt,
      note: approval.note,
      createdAt: approval.createdAt,
      expiresAt: approval.expiresAt,
    });
  }
  async getApproval(id: string): Promise<ApprovalRecord | undefined> {
    const rows = await this.db
      .select()
      .from(agentApprovals)
      .where(eq(agentApprovals.id, id))
      .limit(1);
    const row = rows[0];
    if (!row) return undefined;
    return { ...row, payload: row.payloadJson };
  }
  async updateApproval(
    id: string,
    patch: Partial<ApprovalRecord>
  ): Promise<void> {
    await this.db
      .update(agentApprovals)
      .set({
        status: patch.status,
        decidedBy: patch.decidedBy,
        decidedAt: patch.decidedAt,
        note: patch.note,
      })
      .where(eq(agentApprovals.id, id));
  }
  async listApprovals(runId: string): Promise<ApprovalRecord[]> {
    const rows = await this.db
      .select()
      .from(agentApprovals)
      .where(eq(agentApprovals.runId, runId))
      .orderBy(asc(agentApprovals.createdAt));
    return rows.map(row => ({ ...row, payload: row.payloadJson }));
  }

  async addMemory(memory: MemoryRecord): Promise<void> {
    await this.db.insert(agentMemories).values(memory);
  }
  async searchMemories(
    ownerId: string,
    scope: MemoryRecord["scope"],
    query: string,
    limit: number
  ): Promise<MemoryRecord[]> {
    const rows = await this.db
      .select()
      .from(agentMemories)
      .where(
        and(eq(agentMemories.ownerId, ownerId), eq(agentMemories.scope, scope))
      )
      .orderBy(desc(agentMemories.createdAt))
      .limit(100);
    const terms = query.toLowerCase().split(/\s+/).filter(Boolean);
    return rows
      .filter(row => !row.expiresAt || row.expiresAt > new Date())
      .map(row => ({
        row,
        score: terms.filter(term =>
          `${row.key} ${row.content}`.toLowerCase().includes(term)
        ).length,
      }))
      .filter(item => item.score > 0)
      .sort((a, b) => b.score - a.score)
      .slice(0, limit)
      .map(item => item.row);
  }

  async addSource(source: SourceRecord): Promise<void> {
    await this.db
      .insert(agentSources)
      .values({
        id: source.id,
        runId: source.runId,
        sourceType: source.sourceType,
        externalId: source.externalId,
        url: source.url,
        title: source.title,
        authorsJson: source.authors,
        year: source.year,
        venue: source.venue,
        doi: source.doi,
        abstract: source.abstract,
        rawJson: source.raw,
        retrievedAt: source.retrievedAt,
      })
      .onDuplicateKeyUpdate({ set: { id: source.id } });
  }
  async getSource(id: string): Promise<SourceRecord | undefined> {
    const rows = await this.db
      .select()
      .from(agentSources)
      .where(eq(agentSources.id, id))
      .limit(1);
    return rows[0] ? this.rowToSource(rows[0]) : undefined;
  }
  async listSources(runId: string): Promise<SourceRecord[]> {
    const rows = await this.db
      .select()
      .from(agentSources)
      .where(eq(agentSources.runId, runId));
    return rows.map(row => this.rowToSource(row));
  }
  private rowToSource(row: typeof agentSources.$inferSelect): SourceRecord {
    return {
      id: row.id,
      runId: row.runId,
      sourceType: row.sourceType,
      externalId: row.externalId,
      url: row.url,
      title: row.title,
      authors: row.authorsJson as string[],
      year: row.year,
      venue: row.venue,
      doi: row.doi,
      abstract: row.abstract,
      raw: row.rawJson as ScholarRecord,
      retrievedAt: row.retrievedAt,
    };
  }

  async addOutput(output: OutputRecord): Promise<void> {
    await this.db.insert(agentOutputs).values({
      id: output.id,
      runId: output.runId,
      kind: output.kind,
      contentJson: output.content,
      reviewStatus: output.reviewStatus,
      reviewedBy: output.reviewedBy,
      reviewedAt: output.reviewedAt,
      disclosureText: output.disclosureText,
      createdAt: output.createdAt,
    });
  }
  async getOutput(id: string): Promise<OutputRecord | undefined> {
    const rows = await this.db
      .select()
      .from(agentOutputs)
      .where(eq(agentOutputs.id, id))
      .limit(1);
    const row = rows[0];
    return row ? { ...row, content: row.contentJson } : undefined;
  }
  async updateOutput(id: string, patch: Partial<OutputRecord>): Promise<void> {
    await this.db
      .update(agentOutputs)
      .set({
        contentJson: patch.content,
        reviewStatus: patch.reviewStatus,
        reviewedBy: patch.reviewedBy,
        reviewedAt: patch.reviewedAt,
        disclosureText: patch.disclosureText,
      })
      .where(eq(agentOutputs.id, id));
  }
  async listOutputs(runId: string): Promise<OutputRecord[]> {
    const rows = await this.db
      .select()
      .from(agentOutputs)
      .where(eq(agentOutputs.runId, runId));
    return rows.map(row => ({ ...row, content: row.contentJson }));
  }

  async appendEvent(runId: string, event: RunEvent): Promise<StoredRunEvent> {
    const existing = await this.listEvents(runId, 0);
    const seq = existing.length + 1;
    await this.db.insert(agentEvents).values({
      runId,
      seq,
      eventJson: event,
      createdAt: new Date(),
    });
    return { seq, event, at: new Date().toISOString() };
  }
  async listEvents(runId: string, afterSeq: number): Promise<StoredRunEvent[]> {
    const rows = await this.db
      .select()
      .from(agentEvents)
      .where(and(eq(agentEvents.runId, runId), gt(agentEvents.seq, afterSeq)))
      .orderBy(asc(agentEvents.seq));
    return rows.map(row => ({
      seq: row.seq,
      event: row.eventJson as RunEvent,
      at: row.createdAt.toISOString(),
    }));
  }

  async createEvalRun(record: EvalRunRecord): Promise<void> {
    await this.db.insert(evalRuns).values({
      id: record.id,
      agentKey: record.agentKey,
      gitSha: record.gitSha,
      adapterMode: record.adapterMode,
      startedAt: record.startedAt,
      summaryJson: record.summary,
    });
  }
  async updateEvalRun(
    id: string,
    patch: Partial<EvalRunRecord>
  ): Promise<void> {
    await this.db
      .update(evalRuns)
      .set({ summaryJson: patch.summary })
      .where(eq(evalRuns.id, id));
  }
  async getEvalRun(id: string): Promise<EvalRunRecord | undefined> {
    const rows = await this.db
      .select()
      .from(evalRuns)
      .where(eq(evalRuns.id, id))
      .limit(1);
    const row = rows[0];
    return row ? { ...row, summary: row.summaryJson } : undefined;
  }
  async addEvalCaseResult(record: EvalCaseResultRecord): Promise<void> {
    await this.db.insert(evalCaseResults).values({
      id: record.id,
      evalRunId: record.evalRunId,
      caseKey: record.caseKey,
      scoresJson: record.scores,
      passed: record.passed,
      notes: record.notes,
      grader: record.grader,
    });
  }
  async listEvalCaseResults(
    evalRunId: string
  ): Promise<EvalCaseResultRecord[]> {
    const rows = await this.db
      .select()
      .from(evalCaseResults)
      .where(eq(evalCaseResults.evalRunId, evalRunId));
    return rows.map(row => ({ ...row, scores: row.scoresJson }));
  }
}
