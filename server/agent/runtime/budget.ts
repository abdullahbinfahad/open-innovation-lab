import type { Limits, Spent } from "@shared/agent/runs";
import { AgentError } from "./errors";

/** Budget enforcement (spec sections 6.2 and 7.2). */

export type BudgetBreach = "steps" | "toolCalls" | "tokens" | "cost" | "time";

export function checkBudget(
  spent: Spent,
  limits: Limits,
  nowMs: number,
  startedAtMs: number
): BudgetBreach | null {
  if (nowMs - startedAtMs > limits.maxWallClockMs) return "time";
  if (spent.steps >= limits.maxSteps) return "steps";
  if (spent.toolCalls > limits.maxToolCalls) return "toolCalls";
  if (
    spent.promptTokens > limits.maxPromptTokens ||
    spent.completionTokens > limits.maxCompletionTokens
  ) {
    return "tokens";
  }
  if (spent.costUsd > limits.maxCostUsd) return "cost";
  return null;
}

/** Throws the mapped AgentError when a limit is exceeded. */
export function enforceBudget(
  spent: Spent,
  limits: Limits,
  nowMs: number,
  startedAtMs: number
): void {
  const breach = checkBudget(spent, limits, nowMs, startedAtMs);
  if (!breach) return;
  if (breach === "steps") {
    throw new AgentError(
      "E_STEP_LIMIT",
      `Step limit reached (${limits.maxSteps} steps).`
    );
  }
  if (breach === "time") {
    throw new AgentError(
      "E_TIMEOUT",
      `Wall clock limit exceeded (${limits.maxWallClockMs} ms).`
    );
  }
  throw new AgentError(
    "E_BUDGET",
    `Budget exceeded: ${breach}. Limits are provisional defaults from the spec.`
  );
}

export function budgetFraction(spent: Spent, limits: Limits): number {
  return Math.max(
    spent.steps / limits.maxSteps,
    spent.toolCalls / limits.maxToolCalls,
    spent.promptTokens / limits.maxPromptTokens,
    spent.completionTokens / limits.maxCompletionTokens,
    limits.maxCostUsd > 0 ? spent.costUsd / limits.maxCostUsd : 0
  );
}
