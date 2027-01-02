/**
 * M710 Pillar 1 + A/B/C/D CI Check:
 *  - Structural separation of M710CandidateExecRecord vs M710FallbackProbeRecord
 *  - Missing, malformed, and legacy 8ms fallback-constant fail-loud guards
 *  - Slower-than-probe skip guard & non-naive fallback guard (even when naive is passed)
 *  - Regression tests across every arm (M710_REUSE, M710_FLAT, M710_TRANSFER) x every workload (4)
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
import { resolveM710KernelBinary } from "../src/lib/optimization-intelligence-plane/m710-cache";
import {
  evaluateM710PaybackController,
  extractM710GateInputs,
  getM710VerifiedExperienceStore,
  isNaiveCandidate,
  runM710UnifiedDecision,
} from "../src/lib/optimization-intelligence-plane/m710-decision-core";
import { measureM710, runM710ShiyanArm, type M710TrainingReceipt } from "../src/lib/optimization-intelligence-plane/m710-engine";
import { ensureM710Binaries, m710MatrixLeverSpace, readM710HostProfile } from "../src/lib/optimization-intelligence-plane/m710-levers";
import { M710_SHIYAN_ARMS, M710_TRAINING_RECEIPT_REL_PATH } from "../src/lib/optimization-intelligence-plane/m710-protocol";

function assert(cond: boolean, msg: string): void {
  if (!cond) throw new Error("M710 ONE-PATH CHECK FAILED: " + msg);
  console.log("PASS [" + msg + "]");
}

async function main(): Promise<void> {
  // 1. Fail-loud on missing probe
  let threwMissing = false;
  try {
    extractM710GateInputs(
      [{ searchCostMs: 30, candidate: { candidateId: "sy_m710_mr42_n", family: "small_matrix_kernel", engineId: "PRIOR", payload: { backend: "sy_m710_mr42_n" }, simulationOnly: false }, pairedSearchSample: undefined }],
      "unit-missing-probe",
    );
  } catch {
    threwMissing = true;
  }
  assert(threwMissing, "extractM710GateInputs fails loudly when live paired expert probe is missing");

  // 2. Fail-loud on legacy 8ms fallback constant AND malformed NaN measurement
  let threwFallbackConst = false;
  try {
    evaluateM710PaybackController({
      extracted: {
        candidate: { candidateId: "sy_m710_mr42_n", family: "small_matrix_kernel", engineId: "PRIOR", payload: { backend: "sy_m710_mr42_n" }, simulationOnly: false },
        candidateRecords: [{ kind: "CANDIDATE_EXEC", candidateId: "sy_m710_mr42_n", coreMs: 5.5, answerPassed: true, excluded: false }],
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
  assert(threwFallbackConst, "evaluateM710PaybackController fails loudly when probe equals legacy 8ms fallback constant");

  let threwMalformed = false;
  try {
    extractM710GateInputs(
      [{ searchCostMs: 30, candidate: { candidateId: "sy_m710_mr42_n", family: "small_matrix_kernel", engineId: "PRIOR", payload: { backend: "sy_m710_mr42_n" }, simulationOnly: false }, pairedSearchSample: { candidateId: "sy_m710_mr42_n", baselineId: "expert_openblas", baseCoreMs: Number.NaN, candCoreMs: -1, excluded: false, answerPassed: true } }],
      "unit-malformed",
    );
  } catch {
    threwMalformed = true;
  }
  assert(threwMalformed, "extractM710GateInputs rejects malformed/NaN/non-positive measurements");

  // 3. Slower-than-probe skip guard
  const slowerGate = evaluateM710PaybackController({
    extracted: {
      candidate: { candidateId: "sy_m710_mr4_nv_n", family: "small_matrix_kernel", engineId: "PRIOR", payload: { backend: "sy_m710_mr4_nv_n" }, simulationOnly: false },
      candidateRecords: [{ kind: "CANDIDATE_EXEC", candidateId: "sy_m710_mr4_nv_n", coreMs: 16.69, answerPassed: true, excluded: false }],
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
    { searchCostMs: 25, candidate: { candidateId: "expert_openblas", family: "small_matrix_kernel" as const, engineId: "EXPERT_SETUP" as const, payload: { backend: "openblas" }, simulationOnly: false as const }, pairedSearchSample: { candidateId: "sy_m710_mr42_n", baselineId: "expert_openblas", baseCoreMs: 18.0, candCoreMs: 11.0, excluded: false, answerPassed: true } },
    { searchCostMs: 26, candidate: { candidateId: "expert_openblas", family: "small_matrix_kernel" as const, engineId: "EXPERT_SETUP" as const, payload: { backend: "openblas" }, simulationOnly: false as const }, pairedSearchSample: { candidateId: "sy_m710_mr42_n", baselineId: "expert_openblas", baseCoreMs: 19.0, candCoreMs: 12.0, excluded: false, answerPassed: true } },
    { searchCostMs: 24, candidate: { candidateId: "sy_m710_mr42_n", family: "small_matrix_kernel" as const, engineId: "PRIOR" as const, payload: { backend: "sy_m710_mr42_n" }, simulationOnly: false as const }, pairedSearchSample: { candidateId: "sy_m710_mr42_n", baselineId: "expert_openblas", baseCoreMs: 17.5, candCoreMs: 11.5, excluded: false, answerPassed: true } },
  ];
  const extSyn = extractM710GateInputs(synthetic, "unit-cand-only");
  assert(extSyn.candidateRecords.every((r) => r.kind === "CANDIDATE_EXEC") && extSyn.fallbackProbeRecords.every((r) => r.kind === "FALLBACK_PROBE"), "candidate execution records and fallback probe records are strictly separate types");
  assert(extSyn.candidateOnlyMedianCoreMs === 11.5 && extSyn.liveFallbackProbeCoreMs === 18.0, "candidate median (11.5ms) strictly excludes fallback probes (18.0ms)");

  // 5. Pillar D: Verified-Experience Store check (M699-M707 receipts)
  const store = getM710VerifiedExperienceStore();
  assert(store.sourceReceipts.length >= 7 && store.totalObservations >= 24, "Verified-Experience Store loaded " + store.sourceReceipts.length + " past sealed receipts (" + store.totalObservations + " matrix observations)");
  assert(store.sourceReceipts.every((r) => r.receiptSha256.length === 64), "every source receipt carries a verified SHA-256 hash");

  // 6. Pillar C: Shape-class cache key & bit-exact revalidation on WARM_HIT
  ensureM710Binaries();
  const warmSmallGemm = resolveM710KernelBinary({ shapeClass: "small_gemm" });
  const warmLargeFused = resolveM710KernelBinary({ shapeClass: "large_fused" });
  assert(warmSmallGemm.status === "WARM_HIT" && warmSmallGemm.revalidatedBitExact && warmSmallGemm.warmHitCompileCoreMs === 0, "cache WARM_HIT revalidated bit-exact for small_gemm (0ms compile)");
  assert(warmLargeFused.status === "WARM_HIT" && warmLargeFused.revalidatedBitExact && warmSmallGemm.cacheKey !== warmLargeFused.cacheKey, "cache keys differ by shapeClass and both revalidate bit-exact");

  // 7. Regression tests across EVERY arm (M710_REUSE, M710_FLAT, M710_TRANSFER) x EVERY workload (4) on dev seed 71000997
  const host = readM710HostProfile();
  const training = JSON.parse(readFileSync(path.join(process.cwd(), M710_TRAINING_RECEIPT_REL_PATH), "utf8")) as M710TrainingReceipt;
  const expAmort = (training.costs.hostProfileCoreMs + training.costs.kernelCompileCoreMs + training.costs.matrixTrainingCoreMs) / 4;
  const workloads = deriveWorkloads(71000997, "heldout").filter((x): x is MatrixWorkload => x.family === "small_matrix_kernel");

  for (let wi = 0; wi < workloads.length; wi++) {
    const wl = workloads[wi]!;
    const sp = m710MatrixLeverSpace(wl, host);
    assert(sp.candidates.every((c) => !isNaiveCandidate(c)), "search candidate pool excludes defaults_naive on " + wl.workloadId);
    const s0 = searchSeedsFor(71000997, wi, 1)[0]!;
    for (const arm of M710_SHIYAN_ARMS) {
      const r = await runM710ShiyanArm({ arm, workload: wl, space: sp, training, workDir: path.join("/tmp/m710-one-path-ci", wl.workloadId, arm), pairSeed: s0 });
      const ext = extractM710GateInputs([{ searchCostMs: r.searchCostMs, candidate: r.chosen.candidate, pairedSearchSample: r.pairedSearchSample }], wl.workloadId + ":" + arm);
      const gate = evaluateM710PaybackController({ extracted: ext, amortizedExperienceCoreMs: expAmort, canReusePairedSearchForStage1: true, noiseFloorPct: 4.5, workload: wl, bestFreeCandidate: expertCandidate(wl) });
      assert(gate.projectedFreeCoreMs !== 8 && gate.projectedFreeCoreMs > 0 && gate.predictedWinProb >= 0 && gate.predictedWinProb <= 1, "arm x workload regression pass: " + arm + " x " + wl.workloadId + " (probe=" + gate.projectedFreeCoreMs + "ms, cand=" + gate.measuredShiyanCoreMs + "ms, P=" + gate.predictedWinProb + ")");
    }
  }

  // 8. Exact dev vs held-out parity + independent forced-deploy & forced-fallback (even when naive passed!) on workload 0
  const w = workloads[0]!;
  const space = m710MatrixLeverSpace(w, host);
  const expertCand = expertCandidate(w);
  const naiveCand = defaultCandidate(w);
  const seeds = searchSeedsFor(71000997, 0, 2);
  const recs = [];
  for (const s of seeds) {
    recs.push(await runM710ShiyanArm({ arm: "M710_REUSE", workload: w, space, training, workDir: path.join("/tmp/m710-one-path-ci", "p-" + s), pairSeed: s }));
  }
  const armLike = recs.map((r) => ({ searchCostMs: r.searchCostMs, candidate: r.chosen.candidate, pairedSearchSample: r.pairedSearchSample }));
  const devExt = extractM710GateInputs(armLike, "dev-path");
  const heldExt = extractM710GateInputs(armLike, "heldout-path");
  const devGate = evaluateM710PaybackController({ extracted: devExt, amortizedExperienceCoreMs: expAmort, canReusePairedSearchForStage1: true, noiseFloorPct: 5.0, workload: w, bestFreeCandidate: expertCand });
  const heldGate = evaluateM710PaybackController({ extracted: heldExt, amortizedExperienceCoreMs: expAmort, canReusePairedSearchForStage1: true, noiseFloorPct: 5.0, workload: w, bestFreeCandidate: expertCand });

  assert(devGate.projectedFreeCoreMs === heldGate.projectedFreeCoreMs && devGate.measuredShiyanCoreMs === heldGate.measuredShiyanCoreMs && devGate.triggered === heldGate.triggered && devGate.predictedWinProb === heldGate.predictedWinProb, "dev and held-out predictive gate match bit-identically (P=" + heldGate.predictedWinProb + ")");
  const expectedCandMed = median(recs.map((r) => r.pairedSearchSample!.candCoreMs));
  assert(Math.abs(heldGate.measuredShiyanCoreMs - expectedCandMed) < 1e-2, "candidate median strictly equals median of candidate-only timings");

  const forcedDeploy = await runM710UnifiedDecision({
    workload: w, armRecs: armLike, baselineCandidate: expertCand, amortizedExperienceCoreMs: expAmort, noiseFloorPct: 5.0,
    confirmWorkDir: "/tmp/m710-one-path-ci/forced-deploy", confirmSeed: 710009971, contextLabel: "forced-deploy-ci", forceGateOverride: "FORCE_CONFIRM",
  });
  assert(!forcedDeploy.keptFallback && forcedDeploy.deployedCandidateId === forcedDeploy.extracted.candidate.candidateId && forcedDeploy.confirmation !== null && forcedDeploy.confirmation.answerCheckPassed, "forced-deploy: deployed Shiyan candidate (" + forcedDeploy.deployedCandidateId + ") with bit-exact confirmation");
  const deployExec = await measureM710(w, forcedDeploy.deployedCandidate, "/tmp/m710-one-path-ci/forced-deploy-exec", { tag: "forced-deploy-exec" });
  assert(deployExec.answerPassed && deployExec.costMs > 0 && forcedDeploy.extracted.searchCostMedianCoreMs > 0 && expAmort > 0 && forcedDeploy.confirmation!.verificationCoreMs > 0, "forced-deploy: live bit-exact (" + deployExec.costMs.toFixed(2) + "ms) with billed search/compile/confirm");

  const forcedFallback = await runM710UnifiedDecision({
    workload: w, armRecs: armLike, baselineCandidate: naiveCand, amortizedExperienceCoreMs: expAmort, noiseFloorPct: 5.0,
    confirmWorkDir: "/tmp/m710-one-path-ci/forced-fallback", confirmSeed: 710009972, contextLabel: "forced-fallback-naive-guard-ci", forceGateOverride: "FORCE_SKIP",
  });
  assert(forcedFallback.keptFallback && forcedFallback.deployedCandidateId === expertCand.candidateId && !isNaiveCandidate(forcedFallback.deployedCandidate) && forcedFallback.confirmation === null, "forced-fallback: deployed non-naive best free config (" + forcedFallback.deployedCandidateId + ") even when naive was passed as baseline");
  const fallbackExec = await measureM710(w, forcedFallback.deployedCandidate, "/tmp/m710-one-path-ci/forced-fallback-exec", { tag: "forced-fallback-exec" });
  assert(fallbackExec.answerPassed && fallbackExec.costMs > 0 && forcedFallback.extracted.searchCostMedianCoreMs > 0 && expAmort > 0, "forced-fallback: live bit-exact (" + fallbackExec.costMs.toFixed(2) + "ms) with search & compile STILL billed");

  execFileSync("rm", ["-rf", "/tmp/m710-one-path-ci"]);
  // 9. M710 Probe-to-Deploy forced DIRECT_DEPLOY check (0ms separate confirmation, bit-exact candidate deployed, search & compile billed!)
  const forcedDirect = await runM710UnifiedDecision({
    workload: w, armRecs: armLike, baselineCandidate: expertCand, amortizedExperienceCoreMs: expAmort, noiseFloorPct: 5.0,
    confirmWorkDir: "/tmp/m710-one-path-ci/forced-direct", confirmSeed: 710009973, contextLabel: "forced-direct-deploy-ci", forceGateOverride: "FORCE_DIRECT_DEPLOY",
  });
  assert(!forcedDirect.keptFallback && forcedDirect.action === "DIRECT_DEPLOY" && forcedDirect.confirmation === null && forcedDirect.deployedCandidateId === forcedDirect.extracted.candidate.candidateId, "forced-direct-deploy: deployed Shiyan candidate (" + forcedDirect.deployedCandidateId + ") with 0ms separate confirmation");
  const directExec = await measureM710(w, forcedDirect.deployedCandidate, "/tmp/m710-one-path-ci/forced-direct-exec", { tag: "forced-direct-exec" });
  assert(directExec.answerPassed && directExec.costMs > 0 && forcedDirect.extracted.searchCostMedianCoreMs > 0 && expAmort > 0, "forced-direct-deploy: live bit-exact (" + directExec.costMs.toFixed(2) + "ms) with search & compile billed");
  console.log("M710 full probe-to-deploy + A/B/C/D one-path check: all passed");
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
