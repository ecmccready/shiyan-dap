/**
 * M378 verification suite (ND378_1-ND378_10): Recursive Predict -> Execute -> Measure -> Learn
 * closed-loop engine (E_0 -> E_5) for the Shiyan Multiscale Virtual Chip Nonlinear Compute
 * Dynamics Engine.
 */
import assert from "node:assert/strict";
import { execSync } from "node:child_process";
import { readFileSync } from "node:fs";
import path from "node:path";
import {
  M378_EXPECTED_EPOCH_CONTROLS,
  M378_HONESTY,
  M378_INITIAL_COUPLING,
  M378_NEW_FILES,
  M378_PROPOSAL_SCHEDULE,
  buildM378RecursivePredictExecuteLearnManifest,
  canonicalJson,
  canonicalSha256,
  controlId,
  predictTrajectory,
  runRecursivePredictExecuteLearn,
  structuralCost,
  unitsToState,
  verifyM378Manifest,
  type StateVector,
} from "../src/lib/nonlinear-compute-dynamics/m378-recursive-predict-execute-learn";

const ROOT = process.cwd();
const NEW_FILES = [...M378_NEW_FILES];
const FROZEN_PREFIXES = [
  "src/lib/level4/", "hw/scp4d/", "src/scp/", "src/app/api/v1/runs", "src/app/api/v1/exec/",
  "src/lib/aethel-v1/", "src/lib/aethel-exec/", "src/core/", "reports/", "src/acv/", "fixtures/",
  "README.md", "package.json", "package-lock.json", "db/migrations", "next.config.ts", ".github/",
  "src/lib/customer-execution/", "src/lib/agent-workload-loop/", "src/lib/production-execution/",
];

function gitLines(args: string): string[] {
  return execSync("git " + args, { cwd: ROOT, encoding: "utf8" }).split("\n").map((l) => l.trim()).filter((l) => l.length > 0);
}

async function run(): Promise<void> {
  const checks: Record<string, string> = {};
  const m = await buildM378RecursivePredictExecuteLearnManifest();
  const t = m.trace;

  // ND378_1: contract, files, honesty
  assert.equal(m.milestone, "M378");
  assert.equal(m.contract, "aethel.nonlinear-compute-dynamics.m378-recursive-predict-execute-learn/1");
  assert.deepEqual([...m.newFiles], NEW_FILES);
  assert.deepEqual([...m.stateComponents], ["C", "M", "B", "L", "P"]);
  assert.equal(m.fiveScales.length, 5);
  assert.equal(m.dynamics.equation, "dX/dt = F(X, U) + K(X)");
  assert.equal(m.dynamics.mode, "SIMULATION_ONLY");
  assert.equal(M378_HONESTY.liveExecutionSubstrate, "CPU_LIVE");
  assert.equal(M378_HONESTY.canOverrideCpuGate, false);
  assert.equal(M378_HONESTY.evidenceOnly, true);
  assert.equal(M378_HONESTY.acquisitionGateStatus, "LOCKED_0_OF_5");
  assert.equal(M378_HONESTY.physicalBoardStatus, "needs real board");
  assert.ok(m.honestyFooter.includes("Physical board remains \"needs real board\""));
  checks.ND378_1 = "PASS";
  console.log("ND378_1 PASS: contract, 5-scale state X(t)=[C,M,B,L,P], dX/dt = F(X,U) + K(X) SIMULATION_ONLY, honesty boundary intact");

  // ND378_2: predictor determinism and finiteness
  const x0 = unitsToState(structuralCost(M378_EXPECTED_EPOCH_CONTROLS[0]));
  for (const u of M378_EXPECTED_EPOCH_CONTROLS) {
    const a = predictTrajectory(x0, u, M378_INITIAL_COUPLING);
    const b = predictTrajectory(x0, u, M378_INITIAL_COUPLING);
    assert.equal(canonicalJson(a), canonicalJson(b));
    assert.equal(a.finite, true);
    assert.equal(a.mode, "SIMULATION_ONLY");
    assert.equal(a.canOverrideCpuGate, false);
    assert.equal(a.samples.length, 6);
  }
  checks.ND378_2 = "PASS";
  console.log("ND378_2 PASS: RK4 prediction of dX/dt = F(X,U) + K(X) deterministic, finite, SIMULATION_ONLY for all 6 epoch controls");

  // ND378_3: CPU_LIVE execution with exact parity
  for (const p of t.proposals) {
    assert.equal(p.execution.substrate, "CPU_LIVE");
    assert.equal(p.execution.executionEngine, "NODE_WORKER_THREADS");
    assert.equal(p.execution.conservationResidual, 0);
    assert.ok(p.execution.workersExecuted >= 1);
    if (!p.execution.outputTamperedAfterRun) assert.equal(p.execution.parityVerified, true, p.proposalId + " parity");
  }
  const tampered = t.proposals.filter((p) => p.execution.outputTamperedAfterRun);
  assert.equal(tampered.length, 1);
  assert.equal(tampered[0].execution.parityVerified, false);
  checks.ND378_3 = "PASS";
  console.log("ND378_3 PASS: " + t.proposals.length + " CPU_LIVE worker_threads executions; exact SHA-256 parity on every untampered run; tampered output detected; conservation residual 0");

  // ND378_4: epochs E_0 -> E_5 strictly monotone
  assert.equal(t.epochCount, 6);
  assert.deepEqual(t.epochs.map((e) => e.epochId), ["E_0", "E_1", "E_2", "E_3", "E_4", "E_5"]);
  assert.deepEqual(t.epochs.map((e) => e.controlId), M378_EXPECTED_EPOCH_CONTROLS.map(controlId));
  assert.equal(t.strictlyMonotoneEpochValue, true);
  for (let i = 1; i < t.epochs.length; i++) assert.ok(t.epochs[i].verifiedValue > t.epochs[i - 1].verifiedValue);
  assert.equal(t.frontierEpochId, "E_5");
  assert.ok(t.frontierGainVsE0 > 0);
  checks.ND378_4 = "PASS";
  console.log("ND378_4 PASS: epochs " + t.epochs.map((e) => e.epochId + "=" + e.verifiedValue).join(" -> ") + " strictly monotone; frontier gain vs E_0 " + t.frontierGainVsE0);

  // ND378_5: rollbacks fail-closed
  assert.equal(t.rollbackCount, 5);
  assert.equal(t.rollbackNoImprovementCount, 3);
  assert.equal(t.rollbackParityCount, 1);
  assert.equal(t.rollbackUnsupportedSubstrateCount, 1);
  assert.equal(t.allRollbacksLeftIncumbentUnchanged, true);
  for (const p of t.proposals) if (p.decision.startsWith("ROLLED_BACK")) assert.equal(p.incumbentEpochAfter, p.incumbentEpochBefore);
  assert.equal(t.allPromotedParityVerified, true);
  assert.equal(M378_PROPOSAL_SCHEDULE.length, 11);
  checks.ND378_5 = "PASS";
  console.log("ND378_5 PASS: 5/5 rollbacks fail-closed (3 non-improvement, 1 parity failure, 1 unsupported GPU_LIVE claim); incumbent unchanged on every rollback");

  // ND378_6: learning K(X) reduces calibration residual; residuals recorded
  assert.ok(t.couplingUpdatesAccepted >= 1);
  assert.equal(t.calibrationImproved, true);
  assert.ok(t.calibrationResidualFinal < t.calibrationResidualInitial);
  for (const p of t.proposals) {
    assert.equal(p.prediction.mode, "SIMULATION_ONLY");
    assert.equal(p.predictionResidual.length, 5);
    assert.ok(Number.isFinite(p.predictionResidualNorm));
  }
  const zeroK = M378_INITIAL_COUPLING.map((r) => r.map(() => 0));
  const withK = predictTrajectory(x0, M378_EXPECTED_EPOCH_CONTROLS[4], M378_INITIAL_COUPLING).terminalState;
  const withoutK = predictTrajectory(x0, M378_EXPECTED_EPOCH_CONTROLS[4], zeroK).terminalState;
  const kEffect = (withK as StateVector).some((v, i) => Math.abs(v - withoutK[i]) > 1e-9);
  assert.equal(kEffect, true, "nonlinear K(X) changes the trajectory");
  checks.ND378_6 = "PASS";
  console.log("ND378_6 PASS: Learn updated K(X) " + t.couplingUpdatesAccepted + " times; calibration residual " + t.calibrationResidualInitial + " -> " + t.calibrationResidualFinal + "; quadratic K(X) measurably bends trajectories");

  // ND378_7: open-ended frontier and M254 anchor
  assert.equal(t.noExternalCeilingAssumed, true);
  assert.equal(t.openEndedFrontier, true);
  assert.ok(t.unexploredControlNeighborhoods.length >= 4);
  assert.equal(t.blackwellReferenceAnchor.milestone, "M254");
  assert.equal(t.blackwellReferenceAnchor.classIds.length, 4);
  assert.equal(t.blackwellReferenceAnchor.allExactnessVerified, true);
  assert.match(t.blackwellReferenceAnchor.suiteManifestSha256, /^[0-9a-f]{64}$/);
  checks.ND378_7 = "PASS";
  console.log("ND378_7 PASS: noExternalCeilingAssumed=true with " + t.unexploredControlNeighborhoods.length + " unexplored neighborhoods; anchored to live M254 suite " + t.blackwellReferenceAnchor.suiteManifestSha256.slice(0, 8));

  // ND378_8: fail-closed manifest verification and tamper probes
  assert.equal((await verifyM378Manifest(m)).accepted, true);
  const clone = (): Record<string, unknown> => JSON.parse(JSON.stringify(m)) as Record<string, unknown>;
  const mutations: ((c: Record<string, unknown>) => void)[] = [
    (c) => { c.milestone = "M379"; },
    (c) => { (c.honesty as Record<string, unknown>).canOverrideCpuGate = true; },
    (c) => { (c.honesty as Record<string, unknown>).evidenceOnly = false; },
    (c) => { (c.honesty as Record<string, unknown>).acquisitionGateStatus = "UNLOCKED"; },
    (c) => { (c.honesty as Record<string, unknown>).customerSavingsStatus = "MEASURED"; },
    (c) => { (c.honesty as Record<string, unknown>).physicalBoardStatus = "board ready"; },
    (c) => { ((c.trace as Record<string, unknown>).epochs as Record<string, unknown>[])[5].verifiedValue = 99; },
    (c) => { (c.trace as Record<string, unknown>).noExternalCeilingAssumed = false; },
    (c) => { (c.trace as Record<string, unknown>).frontierVerifiedValue = 1.5; },
    (c) => { ((c.trace as Record<string, unknown>).proposals as Record<string, unknown>[])[6].decision = "PROMOTED_VERIFIED_IMPROVEMENT"; },
    (c) => { (((c.trace as Record<string, unknown>).proposals as Record<string, unknown>[])[0].execution as Record<string, unknown>).substrate = "GPU_LIVE"; },
    (c) => { c.m378RecursivePredictExecuteLearnManifestSha256 = "0".repeat(64); },
  ];
  let rejected = 0;
  for (const mut of mutations) {
    const c = clone();
    mut(c);
    const v = await verifyM378Manifest(c);
    assert.equal(v.accepted, false);
    rejected++;
  }
  for (const bad of [null, 42, "x", []]) {
    assert.equal((await verifyM378Manifest(bad)).accepted, false);
    rejected++;
  }
  // resealed tampering must still be caught by live recomputation
  const resealed = clone();
  (resealed.trace as Record<string, unknown>).frontierVerifiedValue = 1.5;
  const { m378RecursivePredictExecuteLearnManifestSha256: droppedSeal, ...rb } = resealed;
  assert.equal(typeof droppedSeal, "string");
  resealed.m378RecursivePredictExecuteLearnManifestSha256 = canonicalSha256(rb);
  const rv = await verifyM378Manifest(resealed);
  assert.equal(rv.accepted, false);
  assert.ok(rv.rejectionCodes.includes("REJECTED_LIVE_RECOMPUTATION_MISMATCH"));
  rejected++;
  checks.ND378_8 = "PASS";
  console.log("ND378_8 PASS: " + rejected + "/" + rejected + " adversarial manifest probes rejected fail-closed (including resealed tampering caught by live recomputation)");

  // ND378_9: hygiene and scope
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
    for (const pat of bannedPatterns) assert.equal(pat.re.test(content), false, "ND378_9: pattern " + pat.label + " in " + rel);
    assert.equal(new RegExp("r" + "oe|misdiag" + "nos|global-" + "snapshot|\\/global\\/", "i").test(rel), false);
  }
  const regressionMode = process.env.AETHEL_MILESTONE_REGRESSION === "1";
  const changed = new Set<string>([
    ...gitLines("diff --name-only origin/main").filter((p) => p !== "tsconfig.tsbuildinfo" && !p.startsWith("reports/")),
    ...gitLines("ls-files --others --exclude-standard").filter((p) => !p.startsWith(".next/") && p !== "tsconfig.tsbuildinfo" && !p.startsWith("reports/")),
  ]);
  for (const p of changed) for (const frozen of FROZEN_PREFIXES) assert.equal(p === frozen || p.startsWith(frozen), false, "ND378_9: frozen path " + p);
  assert.equal(gitLines("diff --diff-filter=D --name-only origin/main").length, 0, "ND378_9: zero deletions");
  if (!regressionMode) {
    for (const p of changed) assert.ok(NEW_FILES.includes(p), "ND378_9: unexpected change " + p);
    assert.equal(changed.size, NEW_FILES.length);
  }
  for (const f of ["scripts/check-acv-2-7-scp.ts", "scripts/check-acv-2-8-predictive.ts", ".github/workflows/ci.yml"]) {
    const a = execSync("git rev-parse origin/main:" + f, { cwd: ROOT, encoding: "utf8" }).trim();
    const b = execSync("git hash-object " + f, { cwd: ROOT, encoding: "utf8" }).trim();
    assert.equal(a, b, "ND378_9: " + f + " blob unchanged");
  }
  checks.ND378_9 = "PASS";
  console.log("ND378_9 PASS: banned-term, escape-type and protected-path scans clean; sealed ACV scripts and ci.yml unchanged; scope " + (regressionMode ? "allowlist skipped (AETHEL_MILESTONE_REGRESSION=1)" : "exactly the 2 new M378 files"));

  // ND378_10: determinism and seal
  const t2 = await runRecursivePredictExecuteLearn();
  assert.equal(t2.traceSha256, t.traceSha256);
  const m2 = await buildM378RecursivePredictExecuteLearnManifest();
  assert.equal(m2.m378RecursivePredictExecuteLearnManifestSha256, m.m378RecursivePredictExecuteLearnManifestSha256);
  const { m378RecursivePredictExecuteLearnManifestSha256, ...body } = m;
  assert.equal(canonicalSha256(body), m378RecursivePredictExecuteLearnManifestSha256);
  const { traceSha256, ...tb } = t;
  assert.equal(canonicalSha256(tb), traceSha256);
  checks.ND378_10 = "PASS";
  console.log("ND378_10 PASS: double-run deterministic; traceSha256=" + t.traceSha256);
  console.log("m378RecursivePredictExecuteLearnManifestSha256: " + m.m378RecursivePredictExecuteLearnManifestSha256);
  console.log("RESULT: ND378_1-ND378_10 10/10 PASS " + JSON.stringify(checks));
}

run().catch((err: unknown) => {
  console.error(err);
  process.exit(1);
});
