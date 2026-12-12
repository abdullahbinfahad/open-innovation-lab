import { describe, expect, it } from "vitest";
import { loadAgentConfig } from "../config";
import { MemoryAgentStore } from "../store/memoryStore";
import type { AgentStore } from "../store/types";
import { createBuiltinTools } from "./builtin";
import { MOCK_FIXTURE_RECORDS } from "../agents/researchCircle/fixtures";
import { createFixtureFetch } from "./builtin/scholar";
import { runToolWithTimeout, ToolRegistry } from "./registry";
import type { ToolCtx, ToolDef } from "./types";

function makeCtx(overrides: Partial<ToolCtx> = {}): ToolCtx {
  return {
    runId: "run-test",
    ownerId: "user:1",
    ownerKind: "user",
    store: new MemoryAgentStore(),
    config: loadAgentConfig({
      SCHOLAR_CONTACT_EMAIL: "lab@example.org",
      WEB_FETCH_ALLOWLIST: "example.com",
    }),
    signal: new AbortController().signal,
    fetchFn: createFixtureFetch(MOCK_FIXTURE_RECORDS),
    counters: { humanAsks: 0 },
    ...overrides,
  };
}

function tool(name: string): ToolDef {
  const found = createBuiltinTools().find(item => item.name === name);
  if (!found) throw new Error(`missing tool ${name}`);
  return found;
}

function hangingStore(): AgentStore {
  const base = new MemoryAgentStore();
  return new Proxy(base, {
    get(target, prop) {
      const value = Reflect.get(target, prop);
      if (typeof value === "function") {
        return () => new Promise(() => {});
      }
      return value;
    },
  }) as AgentStore;
}

describe("tool registry", () => {
  it("registers the 10 catalog tools and rejects destructive ones", () => {
    const registry = new ToolRegistry().registerAll(createBuiltinTools());
    expect(registry.names()).toHaveLength(10);
    expect(registry.get("shell.exec")).toBeUndefined();
    expect(registry.schemasFor(["scholar.search"])).toHaveLength(1);
    expect(() =>
      registry.register({
        ...tool("source.list"),
        name: "danger.delete",
        permission: "destructive",
      })
    ).toThrow(/cannot hold/);
  });
});

describe("scholar tools", () => {
  it("searches fixture records across sources", async () => {
    const ctx = makeCtx();
    const out = (await tool("scholar.search").run(
      {
        query: "predictive control",
        sources: ["openalex", "crossref", "arxiv"],
        limit: 25,
      },
      ctx
    )) as { records: unknown[]; errors: unknown[] };
    expect(out.records.length).toBeGreaterThan(0);
    expect(out.errors).toEqual([]);
  });

  it("records per-source errors instead of failing the call", async () => {
    const ctx = makeCtx({
      fetchFn: createFixtureFetch(MOCK_FIXTURE_RECORDS, {
        failSources: ["openalex"],
      }),
    });
    const out = (await tool("scholar.search").run(
      { query: "control", sources: ["openalex", "crossref"], limit: 10 },
      ctx
    )) as { errors: Array<{ source: string }> };
    expect(out.errors.map(e => e.source)).toContain("openalex");
  });

  it("rejects invalid search args at the schema", () => {
    expect(
      tool("scholar.search").inputSchema.safeParse({ query: "x", limit: 99 })
        .success
    ).toBe(false);
  });

  it("resolves a fixture DOI and reports missing DOIs", async () => {
    const ctx = makeCtx();
    const found = (await tool("scholar.resolveDoi").run(
      { doi: "10.5555/mock.fixture.001" },
      ctx
    )) as { exists: boolean; title?: string };
    expect(found.exists).toBe(true);
    expect(found.title).toContain("Mock fixture");
    const missing = (await tool("scholar.resolveDoi").run(
      { doi: "10.5555/mock.fixture.999" },
      ctx
    )) as { exists: boolean };
    expect(missing.exists).toBe(false);
    expect(
      tool("scholar.resolveDoi").inputSchema.safeParse({ doi: "nope" }).success
    ).toBe(false);
  });

  it("times out on a hanging fetch", async () => {
    const ctx = makeCtx({ fetchFn: (() => new Promise(() => {})) as never });
    await expect(
      runToolWithTimeout(
        tool("scholar.search"),
        { query: "control systems", sources: ["openalex"], limit: 5 },
        ctx,
        20
      )
    ).rejects.toThrow(/timeout/);
    await expect(
      runToolWithTimeout(
        tool("scholar.resolveDoi"),
        { doi: "10.5555/mock.fixture.001" },
        ctx,
        20
      )
    ).rejects.toThrow(/timeout/);
  });
});

describe("web.fetch", () => {
  it("rejects non-allowlisted hosts", async () => {
    await expect(
      tool("web.fetch").run({ url: "https://evil.example.net/x" }, makeCtx())
    ).rejects.toThrow(/allowlist/i);
    expect(
      tool("web.fetch").inputSchema.safeParse({ url: "not a url" }).success
    ).toBe(false);
  });

  it("fetches allowlisted pages as text with truncation flag", async () => {
    const fetchFn = (async () =>
      new Response("<html><body><h1>Hello</h1><p>World</p></body></html>", {
        status: 200,
        headers: { "content-type": "text/html" },
      })) as typeof fetch;
    const out = (await tool("web.fetch").run(
      { url: "https://example.com/page" },
      makeCtx({ fetchFn })
    )) as { status: number; text: string };
    expect(out.status).toBe(200);
    expect(out.text).toContain("Hello");
    expect(out.text).not.toContain("<h1>");
  });

  it("times out on a hanging fetch", async () => {
    const ctx = makeCtx({ fetchFn: (() => new Promise(() => {})) as never });
    await expect(
      runToolWithTimeout(
        tool("web.fetch"),
        { url: "https://example.com/slow" },
        ctx,
        20
      )
    ).rejects.toThrow(/timeout/);
  });
});

describe("source, memory, output, human tools", () => {
  it("source.add deduplicates and source.list returns evidence", async () => {
    const ctx = makeCtx();
    const record = MOCK_FIXTURE_RECORDS[0];
    const first = (await tool("source.add").run({ record }, ctx)) as {
      sourceId: string;
      duplicate: boolean;
    };
    const second = (await tool("source.add").run({ record }, ctx)) as {
      duplicate: boolean;
    };
    expect(first.sourceId).toMatch(/^src_/);
    expect(second.duplicate).toBe(true);
    const list = (await tool("source.list").run({}, ctx)) as {
      sources: unknown[];
    };
    expect(list.sources).toHaveLength(1);
    expect(
      tool("source.add").inputSchema.safeParse({ record: { title: "" } })
        .success
    ).toBe(false);
  });

  it("memory write and search, user scope needs approval", async () => {
    const ctx = makeCtx();
    const write = tool("memory.write");
    expect(
      typeof write.needsApproval === "function" &&
        write.needsApproval({ scope: "user" } as never, ctx)
    ).toBe(true);
    await write.run(
      { key: "topic", content: "predictive control notes", scope: "user" },
      ctx
    );
    const out = (await tool("memory.search").run(
      { query: "predictive control", scope: "user" },
      ctx
    )) as { notes: unknown[] };
    expect(out.notes).toHaveLength(1);
    expect(
      tool("memory.write").inputSchema.safeParse({ key: "", content: "" })
        .success
    ).toBe(false);
  });

  it("output.saveDraft stores a draft; publish refuses without reviewer approval", async () => {
    const ctx = makeCtx();
    const saved = (await tool("output.saveDraft").run(
      { kind: "note", content: { hello: "world" } },
      ctx
    )) as { outputId: string };
    expect(saved.outputId).toBeTruthy();
    await expect(
      tool("output.publish").run({ outputId: saved.outputId }, ctx)
    ).rejects.toThrow(/reviewer approval/);
    const published = (await tool("output.publish").run(
      { outputId: saved.outputId },
      {
        ...ctx,
        approval: {
          approvalId: "a1",
          decidedBy: "user:1",
          reviewer: true,
        },
      }
    )) as { published: boolean };
    expect(published.published).toBe(true);
    expect(
      tool("output.publish").inputSchema.safeParse({ outputId: "" }).success
    ).toBe(false);
  });

  it("human.ask is runtime-handled and schema validated", async () => {
    await expect(
      tool("human.ask").run({ question: "Which scope?" }, makeCtx())
    ).rejects.toThrow(/runtime approval flow/);
    expect(
      tool("human.ask").inputSchema.safeParse({ question: "hi" }).success
    ).toBe(false);
  });

  it("store-backed tools time out on a hanging store", async () => {
    const ctx = makeCtx({ store: hangingStore() });
    const cases: Array<[string, unknown]> = [
      ["source.add", { record: MOCK_FIXTURE_RECORDS[0] }],
      ["source.list", {}],
      ["memory.search", { query: "control", scope: "user" }],
      ["memory.write", { key: "k", content: "c", scope: "run" }],
      ["output.saveDraft", { kind: "note", content: {} }],
      ["output.publish", { outputId: "x" }],
    ];
    for (const [name, args] of cases) {
      const approvalCtx =
        name === "output.publish"
          ? {
              ...ctx,
              approval: {
                approvalId: "a",
                decidedBy: "user:1",
                reviewer: true,
              },
            }
          : ctx;
      await expect(
        runToolWithTimeout(tool(name), args as never, approvalCtx, 20)
      ).rejects.toThrow(/timeout/);
    }
  });
});
