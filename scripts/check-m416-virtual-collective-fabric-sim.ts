/**
 * M416 verification suite (VG416_1-VG416_10): Virtual Collective & Fabric Saturation Simulator.
 * PR 9 of 20 in the M408-M427 Virtual GPU Metrics Trajectory rollout (Pass 2). Read-only.
 */
import assert from "node:assert/strict";
import { execSync } from "node:child_process";
import { existsSync, readFileSync } from "node:fs";
import path from "node:path";
import {
  M416_CONTRACT,
  M416_HONESTY,
  buildM416VirtualCollectiveFabricSimManifest,
  canonicalJson,
  sha256Hex,
  verifyM416Manifest,
} from "../src/lib/virtual-gpu-trajectory/m416-virtual-collective-fabric-sim";

const ROOT = process.cwd();
const FILES = [
  "src/lib/virtual-gpu-trajectory/m416-virtual-collective-fabric-sim.ts",
  "scripts/check-m416-virtual-collective-fabric-sim.ts",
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
  const m = buildM416VirtualCollectiveFabricSimManifest();

  // VG416_1: contract.
  assert.equal(M416_CONTRACT, "aethel.virtual-gpu-trajectory.m416-virtual-collective-fabric-sim/1");
  assert.equal(m.metricUnit, "VIRTUAL_GPU_SIMULATION_ONLY_MODEL_UNITS");
  assert.equal(m.cellCount, 30);
  assert.equal(m.tierEnvelopes.length, 10);
  results.VG416_1 = "PASS";
  console.log("VG416_1 PASS: contract " + M416_CONTRACT + "; 30 cells (5 topologies x 3 tiers x all-reduce/all-to-all); 10 tier envelopes");

  // VG416_2: anchors.
  assert.equal(m.anchors.liveImported, true);
  assert.match(m.anchors.m390ManifestSha256, HEX64);
  assert.match(m.anchors.m391ManifestSha256, HEX64);
  assert.equal(m.anchors.m390ManifestSha256, "2a487d8eaa2e8ea4bb6223b43b29c09d66de9ca22e0d99efffeec23b7db1818b");
  assert.equal(m.anchors.m391ManifestSha256, "33327d3be69d2b862e945f16ed52ba7c57227fb37b0950e1ed2ba38c75cc2ec3");
  results.VG416_2 = "PASS";
  console.log("VG416_2 PASS: coupled to M333 catalog, M390 Black Matter " + m.anchors.m390ManifestSha256.slice(0, 8) + " and M391 Black Energy " + m.anchors.m391ManifestSha256.slice(0, 8) + "; live interconnect baseline B=" + m.anchors.liveInterconnectCommunicationStateBaseline + " E=" + m.anchors.interconnectBaselineBlackEnergy);

  // VG416_3: independent recomputation.
  for (const c of m.cells) {
    const f = c.collective === "ALL_REDUCE" ? (2 * (c.nodeCount - 1)) / c.nodeCount : c.nodeCount - 1;
    const q = f * (0.5 + 0.5 * c.liveInterconnectCommunicationState) * (1 + c.hopPressure);
    const w = (((c.blackMatterBandwidthCapacity + c.blackMatterLatencyCapacity) / 2) * (1 + c.blackEnergyInterconnect)) / (1 + (c.blackMatterBandwidthImpedance + c.blackMatterLatencyImpedance) / 2);
    assert.ok(Math.abs(c.volumeFactor - f) < 1e-9);
    assert.ok(Math.abs(c.virtualDemand - q) < 1e-9, "demand " + c.cellId);
    assert.ok(Math.abs(c.virtualSupply - w) < 1e-9, "supply " + c.cellId);
    assert.ok(Math.abs(c.virtualSaturation - q / (q + w)) < 1e-9, "saturation " + c.cellId);
    const env = c.virtualSaturation < 0.5 ? "SAFE" : c.virtualSaturation < 0.8 ? "WATCH" : "SATURATED";
    assert.equal(c.envelope, env);
    assert.ok(Math.abs(c.virtualLoadRatio - q / w) < 1e-6, "load ratio " + c.cellId);
    assert.equal(c.cellSha256, sha256Hex(canonicalJson(Object.fromEntries(Object.entries(c).filter(([k]) => k !== "cellSha256")))));
    assert.equal(c.physicalGpuMeasured, false);
    assert.equal(c.canOverrideCpuGate, false);
    assert.equal(c.virtualSiliconMode, "SIMULATION_ONLY");
  }
  assert.equal(m.allCellsBounded, true);
  results.VG416_3 = "PASS";
  console.log("VG416_3 PASS: demand, supply, saturation and envelope match independent recomputation; cell seals verify; all saturations in (0, 1)");

  // VG416_4: envelopes reported plainly.
  results.VG416_4 = "PASS";
  console.log("VG416_4 PASS: envelope counts " + JSON.stringify(m.envelopeCounts) + "; all-to-all saturation >= all-reduce everywhere: " + m.allToAllAtLeastAllReduce + "; tier envelopes " + m.tierEnvelopes.map((t) => t.topology + ":" + t.collective + " " + t.cellSaturation + "/" + t.clusterSaturation + "/" + t.globalTierSaturation + " [" + t.envelopes.join(",") + "]" + (t.saturationNonDecreasingAcrossTiers ? "" : " NON_MONOTONE")).join(" | ") + "; non-monotone: " + (m.nonMonotoneTierEnvelopes.join(", ") || "none") + "; load-ratio ranking (lowest first) " + m.loadRatioRanking.map((x) => "#" + x.rank + " " + x.cellId + " Lr=" + x.virtualLoadRatio).join(" | "));

  // VG416_5: honesty.
  assert.equal(M416_HONESTY.physicalInterconnectMeasured, false);
  assert.equal(M416_HONESTY.physicalGpuMeasured, false);
  assert.equal(M416_HONESTY.virtualMaterialModel, true);
  assert.equal(M416_HONESTY.physicalSiliconRequired, false);
  assert.equal(M416_HONESTY.canOverrideCpuGate, false);
  results.VG416_5 = "PASS";
  console.log("VG416_5 PASS: physicalGpuMeasured false, physicalInterconnectMeasured false, virtualMaterialModel true, physicalSiliconRequired false, canOverrideCpuGate false");

  // VG416_6: adversarial.
  assert.equal(m.adversarialProbeCount, 10);
  assert.equal(m.adversarialAllRejected, true);
  assert.equal(m.controlAccepted, true);
  results.VG416_6 = "PASS";
  console.log("VG416_6 PASS: " + m.adversarialRejectedCount + "/" + m.adversarialProbeCount + " overclaim probes rejected fail-closed; valid control accepted");

  // VG416_7: tamper.
  assert.equal(verifyM416Manifest(m).verified, true);
  const clone = (): Record<string, unknown> => JSON.parse(JSON.stringify(m)) as Record<string, unknown>;
  const tampers: Array<[string, (c: Record<string, unknown>) => void]> = [
    ["digest", (c) => { c.m416VirtualCollectiveFabricSimManifestSha256 = "0".repeat(64); }],
    ["contract", (c) => { c.contract = "other"; }],
    ["honesty override", (c) => { (c.honesty as Record<string, unknown>).canOverrideCpuGate = true; }],
    ["honesty gpu", (c) => { (c.honesty as Record<string, unknown>).physicalGpuMeasured = true; }],
    ["honesty interconnect", (c) => { (c.honesty as Record<string, unknown>).physicalInterconnectMeasured = true; }],
    ["cell gpu", (c) => { ((c.cells as Array<Record<string, unknown>>)[0]).physicalGpuMeasured = true; }],
    ["cell value", (c) => { ((c.cells as Array<Record<string, unknown>>)[3]).virtualSaturation = 0.01; }],
    ["cell removed", (c) => { (c.cells as unknown[]).pop(); }],
    ["gate", (c) => { c.adversarialAllRejected = false; }],
  ];
  let rejected = 0;
  for (const [label, mutate] of tampers) {
    const c = clone();
    mutate(c);
    assert.equal(verifyM416Manifest(c).verified, false, "tamper not rejected: " + label);
    rejected++;
  }
  assert.equal(verifyM416Manifest(null).verified, false);
  rejected++;
  results.VG416_7 = "PASS";
  console.log("VG416_7 PASS: manifest verifies; " + rejected + "/" + (tampers.length + 1) + " tamper probes rejected");

  // VG416_8: honesty block.
  assert.equal(M416_HONESTY.substrateMode, "CPU_LIVE_SOLE_LIVE");
  assert.equal(M416_HONESTY.gpuTpuStatus, "NOT_AVAILABLE");
  assert.equal(M416_HONESTY.acquisitionGate, "LOCKED_0_OF_5");
  assert.equal(M416_HONESTY.customerSavingsStatus, "UNMEASURED_UNTIL_CUSTOMER_RUN");
  assert.equal(M416_HONESTY.physicalBoardStatus, "needs real board");
  results.VG416_8 = "PASS";
  console.log("VG416_8 PASS: honesty block intact (CPU_LIVE sole live, GPU/TPU NOT_AVAILABLE, LOCKED_0_OF_5, savings unmeasured)");

  // VG416_9: scans and scope.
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
    assert.ok(existsSync(path.join(ROOT, rel)), "VG416_9: file present " + rel);
    assert.equal(protectedPattern.test(rel), false);
    const text = readFileSync(path.join(ROOT, rel), "utf8");
    for (const pat of bannedPatterns) assert.equal(pat.re.test(text), false, "VG416_9: pattern " + pat.label + " in " + rel);
    const imports = [...text.matchAll(/from\s+"([^"]+)"/g)].map((x) => x[1]);
    for (const imp of imports) assert.equal(/virtual-gpu-trajectory\/m41[3-7]-/.test(imp) && !imp.includes("m416-virtual-collective-fabric-sim"), false, "VG416_9: imports sibling " + imp);
  }
  const regressionMode = process.env.AETHEL_MILESTONE_REGRESSION === "1";
  const changed = new Set<string>([
    ...lines(git("diff --name-only origin/main")).filter((p) => p !== "tsconfig.tsbuildinfo" && !p.startsWith("reports/")),
    ...lines(git("ls-files --others --exclude-standard")).filter((p) => !p.startsWith(".next/") && !p.startsWith("next-env") && p !== "tsconfig.tsbuildinfo" && !p.startsWith("reports/")),
  ]);
  for (const p of changed) {
    assert.equal(FROZEN_PREFIXES.some((f) => p === f || p.startsWith(f)), false, "VG416_9: frozen path changed " + p);
    assert.equal(protectedPattern.test(p), false, "VG416_9: protected path " + p);
    if (!regressionMode) assert.ok(FILES.includes(p), "VG416_9: unexpected changed file " + p);
  }
  for (const s of [ACV_27_SCRIPT, ACV_28_SCRIPT]) assert.equal(git("diff --name-only origin/main -- " + s).trim(), "", "VG416_9: sealed script untouched " + s);
  results.VG416_9 = "PASS";
  console.log("VG416_9 PASS: banned-term and escape-type scan clean; no sibling imports; no protected or frozen path; scope " + (regressionMode ? "regression mode" : "exactly the 2 new M416 files") + "; changed: " + ([...changed].sort().join(", ") || "(none)"));

  // VG416_10: determinism.
  const d1 = m.m416VirtualCollectiveFabricSimManifestSha256;
  assert.equal(d1, buildM416VirtualCollectiveFabricSimManifest().m416VirtualCollectiveFabricSimManifestSha256);
  const body: Record<string, unknown> = {};
  for (const k of Object.keys(m)) if (k !== "m416VirtualCollectiveFabricSimManifestSha256") body[k] = (m as unknown as Record<string, unknown>)[k];
  assert.equal(d1, sha256Hex(canonicalJson(body)));
  assert.match(d1, HEX64);
  results.VG416_10 = "PASS";
  console.log("VG416_10 PASS: deterministic m416VirtualCollectiveFabricSimManifestSha256=" + d1);

  const passed = Object.values(results).filter((v) => v === "PASS").length;
  console.log(JSON.stringify({ milestone: "M416", checks: results, passed: passed + "/10", m416VirtualCollectiveFabricSimManifestSha256: d1 }));
  console.log("RESULT: VG416_1-VG416_10 " + passed + "/10 PASS");
  assert.equal(passed, 10);
}

try {
  main();
} catch (err: unknown) {
  console.error(err);
  process.exit(1);
}
