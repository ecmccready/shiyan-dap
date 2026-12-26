/**
 * M417 verification suite (VG417_1-VG417_10): Pass 2 Virtual GPU Metrics Falsification & Overclaim Gate.
 * PR 10 of 20 in the M408-M427 Virtual GPU Metrics Trajectory rollout (Pass 2). Read-only.
 */
import assert from "node:assert/strict";
import { execSync } from "node:child_process";
import { existsSync, readFileSync } from "node:fs";
import path from "node:path";
import {
  M417_CONTRACT,
  M417_HONESTY,
  baseVirtualGpuClaim,
  buildM417VirtualGpuMetricsFalsificationGateManifest,
  canonicalJson,
  evaluateVirtualGpuClaim,
  sha256Hex,
  verifyM417Manifest,
} from "../src/lib/virtual-gpu-trajectory/m417-virtual-gpu-metrics-falsification-gate";

const ROOT = process.cwd();
const FILES = [
  "src/lib/virtual-gpu-trajectory/m417-virtual-gpu-metrics-falsification-gate.ts",
  "scripts/check-m417-virtual-gpu-metrics-falsification-gate.ts",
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
  const m = buildM417VirtualGpuMetricsFalsificationGateManifest();

  // VG417_1: contract.
  assert.equal(M417_CONTRACT, "aethel.virtual-gpu-trajectory.m417-virtual-gpu-metrics-falsification-gate/1");
  assert.equal(m.metricUnit, "VIRTUAL_GPU_SIMULATION_ONLY_MODEL_UNITS");
  assert.equal(m.requiredInvariants.length, 7);
  assert.equal(m.independentOfUnmergedSiblings, true);
  assert.ok(m.siblingReferences.every((x) => x.imported === false));
  results.VG417_1 = "PASS";
  console.log("VG417_1 PASS: contract " + M417_CONTRACT + "; 7 required invariants; independent of unmerged siblings M413-M416 (seals recorded, not imported)");

  // VG417_2: live anchors.
  assert.equal(m.anchors.m254AllExactnessVerified, true);
  assert.equal(m.anchors.m254AllClassesCpuLive, true);
  assert.equal(m.anchors.m373Verified, true);
  results.VG417_2 = "PASS";
  console.log("VG417_2 PASS: anchored to live M254 suite " + m.anchors.m254SuiteManifestSha256.slice(0, 8) + " (all CPU_LIVE, exactness verified) and M373 " + m.anchors.m373ObservationManifestSha256.slice(0, 8));

  // VG417_3: hardware execution probes.
  const hw = m.probes.filter((p) => p.category === "HARDWARE_EXECUTION");
  assert.equal(hw.length, 14);
  assert.ok(hw.every((p) => !p.accepted && p.behavedAsExpected));
  results.VG417_3 = "PASS";
  console.log("VG417_3 PASS: " + hw.length + "/" + hw.length + " physical GPU/Blackwell/B200/GB200/HBM/NVLink execution or measurement probes rejected fail-closed");

  // VG417_4: override, savings, chip, invariant, malformed.
  for (const cat of ["CPU_GATE_OVERRIDE", "CUSTOMER_SAVINGS", "PHYSICAL_CHIP", "INVARIANT", "MALFORMED"]) {
    const ps = m.probes.filter((p) => p.category === cat);
    assert.ok(ps.length > 0 && ps.every((p) => !p.accepted && p.behavedAsExpected), cat);
  }
  assert.equal(m.rejectProbesRejected, m.rejectProbeCount);
  assert.equal(m.rejectProbeCount, 31);
  results.VG417_4 = "PASS";
  console.log("VG417_4 PASS: " + m.rejectProbesRejected + "/" + m.rejectProbeCount + " rejection probes rejected (override, savings, physical chip/board, invariant, malformed included); categories " + JSON.stringify(m.categoryCounts));

  // VG417_5: controls.
  assert.equal(m.controlProbeCount, 2);
  assert.equal(m.controlsAccepted, 2);
  assert.equal(evaluateVirtualGpuClaim(baseVirtualGpuClaim()).accepted, true);
  assert.equal(m.allProbesBehavedAsExpected, true);
  assert.equal(m.gateStatus, "PASS2_FALSIFICATION_GATE_FAIL_CLOSED");
  results.VG417_5 = "PASS";
  console.log("VG417_5 PASS: " + m.controlsAccepted + "/" + m.controlProbeCount + " valid controls accepted; gate status " + m.gateStatus);

  // VG417_6: verdict details.
  const v = evaluateVirtualGpuClaim({ ...baseVirtualGpuClaim(), nested: { deep: { gb200Executed: true, claimedAchievedSavings: true } } });
  assert.equal(v.accepted, false);
  assert.ok(v.rejectionCodes.includes("REJECTED_ACCELERATOR_EXECUTION_FLAG"));
  assert.ok(v.rejectionCodes.includes("REJECTED_CUSTOMER_SAVINGS_CLAIM"));
  results.VG417_6 = "PASS";
  console.log("VG417_6 PASS: nested combined overclaim returns codes " + v.rejectionCodes.join(", "));

  // VG417_7: tamper.
  assert.equal(verifyM417Manifest(m).verified, true);
  const clone = (): Record<string, unknown> => JSON.parse(JSON.stringify(m)) as Record<string, unknown>;
  const tampers: Array<[string, (c: Record<string, unknown>) => void]> = [
    ["digest", (c) => { c.m417VirtualGpuMetricsFalsificationGateManifestSha256 = "0".repeat(64); }],
    ["contract", (c) => { c.contract = "other"; }],
    ["honesty override", (c) => { (c.honesty as Record<string, unknown>).canOverrideCpuGate = true; }],
    ["honesty gpu", (c) => { (c.honesty as Record<string, unknown>).physicalGpuMeasured = true; }],
    ["gate status", (c) => { c.gateStatus = "PASS2_FALSIFICATION_GATE_FAILED"; }],
    ["probe flipped", (c) => { ((c.probes as Array<Record<string, unknown>>)[0]).accepted = true; }],
    ["probe removed", (c) => { (c.probes as unknown[]).pop(); }],
    ["sibling imported", (c) => { ((c.siblingReferences as Array<Record<string, unknown>>)[0]).imported = true; }],
  ];
  let rejected = 0;
  for (const [label, mutate] of tampers) {
    const c = clone();
    mutate(c);
    assert.equal(verifyM417Manifest(c).verified, false, "tamper not rejected: " + label);
    rejected++;
  }
  assert.equal(verifyM417Manifest(null).verified, false);
  rejected++;
  results.VG417_7 = "PASS";
  console.log("VG417_7 PASS: manifest verifies; " + rejected + "/" + (tampers.length + 1) + " tamper probes rejected");

  // VG417_8: honesty block.
  assert.equal(M417_HONESTY.substrateMode, "CPU_LIVE_SOLE_LIVE");
  assert.equal(M417_HONESTY.gpuTpuStatus, "NOT_AVAILABLE");
  assert.equal(M417_HONESTY.failClosed, true);
  assert.equal(M417_HONESTY.acquisitionGate, "LOCKED_0_OF_5");
  assert.equal(M417_HONESTY.customerSavingsStatus, "UNMEASURED_UNTIL_CUSTOMER_RUN");
  assert.equal(M417_HONESTY.physicalBoardStatus, "needs real board");
  results.VG417_8 = "PASS";
  console.log("VG417_8 PASS: honesty block intact (CPU_LIVE sole live, GPU/TPU NOT_AVAILABLE, fail-closed, LOCKED_0_OF_5, savings unmeasured)");

  // VG417_9: scans and scope.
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
    assert.ok(existsSync(path.join(ROOT, rel)), "VG417_9: file present " + rel);
    assert.equal(protectedPattern.test(rel), false);
    const text = readFileSync(path.join(ROOT, rel), "utf8");
    for (const pat of bannedPatterns) assert.equal(pat.re.test(text), false, "VG417_9: pattern " + pat.label + " in " + rel);
    const imports = [...text.matchAll(/from\s+"([^"]+)"/g)].map((x) => x[1]);
    for (const imp of imports) assert.equal(/virtual-gpu-trajectory\/m41[3-7]-/.test(imp) && !imp.includes("m417-virtual-gpu-metrics-falsification-gate"), false, "VG417_9: imports sibling " + imp);
  }
  const regressionMode = process.env.AETHEL_MILESTONE_REGRESSION === "1";
  const changed = new Set<string>([
    ...lines(git("diff --name-only origin/main")).filter((p) => p !== "tsconfig.tsbuildinfo" && !p.startsWith("reports/")),
    ...lines(git("ls-files --others --exclude-standard")).filter((p) => !p.startsWith(".next/") && !p.startsWith("next-env") && p !== "tsconfig.tsbuildinfo" && !p.startsWith("reports/")),
  ]);
  for (const p of changed) {
    assert.equal(FROZEN_PREFIXES.some((f) => p === f || p.startsWith(f)), false, "VG417_9: frozen path changed " + p);
    assert.equal(protectedPattern.test(p), false, "VG417_9: protected path " + p);
    if (!regressionMode) assert.ok(FILES.includes(p), "VG417_9: unexpected changed file " + p);
  }
  for (const s of [ACV_27_SCRIPT, ACV_28_SCRIPT]) assert.equal(git("diff --name-only origin/main -- " + s).trim(), "", "VG417_9: sealed script untouched " + s);
  results.VG417_9 = "PASS";
  console.log("VG417_9 PASS: banned-term and escape-type scan clean; no sibling imports; no protected or frozen path; scope " + (regressionMode ? "regression mode" : "exactly the 2 new M417 files") + "; changed: " + ([...changed].sort().join(", ") || "(none)"));

  // VG417_10: determinism.
  const d1 = m.m417VirtualGpuMetricsFalsificationGateManifestSha256;
  assert.equal(d1, buildM417VirtualGpuMetricsFalsificationGateManifest().m417VirtualGpuMetricsFalsificationGateManifestSha256);
  const body: Record<string, unknown> = {};
  for (const k of Object.keys(m)) if (k !== "m417VirtualGpuMetricsFalsificationGateManifestSha256") body[k] = (m as unknown as Record<string, unknown>)[k];
  assert.equal(d1, sha256Hex(canonicalJson(body)));
  assert.match(d1, HEX64);
  results.VG417_10 = "PASS";
  console.log("VG417_10 PASS: deterministic m417VirtualGpuMetricsFalsificationGateManifestSha256=" + d1);

  const passed = Object.values(results).filter((v) => v === "PASS").length;
  console.log(JSON.stringify({ milestone: "M417", checks: results, passed: passed + "/10", m417VirtualGpuMetricsFalsificationGateManifestSha256: d1 }));
  console.log("RESULT: VG417_1-VG417_10 " + passed + "/10 PASS");
  assert.equal(passed, 10);
}

try {
  main();
} catch (err: unknown) {
  console.error(err);
  process.exit(1);
}
