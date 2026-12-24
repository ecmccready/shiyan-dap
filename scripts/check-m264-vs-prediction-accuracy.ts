/**
 * M264 verification suite (PA1-PA10): Virtual Silicon Prediction Accuracy & Calibration Harness.
 */
import assert from "node:assert/strict";
import { execSync } from "node:child_process";
import { readFileSync } from "node:fs";
import path from "node:path";
import {
  DEFAULT_MAX_ALLOWED_MAE_PCT,
  MIN_PAIRWISE_RANK_AGREEMENT_RATIO,
  MULTISCALE_TIERS,
  evaluatePredictionCalibration,
  predictVirtualSiliconReductionPct,
  runPredictionAccuracyCalibration,
  verifyCalibrationManifestSeal,
  verifyCalibrationRecordSeal,
} from "../src/lib/virtual-competitiveness/prediction-accuracy";

const ROOT = process.cwd();

const EXPECTED_HONESTY_FOOTER =
  'CPU is the sole live customer execution substrate · GPU/TPU NOT_AVAILABLE · Virtual Silicon SIMULATION_ONLY · 4D-SCP STUB_ONLY · Physical chip NOT_ESTABLISHED · Acquisition gate LOCKED (0 of 5) · Physical board remains "needs real board".';

const EXPECTED_CLASSES = ["matrix-mult", "memory-hierarchy", "interconnect-network", "llm-inference-runtime"];

const FROZEN_PREFIXES = [
  "src/lib/level4/",
  "hw/scp4d/",
  "src/scp/",
  "src/app/api/v1/runs",
  "src/app/api/v1/exec/",
  "src/lib/aethel-v1/",
  "src/lib/aethel-exec/",
  "src/core/",
  "reports/",
  "src/acv/",
  "fixtures/",
  "README.md",
  "package.json",
  "package-lock.json",
  "db/migrations",
  "next.config.ts",
  "src/lib/customer-execution/",
  "src/lib/unified-proof-evidence/",
  "src/components/UnifiedProofEvidenceCard.tsx",
];

const NEW_FILES = [
  "src/lib/virtual-competitiveness/prediction-accuracy.ts",
  "scripts/check-m264-vs-prediction-accuracy.ts",
];

const HEX64 = /^[0-9a-f]{64}$/;
const r6 = (x: number): number => Math.round(x * 1e6) / 1e6;
const sign = (x: number): number => (x > 0 ? 1 : x < 0 ? -1 : 0);

function run(): void {
  const m1 = runPredictionAccuracyCalibration();
  const m2 = runPredictionAccuracyCalibration();
  const cal = m1.calibration;

  // PA1
  assert.equal(m1.classCount, 4, "PA1: classCount");
  assert.deepEqual(cal.records.map((r) => r.classId), EXPECTED_CLASSES, "PA1: classes");
  for (const r of cal.records) {
    assert.equal(r.measuredSubstrate, "CPU_LIVE", "PA1: measured substrate " + r.classId);
    assert.equal(r.predictorSubstrate, "SIMULATION_ONLY", "PA1: predictor substrate " + r.classId);
    assert.equal(r.measuredExactnessVerified, true, "PA1: measured exactness " + r.classId);
    assert.ok(r.measuredCpuModelReductionPct > 0, "PA1: measured reduction positive " + r.classId);
    assert.ok(HEX64.test(r.calibrationRecordSha256), "PA1: record hash format " + r.classId);
    assert.equal(verifyCalibrationRecordSeal(r), true, "PA1: record seal " + r.classId);
    assert.ok(r.m253ArtifactDigestSha256 !== null && HEX64.test(r.m253ArtifactDigestSha256), "PA1: artifact digest");
    const p = predictVirtualSiliconReductionPct(r.classId);
    assert.equal(p.predictedReductionPct, r.predictedReductionPct, "PA1: predictor consistency " + r.classId);
  }
  assert.throws(() => predictVirtualSiliconReductionPct("unknown-class"), "PA1: unknown class fails closed");
  console.log("PA1 PASS: 4 classes evaluated on live CPU_LIVE M253 vs Virtual Silicon SIMULATION_ONLY predictor with sealed records");

  // PA2
  let sumAbs = 0;
  let maxAbs = 0;
  for (const r of cal.records) {
    const signed = r6(r.predictedReductionPct - r.measuredCpuModelReductionPct);
    assert.equal(r.signedErrorPct, signed, "PA2: signed error " + r.classId);
    assert.equal(r.absoluteErrorPct, r6(Math.abs(signed)), "PA2: absolute error " + r.classId);
    assert.equal(r.withinCalibrationBand, r.absoluteErrorPct <= DEFAULT_MAX_ALLOWED_MAE_PCT, "PA2: band " + r.classId);
    sumAbs += r.absoluteErrorPct;
    maxAbs = Math.max(maxAbs, r.absoluteErrorPct);
  }
  assert.equal(cal.meanAbsoluteErrorPct, r6(sumAbs / cal.records.length), "PA2: MAE");
  assert.equal(cal.maxAbsoluteErrorPct, r6(maxAbs), "PA2: max abs");
  assert.ok(cal.meanAbsoluteErrorPct > 0, "PA2: residuals are honest and non-zero");
  console.log("PA2 PASS: error arithmetic exact (MAE=" + cal.meanAbsoluteErrorPct + "%, max=" + cal.maxAbsoluteErrorPct + "%)");

  // PA3
  assert.equal(cal.pairwisePairCount, 6, "PA3: 6 pairs");
  let agree = 0;
  for (let i = 0; i < cal.records.length; i++) {
    for (let j = i + 1; j < cal.records.length; j++) {
      const p = cal.pairwise.find((x) => x.classI === cal.records[i].classId && x.classJ === cal.records[j].classId);
      assert.ok(p, "PA3: pair present");
      const ps = sign(cal.records[i].predictedReductionPct - cal.records[j].predictedReductionPct);
      const ms = sign(cal.records[i].measuredCpuModelReductionPct - cal.records[j].measuredCpuModelReductionPct);
      assert.equal(p.predictedSign, ps, "PA3: predicted sign");
      assert.equal(p.measuredSign, ms, "PA3: measured sign");
      assert.equal(p.agrees, ps === ms, "PA3: agreement");
      if (ps === ms) agree += 1;
    }
  }
  assert.equal(cal.pairwiseAgreements, agree, "PA3: agreement count");
  assert.equal(cal.pairwiseRankAgreementRatio, r6(agree / 6), "PA3: ratio");
  assert.ok(cal.pairwiseRankAgreementRatio >= 0 && cal.pairwiseRankAgreementRatio <= 1, "PA3: ratio range");
  const expectedStatus =
    cal.meanAbsoluteErrorPct <= cal.maxAllowedMaePct && cal.pairwiseRankAgreementRatio >= MIN_PAIRWISE_RANK_AGREEMENT_RATIO
      ? "CALIBRATED"
      : "MISCALIBRATED_DRIFT";
  assert.equal(cal.calibrationStatus, expectedStatus, "PA3: status rule");
  console.log(
    "PA3 PASS: pairwise rank agreement " + agree + "/6 = " + cal.pairwiseRankAgreementRatio + ", status=" + cal.calibrationStatus,
  );

  // PA4
  const probe = m1.miscalibrationFaultProbe;
  assert.equal(probe.allFailClosed, true, "PA4: all probes fail closed");
  assert.ok(probe.cases.length >= 3, "PA4: probe cases");
  for (const c of probe.cases) {
    assert.equal(c.evaluation.calibrationStatus, "MISCALIBRATED_DRIFT", "PA4: " + c.label);
    assert.equal(c.canOverrideCpuGate, false, "PA4: override " + c.label);
    assert.equal(c.failClosed, true, "PA4: failClosed " + c.label);
  }
  assert.ok(probe.cases.some((c) => c.label === "INVERTED_PREDICTIONS"), "PA4: inverted probe");
  const inverted = cal.records.map((r, i, arr) => ({
    classId: r.classId,
    predictedReductionPct: arr[arr.length - 1 - i].predictedReductionPct,
    measuredCpuModelReductionPct: r.measuredCpuModelReductionPct,
  }));
  assert.equal(evaluatePredictionCalibration(inverted).calibrationStatus, "MISCALIBRATED_DRIFT", "PA4: direct inverted");
  assert.equal(
    evaluatePredictionCalibration(
      cal.records.map((r) => ({ ...r, predictedReductionPct: r.measuredCpuModelReductionPct })),
    ).calibrationStatus,
    "CALIBRATED",
    "PA4: perfect-prediction positive control",
  );
  assert.equal(
    evaluatePredictionCalibration(cal.records, Number.NaN).calibrationStatus,
    "MISCALIBRATED_DRIFT",
    "PA4: invalid limit fails closed",
  );
  console.log("PA4 PASS: miscalibration fault probes flip fail closed to MISCALIBRATED_DRIFT");

  // PA5
  assert.equal(m1.predictor.predictorSubstrate, "SIMULATION_ONLY", "PA5: predictor substrate");
  assert.equal(m1.predictor.evidenceOnly, true, "PA5: predictor evidenceOnly");
  assert.equal(m1.predictor.canOverrideCpuGate, false, "PA5: predictor override");
  assert.equal(m1.predictor.readsMeasuredCpuOutcomes, false, "PA5: predictor independent of measurement");
  assert.deepEqual([...m1.predictor.multiscaleTiers], ["CELL", "CLUSTER", "GLOBAL"], "PA5: multiscale tiers");
  assert.deepEqual([...MULTISCALE_TIERS], ["CELL", "CLUSTER", "GLOBAL"], "PA5: tier constant");
  for (const p of m1.predictor.predictions) {
    assert.equal(p.predictorSubstrate, "SIMULATION_ONLY", "PA5: prediction substrate");
    assert.equal(p.evidenceOnly, true, "PA5: prediction evidenceOnly");
    assert.equal(p.canOverrideCpuGate, false, "PA5: prediction override");
    assert.deepEqual(p.multiscale.map((t) => t.tier), ["CELL", "CLUSTER", "GLOBAL"], "PA5: prediction tiers");
  }
  assert.equal(m1.virtualSiliconEvidence.mode, "SIMULATION_ONLY", "PA5: VS mode");
  assert.equal(m1.virtualSiliconEvidence.evidenceOnly, true, "PA5: VS evidenceOnly");
  assert.equal(m1.virtualSiliconEvidence.canOverrideCpuGate, false, "PA5: VS override");
  assert.equal(cal.canOverrideCpuGate, false, "PA5: calibration override");
  console.log("PA5 PASS: multiscale CELL -> CLUSTER -> GLOBAL Virtual Silicon evidence is SIMULATION_ONLY, evidenceOnly, cannot override CPU gate");

  // PA6
  assert.ok(m1.liveCpuSummaryMs.totalMs > 0, "PA6: live totalMs > 0");
  assert.ok(m1.liveCpuSummaryMs.m253LiveMs > 0, "PA6: live m253 ms > 0");
  assert.equal(m1.liveCpuSummaryMs.includedInDigest, false, "PA6: live excluded flag");
  assert.equal(m1.liveCpuSummaryMs.substrate, "CPU_LIVE", "PA6: live substrate");
  assert.equal(verifyCalibrationManifestSeal(m1), true, "PA6: manifest seal verifies without live timings");
  const tamperedLive = { ...m1, liveCpuSummaryMs: { ...m1.liveCpuSummaryMs, totalMs: m1.liveCpuSummaryMs.totalMs + 1000 } };
  assert.equal(verifyCalibrationManifestSeal(tamperedLive), true, "PA6: live timings not part of seal");
  const tamperedRecord = {
    ...m1,
    calibration: { ...cal, meanAbsoluteErrorPct: 0 },
  };
  assert.equal(verifyCalibrationManifestSeal(tamperedRecord), false, "PA6: tampered calibration breaks seal");
  console.log("PA6 PASS: real live CPU execution totalMs=" + m1.liveCpuSummaryMs.totalMs + " excluded from calibrationManifestSha256");

  // PA7
  assert.equal(m1.calibrationManifestSha256, m2.calibrationManifestSha256, "PA7: manifest hash reproducible");
  assert.deepEqual(
    cal.records.map((r) => r.calibrationRecordSha256),
    m2.calibration.records.map((r) => r.calibrationRecordSha256),
    "PA7: record hashes reproducible",
  );
  assert.ok(HEX64.test(m1.calibrationManifestSha256), "PA7: manifest hash format");
  console.log("PA7 PASS: reproducible calibrationManifestSha256=" + m1.calibrationManifestSha256);

  // PA8
  assert.equal(m1.milestone, "M264", "PA8: milestone");
  assert.equal(m1.substrate, "CPU_LIVE", "PA8: substrate");
  assert.equal(m1.commercialPosture.claimedAchievedSavings, false, "PA8: claimed savings");
  assert.equal(m1.commercialPosture.customerSavingsStatus, "UNMEASURED_UNTIL_CUSTOMER_RUN", "PA8: savings status");
  assert.equal(m1.commercialPosture.acquisitionGate, "LOCKED (0 of 5)", "PA8: acquisition gate");
  assert.equal(m1.commercialPosture.coreMetric, "Verified useful outcomes / Total compute cost", "PA8: core metric");
  assert.equal(m1.costModelUnitsOnly, true, "PA8: costModelUnitsOnly");
  assert.equal(m1.blackwellPosture.fabricatedHardwareNumbers, false, "PA8: fabricated");
  assert.equal(m1.blackwellPosture.measuredBlackwellMetrics, null, "PA8: measured Blackwell");
  assert.equal(m1.blackwellPosture.gpuAvailability, "NOT_AVAILABLE", "PA8: GPU");
  assert.ok(m1.canonicalAnchors.archiveRootDigest.startsWith("33a3efb3"), "PA8: anchor 1");
  assert.ok(m1.canonicalAnchors.portableModelRefDigest.startsWith("8cd9f51c"), "PA8: anchor 2");
  assert.equal(m1.honestyFooter, EXPECTED_HONESTY_FOOTER, "PA8: footer");
  console.log("PA8 PASS: honesty boundaries verified");

  // PA9
  const bannedPatterns = [
    { label: "banned-l", re: new RegExp("\\b" + "la" + "yer" + "\\b", "i") },
    { label: "banned-d", re: new RegExp("diag" + "nos", "i") },
    { label: "banned-p", re: new RegExp("\\b" + "pati" + "ents?" + "\\b", "i") },
    { label: "ts-any-colon", re: new RegExp(":\\s*" + "an" + "y" + "\\b") },
    { label: "ts-any-as", re: new RegExp("\\bas\\s+" + "an" + "y" + "\\b") },
    { label: "ts-any-generic", re: new RegExp("<" + "an" + "y" + ">") },
  ];
  for (const rel of NEW_FILES) {
    const content = readFileSync(path.join(ROOT, rel), "utf8");
    for (const pat of bannedPatterns) {
      assert.equal(pat.re.test(content), false, "PA9: pattern " + pat.label + " matched in " + rel);
    }
  }
  console.log("PA9 PASS: 0 banned terms and 0 TypeScript any usages");

  // PA10
  const statusOut = execSync("git status --porcelain --untracked-files=all", { cwd: ROOT, encoding: "utf8" });
  const changedPaths = statusOut
    .split("\n")
    .filter((l) => l.trim().length > 0)
    .map((l) => l.slice(3).trim());
  for (const p of changedPaths) {
    for (const frozen of FROZEN_PREFIXES) {
      assert.equal(p === frozen || p.startsWith(frozen), false, "PA10: frozen path modified: " + p);
    }
    assert.ok(NEW_FILES.includes(p), "PA10: unexpected change: " + p);
  }
  console.log("PA10 PASS: zero frozen-path or existing-file modifications");

  for (const r of cal.records) {
    console.log(
      "  " + r.classId + " predicted=" + r.predictedReductionPct + "% measured=" + r.measuredCpuModelReductionPct +
        "% signedErr=" + r.signedErrorPct + " absErr=" + r.absoluteErrorPct + " withinBand=" + r.withinCalibrationBand +
        " record=" + r.calibrationRecordSha256.slice(0, 12),
    );
  }
  console.log(
    "  MAE=" + cal.meanAbsoluteErrorPct + "% maxAbs=" + cal.maxAbsoluteErrorPct + "% rankAgreement=" +
      cal.pairwiseRankAgreementRatio + " status=" + cal.calibrationStatus,
  );
  console.log("  upstream m253=" + m1.upstream.m253HarnessManifestSha256 + " m254=" + m1.upstream.m254SuiteManifestSha256);
  console.log("M264 CHECK SUITE: PA1-PA10 10/10 PASS");
}

try {
  run();
} catch (err) {
  console.error("M264 CHECK SUITE FAILED:", err);
  process.exit(1);
}
