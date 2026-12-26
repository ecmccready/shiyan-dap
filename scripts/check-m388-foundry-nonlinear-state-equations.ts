/**
 * M388 verification suite (NF388_1-NF388_10): Foundry-Coupled Nonlinear State Equations.
 * PR 1 of 20 in the M388-M407 Multiscale Nonlinear Foundry Dynamics & Virtual Material Engine rollout. Read-only.
 */
import assert from "node:assert/strict";
import { execSync } from "node:child_process";
import { existsSync, readFileSync } from "node:fs";
import path from "node:path";
import {
  M388_CONTRACT,
  M388_HONESTY,
  buildFoundryGainTable,
  buildM388FoundryNonlinearStateEquationsManifest,
  canonicalJson,
  foundryCoupling,
  sha256Hex,
  validateFoundryRequest,
  verifyM388Manifest,
} from "../src/lib/nonlinear-foundry/m388-foundry-nonlinear-state-equations";

const ROOT = process.cwd();
const FILES = [
  "src/lib/nonlinear-foundry/m388-foundry-nonlinear-state-equations.ts",
  "scripts/check-m388-foundry-nonlinear-state-equations.ts",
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
  const m = buildM388FoundryNonlinearStateEquationsManifest();

  // NF388_1: contract, upstream live imports.
  assert.equal(M388_CONTRACT, "aethel.nonlinear-foundry.m388-foundry-nonlinear-state-equations/1");
  assert.equal(m.dynamicsEquation, "dX/dt = F(X, U) + K_foundry(X)");
  assert.equal(m.upstreamDynamicsEquation, "dX/dt = F(X, U) + K(X)");
  assert.deepEqual(m.upstream.map((u) => u.milestone), ["M333", "M368", "M369", "M370"]);
  for (const u of m.upstream) {
    assert.match(u.manifestSha256, HEX64);
    assert.equal(u.liveImported, true);
  }
  assert.deepEqual([...m.stateComponents], ["C", "M", "B", "L", "P"]);
  results.NF388_1 = "PASS";
  console.log("NF388_1 PASS: contract " + M388_CONTRACT + "; live-imported upstream " + m.upstream.map((u) => u.milestone + "=" + u.manifestSha256.slice(0, 8)).join(", "));

  // NF388_2: foundry gain table from the M333 catalog.
  const gains = buildFoundryGainTable();
  assert.equal(gains.length, 15);
  assert.equal(m.foundryCatalog.entryCount, 15);
  assert.equal(m.structure.allGainsAtLeastOne, true);
  assert.equal(m.structure.allGainsFinite, true);
  assert.equal(m.structure.distinctGainVectors, 15);
  for (const g of gains) assert.equal(g.canOverrideCpuGate, false);
  results.NF388_2 = "PASS";
  console.log("NF388_2 PASS: 15 foundry gains (5 topologies x 3 tiers) derived from M333 catalog metrics; all finite and >= 1; 15 distinct gain vectors; latency-gain tier-monotone topologies (observed): " + m.structure.topologiesWithTierMonotoneLatencyGain.join(", "));

  // NF388_3: coupling structure.
  assert.equal(m.structure.couplingZeroAtOrigin, true);
  assert.equal(m.structure.couplingVanishesOnUpperFaces, true);
  assert.equal(m.structure.quadraticHomogeneityHolds, true);
  assert.equal(m.structure.coefficientsMatchM369, true);
  const g0 = gains[0].gain;
  assert.deepEqual([...foundryCoupling([0, 0, 0, 0, 0], g0)], [0, 0, 0, 0, 0]);
  results.NF388_3 = "PASS";
  console.log("NF388_3 PASS: K_foundry(0) = 0, vanishes on upper faces x_i = 1, core quadratic homogeneity error " + m.structure.quadraticHomogeneityMaxError + ", coefficients match M369");

  // NF388_4: trajectories bounded and deterministic.
  assert.equal(m.comparisonCount, 45);
  assert.equal(m.allComparisonsBounded, true);
  assert.equal(m.allComparisonsDeterministic, true);
  results.NF388_4 = "PASS";
  console.log("NF388_4 PASS: 45/45 foundry RK4 trajectories (3 cases x 15 entries) finite, inside [0, 1]^5 without clamping, and byte-identical on repeat");

  // NF388_5: foundry coupling changes the dynamics vs unmodulated and vs linear baseline (reported, SIMULATION_ONLY).
  assert.ok(m.meanFoundryVsUnmodulatedFinalDistance > 0);
  assert.ok(m.meanNonlinearVsLinearFinalDistance > 0);
  results.NF388_5 = "PASS";
  console.log("NF388_5 PASS: mean final-state distance foundry-coupled vs unmodulated M370 = " + m.meanFoundryVsUnmodulatedFinalDistance + "; nonlinear vs linear baseline = " + m.meanNonlinearVsLinearFinalDistance + " (SIMULATION_ONLY model units, not a performance claim)");

  // NF388_6: adversarial rejection.
  const bad = m.adversarialProbes.filter((p) => p.probeId !== "ADV388_0");
  assert.equal(bad.length, 11);
  for (const p of bad) assert.equal(p.rejectedFailClosed, true, p.probeId);
  assert.equal(validateFoundryRequest({ X0: [0.1, 0.1, 0.1, 0.1, 0.1], U: [0.5, 0.5, 0.5, 0.5, 0.5], topology: "dragonfly", scaleTier: "GLOBAL" }).ok, true);
  results.NF388_6 = "PASS";
  console.log("NF388_6 PASS: " + bad.length + "/" + bad.length + " invalid requests rejected fail-closed; valid request accepted");

  // NF388_7: manifest seal and tamper rejection.
  assert.equal(verifyM388Manifest(m).verified, true);
  const clone = (): Record<string, unknown> => JSON.parse(JSON.stringify(m)) as Record<string, unknown>;
  const reseal = (o: Record<string, unknown>): void => {
    const b: Record<string, unknown> = {};
    for (const k of Object.keys(o)) if (k !== "m388FoundryNonlinearStateEquationsManifestSha256") b[k] = o[k];
    o.m388FoundryNonlinearStateEquationsManifestSha256 = sha256Hex(canonicalJson(b));
  };
  const t1 = clone();
  t1.m388FoundryNonlinearStateEquationsManifestSha256 = "0".repeat(64);
  assert.equal(verifyM388Manifest(t1).verified, false);
  const t2 = clone();
  (t2.honesty as Record<string, unknown>).canOverrideCpuGate = true;
  reseal(t2);
  assert.ok(verifyM388Manifest(t2).rejectionCodes.includes("REJECTED_HONESTY_INVARIANT_VIOLATION"));
  const t3 = clone();
  (t3.honesty as Record<string, unknown>).physicalSiliconRequired = true;
  reseal(t3);
  assert.equal(verifyM388Manifest(t3).verified, false);
  const t4 = clone();
  t4.comparisonCount = 44;
  assert.equal(verifyM388Manifest(t4).verified, false);
  const t5 = clone();
  t5.contract = "other";
  reseal(t5);
  assert.equal(verifyM388Manifest(t5).verified, false);
  assert.equal(verifyM388Manifest(null).verified, false);
  results.NF388_7 = "PASS";
  console.log("NF388_7 PASS: genuine manifest verified; 6/6 tamper probes rejected (mutated digest, re-sealed canOverrideCpuGate flip, re-sealed physicalSiliconRequired flip, body mutation, contract swap, non-object)");

  // NF388_8: honesty invariants.
  assert.equal(M388_HONESTY.substrateMode, "CPU_LIVE_SOLE_LIVE");
  assert.equal(M388_HONESTY.virtualSiliconMode, "SIMULATION_ONLY");
  assert.equal(M388_HONESTY.evidenceOnly, true);
  assert.equal(M388_HONESTY.canOverrideCpuGate, false);
  assert.equal(M388_HONESTY.physicalSiliconRequired, false);
  assert.equal(M388_HONESTY.acquisitionGate, "LOCKED_0_OF_5");
  assert.equal(M388_HONESTY.customerSavingsStatus, "UNMEASURED_UNTIL_CUSTOMER_RUN");
  assert.equal(M388_HONESTY.physicalBoardStatus, "needs real board");
  results.NF388_8 = "PASS";
  console.log("NF388_8 PASS: honesty invariants hold (CPU_LIVE sole live substrate, SIMULATION_ONLY, canOverrideCpuGate false, LOCKED_0_OF_5, physical board needs real board)");

  // NF388_9: banned terms, scope, frozen paths.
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
    assert.ok(existsSync(path.join(ROOT, rel)), "NF388_9: file present " + rel);
    const text = readFileSync(path.join(ROOT, rel), "utf8");
    for (const pat of bannedPatterns) assert.equal(pat.re.test(text), false, "NF388_9: pattern " + pat.label + " in " + rel);
    assert.equal(protectedPattern.test(rel), false, "NF388_9: protected path " + rel);
  }
  const regressionMode = process.env.AETHEL_MILESTONE_REGRESSION === "1";
  const changed = new Set<string>([
    ...lines(git("diff --name-only origin/main")).filter((p) => p !== "tsconfig.tsbuildinfo" && !p.startsWith("reports/")),
    ...lines(git("ls-files --others --exclude-standard")).filter((p) => !p.startsWith(".next/") && !p.startsWith("next-env") && p !== "tsconfig.tsbuildinfo" && !p.startsWith("reports/")),
  ]);
  for (const p of changed) {
    if (regressionMode && !FILES.includes(p)) continue;
    for (const frozen of FROZEN_PREFIXES) assert.equal(p === frozen || p.startsWith(frozen), false, "NF388_9: protected path " + p);
  }
  if (!regressionMode) assert.deepEqual([...changed].sort(), [...FILES].sort(), "NF388_9: single-PR diff allowlist");
  for (const s of [ACV_27_SCRIPT, ACV_28_SCRIPT]) {
    assert.equal(git("diff --name-only origin/main -- " + s).trim(), "", "NF388_9: sealed script untouched " + s);
  }
  results.NF388_9 = "PASS";
  console.log("NF388_9 PASS: banned-term and escape-type scan clean; protected paths untouched; scope " + (regressionMode ? "regression mode" : "exactly the 2 new M388 files") + "; changed: " + ([...changed].sort().join(", ") || "(none)"));

  // NF388_10: digest determinism.
  const second = buildM388FoundryNonlinearStateEquationsManifest();
  const d1 = m.m388FoundryNonlinearStateEquationsManifestSha256;
  assert.equal(d1, second.m388FoundryNonlinearStateEquationsManifestSha256);
  const body: Record<string, unknown> = {};
  for (const k of Object.keys(m)) if (k !== "m388FoundryNonlinearStateEquationsManifestSha256") body[k] = (m as unknown as Record<string, unknown>)[k];
  assert.equal(d1, sha256Hex(canonicalJson(body)));
  assert.match(d1, HEX64);
  results.NF388_10 = "PASS";
  console.log("NF388_10 PASS: deterministic m388FoundryNonlinearStateEquationsManifestSha256=" + d1);

  const passed = Object.values(results).filter((v) => v === "PASS").length;
  console.log(JSON.stringify({ milestone: "M388", checks: results, passed: passed + "/10", m388FoundryNonlinearStateEquationsManifestSha256: d1 }));
  console.log("RESULT: NF388_1-NF388_10 " + passed + "/10 PASS");
  assert.equal(passed, 10);
}

try {
  main();
} catch (err: unknown) {
  console.error(err);
  process.exit(1);
}
