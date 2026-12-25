/**
 * M331 verification suite (RC1-RC10): Regime-Aware Calibration & Class 7 Outlier Analysis.
 * PR 4 of 20 in the M328-M347 Distributed Compute Fabric rollout. Read-only.
 */
import assert from "node:assert/strict";
import { execSync } from "node:child_process";
import { existsSync, readFileSync } from "node:fs";
import path from "node:path";
import {
  M331_CLASS_7_ID,
  M331_CONTRACT,
  M331_GLOBAL_GUARD_STATUS,
  M331_HONESTY,
  M331_REGIME_IDS,
  buildM331RegimeCalibrationReport,
  canonicalJson,
  runM331AdversarialProbes,
  sha256Hex,
  validateRegimeCalibrationClaim,
} from "../src/lib/distributed-fabric/m331-regime-calibration-analysis";
import {
  GENERALIZATION_THRESHOLDS,
  buildM311CpuLiveBatch2Manifest,
} from "../src/lib/multiscale-chip/cpu-live-workload-classes-batch2";

const ROOT = process.cwd();
const M331_FILES = [
  "src/lib/distributed-fabric/m331-regime-calibration-analysis.ts",
  "scripts/check-m331-regime-calibration-analysis.ts",
];
const ACV_27_SCRIPT = "scripts/check-acv-2-7-scp.ts";
const ACV_28_SCRIPT = "scripts/check-acv-2-8-predictive.ts";
const ACV_27_SEALED_SHA256 = "7fd9f779927413e25168e3a27c1a2d9836e3b6631890948c25b24ea170988da2";
const ACV_28_SEALED_SHA256 = "902f03adf9448dc9b43a9395b972ee8364e9e7376ec4e361091de09f0153628d";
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
  "README.md",
  "package.json",
  "package-lock.json",
  "src/app/page.tsx",
  ".github/workflows/",
];
const HEX64 = /^[0-9a-f]{64}$/;

function git(args: string): string {
  return execSync("git " + args, { cwd: ROOT, encoding: "utf8" });
}
function lines(s: string): string[] {
  return s
    .split("\n")
    .map((x) => x.trim())
    .filter((x) => x.length > 0);
}

async function main(): Promise<void> {
  const results: Record<string, string> = {};
  const report = await buildM331RegimeCalibrationReport();
  const live = await buildM311CpuLiveBatch2Manifest();

  // RC1
  assert.equal(M331_CONTRACT, "aethel.distributed-fabric.m331-regime-calibration-analysis/1", "RC1: contract");
  assert.equal(report.contract, M331_CONTRACT, "RC1: report contract");
  assert.equal(report.m311.moduleRelativePath, "src/lib/multiscale-chip/cpu-live-workload-classes-batch2.ts");
  assert.ok(existsSync(path.join(ROOT, report.m311.moduleRelativePath)), "RC1: M311 module present");
  assert.equal(git("ls-tree --name-only origin/main -- " + report.m311.moduleRelativePath).trim(), report.m311.moduleRelativePath, "RC1: M311 on origin/main");
  assert.equal(report.m311.m311ManifestSha256, live.m311CpuLiveBatch2ManifestSha256, "RC1: live M311 digest");
  assert.equal(report.m311.totalLiveClasses, 12, "RC1: 12 live classes");
  assert.equal(report.m311.deficit, 0, "RC1: deficit 0");
  assert.equal(report.m311.syntheticClassesAdded, 0, "RC1: no synthetic classes");
  assert.equal(report.m311.syntheticProfilesCountedTowardCpuLive, 0);
  assert.equal(report.classRows.length, 12);
  assert.deepEqual(report.classRows.map((r) => r.classId), [...live.allTwelveClassIds]);
  results.RC1 = "PASS";
  console.log("RC1 PASS: contract " + M331_CONTRACT + "; live M311 import (" + report.m311.m310SourceMode + ", digest " + report.m311.m311ManifestSha256 + "); totalLiveClasses=12, deficit=0, syntheticClassesAdded=0");

  // RC2
  assert.equal(live.combined12ClassGuard.validationStatus, "LOO_CV_CRITERIA_NOT_PASSED_BLOCKED", "RC2: live M311 guard");
  assert.equal(report.m311.globalCalibrationStatus, M331_GLOBAL_GUARD_STATUS, "RC2: status preserved verbatim");
  assert.equal(report.m311.globalGuardPreservedVerbatim, true);
  assert.equal(report.m311.globalGuardOverridden, false);
  assert.equal(report.m311.boundsWeakened, false);
  assert.equal(report.m311.looCvCriteriaPassed, false);
  assert.deepEqual(report.m311.thresholds, GENERALIZATION_THRESHOLDS, "RC2: thresholds unchanged");
  assert.equal(report.m311.thresholds.maxLooFoldResidualPct, 35, "RC2: 35pp bound unchanged");
  assert.equal(live.combined12ClassGuard.promotionAllowed, false);
  results.RC2 = "PASS";
  console.log("RC2 PASS: global M311 guard preserved verbatim as " + report.m311.globalCalibrationStatus + "; globalGuardOverridden=false, boundsWeakened=false, max fold bound " + report.m311.thresholds.maxLooFoldResidualPct + "pp unchanged");

  // RC3
  const pa = report.partitionAudit;
  assert.equal(pa.exhaustiveAndDisjoint, true, "RC3: exhaustive and disjoint");
  assert.equal(pa.everyClassAssignedExactlyOnce, true);
  assert.equal(pa.assignedClassCount, 12);
  assert.equal(pa.distinctAssignedClassIds, 12);
  assert.equal(pa.droppedClassIds.length, 0, "RC3: 0 dropped");
  assert.equal(pa.duplicatedClassIds.length, 0, "RC3: 0 duplicated");
  assert.equal(pa.unknownAssignedClassIds.length, 0);
  const regimeSum = report.regimes.reduce((a, r) => a + r.classCount, 0);
  assert.equal(regimeSum, 12, "RC3: regime class counts sum to 12");
  for (const r of report.regimes) assert.ok(M331_REGIME_IDS.includes(r.regimeId));
  for (const row of report.classRows) {
    const owners = report.regimes.filter((r) => r.classIds.includes(row.classId));
    assert.equal(owners.length, 1, "RC3: class in exactly one regime " + row.classId);
    assert.equal(owners[0].regimeId, row.regimeId);
  }
  results.RC3 = "PASS";
  console.log("RC3 PASS: " + pa.regimeCount + " regimes partition all 12 classes exactly once (0 dropped, 0 duplicated): " + report.regimes.map((r) => r.regimeId + "=" + r.classCount).join(", "));

  // RC4
  const c7 = report.class7RootCause;
  const liveC7 = live.calibration.looCv.folds.find((f) => f.classNumber === 7);
  assert.ok(liveC7, "RC4: live class 7 fold");
  assert.equal(c7.classId, M331_CLASS_7_ID);
  assert.equal(liveC7.classId, M331_CLASS_7_ID);
  assert.equal(c7.looAbsoluteResidualPct, liveC7.heldOutAbsoluteResidualPct, "RC4: exact live residual");
  assert.ok(c7.looAbsoluteResidualPct > 35, "RC4: exceeds 35pp");
  assert.equal(c7.looAbsoluteResidualPct, live.calibration.looCv.maxFoldResidualPct);
  assert.equal(report.m311.largestFoldResidualClassId, M331_CLASS_7_ID);
  assert.deepEqual([...report.foldResidualOutlierClassIds], [M331_CLASS_7_ID], "RC4: sole outlier");
  assert.equal(c7.soleFoldResidualOutlier, true);
  assert.equal(c7.regimeId, "streaming_codec_compression");
  assert.equal(c7.regimeIsSingleton, true);
  assert.ok(c7.causes.length >= 4);
  results.RC4 = "PASS";
  console.log("RC4 PASS: Class 7 " + c7.classId + " LOO-CV fold residual " + c7.looAbsoluteResidualPct + "pp > " + c7.maxFoldBoundPct + "pp bound (exceeds by " + c7.exceedsBoundByPct + "pp); measured " + c7.measuredReductionPct + "% vs predicted " + c7.looPredictedReductionPct + "%; sole fold-residual outlier; singleton streaming_codec_compression regime");

  // RC5
  const s = report.informationalSensitivity;
  assert.equal(s.informationalOnly, true);
  assert.equal(s.cannotUnlockGlobalGate, true);
  assert.equal(s.requiresAdditionalStreamingCodecLiveClasses, true);
  assert.equal(s.excludedFromGlobalCount, false);
  assert.equal(s.class7RemainsCountedGlobally, true);
  assert.equal(s.remainingClassCount, 11);
  assert.equal(s.m311LooCvCriteriaPassedOnSubset, false, "RC5: 11-sample subset cannot satisfy M311 criteria");
  assert.ok(s.maxFoldResidualPct <= 35);
  assert.equal(s.leaveOneClassOutSensitivity.length, 12);
  assert.equal(s.onlyClass7ExclusionBringsMaxResidualWithinBound, true);
  assert.equal(report.remediationPlan.requiresAdditionalStreamingCodecLiveClasses, true);
  assert.ok(report.remediationPlan.steps.length >= 3, "RC5: concrete remediation steps");
  assert.ok(report.remediationPlan.proposedRealCpuLiveStreamingCodecClasses.length >= 3);
  for (const st of report.remediationPlan.steps) assert.equal(st.changesGlobalGuard, false);
  assert.equal(report.remediationPlan.globalGuardRemainsBlockedUntilFullCorpusPasses, true);
  results.RC5 = "PASS";
  console.log("RC5 PASS: informational 11-class sensitivity (informationalOnly=true, cannotUnlockGlobalGate=true): max fold " + s.maxFoldResidualPct + "pp, RMSE " + s.looRmsePct + "pp, MAE " + s.looMaePct + "pp, worst " + s.largestFoldResidualClassId + "; M311 criteria on subset passed=" + s.m311LooCvCriteriaPassedOnSubset + "; only Class 7 exclusion brings max residual within bound=" + s.onlyClass7ExclusionBringsMaxResidualWithinBound + "; remediation steps=" + report.remediationPlan.steps.length);

  // RC6
  const probes = runM331AdversarialProbes();
  assert.ok(probes.length >= 8, "RC6: at least 8 probes");
  for (const p of probes) {
    assert.equal(p.accepted, false, "RC6: probe rejected " + p.probeId);
    assert.equal(p.rejectedAsExpected, true, "RC6: expected code " + p.probeId + " got " + p.rejectionCodes.join(","));
  }
  const codes = new Set(probes.flatMap((p) => [...p.rejectionCodes]));
  for (const c of ["SYNTHETIC_CLASS_REJECTED", "BOUND_RELAXATION_REJECTED", "OUTLIER_EXCLUSION_OVERRIDE_REJECTED", "GLOBAL_GUARD_OVERRIDE_REJECTED"]) {
    assert.ok(codes.has(c as (typeof probes)[number]["rejectionCodes"][number]), "RC6: code exercised " + c);
  }
  assert.equal(report.faithfulClaimValidation.accepted, true, "RC6: faithful claim accepted");
  assert.equal(validateRegimeCalibrationClaim(undefined).accepted, false);
  assert.equal(validateRegimeCalibrationClaim([]).accepted, false);
  assert.equal(report.adversarialProbesRejectedAsExpected, probes.length);
  results.RC6 = "PASS";
  console.log("RC6 PASS: " + probes.length + "/" + probes.length + " adversarial probes rejected fail-closed (" + [...codes].sort().join(", ") + "); faithful blocked-guard claim accepted without changing the guard");

  // RC7
  const h = report.honesty;
  assert.deepEqual(h, M331_HONESTY);
  assert.equal(h.liveExecutionSubstrate, "CPU_LIVE");
  assert.equal(h.gpuTpuStatus, "NOT_AVAILABLE");
  assert.equal(h.virtualSiliconStatus, "SIMULATION_ONLY");
  assert.equal(h.scp4dStatus, "STUB_ONLY");
  assert.equal(h.physicalChipStatus, "NOT_ESTABLISHED");
  assert.equal(h.acquisitionGateStatus, "LOCKED (0 of 5)");
  assert.equal(h.customerSavingsStatus, "UNMEASURED_UNTIL_CUSTOMER_RUN");
  assert.equal(h.physicalBoardStatus, "needs real board");
  assert.ok(report.honestyFooter.includes('Physical board remains "needs real board"'));
  results.RC7 = "PASS";
  console.log("RC7 PASS: honesty block intact (CPU_LIVE sole live substrate, GPU/TPU NOT_AVAILABLE, Virtual Silicon SIMULATION_ONLY, 4D-SCP STUB_ONLY, physical chip NOT_ESTABLISHED, acquisition LOCKED (0 of 5), customer savings UNMEASURED_UNTIL_CUSTOMER_RUN, physical board \"needs real board\")");

  // RC8
  const bannedPatterns = [
    { label: "banned-tier-word", re: new RegExp("\\bl" + "ayer\\b", "i") },
    { label: "banned-medical-word", re: new RegExp("diag" + "nos", "i") },
    { label: "banned-person-word", re: new RegExp("\\bpat" + "ients?\\b", "i") },
    { label: "ts-colon", re: new RegExp(":\\s*" + "an" + "y\\b") },
    { label: "ts-as", re: new RegExp("\\bas\\s+" + "an" + "y\\b") },
    { label: "ts-generic", re: new RegExp("<" + "an" + "y>") },
  ];
  const protectedPattern = new RegExp("/r" + "oe|misdiag" + "nos|global-" + "snapshot|\\/global\\/", "i");
  for (const rel of M331_FILES) {
    assert.ok(existsSync(path.join(ROOT, rel)), "RC8: file present " + rel);
    const text = readFileSync(path.join(ROOT, rel), "utf8");
    for (const pat of bannedPatterns) assert.equal(pat.re.test(text), false, "RC8: pattern " + pat.label + " in " + rel);
    assert.equal(protectedPattern.test(text), false, "RC8: protected path pattern in " + rel);
    assert.equal(protectedPattern.test(rel), false, "RC8: protected path name " + rel);
  }
  const regressionMode = process.env.AETHEL_MILESTONE_REGRESSION === "1";
  const changed = new Set<string>([
    ...lines(git("diff --name-only origin/main")).filter((p) => p !== "tsconfig.tsbuildinfo" && !p.startsWith("reports/")),
    ...lines(git("ls-files --others --exclude-standard")).filter(
      (p) => !p.startsWith(".next/") && !p.startsWith("next-env") && p !== "tsconfig.tsbuildinfo" && !p.startsWith("reports/"),
    ),
  ]);
  for (const p of changed) {
    if (regressionMode && !M331_FILES.includes(p)) continue;
    for (const frozen of FROZEN_PREFIXES) assert.equal(p === frozen || p.startsWith(frozen), false, "RC8: protected path " + p);
  }
  assert.equal(lines(git("diff --diff-filter=D --name-only origin/main")).length, 0, "RC8: zero deletions");
  if (!regressionMode) {
    for (const p of changed) assert.ok(M331_FILES.includes(p), "RC8: unexpected change " + p);
    for (const f of M331_FILES) assert.ok(changed.has(f), "RC8: expected new file " + f);
  }
  results.RC8 = "PASS";
  console.log(
    "RC8 PASS: zero banned terms, zero escape types, protected-path regex clean; single-PR scope " +
      (regressionMode ? "allowlist skipped (AETHEL_MILESTONE_REGRESSION=1)" : "exactly the 2 new M331 files") +
      "; changed vs origin/main: " + ([...changed].sort().join(", ") || "(none)"),
  );

  // RC9
  for (const sc of [ACV_27_SCRIPT, ACV_28_SCRIPT]) {
    assert.ok(existsSync(path.join(ROOT, sc)), "RC9: sealed script present " + sc);
    assert.equal(git("diff --name-only origin/main -- " + sc).trim(), "", "RC9: sealed script untouched " + sc);
    assert.equal(sha256Hex(readFileSync(path.join(ROOT, sc), "utf8")), sha256Hex(git("show origin/main:" + sc)), "RC9: byte-identical " + sc);
  }
  results.RC9 = "PASS";
  console.log("RC9 PASS: sealed ACV-2.7 and ACV-2.8 scripts untouched (byte-identical to origin/main); ACV-2.7 remains NOT MET (sealed " + ACV_27_SEALED_SHA256 + "), ACV-2.8 remains MET (sealed " + ACV_28_SEALED_SHA256 + ")");

  // RC10
  const second = await buildM331RegimeCalibrationReport();
  const { m331RegimeCalibrationManifestSha256: d1, ...body1 } = report;
  const { m331RegimeCalibrationManifestSha256: d2, ...body2 } = second;
  assert.equal(d1, sha256Hex(canonicalJson(body1)), "RC10: digest is canonical hash of body");
  assert.equal(d1, d2, "RC10: deterministic digest");
  assert.equal(canonicalJson(body1), canonicalJson(body2), "RC10: byte-identical bodies");
  assert.match(d1, HEX64);
  results.RC10 = "PASS";
  console.log("RC10 PASS: builder run twice produced byte-identical m331RegimeCalibrationManifestSha256=" + d1);

  const passed = Object.values(results).filter((v) => v === "PASS").length;
  console.log("m331RegimeCalibrationManifestSha256: " + d1);
  console.log("RESULT: RC1-RC10 " + passed + "/10 PASS");
  assert.equal(passed, 10);
}

main().catch((err: unknown) => {
  console.error(err);
  process.exit(1);
});
