/**
 * M389 verification suite (NF389_1-NF389_10): Coupled CELL -> CLUSTER -> GLOBAL Multiscale Foundry Simulator.
 * PR 2 of 20 in the M388-M407 Multiscale Nonlinear Foundry Dynamics & Virtual Material Engine rollout. Read-only.
 */
import assert from "node:assert/strict";
import { execSync } from "node:child_process";
import { existsSync, readFileSync } from "node:fs";
import path from "node:path";
import {
  M389_CONTRACT,
  M389_HONESTY,
  buildM389CellClusterGlobalCouplingManifest,
  canonicalJson,
  sha256Hex,
  validateMultiscaleRequest,
  verifyM389Manifest,
} from "../src/lib/nonlinear-foundry/m389-cell-cluster-global-coupling";

const ROOT = process.cwd();
const FILES = [
  "src/lib/nonlinear-foundry/m389-cell-cluster-global-coupling.ts",
  "scripts/check-m389-cell-cluster-global-coupling.ts",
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
  const m = buildM389CellClusterGlobalCouplingManifest();

  // NF389_1: contract and upstream.
  assert.equal(M389_CONTRACT, "aethel.nonlinear-foundry.m389-cell-cluster-global-coupling/1");
  assert.deepEqual([...m.tiers], ["CELL", "CLUSTER", "GLOBAL"]);
  assert.deepEqual([...m.components], ["C", "M", "B", "L", "P"]);
  assert.deepEqual(m.upstream.map((u) => u.milestone), ["M333", "M369", "M370"]);
  for (const u of m.upstream) assert.match(u.manifestSha256, HEX64);
  results.NF389_1 = "PASS";
  console.log("NF389_1 PASS: contract " + M389_CONTRACT + "; tiers CELL, CLUSTER, GLOBAL; live-imported " + m.upstream.map((u) => u.milestone + "=" + u.manifestSha256.slice(0, 8)).join(", "));

  // NF389_2: bidirectional flux tensor.
  assert.equal(m.invariance.channelCount, 8);
  assert.equal(m.invariance.upwardChannelCount, 4);
  assert.equal(m.invariance.downwardChannelCount, 4);
  assert.equal(m.invariance.allKappaPositive, true);
  assert.equal(m.tierHopPressures.length, 3);
  results.NF389_2 = "PASS";
  console.log("NF389_2 PASS: 8 inter-scale flux channels (4 upward, 4 downward), all kappa positive; tier hop pressures " + m.tierHopPressures.map((h) => h.tier + "=" + h.hopPressure).join(", "));

  // NF389_3: invariance.
  assert.equal(m.invariance.zeroFluxAtZeroState, true);
  assert.equal(m.invariance.inflowVanishesAtReceiverUpperFace, true);
  assert.equal(m.invariance.outflowVanishesAtDonorZero, true);
  results.NF389_3 = "PASS";
  console.log("NF389_3 PASS: flux zero at zero state, inflow vanishes at receiver face x = 1, outflow vanishes at donor x = 0");

  // NF389_4: boundedness and determinism.
  assert.equal(m.scenarioCount, 3);
  assert.equal(m.allScenariosBounded, true);
  assert.equal(m.allScenariosDeterministic, true);
  results.NF389_4 = "PASS";
  console.log("NF389_4 PASS: 3/3 multiscale scenarios finite, inside [0, 1] per component without clamping, byte-identical on repeat");

  // NF389_5: flux conservation.
  assert.equal(m.fluxConservationHolds, true);
  for (const s of m.scenarios) {
    assert.ok(s.fluxConservationMaxResidual <= 1e-9, s.scenarioId);
    assert.ok(Math.abs(s.netFluxSumAcrossTiers) <= 1e-9, s.scenarioId);
    assert.ok(s.upwardFluxTotal > 0 && s.downwardFluxTotal > 0, s.scenarioId);
  }
  results.NF389_5 = "PASS";
  console.log("NF389_5 PASS: flux conservation holds in 3/3 scenarios (donor outflow = receiver inflow, net signed flux across tiers = 0); " + m.scenarios.map((s) => s.scenarioId + " up=" + s.upwardFluxTotal + " down=" + s.downwardFluxTotal).join("; "));

  // NF389_6: coupling changes tier states vs uncoupled tiers (reported, SIMULATION_ONLY).
  for (const s of m.scenarios) assert.ok(s.clusterShiftFromCoupling > 0 || s.globalShiftFromCoupling > 0, s.scenarioId);
  results.NF389_6 = "PASS";
  console.log("NF389_6 PASS: coupled vs uncoupled final-state shifts (model units): " + m.scenarios.map((s) => s.scenarioId + " cell=" + s.cellShiftFromCoupling + " cluster=" + s.clusterShiftFromCoupling + " global=" + s.globalShiftFromCoupling).join("; "));

  // NF389_7: adversarial + seal tamper.
  const bad = m.adversarialProbes.filter((p) => p.probeId !== "ADV389_0");
  assert.equal(bad.length, 9);
  for (const p of bad) assert.equal(p.rejectedFailClosed, true, p.probeId);
  const g = m.scenarios[2].coupledFinal;
  assert.equal(validateMultiscaleRequest({ initialState: g, controls: g }), true);
  assert.equal(verifyM389Manifest(m).verified, true);
  const clone = (): Record<string, unknown> => JSON.parse(JSON.stringify(m)) as Record<string, unknown>;
  const reseal = (o: Record<string, unknown>): void => {
    const b: Record<string, unknown> = {};
    for (const k of Object.keys(o)) if (k !== "m389CellClusterGlobalCouplingManifestSha256") b[k] = o[k];
    o.m389CellClusterGlobalCouplingManifestSha256 = sha256Hex(canonicalJson(b));
  };
  const t1 = clone();
  t1.m389CellClusterGlobalCouplingManifestSha256 = "0".repeat(64);
  assert.equal(verifyM389Manifest(t1).verified, false);
  const t2 = clone();
  (t2.honesty as Record<string, unknown>).canOverrideCpuGate = true;
  reseal(t2);
  assert.ok(verifyM389Manifest(t2).rejectionCodes.includes("REJECTED_HONESTY_INVARIANT_VIOLATION"));
  const t3 = clone();
  (t3.honesty as Record<string, unknown>).evidenceOnly = false;
  reseal(t3);
  assert.equal(verifyM389Manifest(t3).verified, false);
  const t4 = clone();
  t4.fluxConservationHolds = false;
  reseal(t4);
  assert.ok(verifyM389Manifest(t4).rejectionCodes.includes("REJECTED_GATE_NOT_PASSED"));
  const t5 = clone();
  t5.scenarioCount = 2;
  assert.equal(verifyM389Manifest(t5).verified, false);
  assert.equal(verifyM389Manifest([]).verified, false);
  results.NF389_7 = "PASS";
  console.log("NF389_7 PASS: " + bad.length + "/" + bad.length + " invalid requests rejected fail-closed; genuine manifest verified; 6/6 tamper probes rejected");

  // NF389_8: honesty.
  assert.equal(M389_HONESTY.substrateMode, "CPU_LIVE_SOLE_LIVE");
  assert.equal(M389_HONESTY.virtualSiliconMode, "SIMULATION_ONLY");
  assert.equal(M389_HONESTY.evidenceOnly, true);
  assert.equal(M389_HONESTY.canOverrideCpuGate, false);
  assert.equal(M389_HONESTY.globalTierStatus, "SIMULATION_ONLY");
  assert.equal(M389_HONESTY.acquisitionGate, "LOCKED_0_OF_5");
  assert.equal(M389_HONESTY.physicalBoardStatus, "needs real board");
  results.NF389_8 = "PASS";
  console.log("NF389_8 PASS: honesty invariants hold (CPU_LIVE sole live, SIMULATION_ONLY, evidenceOnly true, canOverrideCpuGate false, LOCKED_0_OF_5)");

  // NF389_9: banned terms, scope, frozen paths.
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
    assert.ok(existsSync(path.join(ROOT, rel)), "NF389_9: file present " + rel);
    assert.equal(protectedPattern.test(rel), false, "NF389_9: protected path " + rel);
    const text = readFileSync(path.join(ROOT, rel), "utf8");
    for (const pat of bannedPatterns) assert.equal(pat.re.test(text), false, "NF389_9: pattern " + pat.label + " in " + rel);
  }
  const regressionMode = process.env.AETHEL_MILESTONE_REGRESSION === "1";
  const changed = new Set<string>([
    ...lines(git("diff --name-only origin/main")).filter((p) => p !== "tsconfig.tsbuildinfo" && !p.startsWith("reports/")),
    ...lines(git("ls-files --others --exclude-standard")).filter((p) => !p.startsWith(".next/") && !p.startsWith("next-env") && p !== "tsconfig.tsbuildinfo" && !p.startsWith("reports/")),
  ]);
  for (const p of changed) {
    if (regressionMode && !FILES.includes(p)) continue;
    for (const frozen of FROZEN_PREFIXES) assert.equal(p === frozen || p.startsWith(frozen), false, "NF389_9: protected path " + p);
    assert.equal(protectedPattern.test(p), false, "NF389_9: protected path pattern " + p);
  }
  if (!regressionMode) assert.deepEqual([...changed].sort(), [...FILES].sort(), "NF389_9: single-PR diff allowlist");
  for (const s of [ACV_27_SCRIPT, ACV_28_SCRIPT]) assert.equal(git("diff --name-only origin/main -- " + s).trim(), "");
  results.NF389_9 = "PASS";
  console.log("NF389_9 PASS: banned-term and escape-type scan clean; no protected path; scope " + (regressionMode ? "regression mode" : "exactly the 2 new M389 files") + "; changed: " + ([...changed].sort().join(", ") || "(none)"));

  // NF389_10: digest determinism.
  const d1 = m.m389CellClusterGlobalCouplingManifestSha256;
  assert.equal(d1, buildM389CellClusterGlobalCouplingManifest().m389CellClusterGlobalCouplingManifestSha256);
  const body: Record<string, unknown> = {};
  for (const k of Object.keys(m)) if (k !== "m389CellClusterGlobalCouplingManifestSha256") body[k] = (m as unknown as Record<string, unknown>)[k];
  assert.equal(d1, sha256Hex(canonicalJson(body)));
  assert.match(d1, HEX64);
  results.NF389_10 = "PASS";
  console.log("NF389_10 PASS: deterministic m389CellClusterGlobalCouplingManifestSha256=" + d1);

  const passed = Object.values(results).filter((v) => v === "PASS").length;
  console.log(JSON.stringify({ milestone: "M389", checks: results, passed: passed + "/10", m389CellClusterGlobalCouplingManifestSha256: d1 }));
  console.log("RESULT: NF389_1-NF389_10 " + passed + "/10 PASS");
  assert.equal(passed, 10);
}

try {
  main();
} catch (err: unknown) {
  console.error(err);
  process.exit(1);
}
