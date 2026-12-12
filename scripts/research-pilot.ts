import { loadAgentConfig } from "../server/agent/config";
import { deduplicateRecords } from "../server/agent/agents/researchCircle/pipeline";
import { MemoryAgentStore } from "../server/agent/store/memoryStore";
import type { ToolCtx } from "../server/agent/tools/types";
import {
  scholarResolveDoiTool,
  scholarSearchTool,
} from "../server/agent/tools/builtin/scholar";
import type { ScholarRecord, ScholarSearchOutput } from "@shared/agent/tools";

/**
 * Real scholarly-API pilot runner. Uses the repository's own
 * scholar.search and scholar.resolveDoi tools against the live
 * public OpenAlex, Crossref and arXiv APIs. No model is involved:
 * screening below is a transparent keyword rule run by the
 * maintainer, not human relevance grading and not a live-model
 * evaluation. Usage:
 *   ./node_modules/.bin/tsx scripts/research-pilot.ts
 * Prints one JSON object with the recorded evidence.
 */

const QUESTION =
  "How does model predictive control handle input constraints on embedded hardware?";
const QUERIES = [
  "model predictive control input constraints embedded",
  "embedded model predictive control real-time constraints",
  "explicit model predictive control constrained embedded systems",
];
const SOURCES = ["openalex", "crossref", "arxiv"] as const;
const PER_SOURCE_LIMIT = 10;

const ctx: ToolCtx = {
  runId: "research-pilot",
  ownerId: "maintainer",
  ownerKind: "user",
  store: new MemoryAgentStore(),
  config: loadAgentConfig(process.env),
  signal: AbortSignal.timeout(60_000),
  fetchFn: fetch,
  counters: { humanAsks: 0 },
};

function screen(record: ScholarRecord): { include: boolean; reason: string } {
  const text = `${record.title} ${record.abstract ?? ""}`.toLowerCase();
  const mpc = text.includes("model predictive control") || /\bmpc\b/.test(text);
  const constraint = text.includes("constraint");
  const embedded =
    text.includes("embedded") ||
    text.includes("real-time") ||
    text.includes("real time") ||
    text.includes("microcontroller") ||
    text.includes("fpga");
  if (mpc && constraint && embedded)
    return {
      include: true,
      reason:
        "Title/abstract mention MPC, constraints, and embedded or real-time context.",
    };
  if (mpc && constraint)
    return {
      include: true,
      reason:
        "Title/abstract mention MPC and constraints; embedded context not explicit.",
    };
  return {
    include: false,
    reason: `Missing ${!mpc ? "MPC" : "constraint"} signal in title/abstract.`,
  };
}

async function main() {
  const startedAt = new Date().toISOString();
  const perSource: Record<
    string,
    { retrieved: number; errors: string[]; queries: number }
  > = {};
  const all: ScholarRecord[] = [];
  for (const source of SOURCES) {
    perSource[source] = { retrieved: 0, errors: [], queries: 0 };
    for (const query of QUERIES) {
      perSource[source].queries += 1;
      const out = (await scholarSearchTool.run(
        { query, sources: [source], limit: PER_SOURCE_LIMIT },
        ctx
      )) as ScholarSearchOutput;
      perSource[source].retrieved += out.records.length;
      perSource[source].errors.push(
        ...out.errors.map(error => `${query}: ${error.message}`)
      );
      all.push(...out.records);
    }
  }

  const { unique, duplicatesRemoved } = deduplicateRecords(all);
  const screened = unique.map(record => ({ record, ...screen(record) }));
  const included = screened.filter(item => item.include);
  const excluded = screened.filter(item => !item.include);

  const doiChecks = [];
  for (const item of included.filter(entry => entry.record.doi).slice(0, 8)) {
    try {
      const resolved = (await scholarResolveDoiTool.run(
        { doi: item.record.doi },
        ctx
      )) as { exists: boolean; title?: string; year?: number };
      const titleMatch =
        resolved.title
          ?.toLowerCase()
          .replace(/[^a-z0-9]+/g, " ")
          .trim() ===
        item.record.title
          .toLowerCase()
          .replace(/[^a-z0-9]+/g, " ")
          .trim();
      doiChecks.push({
        doi: item.record.doi,
        exists: resolved.exists,
        titleMatch,
        yearMatch:
          resolved.year === undefined || item.record.year === undefined
            ? null
            : resolved.year === item.record.year,
        resolvedTitle: resolved.title,
        resolvedYear: resolved.year,
      });
    } catch (error) {
      doiChecks.push({
        doi: item.record.doi,
        exists: false,
        error: error instanceof Error ? error.message : "lookup failed",
      });
    }
  }

  console.log(
    JSON.stringify(
      {
        question: QUESTION,
        startedAt,
        finishedAt: new Date().toISOString(),
        queries: QUERIES,
        perSourceLimit: PER_SOURCE_LIMIT,
        perSource,
        retrievedTotal: all.length,
        duplicatesRemoved,
        uniqueTotal: unique.length,
        includedCount: included.length,
        excludedCount: excluded.length,
        withAbstract: unique.filter(record => record.abstract).length,
        withDoi: unique.filter(record => record.doi).length,
        included: included.map(item => ({
          title: item.record.title,
          authors: item.record.authors.slice(0, 4),
          year: item.record.year,
          venue: item.record.venue,
          doi: item.record.doi,
          source: item.record.source,
          url: item.record.url,
          hasAbstract: Boolean(item.record.abstract),
          reason: item.reason,
        })),
        excludedSample: excluded.slice(0, 5).map(item => ({
          title: item.record.title,
          year: item.record.year,
          source: item.record.source,
          reason: item.reason,
        })),
        doiChecks,
      },
      null,
      2
    )
  );
}

main().catch(error => {
  console.error(error instanceof Error ? error.message : error);
  process.exitCode = 1;
});
