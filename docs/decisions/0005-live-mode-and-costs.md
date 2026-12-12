# ADR 0005: Live mode default and cost controls

Date: 2026-12-12
Status: Accepted

## Context

Live mode calls a real hosted LLM and real scholarly APIs. It costs
money, can be abused by anonymous guests, and has not been validated: no
live eval run has been recorded. At the same time, the runtime needs
budget, quota, and price numbers in code so that limits are enforced and
cost is estimated per run. Those numbers cannot be derived from
measurement yet, because no measured live runs exist.

## Options

- A: Live mode on by default once the code exists. Pro: demonstrates the
  real thing. Con: unvalidated behaviour and uncontrolled spend in
  public.
- B: Live mode off by default, mock mode default, provisional limits in
  code, owner enables live mode after measurement and checklist review.
  Pro: safe default, honest status. Con: visitors see fixture data,
  labeled as mock.
- C: No budgets until live mode launches. Pro: less code. Con: the
  controls would be untested exactly when they start to matter.

## Decision

Option B.

- `AGENT_MODE_DEFAULT=mock` is the default. Mock mode uses the
  deterministic mock adapter and fixture records labeled as mock data,
  needs no keys, and needs no `DATABASE_URL` (in-memory store).
- Live mode is enabled only by explicit owner configuration, after the
  security checklist in `docs/AGENT_SAFETY_POLICY.md` is evaluated and a
  live eval is recorded. The kill switch `AGENTS_ENABLED=false` blocks
  starting runs immediately in any mode.
- Budget and quota numbers in code and docs are provisional. Provisional
  defaults include per-run limits (steps, tool calls, prompt and
  completion tokens, estimated cost, wall clock), guest quota
  (`AGENT_GUEST_RUNS_PER_DAY`, provisional 5), signed-in user quota
  (`AGENT_USER_RUNS_PER_DAY`, provisional 30), one concurrent run per
  user, and an owner-set global daily spend cap
  (`AGENT_DAILY_SPEND_CAP_USD`). Every document that states these numbers
  labels them provisional.
- The price table used to estimate cost is provisional. It lives in
  configuration, not scattered through code, and each entry should carry
  its source and date. Estimated cost is an estimate; it is not a bill
  and must not be presented as measured spend.
- The owner confirms the real limits after cost measurement (below) and
  records the confirmed values by updating this record.

## Cost measurement method (T13)

When the owner is ready to measure:

1. Pick the 5 happy-path research questions used for evals, across at
   least 3 fields.
2. Run each question in live mode at least twice, with the owner as
   reviewer, recording run id, model name, prompt version hash, steps,
   tool calls, prompt and completion tokens, estimated cost from the
   price table, and wall clock.
3. Compare estimated cost against the hosted provider's actual usage or
   billing record for the same period. Correct the price table if the
   estimate is off, and note the correction and date here.
4. Report mean and p95 estimated cost per run, and steps per run.
5. The owner then sets: per-run cost limit for guests and for signed-in
   users, daily quotas, and the global daily spend cap, in real currency
   terms the owner accepts. Update this record and the safety policy
   table, removing the provisional label only from numbers the owner
   confirmed.
6. Record the measurement in the validation record. Until then, cost
   claims in docs stay labeled provisional or estimate.

Mock-priced runs (mock adapter with the provisional price table) can
exercise the accounting code, but they measure nothing about real cost
and must not be reported as cost evidence.

## Consequences

Easier: safe public default, contributors need no keys, cost controls are
tested before they matter. Harder: the flagship cannot be called
Validated on mock evidence, and someone must do the measurement work
before live mode opens. That is the intended gate.

## Verification

Automated tests cover budget enforcement, quota refusal, and the kill
switch in mock mode. Live verification is the measurement procedure above
plus a recorded live eval; neither has happened yet, and the docs say so.
