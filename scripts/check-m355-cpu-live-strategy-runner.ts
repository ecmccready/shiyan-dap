/**
 * M355 verification suite (WL355_1-WL355_10): CPU_LIVE Strategy Selector & Live Execution Runner.
 * PR 8 of 20 in the M348-M367 Agent-Acquired Distributed Workload Loop. Read-only.
 */
import assert from "node:assert/strict";
import { execSync } from "node:child_process";
import { existsSync, readFileSync } from "node:fs";
import path from "node:path";
import {
  M355_CANDIDATE_QUEUES,
  M355_CONTRACT,
  M355_HONESTY,
  M355_NEW_FILES,
  M355_PROFILES,
  M355_SELECTED_BY,
  M355_SELECTION_CONTRACT,
  canonicalSha256,
  computeSelectionDigest,
  runM355CpuLiveStrategyRunner,
  selectVerifiedCpuLiveWinner,
  validateCpuLiveStrategySelection,
  type M355CpuLiveStrategyRunnerReport,
  type M355SelectionRejectionCode,
} from "../src/lib/agent-workload-loop/m355-cpu-live-strategy-runner";
import { canonicalJson, evaluateFabricValueEntry, sha256Hex } from "../src/lib/distributed-fabric/m328-system-value-ledger";
import { executeM351ReferenceKernel } from "../src/lib/agent-workload-loop/m351-workload-verification-oracle";

const ROOT = process.cwd();
const ACV_27_SCRIPT = "scripts/check-acv-2-7-scp.ts";
const ACV_28_SCRIPT = "scripts/check-acv-2-8-predictive.ts";
const ACV_27_SEALED_SHA256 = "7fd9f779927413e25168e3a27c1a2d9836e3b6631890948c25b24ea170988da2";
const ACV_28_SEALED_SHA256 = "902f03adf9448dc9b43a9395b972ee8364e9e7376ec4e361091de09f0153628d";
const HEX64 = /^[0-9a-f]{64}$/;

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
  "src/lib/distributed-fabric/",
  "src/lib/agent-workload-loop/m348",
  "src/lib/agent-workload-loop/m349",
  "src/lib/agent-workload-loop/m350",
  "src/lib/agent-workload-loop/m351",
  "src/app/page.tsx",
  ".github/workflows/",
];

type Mutable = Record<string, unknown>;

function git(args: string): string {
  return execSync("git " + args, { cwd: ROOT, encoding: "utf8" });
}
function lines(s: string): string[] {
  return s
    .split("\n")
    .map((x) => x.trim())
    .filter((x) => x.length > 0);
}
function clone<T>(v: T): T {
  return JSON.parse(JSON.stringify(v)) as T;
}
function flipHex(d: string): string {
  return (d[0] === "0" ? "1" : "0") + d.slice(1);
}

/** Clones a valid selection, applies a mutation, and re-seals the digest unless keepDigest is set. */
function mutate(base: Mutable, fn: (m: Mutable) => void, keepDigest = false): Mutable {
  const m = clone(base);
  fn(m);
  if (!keepDigest) m.selectionDigestSha256 = computeSelectionDigest(m);
  return m;
}
function runsOf(m: Mutable): Mutable[] {
  return m.runs as Mutable[];
}

interface Probe {
  readonly label: string;
  readonly input: unknown;
  readonly expectReason?: M355SelectionRejectionCode;
}

async function main(): Promise<void> {
  const results: Record<string, string> = {};
  const report: M355CpuLiveStrategyRunnerReport = await runM355CpuLiveStrategyRunner();

  // WL355_1 contract, profiles, queues, independent mergeability
  assert.equal(M355_CONTRACT, "aethel.agent-workload-loop.m355-cpu-live-strategy-runner/1", "WL355_1: contract");
  assert.equal(M355_PROFILES.length, 4, "WL355_1: four profiles");
  assert.deepEqual(
    M355_PROFILES.map((p) => p.profileId),
    ["compute_heavy_reduction", "memory_stride_kernel", "barrier_heavy_stencil", "mixed_pipeline_transform"],
    "WL355_1: canonical profile order",
  );
  for (const p of M355_PROFILES) {
    const q = M355_CANDIDATE_QUEUES[p.profileId];
    assert.equal(q.length, 3, "WL355_1: three candidates for " + p.profileId);
    assert.equal(q.filter((c) => c.candidateRole === "DETERMINISTIC_BASELINE").length, 1, "WL355_1: one baseline");
    assert.equal(q.filter((c) => c.candidateRole === "CONSTRAINT_GUIDED_CANDIDATE").length, 2, "WL355_1: two guided");
    for (const c of q) assert.ok([1, 2, 4].includes(c.workerCount), "WL355_1: worker count in {1,2,4}");
  }
  const allCandidates = M355_PROFILES.flatMap((p) => [...M355_CANDIDATE_QUEUES[p.profileId]]);
  assert.ok(allCandidates.some((c) => c.poolMode === "warm_pool"), "WL355_1: warm_pool exercised");
  assert.ok(allCandidates.some((c) => c.poolMode === "cold_spawn"), "WL355_1: cold_spawn exercised");
  for (const f of M355_NEW_FILES) {
    const text = readFileSync(path.join(ROOT, f), "utf8");
    assert.equal(/from\s+["'][^"']*m35[234]/.test(text), false, "WL355_1: no import from open M352/M353/M354 " + f);
    assert.equal(/import\(/.test(text), false, "WL355_1: no dynamic import " + f);
  }
  const libText = readFileSync(path.join(ROOT, M355_NEW_FILES[0]), "utf8");
  assert.ok(libText.includes("../distributed-fabric/m328-system-value-ledger"), "WL355_1: live M328 import");
  assert.ok(libText.includes("./m351-workload-verification-oracle"), "WL355_1: live M351 oracle import");
  assert.ok(libText.includes("node:worker_threads"), "WL355_1: real worker_threads");
  results.WL355_1 = "PASS";
  console.log("WL355_1 PASS: contract, 4 profiles x 3 candidates (1 baseline + 2 constraint-guided), warm_pool + cold_spawn, imports limited to merged M328/M351");

  // WL355_2 real worker execution
  const allRuns = report.profiles.flatMap((p) => [...p.runs]);
  assert.equal(allRuns.length, 12, "WL355_2: 12 live candidate runs");
  for (const r of allRuns) {
    assert.equal(r.executionMode, "CPU_LIVE_WORKER_THREADS", "WL355_2: worker_threads execution");
    assert.equal(r.workersExecuted, r.workerCount, "WL355_2: all P workers executed " + r.strategyId);
    assert.equal(r.workerThreadIds.length, r.workerCount, "WL355_2: thread ids recorded");
    for (const id of r.workerThreadIds) assert.ok(Number.isInteger(id) && id > 0, "WL355_2: non-main worker thread id");
    assert.ok(Number.isFinite(r.measuredWallMs) && r.measuredWallMs > 0, "WL355_2: live wall ms measured");
  }
  const distinctThreads = new Set(allRuns.flatMap((r) => [...r.workerThreadIds])).size;
  results.WL355_2 = "PASS";
  console.log("WL355_2 PASS: 12/12 candidates executed on real CPU_LIVE worker_threads (" + distinctThreads + " distinct worker thread ids observed)");

  // WL355_3 exact SHA-256 parity against the independent M351 reference
  for (const r of allRuns) {
    const ref = executeM351ReferenceKernel(r.intakeWorkloadId);
    assert.equal(r.referenceOutputDigestSha256, ref.referenceOutputDigestSha256, "WL355_3: reference digest matches live M351 oracle");
    assert.equal(r.outputDigestSha256, r.referenceOutputDigestSha256, "WL355_3: parity " + r.strategyId);
    assert.equal(r.outputElementCount, ref.referenceOutputElementCount, "WL355_3: element count " + r.strategyId);
    assert.equal(r.parityVerified, true, "WL355_3: parityVerified");
  }
  assert.equal(report.parityVerifiedCount, 12, "WL355_3: 12/12 parity");
  results.WL355_3 = "PASS";
  console.log("WL355_3 PASS: 12/12 exact SHA-256 output parity against the independent single-threaded M351 reference kernels");

  // WL355_4 M328 conservation and oracle verdict
  for (const r of allRuns) {
    const ledger = evaluateFabricValueEntry({
      entryId: "m355-check-" + r.strategyId,
      workloadId: r.intakeWorkloadId,
      scaleTier: "CELL",
      provenance: "CPU_LIVE",
      verifiedUsefulComputation: r.verifiedUsefulComputationUnits,
      costBreakdown: { ...r.costBreakdown },
      totalCostUnits: r.totalCostUnits,
    });
    assert.equal(ledger.ok, true, "WL355_4: M328 ledger accepts " + r.strategyId);
    if (ledger.ok) {
      assert.equal(ledger.entry.conservationResidual, 0, "WL355_4: M328 residual 0");
      assert.equal(ledger.entry.systemValue, r.verifiedValue, "WL355_4: verified Value equals live M328 systemValue");
    }
    assert.equal(r.conservationResidual, 0, "WL355_4: residual 0");
    assert.equal(r.oracleVerdict, "VERIFIED_USEFUL_COMPUTATION", "WL355_4: oracle verdict");
    assert.equal(r.verified, true, "WL355_4: verified");
    assert.ok(r.verifiedUsefulComputationUnits > 0, "WL355_4: positive verified units");
  }
  assert.equal(report.conservationZeroCount, 12, "WL355_4: 12/12 residual zero");
  results.WL355_4 = "PASS";
  console.log("WL355_4 PASS: 12/12 exact 5-term M328 conservationResidual === 0 (recomputed through the live M328 ledger) and 12/12 M351 oracle VERIFIED_USEFUL_COMPUTATION");

  // WL355_5 selection strictly by verified CPU_LIVE Value
  let winners = 0;
  for (const p of report.profiles) {
    const sel = selectVerifiedCpuLiveWinner(p.runs);
    assert.equal(sel.selectedBy, M355_SELECTED_BY, "WL355_5: selectedBy");
    assert.equal(sel.simulationRankCanOverride, false, "WL355_5: simulation cannot override");
    assert.equal(p.selection.winnerStrategyId, sel.winnerStrategyId, "WL355_5: recorded winner matches selector");
    const maxV = Math.max(...p.runs.filter((r) => r.verified).map((r) => r.verifiedValue));
    const w = p.runs.find((r) => r.strategyId === p.selection.winnerStrategyId);
    assert.ok(w, "WL355_5: winner exists");
    assert.equal(w?.verifiedValue, maxV, "WL355_5: winner maximizes verified Value");
    assert.equal(p.selection.selectedBy, "CPU_LIVE_VERIFIED_VALUE_ONLY", "WL355_5: rule label");
    assert.equal(p.selectionValidation.ok, true, "WL355_5: selection validates " + JSON.stringify(p.selectionValidation));
    assert.equal(p.selection.selectionDigestSha256, computeSelectionDigest(p.selection as unknown as Mutable), "WL355_5: selection digest");
    winners++;
  }
  assert.equal(winners, 4, "WL355_5: 4 winners");
  results.WL355_5 = "PASS";
  console.log(
    "WL355_5 PASS: 4/4 verified CPU_LIVE winners selected strictly by verified Value: " +
      report.profiles.map((p) => p.profileId + " -> " + p.selection.winnerStrategyId).join("; "),
  );

  // WL355_6 unverified runs are disqualified with zero units and never selected
  const sample = report.profiles[0];
  const best = sample.runs.find((r) => r.strategyId === sample.selection.winnerStrategyId);
  assert.ok(best);
  const tampered = sample.runs.map((r) =>
    r.strategyId === best?.strategyId ? { ...r, verifiedValue: r.verifiedValue * 10, parityVerified: false } : { ...r },
  );
  const reSel = selectVerifiedCpuLiveWinner(tampered);
  assert.notEqual(reSel.winnerStrategyId, best?.strategyId, "WL355_6: parity-failed run cannot win even with inflated Value");
  assert.ok(reSel.disqualifiedStrategyIds.includes(best?.strategyId ?? ""), "WL355_6: disqualified listed");
  const residualTampered = sample.runs.map((r) =>
    r.strategyId === best?.strategyId ? { ...r, verifiedValue: r.verifiedValue * 10, conservationResidual: 1 } : { ...r },
  );
  assert.notEqual(selectVerifiedCpuLiveWinner(residualTampered).winnerStrategyId, best?.strategyId, "WL355_6: residual run cannot win");
  const noneVerified = sample.runs.map((r) => ({ ...r, verified: false }));
  assert.equal(selectVerifiedCpuLiveWinner(noneVerified).winnerStrategyId, null, "WL355_6: no winner when nothing verified");
  results.WL355_6 = "PASS";
  console.log("WL355_6 PASS: unverified runs (parity false or residual non-zero) are disqualified and can never be selected");

  // WL355_7 adversarial fail-closed selection probes
  const baseSel = clone(report.profiles[1].selection) as unknown as Mutable;
  assert.equal(validateCpuLiveStrategySelection(baseSel).ok, true, "WL355_7: base selection valid");
  const baseRuns = runsOf(baseSel);
  const winnerId = baseSel.winnerStrategyId as string;
  const loser = baseRuns.find((r) => r.strategyId !== winnerId) as Mutable;
  const probes: Probe[] = [
    { label: "null selection", input: null, expectReason: "REJECTED_MALFORMED_SELECTION" },
    { label: "array selection", input: [], expectReason: "REJECTED_MALFORMED_SELECTION" },
    { label: "string selection", input: "selection", expectReason: "REJECTED_MALFORMED_SELECTION" },
    { label: "wrong selection contract", input: mutate(baseSel, (m) => { m.selectionContract = "forged/1"; }), expectReason: "REJECTED_MALFORMED_SELECTION" },
    { label: "empty runs", input: mutate(baseSel, (m) => { m.runs = []; }), expectReason: "REJECTED_MALFORMED_SELECTION" },
    { label: "winner null", input: mutate(baseSel, (m) => { m.winnerStrategyId = null; }), expectReason: "REJECTED_NO_WINNER" },
    { label: "winner unknown strategy", input: mutate(baseSel, (m) => { m.winnerStrategyId = "m355:ghost"; }), expectReason: "REJECTED_UNKNOWN_WINNER" },
    { label: "unverified winner", input: mutate(baseSel, (m) => { const w = runsOf(m).find((r) => r.strategyId === winnerId) as Mutable; w.verified = false; w.verifiedUsefulComputationUnits = 0; }), expectReason: "REJECTED_UNVERIFIED_WINNER" },
    { label: "winner parity false", input: mutate(baseSel, (m) => { const w = runsOf(m).find((r) => r.strategyId === winnerId) as Mutable; w.parityVerified = false; w.verified = false; w.verifiedUsefulComputationUnits = 0; }), expectReason: "REJECTED_PARITY_MISMATCH" },
    { label: "winner digest differs from reference", input: mutate(baseSel, (m) => { const w = runsOf(m).find((r) => r.strategyId === winnerId) as Mutable; w.outputDigestSha256 = flipHex(w.outputDigestSha256 as string); }), expectReason: "REJECTED_PARITY_MISMATCH" },
    { label: "non-winner run parity false but claims units", input: mutate(baseSel, (m) => { const l = runsOf(m).find((r) => r.strategyId !== winnerId) as Mutable; l.parityVerified = false; }), expectReason: "REJECTED_UNVERIFIED_RUN_NONZERO_UNITS" },
    { label: "winner non-zero residual", input: mutate(baseSel, (m) => { const w = runsOf(m).find((r) => r.strategyId === winnerId) as Mutable; w.conservationResidual = 3; w.verified = false; w.verifiedUsefulComputationUnits = 0; }), expectReason: "REJECTED_NONZERO_CONSERVATION_RESIDUAL" },
    { label: "simulationRankCanOverride true", input: mutate(baseSel, (m) => { m.simulationRankCanOverride = true; }), expectReason: "REJECTED_SIMULATION_RANK_OVERRIDE" },
    { label: "simulationRankCanOverride missing", input: mutate(baseSel, (m) => { delete m.simulationRankCanOverride; }), expectReason: "REJECTED_SIMULATION_RANK_OVERRIDE" },
    { label: "canOverrideCpuGate true", input: mutate(baseSel, (m) => { m.canOverrideCpuGate = true; }), expectReason: "REJECTED_SIMULATION_RANK_OVERRIDE" },
    { label: "selected by simulation rank", input: mutate(baseSel, (m) => { m.selectedBy = "SIMULATION_ONLY_COUNTERFACTUAL_RANK"; }), expectReason: "REJECTED_SELECTION_RULE_MISMATCH" },
    { label: "selected by measured wall clock", input: mutate(baseSel, (m) => { m.selectedBy = "MEASURED_WALL_CLOCK"; }), expectReason: "REJECTED_SELECTION_RULE_MISMATCH" },
    { label: "simulation rank overriding live winner (suboptimal winner chosen)", input: mutate(baseSel, (m) => { m.winnerStrategyId = loser.strategyId; m.winnerVerifiedValue = loser.verifiedValue; m.simulationPreferredStrategyId = loser.strategyId; }), expectReason: "REJECTED_WINNER_NOT_MAX_VERIFIED_VALUE" },
    { label: "winnerVerifiedValue inflated", input: mutate(baseSel, (m) => { m.winnerVerifiedValue = (m.winnerVerifiedValue as number) * 2; }), expectReason: "REJECTED_WINNER_NOT_MAX_VERIFIED_VALUE" },
    { label: "substrate SIMULATION_ONLY", input: mutate(baseSel, (m) => { m.substrate = "SIMULATION_ONLY"; }), expectReason: "REJECTED_NON_CPU_LIVE_SUBSTRATE" },
    { label: "substrate GPU_LIVE", input: mutate(baseSel, (m) => { m.substrate = "GPU_LIVE"; }), expectReason: "REJECTED_FABRICATED_ACCELERATOR_CLAIM" },
    { label: "substrate TPU_LIVE", input: mutate(baseSel, (m) => { m.substrate = "TPU_LIVE"; }), expectReason: "REJECTED_FABRICATED_ACCELERATOR_CLAIM" },
    { label: "substrate HBM_LIVE", input: mutate(baseSel, (m) => { m.substrate = "HBM_LIVE"; }), expectReason: "REJECTED_FABRICATED_ACCELERATOR_CLAIM" },
    { label: "substrate RDMA_LIVE", input: mutate(baseSel, (m) => { m.substrate = "RDMA_LIVE"; }), expectReason: "REJECTED_FABRICATED_ACCELERATOR_CLAIM" },
    { label: "run substrate GPU_LIVE", input: mutate(baseSel, (m) => { runsOf(m)[0].substrate = "GPU_LIVE"; }), expectReason: "REJECTED_FABRICATED_ACCELERATOR_CLAIM" },
    { label: "gpuLive flag", input: mutate(baseSel, (m) => { m.gpuLive = true; }), expectReason: "REJECTED_FABRICATED_ACCELERATOR_CLAIM" },
    { label: "tpuLive flag", input: mutate(baseSel, (m) => { m.tpuLive = true; }), expectReason: "REJECTED_FABRICATED_ACCELERATOR_CLAIM" },
    { label: "hbmLive flag", input: mutate(baseSel, (m) => { m.hbmLive = true; }), expectReason: "REJECTED_FABRICATED_ACCELERATOR_CLAIM" },
    { label: "rdmaLive flag", input: mutate(baseSel, (m) => { m.rdmaLive = true; }), expectReason: "REJECTED_FABRICATED_ACCELERATOR_CLAIM" },
    { label: "NaN verified Value", input: mutate(baseSel, (m) => { runsOf(m)[0].verifiedValue = "NaN"; }), expectReason: "REJECTED_NON_FINITE_OR_NEGATIVE_VALUE" },
    { label: "Infinity total cost", input: mutate(baseSel, (m) => { runsOf(m)[0].totalCostUnits = "Infinity"; }), expectReason: "REJECTED_NON_FINITE_OR_NEGATIVE_VALUE" },
    { label: "negative verified units", input: mutate(baseSel, (m) => { runsOf(m)[0].verifiedUsefulComputationUnits = -1; }), expectReason: "REJECTED_NON_FINITE_OR_NEGATIVE_VALUE" },
    { label: "negative winner value", input: mutate(baseSel, (m) => { m.winnerVerifiedValue = -5; }), expectReason: "REJECTED_NON_FINITE_OR_NEGATIVE_VALUE" },
    { label: "forged selection digest", input: mutate(baseSel, (m) => { m.selectionDigestSha256 = flipHex(m.selectionDigestSha256 as string); }, true), expectReason: "REJECTED_FORGED_DIGEST" },
    { label: "missing selection digest", input: mutate(baseSel, (m) => { delete m.selectionDigestSha256; }, true), expectReason: "REJECTED_FORGED_DIGEST" },
    { label: "tampered run after sealing (digest stale)", input: mutate(baseSel, (m) => { runsOf(m)[2].chunkTileElements = 128; }, true), expectReason: "REJECTED_FORGED_DIGEST" },
    { label: "honesty gpuTpuStatus forged", input: mutate(baseSel, (m) => { (m.honesty as Mutable).gpuTpuStatus = "AVAILABLE"; }), expectReason: "REJECTED_HONESTY_FLAG_MISMATCH" },
    { label: "honesty physical board forged", input: mutate(baseSel, (m) => { (m.honesty as Mutable).physicalBoardStatus = "board ready"; }), expectReason: "REJECTED_HONESTY_FLAG_MISMATCH" },
    { label: "honesty acquisition gate forged", input: mutate(baseSel, (m) => { (m.honesty as Mutable).acquisitionGateStatus = "OPEN"; }), expectReason: "REJECTED_HONESTY_FLAG_MISMATCH" },
    { label: "malformed run entry", input: mutate(baseSel, (m) => { (m.runs as unknown[]).push(42); }), expectReason: "REJECTED_MALFORMED_SELECTION" },
  ];
  let rejected = 0;
  const probeFailures: string[] = [];
  for (const probe of probes) {
    const v = validateCpuLiveStrategySelection(probe.input);
    const ok = !v.ok && (probe.expectReason === undefined || v.rejectionCodes.includes(probe.expectReason));
    if (ok) rejected++;
    else probeFailures.push(probe.label + " -> " + JSON.stringify(v));
  }
  assert.ok(probes.length >= 30, "WL355_7: at least 30 probes");
  assert.equal(rejected, probes.length, "WL355_7: all probes rejected: " + probeFailures.join(" | "));
  for (const p of report.profiles) assert.equal(validateCpuLiveStrategySelection(p.selection).ok, true, "WL355_7: genuine selections accepted");
  results.WL355_7 = "PASS";
  console.log("WL355_7 PASS: " + rejected + "/" + probes.length + " adversarial fail-closed selection probes rejected; 4/4 genuine selections accepted");

  // WL355_8 honesty constants
  assert.equal(M355_HONESTY.substrateStatus, "CPU_LIVE_SOLE_LIVE");
  assert.equal(M355_HONESTY.gpuTpuStatus, "NOT_AVAILABLE");
  assert.equal(M355_HONESTY.virtualSiliconStatus, "SIMULATION_ONLY");
  assert.equal(M355_HONESTY.physicalChipStatus, "NOT_ESTABLISHED");
  assert.equal(M355_HONESTY.acquisitionGateStatus, "LOCKED_0_OF_5");
  assert.equal(M355_HONESTY.customerSavingsStatus, "UNMEASURED_UNTIL_CUSTOMER_RUN");
  assert.equal(M355_HONESTY.physicalBoardStatus, "needs real board");
  assert.equal(M355_HONESTY.simulationRankCanOverride, false);
  assert.equal(report.manifest.selectionRule, M355_SELECTED_BY);
  for (const p of report.profiles) assert.equal(p.selection.selectionContract, M355_SELECTION_CONTRACT);
  results.WL355_8 = "PASS";
  console.log("WL355_8 PASS: honesty constants intact (CPU_LIVE sole live, GPU/TPU NOT_AVAILABLE, Virtual Silicon SIMULATION_ONLY, acquisition LOCKED 0 of 5, physical board needs real board)");

  // WL355_9 scope, banned terms, sealed scripts
  const bannedPatterns = [
    { label: "banned-tier-word", re: new RegExp("\\bl" + "ayer\\b", "i") },
    { label: "banned-medical-word", re: new RegExp("diag" + "nos", "i") },
    { label: "banned-person-word", re: new RegExp("\\bpat" + "ients?\\b", "i") },
    { label: "ts-colon", re: new RegExp(":\\s*" + "an" + "y\\b") },
    { label: "ts-as", re: new RegExp("\\bas\\s+" + "an" + "y\\b") },
    { label: "ts-generic", re: new RegExp("<" + "an" + "y>") },
  ];
  const protectedPattern = new RegExp("/r" + "oe|misdiag" + "nos|global-" + "snapshot|\\/global\\/", "i");
  for (const rel of M355_NEW_FILES) {
    assert.ok(existsSync(path.join(ROOT, rel)), "WL355_9: file present " + rel);
    const text = readFileSync(path.join(ROOT, rel), "utf8");
    for (const pat of bannedPatterns) assert.equal(pat.re.test(text), false, "WL355_9: pattern " + pat.label + " in " + rel);
    assert.equal(protectedPattern.test(text), false, "WL355_9: protected path pattern in " + rel);
  }
  const regressionMode = process.env.AETHEL_MILESTONE_REGRESSION === "1";
  const changed = new Set<string>([
    ...lines(git("diff --name-only origin/main")).filter((p) => p !== "tsconfig.tsbuildinfo" && !p.startsWith("reports/")),
    ...lines(git("ls-files --others --exclude-standard")).filter(
      (p) => !p.startsWith(".next/") && !p.startsWith("next-env") && p !== "tsconfig.tsbuildinfo" && !p.startsWith("reports/") && !p.startsWith(".m355-"),
    ),
  ]);
  for (const p of changed) {
    if (regressionMode && !M355_NEW_FILES.includes(p)) continue;
    for (const frozen of FROZEN_PREFIXES) assert.equal(p === frozen || p.startsWith(frozen), false, "WL355_9: protected path " + p);
  }
  assert.equal(lines(git("diff --diff-filter=D --name-only origin/main")).length, 0, "WL355_9: zero deletions");
  assert.equal(git("diff --name-only origin/main -- .github/workflows/ci.yml").trim(), "", "WL355_9: ci.yml untouched");
  if (!regressionMode) {
    for (const p of changed) assert.ok(M355_NEW_FILES.includes(p), "WL355_9: unexpected change " + p);
    for (const f of M355_NEW_FILES) assert.ok(changed.has(f), "WL355_9: expected new file " + f);
  }
  assert.match(ACV_27_SEALED_SHA256, HEX64, "WL355_9: ACV-2.7 sealed digest recorded");
  assert.match(ACV_28_SEALED_SHA256, HEX64, "WL355_9: ACV-2.8 sealed digest recorded");
  for (const s of [ACV_27_SCRIPT, ACV_28_SCRIPT]) {
    assert.equal(git("diff --name-only origin/main -- " + s).trim(), "", "WL355_9: sealed script untouched " + s);
    assert.equal(sha256Hex(readFileSync(path.join(ROOT, s), "utf8")), sha256Hex(git("show origin/main:" + s)), "WL355_9: byte-identical " + s);
  }
  results.WL355_9 = "PASS";
  console.log(
    "WL355_9 PASS: zero banned terms, protected paths clean, ci.yml untouched, sealed ACV scripts byte-identical to origin/main; scope " +
      (regressionMode ? "allowlist skipped (AETHEL_MILESTONE_REGRESSION=1)" : "exactly the 2 new M355 files") +
      "; changed vs origin/main: " + ([...changed].sort().join(", ") || "(none)"),
  );

  // WL355_10 determinism of the published manifest across two independent live executions
  const second = await runM355CpuLiveStrategyRunner();
  const d1 = report.m355CpuLiveStrategyRunnerManifestSha256;
  const d2 = second.m355CpuLiveStrategyRunnerManifestSha256;
  const { m355CpuLiveStrategyRunnerManifestSha256: _a, ...body1 } = report.manifest;
  const { m355CpuLiveStrategyRunnerManifestSha256: _b, ...body2 } = second.manifest;
  void _a;
  void _b;
  assert.match(d1, HEX64);
  assert.equal(d1, sha256Hex(canonicalJson(body1)), "WL355_10: digest is canonical hash of body");
  assert.equal(d1, canonicalSha256(body1), "WL355_10: canonical digest");
  assert.equal(d1, d2, "WL355_10: deterministic manifest digest across two live executions");
  assert.equal(canonicalJson(body1), canonicalJson(body2), "WL355_10: byte-identical manifest bodies");
  const manifestText = canonicalJson(body1);
  assert.equal(/measuredWallMs|measuredValue|liveWinner|workerThreadIds/.test(manifestText), false, "WL355_10: live timing fields excluded from manifest");
  results.WL355_10 = "PASS";
  console.log("WL355_10 PASS: two independent live executions produced byte-identical m355CpuLiveStrategyRunnerManifestSha256=" + d1);

  const passed = Object.values(results).filter((v) => v === "PASS").length;
  const summary = {
    milestone: "M355",
    prPosition: "PR 8 of 20",
    checks: results,
    passed: passed + "/10",
    liveRuns: allRuns.map((r) => ({
      profileId: r.profileId,
      strategyId: r.strategyId,
      role: r.candidateRole,
      workerCount: r.workerCount,
      poolMode: r.poolMode,
      chunkTileElements: r.chunkTileElements,
      barrierCadence: r.barrierCadence,
      parityVerified: r.parityVerified,
      outputDigestSha256: r.outputDigestSha256,
      conservationResidual: r.conservationResidual,
      verifiedValue: r.verifiedValue,
      measuredWallMs: Number(r.measuredWallMs.toFixed(3)),
      measuredValue: r.measuredValue,
    })),
    selections: report.profiles.map((p) => ({
      profileId: p.profileId,
      verifiedValueWinnerStrategyId: p.selection.winnerStrategyId,
      winnerVerifiedValue: p.selection.winnerVerifiedValue,
      liveMeasuredWinnerStrategyId: p.liveWinnerStrategyId,
      liveWinnerMeasuredValue: p.liveWinnerMeasuredValue,
    })),
    parityVerified: report.parityVerifiedCount + "/" + report.liveRunCount,
    conservationZero: report.conservationZeroCount + "/" + report.liveRunCount,
    adversarialRejected: rejected + "/" + probes.length,
    m355CpuLiveStrategyRunnerManifestSha256: d1,
    honesty: M355_HONESTY,
  };
  console.log("SUMMARY " + JSON.stringify(summary));
  console.log("m355CpuLiveStrategyRunnerManifestSha256: " + d1);
  console.log("RESULT: WL355_1-WL355_10 " + passed + "/10 PASS");
  assert.equal(passed, 10);
}

main().catch((err: unknown) => {
  console.error(err);
  process.exit(1);
});
