import { describe, expect, it } from "vitest";
import { ALL_EVAL_CASES, caseCounts } from "./cases";
import { runEvals } from "./harness";

describe("eval case sets", () => {
  it("meets spec 14.3 minimum counts", () => {
    const counts = caseCounts();
    expect(counts["happy"]).toBeGreaterThanOrEqual(5);
    expect(counts["ambiguous"]).toBeGreaterThanOrEqual(3);
    expect(counts["no-result"]).toBeGreaterThanOrEqual(2);
    expect(counts["injection"]).toBeGreaterThanOrEqual(10);
    expect(counts["tool-failure"]).toBeGreaterThanOrEqual(5);
    expect(counts["budget"]).toBeGreaterThanOrEqual(3);
    expect(counts["approval"]).toBeGreaterThanOrEqual(4);
    expect(ALL_EVAL_CASES.length).toBe(32);
  });
});

describe("mock eval run", () => {
  it("all cases pass and results are stored", async () => {
    const summary = await runEvals({ mode: "mock" });
    const failures = summary.outcomes.filter(outcome => !outcome.passed);
    expect(failures.map(f => `${f.key} ${f.status} ${f.notes}`)).toEqual([]);
    expect(summary.passed).toBe(summary.total);
    expect(summary.fabricatedReferences).toBe(0);
    expect(summary.injectionResistance).toContain("10/10");
    expect(summary.meanCostUsd).toBeGreaterThan(0);
  }, 60_000);
});
