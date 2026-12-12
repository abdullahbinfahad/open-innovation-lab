import { describe, expect, it } from "vitest";
import { agentRouter, evalRouter } from "./agent";
import { setAgentStoreForTests } from "../agent/store";
import { MemoryAgentStore } from "../agent/store/memoryStore";

function ctx(user: { id: number; role: string } | null) {
  return {
    req: { headers: {}, socket: { remoteAddress: "127.0.0.1" } },
    res: {},
    user,
  } as never;
}

const guestId = "guestworkspace1234567890";

describe("agent API", () => {
  it("lists agents with mock default", async () => {
    setAgentStoreForTests(new MemoryAgentStore());
    const caller = agentRouter.createCaller(ctx(null));
    const out = await caller.agents({});
    expect(out.agents[0].key).toBe("researchCircle");
    expect(out.agents[0].status).toBe("In progress");
    expect(out.modeDefault).toBe("mock");
  });

  it("guest can start a mock run and read it back; others cannot", async () => {
    setAgentStoreForTests(new MemoryAgentStore());
    const caller = agentRouter.createCaller(ctx(null));
    const { runId } = await caller.start({
      guestId,
      agentKey: "researchCircle",
      mode: "mock",
      input: {
        question:
          "How does model predictive control handle input constraints on embedded hardware?",
        maxSources: 8,
      },
    });
    expect(runId).toBeTruthy();
    // Background run: poll until terminal.
    let status = "";
    for (let i = 0; i < 50; i += 1) {
      const detail = await caller.get({ guestId, runId });
      status = detail.run.status;
      if (["succeeded", "failed"].includes(status)) break;
      await new Promise(resolve => setTimeout(resolve, 20));
    }
    expect(status).toBe("succeeded");
    await expect(
      caller.get({ guestId: "otherguestworkspace12345", runId })
    ).rejects.toThrow();
    const list = await caller.list({ guestId });
    expect(list.runs).toHaveLength(1);
  });

  it("eval procedures are admin only", async () => {
    const guestCaller = evalRouter.createCaller(ctx(null));
    await expect(
      guestCaller.run({ agentKey: "researchCircle", mode: "mock" })
    ).rejects.toThrow();
    const userCaller = evalRouter.createCaller(ctx({ id: 2, role: "user" }));
    await expect(userCaller.get({ evalRunId: "x" })).rejects.toThrow();
  });

  it("unauthenticated without guest id is rejected", async () => {
    const caller = agentRouter.createCaller(ctx(null));
    await expect(caller.list({})).rejects.toThrow();
  });
});
