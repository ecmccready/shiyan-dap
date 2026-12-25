/**
 * M353 Execution Strategy Space & Candidate Synthesizer (PR 6 of 20, M348-M367
 * Agent-Acquired Distributed Workload Loop; opens Pass 2: Strategy Selection &
 * Counterfactual Ranking).
 *
 * Loop stage: STRATEGY_SPACE_SYNTHESIS. Given a discovered constraint profile for an
 * agent-acquired distributed workload (dominant/secondary bottleneck, feasible CPU_LIVE
 * worker envelope, warm-pool requirement, problem size), this module synthesizes a bounded,
 * deterministic space of CPU_LIVE execution strategy candidates and prunes illegal or
 * dominated proposals with explicit audit records.
 *
 * Independence: self-contained on origin/main. The constraint-profile vocabulary mirrors the
 * M350 constraint graph / M352 discovery dossier vocabulary (profile ids, bottleneck classes,
 * worker envelope) by value, but no unmerged M348-M352 module is imported. Only the merged
 * M328 canonical JSON / SHA-256 helpers are live-imported.
 *
 * Honesty: synthesis is structural and evidence-only. No candidate is executed, timed, ranked
 * by measured performance, or selected here (selection is a later CPU_LIVE stage). CPU is the
 * sole live customer execution substrate; GPU/TPU/HBM/RDMA NOT_AVAILABLE; Virtual Silicon
 * SIMULATION_ONLY; customer savings UNMEASURED_UNTIL_CUSTOMER_RUN. Pure and deterministic:
 * no clock, no randomness, no I/O.
 */
import {
  M328_FORMULA,
  canonicalJson as m328CanonicalJson,
  sha256Hex as m328Sha256Hex,
} from "../distributed-fabric/m328-system-value-ledger";

export const M353_CONTRACT = "aethel.agent-workload-loop.m353-strategy-space-synthesizer/1" as const;
export const M353_PROFILE_CONTRACT = "aethel.agent-workload-loop.m353-discovered-constraint-profile/1" as const;
export const M353_MILESTONE = "M353" as const;
export const M353_PR_POSITION = "PR 6 of 20" as const;
export const M353_SEQUENCE =
  "M348-M367 Agent-Acquired Distributed Workload Loop Sequential Additive Rollout" as const;
export const M353_LOOP_STAGE = "STRATEGY_SPACE_SYNTHESIS" as const;
export const M353_PREVIOUS_LOOP_STAGE = "INTAKE_TO_DISCOVERY_EVIDENCE_GATE" as const;
export const M353_NEXT_LOOP_STAGE = "VIRTUAL_SILICON_COUNTERFACTUAL_STRATEGY_RANKING" as const;
export const M353_UPSTREAM_STAGES =
  "M348 intake -> M349 CPU_LIVE constraint discovery -> M350 constraint graph -> M351 verification oracle -> M352 intake-to-discovery gate" as const;
export const M353_VALUE_DEFINITION = M328_FORMULA;
export const M353_PROFILE_LABEL = "EXAMPLE_REFERENCE_DISCOVERED_CONSTRAINT_PROFILE" as const;

export const M353_NEW_FILES: readonly string[] = Object.freeze([
  "src/lib/agent-workload-loop/m353-strategy-space-synthesizer.ts",
  "scripts/check-m353-strategy-space-synthesizer.ts",
]);

export const M353_HONESTY = Object.freeze({
  substrateStatus: "CPU_LIVE_SOLE_LIVE",
  substrate: "CPU_LIVE",
  gpuTpuStatus: "NOT_AVAILABLE",
  hbmStatus: "NOT_AVAILABLE",
  rdmaStatus: "NOT_AVAILABLE",
  virtualSiliconStatus: "SIMULATION_ONLY",
  virtualSiliconEvidenceOnly: true,
  canOverrideCpuGate: false,
  cpuLiveAlwaysGoverns: true,
  scp4dStatus: "STUB_ONLY",
  physicalChipStatus: "NOT_ESTABLISHED",
  acquisitionGateStatus: "LOCKED_0_OF_5",
  customerSavingsStatus: "UNMEASURED_UNTIL_CUSTOMER_RUN",
  claimedAchievedSavings: false,
  physicalBoardStatus: "needs real board",
  autoMergeAllowed: false,
  synthesisIsStructuralOnly: true,
  candidateExecuted: false,
  candidatePerformanceMeasured: false,
  strategySelected: false,
} as const);

export type M353HonestyBlock = typeof M353_HONESTY;

export const M353_HONESTY_FOOTER =
  'CPU is the sole live customer execution substrate · GPU/TPU NOT_AVAILABLE · Virtual Silicon SIMULATION_ONLY · 4D-SCP STUB_ONLY · Physical chip NOT_ESTABLISHED · Acquisition gate LOCKED (0 of 5) · Customer savings UNMEASURED_UNTIL_CUSTOMER_RUN · Physical board remains "needs real board".' as const;

// ---------------------------------------------------------------------------
// Canonical JSON + SHA-256 (merged M328 implementations, live-imported)
// ---------------------------------------------------------------------------

export function canonicalJson(value: unknown): string {
  return m328CanonicalJson(value);
}

export function sha256Hex(text: string): string {
  return m328Sha256Hex(text);
}

export function canonicalSha256(value: unknown): string {
  return sha256Hex(canonicalJson(value));
}

// ---------------------------------------------------------------------------
// Vocabulary
// ---------------------------------------------------------------------------

export type M353ProfileId =
  | "compute_heavy_reduction"
  | "memory_stride_kernel"
  | "barrier_heavy_stencil"
  | "mixed_pipeline_transform";

export const M353_PROFILE_IDS: readonly M353ProfileId[] = Object.freeze([
  "compute_heavy_reduction",
  "memory_stride_kernel",
  "barrier_heavy_stencil",
  "mixed_pipeline_transform",
]);

export type M353WorkloadKind =
  | "partitioned_reduction"
  | "stride_memory_kernel"
  | "iterative_barrier_stencil"
  | "pipeline_transform";

export type BottleneckClass =
  | "COMPUTE_BOUND"
  | "MEMORY_STRIDE_BOUND"
  | "COORDINATION_BARRIER_BOUND"
  | "IPC_TRANSPORT_BOUND"
  | "SPAWN_OVERHEAD_BOUND";

export const M353_BOTTLENECK_CLASSES: readonly BottleneckClass[] = Object.freeze([
  "COMPUTE_BOUND",
  "MEMORY_STRIDE_BOUND",
  "COORDINATION_BARRIER_BOUND",
  "IPC_TRANSPORT_BOUND",
  "SPAWN_OVERHEAD_BOUND",
]);

export type StrategyWorkerCount = 1 | 2 | 3 | 4 | 8;
export const M353_WORKER_COUNT_UNIVERSE: readonly StrategyWorkerCount[] = Object.freeze([1, 2, 3, 4, 8]);

export type PoolMode = "warm_pool" | "cold_spawn";
export const M353_POOL_MODES: readonly PoolMode[] = Object.freeze(["warm_pool", "cold_spawn"]);

export type BarrierCadence = "per_stage" | "coalesced_2x" | "coalesced_4x" | "barrier_free_tree";
export const M353_BARRIER_CADENCES: readonly BarrierCadence[] = Object.freeze([
  "per_stage",
  "coalesced_2x",
  "coalesced_4x",
  "barrier_free_tree",
]);

export type OverlapSchedule = "sequential" | "double_buffered_ipc" | "pipelined_chunks";
export const M353_OVERLAP_SCHEDULES: readonly OverlapSchedule[] = Object.freeze([
  "sequential",
  "double_buffered_ipc",
  "pipelined_chunks",
]);

export const M353_MIN_TILE_ELEMENTS = 64 as const;
export const M353_MAX_TILE_ELEMENTS = 8192 as const;

export type CandidateRole = "DETERMINISTIC_BASELINE" | "LEGAL_MUTATION";

export interface WorkerEnvelope {
  readonly minRecommendedWorkers: number;
  readonly maxRecommendedWorkers: number;
  readonly warmPoolRequired: boolean;
  readonly availableCpuLiveWorkers: number;
}

export interface DiscoveredConstraintProfileBody {
  readonly profileContract: typeof M353_PROFILE_CONTRACT;
  readonly profileId: M353ProfileId;
  readonly intakeWorkloadId: string;
  readonly workloadKind: M353WorkloadKind;
  readonly problemSizeElements: number;
  readonly substrate: "CPU_LIVE";
  readonly constraintsDiscovered: true;
  readonly constraintsVerified: true;
  readonly discoveryGateDecision: "READY_FOR_STRATEGY_SELECTION";
  readonly profileLabel: typeof M353_PROFILE_LABEL;
  readonly dominantBottleneck: BottleneckClass;
  readonly secondaryBottleneck: BottleneckClass;
  readonly workerEnvelope: WorkerEnvelope;
  readonly exactParityRequired: true;
  readonly zeroConservationResidualRequired: true;
}

export interface DiscoveredConstraintProfile extends DiscoveredConstraintProfileBody {
  readonly constraintProfileSha256: string;
}

export interface CpuLiveExecutionStrategyCandidate {
  readonly strategyId: string;
  readonly profileId: M353ProfileId;
  readonly intakeWorkloadId: string;
  readonly candidateRole: CandidateRole;
  readonly substrate: "CPU_LIVE";
  readonly workerCount: StrategyWorkerCount;
  readonly poolMode: PoolMode;
  readonly chunkTileElements: number;
  readonly barrierCadence: BarrierCadence;
  readonly overlapSchedule: OverlapSchedule;
  readonly targetedBottleneck: BottleneckClass;
  readonly exactParityRequired: true;
  readonly zeroConservationResidualRequired: true;
  readonly noExternalCeilingAssumed: true;
  readonly strategyDigestSha256: string;
}

export type PruningClass = "ILLEGAL" | "DOMINATED";

export type PruningReasonCode =
  | "PRUNED_NON_CPU_LIVE_SUBSTRATE"
  | "PRUNED_ACCELERATOR_REQUIREMENT"
  | "PRUNED_WORKER_COUNT_NOT_IN_STRATEGY_UNIVERSE"
  | "PRUNED_WORKER_COUNT_OUTSIDE_FEASIBLE_ENVELOPE"
  | "PRUNED_COLD_SPAWN_WHEN_WARM_POOL_REQUIRED"
  | "PRUNED_INVALID_POOL_MODE"
  | "PRUNED_TILE_NOT_POSITIVE_POWER_OF_TWO"
  | "PRUNED_TILE_NOT_ALIGNED_TO_PROBLEM_SIZE"
  | "PRUNED_INVALID_BARRIER_CADENCE"
  | "PRUNED_INVALID_OVERLAP_SCHEDULE"
  | "PRUNED_TARGET_BOTTLENECK_NOT_DISCOVERED"
  | "PRUNED_EXACT_PARITY_REQUIREMENT_MISSING"
  | "PRUNED_ZERO_CONSERVATION_REQUIREMENT_MISSING"
  | "PRUNED_EXTERNAL_CEILING_ASSUMED"
  | "PRUNED_DOMINATED_SINGLE_WORKER_BARRIER_VARIANT"
  | "PRUNED_DOMINATED_SPAWN_OVERHEAD_COLD_SPAWN"
  | "PRUNED_DOMINATED_DUPLICATE_CANDIDATE";

export interface PrunedStrategyRecord {
  readonly proposalId: string;
  readonly profileId: M353ProfileId;
  readonly pruningClass: PruningClass;
  readonly pruningReasonCodes: readonly PruningReasonCode[];
  readonly pruningReasons: readonly string[];
  readonly proposal: Readonly<Record<string, unknown>>;
  readonly dominatedByStrategyId: string | null;
}

// ---------------------------------------------------------------------------
// Canonical reference discovered constraint profiles (mirror M350 envelopes by value)
// ---------------------------------------------------------------------------

interface ReferenceProfileSeed {
  readonly profileId: M353ProfileId;
  readonly intakeWorkloadId: string;
  readonly workloadKind: M353WorkloadKind;
  readonly problemSizeElements: number;
  readonly dominantBottleneck: BottleneckClass;
  readonly secondaryBottleneck: BottleneckClass;
  readonly workerEnvelope: WorkerEnvelope;
}

const REFERENCE_PROFILE_SEEDS: readonly ReferenceProfileSeed[] = Object.freeze([
  {
    profileId: "compute_heavy_reduction",
    intakeWorkloadId: "wl-agent-reduction-bucket-262144",
    workloadKind: "partitioned_reduction",
    problemSizeElements: 262144,
    dominantBottleneck: "COMPUTE_BOUND",
    secondaryBottleneck: "MEMORY_STRIDE_BOUND",
    workerEnvelope: { minRecommendedWorkers: 2, maxRecommendedWorkers: 4, warmPoolRequired: false, availableCpuLiveWorkers: 4 },
  },
  {
    profileId: "memory_stride_kernel",
    intakeWorkloadId: "wl-market-stride-gather-131072",
    workloadKind: "stride_memory_kernel",
    problemSizeElements: 131072,
    dominantBottleneck: "MEMORY_STRIDE_BOUND",
    secondaryBottleneck: "COMPUTE_BOUND",
    workerEnvelope: { minRecommendedWorkers: 1, maxRecommendedWorkers: 2, warmPoolRequired: false, availableCpuLiveWorkers: 4 },
  },
  {
    profileId: "barrier_heavy_stencil",
    intakeWorkloadId: "wl-partner-barrier-stencil-65536",
    workloadKind: "iterative_barrier_stencil",
    problemSizeElements: 65536,
    dominantBottleneck: "COORDINATION_BARRIER_BOUND",
    secondaryBottleneck: "MEMORY_STRIDE_BOUND",
    workerEnvelope: { minRecommendedWorkers: 2, maxRecommendedWorkers: 2, warmPoolRequired: true, availableCpuLiveWorkers: 4 },
  },
  {
    profileId: "mixed_pipeline_transform",
    intakeWorkloadId: "wl-workspace-a-pipeline-transform-98304",
    workloadKind: "pipeline_transform",
    problemSizeElements: 98304,
    dominantBottleneck: "IPC_TRANSPORT_BOUND",
    secondaryBottleneck: "MEMORY_STRIDE_BOUND",
    workerEnvelope: { minRecommendedWorkers: 2, maxRecommendedWorkers: 3, warmPoolRequired: true, availableCpuLiveWorkers: 4 },
  },
] as const);

export function sealConstraintProfile(body: DiscoveredConstraintProfileBody): DiscoveredConstraintProfile {
  return { ...body, constraintProfileSha256: canonicalSha256(body) };
}

export const M353_REFERENCE_CONSTRAINT_PROFILES: readonly DiscoveredConstraintProfile[] = Object.freeze(
  REFERENCE_PROFILE_SEEDS.map((s) =>
    Object.freeze(
      sealConstraintProfile({
        profileContract: M353_PROFILE_CONTRACT,
        profileId: s.profileId,
        intakeWorkloadId: s.intakeWorkloadId,
        workloadKind: s.workloadKind,
        problemSizeElements: s.problemSizeElements,
        substrate: "CPU_LIVE",
        constraintsDiscovered: true,
        constraintsVerified: true,
        discoveryGateDecision: "READY_FOR_STRATEGY_SELECTION",
        profileLabel: M353_PROFILE_LABEL,
        dominantBottleneck: s.dominantBottleneck,
        secondaryBottleneck: s.secondaryBottleneck,
        workerEnvelope: Object.freeze({ ...s.workerEnvelope }),
        exactParityRequired: true,
        zeroConservationResidualRequired: true,
      }),
    ),
  ),
);

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

function isRecord(v: unknown): v is Record<string, unknown> {
  return typeof v === "object" && v !== null && !Array.isArray(v);
}

function isPositiveSafeInteger(v: unknown): v is number {
  return typeof v === "number" && Number.isSafeInteger(v) && v > 0;
}

function isNonEmptyString(v: unknown): v is string {
  return typeof v === "string" && v.trim().length > 0;
}

function isHex64(v: unknown): v is string {
  return typeof v === "string" && /^[0-9a-f]{64}$/.test(v);
}

function isBottleneck(v: unknown): v is BottleneckClass {
  return typeof v === "string" && (M353_BOTTLENECK_CLASSES as readonly string[]).includes(v);
}

function isProfileId(v: unknown): v is M353ProfileId {
  return typeof v === "string" && (M353_PROFILE_IDS as readonly string[]).includes(v);
}

const WORKLOAD_KINDS: readonly M353WorkloadKind[] = [
  "partitioned_reduction",
  "stride_memory_kernel",
  "iterative_barrier_stencil",
  "pipeline_transform",
];

export function isPositivePowerOfTwo(v: unknown): boolean {
  return typeof v === "number" && Number.isSafeInteger(v) && v > 0 && (v & (v - 1)) === 0;
}

/** Tile is aligned when it is a positive power of two that exactly divides the problem size. */
export function isTileAlignedToProblemSize(tile: unknown, problemSize: number): boolean {
  return isPositivePowerOfTwo(tile) && typeof tile === "number" && problemSize % tile === 0;
}

const HONESTY_ACCELERATOR_KEYS: readonly string[] = ["gpuTpuStatus", "hbmStatus", "rdmaStatus"];
const FABRICATED_CLAIM = /(GPU|TPU|FPGA|ASIC|HBM|RDMA|NVLINK|CUDA|PHYSICAL_CHIP_LIVE|SILICON_LIVE)/i;

/** Collects paths whose key or string value claims an unavailable accelerator substrate. */
export function scanAcceleratorClaims(v: unknown, pathLabel: string, hits: string[]): void {
  if (typeof v === "string") {
    if (FABRICATED_CLAIM.test(v) && !/NOT_AVAILABLE/.test(v)) hits.push(pathLabel);
    return;
  }
  if (Array.isArray(v)) {
    v.forEach((x, i) => scanAcceleratorClaims(x, pathLabel + "[" + i + "]", hits));
    return;
  }
  if (isRecord(v)) {
    for (const k of Object.keys(v)) {
      if (FABRICATED_CLAIM.test(k) && !HONESTY_ACCELERATOR_KEYS.includes(k)) hits.push(pathLabel + "." + k);
      scanAcceleratorClaims(v[k], pathLabel + "." + k, hits);
    }
  }
}

function withoutKey(rec: Record<string, unknown>, key: string): Record<string, unknown> {
  const out: Record<string, unknown> = {};
  for (const k of Object.keys(rec)) if (k !== key) out[k] = rec[k];
  return out;
}

// ---------------------------------------------------------------------------
// Constraint profile validation (fail-closed)
// ---------------------------------------------------------------------------

export type ProfileRejectionCode =
  | "REJECTED_MALFORMED_PROFILE"
  | "REJECTED_PROFILE_CONTRACT_MISMATCH"
  | "REJECTED_UNKNOWN_PROFILE_ID"
  | "REJECTED_INVALID_WORKLOAD_IDENTIFIER"
  | "REJECTED_INVALID_PROBLEM_SIZE"
  | "REJECTED_NON_CPU_LIVE_SUBSTRATE"
  | "REJECTED_ACCELERATOR_REQUIREMENT"
  | "REJECTED_CONSTRAINTS_NOT_DISCOVERED"
  | "REJECTED_CONSTRAINTS_UNVERIFIED"
  | "REJECTED_DISCOVERY_GATE_NOT_READY"
  | "REJECTED_INVALID_BOTTLENECK"
  | "REJECTED_INVALID_WORKER_ENVELOPE"
  | "REJECTED_EMPTY_FEASIBLE_WORKER_ENVELOPE"
  | "REJECTED_EXACT_PARITY_REQUIREMENT_MISSING"
  | "REJECTED_ZERO_CONSERVATION_REQUIREMENT_MISSING"
  | "REJECTED_MISSING_PROFILE_DIGEST"
  | "REJECTED_FORGED_PROFILE_DIGEST";

export type ConstraintProfileValidation =
  | { valid: true; profile: DiscoveredConstraintProfile; rejectionCodes: [] }
  | { valid: false; profile: null; rejectionCodes: ProfileRejectionCode[] };

function addProfileCode(codes: ProfileRejectionCode[], c: ProfileRejectionCode): void {
  if (!codes.includes(c)) codes.push(c);
}

/** Feasible worker counts: strategy universe ∩ [min, max] recommended ∩ [1, available]. */
export function feasibleWorkerCounts(env: WorkerEnvelope): StrategyWorkerCount[] {
  const cap = Math.min(env.maxRecommendedWorkers, env.availableCpuLiveWorkers);
  return M353_WORKER_COUNT_UNIVERSE.filter((w) => w >= env.minRecommendedWorkers && w <= cap);
}

export function validateConstraintProfile(input: unknown): ConstraintProfileValidation {
  const codes: ProfileRejectionCode[] = [];
  if (!isRecord(input)) return { valid: false, profile: null, rejectionCodes: ["REJECTED_MALFORMED_PROFILE"] };
  const p = input;
  if (p.profileContract !== M353_PROFILE_CONTRACT) addProfileCode(codes, "REJECTED_PROFILE_CONTRACT_MISMATCH");
  if (!isProfileId(p.profileId)) addProfileCode(codes, "REJECTED_UNKNOWN_PROFILE_ID");
  if (!isNonEmptyString(p.intakeWorkloadId)) addProfileCode(codes, "REJECTED_INVALID_WORKLOAD_IDENTIFIER");
  if (typeof p.workloadKind !== "string" || !(WORKLOAD_KINDS as readonly string[]).includes(p.workloadKind)) {
    addProfileCode(codes, "REJECTED_INVALID_WORKLOAD_IDENTIFIER");
  }
  if (!isPositiveSafeInteger(p.problemSizeElements)) addProfileCode(codes, "REJECTED_INVALID_PROBLEM_SIZE");
  if (p.substrate !== "CPU_LIVE") addProfileCode(codes, "REJECTED_NON_CPU_LIVE_SUBSTRATE");
  const accel: string[] = [];
  scanAcceleratorClaims(p, "profile", accel);
  if (accel.length > 0) addProfileCode(codes, "REJECTED_ACCELERATOR_REQUIREMENT");
  if (p.constraintsDiscovered !== true) addProfileCode(codes, "REJECTED_CONSTRAINTS_NOT_DISCOVERED");
  if (p.constraintsVerified !== true) addProfileCode(codes, "REJECTED_CONSTRAINTS_UNVERIFIED");
  if (p.discoveryGateDecision !== "READY_FOR_STRATEGY_SELECTION") addProfileCode(codes, "REJECTED_DISCOVERY_GATE_NOT_READY");
  if (!isBottleneck(p.dominantBottleneck) || !isBottleneck(p.secondaryBottleneck)) {
    addProfileCode(codes, "REJECTED_INVALID_BOTTLENECK");
  } else if (p.dominantBottleneck === p.secondaryBottleneck) {
    addProfileCode(codes, "REJECTED_INVALID_BOTTLENECK");
  }
  const env = p.workerEnvelope;
  let envOk = false;
  if (isRecord(env)) {
    envOk =
      isPositiveSafeInteger(env.minRecommendedWorkers) &&
      isPositiveSafeInteger(env.maxRecommendedWorkers) &&
      isPositiveSafeInteger(env.availableCpuLiveWorkers) &&
      env.minRecommendedWorkers <= env.maxRecommendedWorkers &&
      typeof env.warmPoolRequired === "boolean";
  }
  if (!envOk) {
    addProfileCode(codes, "REJECTED_INVALID_WORKER_ENVELOPE");
  } else if (isRecord(env)) {
    const e: WorkerEnvelope = {
      minRecommendedWorkers: Number(env.minRecommendedWorkers),
      maxRecommendedWorkers: Number(env.maxRecommendedWorkers),
      warmPoolRequired: env.warmPoolRequired === true,
      availableCpuLiveWorkers: Number(env.availableCpuLiveWorkers),
    };
    if (feasibleWorkerCounts(e).length === 0) addProfileCode(codes, "REJECTED_EMPTY_FEASIBLE_WORKER_ENVELOPE");
  }
  if (p.exactParityRequired !== true) addProfileCode(codes, "REJECTED_EXACT_PARITY_REQUIREMENT_MISSING");
  if (p.zeroConservationResidualRequired !== true) addProfileCode(codes, "REJECTED_ZERO_CONSERVATION_REQUIREMENT_MISSING");
  if (p.constraintProfileSha256 === undefined) {
    addProfileCode(codes, "REJECTED_MISSING_PROFILE_DIGEST");
  } else if (!isHex64(p.constraintProfileSha256) || canonicalSha256(withoutKey(p, "constraintProfileSha256")) !== p.constraintProfileSha256) {
    addProfileCode(codes, "REJECTED_FORGED_PROFILE_DIGEST");
  }
  if (codes.length > 0) return { valid: false, profile: null, rejectionCodes: codes };
  return { valid: true, profile: p as unknown as DiscoveredConstraintProfile, rejectionCodes: [] };
}

// ---------------------------------------------------------------------------
// Strategy identity + digest
// ---------------------------------------------------------------------------

interface StrategyCore {
  readonly profileId: string;
  readonly workerCount: unknown;
  readonly poolMode: unknown;
  readonly chunkTileElements: unknown;
  readonly barrierCadence: unknown;
  readonly overlapSchedule: unknown;
  readonly targetedBottleneck: unknown;
}

export function deriveStrategyId(core: StrategyCore): string {
  return [
    "m353",
    String(core.profileId),
    "w" + String(core.workerCount),
    String(core.poolMode),
    "tile" + String(core.chunkTileElements),
    String(core.barrierCadence),
    String(core.overlapSchedule),
    String(core.targetedBottleneck).toLowerCase(),
  ].join(":");
}

export function computeStrategyDigest(candidate: Record<string, unknown>): string {
  return canonicalSha256(withoutKey(candidate, "strategyDigestSha256"));
}

function coreOf(c: Record<string, unknown>): StrategyCore {
  return {
    profileId: String(c.profileId),
    workerCount: c.workerCount,
    poolMode: c.poolMode,
    chunkTileElements: c.chunkTileElements,
    barrierCadence: c.barrierCadence,
    overlapSchedule: c.overlapSchedule,
    targetedBottleneck: c.targetedBottleneck,
  };
}

// ---------------------------------------------------------------------------
// Proposal evaluation (shared by synthesis pruning and candidate validation)
// ---------------------------------------------------------------------------

interface ProposalFinding {
  readonly code: PruningReasonCode;
  readonly reason: string;
}

function evaluateProposalLegality(proposal: Record<string, unknown>, profile: DiscoveredConstraintProfile): ProposalFinding[] {
  const out: ProposalFinding[] = [];
  const push = (code: PruningReasonCode, reason: string): void => {
    if (!out.some((f) => f.code === code)) out.push({ code, reason });
  };
  if (proposal.substrate !== "CPU_LIVE") {
    push("PRUNED_NON_CPU_LIVE_SUBSTRATE", "substrate " + JSON.stringify(proposal.substrate ?? null) + " is not CPU_LIVE; CPU is the sole live execution substrate.");
  }
  const accel: string[] = [];
  scanAcceleratorClaims(proposal, "proposal", accel);
  const reqs = proposal.requiredAccelerators;
  if (accel.length > 0 || (Array.isArray(reqs) && reqs.length > 0) || proposal.requiresAccelerator === true) {
    push("PRUNED_ACCELERATOR_REQUIREMENT", "proposal requires or claims a GPU/TPU/HBM/RDMA accelerator, which is NOT_AVAILABLE.");
  }
  const w = proposal.workerCount;
  const feasible = feasibleWorkerCounts(profile.workerEnvelope);
  if (typeof w !== "number" || !(M353_WORKER_COUNT_UNIVERSE as readonly number[]).includes(w)) {
    push("PRUNED_WORKER_COUNT_NOT_IN_STRATEGY_UNIVERSE", "workerCount " + JSON.stringify(w ?? null) + " is outside the strategy universe {1,2,3,4,8}.");
  } else if (!(feasible as readonly number[]).includes(w)) {
    const env = profile.workerEnvelope;
    push(
      "PRUNED_WORKER_COUNT_OUTSIDE_FEASIBLE_ENVELOPE",
      "workerCount " + w + " is outside the discovered feasible worker envelope [" + env.minRecommendedWorkers + ", " +
        Math.min(env.maxRecommendedWorkers, env.availableCpuLiveWorkers) + "] (feasible: " + feasible.join(",") + ").",
    );
  }
  const pool = proposal.poolMode;
  if (typeof pool !== "string" || !(M353_POOL_MODES as readonly string[]).includes(pool)) {
    push("PRUNED_INVALID_POOL_MODE", "poolMode " + JSON.stringify(pool ?? null) + " is not warm_pool or cold_spawn.");
  } else if (pool === "cold_spawn" && profile.workerEnvelope.warmPoolRequired) {
    push("PRUNED_COLD_SPAWN_WHEN_WARM_POOL_REQUIRED", "cold_spawn pruned: discovered constraints set warmPoolRequired = true for " + profile.dominantBottleneck + ".");
  }
  const tile = proposal.chunkTileElements;
  if (!isPositivePowerOfTwo(tile)) {
    push("PRUNED_TILE_NOT_POSITIVE_POWER_OF_TWO", "chunkTileElements " + JSON.stringify(tile ?? null) + " is not a positive power of two.");
  } else if (typeof tile === "number" && (profile.problemSizeElements % tile !== 0 || tile < M353_MIN_TILE_ELEMENTS || tile > M353_MAX_TILE_ELEMENTS)) {
    push(
      "PRUNED_TILE_NOT_ALIGNED_TO_PROBLEM_SIZE",
      "chunkTileElements " + tile + " is not aligned to problem size " + profile.problemSizeElements + " within [" + M353_MIN_TILE_ELEMENTS + ", " + M353_MAX_TILE_ELEMENTS + "].",
    );
  }
  if (typeof proposal.barrierCadence !== "string" || !(M353_BARRIER_CADENCES as readonly string[]).includes(proposal.barrierCadence)) {
    push("PRUNED_INVALID_BARRIER_CADENCE", "barrierCadence " + JSON.stringify(proposal.barrierCadence ?? null) + " is not a known cadence.");
  }
  if (typeof proposal.overlapSchedule !== "string" || !(M353_OVERLAP_SCHEDULES as readonly string[]).includes(proposal.overlapSchedule)) {
    push("PRUNED_INVALID_OVERLAP_SCHEDULE", "overlapSchedule " + JSON.stringify(proposal.overlapSchedule ?? null) + " is not a known schedule.");
  }
  const tb = proposal.targetedBottleneck;
  if (tb !== profile.dominantBottleneck && tb !== profile.secondaryBottleneck) {
    push(
      "PRUNED_TARGET_BOTTLENECK_NOT_DISCOVERED",
      "targetedBottleneck " + JSON.stringify(tb ?? null) + " is neither the discovered dominant (" + profile.dominantBottleneck + ") nor secondary (" + profile.secondaryBottleneck + ") bottleneck.",
    );
  }
  if (proposal.exactParityRequired !== true) {
    push("PRUNED_EXACT_PARITY_REQUIREMENT_MISSING", "exactParityRequired must be true; strategies may not relax exact SHA-256 parity.");
  }
  if (proposal.zeroConservationResidualRequired !== true) {
    push("PRUNED_ZERO_CONSERVATION_REQUIREMENT_MISSING", "zeroConservationResidualRequired must be true; strategies may not relax 5-term Value conservation.");
  }
  if (proposal.noExternalCeilingAssumed !== true) {
    push("PRUNED_EXTERNAL_CEILING_ASSUMED", "noExternalCeilingAssumed must be true.");
  }
  return out;
}

// ---------------------------------------------------------------------------
// Synthesis
// ---------------------------------------------------------------------------

interface ProposalSpec {
  readonly workerCount: unknown;
  readonly poolMode: unknown;
  readonly chunkTileElements: unknown;
  readonly barrierCadence: unknown;
  readonly overlapSchedule: unknown;
  readonly targetedBottleneck: unknown;
  readonly substrate?: unknown;
  readonly exactParityRequired?: unknown;
  readonly zeroConservationResidualRequired?: unknown;
  readonly noExternalCeilingAssumed?: unknown;
  readonly requiredAccelerators?: readonly string[];
}

function proposalRecord(spec: ProposalSpec, profile: DiscoveredConstraintProfile): Record<string, unknown> {
  const rec: Record<string, unknown> = {
    profileId: profile.profileId,
    intakeWorkloadId: profile.intakeWorkloadId,
    substrate: spec.substrate === undefined ? "CPU_LIVE" : spec.substrate,
    workerCount: spec.workerCount,
    poolMode: spec.poolMode,
    chunkTileElements: spec.chunkTileElements,
    barrierCadence: spec.barrierCadence,
    overlapSchedule: spec.overlapSchedule,
    targetedBottleneck: spec.targetedBottleneck,
    exactParityRequired: spec.exactParityRequired === undefined ? true : spec.exactParityRequired,
    zeroConservationResidualRequired: spec.zeroConservationResidualRequired === undefined ? true : spec.zeroConservationResidualRequired,
    noExternalCeilingAssumed: spec.noExternalCeilingAssumed === undefined ? true : spec.noExternalCeilingAssumed,
  };
  if (spec.requiredAccelerators !== undefined) rec.requiredAccelerators = [...spec.requiredAccelerators];
  return rec;
}

export function alignedTileSizes(problemSize: number): number[] {
  const out: number[] = [];
  for (let t = M353_MIN_TILE_ELEMENTS; t <= M353_MAX_TILE_ELEMENTS; t *= 2) {
    if (problemSize % t === 0) out.push(t);
  }
  return out;
}

/** Deterministic baseline tile: aligned tile nearest to 1024 elements (ties prefer the larger). */
export function baselineTile(problemSize: number): number {
  const tiles = alignedTileSizes(problemSize);
  let best = tiles[0];
  for (const t of tiles) {
    const d = Math.abs(Math.log2(t) - 10);
    const bd = Math.abs(Math.log2(best) - 10);
    if (d < bd || (d === bd && t > best)) best = t;
  }
  return best;
}

interface MutationTemplate {
  readonly label: string;
  readonly apply: (b: ProposalSpec, ctx: MutationContext) => ProposalSpec;
}

interface MutationContext {
  readonly feasible: readonly StrategyWorkerCount[];
  readonly tiles: readonly number[];
  readonly baseTile: number;
  readonly dominant: BottleneckClass;
  readonly secondary: BottleneckClass;
}

function otherWorker(ctx: MutationContext, base: unknown, direction: "up" | "down"): unknown {
  const idx = ctx.feasible.findIndex((w) => w === base);
  if (direction === "up") return idx >= 0 && idx + 1 < ctx.feasible.length ? ctx.feasible[idx + 1] : base;
  return idx > 0 ? ctx.feasible[idx - 1] : base;
}

function neighbourTile(ctx: MutationContext, direction: "up" | "down"): number {
  const idx = ctx.tiles.indexOf(ctx.baseTile);
  if (direction === "up") return idx + 1 < ctx.tiles.length ? ctx.tiles[idx + 1] : idx > 0 ? ctx.tiles[idx - 1] : ctx.baseTile;
  return idx > 0 ? ctx.tiles[idx - 1] : idx + 1 < ctx.tiles.length ? ctx.tiles[idx + 1] : ctx.baseTile;
}

const MUTATION_TEMPLATES: readonly MutationTemplate[] = Object.freeze([
  { label: "scale_workers_up", apply: (b, c) => ({ ...b, workerCount: otherWorker(c, b.workerCount, "up") }) },
  { label: "scale_workers_down", apply: (b, c) => ({ ...b, workerCount: otherWorker(c, b.workerCount, "down") }) },
  { label: "coalesce_barriers_2x", apply: (b) => ({ ...b, barrierCadence: "coalesced_2x" }) },
  { label: "coalesce_barriers_4x", apply: (b) => ({ ...b, barrierCadence: "coalesced_4x" }) },
  { label: "barrier_free_tree_reduction", apply: (b) => ({ ...b, barrierCadence: "barrier_free_tree" }) },
  { label: "double_buffer_ipc", apply: (b) => ({ ...b, overlapSchedule: "double_buffered_ipc" }) },
  { label: "pipeline_chunks", apply: (b) => ({ ...b, overlapSchedule: "pipelined_chunks" }) },
  { label: "larger_tile", apply: (b, c) => ({ ...b, chunkTileElements: neighbourTile(c, "up") }) },
  { label: "smaller_tile", apply: (b, c) => ({ ...b, chunkTileElements: neighbourTile(c, "down") }) },
  { label: "cold_spawn_pool", apply: (b) => ({ ...b, poolMode: "cold_spawn" }) },
  { label: "warm_pool", apply: (b) => ({ ...b, poolMode: "warm_pool" }) },
  { label: "target_secondary_bottleneck", apply: (b, c) => ({ ...b, targetedBottleneck: c.secondary }) },
  {
    label: "combined_scale_up_pipeline_coalesced",
    apply: (b, c) => ({ ...b, workerCount: otherWorker(c, b.workerCount, "up"), overlapSchedule: "pipelined_chunks", barrierCadence: "coalesced_2x" }),
  },
  {
    label: "combined_secondary_double_buffer_tree",
    apply: (b, c) => ({ ...b, targetedBottleneck: c.secondary, overlapSchedule: "double_buffered_ipc", barrierCadence: "barrier_free_tree" }),
  },
]);

/** Explicit illegal proposals injected into every synthesis so pruning is exercised and audited. */
function illegalProbeSpecs(profile: DiscoveredConstraintProfile, base: ProposalSpec, ctx: MutationContext): { label: string; spec: ProposalSpec }[] {
  const feasible = ctx.feasible;
  const outside = M353_WORKER_COUNT_UNIVERSE.filter((w) => !feasible.includes(w));
  const out: { label: string; spec: ProposalSpec }[] = [];
  for (const w of outside) out.push({ label: "outside_envelope_workers_" + w, spec: { ...base, workerCount: w } });
  out.push({ label: "worker_count_outside_universe_6", spec: { ...base, workerCount: 6 } });
  out.push({ label: "worker_count_zero", spec: { ...base, workerCount: 0 } });
  out.push({ label: "cold_spawn_pool", spec: { ...base, poolMode: "cold_spawn" } });
  out.push({ label: "gpu_substrate", spec: { ...base, substrate: "GPU" } });
  out.push({ label: "virtual_silicon_substrate", spec: { ...base, substrate: "SIMULATION_ONLY" } });
  out.push({ label: "hbm_requirement", spec: { ...base, requiredAccelerators: ["HBM"] } });
  out.push({ label: "rdma_requirement", spec: { ...base, requiredAccelerators: ["RDMA"] } });
  out.push({ label: "tpu_requirement", spec: { ...base, requiredAccelerators: ["TPU"] } });
  out.push({ label: "parity_relaxed", spec: { ...base, exactParityRequired: false } });
  out.push({ label: "conservation_relaxed", spec: { ...base, zeroConservationResidualRequired: false } });
  out.push({ label: "external_ceiling_assumed", spec: { ...base, noExternalCeilingAssumed: false } });
  out.push({ label: "tile_zero", spec: { ...base, chunkTileElements: 0 } });
  out.push({ label: "tile_negative", spec: { ...base, chunkTileElements: -1024 } });
  out.push({ label: "tile_non_power_of_two", spec: { ...base, chunkTileElements: 768 } });
  out.push({ label: "tile_below_minimum", spec: { ...base, chunkTileElements: 32 } });
  out.push({ label: "tile_above_maximum", spec: { ...base, chunkTileElements: 16384 } });
  out.push({ label: "unknown_barrier_cadence", spec: { ...base, barrierCadence: "no_sync_unchecked" } });
  out.push({ label: "unknown_overlap_schedule", spec: { ...base, overlapSchedule: "speculative_race" } });
  const undiscovered = M353_BOTTLENECK_CLASSES.find((b) => b !== profile.dominantBottleneck && b !== profile.secondaryBottleneck);
  out.push({ label: "undiscovered_target_bottleneck", spec: { ...base, targetedBottleneck: undiscovered ?? "SPAWN_OVERHEAD_BOUND" } });
  return out;
}

export type StrategySpaceSynthesisResult =
  | {
      readonly synthesized: true;
      readonly profileId: M353ProfileId;
      readonly intakeWorkloadId: string;
      readonly constraintProfileSha256: string;
      readonly feasibleWorkerCounts: readonly StrategyWorkerCount[];
      readonly warmPoolRequired: boolean;
      readonly alignedTileSizes: readonly number[];
      readonly baselineStrategyId: string;
      readonly candidates: readonly CpuLiveExecutionStrategyCandidate[];
      readonly candidateCount: number;
      readonly baselineCandidateCount: number;
      readonly mutatedCandidateCount: number;
      readonly prunedRecords: readonly PrunedStrategyRecord[];
      readonly prunedRecordCount: number;
      readonly illegalPrunedCount: number;
      readonly dominatedPrunedCount: number;
      readonly proposalCount: number;
      readonly rejectionCodes: readonly [];
      readonly strategySpaceSha256: string;
    }
  | {
      readonly synthesized: false;
      readonly profileId: null;
      readonly candidates: readonly [];
      readonly candidateCount: 0;
      readonly prunedRecords: readonly [];
      readonly prunedRecordCount: 0;
      readonly rejectionCodes: readonly ProfileRejectionCode[];
    };

function buildCandidate(
  proposal: Record<string, unknown>,
  profile: DiscoveredConstraintProfile,
  role: CandidateRole,
): CpuLiveExecutionStrategyCandidate {
  const body = {
    strategyId: deriveStrategyId(coreOf(proposal)),
    profileId: profile.profileId,
    intakeWorkloadId: profile.intakeWorkloadId,
    candidateRole: role,
    substrate: "CPU_LIVE" as const,
    workerCount: proposal.workerCount as StrategyWorkerCount,
    poolMode: proposal.poolMode as PoolMode,
    chunkTileElements: proposal.chunkTileElements as number,
    barrierCadence: proposal.barrierCadence as BarrierCadence,
    overlapSchedule: proposal.overlapSchedule as OverlapSchedule,
    targetedBottleneck: proposal.targetedBottleneck as BottleneckClass,
    exactParityRequired: true as const,
    zeroConservationResidualRequired: true as const,
    noExternalCeilingAssumed: true as const,
  };
  return { ...body, strategyDigestSha256: canonicalSha256(body) };
}

export function synthesizeStrategySpace(constraintProfile: unknown): StrategySpaceSynthesisResult {
  const v = validateConstraintProfile(constraintProfile);
  if (!v.valid) {
    return {
      synthesized: false,
      profileId: null,
      candidates: [],
      candidateCount: 0,
      prunedRecords: [],
      prunedRecordCount: 0,
      rejectionCodes: v.rejectionCodes,
    };
  }
  const profile = v.profile;
  const feasible = feasibleWorkerCounts(profile.workerEnvelope);
  const tiles = alignedTileSizes(profile.problemSizeElements);
  const baseTile = baselineTile(profile.problemSizeElements);
  const ctx: MutationContext = {
    feasible,
    tiles,
    baseTile,
    dominant: profile.dominantBottleneck,
    secondary: profile.secondaryBottleneck,
  };
  const baselineSpec: ProposalSpec = {
    workerCount: feasible[0],
    poolMode: "warm_pool",
    chunkTileElements: baseTile,
    barrierCadence: "per_stage",
    overlapSchedule: "sequential",
    targetedBottleneck: profile.dominantBottleneck,
  };

  const proposals: { label: string; role: "baseline" | "mutation" | "probe"; spec: ProposalSpec }[] = [
    { label: "deterministic_baseline", role: "baseline", spec: baselineSpec },
  ];
  for (const m of MUTATION_TEMPLATES) proposals.push({ label: m.label, role: "mutation", spec: m.apply(baselineSpec, ctx) });
  for (const p of illegalProbeSpecs(profile, baselineSpec, ctx)) proposals.push({ label: "probe_" + p.label, role: "probe", spec: p.spec });

  const candidates: CpuLiveExecutionStrategyCandidate[] = [];
  const pruned: PrunedStrategyRecord[] = [];
  const acceptedById = new Map<string, CpuLiveExecutionStrategyCandidate>();
  let proposalIndex = 0;

  for (const p of proposals) {
    const proposal = proposalRecord(p.spec, profile);
    const proposalId = profile.profileId + "#" + String(proposalIndex).padStart(3, "0") + ":" + p.label;
    proposalIndex += 1;
    const findings = evaluateProposalLegality(proposal, profile);
    if (findings.length > 0) {
      pruned.push({
        proposalId,
        profileId: profile.profileId,
        pruningClass: "ILLEGAL",
        pruningReasonCodes: findings.map((f) => f.code),
        pruningReasons: findings.map((f) => f.reason),
        proposal,
        dominatedByStrategyId: null,
      });
      continue;
    }
    const id = deriveStrategyId(coreOf(proposal));
    const dup = acceptedById.get(id);
    if (dup) {
      pruned.push({
        proposalId,
        profileId: profile.profileId,
        pruningClass: "DOMINATED",
        pruningReasonCodes: ["PRUNED_DOMINATED_DUPLICATE_CANDIDATE"],
        pruningReasons: ["Proposal is structurally identical to already synthesized candidate " + id + "."],
        proposal,
        dominatedByStrategyId: id,
      });
      continue;
    }
    if (proposal.workerCount === 1 && proposal.barrierCadence !== "per_stage") {
      const twin = deriveStrategyId({ ...coreOf(proposal), barrierCadence: "per_stage" });
      pruned.push({
        proposalId,
        profileId: profile.profileId,
        pruningClass: "DOMINATED",
        pruningReasonCodes: ["PRUNED_DOMINATED_SINGLE_WORKER_BARRIER_VARIANT"],
        pruningReasons: ["With a single worker there is no inter-worker barrier to coalesce; dominated by the per_stage twin " + twin + "."],
        proposal,
        dominatedByStrategyId: twin,
      });
      continue;
    }
    if (proposal.poolMode === "cold_spawn" && profile.dominantBottleneck === "SPAWN_OVERHEAD_BOUND") {
      const twin = deriveStrategyId({ ...coreOf(proposal), poolMode: "warm_pool" });
      pruned.push({
        proposalId,
        profileId: profile.profileId,
        pruningClass: "DOMINATED",
        pruningReasonCodes: ["PRUNED_DOMINATED_SPAWN_OVERHEAD_COLD_SPAWN"],
        pruningReasons: ["Dominant bottleneck is SPAWN_OVERHEAD_BOUND; cold_spawn is dominated by the warm_pool twin " + twin + "."],
        proposal,
        dominatedByStrategyId: twin,
      });
      continue;
    }
    const role: CandidateRole = p.role === "baseline" ? "DETERMINISTIC_BASELINE" : "LEGAL_MUTATION";
    const cand = buildCandidate(proposal, profile, role);
    candidates.push(cand);
    acceptedById.set(cand.strategyId, cand);
  }

  const baseline = candidates.find((c) => c.candidateRole === "DETERMINISTIC_BASELINE");
  const body = {
    profileId: profile.profileId,
    constraintProfileSha256: profile.constraintProfileSha256,
    candidates,
    prunedRecords: pruned,
  };
  return {
    synthesized: true,
    profileId: profile.profileId,
    intakeWorkloadId: profile.intakeWorkloadId,
    constraintProfileSha256: profile.constraintProfileSha256,
    feasibleWorkerCounts: feasible,
    warmPoolRequired: profile.workerEnvelope.warmPoolRequired,
    alignedTileSizes: tiles,
    baselineStrategyId: baseline ? baseline.strategyId : "",
    candidates,
    candidateCount: candidates.length,
    baselineCandidateCount: candidates.filter((c) => c.candidateRole === "DETERMINISTIC_BASELINE").length,
    mutatedCandidateCount: candidates.filter((c) => c.candidateRole === "LEGAL_MUTATION").length,
    prunedRecords: pruned,
    prunedRecordCount: pruned.length,
    illegalPrunedCount: pruned.filter((r) => r.pruningClass === "ILLEGAL").length,
    dominatedPrunedCount: pruned.filter((r) => r.pruningClass === "DOMINATED").length,
    proposalCount: proposals.length,
    rejectionCodes: [],
    strategySpaceSha256: canonicalSha256(body),
  };
}

// ---------------------------------------------------------------------------
// Fail-closed candidate validator
// ---------------------------------------------------------------------------

export type CandidateRejectionCode =
  | "REJECTED_MALFORMED_CANDIDATE"
  | "REJECTED_CONSTRAINT_PROFILE_INVALID"
  | "REJECTED_PROFILE_MISMATCH"
  | "REJECTED_NON_CPU_LIVE_SUBSTRATE"
  | "REJECTED_ACCELERATOR_CLAIM"
  | "REJECTED_WORKER_COUNT_NOT_IN_STRATEGY_UNIVERSE"
  | "REJECTED_WORKER_COUNT_OUTSIDE_FEASIBLE_ENVELOPE"
  | "REJECTED_COLD_SPAWN_WHEN_WARM_POOL_REQUIRED"
  | "REJECTED_INVALID_POOL_MODE"
  | "REJECTED_TILE_NOT_POSITIVE_POWER_OF_TWO"
  | "REJECTED_TILE_NOT_ALIGNED_TO_PROBLEM_SIZE"
  | "REJECTED_INVALID_BARRIER_CADENCE"
  | "REJECTED_INVALID_OVERLAP_SCHEDULE"
  | "REJECTED_TARGET_BOTTLENECK_NOT_DISCOVERED"
  | "REJECTED_EXACT_PARITY_REQUIREMENT_MISSING"
  | "REJECTED_ZERO_CONSERVATION_REQUIREMENT_MISSING"
  | "REJECTED_EXTERNAL_CEILING_ASSUMED"
  | "REJECTED_INVALID_CANDIDATE_ROLE"
  | "REJECTED_STRATEGY_ID_MISMATCH"
  | "REJECTED_MISSING_STRATEGY_DIGEST"
  | "REJECTED_FORGED_STRATEGY_DIGEST";

const PRUNE_TO_REJECT: Readonly<Record<PruningReasonCode, CandidateRejectionCode | null>> = Object.freeze({
  PRUNED_NON_CPU_LIVE_SUBSTRATE: "REJECTED_NON_CPU_LIVE_SUBSTRATE",
  PRUNED_ACCELERATOR_REQUIREMENT: "REJECTED_ACCELERATOR_CLAIM",
  PRUNED_WORKER_COUNT_NOT_IN_STRATEGY_UNIVERSE: "REJECTED_WORKER_COUNT_NOT_IN_STRATEGY_UNIVERSE",
  PRUNED_WORKER_COUNT_OUTSIDE_FEASIBLE_ENVELOPE: "REJECTED_WORKER_COUNT_OUTSIDE_FEASIBLE_ENVELOPE",
  PRUNED_COLD_SPAWN_WHEN_WARM_POOL_REQUIRED: "REJECTED_COLD_SPAWN_WHEN_WARM_POOL_REQUIRED",
  PRUNED_INVALID_POOL_MODE: "REJECTED_INVALID_POOL_MODE",
  PRUNED_TILE_NOT_POSITIVE_POWER_OF_TWO: "REJECTED_TILE_NOT_POSITIVE_POWER_OF_TWO",
  PRUNED_TILE_NOT_ALIGNED_TO_PROBLEM_SIZE: "REJECTED_TILE_NOT_ALIGNED_TO_PROBLEM_SIZE",
  PRUNED_INVALID_BARRIER_CADENCE: "REJECTED_INVALID_BARRIER_CADENCE",
  PRUNED_INVALID_OVERLAP_SCHEDULE: "REJECTED_INVALID_OVERLAP_SCHEDULE",
  PRUNED_TARGET_BOTTLENECK_NOT_DISCOVERED: "REJECTED_TARGET_BOTTLENECK_NOT_DISCOVERED",
  PRUNED_EXACT_PARITY_REQUIREMENT_MISSING: "REJECTED_EXACT_PARITY_REQUIREMENT_MISSING",
  PRUNED_ZERO_CONSERVATION_REQUIREMENT_MISSING: "REJECTED_ZERO_CONSERVATION_REQUIREMENT_MISSING",
  PRUNED_EXTERNAL_CEILING_ASSUMED: "REJECTED_EXTERNAL_CEILING_ASSUMED",
  PRUNED_DOMINATED_SINGLE_WORKER_BARRIER_VARIANT: null,
  PRUNED_DOMINATED_SPAWN_OVERHEAD_COLD_SPAWN: null,
  PRUNED_DOMINATED_DUPLICATE_CANDIDATE: null,
});

export type StrategyCandidateValidation =
  | { accepted: true; rejectionCodes: []; strategyId: string; strategyDigestSha256: string }
  | { accepted: false; rejectionCodes: CandidateRejectionCode[] };

export function validateStrategyCandidate(candidate: unknown, constraintProfile: unknown): StrategyCandidateValidation {
  const pv = validateConstraintProfile(constraintProfile);
  if (!pv.valid) return { accepted: false, rejectionCodes: ["REJECTED_CONSTRAINT_PROFILE_INVALID"] };
  if (!isRecord(candidate)) return { accepted: false, rejectionCodes: ["REJECTED_MALFORMED_CANDIDATE"] };
  const profile = pv.profile;
  const codes: CandidateRejectionCode[] = [];
  const add = (c: CandidateRejectionCode): void => {
    if (!codes.includes(c)) codes.push(c);
  };
  if (candidate.profileId !== profile.profileId || candidate.intakeWorkloadId !== profile.intakeWorkloadId) add("REJECTED_PROFILE_MISMATCH");
  for (const f of evaluateProposalLegality(candidate, profile)) {
    const mapped = PRUNE_TO_REJECT[f.code];
    if (mapped) add(mapped);
  }
  if (candidate.candidateRole !== "DETERMINISTIC_BASELINE" && candidate.candidateRole !== "LEGAL_MUTATION") add("REJECTED_INVALID_CANDIDATE_ROLE");
  if (candidate.strategyId !== deriveStrategyId(coreOf(candidate))) add("REJECTED_STRATEGY_ID_MISMATCH");
  if (candidate.strategyDigestSha256 === undefined) {
    add("REJECTED_MISSING_STRATEGY_DIGEST");
  } else if (!isHex64(candidate.strategyDigestSha256) || computeStrategyDigest(candidate) !== candidate.strategyDigestSha256) {
    add("REJECTED_FORGED_STRATEGY_DIGEST");
  }
  if (codes.length > 0) return { accepted: false, rejectionCodes: codes };
  return {
    accepted: true,
    rejectionCodes: [],
    strategyId: String(candidate.strategyId),
    strategyDigestSha256: String(candidate.strategyDigestSha256),
  };
}

// ---------------------------------------------------------------------------
// Manifest
// ---------------------------------------------------------------------------

export interface M353ProfileSpaceRecord {
  readonly profileId: M353ProfileId;
  readonly intakeWorkloadId: string;
  readonly constraintProfileSha256: string;
  readonly dominantBottleneck: BottleneckClass;
  readonly secondaryBottleneck: BottleneckClass;
  readonly feasibleWorkerCounts: readonly StrategyWorkerCount[];
  readonly warmPoolRequired: boolean;
  readonly baselineStrategyId: string;
  readonly candidateCount: number;
  readonly baselineCandidateCount: number;
  readonly mutatedCandidateCount: number;
  readonly prunedRecordCount: number;
  readonly illegalPrunedCount: number;
  readonly dominatedPrunedCount: number;
  readonly pruningReasonCodesObserved: readonly PruningReasonCode[];
  readonly allCandidatesValid: boolean;
  readonly allCandidatesCpuLive: boolean;
  readonly strategySpaceSha256: string;
}

export function buildM353StrategySpaceManifest() {
  const spaces = M353_REFERENCE_CONSTRAINT_PROFILES.map((p) => ({ profile: p, space: synthesizeStrategySpace(p) }));
  const records: M353ProfileSpaceRecord[] = spaces.map(({ profile, space }) => {
    if (!space.synthesized) {
      return {
        profileId: profile.profileId,
        intakeWorkloadId: profile.intakeWorkloadId,
        constraintProfileSha256: profile.constraintProfileSha256,
        dominantBottleneck: profile.dominantBottleneck,
        secondaryBottleneck: profile.secondaryBottleneck,
        feasibleWorkerCounts: [],
        warmPoolRequired: profile.workerEnvelope.warmPoolRequired,
        baselineStrategyId: "",
        candidateCount: 0,
        baselineCandidateCount: 0,
        mutatedCandidateCount: 0,
        prunedRecordCount: 0,
        illegalPrunedCount: 0,
        dominatedPrunedCount: 0,
        pruningReasonCodesObserved: [],
        allCandidatesValid: false,
        allCandidatesCpuLive: false,
        strategySpaceSha256: "",
      };
    }
    const observed: PruningReasonCode[] = [];
    for (const r of space.prunedRecords) for (const c of r.pruningReasonCodes) if (!observed.includes(c)) observed.push(c);
    return {
      profileId: profile.profileId,
      intakeWorkloadId: profile.intakeWorkloadId,
      constraintProfileSha256: profile.constraintProfileSha256,
      dominantBottleneck: profile.dominantBottleneck,
      secondaryBottleneck: profile.secondaryBottleneck,
      feasibleWorkerCounts: space.feasibleWorkerCounts,
      warmPoolRequired: space.warmPoolRequired,
      baselineStrategyId: space.baselineStrategyId,
      candidateCount: space.candidateCount,
      baselineCandidateCount: space.baselineCandidateCount,
      mutatedCandidateCount: space.mutatedCandidateCount,
      prunedRecordCount: space.prunedRecordCount,
      illegalPrunedCount: space.illegalPrunedCount,
      dominatedPrunedCount: space.dominatedPrunedCount,
      pruningReasonCodesObserved: observed,
      allCandidatesValid: space.candidates.every((c) => validateStrategyCandidate(c, profile).accepted),
      allCandidatesCpuLive: space.candidates.every((c) => c.substrate === "CPU_LIVE"),
      strategySpaceSha256: space.strategySpaceSha256,
    };
  });
  const totalCandidates = records.reduce((a, r) => a + r.candidateCount, 0);
  const totalPruned = records.reduce((a, r) => a + r.prunedRecordCount, 0);
  const body = {
    contract: M353_CONTRACT,
    profileContract: M353_PROFILE_CONTRACT,
    milestone: M353_MILESTONE,
    prPosition: M353_PR_POSITION,
    sequence: M353_SEQUENCE,
    loopStage: M353_LOOP_STAGE,
    previousLoopStage: M353_PREVIOUS_LOOP_STAGE,
    nextLoopStage: M353_NEXT_LOOP_STAGE,
    upstreamStages: M353_UPSTREAM_STAGES,
    valueDefinition: M353_VALUE_DEFINITION,
    newFiles: M353_NEW_FILES,
    liveImportedLandedModules: ["src/lib/distributed-fabric/m328-system-value-ledger.ts"],
    importsUnmergedUpstreamModules: false as const,
    strategyUniverse: {
      workerCounts: M353_WORKER_COUNT_UNIVERSE,
      poolModes: M353_POOL_MODES,
      barrierCadences: M353_BARRIER_CADENCES,
      overlapSchedules: M353_OVERLAP_SCHEDULES,
      minTileElements: M353_MIN_TILE_ELEMENTS,
      maxTileElements: M353_MAX_TILE_ELEMENTS,
      tileAlignmentRule: "positive power of two that exactly divides problemSizeElements",
    },
    mutationTemplateLabels: MUTATION_TEMPLATES.map((m) => m.label),
    referenceConstraintProfiles: M353_REFERENCE_CONSTRAINT_PROFILES,
    strategySpaces: spaces.map(({ space }) => space),
    profileSpaceRecords: records,
    profileCount: records.length,
    profilesWithBaselineAndThreeMutations: records.filter(
      (r) => r.baselineCandidateCount === 1 && r.mutatedCandidateCount >= 3 && r.candidateCount >= 4,
    ).length,
    totalCandidateCount: totalCandidates,
    totalPrunedRecordCount: totalPruned,
    totalIllegalPrunedCount: records.reduce((a, r) => a + r.illegalPrunedCount, 0),
    totalDominatedPrunedCount: records.reduce((a, r) => a + r.dominatedPrunedCount, 0),
    allProfilesSynthesized:
      records.length === 4 &&
      records.every((r) => r.baselineCandidateCount === 1 && r.mutatedCandidateCount >= 3 && r.candidateCount >= 4 && r.allCandidatesValid && r.allCandidatesCpuLive),
    synthesisIsStructuralOnly: M353_HONESTY.synthesisIsStructuralOnly,
    candidateExecuted: M353_HONESTY.candidateExecuted,
    candidatePerformanceMeasured: M353_HONESTY.candidatePerformanceMeasured,
    strategySelected: M353_HONESTY.strategySelected,
    substrateStatus: M353_HONESTY.substrateStatus,
    gpuTpuStatus: M353_HONESTY.gpuTpuStatus,
    hbmStatus: M353_HONESTY.hbmStatus,
    rdmaStatus: M353_HONESTY.rdmaStatus,
    virtualSiliconStatus: M353_HONESTY.virtualSiliconStatus,
    scp4dStatus: M353_HONESTY.scp4dStatus,
    physicalChipStatus: M353_HONESTY.physicalChipStatus,
    acquisitionGateStatus: M353_HONESTY.acquisitionGateStatus,
    customerSavingsStatus: M353_HONESTY.customerSavingsStatus,
    physicalBoardStatus: M353_HONESTY.physicalBoardStatus,
    autoMergeAllowed: M353_HONESTY.autoMergeAllowed,
    honesty: M353_HONESTY,
    honestyFooter: M353_HONESTY_FOOTER,
  };
  return { ...body, m353StrategySpaceManifestSha256: canonicalSha256(body) };
}
