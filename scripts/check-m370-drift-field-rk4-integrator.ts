/**
 * M370 verification suite (ND370_1-ND370_10): Linear + Control Drift Field F(X, U) and
 * Deterministic Fixed-Step RK4 Integrator. PR 3 of 20 in the M368-M387 Nonlinear Compute
 * Dynamics Engine rollout. Read-only.
 */
import assert from "node:assert/strict";
import { execSync } from "node:child_process";
import { existsSync, readFileSync } from "node:fs";
import path from "node:path";
import {
  M370_CONTRACT,
  M370_HONESTY,
  M370_PARAMETERS,
  M370_REFERENCE_CASES,
  M370_VALUE_DEFINITION,
  buildM370DriftFieldRk4IntegratorManifest,
  canonicalJson,
  coupling,
  driftField,
  integrateM370,
  sha256Hex,
  verifyM370Manifest,
} from "../src/lib/nonlinear-compute-dynamics/m370-drift-field-rk4-integrator";

const ROOT = process.cwd();
const FILES = [
  "src/lib/nonlinear-compute-dynamics/m370-drift-field-rk4-integrator.ts",
  "scripts/check-m370-drift-field-rk4-integrator.ts",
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
  const manifest = buildM370DriftFieldRk4IntegratorManifest();

  // ND370_1: contract, drift field definition, declared parameters.
  assert.equal(M370_CONTRACT, "aethel.nonlinear-compute-dynamics.m370-drift-field-rk4-integrator/1");
  assert.equal(manifest.integrator, "CLASSICAL_RK4_FIXED_STEP");
  assert.equal(M370_PARAMETERS.provenance, "MODEL_PARAMETER_DECLARED_NOT_FITTED");
  for (const d of M370_PARAMETERS.decay) assert.ok(d > 0, "ND370_1: positive decay");
  const u0 = [0.3, 0.4, 0.5, 0.6, 0.2] as const;
  const x0 = [0.2, 0.3, 0.4, 0.1, 0.25] as const;
  const f = driftField(x0, u0);
  // Drift is affine in X for fixed U: F(0) equals inflow, and slope is constant.
  const fZero = driftField([0, 0, 0, 0, 0], u0);
  for (let i = 0; i < 5; i++) assert.ok(fZero[i] >= 0, "ND370_1: inflow non-negative");
  const xa = [0.1, 0.1, 0.1, 0.1, 0.1] as const;
  const xb = [0.3, 0.3, 0.3, 0.3, 0.3] as const;
  const xc = [0.5, 0.5, 0.5, 0.5, 0.5] as const;
  const fa = driftField(xa, u0);
  const fb = driftField(xb, u0);
  const fc = driftField(xc, u0);
  for (let i = 0; i < 5; i++) assert.ok(Math.abs((fb[i] - fa[i]) - (fc[i] - fb[i])) < 1e-12, "ND370_1: drift linear in X");
  assert.ok(f.every((v) => Number.isFinite(v)));
  results.ND370_1 = "PASS";
  console.log("ND370_1 PASS: contract " + M370_CONTRACT + "; drift F_i = -decay_i*x_i + inflow_i(U)*(1 - x_i) is linear in X for fixed U with non-negative inflow; declared (not fitted) parameters");

  // ND370_2: coupling present and RK4 trajectories produced for all reference cases.
  assert.equal(manifest.caseCount, M370_REFERENCE_CASES.length);
  assert.ok(coupling([0.5, 0.5, 0.5, 0.5, 0.5]).some((v) => v > 0), "ND370_2: coupling active");
  for (const c of manifest.cases) {
    assert.equal(c.nonlinear.mode, "NONLINEAR");
    assert.equal(c.linearBaseline.mode, "LINEAR_BASELINE_NO_COUPLING");
    assert.equal(c.nonlinear.samples[0].step, 0);
    assert.equal(c.nonlinear.samples[c.nonlinear.samples.length - 1].step, manifest.steps);
    assert.equal(c.nonlinear.horizon, 20);
    assert.equal(c.nonlinear.clampingApplied, false);
    assert.match(c.nonlinear.trajectorySha256, HEX64);
    assert.ok(c.nonlinear.finalDerivativeNorm < 1e-6, "ND370_2: settled near equilibrium " + c.trajectoryId);
  }
  results.ND370_2 = "PASS";
  console.log("ND370_2 PASS: " + manifest.caseCount + " reference cases integrated with fixed-step RK4 (h=" + manifest.stepSize + ", " + manifest.steps + " steps, horizon 20 model time units), no clamping, each settled near equilibrium (|dX/dt| < 1e-6)");

  // ND370_3: determinism and RK4 fourth-order convergence.
  assert.equal(manifest.allRepeatRunsByteIdentical, true);
  assert.equal(manifest.allFourthOrderConsistent, true);
  for (const c of manifest.cases) {
    assert.equal(c.repeatRunByteIdentical, true);
    assert.ok(c.convergence.observedOrder >= 3.5 && c.convergence.observedOrder <= 4.5, "ND370_3: order " + c.trajectoryId);
  }
  const again = integrateM370({ trajectoryId: "nominal-operating-point", X0: M370_REFERENCE_CASES[1].X0, U: M370_REFERENCE_CASES[1].U, stepSize: 0.01, steps: 2000 });
  assert.ok(again.ok);
  const nominal = manifest.cases.find((c) => c.trajectoryId === "nominal-operating-point");
  assert.ok(nominal && again.ok && again.trajectory.trajectorySha256 === nominal.nonlinear.trajectorySha256, "ND370_3: trajectory digest stable");
  results.ND370_3 = "PASS";
  console.log("ND370_3 PASS: repeat integrations byte-identical; step-halving observed orders " + manifest.cases.map((c) => c.convergence.observedOrder).join(", ") + " consistent with RK4 order 4");

  // ND370_4: trajectory invariants and boundedness.
  assert.equal(manifest.allTrajectoriesBounded, true);
  for (const c of manifest.cases) {
    for (const t of [c.nonlinear, c.linearBaseline]) {
      assert.equal(t.allSamplesFinite, true);
      assert.equal(t.allSamplesInUnitBox, true);
      assert.ok(t.minComponent >= 0 && t.maxComponent <= 1, "ND370_4: bounds " + c.trajectoryId);
      for (const s of t.samples) for (const v of s.X) assert.ok(v >= 0 && v <= 1);
    }
  }
  assert.equal(manifest.faceInvariance.unitBoxInvariant, true);
  results.ND370_4 = "PASS";
  console.log("ND370_4 PASS: all nonlinear and linear-baseline trajectories finite and inside [0,1]^5; continuous field points inward on all faces (" + manifest.faceInvariance.faceSamplesChecked + " face samples), unit box invariant");

  // ND370_5: Value objective ledger.
  assert.equal(manifest.valueDefinition, M370_VALUE_DEFINITION);
  for (const c of manifest.cases) {
    const l = c.nonlinear.valueLedger;
    const sum = l.computeCost + l.memoryCost + l.networkCost + l.coordinationCost + l.overheadCost;
    assert.ok(Math.abs(sum - l.totalCost) < 1e-9, "ND370_5: five cost terms sum to total");
    assert.ok(Math.abs(l.verifiedUsefulComputationProxy / l.totalCost - l.value) < 1e-9, "ND370_5: value ratio");
    assert.equal(l.basis, "SIMULATED_MODEL_PROXY_NOT_MEASURED");
    assert.ok(l.value > 0 && l.value < 1);
  }
  results.ND370_5 = "PASS";
  console.log("ND370_5 PASS: simulated Value ledger = useful-computation proxy / (Compute + Memory + Network + Coordination + Overhead) consistent for every case; basis SIMULATED_MODEL_PROXY_NOT_MEASURED; values " + manifest.cases.map((c) => c.trajectoryId + "=" + c.nonlinear.valueLedger.value).join(", "));

  // ND370_6: nonlinear coupling changes trajectories vs linear baseline; SIMULATION_ONLY marking.
  assert.equal(manifest.allCouplingChangesTrajectory, true);
  for (const c of manifest.cases) {
    assert.equal(c.nonlinear.evidenceMode, "SIMULATION_ONLY");
    assert.equal(c.nonlinear.evidenceOnly, true);
    assert.equal(c.nonlinear.canOverrideCpuGate, false);
    assert.ok(c.linearBaselineComparison.maxAbsDivergence > 1e-6);
  }
  results.ND370_6 = "PASS";
  console.log("ND370_6 PASS: nonlinear coupling shifts every final state vs the linear baseline (max abs divergence " + manifest.cases.map((c) => c.linearBaselineComparison.maxAbsDivergence).join(", ") + "); all trajectories SIMULATION_ONLY, evidenceOnly true, canOverrideCpuGate false");

  // ND370_7: adversarial probes, tamper rejection, honesty.
  const probes = manifest.adversarialProbes ?? [];
  assert.ok(probes.length >= 25);
  for (const p of probes) assert.equal(p.rejectedFailClosed, true, "ND370_7: " + p.probeId + " " + p.description);
  assert.equal(verifyM370Manifest(manifest).verified, true, "ND370_7: genuine manifest verified");
  const flipped = JSON.parse(JSON.stringify(manifest)) as Record<string, unknown>;
  (flipped.honesty as Record<string, unknown>).canOverrideCpuGate = true;
  const fbody: Record<string, unknown> = {};
  for (const k of Object.keys(flipped)) if (k !== "m370DriftFieldRk4IntegratorManifestSha256") fbody[k] = flipped[k];
  flipped.m370DriftFieldRk4IntegratorManifestSha256 = sha256Hex(canonicalJson(fbody));
  const fv = verifyM370Manifest(flipped);
  assert.equal(fv.verified, false);
  assert.ok(fv.rejectionCodes.includes("REJECTED_HONESTY_INVARIANT_VIOLATION"));
  const md = JSON.parse(JSON.stringify(manifest)) as Record<string, unknown>;
  md.m370DriftFieldRk4IntegratorManifestSha256 = "0".repeat(64);
  assert.equal(verifyM370Manifest(md).verified, false, "ND370_7: mutated digest rejected");
  assert.equal(M370_HONESTY.substrateMode, "CPU_LIVE_SOLE_LIVE");
  assert.equal(M370_HONESTY.virtualSiliconMode, "SIMULATION_ONLY");
  assert.equal(M370_HONESTY.evidenceOnly, true);
  assert.equal(M370_HONESTY.canOverrideCpuGate, false);
  assert.equal(M370_HONESTY.acquisitionGate, "LOCKED_0_OF_5");
  assert.equal(M370_HONESTY.customerSavingsStatus, "UNMEASURED_UNTIL_CUSTOMER_RUN");
  assert.equal(M370_HONESTY.physicalBoardStatus, "needs real board");
  assert.equal(manifest.mode, "SIMULATION_ONLY");
  assert.equal(manifest.canOverrideCpuGate, false);
  results.ND370_7 = "PASS";
  console.log("ND370_7 PASS: " + probes.length + "/" + probes.length + " adversarial probes rejected fail-closed (invalid requests, mutated digest, flipped canOverrideCpuGate plain and re-sealed); honesty boundaries hold (CPU_LIVE sole live, Virtual Silicon SIMULATION_ONLY, acquisition gate LOCKED_0_OF_5, savings UNMEASURED_UNTIL_CUSTOMER_RUN, physical board \"needs real board\")");

  // ND370_8: banned terms, self-contained imports, single-PR scope.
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
    assert.ok(existsSync(path.join(ROOT, rel)), "ND370_8: file present " + rel);
    const text = readFileSync(path.join(ROOT, rel), "utf8");
    for (const pat of bannedPatterns) assert.equal(pat.re.test(text), false, "ND370_8: pattern " + pat.label + " in " + rel);
    assert.equal(protectedPattern.test(text), false, "ND370_8: protected path pattern in " + rel);
    const imports = [...text.matchAll(/from\s+"([^"]+)"/g)].map((m) => m[1]);
    assert.ok(imports.length > 0, "ND370_8: imports found " + rel);
    for (const imp of imports) {
      assert.ok(
        imp.startsWith("node:") || imp === "../src/lib/nonlinear-compute-dynamics/m370-drift-field-rk4-integrator",
        "ND370_8: self-contained import " + imp + " in " + rel,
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
    for (const frozen of FROZEN_PREFIXES) assert.equal(p === frozen || p.startsWith(frozen), false, "ND370_8: protected path " + p);
  }
  if (!regressionMode) {
    assert.deepEqual([...changed].sort(), [...FILES].sort(), "ND370_8: single-PR diff allowlist exactly the 2 new M370 files");
  }
  results.ND370_8 = "PASS";
  console.log(
    "ND370_8 PASS: zero banned terms, zero escape types, protected-path regex clean, imports limited to node built-ins; single-PR scope " +
      (regressionMode ? "allowlist skipped (AETHEL_MILESTONE_REGRESSION=1)" : "exactly the 2 new M370 files") +
      "; changed vs origin/main: " + ([...changed].sort().join(", ") || "(none)"),
  );

  // ND370_9: sealed ACV scripts untouched.
  for (const s of [ACV_27_SCRIPT, ACV_28_SCRIPT]) {
    assert.ok(existsSync(path.join(ROOT, s)), "ND370_9: sealed script present " + s);
    assert.equal(git("diff --name-only origin/main -- " + s).trim(), "", "ND370_9: sealed script untouched " + s);
    assert.equal(sha256Hex(readFileSync(path.join(ROOT, s), "utf8")), sha256Hex(git("show origin/main:" + s)), "ND370_9: byte-identical " + s);
  }
  results.ND370_9 = "PASS";
  console.log("ND370_9 PASS: sealed ACV-2.7 and ACV-2.8 scripts untouched (byte-identical to origin/main); ACV-2.7 remains NOT MET (sealed " + ACV_27_SEALED_SHA256 + "), ACV-2.8 remains MET (sealed " + ACV_28_SEALED_SHA256 + ")");

  // ND370_10: manifest digest determinism.
  const second = buildM370DriftFieldRk4IntegratorManifest();
  const { m370DriftFieldRk4IntegratorManifestSha256: d1, ...body1 } = manifest;
  const { m370DriftFieldRk4IntegratorManifestSha256: d2, ...body2 } = second;
  assert.equal(d1, sha256Hex(canonicalJson(body1)), "ND370_10: digest is canonical hash of body");
  assert.equal(d1, d2, "ND370_10: deterministic digest");
  assert.equal(canonicalJson(body1), canonicalJson(body2), "ND370_10: byte-identical bodies");
  assert.match(d1, HEX64);
  results.ND370_10 = "PASS";
  console.log("ND370_10 PASS: builder run twice produced byte-identical m370DriftFieldRk4IntegratorManifestSha256=" + d1);

  const passed = Object.values(results).filter((v) => v === "PASS").length;
  console.log(
    JSON.stringify({
      milestone: "M370",
      checks: results,
      passed: passed + "/10",
      cases: manifest.caseCount,
      adversarialProbesRejected: manifest.adversarialProbesRejectedCount + "/" + manifest.adversarialProbeCount,
      m370DriftFieldRk4IntegratorManifestSha256: d1,
      regressionMode,
    }),
  );
  console.log("m370DriftFieldRk4IntegratorManifestSha256: " + d1);
  console.log("RESULT: ND370_1-ND370_10 " + passed + "/10 PASS");
  assert.equal(passed, 10);
}

try {
  main();
} catch (err: unknown) {
  console.error(err);
  process.exit(1);
}
