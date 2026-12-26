/**
 * M390 verification suite (NF390_1-NF390_10): Black Matter Virtual Material Model.
 * PR 3 of 20 in the M388-M407 Multiscale Nonlinear Foundry Dynamics & Virtual Material Engine rollout. Read-only.
 */
import assert from "node:assert/strict";
import { execSync } from "node:child_process";
import { existsSync, readFileSync } from "node:fs";
import path from "node:path";
import {
  M390_CONTRACT,
  M390_HONESTY,
  buildM390BlackMatterVirtualMaterialManifest,
  canonicalJson,
  sha256Hex,
  validateMaterialClaim,
  baseMaterialClaim,
  verifyM390Manifest,
} from "../src/lib/nonlinear-foundry/m390-black-matter-virtual-material";

const ROOT = process.cwd();
const FILES = [
  "src/lib/nonlinear-foundry/m390-black-matter-virtual-material.ts",
  "scripts/check-m390-black-matter-virtual-material.ts",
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
  const m = buildM390BlackMatterVirtualMaterialManifest();

  // NF390_1: contract, upstream, virtual material identity.
  assert.equal(M390_CONTRACT, "aethel.nonlinear-foundry.m390-black-matter-virtual-material/1");
  assert.equal(m.materialName, "BLACK_MATTER_VIRTUAL_MATERIAL");
  assert.deepEqual(m.upstream.map((u) => u.milestone), ["M333", "M369"]);
  for (const u of m.upstream) assert.match(u.manifestSha256, HEX64);
  results.NF390_1 = "PASS";
  console.log("NF390_1 PASS: contract " + M390_CONTRACT + "; Black Matter defined as a virtual material; live-imported " + m.upstream.map((u) => u.milestone + "=" + u.manifestSha256.slice(0, 8)).join(", "));

  // NF390_2: material catalog.
  assert.equal(m.checks.materialCount, 15);
  assert.equal(m.checks.distinctMaterialDigests, 15);
  for (const mat of m.materials) {
    assert.equal(mat.virtualMaterialModel, true);
    assert.equal(mat.physicalSiliconRequired, false);
    assert.equal(mat.virtualSiliconMode, "SIMULATION_ONLY");
    assert.equal(mat.canOverrideCpuGate, false);
    assert.match(mat.materialSha256, HEX64);
    for (let i = 0; i < 5; i++) assert.equal(mat.tensor[i][i], mat.effectiveImpedance[i]);
  }
  results.NF390_2 = "PASS";
  console.log("NF390_2 PASS: 15 distinct Black Matter material tensors (5 topologies x 3 tiers), diagonal = effective impedance, each sealed and flagged virtualMaterialModel true / physicalSiliconRequired false");

  // NF390_3: material property ranges.
  assert.equal(m.checks.allImpedancePositive, true);
  assert.equal(m.checks.allDampingInUnitInterval, true);
  assert.equal(m.checks.allChannelCapacityNonNegativeFinite, true);
  assert.equal(m.checks.allTensorsFinite, true);
  results.NF390_3 = "PASS";
  console.log("NF390_3 PASS: impedance > 0, contention damping in (0, 1), virtual channel capacity >= 0 and finite, tensors finite");

  // NF390_4: coupling structure.
  assert.equal(m.checks.couplingZeroAtOrigin, true);
  assert.equal(m.checks.couplingVanishesOnUpperFaces, true);
  assert.equal(m.checks.quadraticScalingHolds, true);
  assert.equal(m.checks.allResponsesFinite, true);
  assert.equal(m.responses.length, 60);
  results.NF390_4 = "PASS";
  console.log("NF390_4 PASS: material coupling zero at origin, vanishes on upper faces, quadratic core scaling holds (max relative error " + m.checks.quadraticScalingMaxRelativeError + ", includes round12 quantization); 60/60 responses finite");

  // NF390_5: magnitude vs M369 reference (reported only).
  assert.ok(m.checks.meanBlackMatterToReferenceNormRatio > 0);
  results.NF390_5 = "PASS";
  console.log("NF390_5 PASS: mean ||K_black_matter|| / ||K_M369_bounded|| = " + m.checks.meanBlackMatterToReferenceNormRatio + " (SIMULATION_ONLY model units; material modulation attenuates coupling; not a performance claim)");

  // NF390_6: claim validation.
  const bad = m.adversarialProbes.filter((p) => p.probeId !== "ADV390_0");
  assert.equal(bad.length, 11);
  for (const p of bad) assert.equal(p.rejectedFailClosed, true, p.probeId);
  assert.equal(validateMaterialClaim(baseMaterialClaim()).ok, true);
  results.NF390_6 = "PASS";
  console.log("NF390_6 PASS: " + bad.length + "/" + bad.length + " overclaim / invalid material claims rejected fail-closed; valid virtual material claim accepted");

  // NF390_7: seal and tamper.
  assert.equal(verifyM390Manifest(m).verified, true);
  const clone = (): Record<string, unknown> => JSON.parse(JSON.stringify(m)) as Record<string, unknown>;
  const reseal = (o: Record<string, unknown>): void => {
    const b: Record<string, unknown> = {};
    for (const k of Object.keys(o)) if (k !== "m390BlackMatterVirtualMaterialManifestSha256") b[k] = o[k];
    o.m390BlackMatterVirtualMaterialManifestSha256 = sha256Hex(canonicalJson(b));
  };
  const t1 = clone();
  t1.m390BlackMatterVirtualMaterialManifestSha256 = "0".repeat(64);
  assert.equal(verifyM390Manifest(t1).verified, false);
  const t2 = clone();
  (t2.honesty as Record<string, unknown>).canOverrideCpuGate = true;
  reseal(t2);
  assert.ok(verifyM390Manifest(t2).rejectionCodes.includes("REJECTED_HONESTY_INVARIANT_VIOLATION"));
  const t3 = clone();
  (t3.honesty as Record<string, unknown>).virtualMaterialModel = false;
  reseal(t3);
  assert.equal(verifyM390Manifest(t3).verified, false);
  const t4 = clone();
  (t4.honesty as Record<string, unknown>).physicalSiliconRequired = true;
  reseal(t4);
  assert.equal(verifyM390Manifest(t4).verified, false);
  const t5 = clone();
  ((t5.materials as Array<Record<string, unknown>>)[0]).physicalSiliconRequired = true;
  reseal(t5);
  assert.ok(verifyM390Manifest(t5).rejectionCodes.includes("REJECTED_MATERIAL_INVARIANT_VIOLATION"));
  const t6 = clone();
  ((t6.materials as Array<Record<string, unknown>>)[3]).tensorTrace = 99;
  assert.equal(verifyM390Manifest(t6).verified, false);
  assert.equal(verifyM390Manifest("x").verified, false);
  results.NF390_7 = "PASS";
  console.log("NF390_7 PASS: genuine manifest verified; 7/7 tamper probes rejected (digest, re-sealed canOverrideCpuGate, virtualMaterialModel, physicalSiliconRequired, per-material physicalSiliconRequired, material body mutation, non-object)");

  // NF390_8: honesty.
  assert.equal(M390_HONESTY.virtualMaterialModel, true);
  assert.equal(M390_HONESTY.virtualMaterialIsPhysicalMaterial, false);
  assert.equal(M390_HONESTY.physicalSiliconRequired, false);
  assert.equal(M390_HONESTY.virtualSiliconMode, "SIMULATION_ONLY");
  assert.equal(M390_HONESTY.canOverrideCpuGate, false);
  assert.equal(M390_HONESTY.fabricatedPhysicalHardwareClaims, false);
  assert.equal(M390_HONESTY.substrateMode, "CPU_LIVE_SOLE_LIVE");
  assert.equal(M390_HONESTY.physicalBoardStatus, "needs real board");
  results.NF390_8 = "PASS";
  console.log("NF390_8 PASS: honesty invariants hold (virtualMaterialModel true, physicalSiliconRequired false, SIMULATION_ONLY, canOverrideCpuGate false, no fabricated hardware claims)");

  // NF390_9: banned terms, scope, frozen paths.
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
    assert.ok(existsSync(path.join(ROOT, rel)), "NF390_9: file present " + rel);
    assert.equal(protectedPattern.test(rel), false, "NF390_9: protected path " + rel);
    const text = readFileSync(path.join(ROOT, rel), "utf8");
    for (const pat of bannedPatterns) assert.equal(pat.re.test(text), false, "NF390_9: pattern " + pat.label + " in " + rel);
  }
  const regressionMode = process.env.AETHEL_MILESTONE_REGRESSION === "1";
  const changed = new Set<string>([
    ...lines(git("diff --name-only origin/main")).filter((p) => p !== "tsconfig.tsbuildinfo" && !p.startsWith("reports/")),
    ...lines(git("ls-files --others --exclude-standard")).filter((p) => !p.startsWith(".next/") && !p.startsWith("next-env") && p !== "tsconfig.tsbuildinfo" && !p.startsWith("reports/")),
  ]);
  for (const p of changed) {
    if (regressionMode && !FILES.includes(p)) continue;
    for (const frozen of FROZEN_PREFIXES) assert.equal(p === frozen || p.startsWith(frozen), false, "NF390_9: protected path " + p);
    assert.equal(protectedPattern.test(p), false);
  }
  if (!regressionMode) assert.deepEqual([...changed].sort(), [...FILES].sort(), "NF390_9: single-PR diff allowlist");
  for (const s of [ACV_27_SCRIPT, ACV_28_SCRIPT]) assert.equal(git("diff --name-only origin/main -- " + s).trim(), "");
  results.NF390_9 = "PASS";
  console.log("NF390_9 PASS: banned-term and escape-type scan clean; no protected path; scope " + (regressionMode ? "regression mode" : "exactly the 2 new M390 files") + "; changed: " + ([...changed].sort().join(", ") || "(none)"));

  // NF390_10: determinism.
  const d1 = m.m390BlackMatterVirtualMaterialManifestSha256;
  assert.equal(d1, buildM390BlackMatterVirtualMaterialManifest().m390BlackMatterVirtualMaterialManifestSha256);
  const body: Record<string, unknown> = {};
  for (const k of Object.keys(m)) if (k !== "m390BlackMatterVirtualMaterialManifestSha256") body[k] = (m as unknown as Record<string, unknown>)[k];
  assert.equal(d1, sha256Hex(canonicalJson(body)));
  results.NF390_10 = "PASS";
  console.log("NF390_10 PASS: deterministic m390BlackMatterVirtualMaterialManifestSha256=" + d1);

  const passed = Object.values(results).filter((v) => v === "PASS").length;
  console.log(JSON.stringify({ milestone: "M390", checks: results, passed: passed + "/10", m390BlackMatterVirtualMaterialManifestSha256: d1 }));
  console.log("RESULT: NF390_1-NF390_10 " + passed + "/10 PASS");
  assert.equal(passed, 10);
}

try {
  main();
} catch (err: unknown) {
  console.error(err);
  process.exit(1);
}
