/**
 * M398 verification suite (NF398_1-NF398_10): Immutable SHA-256 Failed-Prediction Learning Evidence Ledger.
 */
import assert from "node:assert/strict";
import { execSync } from "node:child_process";
import { readFileSync } from "node:fs";
import path from "node:path";
import {
  M398_HONESTY,
  M398_NEW_FILES,
  buildM398FailedPredictionLearningLedgerManifest,
  buildM398FailedPredictionLearningLedgerManifestUncached,
  canonicalSha256,
  verifyLedgerEntries,
  verifyM398Manifest,
} from "../src/lib/nonlinear-foundry/m398-failed-prediction-learning-ledger";

const ROOT = process.cwd();
const NEW_FILES = [...M398_NEW_FILES];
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

function run(): void {
  const m = buildM398FailedPredictionLearningLedgerManifest();
  const l = m.ledger;

  // NF398_1: contract and honesty
  assert.equal(m.milestone, "M398");
  assert.equal(m.contract, "aethel.nonlinear-foundry.m398-failed-prediction-learning-ledger/1");
  assert.deepEqual([...m.newFiles], NEW_FILES);
  assert.equal(M398_HONESTY.canOverrideCpuGate, false);
  assert.equal(M398_HONESTY.evidenceOnly, true);
  assert.equal(M398_HONESTY.liveExecutionSubstrate, "CPU_LIVE");
  assert.equal(M398_HONESTY.acquisitionGateStatus, "LOCKED_0_OF_5");
  assert.equal(M398_HONESTY.physicalBoardStatus, "needs real board");
  console.log("NF398_1 PASS: contract and honesty boundary intact");

  // NF398_2: source evidence is live CPU_LIVE and exactness-verified
  assert.equal(l.source.m254SuiteManifestSha256, "df5c4da13e2111a33ade4de6f9f3c983901b2f15adc2264494b538ad905e217c");
  assert.equal(l.source.m376ScheduleCount, 20);
  assert.equal(l.source.m376AllExactnessVerified, true);
  console.log("NF398_2 PASS: anchored to live M254 suite df5c4da1 and M376 20/20 exactness-verified CPU_LIVE schedules");

  // NF398_3: the real M376 interior record is preserved verbatim
  const agg = l.entries.find((e) => e.failureId === "F:AGG:M376:INTERIOR_RMSE_NOT_REDUCED");
  assert.ok(agg);
  assert.equal(agg.measured.nonlinearReducesInteriorRmse, false);
  assert.equal(l.source.m376NonlinearReducesInteriorRmse, false);
  assert.equal(Math.round(l.source.m376InteriorNonlinearRmse * 1e4) / 1e4, 0.3866);
  assert.equal(Math.round(l.source.m376InteriorLinearRmse * 1e4) / 1e4, 0.3769);
  const m375 = l.entries.find((e) => e.failureId === "F:AGG:M375:NO_RANK_ORDER_SEPARATION_VS_LINEAR");
  assert.ok(m375);
  assert.equal(m375.measured.candidatesWithRankShift, 0);
  console.log("NF398_3 PASS: M376 nonlinearReducesInteriorRmse: false (0.3866 vs 0.3769) and M375 0 rank-order flips preserved");

  // NF398_4: failure kinds detected from live evidence
  assert.equal(l.entryCount, 17);
  assert.deepEqual(l.counts, {
    RANK_INVERSION: 1,
    RANK_TIE_UNRESOLVED: 4,
    SIGN_ERROR: 1,
    RESIDUAL_EXCEEDANCE: 9,
    AGGREGATE_INTERIOR_RMSE_NOT_REDUCED: 1,
    AGGREGATE_NO_RANK_ORDER_SEPARATION_VS_LINEAR: 1,
  });
  assert.ok(l.entries.some((e) => e.failureId === "F:RANK_INVERSION:interconnect-network:pairwise-all-to-all|ring-chunks-2"));
  assert.ok(l.entries.some((e) => e.failureId === "F:SIGN_ERROR:interconnect-network:ring-chunks-2"));
  assert.equal(l.residualBoundSource, "M376_MAX_ABS_NONLINEAR_ENDPOINT_RESIDUAL");
  console.log("NF398_4 PASS: 17 preserved failures (1 rank inversion, 4 unresolved ties, 1 sign error, 9 residual exceedances, 2 aggregate records)");

  // NF398_5: append-only chain
  assert.equal(l.entries[0].prevEntrySha256, "0".repeat(64));
  for (let i = 1; i < l.entries.length; i++) assert.equal(l.entries[i].prevEntrySha256, l.entries[i - 1].entrySha256);
  assert.equal(l.ledgerHeadSha256, l.entries[l.entries.length - 1].entrySha256);
  assert.ok(l.entries.every((e) => e.preserved === true && e.appendOnly === true && /^[0-9a-f]{64}$/.test(e.entrySha256)));
  assert.equal(m.ledgerSelfVerified, true);
  assert.equal(verifyLedgerEntries(clone(l.entries), l).accepted, true);
  console.log("NF398_5 PASS: append-only SHA-256 hash chain intact, head " + l.ledgerHeadSha256.slice(0, 8));

  // NF398_6: tamper probes
  assert.ok(m.tamperProbeCount >= 16);
  assert.equal(m.allTamperProbesRejectedFailClosed, true);
  for (const p of m.tamperProbes) assert.equal(p.rejectedFailClosed, true, p.probeId);
  console.log("NF398_6 PASS: " + m.tamperProbesRejectedCount + "/" + m.tamperProbeCount + " deletion, hiding, reorder and forgery probes rejected fail-closed");

  // NF398_7: manifest verification
  assert.equal(verifyM398Manifest(clone(m)).accepted, true);
  let rejected = 0;
  for (const bad of [null, 3, "x", [], {}]) {
    assert.equal(verifyM398Manifest(bad).accepted, false);
    rejected++;
  }
  const forged = clone(m) as unknown as Record<string, unknown>;
  const fl = forged.ledger as Record<string, unknown>;
  fl.entries = (fl.entries as unknown[]).filter((e) => (e as Record<string, unknown>).failureId !== "F:AGG:M376:INTERIOR_RMSE_NOT_REDUCED");
  const { m398FailedPredictionLearningLedgerManifestSha256: drop, ...fb } = forged;
  void drop;
  forged.m398FailedPredictionLearningLedgerManifestSha256 = canonicalSha256(fb);
  const fv = verifyM398Manifest(forged);
  assert.equal(fv.accepted, false);
  assert.ok(fv.rejectionCodes.includes("REJECTED_FAILURE_DELETED"));
  assert.equal(fv.rejectionCodes.includes("REJECTED_MANIFEST_SEAL_MISMATCH"), false);
  rejected++;
  const override = clone(m) as unknown as Record<string, unknown>;
  (override.honesty as Record<string, unknown>).canOverrideCpuGate = true;
  const { m398FailedPredictionLearningLedgerManifestSha256: d2, ...ob } = override;
  void d2;
  override.m398FailedPredictionLearningLedgerManifestSha256 = canonicalSha256(ob);
  assert.equal(verifyM398Manifest(override).accepted, false);
  rejected++;
  console.log("NF398_7 PASS: live manifest accepted; " + rejected + " forged manifests rejected (including a resealed deletion of the M376 interior record)");

  // NF398_8: learning policy
  assert.equal(m.learningEvidencePolicy.failedPredictionsPreserved, true);
  assert.equal(m.learningEvidencePolicy.deletionAllowed, false);
  assert.equal(m.learningEvidencePolicy.wallClockExcludedFromDigest, true);
  assert.equal(JSON.stringify(m).includes("executionMs"), false);
  console.log("NF398_8 PASS: preservation policy explicit; wall-clock telemetry excluded from the digest");

  // NF398_9: hygiene and scope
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
    for (const pat of bannedPatterns) assert.equal(pat.re.test(content), false, "NF398_9: pattern " + pat.label + " in " + rel);
    assert.equal(new RegExp("r" + "oe|misdiag" + "nos|global-" + "snapshot|\\/global\\/", "i").test(rel), false);
  }
  const regressionMode = process.env.AETHEL_MILESTONE_REGRESSION === "1";
  const changed = new Set<string>([
    ...gitLines("diff --name-only origin/main").filter((p) => p !== "tsconfig.tsbuildinfo" && !p.startsWith("reports/")),
    ...gitLines("ls-files --others --exclude-standard").filter((p) => !p.startsWith(".next/") && p !== "tsconfig.tsbuildinfo" && !p.startsWith("reports/")),
  ]);
  for (const p of changed) for (const frozen of FROZEN_PREFIXES) assert.equal(p === frozen || p.startsWith(frozen), false, "NF398_9: frozen path " + p);
  assert.equal(gitLines("diff --diff-filter=D --name-only origin/main").length, 0);
  if (!regressionMode) {
    for (const p of changed) assert.ok(NEW_FILES.includes(p), "NF398_9: unexpected change " + p);
    assert.equal(changed.size, NEW_FILES.length);
  }
  for (const f of ["scripts/check-acv-2-7-scp.ts", "scripts/check-acv-2-8-predictive.ts", ".github/workflows/ci.yml"]) {
    const a = execSync("git rev-parse origin/main:" + f, { cwd: ROOT, encoding: "utf8" }).trim();
    const b = execSync("git hash-object " + f, { cwd: ROOT, encoding: "utf8" }).trim();
    assert.equal(a, b, "NF398_9: " + f + " blob unchanged");
  }
  console.log("NF398_9 PASS: banned-term, escape-type and protected-path scans clean; sealed ACV scripts unchanged; scope " + (regressionMode ? "allowlist skipped" : "exactly the 2 new M398 files"));

  // NF398_10: determinism
  const m2 = buildM398FailedPredictionLearningLedgerManifestUncached();
  assert.equal(m2.m398FailedPredictionLearningLedgerManifestSha256, m.m398FailedPredictionLearningLedgerManifestSha256);
  const { m398FailedPredictionLearningLedgerManifestSha256, ...body } = m;
  assert.equal(canonicalSha256(body), m398FailedPredictionLearningLedgerManifestSha256);
  console.log("NF398_10 PASS: double-run deterministic");
  console.log("m398FailedPredictionLearningLedgerManifestSha256: " + m.m398FailedPredictionLearningLedgerManifestSha256);
  console.log("ledgerHeadSha256: " + l.ledgerHeadSha256);
  console.log("RESULT: NF398_1-NF398_10 10/10 PASS");
}

try {
  run();
} catch (err: unknown) {
  console.error(err);
  process.exit(1);
}
