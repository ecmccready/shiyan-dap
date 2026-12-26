/**
 * M432 verification suite (EL432_1-EL432_12): Pass 1 Equivalent-Linear Mathematical and Honesty Verification Gate.
 * PR 5 of 20 in the M428-M447 Equivalent-Linear & Tangent-Modulus Virtual Material Engine rollout. Read-only.
 */
import assert from "node:assert/strict";
import { execSync } from "node:child_process";
import { existsSync, readFileSync } from "node:fs";
import path from "node:path";
import {
  M432_CONTRACT,
  M432_HONESTY,
  M432_SIBLING_SEALS,
  baseGateClaim,
  buildM432Pass1EquivalentLinearGateManifest,
  canonicalJson,
  sha256Hex,
  validateEquivalentLinearClaim,
  verifyM432Manifest,
} from "../src/lib/equivalent-linear-material/m432-pass1-equivalent-linear-gate";

const ROOT = process.cwd();
const FILES = [
  "src/lib/equivalent-linear-material/m432-pass1-equivalent-linear-gate.ts",
  "scripts/check-m432-pass1-equivalent-linear-gate.ts",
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
  const m = buildM432Pass1EquivalentLinearGateManifest();
  assert.equal(M432_CONTRACT, "aethel.equivalent-linear-material.m432-pass1-equivalent-linear-gate/1");
  assert.equal(m.independentReimplementation, true);

  // EL432_1: knee continuity.
  assert.equal(m.kneeContinuity.length, 4);
  for (const k of m.kneeContinuity) {
    assert.equal(k.continuous, true, k.classId);
    assert.equal(k.allKnotsExact, true, k.classId);
    assert.equal(k.regimeCount, k.kneeAbscissae.length + 1);
  }
  assert.equal(m.kneeContinuity.reduce((a, k) => a + k.knotCount, 0), 44);
  results.EL432_1 = "PASS";
  console.log("EL432_1 PASS: knee continuity re-derived independently: " + m.kneeContinuity.map((k) => k.classId + " " + k.kneeAbscissae.length + " knees, max gap " + k.maxKneeContinuityGap).join("; "));

  // EL432_2: secant positivity.
  assert.equal(m.secantPositivity.allPositive, true);
  assert.equal(m.secantPositivity.blackMatterEvaluations, 60);
  assert.equal(m.secantPositivity.blackEnergyEvaluations, 8);
  results.EL432_2 = "PASS";
  console.log("EL432_2 PASS: secant positivity " + m.secantPositivity.blackMatterPositive + "/60 Black Matter (min " + m.secantPositivity.minBlackMatterSecant + "), " + m.secantPositivity.blackEnergyPositive + "/8 Black Energy (min " + m.secantPositivity.minBlackEnergySecant + "); max reconstruction error " + m.secantPositivity.maxReconstructionError);

  // EL432_3: tangent accuracy.
  assert.equal(m.tangentAccuracy.allAccurateInsideRadius, true);
  assert.equal(m.tangentAccuracy.records, 120);
  results.EL432_3 = "PASS";
  console.log("EL432_3 PASS: tangent modulus finite-difference agreement max error " + m.tangentAccuracy.maxFiniteDifferenceError + "; remainder within tolerance inside the linearization radius for " + m.tangentAccuracy.insideRadiusWithinTolerance + "/" + m.tangentAccuracy.records + " records; radius range [" + m.tangentAccuracy.minRadius + ", " + m.tangentAccuracy.maxRadius + "]");

  // EL432_4: blender envelope.
  assert.equal(m.blenderEnvelope.length, 4);
  for (const b of m.blenderEnvelope) assert.equal(b.withinEnvelope, true, b.classId);
  results.EL432_4 = "PASS";
  console.log("EL432_4 PASS: asymptotic blender within its asymptote envelope in 4/4 classes");

  // EL432_5: honesty.
  assert.equal(M432_HONESTY.virtualMaterialModel, true);
  assert.equal(M432_HONESTY.physicalSiliconRequired, false);
  assert.equal(M432_HONESTY.virtualSiliconMode, "SIMULATION_ONLY");
  assert.equal(M432_HONESTY.evidenceOnly, true);
  assert.equal(M432_HONESTY.canOverrideCpuGate, false);
  assert.equal(M432_HONESTY.noExternalCeilingAssumed, true);
  assert.equal(M432_HONESTY.physicalBoardStatus, "needs real board");
  results.EL432_5 = "PASS";
  console.log("EL432_5 PASS: honesty invariants hold (virtualMaterialModel true, physicalSiliconRequired false, SIMULATION_ONLY, evidenceOnly true, canOverrideCpuGate false, noExternalCeilingAssumed true)");

  // EL432_6: overclaims.
  const bad = m.overclaimProbes.filter((p) => p.probeId !== "ADV432_0");
  assert.equal(bad.length, 13);
  for (const p of bad) assert.equal(p.rejectedFailClosed, true, p.probeId);
  assert.equal(validateEquivalentLinearClaim(baseGateClaim()).ok, true);
  results.EL432_6 = "PASS";
  console.log("EL432_6 PASS: " + bad.length + "/" + bad.length + " physical-material / GPU / Blackwell / ceiling / override / unvalidated-promotion claims rejected fail-closed; valid claim accepted");

  // EL432_7: sibling seals recorded, not imported.
  assert.equal(M432_SIBLING_SEALS.length, 4);
  for (const x of M432_SIBLING_SEALS) {
    assert.equal(x.imported, false);
    assert.match(x.manifestSha256, HEX64);
  }
  results.EL432_7 = "PASS";
  console.log("EL432_7 PASS: sibling seals recorded, not imported: " + M432_SIBLING_SEALS.map((x) => x.milestone + " #" + x.pullRequest + " " + x.manifestSha256.slice(0, 8)).join(", "));

  // EL432_8: verdict.
  assert.equal(m.gatePassed, m.gateTotal);
  assert.equal(m.gateTotal, 7);
  assert.equal(m.verdict, "PASS1_EQUIVALENT_LINEAR_VERIFIED_ZERO_DRIFT");
  results.EL432_8 = "PASS";
  console.log("EL432_8 PASS: " + m.gatePassed + "/" + m.gateTotal + " gate checks PASS, verdict " + m.verdict);

  // EL432_9: tamper rejection.
  assert.equal(verifyM432Manifest(m).verified, true);
  const clone = (): Record<string, unknown> => JSON.parse(JSON.stringify(m)) as Record<string, unknown>;
  const reseal = (o: Record<string, unknown>): void => {
    const b: Record<string, unknown> = {};
    for (const k of Object.keys(o)) if (k !== "m432Pass1EquivalentLinearGateManifestSha256") b[k] = o[k];
    o.m432Pass1EquivalentLinearGateManifestSha256 = sha256Hex(canonicalJson(b));
  };
  let rejected = 0;
  const t1 = clone();
  t1.m432Pass1EquivalentLinearGateManifestSha256 = "0".repeat(64);
  if (!verifyM432Manifest(t1).verified) rejected++;
  const t2 = clone();
  (t2.honesty as Record<string, unknown>).canOverrideCpuGate = true;
  reseal(t2);
  if (verifyM432Manifest(t2).rejectionCodes.includes("REJECTED_HONESTY_INVARIANT_VIOLATION")) rejected++;
  const t3 = clone();
  (t3.honesty as Record<string, unknown>).physicalSiliconRequired = true;
  reseal(t3);
  if (!verifyM432Manifest(t3).verified) rejected++;
  const t4 = clone();
  (t4.honesty as Record<string, unknown>).noExternalCeilingAssumed = false;
  reseal(t4);
  if (!verifyM432Manifest(t4).verified) rejected++;
  const t5 = clone();
  t5.verdict = "PASS1_EQUIVALENT_LINEAR_NOT_VERIFIED";
  reseal(t5);
  if (verifyM432Manifest(t5).rejectionCodes.includes("REJECTED_GATE_NOT_PASSED")) rejected++;
  const t6 = clone();
  ((t6.gateChecks as Array<Record<string, unknown>>)[1]).passed = false;
  reseal(t6);
  if (verifyM432Manifest(t6).rejectionCodes.includes("REJECTED_GATE_CHECK_FAILED")) rejected++;
  const t7 = clone();
  ((t7.siblingSeals as Array<Record<string, unknown>>)[0]).manifestSha256 = "f".repeat(64);
  reseal(t7);
  if (verifyM432Manifest(t7).rejectionCodes.includes("REJECTED_SIBLING_SEAL_MISMATCH")) rejected++;
  const t8 = clone();
  ((t8.siblingSeals as Array<Record<string, unknown>>)[2]).imported = true;
  reseal(t8);
  if (!verifyM432Manifest(t8).verified) rejected++;
  const t9 = clone();
  ((t9.kneeContinuity as Array<Record<string, unknown>>)[0]).continuous = false;
  if (!verifyM432Manifest(t9).verified) rejected++;
  if (!verifyM432Manifest(null).verified) rejected++;
  assert.equal(rejected, 10);
  results.EL432_9 = "PASS";
  console.log("EL432_9 PASS: genuine manifest verified; " + rejected + "/10 tamper probes rejected (digest, re-sealed canOverrideCpuGate, physicalSiliconRequired, external ceiling, verdict, gate flag, sibling seal, sibling imported flag, knee body mutation, non-object)");

  // EL432_10: honesty, banned terms, scope, frozen paths.
  assert.equal(M432_HONESTY.virtualMaterialModel, true);
  assert.equal(M432_HONESTY.virtualMaterialIsPhysicalMaterial, false);
  assert.equal(M432_HONESTY.physicalSiliconRequired, false);
  assert.equal(M432_HONESTY.virtualSiliconMode, "SIMULATION_ONLY");
  assert.equal(M432_HONESTY.evidenceOnly, true);
  assert.equal(M432_HONESTY.canOverrideCpuGate, false);
  assert.equal(M432_HONESTY.physicalBoardStatus, "needs real board");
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
    assert.ok(existsSync(path.join(ROOT, rel)), "EL432_10: file present " + rel);
    assert.equal(protectedPattern.test(rel), false, "EL432_10: protected path " + rel);
    const text = readFileSync(path.join(ROOT, rel), "utf8");
    for (const pat of bannedPatterns) assert.equal(pat.re.test(text), false, "EL432_10: pattern " + pat.label + " in " + rel);
  }
  const regressionMode = process.env.AETHEL_MILESTONE_REGRESSION === "1";
  const changed = new Set<string>([
    ...lines(git("diff --name-only origin/main")).filter((p) => p !== "tsconfig.tsbuildinfo" && !p.startsWith("reports/")),
    ...lines(git("ls-files --others --exclude-standard")).filter((p) => !p.startsWith(".next/") && !p.startsWith("next-env") && p !== "tsconfig.tsbuildinfo" && !p.startsWith("reports/")),
  ]);
  for (const p of changed) {
    if (regressionMode && !FILES.includes(p)) continue;
    for (const frozen of FROZEN_PREFIXES) assert.equal(p === frozen || p.startsWith(frozen), false, "EL432_10: protected path " + p);
    assert.equal(protectedPattern.test(p), false);
  }
  if (!regressionMode) assert.deepEqual([...changed].sort(), [...FILES].sort(), "EL432_10: single-PR diff allowlist");
  for (const s of [ACV_27_SCRIPT, ACV_28_SCRIPT]) assert.equal(git("diff --name-only origin/main -- " + s).trim(), "");
  results.EL432_10 = "PASS";
  console.log("EL432_10 PASS: banned-term and escape-type scan clean; no protected path; scope " + (regressionMode ? "regression mode" : "exactly the 2 new M432 files"));

  // EL432_11: determinism.
  const d1 = m.m432Pass1EquivalentLinearGateManifestSha256;
  assert.equal(d1, buildM432Pass1EquivalentLinearGateManifest().m432Pass1EquivalentLinearGateManifestSha256);
  const body: Record<string, unknown> = {};
  for (const k of Object.keys(m)) if (k !== "m432Pass1EquivalentLinearGateManifestSha256") body[k] = (m as unknown as Record<string, unknown>)[k];
  assert.equal(d1, sha256Hex(canonicalJson(body)));
  results.EL432_11 = "PASS";
  console.log("EL432_11 PASS: deterministic m432Pass1EquivalentLinearGateManifestSha256=" + d1);

  // EL432_12: sealed ACV scripts unchanged.
  assert.equal(git("diff --name-only origin/main -- " + ACV_27_SCRIPT + " " + ACV_28_SCRIPT).trim(), "");
  results.EL432_12 = "PASS";
  console.log("EL432_12 PASS: sealed ACV-2.7 and ACV-2.8 scripts unchanged vs origin/main");

  const passed = Object.values(results).filter((v) => v === "PASS").length;
  console.log(JSON.stringify({ milestone: "M432", checks: results, passed: passed + "/12", m432Pass1EquivalentLinearGateManifestSha256: d1 }));
  console.log("RESULT: EL432_1-EL432_12 " + passed + "/12 PASS");
  assert.equal(passed, 12);
}

try {
  main();
} catch (err: unknown) {
  console.error(err);
  process.exit(1);
}
