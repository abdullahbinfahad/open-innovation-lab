# Research Network pilot: how this lab supports it

The owner has a separate proposal, "A Global Intellectual & Research
Network" (proposal v1.0, 30 November 2026), describing forums, podcasts,
events, research circles, a knowledge library, and a mentor directory,
run by humans with editorial standards.

Decision: the network is not rebuilt inside this repository as a full
social platform. This lab builds agents that assist the network's
workflows, always with a human gate for trust decisions (publication,
verification, moderation outcomes, credentials).

Honest state: there is no external research circle pilot, no partner
organization, and no member group using this software. A maintainer
pilot run against the real Crossref and arXiv APIs is recorded in
[`RESEARCH_PILOT_REPORT.md`](RESEARCH_PILOT_REPORT.md) (OpenAlex was
rate limited); that is tool evidence, not a pilot with people. The
flagship Research Circle Agent is In progress, implementation complete,
ready for owner validation, and not validated. Live mode is off by
default and no live-model eval has been recorded. Everything below that
sounds like a network is planned, not real.

## Mapping: proposal pillars to agent work

| Proposal section | Pillar                  | Agent assistance (allowed)                                                                  | Must remain human                                   | Build priority                                |
| ---------------- | ----------------------- | ------------------------------------------------------------------------------------------- | --------------------------------------------------- | --------------------------------------------- |
| 5.1              | Topic forums            | Thread summaries, tag suggestions, flagging posts for moderator attention                   | Moderation outcomes, appeals, channel rules         | Later (Thread Summarizer, Next tier, Planned) |
| 5.2              | Podcasts and interviews | Guest background brief from public sources, question drafts, transcript cleanup, show notes | Guest consent, final claims check, publication      | Later (Planned)                               |
| 5.3              | Events                  | Post-event summary, reference list, follow-up thread draft                                  | Speaker consent, publishing recordings              | Later (Planned)                               |
| 5.4              | Research circles        | Literature search, annotated bibliography, gap map, next steps                              | Scope, conclusions, outputs sign-off by coordinator | Flagship (Research Circle Agent, In progress) |
| 5.5              | Knowledge library       | Auto-tagging, duplicate detection, related-item links                                       | Editorial approval, corrections                     | Later (Planned)                               |
| 5.6              | Mentor directory        | Opt-in matching suggestions                                                                 | Any contact; safeguarding rules; privacy            | Not scheduled                                 |
| 4                | Verified profiles       | Collect submitted evidence into a checklist                                                 | Verification decision                               | Never automated                               |
| 7                | Editorial standards     | Check a draft against the standards and list gaps                                           | Acceptance                                          | Optional later                                |
| 10               | KPIs                    | Compute metrics from stored data                                                            | Interpretation and target setting                   | Later (Planned)                               |

Rules carried over from the proposal into the agent policy:

- Do not imply a member is a professor, researcher, or institutional
  representative without checking (proposal section 4).
- Do not claim partnerships until both sides agreed (proposal section
  12). No partnership is claimed anywhere in this repository.
- Require AI-use disclosure and keep humans responsible for accuracy and
  citations (proposal section 7). See
  [`AGENT_SAFETY_POLICY.md`](AGENT_SAFETY_POLICY.md).
- Prefer a small, carefully moderated pilot over a broad launch
  (proposal section 1).

## What is real today

Covered by automated tests, in mock mode unless stated otherwise:

- The agent runtime: loop, budgets, permissions, approval pause and
  resume, cancellation, quotas, kill switch.
- Mock and host LLM adapters. Live mode exists behind configuration but
  is off by default and not validated.
- The 10 builtin tools, including scholarly search and DOI resolution,
  allowlist-only web fetch, and approval-gated publish.
- The Research Circle Agent end to end in mock mode, with fixture records
  labeled as mock data.
- An eval harness with 36 cases, including 14 prompt injection cases.
- The Agent Console at `/agents` and the tRPC plus Server-Sent Events
  API.

## What is planned, not real

- A validated flagship. This needs a recorded live eval meeting
  thresholds written down before the run, plus owner sign-off.
- Any real research circle: no coordinator, no members, no circle has
  used an output.
- Thread Summarizer and every other Next or Backlog agent. They are
  Planned and not built.
- Forums, podcasts, events, a knowledge library, a mentor directory, and
  verified profiles. None of these exist in this repository, and the
  social platform itself is a non-goal here.
- A reviewer team. The owner is the first and only reviewer for the
  publish flow.
- An external pilot with real participants. The recorded pilot was run
  by the maintainer agent against public APIs, with no participants.
- MySQL-backed persistence proven in CI. CI uses the in-memory store.

## Pilot plan (8 weeks, if the owner has real participants)

This is a plan with estimates for one developer working part-time
alongside coursework. It is not a schedule commitment, and weeks 7 to 8
depend on real participants existing, which is the owner's task to
recruit. Adjust after the first two weeks of actual progress.

| Week   | Deliverable                                              | Evidence                                   |
| ------ | -------------------------------------------------------- | ------------------------------------------ |
| 1 to 2 | Agent runtime and mock mode working                      | Passing runtime tests                      |
| 3 to 4 | Research Circle Agent live mode behind a flag            | Recorded runs on 5 questions               |
| 5      | Human review flow for outputs                            | Reviewer decisions stored                  |
| 6      | Validation report                                        | Validation record filled with real numbers |
| 7 to 8 | One real research circle (4 to 8 people) uses the output | Coordinator feedback, issues list          |

Gates before any pilot with real people:

1. The security checklist in
   [`AGENT_SAFETY_POLICY.md`](AGENT_SAFETY_POLICY.md) evaluated, with
   remaining items accepted by the owner or closed.
2. A recorded live eval for the flagship, with honest results, including
   failures.
3. A named human reviewer with agreed availability. The owner is the
   first reviewer.
4. Privacy arrangements reviewed before collecting member data,
   including retention (90 day default) and the delete-my-runs procedure
   in the README privacy notice. Local counsel review is recommended;
   this document is not legal advice.
5. AI disclosure on every output, and a report-an-error route with
   recorded corrections.

If participants cannot be recruited, the honest outcome is to keep the
flagship In progress, record that demand is not yet evidenced, and not
claim a pilot.
