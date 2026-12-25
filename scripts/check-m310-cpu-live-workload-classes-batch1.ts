/**
 * M310 verification suite (CL1-CL10): Real CPU_LIVE Workload Classes Batch 1 (Classes 5-8).
 * PR 3 of 20 in the M308-M327 sequential additive rollout. Read-only; no writes.
 */
import assert from "node:assert/strict";
import { execSync } from "node:child_process";
import { readFileSync } from "node:fs";
import path from "node:path";
import {
  M310_CONTRACT,
  M310_NEW_CLASS_IDS,
  buildM310CpuLiveBatch1Manifest,
  canonicalJson,
  sha256Hex,
} from "../src/lib/multiscale-chip/cpu-live-workload-classes-batch1";
import {
  SMALL_SAMPLE_BLOCKED_STATUS,
  buildExpandedCalibrationBenchSnapshot,
  evaluateCalibrationPromotionGuard,
} from "../src/lib/multiscale-chip/expanded-calibration-bench";

const ROOT = process.cwd();
const M310_FILES = [
  "src/lib/multiscale-chip/cpu-live-workload-classes-batch1.ts",
  "scripts/check-m310-cpu-live-workload-classes-batch1.ts",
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

function main(): void {
  const first = buildM310CpuLiveBatch1Manifest();
  assert.equal(first.contract, M310_CONTRACT);
  assert.equal(first.milestone, "M310");

  // CL1
  assert.equal(first.classes.length, 4, "CL1: four classes");
  for (const c of first.classes) {
    assert.equal(c.substrate, "CPU_LIVE", "CL1: " + c.classId + " substrate");
    assert.equal(c.synthetic, false, "CL1: " + c.classId + " not synthetic");
    assert.equal(c.exactOutputParity, true, "CL1: " + c.classId + " exact parity");
  }
  assert.deepEqual(first.classes.map((c) => c.classNumber), [5, 6, 7, 8], "CL1: class numbers 5-8");
  console.log(
    "CL1 PASS: 4 new classes executed live on CPU, substrate CPU_LIVE, exactOutputParity true: " +
      first.classes.map((c) => c.classId).join(", "),
  );

  // CL2
  const m295 = buildExpandedCalibrationBenchSnapshot();
  const existing: string[] = [...m295.realM272Summary.classIds];
  assert.equal(existing.length, 4, "CL2: M272 has 4 existing real CPU_LIVE classes");
  assert.equal(m295.realM272Summary.realCpuLiveClassCount, 4, "CL2: M272 real count 4");
  const newIds = first.classes.map((c) => c.classId as string);
  assert.deepEqual(newIds, [...M310_NEW_CLASS_IDS], "CL2: declared ids");
  assert.equal(new Set(newIds).size, 4, "CL2: new ids distinct");
  for (const id of newIds) assert.equal(existing.includes(id), false, "CL2: " + id + " duplicates an M272 class");
  assert.equal(new Set([...existing, ...newIds]).size, 8, "CL2: 8 distinct combined ids");
  console.log("CL2 PASS: new ids distinct from each other and from M272 classes [" + existing.join(", ") + "]");

  // CL3
  for (const c of first.classes) {
    assert.ok(c.verifiedUsefulOutcomes > 0, "CL3: " + c.classId + " positive verified outcomes");
    assert.match(c.deterministicOutcomeSha256, /^[0-9a-f]{64}$/, "CL3: " + c.classId + " outcome digest");
    assert.ok(c.baselineWorkUnits > 0 && c.optimizedWorkUnits > 0, "CL3: " + c.classId + " positive work units");
    assert.ok(c.optimizedWorkUnits < c.baselineWorkUnits, "CL3: " + c.classId + " work reduction");
    assert.ok(c.workUnitReductionRatio > 0 && c.workUnitReductionRatio < 1, "CL3: " + c.classId + " reduction ratio");
  }
  console.log(
    "CL3 PASS: " +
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

  // CL4
  for (const c of first.classes) {
    const t = c.runtimeTelemetry;
    assert.equal(t.kind, "RUNTIME_TELEMETRY_EXCLUDED_FROM_MANIFEST_DIGEST");
    assert.ok(Number.isFinite(t.baselineElapsedMs) && t.baselineElapsedMs > 0, "CL4: " + c.classId + " baseline ms");
    assert.ok(Number.isFinite(t.optimizedElapsedMs) && t.optimizedElapsedMs > 0, "CL4: " + c.classId + " optimized ms");
    assert.ok(Number.isFinite(t.measuredSpeedupRatio) && t.measuredSpeedupRatio > 0, "CL4: " + c.classId + " speedup");
  }
  const digestSource = readFileSync(path.join(ROOT, M310_FILES[0]), "utf8");
  const digestBlock = digestSource.slice(digestSource.indexOf("const digestClasses"), digestSource.indexOf("const body ="));
  assert.ok(digestBlock.length > 0, "CL4: digest class projection present");
  assert.equal(/ElapsedMs|measuredSpeedupRatio|runtimeTelemetry/.test(digestBlock), false, "CL4: telemetry excluded from digest projection");
  console.log(
    "CL4 PASS: runtime telemetry finite and positive, excluded from manifest digest: " +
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

  // CL5
  const g = first.smallSampleGuardAtEightClasses;
  assert.equal(first.combinedRealCpuLiveClassCount, 8, "CL5: combined real count 8");
  assert.equal(g.minRequiredCpuLiveClasses, 12, "CL5: min required 12");
  assert.equal(g.realCpuLiveClassCount, 8, "CL5: guard real count 8");
  assert.equal(g.deficitClassesNeeded, 4, "CL5: deficit 4");
  assert.equal(g.smallSampleGuardPassed, false, "CL5: guard not passed");
  assert.equal(g.promotionAllowed, false, "CL5: promotion blocked");
  assert.equal(g.validationStatus, "SMALL_SAMPLE_GUARD_BLOCKED_NEEDS_MORE_CPU_LIVE_CLASSES", "CL5: status");
  assert.equal(g.validationStatus, SMALL_SAMPLE_BLOCKED_STATUS, "CL5: status constant");
  assert.equal(first.guardHonestlyBlocked, true, "CL5: honest block flag");
  assert.equal(m295.smallSampleGuard.realCpuLiveClassCount, 4, "CL5: M295 snapshot itself still reports 4");
  console.log(
    "CL5 PASS: M295 guard at 8 real CPU_LIVE classes: minRequired=12 deficit=" +
      g.deficitClassesNeeded +
      " smallSampleGuardPassed=" +
      g.smallSampleGuardPassed +
      " status=" +
      g.validationStatus,
  );

  // CL6
  const probe = first.syntheticInflationProbeAtEightClasses;
  assert.equal(probe.requestCountSyntheticAsCpuLive, true, "CL6: probe requested synthetic counting");
  assert.ok(probe.syntheticStressBenchProfileCount > 0, "CL6: synthetic profiles offered");
  assert.equal(probe.syntheticProfilesCountedTowardCpuLive, 0, "CL6: synthetic contributes 0");
  assert.equal(probe.effectiveCountedClassCount, 8, "CL6: effective count stays 8");
  assert.equal(probe.realCpuLiveClassCount, 8, "CL6: real count stays 8");
  assert.equal(probe.promotionAllowed, false, "CL6: promotion stays blocked");
  const syntheticOnly = evaluateCalibrationPromotionGuard({
    realCpuLiveClassCount: 4,
    syntheticStressBenchProfileCount: 16,
    requestCountSyntheticAsCpuLive: true,
    looCvCriteriaPassed: true,
  });
  assert.equal(syntheticOnly.effectiveCountedClassCount, 4, "CL6: synthetic cannot lift 4");
  assert.equal(syntheticOnly.syntheticCountingRejected, true, "CL6: synthetic counting rejected");
  console.log(
    "CL6 PASS: adversarial synthetic request contributes " +
      probe.syntheticProfilesCountedTowardCpuLive +
      " classes; effectiveCountedClassCount=" +
      probe.effectiveCountedClassCount +
      "; syntheticCountingRejected=" +
      probe.syntheticCountingRejected,
  );

  // CL7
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
  assert.equal(h.physicalBoardStatus, "needs real board");
  console.log(
    "CL7 PASS: CPU_LIVE sole live substrate; Virtual Silicon SIMULATION_ONLY evidenceOnly=true canOverrideCpuGate=false; customer savings UNMEASURED_UNTIL_CUSTOMER_RUN; physical board \"needs real board\"",
  );

  // CL8
  const bannedPatterns = [
    { label: "banned-tier-word", re: new RegExp("\\bl" + "ayer\\b", "i") },
    { label: "banned-medical-word", re: new RegExp("diag" + "nos", "i") },
    { label: "banned-person-word", re: new RegExp("\\bpat" + "ients?\\b", "i") },
    { label: "ts-colon", re: new RegExp(":\\s*" + "an" + "y\\b") },
    { label: "ts-as", re: new RegExp("\\bas\\s+" + "an" + "y\\b") },
    { label: "ts-generic", re: new RegExp("<" + "an" + "y>") },
    { label: "protected", re: new RegExp("/r" + "oe|misdiag" + "nos|global-" + "snapshot|\\/global\\/", "i") },
  ];
  for (const rel of M310_FILES) {
    const text = readFileSync(path.join(ROOT, rel), "utf8");
    for (const pat of bannedPatterns) assert.equal(pat.re.test(text), false, "CL8: pattern " + pat.label + " in " + rel);
  }
  console.log("CL8 PASS: banned-term, escape-type, and protected-path scans clean on both M310 files");

  // CL9
  const regressionMode = process.env.AETHEL_MILESTONE_REGRESSION === "1";
  const changed = new Set<string>([
    ...gitLines("diff --name-only origin/main").filter((p) => p !== "tsconfig.tsbuildinfo" && !p.startsWith("reports/")),
    ...gitLines("ls-files --others --exclude-standard").filter(
      (p) => !p.startsWith(".next/") && p !== "tsconfig.tsbuildinfo" && !p.startsWith("reports/"),
    ),
  ]);
  for (const p of changed) {
    for (const frozen of FROZEN_PREFIXES) assert.equal(p === frozen || p.startsWith(frozen), false, "CL9: protected path " + p);
  }
  assert.equal(gitLines("diff --diff-filter=D --name-only origin/main").length, 0, "CL9: zero deletions");
  if (!regressionMode) {
    for (const p of changed) assert.ok(M310_FILES.includes(p), "CL9: unexpected change " + p);
    for (const f of M310_FILES) assert.ok(changed.has(f), "CL9: expected new file " + f);
  }
  console.log(
    "CL9 PASS: single-PR scope " +
      (regressionMode ? "allowlist skipped (AETHEL_MILESTONE_REGRESSION=1); protected-path and deletion checks still enforced" : "exactly the 2 new M310 files") +
      "; changed vs origin/main: " +
      ([...changed].sort().join(", ") || "(none)"),
  );

  // CL10
  const second = buildM310CpuLiveBatch1Manifest();
  assert.equal(first.m310CpuLiveBatch1ManifestSha256, second.m310CpuLiveBatch1ManifestSha256, "CL10: digest stable across builds");
  assert.deepEqual(
    first.classes.map((c) => c.deterministicOutcomeSha256),
    second.classes.map((c) => c.deterministicOutcomeSha256),
    "CL10: outcome digests stable",
  );
  assert.match(first.m310CpuLiveBatch1ManifestSha256, /^[0-9a-f]{64}$/);
  void canonicalJson;
  void sha256Hex;
  console.log("CL10 PASS: two builds byte-identical m310CpuLiveBatch1ManifestSha256=" + first.m310CpuLiveBatch1ManifestSha256);
  console.log("m310CpuLiveBatch1ManifestSha256: " + first.m310CpuLiveBatch1ManifestSha256);
  console.log("RESULT: CL1-CL10 10/10 PASS");
}

try {
  main();
} catch (err: unknown) {
  console.error(err);
  process.exit(1);
}
