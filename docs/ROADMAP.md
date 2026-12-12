# Roadmap

This roadmap is a public delivery contract rather than a completion claim.
It is organized in tiers so that depth on one flagship agent comes before
breadth across many ideas.

Status meanings:

- **Planned**: idea with a manifest or a roadmap entry. Implementation has
  not started, or has not reached a testable state.
- **In progress**: implementation has started and implemented parts are
  covered by tests.
- **Validated**: recorded evals meet thresholds written down before the
  run, and the owner signs off.
- **Released**: validated, security checklist complete, privacy notice
  published, and available to others with versioned release evidence.

Nothing in this repository is currently Validated or Released.

## Flagship tier

One project gets full depth first.

| Project               | Status      | Scope                                                                                                                                                           |
| --------------------- | ----------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Research Circle Agent | In progress | Given a research question, produce a source-grounded starter package for a research circle: annotated bibliography, research-gap map, and suggested next steps. |

Manifest: [`projects/research-circle-agent.md`](projects/research-circle-agent.md).
The flagship runs on the shared agent runtime described in
[`AGENT_ARCHITECTURE.md`](AGENT_ARCHITECTURE.md). Implementation is
complete and ready for owner validation. It is not validated: a real
scholarly-API pilot run is recorded in
[`RESEARCH_PILOT_REPORT.md`](RESEARCH_PILOT_REPORT.md), but there is no
recorded live-model eval run yet (blocked on hosted LLM credentials)
and no external research circle pilot exists.

## Next tier

Three projects are next, after the flagship passes its validation gates.
They are chosen because they can reuse the agent runtime. All three are
Planned. None is built.

| Project                  | Status  | Scope                                                                                                                                                                |
| ------------------------ | ------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Thread Summarizer        | Planned | Summarize a discussion thread: claims, evidence links, open questions, unresolved disagreements. A channel moderator approves before a summary is shown as official. |
| AI PDF/Document Agent    | Planned | Document assistant for extraction, question answering, and traceable document citations.                                                                             |
| Multi-Agent Task Manager | Planned | Task workspace that coordinates specialized agents with human review.                                                                                                |

Note: Thread Summarizer is a new Next-tier entry. It was not one of the
earlier 30 roadmap projects. AI PDF/Document Agent and Multi-Agent Task
Manager were entries in that roadmap (`shared/roadmap.ts`). See
[`decisions/0004-roadmap-tiers.md`](decisions/0004-roadmap-tiers.md).

## Also in progress

| Project               | Status      | Note                                                                                                                                                                                                                                                                                                                                                                                               |
| --------------------- | ----------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Personal AI Assistant | In progress | Implementation complete, ready for owner validation. Persistent sessions, saved tasks, server-side LLM conversations, task breakdown, and contextual follow-up prompts, covered by router tests with a mocked model. This predates the agent runtime work and continues alongside it. It is not part of the Flagship or Next tier. Evidence: [`ASSISTANT_VALIDATION.md`](ASSISTANT_VALIDATION.md). |

## Backlog tier

All remaining entries from the earlier 30-project roadmap are in
[`BACKLOG.md`](BACKLOG.md): title, category, and a one-line problem, with
no status badges. Backlog entries are ideas, not commitments. Nothing from
the backlog starts before the flagship validation decision, unless the
owner records a change of plan in a decision record.

## Status transition policy

| From        | To          | Required evidence                                                                                                                                                                                                          |
| ----------- | ----------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Planned     | In progress | A completed project manifest and tracked implementation work.                                                                                                                                                              |
| In progress | Validated   | Successful formatting, type checking, tests, production build, every project-specific acceptance criterion, and for agents a recorded eval run meeting thresholds written down before the run. Owner sign-off is required. |
| Validated   | Released    | Version tag, changelog or release notes, published release artifacts or deployment instructions, completed security checklist, and a published privacy notice.                                                             |

A project cannot skip a status or receive a validation label because it
looks complete. Evidence must be available in version history, automated
checks, or attached validation documentation. Only the owner changes a
status to Validated or Released.
