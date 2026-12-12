# Adding a tool

A tool is a typed function an agent may call, with a schema, a permission
level, and a timeout. Tools are the only way an agent can cause effects.
Read [`AGENT_SAFETY_POLICY.md`](AGENT_SAFETY_POLICY.md) before adding one.

## Rules that apply to every tool

- Tools are registered statically in code. No dynamic loading from user
  input or the network.
- Tool names are stable and part of the public contract in
  `shared/agent/tools.ts`. Renaming a tool is a breaking change and needs
  a decision record in `docs/decisions/`.
- Permission levels are `read`, `external`, `write`, `publish`, and
  `destructive`. Do not add destructive tools; agents cannot be granted
  them in this version. `publish` tools always need approval by a named
  human reviewer.
- No tool may accept a URL, file path, or SQL string composed from
  untrusted text without allowlist or schema validation.
- Tool output is untrusted data. It will be truncated, redacted, and
  scanned for prompt injection before the model sees it. Design outputs
  to be small and structured.
- Secrets come from server environment variables only. Never log them,
  return them, or put them in test fixtures.

## Steps

1. **Decide the contract first.** Write down the tool name (dotted, for
   example `source.add`), what it does, when the model must not use it,
   its permission level, whether it needs approval, its timeout, and its
   maximum output size. If the tool calls an external service, check that
   service's terms and rate limits first and record the result in a
   decision record, as in
   [`decisions/0003-scholarly-apis.md`](decisions/0003-scholarly-apis.md).

2. **Add the name and schemas to the shared contract.** In
   `shared/agent/tools.ts`, add the tool name to the tool name union and
   define its input and output Zod schemas. Keep schemas narrow: bounded
   strings, bounded arrays, explicit enums. No `any` at tool boundaries.

3. **Implement the tool.** Create the implementation under
   `server/agent/tools/builtin/`, following the existing builtin tools
   (for example the `source.add`, `memory.search`, and `scholar.search`
   implementations in that folder). A tool definition provides: name,
   description (including when not to use it), input schema, output
   schema, permission, approval behaviour (a boolean or a function of the
   arguments and context), timeout in milliseconds, maximum output bytes,
   and the `run` function. The `run` function receives validated
   arguments and a tool context (run identity, owner identity, store
   access, abort signal). Respect the abort signal and the timeout.

4. **Register it.** Add the tool to the static registry in
   `server/agent/tools/` so the runtime can resolve it by name. Unknown
   tool names fail closed; registration is what makes a name known.

5. **Grant it deliberately.** A tool does nothing until an agent lists it
   in its allowed tools (for the flagship, in
   `server/agent/agents/researchCircle/`). Add it only to agents that
   need it. Adding a tool to an agent changes that agent's risk surface;
   say so in the pull request description.

6. **Handle external calls safely.** For external tools, use recorded
   fixtures in tests; CI must not call the live network. Send polite-use
   identification where the service asks for it (for scholarly APIs, the
   `SCHOLAR_CONTACT_EMAIL` environment variable). For URL fetching, only
   allowlisted hosts are permitted; see the `web.fetch` implementation
   and `server/agent/policy/` allowlist code.

7. **Write the required tests.** Every tool needs at least:
   - one happy-path test,
   - one invalid-arguments test (schema validation rejects the call),
   - one timeout test (the tool exceeds its timeout and the run receives
     a tool error, not a crash).
     Add tests next to the existing tool tests under `server/agent/`. If
     the tool can return attacker-controlled text, add or extend an
     injection case in `server/agent/evals/`.

8. **Document it.** Add the tool to the tool list in
   [`AGENT_ARCHITECTURE.md`](AGENT_ARCHITECTURE.md) if the count or
   surface changes, and to the agent manifest of each agent that uses it
   (for example
   [`projects/research-circle-agent.md`](projects/research-circle-agent.md)).
   If the tool needs a new environment variable, add its name (never a
   value) to [`.env.example`](../.env.example) with a comment.

9. **Run the quality gates.** `pnpm format:check`, `pnpm check`,
   `pnpm test`, and `pnpm build`, or `pnpm verify` for the full sequence.
   Do not disable a failing test to make a gate pass.

## Pull request checklist for a new tool

- Goal, files changed, how it was tested, what is still unverified.
- Permission level and approval behaviour stated, with the reason.
- External service terms and rate limits checked, if applicable.
- No secrets, no `.env` file, no live network calls in tests.
- No status field set to Validated or Released.
