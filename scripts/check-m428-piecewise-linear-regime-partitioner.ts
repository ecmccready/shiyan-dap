/**
 * M428 verification suite (EL428_1-EL428_10): Piecewise-Linear Regime Partitioner with measured CPU_LIVE yield knees.
 * PR 1 of 20 in the M428-M447 Equivalent-Linear & Tangent-Modulus Virtual Material Engine rollout. Read-only.
 */
import assert from "node:assert/strict";
import { execSync } from "node:child_process";
import { existsSync, readFileSync } from "node:fs";
import path from "node:path";
import {
  M428_CONTRACT,
  M428_HONESTY,
  basePartitionClaim,
  buildM428PiecewiseLinearRegimePartitionerManifest,
  canonicalJson,
  evaluatePiecewiseInterpolant,
  sha256Hex,
  validatePartitionClaim,
  verifyM428Manifest,
} from "../src/lib/equivalent-linear-material/m428-piecewise-linear-regime-partitioner";

const ROOT = process.cwd();
const FILES = [
  "src/lib/equivalent-linear-material/m428-piecewise-linear-regime-partitioner.ts",
  "scripts/check-m428-piecewise-linear-regime-partitioner.ts",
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
  const m = buildM428PiecewiseLinearRegimePartitionerManifest();

  // EL428_1: contract and live CPU_LIVE sources.
  assert.equal(M428_CONTRACT, "aethel.equivalent-linear-material.m428-piecewise-linear-regime-partitioner/1");
  assert.equal(m.sources.substrate, "CPU_LIVE");
  assert.equal(m.sources.m373ObservationManifestVerified, true);
  for (const d of [m.sources.m393EstimatorManifestSha256, m.sources.m373ObservationManifestSha256, m.sources.m254SuiteManifestSha256]) assert.match(d, HEX64);
  results.EL428_1 = "PASS";
  console.log("EL428_1 PASS: contract " + M428_CONTRACT + "; live CPU_LIVE sources M393=" + m.sources.m393EstimatorManifestSha256.slice(0, 8) + ", M373=" + m.sources.m373ObservationManifestSha256.slice(0, 8) + ", M254=" + m.sources.m254SuiteManifestSha256.slice(0, 8));

  // EL428_2: coverage of the four M254 classes and all probes.
  assert.equal(m.classCount, 4);
  assert.deepEqual(m.partitions.map((p) => p.classId), ["interconnect-network", "llm-inference-runtime", "matrix-mult", "memory-hierarchy"]);
  assert.equal(m.totalKnots, 44);
  for (const p of m.partitions) {
    assert.equal(p.substrate, "CPU_LIVE");
    for (const k of p.knots) assert.equal(k.state.length, 5);
    for (let i = 1; i < p.knots.length; i++) assert.ok(p.knots[i].abscissa > p.knots[i - 1].abscissa);
  }
  results.EL428_2 = "PASS";
  console.log("EL428_2 PASS: 4 classes, " + m.totalKnots + " measured CPU_LIVE knots over X = [C, M, B, L, P], abscissae strictly increasing");

  // EL428_3: exactness and M373 endpoint anchors.
  assert.equal(m.allKnotsExact, true);
  assert.equal(m.allM373EndpointAnchorsMatched, true);
  results.EL428_3 = "PASS";
  console.log("EL428_3 PASS: every knot exactness-verified by SHA-256 output agreement; M254 baseline/structured endpoints match the M373 observations");

  // EL428_4: knees and regimes.
  for (const p of m.partitions) {
    assert.equal(p.regimeCount, p.kneeCount + 1);
    assert.equal(p.regimes[0].startAbscissa, p.knots[0].abscissa);
    assert.equal(p.regimes[p.regimes.length - 1].endAbscissa, p.knots[p.knots.length - 1].abscissa);
    for (let r = 1; r < p.regimes.length; r++) assert.equal(p.regimes[r].startAbscissa, p.regimes[r - 1].endAbscissa);
    for (const k of p.knees) assert.ok(k.reasons.length > 0);
    for (const g of p.regimes) assert.match(g.regimeSha256, HEX64);
  }
  results.EL428_4 = "PASS";
  console.log("EL428_4 PASS: " + m.totalKnees + " measured yield knees, " + m.totalRegimes + " regimes; " + m.partitions.map((p) => p.classId + "=" + p.kneeCount + " knees [" + p.knees.map((k) => k.abscissa).join(",") + "]").join("; ") + "; single linear regime: " + (m.classesWithSingleLinearRegime.join(", ") || "none"));

  // EL428_5: continuity at knees and knots.
  assert.equal(m.allKneesContinuous, true);
  assert.equal(m.allInterpolantsContinuous, true);
  for (const p of m.partitions) {
    for (const k of p.knees) {
      assert.ok(k.continuityGap <= 1e-9, p.classId + " knee " + k.probeId);
      assert.ok(Math.abs(k.leftRegimeValue - k.response) <= 1e-9);
    }
    for (const k of p.knots) assert.ok(Math.abs(evaluatePiecewiseInterpolant(p.knots, k.abscissa) - k.response) <= 1e-12);
  }
  results.EL428_5 = "PASS";
  console.log("EL428_5 PASS: regime chords continuous at every knee (gap <= 1e-9, equal to the measured CPU_LIVE value); piecewise interpolant continuous and exact at every knot");

  // EL428_6: descriptive fit comparison (reported, not a promotion claim).
  for (const p of m.partitions) {
    assert.ok(Number.isFinite(p.regimeChordRmse) && Number.isFinite(p.singleChordRmse));
    assert.ok(p.piecewiseInterpolantRmse <= 1e-12);
  }
  results.EL428_6 = "PASS";
  console.log("EL428_6 PASS: in-sample descriptive RMSE regime-chord vs single-chord: " + m.partitions.map((p) => p.classId + " " + p.regimeChordRmse + " vs " + p.singleChordRmse).join("; ") + " (in-sample descriptive only; a regime chord can exceed the single chord where a regime stays curved, e.g. interconnect after its knee; held-out promotion is deferred to Pass 2)");

  // EL428_7: claim validation.
  const bad = m.adversarialProbes.filter((p) => p.probeId !== "ADV428_0");
  assert.equal(bad.length, 10);
  for (const p of bad) assert.equal(p.rejectedFailClosed, true, p.probeId);
  assert.equal(validatePartitionClaim(basePartitionClaim()).ok, true);
  results.EL428_7 = "PASS";
  console.log("EL428_7 PASS: " + bad.length + "/" + bad.length + " overclaim / invalid claims rejected fail-closed; valid claim accepted");

  // EL428_8: seal and tamper.
  assert.equal(verifyM428Manifest(m).verified, true);
  const clone = (): Record<string, unknown> => JSON.parse(JSON.stringify(m)) as Record<string, unknown>;
  const reseal = (o: Record<string, unknown>): void => {
    const b: Record<string, unknown> = {};
    for (const k of Object.keys(o)) if (k !== "m428PiecewiseLinearRegimePartitionerManifestSha256") b[k] = o[k];
    o.m428PiecewiseLinearRegimePartitionerManifestSha256 = sha256Hex(canonicalJson(b));
  };
  const t1 = clone();
  t1.m428PiecewiseLinearRegimePartitionerManifestSha256 = "0".repeat(64);
  assert.equal(verifyM428Manifest(t1).verified, false);
  const t2 = clone();
  (t2.honesty as Record<string, unknown>).canOverrideCpuGate = true;
  reseal(t2);
  assert.ok(verifyM428Manifest(t2).rejectionCodes.includes("REJECTED_HONESTY_INVARIANT_VIOLATION"));
  const t3 = clone();
  (t3.honesty as Record<string, unknown>).physicalSiliconRequired = true;
  reseal(t3);
  assert.equal(verifyM428Manifest(t3).verified, false);
  const t4 = clone();
  ((t4.partitions as Array<Record<string, unknown>>)[0]).allKneesContinuous = false;
  reseal(t4);
  assert.ok(verifyM428Manifest(t4).rejectionCodes.includes("REJECTED_PARTITION_INVARIANT_VIOLATION"));
  const t5 = clone();
  (((t5.partitions as Array<Record<string, unknown>>)[1].knots as Array<Record<string, unknown>>)[2]).response = 0.5;
  assert.equal(verifyM428Manifest(t5).verified, false);
  const t6 = clone();
  (t6.sources as Record<string, unknown>).substrate = "GPU";
  reseal(t6);
  assert.equal(verifyM428Manifest(t6).verified, false);
  assert.equal(verifyM428Manifest(null).verified, false);
  results.EL428_8 = "PASS";
  console.log("EL428_8 PASS: genuine manifest verified; 7/7 tamper probes rejected (digest, re-sealed canOverrideCpuGate, physicalSiliconRequired, knee continuity flag, knot mutation, non-CPU_LIVE source, non-object)");

  // EL428_9: honesty, banned terms, scope, frozen paths.
  assert.equal(M428_HONESTY.virtualMaterialModel, true);
  assert.equal(M428_HONESTY.virtualMaterialIsPhysicalMaterial, false);
  assert.equal(M428_HONESTY.physicalSiliconRequired, false);
  assert.equal(M428_HONESTY.virtualSiliconMode, "SIMULATION_ONLY");
  assert.equal(M428_HONESTY.evidenceOnly, true);
  assert.equal(M428_HONESTY.canOverrideCpuGate, false);
  assert.equal(M428_HONESTY.physicalBoardStatus, "needs real board");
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
    assert.ok(existsSync(path.join(ROOT, rel)), "EL428_9: file present " + rel);
    assert.equal(protectedPattern.test(rel), false, "EL428_9: protected path " + rel);
    const text = readFileSync(path.join(ROOT, rel), "utf8");
    for (const pat of bannedPatterns) assert.equal(pat.re.test(text), false, "EL428_9: pattern " + pat.label + " in " + rel);
  }
  const regressionMode = process.env.AETHEL_MILESTONE_REGRESSION === "1";
  const changed = new Set<string>([
    ...lines(git("diff --name-only origin/main")).filter((p) => p !== "tsconfig.tsbuildinfo" && !p.startsWith("reports/")),
    ...lines(git("ls-files --others --exclude-standard")).filter((p) => !p.startsWith(".next/") && !p.startsWith("next-env") && p !== "tsconfig.tsbuildinfo" && !p.startsWith("reports/")),
  ]);
  for (const p of changed) {
    if (regressionMode && !FILES.includes(p)) continue;
    for (const frozen of FROZEN_PREFIXES) assert.equal(p === frozen || p.startsWith(frozen), false, "EL428_9: protected path " + p);
    assert.equal(protectedPattern.test(p), false);
  }
  if (!regressionMode) assert.deepEqual([...changed].sort(), [...FILES].sort(), "EL428_9: single-PR diff allowlist");
  for (const s of [ACV_27_SCRIPT, ACV_28_SCRIPT]) assert.equal(git("diff --name-only origin/main -- " + s).trim(), "");
  results.EL428_9 = "PASS";
  console.log("EL428_9 PASS: honesty invariants hold; banned-term and escape-type scan clean; no protected path; scope " + (regressionMode ? "regression mode" : "exactly the 2 new M428 files"));

  // EL428_10: determinism.
  const d1 = m.m428PiecewiseLinearRegimePartitionerManifestSha256;
  assert.equal(d1, buildM428PiecewiseLinearRegimePartitionerManifest().m428PiecewiseLinearRegimePartitionerManifestSha256);
  const body: Record<string, unknown> = {};
  for (const k of Object.keys(m)) if (k !== "m428PiecewiseLinearRegimePartitionerManifestSha256") body[k] = (m as unknown as Record<string, unknown>)[k];
  assert.equal(d1, sha256Hex(canonicalJson(body)));
  results.EL428_10 = "PASS";
  console.log("EL428_10 PASS: deterministic m428PiecewiseLinearRegimePartitionerManifestSha256=" + d1);

  const passed = Object.values(results).filter((v) => v === "PASS").length;
  console.log(JSON.stringify({ milestone: "M428", checks: results, passed: passed + "/10", m428PiecewiseLinearRegimePartitionerManifestSha256: d1 }));
  console.log("RESULT: EL428_1-EL428_10 " + passed + "/10 PASS");
  assert.equal(passed, 10);
}

try {
  main();
} catch (err: unknown) {
  console.error(err);
  process.exit(1);
}
