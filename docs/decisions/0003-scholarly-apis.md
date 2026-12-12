# ADR 0003: Scholarly APIs (OpenAlex, Crossref, arXiv)

Date: 2026-12-12
Status: Accepted, pending owner re-verification before public live launch

## Context

The Research Circle Agent retrieves public scholarly metadata and
re-resolves DOIs to verify citations. The candidate sources are OpenAlex,
Crossref, and the arXiv API. Each has its own terms, rate limits, and
polite-use requirements. This record states what the implementation
assumes and what must be checked again.

Important: this record is knowledge-based. It was written from general
knowledge of these public APIs, not from a fresh reading of each
service's current terms on the date above. The owner must re-verify the
current terms, rate limits, and attribution requirements of all three
services before a public live launch, and update this record with the
date and source of that check.

## Options

- A: OpenAlex only. Pro: one integration. Con: coverage gaps, and DOI
  verification is stronger with a second source.
- B: OpenAlex, Crossref, and arXiv behind one `scholar.search` tool,
  with `scholar.resolveDoi` for verification. Pro: broad coverage across
  journals and preprints, independent DOI check. Con: three sets of
  terms and limits to respect.
- C: A commercial bibliographic database. Pro: curated data. Con: cost,
  licensing, and a barrier to open-source reproduction.

## Decision

Option B, with these usage rules:

### OpenAlex

- Free to use without an API key for basic access.
- Polite pool: identify the client with a contact email, sent as the
  `mailto` parameter and in the `User-Agent` header, using the
  `SCHOLAR_CONTACT_EMAIL` environment variable. Polite-pool requests get
  better rate treatment than anonymous ones.
- Respect the published rate limits; keep request volume low (the agent
  budget already caps tool calls per run) and back off on rate-limit
  responses instead of retrying aggressively.
- Attribute OpenAlex as a data source in outputs where its records are
  used.

### Crossref

- Metadata is openly reusable; the REST API is free without a key.
- Polite pool: send the contact email via the `mailto` parameter and a
  `User-Agent` header that identifies the application and the contact,
  using `SCHOLAR_CONTACT_EMAIL`.
- Respect rate limits and any `Retry-After` guidance; cache DOI
  resolutions within a run instead of re-asking.
- `scholar.resolveDoi` uses Crossref (and OpenAlex where useful) to
  confirm a DOI exists and that title and year match the stored record.

### arXiv API

- Use the official arXiv API for metadata search. Do not scrape arXiv web
  pages.
- Follow the API terms of use, including the guidance to wait at least
  3 seconds between requests. The tool must space arXiv requests
  accordingly and must not parallelize them.
- Attribute arXiv as the source for records it returns, and link to the
  arXiv record rather than redistributing full text. This agent uses
  metadata and abstracts only; it does not fetch or store PDFs.
- Note that arXiv records are preprints and may not be peer reviewed.
  Outputs must not imply otherwise.

### Rules for all three

- Metadata and abstracts only. No paywalled full text, no bypassing
  access controls.
- Every retrieved record is stored with its source, external id (DOI or
  arXiv id), URL, and retrieval time, so citations trace back to a
  stored record.
- Tests use recorded fixtures. CI makes no live network calls to these
  APIs, so CI results say nothing about current API availability or
  terms.
- If a service's terms change or access is revoked, disable that source
  in configuration and record the change here. The agent must degrade to
  the remaining sources and say so in its coverage statement.

## Consequences

Easier: no API keys to manage, reproducible for contributors, citation
verification is independent of the model. Harder: rate limits cap
throughput (acceptable for a research circle starter package), and terms
compliance is an ongoing owner responsibility, not a one-time check.

## Verification

Fixture-based tool tests cover request shaping (including polite-use
identification), response parsing, deduplication, and DOI mismatch
handling. Before public live launch, the owner re-reads each service's
current terms and rate limits, confirms the contact email, runs a small
live retrieval, and updates this record with what was checked and when.
