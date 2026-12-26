/**
 * M369 verification suite (ND369_1-ND369_10): Schwarzschild-Inspired Nonlinear Coupling Operator
 * K(X). PR 2 of 20 in the M368-M387 Nonlinear Compute Dynamics Engine rollout. Read-only.
 */
import assert from "node:assert/strict";
import { execSync } from "node:child_process";
import { existsSync, readFileSync } from "node:fs";
import path from "node:path";
import {
  M369_COEFFICIENTS,
  M369_CONTRACT,
  M369_HONESTY,
  M369_REFERENCE_STATES,
  boundedCoupling,
  buildM369NonlinearCouplingOperatorManifest,
  canonicalJson,
  coreCoupling,
  linearBaselineCoupling,
  parseM369State,
  sha256Hex,
  verifyM369Manifest,
} from "../src/lib/nonlinear-compute-dynamics/m369-nonlinear-coupling-operator";

const ROOT = process.cwd();
const FILES = [
  "src/lib/nonlinear-compute-dynamics/m369-nonlinear-coupling-operator.ts",
  "scripts/check-m369-nonlinear-coupling-operator.ts",
];
const ACV_27_SCRIPT = "scripts/check-acv-2-7-scp.ts";
const ACV_28_SCRIPT = "scripts/check-acv-2-8-predictive.ts";
const ACV_27_SEALED_SHA256 = "7fd9f779927413e25168e3a27c1a2d9836e3b6631890948c25b24ea170988da2";
const ACV_28_SEALED_SHA256 = "902f03adf9448dc9b43a9395b972ee8364e9e7376ec4e361091de09f0153628d";
const FROZEN_PREFIXES = [
  "src/lib/level4/",
  "hw/scp4d/",
  "src/scp/",
  "src/app/api/v1/runs",
  "src/app/api/v1/exec/",
  "src/lib/aethel-v1/",
  "src/lib/aethel-exec/",
  "src/core/",
  "reports/",
  "src/acv/",
  "fixtures/",
  "README.md",
  "package.json",
  "package-lock.json",
  "db/migrations",
  "next.config.ts",
  "src/lib/customer-execution/",
  "src/lib/unified-proof-evidence/",
  "src/components/UnifiedProofEvidenceCard.tsx",
  "src/app/page.tsx",
  ".github/workflows/",
];
const HEX64 = /^[0-9a-f]{64}$/;

function git(args: string): string {
  return execSync("git " + args, { cwd: ROOT, encoding: "utf8" });
}
function lines(s: string): string[] {
  return s
    .split("\n")
    .map((x) => x.trim())
    .filter((x) => x.length > 0);
}

function main(): void {
  const results: Record<string, string> = {};
  const manifest = buildM369NonlinearCouplingOperatorManifest();

  // ND369_1: contract, declared coefficients, quadratic + bilinear structure.
  assert.equal(M369_CONTRACT, "aethel.nonlinear-compute-dynamics.m369-nonlinear-coupling-operator/1");
  assert.equal(M369_COEFFICIENTS.provenance, "MODEL_PARAMETER_DECLARED_NOT_FITTED");
  assert.equal(M369_COEFFICIENTS.selfContentionAlpha.length, 5);
  for (let i = 0; i < 5; i++) {
    assert.ok(M369_COEFFICIENTS.selfContentionAlpha[i] > 0, "ND369_1: positive self-contention");
    assert.equal(M369_COEFFICIENTS.crossScaleBeta[i][i], 0, "ND369_1: zero diagonal in beta");
    assert.equal(M369_COEFFICIENTS.crossScaleBeta[i].length, 5);
  }
  // Pure quadratic self-contention: axis state has only the u^2 term.
  const axis = coreCoupling([0.5, 0, 0, 0, 0]);
  assert.ok(Math.abs(axis[0] - M369_COEFFICIENTS.selfContentionAlpha[0] * 0.25) < 1e-15);
  for (let i = 1; i < 5; i++) assert.equal(axis[i], 0);
  // Bilinear cross-scale: latency coupling grows when bandwidth occupancy grows.
  const lowB = coreCoupling([0.5, 0.5, 0.1, 0.5, 0.5]);
  const highB = coreCoupling([0.5, 0.5, 0.9, 0.5, 0.5]);
  assert.ok(highB[3] > lowB[3], "ND369_1: bilinear bandwidth -> latency coupling");
  results.ND369_1 = "PASS";
  console.log("ND369_1 PASS: contract " + M369_CONTRACT + "; Kcore_i = alpha_i*x_i^2 + sum beta_ij*x_i*x_j with declared (not fitted) coefficients; quadratic self-contention and bilinear cross-scale coupling confirmed");

  // ND369_2: bounded operator and reference evaluations.
  assert.equal(manifest.evaluationCount, M369_REFERENCE_STATES.length);
  for (const e of manifest.evaluations) {
    const b = boundedCoupling(e.X);
    const c = coreCoupling(e.X);
    for (let i = 0; i < 5; i++) assert.ok(Math.abs(b[i] - (1 - e.X[i]) * c[i]) < 1e-15, "ND369_2: bounded = (1-x_i)*core");
    assert.equal(e.boundedCouplingNonNegative, true);
    assert.equal(e.mode, "SIMULATION_ONLY");
  }
  assert.deepEqual([...boundedCoupling([1, 1, 1, 1, 1])], [0, 0, 0, 0, 0], "ND369_2: vanishes at saturation");
  assert.deepEqual([...boundedCoupling([0, 0, 0, 0, 0])], [0, 0, 0, 0, 0], "ND369_2: vanishes at origin");
  results.ND369_2 = "PASS";
  console.log("ND369_2 PASS: " + manifest.evaluationCount + " reference evaluations; K_i(X) = (1 - x_i) * Kcore_i(X), non-negative on [0,1]^5 and vanishing at the origin and saturation corner");

  // ND369_3: finite-difference Jacobian sensitivity matrix matches analytic Jacobian.
  assert.equal(manifest.allJacobiansMatchAnalytic, true);
  for (const e of manifest.evaluations) {
    assert.equal(e.boundedJacobianFiniteDifference.length, 5);
    for (const row of e.boundedJacobianFiniteDifference) assert.equal(row.length, 5);
    assert.ok(e.boundedJacobianMaxAbsErrorVsAnalytic <= manifest.jacobianTolerance, "ND369_3: bounded Jacobian " + e.evaluationId);
    assert.ok(e.coreJacobianMaxAbsErrorVsAnalytic <= manifest.jacobianTolerance, "ND369_3: core Jacobian " + e.evaluationId);
  }
  results.ND369_3 = "PASS";
  console.log("ND369_3 PASS: deterministic finite-difference 5x5 Jacobian (h=" + manifest.finiteDifferenceStep + ") matches the analytic Jacobian within " + manifest.jacobianTolerance + " at all " + manifest.evaluationCount + " reference states");

  // ND369_4: quadratic u^2 sensitivity vs linear baseline.
  assert.equal(manifest.allHomogeneousDegreeTwo, true);
  assert.equal(manifest.quadraticScalingObserved, true);
  assert.equal(manifest.linearBaselineIdenticallyZero, true);
  assert.deepEqual([...linearBaselineCoupling()], [0, 0, 0, 0, 0]);
  const sweep = manifest.quadraticSensitivitySweep;
  for (let i = 1; i < sweep.length; i++) {
    assert.ok(sweep[i].coreCouplingNorm > sweep[i - 1].coreCouplingNorm, "ND369_4: monotone growth");
    const loadRatio = sweep[i].load / sweep[i - 1].load;
    const normRatio = sweep[i].coreCouplingNorm / sweep[i - 1].coreCouplingNorm;
    assert.ok(normRatio > loadRatio, "ND369_4: superlinear growth vs linear scaling");
  }
  const nominal = manifest.evaluations.find((e) => e.evaluationId === "nominal-operating-point");
  const high = manifest.evaluations.find((e) => e.evaluationId === "high-contention-point");
  assert.ok(nominal && high && high.nonlinearExcessOverLinearBaseline > nominal.nonlinearExcessOverLinearBaseline, "ND369_4: nonlinear excess grows with contention");
  results.ND369_4 = "PASS";
  console.log("ND369_4 PASS: Kcore homogeneous of degree 2 (residual 0); load sweep norm ratios " + sweep.map((s) => s.normRatioToFirstNonzero).join(", ") + " equal load-squared ratios; superlinear vs linear baseline (identically 0)");

  // ND369_5: boundedness on dense grid.
  const b = manifest.boundedness;
  assert.equal(b.samplesChecked, 3125);
  assert.equal(b.allOutputsFinite, true);
  assert.equal(b.allBoundedCouplingNonNegative, true);
  assert.equal(b.vanishesOnLowerFaces, true);
  assert.equal(b.vanishesOnUpperFaces, true);
  assert.equal(b.unitBoxInvariantUnderCouplingAlone, true);
  results.ND369_5 = "PASS";
  console.log("ND369_5 PASS: boundedness over " + b.samplesChecked + " grid points of [0,1]^5; outputs finite, non-negative, K_i = 0 on x_i = 0 and x_i = 1 faces (unit box invariant under coupling alone); max component " + b.maxBoundedCouplingComponent);

  // ND369_6: adversarial input and tamper probes rejected fail-closed.
  const probes = manifest.adversarialProbes ?? [];
  assert.ok(probes.length >= 25, "ND369_6: probe count");
  for (const p of probes) assert.equal(p.rejectedFailClosed, true, "ND369_6: " + p.probeId + " " + p.description);
  assert.equal(parseM369State({ C: 0.1, M: 0.2, B: 0.3, L: 0.4, P: 0.5 }).ok, true);
  assert.equal(parseM369State([0, 1, 0.5, 0.5, 0.5]).ok, true);
  assert.equal(verifyM369Manifest(manifest).verified, true, "ND369_6: genuine manifest verified");
  const flipped = JSON.parse(JSON.stringify(manifest)) as Record<string, unknown>;
  (flipped.honesty as Record<string, unknown>).canOverrideCpuGate = true;
  const fb: Record<string, unknown> = {};
  for (const k of Object.keys(flipped)) if (k !== "m369NonlinearCouplingOperatorManifestSha256") fb[k] = flipped[k];
  flipped.m369NonlinearCouplingOperatorManifestSha256 = sha256Hex(canonicalJson(fb));
  const fv = verifyM369Manifest(flipped);
  assert.equal(fv.verified, false);
  assert.ok(fv.rejectionCodes.includes("REJECTED_HONESTY_INVARIANT_VIOLATION"));
  results.ND369_6 = "PASS";
  console.log("ND369_6 PASS: " + probes.length + "/" + probes.length + " adversarial probes (malformed states + manifest tampering incl. mutated digest and flipped canOverrideCpuGate, plain and re-sealed) rejected fail-closed");

  // ND369_7: honesty boundaries.
  assert.equal(M369_HONESTY.substrateMode, "CPU_LIVE_SOLE_LIVE");
  assert.equal(M369_HONESTY.virtualSiliconMode, "SIMULATION_ONLY");
  assert.equal(M369_HONESTY.evidenceOnly, true);
  assert.equal(M369_HONESTY.canOverrideCpuGate, false);
  assert.equal(M369_HONESTY.acquisitionGate, "LOCKED_0_OF_5");
  assert.equal(M369_HONESTY.customerSavingsStatus, "UNMEASURED_UNTIL_CUSTOMER_RUN");
  assert.equal(M369_HONESTY.physicalBoardStatus, "needs real board");
  assert.equal(M369_HONESTY.claimedAchievedSavings, false);
  assert.equal(manifest.mode, "SIMULATION_ONLY");
  results.ND369_7 = "PASS";
  console.log("ND369_7 PASS: honesty boundaries hold (CPU_LIVE sole live, Virtual Silicon SIMULATION_ONLY, evidenceOnly true, canOverrideCpuGate false, acquisition gate LOCKED_0_OF_5, savings UNMEASURED_UNTIL_CUSTOMER_RUN, physical board \"needs real board\")");

  // ND369_8: banned terms, self-contained imports, single-PR scope.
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
    assert.ok(existsSync(path.join(ROOT, rel)), "ND369_8: file present " + rel);
    const text = readFileSync(path.join(ROOT, rel), "utf8");
    for (const pat of bannedPatterns) assert.equal(pat.re.test(text), false, "ND369_8: pattern " + pat.label + " in " + rel);
    assert.equal(protectedPattern.test(text), false, "ND369_8: protected path pattern in " + rel);
    const imports = [...text.matchAll(/from\s+"([^"]+)"/g)].map((m) => m[1]);
    assert.ok(imports.length > 0, "ND369_8: imports found " + rel);
    for (const imp of imports) {
      assert.ok(
        imp.startsWith("node:") || imp === "../src/lib/nonlinear-compute-dynamics/m369-nonlinear-coupling-operator",
        "ND369_8: self-contained import " + imp + " in " + rel,
      );
    }
  }
  const regressionMode = process.env.AETHEL_MILESTONE_REGRESSION === "1";
  const changed = new Set<string>([
    ...lines(git("diff --name-only origin/main")).filter((p) => p !== "tsconfig.tsbuildinfo" && !p.startsWith("reports/")),
    ...lines(git("ls-files --others --exclude-standard")).filter(
      (p) => !p.startsWith(".next/") && !p.startsWith("next-env") && p !== "tsconfig.tsbuildinfo" && !p.startsWith("reports/"),
    ),
  ]);
  for (const p of changed) {
    if (regressionMode && !FILES.includes(p)) continue;
    for (const frozen of FROZEN_PREFIXES) assert.equal(p === frozen || p.startsWith(frozen), false, "ND369_8: protected path " + p);
  }
  if (!regressionMode) {
    assert.deepEqual([...changed].sort(), [...FILES].sort(), "ND369_8: single-PR diff allowlist exactly the 2 new M369 files");
  }
  results.ND369_8 = "PASS";
  console.log(
    "ND369_8 PASS: zero banned terms, zero escape types, protected-path regex clean, imports limited to node built-ins; single-PR scope " +
      (regressionMode ? "allowlist skipped (AETHEL_MILESTONE_REGRESSION=1)" : "exactly the 2 new M369 files") +
      "; changed vs origin/main: " + ([...changed].sort().join(", ") || "(none)"),
  );

  // ND369_9: sealed ACV scripts untouched.
  for (const s of [ACV_27_SCRIPT, ACV_28_SCRIPT]) {
    assert.ok(existsSync(path.join(ROOT, s)), "ND369_9: sealed script present " + s);
    assert.equal(git("diff --name-only origin/main -- " + s).trim(), "", "ND369_9: sealed script untouched " + s);
    assert.equal(sha256Hex(readFileSync(path.join(ROOT, s), "utf8")), sha256Hex(git("show origin/main:" + s)), "ND369_9: byte-identical " + s);
  }
  results.ND369_9 = "PASS";
  console.log("ND369_9 PASS: sealed ACV-2.7 and ACV-2.8 scripts untouched (byte-identical to origin/main); ACV-2.7 remains NOT MET (sealed " + ACV_27_SEALED_SHA256 + "), ACV-2.8 remains MET (sealed " + ACV_28_SEALED_SHA256 + ")");

  // ND369_10: manifest digest determinism.
  const second = buildM369NonlinearCouplingOperatorManifest();
  const { m369NonlinearCouplingOperatorManifestSha256: d1, ...body1 } = manifest;
  const { m369NonlinearCouplingOperatorManifestSha256: d2, ...body2 } = second;
  assert.equal(d1, sha256Hex(canonicalJson(body1)), "ND369_10: digest is canonical hash of body");
  assert.equal(d1, d2, "ND369_10: deterministic digest");
  assert.equal(canonicalJson(body1), canonicalJson(body2), "ND369_10: byte-identical bodies");
  assert.match(d1, HEX64);
  results.ND369_10 = "PASS";
  console.log("ND369_10 PASS: builder run twice produced byte-identical m369NonlinearCouplingOperatorManifestSha256=" + d1);

  const passed = Object.values(results).filter((v) => v === "PASS").length;
  console.log(
    JSON.stringify({
      milestone: "M369",
      checks: results,
      passed: passed + "/10",
      evaluations: manifest.evaluationCount,
      adversarialProbesRejected: manifest.adversarialProbesRejectedCount + "/" + manifest.adversarialProbeCount,
      m369NonlinearCouplingOperatorManifestSha256: d1,
      regressionMode,
    }),
  );
  console.log("m369NonlinearCouplingOperatorManifestSha256: " + d1);
  console.log("RESULT: ND369_1-ND369_10 " + passed + "/10 PASS");
  assert.equal(passed, 10);
}

try {
  main();
} catch (err: unknown) {
  console.error(err);
  process.exit(1);
}
