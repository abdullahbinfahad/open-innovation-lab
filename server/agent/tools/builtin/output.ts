import { nanoid } from "nanoid";
import { buildDisclosure } from "@shared/agent/researchCircle";
import {
  outputPublishInputSchema,
  outputPublishOutputSchema,
  outputSaveDraftInputSchema,
  outputSaveDraftOutputSchema,
} from "@shared/agent/tools";
import type { AgentStore } from "../../store/types";
import type { ToolDef } from "../types";

/**
 * Output tools (spec sections 8.4, 11.1, 12.3 steps 11 to 13).
 * Drafts are schema validated by an injected validator (the flagship
 * enforces its hard output rules there). Publishing always requires
 * a reviewer approval recorded by the runtime; the tool itself
 * refuses without it, so model text alone can never publish.
 */

export interface DraftValidation {
  content: unknown;
  disclosureText: string;
}

export type DraftValidator = (
  kind: string,
  content: unknown,
  ctx: { store: AgentStore; runId: string }
) => Promise<DraftValidation>;

export const defaultDraftValidator: DraftValidator = async (
  _kind,
  content
) => ({
  content,
  disclosureText: buildDisclosure(),
});

export function createOutputSaveDraftTool(
  validate: DraftValidator = defaultDraftValidator
): ToolDef {
  return {
    name: "output.saveDraft",
    description:
      "Save the structured result as a draft for human review. Content is schema validated; invalid content is rejected with the validation errors. A draft is not published and must not be presented as reviewed.",
    inputSchema: outputSaveDraftInputSchema,
    outputSchema: outputSaveDraftOutputSchema,
    permission: "write",
    needsApproval: false,
    timeoutMs: 10_000,
    maxOutputBytes: 4 * 1024,
    costHint: "free",
    async run(args, ctx) {
      const input = outputSaveDraftInputSchema.parse(args);
      const validated = await validate(input.kind, input.content, {
        store: ctx.store,
        runId: ctx.runId,
      });
      const id = nanoid();
      await ctx.store.addOutput({
        id,
        runId: ctx.runId,
        kind: input.kind,
        content: validated.content,
        reviewStatus: "draft",
        reviewedBy: null,
        reviewedAt: null,
        disclosureText: validated.disclosureText,
        createdAt: new Date(),
      });
      return { outputId: id };
    },
  };
}

export const outputPublishTool: ToolDef = {
  name: "output.publish",
  description:
    "Release a reviewed draft to the circle workspace. Always requires approval by a human with the reviewer role. Never call this to bypass review.",
  inputSchema: outputPublishInputSchema,
  outputSchema: outputPublishOutputSchema,
  permission: "publish",
  needsApproval: true,
  timeoutMs: 5_000,
  maxOutputBytes: 4 * 1024,
  costHint: "free",
  async run(args, ctx) {
    const input = outputPublishInputSchema.parse(args);
    if (!ctx.approval || !ctx.approval.reviewer) {
      throw new Error(
        "output.publish requires a recorded reviewer approval. Refusing."
      );
    }
    const output = await ctx.store.getOutput(input.outputId);
    if (!output || output.runId !== ctx.runId) {
      throw new Error("Output not found in this run.");
    }
    if (output.reviewStatus === "rejected") {
      throw new Error("A rejected output cannot be published.");
    }
    await ctx.store.updateOutput(input.outputId, {
      reviewStatus: "published",
      reviewedBy: ctx.approval.decidedBy,
      reviewedAt: new Date(),
    });
    return { published: true, outputId: input.outputId };
  },
};
