import { createHash } from "node:crypto";
import {
  sourceAddInputSchema,
  sourceAddOutputSchema,
  sourceListInputSchema,
  sourceListOutputSchema,
  type ScholarRecord,
  type StoredSource,
} from "@shared/agent/tools";
import type { SourceRecord } from "../../store/types";
import type { ToolDef } from "../types";

/**
 * Evidence source tools (spec section 8.4). Source ids are
 * deterministic per run and record identity (DOI, else normalized
 * title and year), which makes deduplication and mock scenarios
 * reproducible.
 */

export function sourceIdFor(runId: string, record: ScholarRecord): string {
  const identity = record.doi
    ? `doi:${record.doi.toLowerCase()}`
    : `title:${record.title.toLowerCase().replace(/\s+/g, " ").trim()}|${record.year ?? ""}`;
  const digest = createHash("sha256")
    .update(`${runId}|${identity}`)
    .digest("hex")
    .slice(0, 20);
  return `src_${digest}`;
}

export function toStoredSource(record: SourceRecord): StoredSource {
  return {
    id: record.id,
    runId: record.runId,
    sourceType: record.sourceType,
    externalId: record.externalId ?? undefined,
    url: record.url ?? undefined,
    title: record.title,
    authors: record.authors,
    year: record.year ?? undefined,
    venue: record.venue ?? undefined,
    doi: record.doi ?? undefined,
    abstract: record.abstract ?? undefined,
    retrievedAt: record.retrievedAt.toISOString(),
  };
}

export const sourceAddTool: ToolDef = {
  name: "source.add",
  description:
    "Store one retrieved scholarly record as evidence for this run and return its sourceId. Only store records returned by scholar.search in this run. Citations in the final output must reference these sourceIds.",
  inputSchema: sourceAddInputSchema,
  outputSchema: sourceAddOutputSchema,
  permission: "write",
  needsApproval: false,
  timeoutMs: 5_000,
  maxOutputBytes: 4 * 1024,
  costHint: "free",
  async run(args, ctx) {
    const input = sourceAddInputSchema.parse(args);
    const id = sourceIdFor(ctx.runId, input.record);
    const existing = await ctx.store.getSource(id);
    if (existing && existing.runId === ctx.runId) {
      return { sourceId: id, duplicate: true };
    }
    await ctx.store.addSource({
      id,
      runId: ctx.runId,
      sourceType: input.record.source,
      externalId: input.record.externalId ?? input.record.doi ?? null,
      url: input.record.url ?? null,
      title: input.record.title,
      authors: input.record.authors,
      year: input.record.year ?? null,
      venue: input.record.venue ?? null,
      doi: input.record.doi ?? null,
      abstract: input.record.abstract ?? null,
      raw: input.record,
      retrievedAt: new Date(),
    });
    return { sourceId: id, duplicate: false };
  },
};

export const sourceListTool: ToolDef = {
  name: "source.list",
  description:
    "List evidence sources collected in this run, with their sourceIds. Use before writing the final output so every citation references a stored source.",
  inputSchema: sourceListInputSchema,
  outputSchema: sourceListOutputSchema,
  permission: "read",
  needsApproval: false,
  timeoutMs: 5_000,
  maxOutputBytes: 64 * 1024,
  costHint: "free",
  async run(args, ctx) {
    const input = sourceListInputSchema.parse(args ?? {});
    const sources = await ctx.store.listSources(ctx.runId);
    const filtered = input.filter
      ? sources.filter(source =>
          source.title.toLowerCase().includes(input.filter!.toLowerCase())
        )
      : sources;
    return { sources: filtered.map(toStoredSource) };
  },
};
