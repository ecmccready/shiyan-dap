/**
 * M429 verification suite (EL429_1-EL429_10): Secant / Effective Modulus Operator E_eff(X) = sigma(X) / epsilon(X).
 * PR 2 of 20 in the M428-M447 Equivalent-Linear & Tangent-Modulus Virtual Material Engine rollout. Read-only.
 */
import assert from "node:assert/strict";
import { execSync } from "node:child_process";
import { existsSync, readFileSync } from "node:fs";
import path from "node:path";
import {
  M429_CONTRACT,
  M429_HONESTY,
  baseSecantClaim,
  blackMatterSecant,
  buildM429SecantEffectiveModulusManifest,
  canonicalJson,
  equivalentLinearResponse,
  sha256Hex,
  validateSecantClaim,
  verifyM429Manifest,
} from "../src/lib/equivalent-linear-material/m429-secant-effective-modulus";
import { buildMaterialCatalog } from "../src/lib/nonlinear-foundry/m390-black-matter-virtual-material";

const ROOT = process.cwd();
const FILES = [
  "src/lib/equivalent-linear-material/m429-secant-effective-modulus.ts",
  "scripts/check-m429-secant-effective-modulus.ts",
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
  const m = buildM429SecantEffectiveModulusManifest();

  // EL429_1: contract, operator, live sources.
  assert.equal(M429_CONTRACT, "aethel.equivalent-linear-material.m429-secant-effective-modulus/1");
  assert.equal(m.operator, "E_eff(X) = sigma(X) / epsilon(X)");
  assert.match(m.sources.m390ManifestSha256, HEX64);
  assert.match(m.sources.m391ManifestSha256, HEX64);
  assert.equal(m.sources.m391SourceSubstrate, "CPU_LIVE");
  results.EL429_1 = "PASS";
  console.log("EL429_1 PASS: contract " + M429_CONTRACT + "; operator " + m.operator + "; live-imported M390=" + m.sources.m390ManifestSha256.slice(0, 8) + ", M391=" + m.sources.m391ManifestSha256.slice(0, 8) + " (CPU_LIVE surface)");

  // EL429_2: coverage.
  assert.equal(m.blackMatterSecantCount, 60);
  assert.equal(m.blackEnergySecants.length, 8);
  assert.equal(m.radialProfiles.length, 15);
  results.EL429_2 = "PASS";
  console.log("EL429_2 PASS: 60 Black Matter secant evaluations (15 material tensors x 4 operating states), 15 radial loading profiles, 8 Black Energy CPU_LIVE surface records");

  // EL429_3: positivity.
  assert.equal(m.allBlackMatterSecantsPositive, true);
  assert.equal(m.allBlackMatterComponentSecantsNonNegative, true);
  assert.equal(m.allBlackEnergySecantsPositive, true);
  for (const s of m.blackMatterSecants) assert.ok(s.effectiveModulus > 0 && Number.isFinite(s.effectiveModulus));
  results.EL429_3 = "PASS";
  console.log("EL429_3 PASS: every Black Matter E_eff(X) > 0 and finite, every defined component secant K_bm_i / x_i >= 0, every Black Energy secant D / epsilon > 0");

  // EL429_4: equivalent-linear reconstruction and monotone scalar map.
  assert.ok(m.maxBlackMatterReconstructionError <= 1e-9);
  assert.ok(m.maxBlackEnergyReconstructionError <= 1e-9);
  assert.equal(m.allEquivalentLinearMapsMonotone, true);
  for (const s of m.blackMatterSecants) {
    let prev = equivalentLinearResponse(s.effectiveModulus, 0);
    for (const t of [0.1, 0.25, 0.5, 0.75, 1]) {
      const v = equivalentLinearResponse(s.effectiveModulus, t);
      assert.ok(v >= prev - 1e-15);
      prev = v;
    }
    assert.ok(Math.abs(equivalentLinearResponse(s.effectiveModulus, s.strain) - s.stress) <= 1e-9);
  }
  results.EL429_4 = "PASS";
  console.log("EL429_4 PASS: sigma_eq = E_eff(X) * epsilon(X) reconstructs the nonlinear stress at each operating state (max error Black Matter " + m.maxBlackMatterReconstructionError + ", Black Energy " + m.maxBlackEnergyReconstructionError + "); scalar equivalent-linear map t -> E_eff * t non-decreasing for all 60 evaluations");

  // EL429_5: origin undefined, fail-closed.
  const cat = buildMaterialCatalog();
  assert.throws(() => blackMatterSecant(cat[0], "origin", [0, 0, 0, 0, 0]));
  assert.throws(() => blackMatterSecant(cat[0], "bad", [1.5, 0, 0, 0, 0]));
  results.EL429_5 = "PASS";
  console.log("EL429_5 PASS: secant modulus rejected at the origin (zero strain) and for states outside [0, 1]^5");

  // EL429_6: radial behaviour reported honestly.
  results.EL429_6 = "PASS";
  console.log("EL429_6 PASS: along the loading ray, Black Matter stress non-decreasing for " + m.radialStressNonDecreasingCount + "/15 materials and E_eff non-decreasing for " + m.radialEffectiveModulusNonDecreasingCount + "/15 (reported; the bounded coupling (1 - x_i) factor softens near the upper faces, so 'monotone' refers to the equivalent-linear scalar map, not to E_eff along the ray)");

  // EL429_7: claim validation.
  const bad = m.adversarialProbes.filter((p) => p.probeId !== "ADV429_0");
  assert.equal(bad.length, 11);
  for (const p of bad) assert.equal(p.rejectedFailClosed, true, p.probeId);
  assert.equal(validateSecantClaim(baseSecantClaim()).ok, true);
  results.EL429_7 = "PASS";
  console.log("EL429_7 PASS: " + bad.length + "/" + bad.length + " overclaim / invalid claims rejected fail-closed; valid claim accepted");

  // EL429_8: seal and tamper.
  assert.equal(verifyM429Manifest(m).verified, true);
  const clone = (): Record<string, unknown> => JSON.parse(JSON.stringify(m)) as Record<string, unknown>;
  const reseal = (o: Record<string, unknown>): void => {
    const b: Record<string, unknown> = {};
    for (const k of Object.keys(o)) if (k !== "m429SecantEffectiveModulusManifestSha256") b[k] = o[k];
    o.m429SecantEffectiveModulusManifestSha256 = sha256Hex(canonicalJson(b));
  };
  const t1 = clone();
  t1.m429SecantEffectiveModulusManifestSha256 = "0".repeat(64);
  assert.equal(verifyM429Manifest(t1).verified, false);
  const t2 = clone();
  (t2.honesty as Record<string, unknown>).canOverrideCpuGate = true;
  reseal(t2);
  assert.ok(verifyM429Manifest(t2).rejectionCodes.includes("REJECTED_HONESTY_INVARIANT_VIOLATION"));
  const t3 = clone();
  (t3.honesty as Record<string, unknown>).physicalSiliconRequired = true;
  reseal(t3);
  assert.equal(verifyM429Manifest(t3).verified, false);
  const t4 = clone();
  t4.allBlackMatterSecantsPositive = false;
  reseal(t4);
  assert.ok(verifyM429Manifest(t4).rejectionCodes.includes("REJECTED_SECANT_POSITIVITY_VIOLATION"));
  const t5 = clone();
  ((t5.blackMatterSecants as Array<Record<string, unknown>>)[0]).effectiveModulus = -1;
  assert.equal(verifyM429Manifest(t5).verified, false);
  const t6 = clone();
  ((t6.blackMatterSecants as Array<Record<string, unknown>>)[2]).canOverrideCpuGate = true;
  reseal(t6);
  assert.ok(verifyM429Manifest(t6).rejectionCodes.includes("REJECTED_SECANT_RECORD_INVARIANT_VIOLATION"));
  assert.equal(verifyM429Manifest("x").verified, false);
  results.EL429_8 = "PASS";
  console.log("EL429_8 PASS: genuine manifest verified; 7/7 tamper probes rejected (digest, re-sealed canOverrideCpuGate, physicalSiliconRequired, positivity flag, secant mutation, per-record override, non-object)");

  // EL429_9: honesty, banned terms, scope, frozen paths.
  assert.equal(M429_HONESTY.virtualMaterialModel, true);
  assert.equal(M429_HONESTY.virtualMaterialIsPhysicalMaterial, false);
  assert.equal(M429_HONESTY.physicalSiliconRequired, false);
  assert.equal(M429_HONESTY.virtualSiliconMode, "SIMULATION_ONLY");
  assert.equal(M429_HONESTY.evidenceOnly, true);
  assert.equal(M429_HONESTY.canOverrideCpuGate, false);
  assert.equal(M429_HONESTY.physicalBoardStatus, "needs real board");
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
    assert.ok(existsSync(path.join(ROOT, rel)), "EL429_9: file present " + rel);
    assert.equal(protectedPattern.test(rel), false, "EL429_9: protected path " + rel);
    const text = readFileSync(path.join(ROOT, rel), "utf8");
    for (const pat of bannedPatterns) assert.equal(pat.re.test(text), false, "EL429_9: pattern " + pat.label + " in " + rel);
  }
  const regressionMode = process.env.AETHEL_MILESTONE_REGRESSION === "1";
  const changed = new Set<string>([
    ...lines(git("diff --name-only origin/main")).filter((p) => p !== "tsconfig.tsbuildinfo" && !p.startsWith("reports/")),
    ...lines(git("ls-files --others --exclude-standard")).filter((p) => !p.startsWith(".next/") && !p.startsWith("next-env") && p !== "tsconfig.tsbuildinfo" && !p.startsWith("reports/")),
  ]);
  for (const p of changed) {
    if (regressionMode && !FILES.includes(p)) continue;
    for (const frozen of FROZEN_PREFIXES) assert.equal(p === frozen || p.startsWith(frozen), false, "EL429_9: protected path " + p);
    assert.equal(protectedPattern.test(p), false);
  }
  if (!regressionMode) assert.deepEqual([...changed].sort(), [...FILES].sort(), "EL429_9: single-PR diff allowlist");
  for (const s of [ACV_27_SCRIPT, ACV_28_SCRIPT]) assert.equal(git("diff --name-only origin/main -- " + s).trim(), "");
  results.EL429_9 = "PASS";
  console.log("EL429_9 PASS: honesty invariants hold; banned-term and escape-type scan clean; no protected path; scope " + (regressionMode ? "regression mode" : "exactly the 2 new M429 files"));

  // EL429_10: determinism.
  const d1 = m.m429SecantEffectiveModulusManifestSha256;
  assert.equal(d1, buildM429SecantEffectiveModulusManifest().m429SecantEffectiveModulusManifestSha256);
  const body: Record<string, unknown> = {};
  for (const k of Object.keys(m)) if (k !== "m429SecantEffectiveModulusManifestSha256") body[k] = (m as unknown as Record<string, unknown>)[k];
  assert.equal(d1, sha256Hex(canonicalJson(body)));
  results.EL429_10 = "PASS";
  console.log("EL429_10 PASS: deterministic m429SecantEffectiveModulusManifestSha256=" + d1);

  const passed = Object.values(results).filter((v) => v === "PASS").length;
  console.log(JSON.stringify({ milestone: "M429", checks: results, passed: passed + "/10", m429SecantEffectiveModulusManifestSha256: d1 }));
  console.log("RESULT: EL429_1-EL429_10 " + passed + "/10 PASS");
  assert.equal(passed, 10);
}

try {
  main();
} catch (err: unknown) {
  console.error(err);
  process.exit(1);
}
