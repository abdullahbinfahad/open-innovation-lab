# ADR 0004: Roadmap tiers

Date: 2026-12-12
Status: Accepted

## Context

The repository published a 30-project roadmap (`shared/roadmap.ts`) while
one project, the Personal AI Assistant, was In progress and the rest were
Planned. A catalog that wide with that little implemented weakens
credibility and conflicts with the repository's own evidence-before-claims
principle. The agent conversion builds one shared runtime and one
flagship agent first, so the roadmap is restructured into tiers.

## Options

- A: Keep the 30-project list as the public roadmap. Pro: no churn. Con:
  keeps implying 30 commitments that are not staffed.
- B: Delete the unbuilt entries. Pro: maximally honest. Con: loses the
  recorded ideas and their scope notes.
- C: Tier the roadmap: one Flagship, three Next, the rest in a backlog
  file with no status badges. Pro: honest about focus, keeps the ideas.
  Con: the public catalog shrinks, which is the point.

## Decision

Option C.

- Flagship (1): Research Circle Agent, In progress. It is new work from
  the conversion spec, built on the shared agent runtime.
- Next (3), all Planned, chosen because they can reuse the runtime:
  - Thread Summarizer. This is a new entry from the conversion spec
    (section 12.7). It was not one of the old 30 roadmap projects. It
    summarizes a discussion thread (claims, evidence links, open
    questions, unresolved disagreements) with a moderator approval gate,
    which maps to the Research Network forum pillar.
  - AI PDF/Document Agent. This exists in `shared/roadmap.ts` (release
    order 24): extraction, question answering, and traceable document
    citations.
  - Multi-Agent Task Manager. This exists in `shared/roadmap.ts`
    (release order 15): a task workspace coordinating specialized agents
    with human review.
- Personal AI Assistant stays In progress, outside the tiers. It predates
  the agent runtime work and continues alongside it. Its status is not
  changed by this restructure.
- Backlog (27): every remaining entry from the old 30 goes to
  `docs/BACKLOG.md` with title, category, and a one-line problem from its
  roadmap summary, and no status badges. The arithmetic: 30 entries,
  minus Personal AI Assistant, AI PDF/Document Agent, and Multi-Agent
  Task Manager, leaves 27 backlog entries. Thread Summarizer is not
  subtracted because it was never in the 30.
- Nothing from the backlog, and nothing in the Next tier, starts before
  the flagship validation decision, unless the owner records a change of
  plan in a new decision record.
- No project is marked Validated or Released by this restructure. Current
  statuses are only In progress and Planned.

`shared/roadmap.ts` remains the machine-readable record of the old 30
entries. The tier documents (`docs/ROADMAP.md`, `docs/BACKLOG.md`, and
the README status table) are the public statement of focus. If the two
disagree about status, the tier documents win and the data file should be
corrected.

## Consequences

Easier: a visitor can see what is actually being built, and the flagship
gets full depth. Harder: backlog ideas may go stale, and promoting one
requires a manifest and an owner decision, which is intentional friction.

## Verification

The README status table lists at most 8 rows and matches
`docs/ROADMAP.md`. `docs/BACKLOG.md` contains 27 entries and no status
badges. Statuses everywhere are In progress or Planned only.
