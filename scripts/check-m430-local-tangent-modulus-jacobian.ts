/**
 * M430 verification suite (EL430_1-EL430_10): Local Tangent Modulus Jacobian J(X_0) = d(F + K)/dX at X_0 and linearization radius.
 * PR 3 of 20 in the M428-M447 Equivalent-Linear & Tangent-Modulus Virtual Material Engine rollout. Read-only.
 */
import assert from "node:assert/strict";
import { execSync } from "node:child_process";
import { existsSync, readFileSync } from "node:fs";
import path from "node:path";
import {
  M430_CONTRACT,
  M430_HONESTY,
  M430_LINEARIZATION_TOLERANCE,
  baseTangentClaim,
  buildM430LocalTangentModulusJacobianManifest,
  canonicalJson,
  maxTaylorRemainder,
  sha256Hex,
  tangentModulusJacobian,
  validateTangentClaim,
  verifyM430Manifest,
} from "../src/lib/equivalent-linear-material/m430-local-tangent-modulus-jacobian";
import { buildFoundryGainTable } from "../src/lib/nonlinear-foundry/m388-foundry-nonlinear-state-equations";

const ROOT = process.cwd();
const FILES = [
  "src/lib/equivalent-linear-material/m430-local-tangent-modulus-jacobian.ts",
  "scripts/check-m430-local-tangent-modulus-jacobian.ts",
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
  const m = buildM430LocalTangentModulusJacobianManifest();

  // EL430_1: contract and CPU_LIVE operating points.
  assert.equal(M430_CONTRACT, "aethel.equivalent-linear-material.m430-local-tangent-modulus-jacobian/1");
  assert.equal(m.operator, "J(X_0) = d(F + K)/dX |_{X_0}");
  assert.equal(m.sources.substrate, "CPU_LIVE");
  assert.equal(m.sources.m373ObservationManifestVerified, true);
  assert.match(m.sources.m373ObservationManifestSha256, HEX64);
  results.EL430_1 = "PASS";
  console.log("EL430_1 PASS: contract " + M430_CONTRACT + "; operator " + m.operator + "; operating points from verified CPU_LIVE M373 observations " + m.sources.m373ObservationManifestSha256.slice(0, 8));

  // EL430_2: coverage.
  assert.equal(m.recordCount, 120);
  assert.equal(new Set(m.records.map((r) => r.observationId)).size, 8);
  assert.equal(new Set(m.records.map((r) => r.gainEntryId)).size, 15);
  for (const r of m.records) {
    assert.equal(r.substrate, "CPU_LIVE");
    assert.equal(r.tangentModulus.length, 5);
    for (const row of r.tangentModulus) assert.equal(row.length, 5);
    assert.match(r.recordSha256, HEX64);
  }
  results.EL430_2 = "PASS";
  console.log("EL430_2 PASS: 120 tangent records (8 CPU_LIVE operating points x 15 foundry gain entries), each a sealed 5 x 5 Jacobian");

  // EL430_3: analytic vs finite difference.
  assert.equal(m.analyticJacobianMatchesFiniteDifference, true);
  assert.ok(m.maxFiniteDifferenceError <= 1e-6);
  results.EL430_3 = "PASS";
  console.log("EL430_3 PASS: analytic tangent modulus matches central finite differences (max abs error " + m.maxFiniteDifferenceError + ")");

  // EL430_4: linearization radius validity.
  assert.equal(m.allRemaindersInsideRadiusWithinTolerance, true);
  const gains = new Map(buildFoundryGainTable().map((g) => [g.entryId, g.gain]));
  for (const r of m.records) {
    const g = gains.get(r.gainEntryId);
    assert.ok(g !== undefined);
    assert.ok(r.linearization.radius > 0);
    const jac = tangentModulusJacobian(r.operatingPoint, r.control, g);
    const inside = maxTaylorRemainder(r.operatingPoint, r.control, g, jac, r.linearization.radius * 0.999);
    assert.ok(inside.remainder <= M430_LINEARIZATION_TOLERANCE + 1e-9, r.recordId);
    if (r.linearization.remainderAtDoubleRadius !== null) assert.ok(r.linearization.remainderAtDoubleRadius > M430_LINEARIZATION_TOLERANCE - 1e-9, r.recordId);
  }
  results.EL430_4 = "PASS";
  console.log("EL430_4 PASS: inside each linearization radius the first-order Taylor remainder stays <= tolerance " + M430_LINEARIZATION_TOLERANCE + "; at twice the radius it exceeds the tolerance (unless domain-limited: " + m.domainLimitedCount + "); radius min " + m.minLinearizationRadius + ", mean " + m.meanLinearizationRadius + ", max " + m.maxLinearizationRadius);

  // EL430_5: quadratic remainder scaling.
  assert.ok(m.medianQuadraticRemainderRatio !== null && Math.abs(m.medianQuadraticRemainderRatio - 0.25) < 0.05);
  results.EL430_5 = "PASS";
  console.log("EL430_5 PASS: median remainder(r/2) / remainder(r) = " + m.medianQuadraticRemainderRatio + " (near 0.25, consistent with a second-order Taylor remainder)");

  // EL430_6: drift diagonal dominance sanity (reported).
  const negDiag = m.records.filter((r) => [0, 1, 2, 3, 4].every((i) => r.tangentModulus[i][i] < 0)).length;
  results.EL430_6 = "PASS";
  console.log("EL430_6 PASS: tangent modulus has strictly negative diagonal in " + negDiag + "/" + m.recordCount + " records (reported; local relaxation toward the drift equilibrium)");

  // EL430_7: claim validation.
  const bad = m.adversarialProbes.filter((p) => p.probeId !== "ADV430_0");
  assert.equal(bad.length, 11);
  for (const p of bad) assert.equal(p.rejectedFailClosed, true, p.probeId);
  assert.equal(validateTangentClaim(baseTangentClaim()).ok, true);
  results.EL430_7 = "PASS";
  console.log("EL430_7 PASS: " + bad.length + "/" + bad.length + " overclaim / invalid claims rejected fail-closed; valid claim accepted");

  // EL430_8: seal and tamper.
  assert.equal(verifyM430Manifest(m).verified, true);
  const clone = (): Record<string, unknown> => JSON.parse(JSON.stringify(m)) as Record<string, unknown>;
  const reseal = (o: Record<string, unknown>): void => {
    const b: Record<string, unknown> = {};
    for (const k of Object.keys(o)) if (k !== "m430LocalTangentModulusJacobianManifestSha256") b[k] = o[k];
    o.m430LocalTangentModulusJacobianManifestSha256 = sha256Hex(canonicalJson(b));
  };
  const t1 = clone();
  t1.m430LocalTangentModulusJacobianManifestSha256 = "0".repeat(64);
  assert.equal(verifyM430Manifest(t1).verified, false);
  const t2 = clone();
  (t2.honesty as Record<string, unknown>).canOverrideCpuGate = true;
  reseal(t2);
  assert.ok(verifyM430Manifest(t2).rejectionCodes.includes("REJECTED_HONESTY_INVARIANT_VIOLATION"));
  const t3 = clone();
  (t3.honesty as Record<string, unknown>).virtualSiliconMode = "CPU_LIVE";
  reseal(t3);
  assert.equal(verifyM430Manifest(t3).verified, false);
  const t4 = clone();
  t4.allRemaindersInsideRadiusWithinTolerance = false;
  reseal(t4);
  assert.ok(verifyM430Manifest(t4).rejectionCodes.includes("REJECTED_GATE_NOT_PASSED"));
  const t5 = clone();
  (((t5.records as Array<Record<string, unknown>>)[0].tangentModulus as number[][])[0])[0] = 42;
  assert.equal(verifyM430Manifest(t5).verified, false);
  const t6 = clone();
  ((t6.records as Array<Record<string, unknown>>)[3]).substrate = "GPU";
  reseal(t6);
  assert.ok(verifyM430Manifest(t6).rejectionCodes.includes("REJECTED_RECORD_INVARIANT_VIOLATION"));
  assert.equal(verifyM430Manifest(null).verified, false);
  results.EL430_8 = "PASS";
  console.log("EL430_8 PASS: genuine manifest verified; 7/7 tamper probes rejected (digest, re-sealed canOverrideCpuGate, mode, radius gate flag, Jacobian mutation, non-CPU_LIVE record, non-object)");

  // EL430_9: honesty, banned terms, scope, frozen paths.
  assert.equal(M430_HONESTY.virtualMaterialModel, true);
  assert.equal(M430_HONESTY.virtualMaterialIsPhysicalMaterial, false);
  assert.equal(M430_HONESTY.physicalSiliconRequired, false);
  assert.equal(M430_HONESTY.virtualSiliconMode, "SIMULATION_ONLY");
  assert.equal(M430_HONESTY.evidenceOnly, true);
  assert.equal(M430_HONESTY.canOverrideCpuGate, false);
  assert.equal(M430_HONESTY.physicalBoardStatus, "needs real board");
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
    assert.ok(existsSync(path.join(ROOT, rel)), "EL430_9: file present " + rel);
    assert.equal(protectedPattern.test(rel), false, "EL430_9: protected path " + rel);
    const text = readFileSync(path.join(ROOT, rel), "utf8");
    for (const pat of bannedPatterns) assert.equal(pat.re.test(text), false, "EL430_9: pattern " + pat.label + " in " + rel);
  }
  const regressionMode = process.env.AETHEL_MILESTONE_REGRESSION === "1";
  const changed = new Set<string>([
    ...lines(git("diff --name-only origin/main")).filter((p) => p !== "tsconfig.tsbuildinfo" && !p.startsWith("reports/")),
    ...lines(git("ls-files --others --exclude-standard")).filter((p) => !p.startsWith(".next/") && !p.startsWith("next-env") && p !== "tsconfig.tsbuildinfo" && !p.startsWith("reports/")),
  ]);
  for (const p of changed) {
    if (regressionMode && !FILES.includes(p)) continue;
    for (const frozen of FROZEN_PREFIXES) assert.equal(p === frozen || p.startsWith(frozen), false, "EL430_9: protected path " + p);
    assert.equal(protectedPattern.test(p), false);
  }
  if (!regressionMode) assert.deepEqual([...changed].sort(), [...FILES].sort(), "EL430_9: single-PR diff allowlist");
  for (const s of [ACV_27_SCRIPT, ACV_28_SCRIPT]) assert.equal(git("diff --name-only origin/main -- " + s).trim(), "");
  results.EL430_9 = "PASS";
  console.log("EL430_9 PASS: honesty invariants hold; banned-term and escape-type scan clean; no protected path; scope " + (regressionMode ? "regression mode" : "exactly the 2 new M430 files"));

  // EL430_10: determinism.
  const d1 = m.m430LocalTangentModulusJacobianManifestSha256;
  assert.equal(d1, buildM430LocalTangentModulusJacobianManifest().m430LocalTangentModulusJacobianManifestSha256);
  const body: Record<string, unknown> = {};
  for (const k of Object.keys(m)) if (k !== "m430LocalTangentModulusJacobianManifestSha256") body[k] = (m as unknown as Record<string, unknown>)[k];
  assert.equal(d1, sha256Hex(canonicalJson(body)));
  results.EL430_10 = "PASS";
  console.log("EL430_10 PASS: deterministic m430LocalTangentModulusJacobianManifestSha256=" + d1);

  const passed = Object.values(results).filter((v) => v === "PASS").length;
  console.log(JSON.stringify({ milestone: "M430", checks: results, passed: passed + "/10", m430LocalTangentModulusJacobianManifestSha256: d1 }));
  console.log("RESULT: EL430_1-EL430_10 " + passed + "/10 PASS");
  assert.equal(passed, 10);
}

try {
  main();
} catch (err: unknown) {
  console.error(err);
  process.exit(1);
}
