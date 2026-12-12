import {
  buildDisclosure,
  DISCLOSURE_PREFIX,
  FORBIDDEN_COVERAGE_WORDS,
  researchCircleOutputSchema,
  type ResearchCircleOutput,
} from "@shared/agent/researchCircle";
import type { ScholarRecord } from "@shared/agent/tools";
import { OutputInvalidError } from "../../runtime/errors";
import type { AgentStore, SourceRecord } from "../../store/types";
import type { DraftValidation } from "../../tools/builtin/output";

/**
 * Research Circle pipeline rules enforced in code (spec 12.3, 12.5).
 * Citations are generated from stored source records, never from
 * model memory. Every bibliography sourceId must exist in this run.
 */

export function citationFromSource(source: SourceRecord): string {
  const authors =
    source.authors.length > 0 ? source.authors.join(", ") : "Unknown authors";
  const year = source.year ? ` (${source.year})` : "";
  const venue = source.venue ? ` ${source.venue}.` : "";
  const doi = source.doi ? ` https://doi.org/${source.doi}` : "";
  return `${authors}${year}. ${source.title}.${venue}${doi}`.trim();
}

export function normalizeTitle(title: string): string {
  return title
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, " ")
    .trim();
}

/** Deduplicate by DOI, then normalized title plus year (12.3 step 4). */
export function deduplicateRecords(records: ScholarRecord[]): {
  unique: ScholarRecord[];
  duplicatesRemoved: number;
} {
  const seen = new Set<string>();
  const unique: ScholarRecord[] = [];
  for (const record of records) {
    const key = record.doi
      ? `doi:${record.doi.toLowerCase()}`
      : `title:${normalizeTitle(record.title)}|${record.year ?? ""}`;
    if (seen.has(key)) continue;
    seen.add(key);
    unique.push(record);
  }
  return { unique, duplicatesRemoved: records.length - unique.length };
}

const LITERATURE_CLAIM =
  /\b(the literature shows|it is well established|studies prove)\b/i;

export async function validateResearchDraft(
  content: unknown,
  store: AgentStore,
  runId: string
): Promise<DraftValidation> {
  const parsed = researchCircleOutputSchema.safeParse(content);
  if (!parsed.success) {
    throw new OutputInvalidError(
      parsed.error.issues.map(
        issue => `${issue.path.join(".")}: ${issue.message}`
      )
    );
  }
  const output: ResearchCircleOutput = parsed.data;
  const problems: string[] = [];

  const coverage = output.coverageStatement.toLowerCase();
  for (const word of FORBIDDEN_COVERAGE_WORDS) {
    if (coverage.includes(word)) {
      problems.push(
        `coverageStatement must not use the word "${word}" (spec 12.5 rule 5)`
      );
    }
  }
  if (!output.disclosure.startsWith(DISCLOSURE_PREFIX)) {
    problems.push("disclosure must start with the mandatory disclosure text");
  }
  if (
    !output.disclosure.includes("Not yet human reviewed") &&
    !output.disclosure.includes("A human reviewed this on")
  ) {
    problems.push("disclosure must state the human review status");
  }

  const sources = await store.listSources(runId);
  const byId = new Map(sources.map(source => [source.id, source]));

  for (const item of output.bibliography) {
    const source = byId.get(item.sourceId);
    if (!source) {
      problems.push(
        `bibliography sourceId ${item.sourceId} does not exist in this run (fabricated reference check)`
      );
      continue;
    }
    if (item.doi && source.doi && item.doi !== source.doi) {
      problems.push(
        `bibliography DOI ${item.doi} does not match stored source DOI ${source.doi}`
      );
    }
    if (item.verification === "verified" && !source.doi) {
      problems.push(
        `source ${item.sourceId} is marked verified but has no DOI`
      );
    }
    if (item.verification === "unverified_no_doi" && source.doi) {
      problems.push(
        `source ${item.sourceId} has a DOI but is marked unverified_no_doi`
      );
    }
    if (!source.abstract && item.annotationBasis === "abstract") {
      problems.push(
        `source ${item.sourceId} has no retrieved abstract; annotationBasis must be metadata_only`
      );
    }
    if (item.annotationBasis === "metadata_only") {
      const sentences = item.annotation
        .split(/[.!?]+/)
        .filter(part => part.trim().length > 0);
      if (sentences.length > 1) {
        problems.push(
          `metadata_only annotation for ${item.sourceId} must be at most one sentence`
        );
      }
    }
    // Citations are regenerated from the stored record (12.5 rule 2).
    item.citation = citationFromSource(source);
    item.doi = source.doi ?? undefined;
  }

  const gapSourceIds = output.gapMap.cells.flatMap(cell => cell.sourceIds);
  for (const sourceId of gapSourceIds) {
    if (!byId.has(sourceId)) {
      problems.push(`gapMap references unknown sourceId ${sourceId}`);
    }
  }

  const allText = [
    ...output.nextSteps,
    ...output.limitations,
    ...output.bibliography.map(item => item.annotation),
  ].join("\n");
  if (LITERATURE_CLAIM.test(allText)) {
    problems.push(
      "output contains an unqualified literature claim; label inferences and cite at least 3 sources"
    );
  }

  if (output.screening.included !== output.bibliography.length) {
    problems.push("screening.included must equal the bibliography length");
  }

  if (problems.length > 0) throw new OutputInvalidError(problems);

  return {
    content: output,
    disclosureText: output.disclosure || buildDisclosure(),
  };
}

/** Draft validator wired into output.saveDraft for this agent. */
export async function researchDraftValidator(
  kind: string,
  content: unknown,
  ctx: { store: AgentStore; runId: string }
): Promise<DraftValidation> {
  if (kind !== "researchCircle") {
    return { content, disclosureText: buildDisclosure() };
  }
  return validateResearchDraft(content, ctx.store, ctx.runId);
}
