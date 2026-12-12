import { describe, expect, it } from "vitest";
import { runEventSchema } from "./events";
import {
  buildDisclosure,
  researchCircleInputSchema,
  researchCircleOutputSchema,
} from "./researchCircle";
import { defaultLimits, emptySpent, limitsSchema } from "./runs";
import {
  scholarResolveDoiInputSchema,
  scholarSearchInputSchema,
  TOOL_NAMES,
  toolNameSchema,
} from "./tools";

describe("shared agent contracts", () => {
  it("has exactly the 10 catalog tools", () => {
    expect(TOOL_NAMES).toHaveLength(10);
    expect(toolNameSchema.parse("scholar.search")).toBe("scholar.search");
    expect(toolNameSchema.safeParse("shell.exec").success).toBe(false);
  });

  it("applies provisional budget defaults per owner kind", () => {
    expect(defaultLimits("guest").maxCostUsd).toBe(0.5);
    expect(defaultLimits("user").maxCostUsd).toBe(2.0);
    expect(defaultLimits("user").maxSteps).toBe(12);
    expect(limitsSchema.parse(defaultLimits("guest"))).toBeTruthy();
    expect(emptySpent().steps).toBe(0);
  });

  it("validates scholar tool inputs", () => {
    const parsed = scholarSearchInputSchema.parse({ query: "pid control" });
    expect(parsed.limit).toBe(10);
    expect(parsed.sources).toEqual(["openalex", "crossref"]);
    expect(
      scholarSearchInputSchema.safeParse({ query: "x", limit: 99 }).success
    ).toBe(false);
    expect(
      scholarResolveDoiInputSchema.safeParse({ doi: "not-a-doi" }).success
    ).toBe(false);
    expect(
      scholarResolveDoiInputSchema.parse({ doi: "10.1000/xyz123" }).doi
    ).toBe("10.1000/xyz123");
  });

  it("validates run events", () => {
    const event = runEventSchema.parse({
      type: "run.started",
      runId: "r1",
      at: new Date().toISOString(),
    });
    expect(event.type).toBe("run.started");
    expect(
      runEventSchema.safeParse({ type: "run.exploded", runId: "r1" }).success
    ).toBe(false);
  });

  it("validates research circle input defaults and bounds", () => {
    const input = researchCircleInputSchema.parse({
      question: "How does model predictive control handle constraints?",
    });
    expect(input.maxSources).toBe(20);
    expect(input.language).toBe("en");
    expect(
      researchCircleInputSchema.safeParse({ question: "too short" }).success
    ).toBe(false);
  });

  it("rejects research output missing mandatory sections", () => {
    expect(
      researchCircleOutputSchema.safeParse({ question: "q" }).success
    ).toBe(false);
  });

  it("builds the mandatory disclosure text", () => {
    expect(buildDisclosure()).toContain("Drafted with AI assistance.");
    expect(buildDisclosure()).toContain("Not yet human reviewed.");
    expect(buildDisclosure("2026-12-12")).toContain(
      "A human reviewed this on 2026-12-12."
    );
  });
});
