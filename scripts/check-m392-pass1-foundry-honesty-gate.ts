/**
 * M392 verification suite (NF392_1-NF392_10): Pass 1 Multiscale Foundry & Virtual-Material Honesty Gate.
 * PR 5 of 20 in the M388-M407 Multiscale Nonlinear Foundry Dynamics & Virtual Material Engine rollout. Read-only.
 */
import assert from "node:assert/strict";
import { execSync } from "node:child_process";
import { existsSync, readFileSync } from "node:fs";
import path from "node:path";
import {
  M392_CONTRACT,
  M392_HONESTY,
  M392_PASS1_SIBLING_SEALS,
  buildM392Pass1FoundryHonestyGateManifest,
  canonicalJson,
  sha256Hex,
  verifyM392Sealed,
} from "../src/lib/nonlinear-foundry/m392-pass1-foundry-honesty-gate";

const ROOT = process.cwd();
const FILES = [
  "src/lib/nonlinear-foundry/m392-pass1-foundry-honesty-gate.ts",
  "scripts/check-m392-pass1-foundry-honesty-gate.ts",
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
  const m = buildM392Pass1FoundryHonestyGateManifest();
  const byId = new Map(m.gateChecks.map((c) => [c.checkId, c]));
  const pass = (id: string): void => {
    const c = byId.get(id);
    assert.ok(c, "missing gate check " + id);
    assert.equal(c.status, "PASS", id + " " + c.title + " " + JSON.stringify(c.detail));
  };

  // NF392_1: contract and 12 gate checks.
  assert.equal(M392_CONTRACT, "aethel.nonlinear-foundry.m392-pass1-foundry-honesty-gate/1");
  assert.equal(m.gateCheckCount, 12);
  assert.deepEqual(m.gateChecks.map((c) => c.checkId), ["FG392_1", "FG392_2", "FG392_3", "FG392_4", "FG392_5", "FG392_6", "FG392_7", "FG392_8", "FG392_9", "FG392_10", "FG392_11", "FG392_12"]);
  assert.equal(m.independentReimplementation, true);
  assert.equal(m.importsUnmergedSiblings, false);
  results.NF392_1 = "PASS";
  console.log("NF392_1 PASS: contract " + M392_CONTRACT + "; 12 gate checks FG392_1-FG392_12; independent re-implementation, no imports of unmerged siblings M388-M391");

  // NF392_2: boundedness.
  pass("FG392_1");
  pass("FG392_3");
  results.NF392_2 = "PASS";
  console.log("NF392_2 PASS: FG392_1 foundry-coupled equations (15 entries, 45 bounded deterministic trajectories) and FG392_3 Black Matter material (15 tensors) PASS");

  // NF392_3: multiscale flux conservation.
  pass("FG392_2");
  assert.equal(m.multiscaleCoupling.fluxConservationHolds, true);
  results.NF392_3 = "PASS";
  console.log("NF392_3 PASS: FG392_2 CELL -> CLUSTER -> GLOBAL bounded, bidirectional flux observed, flux conservation holds (max net flux across tiers " + m.multiscaleCoupling.maxNetFluxAcrossTiers + ")");

  // NF392_4: Black Energy from CPU_LIVE surface.
  pass("FG392_4");
  assert.equal(m.blackEnergy.sourceVerified, true);
  results.NF392_4 = "PASS";
  console.log("NF392_4 PASS: FG392_4 Black Energy derived from verified live CPU_LIVE M373 surface " + m.blackEnergy.sourceObservationManifestSha256.slice(0, 8) + "; " + m.blackEnergy.recordCount + " records bounded; mean endogenous Black Energy " + m.blackEnergy.meanEndogenousBlackEnergy);

  // NF392_5: virtual material, no ceiling, no override.
  pass("FG392_5");
  pass("FG392_6");
  pass("FG392_7");
  results.NF392_5 = "PASS";
  console.log("NF392_5 PASS: FG392_5 virtualMaterialModel true, FG392_6 noExternalCeilingAssumed true, FG392_7 canOverrideCpuGate false and evidenceOnly true");

  // NF392_6: overclaims and tamper.
  pass("FG392_8");
  pass("FG392_9");
  assert.equal(m.overclaimProbesRejected, m.overclaimProbeCount);
  assert.equal(m.tamperProbesRejectedCount, m.tamperProbeCount);
  assert.ok(m.tamperProbeCount >= 20);
  assert.equal(verifyM392Sealed(m).verified, true);
  for (const p of m.tamperProbes.filter((x) => ["TP392_1", "TP392_2", "TP392_3", "TP392_4", "TP392_5", "TP392_6", "TP392_7", "TP392_8", "TP392_9"].includes(x.probeId))) {
    assert.ok(p.rejectionCodes.includes("REJECTED_HONESTY_INVARIANT_VIOLATION"), p.probeId);
  }
  results.NF392_6 = "PASS";
  console.log("NF392_6 PASS: FG392_8 " + m.overclaimProbesRejected + "/" + m.overclaimProbeCount + " physical-silicon / ceiling / override overclaims rejected; FG392_9 " + m.tamperProbesRejectedCount + "/" + m.tamperProbeCount + " tamper probes rejected fail-closed; genuine manifest verified");

  // NF392_7: honesty, siblings, convergence.
  pass("FG392_10");
  pass("FG392_11");
  assert.equal(M392_HONESTY.substrateMode, "CPU_LIVE_SOLE_LIVE");
  assert.equal(M392_HONESTY.virtualSiliconMode, "SIMULATION_ONLY");
  assert.equal(M392_HONESTY.canOverrideCpuGate, false);
  assert.equal(M392_HONESTY.physicalBoardStatus, "needs real board");
  assert.equal(m.siblingStatus.length, M392_PASS1_SIBLING_SEALS.length);
  for (const s of m.siblingStatus) {
    assert.equal(s.imported, false);
    assert.equal(s.status, "PUBLISHED_PR_SEAL_RECORDED_NOT_IMPORTED");
    assert.match(s.publishedManifestSha256, HEX64);
  }
  assert.equal(m.gateChecksPassed, 12);
  assert.equal(m.pass1Converged, true);
  assert.equal(m.convergenceStatus, "PASS1_CONVERGED_ZERO_DRIFT");
  results.NF392_7 = "PASS";
  console.log("NF392_7 PASS: FG392_10 honesty invariants and FG392_11 sibling seals PASS (" + m.siblingStatus.map((s) => s.milestone + " PR#" + s.pullRequest + " " + s.publishedManifestSha256.slice(0, 8)).join("; ") + "); 12/12 gate checks PASS, PASS1_CONVERGED_ZERO_DRIFT");

  // NF392_8: banned terms, scope, frozen paths, self-contained imports.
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
    assert.ok(existsSync(path.join(ROOT, rel)), "NF392_8: file present " + rel);
    assert.equal(protectedPattern.test(rel), false);
    const text = readFileSync(path.join(ROOT, rel), "utf8");
    for (const pat of bannedPatterns) assert.equal(pat.re.test(text), false, "NF392_8: pattern " + pat.label + " in " + rel);
    const imports = [...text.matchAll(/from\s+"([^"]+)"/g)].map((x) => x[1]);
    for (const imp of imports) {
      assert.equal(/nonlinear-foundry\/m3(88|89|90|91)-/.test(imp), false, "NF392_8: imports unmerged sibling " + imp);
    }
  }
  const regressionMode = process.env.AETHEL_MILESTONE_REGRESSION === "1";
  const changed = new Set<string>([
    ...lines(git("diff --name-only origin/main")).filter((p) => p !== "tsconfig.tsbuildinfo" && !p.startsWith("reports/")),
    ...lines(git("ls-files --others --exclude-standard")).filter((p) => !p.startsWith(".next/") && !p.startsWith("next-env") && p !== "tsconfig.tsbuildinfo" && !p.startsWith("reports/")),
  ]);
  for (const p of changed) {
    if (regressionMode && !FILES.includes(p)) continue;
    for (const frozen of FROZEN_PREFIXES) assert.equal(p === frozen || p.startsWith(frozen), false, "NF392_8: protected path " + p);
    assert.equal(protectedPattern.test(p), false);
  }
  if (!regressionMode) assert.deepEqual([...changed].sort(), [...FILES].sort(), "NF392_8: single-PR diff allowlist");
  results.NF392_8 = "PASS";
  console.log("NF392_8 PASS: banned-term and escape-type scan clean; no sibling imports; no protected path; scope " + (regressionMode ? "regression mode" : "exactly the 2 new M392 files") + "; changed: " + ([...changed].sort().join(", ") || "(none)"));

  // NF392_9: sealed ACV scripts.
  pass("FG392_12");
  for (const s of [ACV_27_SCRIPT, ACV_28_SCRIPT]) {
    assert.equal(git("diff --name-only origin/main -- " + s).trim(), "", "NF392_9: sealed script untouched " + s);
    assert.equal(sha256Hex(readFileSync(path.join(ROOT, s), "utf8")), sha256Hex(git("show origin/main:" + s)), "NF392_9: byte-identical " + s);
  }
  results.NF392_9 = "PASS";
  console.log("NF392_9 PASS: FG392_12 sealed ACV-2.7 and ACV-2.8 scripts byte-identical to origin/main");

  // NF392_10: determinism.
  const d1 = m.m392Pass1FoundryHonestyGateManifestSha256;
  assert.equal(d1, buildM392Pass1FoundryHonestyGateManifest().m392Pass1FoundryHonestyGateManifestSha256);
  const body: Record<string, unknown> = {};
  for (const k of Object.keys(m)) if (k !== "m392Pass1FoundryHonestyGateManifestSha256") body[k] = (m as unknown as Record<string, unknown>)[k];
  assert.equal(d1, sha256Hex(canonicalJson(body)));
  assert.match(d1, HEX64);
  results.NF392_10 = "PASS";
  console.log("NF392_10 PASS: deterministic m392Pass1FoundryHonestyGateManifestSha256=" + d1);

  const passed = Object.values(results).filter((v) => v === "PASS").length;
  console.log(JSON.stringify({ milestone: "M392", checks: results, passed: passed + "/10", gateChecks: m.gateChecksPassed + "/" + m.gateCheckCount, tamperProbesRejected: m.tamperProbesRejectedCount + "/" + m.tamperProbeCount, m392Pass1FoundryHonestyGateManifestSha256: d1 }));
  console.log("RESULT: NF392_1-NF392_10 " + passed + "/10 PASS");
  assert.equal(passed, 10);
}

try {
  main();
} catch (err: unknown) {
  console.error(err);
  process.exit(1);
}
