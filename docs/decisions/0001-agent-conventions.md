# ADR 0001: Agent conventions and router integration

Date: 2026-12-12
Status: Accepted

## Context

The repository already has a typed API style (tRPC 11), a React client, a
`server/routers/` folder for procedure modules, a `shared/` folder for
contracts shared between client and server, and a device-local guest
identity fallback when hosted OAuth is unavailable. The agent conversion
adds a runtime, tools, policy, evals, and a flagship agent. It must
integrate with these conventions instead of duplicating them.

## Options

- A: A separate agent service or package with its own API. Pro: clean
  boundary. Con: new deployment, auth, and build plumbing for a
  single-flagship lab.
- B: Agent code inside the existing server, exposed through the existing
  tRPC router. Pro: reuses auth, guest identity, build, and tests. Con:
  the server grows; boundaries must be kept by folder discipline.
- C: Agent logic in the client with direct model calls. Pro: less server
  code. Con: exposes LLM credentials to the browser. Rejected outright.

## Decision

Option B.

- Procedures live in `server/routers/agent.ts`, registered in the main
  router alongside the existing procedure modules. A separate eval router
  exposes eval run and read procedures, restricted to admin callers and
  never to guests. Run events stream over a Server-Sent Events endpoint
  with the same authorization as reading the run.
- Agent implementation lives under `server/agent/` with subfolders
  `runtime/`, `llm/`, `tools/`, `policy/`, `memory/`,
  `agents/researchCircle/`, `evals/`, `observability/`, and `store/`.
  Provider SDK types stay inside `server/agent/llm/`.
- Shared contracts live in `shared/agent/` (`events.ts`, `tools.ts`,
  `runs.ts`, and per-agent schemas such as `researchCircle.ts`). Tool
  names in `shared/agent/tools.ts` are a public contract; renaming one is
  a breaking change that needs a new ADR.
- Identity reuses the existing model: signed-in users through hosted
  OAuth when available, otherwise the device-local guest identity. Agent
  runs belong to that identity, authorization is checked by owner id, and
  guests get stricter quotas.
- Persistence goes through a store interface; see
  `0002-persistence-store.md`.

## Consequences

Easier: one build, one test suite, one auth model, mock mode with no
extra services. Harder: folder discipline is the only boundary, so
imports from `client/` or `shared/` into `server/agent/` internals must
be rejected in review. The tRPC procedure names become part of the public
surface and should change rarely.

## Verification

Automated tests cover procedure authorization and ownership, the event
stream, and the runtime loop in mock mode. Review checks that no provider
types leak outside `server/agent/llm/` and that no LLM credential reaches
client code.
