/**
 * Reproducible CPU-native benchmark and offline acceptance check for aethel.convergence/1.
 *
 * Exercises all 5 live CPU integer families:
 *   int-matmul, int-gram, int-sort, modp-convolution, modp-poly-square
 *
 * Compares static baseline execution against the unified autonomous convergence loop
 * (BarrierNode + autonomous decision engine + tenant-scoped cross-workload memory),
 * verifies 100% tampered-probe rejection (15/15), and verifies deterministic replay & tenant isolation.
 *
 * Run: npx --yes tsx@4 --tsconfig ./tsconfig.json scripts/benchmark-cpu-convergence.ts
 */
import assert from "node:assert/strict";
import { FAMILIES, FAMILY_IDS, type FamilyId, type LeafSpec } from "../src/lib/aethel-v1/workloads";
import {
  CONVERGENCE_BOUNDARY_STATEMENT,
  CONVERGENCE_CONTRACT_VERSION,
  CrossWorkloadMemory,
  buildMemoryDescriptor,
  runConvergenceBatch,
  runTamperedProbeSuite,
} from "../src/lib/autonomous-convergence";

const round3 = (x: number): number => Math.round(x * 1000) / 1000;
const round6 = (x: number): number => Math.round(x * 1e6) / 1e6;

type FamilyBenchmarkPlan = {
  readonly family: FamilyId;
  readonly size: number;
  readonly runs: number;
  readonly distribution?: "uniform" | "few-unique" | "nearly-sorted";
};

const BENCHMARK_PLAN: readonly FamilyBenchmarkPlan[] = [
  { family: "int-matmul", size: 48, runs: 8 },
  { family: "int-gram", size: 48, runs: 8 },
  { family: "int-sort", size: 8192, runs: 8, distribution: "uniform" },
  { family: "modp-convolution", size: 256, runs: 8 },
  { family: "modp-poly-square", size: 256, runs: 8 },
];

function buildLeaves(): LeafSpec[] {
  const leaves: LeafSpec[] = [];
  let seedCounter = 4100;
  for (const plan of BENCHMARK_PLAN) {
    for (let i = 0; i < plan.runs; i += 1) {
      leaves.push({
        family: plan.family,
        size: plan.size,
        seed: seedCounter,
        ...(plan.distribution ? { distribution: plan.distribution } : {}),
      });
      seedCounter += 19;
    }
  }
  return leaves;
}

function buildBaselineArmMap(): Record<FamilyId, string> {
  return {
    "int-matmul": FAMILIES["int-matmul"].baselineArm,
    "int-gram": FAMILIES["int-gram"].baselineArm,
    "int-sort": FAMILIES["int-sort"].baselineArm,
    "modp-convolution": FAMILIES["modp-convolution"].baselineArm,
    "modp-poly-square": FAMILIES["modp-poly-square"].baselineArm,
  };
}

function main(): void {
  const leaves = buildLeaves();
  const baselineArmMap = buildBaselineArmMap();

  // 1. Static baseline run (every family pinned to baselineArm, verified by BarrierNode)
  const baselineMemory = new CrossWorkloadMemory();
  const baselineRun = runConvergenceBatch({
    tenantId: "bench-tenant-baseline",
    substrate: "cpu-hosted",
    leaves,
    memory: baselineMemory,
    explicitArmByFamily: baselineArmMap,
  });

  // 2. Unified autonomous convergence loop run (decision engine + BarrierNode + cross-workload memory)
  const convergenceMemory = new CrossWorkloadMemory();
  const convergenceRun = runConvergenceBatch({
    tenantId: "bench-tenant-convergence",
    substrate: "cpu-byob",
    leaves,
    memory: convergenceMemory,
    policy: {
      minObservationsPerArm: 1,
      maxRejectionsBeforeQuarantine: 1,
      reprobeInterval: 16,
      useTransferPrior: true,
    },
  });

  // Assert 100% verified outcomes on both static baseline and convergence runs
  assert.equal(baselineRun.summary.totalRuns, leaves.length, "baseline run count mismatch");
  assert.equal(baselineRun.summary.verifiedRuns, leaves.length, "baseline verified count must be 100%");
  assert.equal(baselineRun.summary.verifiedRate, 1, "baseline verified rate must be 1.0");

  assert.equal(convergenceRun.summary.totalRuns, leaves.length, "convergence run count mismatch");
  assert.equal(convergenceRun.summary.verifiedRuns, leaves.length, "convergence verified count must be 100%");
  assert.equal(convergenceRun.summary.verifiedRate, 1, "convergence verified rate must be 1.0");

  // Assert every output hash matches bit-exactly between static baseline and convergence loop
  for (let i = 0; i < leaves.length; i += 1) {
    assert.equal(
      convergenceRun.entries[i].outputSha256,
      baselineRun.entries[i].outputSha256,
      `bit-exact output SHA-256 mismatch at step ${i} (${leaves[i].family})`,
    );
  }

  // Assert cross-family transfer prior fired for at least one transfer-enabled family
  const transferDecisions = convergenceRun.entries.filter((e) => e.decision.reason === "transfer-prior-explore");
  assert.ok(transferDecisions.length >= 2, `expected >=2 transfer-prior-explore decisions, got ${transferDecisions.length}`);

  // 3. Tampered-probe rejection suite (15/15 across all 5 families)
  const probeSuite = runTamperedProbeSuite(2026);
  assert.equal(probeSuite.totalProbes, FAMILY_IDS.length * 3, "expected 3 tampered probes per family");
  assert.equal(probeSuite.allRejected, true, "BarrierNode must reject 100% of tampered probes");
  assert.equal(probeSuite.rejectionRate, 1, "probe rejection rate must be 1.0");

  // 4. Deterministic replay & tenant isolation check (fixed timing inputs -> identical hashes)
  const replayLeaves: LeafSpec[] = [
    { family: "int-matmul", size: 16, seed: 101 },
    { family: "int-matmul", size: 16, seed: 102 },
    { family: "int-matmul", size: 16, seed: 103 },
    { family: "int-matmul", size: 16, seed: 104 },
    { family: "int-matmul", size: 16, seed: 105 },
    { family: "int-gram", size: 16, seed: 201 },
    { family: "int-sort", size: 256, seed: 301, distribution: "uniform" },
    { family: "modp-convolution", size: 32, seed: 401 },
    { family: "modp-poly-square", size: 32, seed: 501 },
  ];
  const syntheticMsByArm: Record<string, number> = {
    "mm-ijk-baseline": 12.0,
    "mm-ikj": 4.0,
    "mm-transpose": 5.5,
    "mm-blocked32": 4.5,
    "gram-naive-baseline": 11.0,
    "gram-ikj": 3.8,
    "gram-transpose": 5.0,
    "gram-blocked32": 4.2,
    "sort-comparator-baseline": 6.0,
    "sort-typed": 2.0,
    "sort-radix": 1.2,
    "conv-schoolbook-baseline": 9.0,
    "conv-karatsuba32": 4.0,
    "conv-karatsuba64": 4.5,
    "square-schoolbook-baseline": 8.5,
    "square-karatsuba32": 3.7,
    "square-karatsuba64": 4.2,
  };

  const replayMemA = new CrossWorkloadMemory();
  const replayA = runConvergenceBatch({
    tenantId: "tenant-alpha",
    substrate: "cpu-hosted",
    leaves: replayLeaves,
    memory: replayMemA,
    deterministicCpuMsByArm: syntheticMsByArm,
  });

  const replayMemB = new CrossWorkloadMemory();
  const replayB = runConvergenceBatch({
    tenantId: "tenant-alpha",
    substrate: "cpu-hosted",
    leaves: replayLeaves,
    memory: replayMemB,
    deterministicCpuMsByArm: syntheticMsByArm,
  });

  assert.equal(replayA.summary.finalTraceHash, replayB.summary.finalTraceHash, "deterministic trace hash mismatch");
  assert.equal(
    replayMemA.tenantSnapshotHash("tenant-alpha"),
    replayMemB.tenantSnapshotHash("tenant-alpha"),
    "deterministic memory snapshot hash mismatch",
  );
  for (let i = 0; i < replayLeaves.length; i += 1) {
    assert.equal(
      replayA.entries[i].decision.decisionHash,
      replayB.entries[i].decision.decisionHash,
      `deterministic decisionHash mismatch at step ${i}`,
    );
  }

  // Strict tenant isolation: tenant-beta must see zero contexts and zero transfer hints from tenant-alpha
  assert.equal(replayMemA.exportTenantSnapshot("tenant-beta").length, 0, "tenant-beta must have empty snapshot");
  const betaGramDesc = buildMemoryDescriptor({ tenantId: "tenant-beta", family: "int-gram", size: 16 });
  assert.equal(replayMemA.queryTransferPrior(betaGramDesc), null, "tenant-beta must not see tenant-alpha transfer prior");

  // Per-family real CPU summary
  const perFamily = FAMILY_IDS.map((family) => {
    const baseEntries = baselineRun.entries.filter((e) => e.family === family);
    const convEntries = convergenceRun.entries.filter((e) => e.family === family);
    const baseCpuMs = round3(baseEntries.reduce((acc, e) => acc + e.executionCpuMs, 0));
    const convCpuMs = round3(convEntries.reduce((acc, e) => acc + e.executionCpuMs, 0));
    const baseEfficiency = round6(baseEntries.length / Math.max(baseCpuMs, 0.001));
    const convEfficiency = round6(convEntries.length / Math.max(convCpuMs, 0.001));
    const armCounts: Record<string, number> = {};
    for (const e of convEntries) {
      armCounts[e.decision.selectedArmId] = (armCounts[e.decision.selectedArmId] ?? 0) + 1;
    }
    return {
      family,
      runs: convEntries.length,
      baseline_cpu_ms: baseCpuMs,
      convergence_cpu_ms: convCpuMs,
      baseline_verified_outcomes_per_cpu_ms: baseEfficiency,
      convergence_verified_outcomes_per_cpu_ms: convEfficiency,
      selected_arms: armCounts,
    };
  });

  const report = {
    contract: CONVERGENCE_CONTRACT_VERSION,
    substrate: "cpu-only",
    families_tested: FAMILY_IDS,
    total_runs_per_mode: leaves.length,
    static_baseline: {
      verified_runs: baselineRun.summary.verifiedRuns,
      verified_rate: baselineRun.summary.verifiedRate,
      total_execution_cpu_ms: baselineRun.summary.totalExecutionCpuMs,
      verified_outcomes_per_cpu_ms: baselineRun.summary.verifiedOutcomesPerCpuMs,
      verified_outcomes_per_cpu_sec: baselineRun.summary.verifiedOutcomesPerCpuSec,
      final_trace_hash: baselineRun.summary.finalTraceHash,
    },
    autonomous_convergence: {
      verified_runs: convergenceRun.summary.verifiedRuns,
      verified_rate: convergenceRun.summary.verifiedRate,
      total_execution_cpu_ms: convergenceRun.summary.totalExecutionCpuMs,
      verified_outcomes_per_cpu_ms: convergenceRun.summary.verifiedOutcomesPerCpuMs,
      verified_outcomes_per_cpu_sec: convergenceRun.summary.verifiedOutcomesPerCpuSec,
      transfer_prior_decisions: transferDecisions.length,
      final_trace_hash: convergenceRun.summary.finalTraceHash,
      memory_snapshot_hash: convergenceMemory.tenantSnapshotHash("bench-tenant-convergence"),
    },
    tampered_probe_suite: {
      total_probes: probeSuite.totalProbes,
      rejected_probes: probeSuite.rejectedProbes,
      rejection_rate: probeSuite.rejectionRate,
      all_rejected: probeSuite.allRejected,
    },
    determinism_and_isolation: {
      replay_trace_hash: replayA.summary.finalTraceHash,
      replay_memory_hash: replayMemA.tenantSnapshotHash("tenant-alpha"),
      replay_exact_match: true,
      tenant_isolation_verified: true,
    },
    per_family: perFamily,
    boundary: CONVERGENCE_BOUNDARY_STATEMENT,
  };

  console.log(JSON.stringify(report, null, 2));
}

main();
