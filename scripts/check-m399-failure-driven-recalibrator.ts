/**
 * M399 verification suite (NF399_1-NF399_10): Failure-Driven Recursive Foundry Recalibrator.
 */
import assert from "node:assert/strict";
import { execSync } from "node:child_process";
import { readFileSync } from "node:fs";
import path from "node:path";
import {
  M399_HONESTY,
  M399_NEW_FILES,
  buildM399FailureDrivenRecalibratorManifest,
  buildM399FailureDrivenRecalibratorManifestUncached,
  canonicalSha256,
  verifyM399Manifest,
} from "../src/lib/nonlinear-foundry/m399-failure-driven-recalibrator";

const ROOT = process.cwd();
const NEW_FILES = [...M399_NEW_FILES];
const FROZEN_PREFIXES = [
  "src/lib/level4/", "hw/scp4d/", "src/scp/", "src/app/api/v1/runs", "src/app/api/v1/exec/",
  "src/lib/aethel-v1/", "src/lib/aethel-exec/", "src/core/", "reports/", "src/acv/", "fixtures/",
  "README.md", "package.json", "package-lock.json", "db/migrations", "next.config.ts", ".github/",
  "src/lib/customer-execution/", "src/lib/agent-workload-loop/", "src/lib/production-execution/",
  "src/lib/nonlinear-compute-dynamics/", "src/app/workbench/",
];

function gitLines(args: string): string[] {
  return execSync("git " + args, { cwd: ROOT, encoding: "utf8" }).split("\n").map((l) => l.trim()).filter((l) => l.length > 0);
}

function clone<T>(v: T): T {
  return JSON.parse(JSON.stringify(v)) as T;
}

const r4 = (v: number): number => Math.round(v * 1e4) / 1e4;

function run(): void {
  const m = buildM399FailureDrivenRecalibratorManifest();
  const t = m.trace;

  // NF399_1: contract and honesty
  assert.equal(m.milestone, "M399");
  assert.equal(m.contract, "aethel.nonlinear-foundry.m399-failure-driven-recalibrator/1");
  assert.deepEqual([...m.newFiles], NEW_FILES);
  assert.equal(M399_HONESTY.canOverrideCpuGate, false);
  assert.equal(M399_HONESTY.evidenceOnly, true);
  assert.equal(M399_HONESTY.noExternalCeilingAssumed, true);
  assert.equal(M399_HONESTY.physicalSiliconRequired, false);
  assert.equal(m.predictionMode, "SIMULATION_ONLY");
  assert.equal(m.measurementSubstrate, "CPU_LIVE");
  console.log("NF399_1 PASS: contract and honesty boundary intact (noExternalCeilingAssumed: true, physicalSiliconRequired: false)");

  // NF399_2: ingested preserved failures
  const f = t.ingestedFailures;
  assert.equal(f.rankInversionCount, 1);
  assert.equal(f.rankTieUnresolvedCount, 4);
  assert.equal(f.signErrorCount, 1);
  assert.equal(f.residualExceedanceCount, 9);
  assert.equal(f.nonlinearReducesInteriorRmse, false);
  console.log("NF399_2 PASS: ingested preserved failures (1 inversion, 4 unresolved ties, 1 sign error, 9 exceedances, M376 nonlinearReducesInteriorRmse: false)");

  // NF399_3: epochs R_0..R_4
  assert.deepEqual(t.epochs.map((e) => e.epochId), ["R_0", "R_1", "R_2", "R_3", "R_4"]);
  assert.deepEqual(t.epochs.map((e) => e.decision), [
    "BASELINE_INCUMBENT",
    "PROMOTED_VERIFIED_INTERIOR_GAIN",
    "PROMOTED_VERIFIED_INTERIOR_GAIN",
    "ROLLED_BACK_REGRESSION",
    "ROLLED_BACK_REGRESSION",
  ]);
  assert.equal(t.promotionCount, 2);
  assert.equal(t.rollbackCount, 2);
  console.log("NF399_3 PASS: epochs R_0 -> R_4 with 2 promotions and 2 strict rollbacks");

  // NF399_4: rollback invariant
  for (const e of t.epochs) {
    if (e.decision === "ROLLED_BACK_REGRESSION") {
      assert.ok(e.candidateInteriorRmse >= e.incumbentInteriorRmseBefore);
      assert.equal(e.incumbentInteriorRmseAfter, e.incumbentInteriorRmseBefore);
    }
    if (e.decision === "PROMOTED_VERIFIED_INTERIOR_GAIN") assert.ok(e.candidateInteriorRmse < e.incumbentInteriorRmseBefore);
  }
  for (let i = 1; i < t.epochs.length; i++) assert.ok(t.epochs[i].incumbentInteriorRmseAfter <= t.epochs[i - 1].incumbentInteriorRmseAfter);
  assert.equal(m.rollbackPolicy.strictRollbackOnRegression, true);
  console.log("NF399_4 PASS: incumbent interior RMSE never regresses; rollbacks restore the prior incumbent");

  // NF399_5: honest interior result vs linear
  assert.equal(r4(t.m376NonlinearInteriorRmse), 0.3866);
  assert.equal(r4(t.linearInteriorRmse), 0.3769);
  assert.equal(r4(t.finalInteriorRmse), 0.2105);
  assert.equal(t.finalModel, "BLACK_ENERGY_SURFACE_LOG_LINEAR");
  assert.equal(t.recalibratedBeatsLinearInteriorRmse, true);
  assert.equal(t.epochs[2].parameters.fittedOnInterior, false);
  console.log("NF399_5 PASS: held-out interior RMSE 0.3866 (M376 nonlinear) / 0.3769 (linear) -> 0.2105 (Black Energy surface, exponent fixed in advance)");

  // NF399_6: rank honesty
  const fr = t.rankAudits[2];
  assert.equal(fr.model, t.finalModel);
  assert.equal(fr.strictInversions, 1);
  assert.equal(fr.unresolvedTies, 4);
  assert.equal(fr.unresolvedTiesWithIdenticalState, 4);
  assert.ok(m.disclosure.includes("Remaining rank issues"));
  console.log("NF399_6 PASS: rank issues honestly retained (1 strict inversion, 4 unresolved ties on identical state vectors, " + fr.signErrors + " sign error)");

  // NF399_7: manifest verification
  assert.equal(verifyM399Manifest(clone(m)).accepted, true);
  let rejected = 0;
  for (const bad of [null, 3, "x", [], {}]) {
    assert.equal(verifyM399Manifest(bad).accepted, false);
    rejected++;
  }
  const forged = clone(m) as unknown as Record<string, unknown>;
  ((forged.trace as Record<string, unknown>).epochs as Record<string, unknown>[])[3].decision = "PROMOTED_VERIFIED_INTERIOR_GAIN";
  const { m399FailureDrivenRecalibratorManifestSha256: drop, ...fb } = forged;
  void drop;
  forged.m399FailureDrivenRecalibratorManifestSha256 = canonicalSha256(fb);
  const fv = verifyM399Manifest(forged);
  assert.equal(fv.accepted, false);
  assert.ok(fv.rejectionCodes.includes("REJECTED_LIVE_RECOMPUTATION_MISMATCH"));
  rejected++;
  const ceil = clone(m) as unknown as Record<string, unknown>;
  (ceil.honesty as Record<string, unknown>).noExternalCeilingAssumed = false;
  const { m399FailureDrivenRecalibratorManifestSha256: d2, ...cb } = ceil;
  void d2;
  ceil.m399FailureDrivenRecalibratorManifestSha256 = canonicalSha256(cb);
  assert.equal(verifyM399Manifest(ceil).accepted, false);
  rejected++;
  console.log("NF399_7 PASS: live manifest accepted; " + rejected + " forged manifests rejected (including a resealed rollback->promotion forgery)");

  // NF399_8: determinism and wall clock
  const m2 = buildM399FailureDrivenRecalibratorManifestUncached();
  assert.equal(m2.m399FailureDrivenRecalibratorManifestSha256, m.m399FailureDrivenRecalibratorManifestSha256);
  assert.equal(JSON.stringify(m).includes("executionMs"), false);
  assert.equal(m.wallClockExcludedFromDigest, true);
  console.log("NF399_8 PASS: double-run deterministic; wall-clock telemetry excluded");

  // NF399_9: hygiene and scope
  const bannedPatterns = [
    { label: "banned-l", re: new RegExp("\\b" + "la" + "yer" + "\\b", "i") },
    { label: "banned-d", re: new RegExp("diag" + "nos", "i") },
    { label: "banned-p", re: new RegExp("\\b" + "pati" + "ents?" + "\\b", "i") },
    { label: "ts-colon", re: new RegExp(":\\s*" + "an" + "y" + "\\b") },
    { label: "ts-as", re: new RegExp("\\bas\\s+" + "an" + "y" + "\\b") },
    { label: "ts-generic", re: new RegExp("<" + "an" + "y" + ">") },
  ];
  for (const rel of NEW_FILES) {
    const content = readFileSync(path.join(ROOT, rel), "utf8");
    for (const pat of bannedPatterns) assert.equal(pat.re.test(content), false, "NF399_9: pattern " + pat.label + " in " + rel);
    assert.equal(new RegExp("r" + "oe|misdiag" + "nos|global-" + "snapshot|\\/global\\/", "i").test(rel), false);
  }
  const regressionMode = process.env.AETHEL_MILESTONE_REGRESSION === "1";
  const changed = new Set<string>([
    ...gitLines("diff --name-only origin/main").filter((p) => p !== "tsconfig.tsbuildinfo" && !p.startsWith("reports/")),
    ...gitLines("ls-files --others --exclude-standard").filter((p) => !p.startsWith(".next/") && p !== "tsconfig.tsbuildinfo" && !p.startsWith("reports/")),
  ]);
  for (const p of changed) for (const frozen of FROZEN_PREFIXES) assert.equal(p === frozen || p.startsWith(frozen), false, "NF399_9: frozen path " + p);
  assert.equal(gitLines("diff --diff-filter=D --name-only origin/main").length, 0);
  if (!regressionMode) {
    for (const p of changed) assert.ok(NEW_FILES.includes(p), "NF399_9: unexpected change " + p);
    assert.equal(changed.size, NEW_FILES.length);
  }
  for (const f of ["scripts/check-acv-2-7-scp.ts", "scripts/check-acv-2-8-predictive.ts", ".github/workflows/ci.yml"]) {
    const a = execSync("git rev-parse origin/main:" + f, { cwd: ROOT, encoding: "utf8" }).trim();
    const b = execSync("git hash-object " + f, { cwd: ROOT, encoding: "utf8" }).trim();
    assert.equal(a, b, "NF399_9: " + f + " blob unchanged");
  }
  console.log("NF399_9 PASS: banned-term, escape-type and protected-path scans clean; sealed ACV scripts unchanged; scope " + (regressionMode ? "allowlist skipped" : "exactly the 2 new M399 files"));

  // NF399_10: manifest seal
  const { m399FailureDrivenRecalibratorManifestSha256, ...body } = m;
  assert.equal(canonicalSha256(body), m399FailureDrivenRecalibratorManifestSha256);
  console.log("NF399_10 PASS: manifest seal matches canonical body");
  console.log("m399FailureDrivenRecalibratorManifestSha256: " + m.m399FailureDrivenRecalibratorManifestSha256);
  console.log("traceSha256: " + t.traceSha256);
  console.log("RESULT: NF399_1-NF399_10 10/10 PASS");
}

try {
  run();
} catch (err: unknown) {
  console.error(err);
  process.exit(1);
}
