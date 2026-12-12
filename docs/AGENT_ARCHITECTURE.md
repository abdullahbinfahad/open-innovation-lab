# Agent architecture

This document describes the agent runtime as built. The flagship agent on
top of it is the Research Circle Agent (In progress, not validated). Live
mode is off by default and is not validated. Mock mode is the default and
needs no keys and no database.

## Component diagram

```text
                    +---------------------------+
                    |  client/ (React)          |
                    |  Agent Console at /agents |
                    |  run timeline, approvals  |
                    +------------+--------------+
                                 | tRPC + SSE
                    +------------v--------------+
                    |  server/                  |
                    |  server/routers/agent.ts  |
                    |  server/agent/ (runtime)  |
                    +--+--------+--------+------+
                       |        |        |
         +-------------v+  +----v-----+  +v--------------+
         | LLM adapter  |  | Tool     |  | Policy engine |
         | mock or host |  | registry |  | budgets,      |
         | (provider    |  | 10 tools |  | permissions,  |
         |  agnostic)   |  |          |  | approvals,    |
         +--------------+  +----+-----+  | quotas,       |
                                |        | redaction,    |
                                |        | injection scan|
                  +-------------v------+ +---------------+
                  | External sources   |
                  | (read-only):       |
                  | scholarly APIs,    |
                  | web fetch          |
                  | (allowlist only)   |
                  +--------------------+
                       |
                +------v--------------------+
                | Store interface           |
                | in-memory (default, no    |
                | DATABASE_URL) or Drizzle/ |
                | MySQL (DATABASE_URL set)  |
                | runs, steps, tool calls,  |
                | approvals, memories,      |
                | sources, outputs, evals,  |
                | events                    |
                +---------------------------+
```

## Modules

Shared contracts live in `shared/agent/`. They are the public contract
between client and server and contain no provider SDK types.

| Path                             | Responsibility                                               |
| -------------------------------- | ------------------------------------------------------------ |
| `shared/agent/events.ts`         | Run event types streamed to the client.                      |
| `shared/agent/tools.ts`          | Tool names, permission levels, and tool schema contracts.    |
| `shared/agent/runs.ts`           | Run and step data transfer objects, budget and spend shapes. |
| `shared/agent/researchCircle.ts` | Research Circle Agent input and output schemas.              |

Server modules live under `server/agent/`:

| Path                                  | Responsibility                                                                                                                                                                                                                     |
| ------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `server/agent/runtime/`               | The run loop, run state machine, context building and truncation, budget enforcement, typed errors, cancellation. Only the runtime mutates run status.                                                                             |
| `server/agent/llm/`                   | Provider-agnostic LLM adapter interface, the deterministic mock adapter (scripted turns, fixture data labeled as mock), and the host adapter wrapping the existing hosted LLM service. Provider specifics stay inside this folder. |
| `server/agent/tools/`                 | Tool types, the static tool registry, and `builtin/` implementations of the 10 builtin tools.                                                                                                                                      |
| `server/agent/policy/`                | Permission checks, approval decisions, redaction, prompt injection scanning, the `web.fetch` host allowlist, quotas, and the kill switch.                                                                                          |
| `server/agent/memory/`                | Durable note storage and retrieval behind the `memory.search` and `memory.write` tools.                                                                                                                                            |
| `server/agent/agents/researchCircle/` | Flagship agent definition, versioned system prompt, pipeline, and output validation.                                                                                                                                               |
| `server/agent/evals/`                 | Eval harness, graders, and case sets, including the injection cases. Mock mode runs in CI; live evals are run manually by the owner and recorded.                                                                                  |
| `server/agent/observability/`         | Structured logging and run tracing. Logs carry run id, step index, tool name, duration, and error code. Logs never contain secrets or raw prompts by default.                                                                      |
| `server/agent/store/`                 | The store interface and its two implementations: in-memory and Drizzle/MySQL. See below.                                                                                                                                           |

API and client:

| Path                                | Responsibility                                                                                                                                                |
| ----------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `server/routers/agent.ts`           | tRPC procedures for starting, reading, listing, and cancelling runs, approving and rejecting approvals, reviewing outputs, and running and reading evals.     |
| Server-Sent Events endpoint         | Streams run events for one run, with replay from stored events on reconnect. Requires the same authorization as reading the run.                              |
| `client/` Agent Console (`/agents`) | Agent list with status, start form, run history, run timeline, approval cards, cost meter, stop button, source list, output viewer, and the mock mode banner. |

## Data flow of one run

1. The client calls the start procedure with an agent key, input, and an
   optional mode. The server validates the input against the agent input
   schema, checks the kill switch and the caller's quota, and creates the
   run record with its budget. Default mode is mock
   (`AGENT_MODE_DEFAULT=mock`).
2. The runtime builds the initial history: system prompt, the run goal,
   and at most a small number of relevant stored memories.
3. Each loop iteration checks the budget and the cancel flag, then calls
   the LLM adapter with the history and the schemas of only the tools the
   agent is allowed to use. The step (model name, token counts, latency,
   assistant text) is recorded.
4. If the model returns tool calls, each call is checked in order: the
   tool must be registered, arguments must pass the tool input schema,
   and the tool must be allowed for this agent and caller. Unknown tools,
   invalid arguments, and missing permission fail closed.
5. If the tool needs approval (for example `output.publish`, or
   `memory.write` with user scope), the run pauses in
   `awaiting_approval`. No model call is held open. The approval record
   is stored, so a server restart does not lose the run. A human approves
   or rejects in the Agent Console, and the loop resumes from stored
   state.
6. Approved tool calls run with a per-tool timeout. Tool output is
   truncated to the tool limit, redacted, and scanned for prompt
   injection patterns before it is stored or shown to the model. Tool
   output is wrapped and labeled as untrusted data, not instructions.
7. Run events are stored and streamed to the client over Server-Sent
   Events. On reconnect, stored events are replayed.
8. When the model returns no tool calls, the final output is validated
   against the agent output schema and, for the flagship, against the
   citation rules (every cited source id must exist in this run). The run
   finishes in a terminal state: succeeded, failed, cancelled,
   budget_exceeded, step_limit, or timed_out. Terminal states are final;
   a new attempt creates a new run.

Model text arrives per step. Streaming token output from the host LLM is
not supported; what streams is the sequence of run events.

## Store interface: in-memory versus Drizzle/MySQL

All persistence goes through one store interface in `server/agent/store/`.
It covers runs, steps, tool calls, approvals, memories, sources, outputs,
eval runs and case results, and run events.

- In-memory store (default): used when `DATABASE_URL` is not set. This is
  what makes mock mode runnable with no keys and no database. Data is
  lost when the server restarts. This is the mode CI uses.
- Drizzle/MySQL store: used when `DATABASE_URL` is set. Tables follow the
  agent data model (runs, steps, tool calls, approvals, memories,
  sources, outputs, eval runs, eval case results), plus an `agent_events`
  table for event replay and extra columns explained in
  [`decisions/0002-persistence-store.md`](decisions/0002-persistence-store.md).

Honest limit: the MySQL persistence path is not exercised against a live
database in CI. Treat it as unproven until a recorded run against a real
database exists.

## Budgets, permissions, approvals

- Every run has limits for steps, tool calls, prompt tokens, completion
  tokens, estimated cost, and wall clock. Default numbers are
  provisional. See
  [`decisions/0005-live-mode-and-costs.md`](decisions/0005-live-mode-and-costs.md).
- Permission levels are `read`, `external`, `write`, `publish`, and
  `destructive`. Agents are never granted destructive tools in this
  version. `publish` always needs approval by a named human reviewer.
- Each agent declares its allowed tools explicitly. The registry returns
  schemas only for those tools.
- Quotas limit runs per guest and per signed-in user per day
  (provisional defaults), concurrent runs per user, and global daily
  spend. `AGENTS_ENABLED=false` is the kill switch: it blocks starting
  new runs immediately.

## Security boundaries

- All model calls happen on the server. LLM credentials never reach
  browser code.
- Tools are the only way an agent can cause effects, and tool permissions
  do not depend on model text. A successful prompt injection still cannot
  publish or delete.
- External access is read-only and narrow: scholarly metadata APIs, and
  `web.fetch` for allowlisted hosts only (the allowlist starts empty).
- Authorization is checked by owner id on run procedures and on the event
  stream. Guests use a device-local guest identity and stricter quotas.
- The full rules are in
  [`AGENT_SAFETY_POLICY.md`](AGENT_SAFETY_POLICY.md).

## Extension guide (summary)

- Add a tool: follow [`ADDING_A_TOOL.md`](ADDING_A_TOOL.md). In short,
  define the tool with Zod input and output schemas, a permission level,
  approval behaviour, a timeout, and an output size limit; register it
  statically; add it to an agent's allowed tools only on purpose; ship
  happy-path, invalid-args, and timeout tests.
- Add an agent: follow [`ADDING_AN_AGENT.md`](ADDING_AN_AGENT.md). In
  short, write a project manifest first, declare allowed tools and
  budgets, version the system prompt, define input and output schemas,
  and add eval cases before claiming anything works. Status changes to
  Validated or Released are owner decisions only.
