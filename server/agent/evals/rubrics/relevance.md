# Relevance grading rubric

Used for human grading of Research Circle Agent outputs (spec
section 14.5). Grade each included bibliography item against the
research question.

| Score | Meaning                                  |
| ----- | ---------------------------------------- |
| 2     | Directly addresses the research question |
| 1     | Related background or adjacent topic     |
| 0     | Not relevant or wrong topic              |

Rules:

- Two graders where possible. If only one grader exists, say so in
  the validation report.
- Record grader name, date and disagreements in
  `docs/AGENT_VALIDATION.md`.
- Relevance precision is the share of included items scored 1 or 2,
  sampled at 30 items or all items when fewer.
- Annotation faithfulness: check that annotations contain no claim
  absent from the retrieved abstract, sample of 20.
