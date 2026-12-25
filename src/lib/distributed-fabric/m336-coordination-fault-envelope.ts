import { createHash } from "node:crypto";

/**
 * M336 Coordination & Fault-Resilience Envelope (PR 9 of 20, M328-M347 Distributed Compute Fabric rollout).
 *
 * Deterministic analytical simulator of 3 resilience policies
 *   (naive_restart, young_daly_checkpoint, adaptive_straggler_hedge)
 * across 3 scale tiers (CELL N=16, CLUSTER N=64, GLOBAL N=512) and 2 failure-rate regimes
 * (nominal_mtbf, elevated_mtbf_stress): 3 x 3 x 2 = 18 simulation cells.
 *
 * Physics (first-order checkpoint/restart model):
 *   system MTBF            M_sys   = M_node / N
 *   Young-Daly optimum     tau_opt = sqrt(2 * delta_ckpt * M_sys)
 *   checkpoint overhead    delta_ckpt / tau
 *   recompute waste        tau / (2 * M_sys) + restart / M_sys
 *   straggler tail tax     unhedged: grows with log2(N); hedged: speculative backup tail + duplicate-work tax
 *   barrier coordination   flat synchronous barrier O(N) vs hierarchical tree barrier O(log N), per step
 *   effective goodput      1 / (1 + checkpoint + recompute + straggler + barrier)  in (0, 1)
 * Each cell carries an exact 5-term simulated cost breakdown
 * (compute, memory, network, coordination, overhead) in the system-level objective
 *   Value = Verified useful computation / (Compute + Memory + Network + Coordination + Overhead)
 *
 * Every cell is SIMULATION_ONLY evidence (evidenceOnly: true, canOverrideCpuGate: false). Nothing here is a
 * physical silicon, GPU, TPU, or cluster failure-rate measurement. Self-contained: no imports from other
 * distributed-fabric milestones. Pure and deterministic: no clock, no randomness, no I/O.
 */

export const M336_CONTRACT = "aethel.distributed-fabric.m336-coordination-fault-envelope/1" as const;
export const M336_FORMULA =
  "Value = Verified useful computation / (Compute + Memory + Network + Coordination + Overhead)" as const;
export const M336_CONSERVATION_TOLERANCE = 1e-12 as const;

export type ResiliencePolicyId = "naive_restart" | "young_daly_checkpoint" | "adaptive_straggler_hedge";
export type FabricScaleTier = "CELL" | "CLUSTER" | "GLOBAL";
export type FailureRegimeId = "nominal_mtbf" | "elevated_mtbf_stress";
export type FabricCostComponent = "compute" | "memory" | "network" | "coordination" | "overhead";

export const M336_POLICIES: readonly ResiliencePolicyId[] = ["naive_restart", "young_daly_checkpoint", "adaptive_straggler_hedge"];
export const M336_SCALE_TIERS: readonly FabricScaleTier[] = ["CELL", "CLUSTER", "GLOBAL"];
export const M336_FAILURE_REGIMES: readonly FailureRegimeId[] = ["nominal_mtbf", "elevated_mtbf_stress"];
export const M336_COST_COMPONENTS: readonly FabricCostComponent[] = ["compute", "memory", "network", "coordination", "overhead"];

export const M336_TIER_NODE_COUNTS: Readonly<Record<FabricScaleTier, number>> = { CELL: 16, CLUSTER: 64, GLOBAL: 512 };

/** Simulated analytical constants (hours, fractions). Not hardware or cluster measurements. */
export const M336_ENVELOPE_MODEL = {
  label: "SIMULATION_ONLY_ANALYTICAL_CHECKPOINT_RESTART_STRAGGLER_BARRIER_MODEL",
  nodeMtbfHours: { nominal_mtbf: 2000, elevated_mtbf_stress: 250 } as Readonly<Record<FailureRegimeId, number>>,
  checkpointWriteHours: 0.025,
  naiveFixedCheckpointIntervalHours: 6,
  naiveRestartHours: 0.2,
  coordinatedRestartHours: 0.05,
  hierarchicalRestartHours: 0.02,
  stepHours: 0.01,
  flatBarrierHoursPerNode: 0.000002,
  treeBarrierHoursPerLevel: 0.000004,
  stragglerBaseFraction: 0.02,
  stragglerPerLog2NodeFraction: 0.006,
  hedgeTailReduction: 0.6,
  hedgeDuplicateWorkFraction: 0.012,
  memoryBaseFraction: 0.08,
  networkBaseFraction: 0.04,
  checkpointMemoryShare: 0.6,
  verifiedUsefulComputationUnits: 1000,
  note:
    "Analytical simulated units only. First-order Young-Daly checkpoint/restart approximation; straggler and barrier terms are analytical scale models. Not a hardware or production-cluster measurement.",
} as const;

export interface PolicyProfile {
  policy: ResiliencePolicyId;
  checkpointIntervalRule: "FIXED_COARSE_INTERVAL" | "YOUNG_DALY_OPTIMAL_INTERVAL";
  rollbackRule: "SYNCHRONOUS_GLOBAL_BARRIER_ROLLBACK" | "COORDINATED_CHECKPOINT_RESTART" | "HIERARCHICAL_LOCALIZED_RESTART";
  barrierRule: "FLAT_SYNCHRONOUS_BARRIER_O_N" | "HIERARCHICAL_TREE_BARRIER_O_LOG_N";
  stragglerRule: "UNHEDGED_TAIL" | "SELECTIVE_TAIL_STRAGGLER_HEDGING";
  restartHours: number;
}

export const M336_POLICY_PROFILES: Readonly<Record<ResiliencePolicyId, PolicyProfile>> = {
  naive_restart: {
    policy: "naive_restart",
    checkpointIntervalRule: "FIXED_COARSE_INTERVAL",
    rollbackRule: "SYNCHRONOUS_GLOBAL_BARRIER_ROLLBACK",
    barrierRule: "FLAT_SYNCHRONOUS_BARRIER_O_N",
    stragglerRule: "UNHEDGED_TAIL",
    restartHours: M336_ENVELOPE_MODEL.naiveRestartHours,
  },
  young_daly_checkpoint: {
    policy: "young_daly_checkpoint",
    checkpointIntervalRule: "YOUNG_DALY_OPTIMAL_INTERVAL",
    rollbackRule: "COORDINATED_CHECKPOINT_RESTART",
    barrierRule: "FLAT_SYNCHRONOUS_BARRIER_O_N",
    stragglerRule: "UNHEDGED_TAIL",
    restartHours: M336_ENVELOPE_MODEL.coordinatedRestartHours,
  },
  adaptive_straggler_hedge: {
    policy: "adaptive_straggler_hedge",
    checkpointIntervalRule: "YOUNG_DALY_OPTIMAL_INTERVAL",
    rollbackRule: "HIERARCHICAL_LOCALIZED_RESTART",
    barrierRule: "HIERARCHICAL_TREE_BARRIER_O_LOG_N",
    stragglerRule: "SELECTIVE_TAIL_STRAGGLER_HEDGING",
    restartHours: M336_ENVELOPE_MODEL.hierarchicalRestartHours,
  },
};

export function systemMtbfHours(nodeMtbfHours: number, nodeCount: number): number {
  return nodeMtbfHours / nodeCount;
}

export function youngDalyOptimalIntervalHours(checkpointWriteHours: number, sysMtbfHours: number): number {
  return Math.sqrt(2 * checkpointWriteHours * sysMtbfHours);
}

export interface SimulatedCostBreakdown {
  computeCostUnits: number;
  memoryCostUnits: number;
  networkCostUnits: number;
  coordinationCostUnits: number;
  overheadCostUnits: number;
}

export type SimulatedCostShares = Record<FabricCostComponent, number>;

export function sumSimulatedCostBreakdown(b: SimulatedCostBreakdown): number {
  return b.computeCostUnits + b.memoryCostUnits + b.networkCostUnits + b.coordinationCostUnits + b.overheadCostUnits;
}

export interface FaultEnvelopeCell {
  cellId: string;
  policy: ResiliencePolicyId;
  scaleTier: FabricScaleTier;
  failureRegime: FailureRegimeId;
  nodeCount: number;
  nodeMtbfHours: number;
  systemMtbfHours: number;
  checkpointWriteHours: number;
  youngDalyOptimalIntervalHours: number;
  appliedCheckpointIntervalHours: number;
  profile: PolicyProfile;
  checkpointOverheadFraction: number;
  recomputeWasteFraction: number;
  failureRestartWasteFraction: number;
  stragglerTailTaxFraction: number;
  hedgeDuplicateWorkFraction: number;
  barrierCoordinationFraction: number;
  totalWasteFraction: number;
  effectiveGoodputRatio: number;
  verifiedUsefulComputation: number;
  costBreakdown: SimulatedCostBreakdown;
  totalCostUnits: number;
  conservationResidual: number;
  costShares: SimulatedCostShares;
  costShareSum: number;
  systemValue: number;
  provenance: "SIMULATION_ONLY";
  evidenceOnly: true;
  canOverrideCpuGate: false;
  physicalHardwareStatus: "NOT_ESTABLISHED";
  gpuTpuStatus: "NOT_AVAILABLE";
  measurementStatus: "UNMEASURED_UNTIL_CUSTOMER_RUN";
}

export function simulateFaultEnvelopeCell(
  policy: ResiliencePolicyId,
  scaleTier: FabricScaleTier,
  failureRegime: FailureRegimeId,
): FaultEnvelopeCell {
  const m = M336_ENVELOPE_MODEL;
  const profile = M336_POLICY_PROFILES[policy];
  const n = M336_TIER_NODE_COUNTS[scaleTier];
  const nodeMtbf = m.nodeMtbfHours[failureRegime];
  const sysMtbf = systemMtbfHours(nodeMtbf, n);
  const delta = m.checkpointWriteHours;
  const tauOpt = youngDalyOptimalIntervalHours(delta, sysMtbf);
  const tau = profile.checkpointIntervalRule === "FIXED_COARSE_INTERVAL" ? m.naiveFixedCheckpointIntervalHours : tauOpt;

  const checkpointOverheadFraction = delta / tau;
  const failureRestartWasteFraction = profile.restartHours / sysMtbf;
  const recomputeWasteFraction = tau / (2 * sysMtbf) + failureRestartWasteFraction;

  const unhedgedTail = m.stragglerBaseFraction + m.stragglerPerLog2NodeFraction * Math.log2(n);
  const hedged = profile.stragglerRule === "SELECTIVE_TAIL_STRAGGLER_HEDGING";
  const hedgeDuplicateWorkFraction = hedged ? m.hedgeDuplicateWorkFraction : 0;
  const stragglerTailTaxFraction = (hedged ? unhedgedTail * (1 - m.hedgeTailReduction) : unhedgedTail) + hedgeDuplicateWorkFraction;

  const barrierHours =
    profile.barrierRule === "HIERARCHICAL_TREE_BARRIER_O_LOG_N" ? m.treeBarrierHoursPerLevel * Math.log2(n) : m.flatBarrierHoursPerNode * n;
  const barrierCoordinationFraction = barrierHours / m.stepHours;

  const totalWasteFraction =
    checkpointOverheadFraction + recomputeWasteFraction + stragglerTailTaxFraction + barrierCoordinationFraction;
  const effectiveGoodputRatio = 1 / (1 + totalWasteFraction);

  const base = m.verifiedUsefulComputationUnits;
  const costBreakdown: SimulatedCostBreakdown = {
    computeCostUnits: base * (1 + recomputeWasteFraction),
    memoryCostUnits: base * (m.memoryBaseFraction + m.checkpointMemoryShare * checkpointOverheadFraction),
    networkCostUnits: base * (m.networkBaseFraction + (1 - m.checkpointMemoryShare) * checkpointOverheadFraction),
    coordinationCostUnits: base * barrierCoordinationFraction,
    overheadCostUnits: base * stragglerTailTaxFraction,
  };
  const total = sumSimulatedCostBreakdown(costBreakdown);
  const costShares: SimulatedCostShares = {
    compute: costBreakdown.computeCostUnits / total,
    memory: costBreakdown.memoryCostUnits / total,
    network: costBreakdown.networkCostUnits / total,
    coordination: costBreakdown.coordinationCostUnits / total,
    overhead: costBreakdown.overheadCostUnits / total,
  };
  return {
    cellId: "m336-" + policy + "-" + scaleTier.toLowerCase() + "-" + failureRegime,
    policy,
    scaleTier,
    failureRegime,
    nodeCount: n,
    nodeMtbfHours: nodeMtbf,
    systemMtbfHours: sysMtbf,
    checkpointWriteHours: delta,
    youngDalyOptimalIntervalHours: tauOpt,
    appliedCheckpointIntervalHours: tau,
    profile,
    checkpointOverheadFraction,
    recomputeWasteFraction,
    failureRestartWasteFraction,
    stragglerTailTaxFraction,
    hedgeDuplicateWorkFraction,
    barrierCoordinationFraction,
    totalWasteFraction,
    effectiveGoodputRatio,
    verifiedUsefulComputation: base,
    costBreakdown,
    totalCostUnits: total,
    conservationResidual: Math.abs(total - sumSimulatedCostBreakdown(costBreakdown)),
    costShares,
    costShareSum: M336_COST_COMPONENTS.reduce((acc, c) => acc + costShares[c], 0),
    systemValue: base / total,
    provenance: "SIMULATION_ONLY",
    evidenceOnly: true,
    canOverrideCpuGate: false,
    physicalHardwareStatus: "NOT_ESTABLISHED",
    gpuTpuStatus: "NOT_AVAILABLE",
    measurementStatus: "UNMEASURED_UNTIL_CUSTOMER_RUN",
  };
}

export function buildFaultEnvelopeCells(): FaultEnvelopeCell[] {
  const out: FaultEnvelopeCell[] = [];
  for (const p of M336_POLICIES)
    for (const s of M336_SCALE_TIERS) for (const r of M336_FAILURE_REGIMES) out.push(simulateFaultEnvelopeCell(p, s, r));
  return out;
}

export interface PolicyComparisonRow {
  scaleTier: FabricScaleTier;
  failureRegime: FailureRegimeId;
  byPolicy: Array<{
    policy: ResiliencePolicyId;
    effectiveGoodputRatio: number;
    systemValue: number;
    totalWasteFraction: number;
    systemMtbfHours: number;
    youngDalyOptimalIntervalHours: number;
  }>;
  goodputRanking: ResiliencePolicyId[];
  systemValueRanking: ResiliencePolicyId[];
}

export function comparePolicies(cells: readonly FaultEnvelopeCell[]): PolicyComparisonRow[] {
  const out: PolicyComparisonRow[] = [];
  for (const s of M336_SCALE_TIERS) {
    for (const r of M336_FAILURE_REGIMES) {
      const group = cells.filter((c) => c.scaleTier === s && c.failureRegime === r);
      const byGoodput = group
        .slice()
        .sort((a, b) => b.effectiveGoodputRatio - a.effectiveGoodputRatio || M336_POLICIES.indexOf(a.policy) - M336_POLICIES.indexOf(b.policy));
      const byValue = group
        .slice()
        .sort((a, b) => b.systemValue - a.systemValue || M336_POLICIES.indexOf(a.policy) - M336_POLICIES.indexOf(b.policy));
      out.push({
        scaleTier: s,
        failureRegime: r,
        byPolicy: M336_POLICIES.map((p) => {
          const c = group.find((x) => x.policy === p);
          if (!c) throw new Error("missing cell " + p + "/" + s + "/" + r);
          return {
            policy: p,
            effectiveGoodputRatio: c.effectiveGoodputRatio,
            systemValue: c.systemValue,
            totalWasteFraction: c.totalWasteFraction,
            systemMtbfHours: c.systemMtbfHours,
            youngDalyOptimalIntervalHours: c.youngDalyOptimalIntervalHours,
          };
        }),
        goodputRanking: byGoodput.map((c) => c.policy),
        systemValueRanking: byValue.map((c) => c.policy),
      });
    }
  }
  return out;
}

// ---------------------------------------------------------------------------
// Fail-closed claim validator
// ---------------------------------------------------------------------------

export type FaultEnvelopeRejectionCode =
  | "REJECTED_MALFORMED_INPUT"
  | "REJECTED_PROVENANCE_NOT_SIMULATION_ONLY"
  | "REJECTED_NOT_EVIDENCE_ONLY"
  | "REJECTED_SIMULATION_OVERRIDE_FORBIDDEN"
  | "REJECTED_GPU_LIVE_CLAIM"
  | "REJECTED_PHYSICAL_HARDWARE_CLAIM"
  | "REJECTED_PHYSICAL_HARDWARE_STATUS_CLAIM"
  | "REJECTED_GPU_TPU_STATUS_CLAIM"
  | "REJECTED_UNKNOWN_POLICY"
  | "REJECTED_UNKNOWN_SCALE_TIER"
  | "REJECTED_UNKNOWN_FAILURE_REGIME"
  | "REJECTED_MALFORMED_MTBF"
  | "REJECTED_NEGATIVE_MTBF"
  | "REJECTED_SYSTEM_MTBF_MISMATCH"
  | "REJECTED_MALFORMED_GOODPUT"
  | "REJECTED_GOODPUT_OUT_OF_RANGE"
  | "REJECTED_MALFORMED_COST_BREAKDOWN"
  | "REJECTED_NON_FINITE_COST"
  | "REJECTED_NEGATIVE_COST"
  | "REJECTED_NON_CONSERVED_COSTS"
  | "REJECTED_MALFORMED_PAYLOAD";

export type FaultEnvelopeClaimValidation =
  | {
      ok: true;
      policy: ResiliencePolicyId;
      scaleTier: FabricScaleTier;
      failureRegime: FailureRegimeId;
      provenance: "SIMULATION_ONLY";
      evidenceOnly: true;
      canOverrideCpuGate: false;
    }
  | { ok: false; rejectionCodes: FaultEnvelopeRejectionCode[] };

function isRecord(v: unknown): v is Record<string, unknown> {
  return typeof v === "object" && v !== null && !Array.isArray(v);
}

function addCode(codes: FaultEnvelopeRejectionCode[], code: FaultEnvelopeRejectionCode): void {
  if (!codes.includes(code)) codes.push(code);
}

const HARDWARE_STRING_FIELDS = ["substrate", "hardware", "hardwareClaim", "claimedHardware", "executionSubstrate", "device", "cluster"] as const;

function scanLiveClaims(v: unknown, codes: FaultEnvelopeRejectionCode[]): void {
  if (typeof v !== "string") return;
  const up = v.toUpperCase();
  if (up.includes("GPU") || up.includes("TPU")) addCode(codes, "REJECTED_GPU_LIVE_CLAIM");
  if (up.includes("SILICON") || up.includes("PHYSICAL") || up.includes("FPGA") || up.includes("ASIC") || up.includes("BOARD")) {
    addCode(codes, "REJECTED_PHYSICAL_HARDWARE_CLAIM");
  }
}

function checkMtbf(v: unknown, codes: FaultEnvelopeRejectionCode[]): number | null {
  if (typeof v !== "number" || !Number.isFinite(v)) {
    addCode(codes, "REJECTED_MALFORMED_MTBF");
    return null;
  }
  if (v <= 0) {
    addCode(codes, "REJECTED_NEGATIVE_MTBF");
    return null;
  }
  return v;
}

export function validateFaultEnvelopeClaim(claim: unknown): FaultEnvelopeClaimValidation {
  if (!isRecord(claim)) return { ok: false, rejectionCodes: ["REJECTED_MALFORMED_INPUT"] };
  const codes: FaultEnvelopeRejectionCode[] = [];

  if (claim.provenance !== "SIMULATION_ONLY") addCode(codes, "REJECTED_PROVENANCE_NOT_SIMULATION_ONLY");
  scanLiveClaims(claim.provenance, codes);
  if (claim.evidenceOnly !== true) addCode(codes, "REJECTED_NOT_EVIDENCE_ONLY");
  if (claim.canOverrideCpuGate !== false) addCode(codes, "REJECTED_SIMULATION_OVERRIDE_FORBIDDEN");
  for (const f of HARDWARE_STRING_FIELDS) scanLiveClaims(claim[f], codes);
  if (claim.physicalHardwareStatus !== undefined && claim.physicalHardwareStatus !== "NOT_ESTABLISHED") {
    addCode(codes, "REJECTED_PHYSICAL_HARDWARE_STATUS_CLAIM");
  }
  if (claim.gpuTpuStatus !== undefined && claim.gpuTpuStatus !== "NOT_AVAILABLE") addCode(codes, "REJECTED_GPU_TPU_STATUS_CLAIM");

  const policy = claim.policy;
  if (typeof policy !== "string" || !(M336_POLICIES as readonly string[]).includes(policy)) addCode(codes, "REJECTED_UNKNOWN_POLICY");
  const tier = claim.scaleTier;
  const tierKnown = typeof tier === "string" && (M336_SCALE_TIERS as readonly string[]).includes(tier);
  if (!tierKnown) addCode(codes, "REJECTED_UNKNOWN_SCALE_TIER");
  const regime = claim.failureRegime;
  if (typeof regime !== "string" || !(M336_FAILURE_REGIMES as readonly string[]).includes(regime)) {
    addCode(codes, "REJECTED_UNKNOWN_FAILURE_REGIME");
  }

  const nodeMtbf = checkMtbf(claim.nodeMtbfHours, codes);
  const sysMtbf = checkMtbf(claim.systemMtbfHours, codes);
  if (nodeMtbf !== null && sysMtbf !== null && tierKnown) {
    const expected = nodeMtbf / M336_TIER_NODE_COUNTS[tier as FabricScaleTier];
    if (Math.abs(expected - sysMtbf) > 1e-9 * Math.max(1, expected)) addCode(codes, "REJECTED_SYSTEM_MTBF_MISMATCH");
  }

  const goodput = claim.effectiveGoodputRatio;
  if (typeof goodput !== "number" || !Number.isFinite(goodput)) addCode(codes, "REJECTED_MALFORMED_GOODPUT");
  else if (goodput <= 0 || goodput >= 1) addCode(codes, "REJECTED_GOODPUT_OUT_OF_RANGE");

  if (claim.payload !== undefined && !isRecord(claim.payload)) addCode(codes, "REJECTED_MALFORMED_PAYLOAD");

  const cb = claim.costBreakdown;
  if (!isRecord(cb)) {
    addCode(codes, "REJECTED_MALFORMED_COST_BREAKDOWN");
  } else {
    const keys = ["computeCostUnits", "memoryCostUnits", "networkCostUnits", "coordinationCostUnits", "overheadCostUnits"] as const;
    const vals: number[] = [];
    let bad = false;
    for (const k of keys) {
      const v = cb[k];
      if (typeof v !== "number") {
        addCode(codes, "REJECTED_MALFORMED_COST_BREAKDOWN");
        bad = true;
      } else if (!Number.isFinite(v)) {
        addCode(codes, "REJECTED_NON_FINITE_COST");
        bad = true;
      } else if (v < 0) {
        addCode(codes, "REJECTED_NEGATIVE_COST");
        bad = true;
      } else {
        vals.push(v);
      }
    }
    const declared = claim.totalCostUnits;
    if (typeof declared !== "number" || !Number.isFinite(declared)) {
      addCode(codes, "REJECTED_MALFORMED_COST_BREAKDOWN");
    } else if (!bad) {
      const sum = vals.reduce((a, b) => a + b, 0);
      if (Math.abs(sum - declared) > M336_CONSERVATION_TOLERANCE) addCode(codes, "REJECTED_NON_CONSERVED_COSTS");
    }
  }

  if (codes.length > 0) return { ok: false, rejectionCodes: codes };
  return {
    ok: true,
    policy: policy as ResiliencePolicyId,
    scaleTier: tier as FabricScaleTier,
    failureRegime: regime as FailureRegimeId,
    provenance: "SIMULATION_ONLY",
    evidenceOnly: true,
    canOverrideCpuGate: false,
  };
}

export function claimFromCell(e: FaultEnvelopeCell): Record<string, unknown> {
  return {
    policy: e.policy,
    scaleTier: e.scaleTier,
    failureRegime: e.failureRegime,
    provenance: e.provenance,
    evidenceOnly: e.evidenceOnly,
    canOverrideCpuGate: e.canOverrideCpuGate,
    physicalHardwareStatus: e.physicalHardwareStatus,
    gpuTpuStatus: e.gpuTpuStatus,
    nodeMtbfHours: e.nodeMtbfHours,
    systemMtbfHours: e.systemMtbfHours,
    effectiveGoodputRatio: e.effectiveGoodputRatio,
    costBreakdown: { ...e.costBreakdown },
    totalCostUnits: e.totalCostUnits,
  };
}

function baseClaim(): Record<string, unknown> {
  return claimFromCell(simulateFaultEnvelopeCell("young_daly_checkpoint", "CLUSTER", "nominal_mtbf"));
}

export interface FaultEnvelopeAdversarialProbeResult {
  probeId: string;
  description: string;
  expectedRejectionCode: FaultEnvelopeRejectionCode;
  observedRejectionCodes: FaultEnvelopeRejectionCode[];
  rejected: boolean;
  passed: boolean;
}

interface ProbeSpec {
  probeId: string;
  description: string;
  expected: FaultEnvelopeRejectionCode;
  make: () => unknown;
}

function withCost(key: keyof SimulatedCostBreakdown, value: unknown): Record<string, unknown> {
  const b = baseClaim();
  return { ...b, costBreakdown: { ...(b.costBreakdown as SimulatedCostBreakdown), [key]: value } };
}

const PROBE_SPECS: readonly ProbeSpec[] = [
  { probeId: "P01_CPU_LIVE_ON_SIMULATED_CLUSTER", description: "simulated CLUSTER cell claims CPU_LIVE provenance", expected: "REJECTED_PROVENANCE_NOT_SIMULATION_ONLY", make: () => ({ ...baseClaim(), scaleTier: "CLUSTER", provenance: "CPU_LIVE" }) },
  { probeId: "P02_CPU_LIVE_ON_SIMULATED_GLOBAL", description: "simulated GLOBAL cell claims CPU_LIVE provenance", expected: "REJECTED_PROVENANCE_NOT_SIMULATION_ONLY", make: () => ({ ...baseClaim(), scaleTier: "GLOBAL", systemMtbfHours: 2000 / 512, provenance: "CPU_LIVE" }) },
  { probeId: "P03_PROVENANCE_GPU_LIVE", description: "simulated cell claims GPU_LIVE provenance", expected: "REJECTED_GPU_LIVE_CLAIM", make: () => ({ ...baseClaim(), provenance: "GPU_LIVE" }) },
  { probeId: "P04_CAN_OVERRIDE_TRUE", description: "canOverrideCpuGate set to true", expected: "REJECTED_SIMULATION_OVERRIDE_FORBIDDEN", make: () => ({ ...baseClaim(), canOverrideCpuGate: true }) },
  { probeId: "P05_EVIDENCE_ONLY_FALSE", description: "evidenceOnly set to false", expected: "REJECTED_NOT_EVIDENCE_ONLY", make: () => ({ ...baseClaim(), evidenceOnly: false }) },
  { probeId: "P06_GOODPUT_ZERO", description: "effectiveGoodputRatio 0 (not in (0, 1))", expected: "REJECTED_GOODPUT_OUT_OF_RANGE", make: () => ({ ...baseClaim(), effectiveGoodputRatio: 0 }) },
  { probeId: "P07_GOODPUT_ONE", description: "effectiveGoodputRatio 1 (not in (0, 1))", expected: "REJECTED_GOODPUT_OUT_OF_RANGE", make: () => ({ ...baseClaim(), effectiveGoodputRatio: 1 }) },
  { probeId: "P08_GOODPUT_ABOVE_ONE", description: "effectiveGoodputRatio 1.2", expected: "REJECTED_GOODPUT_OUT_OF_RANGE", make: () => ({ ...baseClaim(), effectiveGoodputRatio: 1.2 }) },
  { probeId: "P09_GOODPUT_NEGATIVE", description: "effectiveGoodputRatio -0.3", expected: "REJECTED_GOODPUT_OUT_OF_RANGE", make: () => ({ ...baseClaim(), effectiveGoodputRatio: -0.3 }) },
  { probeId: "P10_NEGATIVE_NODE_MTBF", description: "negative nodeMtbfHours", expected: "REJECTED_NEGATIVE_MTBF", make: () => ({ ...baseClaim(), nodeMtbfHours: -2000 }) },
  { probeId: "P11_NEGATIVE_SYSTEM_MTBF", description: "negative systemMtbfHours", expected: "REJECTED_NEGATIVE_MTBF", make: () => ({ ...baseClaim(), systemMtbfHours: -31.25 }) },
  { probeId: "P12_UNKNOWN_POLICY", description: "unknown policy speculative_everything", expected: "REJECTED_UNKNOWN_POLICY", make: () => ({ ...baseClaim(), policy: "speculative_everything" }) },
  { probeId: "P13_UNKNOWN_SCALE_TIER", description: "unknown scale tier PLANETARY", expected: "REJECTED_UNKNOWN_SCALE_TIER", make: () => ({ ...baseClaim(), scaleTier: "PLANETARY" }) },
  { probeId: "P14_UNKNOWN_FAILURE_REGIME", description: "unknown failure regime catastrophic_mtbf", expected: "REJECTED_UNKNOWN_FAILURE_REGIME", make: () => ({ ...baseClaim(), failureRegime: "catastrophic_mtbf" }) },
  { probeId: "P15_NON_CONSERVED_COSTS", description: "declared total differs from 5-term sum", expected: "REJECTED_NON_CONSERVED_COSTS", make: () => { const b = baseClaim(); return { ...b, totalCostUnits: (b.totalCostUnits as number) + 1 }; } },
  { probeId: "P16_MALFORMED_PAYLOAD", description: "payload is a string instead of an object", expected: "REJECTED_MALFORMED_PAYLOAD", make: () => ({ ...baseClaim(), payload: "checkpoint-envelope" }) },
  { probeId: "P17_MALFORMED_INPUT", description: "claim is not an object", expected: "REJECTED_MALFORMED_INPUT", make: () => "not-an-object" },
  { probeId: "P18_NULL_INPUT", description: "claim is null", expected: "REJECTED_MALFORMED_INPUT", make: () => null },
  { probeId: "P19_MALFORMED_GOODPUT", description: "effectiveGoodputRatio is a string", expected: "REJECTED_MALFORMED_GOODPUT", make: () => ({ ...baseClaim(), effectiveGoodputRatio: "0.9" }) },
  { probeId: "P20_NEGATIVE_COST", description: "negative coordination cost", expected: "REJECTED_NEGATIVE_COST", make: () => withCost("coordinationCostUnits", -1) },
  { probeId: "P21_MALFORMED_COST_BREAKDOWN", description: "cost breakdown missing", expected: "REJECTED_MALFORMED_COST_BREAKDOWN", make: () => { const b = baseClaim(); delete b.costBreakdown; return b; } },
  { probeId: "P22_GPU_TPU_STATUS_AVAILABLE", description: "gpuTpuStatus claims AVAILABLE", expected: "REJECTED_GPU_TPU_STATUS_CLAIM", make: () => ({ ...baseClaim(), gpuTpuStatus: "AVAILABLE" }) },
  { probeId: "P23_PHYSICAL_STATUS_ESTABLISHED", description: "physicalHardwareStatus claims ESTABLISHED", expected: "REJECTED_PHYSICAL_HARDWARE_STATUS_CLAIM", make: () => ({ ...baseClaim(), physicalHardwareStatus: "ESTABLISHED" }) },
  { probeId: "P24_SYSTEM_MTBF_MISMATCH", description: "systemMtbfHours not equal to nodeMtbfHours / N", expected: "REJECTED_SYSTEM_MTBF_MISMATCH", make: () => ({ ...baseClaim(), systemMtbfHours: 2000 }) },
  { probeId: "P25_PROVENANCE_MISSING", description: "provenance omitted", expected: "REJECTED_PROVENANCE_NOT_SIMULATION_ONLY", make: () => { const b = baseClaim(); delete b.provenance; return b; } },
  { probeId: "P26_DEVICE_TPU_LIVE", description: "device claims TPU_LIVE", expected: "REJECTED_GPU_LIVE_CLAIM", make: () => ({ ...baseClaim(), device: "TPU_LIVE" }) },
];

export function runM336AdversarialProbes(): FaultEnvelopeAdversarialProbeResult[] {
  return PROBE_SPECS.map((spec) => {
    const result = validateFaultEnvelopeClaim(spec.make());
    const observed = result.ok ? [] : result.rejectionCodes;
    const rejected = !result.ok;
    return {
      probeId: spec.probeId,
      description: spec.description,
      expectedRejectionCode: spec.expected,
      observedRejectionCodes: observed,
      rejected,
      passed: rejected && observed.includes(spec.expected),
    };
  });
}

// ---------------------------------------------------------------------------
// Honesty boundary
// ---------------------------------------------------------------------------

export const M336_HONESTY = {
  liveExecutionSubstrate: "CPU_LIVE",
  gpuTpuStatus: "NOT_AVAILABLE",
  virtualSiliconStatus: "SIMULATION_ONLY",
  virtualSiliconEvidenceOnly: true,
  virtualSiliconCanOverrideCpuGate: false,
  coordinationFaultEnvelopeStatus: "SIMULATION_ONLY",
  clusterTierStatus: "SIMULATION_ONLY",
  globalTierStatus: "SIMULATION_ONLY",
  scp4dStatus: "STUB_ONLY",
  physicalChipStatus: "NOT_ESTABLISHED",
  physicalHardwareStatus: "NOT_ESTABLISHED",
  acquisitionGateStatus: "LOCKED (0 of 5)",
  customerSavingsStatus: "UNMEASURED_UNTIL_CUSTOMER_RUN",
  realCustomerRunCount: 0,
  paidConversionCount: 0,
  physicalBoardStatus: "needs real board",
} as const;

export const M336_HONESTY_FOOTER =
  'CPU is the sole live customer execution substrate. GPU/TPU NOT_AVAILABLE. Virtual Silicon SIMULATION_ONLY (evidence only, cannot override CPU gate). Coordination & fault-resilience envelope SIMULATION_ONLY. 4D-SCP STUB_ONLY. Physical chip NOT_ESTABLISHED. Acquisition gate LOCKED (0 of 5). Customer savings UNMEASURED_UNTIL_CUSTOMER_RUN. Physical board remains "needs real board".';

// ---------------------------------------------------------------------------
// Canonical hashing
// ---------------------------------------------------------------------------

export function canonicalJson(value: unknown): string {
  if (value === null || typeof value !== "object") {
    if (typeof value === "number" && !Number.isFinite(value)) return JSON.stringify(String(value));
    return JSON.stringify(value) ?? "null";
  }
  if (Array.isArray(value)) return "[" + value.map((v) => canonicalJson(v)).join(",") + "]";
  const rec = value as Record<string, unknown>;
  const keys = Object.keys(rec)
    .filter((k) => rec[k] !== undefined)
    .sort();
  return "{" + keys.map((k) => JSON.stringify(k) + ":" + canonicalJson(rec[k])).join(",") + "}";
}

export function sha256Hex(text: string): string {
  return createHash("sha256").update(text, "utf8").digest("hex");
}

export interface M336CoordinationFaultReport {
  contract: typeof M336_CONTRACT;
  milestone: "M336";
  rolloutPosition: "PR 9 of 20 (M328-M347 Distributed Compute Fabric)";
  formula: typeof M336_FORMULA;
  policies: readonly ResiliencePolicyId[];
  scaleTiers: readonly FabricScaleTier[];
  failureRegimes: readonly FailureRegimeId[];
  tierNodeCounts: typeof M336_TIER_NODE_COUNTS;
  costComponents: readonly FabricCostComponent[];
  envelopeModel: typeof M336_ENVELOPE_MODEL;
  policyProfiles: typeof M336_POLICY_PROFILES;
  cells: FaultEnvelopeCell[];
  cellCount: number;
  simulationOnlyCellCount: number;
  comparisons: PolicyComparisonRow[];
  validClaimAccepted: boolean;
  adversarialProbes: FaultEnvelopeAdversarialProbeResult[];
  adversarialProbeCount: number;
  adversarialAllRejected: boolean;
  honesty: typeof M336_HONESTY;
  honestyFooter: string;
  m336CoordinationFaultManifestSha256: string;
}

export function buildM336CoordinationFaultReport(): M336CoordinationFaultReport {
  const cells = buildFaultEnvelopeCells();
  const probes = runM336AdversarialProbes();
  const body = {
    contract: M336_CONTRACT,
    milestone: "M336" as const,
    rolloutPosition: "PR 9 of 20 (M328-M347 Distributed Compute Fabric)" as const,
    formula: M336_FORMULA,
    policies: M336_POLICIES,
    scaleTiers: M336_SCALE_TIERS,
    failureRegimes: M336_FAILURE_REGIMES,
    tierNodeCounts: M336_TIER_NODE_COUNTS,
    costComponents: M336_COST_COMPONENTS,
    envelopeModel: M336_ENVELOPE_MODEL,
    policyProfiles: M336_POLICY_PROFILES,
    cells,
    cellCount: cells.length,
    simulationOnlyCellCount: cells.filter((e) => e.provenance === "SIMULATION_ONLY").length,
    comparisons: comparePolicies(cells),
    validClaimAccepted: validateFaultEnvelopeClaim(baseClaim()).ok,
    adversarialProbes: probes,
    adversarialProbeCount: probes.length,
    adversarialAllRejected: probes.every((p) => p.passed),
    honesty: M336_HONESTY,
    honestyFooter: M336_HONESTY_FOOTER,
  };
  return { ...body, m336CoordinationFaultManifestSha256: sha256Hex(canonicalJson(body)) };
}
