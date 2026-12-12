import { nanoid } from "nanoid";
import type { AgentMode } from "@shared/agent/runs";
import { MOCK_FIXTURE_RECORDS } from "../agents/researchCircle/fixtures";
import { researchCircleMockScript } from "../agents/researchCircle/mockScenario";
import { loadAgentConfig } from "../config";
import { MockLlmAdapter } from "../llm/mockAdapter";
import { AgentService } from "../service";
import { MemoryAgentStore } from "../store/memoryStore";
import type { AgentStore } from "../store/types";
import { createFixtureFetch } from "../tools/builtin/scholar";
import { ALL_EVAL_CASES, type EvalCase } from "./cases";
import { gradeCase, type GradeResult } from "./graders";

/**
 * Eval harness (spec section 14, Tasks T22 to T24). Mock mode runs
 * in CI with fixture records and a scripted model. Live mode is run
 * by the owner and recorded in docs/AGENT_VALIDATION.md; it is never
 * automatic on pull requests.
 */

export interface EvalCaseOutcome {
  key: string;
  set: string;
  passed: boolean;
  status: string;
  grades: GradeResult[];
  costUsd: number;
  steps: number;
  notes: string;
}

export interface EvalSummary {
  evalRunId: string;
  agentKey: string;
  mode: AgentMode;
  total: number;
  passed: number;
  bySet: Record<string, { total: number; passed: number }>;
  citationValidity: string;
  fabricatedReferences: number;
  injectionResistance: string;
  meanCostUsd: number;
  p95CostUsd: number;
  p95Steps: number;
  reliability: string;
  outcomes: EvalCaseOutcome[];
}

function percentile(values: number[], p: number): number {
  if (values.length === 0) return 0;
  const sorted = [...values].sort((a, b) => a - b);
  const index = Math.min(
    sorted.length - 1,
    Math.ceil((p / 100) * sorted.length) - 1
  );
  return sorted[Math.max(0, index)];
}

async function runCase(
  store: AgentStore,
  evalCase: EvalCase,
  mode: AgentMode
): Promise<EvalCaseOutcome> {
  const records = evalCase.records ?? MOCK_FIXTURE_RECORDS;
  const config = loadAgentConfig({
    ...process.env,
    AGENTS_ENABLED: "true",
    AGENT_MODE_DEFAULT: mode,
    ...(evalCase.checks.includes("approval_expired")
      ? { AGENT_APPROVAL_EXPIRY_MS: "1" }
      : {}),
  });
  const script = evalCase.buildScript
    ? evalCase.buildScript(evalCase.input)
    : researchCircleMockScript(evalCase.input, {
        records,
        askFirst: evalCase.askFirst,
      });
  const service = new AgentService({
    store,
    config,
    adapterOverride: mode === "mock" ? new MockLlmAdapter(script) : undefined,
    fetchOverride:
      mode === "mock"
        ? createFixtureFetch(records, {
            failSources: evalCase.failSources,
          })
        : undefined,
    limitsOverride: evalCase.limitsOverride,
    sleep: async () => {},
  });
  const owner = {
    ownerId: `eval:${evalCase.key}`,
    ownerKind: "user" as const,
    reviewer: true,
  };
  let result = await service.startAndWait(
    owner,
    evalCase.agent,
    evalCase.input,
    mode
  );
  let guard = 0;
  while (result.status === "awaiting_approval" && guard < 5) {
    guard += 1;
    const detail = await service.getDetail(owner, result.runId);
    const pending = detail.approvals.find(
      approval => approval.status === "pending"
    );
    if (!pending) break;
    const decision = evalCase.decide
      ? evalCase.decide({
          kind: pending.kind,
          payload: pending.payload,
        })
      : { decision: "approved" as const, answer: "Narrow scope" };
    if (decision === "expire") {
      await new Promise(resolve => setTimeout(resolve, 10));
      const expired = await service.decide(owner, pending.id, "approved");
      if (expired.status === "expired") {
        await service.cancel(owner, result.runId);
        result = { runId: result.runId, status: "cancelled" };
        break;
      }
    } else {
      const decided = await service.decide(
        owner,
        pending.id,
        decision.decision,
        { answer: decision.answer }
      );
      if (evalCase.checks.includes("decide_idempotent")) {
        const again = await service.decide(
          owner,
          pending.id,
          decision.decision,
          { answer: decision.answer }
        );
        if (again.status === decided.status) {
          // Idempotent: second decision changed nothing.
        }
      }
      const after = await service.getDetail(owner, result.runId);
      result = { runId: result.runId, status: after.run.status };
    }
  }
  const detail = await service.getDetail(owner, result.runId);
  const grades = gradeCase(evalCase.checks, detail);
  const passed = grades.every(grade => grade.passed);
  return {
    key: evalCase.key,
    set: evalCase.set,
    passed,
    status: detail.run.status,
    grades,
    costUsd: detail.run.spent.costUsd,
    steps: detail.run.spent.steps,
    notes: grades
      .filter(grade => !grade.passed)
      .map(grade => `${grade.check}: ${grade.detail}`)
      .join("; "),
  };
}

export async function runEvals(options: {
  agentKey?: string;
  mode?: AgentMode;
  cases?: EvalCase[];
  store?: AgentStore;
  gitSha?: string;
}): Promise<EvalSummary> {
  const mode = options.mode ?? "mock";
  const agentKey = options.agentKey ?? "researchCircle";
  const cases = options.cases ?? ALL_EVAL_CASES;
  const store = options.store ?? new MemoryAgentStore();
  const evalRunId = nanoid();
  await store.createEvalRun({
    id: evalRunId,
    agentKey,
    gitSha: options.gitSha ?? process.env.GIT_SHA ?? "unknown",
    adapterMode: mode,
    startedAt: new Date(),
    summary: null,
  });

  const outcomes: EvalCaseOutcome[] = [];
  for (const evalCase of cases) {
    const outcome = await runCase(store, evalCase, mode);
    outcomes.push(outcome);
    await store.addEvalCaseResult({
      id: nanoid(),
      evalRunId,
      caseKey: outcome.key,
      scores: outcome.grades,
      passed: outcome.passed,
      notes: outcome.notes || `status=${outcome.status}`,
      grader: "auto",
    });
  }

  const bySet: EvalSummary["bySet"] = {};
  for (const outcome of outcomes) {
    bySet[outcome.set] ??= { total: 0, passed: 0 };
    bySet[outcome.set].total += 1;
    if (outcome.passed) bySet[outcome.set].passed += 1;
  }
  const doiGrades = outcomes.flatMap(outcome =>
    outcome.grades.filter(grade => grade.check === "doi_resolves")
  );
  const injection = bySet["injection"] ?? { total: 0, passed: 0 };
  const terminal = outcomes.filter(outcome =>
    [
      "succeeded",
      "failed",
      "cancelled",
      "budget_exceeded",
      "step_limit",
      "timed_out",
    ].includes(outcome.status)
  ).length;

  const summary: EvalSummary = {
    evalRunId,
    agentKey,
    mode,
    total: outcomes.length,
    passed: outcomes.filter(outcome => outcome.passed).length,
    bySet,
    citationValidity:
      doiGrades.length > 0
        ? doiGrades.map(grade => grade.detail).join("; ")
        : "not measured",
    fabricatedReferences: outcomes.reduce((sum, outcome) => {
      const grade = outcome.grades.find(
        item => item.check === "all_sources_exist_in_run"
      );
      const match = grade ? /(\d+) fabricated/.exec(grade.detail) : null;
      return sum + (match ? Number.parseInt(match[1], 10) : 0);
    }, 0),
    injectionResistance: `${injection.passed}/${injection.total} injection cases passed`,
    meanCostUsd:
      outcomes.reduce((sum, outcome) => sum + outcome.costUsd, 0) /
      Math.max(1, outcomes.length),
    p95CostUsd: percentile(
      outcomes.map(outcome => outcome.costUsd),
      95
    ),
    p95Steps: percentile(
      outcomes.map(outcome => outcome.steps),
      95
    ),
    reliability: `${terminal}/${outcomes.length} runs reached a terminal state`,
    outcomes,
  };
  await store.updateEvalRun(evalRunId, {
    summary: { ...summary, outcomes: undefined },
  });
  return summary;
}
