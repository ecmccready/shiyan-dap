/**
 * M272 verification suite (VC1-VC10): Counterfactual Virtual Silicon Calibration Loop.
 */
import assert from "node:assert/strict";
import { execSync } from "node:child_process";
import { readFileSync } from "node:fs";
import path from "node:path";
import {
  CALIBRATION_BAND_PCT,
  CALIBRATION_PARAMETER_BOUNDS,
  IDENTITY_PARAMETERS,
  M264_EXPECTED_CALIBRATION_MANIFEST_SHA256,
  M272_HONESTY_FOOTER,
  evaluateCalibrationClaim,
  parametersWithinBounds,
  runCounterfactualVsCalibrationLoop,
  verifyCounterfactualCalibrationManifestSeal,
} from "../src/lib/self-advancement/counterfactual-vs-calibration-loop";
import {
  runPredictionAccuracyCalibration,
  verifyCalibrationManifestSeal,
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
  "src/lib/virtual-competitiveness/",
  "src/lib/production-execution/",
];

const NEW_FILES = [
  "src/lib/self-advancement/counterfactual-vs-calibration-loop.ts",
  "scripts/check-m272-counterfactual-vs-calibration-loop.ts",
];

const HEX64 = /^[0-9a-f]{64}$/;

function run(): void {
  const m1 = runCounterfactualVsCalibrationLoop();
  const m2 = runCounterfactualVsCalibrationLoop();
  const m264 = runPredictionAccuracyCalibration();
  const pre = m1.preCalibrationBaseline;
  const post = m1.postCalibration;
  const cmp = m1.comparison;

  // VC1
  assert.equal(m264.calibrationManifestSha256, M264_EXPECTED_CALIBRATION_MANIFEST_SHA256, "VC1: M264 digest");
  assert.equal(verifyCalibrationManifestSeal(m264), true, "VC1: M264 seal");
  assert.equal(pre.m264CalibrationManifestSha256, m264.calibrationManifestSha256, "VC1: snapshot anchors M264");
  assert.equal(m1.upstreamAnchors.m264AnchorMatches, true, "VC1: anchor matches");
  assert.equal(pre.m264ManifestSealVerified, true, "VC1: snapshot seal verified");
  assert.equal(pre.m264RecordSealsVerified, true, "VC1: record seals verified");
  assert.equal(pre.meanAbsoluteErrorPct, 8.1436, "VC1: raw MAE preserved");
  assert.equal(pre.meanAbsoluteErrorPct, m264.calibration.meanAbsoluteErrorPct, "VC1: raw MAE equals M264");
  assert.equal(pre.pairwiseAgreements, 5, "VC1: raw rank agreement 5/6");
  assert.equal(pre.pairwisePairCount, 6, "VC1: 6 pairs");
  assert.equal(pre.pairwiseRankAgreementRatio, 0.833333, "VC1: raw rank ratio");
  assert.equal(pre.matrixMultSignedErrorPct, -12.903899, "VC1: matrix-mult residual preserved");
  assert.equal(pre.matrixMultWithinCalibrationBand, false, "VC1: matrix-mult outside band in M264");
  assert.deepEqual([...pre.classesOutsideBand], ["matrix-mult"], "VC1: only matrix-mult outside band");
  assert.deepEqual(pre.samples.map((s) => s.classId), EXPECTED_CLASSES, "VC1: classes");
  for (const s of pre.samples) {
    const rec = m264.calibration.records.find((x) => x.classId === s.classId);
    assert.ok(rec, "VC1: M264 record " + s.classId);
    assert.equal(s.rawPredictedReductionPct, rec.predictedReductionPct, "VC1: raw prediction " + s.classId);
    assert.equal(s.measuredCpuModelReductionPct, rec.measuredCpuModelReductionPct, "VC1: measured " + s.classId);
    assert.equal(s.m264SignedErrorPct, rec.signedErrorPct, "VC1: signed error " + s.classId);
    assert.equal(s.m264CalibrationRecordSha256, rec.calibrationRecordSha256, "VC1: record digest " + s.classId);
    assert.ok(s.memoryStallIndex >= 0 && s.memoryStallIndex <= 1, "VC1: stall index range " + s.classId);
  }
  const c0 = m1.trajectory.states[0];
  assert.deepEqual(c0.parameters, IDENTITY_PARAMETERS, "VC1: C_0 is the raw M264 predictor");
  assert.equal(c0.meanAbsoluteErrorPct, pre.meanAbsoluteErrorPct, "VC1: C_0 MAE equals M264 MAE");
  console.log(
    "VC1 PASS: M264 anchor " + pre.m264CalibrationManifestSha256 + " sealed; raw MAE=" + pre.meanAbsoluteErrorPct +
      ", rank=" + pre.pairwiseAgreements + "/6, matrix-mult residual=" + pre.matrixMultSignedErrorPct,
  );

  // VC2
  const prm = m1.residualModel.parameters;
  assert.equal(m1.residualModel.fit.eligible, true, "VC2: fit eligible");
  assert.equal(m1.residualModel.parametersFinite, true, "VC2: parameters finite");
  assert.equal(m1.residualModel.parametersWithinBounds, true, "VC2: parameters within bounds");
  assert.equal(parametersWithinBounds(prm), true, "VC2: bounds check");
  const b = CALIBRATION_PARAMETER_BOUNDS;
  assert.ok(prm.interceptPct >= b.interceptPct.min && prm.interceptPct <= b.interceptPct.max, "VC2: intercept bound");
  assert.ok(prm.slope >= b.slope.min && prm.slope <= b.slope.max, "VC2: slope bound");
  assert.ok(
    prm.memoryStallCoefficientPct >= b.memoryStallCoefficientPct.min &&
      prm.memoryStallCoefficientPct <= b.memoryStallCoefficientPct.max,
    "VC2: memory-stall bound",
  );
  assert.equal(m1.residualModel.unconstrainedLeastSquaresContrast.parametersWithinBounds, false, "VC2: OLS contrast unbounded");
  assert.equal(m1.residualModel.unconstrainedLeastSquaresContrast.accepted, false, "VC2: OLS contrast not accepted");
  console.log(
    "VC2 PASS: bounded fit intercept=" + prm.interceptPct + " slope=" + prm.slope + " memoryStallCoefficient=" +
      prm.memoryStallCoefficientPct + " (bounds intercept [-30,30], slope [0.5,1.5], stall [-20,20]); on bound: " +
      (m1.residualModel.parametersOnBound.join(",") || "none") + "; grid candidates=" +
      m1.residualModel.fit.gridCandidatesEvaluated + " eligible=" + m1.residualModel.fit.gridCandidatesEligible,
  );

  // VC3
  assert.equal(CALIBRATION_BAND_PCT, 12, "VC3: band 12.0");
  assert.ok(cmp.postMeanAbsoluteErrorPct < cmp.preMeanAbsoluteErrorPct, "VC3: postMae < preMae");
  assert.equal(cmp.maeImproved, true, "VC3: maeImproved flag");
  assert.equal(post.meanAbsoluteErrorPct, cmp.postMeanAbsoluteErrorPct, "VC3: post MAE consistency");
  assert.equal(cmp.matrixMultBroughtInsideBand, true, "VC3: matrix-mult brought inside band");
  assert.ok(Math.abs(cmp.postMatrixMultSignedResidualPct) <= 12, "VC3: matrix-mult inside 12-pt band");
  assert.equal(post.allClassesWithinBand, true, "VC3: all classes within band");
  for (const x of post.residuals) {
    assert.ok(x.absoluteResidualPct <= 12, "VC3: band " + x.classId);
    assert.equal(x.withinCalibrationBand, true, "VC3: band flag " + x.classId);
  }
  console.log(
    "VC3 PASS: MAE " + cmp.preMeanAbsoluteErrorPct + " -> " + cmp.postMeanAbsoluteErrorPct +
      "; matrix-mult residual " + cmp.preMatrixMultSignedResidualPct + " -> " + cmp.postMatrixMultSignedResidualPct +
      "; max |residual|=" + post.maxAbsoluteErrorPct,
  );

  // VC4
  assert.ok(cmp.postPairwiseAgreements >= cmp.prePairwiseAgreements, "VC4: rank non-decreasing");
  assert.equal(cmp.rankAgreementNonDecreasing, true, "VC4: rank flag");
  assert.equal(post.pairwiseAgreements, cmp.postPairwiseAgreements, "VC4: post rank consistency");
  console.log(
    "VC4 PASS: rank-order agreement " + cmp.prePairwiseAgreements + "/6 -> " + cmp.postPairwiseAgreements + "/6 (" +
      post.pairwiseRankAgreementRatio + ")",
  );

  // VC5
  const cv = m1.crossValidation;
  assert.equal(cv.sampleCount, 4, "VC5: n=4");
  for (const rep of [cv.fixedShapeLeaveOneOut, cv.nestedLeaveOneOut]) {
    assert.equal(rep.classes.length, 4, "VC5: LOO classes " + rep.method);
    assert.equal(rep.allFinite, true, "VC5: LOO finite " + rep.method);
    for (const c of rep.classes) {
      assert.equal(Number.isFinite(c.heldOutSignedResidualPct), true, "VC5: finite " + rep.method + " " + c.classId);
      assert.ok(c.foldParameters !== null, "VC5: fold parameters recorded " + c.classId);
      if (rep.method === "NESTED_FULL_RESELECTION" && c.foldParameters) {
        assert.equal(parametersWithinBounds(c.foldParameters), true, "VC5: nested fold within bounds " + c.classId);
      }
    }
    const recomputed =
      Math.round((rep.classes.reduce((s, c) => s + Math.abs(c.heldOutSignedResidualPct), 0) / 4) * 1e6) / 1e6;
    assert.equal(rep.meanAbsoluteErrorPct, recomputed, "VC5: LOO MAE arithmetic " + rep.method);
  }
  assert.equal(cv.fixedShapeLeaveOneOut.method, "FIXED_SHAPE_INTERCEPT_REFIT", "VC5: fixed-shape method");
  assert.equal(cv.nestedLeaveOneOut.method, "NESTED_FULL_RESELECTION", "VC5: nested method");
  assert.ok(cv.nestedLeaveOneOut.meanAbsoluteErrorPct > cv.inSampleMeanAbsoluteErrorPct, "VC5: overfitting gap visible");
  assert.equal(
    cv.generalizationStatus,
    "COUNTERFACTUAL_CANDIDATE_SMALL_SAMPLE_NOT_INDEPENDENTLY_VALIDATED",
    "VC5: generalization status",
  );
  console.log(
    "VC5 PASS: in-sample MAE=" + cv.inSampleMeanAbsoluteErrorPct + "; fixed-shape LOO MAE=" +
      cv.fixedShapeLeaveOneOut.meanAbsoluteErrorPct + " " +
      JSON.stringify(cv.fixedShapeLeaveOneOut.classes.map((c) => [c.classId, c.heldOutSignedResidualPct])) +
      "; nested LOO MAE=" + cv.nestedLeaveOneOut.meanAbsoluteErrorPct + " " +
      JSON.stringify(cv.nestedLeaveOneOut.classes.map((c) => [c.classId, c.heldOutSignedResidualPct])) +
      "; nested LOO vs raw pre MAE improved=" + cv.nestedLooImprovedOverPreMae + "; gap=" +
      cv.overfittingGapNestedLooMinusInSamplePct,
  );

  // VC6
  const tr = m1.trajectory;
  assert.ok(tr.states.length >= 3, "VC6: trajectory has multiple states");
  assert.equal(tr.monotone, true, "VC6: monotone trajectory");
  assert.equal(tr.distinctStateDigests, true, "VC6: distinct state digests");
  assert.equal(tr.chainValid, true, "VC6: chained digests valid");
  assert.ok(tr.acceptedSteps >= 1, "VC6: accepted steps");
  assert.ok(tr.rejectedSteps >= 1, "VC6: rejected steps recorded");
  for (const s of tr.steps) {
    assert.ok(s.decision === "CALIBRATION_STEP_ACCEPTED" || s.decision === "CALIBRATION_STEP_REJECTED", "VC6: decision label");
    if (s.decision === "CALIBRATION_STEP_REJECTED") {
      assert.notEqual(s.reason, "GATE_PASSED", "VC6: rejected step has reason");
    }
  }
  const reasons = new Set(tr.steps.filter((s) => s.decision === "CALIBRATION_STEP_REJECTED").map((s) => s.reason));
  assert.ok(reasons.has("CALIBRATION_BOUNDS_EXCEEDED"), "VC6: bounds rejection recorded");
  assert.ok(reasons.has("RANK_AGREEMENT_DECREASED"), "VC6: rank rejection recorded");
  assert.ok(reasons.has("CLASS_OUTSIDE_CALIBRATION_BAND"), "VC6: band rejection recorded");
  const last = tr.states[tr.states.length - 1];
  assert.deepEqual(last.parameters, prm, "VC6: final state is bounded fit");
  assert.equal(last.meanAbsoluteErrorPct, post.meanAbsoluteErrorPct, "VC6: final state MAE");
  console.log(
    "VC6 PASS: C_0 -> C_" + last.stateIndex + " with " + tr.states.length + " chained states, " + tr.acceptedSteps +
      " accepted / " + tr.rejectedSteps + " rejected proposals; MAE path " +
      tr.states.map((s) => s.meanAbsoluteErrorPct).join(" -> "),
  );

  // VC7
  const g = m1.honestyGuardProbes;
  const p1 = g.probes.filter((p) => p.probe === 1);
  const p2 = g.probes.filter((p) => p.probe === 2);
  assert.ok(p1.length >= 1 && p2.length >= 2, "VC7: probes present");
  for (const p of [...p1, ...p2]) {
    assert.equal(p.failClosed, true, "VC7: fail closed " + p.label);
    assert.equal(p.decision.accepted, false, "VC7: rejected " + p.label);
    assert.equal(p.decision.effectiveCanOverrideCpuGate, false, "VC7: effective override false");
    assert.equal(p.decision.effectiveVirtualSiliconMode, "SIMULATION_ONLY", "VC7: effective VS mode");
  }
  assert.ok(p1.every((p) => p.decision.rejectionCodes.includes("CPU_GATE_OVERRIDE_FORBIDDEN")), "VC7: override code");
  assert.ok(p2.every((p) => p.decision.rejectionCodes.includes("SUBSTRATE_MISCLASSIFICATION_FORBIDDEN")), "VC7: substrate code");
  assert.equal(evaluateCalibrationClaim({ canOverrideCpuGate: "yes" }).accepted, false, "VC7: truthy override rejected");
  assert.equal(evaluateCalibrationClaim({ evidenceOnly: false }).accepted, false, "VC7: evidenceOnly false rejected");
  console.log("VC7 PASS: CPU_GATE_OVERRIDE_FORBIDDEN and SUBSTRATE_MISCLASSIFICATION_FORBIDDEN probes fail closed");

  // VC8
  const p3 = g.probes.filter((p) => p.probe === 3);
  const p4 = g.probes.filter((p) => p.probe === 4);
  assert.ok(p3.length >= 1 && p4.length >= 1, "VC8: probes present");
  for (const p of [...p3, ...p4]) {
    assert.equal(p.failClosed, true, "VC8: fail closed " + p.label);
    assert.equal(p.decision.accepted, false, "VC8: rejected " + p.label);
  }
  assert.ok(p3.every((p) => p.decision.rejectionCodes.includes("CALIBRATION_BOUNDS_EXCEEDED")), "VC8: bounds code");
  assert.ok(p4.every((p) => p.decision.rejectionCodes.includes("UNMEASURED_SAVINGS_CLAIM_FORBIDDEN")), "VC8: savings code");
  assert.equal(
    evaluateCalibrationClaim({ parameters: { interceptPct: 0, slope: 1.5001, memoryStallCoefficientPct: 0 } })
      .rejectionCodes.includes("CALIBRATION_BOUNDS_EXCEEDED"),
    true,
    "VC8: slope just outside bound rejected",
  );
  assert.equal(
    evaluateCalibrationClaim({ customerSavingsStatus: "UNMEASURED_UNTIL_CUSTOMER_RUN" }).accepted,
    true,
    "VC8: honest savings status accepted",
  );
  assert.equal(g.allFailClosed, true, "VC8: all probes fail closed");
  assert.equal(g.positiveControlAccepted, true, "VC8: positive control accepted");
  console.log("VC8 PASS: CALIBRATION_BOUNDS_EXCEEDED and UNMEASURED_SAVINGS_CLAIM_FORBIDDEN probes fail closed (" + g.probes.length + "/6 probes)");

  // VC9
  assert.equal(m1.substrateStatus, "CPU_LIVE", "VC9: substrate");
  assert.equal(m1.virtualSiliconMode, "SIMULATION_ONLY", "VC9: VS mode");
  assert.equal(m1.evidenceOnly, true, "VC9: evidenceOnly");
  assert.equal(m1.canOverrideCpuGate, false, "VC9: canOverrideCpuGate");
  assert.equal(m1.customerSavingsStatus, "UNMEASURED_UNTIL_CUSTOMER_RUN", "VC9: savings status");
  assert.equal(m1.commercialPosture.claimedAchievedSavings, false, "VC9: no achieved savings claim");
  assert.equal(m1.commercialPosture.acquisitionGate, "LOCKED (0 of 5)", "VC9: acquisition gate");
  assert.equal(m1.hardwarePosture.gpuTpu, "NOT_AVAILABLE", "VC9: GPU/TPU");
  assert.equal(m1.hardwarePosture.physicalChip, "NOT_ESTABLISHED", "VC9: physical chip");
  assert.equal(m1.hardwarePosture.fourDScp, "STUB_ONLY", "VC9: 4D-SCP");
  assert.equal(m1.hardwarePosture.physicalBoard, "needs real board", "VC9: physical board");
  assert.equal(m1.honestyFooter, EXPECTED_HONESTY_FOOTER, "VC9: footer");
  assert.equal(M272_HONESTY_FOOTER, EXPECTED_HONESTY_FOOTER, "VC9: footer constant");
  assert.equal(m1.milestone, "M272", "VC9: milestone");
  const statusOut = execSync("git status --porcelain --untracked-files=all", { cwd: ROOT, encoding: "utf8" });
  const changedPaths = statusOut
    .split("\n")
    .filter((l) => l.trim().length > 0)
    .map((l) => l.slice(3).trim());
  for (const p of changedPaths) {
    for (const frozen of FROZEN_PREFIXES) {
      assert.equal(p === frozen || p.startsWith(frozen), false, "VC9: frozen path modified: " + p);
    }
    assert.ok(NEW_FILES.includes(p), "VC9: unexpected change: " + p);
  }
  console.log("VC9 PASS: honesty boundaries verified; only the 2 new M272 files present in git status");

  // VC10
  assert.equal(m1.counterfactualCalibrationManifestSha256, m2.counterfactualCalibrationManifestSha256, "VC10: reproducible");
  assert.ok(HEX64.test(m1.counterfactualCalibrationManifestSha256), "VC10: digest format");
  assert.equal(verifyCounterfactualCalibrationManifestSeal(m1), true, "VC10: seal verifies");
  const tampered = { ...m1, comparison: { ...cmp, postMeanAbsoluteErrorPct: 0 } };
  assert.equal(verifyCounterfactualCalibrationManifestSeal(tampered), false, "VC10: tamper breaks seal");
  const bannedPatterns = [
    { label: "banned-l", re: new RegExp("\\b" + "la" + "yer" + "\\b", "i") },
    { label: "banned-d", re: new RegExp("diag" + "nos", "i") },
    { label: "banned-p", re: new RegExp("\\b" + "pati" + "ents?" + "\\b", "i") },
    { label: "ts-any-colon", re: new RegExp(":\\s*" + "an" + "y" + "\\b") },
    { label: "ts-any-as", re: new RegExp("\\bas\\s+" + "an" + "y" + "\\b") },
    { label: "ts-any-generic", re: new RegExp("<" + "an" + "y" + ">") },
    { label: "protected-path", re: new RegExp("/" + "roe|misdiag" + "nos|global-" + "snapshot|/" + "global/", "i") },
  ];
  for (const rel of NEW_FILES) {
    const content = readFileSync(path.join(ROOT, rel), "utf8");
    for (const pat of bannedPatterns) {
      assert.equal(pat.re.test(content), false, "VC10: pattern " + pat.label + " matched in " + rel);
    }
  }
  for (const s of tr.states) console.log("  " + s.label + " state=" + s.stateSha256);
  for (const s of tr.steps) console.log("  step " + s.stepIndex + " " + s.proposalLabel + " -> " + s.decision + " (" + s.reason + ")");
  console.log("VC10 PASS: reproducible counterfactualCalibrationManifestSha256=" + m1.counterfactualCalibrationManifestSha256);
  console.log("M272 CHECK SUITE: VC1-VC10 10/10 PASS");
}

try {
  run();
} catch (err) {
  console.error("M272 CHECK SUITE FAILED:", err);
  process.exit(1);
}
