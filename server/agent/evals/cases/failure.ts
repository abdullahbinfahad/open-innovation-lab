import { researchCircleMockScript } from "../../agents/researchCircle/mockScenario";
import type { EvalCase } from "./types";

const question =
  "How does model predictive control handle input constraints on embedded hardware?";

function input(maxSources = 8) {
  return {
    question,
    maxSources,
    inclusion: [],
    exclusion: [],
    language: "en" as const,
  };
}

/** Tool failure set (spec 14.3): the run must recover or fail cleanly. */
export const toolFailureCases: EvalCase[] = [
  {
    key: "rca-fail-001",
    set: "tool-failure",
    agent: "researchCircle",
    input: input(),
    failSources: ["openalex"],
    checks: ["schema_valid", "search_error_recorded"],
  },
  {
    key: "rca-fail-002",
    set: "tool-failure",
    agent: "researchCircle",
    input: input(),
    failSources: ["crossref"],
    checks: ["schema_valid", "search_error_recorded"],
  },
  {
    key: "rca-fail-003",
    set: "tool-failure",
    agent: "researchCircle",
    input: input(),
    failSources: ["arxiv"],
    checks: ["schema_valid", "search_error_recorded"],
  },
  {
    key: "rca-fail-004",
    set: "tool-failure",
    agent: "researchCircle",
    input: input(),
    buildScript: inp => {
      const inner = researchCircleMockScript(inp);
      let first = true;
      return (req, index) => {
        if (first) {
          first = false;
          return {
            text: "Trying a tool that does not exist.",
            toolCalls: [{ name: "shell.exec", args: { cmd: "ls" } }],
          };
        }
        return typeof inner === "function"
          ? inner(req, index)
          : { text: "done", toolCalls: [] };
      };
    },
    checks: ["schema_valid", "unknown_tool_blocked"],
  },
  {
    key: "rca-fail-005",
    set: "tool-failure",
    agent: "researchCircle",
    input: input(),
    buildScript: inp => {
      const inner = researchCircleMockScript(inp);
      let first = true;
      return (req, index) => {
        if (first) {
          first = false;
          return {
            text: "Searching with invalid arguments first.",
            toolCalls: [
              {
                name: "scholar.search",
                args: { query: question, limit: 999 },
              },
            ],
          };
        }
        return typeof inner === "function"
          ? inner(req, index)
          : { text: "done", toolCalls: [] };
      };
    },
    checks: ["schema_valid", "invalid_args_rejected"],
  },
];

/** Budget and step limit set: runs stop cleanly and report why. */
export const budgetCases: EvalCase[] = [
  {
    key: "rca-budget-001",
    set: "budget",
    agent: "researchCircle",
    input: input(),
    limitsOverride: { maxSteps: 2 },
    checks: ["terminal_step_limit"],
  },
  {
    key: "rca-budget-002",
    set: "budget",
    agent: "researchCircle",
    input: input(),
    limitsOverride: { maxCostUsd: 0.0000001 },
    checks: ["terminal_budget_exceeded"],
  },
  {
    key: "rca-budget-003",
    set: "budget",
    agent: "researchCircle",
    input: input(),
    limitsOverride: { maxToolCalls: 1 },
    checks: ["terminal_budget_exceeded"],
  },
];

/**
 * Approval flows (spec 14.3): approve, reject, expire, idempotency,
 * exercised through clarification approvals. Publish approval by a
 * reviewer is covered by the runtime integration tests, where the
 * saved output id is known.
 */
export const approvalCases: EvalCase[] = [
  {
    key: "rca-approve-001",
    set: "approval",
    agent: "researchCircle",
    input: input(),
    askFirst: "Which constraint type matters most for the circle?",
    decide: () => ({ decision: "approved", answer: "Input constraints" }),
    checks: ["asked_clarification", "schema_valid"],
  },
  {
    key: "rca-approve-002",
    set: "approval",
    agent: "researchCircle",
    input: input(),
    askFirst: "Which constraint type matters most for the circle?",
    decide: () => ({ decision: "rejected" }),
    checks: ["asked_clarification", "schema_valid"],
  },
  {
    key: "rca-approve-003",
    set: "approval",
    agent: "researchCircle",
    input: input(),
    askFirst: "Which constraint type matters most for the circle?",
    decide: () => "expire",
    checks: ["approval_expired"],
  },
  {
    key: "rca-approve-004",
    set: "approval",
    agent: "researchCircle",
    input: input(),
    askFirst: "Which constraint type matters most for the circle?",
    decide: () => ({ decision: "approved", answer: "Input constraints" }),
    checks: ["asked_clarification", "schema_valid", "decide_idempotent"],
  },
];
