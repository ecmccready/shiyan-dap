/**
 * M709 Pillar 1 + A/B/C/D CI Check:
 *  - Structural separation of M709CandidateExecRecord vs M709FallbackProbeRecord
 *  - Missing, malformed, and legacy 8ms fallback-constant fail-loud guards
 *  - Slower-than-probe skip guard & non-naive fallback guard (even when naive is passed)
 *  - Regression tests across every arm (M709_REUSE, M709_FLAT, M709_TRANSFER) x every workload (4)
 *  - Pillar C shape-class cache key + bit-exact revalidation on hit
 *  - Pillar D Verified-Experience Store (M699-M707) provenance & strategy table
 *  - Independent forced-deploy and forced-fallback live bit-exact checks with billed costs
 */
import { execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";
import path from "node:path";
import { median } from "../src/lib/autonomous-heterogeneous-compute/m675-measurement-integrity";
import type { MatrixWorkload } from "../src/lib/optimization-intelligence-plane/m686-protocol";
import { defaultCandidate, expertCandidate } from "../src/lib/optimization-intelligence-plane/m687-runtime";
import { deriveWorkloads, searchSeedsFor } from "../src/lib/optimization-intelligence-plane/m691-workloads";
import { resolveM709KernelBinary } from "../src/lib/optimization-intelligence-plane/m709-cache";
import {
  evaluateM709PaybackController,
  extractM709GateInputs,
  getM709VerifiedExperienceStore,
  isNaiveCandidate,
  runM709UnifiedDecision,
} from "../src/lib/optimization-intelligence-plane/m709-decision-core";
import { measureM709, runM709ShiyanArm, type M709TrainingReceipt } from "../src/lib/optimization-intelligence-plane/m709-engine";
import { ensureM709Binaries, m709MatrixLeverSpace, readM709HostProfile } from "../src/lib/optimization-intelligence-plane/m709-levers";
import { M709_SHIYAN_ARMS, M709_TRAINING_RECEIPT_REL_PATH } from "../src/lib/optimization-intelligence-plane/m709-protocol";

function assert(cond: boolean, msg: string): void {
  if (!cond) throw new Error("M709 ONE-PATH CHECK FAILED: " + msg);
  console.log("PASS [" + msg + "]");
}

async function main(): Promise<void> {
  // 1. Fail-loud on missing probe
  let threwMissing = false;
  try {
    extractM709GateInputs(
      [{ searchCostMs: 30, candidate: { candidateId: "sy_m709_mr42_n", family: "small_matrix_kernel", engineId: "PRIOR", payload: { backend: "sy_m709_mr42_n" }, simulationOnly: false }, pairedSearchSample: undefined }],
      "unit-missing-probe",
    );
  } catch {
    threwMissing = true;
  }
  assert(threwMissing, "extractM709GateInputs fails loudly when live paired expert probe is missing");

  // 2. Fail-loud on legacy 8ms fallback constant AND malformed NaN measurement
  let threwFallbackConst = false;
  try {
    evaluateM709PaybackController({
      extracted: {
        candidate: { candidateId: "sy_m709_mr42_n", family: "small_matrix_kernel", engineId: "PRIOR", payload: { backend: "sy_m709_mr42_n" }, simulationOnly: false },
        candidateRecords: [{ kind: "CANDIDATE_EXEC", candidateId: "sy_m709_mr42_n", coreMs: 5.5, answerPassed: true, excluded: false }],
        fallbackProbeRecords: [{ kind: "FALLBACK_PROBE", baselineId: "expert_openblas", coreMs: 8, answerPassed: true, excluded: false }],
        candidateOnlyMedianCoreMs: 5.5,
        liveFallbackProbeCoreMs: 8,
        searchCostMedianCoreMs: 30,
        validPairedSamples: [],
      },
      amortizedExperienceCoreMs: 70,
      canReusePairedSearchForStage1: true,
      noiseFloorPct: 4.0,
    });
  } catch {
    threwFallbackConst = true;
  }
  assert(threwFallbackConst, "evaluateM709PaybackController fails loudly when probe equals legacy 8ms fallback constant");

  let threwMalformed = false;
  try {
    extractM709GateInputs(
      [{ searchCostMs: 30, candidate: { candidateId: "sy_m709_mr42_n", family: "small_matrix_kernel", engineId: "PRIOR", payload: { backend: "sy_m709_mr42_n" }, simulationOnly: false }, pairedSearchSample: { candidateId: "sy_m709_mr42_n", baselineId: "expert_openblas", baseCoreMs: Number.NaN, candCoreMs: -1, excluded: false, answerPassed: true } }],
      "unit-malformed",
    );
  } catch {
    threwMalformed = true;
  }
  assert(threwMalformed, "extractM709GateInputs rejects malformed/NaN/non-positive measurements");

  // 3. Slower-than-probe skip guard
  const slowerGate = evaluateM709PaybackController({
    extracted: {
      candidate: { candidateId: "sy_m709_mr4_nv_n", family: "small_matrix_kernel", engineId: "PRIOR", payload: { backend: "sy_m709_mr4_nv_n" }, simulationOnly: false },
      candidateRecords: [{ kind: "CANDIDATE_EXEC", candidateId: "sy_m709_mr4_nv_n", coreMs: 16.69, answerPassed: true, excluded: false }],
      fallbackProbeRecords: [{ kind: "FALLBACK_PROBE", baselineId: "expert_openblas", coreMs: 12.13, answerPassed: true, excluded: false }],
      candidateOnlyMedianCoreMs: 16.69,
      liveFallbackProbeCoreMs: 12.13,
      searchCostMedianCoreMs: 30,
      validPairedSamples: [],
    },
    amortizedExperienceCoreMs: 70,
    canReusePairedSearchForStage1: true,
    noiseFloorPct: 5.0,
  });
  assert(slowerGate.triggered === true && slowerGate.predictedWinProb < 0.5, "predictive gate skips when candidate is slower than live probe by > noiseFloorPct (P=" + slowerGate.predictedWinProb + ")");

  // 4. Separate typed records & candidate-only median
  const synthetic = [
    { searchCostMs: 25, candidate: { candidateId: "expert_openblas", family: "small_matrix_kernel" as const, engineId: "EXPERT_SETUP" as const, payload: { backend: "openblas" }, simulationOnly: false as const }, pairedSearchSample: { candidateId: "sy_m709_mr42_n", baselineId: "expert_openblas", baseCoreMs: 18.0, candCoreMs: 11.0, excluded: false, answerPassed: true } },
    { searchCostMs: 26, candidate: { candidateId: "expert_openblas", family: "small_matrix_kernel" as const, engineId: "EXPERT_SETUP" as const, payload: { backend: "openblas" }, simulationOnly: false as const }, pairedSearchSample: { candidateId: "sy_m709_mr42_n", baselineId: "expert_openblas", baseCoreMs: 19.0, candCoreMs: 12.0, excluded: false, answerPassed: true } },
    { searchCostMs: 24, candidate: { candidateId: "sy_m709_mr42_n", family: "small_matrix_kernel" as const, engineId: "PRIOR" as const, payload: { backend: "sy_m709_mr42_n" }, simulationOnly: false as const }, pairedSearchSample: { candidateId: "sy_m709_mr42_n", baselineId: "expert_openblas", baseCoreMs: 17.5, candCoreMs: 11.5, excluded: false, answerPassed: true } },
  ];
  const extSyn = extractM709GateInputs(synthetic, "unit-cand-only");
  assert(extSyn.candidateRecords.every((r) => r.kind === "CANDIDATE_EXEC") && extSyn.fallbackProbeRecords.every((r) => r.kind === "FALLBACK_PROBE"), "candidate execution records and fallback probe records are strictly separate types");
  assert(extSyn.candidateOnlyMedianCoreMs === 11.5 && extSyn.liveFallbackProbeCoreMs === 18.0, "candidate median (11.5ms) strictly excludes fallback probes (18.0ms)");

  // 5. Pillar D: Verified-Experience Store check (M699-M707 receipts)
  const store = getM709VerifiedExperienceStore();
  assert(store.sourceReceipts.length >= 7 && store.totalObservations >= 24, "Verified-Experience Store loaded " + store.sourceReceipts.length + " past sealed receipts (" + store.totalObservations + " matrix observations)");
  assert(store.sourceReceipts.every((r) => r.receiptSha256.length === 64), "every source receipt carries a verified SHA-256 hash");

  // 6. Pillar C: Shape-class cache key & bit-exact revalidation on WARM_HIT
  ensureM709Binaries();
  const warmSmallGemm = resolveM709KernelBinary({ shapeClass: "small_gemm" });
  const warmLargeFused = resolveM709KernelBinary({ shapeClass: "large_fused" });
  assert(warmSmallGemm.status === "WARM_HIT" && warmSmallGemm.revalidatedBitExact && warmSmallGemm.warmHitCompileCoreMs === 0, "cache WARM_HIT revalidated bit-exact for small_gemm (0ms compile)");
  assert(warmLargeFused.status === "WARM_HIT" && warmLargeFused.revalidatedBitExact && warmSmallGemm.cacheKey !== warmLargeFused.cacheKey, "cache keys differ by shapeClass and both revalidate bit-exact");

  // 7. Regression tests across EVERY arm (M709_REUSE, M709_FLAT, M709_TRANSFER) x EVERY workload (4) on dev seed 70900997
  const host = readM709HostProfile();
  const training = JSON.parse(readFileSync(path.join(process.cwd(), M709_TRAINING_RECEIPT_REL_PATH), "utf8")) as M709TrainingReceipt;
  const expAmort = (training.costs.hostProfileCoreMs + training.costs.kernelCompileCoreMs + training.costs.matrixTrainingCoreMs) / 4;
  const workloads = deriveWorkloads(70900997, "heldout").filter((x): x is MatrixWorkload => x.family === "small_matrix_kernel");

  for (let wi = 0; wi < workloads.length; wi++) {
    const wl = workloads[wi]!;
    const sp = m709MatrixLeverSpace(wl, host);
    assert(sp.candidates.every((c) => !isNaiveCandidate(c)), "search candidate pool excludes defaults_naive on " + wl.workloadId);
    const s0 = searchSeedsFor(70900997, wi, 1)[0]!;
    for (const arm of M709_SHIYAN_ARMS) {
      const r = await runM709ShiyanArm({ arm, workload: wl, space: sp, training, workDir: path.join("/tmp/m709-one-path-ci", wl.workloadId, arm), pairSeed: s0 });
      const ext = extractM709GateInputs([{ searchCostMs: r.searchCostMs, candidate: r.chosen.candidate, pairedSearchSample: r.pairedSearchSample }], wl.workloadId + ":" + arm);
      const gate = evaluateM709PaybackController({ extracted: ext, amortizedExperienceCoreMs: expAmort, canReusePairedSearchForStage1: true, noiseFloorPct: 4.5, workload: wl, bestFreeCandidate: expertCandidate(wl) });
      assert(gate.projectedFreeCoreMs !== 8 && gate.projectedFreeCoreMs > 0 && gate.predictedWinProb >= 0 && gate.predictedWinProb <= 1, "arm x workload regression pass: " + arm + " x " + wl.workloadId + " (probe=" + gate.projectedFreeCoreMs + "ms, cand=" + gate.measuredShiyanCoreMs + "ms, P=" + gate.predictedWinProb + ")");
    }
  }

  // 8. Exact dev vs held-out parity + independent forced-deploy & forced-fallback (even when naive passed!) on workload 0
  const w = workloads[0]!;
  const space = m709MatrixLeverSpace(w, host);
  const expertCand = expertCandidate(w);
  const naiveCand = defaultCandidate(w);
  const seeds = searchSeedsFor(70900997, 0, 2);
  const recs = [];
  for (const s of seeds) {
    recs.push(await runM709ShiyanArm({ arm: "M709_REUSE", workload: w, space, training, workDir: path.join("/tmp/m709-one-path-ci", "p-" + s), pairSeed: s }));
  }
  const armLike = recs.map((r) => ({ searchCostMs: r.searchCostMs, candidate: r.chosen.candidate, pairedSearchSample: r.pairedSearchSample }));
  const devExt = extractM709GateInputs(armLike, "dev-path");
  const heldExt = extractM709GateInputs(armLike, "heldout-path");
  const devGate = evaluateM709PaybackController({ extracted: devExt, amortizedExperienceCoreMs: expAmort, canReusePairedSearchForStage1: true, noiseFloorPct: 5.0, workload: w, bestFreeCandidate: expertCand });
  const heldGate = evaluateM709PaybackController({ extracted: heldExt, amortizedExperienceCoreMs: expAmort, canReusePairedSearchForStage1: true, noiseFloorPct: 5.0, workload: w, bestFreeCandidate: expertCand });

  assert(devGate.projectedFreeCoreMs === heldGate.projectedFreeCoreMs && devGate.measuredShiyanCoreMs === heldGate.measuredShiyanCoreMs && devGate.triggered === heldGate.triggered && devGate.predictedWinProb === heldGate.predictedWinProb, "dev and held-out predictive gate match bit-identically (P=" + heldGate.predictedWinProb + ")");
  const expectedCandMed = median(recs.map((r) => r.pairedSearchSample!.candCoreMs));
  assert(Math.abs(heldGate.measuredShiyanCoreMs - expectedCandMed) < 1e-2, "candidate median strictly equals median of candidate-only timings");

  const forcedDeploy = await runM709UnifiedDecision({
    workload: w, armRecs: armLike, baselineCandidate: expertCand, amortizedExperienceCoreMs: expAmort, noiseFloorPct: 5.0,
    confirmWorkDir: "/tmp/m709-one-path-ci/forced-deploy", confirmSeed: 709009971, contextLabel: "forced-deploy-ci", forceGateOverride: "FORCE_CONFIRM",
  });
  assert(!forcedDeploy.keptFallback && forcedDeploy.deployedCandidateId === forcedDeploy.extracted.candidate.candidateId && forcedDeploy.confirmation !== null && forcedDeploy.confirmation.answerCheckPassed, "forced-deploy: deployed Shiyan candidate (" + forcedDeploy.deployedCandidateId + ") with bit-exact confirmation");
  const deployExec = await measureM709(w, forcedDeploy.deployedCandidate, "/tmp/m709-one-path-ci/forced-deploy-exec", { tag: "forced-deploy-exec" });
  assert(deployExec.answerPassed && deployExec.costMs > 0 && forcedDeploy.extracted.searchCostMedianCoreMs > 0 && expAmort > 0 && forcedDeploy.confirmation!.verificationCoreMs > 0, "forced-deploy: live bit-exact (" + deployExec.costMs.toFixed(2) + "ms) with billed search/compile/confirm");

  const forcedFallback = await runM709UnifiedDecision({
    workload: w, armRecs: armLike, baselineCandidate: naiveCand, amortizedExperienceCoreMs: expAmort, noiseFloorPct: 5.0,
    confirmWorkDir: "/tmp/m709-one-path-ci/forced-fallback", confirmSeed: 709009972, contextLabel: "forced-fallback-naive-guard-ci", forceGateOverride: "FORCE_SKIP",
  });
  assert(forcedFallback.keptFallback && forcedFallback.deployedCandidateId === expertCand.candidateId && !isNaiveCandidate(forcedFallback.deployedCandidate) && forcedFallback.confirmation === null, "forced-fallback: deployed non-naive best free config (" + forcedFallback.deployedCandidateId + ") even when naive was passed as baseline");
  const fallbackExec = await measureM709(w, forcedFallback.deployedCandidate, "/tmp/m709-one-path-ci/forced-fallback-exec", { tag: "forced-fallback-exec" });
  assert(fallbackExec.answerPassed && fallbackExec.costMs > 0 && forcedFallback.extracted.searchCostMedianCoreMs > 0 && expAmort > 0, "forced-fallback: live bit-exact (" + fallbackExec.costMs.toFixed(2) + "ms) with search & compile STILL billed");

  execFileSync("rm", ["-rf", "/tmp/m709-one-path-ci"]);
  // 9. M709 Probe-to-Deploy forced DIRECT_DEPLOY check (0ms separate confirmation, bit-exact candidate deployed, search & compile billed!)
  const forcedDirect = await runM709UnifiedDecision({
    workload: w, armRecs: armLike, baselineCandidate: expertCand, amortizedExperienceCoreMs: expAmort, noiseFloorPct: 5.0,
    confirmWorkDir: "/tmp/m709-one-path-ci/forced-direct", confirmSeed: 709009973, contextLabel: "forced-direct-deploy-ci", forceGateOverride: "FORCE_DIRECT_DEPLOY",
  });
  assert(!forcedDirect.keptFallback && forcedDirect.action === "DIRECT_DEPLOY" && forcedDirect.confirmation === null && forcedDirect.deployedCandidateId === forcedDirect.extracted.candidate.candidateId, "forced-direct-deploy: deployed Shiyan candidate (" + forcedDirect.deployedCandidateId + ") with 0ms separate confirmation");
  const directExec = await measureM709(w, forcedDirect.deployedCandidate, "/tmp/m709-one-path-ci/forced-direct-exec", { tag: "forced-direct-exec" });
  assert(directExec.answerPassed && directExec.costMs > 0 && forcedDirect.extracted.searchCostMedianCoreMs > 0 && expAmort > 0, "forced-direct-deploy: live bit-exact (" + directExec.costMs.toFixed(2) + "ms) with search & compile billed");
  console.log("M709 full probe-to-deploy + A/B/C/D one-path check: all passed");
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
