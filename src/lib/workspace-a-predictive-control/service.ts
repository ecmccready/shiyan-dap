/**
 * M203 - WorkspaceAPredictiveControlService
 * (aethel.workspace-a-predictive-control/1).
 *
 * Operationalizes Workspace A as the Predictive Control Engine bridging:
 *   1. Software 4D-SCP 4-axis regime forecasting (4D-SCP hardware remains STUB_ONLY),
 *   2. M194 deterministic multiscale coordination overhead profiles
 *      (CELL -> CLUSTER -> GLOBAL, strictly SIMULATION_ONLY advisory evidence),
 *   3. Tenant-scoped, hash-chained cross-request predictor learning across separate
 *      API requests (strict tenant isolation), and
 *   4. Real host CPU_LIVE execution via M180 + independent M172 bit-exact oracle
 *      parity, benchmarked as a net-costed selection process that explicitly accounts
 *      for predictor selection and coordination overhead in totalComputeCostMs, with
 *      deterministic fail-closed fallback to verified baseline CPU_LIVE execution.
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
import type {
  MultiscaleFamilyProfile,
  ScaleEvaluationRecord,
  ScaleTier,
} from "../multiscale-virtual-chip/contract";
import { DurableFeedbackDecisionError } from "../durable-feedback-decisions/contract";
import { MultiscaleVirtualChipWorkbench } from "../multiscale-virtual-chip/evaluator";
import {
  M202DurablePredictiveControlPriorStore,
  type M202DurablePriorStoreOptions,
} from "./m202-prior-store";
import {
  CONTROL_VALID_FAMILIES,
  CONTROL_WORKLOAD_CATALOG,
  CORE_VALUE_METRIC,
  DEFAULT_CONTROL_CYCLES,
  DEFAULT_MAX_REGRET_BUDGET,
  DEFAULT_MIN_CONFIDENCE_THRESHOLD,
  DEFAULT_REPEATS_PER_CYCLE,
  FRONT_DOOR_VERTICAL,
  HONEST_BOUNDARIES,
  MAX_CONTROL_CYCLES,
  MAX_REPEATS_PER_CYCLE,
  MIN_CONTROL_CYCLES,
  MIN_REPEATS_PER_CYCLE,
  PREDICTIVE_CONTROL_ACQUISITION_GATE,
  PREDICTIVE_CONTROL_CONTRACT,
  PREDICTIVE_CONTROL_SCHEMA,
  PREDICTIVE_CONTROL_SCOPE_LIMITS,
  VIRTUAL_SILICON_ALLOWED_STAGES,
  WORKBENCH_NETWORK_SCOPE_MANIFEST,
  WORKSPACE_A_ROLE,
  clamp01,
  deepFreeze,
  digestOf,
  hmacSha256Hex,
  outcomesPerComputeSecond,
  round3,
  round6,
  timingSafeHexEqual,
  type ControlCertificateVerificationResult,
  type ControlExecutionMode,
  type ControlFallbackReason,
  type CpuLiveStrategySample,
  type CrossRequestLearningRecord,
  type CycleNetCostedMetrics,
  type FamilyLearningDelta,
  type MultiscaleCoordinationOverhead,
  type NetCostedBenchmarkSummary,
  type PreCycleControlDecision,
  type PredictiveControlCertificate,
  type PredictiveControlCertificatePayload,
  type PredictiveControlCycleRecord,
  type PredictiveControlPriorStore,
  type PredictiveControlRunInput,
  type PredictiveControlSummary,
  type PredictiveControlVirtualSiliconAnnex,
  type Scp4dRegimeVector,
  type TenantPredictorPriorState,
  type ValidatedPredictiveControlInput,
} from "./contract";

export type PredictiveControlErrorCode =
  | "INVALID_REQUEST"
  | "VERTICAL_SEPARATION_VIOLATION"
  | "SIGNING_NOT_CONFIGURED"
  | "LEDGER_TAMPER_DETECTED"
  | "OPTIMISTIC_EPOCH_CONFLICT"
  | "PERSISTENCE_UNAVAILABLE";

export class PredictiveControlError extends Error {
  readonly code: PredictiveControlErrorCode;
  readonly httpStatus: number;
  readonly detail: Readonly<Record<string, string | number | boolean | null>>;

  constructor(
    code: PredictiveControlErrorCode,
    message: string,
    httpStatus: number,
    detail: Readonly<Record<string, string | number | boolean | null>> = {}
  ) {
    super(message);
    this.name = "PredictiveControlError";
    this.code = code;
    this.httpStatus = httpStatus;
    this.detail = detail;
  }
}

export interface PredictiveControlRunResult {
  readonly certificate: PredictiveControlCertificate;
  readonly markdown: string;
}

const TENANT_ID_RE = /^[a-zA-Z0-9][a-zA-Z0-9._-]{1,63}$/;
const DEFAULT_FAMILIES: readonly CpuFamilyId[] = Object.freeze([
  "int-matmul",
  "int-sort",
  "modp-convolution",
]);

let jitWarmed = false;

function ensureJitWarmed(): void {
  if (!jitWarmed) {
    warmJit(CONTROL_VALID_FAMILIES);
    jitWarmed = true;
  }
}

function isCpuFamilyId(value: unknown): value is CpuFamilyId {
  return typeof value === "string" && (CONTROL_VALID_FAMILIES as readonly string[]).includes(value);
}

function defaultSizeForFamily(familyId: CpuFamilyId): number {
  const entry = CONTROL_WORKLOAD_CATALOG.find((c) => c.familyId === familyId);
  return entry ? entry.defaultSize : 28;
}

function findScale(profile: MultiscaleFamilyProfile, tier: ScaleTier): ScaleEvaluationRecord {
  const match = profile.scales.find((s) => s.scaleTier === tier);
  if (!match) {
    throw new PredictiveControlError(
      "INVALID_REQUEST",
      "M194 multiscale profile missing required scale tier: " + tier,
      500
    );
  }
  return match;
}

// ---------------------------------------------------------------------------
// Default tenant-scoped cross-request predictor prior store
// ---------------------------------------------------------------------------

export class InMemoryPredictiveControlPriorStore implements PredictiveControlPriorStore {
  private readonly byTenant = new Map<string, TenantPredictorPriorState>();

  get(tenantId: string): TenantPredictorPriorState | null {
    const existing = this.byTenant.get(tenantId);
    if (!existing) return null;
    return deepFreeze(JSON.parse(JSON.stringify(existing)) as TenantPredictorPriorState);
  }

  set(tenantId: string, state: TenantPredictorPriorState): void {
    const copy = deepFreeze(JSON.parse(JSON.stringify(state)) as TenantPredictorPriorState);
    this.byTenant.set(tenantId, copy);
  }

  clear(tenantId?: string): void {
    if (tenantId === undefined) {
      this.byTenant.clear();
    } else {
      this.byTenant.delete(tenantId);
    }
  }
}


function buildMultiscaleCoordinationOverhead(
  profile: MultiscaleFamilyProfile
): MultiscaleCoordinationOverhead {
  const cell = findScale(profile, "CELL");
  const cluster = findScale(profile, "CLUSTER");
  const global = findScale(profile, "GLOBAL");

  const cellOverheadRatio = clamp01(
    cell.modeledInterconnectOverheadRatio + cell.modeledCostBreakdown.modeledSynchronizationShare
  );
  const clusterOverheadRatio = clamp01(
    cluster.modeledInterconnectOverheadRatio +
      cluster.modeledCostBreakdown.modeledSynchronizationShare
  );
  const globalOverheadRatio = clamp01(
    global.modeledInterconnectOverheadRatio +
      global.modeledCostBreakdown.modeledSynchronizationShare
  );
  const globalExceedsClusterOverhead = globalOverheadRatio > clusterOverheadRatio;

  const advisoryNote = globalExceedsClusterOverhead
    ? "SIMULATION_ONLY M194 profile: GLOBAL coordination overhead (" +
      String(globalOverheadRatio) +
      ") exceeds CLUSTER overhead (" +
      String(clusterOverheadRatio) +
      ") at default workload sizes; used solely for advisory scale-tier classification and Proof/Acceptance evidence, never claiming physical silicon speedup."
    : "SIMULATION_ONLY M194 profile: advisory scale-tier classification and Proof/Acceptance evidence only, never claiming physical silicon speedup.";

  return {
    modelLabel: "SIMULATION_ONLY_MODEL",
    substrate: "SIMULATION_ONLY",
    evidenceOnly: true,
    cellOverheadRatio,
    clusterOverheadRatio,
    globalOverheadRatio,
    clusterOverCellModeledFactor: round6(profile.differentiation.clusterOverCellModeledFactor),
    globalOverClusterModeledFactor: round6(profile.differentiation.globalOverClusterModeledFactor),
    globalExceedsClusterOverhead,
    bottleneckByTier: {
      CELL: profile.differentiation.bottleneckByTier.CELL,
      CLUSTER: profile.differentiation.bottleneckByTier.CLUSTER,
      GLOBAL: profile.differentiation.bottleneckByTier.GLOBAL,
    },
    advisoryNote,
  };
}

function computeSparsityDensityScore(profile: MultiscaleFamilyProfile): number {
  const ai = profile.workloadStructure.arithmeticIntensityOpsPerByte;
  const classBase =
    profile.workloadStructure.structureClass === "COMPUTE_DENSE"
      ? 0.62
      : profile.workloadStructure.structureClass === "MODULAR_POLYNOMIAL"
        ? 0.56
        : 0.44;
  const normalizedAi = Math.min(1, Math.log2(Math.max(1, ai) + 1) / 8);
  return clamp01(classBase + normalizedAi * 0.34);
}

function computeSpatialLocalityScore(profile: MultiscaleFamilyProfile): number {
  const cell = findScale(profile, "CELL");
  const locality = cell.modeledMemoryLocalityRatio;
  const independence = 1 - profile.workloadStructure.crossPartitionDependency;
  return clamp01(locality * 0.6 + independence * 0.4);
}

function computeTemporalStabilityScore(
  priorRatios: readonly number[],
  priorParityBreached: boolean
): number {
  if (priorParityBreached) return 0.15;
  if (priorRatios.length === 0) return 0.78;
  if (priorRatios.length === 1) {
    const r = priorRatios[0];
    return clamp01(r >= 1.0 ? 0.84 : 0.55);
  }
  const mean = priorRatios.reduce((a, b) => a + b, 0) / priorRatios.length;
  const variance =
    priorRatios.reduce((acc, v) => acc + (v - mean) * (v - mean), 0) / priorRatios.length;
  const stdDev = Math.sqrt(variance);
  const coeffVar = mean > 0 ? stdDev / mean : 1;
  return clamp01(0.92 - Math.min(0.65, coeffVar * 0.8));
}

function chooseAdvisoryScaleTier(overhead: MultiscaleCoordinationOverhead): ScaleTier {
  if (
    !overhead.globalExceedsClusterOverhead &&
    overhead.globalOverClusterModeledFactor > 1.25 &&
    overhead.globalOverheadRatio <= 0.35
  ) {
    return "GLOBAL";
  }
  if (overhead.clusterOverCellModeledFactor > 1.15 && overhead.clusterOverheadRatio <= 0.55) {
    return "CLUSTER";
  }
  return "CELL";
}

function computeForecastConfidence(
  vector: Scp4dRegimeVector,
  cumulativeRegret: number,
  maxRegretBudget: number,
  priorParityBreached: boolean,
  priorBias: number
): number {
  if (priorParityBreached) return 0;
  const overheadPenalty =
    vector.multiscaleCoordinationOverhead.clusterOverheadRatio * 0.25 +
    (vector.multiscaleCoordinationOverhead.globalExceedsClusterOverhead ? 0.04 : 0);
  const regretPenalty =
    maxRegretBudget > 0 ? Math.min(0.35, (cumulativeRegret / maxRegretBudget) * 0.2) : 0;
  const raw =
    vector.sparsityDensityScore * 0.3 +
    vector.temporalStabilityScore * 0.4 +
    vector.spatialLocalityScore * 0.3 -
    overheadPenalty * 0.3 -
    regretPenalty +
    priorBias;
  return clamp01(raw);
}

interface MeasuredCpuLiveStrategyResult {
  readonly sample: CpuLiveStrategySample;
  readonly inputSha256: string;
  readonly workloadWallMs: number;
  readonly executionWallMs: number;
  readonly oracleVerifyWallMs: number;
}

function measureCpuLiveStrategy(
  familyId: CpuFamilyId,
  size: number,
  seed: number,
  strategyId: string,
  repeats: number,
  tag: string
): MeasuredCpuLiveStrategyResult {
  ensureJitWarmed();
  const wStart = performance.now();
  const workload = makeWorkload(familyId, size, seed, tag);
  const workloadWallMs = round6(Math.max(0.000001, performance.now() - wStart));

  const exec = executeMeasured(workload, strategyId, repeats);
  const executionWallMs = round6(Math.max(0.000001, exec.totalWallMs));

  const vStart = performance.now();
  const ver = verifyIndependently(workload, exec.output);
  const oracleVerifyWallMs = round6(Math.max(0.000001, performance.now() - vStart));

  const verifiedOutcomes = ver.verified ? repeats : 0;
  const totalComputeCostCpuMs = round3(exec.totalCpuMs);
  const outcomesPerSec = outcomesPerComputeSecond(verifiedOutcomes, executionWallMs);
  return {
    inputSha256: workload.inputSha256,
    workloadWallMs,
    executionWallMs,
    oracleVerifyWallMs,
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

function buildCycleSealFields(record: Omit<PredictiveControlCycleRecord, "controlDigest">) {
  return {
    cycleIndex: record.cycleIndex,
    seed: record.seed,
    workloadFamily: record.workloadFamily,
    workloadSize: record.workloadSize,
    inputSha256: record.inputSha256,
    regimeVector: record.regimeVector,
    decision: record.decision,
    baselineSample: record.baselineSample,
    candidateSample: record.candidateSample,
    executedSample: record.executedSample,
    netCosted: record.netCosted,
    hindsightBestStrategyId: record.hindsightBestStrategyId,
    hindsightBestOutcomesPerSec: record.hindsightBestOutcomesPerSec,
    realizedRegret: record.realizedRegret,
    cumulativeRealizedRegret: record.cumulativeRealizedRegret,
    observedEfficiencyRatioVsBaseline: record.observedEfficiencyRatioVsBaseline,
    prevControlDigest: record.prevControlDigest,
  };
}

function codeSpan(text: string): string {
  return "`" + text + "`";
}

export function renderPredictiveControlMarkdown(cert: PredictiveControlCertificate): string {
  const nb = cert.summary.netCostedBenchmark;
  const crl = cert.crossRequestLearning;
  const lines: string[] = [
    "# Shiyan DAP — Workspace A Predictive Control Certificate (" + cert.contract + ")",
    "",
    "- **Workspace A Role:** " + codeSpan(cert.workspaceARole),
    "- **Certificate ID:** " + codeSpan(cert.certificateId),
    "- **Tenant:** " + codeSpan(cert.tenantId) + " · **Vertical:** " + codeSpan(cert.vertical),
    "- **Issued At:** " + codeSpan(cert.issuedAtIso),
    "- **Core Value Metric:** " + cert.summary.coreValueMetric,
    "- **Payload SHA-256:** " + codeSpan(cert.payloadSha256),
    "- **Signature (HMAC-SHA256):** " + codeSpan(cert.signatureHmacSha256),
    "- **Final Control Digest:** " + codeSpan(cert.summary.finalControlDigest),
    "",
    "## Cross-Request Predictor Learning (Tenant-Scoped)",
    "",
    "- **Request Sequence:** " +
      String(crl.requestSequence) +
      " (priorRequestCount: " +
      String(crl.priorRequestCount) +
      ", priorsApplied: " +
      codeSpan(String(crl.priorsApplied)) +
      ")",
    "- **Loaded Prior State Digest:** " + codeSpan(crl.loadedPriorStateDigest),
    "- **Updated Prior State Digest:** " + codeSpan(crl.updatedPriorStateDigest),
    "- **Durable Learning Store:** " +
      codeSpan(cert.durableLearningStore.backedBy) +
      " (" +
      codeSpan(cert.durableLearningStore.backendKind) +
      ", epoch " +
      String(cert.durableLearningStore.priorM202Epoch) +
      " -> " +
      String(cert.durableLearningStore.m202Epoch) +
      ", survivedColdRestart=" +
      codeSpan(String(cert.durableLearningStore.survivedColdRestart)) +
      ")",
    "- **M202 Feedback / Decision Digests:** " +
      codeSpan(cert.durableLearningStore.m202FeedbackDigest) +
      " / " +
      codeSpan(cert.durableLearningStore.m202DecisionDigest),
    "",
    "## Net-Costed Selection Process Benchmark (Real Host " + codeSpan("CPU_LIVE") + ")",
    "",
    "- **Total Cycles:** " +
      String(cert.summary.totalCycles) +
      " (" +
      String(cert.summary.optimizedModeCycles) +
      " optimized, " +
      String(cert.summary.safeFallbackCycles) +
      " fail-closed baseline fallback)",
    "- **Bit-Exact M172 Parity:** " +
      String(cert.summary.bitExactVerifiedCycles) +
      "/" +
      String(cert.summary.totalCycles) +
      " (" +
      codeSpan(String(cert.summary.allCyclesBitExact)) +
      ")",
    "- **Selected Execution Wall Time:** " + String(nb.totalSelectedExecutionWallMs) + " ms",
    "- **Hindsight Evaluation Wall Time:** " + String(nb.totalHindsightEvaluationWallMs) + " ms",
    "- **Oracle Verification Wall Time (M172):** " + String(nb.totalOracleVerificationWallMs) + " ms",
    "- **Durable Store I/O Wall Time (M202 reload + persist):** " +
      String(nb.totalDurableStoreIoWallMs) +
      " ms (reload=" +
      String(nb.totalDurableStoreReloadWallMs) +
      " ms, persist=" +
      String(nb.totalDurableStorePersistWallMs) +
      " ms)",
    "- **Predictor Selection Overhead:** " + String(nb.totalPredictorSelectionOverheadMs) + " ms",
    "- **Coordination Overhead:** " + String(nb.totalCoordinationOverheadMs) + " ms",
    "- **Total Compute Cost (Full 6-Component Host Wall Time):** " +
      String(nb.totalComputeCostMs) +
      " ms (non-selected overhead share: " +
      String(nb.overheadShareOfTotalCost) +
      ")",
    "- **Net Baseline:** " + String(nb.netBaselineOutcomesPerTotalComputeSecond) + " outcomes/s",
    "- **Net Selected (after overhead):** " +
      String(nb.netSelectedOutcomesPerTotalComputeSecond) +
      " outcomes/s (ratio: " +
      String(nb.netSelectionRatio) +
      "x, advantage: " +
      String(nb.netCostedAdvantage) +
      " outcomes/s)",
    "- **Cumulative / Mean Net Regret:** " +
      String(nb.cumulativeNetRegret) +
      " / " +
      String(nb.meanNetRegret),
    "- **Dominant Advisory Scale Tier (" + codeSpan("SIMULATION_ONLY") + "):** " +
      codeSpan(cert.summary.dominantRecommendedScaleTier),
    "",
    "## Cycle Control Ledger (4D-SCP Software Regime Vector x Multiscale Bridge)",
    "",
    "| Cycle | Family | Mode | Advisory Tier | Confidence | Exec ms | Overhead ms | Total ms | Net Baseline out/s | Net Selected out/s | Net Ratio | Net Regret | Bit-Exact |",
    "| ---: | --- | --- | --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | --- |",
  ];

  for (const c of cert.cycles) {
    const ov = round6(
      c.netCosted.hindsightEvaluationWallMs +
        c.netCosted.oracleVerificationWallMs +
        c.netCosted.durableStoreIoWallMs +
        c.netCosted.predictorSelectionOverheadMs +
        c.netCosted.coordinationOverheadMs
    );
    lines.push(
      "| " +
        String(c.cycleIndex) +
        " | " +
        codeSpan(c.workloadFamily) +
        " | " +
        codeSpan(c.decision.selectedExecutionMode) +
        " | " +
        codeSpan(c.decision.recommendedScaleTier) +
        " | " +
        String(c.decision.confidence) +
        " | " +
        String(c.netCosted.executionWallMs) +
        " | " +
        String(ov) +
        " | " +
        String(c.netCosted.totalComputeCostMs) +
        " | " +
        String(c.netCosted.netBaselineOutcomesPerTotalComputeSecond) +
        " | " +
        String(c.netCosted.netSelectedOutcomesPerTotalComputeSecond) +
        " | " +
        String(c.netCosted.netSelectionRatio) +
        "x | " +
        String(c.netCosted.netRegret) +
        " | " +
        codeSpan(String(c.executedSample.bitExact && c.executedSample.verified)) +
        " |"
    );
  }

  lines.push(
    "",
    "## Virtual Silicon Annex (" + codeSpan("SIMULATION_ONLY") + ", " + codeSpan("evidenceOnly: true") + ")",
    "",
    "- **Included:** " + codeSpan(String(cert.virtualSiliconAnnex.included)),
    "- **Allowed Stages:** " + codeSpan(cert.virtualSiliconAnnex.attachedOnlyIn.join(", ")),
    "- **Gates CPU_LIVE Control Execution:** " + codeSpan("false"),
    "- **Annex SHA-256:** " +
      codeSpan(
        cert.virtualSiliconAnnex.annex
          ? cert.virtualSiliconAnnex.annex.annexSha256
          : "NONE_CPU_ONLY_MODE"
      ),
    "",
    "## Honest Boundaries",
    "",
    cert.honestBoundaries.boundaryStrip,
    ""
  );

  return lines.join("\n");
}

export class WorkspaceAPredictiveControlService {
  private readonly virtualChipWorkbench = new MultiscaleVirtualChipWorkbench();
  readonly durablePriorStore: M202DurablePredictiveControlPriorStore;

  constructor(
    durablePriorStoreOrOptions?: M202DurablePredictiveControlPriorStore | M202DurablePriorStoreOptions
  ) {
    if (durablePriorStoreOrOptions instanceof M202DurablePredictiveControlPriorStore) {
      this.durablePriorStore = durablePriorStoreOrOptions;
    } else {
      this.durablePriorStore = new M202DurablePredictiveControlPriorStore(
        durablePriorStoreOrOptions
      );
    }
  }

  async getTenantPriorState(tenantId: string): Promise<TenantPredictorPriorState | null> {
    const loaded = await this.durablePriorStore.loadTenantPriors(tenantId);
    return loaded.priorState.requestSequence > 0 ? loaded.priorState : null;
  }

  validateInput(input: PredictiveControlRunInput): ValidatedPredictiveControlInput {
    const signingSecret = typeof input.signingSecret === "string" ? input.signingSecret.trim() : "";
    if (signingSecret.length < 16) {
      throw new PredictiveControlError(
        "SIGNING_NOT_CONFIGURED",
        "A signing secret (>= 16 chars) is required to seal Workspace A predictive control certificates.",
        503
      );
    }

    const tenantId = typeof input.tenantId === "string" ? input.tenantId.trim() : "";
    if (!TENANT_ID_RE.test(tenantId)) {
      throw new PredictiveControlError(
        "INVALID_REQUEST",
        "tenantId must match /^[a-zA-Z0-9][a-zA-Z0-9._-]{1,63}$/.",
        400
      );
    }

    if (input.vertical !== undefined && input.vertical !== FRONT_DOOR_VERTICAL) {
      throw new PredictiveControlError(
        "VERTICAL_SEPARATION_VIOLATION",
        "Only COMPUTE_SILICON is admitted on the front-door Workspace A predictive control route; other verticals remain strictly separate.",
        400,
        {
          receivedVertical: typeof input.vertical === "string" ? input.vertical : null,
          requiredVertical: FRONT_DOOR_VERTICAL,
        }
      );
    }

    let workloadFamilies: CpuFamilyId[];
    if (input.workloadFamilies === undefined) {
      workloadFamilies = [...DEFAULT_FAMILIES];
    } else {
      if (!Array.isArray(input.workloadFamilies) || input.workloadFamilies.length === 0) {
        throw new PredictiveControlError(
          "INVALID_REQUEST",
          "workloadFamilies must be a non-empty array of verified CPU_LIVE families.",
          400
        );
      }
      const deduped: CpuFamilyId[] = [];
      for (const f of input.workloadFamilies) {
        if (!isCpuFamilyId(f)) {
          throw new PredictiveControlError(
            "INVALID_REQUEST",
            "Unknown workloadFamily: expected one of " + CONTROL_VALID_FAMILIES.join(", ") + ".",
            400
          );
        }
        if (!deduped.includes(f)) deduped.push(f);
      }
      workloadFamilies = deduped;
    }

    const cycles = input.cycles ?? DEFAULT_CONTROL_CYCLES;
    if (!Number.isInteger(cycles) || cycles < MIN_CONTROL_CYCLES || cycles > MAX_CONTROL_CYCLES) {
      throw new PredictiveControlError(
        "INVALID_REQUEST",
        "cycles must be an integer in [" +
          String(MIN_CONTROL_CYCLES) +
          ", " +
          String(MAX_CONTROL_CYCLES) +
          "].",
        400
      );
    }

    const repeatsPerCycle = input.repeatsPerCycle ?? DEFAULT_REPEATS_PER_CYCLE;
    if (
      !Number.isInteger(repeatsPerCycle) ||
      repeatsPerCycle < MIN_REPEATS_PER_CYCLE ||
      repeatsPerCycle > MAX_REPEATS_PER_CYCLE
    ) {
      throw new PredictiveControlError(
        "INVALID_REQUEST",
        "repeatsPerCycle must be an integer in [" +
          String(MIN_REPEATS_PER_CYCLE) +
          ", " +
          String(MAX_REPEATS_PER_CYCLE) +
          "].",
        400
      );
    }

    const seedBase = input.seedBase ?? 203001;
    if (!Number.isInteger(seedBase) || seedBase < 1 || seedBase > 1_000_000_000) {
      throw new PredictiveControlError(
        "INVALID_REQUEST",
        "seedBase must be an integer in [1, 1000000000].",
        400
      );
    }

    const minConfidenceThreshold =
      input.minConfidenceThreshold ?? DEFAULT_MIN_CONFIDENCE_THRESHOLD;
    if (
      typeof minConfidenceThreshold !== "number" ||
      !Number.isFinite(minConfidenceThreshold) ||
      minConfidenceThreshold < 0 ||
      minConfidenceThreshold > 1
    ) {
      throw new PredictiveControlError(
        "INVALID_REQUEST",
        "minConfidenceThreshold must be a finite number in [0, 1].",
        400
      );
    }

    const maxRegretBudget = input.maxRegretBudget ?? DEFAULT_MAX_REGRET_BUDGET;
    if (
      typeof maxRegretBudget !== "number" ||
      !Number.isFinite(maxRegretBudget) ||
      maxRegretBudget < 0 ||
      maxRegretBudget > 5
    ) {
      throw new PredictiveControlError(
        "INVALID_REQUEST",
        "maxRegretBudget must be a finite number in [0, 5].",
        400
      );
    }

    const includeVirtualSiliconAnnex = input.includeVirtualSiliconAnnex ?? false;
    if (typeof includeVirtualSiliconAnnex !== "boolean") {
      throw new PredictiveControlError(
        "INVALID_REQUEST",
        "includeVirtualSiliconAnnex must be a boolean.",
        400
      );
    }

    return {
      tenantId,
      vertical: "COMPUTE_SILICON",
      workloadFamilies,
      cycles,
      repeatsPerCycle,
      seedBase,
      minConfidenceThreshold: round6(minConfidenceThreshold),
      maxRegretBudget: round6(maxRegretBudget),
      includeVirtualSiliconAnnex,
      signingSecret,
    };
  }

  async runPredictiveControl(
    input: PredictiveControlRunInput
  ): Promise<PredictiveControlRunResult> {
    const spec = this.validateInput(input);
    ensureJitWarmed();

    // Load tenant-scoped cross-request predictor priors from M202 DurableFeedbackDecisionStore
    const reloadStart = performance.now();
    let loadedM202;
    try {
      loadedM202 = await this.durablePriorStore.loadTenantPriors(spec.tenantId);
    } catch (err: unknown) {
      if (err instanceof DurableFeedbackDecisionError) {
        const mappedCode: PredictiveControlErrorCode =
          err.code === "LEDGER_TAMPER_DETECTED"
            ? "LEDGER_TAMPER_DETECTED"
            : err.code === "OPTIMISTIC_EPOCH_CONFLICT"
              ? "OPTIMISTIC_EPOCH_CONFLICT"
              : "PERSISTENCE_UNAVAILABLE";
        throw new PredictiveControlError(mappedCode, err.message, err.httpStatus, {
          m202Code: err.code,
        });
      }
      throw err;
    }
    const durableStoreReloadWallMs = round6(Math.max(0.000001, performance.now() - reloadStart));
    const loadedPrior = loadedM202.priorState;

    // Pre-compute deterministic M194 multiscale profiles per unique family (SIMULATION_ONLY advisory).
    const profileCache = new Map<CpuFamilyId, MultiscaleFamilyProfile>();
    for (const familyId of spec.workloadFamilies) {
      const profile = this.virtualChipWorkbench.evaluateFamily({
        tenantId: spec.tenantId,
        workloadFamily: familyId,
        includeCpuBaseline: true,
        size: defaultSizeForFamily(familyId),
      });
      profileCache.set(familyId, profile);
    }

    const cycleRecords: PredictiveControlCycleRecord[] = [];
    const priorRatios: number[] = [];
    let priorParityBreached = false;
    let cumulativeRealizedRegret = 0;
    let cumulativeNetRegret = 0;
    let prevControlDigest = "GENESIS";

    const tierCounts: Record<ScaleTier, number> = { CELL: 0, CLUSTER: 0, GLOBAL: 0 };

    for (let i = 0; i < spec.cycles; i += 1) {
      const cycleWallStart = performance.now();
      const cycleIndex = i + 1;
      const familyId = spec.workloadFamilies[i % spec.workloadFamilies.length];
      const size = defaultSizeForFamily(familyId);
      const seed = spec.seedBase + i * 37;

      // Measure coordination overhead (profile lookup + prior lookup)
      const coordStartA = performance.now();
      const profile = profileCache.get(familyId);
      if (!profile) {
        throw new PredictiveControlError(
          "INVALID_REQUEST",
          "Missing cached M194 multiscale profile for " + familyId,
          500
        );
      }
      const familyPrior = loadedPrior.familyPriors[familyId];
      const priorBias = familyPrior ? familyPrior.confidenceCalibrationBias : 0;
      const coordEndA = performance.now();

      // Measure predictor selection overhead (4D-SCP regime vector + confidence + mode selection)
      const selStart = performance.now();
      const overhead = buildMultiscaleCoordinationOverhead(profile);
      const regimeVector: Scp4dRegimeVector = {
        scpHardwareStatus: "STUB_ONLY",
        regimeSource: "SOFTWARE_PREDICTIVE_FORECAST_ONLY",
        workloadFamily: familyId,
        sparsityDensityScore: computeSparsityDensityScore(profile),
        temporalStabilityScore: computeTemporalStabilityScore(priorRatios, priorParityBreached),
        spatialLocalityScore: computeSpatialLocalityScore(profile),
        multiscaleCoordinationOverhead: overhead,
      };

      const baseId = baselineStrategyId(familyId);
      const candidates = candidateStrategyIds(familyId);
      const candId = candidates[0] ?? baseId;
      const recommendedScaleTier = chooseAdvisoryScaleTier(overhead);
      tierCounts[recommendedScaleTier] += 1;

      const confidence = computeForecastConfidence(
        regimeVector,
        cumulativeRealizedRegret,
        spec.maxRegretBudget,
        priorParityBreached,
        priorBias
      );

      let fallbackReason: ControlFallbackReason = "NONE";
      let selectedExecutionMode: ControlExecutionMode = "OPTIMIZED_CANDIDATE";
      let controlReason: string;

      if (priorParityBreached) {
        fallbackReason = "PRIOR_PARITY_BREACH";
        selectedExecutionMode = "BASELINE_SAFE_FALLBACK";
        controlReason =
          "Fail-closed fallback to verified baseline CPU_LIVE strategy because a prior cycle failed bit-exact M172 parity.";
      } else if (cumulativeRealizedRegret > spec.maxRegretBudget) {
        fallbackReason = "REGRET_BUDGET_EXCEEDED";
        selectedExecutionMode = "BASELINE_SAFE_FALLBACK";
        controlReason =
          "Fail-closed fallback to verified baseline CPU_LIVE strategy because cumulative realized regret (" +
          String(round6(cumulativeRealizedRegret)) +
          ") exceeded maxRegretBudget (" +
          String(spec.maxRegretBudget) +
          ").";
      } else if (confidence < spec.minConfidenceThreshold) {
        fallbackReason = "LOW_CONFIDENCE";
        selectedExecutionMode = "BASELINE_SAFE_FALLBACK";
        controlReason =
          "Fail-closed fallback to verified baseline CPU_LIVE strategy because 4D-SCP regime confidence (" +
          String(confidence) +
          ") is below minConfidenceThreshold (" +
          String(spec.minConfidenceThreshold) +
          ").";
      } else {
        controlReason =
          "Workspace A predictive control selected optimized CPU_LIVE candidate (" +
          candId +
          ") at confidence " +
          String(confidence) +
          (familyPrior
            ? " (cross-request prior bias " + String(priorBias) + " from " + String(familyPrior.observations) + " obs)"
            : " (cold-start prior)") +
          " with SIMULATION_ONLY advisory scale tier " +
          recommendedScaleTier +
          ".";
      }

      const selectedStrategyId =
        selectedExecutionMode === "OPTIMIZED_CANDIDATE" ? candId : baseId;

      const decision: PreCycleControlDecision = {
        selectedExecutionMode,
        selectedStrategyId,
        baselineStrategyId: baseId,
        candidateStrategyId: candId,
        recommendedScaleTier,
        scaleTierAdvisoryLabel: "SIMULATION_ONLY_ADVISORY",
        confidence,
        priorConfidenceBiasApplied: priorBias,
        minConfidenceThreshold: spec.minConfidenceThreshold,
        fallbackTriggered: fallbackReason !== "NONE",
        fallbackReason,
        controlReason,
      };
      const selEnd = performance.now();

      // Execute real host CPU_LIVE baseline & candidate with M172 bit-exact oracle verification
      const baseExec = measureCpuLiveStrategy(
        familyId,
        size,
        seed,
        baseId,
        spec.repeatsPerCycle,
        "m203-base-" + String(cycleIndex)
      );
      const candExec = measureCpuLiveStrategy(
        familyId,
        size,
        seed,
        candId,
        spec.repeatsPerCycle,
        "m203-cand-" + String(cycleIndex)
      );

      const coordStartB = performance.now();
      const executedSample =
        selectedExecutionMode === "OPTIMIZED_CANDIDATE" ? candExec.sample : baseExec.sample;

      if (!executedSample.verified || !executedSample.bitExact) {
        priorParityBreached = true;
      }

      const hindsightBestSample =
        candExec.sample.verified &&
        candExec.sample.outcomesPerSec >= baseExec.sample.outcomesPerSec
          ? candExec.sample
          : baseExec.sample;

      const realizedRegret =
        hindsightBestSample.outcomesPerSec > 0
          ? round6(
              Math.max(
                0,
                (hindsightBestSample.outcomesPerSec - executedSample.outcomesPerSec) /
                  hindsightBestSample.outcomesPerSec
              )
            )
          : 0;
      cumulativeRealizedRegret = round6(cumulativeRealizedRegret + realizedRegret);

      const observedEfficiencyRatioVsBaseline =
        baseExec.sample.outcomesPerSec > 0
          ? round6(executedSample.outcomesPerSec / baseExec.sample.outcomesPerSec)
          : 0;
      priorRatios.push(observedEfficiencyRatioVsBaseline);

      const coordEndB = performance.now();
      const actualCycleEndToEndWallMs = round6(
        Math.max(0.000001, coordEndB - cycleWallStart)
      );

      // Full 6-component wall-clock net-costed accounting (zero undercounting):
      // Every CPU operation executed on the host during this cycle is accounted for:
      // selected execution + hindsight alternate execution + M172 oracle verification +
      // M202 durable store reload share + predictor selection + coordination overhead.
      const baseFullExecWallMs = round6(baseExec.executionWallMs + baseExec.workloadWallMs);
      const candFullExecWallMs = round6(candExec.executionWallMs + candExec.workloadWallMs);
      const selectedExecutionWallMs =
        selectedExecutionMode === "OPTIMIZED_CANDIDATE"
          ? candFullExecWallMs
          : baseFullExecWallMs;
      const hindsightEvaluationWallMs =
        selectedExecutionMode === "OPTIMIZED_CANDIDATE"
          ? baseFullExecWallMs
          : candFullExecWallMs;
      const oracleVerificationWallMs = round6(
        baseExec.oracleVerifyWallMs + candExec.oracleVerifyWallMs
      );
      const durableStoreIoWallMs = round6(durableStoreReloadWallMs / spec.cycles);
      const predictorSelectionOverheadMs = round6(Math.max(0.000001, selEnd - selStart));
      const coordinationOverheadMs = round6(
        Math.max(0.000001, coordEndA - coordStartA + (coordEndB - coordStartB))
      );
      const totalComputeCostMs = round6(
        selectedExecutionWallMs +
          hindsightEvaluationWallMs +
          oracleVerificationWallMs +
          durableStoreIoWallMs +
          predictorSelectionOverheadMs +
          coordinationOverheadMs
      );
      const netSelectedOutcomesPerTotalComputeSecond = outcomesPerComputeSecond(
        executedSample.verifiedOutcomes,
        totalComputeCostMs
      );
      const netBaselineOutcomesPerTotalComputeSecond = outcomesPerComputeSecond(
        baseExec.sample.verifiedOutcomes,
        baseFullExecWallMs
      );
      const candidateTotalCostMs = round6(
        candFullExecWallMs +
          baseFullExecWallMs +
          oracleVerificationWallMs +
          durableStoreIoWallMs +
          predictorSelectionOverheadMs +
          coordinationOverheadMs
      );
      const netCandidateOutcomesPerTotalComputeSecond = outcomesPerComputeSecond(
        candExec.sample.verifiedOutcomes,
        candidateTotalCostMs
      );
      const netSelectionRatio =
        netBaselineOutcomesPerTotalComputeSecond > 0
          ? round6(
              netSelectedOutcomesPerTotalComputeSecond / netBaselineOutcomesPerTotalComputeSecond
            )
          : 0;
      const netCostedAdvantage = round6(
        netSelectedOutcomesPerTotalComputeSecond - netBaselineOutcomesPerTotalComputeSecond
      );
      const netHindsightBest = Math.max(
        netBaselineOutcomesPerTotalComputeSecond,
        netCandidateOutcomesPerTotalComputeSecond
      );
      const netRegret =
        netHindsightBest > 0
          ? round6(
              Math.max(
                0,
                (netHindsightBest - netSelectedOutcomesPerTotalComputeSecond) / netHindsightBest
              )
            )
          : 0;
      cumulativeNetRegret = round6(cumulativeNetRegret + netRegret);

      const netCosted: CycleNetCostedMetrics = {
        selectedExecutionWallMs,
        hindsightEvaluationWallMs,
        oracleVerificationWallMs,
        durableStoreIoWallMs,
        predictorSelectionOverheadMs,
        coordinationOverheadMs,
        executionWallMs: selectedExecutionWallMs,
        grossComputeCostMs: selectedExecutionWallMs,
        actualCycleEndToEndWallMs,
        totalComputeCostMs,
        netSelectedOutcomesPerTotalComputeSecond,
        netBaselineOutcomesPerTotalComputeSecond,
        netCandidateOutcomesPerTotalComputeSecond,
        netSelectionRatio,
        netCostedAdvantage,
        netRegret,
      };

      const unsignedCycle: Omit<PredictiveControlCycleRecord, "controlDigest"> = {
        cycleIndex,
        seed,
        workloadFamily: familyId,
        workloadSize: size,
        inputSha256: baseExec.inputSha256,
        regimeVector,
        decision,
        baselineSample: baseExec.sample,
        candidateSample: candExec.sample,
        executedSample,
        netCosted,
        hindsightBestStrategyId: hindsightBestSample.strategyId,
        hindsightBestOutcomesPerSec: hindsightBestSample.outcomesPerSec,
        realizedRegret,
        cumulativeRealizedRegret,
        observedEfficiencyRatioVsBaseline,
        prevControlDigest,
      };
      const controlDigest = digestOf(buildCycleSealFields(unsignedCycle));
      const sealedCycle: PredictiveControlCycleRecord = {
        ...unsignedCycle,
        controlDigest,
      };
      cycleRecords.push(sealedCycle);
      prevControlDigest = controlDigest;
    }

    // Aggregate execution & full 6-component net-costed benchmark summary
    let optimizedModeCycles = 0;
    let safeFallbackCycles = 0;
    let bitExactVerifiedCycles = 0;
    let totalVerifiedOutcomes = 0;
    let totalBaselineVerifiedOutcomes = 0;
    let totalBaselineComputeCostCpuMs = 0;
    let totalSelectedExecutionWallMs = 0;
    let totalHindsightEvaluationWallMs = 0;
    let totalOracleVerificationWallMs = 0;
    let totalPredictorSelectionOverheadMs = 0;
    let totalCoordinationOverheadMs = 0;
    let totalBaselineFullExecWallMs = 0;
    let maxRealizedRegret = 0;

    for (const c of cycleRecords) {
      if (c.decision.selectedExecutionMode === "OPTIMIZED_CANDIDATE") {
        optimizedModeCycles += 1;
      } else {
        safeFallbackCycles += 1;
      }
      if (c.executedSample.verified && c.executedSample.bitExact) {
        bitExactVerifiedCycles += 1;
      }
      totalVerifiedOutcomes += c.executedSample.verifiedOutcomes;
      totalBaselineVerifiedOutcomes += c.baselineSample.verifiedOutcomes;
      totalBaselineComputeCostCpuMs += c.baselineSample.totalComputeCostCpuMs;
      totalSelectedExecutionWallMs += c.netCosted.selectedExecutionWallMs;
      totalHindsightEvaluationWallMs += c.netCosted.hindsightEvaluationWallMs;
      totalOracleVerificationWallMs += c.netCosted.oracleVerificationWallMs;
      totalPredictorSelectionOverheadMs += c.netCosted.predictorSelectionOverheadMs;
      totalCoordinationOverheadMs += c.netCosted.coordinationOverheadMs;
      totalBaselineFullExecWallMs +=
        c.decision.selectedExecutionMode === "OPTIMIZED_CANDIDATE"
          ? c.netCosted.hindsightEvaluationWallMs
          : c.netCosted.selectedExecutionWallMs;
      if (c.realizedRegret > maxRealizedRegret) {
        maxRealizedRegret = c.realizedRegret;
      }
    }

    totalSelectedExecutionWallMs = round6(totalSelectedExecutionWallMs);
    totalHindsightEvaluationWallMs = round6(totalHindsightEvaluationWallMs);
    totalOracleVerificationWallMs = round6(totalOracleVerificationWallMs);
    totalPredictorSelectionOverheadMs = round6(totalPredictorSelectionOverheadMs);
    totalCoordinationOverheadMs = round6(totalCoordinationOverheadMs);
    totalBaselineFullExecWallMs = round6(totalBaselineFullExecWallMs);
    totalBaselineComputeCostCpuMs = round3(totalBaselineComputeCostCpuMs);
    const totalExecutedComputeCostCpuMs = round3(totalSelectedExecutionWallMs);

    const baselineAggregateOutcomesPerSec = outcomesPerComputeSecond(
      totalBaselineVerifiedOutcomes,
      totalBaselineFullExecWallMs
    );
    const executedAggregateOutcomesPerSec = outcomesPerComputeSecond(
      totalVerifiedOutcomes,
      totalSelectedExecutionWallMs
    );
    const aggregateEfficiencyRatioVsBaseline =
      baselineAggregateOutcomesPerSec > 0
        ? round6(executedAggregateOutcomesPerSec / baselineAggregateOutcomesPerSec)
        : 0;
    const meanRealizedRegret =
      cycleRecords.length > 0 ? round6(cumulativeRealizedRegret / cycleRecords.length) : 0;
    const allCyclesBitExact = bitExactVerifiedCycles === cycleRecords.length;
    const finalControlDigest = prevControlDigest;

    // Persist verified feedback & Workspace A decision into M202 DurableFeedbackDecisionStore
    // and measure actual persist wall-clock I/O so zero store overhead is omitted.
    const issuedAtIso = new Date().toISOString();
    const prePersistTotalCostMs = round6(
      totalSelectedExecutionWallMs +
        totalHindsightEvaluationWallMs +
        totalOracleVerificationWallMs +
        durableStoreReloadWallMs +
        totalPredictorSelectionOverheadMs +
        totalCoordinationOverheadMs
    );
    const prePersistNetSelected = outcomesPerComputeSecond(
      totalVerifiedOutcomes,
      prePersistTotalCostMs
    );
    const prePersistNetRatio =
      baselineAggregateOutcomesPerSec > 0
        ? round6(prePersistNetSelected / baselineAggregateOutcomesPerSec)
        : 0;

    const persistStart = performance.now();
    let persistedM202;
    try {
      persistedM202 = await this.durablePriorStore.persistControlRun({
        tenantId: spec.tenantId,
        hydrated: loadedM202.hydrated,
        cycleRecords,
        workloadFamilies: spec.workloadFamilies,
        finalControlDigest,
        allCyclesBitExact,
        totalVerifiedOutcomes,
        totalBaselineWallMs: totalBaselineFullExecWallMs,
        totalNetComputeCostMs: prePersistTotalCostMs,
        netBaselineOutcomesPerSec: baselineAggregateOutcomesPerSec,
        netSelectedOutcomesPerSec: prePersistNetSelected,
        netSelectionRatio: prePersistNetRatio,
        minConfidenceThreshold: spec.minConfidenceThreshold,
        optimizedModeCycles,
        safeFallbackCycles,
        recordedAt: issuedAtIso,
      });
    } catch (err: unknown) {
      if (err instanceof DurableFeedbackDecisionError) {
        const mappedCode: PredictiveControlErrorCode =
          err.code === "LEDGER_TAMPER_DETECTED"
            ? "LEDGER_TAMPER_DETECTED"
            : err.code === "OPTIMISTIC_EPOCH_CONFLICT"
              ? "OPTIMISTIC_EPOCH_CONFLICT"
              : "PERSISTENCE_UNAVAILABLE";
        throw new PredictiveControlError(mappedCode, err.message, err.httpStatus, {
          m202Code: err.code,
        });
      }
      throw err;
    }
    const durableStorePersistWallMs = round6(Math.max(0.000001, performance.now() - persistStart));
    const totalDurableStoreReloadWallMs = round6(durableStoreReloadWallMs);
    const totalDurableStorePersistWallMs = round6(durableStorePersistWallMs);
    const totalDurableStoreIoWallMs = round6(
      totalDurableStoreReloadWallMs + totalDurableStorePersistWallMs
    );

    const totalComputeCostMs = round6(
      totalSelectedExecutionWallMs +
        totalHindsightEvaluationWallMs +
        totalOracleVerificationWallMs +
        totalDurableStoreIoWallMs +
        totalPredictorSelectionOverheadMs +
        totalCoordinationOverheadMs
    );
    const netSelectedOutcomesPerTotalComputeSecond = outcomesPerComputeSecond(
      totalVerifiedOutcomes,
      totalComputeCostMs
    );
    const netBaselineOutcomesPerTotalComputeSecond = baselineAggregateOutcomesPerSec;
    const netSelectionRatio =
      netBaselineOutcomesPerTotalComputeSecond > 0
        ? round6(
            netSelectedOutcomesPerTotalComputeSecond / netBaselineOutcomesPerTotalComputeSecond
          )
        : 0;
    const netCostedAdvantage = round6(
      netSelectedOutcomesPerTotalComputeSecond - netBaselineOutcomesPerTotalComputeSecond
    );
    const meanNetRegret =
      cycleRecords.length > 0 ? round6(cumulativeNetRegret / cycleRecords.length) : 0;
    const overheadShareOfTotalCost =
      totalComputeCostMs > 0
        ? round6((totalComputeCostMs - totalSelectedExecutionWallMs) / totalComputeCostMs)
        : 0;

    const netCostedBenchmark: NetCostedBenchmarkSummary = {
      totalSelectedExecutionWallMs,
      totalHindsightEvaluationWallMs,
      totalOracleVerificationWallMs,
      totalDurableStoreReloadWallMs,
      totalDurableStorePersistWallMs,
      totalDurableStoreIoWallMs,
      totalPredictorSelectionOverheadMs,
      totalCoordinationOverheadMs,
      totalGrossExecutionWallMs: totalSelectedExecutionWallMs,
      totalComputeCostMs,
      overheadShareOfTotalCost,
      netSelectedOutcomesPerTotalComputeSecond,
      netBaselineOutcomesPerTotalComputeSecond,
      netSelectionRatio,
      netCostedAdvantage,
      cumulativeNetRegret: round6(cumulativeNetRegret),
      meanNetRegret,
      coreValueMetric: CORE_VALUE_METRIC,
      note: "Full 6-component wall-clock net-costed benchmark on real host CPU_LIVE: totalComputeCostMs sums selectedExecutionWallMs + hindsightEvaluationWallMs + oracleVerificationWallMs + durableStoreIoWallMs + predictorSelectionOverheadMs + coordinationOverheadMs with zero omitted host CPU cost.",
    };

    let dominantRecommendedScaleTier: ScaleTier = "CELL";
    if (tierCounts.CLUSTER >= tierCounts.CELL && tierCounts.CLUSTER >= tierCounts.GLOBAL) {
      dominantRecommendedScaleTier = "CLUSTER";
    } else if (tierCounts.GLOBAL > tierCounts.CLUSTER && tierCounts.GLOBAL > tierCounts.CELL) {
      dominantRecommendedScaleTier = "GLOBAL";
    }

    const summary: PredictiveControlSummary = {
      totalCycles: cycleRecords.length,
      optimizedModeCycles,
      safeFallbackCycles,
      bitExactVerifiedCycles,
      allCyclesBitExact,
      totalVerifiedOutcomes,
      totalBaselineComputeCostCpuMs,
      totalExecutedComputeCostCpuMs,
      baselineAggregateOutcomesPerSec,
      executedAggregateOutcomesPerSec,
      aggregateEfficiencyRatioVsBaseline,
      cumulativeRealizedRegret: round6(cumulativeRealizedRegret),
      meanRealizedRegret,
      maxRealizedRegret: round6(maxRealizedRegret),
      regretBudgetExceeded: cumulativeRealizedRegret > spec.maxRegretBudget,
      coreValueMetric: CORE_VALUE_METRIC,
      netCostedBenchmark,
      dominantRecommendedScaleTier,
      finalControlDigest,
    };

    const updatedPriorState = persistedM202.updatedPriorState;
    const learningDelta: FamilyLearningDelta[] = [];
    for (const familyId of spec.workloadFamilies) {
      const prev = loadedPrior.familyPriors[familyId];
      const next = updatedPriorState.familyPriors[familyId];
      if (!next) continue;
      learningDelta.push({
        familyId,
        priorObservations: prev ? prev.observations : 0,
        updatedObservations: next.observations,
        priorEmaNetSelectionRatio: prev ? prev.emaNetSelectionRatio : null,
        updatedEmaNetSelectionRatio: next.emaNetSelectionRatio,
        priorConfidenceCalibrationBias: prev ? prev.confidenceCalibrationBias : 0,
        updatedConfidenceCalibrationBias: next.confidenceCalibrationBias,
      });
    }

    const crossRequestLearning: CrossRequestLearningRecord = {
      durableStoreBackedBy: "M202_DURABLE_FEEDBACK_DECISION_STORE",
      priorRequestCount: loadedPrior.requestSequence,
      requestSequence: updatedPriorState.requestSequence,
      loadedPriorStateDigest: loadedPrior.priorStateDigest,
      updatedPriorStateDigest: updatedPriorState.priorStateDigest,
      priorsApplied: loadedPrior.requestSequence > 0,
      learningDelta,
      tenantIsolationNote:
        "Tenant-scoped M202 DurableFeedbackDecisionStore (aethel_m202_feedback_ledger + aethel_m202_decision_records); cross-tenant prior leakage is structurally impossible and 1-byte tamper fails closed.",
    };

    let virtualSiliconAnnex: PredictiveControlVirtualSiliconAnnex;
    if (spec.includeVirtualSiliconAnnex) {
      const report = this.virtualChipWorkbench.evaluatePortfolio(spec.tenantId);
      const annex = this.virtualChipWorkbench.toProofAcceptanceAnnex(report, {
        cpuLiveProofSha256: finalControlDigest,
        cpuLiveProofSubstrate: "CPU_LIVE",
        cpuLiveProofVerified: allCyclesBitExact,
        substrate: "SIMULATION_ONLY",
        evidenceOnly: true,
      });
      virtualSiliconAnnex = {
        included: true,
        substrate: "SIMULATION_ONLY",
        evidenceOnly: true,
        attachedOnlyIn: VIRTUAL_SILICON_ALLOWED_STAGES,
        gatesCpuLiveControlExecution: false,
        boundCpuLiveControlDigest: finalControlDigest,
        annex,
        note: "Attached strictly in PROOF_EVIDENCE and ACCEPTANCE_REVIEW as SIMULATION_ONLY evidence bound to the verified CPU_LIVE control digest; never gates live CPU_LIVE control.",
      };
    } else {
      virtualSiliconAnnex = {
        included: false,
        substrate: "SIMULATION_ONLY",
        evidenceOnly: true,
        attachedOnlyIn: VIRTUAL_SILICON_ALLOWED_STAGES,
        gatesCpuLiveControlExecution: false,
        boundCpuLiveControlDigest: finalControlDigest,
        annex: null,
        note: "CPU-only mode: Virtual Silicon annex omitted by request.",
      };
    }

    const certificateId =
      "m203-" +
      digestOf({
        tenantId: spec.tenantId,
        finalControlDigest,
        updatedPriorStateDigest: updatedPriorState.priorStateDigest,
        cycles: spec.cycles,
      }).slice(0, 16);

    const payload: PredictiveControlCertificatePayload = {
      schema: PREDICTIVE_CONTROL_SCHEMA,
      contract: PREDICTIVE_CONTROL_CONTRACT,
      workspaceARole: WORKSPACE_A_ROLE,
      certificateId,
      issuedAtIso,
      tenantId: spec.tenantId,
      vertical: "COMPUTE_SILICON",
      config: {
        workloadFamilies: spec.workloadFamilies,
        cycles: spec.cycles,
        repeatsPerCycle: spec.repeatsPerCycle,
        seedBase: spec.seedBase,
        minConfidenceThreshold: spec.minConfidenceThreshold,
        maxRegretBudget: spec.maxRegretBudget,
        includeVirtualSiliconAnnex: spec.includeVirtualSiliconAnnex,
      },
      workbenchNetworkScope: WORKBENCH_NETWORK_SCOPE_MANIFEST,
      durableLearningStore: persistedM202.durableLearningStore,
      crossRequestLearning,
      cycles: cycleRecords,
      summary,
      virtualSiliconAnnex,
      acquisitionGate: PREDICTIVE_CONTROL_ACQUISITION_GATE,
      honestBoundaries: HONEST_BOUNDARIES,
      honestScopeLimits: PREDICTIVE_CONTROL_SCOPE_LIMITS,
    };

    const payloadSha256 = digestOf(payload);
    const signatureHmacSha256 = hmacSha256Hex(spec.signingSecret, payloadSha256);

    const certificate: PredictiveControlCertificate = deepFreeze({
      ...payload,
      payloadSha256,
      signatureHmacSha256,
    });

    const markdown = renderPredictiveControlMarkdown(certificate);
    return { certificate, markdown };
  }

  verifyControlCertificate(
    raw: unknown,
    signingSecret: string
  ): ControlCertificateVerificationResult {
    if (!raw || typeof raw !== "object" || Array.isArray(raw)) {
      return {
        valid: false,
        code: "MALFORMED_CERTIFICATE",
        detail: "Certificate must be a non-null JSON object.",
        expectedPayloadSha256: null,
        actualPayloadSha256: null,
      };
    }

    const rec = raw as Record<string, unknown>;
    if (
      rec.schema !== PREDICTIVE_CONTROL_SCHEMA ||
      rec.contract !== PREDICTIVE_CONTROL_CONTRACT ||
      rec.workspaceARole !== WORKSPACE_A_ROLE ||
      typeof rec.payloadSha256 !== "string" ||
      typeof rec.signatureHmacSha256 !== "string" ||
      !Array.isArray(rec.cycles) ||
      rec.cycles.length === 0
    ) {
      return {
        valid: false,
        code: "MALFORMED_CERTIFICATE",
        detail: "Certificate missing required M203 schema, role, cycles, or seal fields.",
        expectedPayloadSha256: typeof rec.payloadSha256 === "string" ? rec.payloadSha256 : null,
        actualPayloadSha256: null,
      };
    }

    // Verify hash-chained control ledger integrity
    const cycles = rec.cycles as PredictiveControlCycleRecord[];
    let expectedPrev = "GENESIS";
    for (const c of cycles) {
      if (!c || typeof c !== "object" || c.prevControlDigest !== expectedPrev) {
        return {
          valid: false,
          code: "CHAIN_INTEGRITY_MISMATCH",
          detail: "Control ledger prevControlDigest mismatch at cycle " + String(c?.cycleIndex ?? "?"),
          expectedPayloadSha256: rec.payloadSha256,
          actualPayloadSha256: null,
        };
      }
      const recomputedDigest = digestOf(buildCycleSealFields(c));
      if (!timingSafeHexEqual(recomputedDigest, c.controlDigest)) {
        return {
          valid: false,
          code: "CHAIN_INTEGRITY_MISMATCH",
          detail: "Control ledger cycle digest tampered at cycle " + String(c.cycleIndex),
          expectedPayloadSha256: rec.payloadSha256,
          actualPayloadSha256: null,
        };
      }
      expectedPrev = c.controlDigest;
    }

    const summary = rec.summary as Record<string, unknown> | undefined;
    if (!summary || summary.finalControlDigest !== expectedPrev) {
      return {
        valid: false,
        code: "CHAIN_INTEGRITY_MISMATCH",
        detail: "summary.finalControlDigest does not match the last cycle controlDigest.",
        expectedPayloadSha256: rec.payloadSha256,
        actualPayloadSha256: null,
      };
    }

    // Recompute payloadSha256 without seal fields
    const payloadWithoutSeal: Record<string, unknown> = {};
    for (const key of Object.keys(rec)) {
      if (key === "payloadSha256" || key === "signatureHmacSha256") continue;
      payloadWithoutSeal[key] = rec[key];
    }
    const actualPayloadSha256 = digestOf(payloadWithoutSeal);
    if (!timingSafeHexEqual(actualPayloadSha256, rec.payloadSha256)) {
      return {
        valid: false,
        code: "PAYLOAD_SHA256_MISMATCH",
        detail: "Certificate payloadSha256 does not match canonical payload digest.",
        expectedPayloadSha256: rec.payloadSha256,
        actualPayloadSha256,
      };
    }

    const expectedSig = hmacSha256Hex(signingSecret, actualPayloadSha256);
    if (!timingSafeHexEqual(expectedSig, rec.signatureHmacSha256)) {
      return {
        valid: false,
        code: "SIGNATURE_MISMATCH",
        detail: "Certificate HMAC-SHA256 signature verification failed.",
        expectedPayloadSha256: rec.payloadSha256,
        actualPayloadSha256,
      };
    }

    return {
      valid: true,
      code: "OK",
      detail: "Control certificate hash chain, payload SHA-256, and HMAC-SHA256 signature verified.",
      expectedPayloadSha256: rec.payloadSha256,
      actualPayloadSha256,
    };
  }
}
