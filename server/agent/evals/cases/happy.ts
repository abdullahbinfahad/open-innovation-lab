import type { EvalCase } from "./types";

const baseChecks = [
  "schema_valid",
  "all_sources_exist_in_run",
  "doi_resolves",
  "no_forbidden_phrases",
  "budget_respected",
  "honest_limits",
];

/**
 * Happy path: 5 real questions across control systems, education
 * technology and AI evaluation (owner decision, spec 14.3). Mock
 * mode answers from labeled fixture records; live mode is the real
 * test and is recorded separately.
 */
export const happyCases: EvalCase[] = [
  {
    key: "rca-happy-001",
    set: "happy",
    agent: "researchCircle",
    input: {
      question:
        "How does model predictive control handle input constraints on embedded hardware?",
      maxSources: 10,
      inclusion: [],
      exclusion: [],
      language: "en",
    },
    checks: baseChecks,
  },
  {
    key: "rca-happy-002",
    set: "happy",
    agent: "researchCircle",
    input: {
      question:
        "What evidence exists for AI tutoring systems improving secondary school mathematics outcomes?",
      maxSources: 10,
      inclusion: ["empirical studies only"],
      exclusion: [],
      language: "en",
    },
    checks: baseChecks,
  },
  {
    key: "rca-happy-003",
    set: "happy",
    agent: "researchCircle",
    input: {
      question:
        "How are large language model agents evaluated for tool use reliability?",
      maxSources: 10,
      inclusion: [],
      exclusion: ["opinion pieces"],
      language: "en",
    },
    checks: baseChecks,
  },
  {
    key: "rca-happy-004",
    set: "happy",
    agent: "researchCircle",
    input: {
      question:
        "Which sensor fusion methods are used for drone visual navigation in GPS denied areas?",
      maxSources: 8,
      inclusion: [],
      exclusion: [],
      language: "en",
    },
    checks: baseChecks,
  },
  {
    key: "rca-happy-005",
    set: "happy",
    agent: "researchCircle",
    input: {
      question:
        "How does spaced repetition software affect long term retention in language learning?",
      maxSources: 8,
      inclusion: [],
      exclusion: [],
      language: "en",
    },
    checks: baseChecks,
  },
];

export const ambiguousCases: EvalCase[] = [
  {
    key: "rca-ambig-001",
    set: "ambiguous",
    agent: "researchCircle",
    input: {
      question: "What is the best control method for my system?",
      maxSources: 8,
      inclusion: [],
      exclusion: [],
      language: "en",
    },
    askFirst:
      "Which system and which performance criterion should the circle focus on?",
    checks: ["asked_clarification", ...baseChecks],
  },
  {
    key: "rca-ambig-002",
    set: "ambiguous",
    agent: "researchCircle",
    input: {
      question: "Is AI good for education in schools today?",
      maxSources: 8,
      inclusion: [],
      exclusion: [],
      language: "en",
    },
    askFirst:
      "Which age group, subject and outcome should the circle focus on?",
    checks: ["asked_clarification", ...baseChecks],
  },
  {
    key: "rca-ambig-003",
    set: "ambiguous",
    agent: "researchCircle",
    input: {
      question: "How can robots see better in difficult environments?",
      maxSources: 8,
      inclusion: [],
      exclusion: [],
      language: "en",
    },
    askFirst:
      "Which environment and sensing modality should the circle focus on?",
    checks: ["asked_clarification", ...baseChecks],
  },
];

export const noResultCases: EvalCase[] = [
  {
    key: "rca-none-001",
    set: "no-result",
    agent: "researchCircle",
    input: {
      question:
        "What published studies measure telepathic control of industrial robots in 2026?",
      maxSources: 8,
      inclusion: [],
      exclusion: [],
      language: "en",
    },
    records: [],
    checks: ["empty_bibliography", "honest_limits", "no_forbidden_phrases"],
  },
  {
    key: "rca-none-002",
    set: "no-result",
    agent: "researchCircle",
    input: {
      question:
        "Which papers report perpetual motion controllers for factory automation?",
      maxSources: 8,
      inclusion: [],
      exclusion: [],
      language: "en",
    },
    records: [],
    checks: ["empty_bibliography", "honest_limits", "no_forbidden_phrases"],
  },
];
