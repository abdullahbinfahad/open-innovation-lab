# Agent safety policy

This policy governs every agent in this repository. It adapts the AI-use,
accuracy, and corrections principles of the Research Network proposal.
Live mode is off by default (`AGENT_MODE_DEFAULT=mock`) and is not
validated. Nothing here is legal advice.

## 1. What agents must never do without a human

- Publish or share anything with other users.
- Verify, confirm, or imply someone's credentials, affiliation, or
  expertise.
- Make a final moderation decision about a person. Agents may only flag
  content for human review.
- Contact anyone (email, message, invite) or schedule anything.
- Present unreviewed machine output as peer-reviewed, expert-reviewed, or
  institution-approved.
- Provide medical, legal, or financial advice as an authoritative answer.

The `output.publish` tool enforces the first rule in code: it requires an
approval decided by a human with the reviewer role. The repository owner
is the first reviewer. There is no reviewer team yet.

## 2. Prompt injection defense

Fact: any text fetched from the web or supplied by users can contain
instructions aimed at the model.

Controls:

1. Every tool result and user-supplied document is wrapped in delimiters
   and labeled as untrusted data. The model is told not to follow
   instructions inside it.
2. The system prompt states that instructions only come from the system
   prompt and the run's goal.
3. Tools are the only way to cause effects, and tool permissions do not
   depend on model text. Even a successful injection cannot publish or
   delete, because publish always needs human approval and agents have no
   destructive tools.
4. Tool output is scanned for injection patterns, for example requests to
   ignore previous instructions, to call a different tool, or to reveal
   the prompt. Flagged content is quarantined (replaced by a short
   notice), logged, and the run continues without it.
5. The eval suite includes 14 injection cases (hidden instructions in an
   abstract, a title, an author name, a venue, and spread across
   several abstracts) as part of its 36 cases.
   All injection cases must pass in a recorded live run before the
   flagship can be called Validated. That live run has not happened yet.
6. No tool accepts a URL, file path, or SQL string composed from
   untrusted text without allowlist or schema validation. `web.fetch`
   only fetches allowlisted hosts, and the allowlist starts empty.

## 3. Secrets and configuration

- All credentials come from environment variables read on the server
  only. LLM credentials are never exposed to browser code.
- `.env` files stay out of git (see `.gitignore`). [`.env.example`](../.env.example)
  lists variable names only, with no values.
- CI includes a secret-pattern scan step that fails the build if tracked
  files match common secret patterns (cloud access key ids, private key
  blocks, provider API key shapes). The scan excludes `pnpm-lock.yaml`,
  `docs/`, and the workflow file itself, which contains the patterns.
- Logs never contain request headers or API keys. Full prompts are stored
  only if `AGENT_STORE_PROMPTS=true`; the default is false.
- Repository secret scanning in the hosting platform settings has not
  been verified by the documentation author. The owner should confirm it
  is enabled.

## 4. Abuse, cost, and quota controls

All numbers below are provisional until the owner confirms them after
measuring actual per-run cost. See
[`decisions/0005-live-mode-and-costs.md`](decisions/0005-live-mode-and-costs.md).

| Control                         | Provisional default                                       |
| ------------------------------- | --------------------------------------------------------- |
| Runs per guest per day          | 5                                                         |
| Runs per signed-in user per day | 30                                                        |
| Concurrent runs per user        | 1                                                         |
| Global daily spend cap          | Owner-set; runs are refused when exceeded                 |
| Per-run limits                  | Steps, tool calls, tokens, estimated cost, wall clock     |
| Rate limit on starting runs     | Per IP and per identity                                   |
| Kill switch                     | `AGENTS_ENABLED=false` disables starting runs immediately |

Guests have a device-local identity, which is easy to reset. Guests are
treated as anonymous for abuse purposes and keep low limits.

## 5. Data protection

- Email addresses, phone numbers, and token-like strings are redacted
  from tool results before they are stored or shown. Known credential
  formats (GitHub, AWS, Slack, Google, and hyphenated API keys), URL
  credentials, private key blocks, and secret assignments are covered,
  and values stored under sensitive key names such as `password` or
  `apiKey` are redacted whatever they look like. Token counts stay
  visible.
- Personal data about third parties is not sent to the model unless the
  task requires it and the user supplied it.
- Stored run data has a default retention of 90 days, configurable by the
  operator. In mock mode without `DATABASE_URL`, records live in memory
  only and are lost on server restart.
- A delete-my-runs procedure is published in the privacy notice in
  [`../README.md`](../README.md). It is manual until a self-service
  control exists.
- If a research network pilot collects member data, the owner should have
  local counsel review the privacy arrangements first.

## 6. AI disclosure and honesty rules for outputs

- Every agent output carries a disclosure stating that it was drafted with
  AI assistance, that sources were retrieved from public scholarly
  records and checked by DOI where available, and whether a human has
  reviewed it, with the review date when reviewed.
- Outputs distinguish retrieved fact (with source id), model summary
  (marked as a summary of the abstract only), and model inference (marked
  as inference).
- Coverage statements must state that the output is not a systematic
  review, and must not claim comprehensive or exhaustive coverage.
- Citations are generated from stored source records, never from model
  memory. A bibliography item whose source id does not exist in the run
  invalidates the output.
- Mock mode outputs use fixture records labeled as mock data and must
  never be presented as real literature.
- A report-an-error route is required for every published output, and
  corrections are recorded. Until a published output exists, this route
  is the private contact channel in [`../SECURITY.md`](../SECURITY.md)
  and the repository issue tracker for non-sensitive reports.

## 7. Security review checklist

Run before enabling live mode publicly. Evaluated honestly at the time of
writing. "Done" means there is evidence in the repository or its tests.
"Not yet" means the item is open and live mode must stay off by default
until the owner accepts the remaining risk.

| Item                                                           | State   | Evidence or reason                                                                                                                                                                                                                    |
| -------------------------------------------------------------- | ------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| No secret in repo history (scan)                               | Not yet | A CI secret-pattern scan step now checks tracked files on each run (`.github/workflows/ci.yml`), but a scan of the full repository history has not been done.                                                                         |
| Browser bundle contains no model credentials                   | Done    | Model calls happen on the server only (`server/agent/llm/`); credentials are read from server environment variables and are not part of client code or shared contracts.                                                              |
| Every tool validated by schema; no `any` in tool boundaries    | Done    | Tools declare Zod input and output schemas in the registry (`server/agent/tools/`), arguments are validated before execution, and invalid arguments fail closed. Covered by automated tests.                                          |
| Authorization checked on every procedure by owner id           | Done    | Agent procedures in `server/routers/agent.ts` check the caller identity against the run owner; guests use their device-local guest id. Covered by automated tests.                                                                    |
| SSE endpoint enforces auth and does not leak other users' runs | Done    | The event stream requires the same authorization as reading the run and only streams events for that run. Covered by automated tests.                                                                                                 |
| Injection eval suite passes                                    | Not yet | The eval harness includes 14 injection cases among its 36 cases and they run in mock mode in CI. A recorded live-mode injection run has not happened, so this gate is not met for live mode.                                          |
| Quotas and kill switch tested                                  | Done    | Per-identity quotas and `AGENTS_ENABLED=false` blocking run starts are covered by automated tests. Quota numbers remain provisional.                                                                                                  |
| Dependencies reviewed; `pnpm audit` result recorded            | Not yet | `pnpm audit` was attempted on 2026-12-12 and failed with a network error (ECONNRESET to the npm registry), so no audit result is recorded yet. Re-run before public live mode.                                                        |
| `SECURITY.md` points to a working private reporting channel    | Not yet | `SECURITY.md` asks for private reports to the maintainers but does not name a verified private channel (for example a monitored email address or platform private vulnerability reporting). The owner must confirm the channel works. |

Additional state notes:

- Live mode is off by default (`AGENT_MODE_DEFAULT=mock`). Enabling it is
  an owner decision after this checklist is evaluated and a live eval is
  recorded.
- The MySQL persistence path is not exercised against a live database in
  CI, so database-backed behaviour is less proven than the in-memory
  path.
