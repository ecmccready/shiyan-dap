/**
 * Historical M181–M196 suites include single-PR file-allowlist checks against
 * origin/main (or another milestone base). Those checks remain strict when a
 * suite is invoked normally.
 *
 * CI sets AETHEL_MILESTONE_REGRESSION=1 so ongoing regression runs skip the
 * historical PR-scope diffs. Functional, determinism, tamper-rejection,
 * isolation, truth-boundary, and content-hygiene gates still run fail-closed.
 *
 * Local equivalent: pass --regression.
 */
export function isMilestoneRegressionMode(): boolean {
  return process.env.AETHEL_MILESTONE_REGRESSION === "1" || process.argv.includes("--regression");
}
