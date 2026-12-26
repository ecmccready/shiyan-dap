/**
 * M415 verification suite (VG415_1-VG415_10): Virtual KV-Cache & Attention Decode Pressure Simulator.
 * PR 8 of 20 in the M408-M427 Virtual GPU Metrics Trajectory rollout (Pass 2). Read-only.
 */
import assert from "node:assert/strict";
import { execSync } from "node:child_process";
import { existsSync, readFileSync } from "node:fs";
import path from "node:path";
import {
  M415_BATCH_SIZES,
  M415_CONTEXT_LENGTHS,
  M415_CONTRACT,
  M415_HONESTY,
  buildM415VirtualKvCachePressureSimManifest,
  canonicalJson,
  residency,
  sha256Hex,
  verifyM415Manifest,
} from "../src/lib/virtual-gpu-trajectory/m415-virtual-kv-cache-pressure-sim";

const ROOT = process.cwd();
const FILES = [
  "src/lib/virtual-gpu-trajectory/m415-virtual-kv-cache-pressure-sim.ts",
  "scripts/check-m415-virtual-kv-cache-pressure-sim.ts",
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
  const m = buildM415VirtualKvCachePressureSimManifest();

  // VG415_1: contract and model.
  assert.equal(M415_CONTRACT, "aethel.virtual-gpu-trajectory.m415-virtual-kv-cache-pressure-sim/1");
  assert.equal(m.metricUnit, "VIRTUAL_GPU_SIMULATION_ONLY_MODEL_UNITS");
  assert.equal(m.model.steepness, 4);
  assert.ok(Math.abs(residency(m.anchor.cliffKneeLoad, m.anchor.cliffKneeLoad) - 0.5) < 1e-12, "knee is half residency");
  results.VG415_1 = "PASS";
  console.log("VG415_1 PASS: contract " + M415_CONTRACT + "; nonlinear residency R = 1 / (1 + (u / k) ^ 4); R = 0.5 exactly at the knee");

  // VG415_2: live anchor.
  assert.equal(m.anchor.substrate, "CPU_LIVE");
  assert.equal(m.anchor.classId, "llm-inference-runtime");
  assert.equal(m.anchor.exactnessVerified, true);
  assert.equal(m.anchorCell.isLiveAnchor, true);
  assert.equal(m.cellCount, M415_BATCH_SIZES.length * M415_CONTEXT_LENGTHS.length);
  results.VG415_2 = "PASS";
  console.log("VG415_2 PASS: anchored to live M254 llm-inference-runtime CPU_LIVE baseline (suite " + m.suiteManifestSha256.slice(0, 8) + "): T0=" + m.anchor.anchorContextLength + ", footprint=" + m.anchor.anchorFootprintBytes + " bytes, cache pressure=" + m.anchor.anchorCacheHierarchyPressure + ", knee load k=" + m.anchor.cliffKneeLoad + "; grid " + m.cellCount + " cells");

  // VG415_3: independent recomputation.
  for (const c of m.grid) {
    const u = (c.batchSize * c.contextLength) / m.anchor.anchorContextLength;
    const r = 1 / (1 + Math.pow(u / m.anchor.cliffKneeLoad, 4));
    assert.ok(Math.abs(c.virtualKvLoad - u) < 1e-9);
    assert.ok(Math.abs(c.virtualKvResidencyRatio - r) < 1e-9, "residency b=" + c.batchSize + " T=" + c.contextLength);
    assert.ok(Math.abs(c.virtualDecodePressure - (1 - r)) < 1e-9);
    const zone = r >= 0.9 ? "SAFE" : r >= 0.5 ? "WATCH" : "CLIFF";
    assert.equal(c.zone, zone);
  }
  assert.equal(m.allCellsBounded, true);
  assert.equal(m.residencyMonotoneNonIncreasingInLoad, true);
  results.VG415_3 = "PASS";
  console.log("VG415_3 PASS: all " + m.cellCount + " cells match independent recomputation; bounded; residency monotone non-increasing in virtual KV load");

  // VG415_4: envelopes reported plainly.
  assert.equal(m.envelopes.length, M415_BATCH_SIZES.length);
  for (const e of m.envelopes) {
    if (e.cliffOnsetContextLength !== null) assert.ok(e.cliffOnsetContextLength >= e.analyticCliffOnsetContext - 1e-9, "grid cliff onset not before analytic onset");
  }
  results.VG415_4 = "PASS";
  console.log("VG415_4 PASS: anchor cell R=" + m.anchorCell.virtualKvResidencyRatio + " zone=" + m.anchorCell.zone + "; zones " + JSON.stringify(m.zoneCounts) + "; envelopes " + m.envelopes.map((e) => "b=" + e.batchSize + " safe<=" + e.maxSafeContextLength + " watch<=" + e.maxWatchContextLength + " cliffFrom=" + e.cliffOnsetContextLength + " (analytic cliff " + e.analyticCliffOnsetContext + ")").join(" | "));

  // VG415_5: honesty.
  assert.equal(M415_HONESTY.fabricatedGpuLatencyOrThroughput, false);
  assert.equal(M415_HONESTY.physicalGpuMeasured, false);
  assert.equal(M415_HONESTY.canOverrideCpuGate, false);
  assert.equal(M415_HONESTY.virtualSiliconMode, "SIMULATION_ONLY");
  const srcText = FILES.map((f) => readFileSync(path.join(ROOT, f), "utf8")).join("\n");
  assert.equal(/tok\/s/.test(srcText), false, "no fabricated throughput numbers");
  assert.equal(/"(tokensPerSecond|gpuLatencyMs|gpuMemoryGb)"\s*:/.test(JSON.stringify(m)), false, "manifest carries no GPU latency/throughput/memory fields");
  results.VG415_5 = "PASS";
  console.log("VG415_5 PASS: no GPU latency, tokens-per-second or GPU memory numbers; SIMULATION_ONLY, physicalGpuMeasured false, canOverrideCpuGate false");

  // VG415_6: adversarial.
  assert.equal(m.adversarialProbeCount, 10);
  assert.equal(m.adversarialAllRejected, true);
  assert.equal(m.controlAccepted, true);
  results.VG415_6 = "PASS";
  console.log("VG415_6 PASS: " + m.adversarialRejectedCount + "/" + m.adversarialProbeCount + " overclaim probes rejected fail-closed; valid control accepted");

  // VG415_7: tamper.
  assert.equal(verifyM415Manifest(m).verified, true);
  const clone = (): Record<string, unknown> => JSON.parse(JSON.stringify(m)) as Record<string, unknown>;
  const tampers: Array<[string, (c: Record<string, unknown>) => void]> = [
    ["digest", (c) => { c.m415VirtualKvCachePressureSimManifestSha256 = "0".repeat(64); }],
    ["contract", (c) => { c.contract = "other"; }],
    ["honesty override", (c) => { (c.honesty as Record<string, unknown>).canOverrideCpuGate = true; }],
    ["honesty gpu", (c) => { (c.honesty as Record<string, unknown>).physicalGpuMeasured = true; }],
    ["fabricated throughput flag", (c) => { (c.honesty as Record<string, unknown>).fabricatedGpuLatencyOrThroughput = true; }],
    ["anchor substrate", (c) => { (c.anchor as Record<string, unknown>).substrate = "GPU"; }],
    ["cell value", (c) => { ((c.grid as Array<Record<string, unknown>>)[5]).virtualKvResidencyRatio = 0.01; }],
    ["cell removed", (c) => { (c.grid as unknown[]).pop(); }],
    ["gate", (c) => { c.adversarialAllRejected = false; }],
  ];
  let rejected = 0;
  for (const [label, mutate] of tampers) {
    const c = clone();
    mutate(c);
    assert.equal(verifyM415Manifest(c).verified, false, "tamper not rejected: " + label);
    rejected++;
  }
  assert.equal(verifyM415Manifest(null).verified, false);
  rejected++;
  const altered = clone();
  altered.excludedWallClockTelemetry = {};
  assert.equal(verifyM415Manifest(altered).verified, true);
  results.VG415_7 = "PASS";
  console.log("VG415_7 PASS: manifest verifies; " + rejected + "/" + (tampers.length + 1) + " tamper probes rejected; wall-clock telemetry excluded from digest");

  // VG415_8: honesty block.
  assert.equal(M415_HONESTY.substrateMode, "CPU_LIVE_SOLE_LIVE");
  assert.equal(M415_HONESTY.gpuTpuStatus, "NOT_AVAILABLE");
  assert.equal(M415_HONESTY.acquisitionGate, "LOCKED_0_OF_5");
  assert.equal(M415_HONESTY.customerSavingsStatus, "UNMEASURED_UNTIL_CUSTOMER_RUN");
  assert.equal(M415_HONESTY.physicalBoardStatus, "needs real board");
  results.VG415_8 = "PASS";
  console.log("VG415_8 PASS: honesty block intact (CPU_LIVE sole live, GPU/TPU NOT_AVAILABLE, LOCKED_0_OF_5, savings unmeasured)");

  // VG415_9: scans and scope.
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
    assert.ok(existsSync(path.join(ROOT, rel)), "VG415_9: file present " + rel);
    assert.equal(protectedPattern.test(rel), false);
    const text = readFileSync(path.join(ROOT, rel), "utf8");
    for (const pat of bannedPatterns) assert.equal(pat.re.test(text), false, "VG415_9: pattern " + pat.label + " in " + rel);
    const imports = [...text.matchAll(/from\s+"([^"]+)"/g)].map((x) => x[1]);
    for (const imp of imports) assert.equal(/virtual-gpu-trajectory\/m41[3-7]-/.test(imp) && !imp.includes("m415-virtual-kv-cache-pressure-sim"), false, "VG415_9: imports sibling " + imp);
  }
  const regressionMode = process.env.AETHEL_MILESTONE_REGRESSION === "1";
  const changed = new Set<string>([
    ...lines(git("diff --name-only origin/main")).filter((p) => p !== "tsconfig.tsbuildinfo" && !p.startsWith("reports/")),
    ...lines(git("ls-files --others --exclude-standard")).filter((p) => !p.startsWith(".next/") && !p.startsWith("next-env") && p !== "tsconfig.tsbuildinfo" && !p.startsWith("reports/")),
  ]);
  for (const p of changed) {
    assert.equal(FROZEN_PREFIXES.some((f) => p === f || p.startsWith(f)), false, "VG415_9: frozen path changed " + p);
    assert.equal(protectedPattern.test(p), false, "VG415_9: protected path " + p);
    if (!regressionMode) assert.ok(FILES.includes(p), "VG415_9: unexpected changed file " + p);
  }
  for (const s of [ACV_27_SCRIPT, ACV_28_SCRIPT]) assert.equal(git("diff --name-only origin/main -- " + s).trim(), "", "VG415_9: sealed script untouched " + s);
  results.VG415_9 = "PASS";
  console.log("VG415_9 PASS: banned-term and escape-type scan clean; no sibling imports; no protected or frozen path; scope " + (regressionMode ? "regression mode" : "exactly the 2 new M415 files") + "; changed: " + ([...changed].sort().join(", ") || "(none)"));

  // VG415_10: determinism.
  const d1 = m.m415VirtualKvCachePressureSimManifestSha256;
  assert.equal(d1, buildM415VirtualKvCachePressureSimManifest().m415VirtualKvCachePressureSimManifestSha256);
  const body: Record<string, unknown> = {};
  for (const k of Object.keys(m)) if (k !== "m415VirtualKvCachePressureSimManifestSha256" && k !== "excludedWallClockTelemetry") body[k] = (m as unknown as Record<string, unknown>)[k];
  assert.equal(d1, sha256Hex(canonicalJson(body)));
  assert.match(d1, HEX64);
  results.VG415_10 = "PASS";
  console.log("VG415_10 PASS: deterministic m415VirtualKvCachePressureSimManifestSha256=" + d1);

  const passed = Object.values(results).filter((v) => v === "PASS").length;
  console.log(JSON.stringify({ milestone: "M415", checks: results, passed: passed + "/10", m415VirtualKvCachePressureSimManifestSha256: d1 }));
  console.log("RESULT: VG415_1-VG415_10 " + passed + "/10 PASS");
  assert.equal(passed, 10);
}

try {
  main();
} catch (err: unknown) {
  console.error(err);
  process.exit(1);
}
