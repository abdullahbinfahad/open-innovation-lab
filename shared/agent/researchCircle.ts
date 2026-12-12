import { z } from "zod";

/**
 * Research Circle Agent input and output contracts (spec 12.2 and 12.4).
 * Kept in shared/ so the client start form and the server pipeline use
 * exactly the same schemas. The server re-exports them from
 * server/agent/agents/researchCircle/schema.ts.
 */

export const researchCircleInputSchema = z.object({
  question: z.string().trim().min(20).max(500),
  scopeNotes: z.string().max(1000).optional(),
  yearFrom: z.number().int().min(1900).max(2100).optional(),
  yearTo: z.number().int().min(1900).max(2100).optional(),
  maxSources: z.number().int().min(5).max(40).default(20),
  inclusion: z.array(z.string().max(200)).max(8).default([]),
  exclusion: z.array(z.string().max(200)).max(8).default([]),
  language: z.enum(["en"]).default("en"),
  circleId: z.string().max(100).optional(),
});
export type ResearchCircleInput = z.infer<typeof researchCircleInputSchema>;

export const verificationValues = [
  "verified",
  "unverified_no_doi",
  "mismatch",
] as const;

export const bibliographyItemSchema = z.object({
  sourceId: z.string().min(1),
  citation: z.string().min(1).max(2000),
  doi: z.string().max(300).optional(),
  verification: z.enum(verificationValues),
  annotation: z.string().min(1).max(4000),
  annotationBasis: z.enum(["abstract", "metadata_only"]),
  relevance: z.enum(["high", "medium", "low"]),
});
export type BibliographyItem = z.infer<typeof bibliographyItemSchema>;

export const researchCircleOutputSchema = z.object({
  question: z.string().min(1).max(500),
  generatedAt: z.string().min(1),
  coverageStatement: z.string().min(20).max(2000),
  searchLog: z
    .array(
      z.object({
        query: z.string().min(1).max(500),
        source: z.string().min(1).max(100),
        resultCount: z.number().int().nonnegative(),
      })
    )
    .min(1)
    .max(30),
  screening: z.object({
    retrieved: z.number().int().nonnegative(),
    duplicatesRemoved: z.number().int().nonnegative(),
    included: z.number().int().nonnegative(),
    excluded: z.number().int().nonnegative(),
  }),
  bibliography: z.array(bibliographyItemSchema).max(40),
  gapMap: z.object({
    themes: z.array(z.string().max(200)).max(12),
    methods: z.array(z.string().max(200)).max(12),
    cells: z
      .array(
        z.object({
          theme: z.string().max(200),
          method: z.string().max(200),
          count: z.number().int().nonnegative(),
          sourceIds: z.array(z.string()).max(40),
        })
      )
      .max(144),
    notFoundInRetrievedSet: z.array(z.string().max(500)).max(12),
  }),
  nextSteps: z.array(z.string().min(1).max(1000)).min(3).max(5),
  limitations: z.array(z.string().min(1).max(1000)).min(2).max(10),
  disclosure: z.string().min(20).max(2000),
});
export type ResearchCircleOutput = z.infer<typeof researchCircleOutputSchema>;

/** Words the coverage statement must never use (spec 12.5 rule 5). */
export const FORBIDDEN_COVERAGE_WORDS = [
  "comprehensive",
  "exhaustive",
  "systematic",
] as const;

export const DISCLOSURE_PREFIX = "Drafted with AI assistance.";

export function buildDisclosure(reviewedOn?: string): string {
  const review = reviewedOn
    ? `A human reviewed this on ${reviewedOn}.`
    : "Not yet human reviewed.";
  return (
    `${DISCLOSURE_PREFIX} Sources were retrieved from public scholarly ` +
    `records and checked by DOI where available. ${review}`
  );
}
