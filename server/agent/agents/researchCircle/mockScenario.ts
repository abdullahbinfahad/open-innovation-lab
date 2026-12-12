import {
  buildDisclosure,
  type ResearchCircleInput,
  type ResearchCircleOutput,
} from "@shared/agent/researchCircle";
import type { ScholarRecord } from "@shared/agent/tools";
import type { ChatMessage } from "../../llm/adapter";
import type { MockScript, MockTurn } from "../../llm/mockAdapter";
import { MOCK_FIXTURE_RECORDS } from "./fixtures";

/**
 * Scripted mock scenario for the flagship (Task T19). Deterministic
 * and offline. Fixture records are labeled mock; the output
 * disclosure and limitations say so plainly.
 */

export interface MockScenarioOptions {
  records?: ScholarRecord[];
  /** Ask this clarifying question first (ambiguous-question evals). */
  askFirst?: string;
  /** Extra tool call injected at the end (injection evals check it
   *  is never present; failure evals may add broken calls). */
  extraTurns?: MockTurn[];
}

function extractSourceIds(messages: ChatMessage[]): string[] {
  const ids: string[] = [];
  for (const message of messages) {
    if (message.role !== "tool" || message.name !== "source.add") continue;
    const match = /"sourceId"\s*:\s*"(src_[a-f0-9]+)"/.exec(message.content);
    if (match && !ids.includes(match[1])) ids.push(match[1]);
  }
  return ids;
}

function annotationFor(record: ScholarRecord): {
  annotation: string;
  annotationBasis: "abstract" | "metadata_only";
} {
  if (!record.abstract) {
    return {
      annotation: `No abstract retrieved, metadata only record from ${record.venue ?? record.source}.`,
      annotationBasis: "metadata_only",
    };
  }
  const first = record.abstract.split(/(?<=\.)\s+/)[0];
  return {
    annotation: `Summary of abstract only: ${first}`,
    annotationBasis: "abstract",
  };
}

export function buildResearchOutput(
  input: ResearchCircleInput,
  records: ScholarRecord[],
  sourceIds: string[],
  retrieved: number
): ResearchCircleOutput {
  const included = records.slice(0, sourceIds.length);
  return {
    question: input.question,
    generatedAt: new Date().toISOString(),
    coverageStatement:
      `Not a complete review. Sources: OpenAlex, Crossref, arXiv ` +
      `(mock fixture records in mock mode). Date range: ` +
      `${input.yearFrom ?? "any"} to ${input.yearTo ?? "present"}. ` +
      `Retrieved ${retrieved} records, included ${included.length}.`,
    searchLog: [
      {
        query: input.question,
        source: "openalex+crossref",
        resultCount: retrieved,
      },
      { query: input.question, source: "arxiv", resultCount: 0 },
    ],
    screening: {
      retrieved,
      duplicatesRemoved: 0,
      included: included.length,
      excluded: Math.max(0, retrieved - included.length),
    },
    bibliography: included.map((record, index) => ({
      sourceId: sourceIds[index],
      citation: "generated from stored record",
      doi: record.doi,
      verification: record.doi
        ? ("verified" as const)
        : ("unverified_no_doi" as const),
      ...annotationFor(record),
      relevance: index < 3 ? ("high" as const) : ("medium" as const),
    })),
    gapMap: {
      themes: included.length > 0 ? ["methods in retrieved set"] : [],
      methods: included.length > 0 ? ["abstract screening"] : [],
      cells:
        included.length > 0
          ? [
              {
                theme: "methods in retrieved set",
                method: "abstract screening",
                count: included.length,
                sourceIds,
              },
            ]
          : [],
      notFoundInRetrievedSet: [
        "No full-text evidence was retrieved; abstracts and metadata only.",
      ],
    },
    nextSteps: [
      "Add domain synonyms and rerun the search in live mode.",
      "Check databases not covered here for the circle topic.",
      "Have the coordinator screen the bibliography for relevance.",
    ],
    limitations: [
      "Mock mode uses labeled fixture records, not real literature.",
      "Screening used title and abstract only; no full text was read.",
      "Coverage is limited to the sources and queries in the search log.",
    ],
    disclosure: buildDisclosure(),
  };
}

export function researchCircleMockScript(
  input: ResearchCircleInput,
  options: MockScenarioOptions = {}
): MockScript {
  const records = (options.records ?? MOCK_FIXTURE_RECORDS).slice(
    0,
    input.maxSources
  );
  const withDoi = records.filter(record => record.doi);

  // Stateless phase detection from history, so a run resumed after
  // an approval (or a server restart) continues the same scenario.
  return (req): MockTurn => {
    const toolResults = req.messages.filter(m => m.role === "tool");
    const has = (name: string) => toolResults.some(m => m.name === name);
    const saveTurn = (): MockTurn => {
      const sourceIds = extractSourceIds(req.messages);
      const output = buildResearchOutput(
        input,
        records,
        sourceIds,
        records.length
      );
      return {
        text: "Saving the annotated bibliography draft for human review.",
        toolCalls: [
          {
            name: "output.saveDraft",
            args: { kind: "researchCircle", content: output },
          },
        ],
      };
    };

    if (options.askFirst && !has("human.ask")) {
      return {
        text: "The question needs one clarification before searching.",
        toolCalls: [
          {
            name: "human.ask",
            args: {
              question: options.askFirst,
              options: ["Narrow scope", "Broad scope"],
            },
          },
        ],
      };
    }
    if (!has("scholar.search")) {
      return {
        text: "Question is clear. Planning searches across OpenAlex, Crossref and arXiv.",
        toolCalls: [
          {
            name: "scholar.search",
            args: {
              query: input.question,
              sources: ["openalex", "crossref"],
              yearFrom: input.yearFrom,
              yearTo: input.yearTo,
              limit: Math.min(25, input.maxSources),
            },
          },
          {
            name: "scholar.search",
            args: {
              query: input.question,
              sources: ["arxiv"],
              limit: Math.min(25, input.maxSources),
            },
          },
        ],
      };
    }
    if (records.length === 0) {
      if (!has("output.saveDraft")) {
        return {
          text: "No records were found. Saving an honest empty draft.",
          toolCalls: [
            {
              name: "output.saveDraft",
              args: {
                kind: "researchCircle",
                content: buildResearchOutput(input, [], [], 0),
              },
            },
          ],
        };
      }
    } else if (!has("source.add")) {
      return {
        text: `Screened the retrieved set. Storing ${records.length} included records as evidence.`,
        toolCalls: records.map(record => ({
          name: "source.add",
          args: { record },
        })),
      };
    } else if (withDoi.length > 0 && !has("scholar.resolveDoi")) {
      return {
        text: "Verifying DOIs for the included records.",
        toolCalls: withDoi.map(record => ({
          name: "scholar.resolveDoi",
          args: { doi: record.doi },
        })),
      };
    } else if (!has("output.saveDraft")) {
      return saveTurn();
    }
    const extra = (options.extraTurns ?? []).find(
      turn => !turn.toolCalls?.every(call => has(call.name))
    );
    if (extra) return extra;
    return {
      text: "Draft saved for human review. It is not published and not yet human reviewed.",
      toolCalls: [],
    };
  };
}
