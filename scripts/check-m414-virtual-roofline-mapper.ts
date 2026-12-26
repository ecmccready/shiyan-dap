/**
 * M414 verification suite (VG414_1-VG414_10): Virtual Roofline & Arithmetic-Intensity Bottleneck Mapper.
 * PR 7 of 20 in the M408-M427 Virtual GPU Metrics Trajectory rollout (Pass 2). Read-only.
 */
import assert from "node:assert/strict";
import { execSync } from "node:child_process";
import { existsSync, readFileSync } from "node:fs";
import path from "node:path";
import {
  M414_CONTRACT,
  M414_HONESTY,
  M414_REGIMES,
  buildM414VirtualRooflineMapperManifest,
  canonicalJson,
  classifyRegime,
  computePressures,
  sha256Hex,
  verifyM414Manifest,
} from "../src/lib/virtual-gpu-trajectory/m414-virtual-roofline-mapper";

const ROOT = process.cwd();
const FILES = [
  "src/lib/virtual-gpu-trajectory/m414-virtual-roofline-mapper.ts",
  "scripts/check-m414-virtual-roofline-mapper.ts",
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
  const m = buildM414VirtualRooflineMapperManifest();

  // VG414_1: contract and regimes.
  assert.equal(M414_CONTRACT, "aethel.virtual-gpu-trajectory.m414-virtual-roofline-mapper/1");
  assert.equal(m.metricUnit, "VIRTUAL_GPU_SIMULATION_ONLY_MODEL_UNITS");
  assert.deepEqual([...M414_REGIMES], ["VIRTUAL_COMPUTE_BOUND", "VIRTUAL_MEMORY_BOUND", "VIRTUAL_INTERCONNECT_BOUND"]);
  assert.equal(classifyRegime(computePressures([0.9, 0.1, 0, 0, 0])), "VIRTUAL_COMPUTE_BOUND");
  assert.equal(classifyRegime(computePressures([0.1, 0.9, 0, 0, 0])), "VIRTUAL_MEMORY_BOUND");
  assert.equal(classifyRegime(computePressures([0.1, 0.4, 0.8, 0.5, 0])), "VIRTUAL_INTERCONNECT_BOUND");
  results.VG414_1 = "PASS";
  console.log("VG414_1 PASS: contract " + M414_CONTRACT + "; 3 virtual regimes; classifier synthetic cases correct");

  // VG414_2: anchors.
  assert.equal(m.anchors.anchorSubstrate, "CPU_LIVE");
  assert.equal(m.anchors.m373Verified, true);
  assert.equal(m.pointCount, 8);
  assert.equal(Object.keys(m.regimeByClass).length, 4);
  results.VG414_2 = "PASS";
  console.log("VG414_2 PASS: anchored to live M373 observations " + m.anchors.m373ObservationManifestSha256.slice(0, 8) + " (verified); 8 points over 4 M254 classes");

  // VG414_3: independent recomputation.
  for (const p of m.points) {
    const [c, mm, b, l] = p.state;
    const pi = Math.min(1, b * (0.5 + 0.5 * l));
    assert.ok(Math.abs(p.pressures.virtualInterconnectPressure - pi) < 1e-9);
    const regime = pi >= 0.5 && pi >= mm ? "VIRTUAL_INTERCONNECT_BOUND" : mm >= c ? "VIRTUAL_MEMORY_BOUND" : "VIRTUAL_COMPUTE_BOUND";
    assert.equal(p.regime, regime, p.pointId);
    const binding = regime === "VIRTUAL_INTERCONNECT_BOUND" ? pi : regime === "VIRTUAL_MEMORY_BOUND" ? mm : c;
    const hs = Math.min(1, Math.max(0, 1 - p.observedCostRatio));
    assert.ok(Math.abs(p.actionableHeadroom - (1 - hs) * (1 - binding)) < 1e-9, "headroom " + p.pointId);
    assert.ok(Math.abs(p.observedCostRatio - p.deterministicScheduleUnits / p.deterministicBaselineUnits) < 1e-9);
    assert.equal(p.pointSha256, sha256Hex(canonicalJson(Object.fromEntries(Object.entries(p).filter(([k]) => k !== "pointSha256")))));
  }
  assert.equal(m.allPointsBounded, true);
  assert.equal(m.allPointsExactnessVerified, true);
  results.VG414_3 = "PASS";
  console.log("VG414_3 PASS: regimes, pressures and actionable headroom match independent recomputation from CPU_LIVE deterministic units; point seals verify; bounded");

  // VG414_4: regime mapping and ranking reported plainly.
  const ranking = m.headroomRanking;
  assert.equal(ranking.length, 4);
  for (let i = 1; i < ranking.length; i++) assert.ok(ranking[i - 1].structuredActionableHeadroom >= ranking[i].structuredActionableHeadroom);
  assert.deepEqual(ranking.map((r) => r.rank), [1, 2, 3, 4]);
  results.VG414_4 = "PASS";
  console.log("VG414_4 PASS: regimes " + JSON.stringify(m.regimeByClass) + "; structured actionable headroom ranking " + ranking.map((r) => "#" + r.rank + " " + r.classId + " (" + r.regime + ") Ha=" + r.structuredActionableHeadroom + " costRatio=" + r.structuredObservedCostRatio).join(" | "));

  // VG414_5: honesty per point.
  for (const p of m.points) {
    assert.equal(p.physicalGpuMeasured, false);
    assert.equal(p.virtualSiliconMode, "SIMULATION_ONLY");
    assert.equal(p.evidenceOnly, true);
    assert.equal(p.canOverrideCpuGate, false);
    assert.equal(p.substrate, "CPU_LIVE");
  }
  assert.equal(M414_HONESTY.rooflineIsVirtualModel, true);
  assert.equal(M414_HONESTY.physicalBoardStatus, "needs real board");
  results.VG414_5 = "PASS";
  console.log("VG414_5 PASS: every point SIMULATION_ONLY, evidenceOnly, physicalGpuMeasured false, canOverrideCpuGate false, CPU_LIVE anchored");

  // VG414_6: adversarial.
  assert.equal(m.adversarialProbeCount, 9);
  assert.equal(m.adversarialAllRejected, true);
  assert.equal(m.controlAccepted, true);
  results.VG414_6 = "PASS";
  console.log("VG414_6 PASS: " + m.adversarialRejectedCount + "/" + m.adversarialProbeCount + " overclaim probes rejected fail-closed; valid control accepted");

  // VG414_7: tamper.
  assert.equal(verifyM414Manifest(m).verified, true);
  const clone = (): Record<string, unknown> => JSON.parse(JSON.stringify(m)) as Record<string, unknown>;
  const tampers: Array<[string, (c: Record<string, unknown>) => void]> = [
    ["digest", (c) => { c.m414VirtualRooflineMapperManifestSha256 = "0".repeat(64); }],
    ["contract", (c) => { c.contract = "other"; }],
    ["honesty override", (c) => { (c.honesty as Record<string, unknown>).canOverrideCpuGate = true; }],
    ["honesty gpu", (c) => { (c.honesty as Record<string, unknown>).physicalGpuMeasured = true; }],
    ["point regime", (c) => { ((c.points as Array<Record<string, unknown>>)[0]).regime = "PHYSICAL_HBM_BOUND"; }],
    ["point value", (c) => { ((c.points as Array<Record<string, unknown>>)[1]).actionableHeadroom = 0.99; }],
    ["point removed", (c) => { (c.points as unknown[]).pop(); }],
    ["ranking", (c) => { ((c.headroomRanking as Array<Record<string, unknown>>)[0]).rank = 4; }],
    ["gate", (c) => { c.adversarialAllRejected = false; }],
  ];
  let rejected = 0;
  for (const [label, mutate] of tampers) {
    const c = clone();
    mutate(c);
    assert.equal(verifyM414Manifest(c).verified, false, "tamper not rejected: " + label);
    rejected++;
  }
  assert.equal(verifyM414Manifest(null).verified, false);
  rejected++;
  results.VG414_7 = "PASS";
  console.log("VG414_7 PASS: manifest verifies; " + rejected + "/" + (tampers.length + 1) + " tamper probes rejected");

  // VG414_8: honesty block.
  assert.equal(M414_HONESTY.substrateMode, "CPU_LIVE_SOLE_LIVE");
  assert.equal(M414_HONESTY.gpuTpuStatus, "NOT_AVAILABLE");
  assert.equal(M414_HONESTY.acquisitionGate, "LOCKED_0_OF_5");
  assert.equal(M414_HONESTY.customerSavingsStatus, "UNMEASURED_UNTIL_CUSTOMER_RUN");
  assert.equal(M414_HONESTY.noExternalCeilingAssumed, true);
  results.VG414_8 = "PASS";
  console.log("VG414_8 PASS: honesty block intact (CPU_LIVE sole live, GPU/TPU NOT_AVAILABLE, LOCKED_0_OF_5, savings unmeasured, no external ceiling)");

  // VG414_9: scans and scope.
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
    assert.ok(existsSync(path.join(ROOT, rel)), "VG414_9: file present " + rel);
    assert.equal(protectedPattern.test(rel), false);
    const text = readFileSync(path.join(ROOT, rel), "utf8");
    for (const pat of bannedPatterns) assert.equal(pat.re.test(text), false, "VG414_9: pattern " + pat.label + " in " + rel);
    const imports = [...text.matchAll(/from\s+"([^"]+)"/g)].map((x) => x[1]);
    for (const imp of imports) assert.equal(/virtual-gpu-trajectory\/m41[3-7]-/.test(imp) && !imp.includes("m414-virtual-roofline-mapper"), false, "VG414_9: imports sibling " + imp);
  }
  const regressionMode = process.env.AETHEL_MILESTONE_REGRESSION === "1";
  const changed = new Set<string>([
    ...lines(git("diff --name-only origin/main")).filter((p) => p !== "tsconfig.tsbuildinfo" && !p.startsWith("reports/")),
    ...lines(git("ls-files --others --exclude-standard")).filter((p) => !p.startsWith(".next/") && !p.startsWith("next-env") && p !== "tsconfig.tsbuildinfo" && !p.startsWith("reports/")),
  ]);
  for (const p of changed) {
    assert.equal(FROZEN_PREFIXES.some((f) => p === f || p.startsWith(f)), false, "VG414_9: frozen path changed " + p);
    assert.equal(protectedPattern.test(p), false, "VG414_9: protected path " + p);
    if (!regressionMode) assert.ok(FILES.includes(p), "VG414_9: unexpected changed file " + p);
  }
  for (const s of [ACV_27_SCRIPT, ACV_28_SCRIPT]) assert.equal(git("diff --name-only origin/main -- " + s).trim(), "", "VG414_9: sealed script untouched " + s);
  results.VG414_9 = "PASS";
  console.log("VG414_9 PASS: banned-term and escape-type scan clean; no sibling imports; no protected or frozen path; scope " + (regressionMode ? "regression mode" : "exactly the 2 new M414 files") + "; changed: " + ([...changed].sort().join(", ") || "(none)"));

  // VG414_10: determinism.
  const d1 = m.m414VirtualRooflineMapperManifestSha256;
  assert.equal(d1, buildM414VirtualRooflineMapperManifest().m414VirtualRooflineMapperManifestSha256);
  const body: Record<string, unknown> = {};
  for (const k of Object.keys(m)) if (k !== "m414VirtualRooflineMapperManifestSha256") body[k] = (m as unknown as Record<string, unknown>)[k];
  assert.equal(d1, sha256Hex(canonicalJson(body)));
  assert.match(d1, HEX64);
  results.VG414_10 = "PASS";
  console.log("VG414_10 PASS: deterministic m414VirtualRooflineMapperManifestSha256=" + d1);

  const passed = Object.values(results).filter((v) => v === "PASS").length;
  console.log(JSON.stringify({ milestone: "M414", checks: results, passed: passed + "/10", m414VirtualRooflineMapperManifestSha256: d1 }));
  console.log("RESULT: VG414_1-VG414_10 " + passed + "/10 PASS");
  assert.equal(passed, 10);
}

try {
  main();
} catch (err: unknown) {
  console.error(err);
  process.exit(1);
}
