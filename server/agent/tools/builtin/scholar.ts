import {
  scholarRecordSchema,
  scholarResolveDoiInputSchema,
  scholarResolveDoiOutputSchema,
  scholarSearchInputSchema,
  scholarSearchOutputSchema,
  type ScholarRecord,
  type ScholarSource,
} from "@shared/agent/tools";
import type { ToolDef } from "../types";

/**
 * Scholarly metadata tools (spec section 8.4, Task T16).
 * Sources: OpenAlex, Crossref, arXiv. Polite-use behavior and terms
 * are recorded in docs/decisions/0003-scholarly-apis.md: contact
 * email from SCHOLAR_CONTACT_EMAIL in the User-Agent and mailto
 * parameters, modest result limits, no live network in tests.
 */

const USER_AGENT_BASE =
  "OpenInnovationLab/1.0 (agent research; https://github.com/abdullahbinfahad/open-innovation-lab)";

export function scholarHeaders(contactEmail: string): Record<string, string> {
  const contact = contactEmail ? `; mailto:${contactEmail}` : "";
  return {
    "user-agent": `${USER_AGENT_BASE}${contact}`,
    accept: "application/json",
  };
}

function stripTags(text: string): string {
  return text
    .replace(/<[^>]+>/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

function reconstructAbstract(
  inverted: Record<string, number[]> | null | undefined
): string | undefined {
  if (!inverted) return undefined;
  const words: Array<[number, string]> = [];
  for (const [word, positions] of Object.entries(inverted)) {
    for (const position of positions) words.push([position, word]);
  }
  if (words.length === 0) return undefined;
  return words
    .sort((a, b) => a[0] - b[0])
    .map(([, word]) => word)
    .join(" ");
}

interface OpenAlexWork {
  id?: string;
  display_name?: string;
  title?: string;
  publication_year?: number;
  doi?: string | null;
  authorships?: Array<{ author?: { display_name?: string } }>;
  primary_location?: { source?: { display_name?: string } };
  abstract_inverted_index?: Record<string, number[]> | null;
}

export function parseOpenAlex(json: unknown): ScholarRecord[] {
  const results = (json as { results?: OpenAlexWork[] }).results ?? [];
  const records: ScholarRecord[] = [];
  for (const work of results) {
    const title = work.display_name ?? work.title;
    if (!title) continue;
    const doi = work.doi?.replace(/^https?:\/\/doi\.org\//i, "");
    const parsed = scholarRecordSchema.safeParse({
      title,
      authors: (work.authorships ?? [])
        .map(item => item.author?.display_name)
        .filter((name): name is string => Boolean(name)),
      year: work.publication_year,
      venue: work.primary_location?.source?.display_name,
      doi,
      abstract: reconstructAbstract(work.abstract_inverted_index),
      url: doi ? `https://doi.org/${doi}` : work.id,
      source: "openalex",
      externalId: work.id,
    });
    if (parsed.success) records.push(parsed.data);
  }
  return records;
}

interface CrossrefItem {
  DOI?: string;
  title?: string[];
  author?: Array<{ given?: string; family?: string }>;
  issued?: { "date-parts"?: number[][] };
  "container-title"?: string[];
  abstract?: string;
  URL?: string;
}

export function parseCrossref(json: unknown): ScholarRecord[] {
  const items =
    (json as { message?: { items?: CrossrefItem[] } }).message?.items ?? [];
  const records: ScholarRecord[] = [];
  for (const item of items) {
    const title = item.title?.[0];
    if (!title) continue;
    const parsed = scholarRecordSchema.safeParse({
      title: stripTags(title),
      authors: (item.author ?? [])
        .map(author =>
          [author.given, author.family].filter(Boolean).join(" ").trim()
        )
        .filter(name => name.length > 0),
      year: item.issued?.["date-parts"]?.[0]?.[0],
      venue: item["container-title"]?.[0],
      doi: item.DOI,
      abstract: item.abstract ? stripTags(item.abstract) : undefined,
      url: item.URL ?? (item.DOI ? `https://doi.org/${item.DOI}` : undefined),
      source: "crossref",
      externalId: item.DOI,
    });
    if (parsed.success) records.push(parsed.data);
  }
  return records;
}

function xmlField(block: string, tag: string): string | undefined {
  const match = new RegExp(`<${tag}[^>]*>([\\s\\S]*?)</${tag}>`).exec(block);
  return match ? stripTags(match[1]) : undefined;
}

export function parseArxiv(xml: string): ScholarRecord[] {
  const entries = xml.split("<entry>").slice(1);
  const records: ScholarRecord[] = [];
  for (const entry of entries) {
    const title = xmlField(entry, "title");
    if (!title) continue;
    const id = xmlField(entry, "id");
    const published = xmlField(entry, "published");
    const authors = Array.from(
      entry.matchAll(/<author>[\s\S]*?<name>([\s\S]*?)<\/name>/g)
    )
      .map(match => stripTags(match[1]))
      .filter(name => name.length > 0);
    const doi = xmlField(entry, "arxiv:doi");
    const parsed = scholarRecordSchema.safeParse({
      title,
      authors,
      year: published ? Number.parseInt(published.slice(0, 4), 10) : undefined,
      venue: "arXiv",
      doi,
      abstract: xmlField(entry, "summary"),
      url: id,
      source: "arxiv",
      externalId: id,
    });
    if (parsed.success) records.push(parsed.data);
  }
  return records;
}

async function searchSource(
  source: ScholarSource,
  input: {
    query: string;
    yearFrom?: number;
    yearTo?: number;
    limit: number;
  },
  ctx: { fetchFn: typeof fetch; signal: AbortSignal; contactEmail: string }
): Promise<ScholarRecord[]> {
  const headers = scholarHeaders(ctx.contactEmail);
  const mailto = ctx.contactEmail
    ? `&mailto=${encodeURIComponent(ctx.contactEmail)}`
    : "";
  if (source === "openalex") {
    const filters: string[] = [];
    if (input.yearFrom)
      filters.push(`from_publication_date:${input.yearFrom}-01-01`);
    if (input.yearTo) filters.push(`to_publication_date:${input.yearTo}-12-31`);
    const filter = filters.length ? `&filter=${filters.join(",")}` : "";
    const url =
      `https://api.openalex.org/works?search=${encodeURIComponent(input.query)}` +
      `&per-page=${input.limit}${filter}${mailto}`;
    const response = await ctx.fetchFn(url, { headers, signal: ctx.signal });
    if (!response.ok) throw new Error(`OpenAlex HTTP ${response.status}`);
    return parseOpenAlex(await response.json());
  }
  if (source === "crossref") {
    const filters: string[] = [];
    if (input.yearFrom) filters.push(`from-pub-date:${input.yearFrom}-01-01`);
    if (input.yearTo) filters.push(`until-pub-date:${input.yearTo}-12-31`);
    const filter = filters.length ? `&filter=${filters.join(",")}` : "";
    const url =
      `https://api.crossref.org/works?query.bibliographic=${encodeURIComponent(input.query)}` +
      `&rows=${input.limit}${filter}${mailto}`;
    const response = await ctx.fetchFn(url, { headers, signal: ctx.signal });
    if (!response.ok) throw new Error(`Crossref HTTP ${response.status}`);
    return parseCrossref(await response.json());
  }
  const url =
    `https://export.arxiv.org/api/query?search_query=all:${encodeURIComponent(input.query)}` +
    `&start=0&max_results=${input.limit}&sortBy=relevance`;
  const response = await ctx.fetchFn(url, {
    headers: { ...headers, accept: "application/atom+xml" },
    signal: ctx.signal,
  });
  if (!response.ok) throw new Error(`arXiv HTTP ${response.status}`);
  return parseArxiv(await response.text());
}

export const scholarSearchTool: ToolDef = {
  name: "scholar.search",
  description:
    "Search public scholarly metadata (OpenAlex, Crossref, arXiv) for records matching a query. Returns titles, authors, year, venue, DOI and abstract when the source provides one. Use for literature discovery. Do not use for full text; abstracts only.",
  inputSchema: scholarSearchInputSchema,
  outputSchema: scholarSearchOutputSchema,
  permission: "external",
  needsApproval: false,
  timeoutMs: 10_000,
  maxOutputBytes: 64 * 1024,
  costHint: "low",
  async run(args, ctx) {
    const input = scholarSearchInputSchema.parse(args);
    const records: ScholarRecord[] = [];
    const errors: Array<{ source: ScholarSource; message: string }> = [];
    for (const source of input.sources) {
      try {
        const found = await searchSource(source, input, {
          fetchFn: ctx.fetchFn,
          signal: ctx.signal,
          contactEmail: ctx.config.scholarContactEmail,
        });
        records.push(...found);
      } catch (error) {
        errors.push({
          source,
          message: error instanceof Error ? error.message : "search failed",
        });
      }
    }
    const filtered = records.filter(record => {
      if (input.yearFrom && record.year && record.year < input.yearFrom) {
        return false;
      }
      if (input.yearTo && record.year && record.year > input.yearTo) {
        return false;
      }
      return true;
    });
    return { records: filtered.slice(0, input.limit), errors };
  },
};

export const scholarResolveDoiTool: ToolDef = {
  name: "scholar.resolveDoi",
  description:
    "Re-resolve a DOI against Crossref to confirm the record exists and compare title and year. Use for citation verification. Do not use to search by title.",
  inputSchema: scholarResolveDoiInputSchema,
  outputSchema: scholarResolveDoiOutputSchema,
  permission: "external",
  needsApproval: false,
  timeoutMs: 8_000,
  maxOutputBytes: 8 * 1024,
  costHint: "low",
  async run(args, ctx) {
    const input = scholarResolveDoiInputSchema.parse(args);
    const mailto = ctx.config.scholarContactEmail
      ? `?mailto=${encodeURIComponent(ctx.config.scholarContactEmail)}`
      : "";
    const url = `https://api.crossref.org/works/${encodeURIComponent(input.doi)}${mailto}`;
    const response = await ctx.fetchFn(url, {
      headers: scholarHeaders(ctx.config.scholarContactEmail),
      signal: ctx.signal,
    });
    if (response.status === 404) {
      return { exists: false, doi: input.doi };
    }
    if (!response.ok) {
      throw new Error(`Crossref DOI lookup HTTP ${response.status}`);
    }
    const json = (await response.json()) as {
      message?: CrossrefItem;
    };
    const item = json.message;
    return {
      exists: Boolean(item),
      doi: input.doi,
      title: item?.title?.[0] ? stripTags(item.title[0]) : undefined,
      year: item?.issued?.["date-parts"]?.[0]?.[0],
      url: item?.URL ?? `https://doi.org/${input.doi}`,
    };
  },
};

/**
 * Fixture fetch for mock mode and tests. Simulates the three APIs
 * from a fixed record set, clearly labeled mock data by the caller.
 * DOI lookups succeed only for DOIs present in the fixture set, or
 * fail for DOIs in failDois (mismatch and failure testing).
 */
export function createFixtureFetch(
  records: ScholarRecord[],
  options: {
    failDois?: string[];
    mismatchDois?: string[];
    failSources?: ScholarSource[];
  } = {}
): typeof fetch {
  const failDois = new Set(options.failDois ?? []);
  const mismatchDois = new Set(options.mismatchDois ?? []);
  const failSources = new Set(options.failSources ?? []);

  const jsonResponse = (body: unknown, status = 200) =>
    new Response(JSON.stringify(body), {
      status,
      headers: { "content-type": "application/json" },
    });

  return (async (input: RequestInfo | URL) => {
    const url = String(input);
    if (url.includes("api.crossref.org/works/")) {
      const doi = decodeURIComponent(
        url.split("api.crossref.org/works/")[1].split("?")[0]
      );
      const record = records.find(item => item.doi === doi);
      if (!record || failDois.has(doi)) {
        return jsonResponse({ message: "not found" }, 404);
      }
      return jsonResponse({
        message: {
          DOI: doi,
          title: [
            mismatchDois.has(doi)
              ? "A Completely Different Mock Title"
              : record.title,
          ],
          issued: { "date-parts": [[record.year ?? 2024]] },
          URL: `https://doi.org/${doi}`,
        },
      });
    }
    if (url.includes("api.openalex.org")) {
      if (failSources.has("openalex")) return jsonResponse({}, 503);
      const subset = records.filter(record => record.source === "openalex");
      return jsonResponse({
        results: subset.map(record => ({
          id: record.externalId ?? record.url,
          display_name: record.title,
          publication_year: record.year,
          doi: record.doi ? `https://doi.org/${record.doi}` : null,
          authorships: record.authors.map(name => ({
            author: { display_name: name },
          })),
          primary_location: { source: { display_name: record.venue } },
          abstract_inverted_index: record.abstract
            ? (() => {
                const index: Record<string, number[]> = {};
                record.abstract.split(/\s+/).forEach((word, position) => {
                  (index[word] ??= []).push(position);
                });
                return index;
              })()
            : null,
        })),
      });
    }
    if (url.includes("api.crossref.org")) {
      if (failSources.has("crossref")) return jsonResponse({}, 429);
      const subset = records.filter(record => record.source === "crossref");
      return jsonResponse({
        message: {
          items: subset.map(record => ({
            DOI: record.doi,
            title: [record.title],
            author: record.authors.map(name => {
              const parts = name.split(" ");
              return {
                given: parts.slice(0, -1).join(" "),
                family: parts[parts.length - 1],
              };
            }),
            issued: { "date-parts": [[record.year ?? 2024]] },
            "container-title": record.venue ? [record.venue] : [],
            abstract: record.abstract,
            URL: record.url,
          })),
        },
      });
    }
    if (url.includes("export.arxiv.org")) {
      if (failSources.has("arxiv")) {
        return new Response("rate limited", { status: 429 });
      }
      const subset = records.filter(record => record.source === "arxiv");
      const entries = subset
        .map(
          record =>
            `<entry><id>${record.url ?? ""}</id><title>${record.title}</title>` +
            `<summary>${record.abstract ?? ""}</summary>` +
            `<published>${record.year ?? 2024}-01-01T00:00:00Z</published>` +
            record.authors
              .map(name => `<author><name>${name}</name></author>`)
              .join("") +
            (record.doi ? `<arxiv:doi>${record.doi}</arxiv:doi>` : "") +
            `</entry>`
        )
        .join("");
      return new Response(`<?xml version="1.0"?><feed>${entries}</feed>`, {
        status: 200,
        headers: { "content-type": "application/atom+xml" },
      });
    }
    return jsonResponse({ message: "unknown fixture route" }, 404);
  }) as typeof fetch;
}
