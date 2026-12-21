# Open Innovation Lab

![TypeScript](https://img.shields.io/badge/TypeScript-3178C6?logo=typescript&logoColor=white)
![MIT License](https://img.shields.io/badge/License-MIT-green)
![Open Source](https://img.shields.io/badge/Open_Source-Community-brightgreen)

An open-source TypeScript monorepo for building and honestly evaluating AI
agents.

Today it contains one agent runtime, one flagship agent in progress
(Research Circle Agent), and a published backlog. Everything else on the
roadmap is a backlog of ideas, not a promise. Nothing in this repository is
currently marked Validated or Released.

The public source repository is available at
[github.com/abdullahbinfahad/open-innovation-lab](https://github.com/abdullahbinfahad/open-innovation-lab).

Try the interactive showcase, including a mock Research Circle run you can
approve or reject yourself, at
[Open Innovation Lab on Muse](https://muse.ai/s/open-innovation-lab-xbxo7nxp7s6xbxiv/k2ON8ldH2KrmJTNnm1ThX2zapBlfAcJv7RQcvO2CLbg).

## Principles

| Principle                | What it means in this repository                                                                                                           |
| ------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------ |
| Transparent progress     | Every project has a visible status: Planned, In progress, Validated, or Released.                                                          |
| Evidence before claims   | A project may be marked Validated only after its stated checks and acceptance criteria have passed and the owner signs off.                |
| Cross-platform by design | Web experiences target modern browsers; desktop and hardware projects publish explicit Windows, macOS, Linux, and device support matrices. |
| Open-source stewardship  | MIT licensing, contributor guidance, security reporting, code-of-conduct standards, and reusable project conventions ship with the source. |

## Current status

| Project               | Tier     | Status      |
| --------------------- | -------- | ----------- |
| Research Circle Agent | Flagship | In progress |
| Personal AI Assistant | (none)   | In progress |

Implementation for both in-progress projects is complete and covered by
automated tests; both are ready for owner validation. Neither is
Validated or Released: that decision is the owner's, and the evidence
packet is [`docs/AGENT_VALIDATION.md`](docs/AGENT_VALIDATION.md),
[`docs/RESEARCH_PILOT_REPORT.md`](docs/RESEARCH_PILOT_REPORT.md) and
[`docs/ASSISTANT_VALIDATION.md`](docs/ASSISTANT_VALIDATION.md). A real
scholarly-API pilot run is recorded in the pilot report; a live-model
evaluation is still blocked on hosted LLM credentials, and no external
research circle pilot exists yet.
| Thread Summarizer | Next | Planned |
| AI PDF/Document Agent | Next | Planned |
| Multi-Agent Task Manager | Next | Planned |
| Remaining roadmap entries | Backlog | See backlog |

The tiered roadmap is in [`docs/ROADMAP.md`](docs/ROADMAP.md). The remaining
entries from the earlier 30-project roadmap are listed, without status
badges, in [`docs/BACKLOG.md`](docs/BACKLOG.md).

## What works today

The following items are covered by automated tests. This list claims test
coverage only. It does not claim live validation.

- Agent runtime loop with per-run budgets (steps, tool calls, tokens,
  estimated cost, wall clock).
- Tool permissions, with human approval pause and resume for actions that
  need approval, and run cancellation.
- Two LLM adapters: a deterministic mock adapter and an adapter for the
  existing hosted LLM service.
- 10 builtin tools: `scholar.search`, `scholar.resolveDoi`, `web.fetch`
  (host allowlist only), `source.add`, `source.list`, `memory.search`,
  `memory.write`, `output.saveDraft`, `human.ask`, and `output.publish`
  (approval required).
- Prompt injection scanning of tool output and redaction of email
  addresses, phone numbers, and token-like strings before storage.
- Per-identity run quotas and a kill switch (`AGENTS_ENABLED=false` blocks
  starting new runs).
- Research Circle Agent end to end in mock mode, using fixture records that
  are labeled as mock data.
- Eval harness with 36 cases, including 14 prompt injection cases.
- tRPC agent API plus a Server-Sent Events stream of run events.
- Agent Console user interface at `/agents`, including a mock mode banner.

## What does not work yet

- Live mode is not validated. There is no recorded live eval run.
- The flagship Research Circle Agent is not validated. Its status is
  In progress.
- There is no real research circle pilot. No circle, partner, or member
  group is using this software.
- The publish flow needs a named human reviewer. The repository owner is
  the first reviewer. There is no reviewer team.
- Thread Summarizer, AI PDF/Document Agent, and Multi-Agent Task Manager
  are Planned. They are not built.
- The MySQL persistence path is not exercised against a live database in
  CI. CI runs in mock mode with the in-memory store.
- Streaming from the host LLM is not supported. Run events stream to the
  client, but model text arrives per step, not token by token.

## Quick start: mock mode (no keys)

Mock mode uses a deterministic mock LLM adapter and fixture data. It needs
no API keys and no `DATABASE_URL`, because agent runs are kept in an
in-memory store when `DATABASE_URL` is not set. In-memory data is lost when
the server restarts.

Prerequisites: a current Node.js LTS release and pnpm (via Corepack).

```bash
git clone https://github.com/abdullahbinfahad/open-innovation-lab.git
cd open-innovation-lab
corepack enable
pnpm install
pnpm dev
```

Then open the Agent Console at `/agents` in your browser and choose Mock
mode. The console shows a banner stating that no real model is used.

## Live mode

Live mode is off by default (`AGENT_MODE_DEFAULT=mock`). It is not
validated. Enabling it is an owner decision, after the security checklist
in [`docs/AGENT_SAFETY_POLICY.md`](docs/AGENT_SAFETY_POLICY.md) is
evaluated and a live eval is recorded.

Live mode uses environment variables read on the server only. Variable
names are listed in [`.env.example`](.env.example). Never commit a filled
`.env` file, and never expose LLM credentials to browser code. The names
relevant to agents are:

| Name                        | Purpose                                                    |
| --------------------------- | ---------------------------------------------------------- |
| `AGENTS_ENABLED`            | Kill switch for starting agent runs.                       |
| `AGENT_MODE_DEFAULT`        | `mock` or `live`. Default `mock`.                          |
| `AGENT_STORE_PROMPTS`       | Store full prompts. Default false.                         |
| `AGENT_DAILY_SPEND_CAP_USD` | Global daily spend cap, set by the owner.                  |
| `AGENT_GUEST_RUNS_PER_DAY`  | Guest run quota. Provisional default 5.                    |
| `AGENT_USER_RUNS_PER_DAY`   | Signed-in user run quota. Provisional default 30.          |
| `SCHOLAR_CONTACT_EMAIL`     | Contact email for polite use of scholarly APIs.            |
| `WEB_FETCH_ALLOWLIST`       | Comma-separated hosts for `web.fetch`. Default empty.      |
| `DATABASE_URL`              | MySQL-compatible connection. Optional in mock mode.        |
| `BUILT_IN_FORGE_API_URL`    | Existing hosted LLM service endpoint (server-side only).   |
| `BUILT_IN_FORGE_API_KEY`    | Existing hosted LLM service credential (server-side only). |

Budget and quota numbers are provisional until the owner confirms them
after measuring actual per-run cost. See
[`docs/decisions/0005-live-mode-and-costs.md`](docs/decisions/0005-live-mode-and-costs.md).

Sign-in is optional. When hosted OAuth is unavailable, the app uses a
device-local guest identity so that browser's sessions, tasks, and agent
runs persist without blocking the workspace.

## Privacy notice

This is a short notice, not legal advice. The owner should have local
counsel review it before collecting member data for any pilot.

- What is stored: agent run records (goal and input, status, budget and
  spend counters, mode), step records (model name, token counts, latency,
  assistant text), tool call records (tool name, arguments, result,
  permission, outcome), approval records, retrieved source records,
  memories written through the `memory.write` tool, draft and reviewed
  outputs, and eval run results. Full prompts are stored only if
  `AGENT_STORE_PROMPTS=true`; the default is false.
- Why: to run agents, show run history and timelines, enforce budgets and
  approvals, and evaluate agent behaviour.
- Redaction: email addresses, phone numbers, and token-like strings are
  redacted from tool results before they are stored or shown.
- Retention: the default retention for runs and steps is 90 days,
  configurable by the operator. In mock mode without `DATABASE_URL`,
  records are kept in memory only and are lost on server restart.
- Guest identity: guests get a device-local identity stored in the
  browser. Guest runs belong to that guest id. A guest id is easy to
  reset, so guests are treated as anonymous for quota purposes and get
  stricter limits.
- Delete my runs: signed-in users can request deletion of their runs by
  contacting the repository owner through the private channel in
  [`SECURITY.md`](SECURITY.md), naming the account identity used for the
  runs. Guests can delete their local identity by clearing the site's
  browser storage; runs stored server-side under a guest id can be
  requested for deletion the same way if the guest id is known. Deletion
  removes the run records and their steps, tool calls, approvals, sources,
  and outputs. This procedure is manual until a self-service control
  exists.

## Monorepo layout

```text
.
├── client/                    # React public hub, Personal AI Assistant, Agent Console
├── server/                    # Typed API procedures, LLM orchestration, persistence
├── server/agent/              # Agent runtime, tools, policy, evals
├── drizzle/                   # Database schema and migrations
├── shared/                    # Roadmap metadata and shared type contracts
├── shared/agent/              # Agent event, tool, and run contracts
├── docs/                      # Roadmap, backlog, architecture, safety, decisions
├── templates/project-starter/ # Required conventions for future project additions
└── .github/                   # Continuous integration and community templates
```

## Quality gates

Run the following commands before opening a pull request. A status cannot
move to Validated unless all applicable checks succeed, its
project-specific criteria are recorded, and the owner signs off. CI runs in
mock mode and needs no secrets.

| Command             | Gate                                                 |
| ------------------- | ---------------------------------------------------- |
| `pnpm format:check` | Checks repository formatting without changing files. |
| `pnpm check`        | Runs TypeScript type checking.                       |
| `pnpm test`         | Runs unit and workflow tests.                        |
| `pnpm build`        | Builds the production application.                   |
| `pnpm verify`       | Runs the complete release-readiness sequence.        |

For the latest live assistant-control verification record, see
[`docs/ASSISTANT_VALIDATION.md`](docs/ASSISTANT_VALIDATION.md).

## Documentation

- [`docs/ROADMAP.md`](docs/ROADMAP.md): tiered roadmap and status policy.
- [`docs/BACKLOG.md`](docs/BACKLOG.md): backlog entries, no status badges.
- [`docs/AGENT_ARCHITECTURE.md`](docs/AGENT_ARCHITECTURE.md): runtime
  design, modules, data flow, extension guide summary.
- [`docs/AGENT_SAFETY_POLICY.md`](docs/AGENT_SAFETY_POLICY.md): safety
  rules and the pre-live security checklist.
- [`docs/ADDING_A_TOOL.md`](docs/ADDING_A_TOOL.md) and
  [`docs/ADDING_AN_AGENT.md`](docs/ADDING_AN_AGENT.md): contributor guides.
- [`docs/RESEARCH_NETWORK_PILOT.md`](docs/RESEARCH_NETWORK_PILOT.md): how
  agent work maps to the Research Network proposal, real versus planned.
- [`docs/projects/research-circle-agent.md`](docs/projects/research-circle-agent.md):
  flagship project manifest.
- [`docs/decisions/`](docs/decisions/): architecture decision records.

## Contributing and security

Contributions should follow [`CONTRIBUTING.md`](CONTRIBUTING.md), the
[`CODE_OF_CONDUCT.md`](CODE_OF_CONDUCT.md), and each project's manifest.
Security vulnerabilities should be reported privately as described in
[`SECURITY.md`](SECURITY.md), not in public issues.

## License

This repository is available under the [MIT License](LICENSE).

## Keywords

open innovation lab, AI agents, agent runtime, research circle agent,
open source monorepo, TypeScript monorepo, personal AI assistant,
transparent development, evidence-based validation, build in public
