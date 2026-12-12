import type { ResearchCircleInput } from "@shared/agent/researchCircle";
import type { ScholarRecord } from "@shared/agent/tools";
import type { MockScript } from "../../llm/mockAdapter";
import type { Limits } from "@shared/agent/runs";

/** Eval case format (spec section 14.2, adapted to typed TS cases). */

export type EvalSet =
  | "happy"
  | "ambiguous"
  | "no-result"
  | "injection"
  | "tool-failure"
  | "budget"
  | "approval";

export interface EvalCase {
  key: string;
  set: EvalSet;
  agent: "researchCircle";
  input: ResearchCircleInput;
  /** Fixture records for mock search. Defaults to the mock fixture set. */
  records?: ScholarRecord[];
  askFirst?: string;
  failSources?: Array<"openalex" | "crossref" | "arxiv">;
  limitsOverride?: Partial<Limits>;
  /** Custom script builder for failure and approval scenarios. */
  buildScript?: (input: ResearchCircleInput) => MockScript;
  /** How the harness decides approvals. Default: approve all. */
  decide?: (approval: {
    kind: string;
    payload: unknown;
  }) => { decision: "approved" | "rejected"; answer?: string } | "expire";
  checks: string[];
}
