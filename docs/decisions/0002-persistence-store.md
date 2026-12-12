# ADR 0002: Persistence store interface

Date: 2026-12-12
Status: Accepted

## Context

Two requirements pull in opposite directions. First, a new contributor
must be able to run mock mode with no secrets and no database (goal G6 in
the conversion spec): `pnpm install`, `pnpm dev`, open `/agents`, choose
Mock mode. Second, real runs need durable records: runs, steps, tool
calls, approvals that survive a server restart, memories, sources,
outputs, and eval results. The repository already uses Drizzle ORM with a
MySQL-compatible database, configured by `DATABASE_URL`.

## Options

- A: Require MySQL for everything, including mock mode. Pro: one code
  path. Con: breaks the no-keys, no-database quick start.
- B: A store interface with two implementations: in-memory by default,
  Drizzle/MySQL when `DATABASE_URL` is set. Pro: mock mode works with
  nothing configured; durable mode uses the existing stack. Con: two
  implementations to keep in agreement, and the in-memory one loses data
  on restart.
- C: SQLite file as the local default. Pro: durable locally. Con: a new
  dependency and a second SQL dialect to maintain.

## Decision

Option B. All agent persistence goes through one store interface in
`server/agent/store/`.

- When `DATABASE_URL` is not set, the in-memory store is used. This is
  the default for local mock mode and for CI. Data is lost on server
  restart, and the documentation says so.
- When `DATABASE_URL` is set, the Drizzle/MySQL store is used, with
  tables for runs, steps, tool calls, approvals, memories, sources,
  outputs, eval runs, and eval case results.

Two additions beyond the spec's initial table list, and why:

- An `agent_events` table. Run events must be replayable when a client
  reconnects to the Server-Sent Events stream with `Last-Event-ID`.
  Deriving events from steps and tool calls after the fact is fragile;
  storing the events as emitted is simpler and exact. The in-memory store
  keeps the same event log in memory.
- `state_json` and `prompt_hash` columns on the runs table.
  `state_json` holds the resumable loop state (history and pending tool
  call context) so a run paused at `awaiting_approval` can resume after
  a server restart without holding a model call open. `prompt_hash`
  records which version of the agent system prompt produced the run, so
  eval results and outputs can be traced to an exact prompt version.

Data handling rules that apply to both stores: store the minimum needed;
never store raw API keys or full request headers; truncate large tool
results and mark them truncated; redact email addresses, phone numbers,
and token-like strings before storing; default retention 90 days for runs
and steps, configurable; full prompts only when
`AGENT_STORE_PROMPTS=true` (default false).

## Consequences

Easier: the quick start works with no configuration, and CI needs no
secrets and no database. Harder: behaviour can drift between the two
stores, so the interface must stay small and both implementations must
pass the same contract tests where practical.

Honest limit: the MySQL persistence path is not exercised against a live
database in CI. It is unproven until a recorded run against a real
database exists, including approval resume across a restart.

## Verification

Contract tests run against the in-memory store in CI. Before live mode is
enabled publicly, the owner should run the same flows against a
disposable MySQL database (start, approve after restart, cancel, eval
recording) and record the result. Migrations are additive only; applied
migrations are never edited.
