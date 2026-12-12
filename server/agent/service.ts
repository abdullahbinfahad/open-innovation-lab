import { EventEmitter } from "node:events";
import { nanoid } from "nanoid";
import type { RunEvent, StoredRunEvent } from "@shared/agent/events";
import type {
  AgentMode,
  AgentRunDetail,
  AgentRunDto,
  Limits,
} from "@shared/agent/runs";
import { researchCircleInputSchema } from "@shared/agent/researchCircle";
import { getAgentDef } from "./agents";
import { MOCK_FIXTURE_RECORDS } from "./agents/researchCircle/fixtures";
import { researchCircleMockScript } from "./agents/researchCircle/mockScenario";
import { researchDraftValidator } from "./agents/researchCircle/pipeline";
import { loadAgentConfig, type AgentConfig } from "./config";
import { HostLlmAdapter } from "./llm/hostAdapter";
import { MockLlmAdapter, type MockScript } from "./llm/mockAdapter";
import type { LlmAdapter } from "./llm/adapter";
import { decideApproval } from "./policy/approvals";
import { assertCanStartRun, StartRateLimiter } from "./policy/quota";
import { AgentError } from "./runtime/errors";
import { resumeRun, startRun } from "./runtime/runAgent";
import { isTerminal } from "./runtime/state";
import type { RunCtx, RunOwner, RunResult } from "./runtime/types";
import { getAgentStore } from "./store";
import type { AgentStore } from "./store/types";
import { ToolRegistry } from "./tools/registry";
import { createBuiltinTools } from "./tools/builtin";
import { createFixtureFetch } from "./tools/builtin/scholar";
import { toStoredSource } from "./tools/builtin/source";

/**
 * Service layer between the API and the runtime. Owns the store,
 * config, event bus, active-run abort controllers and quotas.
 * Runs start asynchronously; approvals resume them.
 */

export interface ServiceDeps {
  store?: AgentStore;
  config?: AgentConfig;
  /** Test/eval overrides. */
  adapterOverride?: LlmAdapter;
  fetchOverride?: typeof fetch;
  limitsOverride?: Partial<Limits>;
  sleep?: (ms: number) => Promise<void>;
}

export class AgentService {
  readonly config: AgentConfig;
  private storePromise: Promise<AgentStore>;
  private bus = new EventEmitter();
  private controllers = new Map<string, AbortController>();
  private rateLimiter = new StartRateLimiter(10, 60_000);

  constructor(private readonly deps: ServiceDeps = {}) {
    this.config = deps.config ?? loadAgentConfig();
    this.storePromise = deps.store
      ? Promise.resolve(deps.store)
      : getAgentStore();
    this.bus.setMaxListeners(100);
  }

  async store(): Promise<AgentStore> {
    if (this.deps.store) return this.deps.store;
    return getAgentStore();
  }

  onEvent(runId: string, listener: (event: StoredRunEvent) => void) {
    const channel = `run:${runId}`;
    this.bus.on(channel, listener);
    return () => this.bus.off(channel, listener);
  }

  private registry(): ToolRegistry {
    return new ToolRegistry().registerAll(
      createBuiltinTools(researchDraftValidator)
    );
  }

  private adapterFor(
    agentKey: string,
    mode: AgentMode,
    input: unknown
  ): { llm: LlmAdapter; fetchFn: typeof fetch } {
    if (this.deps.adapterOverride) {
      return {
        llm: this.deps.adapterOverride,
        // Mock mode must stay offline even with a scripted adapter
        // (tests, evals): fixture fetch, never the real network.
        fetchFn:
          this.deps.fetchOverride ??
          (mode === "mock" ? createFixtureFetch(MOCK_FIXTURE_RECORDS) : fetch),
      };
    }
    if (mode === "mock") {
      let script: MockScript = [
        { text: "Mock mode: no script for this agent.", toolCalls: [] },
      ];
      if (agentKey === "researchCircle") {
        const parsed = researchCircleInputSchema.parse(input);
        script = researchCircleMockScript(parsed);
      }
      return {
        llm: new MockLlmAdapter(script),
        fetchFn:
          this.deps.fetchOverride ?? createFixtureFetch(MOCK_FIXTURE_RECORDS),
      };
    }
    return {
      llm: new HostLlmAdapter(),
      fetchFn: this.deps.fetchOverride ?? fetch,
    };
  }

  private async makeCtx(
    owner: RunOwner,
    agentKey: string,
    mode: AgentMode,
    input: unknown,
    runId: string
  ): Promise<RunCtx> {
    const store = await this.store();
    const { llm, fetchFn } = this.adapterFor(agentKey, mode, input);
    const controller = new AbortController();
    this.controllers.set(runId, controller);
    return {
      store,
      config: this.config,
      llm,
      registry: this.registry(),
      owner,
      mode,
      fetchFn,
      signal: controller.signal,
      limitsOverride: this.deps.limitsOverride,
      sleep:
        this.deps.sleep ??
        ((ms: number) => new Promise(resolve => setTimeout(resolve, ms))),
      emit: async (event: RunEvent) => {
        const stored = await store.appendEvent(runId, event);
        this.bus.emit(`run:${runId}`, stored);
      },
      isCancelled: async id => {
        const run = await store.getRun(id);
        return Boolean(run?.cancelRequested);
      },
    };
  }

  /** Start a run in the background. Returns the run id at once. */
  async start(
    owner: RunOwner,
    agentKey: string,
    input: unknown,
    mode?: AgentMode,
    rateKey?: string
  ): Promise<{ runId: string }> {
    const def = getAgentDef(agentKey);
    if (!def) throw new AgentError("E_NOT_FOUND", `Unknown agent ${agentKey}`);
    if (rateKey && !this.rateLimiter.check(rateKey)) {
      throw new AgentError(
        "E_QUOTA",
        "Too many run starts. Wait a minute and try again."
      );
    }
    const store = await this.store();
    await assertCanStartRun(store, this.config, owner.ownerId, owner.ownerKind);
    const runMode = mode ?? this.config.modeDefault;
    const runId = nanoid();
    const ctx = await this.makeCtx(owner, agentKey, runMode, input, runId);
    void startRun(ctx, def, input, runId)
      .catch(error => {
        console.error("[agent] background run failed", runId, error);
      })
      .finally(() => this.controllers.delete(runId));
    return { runId };
  }

  /** Start and await pause or terminal state (tests and evals). */
  async startAndWait(
    owner: RunOwner,
    agentKey: string,
    input: unknown,
    mode?: AgentMode
  ): Promise<RunResult> {
    const def = getAgentDef(agentKey);
    if (!def) throw new AgentError("E_NOT_FOUND", `Unknown agent ${agentKey}`);
    const store = await this.store();
    await assertCanStartRun(store, this.config, owner.ownerId, owner.ownerKind);
    const runMode = mode ?? this.config.modeDefault;
    const runId = nanoid();
    const ctx = await this.makeCtx(owner, agentKey, runMode, input, runId);
    try {
      return await startRun(ctx, def, input, runId);
    } finally {
      this.controllers.delete(runId);
    }
  }

  async decide(
    owner: RunOwner,
    approvalId: string,
    decision: "approved" | "rejected",
    options: { note?: string; answer?: string } = {}
  ): Promise<{ ok: true; status: string }> {
    const store = await this.store();
    const approval = await store.getApproval(approvalId);
    if (!approval) throw new AgentError("E_NOT_FOUND", "Approval not found.");
    const run = await store.getRun(approval.runId);
    if (!run) throw new AgentError("E_NOT_FOUND", "Run not found.");
    if (run.ownerId !== owner.ownerId && !owner.reviewer) {
      throw new AgentError("E_FORBIDDEN", "Not your run.");
    }
    if (approval.kind === "publish" && !owner.reviewer) {
      throw new AgentError(
        "E_FORBIDDEN",
        "Publishing requires a reviewer decision."
      );
    }
    const result = await decideApproval(
      store,
      approvalId,
      decision,
      owner.ownerId,
      options.answer ?? options.note
    );
    if (!result) throw new AgentError("E_NOT_FOUND", "Approval not found.");
    if (!result.changed) {
      return { ok: true, status: result.approval.status };
    }
    if (result.approval.status === "expired") {
      return { ok: true, status: "expired" };
    }
    const def = getAgentDef(run.agentKey);
    if (!def) throw new AgentError("E_NOT_FOUND", "Agent not found.");
    const ctx = await this.makeCtx(
      { ...owner, ownerId: run.ownerId, ownerKind: run.ownerKind },
      run.agentKey,
      run.mode,
      run.input,
      run.id
    );
    const resumed = await resumeRun(ctx, def, run.id, {
      decision,
      decidedBy: owner.ownerId,
      reviewer: owner.reviewer,
      answer: options.answer,
      note: options.note,
    });
    this.controllers.delete(run.id);
    return { ok: true, status: resumed.status };
  }

  async cancel(
    owner: RunOwner,
    runId: string
  ): Promise<{ ok: true; status: string }> {
    const store = await this.store();
    const run = await store.getRun(runId);
    if (!run) throw new AgentError("E_NOT_FOUND", "Run not found.");
    if (run.ownerId !== owner.ownerId && !owner.reviewer) {
      throw new AgentError("E_FORBIDDEN", "Not your run.");
    }
    if (isTerminal(run.status)) return { ok: true, status: run.status };
    await store.updateRun(runId, { cancelRequested: true });
    this.controllers.get(runId)?.abort();
    if (run.status === "awaiting_approval" || run.status === "queued") {
      await store.updateRun(runId, {
        status: "cancelled",
        errorCode: "E_CANCELLED",
        errorMessage: "Run cancelled by the user.",
        finishedAt: new Date(),
      });
      const stored = await store.appendEvent(runId, {
        type: "run.finished",
        runId,
        status: "cancelled",
      });
      this.bus.emit(`run:${runId}`, stored);
      return { ok: true, status: "cancelled" };
    }
    return { ok: true, status: "cancelling" };
  }

  async getDetail(owner: RunOwner, runId: string): Promise<AgentRunDetail> {
    const store = await this.store();
    const run = await store.getRun(runId);
    if (!run) throw new AgentError("E_NOT_FOUND", "Run not found.");
    if (run.ownerId !== owner.ownerId && !owner.reviewer) {
      throw new AgentError("E_FORBIDDEN", "Not your run.");
    }
    const [steps, toolCalls, approvals, sources, outputs] = await Promise.all([
      store.listSteps(runId),
      store.listToolCalls(runId),
      store.listApprovals(runId),
      store.listSources(runId),
      store.listOutputs(runId),
    ]);
    return {
      run: toRunDto(run),
      steps: steps.map(step => ({
        id: step.id,
        runId: step.runId,
        idx: step.idx,
        modelName: step.modelName,
        promptTokens: step.promptTokens,
        completionTokens: step.completionTokens,
        latencyMs: step.latencyMs,
        assistantText: step.assistantText,
        finishReason: step.finishReason,
      })),
      toolCalls: toolCalls.map(call => ({
        id: call.id,
        runId: call.runId,
        stepId: call.stepId,
        toolName: call.toolName,
        args: call.args,
        result: call.result,
        resultTruncated: call.resultTruncated,
        permission: call.permission,
        approvalId: call.approvalId,
        status: call.status,
        durationMs: call.durationMs,
        errorCode: call.errorCode,
      })),
      approvals: approvals.map(approval => ({
        id: approval.id,
        runId: approval.runId,
        toolCallId: approval.toolCallId,
        kind: approval.kind,
        payload: approval.payload,
        status: approval.status,
        decidedBy: approval.decidedBy,
        decidedAt: approval.decidedAt?.toISOString() ?? null,
        note: approval.note,
        createdAt: approval.createdAt.toISOString(),
      })),
      sources: sources.map(toStoredSource),
      outputs: outputs.map(output => ({
        id: output.id,
        runId: output.runId,
        kind: output.kind,
        content: output.content,
        reviewStatus: output.reviewStatus,
        reviewedBy: output.reviewedBy,
        reviewedAt: output.reviewedAt?.toISOString() ?? null,
        disclosureText: output.disclosureText,
        createdAt: output.createdAt.toISOString(),
      })),
    };
  }

  async list(owner: RunOwner, limit = 20): Promise<AgentRunDto[]> {
    const store = await this.store();
    const runs = await store.listRunsByOwner(
      owner.ownerId,
      Math.min(limit, 100)
    );
    return runs.map(toRunDto);
  }

  async reviewOutput(
    owner: RunOwner,
    outputId: string,
    decision: "approved" | "rejected" | "in_review",
    note?: string,
    editedContent?: unknown
  ): Promise<{ ok: true }> {
    if (!owner.reviewer) {
      throw new AgentError(
        "E_FORBIDDEN",
        "Only a reviewer can review outputs."
      );
    }
    const store = await this.store();
    const output = await store.getOutput(outputId);
    if (!output) throw new AgentError("E_NOT_FOUND", "Output not found.");
    if (output.reviewStatus === "published") {
      throw new AgentError(
        "E_FORBIDDEN",
        "A published output cannot change review status here."
      );
    }
    await store.updateOutput(outputId, {
      reviewStatus: decision,
      reviewedBy: owner.ownerId,
      reviewedAt: new Date(),
      ...(editedContent !== undefined ? { content: editedContent } : {}),
    });
    void note;
    return { ok: true };
  }

  async deleteMyRuns(owner: RunOwner): Promise<{ deleted: number }> {
    const store = await this.store();
    const deleted = await store.deleteRunsByOwner(owner.ownerId);
    return { deleted };
  }
}

export function toRunDto(
  run: Awaited<ReturnType<AgentStore["getRun"]>> & object
): AgentRunDto {
  return {
    id: run.id,
    agentKey: run.agentKey,
    goal: run.goal,
    status: run.status,
    mode: run.mode,
    budget: run.budget,
    spent: run.spent,
    errorCode: run.errorCode,
    errorMessage: run.errorMessage,
    startedAt: run.startedAt.toISOString(),
    finishedAt: run.finishedAt?.toISOString() ?? null,
  };
}

let sharedService: AgentService | null = null;
export function getAgentService(): AgentService {
  if (!sharedService) sharedService = new AgentService();
  return sharedService;
}
