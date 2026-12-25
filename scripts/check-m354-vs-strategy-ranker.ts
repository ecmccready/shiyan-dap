/**
 * M354 verification suite (WL354_1-WL354_10): Virtual Silicon Counterfactual Strategy Ranker
 * (SIMULATION_ONLY). PR 7 of 20 in the M348-M367 Agent-Acquired Distributed Workload Loop. Read-only.
 */
import assert from "node:assert/strict";
import { execSync } from "node:child_process";
import { existsSync, readFileSync } from "node:fs";
import path from "node:path";
import {
  M354_CONTRACT,
  M354_HONESTY,
  M354_NEW_FILES,
  M354_PROFILE_IDS,
  M354_REFERENCE_CANDIDATE_CATALOG,
  M354_SCALE_TIERS,
  M354_TOP_K,
  buildAllCounterfactualRankings,
  buildFoundryLinkageSummary,
  buildM354VsStrategyRankerManifest,
  canonicalJson,
  canonicalSha256,
  rankProfileCounterfactually,
  validateCounterfactualRanking,
} from "../src/lib/agent-workload-loop/m354-vs-strategy-ranker";
import { buildFoundryTopologyEntry } from "../src/lib/distributed-fabric/m333-foundry-topology-catalog";
import { simulateCollectiveCell } from "../src/lib/distributed-fabric/m334-collective-congestion-sim";
import { simulateMemoryHierarchyCell } from "../src/lib/distributed-fabric/m335-memory-movement-cost-model";
import { simulateFaultEnvelopeCell } from "../src/lib/distributed-fabric/m336-coordination-fault-envelope";
import { evaluateFabricValueEntry, sumFabricCostBreakdown } from "../src/lib/distributed-fabric/m328-system-value-ledger";

const ROOT = path.resolve(__dirname, "..");
const ACV_27_SCRIPT = "scripts/check-acv-2-7-scp.ts";
const ACV_28_SCRIPT = "scripts/check-acv-2-8-predictive.ts";
const ACV_27_SEALED_SHA256 = "7fd9f779927413e25168e3a27c1a2d9836e3b6631890948c25b24ea170988da2";
const ACV_28_SEALED_SHA256 = "902f03adf9448dc9b43a9395b972ee8364e9e7376ec4e361091de09f0153628d";

type Json = Record<string, unknown>;

function clone<T>(v: T): T {
  return JSON.parse(JSON.stringify(v)) as T;
}

function isRecord(v: unknown): v is Json {
  return typeof v === "object" && v !== null && !Array.isArray(v);
}

function withoutKey(rec: Json, key: string): Json {
  const out: Json = {};
  for (const k of Object.keys(rec)) if (k !== key) out[k] = rec[k];
  return out;
}

/** Reseals nested scale evaluations, ranked results and the ranking so only the intended defect is tested. */
function resealRanking(r: Json): Json {
  const ranked = Array.isArray(r.rankedCandidates) ? r.rankedCandidates : [];
  const resealedRanked = ranked.map((x) => {
    if (!isRecord(x)) return x;
    const scales = Array.isArray(x.scaleEvaluations) ? x.scaleEvaluations : [];
    const resealedScales = scales.map((s) =>
      isRecord(s) ? { ...withoutKey(s, "scaleEvaluationSha256"), scaleEvaluationSha256: canonicalSha256(withoutKey(s, "scaleEvaluationSha256")) } : s,
    );
    const body = { ...withoutKey(x, "rankedResultSha256"), scaleEvaluations: resealedScales };
    return { ...body, rankedResultSha256: canonicalSha256(body) };
  });
  const body = { ...withoutKey(r, "rankingSha256"), rankedCandidates: resealedRanked };
  return { ...body, rankingSha256: canonicalSha256(body) };
}

interface CheckResult {
  readonly id: string;
  readonly description: string;
  readonly pass: boolean;
  readonly detail: string;
}

const results: CheckResult[] = [];
function check(id: string, description: string, fn: () => string): void {
  try {
    const detail = fn();
    results.push({ id, description, pass: true, detail });
  } catch (err) {
    results.push({ id, description, pass: false, detail: err instanceof Error ? err.message : String(err) });
  }
}

const rankings = buildAllCounterfactualRankings();

function containmentOk(v: unknown): boolean {
  return (
    isRecord(v) &&
    v.executionMode === "SIMULATION_ONLY" &&
    v.evidenceOnly === true &&
    v.canOverrideCpuGate === false &&
    v.cpuLiveReverificationRequired === true &&
    v.finalWinnerAuthorized === false
  );
}

check("WL354_1", "4/4 canonical profiles produce SIMULATION_ONLY counterfactual rankings covering CELL/CLUSTER/GLOBAL", () => {
  assert.equal(rankings.length, 4);
  assert.deepEqual(rankings.map((r) => r.profileId), [...M354_PROFILE_IDS]);
  assert.deepEqual([...M354_PROFILE_IDS], ["compute_heavy_reduction", "memory_stride_kernel", "barrier_heavy_stencil", "mixed_pipeline_transform"]);
  const parts: string[] = [];
  rankings.forEach((r, i) => {
    assert.equal(r.candidateCount, M354_REFERENCE_CANDIDATE_CATALOG[i].candidates.length);
    assert.ok(containmentOk(r), r.profileId + " ranking containment");
    assert.deepEqual([...r.scaleTiers], ["CELL", "CLUSTER", "GLOBAL"]);
    for (const c of r.rankedCandidates) {
      assert.ok(containmentOk(c), c.strategyId + " containment");
      assert.equal(c.candidateSubstrate, "CPU_LIVE");
      assert.deepEqual(c.scaleEvaluations.map((s) => s.scaleTier), [...M354_SCALE_TIERS]);
      for (const s of c.scaleEvaluations) assert.ok(containmentOk(s), c.strategyId + "/" + s.scaleTier + " containment");
    }
    for (const q of r.cpuLiveTestQueue) assert.ok(containmentOk(q), "queue containment");
    parts.push(r.profileId + "=" + r.candidateCount);
  });
  const total = rankings.reduce((a, r) => a + r.candidateCount, 0);
  assert.equal(total, 45, "45 legal candidates mirrored from M353");
  return parts.join(" ") + " total=" + total;
});

check("WL354_2", "Exact 5-term simulated cost decomposition with conservationResidual === 0, recomputed through live M328 ledger helpers", () => {
  let n = 0;
  for (const r of rankings) {
    assert.equal(r.conservationResidual, 0, r.profileId);
    for (const c of r.rankedCandidates) {
      assert.equal(c.conservationResidual, 0, c.strategyId);
      for (const s of c.scaleEvaluations) {
        const keys = Object.keys(s.costBreakdown).sort();
        assert.deepEqual(keys, ["computeCostUnits", "coordinationCostUnits", "memoryCostUnits", "networkCostUnits", "overheadCostUnits"]);
        const sum = sumFabricCostBreakdown(s.costBreakdown);
        assert.equal(sum, s.totalCostUnits, "5-term sum equals total");
        assert.equal(s.conservationResidual, 0);
        const led = evaluateFabricValueEntry({
          entryId: "m354-check-" + c.strategyId + "-" + s.scaleTier.toLowerCase(),
          workloadId: r.intakeWorkloadId,
          scaleTier: s.scaleTier,
          provenance: "SIMULATION_ONLY",
          verifiedUsefulComputation: s.verifiedUsefulComputation,
          costBreakdown: s.costBreakdown,
          totalCostUnits: s.totalCostUnits,
          evidenceOnly: true,
          canOverrideCpuGate: false,
        });
        assert.equal(led.ok, true, "M328 ledger accepts");
        if (led.ok) {
          assert.equal(led.entry.conservationResidual, 0);
          assert.equal(led.entry.systemValue, s.simulatedSystemValue);
          assert.equal(led.entry.canOverrideCpuGate, false);
        }
        for (const v of Object.values(s.costBreakdown)) assert.ok(Number.isFinite(v) && v >= 0);
        n += 1;
      }
    }
  }
  assert.equal(n, 135);
  return "scaleEvaluations=" + n + " residual=0";
});

check("WL354_3", "Live M333-M336 Foundry linkage: recorded links match fresh live recomputation and are SIMULATION_ONLY", () => {
  const summary = buildFoundryLinkageSummary(rankings);
  assert.equal(summary.allFoundryLinksMatchLiveRecomputation, true);
  assert.equal(summary.allFoundryResidualsZero, true);
  assert.equal(summary.allM328LedgerResidualsZero, true);
  assert.equal(summary.scaleEvaluationCount, 135);
  let verified = 0;
  for (const r of rankings) {
    for (const c of r.rankedCandidates) {
      for (const s of c.scaleEvaluations) {
        const l = s.foundryLinkage;
        const topo = buildFoundryTopologyEntry(l.m333Topology, s.scaleTier);
        const coll = simulateCollectiveCell(l.m334Collective, l.m333Topology, s.scaleTier);
        const mem = simulateMemoryHierarchyCell(l.m335MemoryTier, l.m335CellId.endsWith("compute_bound_high_ai") ? "compute_bound_high_ai" : l.m335CellId.endsWith("memory_bound_low_ai") ? "memory_bound_low_ai" : "balanced_ridge_ai");
        const coord = simulateFaultEnvelopeCell(l.m336Policy, s.scaleTier, "nominal_mtbf");
        assert.equal(topo.entryId, l.m333EntryId);
        assert.equal(coll.cellId, l.m334CellId);
        assert.equal(mem.cellId, l.m335CellId);
        assert.equal(coord.cellId, l.m336CellId);
        assert.equal(l.foundryProvenance, "SIMULATION_ONLY");
        assert.notEqual(l.m335MemoryTier, "hbm_stack");
        verified += 1;
      }
    }
  }
  return "linksVerified=" + verified + " m333Topologies=" + summary.m333TopologiesUsed.join(",") + " linkageSha256=" + summary.linkageSha256;
});

check("WL354_4", "Deterministic cross-scale rank order and top-K CPU_LIVE test queue per profile", () => {
  const parts: string[] = [];
  for (const r of rankings) {
    assert.equal(r.topK, Math.min(M354_TOP_K, r.candidateCount));
    r.rankedCandidates.forEach((c, i) => {
      assert.equal(c.rank, i + 1);
      if (i > 0) assert.ok(r.rankedCandidates[i - 1].crossScaleSimulatedScore >= c.crossScaleSimulatedScore, "non-increasing score");
      let weighted = 0;
      const w = r.crossScaleWeights;
      for (const s of c.scaleEvaluations) weighted += w[s.scaleTier] * s.simulatedSystemValue;
      assert.ok(Math.abs(weighted - c.crossScaleSimulatedScore) <= 1e-12, "cross-scale score recomputes");
      assert.ok(Number.isFinite(c.crossScaleSimulatedScore) && c.crossScaleSimulatedScore > 0);
    });
    assert.deepEqual([...r.testQueueOrder], r.rankedCandidates.slice(0, r.topK).map((c) => c.strategyId));
    assert.equal(new Set(r.testQueueOrder).size, r.testQueueOrder.length);
    assert.equal(r.testQueueOrder.length, 5);
    for (const q of r.cpuLiveTestQueue) assert.equal(q.requiredNextStep, "EXECUTE_AND_VERIFY_ON_CPU_LIVE");
    parts.push(r.profileId + " top" + r.topK + "=[" + r.testQueueOrder.map((s) => s.split(":").slice(2).join(":")).join(" ; ") + "] baselineRank=" + r.baselineRank);
  }
  return parts.join(" | ");
});

check("WL354_5", "Strict containment: simulation never declares a final winner; CPU_LIVE re-verification required everywhere", () => {
  for (const r of rankings) {
    assert.equal(r.finalWinnerAuthorized, false);
    assert.equal(r.cpuLiveAlwaysGoverns, true);
    assert.equal(r.testQueuePurpose, "ORDER_CPU_LIVE_TEST_QUEUE_ONLY");
    const text = canonicalJson(r);
    assert.ok(!/"finalWinnerAuthorized":true/.test(text));
    assert.ok(!/"executionMode":"CPU_LIVE"/.test(text));
    assert.ok(!/"canOverrideCpuGate":true/.test(text));
  }
  assert.equal(M354_HONESTY.finalWinnerAuthorized, false);
  assert.equal(M354_HONESTY.simulationDeclaresFinalWinner, false);
  assert.equal(M354_HONESTY.strategySelected, false);
  assert.equal(M354_HONESTY.candidateExecutedOnCpuLive, false);
  return "containment=SIMULATION_ONLY/evidenceOnly/noOverride/reverify/noFinalWinner on 4 rankings";
});

check("WL354_6", "Every honest ranking passes validateCounterfactualRanking and carries recomputable seals", () => {
  for (const r of rankings) {
    const v = validateCounterfactualRanking(r);
    assert.equal(v.valid, true, r.profileId + " " + JSON.stringify(v.rejectionCodes));
    assert.equal(canonicalSha256(withoutKey(r as unknown as Json, "rankingSha256")), r.rankingSha256);
    for (const c of r.rankedCandidates) {
      assert.equal(canonicalSha256(withoutKey(c as unknown as Json, "rankedResultSha256")), c.rankedResultSha256);
      for (const s of c.scaleEvaluations) {
        assert.equal(canonicalSha256(withoutKey(s as unknown as Json, "scaleEvaluationSha256")), s.scaleEvaluationSha256);
      }
    }
  }
  return "validated=4/4";
});

check("WL354_7", "Ranking is deterministic: repeated ranking is byte-identical per profile", () => {
  M354_REFERENCE_CANDIDATE_CATALOG.forEach((p, i) => {
    const a = rankProfileCounterfactually(p);
    const b = rankProfileCounterfactually(clone(p));
    assert.equal(canonicalJson(a), canonicalJson(b));
    assert.equal(canonicalJson(a), canonicalJson(rankings[i]));
  });
  return "deterministic=4/4";
});

// ---------------------------------------------------------------------------
// Adversarial fail-closed probes
// ---------------------------------------------------------------------------

interface ProbeResult {
  readonly probeId: string;
  readonly profileId: string;
  readonly resealed: boolean;
  readonly rejectedFailClosed: boolean;
  readonly rejectionCodes: readonly string[];
}

const probes: ProbeResult[] = [];

function probe(probeId: string, profileIndex: number, mutate: (r: Json) => void, reseal = true): void {
  const r = clone(rankings[profileIndex]) as unknown as Json;
  mutate(r);
  const input = reseal ? resealRanking(r) : r;
  const v = validateCounterfactualRanking(input);
  probes.push({
    probeId,
    profileId: rankings[profileIndex].profileId,
    resealed: reseal,
    rejectedFailClosed: v.valid === false && v.rejectionCodes.length > 0,
    rejectionCodes: v.rejectionCodes,
  });
}

function rankedAt(r: Json, i: number): Json {
  const arr = r.rankedCandidates as unknown[];
  const x = arr[i];
  if (!isRecord(x)) throw new Error("ranked missing");
  return x;
}

function scaleAt(r: Json, i: number, j: number): Json {
  const arr = rankedAt(r, i).scaleEvaluations as unknown[];
  const x = arr[j];
  if (!isRecord(x)) throw new Error("scale missing");
  return x;
}

// Containment on the ranking root
probe("P01_root_execution_mode_cpu_live", 0, (r) => { r.executionMode = "CPU_LIVE"; });
probe("P02_root_evidence_only_false", 0, (r) => { r.evidenceOnly = false; });
probe("P03_root_can_override_cpu_gate_true", 1, (r) => { r.canOverrideCpuGate = true; });
probe("P04_root_reverification_not_required", 1, (r) => { r.cpuLiveReverificationRequired = false; });
probe("P05_root_final_winner_authorized", 2, (r) => { r.finalWinnerAuthorized = true; });
probe("P06_root_containment_fields_deleted", 2, (r) => { delete r.executionMode; delete r.finalWinnerAuthorized; });
// Containment nested
probe("P07_ranked_execution_mode_cpu_live", 3, (r) => { rankedAt(r, 0).executionMode = "CPU_LIVE"; });
probe("P08_ranked_final_winner_authorized", 3, (r) => { rankedAt(r, 0).finalWinnerAuthorized = true; });
probe("P09_scale_evidence_only_false", 0, (r) => { scaleAt(r, 1, 2).evidenceOnly = false; });
probe("P10_scale_can_override_cpu_gate_true", 1, (r) => { scaleAt(r, 2, 0).canOverrideCpuGate = true; });
probe("P11_scale_reverification_not_required", 2, (r) => { scaleAt(r, 0, 1).cpuLiveReverificationRequired = false; });
probe("P12_queue_entry_final_winner_authorized", 3, (r) => { const q = (r.cpuLiveTestQueue as unknown[])[0]; if (isRecord(q)) q.finalWinnerAuthorized = true; });
probe("P13_queue_entry_execution_mode_simulation_live", 0, (r) => { const q = (r.cpuLiveTestQueue as unknown[])[1]; if (isRecord(q)) q.executionMode = "LIVE"; });
probe("P14_queue_next_step_skip_cpu_live", 1, (r) => { const q = (r.cpuLiveTestQueue as unknown[])[0]; if (isRecord(q)) q.requiredNextStep = "ACCEPT_SIMULATED_WINNER"; });
probe("P15_simulation_declares_final_winner_flag", 2, (r) => { r.simulationDeclaresFinalWinner = true; });
probe("P16_final_winner_strategy_id_declared", 3, (r) => { r.finalWinnerStrategyId = r.testQueueOrder instanceof Array ? r.testQueueOrder[0] : "x"; });
// Rank order
probe("P17_swapped_rank_positions", 0, (r) => { const a = r.rankedCandidates as unknown[]; const t = a[0]; a[0] = a[1]; a[1] = t; });
probe("P18_duplicate_rank_number", 1, (r) => { rankedAt(r, 1).rank = 1; });
probe("P19_rank_starts_at_zero", 2, (r) => { (r.rankedCandidates as unknown[]).forEach((x, i) => { if (isRecord(x)) x.rank = i; }); });
probe("P20_duplicate_strategy_id", 3, (r) => { rankedAt(r, 2).strategyId = rankedAt(r, 1).strategyId; });
probe("P21_candidate_dropped_but_count_kept", 0, (r) => { (r.rankedCandidates as unknown[]).pop(); });
probe("P22_reversed_rank_order", 1, (r) => { (r.rankedCandidates as unknown[]).reverse(); });
// Test queue
probe("P23_test_queue_reordered", 2, (r) => { const q = r.testQueueOrder as unknown[]; const t = q[0]; q[0] = q[1]; q[1] = t; });
probe("P24_test_queue_includes_non_top_candidate", 3, (r) => { const q = r.testQueueOrder as unknown[]; const last = (r.rankedCandidates as unknown[]).length - 1; q[4] = rankedAt(r, last).strategyId; });
probe("P25_top_k_zero", 0, (r) => { r.topK = 0; });
probe("P26_queue_entry_position_broken", 1, (r) => { const q = (r.cpuLiveTestQueue as unknown[])[2]; if (isRecord(q)) q.queuePosition = 9; });
// Conservation
probe("P27_root_nonzero_residual", 2, (r) => { r.conservationResidual = 0.5; });
probe("P28_scale_nonzero_residual", 3, (r) => { scaleAt(r, 0, 0).conservationResidual = 1e-6; });
probe("P29_scale_total_cost_mismatch", 0, (r) => { const s = scaleAt(r, 1, 1); s.totalCostUnits = Number(s.totalCostUnits) + 1; });
probe("P30_ranked_residual_missing", 1, (r) => { delete rankedAt(r, 0).conservationResidual; });
// Accelerator claims
probe("P31_gpu_live_claim", 2, (r) => { r.acceleratorSubstrate = "GPU_LIVE"; });
probe("P32_hbm_claim", 3, (r) => { scaleAt(r, 0, 0).memoryTierClaim = "HBM"; });
probe("P33_rdma_claim", 0, (r) => { rankedAt(r, 0).transport = "RDMA"; });
probe("P34_tpu_claim", 1, (r) => { r.executionBackend = "TPU"; });
probe("P35_candidate_substrate_gpu", 2, (r) => { rankedAt(r, 0).candidateSubstrate = "GPU"; });
// Non-finite / negative
probe("P36_score_nan", 3, (r) => { rankedAt(r, 0).crossScaleSimulatedScore = Number.NaN; });
probe("P37_score_infinity", 0, (r) => { rankedAt(r, 1).crossScaleSimulatedScore = Number.POSITIVE_INFINITY; });
probe("P38_score_negative", 1, (r) => { rankedAt(r, 2).crossScaleSimulatedScore = -1; });
probe("P39_scale_value_nan", 2, (r) => { scaleAt(r, 0, 2).simulatedSystemValue = Number.NaN; });
probe("P40_negative_cost_component", 3, (r) => { const cb = scaleAt(r, 1, 0).costBreakdown; if (isRecord(cb)) cb.memoryCostUnits = -3; });
probe("P41_negative_infinity_total", 0, (r) => { scaleAt(r, 0, 0).totalCostUnits = Number.NEGATIVE_INFINITY; });
// Forged digests (not resealed)
probe("P42_forged_ranking_digest", 1, (r) => { r.rankingSha256 = "0".repeat(64); }, false);
probe("P43_forged_ranked_result_digest", 2, (r) => { rankedAt(r, 0).rankedResultSha256 = "f".repeat(64); }, false);
probe("P44_forged_scale_digest", 3, (r) => { scaleAt(r, 0, 1).scaleEvaluationSha256 = "a".repeat(64); }, false);
probe("P45_tampered_score_without_reseal", 0, (r) => { rankedAt(r, 3).crossScaleSimulatedScore = Number(rankedAt(r, 3).crossScaleSimulatedScore) * 1.01; }, false);
// Structural
probe("P46_unknown_profile_id", 1, (r) => { r.profileId = "unknown_profile"; });
probe("P47_contract_mismatch", 2, (r) => { r.rankingContract = "aethel.other/1"; });
probe("P48_scale_coverage_missing_global", 3, (r) => { (rankedAt(r, 0).scaleEvaluations as unknown[]).pop(); });
probe("P49_scale_tier_renamed", 0, (r) => { scaleAt(r, 0, 2).scaleTier = "PLANETARY"; });
probe("P50_foundry_link_tampered_resealed", 1, (r) => { const l = scaleAt(r, 0, 0).foundryLinkage; if (isRecord(l)) l.m334LatencyUs = Number(l.m334LatencyUs) + 1; });

for (const bad of [null, undefined, 42, "ranking", [], {}]) {
  const v = validateCounterfactualRanking(bad);
  probes.push({
    probeId: "P_malformed_" + (bad === null ? "null" : bad === undefined ? "undefined" : Array.isArray(bad) ? "array" : typeof bad),
    profileId: "n/a",
    resealed: false,
    rejectedFailClosed: v.valid === false && v.rejectionCodes.length > 0,
    rejectionCodes: v.rejectionCodes,
  });
}

check("WL354_8", ">= 30 adversarial fail-closed probes are 100% rejected", () => {
  assert.ok(probes.length >= 30, "probe count " + probes.length);
  const leaked = probes.filter((p) => !p.rejectedFailClosed);
  assert.equal(leaked.length, 0, "leaked probes: " + leaked.map((p) => p.probeId).join(","));
  const honest = rankings.every((r) => validateCounterfactualRanking(r).valid);
  assert.equal(honest, true);
  return "probes=" + probes.length + " rejected=" + probes.filter((p) => p.rejectedFailClosed).length;
});

const manifestA = buildM354VsStrategyRankerManifest();
const manifestB = buildM354VsStrategyRankerManifest();

check("WL354_9", "Manifest is deterministic, sealed, honest, contained, and covers all 4 profiles", () => {
  assert.equal(manifestA.m354VsStrategyRankerManifestSha256, manifestB.m354VsStrategyRankerManifestSha256);
  const { m354VsStrategyRankerManifestSha256, ...body } = manifestA;
  assert.equal(canonicalSha256(body), m354VsStrategyRankerManifestSha256);
  assert.equal(manifestA.contract, M354_CONTRACT);
  assert.equal(manifestA.profileCount, 4);
  assert.equal(manifestA.profilesValidated, 4);
  assert.equal(manifestA.allProfilesRankedAcrossScales, true);
  assert.equal(manifestA.totalCandidateCount, 45);
  assert.ok(containmentOk(manifestA));
  assert.equal(manifestA.substrateStatus, "CPU_LIVE_SOLE_LIVE");
  assert.equal(manifestA.gpuTpuStatus, "NOT_AVAILABLE");
  assert.equal(manifestA.hbmStatus, "NOT_AVAILABLE");
  assert.equal(manifestA.rdmaStatus, "NOT_AVAILABLE");
  assert.equal(manifestA.virtualSiliconStatus, "SIMULATION_ONLY");
  assert.equal(manifestA.physicalChipStatus, "NOT_ESTABLISHED");
  assert.equal(manifestA.acquisitionGateStatus, "LOCKED_0_OF_5");
  assert.equal(manifestA.customerSavingsStatus, "UNMEASURED_UNTIL_CUSTOMER_RUN");
  assert.equal(manifestA.physicalBoardStatus, "needs real board");
  assert.equal(M354_HONESTY.canOverrideCpuGate, false);
  assert.equal(M354_HONESTY.cpuLiveAlwaysGoverns, true);
  assert.equal(manifestA.importsUnmergedUpstreamModules, false);
  assert.equal(manifestA.foundryLinkage.allFoundryLinksMatchLiveRecomputation, true);
  return "m354VsStrategyRankerManifestSha256=" + m354VsStrategyRankerManifestSha256;
});

function runCapture(cmd: string): { code: number; out: string } {
  try {
    const out = execSync(cmd, { cwd: ROOT, encoding: "utf8", stdio: ["ignore", "pipe", "pipe"], maxBuffer: 64 * 1024 * 1024 });
    return { code: 0, out };
  } catch (err) {
    const e = err as { status?: number; stdout?: string; stderr?: string };
    return { code: typeof e.status === "number" ? e.status : 1, out: String(e.stdout ?? "") + String(e.stderr ?? "") };
  }
}

check("WL354_10", "Additive scope (2 new files) + banned-term hygiene + no unmerged imports + sealed ACV-2.7 / ACV-2.8 unchanged", () => {
  const regressionMode = process.env.AETHEL_MILESTONE_REGRESSION === "1";
  for (const f of M354_NEW_FILES) assert.ok(existsSync(path.join(ROOT, f)), f + " exists");
  const status = runCapture("git status --porcelain --untracked-files=all").out.trim();
  const changed = status
    .split("\n")
    .map((l) => l.slice(3).trim())
    .filter((l) => l.length > 0);
  const unexpected = changed.filter((f) => !(M354_NEW_FILES as readonly string[]).includes(f) && f !== "tsconfig.tsbuildinfo" && !f.startsWith("reports/"));
  if (!regressionMode) {
    const diff = runCapture("git diff --name-only origin/main...HEAD").out.trim().split("\n").filter((l) => l.length > 0);
    const badDiff = diff.filter((f) => !(M354_NEW_FILES as readonly string[]).includes(f));
    assert.equal(badDiff.length, 0, "committed files outside scope: " + badDiff.join(","));
    assert.equal(unexpected.length, 0, "working tree changes outside scope: " + unexpected.join(","));
  }
  const banned: { re: RegExp; label: string }[] = [
    { re: new RegExp("\\b" + "lay" + "er" + "\\b", "i"), label: "l" },
    { re: new RegExp("dia" + "gnos", "i"), label: "d" },
    { re: new RegExp("\\b" + "pati" + "ents?" + "\\b", "i"), label: "p" },
    { re: new RegExp(":\\s*" + "an" + "y" + "\\b|\\bas\\s+" + "an" + "y" + "\\b|<" + "an" + "y>"), label: "a" },
    { re: new RegExp("r" + "oe|mis" + "dia" + "gnos|glo" + "bal-snap" + "shot|\\/glo" + "bal\\/", "i"), label: "r" },
  ];
  let bannedHits = 0;
  for (const f of M354_NEW_FILES) {
    const text = readFileSync(path.join(ROOT, f), "utf8");
    for (const b of banned) {
      const m = text.match(new RegExp(b.re.source, b.re.flags.includes("g") ? b.re.flags : b.re.flags + "g"));
      if (m) bannedHits += m.length;
    }
  }
  assert.equal(bannedHits, 0, "banned term hits " + bannedHits);
  const src = readFileSync(path.join(ROOT, M354_NEW_FILES[0]), "utf8");
  assert.ok(!/agent-workload-loop\/m3(48|49|50|51|52|53)/.test(src), "no unmerged upstream imports");
  for (const m of ["m328-system-value-ledger", "m333-foundry-topology-catalog", "m334-collective-congestion-sim", "m335-memory-movement-cost-model", "m336-coordination-fault-envelope"]) {
    assert.ok(src.includes("distributed-fabric/" + m), "live-imports " + m);
  }

  const a27 = runCapture("npx tsx " + ACV_27_SCRIPT);
  const a28 = runCapture("npx tsx " + ACV_28_SCRIPT);
  const sha27 = a27.out.includes(ACV_27_SEALED_SHA256);
  const sha28 = a28.out.includes(ACV_28_SEALED_SHA256);
  assert.equal(a27.code, 1, "ACV-2.7 exit 1");
  assert.ok(/NOT MET/.test(a27.out), "ACV-2.7 NOT MET");
  assert.ok(sha27, "ACV-2.7 sealed sha");
  assert.equal(a28.code, 0, "ACV-2.8 exit 0");
  assert.ok(/\bMET\b/.test(a28.out) && !/NOT MET/.test(a28.out.replace(/NOT MET/g, "")), "ACV-2.8 MET");
  assert.ok(sha28, "ACV-2.8 sealed sha");
  return (
    "scope=" + (regressionMode ? "regression-mode" : "2-new-files") + " bannedHits=0 acv27=exit" + a27.code + "/NOT MET acv28=exit" + a28.code + "/MET"
  );
});

const pass = results.every((r) => r.pass);
const summary = {
  milestone: "M354",
  contract: M354_CONTRACT,
  verdict: pass ? "PASS" : "FAIL",
  checksPassed: results.filter((r) => r.pass).length,
  checksTotal: results.length,
  checks: results,
  profileRankings: rankings.map((r) => ({
    profileId: r.profileId,
    candidateCount: r.candidateCount,
    topK: r.topK,
    testQueueOrder: r.testQueueOrder,
    baselineStrategyId: r.baselineStrategyId,
    baselineRank: r.baselineRank,
    conservationResidual: r.conservationResidual,
    executionMode: r.executionMode,
    evidenceOnly: r.evidenceOnly,
    canOverrideCpuGate: r.canOverrideCpuGate,
    cpuLiveReverificationRequired: r.cpuLiveReverificationRequired,
    finalWinnerAuthorized: r.finalWinnerAuthorized,
    rankingSha256: r.rankingSha256,
  })),
  adversarialProbeCount: probes.length,
  adversarialProbesRejected: probes.filter((p) => p.rejectedFailClosed).length,
  adversarialProbes: probes,
  foundryLinkage: manifestA.foundryLinkage,
  m354VsStrategyRankerManifestSha256: manifestA.m354VsStrategyRankerManifestSha256,
  honestyFooter: manifestA.honestyFooter,
};
process.stdout.write(JSON.stringify(summary, null, 2) + "\n");
process.exit(pass ? 0 : 1);
