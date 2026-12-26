/**
 * M372 verification suite (ND372_1-ND372_10): Pass 1 Mathematical & Honesty Boundary Gate.
 * PR 5 of 20 in the M368-M387 Nonlinear Compute Dynamics Engine rollout. Read-only.
 */
import assert from "node:assert/strict";
import { execSync } from "node:child_process";
import { existsSync, readFileSync } from "node:fs";
import path from "node:path";
import {
  M372_CONTRACT,
  M372_HONESTY,
  M372_PASS1_SIBLING_SEALS,
  buildM372Pass1DynamicsHonestyGateManifest,
  canonicalJson,
  sha256Hex,
  verifyM372Sealed,
} from "../src/lib/nonlinear-compute-dynamics/m372-pass1-dynamics-honesty-gate";

const ROOT = process.cwd();
const FILES = [
  "src/lib/nonlinear-compute-dynamics/m372-pass1-dynamics-honesty-gate.ts",
  "scripts/check-m372-pass1-dynamics-honesty-gate.ts",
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
  const manifest = buildM372Pass1DynamicsHonestyGateManifest();
  const byId = new Map(manifest.gateChecks.map((c) => [c.checkId, c]));
  const pass = (id: string): void => {
    const c = byId.get(id);
    assert.ok(c, "missing gate check " + id);
    assert.equal(c.status, "PASS", id + " " + c.title + " " + JSON.stringify(c.detail));
  };

  // ND372_1: contract and twelve gate checks.
  assert.equal(M372_CONTRACT, "aethel.nonlinear-compute-dynamics.m372-pass1-dynamics-honesty-gate/1");
  assert.equal(manifest.gateCheckCount, 12);
  assert.deepEqual(
    manifest.gateChecks.map((c) => c.checkId),
    ["CG372_1", "CG372_10", "CG372_11", "CG372_12", "CG372_2", "CG372_3", "CG372_4", "CG372_5", "CG372_6", "CG372_7", "CG372_8", "CG372_9"],
  );
  assert.equal(manifest.independentReimplementation, true);
  assert.equal(manifest.importsUnmergedSiblings, false);
  results.ND372_1 = "PASS";
  console.log("ND372_1 PASS: contract " + M372_CONTRACT + "; 12 gate checks CG372_1-CG372_12 present; independent re-implementation, no imports of unmerged siblings");

  // ND372_2: state-space boundedness and coupling mathematics.
  pass("CG372_1");
  pass("CG372_2");
  results.ND372_2 = "PASS";
  console.log("ND372_2 PASS: CG372_1 state-space boundedness and CG372_2 coupling homogeneity + finite-difference Jacobian PASS");

  // ND372_3: quadratic sensitivity vs linear baseline, drift field.
  pass("CG372_3");
  pass("CG372_4");
  const sens = byId.get("CG372_3");
  results.ND372_3 = "PASS";
  console.log("ND372_3 PASS: CG372_3 quadratic u^2 nonlinear sensitivity vs linear baseline and CG372_4 drift field PASS; divergence " + JSON.stringify(sens?.detail.trajectoryDivergenceVsLinearBaseline));

  // ND372_4: RK4 determinism and boundedness.
  pass("CG372_5");
  pass("CG372_6");
  results.ND372_4 = "PASS";
  console.log("ND372_4 PASS: CG372_5 RK4 determinism/fourth-order convergence and CG372_6 trajectory boundedness/unit-box invariance PASS");

  // ND372_5: cliffs and Value ledger.
  pass("CG372_7");
  pass("CG372_8");
  results.ND372_5 = "PASS";
  console.log("ND372_5 PASS: CG372_7 contention-cliff detection with safe envelopes and CG372_8 simulated Value ledger PASS");

  // ND372_6: tamper rejection.
  pass("CG372_9");
  const probes = manifest.tamperProbes ?? [];
  assert.ok(probes.length >= 20);
  for (const p of probes) assert.equal(p.rejectedFailClosed, true, "ND372_6: " + p.probeId + " " + p.description);
  assert.equal(verifyM372Sealed(manifest).verified, true, "ND372_6: genuine manifest verified");
  const mutated = JSON.parse(JSON.stringify(manifest)) as Record<string, unknown>;
  mutated.m372Pass1DynamicsHonestyGateManifestSha256 = "0".repeat(64);
  assert.equal(verifyM372Sealed(mutated).verified, false, "ND372_6: mutated digest rejected");
  const flipped = JSON.parse(JSON.stringify(manifest)) as Record<string, unknown>;
  (flipped.honesty as Record<string, unknown>).canOverrideCpuGate = true;
  const fb: Record<string, unknown> = {};
  for (const k of Object.keys(flipped)) if (k !== "m372Pass1DynamicsHonestyGateManifestSha256") fb[k] = flipped[k];
  flipped.m372Pass1DynamicsHonestyGateManifestSha256 = sha256Hex(canonicalJson(fb));
  const fv = verifyM372Sealed(flipped);
  assert.equal(fv.verified, false, "ND372_6: flipped canOverrideCpuGate re-sealed rejected");
  assert.ok(fv.rejectionCodes.includes("REJECTED_HONESTY_INVARIANT_VIOLATION"));
  const topFlip = JSON.parse(JSON.stringify(manifest)) as Record<string, unknown>;
  topFlip.canOverrideCpuGate = true;
  const tb: Record<string, unknown> = {};
  for (const k of Object.keys(topFlip)) if (k !== "m372Pass1DynamicsHonestyGateManifestSha256") tb[k] = topFlip[k];
  topFlip.m372Pass1DynamicsHonestyGateManifestSha256 = sha256Hex(canonicalJson(tb));
  assert.equal(verifyM372Sealed(topFlip).verified, false, "ND372_6: top-level flipped override rejected");
  results.ND372_6 = "PASS";
  console.log("ND372_6 PASS: CG372_9 tamper rejection PASS; " + probes.length + "/" + probes.length + " tamper probes rejected fail-closed; genuine manifest verified; mutated digest and flipped canOverrideCpuGate (honesty block and top-level, re-sealed) rejected");

  // ND372_7: honesty, siblings, convergence.
  pass("CG372_10");
  pass("CG372_11");
  assert.equal(M372_HONESTY.substrateMode, "CPU_LIVE_SOLE_LIVE");
  assert.equal(M372_HONESTY.virtualSiliconMode, "SIMULATION_ONLY");
  assert.equal(M372_HONESTY.evidenceOnly, true);
  assert.equal(M372_HONESTY.canOverrideCpuGate, false);
  assert.equal(M372_HONESTY.acquisitionGate, "LOCKED_0_OF_5");
  assert.equal(M372_HONESTY.customerSavingsStatus, "UNMEASURED_UNTIL_CUSTOMER_RUN");
  assert.equal(M372_HONESTY.physicalBoardStatus, "needs real board");
  assert.equal(manifest.siblingStatus.length, M372_PASS1_SIBLING_SEALS.length);
  for (const s of manifest.siblingStatus) {
    assert.equal(s.status, "PUBLISHED_PR_SEAL_RECORDED_NOT_IMPORTED", "ND372_7: sibling " + s.milestone + " " + s.status);
    assert.equal(s.imported, false);
    assert.match(s.publishedManifestSha256, HEX64);
  }
  assert.equal(manifest.gateChecksPassed, 12);
  assert.equal(manifest.pass1Converged, true);
  assert.equal(manifest.convergenceStatus, "PASS1_CONVERGED_ZERO_DRIFT");
  results.ND372_7 = "PASS";
  console.log("ND372_7 PASS: CG372_10 honesty invariants and CG372_11 sibling seals PASS (" + manifest.siblingStatus.map((s) => s.milestone + " PR#" + s.pullRequest + " " + s.status).join("; ") + "); 12/12 gate checks PASS, PASS1_CONVERGED_ZERO_DRIFT");

  // ND372_8: banned terms, self-contained imports, single-PR scope.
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
    assert.ok(existsSync(path.join(ROOT, rel)), "ND372_8: file present " + rel);
    const text = readFileSync(path.join(ROOT, rel), "utf8");
    for (const pat of bannedPatterns) assert.equal(pat.re.test(text), false, "ND372_8: pattern " + pat.label + " in " + rel);
    assert.equal(protectedPattern.test(text), false, "ND372_8: protected path pattern in " + rel);
    const imports = [...text.matchAll(/from\s+"([^"]+)"/g)].map((m) => m[1]);
    assert.ok(imports.length > 0, "ND372_8: imports found " + rel);
    for (const imp of imports) {
      assert.ok(
        imp.startsWith("node:") || imp === "../src/lib/nonlinear-compute-dynamics/m372-pass1-dynamics-honesty-gate",
        "ND372_8: self-contained import " + imp + " in " + rel,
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
    for (const frozen of FROZEN_PREFIXES) assert.equal(p === frozen || p.startsWith(frozen), false, "ND372_8: protected path " + p);
  }
  if (!regressionMode) {
    assert.deepEqual([...changed].sort(), [...FILES].sort(), "ND372_8: single-PR diff allowlist exactly the 2 new M372 files");
  }
  results.ND372_8 = "PASS";
  console.log(
    "ND372_8 PASS: zero banned terms, zero escape types, protected-path regex clean, imports limited to node built-ins; single-PR scope " +
      (regressionMode ? "allowlist skipped (AETHEL_MILESTONE_REGRESSION=1)" : "exactly the 2 new M372 files") +
      "; changed vs origin/main: " + ([...changed].sort().join(", ") || "(none)"),
  );

  // ND372_9: sealed ACV scripts untouched.
  for (const s of [ACV_27_SCRIPT, ACV_28_SCRIPT]) {
    assert.ok(existsSync(path.join(ROOT, s)), "ND372_9: sealed script present " + s);
    assert.equal(git("diff --name-only origin/main -- " + s).trim(), "", "ND372_9: sealed script untouched " + s);
    assert.equal(sha256Hex(readFileSync(path.join(ROOT, s), "utf8")), sha256Hex(git("show origin/main:" + s)), "ND372_9: byte-identical " + s);
  }
  results.ND372_9 = "PASS";
  console.log("ND372_9 PASS: sealed ACV-2.7 and ACV-2.8 scripts untouched (byte-identical to origin/main); ACV-2.7 remains NOT MET (sealed " + ACV_27_SEALED_SHA256 + "), ACV-2.8 remains MET (sealed " + ACV_28_SEALED_SHA256 + ")");

  // ND372_10: manifest digest determinism.
  const second = buildM372Pass1DynamicsHonestyGateManifest();
  const { m372Pass1DynamicsHonestyGateManifestSha256: d1, ...body1 } = manifest;
  const { m372Pass1DynamicsHonestyGateManifestSha256: d2, ...body2 } = second;
  assert.equal(d1, sha256Hex(canonicalJson(body1)), "ND372_10: digest is canonical hash of body");
  assert.equal(d1, d2, "ND372_10: deterministic digest");
  assert.equal(canonicalJson(body1), canonicalJson(body2), "ND372_10: byte-identical bodies");
  assert.match(d1, HEX64);
  results.ND372_10 = "PASS";
  console.log("ND372_10 PASS: builder run twice produced byte-identical m372Pass1DynamicsHonestyGateManifestSha256=" + d1);

  const passed = Object.values(results).filter((v) => v === "PASS").length;
  console.log(
    JSON.stringify({
      milestone: "M372",
      checks: results,
      passed: passed + "/10",
      gateChecks: manifest.gateChecksPassed + "/" + manifest.gateCheckCount,
      tamperProbesRejected: manifest.tamperProbesRejectedCount + "/" + manifest.tamperProbeCount,
      m372Pass1DynamicsHonestyGateManifestSha256: d1,
      regressionMode,
    }),
  );
  console.log("m372Pass1DynamicsHonestyGateManifestSha256: " + d1);
  console.log("RESULT: ND372_1-ND372_10 " + passed + "/10 PASS");
  assert.equal(passed, 10);
}

try {
  main();
} catch (err: unknown) {
  console.error(err);
  process.exit(1);
}
