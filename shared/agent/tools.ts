import { z } from "zod";

/**
 * Shared contracts for agent tools (spec section 8).
 * Tool names are part of the public contract. Renaming a tool is a
 * breaking change that needs an ADR (spec section 8.3).
 */

export const permissionValues = [
  "read",
  "write",
  "external",
  "publish",
  "destructive",
] as const;
export const permissionSchema = z.enum(permissionValues);
export type Permission = z.infer<typeof permissionSchema>;

export const TOOL_NAMES = [
  "scholar.search",
  "scholar.resolveDoi",
  "web.fetch",
  "source.add",
  "source.list",
  "memory.search",
  "memory.write",
  "output.saveDraft",
  "human.ask",
  "output.publish",
] as const;
export const toolNameSchema = z.enum(TOOL_NAMES);
export type ToolName = z.infer<typeof toolNameSchema>;

export const scholarSourceValues = ["openalex", "crossref", "arxiv"] as const;
export const scholarSourceSchema = z.enum(scholarSourceValues);
export type ScholarSource = z.infer<typeof scholarSourceSchema>;

/** One retrieved scholarly metadata record (spec section 8.4). */
export const scholarRecordSchema = z.object({
  title: z.string().min(1).max(1000),
  authors: z.array(z.string().max(300)).max(50).default([]),
  year: z.number().int().min(1500).max(2100).optional(),
  venue: z.string().max(500).optional(),
  doi: z.string().max(300).optional(),
  abstract: z.string().max(20000).optional(),
  url: z.string().max(2000).optional(),
  source: scholarSourceSchema,
  externalId: z.string().max(300).optional(),
});
export type ScholarRecord = z.infer<typeof scholarRecordSchema>;

export const scholarSearchInputSchema = z.object({
  query: z.string().trim().min(3).max(500),
  sources: z
    .array(scholarSourceSchema)
    .min(1)
    .max(3)
    .default(["openalex", "crossref"]),
  yearFrom: z.number().int().min(1900).max(2100).optional(),
  yearTo: z.number().int().min(1900).max(2100).optional(),
  limit: z.number().int().min(1).max(25).default(10),
});
export type ScholarSearchInput = z.infer<typeof scholarSearchInputSchema>;

export const scholarSearchOutputSchema = z.object({
  records: z.array(scholarRecordSchema),
  errors: z
    .array(z.object({ source: scholarSourceSchema, message: z.string() }))
    .default([]),
});
export type ScholarSearchOutput = z.infer<typeof scholarSearchOutputSchema>;

export const scholarResolveDoiInputSchema = z.object({
  doi: z
    .string()
    .trim()
    .min(5)
    .max(300)
    .regex(/^10\.\S+\/\S+$/, "Not a DOI"),
});
export type ScholarResolveDoiInput = z.infer<
  typeof scholarResolveDoiInputSchema
>;

export const scholarResolveDoiOutputSchema = z.object({
  exists: z.boolean(),
  doi: z.string(),
  title: z.string().optional(),
  year: z.number().int().optional(),
  url: z.string().optional(),
});
export type ScholarResolveDoiOutput = z.infer<
  typeof scholarResolveDoiOutputSchema
>;

export const webFetchInputSchema = z.object({
  url: z.string().url().max(2000),
});
export type WebFetchInput = z.infer<typeof webFetchInputSchema>;

export const webFetchOutputSchema = z.object({
  status: z.number().int(),
  contentType: z.string(),
  text: z.string(),
  truncated: z.boolean(),
});
export type WebFetchOutput = z.infer<typeof webFetchOutputSchema>;

export const sourceAddInputSchema = z.object({
  record: scholarRecordSchema,
});
export type SourceAddInput = z.infer<typeof sourceAddInputSchema>;

export const sourceAddOutputSchema = z.object({
  sourceId: z.string(),
  duplicate: z.boolean(),
});
export type SourceAddOutput = z.infer<typeof sourceAddOutputSchema>;

export const sourceListInputSchema = z.object({
  filter: z.string().max(200).optional(),
});
export type SourceListInput = z.infer<typeof sourceListInputSchema>;

export const storedSourceSchema = z.object({
  id: z.string(),
  runId: z.string(),
  sourceType: z.string(),
  externalId: z.string().optional(),
  url: z.string().optional(),
  title: z.string(),
  authors: z.array(z.string()),
  year: z.number().int().optional(),
  venue: z.string().optional(),
  doi: z.string().optional(),
  abstract: z.string().optional(),
  retrievedAt: z.string(),
});
export type StoredSource = z.infer<typeof storedSourceSchema>;

export const sourceListOutputSchema = z.object({
  sources: z.array(storedSourceSchema),
});
export type SourceListOutput = z.infer<typeof sourceListOutputSchema>;

export const memoryScopeValues = ["run", "project", "user"] as const;
export const memoryScopeSchema = z.enum(memoryScopeValues);
export type MemoryScope = z.infer<typeof memoryScopeSchema>;

export const memorySearchInputSchema = z.object({
  query: z.string().trim().min(1).max(500),
  scope: memoryScopeSchema.default("user"),
});
export type MemorySearchInput = z.infer<typeof memorySearchInputSchema>;

export const memoryNoteSchema = z.object({
  id: z.string(),
  scope: memoryScopeSchema,
  key: z.string(),
  content: z.string(),
  createdAt: z.string(),
});
export type MemoryNote = z.infer<typeof memoryNoteSchema>;

export const memorySearchOutputSchema = z.object({
  notes: z.array(memoryNoteSchema).max(5),
});
export type MemorySearchOutput = z.infer<typeof memorySearchOutputSchema>;

export const memoryWriteInputSchema = z.object({
  key: z.string().trim().min(1).max(200),
  content: z.string().trim().min(1).max(5000),
  scope: memoryScopeSchema.default("run"),
});
export type MemoryWriteInput = z.infer<typeof memoryWriteInputSchema>;

export const memoryWriteOutputSchema = z.object({ id: z.string() });
export type MemoryWriteOutput = z.infer<typeof memoryWriteOutputSchema>;

export const outputSaveDraftInputSchema = z.object({
  kind: z.string().trim().min(1).max(100),
  content: z.unknown(),
});
export type OutputSaveDraftInput = z.infer<typeof outputSaveDraftInputSchema>;

export const outputSaveDraftOutputSchema = z.object({
  outputId: z.string(),
});
export type OutputSaveDraftOutput = z.infer<typeof outputSaveDraftOutputSchema>;

export const humanAskInputSchema = z.object({
  question: z.string().trim().min(5).max(1000),
  options: z.array(z.string().max(200)).max(6).optional(),
});
export type HumanAskInput = z.infer<typeof humanAskInputSchema>;

export const humanAskOutputSchema = z.object({
  answer: z.string(),
});
export type HumanAskOutput = z.infer<typeof humanAskOutputSchema>;

export const outputPublishInputSchema = z.object({
  outputId: z.string().min(1).max(100),
});
export type OutputPublishInput = z.infer<typeof outputPublishInputSchema>;

export const outputPublishOutputSchema = z.object({
  published: z.boolean(),
  outputId: z.string(),
});
export type OutputPublishOutput = z.infer<typeof outputPublishOutputSchema>;
