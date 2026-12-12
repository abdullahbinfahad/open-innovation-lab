# Research pilot report: real scholarly APIs

Run: 2026-12-12T03:07:32.316Z to 2026-12-12T03:07:52.179Z (UTC), by the maintainer agent.
Runner: `scripts/research-pilot.ts`, using the repository tools
`scholar.search` and `scholar.resolveDoi` and the pipeline
deduplication code, against the live public APIs. No model was
involved. Screening was a transparent keyword rule (below), not
human relevance grading and not a live-model evaluation. No
external researchers participated; this is a maintainer pilot run,
not a research circle pilot.

Question: How does model predictive control handle input constraints on embedded hardware?

Queries (limit 10 per source per query):

- model predictive control input constraints embedded
- embedded model predictive control real-time constraints
- explicit model predictive control constrained embedded systems

## Retrieval

| Source   | Queries | Records retrieved | Errors                                                                                                                                                                                                                                |
| -------- | ------- | ----------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| openalex | 3       | 0                 | model predictive control input constraints embedded: OpenAlex HTTP 429; embedded model predictive control real-time constraints: OpenAlex HTTP 429; explicit model predictive control constrained embedded systems: OpenAlex HTTP 429 |
| crossref | 3       | 26                | none                                                                                                                                                                                                                                  |
| arxiv    | 3       | 30                | none                                                                                                                                                                                                                                  |

Total retrieved: 56. Duplicates removed by DOI,
then normalized title plus year: 11. Unique
records: 45, of which 20 carried an
abstract and 38 carried a DOI. OpenAlex returned HTTP 429
(rate limited) for every query, and again on a single retry about
40 seconds later, so this pilot has no OpenAlex coverage. That
failure was recorded by the tool, not hidden.

## Screening

Rule: include when title or abstract mentions model predictive
control (or MPC) and constraints; embedded or real-time context
noted when present. This rule is crude by design and its misses
are visible below.

Included: 16. Excluded: 29.

### Included records

1. Hai-Tao Zhang (2011). Model Predictive Control for Block-oriented Nonlinear Systems with Input Constraints. DOI: 10.5772/17752. Source: crossref. Abstract retrieved: no.
2. Metehan Yayla, Ali Turker Kutay (2017). Adaptive Model Predictive Control of Uncertain Systems with Input Constraints. DOI: 10.2514/6.2017-1494. Source: crossref. Abstract retrieved: no.
3. Nana Zhu, Lifang Zhou, Jianfeng Li (2009). Multivariable model predictive control for integrating processes with input constraints. DOI: 10.1109/ccdc.2009.5192429. Source: crossref. Abstract retrieved: no.
4. W.P. Heath, Guang Li (2010). Multipliers for model predictive control with structured input constraints. DOI: 10.1016/j.automatica.2010.01.020. Source: crossref. Abstract retrieved: no.
5. Vu Trieu Minh, Nitin Afzulpurkar (2008). ROBUST MODEL PREDICTIVE CONTROL FOR INPUT SATURATED AND SOFTENED STATE CONSTRAINTS. DOI: 10.1111/j.1934-6093.2005.tb00241.x. Source: crossref. Abstract retrieved: no.
6. Jinfeng Liu, David Munoz de la Pena, Panagiotis D. Christofides (2009). Distributed model predictive control of nonlinear systems with input constraints. DOI: 10.1109/acc.2009.5160095. Source: crossref. Abstract retrieved: no.
7. Michael Muehlebach, Raffaello D'Andrea (2016). Parametrized infinite-horizon model predictive control for linear time-invariant systems with input and state constraints. DOI: 10.1109/acc.2016.7525321. Source: crossref. Abstract retrieved: no.
8. Weilin Yang, Gang Feng, TieJun Zhang (2013). Robust model predictive control of uncertain linear systems with persistent disturbances and input constraints. DOI: 10.23919/ecc.2013.6669673. Source: crossref. Abstract retrieved: no.
9. Yufeng Wei, Zhi Yuan, Zifan Zou (2026). Real-Time Iteration Nonlinear Model Predictive Control for Offshore Wind Turbines: Coordinated Power Tracking with Embedded Electrical Constraints. DOI: 10.3390/electronics15194543. Source: crossref. Abstract retrieved: yes.
10. Zhenwu Shi, Fumin Zhang (2016). Model predictive control under timing constraints induced by controller area networks. DOI: 10.1007/s11241-016-9263-2. Source: crossref. Abstract retrieved: no.
11. Johannes Handler, Matthew Harker, Gerhard Rath, Mathias Rollett (2023). Noniterative Model Predictive Control with Soft Input Constraints for Real-Time Trajectory Tracking. DOI: 10.23919/acc55779.2023.10156191. Source: crossref. Abstract retrieved: no.
12. Faiq Ghawash, Morten Hovd, Brad Schofield (2025). Model predictive control of switched affine systems with dwell time constraints-Efficient formulation, approximation and embedded implementation. DOI: 10.1016/j.ejcon.2025.101347. Source: crossref. Abstract retrieved: no.
13. Roya Khalili-Amirabadi, Mohsen Jalaeian-Farimani, Mahdi Ghane (2026). Model Predictive Control of Wind Turbines: A Model-Oriented Review of Prediction Models, Control Objectives, and Nonlinear Aerodynamic Formulations. DOI: 10.65098/jimcs.01.2026.35.41. Source: arxiv. Abstract retrieved: yes.
14. Ian McInerney, Lucian Nita, Yuanbo Nie, Alberto Oliveri (2021). Towards a Framework for Nonlinear Predictive Control using Derivative-Free Optimization. DOI: 10.1016/j.ifacol.2021.08.558. Source: arxiv. Abstract retrieved: yes.
15. Andrew Knyazev, Alexander Malyshev (2015). Preconditioning for continuation model predictive control. DOI: 10.1016/j.ifacol.2015.11.282. Source: arxiv. Abstract retrieved: yes.
16. Minh Dang Doan, Tamás Keviczky, Bart De Schutter (2011). A distributed optimization-based approach for hierarchical model predictive control of large-scale systems with coupled dynamics and constraints. No DOI in record. Source: arxiv. Abstract retrieved: yes.

### Excluded examples (rule misses worth noting)

- Efficient Nonlinear Model Predictive Path Integral Control for Stochastic Systems considering Input Constraints (2023, crossref): Missing MPC signal in title/abstract.
- Real Time Embedded Target Application of MPC (2018, crossref): Missing constraint signal in title/abstract.
- A Real-Time Gradient Method for Nonlinear Model Predictive Control (2012, crossref): Missing constraint signal in title/abstract.
- &amp;#x03BC;AO-MPC: A free code generation tool for embedded real-time linear model predictive control (2013, crossref): Missing constraint signal in title/abstract.
- Embedded Real-Time Nonlinear Model Predictive Flight Control for Energy-Efficient UAS (2024, crossref): Missing MPC signal in title/abstract.

Several excluded records are plainly relevant to embedded MPC; the
keyword rule excluded them because the constraint signal was absent
from the retrieved title and abstract. Relevance precision is
therefore not claimed from this run; human grading against the
rubric in `server/agent/evals/rubrics/relevance.md` is still owed.

## DOI verification

Checked the first 8 included records with a DOI by
re-resolving each DOI against Crossref: 8/8 existed
with matching title and year.

| DOI                                | Exists | Title match | Year match |
| ---------------------------------- | ------ | ----------- | ---------- |
| 10.5772/17752                      | True   | True        | True       |
| 10.2514/6.2017-1494                | True   | True        | True       |
| 10.1109/ccdc.2009.5192429          | True   | True        | True       |
| 10.1016/j.automatica.2010.01.020   | True   | True        | True       |
| 10.1111/j.1934-6093.2005.tb00241.x | True   | True        | True       |
| 10.1109/acc.2009.5160095           | True   | True        | True       |
| 10.1109/acc.2016.7525321           | True   | True        | True       |
| 10.23919/ecc.2013.6669673          | True   | True        | True       |

## What this proves and does not prove

- Proves: live Crossref and arXiv search through the repository
  tools, deduplication, recorded per-source failures, and DOI
  re-resolution with title and year comparison on real records.
- Does not prove: OpenAlex behavior (rate limited), live model
  behavior, relevance quality, annotation faithfulness, or any
  external user value. No research circle has used an output.

Titles above are reproduced from API metadata with punctuation
normalized. Reproduce with:

```bash
./node_modules/.bin/tsx scripts/research-pilot.ts
```
