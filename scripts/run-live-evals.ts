import { runEvals } from "../server/agent/evals/harness";

/**
 * Live-mode eval runner. Refuses to run without hosted LLM
 * credentials so a live result can never be faked by accident.
 * Required server-side environment (names only, never commit values):
 *   BUILT_IN_FORGE_API_URL, BUILT_IN_FORGE_API_KEY
 * Optional: SCHOLAR_CONTACT_EMAIL for polite scholarly API use.
 * Usage: pnpm eval:live
 * Record the printed summary, date and model name in
 * docs/AGENT_VALIDATION.md. Human relevance grading is separate.
 */
async function main() {
  const missing = ["BUILT_IN_FORGE_API_URL", "BUILT_IN_FORGE_API_KEY"].filter(
    name => !process.env[name]
  );
  if (missing.length > 0) {
    console.error(
      `Live eval blocked: missing environment variables: ${missing.join(", ")}. ` +
        "Set them server-side (never in chat or in the repository), then re-run."
    );
    process.exitCode = 2;
    return;
  }
  const summary = await runEvals({ mode: "live" });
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
  console.error(error instanceof Error ? error.message : error);
  process.exitCode = 1;
});
