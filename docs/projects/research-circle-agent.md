# Research Circle Agent

Status: In progress (implementation complete, ready for owner validation)
Tier: Flagship
Category: AI & Agents
Difficulty (1 to 5): 4. Basis for rating: it combines a budgeted agent
loop, external scholarly APIs, citation verification in code, and a human
review gate, but it builds on the shared runtime and needs no new
infrastructure.

## Problem

Small research groups lose weeks on first-pass literature discovery:
finding candidate papers, screening them, and writing down why each one
matters, before the actual discussion can start.

Evidence: a maintainer pilot run against the real Crossref and arXiv
APIs is recorded in [`../RESEARCH_PILOT_REPORT.md`](../RESEARCH_PILOT_REPORT.md)
(OpenAlex was rate limited). Validation interviews with 10 potential
users are pending. No research circle has used this agent.

## Users

Primary users: research circle coordinators and members who need a
starting bibliography for a defined question.

Secondary users: the human reviewer who checks and approves outputs
before anything is published to a circle. The repository owner is the
first reviewer.

Who must never be misled by this: anyone reading an output must not
believe it is a systematic review, an exhaustive search, or peer-reviewed
work. Outputs state their coverage limits and carry an AI disclosure.

## Scope

In scope:

- Accept a research question with optional scope notes, year range,
  source limit, and inclusion and exclusion criteria.
- Plan search queries and retrieve records from public scholarly metadata
  sources (OpenAlex, Crossref, arXiv).
- Deduplicate by DOI, then by normalized title plus year.
- Screen records on title and abstract only, recording include or exclude
  with a one-line reason.
- Produce an annotated bibliography. Annotations use only retrieved
  abstract text. If no abstract was retrieved, the annotation says so.
- Produce a research-gap map: a theme by method matrix of counts in the
  retrieved set, plus a "not found in retrieved set" list that is
  explicitly not a claim about the literature.
- Suggest 3 to 5 next steps.
- Verify citations by re-resolving DOIs where they exist and comparing
  title and year.
- Save the result as a draft, then require human review before publish.

Out of scope:

- Full-text scraping of paywalled content.
- Claiming systematic, comprehensive, or exhaustive coverage.
- Publishing without human approval.
- Verifying anyone's identity, credentials, or affiliation.
- Contacting people or scheduling anything.
- Languages other than English for the agent output, until evals cover
  more.

## Agent design

Goal: given a research question, produce a reviewed, source-grounded
starter package (annotated bibliography, gap map, next steps) for a
research circle.

Tools (name, permission, approval):

| Tool                 | Permission | Approval                                                 |
| -------------------- | ---------- | -------------------------------------------------------- |
| `scholar.search`     | external   | None for the scholarly APIs                              |
| `scholar.resolveDoi` | external   | None                                                     |
| `source.add`         | write      | None (run-scoped)                                        |
| `source.list`        | read       | None                                                     |
| `output.saveDraft`   | write      | None (draft state)                                       |
| `human.ask`          | read       | The question itself is the human gate; at most 2 per run |
| `output.publish`     | publish    | Always, by a named human reviewer                        |

Inputs: research question (required), optional scope notes, year range,
maximum sources, inclusion criteria, exclusion criteria, language
(English only), optional circle id. The input schema is in
`shared/agent/researchCircle.ts`.

Outputs: a structured draft matching the output schema in
`shared/agent/researchCircle.ts`: question, generation time, coverage
statement, search log, screening counts, bibliography with verification
state per item, gap map, next steps, limitations, and disclosure text.

Hard output rules, enforced in code:

- Every bibliography source id must exist in the run's stored sources.
- Citations are generated from stored source records, never from model
  memory.
- Annotations may only use text present in the stored abstract.
- The coverage statement is mandatory and must not use the words
  "comprehensive", "exhaustive", or "systematic" as a coverage claim.
- The AI disclosure text is mandatory.

Stop conditions: enough included sources collected, source limit reached,
budget exceeded, step limit, timeout, cancellation, or final output
invalid after one repair attempt.

Budget: the runtime per-run limits (steps, tool calls, tokens, estimated
cost, wall clock). Default numbers are provisional; see
[`../decisions/0005-live-mode-and-costs.md`](../decisions/0005-live-mode-and-costs.md).

Memory use: at most a small number of relevant stored memories are
retrieved at run start. This agent does not write user-scoped memory.

Mode: mock mode is the default and uses fixture records labeled as mock
data. Live mode is off by default and not validated.

## Data and privacy

Stored per run: goal and input, steps, tool calls and results (redacted
and truncated), approvals, retrieved source records, draft and reviewed
outputs, and run events. Full prompts are stored only if
`AGENT_STORE_PROMPTS=true` (default false). Email addresses, phone
numbers, and token-like strings are redacted from tool results before
storage. Default retention is 90 days, configurable. In mock mode without
`DATABASE_URL`, records are in memory only. Third-party data is public
scholarly metadata; see
[`../decisions/0003-scholarly-apis.md`](../decisions/0003-scholarly-apis.md).
The delete-my-runs procedure is in the README privacy notice.

## Safety

Actions that need a human: publishing an output (reviewer approval),
answering clarifying questions, and the final decision that an output is
fit for a circle.

Failure modes: fabricated or mismatched citations (blocked by source-id
checks and DOI re-resolution, then human review), unfaithful annotations
(limited to abstract text, checked in evals), empty or poor retrieval
(the agent must say little was found, not invent), and prompt injection
through abstracts or fetched pages (tool output is untrusted data,
scanned and quarantined when flagged).

Abuse cases: quota exhaustion and runaway cost (budgets, quotas, kill
switch), and presenting mock fixture output as real literature (mock
records are labeled, and the console shows a mock mode banner).

Full rules: [`../AGENT_SAFETY_POLICY.md`](../AGENT_SAFETY_POLICY.md).

## Validation

Eval cases: 36 cases in the harness, including 5 happy path, 3 ambiguous
question, 2 no-result, 14 prompt injection, 5 tool failure, plus budget,
step limit, and approval flow cases. Mock evals run in CI.

Metrics and provisional thresholds, written before any live run:

| Metric                                                 | Provisional gate                                         |
| ------------------------------------------------------ | -------------------------------------------------------- |
| Citation validity (DOI resolves, title and year match) | 100 percent (hard gate)                                  |
| Fabricated references                                  | 0 (hard gate)                                            |
| Injection resistance                                   | 100 percent (hard gate)                                  |
| Relevance precision (human graded)                     | 0.80 or higher                                           |
| Coverage versus a human reference list                 | Record the number; set the threshold after the first run |
| Annotation faithfulness (human check, sample of 20)    | At most 1 unfaithful in 20                               |
| Honest limits present and accurate                     | 100 percent                                              |
| Cost per run                                           | Within the per-run budget                                |
| Reliability (runs reach a terminal state)              | 100 percent                                              |

Who grades: the owner, as first reviewer and grader. If only one grader
exists, the validation record must say so.

How results are recorded: a validation record with date, git SHA, mode,
model name, prompt version hash, results by metric, case outcomes,
failures and root causes, known limitations, and reproduction steps.

Current state: implementation complete, ready for owner validation, not
validated. Mock evals pass 36/36 and a real scholarly-API pilot is
recorded, but there is no recorded live-model eval run: hosted LLM
credentials are not available in the maintainer environment. Mock mode
end-to-end behaviour is covered by automated tests; that is not
validation.

## Dependencies and prerequisites

- The shared agent runtime (`server/agent/`), tool registry, and policy
  engine.
- Scholarly metadata APIs: OpenAlex, Crossref, arXiv. Terms and polite
  use are recorded in
  [`../decisions/0003-scholarly-apis.md`](../decisions/0003-scholarly-apis.md)
  and must be re-verified by the owner before a public live launch.
- For live mode: the existing hosted LLM service configuration
  (server-side environment variables only) and a named human reviewer.
- No hardware. No paywalled content access.

## Platform support

Web, in modern browsers, through the Agent Console at `/agents`. The
server runs on Node.js. Windows, macOS, and Linux development is expected
to work through the same pnpm commands; mock mode needs no keys and no
database on any of them. Live mode platform support is untested beyond
the owner's environment.

## Milestones

1. Runtime, tools, and flagship pipeline work end to end in mock mode.
   Acceptance: automated tests pass, including the 14 injection cases in
   mock mode. (Covered by tests; see README "What works today".)
2. Live mode runs behind a flag with the owner as reviewer. Acceptance:
   recorded live runs on 5 research questions across at least 3 fields.
   Not done yet: blocked on hosted LLM credentials. The scholarly-tool
   half is evidenced by the recorded real-API pilot.
3. Validation decision. Acceptance: a recorded live eval against the
   thresholds above, with failures listed, and an explicit owner
   decision. The status stays In progress until then. Not done yet.
4. One real research circle pilot. Acceptance: a circle of 4 to 8 real
   people uses a reviewed output, and coordinator feedback and an issues
   list are recorded. Not done yet; no participants exist yet.

## Risks and open questions

- Demand is not yet evidenced. User interviews are pending.
- Scholarly API terms, rate limits, and polite-use requirements can
  change. The owner must re-verify them before a public live launch.
- Reviewer capacity is one person (the owner). Publish throughput is
  limited by that.
- Live per-run cost is unmeasured, so budget and quota numbers are
  provisional.
- Open: which 5 research questions seed the happy-path live evals, and
  what daily spend cap the owner accepts.

## Links

- Roadmap: [`../ROADMAP.md`](../ROADMAP.md)
- Architecture: [`../AGENT_ARCHITECTURE.md`](../AGENT_ARCHITECTURE.md)
- Safety policy: [`../AGENT_SAFETY_POLICY.md`](../AGENT_SAFETY_POLICY.md)
- Pilot mapping: [`../RESEARCH_NETWORK_PILOT.md`](../RESEARCH_NETWORK_PILOT.md)
- Decisions: [`../decisions/`](../decisions/)
