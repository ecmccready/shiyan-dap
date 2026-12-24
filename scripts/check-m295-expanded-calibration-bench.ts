/**
 * M295 check - Counterfactual Small-Sample Guard & Expanded Calibration Bench.
 * Runs CB1-CB10. Read-only; no writes.
 */

import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";
import path from "node:path";
import { performance } from "node:perf_hooks";
import {
  M272_EXPECTED_ANCHOR_SHA256,
  M288_EXPECTED_TOPOLOGY_SHA256,
  M289_EXPECTED_PROJECTION_SHA256,
  M295_HONESTY_FOOTER,
  MIN_CPU_LIVE_CLASSES_FOR_PROMOTION,
  PERTURBATION_BOUND_FRACTION,
  buildExpandedCalibrationBenchSnapshot,
  evaluateCalibrationPromotionGuard,
  verifyExpandedCalibrationSeal,
  type ExpandedCalibrationBenchSnapshot,
} from "../src/lib/multiscale-chip/expanded-calibration-bench";
import {
  runCounterfactualVsCalibrationLoop,
  verifyCounterfactualCalibrationManifestSeal,
} from "../src/lib/self-advancement/counterfactual-vs-calibration-loop";

const NEW_FILES = [
  "src/lib/multiscale-chip/expanded-calibration-bench.ts",
  "scripts/check-m295-expanded-calibration-bench.ts",
];
const FOOTER = M295_HONESTY_FOOTER;
const results: string[] = [];
function pass(msg: string): void {
  results.push(msg);
  console.log(msg);
}

const t0 = performance.now();
const snap: ExpandedCalibrationBenchSnapshot = buildExpandedCalibrationBenchSnapshot();
const coldMs = performance.now() - t0;

// CB1
{
  assert.equal(snap.m272AnchorDigest, M272_EXPECTED_ANCHOR_SHA256, "CB1 M272 digest");
  assert.equal(snap.m272AnchorSealValid, true, "CB1 M272 seal");
  assert.equal(snap.m272AnchorDigestMatchesExpected, true);
  assert.equal(snap.m288TopologyDigest, M288_EXPECTED_TOPOLOGY_SHA256, "CB1 M288 digest");
  assert.equal(snap.m288TopologySealValid, true, "CB1 M288 seal");
  assert.equal(snap.m288TopologyDigestMatchesExpected, true);
  assert.equal(snap.m289ProjectionDigest, M289_EXPECTED_PROJECTION_SHA256, "CB1 M289 digest");
  assert.equal(snap.m289ProjectionSealValid, true, "CB1 M289 seal");
  assert.equal(snap.m289ProjectionDigestMatchesExpected, true);
  pass(
    "CB1 PASS: live M272 " + snap.m272AnchorDigest + ", M288 " + snap.m288TopologyDigest + ", M289 " +
      snap.m289ProjectionDigest + " loaded, seals valid, all match expected anchors",
  );
}

// CB2
{
  const g = snap.smallSampleGuard;
  assert.equal(g.realCpuLiveClassCount, 4, "CB2 real class count");
  assert.equal(g.minRequiredCpuLiveClasses, 12, "CB2 min required");
  assert.equal(MIN_CPU_LIVE_CLASSES_FOR_PROMOTION, 12);
  assert.equal(g.deficitClassesNeeded, 8, "CB2 deficit");
  assert.equal(g.promotionAllowed, false, "CB2 promotion blocked");
  assert.equal(g.validationStatus, "SMALL_SAMPLE_GUARD_BLOCKED_NEEDS_MORE_CPU_LIVE_CLASSES", "CB2 status");
  assert.equal(g.syntheticProfilesCountedTowardCpuLive, 0);
  pass(
    "CB2 PASS: small-sample guard blocks promotion (realCpuLiveClassCount " + g.realCpuLiveClassCount + " < minRequired " +
      g.minRequiredCpuLiveClasses + ", deficit " + g.deficitClassesNeeded + ", promotionAllowed " + g.promotionAllowed +
      ", " + g.validationStatus + ")",
  );
}

// CB3
{
  const probe = snap.syntheticRejectionProbe;
  assert.equal(probe.offeredSyntheticProfiles, 16);
  assert.equal(probe.requestedCountSyntheticAsCpuLive.promotionAllowed, false, "CB3 synthetic request rejected");
  assert.equal(probe.requestedCountSyntheticAsCpuLive.syntheticCountingRejected, true);
  assert.equal(probe.requestedCountSyntheticAsCpuLive.effectiveCountedClassCount, 4);
  assert.equal(probe.offeredWithoutRequest.promotionAllowed, false, "CB3 synthetic offered rejected");
  assert.equal(probe.offeredWithoutRequest.effectiveCountedClassCount, 4);
  assert.equal(probe.syntheticNeverSatisfiesGate, true);
  const direct = evaluateCalibrationPromotionGuard({
    realCpuLiveClassCount: 4,
    syntheticStressBenchProfileCount: 16,
    requestCountSyntheticAsCpuLive: true,
    looCvCriteriaPassed: true,
  });
  assert.equal(direct.promotionAllowed, false, "CB3 direct synthetic inflation");
  const twelve = evaluateCalibrationPromotionGuard({
    realCpuLiveClassCount: 12,
    syntheticStressBenchProfileCount: 0,
    requestCountSyntheticAsCpuLive: false,
    looCvCriteriaPassed: true,
  });
  assert.equal(twelve.promotionAllowed, true, "CB3 12 real classes + passing LOO meets threshold");
  assert.equal(probe.thresholdUnitCheckTwelveRealClassesPassingLoo.promotionAllowed, true);
  assert.equal(probe.thresholdUnitCheckTwelveRealClassesFailingLoo.promotionAllowed, false, "CB3 12 classes failing LOO blocked");
  assert.equal(probe.thresholdUnitCheckElevenRealPlusSynthetic.promotionAllowed, false, "CB3 11 real + 16 synthetic blocked");
  assert.equal(snap.smallSampleGuard.promotionAllowed, false, "CB3 live guard remains blocked");
  pass(
    "CB3 PASS: synthetic-inflation probe (16 synthetic profiles, explicit request to count them) keeps promotionAllowed false and effective count 4; pure unit check: 12 real CPU_LIVE classes with passing LOO-CV meets the threshold (promotionAllowed true), 12 with failing LOO-CV blocked, 11 real + 16 synthetic blocked; live guard remains blocked",
  );
}

// CB4
{
  const b = snap.syntheticStressBench;
  assert.equal(b.profileCount, 16, "CB4 16 profiles");
  assert.equal(b.profiles.length, 16);
  assert.deepEqual([...b.verticesCovered].sort((x, y) => x - y), Array.from({ length: 16 }, (_, i) => i), "CB4 vertices 0..15");
  const classes = Object.keys(b.profilesPerClass).sort();
  assert.equal(classes.length, 4, "CB4 4 classes");
  for (const c of classes) assert.equal(b.profilesPerClass[c], 4, "CB4 4 profiles for " + c);
  for (const p of b.profiles) {
    assert.equal(p.synthetic, true, "CB4 synthetic tag " + p.profileId);
    assert.equal(p.countsTowardCpuLiveValidation, false, "CB4 not counted " + p.profileId);
    assert.equal(p.tag, "SIMULATION_ONLY_SYNTHETIC_STRESS_BENCH");
  }
  assert.equal(b.tag, "SIMULATION_ONLY_SYNTHETIC_STRESS_BENCH");
  assert.equal(b.countsTowardCpuLiveValidation, false);
  pass(
    "CB4 PASS: 16 synthetic profiles cover tesseract vertices 0..15 and 4 workload classes x 4 (" +
      classes.map((c) => c + "=" + b.profilesPerClass[c]).join(", ") + "); every profile synthetic: true, countsTowardCpuLiveValidation: false, tag " + b.tag,
  );
}

// CB5
{
  const curves = snap.syntheticStressBench.shrinkageCurves;
  assert.deepEqual(curves.map((c) => c.lambda), [0.0, 0.25, 1.0], "CB5 lambdas");
  for (const c of curves) {
    for (const [k, v] of [["inSampleMae", c.inSampleMae], ["cvMae", c.cvMae], ["weightL2Norm", c.weightL2Norm], ["generalizationGap", c.generalizationGap]] as const) {
      assert.ok(Number.isFinite(v), "CB5 finite " + k + " lambda " + c.lambda);
    }
    assert.ok(c.inSampleMae >= 0 && c.cvMae >= 0 && c.weightL2Norm >= 0, "CB5 non-negative lambda " + c.lambda);
    assert.ok(Math.abs(c.generalizationGap - (c.cvMae - c.inSampleMae)) < 1e-9, "CB5 gap definition");
    assert.equal(c.foldCvMae.length, 4);
  }
  for (let i = 1; i < curves.length; i++) {
    assert.ok(curves[i].weightL2Norm <= curves[i - 1].weightL2Norm, "CB5 weight norm non-increasing");
  }
  assert.ok(curves[curves.length - 1].weightL2Norm < curves[0].weightL2Norm, "CB5 shrinkage reduces norm");
  pass(
    "CB5 PASS: ridge levels " + curves.map((c) => "lambda=" + c.lambda + " inSampleMae=" + c.inSampleMae + " cvMae=" + c.cvMae +
      " gap=" + c.generalizationGap + " weightL2Norm=" + c.weightL2Norm).join(" | ") +
      "; weightL2Norm monotonically non-increasing; gap non-increasing: " + snap.syntheticStressBench.shrinkageSummary.generalizationGapMonotonicallyNonIncreasing,
  );
}

// CB6
{
  const live = runCounterfactualVsCalibrationLoop();
  assert.equal(verifyCounterfactualCalibrationManifestSeal(live), true);
  const r = snap.realM272Summary;
  assert.equal(r.counterfactualCalibrationManifestSha256, live.counterfactualCalibrationManifestSha256, "CB6 digest preserved");
  assert.equal(r.inSampleMaePct, live.crossValidation.inSampleMeanAbsoluteErrorPct, "CB6 in-sample preserved");
  assert.equal(r.nestedLoocvMaePct, live.crossValidation.nestedLeaveOneOut.meanAbsoluteErrorPct, "CB6 nested LOO preserved");
  assert.equal(r.fixedShapeLoocvMaePct, live.crossValidation.fixedShapeLeaveOneOut.meanAbsoluteErrorPct);
  assert.equal(r.generalizationStatus, live.crossValidation.generalizationStatus);
  assert.equal(r.realCpuLiveClassCount, 4);
  assert.equal(r.substrate, "CPU_LIVE");
  assert.equal(r.separatedFromSyntheticBench, true);
  assert.equal(r.modified, false);
  // Synthetic curves are ratio-scale MAE, never merged into the M272 pct metrics.
  for (const c of snap.syntheticStressBench.shrinkageCurves) {
    assert.notEqual(c.inSampleMae, r.inSampleMaePct);
    assert.equal(c.countsTowardCpuLiveValidation, false);
  }
  pass(
    "CB6 PASS: M272 real CPU_LIVE metrics preserved untouched (digest " + r.counterfactualCalibrationManifestSha256 +
      ", inSampleMaePct " + r.inSampleMaePct + ", nestedLoocvMaePct " + r.nestedLoocvMaePct + ", fixedShapeLoocvMaePct " +
      r.fixedShapeLoocvMaePct + ", " + r.generalizationStatus + "); kept separate from the synthetic bench",
  );
}

// CB7
{
  let checked = 0;
  let maxAbsRel = 0;
  for (const p of snap.syntheticStressBench.profiles) {
    assert.ok(p.perturbedEffectiveCostRatio > 0 && p.perturbedEffectiveCostRatio < 1, "CB7 effective ratio bounds " + p.profileId);
    assert.ok(p.sourceEffectiveCostRatio > 0 && p.sourceEffectiveCostRatio < 1);
    checked++;
    for (const t of p.termRatios) {
      if (t.perturbedRatio === null) {
        assert.equal(t.ratioStatus, "NO_RATIO_EXPLICIT_ZERO_IDLE");
        continue;
      }
      assert.ok(t.perturbedRatio > 0 && t.perturbedRatio < 1, "CB7 term ratio bounds " + p.profileId + " " + t.term + " " + t.perturbedRatio);
      assert.ok(Math.abs(t.appliedRelativePerturbation) <= PERTURBATION_BOUND_FRACTION + 1e-12, "CB7 within +/-10%");
      maxAbsRel = Math.max(maxAbsRel, Math.abs(t.appliedRelativePerturbation));
      checked++;
    }
  }
  pass(
    "CB7 PASS: all " + checked + " perturbed cost ratios (term-level and effective) strictly inside (0, 1); max |relative perturbation| " +
      maxAbsRel.toFixed(6) + " <= " + PERTURBATION_BOUND_FRACTION,
  );
}

// CB8
{
  assert.equal(snap.executionSubstrate, "SIMULATION_ONLY");
  assert.equal(snap.liveCustomerSubstrate, "CPU_LIVE");
  assert.equal(snap.evidenceOnly, true);
  assert.equal(snap.canOverrideCpuGate, false);
  assert.equal(snap.customerSavingsStatus, "UNMEASURED_UNTIL_CUSTOMER_RUN");
  assert.equal(snap.claimedAchievedSavings, false);
  assert.equal(snap.honestyFooter, FOOTER);
  assert.equal(
    FOOTER,
    'CPU is the sole live customer execution substrate · GPU/TPU NOT_AVAILABLE · Virtual Silicon SIMULATION_ONLY · 4D-SCP STUB_ONLY · Physical chip NOT_ESTABLISHED · Acquisition gate LOCKED (0 of 5) · Physical board remains "needs real board".',
  );
  pass("CB8 PASS: honesty boundaries held (SIMULATION_ONLY bench, CPU_LIVE sole live substrate, evidenceOnly true, canOverrideCpuGate false, UNMEASURED_UNTIL_CUSTOMER_RUN, verbatim honesty footer)");
}

// CB9
{
  const seal = verifyExpandedCalibrationSeal(snap);
  assert.equal(seal.valid, true, "CB9 seal valid");
  assert.equal(seal.expectedSha256, snap.expandedCalibrationManifestSha256);
  const tampered = { ...snap, customerSavingsStatus: "UNMEASURED_UNTIL_CUSTOMER_RUN", smallSampleGuard: { ...snap.smallSampleGuard, promotionAllowed: true } } as unknown as ExpandedCalibrationBenchSnapshot;
  assert.equal(verifyExpandedCalibrationSeal(tampered).valid, false, "CB9 tamper rejected");
  const tampered2 = { ...snap, expandedCalibrationManifestSha256: "0".repeat(64) } as ExpandedCalibrationBenchSnapshot;
  assert.equal(verifyExpandedCalibrationSeal(tampered2).valid, false, "CB9 digest tamper rejected");
  const t1 = performance.now();
  const again = buildExpandedCalibrationBenchSnapshot();
  const warmMs = performance.now() - t1;
  assert.equal(again, snap, "CB9 memoized identity");
  assert.equal(again.expandedCalibrationManifestSha256, snap.expandedCalibrationManifestSha256);
  assert.ok(warmMs < 1, "CB9 warm call < 1 ms, got " + warmMs);
  const frozenDeep = (v: unknown): boolean => {
    if (v === null || typeof v !== "object") return true;
    if (!Object.isFrozen(v)) return false;
    return Object.values(v as Record<string, unknown>).every(frozenDeep);
  };
  assert.equal(frozenDeep(snap), true, "CB9 deeply frozen");
  pass(
    "CB9 PASS: expandedCalibrationManifestSha256 " + snap.expandedCalibrationManifestSha256 +
      " seal verified, tamper rejected (guard flip and digest change), memoized deeply frozen snapshot (cold " + coldMs.toFixed(1) +
      " ms, second call " + warmMs.toFixed(4) + " ms)",
  );
}

// CB10
{
  const root = process.cwd();
  const banned = [
    new RegExp("\\b" + "la" + "yer" + "\\b", "i"),
    new RegExp("diag" + "nos", "i"),
    new RegExp("\\b" + "pati" + "ents?" + "\\b", "i"),
  ];
  const anyRe = new RegExp("(:\\s*|<|\\bas\\s+|\\|\\s*|&\\s*)" + "an" + "y" + "\\b");
  for (const rel of NEW_FILES) {
    const content = readFileSync(path.join(root, rel), "utf8");
    for (const re of banned) assert.equal(re.test(content), false, "CB10 banned term in " + rel);
    assert.equal(anyRe.test(content), false, "CB10 TypeScript escape type in " + rel);
    for (const frag of ["r" + "oe", "misdiag" + "nos", "global" + "-snapshot", "/" + "global" + "/"]) {
      assert.equal(rel.toLowerCase().includes(frag), false, "CB10 protected path " + rel);
    }
  }
  const status = execFileSync("git", ["status", "--porcelain", "--untracked-files=all"], { cwd: root, encoding: "utf8" })
    .split("\n")
    .map((l) => l.trim())
    .filter((l) => l.length > 0);
  for (const line of status) {
    const file = line.slice(3);
    assert.ok(line.startsWith("??") && NEW_FILES.includes(file), "CB10 unexpected change: " + line);
  }
  const diffNames = execFileSync("git", ["diff", "--name-only", "origin/main"], { cwd: root, encoding: "utf8" }).trim();
  assert.equal(diffNames, "", "CB10 no tracked-file edits vs origin/main");
  pass("CB10 PASS: zero banned terms, zero TypeScript escape type, zero protected paths, zero edits to frozen/existing files (status: " + (status.join("; ") || "clean") + ")");
}

console.log("");
console.log("M295 CB1-CB10: " + results.length + "/10 PASS");
console.log("expandedCalibrationManifestSha256: " + snap.expandedCalibrationManifestSha256);
console.log(FOOTER);
if (results.length !== 10) process.exit(1);
