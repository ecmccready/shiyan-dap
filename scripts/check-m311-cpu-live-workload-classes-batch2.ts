/**
 * M311 verification suite (CL2_1-CL2_10): Real CPU_LIVE Workload Classes Batch 2 (Classes 9-12)
 * plus 12-class LOO-CV and out-of-sample holdout gate.
 * PR 4 of 20 in the M308-M327 sequential additive rollout. Read-only; no writes.
 */
import assert from "node:assert/strict";
import { execSync } from "node:child_process";
import { readFileSync } from "node:fs";
import path from "node:path";
import {
  M310_ANCHORED_CLASS_RECORDS,
  M310_PUBLISHED_BATCH1_MANIFEST_SHA256,
  M311_CONTRACT,
  M311_NEW_CLASS_IDS,
  buildM311CpuLiveBatch2Manifest,
  canonicalJson,
  m310ModulePresentOnDisk,
} from "../src/lib/multiscale-chip/cpu-live-workload-classes-batch2";
import {
  SMALL_SAMPLE_BLOCKED_STATUS,
  buildExpandedCalibrationBenchSnapshot,
  evaluateCalibrationPromotionGuard,
} from "../src/lib/multiscale-chip/expanded-calibration-bench";

const ROOT = process.cwd();
const M311_FILES = [
  "src/lib/multiscale-chip/cpu-live-workload-classes-batch2.ts",
  "scripts/check-m311-cpu-live-workload-classes-batch2.ts",
];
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
];

function gitLines(args: string): string[] {
  return execSync("git " + args, { cwd: ROOT, encoding: "utf8" })
    .split("\n")
    .map((x) => x.trim())
    .filter((x) => x.length > 0);
}

async function main(): Promise<void> {
  const first = await buildM311CpuLiveBatch2Manifest();
  assert.equal(first.contract, M311_CONTRACT);
  assert.equal(first.milestone, "M311");

  // CL2_1
  assert.equal(first.classes.length, 4, "CL2_1: four classes");
  assert.deepEqual(first.classes.map((c) => c.classNumber), [9, 10, 11, 12], "CL2_1: class numbers 9-12");
  assert.deepEqual(first.classes.map((c) => c.classId as string), [...M311_NEW_CLASS_IDS], "CL2_1: declared ids");
  for (const c of first.classes) {
    assert.equal(c.substrate, "CPU_LIVE", "CL2_1: " + c.classId + " substrate");
    assert.equal(c.synthetic, false, "CL2_1: " + c.classId + " not synthetic");
    assert.equal(c.exactOutputParity, true, "CL2_1: " + c.classId + " parity");
  }
  const fft = first.classes[0];
  assert.ok(fft.maxAbsDifference <= 1e-9, "CL2_1: FFT magnitude parity within 1e-9");
  console.log(
    "CL2_1 PASS: 4 new classes executed live on CPU, substrate CPU_LIVE, exactOutputParity true: " +
      first.classes.map((c) => c.classId + " (maxAbsDiff=" + c.maxAbsDifference.toExponential(3) + ")").join(", "),
  );

  // CL2_2
  const m295 = buildExpandedCalibrationBenchSnapshot();
  const m272Ids: string[] = [...m295.realM272Summary.classIds];
  assert.equal(m272Ids.length, 4, "CL2_2: M272 has 4 classes");
  assert.deepEqual(m272Ids, ["matrix-mult", "memory-hierarchy", "interconnect-network", "llm-inference-runtime"]);
  const m310Ids = M310_ANCHORED_CLASS_RECORDS.map((r) => r.classId as string);
  assert.deepEqual(m310Ids, [
    "cpu_live_graph_dijkstra_csr",
    "cpu_live_tiled_gemm_f64",
    "cpu_live_streaming_rle_delta_codec",
    "cpu_live_branch_bound_knapsack",
  ]);
  assert.deepEqual([...first.m310.classIds], m310Ids, "CL2_2: M310 ids");
  const all12 = [...m272Ids, ...m310Ids, ...first.classes.map((c) => c.classId as string)];
  assert.equal(new Set(all12).size, 12, "CL2_2: 12 mutually distinct class ids");
  assert.equal(first.allTwelveClassIdsDistinct, true);
  assert.deepEqual([...first.allTwelveClassIds], all12);
  const present = m310ModulePresentOnDisk(ROOT);
  assert.equal(first.m310.m310SourceMode, present ? "LIVE_ON_MAIN" : "ANCHORED_PENDING_PR_328", "CL2_2: source mode");
  assert.equal(first.m310.m310PublishedManifestSha256, M310_PUBLISHED_BATCH1_MANIFEST_SHA256);
  assert.equal(first.m310.recordsMatchAnchor, true, "CL2_2: M310 records match anchored verified records");
  if (present) assert.equal(first.m310.m310ObservedDigestMatchesPublished, true, "CL2_2: live M310 digest matches published");
  console.log(
    "CL2_2 PASS: 12 class ids mutually distinct; m310SourceMode=" +
      first.m310.m310SourceMode +
      " (M310 published digest " +
      M310_PUBLISHED_BATCH1_MANIFEST_SHA256 +
      ", recordsMatchAnchor=" +
      first.m310.recordsMatchAnchor +
      ")",
  );

  // CL2_3
  for (const c of first.classes) {
    assert.ok(c.verifiedUsefulOutcomes > 0, "CL2_3: " + c.classId + " positive verified outcomes");
    assert.match(c.deterministicOutcomeSha256, /^[0-9a-f]{64}$/, "CL2_3: " + c.classId + " outcome digest");
    assert.ok(c.baselineWorkUnits > 0 && c.optimizedWorkUnits > 0, "CL2_3: " + c.classId + " positive work units");
    assert.ok(c.optimizedWorkUnits < c.baselineWorkUnits, "CL2_3: " + c.classId + " work reduction");
    assert.ok(c.workUnitReductionRatio > 0 && c.workUnitReductionRatio < 1, "CL2_3: " + c.classId + " reduction ratio");
  }
  console.log(
    "CL2_3 PASS: " +
      first.classes
        .map(
          (c) =>
            c.classId +
            " outcomes=" +
            c.verifiedUsefulOutcomes +
            " work " +
            c.baselineWorkUnits +
            "->" +
            c.optimizedWorkUnits +
            " (-" +
            (c.workUnitReductionRatio * 100).toFixed(2) +
            "%)",
        )
        .join("; "),
  );

  // CL2_4
  for (const c of first.classes) {
    const t = c.runtimeTelemetry;
    assert.equal(t.kind, "RUNTIME_TELEMETRY_EXCLUDED_FROM_MANIFEST_DIGEST");
    assert.ok(Number.isFinite(t.baselineElapsedMs) && t.baselineElapsedMs > 0, "CL2_4: " + c.classId + " baseline ms");
    assert.ok(Number.isFinite(t.optimizedElapsedMs) && t.optimizedElapsedMs > 0, "CL2_4: " + c.classId + " optimized ms");
    assert.ok(Number.isFinite(t.measuredSpeedupRatio) && t.measuredSpeedupRatio > 0, "CL2_4: " + c.classId + " speedup");
  }
  const src = readFileSync(path.join(ROOT, M311_FILES[0]), "utf8");
  const stripStart = src.indexOf("function stripTelemetry");
  const stripEnd = src.indexOf("/**", stripStart);
  const stripBlock = src.slice(stripStart, stripEnd);
  assert.ok(stripStart > 0 && stripBlock.length > 0, "CL2_4: digest class projection present");
  assert.equal(/ElapsedMs|measuredSpeedupRatio|runtimeTelemetry:/.test(stripBlock), false, "CL2_4: telemetry excluded from digest projection");
  assert.equal(first.runtimeTelemetryExcludedFromDigest, true);
  console.log(
    "CL2_4 PASS: runtime telemetry finite and positive, excluded from manifest digest: " +
      first.classes
        .map(
          (c) =>
            c.classId +
            " " +
            c.runtimeTelemetry.baselineElapsedMs.toFixed(2) +
            "ms->" +
            c.runtimeTelemetry.optimizedElapsedMs.toFixed(2) +
            "ms (" +
            c.runtimeTelemetry.measuredSpeedupRatio.toFixed(2) +
            "x)",
        )
        .join("; "),
  );

  // CL2_5
  const k = first.calibration;
  assert.equal(k.sampleCount, 12, "CL2_5: 12 samples");
  assert.equal(k.parameterCount, 3, "CL2_5: 3 parameters");
  assert.ok(k.ridgeLambda > 0, "CL2_5: lambda > 0");
  assert.equal(k.looCv.folds.length, 12, "CL2_5: 12 LOO folds");
  assert.equal(k.holdout.classes.length, 3, "CL2_5: 3 holdout classes");
  assert.equal(k.holdout.trainingClassCount, 9, "CL2_5: 9 training classes");
  const metrics = [
    k.inSampleRmsePct,
    k.inSampleMaePct,
    k.looCv.rmsePct,
    k.looCv.maePct,
    k.looCv.maxFoldResidualPct,
    k.holdout.rmsePct,
    k.holdout.maePct,
    ...k.looCv.folds.map((f) => f.heldOutAbsoluteResidualPct),
  ];
  for (const v of metrics) assert.ok(Number.isFinite(v) && v >= 0, "CL2_5: metric finite and non-negative");
  for (const p of Object.values(k.fullFitParameters)) assert.ok(Number.isFinite(p), "CL2_5: finite parameters");
  const t = k.thresholds;
  const expectedLooPass =
    k.looCv.rmsePct <= t.maxLooCvRmsePct && k.looCv.maePct <= t.maxLooCvMaePct && k.looCv.maxFoldResidualPct <= t.maxLooFoldResidualPct;
  const expectedHoldPass = k.holdout.rmsePct <= t.maxHoldoutRmsePct;
  assert.equal(k.looCvCriteriaPassed, expectedLooPass, "CL2_5: LOO pass flag matches thresholds");
  assert.equal(k.holdoutCriteriaPassed, expectedHoldPass, "CL2_5: holdout pass flag matches thresholds");
  assert.equal(k.generalizationCriteriaPassed, expectedLooPass && expectedHoldPass);
  console.log(
    "CL2_5 " +
      (k.generalizationCriteriaPassed ? "PASS" : "PASS (metrics finite; generalization criteria NOT met, reported honestly)") +
      ": ridge lambda=" +
      k.ridgeLambda +
      " params=" +
      JSON.stringify(k.fullFitParameters) +
      " inSampleRmse=" +
      k.inSampleRmsePct.toFixed(4) +
      " LOO-CV rmse=" +
      k.looCv.rmsePct.toFixed(4) +
      " mae=" +
      k.looCv.maePct.toFixed(4) +
      " maxFold=" +
      k.looCv.maxFoldResidualPct.toFixed(4) +
      " (" +
      k.looCv.largestFoldResidualClassId +
      ") holdout rmse=" +
      k.holdout.rmsePct.toFixed(4) +
      " thresholds=" +
      JSON.stringify(t) +
      " looCvCriteriaPassed=" +
      k.looCvCriteriaPassed +
      " holdoutCriteriaPassed=" +
      k.holdoutCriteriaPassed,
  );

  // CL2_6
  const sg = first.standaloneGuard;
  const cg = first.combined12ClassGuard;
  if (first.m310.m310SourceMode === "ANCHORED_PENDING_PR_328") {
    assert.equal(sg.realCpuLiveClassCount, 8, "CL2_6: standalone 8");
    assert.equal(sg.deficitClassesNeeded, 4, "CL2_6: standalone deficit 4");
    assert.equal(sg.smallSampleGuardPassed, false);
    assert.equal(sg.validationStatus, SMALL_SAMPLE_BLOCKED_STATUS);
  } else {
    assert.equal(sg.realCpuLiveClassCount, 12, "CL2_6: standalone 12 when M310 on main");
  }
  assert.equal(first.standaloneGuardHonestlyBlocked, true, "CL2_6: standalone honest");
  assert.equal(cg.minRequiredCpuLiveClasses, 12);
  assert.equal(cg.realCpuLiveClassCount, 12, "CL2_6: combined 12");
  assert.equal(cg.deficitClassesNeeded, 0, "CL2_6: combined deficit 0");
  assert.equal(cg.smallSampleGuardPassed, true, "CL2_6: combined small-sample guard passed");
  const expectedCombinedStatus = k.generalizationCriteriaPassed
    ? "PROMOTION_THRESHOLD_MET_PENDING_INDEPENDENT_CPU_LIVE_REVIEW"
    : "LOO_CV_CRITERIA_NOT_PASSED_BLOCKED";
  assert.equal(cg.validationStatus, expectedCombinedStatus, "CL2_6: combined status follows LOO-CV criteria honestly");
  assert.equal(cg.promotionAllowed, k.generalizationCriteriaPassed);
  assert.match(first.combined12ClassGuardNote, /not customer validation/);
  const synthOnly = first.syntheticOnlyAdversarialProbe;
  assert.equal(synthOnly.realCpuLiveClassCount, 0);
  assert.equal(synthOnly.effectiveCountedClassCount, 0, "CL2_6: synthetic-only probe 0/12");
  assert.equal(synthOnly.syntheticProfilesCountedTowardCpuLive, 0);
  assert.equal(synthOnly.smallSampleGuardPassed, false);
  assert.equal(synthOnly.validationStatus, SMALL_SAMPLE_BLOCKED_STATUS);
  const independent = evaluateCalibrationPromotionGuard({
    realCpuLiveClassCount: 0,
    syntheticStressBenchProfileCount: 16,
    requestCountSyntheticAsCpuLive: true,
    looCvCriteriaPassed: true,
  });
  assert.equal(independent.effectiveCountedClassCount, 0);
  const infl = first.syntheticInflationProbeAtTwelveClasses;
  assert.equal(infl.effectiveCountedClassCount, 12);
  assert.equal(infl.promotionAllowed, false, "CL2_6: synthetic inflation request blocked");
  assert.equal(infl.validationStatus, "SYNTHETIC_COUNT_INFLATION_REJECTED_BLOCKED");
  assert.equal(m295.smallSampleGuard.realCpuLiveClassCount, 4, "CL2_6: M295 snapshot itself still reports 4");
  console.log(
    "CL2_6 PASS: standalone guard " +
      sg.realCpuLiveClassCount +
      "/12 deficit=" +
      sg.deficitClassesNeeded +
      " status=" +
      sg.validationStatus +
      "; combined 12-class guard " +
      cg.realCpuLiveClassCount +
      "/12 deficit=" +
      cg.deficitClassesNeeded +
      " smallSampleGuardPassed=" +
      cg.smallSampleGuardPassed +
      " looCvCriteriaPassed=" +
      cg.looCvCriteriaPassed +
      " promotionAllowed=" +
      cg.promotionAllowed +
      " status=" +
      cg.validationStatus +
      "; synthetic-only probe effective=" +
      synthOnly.effectiveCountedClassCount +
      "/12 blocked; synthetic inflation at 12 classes status=" +
      infl.validationStatus,
  );

  // CL2_7
  const h = first.honesty;
  assert.equal(h.liveExecutionSubstrate, "CPU_LIVE");
  assert.equal(h.gpuTpuStatus, "NOT_AVAILABLE");
  assert.equal(h.virtualSiliconStatus, "SIMULATION_ONLY");
  assert.equal(h.virtualSiliconEvidenceOnly, true);
  assert.equal(h.virtualSiliconCanOverrideCpuGate, false);
  assert.equal(h.fourDScpStatus, "STUB_ONLY");
  assert.equal(h.physicalChipStatus, "NOT_ESTABLISHED");
  assert.equal(h.customerSavingsStatus, "UNMEASURED_UNTIL_CUSTOMER_RUN");
  assert.equal(h.claimedAchievedSavings, false);
  assert.equal(h.independentCpuLiveReviewRequired, true);
  assert.equal(h.physicalBoardStatus, "needs real board");
  console.log(
    'CL2_7 PASS: CPU_LIVE sole live substrate; Virtual Silicon SIMULATION_ONLY evidenceOnly=true canOverrideCpuGate=false; customer savings UNMEASURED_UNTIL_CUSTOMER_RUN; physical board "needs real board"',
  );

  // CL2_8
  const bannedPatterns = [
    { label: "banned-tier-word", re: new RegExp("\\bl" + "ayer\\b", "i") },
    { label: "banned-medical-word", re: new RegExp("diag" + "nos", "i") },
    { label: "banned-person-word", re: new RegExp("\\bpat" + "ients?\\b", "i") },
    { label: "ts-colon", re: new RegExp(":\\s*" + "an" + "y\\b") },
    { label: "ts-as", re: new RegExp("\\bas\\s+" + "an" + "y\\b") },
    { label: "ts-generic", re: new RegExp("<" + "an" + "y>") },
    { label: "protected", re: new RegExp("/r" + "oe|misdiag" + "nos|global-" + "snapshot|\\/global\\/", "i") },
  ];
  for (const rel of M311_FILES) {
    const text = readFileSync(path.join(ROOT, rel), "utf8");
    for (const pat of bannedPatterns) assert.equal(pat.re.test(text), false, "CL2_8: pattern " + pat.label + " in " + rel);
  }
  console.log("CL2_8 PASS: banned-term, escape-type, and protected-path scans clean on both M311 files");

  // CL2_9
  const regressionMode = process.env.AETHEL_MILESTONE_REGRESSION === "1";
  const changed = new Set<string>([
    ...gitLines("diff --name-only origin/main").filter((p) => p !== "tsconfig.tsbuildinfo" && !p.startsWith("reports/")),
    ...gitLines("ls-files --others --exclude-standard").filter(
      (p) => !p.startsWith(".next/") && p !== "tsconfig.tsbuildinfo" && !p.startsWith("reports/"),
    ),
  ]);
  for (const p of changed) {
    for (const frozen of FROZEN_PREFIXES) assert.equal(p === frozen || p.startsWith(frozen), false, "CL2_9: protected path " + p);
  }
  assert.equal(gitLines("diff --diff-filter=D --name-only origin/main").length, 0, "CL2_9: zero deletions");
  if (!regressionMode) {
    for (const p of changed) assert.ok(M311_FILES.includes(p), "CL2_9: unexpected change " + p);
    for (const f of M311_FILES) assert.ok(changed.has(f), "CL2_9: expected new file " + f);
  }
  console.log(
    "CL2_9 PASS: single-PR scope " +
      (regressionMode ? "allowlist skipped (AETHEL_MILESTONE_REGRESSION=1); protected-path and deletion checks still enforced" : "exactly the 2 new M311 files") +
      "; changed vs origin/main: " +
      ([...changed].sort().join(", ") || "(none)"),
  );

  // CL2_10
  const second = await buildM311CpuLiveBatch2Manifest();
  assert.equal(first.m311CpuLiveBatch2ManifestSha256, second.m311CpuLiveBatch2ManifestSha256, "CL2_10: digest stable across builds");
  assert.deepEqual(
    first.classes.map((c) => c.deterministicOutcomeSha256),
    second.classes.map((c) => c.deterministicOutcomeSha256),
    "CL2_10: outcome digests stable",
  );
  assert.equal(canonicalJson(first.calibration), canonicalJson(second.calibration), "CL2_10: calibration stable");
  assert.match(first.m311CpuLiveBatch2ManifestSha256, /^[0-9a-f]{64}$/);
  console.log("CL2_10 PASS: two builds byte-identical m311CpuLiveBatch2ManifestSha256=" + first.m311CpuLiveBatch2ManifestSha256);
  console.log("m311CpuLiveBatch2ManifestSha256: " + first.m311CpuLiveBatch2ManifestSha256);
  console.log("RESULT: CL2_1-CL2_10 completed");
}

main().catch((err: unknown) => {
  console.error(err);
  process.exit(1);
});
