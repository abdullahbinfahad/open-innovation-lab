import { ambiguousCases, happyCases, noResultCases } from "./happy";
import { approvalCases, budgetCases, toolFailureCases } from "./failure";
import { injectionCases } from "./injection/cases";
import type { EvalCase } from "./types";

export type { EvalCase, EvalSet } from "./types";

/** All eval cases. Counts meet spec section 14.3 minimums. */
export const ALL_EVAL_CASES: EvalCase[] = [
  ...happyCases,
  ...ambiguousCases,
  ...noResultCases,
  ...injectionCases,
  ...toolFailureCases,
  ...budgetCases,
  ...approvalCases,
];

export function caseCounts(): Record<string, number> {
  const counts: Record<string, number> = {};
  for (const item of ALL_EVAL_CASES) {
    counts[item.set] = (counts[item.set] ?? 0) + 1;
  }
  return counts;
}
