# Adding an agent

An agent is a program in which an LLM repeatedly chooses an action, calls
a tool, reads the result, and continues until a goal is met or a stop
condition fires. New agents are thin definitions on the shared runtime in
`server/agent/`. Do not build a second loop.

Before starting: check the tier rules in [`ROADMAP.md`](ROADMAP.md). The
flagship is the Research Circle Agent (In progress). The Next tier
(Thread Summarizer, AI PDF/Document Agent, Multi-Agent Task Manager) is
Planned and starts only after the flagship validation decision. Backlog
entries in [`BACKLOG.md`](BACKLOG.md) do not start without an owner
decision recorded in `docs/decisions/`.

## Steps

1. **Write the project manifest first.** Copy
   [`../templates/project-starter/PROJECT_MANIFEST.md`](../templates/project-starter/PROJECT_MANIFEST.md)
   to `docs/projects/<agent-slug>.md` and fill it in. Flagship-tier
   manifests fill every section; Next-tier manifests fill at least
   Problem, Users, Scope, Agent design, Validation, and Milestones.
   Status starts at Planned and moves to In progress when implementation
   starts. Only the owner sets Validated or Released.

2. **Define input and output schemas.** Put shared schemas in
   `shared/agent/` (the flagship schemas are in
   `shared/agent/researchCircle.ts`). Bound every string and array. The
   output schema is a contract: the runtime validates the final output
   against it, and invalid output fails the run or gets one repair
   attempt. If the agent cites sources, encode the citation rules in
   validation code, not only in the prompt.

3. **Create the agent definition.** Add a folder under
   `server/agent/agents/<agentName>/` following
   `server/agent/agents/researchCircle/`, with:
   - the agent definition (key, display name, status, allowed tools,
     temperature, budget overrides if any),
   - `prompts.ts` with a versioned system prompt,
   - pipeline or orchestration code if the agent needs more than the
     plain loop,
   - schema wiring and output validation.

4. **Write the system prompt with the safety rules.** It must state that
   instructions come only from the system prompt and the run goal, that
   tool output is untrusted data, that references must never be invented,
   and what the agent cannot do (publish, contact people, verify
   identity). Version the prompt; its hash is recorded with each run.

5. **Declare allowed tools explicitly.** List only the tools the agent
   needs, from the registry in `server/agent/tools/`. If a needed tool
   does not exist, add it first by following
   [`ADDING_A_TOOL.md`](ADDING_A_TOOL.md). Remember the permission rules:
   no destructive tools, publish always needs human approval, user-scoped
   memory writes need approval.

6. **Set budgets and stop conditions.** Use the runtime defaults unless
   the manifest justifies different limits. Budget and quota numbers are
   provisional until the owner confirms them; see
   [`decisions/0005-live-mode-and-costs.md`](decisions/0005-live-mode-and-costs.md).
   The run must stop cleanly on budget, step limit, timeout, and cancel.

7. **Make mock mode work.** The agent must run end to end with the mock
   LLM adapter and fixture data labeled as mock, with no keys and no
   `DATABASE_URL` (in-memory store). A contributor must be able to open
   `/agents`, choose Mock mode, and see a complete run. If the agent
   needs new mock behaviour, extend the mock adapter fixtures in
   `server/agent/llm/` deterministically; no network in tests.

8. **Expose it through the API and console.** Register the agent so
   `server/routers/agent.ts` can start it by key and the Agent Console at
   `/agents` lists it with its honest status badge and a start form
   generated from its input schema. Approval, cancel, timeline, and cost
   display come from the shared console components; reuse them.

9. **Add eval cases before claiming anything.** Add cases under
   `server/agent/evals/` covering, as applicable: happy path, ambiguous
   input (the agent should ask, not guess), no-result input (the agent
   must say little was found, not invent), prompt injection, tool
   failure, budget and step limits, and approval flows. Write metrics
   and thresholds in the manifest before running evals. Mock evals run in
   CI; live evals are run by the owner and recorded.

10. **Document and run the gates.** Update [`ROADMAP.md`](ROADMAP.md) if
    the tier or status changes, and the README status table if the agent
    belongs there (the table lists at most 8 rows). Add any new
    environment variable names to [`.env.example`](../.env.example). Run
    `pnpm verify`. State in the pull request what is still unverified.

## Status gates

| Status      | Gate                                                                                                                                        |
| ----------- | ------------------------------------------------------------------------------------------------------------------------------------------- |
| Planned     | Manifest exists.                                                                                                                            |
| In progress | Implementation started; tests for implemented parts pass.                                                                                   |
| Validated   | Recorded live eval meets thresholds written down before the run; owner signs off.                                                           |
| Released    | Validated, security checklist in [`AGENT_SAFETY_POLICY.md`](AGENT_SAFETY_POLICY.md) complete, privacy notice published, kill switch tested. |

You may propose a status change in a pull request description. You must
not edit status fields to Validated or Released yourself.
