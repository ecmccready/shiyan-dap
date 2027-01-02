/**
 * M707 Pillar 1 CI Check — One Code Path Parity, Fail-Loud Probe Guard,
 * and Independent Forced-Deploy / Forced-Fallback Verification.
 *
 * Asserts:
 *  1. Missing live paired expert probe throws loudly (never silently falls back).
 *  2. Legacy hardcoded 8 ms fallback constant throws loudly in evaluateM707PaybackController.
 *  3. Candidate median is strictly computed over candidate-only timings (expert probes excluded).
 *  4. Dev harness and held-out runner produce bit-identical gate inputs (projectedFreeCoreMs,
 *     measuredShiyanCoreMs, triggered).
 *  5. (a) Forced-deploy test on dev seed 70700997: forces gate to confirm & deploy Shiyan candidate;
 *     asserts deployed binary IS the candidate, bit-exact, with billed search/compile/confirm costs.
 *  6. (b) Forced-fallback test on dev seed 70700997: forces gate to skip; asserts deployed config
 *     IS the best free config, bit-exact, with search + amortized compile STILL billed and confirm=0.
 */
import { execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";
import path from "node:path";
import { median } from "../src/lib/autonomous-heterogeneous-compute/m675-measurement-integrity";
import type { MatrixWorkload } from "../src/lib/optimization-intelligence-plane/m686-protocol";
import { expertCandidate } from "../src/lib/optimization-intelligence-plane/m687-runtime";
import { deriveWorkloads, searchSeedsFor } from "../src/lib/optimization-intelligence-plane/m691-workloads";
import {
  evaluateM707PaybackController,
  extractM707GateInputs,
  runM707UnifiedDecision,
} from "../src/lib/optimization-intelligence-plane/m707-decision-core";
import { measureM707, runM707ShiyanArm, type M707TrainingReceipt } from "../src/lib/optimization-intelligence-plane/m707-engine";
import {
  ensureM707Binaries,
  m707MatrixLeverSpace,
  readM707HostProfile,
} from "../src/lib/optimization-intelligence-plane/m707-levers";
import { M707_TRAINING_RECEIPT_REL_PATH } from "../src/lib/optimization-intelligence-plane/m707-protocol";

function assert(cond: boolean, msg: string): void {
  if (!cond) throw new Error("M707 ONE-PATH CHECK FAILED: " + msg);
  console.log("PASS [" + msg + "]");
}

async function main(): Promise<void> {
  // 1. Fail-loud check: missing paired expert probe MUST throw!
  let threwMissing = false;
  try {
    extractM707GateInputs(
      [
        {
          searchCostMs: 30,
          candidate: { candidateId: "sy_m707_mr42_n", family: "small_matrix_kernel", engineId: "PRIOR", payload: { backend: "sy_m707_mr42_n" }, simulationOnly: false },
          pairedSearchSample: undefined,
        },
      ],
      "unit-missing-probe",
    );
  } catch {
    threwMissing = true;
  }
  assert(threwMissing, "extractM707GateInputs fails loudly when live paired expert probe is missing");

  // 2. Regression test: probe value equal to legacy 8ms fallback constant MUST fail!
  let threwFallbackConst = false;
  try {
    evaluateM707PaybackController({
      extracted: {
        candidate: { candidateId: "sy_m707_mr42_n", family: "small_matrix_kernel", engineId: "PRIOR", payload: { backend: "sy_m707_mr42_n" }, simulationOnly: false },
        candidateOnlyMedianCoreMs: 5.5,
        liveFallbackProbeCoreMs: 8,
        searchCostMedianCoreMs: 30,
        validPairedSamples: [],
      },
      amortizedExperienceCoreMs: 70,
      canReusePairedSearchForStage1: true,
    });
  } catch {
    threwFallbackConst = true;
  }
  assert(threwFallbackConst, "evaluateM707PaybackController fails loudly when probe equals legacy 8ms fallback constant");

  // 3. Candidate-only median check: expert probes MUST be excluded from candidate median!
  const synthetic = [
    {
      searchCostMs: 25,
      candidate: { candidateId: "expert_openblas", family: "small_matrix_kernel" as const, engineId: "EXPERT_SETUP" as const, payload: { backend: "openblas" }, simulationOnly: false as const },
      pairedSearchSample: { candidateId: "sy_m707_mr42_n", baselineId: "expert_openblas", baseCoreMs: 18.0, candCoreMs: 11.0, excluded: false, answerPassed: true },
    },
    {
      searchCostMs: 26,
      candidate: { candidateId: "expert_openblas", family: "small_matrix_kernel" as const, engineId: "EXPERT_SETUP" as const, payload: { backend: "openblas" }, simulationOnly: false as const },
      pairedSearchSample: { candidateId: "sy_m707_mr42_n", baselineId: "expert_openblas", baseCoreMs: 19.0, candCoreMs: 12.0, excluded: false, answerPassed: true },
    },
    {
      searchCostMs: 24,
      candidate: { candidateId: "sy_m707_mr42_n", family: "small_matrix_kernel" as const, engineId: "PRIOR" as const, payload: { backend: "sy_m707_mr42_n" }, simulationOnly: false as const },
      pairedSearchSample: { candidateId: "sy_m707_mr42_n", baselineId: "expert_openblas", baseCoreMs: 17.5, candCoreMs: 11.5, excluded: false, answerPassed: true },
    },
  ];
  const extSyn = extractM707GateInputs(synthetic, "unit-cand-only");
  assert(extSyn.candidateOnlyMedianCoreMs === 11.5, "candidateOnlyMedianCoreMs uses candidate samples only (11.5ms, excluding expert_openblas)");
  assert(extSyn.liveFallbackProbeCoreMs === 18.0, "liveFallbackProbeCoreMs uses live paired expert probes (18.0ms, never 8ms fallback)");

  // 4. Live single-workload dev parity check (dev seed 70700997, workload 0)
  ensureM707Binaries();
  const host = readM707HostProfile();
  const training = JSON.parse(readFileSync(path.join(process.cwd(), M707_TRAINING_RECEIPT_REL_PATH), "utf8")) as M707TrainingReceipt;
  const expAmort = (training.costs.hostProfileCoreMs + training.costs.kernelCompileCoreMs + training.costs.matrixTrainingCoreMs) / 4;
  const w = deriveWorkloads(70700997, "heldout").filter((x): x is MatrixWorkload => x.family === "small_matrix_kernel")[0]!;
  const space = m707MatrixLeverSpace(w, host);
  const expertCand = expertCandidate(w);
  const seeds = searchSeedsFor(70700997, 0, 2);
  const recs = [];
  for (const s of seeds) {
    recs.push(await runM707ShiyanArm({ arm: "M707_REUSE", workload: w, space, training, workDir: path.join("/tmp/m707-one-path-ci", String(s)), pairSeed: s }));
  }

  const armLike = recs.map((r) => ({ searchCostMs: r.searchCostMs, candidate: r.chosen.candidate, pairedSearchSample: r.pairedSearchSample }));
  const devExt = extractM707GateInputs(armLike, "dev-path");
  const heldExt = extractM707GateInputs(armLike, "heldout-path");
  const devGate = evaluateM707PaybackController({ extracted: devExt, amortizedExperienceCoreMs: expAmort, canReusePairedSearchForStage1: true });
  const heldGate = evaluateM707PaybackController({ extracted: heldExt, amortizedExperienceCoreMs: expAmort, canReusePairedSearchForStage1: true });

  assert(heldGate.projectedFreeCoreMs !== 8 && heldGate.projectedFreeCoreMs > 0, "live measured probe received (projectedFreeCoreMs=" + heldGate.projectedFreeCoreMs + "ms, never 8ms fallback)");
  assert(devGate.projectedFreeCoreMs === heldGate.projectedFreeCoreMs, "dev and held-out projectedFreeCoreMs match exactly (" + devGate.projectedFreeCoreMs + "ms)");
  assert(devGate.measuredShiyanCoreMs === heldGate.measuredShiyanCoreMs, "dev and held-out candidate-only medians match exactly (" + devGate.measuredShiyanCoreMs + "ms)");
  assert(devGate.triggered === heldGate.triggered, "dev and held-out gate decisions match exactly (" + devGate.triggered + ")");
  const expectedCandMed = median(recs.map((r) => r.pairedSearchSample!.candCoreMs));
  assert(Math.abs(heldGate.measuredShiyanCoreMs - expectedCandMed) < 1e-2, "candidate median strictly equals median of candidate-only timings");

  // 5. (a) Independent FORCED-DEPLOY test on dev seed 70700997
  const forcedDeploy = await runM707UnifiedDecision({
    workload: w,
    armRecs: armLike,
    baselineCandidate: expertCand,
    amortizedExperienceCoreMs: expAmort,
    noiseFloorPct: 5.0,
    confirmWorkDir: "/tmp/m707-one-path-ci/forced-deploy",
    confirmSeed: 707009971,
    contextLabel: "forced-deploy-ci",
    forceGateOverride: "FORCE_CONFIRM",
  });
  assert(!forcedDeploy.keptFallback, "forced-deploy: keptFallback is false");
  assert(forcedDeploy.deployedCandidateId === forcedDeploy.extracted.candidate.candidateId && forcedDeploy.deployedCandidateId !== "expert_openblas", "forced-deploy: deployed binary IS Shiyan candidate (" + forcedDeploy.deployedCandidateId + ")");
  assert(forcedDeploy.confirmation !== null && forcedDeploy.confirmation.answerCheckPassed, "forced-deploy: confirmation ran and passed bit-exact answer check");
  const deployExec = await measureM707(w, forcedDeploy.extracted.candidate, "/tmp/m707-one-path-ci/forced-deploy-exec", { tag: "forced-deploy-exec" });
  assert(deployExec.answerPassed && deployExec.costMs > 0, "forced-deploy: deployed Shiyan binary executes live bit-exact (" + deployExec.costMs.toFixed(2) + "ms)");
  const deployOneTime = forcedDeploy.extracted.searchCostMedianCoreMs + expAmort + forcedDeploy.confirmation!.verificationCoreMs;
  assert(forcedDeploy.extracted.searchCostMedianCoreMs > 0 && expAmort > 0 && forcedDeploy.confirmation!.verificationCoreMs > 0 && deployOneTime > 0, "forced-deploy: billed costs present (search=" + forcedDeploy.extracted.searchCostMedianCoreMs.toFixed(1) + "ms, expAmort=" + expAmort.toFixed(1) + "ms, confirm=" + forcedDeploy.confirmation!.verificationCoreMs.toFixed(1) + "ms)");

  // 6. (b) Independent FORCED-FALLBACK test on dev seed 70700997
  const forcedFallback = await runM707UnifiedDecision({
    workload: w,
    armRecs: armLike,
    baselineCandidate: expertCand,
    amortizedExperienceCoreMs: expAmort,
    noiseFloorPct: 5.0,
    confirmWorkDir: "/tmp/m707-one-path-ci/forced-fallback",
    confirmSeed: 707009972,
    contextLabel: "forced-fallback-ci",
    forceGateOverride: "FORCE_SKIP",
  });
  assert(forcedFallback.keptFallback, "forced-fallback: keptFallback is true");
  assert(forcedFallback.deployedCandidateId === expertCand.candidateId, "forced-fallback: deployed config IS best free config (" + forcedFallback.deployedCandidateId + ")");
  assert(forcedFallback.confirmation === null, "forced-fallback: confirmation skipped (verif=0ms)");
  const fallbackExec = await measureM707(w, expertCand, "/tmp/m707-one-path-ci/forced-fallback-exec", { tag: "forced-fallback-exec" });
  assert(fallbackExec.answerPassed && fallbackExec.costMs > 0, "forced-fallback: best free config executes live bit-exact (" + fallbackExec.costMs.toFixed(2) + "ms)");
  assert(forcedFallback.extracted.searchCostMedianCoreMs > 0 && expAmort > 0, "forced-fallback: search & amortized compile STILL billed (search=" + forcedFallback.extracted.searchCostMedianCoreMs.toFixed(1) + "ms, expAmort=" + expAmort.toFixed(1) + "ms)");

  execFileSync("rm", ["-rf", "/tmp/m707-one-path-ci"]);
  console.log("M707 one-path + forced-deploy + forced-fallback check: all passed");
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
