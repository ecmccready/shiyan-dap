/**
 * Build experience priors on separate training workloads.
 * A prior is stored only after the independent verifier passes.
 * CI does not run this script.
 */
import { execFileSync } from "node:child_process";
import { mkdirSync, writeFileSync, readFileSync } from "node:fs";
import path from "node:path";
import { runWorkspaceController } from "../src/lib/optimization-intelligence-plane/m688-controller";
import { rememberVerifiedPrior, loadPriors, writeScrambledPriors, savePriors } from "../src/lib/optimization-intelligence-plane/m689-experience";
import { defaultCandidate } from "../src/lib/optimization-intelligence-plane/m687-runtime";
import { sha256Canonical } from "../src/lib/optimization-intelligence-plane/m686-hash";
import { M691_V2_BUDGETS, M691_V2_PRIORS_REL_PATH } from "../src/lib/optimization-intelligence-plane/m691-v2-protocol";
import { deriveWorkloads } from "../src/lib/optimization-intelligence-plane/m691-workloads";
import { execSync } from "node:child_process";

function assertExclusiveHost(): void {
  const ps = execSync("ps -eo cmd", { encoding: "utf8" });
  const banned = ["run-m691-heldout-plane", "next start", "tsc --noEmit", "eslint", "next build"];
  const hits = banned.filter((b) => ps.includes(b));
  if (hits.length > 0) {
    throw new Error("exclusive host required; still running: " + hits.join(", "));
  }
}

async function main(): Promise<void> {
  assertExclusiveHost();
  savePriors([], "verified");
  const workloads = deriveWorkloads(M691_V2_BUDGETS.trainingSeed, "train");
  const root = "/tmp/m691-v2-train";
  mkdirSync(root, { recursive: true });
  let buildCostCoreMs = 0;
  for (const workload of workloads) {
    const result = await runWorkspaceController({
      workload,
      budget: M691_V2_BUDGETS.maxMeasuredTrialsPerSearchArm,
      seed: M691_V2_BUDGETS.trainingSeed,
      experience: "none",
      virtualSilicon: "off",
      workDir: path.join(root, workload.workloadId),
    });
    buildCostCoreMs += result.searchCostMs;
    const reqPath = path.join(root, workload.workloadId, "verify-request.json");
    const outPath = path.join(root, workload.workloadId, "verify-verdict.json");
    mkdirSync(path.join(root, workload.workloadId, "verify"), { recursive: true });
    writeFileSync(reqPath, JSON.stringify({
      workload,
      candidate: result.chosen.candidate,
      baseline: defaultCandidate(workload),
      searchCostMs: result.searchCostMs,
      lookupMs: result.lookupMs,
      compileMs: 0,
      modelOrSimulatorMs: 0,
      failedAttemptMs: result.measured.filter((m) => !m.answerPassed).reduce((s, m) => s + m.costMs, 0),
      discardedAttemptMs: 0,
      noiseFloorPct: 3,
      pairs: 8,
      seed: M691_V2_BUDGETS.trainingSeed,
      workDir: path.join(root, workload.workloadId, "verify"),
    }));
    try {
      execFileSync("npx", ["tsx", "--tsconfig", "./tsconfig.json", "scripts/m689-independent-verifier.ts", "--request", reqPath, "--out", outPath], { stdio: "inherit" });
      const verdict = JSON.parse(readFileSync(outPath, "utf8")) as { answerCheckPassed: boolean; verdictSha256: string; verdict: string };
      buildCostCoreMs += 1;
      if (verdict.answerCheckPassed && verdict.verdict !== "INCONCLUSIVE") {
        rememberVerifiedPrior({
          workload,
          candidate: result.chosen.candidate,
          receiptHash: verdict.verdictSha256,
          medianWallMs: result.chosen.wallMs,
          lineage: ["train", workload.workloadId, verdict.verdictSha256],
          verifierPassed: true,
        });
      }
    } catch (err) {
      console.error("training verify failed", workload.workloadId, err);
    }
  }
  const priors = loadPriors("verified");
  writeScrambledPriors(priors, M691_V2_BUDGETS.trainingSeed);
  const body = { trainingSeed: M691_V2_BUDGETS.trainingSeed, buildCostCoreMs, priors };
  writeFileSync(path.join(process.cwd(), M691_V2_PRIORS_REL_PATH), JSON.stringify(body, null, 2) + "\n");
  console.log(JSON.stringify({ priors: priors.length, buildCostCoreMs, sha: sha256Canonical(body) }));
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
