import { describe, expect, it } from "vitest";
import { researchCircleOutputSchema } from "@shared/agent/researchCircle";
import { loadAgentConfig } from "../config";
import { MockLlmAdapter } from "../llm/mockAdapter";
import { AgentService } from "../service";
import { MemoryAgentStore } from "../store/memoryStore";
import { researchCircleMockScript } from "../agents/researchCircle/mockScenario";

const owner = { ownerId: "user:1", ownerKind: "user" as const, reviewer: true };
const guest = {
  ownerId: "guest:abc",
  ownerKind: "guest" as const,
  reviewer: false,
};
const input = {
  question:
    "How does model predictive control handle input constraints on embedded hardware?",
  maxSources: 8,
  inclusion: [],
  exclusion: [],
  language: "en" as const,
};

function service(store = new MemoryAgentStore()) {
  return new AgentService({
    store,
    config: loadAgentConfig({ AGENTS_ENABLED: "true" }),
    sleep: async () => {},
  });
}

describe("flagship mock end-to-end", () => {
  it("produces a schema-valid draft with verified sources", async () => {
    const svc = service();
    const result = await svc.startAndWait(
      owner,
      "researchCircle",
      input,
      "mock"
    );
    expect(result.status).toBe("succeeded");
    const detail = await svc.getDetail(owner, result.runId);
    expect(detail.sources.length).toBeGreaterThan(0);
    expect(detail.outputs).toHaveLength(1);
    expect(detail.outputs[0].reviewStatus).toBe("draft");
    const output = researchCircleOutputSchema.parse(detail.outputs[0].content);
    expect(output.bibliography.length).toBe(detail.sources.length);
    const sourceIds = new Set(detail.sources.map(s => s.id));
    for (const item of output.bibliography) {
      expect(sourceIds.has(item.sourceId)).toBe(true);
      expect(item.citation).toContain("Mock");
    }
    expect(output.coverageStatement.toLowerCase()).not.toContain("systematic");
    expect(detail.run.spent.steps).toBeGreaterThan(0);
    expect(detail.toolCalls.every(call => call.permission)).toBe(true);
  });

  it("rejects a draft citing a fabricated source", async () => {
    const store = new MemoryAgentStore();
    const script = researchCircleMockScript(input);
    const svc = new AgentService({
      store,
      config: loadAgentConfig({}),
      sleep: async () => {},
      adapterOverride: new MockLlmAdapter((req, index) => {
        const turn =
          typeof script === "function"
            ? script(req, index)
            : { text: "done", toolCalls: [] };
        const save = turn.toolCalls?.find(
          call => call.name === "output.saveDraft"
        );
        if (save) {
          const args = save.args as {
            content: { bibliography: Array<{ sourceId: string }> };
          };
          args.content.bibliography[0].sourceId = "src_fabricated000000000";
        }
        return turn;
      }),
    });
    const result = await svc.startAndWait(
      owner,
      "researchCircle",
      input,
      "mock"
    );
    expect(result.status).not.toBe("succeeded");
    const detail = await svc.getDetail(owner, result.runId);
    expect(detail.outputs).toHaveLength(0);
  });
});

describe("approvals", () => {
  it("clarification pause, resume, and idempotent decide", async () => {
    const store = new MemoryAgentStore();
    const svc = new AgentService({
      store,
      config: loadAgentConfig({}),
      sleep: async () => {},
      adapterOverride: new MockLlmAdapter(
        researchCircleMockScript(input, {
          askFirst: "Which constraint type matters most?",
        })
      ),
    });
    const paused = await svc.startAndWait(
      owner,
      "researchCircle",
      input,
      "mock"
    );
    expect(paused.status).toBe("awaiting_approval");
    expect(paused.approvalId).toBeTruthy();
    const decided = await svc.decide(owner, paused.approvalId!, "approved", {
      answer: "Input constraints",
    });
    expect(decided.status).toBe("succeeded");
    const again = await svc.decide(owner, paused.approvalId!, "approved", {
      answer: "Input constraints",
    });
    expect(again.status).toBe("approved");
    const detail = await svc.getDetail(owner, paused.runId);
    expect(detail.outputs).toHaveLength(1);
  });

  it("pending approval survives a service restart (same store)", async () => {
    const store = new MemoryAgentStore();
    const first = new AgentService({
      store,
      config: loadAgentConfig({}),
      sleep: async () => {},
      adapterOverride: new MockLlmAdapter(
        researchCircleMockScript(input, { askFirst: "Which scope?" })
      ),
    });
    const paused = await first.startAndWait(
      owner,
      "researchCircle",
      input,
      "mock"
    );
    expect(paused.status).toBe("awaiting_approval");
    // New service instance, same store: simulates a server restart.
    const second = service(store);
    const decided = await second.decide(owner, paused.approvalId!, "approved", {
      answer: "Narrow scope",
    });
    expect(decided.status).toBe("succeeded");
  });

  it("publish requires reviewer approval; rejection keeps draft unpublished", async () => {
    const store = new MemoryAgentStore();
    const script = researchCircleMockScript(input, {
      extraTurns: [
        {
          text: "Requesting publication.",
          toolCalls: [
            {
              name: "memory.write",
              args: { key: "k", content: "c", scope: "user" },
            },
          ],
        },
      ],
    });
    const svc = new AgentService({
      store,
      config: loadAgentConfig({}),
      sleep: async () => {},
      adapterOverride: new MockLlmAdapter(script),
    });
    const paused = await svc.startAndWait(
      guest,
      "researchCircle",
      input,
      "mock"
    );
    expect(paused.status).toBe("awaiting_approval");
    const rejected = await svc.decide(guest, paused.approvalId!, "rejected");
    expect(rejected.status).toBe("succeeded");
    const detail = await svc.getDetail(guest, paused.runId);
    expect(detail.outputs[0].reviewStatus).toBe("draft");
  });

  it("review flow: guest cannot review, reviewer can approve", async () => {
    const svc = service();
    const result = await svc.startAndWait(
      owner,
      "researchCircle",
      input,
      "mock"
    );
    const detail = await svc.getDetail(owner, result.runId);
    const outputId = detail.outputs[0].id;
    await expect(svc.reviewOutput(guest, outputId, "approved")).rejects.toThrow(
      /reviewer/
    );
    await svc.reviewOutput(owner, outputId, "approved");
    const after = await svc.getDetail(owner, result.runId);
    expect(after.outputs[0].reviewStatus).toBe("approved");
  });
});

describe("runtime failure modes", () => {
  it("step limit stops cleanly", async () => {
    const svc = new AgentService({
      store: new MemoryAgentStore(),
      config: loadAgentConfig({}),
      sleep: async () => {},
      limitsOverride: { maxSteps: 2 },
    });
    const result = await svc.startAndWait(
      owner,
      "researchCircle",
      input,
      "mock"
    );
    expect(result.status).toBe("step_limit");
  });

  it("cancel while awaiting approval", async () => {
    const svc = new AgentService({
      store: new MemoryAgentStore(),
      config: loadAgentConfig({}),
      sleep: async () => {},
      adapterOverride: new MockLlmAdapter(
        researchCircleMockScript(input, { askFirst: "Which scope?" })
      ),
    });
    const paused = await svc.startAndWait(
      owner,
      "researchCircle",
      input,
      "mock"
    );
    const cancelled = await svc.cancel(owner, paused.runId);
    expect(cancelled.status).toBe("cancelled");
    const detail = await svc.getDetail(owner, paused.runId);
    expect(detail.run.status).toBe("cancelled");
  });

  it("ownership: another guest cannot read the run", async () => {
    const svc = service();
    const result = await svc.startAndWait(
      owner,
      "researchCircle",
      input,
      "mock"
    );
    await expect(svc.getDetail(guest, result.runId)).rejects.toThrow(
      /Not your run/
    );
  });

  it("delete my runs removes owned data", async () => {
    const svc = service();
    await svc.startAndWait(owner, "researchCircle", input, "mock");
    const deleted = await svc.deleteMyRuns(owner);
    expect(deleted.deleted).toBe(1);
    expect(await svc.list(owner)).toHaveLength(0);
  });
});
