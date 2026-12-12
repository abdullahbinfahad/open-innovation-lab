import type { ResearchCircleInput } from "@shared/agent/researchCircle";
import { OutputInvalidError } from "../../runtime/errors";
import type { AgentDef } from "../../runtime/types";
import {
  RESEARCH_CIRCLE_PROMPT_VERSION,
  RESEARCH_CIRCLE_SYSTEM_PROMPT,
} from "./prompts";
import { researchCircleInputSchema } from "./schema";

/** Flagship agent definition (spec section 12). Status: In progress. */
export const researchCircleAgent: AgentDef = {
  key: "researchCircle",
  name: "Research Circle Agent",
  description:
    "Given a research question, retrieves public scholarly metadata, screens it, verifies DOIs and drafts an annotated bibliography with a gap map for human review. Not a complete review.",
  status: "In progress",
  systemPrompt: RESEARCH_CIRCLE_SYSTEM_PROMPT,
  promptVersion: RESEARCH_CIRCLE_PROMPT_VERSION,
  allowedTools: [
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
  ],
  temperature: 0.2,
  maxParallelTools: 12,
  inputSchema: researchCircleInputSchema,
  goalFromInput: (input: ResearchCircleInput) =>
    [
      `Research question: ${input.question}`,
      input.scopeNotes ? `Scope notes: ${input.scopeNotes}` : "",
      `Year range: ${input.yearFrom ?? "any"} to ${input.yearTo ?? "present"}.`,
      `Maximum sources: ${input.maxSources}.`,
      input.inclusion.length
        ? `Inclusion criteria: ${input.inclusion.join("; ")}.`
        : "",
      input.exclusion.length
        ? `Exclusion criteria: ${input.exclusion.join("; ")}.`
        : "",
      "Produce the starter package and save it with output.saveDraft kind researchCircle.",
    ]
      .filter(Boolean)
      .join("\n"),
  validateFinalOutput: async (_text, helpers) => {
    if (!helpers.savedOutputId) {
      throw new OutputInvalidError([
        "no draft was saved; call output.saveDraft with kind researchCircle before finishing",
      ]);
    }
    return { outputId: helpers.savedOutputId };
  },
};
