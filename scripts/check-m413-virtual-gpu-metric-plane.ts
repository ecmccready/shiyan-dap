/**
 * M413 verification suite (VG413_1-VG413_10): Canonical Virtual GPU Metric Plane.
 * PR 6 of 20 in the M408-M427 Virtual GPU Metrics Trajectory rollout (Pass 2). Read-only.
 */
import assert from "node:assert/strict";
import { execSync } from "node:child_process";
import { existsSync, readFileSync } from "node:fs";
import path from "node:path";
import {
  M413_CONTRACT,
  M413_HONESTY,
  M413_METRIC_IDS,
  M413_METRIC_UNIT,
  buildM413VirtualGpuMetricPlaneManifest,
  canonicalJson,
  computeVirtualGpuMetrics,
  sha256Hex,
  validateMetricPlaneClaim,
  baseMetricPlaneClaim,
  verifyM413Manifest,
} from "../src/lib/virtual-gpu-trajectory/m413-virtual-gpu-metric-plane";

const ROOT = process.cwd();
const FILES = [
  "src/lib/virtual-gpu-trajectory/m413-virtual-gpu-metric-plane.ts",
  "scripts/check-m413-virtual-gpu-metric-plane.ts",
];
const ACV_27_SCRIPT = "scripts/check-acv-2-7-scp.ts";
const ACV_28_SCRIPT = "scripts/check-acv-2-8-predictive.ts";
const FROZEN_PREFIXES = [
  "src/lib/level4/", "hw/scp4d/", "src/scp/", "src/app/api/v1/runs", "src/app/api/v1/exec/", "src/lib/aethel-v1/",
  "src/lib/aethel-exec/", "src/core/", "reports/", "src/acv/", "fixtures/", "README.md", "package.json", "package-lock.json",
  "db/migrations", "next.config.ts", "src/lib/customer-execution/", "src/lib/unified-proof-evidence/",
  "src/components/UnifiedProofEvidenceCard.tsx", "src/app/page.tsx", ".github/workflows/",
];
const HEX64 = /^[0-9a-f]{64}$/;

function git(args: string): string {
  return execSync("git " + args, { cwd: ROOT, encoding: "utf8" });
}
function lines(s: string): string[] {
  return s.split("\n").map((x) => x.trim()).filter((x) => x.length > 0);
}

function main(): void {
  const results: Record<string, string> = {};
  const m = buildM413VirtualGpuMetricPlaneManifest();

  // VG413_1: contract, unit, five canonical metrics.
  assert.equal(M413_CONTRACT, "aethel.virtual-gpu-trajectory.m413-virtual-gpu-metric-plane/1");
  assert.equal(m.metricUnit, "VIRTUAL_GPU_SIMULATION_ONLY_MODEL_UNITS");
  assert.equal(m.metricDefinitions.length, 5);
  assert.deepEqual(m.metricDefinitions.map((d) => d.metricId), [...M413_METRIC_IDS]);
  assert.ok(m.metricDefinitions.every((d) => d.unit === M413_METRIC_UNIT && d.physicalGpuMeasured === false));
  results.VG413_1 = "PASS";
  console.log("VG413_1 PASS: contract " + M413_CONTRACT + "; unit " + M413_METRIC_UNIT + "; 5 canonical virtual GPU metric proxies defined");

  // VG413_2: live CPU_LIVE anchors.
  assert.equal(m.anchors.anchorSubstrate, "CPU_LIVE");
  assert.equal(m.anchors.liveImported, true);
  assert.equal(m.anchors.m373Verified, true);
  assert.equal(m.anchors.m254AllExactnessVerified, true);
  assert.match(m.anchors.m254SuiteManifestSha256, HEX64);
  assert.match(m.anchors.m373ObservationManifestSha256, HEX64);
  assert.equal(m.rowCount, 8);
  assert.deepEqual([...new Set(m.rows.map((r) => r.classId))].sort(), ["interconnect-network", "llm-inference-runtime", "matrix-mult", "memory-hierarchy"]);
  results.VG413_2 = "PASS";
  console.log("VG413_2 PASS: anchored to live M254 suite " + m.anchors.m254SuiteManifestSha256.slice(0, 8) + " and M373 observations " + m.anchors.m373ObservationManifestSha256.slice(0, 8) + "; 8 rows (4 classes x baseline/structured), all CPU_LIVE");

  // VG413_3: formulas recomputed independently and bounded.
  for (const r of m.rows) {
    const [c, mm, b, l] = r.state;
    const o = c * (1 - mm) * (1 - 0.5 * b);
    const u = mm * (1 - 0.5 * c) + 0.5 * b * (1 - mm);
    const res = r.workingSetLocalityRatio * (1 - r.cacheHierarchyPressure);
    const s = b * (0.5 + 0.5 * l);
    const d = c - 0.5;
    assert.ok(Math.abs(r.virtualWarpOccupancyEfficiencyProxy - o) < 1e-9, "occupancy " + r.rowId);
    assert.ok(Math.abs(r.virtualMemoryBandwidthUtilizationProxy - u) < 1e-9, "membw " + r.rowId);
    assert.ok(Math.abs(r.virtualSramKvCacheResidencyRatio - res) < 1e-9, "residency " + r.rowId);
    assert.ok(Math.abs(r.virtualCollectiveFabricSaturationProxy - s) < 1e-9, "fabric " + r.rowId);
    assert.ok(Math.abs(r.virtualRooflineRidgeDistance - d) < 1e-9, "ridge " + r.rowId);
    assert.equal(r.rowSha256, sha256Hex(canonicalJson(Object.fromEntries(Object.entries(r).filter(([k]) => k !== "rowSha256")))));
  }
  assert.equal(m.allRowsBounded, true);
  assert.equal(m.allRowsExactnessVerified, true);
  const edge = computeVirtualGpuMetrics([1, 0, 0, 0, 0], { workingSetLocalityRatio: 1, cacheHierarchyPressure: 0 });
  assert.equal(edge.virtualWarpOccupancyEfficiencyProxy, 1);
  results.VG413_3 = "PASS";
  console.log("VG413_3 PASS: all 8 rows match independent formula recomputation, row seals verify, all bounded, all exactness-verified");

  // VG413_4: per-class summary reported plainly.
  assert.equal(m.classSummaries.length, 4);
  const summaryText = m.classSummaries
    .map((s) => s.classId + " [" + s.blackwellBottleneckDomain + "] " + s.virtualRidgeSide + " O=" + s.baseline.virtualWarpOccupancyEfficiencyProxy + " U=" + s.baseline.virtualMemoryBandwidthUtilizationProxy + " R=" + s.baseline.virtualSramKvCacheResidencyRatio + " S=" + s.baseline.virtualCollectiveFabricSaturationProxy + " D=" + s.baseline.virtualRooflineRidgeDistance + " dominant=" + s.dominantVirtualPressure)
    .join(" | ");
  results.VG413_4 = "PASS";
  console.log("VG413_4 PASS: class summaries: " + summaryText + "; schedule-invariant metrics (P not an input): " + m.scheduleInvariantMetrics);

  // VG413_5: row honesty invariants.
  for (const r of m.rows) {
    assert.equal(r.unit, M413_METRIC_UNIT);
    assert.equal(r.physicalGpuMeasured, false);
    assert.equal(r.virtualSiliconMode, "SIMULATION_ONLY");
    assert.equal(r.evidenceOnly, true);
    assert.equal(r.canOverrideCpuGate, false);
    assert.equal(r.noExternalCeilingAssumed, true);
    assert.equal(r.substrate, "CPU_LIVE");
  }
  results.VG413_5 = "PASS";
  console.log("VG413_5 PASS: every row carries physicalGpuMeasured false, SIMULATION_ONLY, evidenceOnly true, canOverrideCpuGate false, noExternalCeilingAssumed true");

  // VG413_6: adversarial probes.
  assert.equal(m.adversarialProbeCount, 11);
  assert.equal(m.adversarialRejectedCount, 11);
  assert.equal(m.adversarialAllRejected, true);
  assert.equal(m.controlAccepted, true);
  assert.equal(validateMetricPlaneClaim(baseMetricPlaneClaim()).ok, true);
  results.VG413_6 = "PASS";
  console.log("VG413_6 PASS: " + m.adversarialRejectedCount + "/" + m.adversarialProbeCount + " overclaim probes rejected fail-closed; valid control accepted");

  // VG413_7: manifest verification and tamper probes.
  assert.equal(verifyM413Manifest(m).verified, true);
  const clone = (): Record<string, unknown> => JSON.parse(JSON.stringify(m)) as Record<string, unknown>;
  const tampers: Array<[string, (c: Record<string, unknown>) => void]> = [
    ["digest", (c) => { c.m413VirtualGpuMetricPlaneManifestSha256 = "0".repeat(64); }],
    ["contract", (c) => { c.contract = "other"; }],
    ["unit", (c) => { c.metricUnit = "GPU_HARDWARE_UNITS"; }],
    ["honesty override", (c) => { (c.honesty as Record<string, unknown>).canOverrideCpuGate = true; }],
    ["honesty gpu measured", (c) => { (c.honesty as Record<string, unknown>).physicalGpuMeasured = true; }],
    ["row gpu measured", (c) => { ((c.rows as Array<Record<string, unknown>>)[0]).physicalGpuMeasured = true; }],
    ["row value", (c) => { ((c.rows as Array<Record<string, unknown>>)[2]).virtualWarpOccupancyEfficiencyProxy = 0.123; }],
    ["row removed", (c) => { (c.rows as unknown[]).pop(); }],
    ["gate flag", (c) => { c.adversarialAllRejected = false; }],
  ];
  let rejected = 0;
  for (const [label, mutate] of tampers) {
    const c = clone();
    mutate(c);
    assert.equal(verifyM413Manifest(c).verified, false, "tamper not rejected: " + label);
    rejected++;
  }
  assert.equal(verifyM413Manifest(null).verified, false);
  rejected++;
  results.VG413_7 = "PASS";
  console.log("VG413_7 PASS: manifest verifies; " + rejected + "/" + (tampers.length + 1) + " tamper probes rejected");

  // VG413_8: honesty block and wall-clock exclusion.
  assert.equal(M413_HONESTY.substrateMode, "CPU_LIVE_SOLE_LIVE");
  assert.equal(M413_HONESTY.gpuTpuStatus, "NOT_AVAILABLE");
  assert.equal(M413_HONESTY.physicalGpuMeasured, false);
  assert.equal(M413_HONESTY.acquisitionGate, "LOCKED_0_OF_5");
  assert.equal(M413_HONESTY.customerSavingsStatus, "UNMEASURED_UNTIL_CUSTOMER_RUN");
  assert.equal(M413_HONESTY.physicalBoardStatus, "needs real board");
  const altered = JSON.parse(JSON.stringify(m)) as Record<string, unknown>;
  altered.excludedWallClockTelemetry = [];
  assert.equal(verifyM413Manifest(altered).verified, true);
  assert.ok(m.excludedWallClockTelemetry.every((t) => t.includedInDigest === false));
  results.VG413_8 = "PASS";
  console.log("VG413_8 PASS: honesty block intact; wall-clock telemetry excluded from digest (altering it keeps verification true)");

  // VG413_9: banned terms, scope, frozen paths, sealed scripts.
  const bannedPatterns = [
    { label: "banned-tier-word", re: new RegExp("\\bl" + "ayer\\b", "i") },
    { label: "banned-medical-word", re: new RegExp("diag" + "nos", "i") },
    { label: "banned-person-word", re: new RegExp("\\bpat" + "ients?\\b", "i") },
    { label: "ts-colon", re: new RegExp(":\\s*" + "an" + "y\\b") },
    { label: "ts-as", re: new RegExp("\\bas\\s+" + "an" + "y\\b") },
    { label: "ts-generic", re: new RegExp("<" + "an" + "y>") },
  ];
  const protectedPattern = new RegExp("/r" + "oe|misdiag" + "nos|global-" + "snapshot|\\/global\\/", "i");
  for (const rel of FILES) {
    assert.ok(existsSync(path.join(ROOT, rel)), "VG413_9: file present " + rel);
    assert.equal(protectedPattern.test(rel), false);
    const text = readFileSync(path.join(ROOT, rel), "utf8");
    for (const pat of bannedPatterns) assert.equal(pat.re.test(text), false, "VG413_9: pattern " + pat.label + " in " + rel);
  }
  const regressionMode = process.env.AETHEL_MILESTONE_REGRESSION === "1";
  const changed = new Set<string>([
    ...lines(git("diff --name-only origin/main")).filter((p) => p !== "tsconfig.tsbuildinfo" && !p.startsWith("reports/")),
    ...lines(git("ls-files --others --exclude-standard")).filter((p) => !p.startsWith(".next/") && !p.startsWith("next-env") && p !== "tsconfig.tsbuildinfo" && !p.startsWith("reports/")),
  ]);
  for (const p of changed) {
    assert.equal(FROZEN_PREFIXES.some((f) => p === f || p.startsWith(f)), false, "VG413_9: frozen path changed " + p);
    assert.equal(protectedPattern.test(p), false, "VG413_9: protected path " + p);
    if (!regressionMode) assert.ok(FILES.includes(p), "VG413_9: unexpected changed file " + p);
  }
  for (const s of [ACV_27_SCRIPT, ACV_28_SCRIPT]) {
    assert.equal(git("diff --name-only origin/main -- " + s).trim(), "", "VG413_9: sealed script untouched " + s);
  }
  results.VG413_9 = "PASS";
  console.log("VG413_9 PASS: banned-term and escape-type scan clean; no protected path; no frozen path touched; scope " + (regressionMode ? "regression mode" : "exactly the 2 new M413 files") + "; changed: " + ([...changed].sort().join(", ") || "(none)"));

  // VG413_10: determinism.
  const d1 = m.m413VirtualGpuMetricPlaneManifestSha256;
  assert.equal(d1, buildM413VirtualGpuMetricPlaneManifest().m413VirtualGpuMetricPlaneManifestSha256);
  const body: Record<string, unknown> = {};
  for (const k of Object.keys(m)) if (k !== "m413VirtualGpuMetricPlaneManifestSha256" && k !== "excludedWallClockTelemetry") body[k] = (m as unknown as Record<string, unknown>)[k];
  assert.equal(d1, sha256Hex(canonicalJson(body)));
  assert.match(d1, HEX64);
  results.VG413_10 = "PASS";
  console.log("VG413_10 PASS: deterministic m413VirtualGpuMetricPlaneManifestSha256=" + d1);

  const passed = Object.values(results).filter((v) => v === "PASS").length;
  console.log(JSON.stringify({ milestone: "M413", checks: results, passed: passed + "/10", adversarialRejected: m.adversarialRejectedCount + "/" + m.adversarialProbeCount, m413VirtualGpuMetricPlaneManifestSha256: d1 }));
  console.log("RESULT: VG413_1-VG413_10 " + passed + "/10 PASS");
  assert.equal(passed, 10);
}

try {
  main();
} catch (err: unknown) {
  console.error(err);
  process.exit(1);
}
