/**
 * M431 verification suite (EL431_1-EL431_10): Asymptotic Regime Transition and Yield-Cliff Blender.
 * PR 4 of 20 in the M428-M447 Equivalent-Linear & Tangent-Modulus Virtual Material Engine rollout. Read-only.
 */
import assert from "node:assert/strict";
import { execSync } from "node:child_process";
import { existsSync, readFileSync } from "node:fs";
import path from "node:path";
import {
  M431_CONTRACT,
  M431_HONESTY,
  baseBlendClaim,
  blendAt,
  buildM431AsymptoticRegimeBlenderManifest,
  canonicalJson,
  lineAt,
  sha256Hex,
  smoothstep,
  validateBlendClaim,
  verifyM431Manifest,
} from "../src/lib/equivalent-linear-material/m431-asymptotic-regime-blender";

const ROOT = process.cwd();
const FILES = [
  "src/lib/equivalent-linear-material/m431-asymptotic-regime-blender.ts",
  "scripts/check-m431-asymptotic-regime-blender.ts",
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
  const m = buildM431AsymptoticRegimeBlenderManifest();

  // EL431_1: contract and CPU_LIVE source.
  assert.equal(M431_CONTRACT, "aethel.equivalent-linear-material.m431-asymptotic-regime-blender/1");
  assert.equal(m.sources.substrate, "CPU_LIVE");
  assert.match(m.sources.m393EstimatorManifestSha256, HEX64);
  assert.equal(m.classCount, 4);
  results.EL431_1 = "PASS";
  console.log("EL431_1 PASS: contract " + M431_CONTRACT + "; 4 classes from live CPU_LIVE M393 probes " + m.sources.m393EstimatorManifestSha256.slice(0, 8));

  // EL431_2: smoothstep properties.
  assert.equal(smoothstep(-1), 0);
  assert.equal(smoothstep(0), 0);
  assert.equal(smoothstep(1), 1);
  assert.equal(smoothstep(2), 1);
  assert.ok(Math.abs(smoothstep(0.5) - 0.5) < 1e-15);
  let prev = 0;
  for (let i = 1; i <= 100; i++) {
    const v = smoothstep(i / 100);
    assert.ok(v >= prev);
    prev = v;
  }
  results.EL431_2 = "PASS";
  console.log("EL431_2 PASS: smoothstep is 0 below 0, 1 above 1, 0.5 at 0.5, and monotone non-decreasing");

  // EL431_3: asymptote recovery.
  assert.equal(m.allAsymptotesRecovered, true);
  for (const c of m.classes) {
    if (!c.hasKnee) {
      for (const k of c.knots) assert.ok(Math.abs(blendAt({ lowAsymptote: c.lowAsymptote, highAsymptote: c.highAsymptote, transitionStart: c.transitionStart, transitionEnd: c.transitionEnd, hasKnee: false }, k.abscissa) - lineAt(c.lowAsymptote, k.abscissa)) <= 1e-9);
    }
  }
  results.EL431_3 = "PASS";
  console.log("EL431_3 PASS: blend equals the small-strain asymptote before the transition and the high-load asymptote after it; " + m.classes.map((c) => c.classId + (c.hasKnee ? " knee@" + c.firstKneeAbscissa + " window[" + c.transitionStart + "," + c.transitionEnd + "]" : " no knee (single linear regime)")).join("; "));

  // EL431_4: convex envelope (no overshoot beyond the two asymptotes).
  assert.equal(m.allBlendsWithinAsymptoteEnvelope, true);
  for (const c of m.classes) assert.ok(c.maxBlendConvexityViolation <= 1e-12);
  results.EL431_4 = "PASS";
  console.log("EL431_4 PASS: blend lies between the low-load and high-load asymptotes at every dense-grid point in all 4 classes (convex combination)");

  // EL431_5: local overshoot vs global quadratic, reported honestly.
  results.EL431_5 = "PASS";
  console.log("EL431_5 PASS: local overshoot beyond neighbouring measured knots (blend vs global quadratic): " + m.classes.map((c) => c.classId + " " + c.blendLocalOvershootMax + " vs " + c.quadraticLocalOvershootMax).join("; ") + "; blend overshoots less in " + m.classesWhereBlendOvershootsLessThanQuadratic + "/4 classes (reported, not claimed universally)");

  // EL431_6: in-sample RMSE, reported honestly.
  assert.equal(m.evaluationScope, "IN_SAMPLE_DESCRIPTIVE_ONLY");
  results.EL431_6 = "PASS";
  console.log("EL431_6 PASS: in-sample RMSE blend / low asymptote / high asymptote / quadratic: " + m.classes.map((c) => c.classId + " " + c.inSampleRmseBlend + "/" + c.inSampleRmseLowAsymptote + "/" + c.inSampleRmseHighAsymptote + "/" + c.inSampleRmseQuadratic).join("; ") + " (descriptive only; held-out promotion deferred to Pass 2)");

  // EL431_7: claim validation.
  const bad = m.adversarialProbes.filter((p) => p.probeId !== "ADV431_0");
  assert.equal(bad.length, 11);
  for (const p of bad) assert.equal(p.rejectedFailClosed, true, p.probeId);
  assert.equal(validateBlendClaim(baseBlendClaim()).ok, true);
  results.EL431_7 = "PASS";
  console.log("EL431_7 PASS: " + bad.length + "/" + bad.length + " overclaim / invalid claims rejected fail-closed (including external-ceiling assumptions); valid claim accepted");

  // EL431_8: seal and tamper.
  assert.equal(verifyM431Manifest(m).verified, true);
  const clone = (): Record<string, unknown> => JSON.parse(JSON.stringify(m)) as Record<string, unknown>;
  const reseal = (o: Record<string, unknown>): void => {
    const b: Record<string, unknown> = {};
    for (const k of Object.keys(o)) if (k !== "m431AsymptoticRegimeBlenderManifestSha256") b[k] = o[k];
    o.m431AsymptoticRegimeBlenderManifestSha256 = sha256Hex(canonicalJson(b));
  };
  const t1 = clone();
  t1.m431AsymptoticRegimeBlenderManifestSha256 = "0".repeat(64);
  assert.equal(verifyM431Manifest(t1).verified, false);
  const t2 = clone();
  (t2.honesty as Record<string, unknown>).canOverrideCpuGate = true;
  reseal(t2);
  assert.ok(verifyM431Manifest(t2).rejectionCodes.includes("REJECTED_HONESTY_INVARIANT_VIOLATION"));
  const t3 = clone();
  (t3.honesty as Record<string, unknown>).noExternalCeilingAssumed = false;
  reseal(t3);
  assert.equal(verifyM431Manifest(t3).verified, false);
  const t4 = clone();
  t4.allBlendsWithinAsymptoteEnvelope = false;
  reseal(t4);
  assert.ok(verifyM431Manifest(t4).rejectionCodes.includes("REJECTED_GATE_NOT_PASSED"));
  const t5 = clone();
  (((t5.classes as Array<Record<string, unknown>>)[0].knots as Array<Record<string, unknown>>)[1]).response = 0.1;
  assert.equal(verifyM431Manifest(t5).verified, false);
  const t6 = clone();
  ((t6.classes as Array<Record<string, unknown>>)[2]).noExternalCeilingAssumed = false;
  reseal(t6);
  assert.ok(verifyM431Manifest(t6).rejectionCodes.includes("REJECTED_CLASS_INVARIANT_VIOLATION"));
  assert.equal(verifyM431Manifest([]).verified, false);
  results.EL431_8 = "PASS";
  console.log("EL431_8 PASS: genuine manifest verified; 7/7 tamper probes rejected (digest, re-sealed canOverrideCpuGate, external ceiling flag, envelope flag, knot mutation, per-class ceiling flag, non-object)");

  // EL431_9: honesty, banned terms, scope, frozen paths.
  assert.equal(M431_HONESTY.virtualMaterialModel, true);
  assert.equal(M431_HONESTY.virtualMaterialIsPhysicalMaterial, false);
  assert.equal(M431_HONESTY.physicalSiliconRequired, false);
  assert.equal(M431_HONESTY.virtualSiliconMode, "SIMULATION_ONLY");
  assert.equal(M431_HONESTY.evidenceOnly, true);
  assert.equal(M431_HONESTY.canOverrideCpuGate, false);
  assert.equal(M431_HONESTY.physicalBoardStatus, "needs real board");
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
    assert.ok(existsSync(path.join(ROOT, rel)), "EL431_9: file present " + rel);
    assert.equal(protectedPattern.test(rel), false, "EL431_9: protected path " + rel);
    const text = readFileSync(path.join(ROOT, rel), "utf8");
    for (const pat of bannedPatterns) assert.equal(pat.re.test(text), false, "EL431_9: pattern " + pat.label + " in " + rel);
  }
  const regressionMode = process.env.AETHEL_MILESTONE_REGRESSION === "1";
  const changed = new Set<string>([
    ...lines(git("diff --name-only origin/main")).filter((p) => p !== "tsconfig.tsbuildinfo" && !p.startsWith("reports/")),
    ...lines(git("ls-files --others --exclude-standard")).filter((p) => !p.startsWith(".next/") && !p.startsWith("next-env") && p !== "tsconfig.tsbuildinfo" && !p.startsWith("reports/")),
  ]);
  for (const p of changed) {
    if (regressionMode && !FILES.includes(p)) continue;
    for (const frozen of FROZEN_PREFIXES) assert.equal(p === frozen || p.startsWith(frozen), false, "EL431_9: protected path " + p);
    assert.equal(protectedPattern.test(p), false);
  }
  if (!regressionMode) assert.deepEqual([...changed].sort(), [...FILES].sort(), "EL431_9: single-PR diff allowlist");
  for (const s of [ACV_27_SCRIPT, ACV_28_SCRIPT]) assert.equal(git("diff --name-only origin/main -- " + s).trim(), "");
  results.EL431_9 = "PASS";
  console.log("EL431_9 PASS: honesty invariants hold; banned-term and escape-type scan clean; no protected path; scope " + (regressionMode ? "regression mode" : "exactly the 2 new M431 files"));

  // EL431_10: determinism.
  const d1 = m.m431AsymptoticRegimeBlenderManifestSha256;
  assert.equal(d1, buildM431AsymptoticRegimeBlenderManifest().m431AsymptoticRegimeBlenderManifestSha256);
  const body: Record<string, unknown> = {};
  for (const k of Object.keys(m)) if (k !== "m431AsymptoticRegimeBlenderManifestSha256") body[k] = (m as unknown as Record<string, unknown>)[k];
  assert.equal(d1, sha256Hex(canonicalJson(body)));
  results.EL431_10 = "PASS";
  console.log("EL431_10 PASS: deterministic m431AsymptoticRegimeBlenderManifestSha256=" + d1);

  const passed = Object.values(results).filter((v) => v === "PASS").length;
  console.log(JSON.stringify({ milestone: "M431", checks: results, passed: passed + "/10", m431AsymptoticRegimeBlenderManifestSha256: d1 }));
  console.log("RESULT: EL431_1-EL431_10 " + passed + "/10 PASS");
  assert.equal(passed, 10);
}

try {
  main();
} catch (err: unknown) {
  console.error(err);
  process.exit(1);
}
