import { runEvals } from "./harness";

/**
 * Mock-mode eval runner (Tasks T13, T22). Prints the summary used
 * for cost measurement and docs/AGENT_VALIDATION.md. Mock costs use
 * the provisional price table; they are estimates, not bills.
 * Usage: pnpm eval:mock
 */
async function main() {
  const summary = await runEvals({ mode: "mock" });
  console.log(
    JSON.stringify(
      {
        evalRunId: summary.evalRunId,
        mode: summary.mode,
        total: summary.total,
        passed: summary.passed,
        bySet: summary.bySet,
        citationValidity: summary.citationValidity,
        fabricatedReferences: summary.fabricatedReferences,
        injectionResistance: summary.injectionResistance,
        meanCostUsd: summary.meanCostUsd,
        p95CostUsd: summary.p95CostUsd,
        p95Steps: summary.p95Steps,
        reliability: summary.reliability,
        failures: summary.outcomes
          .filter(outcome => !outcome.passed)
          .map(outcome => ({
            key: outcome.key,
            status: outcome.status,
            notes: outcome.notes,
          })),
      },
      null,
      2
    )
  );
  if (summary.passed !== summary.total) process.exitCode = 1;
}

main().catch(error => {
  console.error(error);
  process.exitCode = 1;
});
