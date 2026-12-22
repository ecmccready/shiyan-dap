/**
 * M205 - WorkspaceARecursiveControl8AxisService
 * (aethel.workspace-a-recursive-control-8axis/1).
 *
 * Extends M203 into an 8-axis recursive control architecture with bounded
 * recursive scale (depth 1..3), backed by M202's DurableFeedbackDecisionStore
 * for cold-restart persistence and full non-undercounted net-costed execution
 * cost accounting:
 *   totalComputeCostMs =
 *     executedWorkloadWallMs
 *     + oracleVerificationWallMs
 *     + durableStoreIoWallMs
 *     + controlSelectionOverheadMs
 *     + recursiveCoordinationOverheadMs
 *
 * Zero imports from src/acv/**, reports/**, hw/scp4d/**, or src/scp/**.
 */
import { performance } from "node:perf_hooks";
import type { CpuFamilyId } from "../autonomous-optimization-proof/contract";
import {
  baselineStrategyId,
  candidateStrategyIds,
  executeMeasured,
  makeWorkload,
  verifyIndependently,
  warmJit,
} from "../autonomous-optimization-proof/cpu-live-runner";
import {
  DURABLE_DECISION_RECORD_SCHEMA,
  DURABLE_FEEDBACK_DECISIONS_CONTRACT,
  DURABLE_FEEDBACK_ENTRY_SCHEMA,
  DurableFeedbackDecisionStore,
  M202InMemorySqlExecutor,
  canonicalSha256,
  type DurableDecisionPayload,
  type DurableDecisionRecord,
  type DurableFeedbackEntry,
  type DurableFeedbackEntryPayload,
  type FamilyFeedbackMeasurement,
  type HydratedTenantDurableState,
  type WorkspaceAFamilyPriorRank,
} from "../durable-feedback-decisions";
import type {
  MultiscaleFamilyProfile,
  ScaleEvaluationRecord,
  ScaleTier,
} from "../multiscale-virtual-chip/contract";
import { MultiscaleVirtualChipWorkbench } from "../multiscale-virtual-chip/evaluator";
import {
  BOUNDARY_STRIP,
  CONTROL_VALID_FAMILIES,
  CONTROL_WORKLOAD_CATALOG,
  CORE_VALUE_METRIC,
  DEFAULT_CONVERGENCE_THRESHOLD,
  DEFAULT_MIN_AMORTIZATION_THRESHOLD,
  DEFAULT_MIN_CONFIDENCE_THRESHOLD,
  DEFAULT_MIN_REGRET_VELOCITY_SCORE,
  DEFAULT_RECURSION_DEPTH,
  DEFAULT_REPEATS_PER_PASS,
  EIGHT_AXIS_COUNT,
  EIGHT_AXIS_NAMES,
  FRONT_DOOR_VERTICAL,
  HONEST_BOUNDARIES,
  MAX_RECURSION_DEPTH,
  MAX_REPEATS_PER_PASS,
  MIN_RECURSION_DEPTH,
  MIN_REPEATS_PER_PASS,
  MULTISCALE_HIERARCHY_ORDER,
  PREDICTIVE_CONTROL_ACQUISITION_GATE,
  RECURSIVE_CONTROL_8AXIS_CONTRACT,
  RECURSIVE_CONTROL_8AXIS_SCHEMA,
  RECURSIVE_CONTROL_8AXIS_SCOPE_LIMITS,
  VIRTUAL_SILICON_ALLOWED_STAGES,
  WORKBENCH_NETWORK_SCOPE_MANIFEST,
  WORKSPACE_A_8AXIS_ROLE,
  clamp01,
  deepFreeze,
  digestOf,
  hmacSha256Hex,
  outcomesPerComputeSecond,
  round3,
  round6,
  timingSafeHexEqual,
  type CpuLiveStrategySample,
  type DurableLearningProvenanceRecord,
  type EightAxisControlVector,
  type MultiscaleHierarchyAdvisory,
  type PassNetCostedMetrics,
  type RecursiveControl8AxisCertificate,
  type RecursiveControl8AxisCertificatePayload,
  type RecursiveControl8AxisRunInput,
  type RecursiveControl8AxisSummary,
  type RecursiveControl8AxisVerificationResult,
  type RecursiveControlMode,
  type RecursiveControlVirtualSiliconAnnex,
  type RecursiveFallbackReason,
  type RecursivePassDecision,
  type RecursiveScalePassRecord,
  type RecursiveTerminationReason,
  type ValidatedRecursiveControl8AxisInput,
} from "./contract";

export type RecursiveControl8AxisErrorCode =
  | "INVALID_REQUEST"
  | "VERTICAL_SEPARATION_VIOLATION"
  | "SIGNING_NOT_CONFIGURED";

export class RecursiveControl8AxisError extends Error {
  readonly code: RecursiveControl8AxisErrorCode;
  readonly httpStatus: number;
  readonly detail: Readonly<Record<string, string | number | boolean | null>>;

  constructor(
    code: RecursiveControl8AxisErrorCode,
    message: string,
    httpStatus: number,
    detail: Readonly<Record<string, string | number | boolean | null>> = {}
  ) {
    super(message);
    this.name = "RecursiveControl8AxisError";
    this.code = code;
    this.httpStatus = httpStatus;
    this.detail = detail;
  }
}

let jitWarmed = false;
function ensureJitWarmed(): void {
  if (!jitWarmed) {
    warmJit(CONTROL_VALID_FAMILIES);
    jitWarmed = true;
  }
}

function findScale(profile: MultiscaleFamilyProfile, tier: ScaleTier): ScaleEvaluationRecord {
  const found = profile.scales.find((s) => s.scaleTier === tier);
  if (!found) {
    throw new RecursiveControl8AxisError(
      "INVALID_REQUEST",
      `Missing M194 scale tier ${tier} for family ${profile.workloadFamily}.`,
      500
    );
  }
  return found;
}

function buildMultiscaleAdvisory(profile: MultiscaleFamilyProfile): {
  readonly overheadPenalty: number;
  readonly advisory: MultiscaleHierarchyAdvisory;
} {
  const cell = findScale(profile, "CELL");
  const cluster = findScale(profile, "CLUSTER");
  const globalScale = findScale(profile, "GLOBAL");

  const cellOverheadRatio = round6(clamp01(cell.modeledInterconnectOverheadRatio + cell.modeledCostBreakdown.modeledSynchronizationShare));
  const clusterOverheadRatio = round6(clamp01(cluster.modeledInterconnectOverheadRatio + cluster.modeledCostBreakdown.modeledSynchronizationShare));
  const globalOverheadRatio = round6(clamp01(globalScale.modeledInterconnectOverheadRatio + globalScale.modeledCostBreakdown.modeledSynchronizationShare));
  const globalExceedsClusterOverhead = globalOverheadRatio > clusterOverheadRatio;

  let activeAdvisoryTier: ScaleTier = "CELL";
  if (
    !globalExceedsClusterOverhead &&
    profile.differentiation.globalOverClusterModeledFactor > 1.25 &&
    globalOverheadRatio <= 0.35
  ) {
    activeAdvisoryTier = "GLOBAL";
  } else if (
    profile.differentiation.clusterOverCellModeledFactor > 1.15 &&
    clusterOverheadRatio <= 0.55
  ) {
    activeAdvisoryTier = "CLUSTER";
  }

  const overheadPenalty = round6(
    clamp01(
      activeAdvisoryTier === "GLOBAL"
        ? globalOverheadRatio
        : activeAdvisoryTier === "CLUSTER"
          ? clusterOverheadRatio
          : cellOverheadRatio
    )
  );

  const advisoryNote = globalExceedsClusterOverhead
    ? `SIMULATION_ONLY M194 CELL -> CLUSTER -> GLOBAL profile: GLOBAL coordination overhead (${globalOverheadRatio}) exceeds CLUSTER overhead (${clusterOverheadRatio}) at default sizes; advisory & Proof/Acceptance evidence only, never claiming physical silicon speedup.`
    : "SIMULATION_ONLY M194 CELL -> CLUSTER -> GLOBAL profile: advisory & Proof/Acceptance evidence only, never claiming physical silicon speedup.";

  return {
    overheadPenalty,
    advisory: {
      hierarchyOrder: MULTISCALE_HIERARCHY_ORDER,
      substrateStatus: "SIMULATION_ONLY",
      evidenceOnly: true,
      activeAdvisoryTier,
      cellOverheadRatio,
      clusterOverheadRatio,
      globalOverheadRatio,
      globalExceedsClusterOverhead,
      bottleneckByTier: {
        CELL: profile.differentiation.bottleneckByTier.CELL,
        CLUSTER: profile.differentiation.bottleneckByTier.CLUSTER,
        GLOBAL: profile.differentiation.bottleneckByTier.GLOBAL,
      },
      advisoryNote,
    },
  };
}

function computeSparsityDensityScore(profile: MultiscaleFamilyProfile): number {
  const ai = profile.workloadStructure.arithmeticIntensityOpsPerByte;
  const classBase =
    profile.workloadStructure.structureClass === "COMPUTE_DENSE"
      ? 0.64
      : profile.workloadStructure.structureClass === "MODULAR_POLYNOMIAL"
        ? 0.58
        : 0.46;
  const normalizedAi = Math.min(1, Math.log2(Math.max(1, ai) + 1) / 8);
  return round6(clamp01(classBase + normalizedAi * 0.32));
}

function computeSpatialLocalityScore(profile: MultiscaleFamilyProfile): number {
  const cell = findScale(profile, "CELL");
  const locality = cell.modeledMemoryLocalityRatio;
  const independence = 1 - profile.workloadStructure.crossPartitionDependency;
  return round6(clamp01(locality * 0.6 + independence * 0.4));
}

function computeTemporalStabilityScore(
  priorRatios: readonly number[],
  priorParityBreached: boolean
): number {
  if (priorParityBreached) return 0.1;
  if (priorRatios.length === 0) return 0.8;
  if (priorRatios.length === 1) {
    return round6(clamp01(priorRatios[0] >= 0.75 ? 0.84 : 0.62));
  }
  const mean = priorRatios.reduce((a, b) => a + b, 0) / priorRatios.length;
  const variance =
    priorRatios.reduce((acc, v) => acc + (v - mean) * (v - mean), 0) / priorRatios.length;
  const stdDev = Math.sqrt(variance);
  const coeffVar = mean > 0 ? stdDev / mean : 1;
  return round6(clamp01(0.92 - Math.min(0.65, coeffVar * 0.75)));
}

function computeCompositeConfidence(
  sparsityDensityScore: number,
  temporalStabilityScore: number,
  spatialLocalityScore: number,
  multiscaleCoordinationOverhead: number,
  netCostAmortizationRatio: number,
  regretVelocityScore: number,
  priorConfidenceCalibration: number,
  recursiveScaleConvergence: number,
  priorParityBreached: boolean
): number {
  if (priorParityBreached) return 0;
  const coordinationFitness = clamp01(1 - multiscaleCoordinationOverhead);
  const weighted =
    sparsityDensityScore * 0.14 +
    temporalStabilityScore * 0.15 +
    spatialLocalityScore * 0.13 +
    coordinationFitness * 0.1 +
    netCostAmortizationRatio * 0.16 +
    regretVelocityScore * 0.12 +
    priorConfidenceCalibration * 0.12 +
    recursiveScaleConvergence * 0.08;
  return round6(clamp01(weighted));
}

interface MeasuredStrategyRun {
  readonly sample: CpuLiveStrategySample;
  readonly inputSha256: string;
  readonly execWallMs: number;
  readonly verifyWallMs: number;
}

function measureCpuLiveStrategyFullCost(
  familyId: CpuFamilyId,
  size: number,
  seed: number,
  strategyId: string,
  repeats: number,
  tag: string
): MeasuredStrategyRun {
  ensureJitWarmed();
  // Full cost: workload generation (makeWorkload) is host CPU work and is included
  // in the measured workload wall time alongside execution (zero undercounting).
  const execStart = performance.now();
  const workload = makeWorkload(familyId, size, seed, tag);
  const exec = executeMeasured(workload, strategyId, repeats);
  const execEnd = performance.now();
  const execWallMs = round3(Math.max(0.001, execEnd - execStart));

  const verStart = performance.now();
  const ver = verifyIndependently(workload, exec.output);
  const verEnd = performance.now();
  const verifyWallMs = round3(Math.max(0.001, verEnd - verStart));

  const verifiedOutcomes = ver.verified ? repeats : 0;
  const totalComputeCostCpuMs = round3(exec.totalCpuMs);
  const outcomesPerSec = outcomesPerComputeSecond(verifiedOutcomes, totalComputeCostCpuMs);
  return {
    inputSha256: workload.inputSha256,
    execWallMs,
    verifyWallMs,
    sample: {
      strategyId,
      substrate: "CPU_LIVE",
      repeats,
      verifiedOutcomes,
      totalComputeCostCpuMs,
      medianCpuMs: round3(exec.medianCpuMs),
      outcomesPerSec,
      verifier: ver.verifier,
      bitExact: ver.bitExact,
      digestMatch: ver.digestMatch,
      verified: ver.verified,
      expectedSha256: ver.expectedSha256,
      actualSha256: ver.actualSha256,
    },
  };
}

function buildPassSealFields(record: Omit<RecursiveScalePassRecord, "passDigest">) {
  return {
    passIndex: record.passIndex,
    depth: record.depth,
    seed: record.seed,
    workloadFamily: record.workloadFamily,
    workloadSize: record.workloadSize,
    inputSha256: record.inputSha256,
    eightAxisVector: record.eightAxisVector,
    decision: record.decision,
    baselineSample: record.baselineSample,
    candidateSample: record.candidateSample,
    executedSample: record.executedSample,
    netCostedMetrics: record.netCostedMetrics,
    parityVerified: record.parityVerified,
    convergedOnPass: record.convergedOnPass,
    prevPassDigest: record.prevPassDigest,
  };
}

interface DerivedM202FamilyPrior {
  readonly familyId: CpuFamilyId;
  readonly observationCount: number;
  readonly meanEfficiencyRatio: number;
  readonly parityPassRate: number;
  readonly preferredStrategyId: string | null;
}

function deriveM202Priors(
  hydrated: HydratedTenantDurableState
): ReadonlyMap<CpuFamilyId, DerivedM202FamilyPrior> {
  const byFamily = new Map<
    CpuFamilyId,
    { count: number; ratioSum: number; parityPasses: number; lastOptStrategy: string | null }
  >();

  for (const entry of hydrated.feedbackEntries) {
    for (const m of entry.payload.familyMeasurements) {
      const cur = byFamily.get(m.familyId) ?? {
        count: 0,
        ratioSum: 0,
        parityPasses: 0,
        lastOptStrategy: null,
      };
      cur.count += 1;
      cur.ratioSum += m.efficiencyRatio;
      if (m.bitExactParity) cur.parityPasses += 1;
      cur.lastOptStrategy = m.optimizedStrategyId;
      byFamily.set(m.familyId, cur);
    }
  }

  const out = new Map<CpuFamilyId, DerivedM202FamilyPrior>();
  for (const [familyId, agg] of byFamily.entries()) {
    out.set(familyId, {
      familyId,
      observationCount: agg.count,
      meanEfficiencyRatio: round6(agg.ratioSum / agg.count),
      parityPassRate: round6(agg.parityPasses / agg.count),
      preferredStrategyId: agg.lastOptStrategy,
    });
  }
  return out;
}

function buildRankedPriors(
  hydrated: HydratedTenantDurableState,
  newMeasurements: readonly FamilyFeedbackMeasurement[]
): readonly WorkspaceAFamilyPriorRank[] {
  const agg = new Map<
    CpuFamilyId,
    { count: number; ratioSum: number; optOutPerSecSum: number; parityPasses: number }
  >();

  for (const entry of hydrated.feedbackEntries) {
    for (const m of entry.payload.familyMeasurements) {
      const cur = agg.get(m.familyId) ?? {
        count: 0,
        ratioSum: 0,
        optOutPerSecSum: 0,
        parityPasses: 0,
      };
      cur.count += 1;
      cur.ratioSum += m.efficiencyRatio;
      cur.optOutPerSecSum += m.optimizedOutcomesPerSec;
      if (m.bitExactParity) cur.parityPasses += 1;
      agg.set(m.familyId, cur);
    }
  }

  for (const m of newMeasurements) {
    const cur = agg.get(m.familyId) ?? {
      count: 0,
      ratioSum: 0,
      optOutPerSecSum: 0,
      parityPasses: 0,
    };
    cur.count += 1;
    cur.ratioSum += m.efficiencyRatio;
    cur.optOutPerSecSum += m.optimizedOutcomesPerSec;
    if (m.bitExactParity) cur.parityPasses += 1;
    agg.set(m.familyId, cur);
  }

  const sorted = Array.from(agg.entries())
    .map(([familyId, v]) => ({
      familyId,
      observationCount: v.count,
      meanEfficiencyRatio: round6(v.ratioSum / v.count),
      meanOptimizedOutcomesPerSec: round3(v.optOutPerSecSum / v.count),
      parityPassRate: round6(v.parityPasses / v.count),
    }))
    .sort((a, b) => {
      if (b.meanEfficiencyRatio !== a.meanEfficiencyRatio) {
        return b.meanEfficiencyRatio - a.meanEfficiencyRatio;
      }
      return a.familyId.localeCompare(b.familyId);
    });

  return sorted.map((item, idx) => ({
    rank: idx + 1,
    ...item,
  }));
}

interface ProvisionalPassData {
  readonly passIndex: number;
  readonly depth: number;
  readonly seed: number;
  readonly workloadFamily: CpuFamilyId;
  readonly workloadSize: number;
  readonly inputSha256: string;
  readonly eightAxisVector: EightAxisControlVector;
  readonly decision: RecursivePassDecision;
  readonly baselineSample: CpuLiveStrategySample;
  readonly candidateSample: CpuLiveStrategySample;
  readonly executedSample: CpuLiveStrategySample;
  readonly baselineWorkloadWallMs: number;
  readonly candidateWorkloadWallMs: number;
  readonly executedWorkloadWallMs: number;
  readonly oracleVerificationWallMs: number;
  readonly durableStoreIoWallMs: number;
  readonly controlSelectionOverheadMs: number;
  readonly recursiveCoordinationOverheadMs: number;
  readonly parityVerified: boolean;
  readonly convergedOnPass: boolean;
}

export class WorkspaceARecursiveControl8AxisService {
  readonly durableStore: DurableFeedbackDecisionStore;
  readonly defaultInstanceId: string;
  private readonly multiscaleWorkbench: MultiscaleVirtualChipWorkbench;
  private readonly profileCache = new Map<string, MultiscaleFamilyProfile>();

  constructor(durableStore?: DurableFeedbackDecisionStore, defaultInstanceId?: string) {
    this.durableStore =
      durableStore ?? new DurableFeedbackDecisionStore(new M202InMemorySqlExecutor());
    this.defaultInstanceId =
      defaultInstanceId ?? process.env.VERCEL_DEPLOYMENT_ID ?? "m205-local-instance";
    this.multiscaleWorkbench = new MultiscaleVirtualChipWorkbench();
  }

  private getProfiles(
    tenantId: string,
    families: readonly CpuFamilyId[]
  ): ReadonlyMap<CpuFamilyId, MultiscaleFamilyProfile> {
    const map = new Map<CpuFamilyId, MultiscaleFamilyProfile>();
    for (const familyId of families) {
      const key = `${tenantId}:${familyId}`;
      let profile = this.profileCache.get(key);
      if (!profile) {
        profile = this.multiscaleWorkbench.evaluateFamily({
          tenantId,
          workloadFamily: familyId,
          includeCpuBaseline: true,
        });
        this.profileCache.set(key, profile);
      }
      map.set(familyId, profile);
    }
    return map;
  }

  validateInput(input: RecursiveControl8AxisRunInput): ValidatedRecursiveControl8AxisInput {
    const tenantId = typeof input.tenantId === "string" ? input.tenantId.trim() : "";
    if (!tenantId || tenantId.length > 128) {
      throw new RecursiveControl8AxisError(
        "INVALID_REQUEST",
        "tenantId must be a non-empty string (<= 128 chars).",
        400
      );
    }

    const instanceId =
      typeof input.instanceId === "string" && input.instanceId.trim().length > 0
        ? input.instanceId.trim()
        : this.defaultInstanceId;

    const verticalRaw = input.vertical === undefined ? FRONT_DOOR_VERTICAL : input.vertical;
    if (typeof verticalRaw !== "string" || verticalRaw !== FRONT_DOOR_VERTICAL) {
      throw new RecursiveControl8AxisError(
        "VERTICAL_SEPARATION_VIOLATION",
        `Workspace A 8-axis recursive control executes strictly in the ${FRONT_DOOR_VERTICAL} front-door vertical; received ${String(verticalRaw)}.`,
        400,
        {
          requestedVertical: typeof verticalRaw === "string" ? verticalRaw : null,
          requiredVertical: FRONT_DOOR_VERTICAL,
        }
      );
    }

    const signingSecret = typeof input.signingSecret === "string" ? input.signingSecret.trim() : "";
    if (!signingSecret) {
      throw new RecursiveControl8AxisError(
        "SIGNING_NOT_CONFIGURED",
        "Signing secret is required for signed 8-axis recursive control certificates.",
        503
      );
    }

    let workloadFamilies: CpuFamilyId[];
    if (input.workloadFamilies === undefined) {
      workloadFamilies = [CONTROL_VALID_FAMILIES[0], CONTROL_VALID_FAMILIES[1]];
    } else {
      if (!Array.isArray(input.workloadFamilies) || input.workloadFamilies.length === 0) {
        throw new RecursiveControl8AxisError(
          "INVALID_REQUEST",
          "workloadFamilies must be a non-empty array of valid CPU_LIVE workload families.",
          400
        );
      }
      const validSet = new Set<string>(CONTROL_VALID_FAMILIES);
      workloadFamilies = [];
      for (const item of input.workloadFamilies) {
        if (typeof item !== "string" || !validSet.has(item)) {
          throw new RecursiveControl8AxisError(
            "INVALID_REQUEST",
            `Invalid workload family: ${String(item)}. Allowed: ${CONTROL_VALID_FAMILIES.join(", ")}.`,
            400
          );
        }
        workloadFamilies.push(item as CpuFamilyId);
      }
    }

    const maxRecursionDepth =
      input.maxRecursionDepth === undefined ? DEFAULT_RECURSION_DEPTH : input.maxRecursionDepth;
    if (
      typeof maxRecursionDepth !== "number" ||
      !Number.isInteger(maxRecursionDepth) ||
      maxRecursionDepth < MIN_RECURSION_DEPTH ||
      maxRecursionDepth > MAX_RECURSION_DEPTH
    ) {
      throw new RecursiveControl8AxisError(
        "INVALID_REQUEST",
        `maxRecursionDepth must be an integer between ${MIN_RECURSION_DEPTH} and ${MAX_RECURSION_DEPTH}.`,
        400,
        { maxRecursionDepth: typeof maxRecursionDepth === "number" ? maxRecursionDepth : null }
      );
    }

    const repeatsPerPass =
      input.repeatsPerPass === undefined ? DEFAULT_REPEATS_PER_PASS : input.repeatsPerPass;
    if (
      typeof repeatsPerPass !== "number" ||
      !Number.isInteger(repeatsPerPass) ||
      repeatsPerPass < MIN_REPEATS_PER_PASS ||
      repeatsPerPass > MAX_REPEATS_PER_PASS
    ) {
      throw new RecursiveControl8AxisError(
        "INVALID_REQUEST",
        `repeatsPerPass must be an integer between ${MIN_REPEATS_PER_PASS} and ${MAX_REPEATS_PER_PASS}.`,
        400
      );
    }

    const seedBase = input.seedBase === undefined ? 20501 : input.seedBase;
    if (typeof seedBase !== "number" || !Number.isInteger(seedBase) || seedBase < 1) {
      throw new RecursiveControl8AxisError(
        "INVALID_REQUEST",
        "seedBase must be a positive integer.",
        400
      );
    }

    const minConfidenceThreshold =
      input.minConfidenceThreshold === undefined
        ? DEFAULT_MIN_CONFIDENCE_THRESHOLD
        : input.minConfidenceThreshold;
    if (
      typeof minConfidenceThreshold !== "number" ||
      !Number.isFinite(minConfidenceThreshold) ||
      minConfidenceThreshold < 0 ||
      minConfidenceThreshold > 1
    ) {
      throw new RecursiveControl8AxisError(
        "INVALID_REQUEST",
        "minConfidenceThreshold must be a finite number in [0, 1].",
        400
      );
    }

    const minAmortizationThreshold =
      input.minAmortizationThreshold === undefined
        ? DEFAULT_MIN_AMORTIZATION_THRESHOLD
        : input.minAmortizationThreshold;
    if (
      typeof minAmortizationThreshold !== "number" ||
      !Number.isFinite(minAmortizationThreshold) ||
      minAmortizationThreshold < 0 ||
      minAmortizationThreshold > 1
    ) {
      throw new RecursiveControl8AxisError(
        "INVALID_REQUEST",
        "minAmortizationThreshold must be a finite number in [0, 1].",
        400
      );
    }

    const minRegretVelocityScore =
      input.minRegretVelocityScore === undefined
        ? DEFAULT_MIN_REGRET_VELOCITY_SCORE
        : input.minRegretVelocityScore;
    if (
      typeof minRegretVelocityScore !== "number" ||
      !Number.isFinite(minRegretVelocityScore) ||
      minRegretVelocityScore < 0 ||
      minRegretVelocityScore > 1
    ) {
      throw new RecursiveControl8AxisError(
        "INVALID_REQUEST",
        "minRegretVelocityScore must be a finite number in [0, 1].",
        400
      );
    }

    const convergenceThreshold =
      input.convergenceThreshold === undefined
        ? DEFAULT_CONVERGENCE_THRESHOLD
        : input.convergenceThreshold;
    if (
      typeof convergenceThreshold !== "number" ||
      !Number.isFinite(convergenceThreshold) ||
      convergenceThreshold < 0 ||
      convergenceThreshold > 1
    ) {
      throw new RecursiveControl8AxisError(
        "INVALID_REQUEST",
        "convergenceThreshold must be a finite number in [0, 1].",
        400
      );
    }

    const includeVirtualSiliconAnnex =
      input.includeVirtualSiliconAnnex === undefined ? true : Boolean(input.includeVirtualSiliconAnnex);

    return {
      tenantId,
      instanceId,
      vertical: FRONT_DOOR_VERTICAL,
      workloadFamilies,
      maxRecursionDepth,
      repeatsPerPass,
      seedBase,
      minConfidenceThreshold,
      minAmortizationThreshold,
      minRegretVelocityScore,
      convergenceThreshold,
      includeVirtualSiliconAnnex,
      signingSecret,
    };
  }

  async runRecursiveControl(input: RecursiveControl8AxisRunInput): Promise<{
    readonly certificate: RecursiveControl8AxisCertificate;
    readonly markdown: string;
  }> {
    const cfg = this.validateInput(input);
    const profiles = this.getProfiles(cfg.tenantId, cfg.workloadFamilies);

    // 1. Hydrate tenant durable priors from M202 DurableFeedbackDecisionStore (timed)
    const reloadStart = performance.now();
    const hydrated = await this.durableStore.loadTenantState(cfg.tenantId);
    const reloadEnd = performance.now();
    const durableStoreReloadWallMs = round3(Math.max(0.001, reloadEnd - reloadStart));

    const priorEpoch = hydrated.currentEpoch;
    const requestSequence = priorEpoch + 1;
    const priorsApplied = hydrated.feedbackEntries.length > 0;
    const m202Priors = deriveM202Priors(hydrated);
    const priorInstances = Array.from(
      new Set(hydrated.decisionRecords.map((r) => r.payload.instanceId))
    );

    const provisionalPasses: ProvisionalPassData[] = [];
    const familyMeasurements: FamilyFeedbackMeasurement[] = [];
    const updatedFamilySet = new Set<CpuFamilyId>();

    let terminationReason: RecursiveTerminationReason = "DEPTH_CAP_REACHED";
    let prevRealizedNetRegret = 0;
    let prevAmortizationRatio: number | null = null;
    let prevNetSelectionRatio: number | null = null;
    let priorParityBreached = false;
    const observedRatios: number[] = [];

    for (let depth = 1; depth <= cfg.maxRecursionDepth; depth += 1) {
      const passIndex = depth - 1;
      const familyId = cfg.workloadFamilies[passIndex % cfg.workloadFamilies.length];
      const catalogEntry = CONTROL_WORKLOAD_CATALOG.find((c) => c.familyId === familyId);
      const profile = profiles.get(familyId);
      if (!catalogEntry || !profile) {
        throw new RecursiveControl8AxisError(
          "INVALID_REQUEST",
          `Workload family ${familyId} is missing from catalog or M194 profile.`,
          500
        );
      }

      const seed = cfg.seedBase + passIndex * 37;
      const baseStrategy = baselineStrategyId(familyId);
      const candidates = candidateStrategyIds(familyId);
      const existingPrior = m202Priors.get(familyId) ?? null;

      // Measure recursive coordination overhead (M194 advisory + M202 prior lookup + scale mapping)
      const coordStart = performance.now();
      const { overheadPenalty, advisory } = buildMultiscaleAdvisory(profile);
      const preferredCandidate =
        existingPrior?.preferredStrategyId && candidates.includes(existingPrior.preferredStrategyId)
          ? existingPrior.preferredStrategyId
          : (candidates[0] ?? baseStrategy);
      const coordEnd = performance.now();
      const recursiveCoordinationOverheadMs = round3(Math.max(0.001, coordEnd - coordStart));

      // Measure 8-axis vector evaluation & pre-pass control selection overhead
      const selStart = performance.now();
      const sparsityDensityScore = computeSparsityDensityScore(profile);
      const temporalStabilityScore = computeTemporalStabilityScore(
        observedRatios,
        priorParityBreached
      );
      const spatialLocalityScore = computeSpatialLocalityScore(profile);
      const multiscaleCoordinationOverhead = overheadPenalty;

      const netCostAmortizationRatio = round6(
        clamp01(prevAmortizationRatio !== null ? prevAmortizationRatio : 0.85)
      );
      const regretVelocityScore = round6(
        clamp01(depth === 1 ? 0.85 : 1 - Math.max(0, prevRealizedNetRegret) * 0.8)
      );
      const priorConfidenceCalibration = round6(
        clamp01(
          existingPrior
            ? existingPrior.parityPassRate * 0.65 + Math.min(1, existingPrior.meanEfficiencyRatio) * 0.3
            : 0.72
        )
      );
      const recursiveScaleConvergence = round6(
        clamp01(
          depth === 1
            ? (existingPrior ? 0.68 : 0.55)
            : prevNetSelectionRatio !== null && existingPrior
              ? 1 - Math.abs(prevNetSelectionRatio - existingPrior.meanEfficiencyRatio) * 0.8
              : 0.78 + (depth - 1) * 0.08
        )
      );

      const compositeConfidence = computeCompositeConfidence(
        sparsityDensityScore,
        temporalStabilityScore,
        spatialLocalityScore,
        multiscaleCoordinationOverhead,
        netCostAmortizationRatio,
        regretVelocityScore,
        priorConfidenceCalibration,
        recursiveScaleConvergence,
        priorParityBreached
      );

      const eightAxisVector: EightAxisControlVector = {
        axisCount: EIGHT_AXIS_COUNT,
        scpHardwareStatus: "STUB_ONLY",
        multiscaleAdvisorySubstrate: "SIMULATION_ONLY",
        hierarchyOrder: MULTISCALE_HIERARCHY_ORDER,
        sparsityDensityScore,
        temporalStabilityScore,
        spatialLocalityScore,
        multiscaleCoordinationOverhead,
        netCostAmortizationRatio,
        regretVelocityScore,
        priorConfidenceCalibration,
        recursiveScaleConvergence,
        axisValues: [
          sparsityDensityScore,
          temporalStabilityScore,
          spatialLocalityScore,
          multiscaleCoordinationOverhead,
          netCostAmortizationRatio,
          regretVelocityScore,
          priorConfidenceCalibration,
          recursiveScaleConvergence,
        ],
        compositeConfidence,
        multiscaleAdvisory: advisory,
      };

      let mode: RecursiveControlMode = "RECURSIVE_OPTIMIZED_CANDIDATE";
      let fallbackTriggered = false;
      let fallbackReason: RecursiveFallbackReason = "NONE";
      let selectedStrategyId = preferredCandidate;
      let rationale = `Depth ${depth}/${cfg.maxRecursionDepth}: 8-axis composite confidence (${compositeConfidence}), amortization (${netCostAmortizationRatio}), and regret velocity (${regretVelocityScore}) passed fail-closed thresholds; executing candidate ${preferredCandidate} on CPU_LIVE.`;

      if (compositeConfidence < cfg.minConfidenceThreshold) {
        mode = "BASELINE_SAFE_FALLBACK";
        fallbackTriggered = true;
        fallbackReason = "LOW_COMPOSITE_CONFIDENCE";
        selectedStrategyId = baseStrategy;
        rationale = `Fail-closed fallback at depth ${depth}: compositeConfidence (${compositeConfidence}) < minConfidenceThreshold (${cfg.minConfidenceThreshold}).`;
      } else if (netCostAmortizationRatio < cfg.minAmortizationThreshold) {
        mode = "BASELINE_SAFE_FALLBACK";
        fallbackTriggered = true;
        fallbackReason = "LOW_NET_COST_AMORTIZATION";
        selectedStrategyId = baseStrategy;
        rationale = `Fail-closed fallback at depth ${depth}: netCostAmortizationRatio (${netCostAmortizationRatio}) < minAmortizationThreshold (${cfg.minAmortizationThreshold}).`;
      } else if (regretVelocityScore < cfg.minRegretVelocityScore) {
        mode = "BASELINE_SAFE_FALLBACK";
        fallbackTriggered = true;
        fallbackReason = "REGRET_VELOCITY_BREACH";
        selectedStrategyId = baseStrategy;
        rationale = `Fail-closed fallback at depth ${depth}: regretVelocityScore (${regretVelocityScore}) < minRegretVelocityScore (${cfg.minRegretVelocityScore}).`;
      }

      const selEnd = performance.now();
      const controlSelectionOverheadMs = round3(Math.max(0.001, selEnd - selStart));

      // Execute real host CPU_LIVE baseline AND candidate via M180 + M172 bit-exact oracle
      // Full non-undercounted cost: BOTH baseline and candidate execution + oracle verification wall times are recorded!
      const baselineRes = measureCpuLiveStrategyFullCost(
        familyId,
        catalogEntry.defaultSize,
        seed,
        baseStrategy,
        cfg.repeatsPerPass,
        `m205-d${depth}-base`
      );
      const candidateRes = measureCpuLiveStrategyFullCost(
        familyId,
        catalogEntry.defaultSize,
        seed,
        preferredCandidate,
        cfg.repeatsPerPass,
        `m205-d${depth}-cand`
      );

      let executedSample =
        mode === "RECURSIVE_OPTIMIZED_CANDIDATE" ? candidateRes.sample : baselineRes.sample;

      if (!candidateRes.sample.verified || !candidateRes.sample.bitExact) {
        priorParityBreached = true;
        mode = "BASELINE_SAFE_FALLBACK";
        fallbackTriggered = true;
        fallbackReason = "BIT_EXACT_PARITY_FAILURE";
        selectedStrategyId = baseStrategy;
        executedSample = baselineRes.sample;
        rationale = `Fail-closed fallback at depth ${depth}: candidate failed M172 bit-exact parity verification.`;
      }

      const parityVerified =
        baselineRes.sample.verified && executedSample.verified && executedSample.bitExact;

      const baselineWorkloadWallMs = baselineRes.execWallMs;
      const candidateWorkloadWallMs = candidateRes.execWallMs;
      const executedWorkloadWallMs = round3(baselineWorkloadWallMs + candidateWorkloadWallMs);
      const oracleVerificationWallMs = round3(baselineRes.verifyWallMs + candidateRes.verifyWallMs);
      const passReloadIoMs = passIndex === 0 ? durableStoreReloadWallMs : 0;

      const provisionalTotalMs = round3(
        executedWorkloadWallMs +
          oracleVerificationWallMs +
          passReloadIoMs +
          controlSelectionOverheadMs +
          recursiveCoordinationOverheadMs
      );
      const provisionalAmortization =
        provisionalTotalMs > 0 ? round6(clamp01(executedWorkloadWallMs / provisionalTotalMs)) : 0;
      const provisionalNetOutPerSec = outcomesPerComputeSecond(
        executedSample.verifiedOutcomes,
        provisionalTotalMs
      );
      const provisionalNetRatio =
        baselineRes.sample.outcomesPerSec > 0
          ? round6(provisionalNetOutPerSec / baselineRes.sample.outcomesPerSec)
          : 0;
      const provisionalRegret = round6(Math.max(0, 1 - provisionalNetRatio));
      const provisionalRegretDelta = round6(provisionalRegret - prevRealizedNetRegret);

      const convergedOnPass =
        !fallbackTriggered &&
        depth >= 2 &&
        recursiveScaleConvergence >= cfg.convergenceThreshold &&
        Math.abs(provisionalRegretDelta) <= 0.05;

      const decision: RecursivePassDecision = {
        depth,
        mode,
        selectedStrategyId,
        baselineStrategyId: baseStrategy,
        fallbackTriggered,
        fallbackReason,
        compositeConfidence,
        minConfidenceThreshold: cfg.minConfidenceThreshold,
        minAmortizationThreshold: cfg.minAmortizationThreshold,
        minRegretVelocityScore: cfg.minRegretVelocityScore,
        advisoryScaleTier: advisory.activeAdvisoryTier,
        rationale,
      };

      provisionalPasses.push({
        passIndex,
        depth,
        seed,
        workloadFamily: familyId,
        workloadSize: catalogEntry.defaultSize,
        inputSha256: baselineRes.inputSha256,
        eightAxisVector,
        decision,
        baselineSample: baselineRes.sample,
        candidateSample: candidateRes.sample,
        executedSample,
        baselineWorkloadWallMs,
        candidateWorkloadWallMs,
        executedWorkloadWallMs,
        oracleVerificationWallMs,
        durableStoreIoWallMs: passReloadIoMs,
        controlSelectionOverheadMs,
        recursiveCoordinationOverheadMs,
        parityVerified,
        convergedOnPass,
      });

      familyMeasurements.push({
        familyId,
        baselineStrategyId: baseStrategy,
        optimizedStrategyId: selectedStrategyId,
        repeats: cfg.repeatsPerPass,
        baselineDurationMs: baselineRes.sample.totalComputeCostCpuMs,
        optimizedDurationMs: executedSample.totalComputeCostCpuMs,
        baselineOutcomesPerSec: baselineRes.sample.outcomesPerSec,
        optimizedOutcomesPerSec: executedSample.outcomesPerSec,
        efficiencyRatio:
          baselineRes.sample.outcomesPerSec > 0
            ? round6(executedSample.outcomesPerSec / baselineRes.sample.outcomesPerSec)
            : 0,
        bitExactParity: parityVerified,
      });
      updatedFamilySet.add(familyId);

      prevRealizedNetRegret = provisionalRegret;
      prevAmortizationRatio = provisionalAmortization;
      prevNetSelectionRatio = provisionalNetRatio;
      observedRatios.push(provisionalNetRatio);

      if (fallbackTriggered) {
        terminationReason = "FAIL_CLOSED_FALLBACK";
        break;
      }
      if (convergedOnPass) {
        terminationReason = "CONVERGED";
        break;
      }
    }

    // 2. Persist feedback & decision record into M202 DurableFeedbackDecisionStore (timed)
    const issuedAtIso = new Date().toISOString();
    const nextEpoch = priorEpoch + 1;
    const nextSeq = hydrated.feedbackEntries.length + 1;

    const totalBaselineOutcomes = provisionalPasses.reduce(
      (acc, p) => acc + p.baselineSample.verifiedOutcomes,
      0
    );
    const totalBaselineComputeMs = round3(
      provisionalPasses.reduce((acc, p) => acc + p.baselineSample.totalComputeCostCpuMs, 0)
    );
    const totalExecutedOutcomes = provisionalPasses.reduce(
      (acc, p) => acc + p.executedSample.verifiedOutcomes,
      0
    );
    const totalExecutedCpuMs = round3(
      provisionalPasses.reduce((acc, p) => acc + p.executedSample.totalComputeCostCpuMs, 0)
    );
    const m202BaselineOutPerSec = outcomesPerComputeSecond(
      totalBaselineOutcomes,
      totalBaselineComputeMs
    );
    const m202OptimizedOutPerSec = outcomesPerComputeSecond(
      totalExecutedOutcomes,
      totalExecutedCpuMs
    );
    const m202EfficiencyRatio =
      m202BaselineOutPerSec > 0 ? round6(m202OptimizedOutPerSec / m202BaselineOutPerSec) : 0;

    const feedbackPayload: DurableFeedbackEntryPayload = {
      schema: DURABLE_FEEDBACK_ENTRY_SCHEMA,
      contract: DURABLE_FEEDBACK_DECISIONS_CONTRACT,
      tenantId: cfg.tenantId,
      verticalId: "COMPUTE_SILICON",
      seq: nextSeq,
      epoch: nextEpoch,
      prevEntryDigest: hydrated.feedbackHeadDigest,
      sourceReceiptDigest: null,
      substrate: "CPU_LIVE",
      metric: CORE_VALUE_METRIC,
      allBitExactParity: provisionalPasses.every((p) => p.parityVerified),
      totalVerifiedOutcomes: totalExecutedOutcomes,
      totalBaselineComputeMs,
      totalOptimizedComputeMs: totalExecutedCpuMs,
      baselineOutcomesPerSec: m202BaselineOutPerSec,
      optimizedOutcomesPerSec: m202OptimizedOutPerSec,
      efficiencyRatio: m202EfficiencyRatio,
      familyMeasurements,
      instanceId: cfg.instanceId,
      recordedAt: issuedAtIso,
    };
    const feedbackEntry: DurableFeedbackEntry = {
      payload: feedbackPayload,
      entryDigest: canonicalSha256(feedbackPayload),
    };

    const rankedPriors = buildRankedPriors(hydrated, familyMeasurements);
    const priorTopFamily =
      hydrated.latestRankedPriors.length > 0 ? hydrated.latestRankedPriors[0].familyId : null;
    const nextTopFamily = rankedPriors[0].familyId;
    const lastProvisional = provisionalPasses[provisionalPasses.length - 1];
    const safetyTriggers = provisionalPasses
      .filter((p) => p.decision.fallbackTriggered)
      .map((p) => p.decision.fallbackReason);

    const decisionPayload: DurableDecisionPayload = {
      schema: DURABLE_DECISION_RECORD_SCHEMA,
      contract: DURABLE_FEEDBACK_DECISIONS_CONTRACT,
      tenantId: cfg.tenantId,
      verticalId: "COMPUTE_SILICON",
      seq: nextSeq,
      epoch: nextEpoch,
      prevDecisionDigest: hydrated.decisionHeadDigest,
      decisionKind:
        terminationReason === "FAIL_CLOSED_FALLBACK"
          ? "BASELINE_SAFE_FALLBACK"
          : "OPTIMIZED_CANDIDATE",
      chosenExecutionMode:
        terminationReason === "FAIL_CLOSED_FALLBACK"
          ? "BASELINE_SAFE_FALLBACK"
          : "OPTIMIZED_CANDIDATE",
      confidence: lastProvisional.eightAxisVector.compositeConfidence,
      minConfidenceThreshold: cfg.minConfidenceThreshold,
      minEfficiencyRatioFloor: cfg.minAmortizationThreshold,
      observedEfficiencyRatio: m202EfficiencyRatio,
      safetyTriggers,
      rationale: lastProvisional.decision.rationale,
      linkedFeedbackDigest: feedbackEntry.entryDigest,
      citedFeedbackDigests: [
        ...hydrated.feedbackEntries.map((e) => e.entryDigest),
        feedbackEntry.entryDigest,
      ],
      priorTopFamily,
      nextTopFamily,
      rankedPriors,
      informedByPriorInstances: priorInstances,
      outboundExecuted: false,
      humanApprovalExecuted: false,
      instanceId: cfg.instanceId,
      recordedAt: issuedAtIso,
    };
    const decisionRecord: DurableDecisionRecord = {
      payload: decisionPayload,
      decisionDigest: canonicalSha256(decisionPayload),
    };

    const persistStart = performance.now();
    const persisted = await this.durableStore.appendFeedbackAndDecision({
      tenantId: cfg.tenantId,
      expectedEpoch: priorEpoch,
      feedbackEntry,
      decisionRecord,
    });
    const persistEnd = performance.now();
    const durableStorePersistWallMs = round3(Math.max(0.001, persistEnd - persistStart));
    const totalDurableStoreIoWallMs = round3(durableStoreReloadWallMs + durableStorePersistWallMs);

    // 3. Finalize passes with FULL non-undercounted totalComputeCostMs (including durableStorePersistWallMs on final pass) and seal hash chain
    const passes: RecursiveScalePassRecord[] = [];
    let prevPassDigest = "GENESIS";
    let prevFinalRegret = 0;

    for (let i = 0; i < provisionalPasses.length; i += 1) {
      const p = provisionalPasses[i];
      const isLast = i === provisionalPasses.length - 1;
      const passDurableIoMs = round3(
        p.durableStoreIoWallMs + (isLast ? durableStorePersistWallMs : 0)
      );
      const totalComputeCostMs = round3(
        p.executedWorkloadWallMs +
          p.oracleVerificationWallMs +
          passDurableIoMs +
          p.controlSelectionOverheadMs +
          p.recursiveCoordinationOverheadMs
      );
      const realizedAmortizationRatio =
        totalComputeCostMs > 0
          ? round6(clamp01(p.executedWorkloadWallMs / totalComputeCostMs))
          : 0;
      const baselineOutcomesPerSec = p.baselineSample.outcomesPerSec;
      const grossSelectedOutcomesPerSec = p.executedSample.outcomesPerSec;
      const netSelectedOutcomesPerTotalComputeSecond = outcomesPerComputeSecond(
        p.executedSample.verifiedOutcomes,
        totalComputeCostMs
      );
      const grossSelectionRatio =
        baselineOutcomesPerSec > 0
          ? round6(grossSelectedOutcomesPerSec / baselineOutcomesPerSec)
          : 0;
      const netSelectionRatio =
        baselineOutcomesPerSec > 0
          ? round6(netSelectedOutcomesPerTotalComputeSecond / baselineOutcomesPerSec)
          : 0;
      const realizedNetRegret = round6(Math.max(0, 1 - netSelectionRatio));
      const regretVelocityDelta = round6(realizedNetRegret - prevFinalRegret);
      prevFinalRegret = realizedNetRegret;

      const netCostedMetrics: PassNetCostedMetrics = {
        verifiedUsefulOutcomes: p.executedSample.verifiedOutcomes,
        executedWorkloadWallMs: p.executedWorkloadWallMs,
        baselineWorkloadWallMs: p.baselineWorkloadWallMs,
        candidateWorkloadWallMs: p.candidateWorkloadWallMs,
        oracleVerificationWallMs: p.oracleVerificationWallMs,
        durableStoreIoWallMs: passDurableIoMs,
        controlSelectionOverheadMs: p.controlSelectionOverheadMs,
        recursiveCoordinationOverheadMs: p.recursiveCoordinationOverheadMs,
        totalComputeCostMs,
        netCostAmortizationRatio: realizedAmortizationRatio,
        baselineOutcomesPerSec,
        grossSelectedOutcomesPerSec,
        netSelectedOutcomesPerTotalComputeSecond,
        grossSelectionRatio,
        netSelectionRatio,
        realizedNetRegret,
        regretVelocityDelta,
        overheadAmortized: netSelectionRatio >= 1.0,
      };

      const passWithoutDigest: Omit<RecursiveScalePassRecord, "passDigest"> = {
        passIndex: p.passIndex,
        depth: p.depth,
        seed: p.seed,
        workloadFamily: p.workloadFamily,
        workloadSize: p.workloadSize,
        inputSha256: p.inputSha256,
        eightAxisVector: p.eightAxisVector,
        decision: p.decision,
        baselineSample: p.baselineSample,
        candidateSample: p.candidateSample,
        executedSample: p.executedSample,
        netCostedMetrics,
        parityVerified: p.parityVerified,
        convergedOnPass: p.convergedOnPass,
        prevPassDigest,
      };
      const passDigest = digestOf(buildPassSealFields(passWithoutDigest));
      passes.push({ ...passWithoutDigest, passDigest });
      prevPassDigest = passDigest;
    }

    // 4. Compute exact non-undercounted summary across all passes
    const totalVerifiedUsefulOutcomes = passes.reduce(
      (acc, p) => acc + p.netCostedMetrics.verifiedUsefulOutcomes,
      0
    );
    const totalExecutedWorkloadWallMs = round3(
      passes.reduce((acc, p) => acc + p.netCostedMetrics.executedWorkloadWallMs, 0)
    );
    const totalOracleVerificationWallMs = round3(
      passes.reduce((acc, p) => acc + p.netCostedMetrics.oracleVerificationWallMs, 0)
    );
    const totalControlSelectionOverheadMs = round3(
      passes.reduce((acc, p) => acc + p.netCostedMetrics.controlSelectionOverheadMs, 0)
    );
    const totalRecursiveCoordinationOverheadMs = round3(
      passes.reduce((acc, p) => acc + p.netCostedMetrics.recursiveCoordinationOverheadMs, 0)
    );
    const totalComputeCostMs = round3(
      totalExecutedWorkloadWallMs +
        totalOracleVerificationWallMs +
        totalDurableStoreIoWallMs +
        totalControlSelectionOverheadMs +
        totalRecursiveCoordinationOverheadMs
    );

    const aggregateBaselineOutcomesPerSec = m202BaselineOutPerSec;
    const aggregateGrossSelectedOutcomesPerSec = outcomesPerComputeSecond(
      totalVerifiedUsefulOutcomes,
      totalExecutedCpuMs
    );
    const aggregateNetSelectedOutcomesPerTotalComputeSecond = outcomesPerComputeSecond(
      totalVerifiedUsefulOutcomes,
      totalComputeCostMs
    );
    const aggregateGrossSelectionRatio =
      aggregateBaselineOutcomesPerSec > 0
        ? round6(aggregateGrossSelectedOutcomesPerSec / aggregateBaselineOutcomesPerSec)
        : 0;
    const aggregateNetSelectionRatio =
      aggregateBaselineOutcomesPerSec > 0
        ? round6(
            aggregateNetSelectedOutcomesPerTotalComputeSecond / aggregateBaselineOutcomesPerSec
          )
        : 0;
    const aggregateAmortizationRatio =
      totalComputeCostMs > 0
        ? round6(clamp01(totalExecutedWorkloadWallMs / totalComputeCostMs))
        : 0;
    const cumulativeRealizedNetRegret = round6(
      passes.reduce((acc, p) => acc + p.netCostedMetrics.realizedNetRegret, 0)
    );
    const nonWorkloadOverheadMs = round3(
      totalOracleVerificationWallMs +
        totalDurableStoreIoWallMs +
        totalControlSelectionOverheadMs +
        totalRecursiveCoordinationOverheadMs
    );
    const averageOverheadShareOfTotalCost =
      totalComputeCostMs > 0 ? round6(clamp01(nonWorkloadOverheadMs / totalComputeCostMs)) : 0;

    const optimizedPasses = passes.filter(
      (p) => p.decision.mode === "RECURSIVE_OPTIMIZED_CANDIDATE"
    ).length;
    const fallbackPasses = passes.filter(
      (p) => p.decision.mode === "BASELINE_SAFE_FALLBACK"
    ).length;
    const allParityVerified = passes.every((p) => p.parityVerified);
    const finalPass = passes[passes.length - 1];

    const honestVerdict =
      terminationReason === "FAIL_CLOSED_FALLBACK"
        ? `CPU_LIVE 8-axis recursive control terminated fail-closed at depth ${finalPass.depth}/${cfg.maxRecursionDepth} (${finalPass.decision.fallbackReason}); bit-exact parity preserved (${allParityVerified}), full-cost net ratio ${aggregateNetSelectionRatio}x across ${totalComputeCostMs} ms total compute cost (workload ${totalExecutedWorkloadWallMs} ms + oracle ${totalOracleVerificationWallMs} ms + M202 store I/O ${totalDurableStoreIoWallMs} ms + control ${totalControlSelectionOverheadMs} ms + coord ${totalRecursiveCoordinationOverheadMs} ms).`
        : `CPU_LIVE 8-axis recursive control completed ${passes.length} pass(es) (termination: ${terminationReason}); gross ${aggregateGrossSelectionRatio}x, full-cost net ${aggregateNetSelectionRatio}x across ${totalComputeCostMs} ms total compute cost (workload ${totalExecutedWorkloadWallMs} ms + oracle ${totalOracleVerificationWallMs} ms + M202 store I/O ${totalDurableStoreIoWallMs} ms + control ${totalControlSelectionOverheadMs} ms + coord ${totalRecursiveCoordinationOverheadMs} ms), bit-exact parity ${allParityVerified}.`;

    const durableLearning: DurableLearningProvenanceRecord = {
      durableStoreContract: DURABLE_FEEDBACK_DECISIONS_CONTRACT,
      backendKind: this.durableStore.backendKind,
      instanceId: cfg.instanceId,
      tenantId: cfg.tenantId,
      priorEpoch,
      persistedEpoch: persisted.epoch,
      requestSequence,
      priorsApplied,
      loadedFeedbackHeadDigest: hydrated.feedbackHeadDigest,
      loadedDecisionHeadDigest: hydrated.decisionHeadDigest,
      persistedFeedbackDigest: persisted.feedbackDigest,
      persistedDecisionDigest: persisted.decisionDigest,
      informedByPriorInstances: priorInstances,
      durableStoreReloadWallMs,
      durableStorePersistWallMs,
      durableStoreIoWallMs: totalDurableStoreIoWallMs,
      isolationPolicy: "STRICT_TENANT_KEYED_M202_DURABLE_LEDGER",
      updatedFamilyIds: Array.from(updatedFamilySet),
    };

    const summary: RecursiveControl8AxisSummary = {
      totalPassesExecuted: passes.length,
      maxDepthConfigured: cfg.maxRecursionDepth,
      maxDepthReached: finalPass.depth,
      terminationReason,
      optimizedPasses,
      fallbackPasses,
      allParityVerified,
      finalEightAxisVector: finalPass.eightAxisVector,
      totalVerifiedUsefulOutcomes,
      totalBaselineComputeMs,
      totalExecutedWorkloadWallMs,
      totalOracleVerificationWallMs,
      totalDurableStoreIoWallMs,
      totalControlSelectionOverheadMs,
      totalRecursiveCoordinationOverheadMs,
      totalComputeCostMs,
      aggregateBaselineOutcomesPerSec,
      aggregateGrossSelectedOutcomesPerSec,
      aggregateNetSelectedOutcomesPerTotalComputeSecond,
      aggregateGrossSelectionRatio,
      aggregateNetSelectionRatio,
      aggregateAmortizationRatio,
      cumulativeRealizedNetRegret,
      averageOverheadShareOfTotalCost,
      honestVerdict,
    };

    let virtualSiliconAnnex: RecursiveControlVirtualSiliconAnnex | null = null;
    if (cfg.includeVirtualSiliconAnnex) {
      const report = this.multiscaleWorkbench.evaluatePortfolio(cfg.tenantId);
      const multiscaleAnnex = this.multiscaleWorkbench.toProofAcceptanceAnnex(report, {
        cpuLiveProofSha256: prevPassDigest,
        cpuLiveProofSubstrate: "CPU_LIVE",
        cpuLiveProofVerified: allParityVerified,
      });
      virtualSiliconAnnex = {
        attached: true,
        hierarchyOrder: MULTISCALE_HIERARCHY_ORDER,
        substrateStatus: "SIMULATION_ONLY",
        evidenceOnly: true,
        allowedStages: VIRTUAL_SILICON_ALLOWED_STAGES,
        gatesCpuLiveControlExecution: false,
        multiscaleAnnex,
        note: "Strictly SIMULATION_ONLY Multiscale Virtual Silicon CELL -> CLUSTER -> GLOBAL evidence for Proof/Acceptance only; never gates live CPU_LIVE execution or claims physical silicon speedup.",
      };
    }

    const certificateId = `m205-rc8-${digestOf({ tenantId: cfg.tenantId, requestSequence, issuedAtIso, prevPassDigest }).slice(0, 16)}`;

    const payload: RecursiveControl8AxisCertificatePayload = {
      contract: RECURSIVE_CONTROL_8AXIS_CONTRACT,
      schema: RECURSIVE_CONTROL_8AXIS_SCHEMA,
      certificateId,
      issuedAtIso,
      tenantId: cfg.tenantId,
      vertical: cfg.vertical,
      workspaceARole: WORKSPACE_A_8AXIS_ROLE,
      axisCount: EIGHT_AXIS_COUNT,
      axisNames: EIGHT_AXIS_NAMES,
      coreValueMetric: CORE_VALUE_METRIC,
      executionSubstrate: "CPU_LIVE",
      scpHardwareStatus: "STUB_ONLY",
      hierarchyOrder: MULTISCALE_HIERARCHY_ORDER,
      config: {
        workloadFamilies: cfg.workloadFamilies,
        maxRecursionDepth: cfg.maxRecursionDepth,
        repeatsPerPass: cfg.repeatsPerPass,
        seedBase: cfg.seedBase,
        minConfidenceThreshold: cfg.minConfidenceThreshold,
        minAmortizationThreshold: cfg.minAmortizationThreshold,
        minRegretVelocityScore: cfg.minRegretVelocityScore,
        convergenceThreshold: cfg.convergenceThreshold,
        includeVirtualSiliconAnnex: cfg.includeVirtualSiliconAnnex,
      },
      durableLearning,
      passes,
      passChainHeadDigest: prevPassDigest,
      summary,
      virtualSiliconAnnex,
      workbenchNetworkScope: WORKBENCH_NETWORK_SCOPE_MANIFEST,
      acquisitionGate: PREDICTIVE_CONTROL_ACQUISITION_GATE,
      honestBoundaries: HONEST_BOUNDARIES,
      boundaryStrip: BOUNDARY_STRIP,
      scopeLimits: RECURSIVE_CONTROL_8AXIS_SCOPE_LIMITS,
    };

    const payloadSha256 = digestOf(payload);
    const signatureHmacSha256 = hmacSha256Hex(cfg.signingSecret, payloadSha256);

    const certificate: RecursiveControl8AxisCertificate = deepFreeze({
      ...payload,
      payloadSha256,
      signatureHmacSha256,
    });

    const markdown = this.renderMarkdown(certificate);
    return { certificate, markdown };
  }

  verifyCertificate(
    certificate: RecursiveControl8AxisCertificate,
    signingSecret: string
  ): RecursiveControl8AxisVerificationResult {
    const reasons: string[] = [];
    const { payloadSha256, signatureHmacSha256, ...payload } = certificate;
    const expectedPayloadSha256 = digestOf(payload);
    const payloadSha256Valid = timingSafeHexEqual(payloadSha256, expectedPayloadSha256);
    if (!payloadSha256Valid) {
      reasons.push("payloadSha256 mismatch (certificate payload tampered).");
    }

    const expectedSig = hmacSha256Hex(signingSecret, expectedPayloadSha256);
    const signatureValid =
      payloadSha256Valid && timingSafeHexEqual(signatureHmacSha256, expectedSig);
    if (!signatureValid) {
      reasons.push("HMAC-SHA256 signature verification failed.");
    }

    let passChainValid = certificate.passes.length > 0;
    let expectedPrev = "GENESIS";
    for (const pass of certificate.passes) {
      if (pass.prevPassDigest !== expectedPrev) {
        passChainValid = false;
        reasons.push(`Pass ${pass.passIndex} prevPassDigest mismatch.`);
      }
      const { passDigest, ...rest } = pass;
      const recomputed = digestOf(buildPassSealFields(rest));
      if (!timingSafeHexEqual(passDigest, recomputed)) {
        passChainValid = false;
        reasons.push(`Pass ${pass.passIndex} passDigest mismatch.`);
      }
      expectedPrev = passDigest;
    }
    if (certificate.passChainHeadDigest !== expectedPrev) {
      passChainValid = false;
      reasons.push("passChainHeadDigest does not match final pass digest.");
    }

    const axisCountValid =
      certificate.axisCount === EIGHT_AXIS_COUNT &&
      certificate.axisNames.length === EIGHT_AXIS_COUNT &&
      certificate.passes.every(
        (p) =>
          p.eightAxisVector.axisCount === EIGHT_AXIS_COUNT &&
          p.eightAxisVector.axisValues.length === EIGHT_AXIS_COUNT
      );
    if (!axisCountValid) {
      reasons.push("8-axis vector count invariant violated.");
    }

    const hierarchyValid =
      certificate.hierarchyOrder.length === 3 &&
      certificate.hierarchyOrder[0] === "CELL" &&
      certificate.hierarchyOrder[1] === "CLUSTER" &&
      certificate.hierarchyOrder[2] === "GLOBAL" &&
      (certificate.virtualSiliconAnnex === null ||
        (certificate.virtualSiliconAnnex.substrateStatus === "SIMULATION_ONLY" &&
          certificate.virtualSiliconAnnex.evidenceOnly === true &&
          certificate.virtualSiliconAnnex.hierarchyOrder.join(">") === "CELL>CLUSTER>GLOBAL"));
    if (!hierarchyValid) {
      reasons.push("Multiscale Virtual Silicon CELL -> CLUSTER -> GLOBAL hierarchy invariant violated.");
    }

    let costAccountingValid = true;
    for (const pass of certificate.passes) {
      const m = pass.netCostedMetrics;
      const sum = round3(
        m.executedWorkloadWallMs +
          m.oracleVerificationWallMs +
          m.durableStoreIoWallMs +
          m.controlSelectionOverheadMs +
          m.recursiveCoordinationOverheadMs
      );
      if (Math.abs(sum - m.totalComputeCostMs) > 0.002) {
        costAccountingValid = false;
        reasons.push(`Pass ${pass.passIndex} totalComputeCostMs mismatch: ${m.totalComputeCostMs} vs ${sum}.`);
      }
      const workloadSum = round3(m.baselineWorkloadWallMs + m.candidateWorkloadWallMs);
      if (Math.abs(workloadSum - m.executedWorkloadWallMs) > 0.002) {
        costAccountingValid = false;
        reasons.push(`Pass ${pass.passIndex} executedWorkloadWallMs omits baseline or candidate time.`);
      }
    }
    const s = certificate.summary;
    const summarySum = round3(
      s.totalExecutedWorkloadWallMs +
        s.totalOracleVerificationWallMs +
        s.totalDurableStoreIoWallMs +
        s.totalControlSelectionOverheadMs +
        s.totalRecursiveCoordinationOverheadMs
    );
    if (Math.abs(summarySum - s.totalComputeCostMs) > 0.002) {
      costAccountingValid = false;
      reasons.push(`Summary totalComputeCostMs mismatch: ${s.totalComputeCostMs} vs ${summarySum}.`);
    }

    return {
      valid:
        payloadSha256Valid &&
        signatureValid &&
        passChainValid &&
        axisCountValid &&
        hierarchyValid &&
        costAccountingValid,
      payloadSha256Valid,
      signatureValid,
      passChainValid,
      axisCountValid,
      hierarchyValid,
      costAccountingValid,
      reasons,
    };
  }

  renderMarkdown(cert: RecursiveControl8AxisCertificate): string {
    const lines: string[] = [
      `# Workspace A 8-Axis Recursive Control Certificate (${cert.certificateId})`,
      "",
      `- **Contract:** \`${cert.contract}\``,
      `- **Workspace A Role:** \`${cert.workspaceARole}\` (${cert.axisCount} axes)`,
      `- **Vertical:** \`${cert.vertical}\``,
      `- **Execution Substrate:** \`${cert.executionSubstrate}\` (4D-SCP hardware: \`${cert.scpHardwareStatus}\`)`,
      `- **Multiscale Hierarchy (SIMULATION_ONLY advisory):** \`${cert.hierarchyOrder.join(" -> ")}\``,
      `- **M202 Durable Learning:** backend=\`${cert.durableLearning.backendKind}\`, instance=\`${cert.durableLearning.instanceId}\`, epoch=${cert.durableLearning.priorEpoch}->${cert.durableLearning.persistedEpoch}, priorsApplied=${cert.durableLearning.priorsApplied}`,
      `- **Termination:** \`${cert.summary.terminationReason}\` (depth ${cert.summary.maxDepthReached}/${cert.summary.maxDepthConfigured}, passes=${cert.summary.totalPassesExecuted})`,
      `- **Full-Cost Net-Costed Summary:** totalComputeCostMs=${cert.summary.totalComputeCostMs} (workload=${cert.summary.totalExecutedWorkloadWallMs}, oracle=${cert.summary.totalOracleVerificationWallMs}, M202 I/O=${cert.summary.totalDurableStoreIoWallMs}, control=${cert.summary.totalControlSelectionOverheadMs}, coord=${cert.summary.totalRecursiveCoordinationOverheadMs}), net=${cert.summary.aggregateNetSelectedOutcomesPerTotalComputeSecond} out/s (${cert.summary.aggregateNetSelectionRatio}x)`,
      `- **Honest Verdict:** ${cert.summary.honestVerdict}`,
      `- **Payload SHA-256:** \`${cert.payloadSha256}\``,
      "",
      `> ${cert.boundaryStrip}`,
    ];
    return lines.join("\n");
  }
}
