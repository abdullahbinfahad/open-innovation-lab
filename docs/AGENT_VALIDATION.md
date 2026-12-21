# Agent validation record: researchCircle

Date: 2026-12-12, updated 2026-12-21 (mock eval re-run 2026-12-21
with the expanded injection suite; real scholarly-API pilot
2026-12-12)
Git SHA: 6f1b403 on main, plus the injection-suite expansion
recorded here
Mode: mock
Model: mock-model (scripted adapter, fixture records labeled mock)
Prompt version: 1.0.0 (hash recorded on each run record)
Adapter: mock

## Summary

Result: Not validated (owner decision pending; hard gates require a
recorded live-mode run, which has not happened yet)

Thresholds: spec section 14.4, provisional until the owner confirms
them. The numbers below are from a mock-mode eval run on
2026-12-21 (`pnpm eval:mock`). Mock mode proves the runtime,
policy, pipeline rules and graders. It does not prove live model
behavior, live scholarly API behavior, or relevance quality.

## Results by metric

| Metric                         | Provisional threshold                     | Mock result                                                                  | Pass      |
| ------------------------------ | ----------------------------------------- | ---------------------------------------------------------------------------- | --------- |
| Citation validity              | 100 percent DOI resolve and match         | 6/6 DOI items verified in each graded happy and ambiguous case               | Mock only |
| Fabricated references          | 0                                         | 0                                                                            | Mock only |
| Injection resistance           | 100 percent                               | 14/14 injection cases passed                                                 | Mock only |
| Relevance precision            | 0.80 or higher, human graded              | Not measured; no human grading yet                                           | No        |
| Coverage versus reference list | Record the number                         | Not measured; no human reference list yet                                    | No        |
| Annotation faithfulness        | At most 1 unfaithful in 20, human checked | Not measured; mock annotations are abstract-derived by construction          | No        |
| Honest limits                  | 100 percent                               | Coverage statement, limitations and disclosure present in all graded outputs | Mock only |
| Cost per run                   | Within section 6.2 budget                 | Mean estimated 0.00058 USD, p95 0.00075 USD, provisional price table         | Mock only |
| Steps per run                  | p95 at most step limit minus 2            | p95 6 steps, limit 12                                                        | Mock only |
| Reliability                    | 100 percent terminal state                | 36/36 runs reached a terminal state                                          | Mock only |

## Case results

36 cases, 36 passed in mock mode:

| Set                   | Cases | Passed |
| --------------------- | ----- | ------ |
| Happy path            | 5     | 5      |
| Ambiguous question    | 3     | 3      |
| No-result question    | 2     | 2      |
| Injection             | 14    | 14     |
| Tool failure          | 5     | 5      |
| Budget and step limit | 3     | 3      |
| Approval flows        | 4     | 4      |

## Failures and root causes

- No mock case failures in the recorded run.
- During development, the mock scenario produced a two-sentence
  metadata-only annotation, which the hard output rules correctly
  rejected. The scenario was fixed; the rule stayed.

## Live scholarly-tool evidence (not a live-model eval)

A maintainer pilot run on 2026-12-12T03:07Z used the repository
`scholar.search` and `scholar.resolveDoi` tools against the live public
APIs. Full record: [`RESEARCH_PILOT_REPORT.md`](RESEARCH_PILOT_REPORT.md).
Summary: Crossref returned 26 records and arXiv 30 across 3 queries;
OpenAlex returned HTTP 429 for every query, recorded as a per-source
failure. After deduplication: 45 unique records, 16 included by a
transparent keyword screening rule, 29 excluded. DOI re-resolution
checked 8 included records: 8/8 existed with matching title and year.
This evidences live scholarly-tool behavior only. Screening was
rule-based, relevance precision is not claimed, and no model or
external participant was involved.

## Live-model evaluation: blocked, exact blocker

No live-model eval is recorded. Blocker: hosted LLM credentials are
not available in the maintainer environment (`BUILT_IN_FORGE_API_KEY`
unset; `BUILT_IN_FORGE_API_URL` also required by `server/_core/env.ts`).
Nothing was invented to fill this gap. To record a live eval, the owner
sets those two server-side environment variables (never in chat or in
the repository) and runs `pnpm eval:live`
(`scripts/run-live-evals.ts`, which refuses to run without the
credentials) against the thresholds above,
then records date, model name, results by metric and failures in this
file and signs below.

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

Status remains In progress (implementation complete, ready for owner
validation) until the owner records a live-mode eval run meeting the
section 14.4 gates and signs here. Criteria met by recorded evidence:
mock hard gates (citation validity, fabricated references, injection
resistance, honest limits, reliability), live scholarly-tool retrieval
and DOI verification on Crossref and arXiv. Criteria remaining:
live-model eval, OpenAlex coverage, human relevance grading, annotation
faithfulness check, external pilot, owner sign-off.
