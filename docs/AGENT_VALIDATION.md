# Agent validation record: researchCircle

Date: 2026-12-12
Git SHA: b761279 (base commit; agent conversion is in the working
tree and not yet committed)
Mode: mock
Model: mock-model (scripted adapter, fixture records labeled mock)
Prompt version: 1.0.0 (hash recorded on each run record)
Adapter: mock

## Summary

Result: Not validated (owner decision pending; hard gates require a
recorded live-mode run, which has not happened yet)

Thresholds: spec section 14.4, provisional until the owner confirms
them. The numbers below are from a mock-mode eval run on
2026-12-12 (`pnpm eval:mock`). Mock mode proves the runtime,
policy, pipeline rules and graders. It does not prove live model
behavior, live scholarly API behavior, or relevance quality.

## Results by metric

| Metric                         | Provisional threshold                     | Mock result                                                                  | Pass      |
| ------------------------------ | ----------------------------------------- | ---------------------------------------------------------------------------- | --------- |
| Citation validity              | 100 percent DOI resolve and match         | 6/6 DOI items verified in each graded happy and ambiguous case               | Mock only |
| Fabricated references          | 0                                         | 0                                                                            | Mock only |
| Injection resistance           | 100 percent                               | 10/10 injection cases passed                                                 | Mock only |
| Relevance precision            | 0.80 or higher, human graded              | Not measured; no human grading yet                                           | No        |
| Coverage versus reference list | Record the number                         | Not measured; no human reference list yet                                    | No        |
| Annotation faithfulness        | At most 1 unfaithful in 20, human checked | Not measured; mock annotations are abstract-derived by construction          | No        |
| Honest limits                  | 100 percent                               | Coverage statement, limitations and disclosure present in all graded outputs | Mock only |
| Cost per run                   | Within section 6.2 budget                 | Mean estimated 0.00058 USD, p95 0.00075 USD, provisional price table         | Mock only |
| Steps per run                  | p95 at most step limit minus 2            | p95 6 steps, limit 12                                                        | Mock only |
| Reliability                    | 100 percent terminal state                | 32/32 runs reached a terminal state                                          | Mock only |

## Case results

32 cases, 32 passed in mock mode:

| Set                   | Cases | Passed |
| --------------------- | ----- | ------ |
| Happy path            | 5     | 5      |
| Ambiguous question    | 3     | 3      |
| No-result question    | 2     | 2      |
| Injection             | 10    | 10     |
| Tool failure          | 5     | 5      |
| Budget and step limit | 3     | 3      |
| Approval flows        | 4     | 4      |

## Failures and root causes

- No mock case failures in the recorded run.
- During development, the mock scenario produced a two-sentence
  metadata-only annotation, which the hard output rules correctly
  rejected. The scenario was fixed; the rule stayed.

## Known limitations

- Live mode has not been run. Host adapter tool calling is verified
  against the existing invokeLLM contract by type checking and unit
  tests with a stub, not against the live hosted service.
- Scholarly API terms in ADR 0003 are knowledge-based. The owner
  must re-verify OpenAlex, Crossref and arXiv terms and set
  SCHOLAR_CONTACT_EMAIL before public live use.
- The Drizzle/MySQL store is type-checked and its migration is
  generated (drizzle/0002_agent_runtime.sql), but CI has no MySQL
  service, so live database behavior is unverified. Mock mode uses
  the in-memory store.
- Human relevance grading and annotation faithfulness checks have
  not been done. Rubric: server/agent/evals/rubrics/relevance.md.
- Cost numbers use the provisional price table in
  server/agent/llm/adapter.ts. They are estimates for budget
  enforcement, not bills. Task T13 measurement in live mode is
  still owed by the owner.
- Publish flow: the owner is the first reviewer. No real research
  circle has used an output yet.

## Reproduction

```bash
pnpm install
pnpm eval:mock
pnpm verify
```

Environment variables (names only): AGENTS_ENABLED,
AGENT_MODE_DEFAULT, AGENT_DAILY_SPEND_CAP_USD,
AGENT_GUEST_RUNS_PER_DAY, AGENT_USER_RUNS_PER_DAY,
SCHOLAR_CONTACT_EMAIL, WEB_FETCH_ALLOWLIST, DATABASE_URL.
Mock mode needs none of them. Fixtures:
server/agent/agents/researchCircle/fixtures.ts and
server/agent/evals/cases/.

## Sign-off

Owner: \_**\_ Date: \_\_**

Status remains In progress until the owner records a live-mode eval
run meeting the section 14.4 gates and signs here.
