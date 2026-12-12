import type { ScholarRecord } from "@shared/agent/tools";

/**
 * Mock fixture records for offline demo, tests and evals.
 * These are invented records, clearly labeled mock in title, venue
 * and DOI. They must never be presented as real literature. Live
 * mode retrieves real records from OpenAlex, Crossref and arXiv.
 */
export const MOCK_FIXTURE_RECORDS: ScholarRecord[] = [
  {
    title:
      "[Mock fixture] Model predictive control with constraint handling in embedded systems",
    authors: ["Mock Author One", "Mock Author Two"],
    year: 2024,
    venue: "Mock Fixture Journal of Control",
    doi: "10.5555/mock.fixture.001",
    abstract:
      "This mock abstract describes a model predictive controller that handles input constraints on embedded hardware. The mock method uses a condensed quadratic program. The mock limitation is a small test platform.",
    url: "https://doi.org/10.5555/mock.fixture.001",
    source: "openalex",
    externalId: "mock-openalex-001",
  },
  {
    title:
      "[Mock fixture] Learning based tuning of PID controllers for industrial processes",
    authors: ["Mock Author Three"],
    year: 2023,
    venue: "Mock Fixture Journal of Control",
    doi: "10.5555/mock.fixture.002",
    abstract:
      "This mock abstract reports learning based tuning of PID controllers. The mock experiments compare against manual tuning on simulated plants. The mock limitation is simulation only evaluation.",
    url: "https://doi.org/10.5555/mock.fixture.002",
    source: "openalex",
    externalId: "mock-openalex-002",
  },
  {
    title: "[Mock fixture] Adaptive control for uncertain nonlinear systems",
    authors: ["Mock Author Four", "Mock Author Five"],
    year: 2022,
    venue: "Mock Fixture Transactions on Automation",
    doi: "10.5555/mock.fixture.003",
    abstract:
      "This mock abstract studies adaptive control under model uncertainty. The mock approach combines online estimation with a stability filter. The mock limitation is a narrow class of plants.",
    url: "https://doi.org/10.5555/mock.fixture.003",
    source: "crossref",
    externalId: "10.5555/mock.fixture.003",
  },
  {
    title: "[Mock fixture] Feedback design for learning enabled controllers",
    authors: ["Mock Author Six"],
    year: 2025,
    venue: "Mock Fixture Transactions on Automation",
    doi: "10.5555/mock.fixture.004",
    abstract:
      "This mock abstract proposes feedback design rules for controllers that contain learned components. The mock analysis bounds the effect of prediction error. The mock limitation is linear analysis.",
    url: "https://doi.org/10.5555/mock.fixture.004",
    source: "crossref",
    externalId: "10.5555/mock.fixture.004",
  },
  {
    title:
      "[Mock fixture] Reinforcement learning for process control, a mock survey",
    authors: ["Mock Author Seven", "Mock Author Eight"],
    year: 2024,
    venue: "arXiv",
    abstract:
      "This mock abstract surveys reinforcement learning methods for process control. The mock survey groups methods by sample efficiency. The mock limitation is no new experiments.",
    url: "https://arxiv.org/abs/0000.00001",
    source: "arxiv",
    externalId: "https://arxiv.org/abs/0000.00001",
  },
  {
    title: "[Mock fixture] Digital twins for controller validation",
    authors: ["Mock Author Nine"],
    year: 2023,
    venue: "arXiv",
    abstract:
      "This mock abstract describes digital twin validation of controllers before deployment. The mock pipeline replays recorded plant data. The mock limitation is twin fidelity.",
    url: "https://arxiv.org/abs/0000.00002",
    source: "arxiv",
    externalId: "https://arxiv.org/abs/0000.00002",
  },
  {
    title: "[Mock fixture] Robust control under sensor noise",
    authors: ["Mock Author Ten"],
    year: 2021,
    venue: "Mock Fixture Journal of Control",
    doi: "10.5555/mock.fixture.007",
    url: "https://doi.org/10.5555/mock.fixture.007",
    source: "openalex",
    externalId: "mock-openalex-007",
  },
  {
    title: "[Mock fixture] Edge deployment of predictive controllers",
    authors: ["Mock Author Eleven", "Mock Author Twelve"],
    year: 2025,
    venue: "Mock Fixture Embedded Review",
    doi: "10.5555/mock.fixture.008",
    abstract:
      "This mock abstract measures predictive controller latency on edge devices. The mock results report timing on two boards. The mock limitation is a single controller structure.",
    url: "https://doi.org/10.5555/mock.fixture.008",
    source: "crossref",
    externalId: "10.5555/mock.fixture.008",
  },
];
