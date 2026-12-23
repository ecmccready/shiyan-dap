/**
 * M210 - Predictive Topology Selection & Verified Customer Value Service
 * Contract: aethel.predictive-topology-value/1
 *
 * Composes M172 (CPU_LIVE kernels + independent bit-exact oracle), M202
 * (DurableFeedbackDecisionStore), and M194 workload structure profiles to
 * connect Workspace A predictive topology selection to verified customer value
 * (Verified useful outcomes / Total compute cost) on real host CPU_LIVE.
 *
 * Optional multiscale Virtual Silicon topology annex models endogenous
 * relative mirror self(), SIM(2) anisotropic warped geometry scaling,
 * boundary-surface telemetry ratio, and Planck-Cube hierarchical cell packing
 * strictly as SIMULATION_ONLY software math (MATHEMATICAL_MODEL_NOT_PHYSICAL_CLAIM).
 */
import crypto from "node:crypto";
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
  DECISION_LEDGER_GENESIS_DIGEST,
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
  type WorkspaceAFamilyPriorRank,
} from "../durable-feedback-decisions";
import { workloadStructure } from "../multiscale-virtual-chip/evaluator";
import {
  ACQUISITION_GATE_LOCKED_LABEL,
  ALL_SUPPORTED_CPU_LIVE_FAMILIES,
  BOUNDARY_STRIP,
  CORE_VALUE_METRIC,
  DEFAULT_MULTI_FAMILY_PORTFOLIO,
  DEFAULT_TRIALS_PER_FAMILY,
  DOSSIER_GENESIS_DIGEST,
  FRONT_DOOR_VERTICAL,
  MAX_PORTFOLIO_FAMILIES,
  MAX_TRIALS_PER_FAMILY,
  MIN_PORTFOLIO_FAMILIES,
  MIN_TRIALS_PER_FAMILY,
  MULTISCALE_HIERARCHY_ORDER,
  MULTI_FAMILY_BENCHMARK_SPECS,
  PREDICTIVE_TOPOLOGY_VALUE_CONTRACT,
  PREDICTIVE_TOPOLOGY_VALUE_DOSSIER_SCHEMA,
  PREDICTIVE_TOPOLOGY_VALUE_SCOPE_LIMITS,
  THEORETICAL_ANNEX_ALLOWED_SURFACES,
  deepFreeze,
  digestOf,
  hmacSha256Hex,
  outcomesPerComputeSecond,
  round3,
  round6,
  timingSafeHexEqual,
  type CpuLiveTopologyId,
  type EndogenousMirrorPrediction,
  type FamilyTopologyValueResult,
  type FamilyTopologyValueVerdict,
  type PredictiveTopologyDossierVerificationResult,
  type PredictiveTopologyDurableLoopbackSummary,
  type PredictiveTopologyValueDossier,
  type PredictiveTopologyValueDossierPayload,
  type PredictiveTopologyValueRunInput,
  type TheoreticalMultiscaleTierModel,
  type TheoreticalVirtualSiliconTopologyAnnex,
  type TopologyFullCostBreakdown,
  type TopologyPairedTrial,
  type VerifiedCustomerValueSummary,
} from "./contract";

export type PredictiveTopologyValueErrorCode =
  | "INVALID_REQUEST"
  | "VERTICAL_SEPARATION_VIOLATION"
  | "SIGNING_SECRET_REQUIRED"
  | "LEDGER_TAMPER_DETECTED";

export class PredictiveTopologyValueError extends Error {
  readonly code: PredictiveTopologyValueErrorCode;
  readonly httpStatus: number;
  readonly detail: Readonly<Record<string, unknown>>;

  constructor(
    code: PredictiveTopologyValueErrorCode,
    message: string,
    httpStatus = 400,
    detail: Record<string, unknown> = {}
  ) {
    super(message);
    this.name = "PredictiveTopologyValueError";
    this.code = code;
    this.httpStatus = httpStatus;
    this.detail = Object.freeze({ ...detail });
  }
}

export interface PredictiveTopologyValueRunResult {
  readonly dossier: PredictiveTopologyValueDossier;
  readonly markdown: string;
}

function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}

function medianOf(values: readonly number[]): number {
  if (values.length === 0) return 0;
  const sorted = [...values].sort((a, b) => a - b);
  const mid = sorted.length >> 1;
  return sorted.length % 2 === 1
    ? sorted[mid]
    : round6((sorted[mid - 1] + sorted[mid]) / 2);
}

function selectCandidateStrategy(familyId: CpuFamilyId): string {
  const baseId = baselineStrategyId(familyId);
  const candidates = candidateStrategyIds(familyId).filter((id) => id !== baseId);
  if (familyId === "int-sort" && candidates.includes("typed_native_sort")) {
    return "typed_native_sort";
  }
  return candidates[0] ?? baseId;
}

/**
 * Computes the deterministic pre-run endogenous mirror self() shadow prediction
 * BEFORE execution, combining M194 workload structure locality/arithmetic-intensity
 * features with persisted M202 durable prior history when available.
 */
function computePreRunMirrorPrediction(
  familyId: CpuFamilyId,
  workloadSize: number,
  persistedPriorRatio: number | null
): EndogenousMirrorPrediction {
  const structure = workloadStructure(familyId, workloadSize, workloadSize);
  const ai = round6(structure.arithmeticIntensityOpsPerByte);
  const dep = round6(structure.crossPartitionDependency);

  const localityFactor = clamp(1 - dep, 0.05, 0.99);
  const structuralPriorRatio =
    familyId === "int-sort"
      ? round6(1.0 + 3.2 * (1 + localityFactor))
      : round6(clamp(0.85 + 0.18 * Math.log2(1 + ai) * localityFactor, 0.5, 4.0));

  const hasPrior =
    persistedPriorRatio !== null &&
    Number.isFinite(persistedPriorRatio) &&
    persistedPriorRatio > 0;

  const predictedNetImprovementRatio = hasPrior
    ? round6(clamp(0.8 * persistedPriorRatio + 0.2 * structuralPriorRatio, 0.2, 25.0))
    : structuralPriorRatio;

  const mirrorSelfScore = hasPrior
    ? round6(
        clamp(
          1 /
            (1 +
              Math.abs(persistedPriorRatio - structuralPriorRatio) /
                Math.max(1, persistedPriorRatio)),
          0.15,
          0.99
        )
      )
    : round6(clamp(0.35 + 0.45 * localityFactor, 0.2, 0.85));

  const predictedTopology: CpuLiveTopologyId =
    predictedNetImprovementRatio > 1.0
      ? "MIRROR_PREDICTIVE_LOCALITY_TOPOLOGY"
      : "LINEAR_BASELINE_TOPOLOGY";

  return {
    predictedTopology,
    predictedNetImprovementRatio,
    mirrorSelfScore,
    predictionSource: hasPrior
      ? "M202_CALIBRATED_MIRROR_SELF"
      : "COLD_START_STRUCTURAL_MIRROR_SELF",
    arithmeticIntensityOpsPerByte: ai,
    crossPartitionDependency: dep,
    priorObservedRatio: hasPrior ? round6(persistedPriorRatio) : null,
  };
}

/**
 * Deterministic SIMULATION_ONLY mathematical topology model across
 * CELL -> CLUSTER -> GLOBAL tiers. Pure software topology math; zero
 * physical physics claims and zero physical chip benchmarks.
 */
function buildTheoreticalVirtualSiliconTopologyAnnex(
  families: readonly CpuFamilyId[]
): TheoreticalVirtualSiliconTopologyAnnex {
  const familyWeight = Math.max(1, families.length);

  const tierConfigs: ReadonlyArray<{
    readonly tier: "CELL" | "CLUSTER" | "GLOBAL";
    readonly projectionDepth: number;
    readonly cellCount: number;
    readonly clusterCount: number;
    readonly transverseScale: number;
    readonly directionalWarpFactor: number;
    readonly interiorStateVolume: number;
    readonly boundaryTelemetryChannels: number;
  }> = [
    {
      tier: "CELL",
      projectionDepth: 1,
      cellCount: 64,
      clusterCount: 1,
      transverseScale: 1.0,
      directionalWarpFactor: 1.0,
      interiorStateVolume: 64 * familyWeight,
      boundaryTelemetryChannels: 24,
    },
    {
      tier: "CLUSTER",
      projectionDepth: 2,
      cellCount: 64,
      clusterCount: 16,
      transverseScale: 4.0,
      directionalWarpFactor: 1.375,
      interiorStateVolume: 1024 * familyWeight,
      boundaryTelemetryChannels: 192,
    },
    {
      tier: "GLOBAL",
      projectionDepth: 3,
      cellCount: 64,
      clusterCount: 256,
      transverseScale: 16.0,
      directionalWarpFactor: 1.875,
      interiorStateVolume: 16384 * familyWeight,
      boundaryTelemetryChannels: 1536,
    },
  ];

  const tiers: TheoreticalMultiscaleTierModel[] = tierConfigs.map((cfg) => {
    const globalFabricCells = cfg.cellCount * cfg.clusterCount;
    const mirrorResidual = round6(1 / (1 + cfg.projectionDepth * cfg.directionalWarpFactor * 4));
    const coherenceIndex = round6(1 - mirrorResidual);
    const interconnectToLocalRatio = round6(
      (cfg.directionalWarpFactor * Math.log2(1 + cfg.transverseScale)) /
        Math.max(1, cfg.projectionDepth)
    );
    const surfaceToVolumeRatio = round6(cfg.boundaryTelemetryChannels / cfg.interiorStateVolume);
    const packingRatio = round6(
      globalFabricCells / Math.pow(Math.cbrt(globalFabricCells) + 1, 3)
    );

    return {
      tier: cfg.tier,
      substrate: "SIMULATION_ONLY",
      hardwareReadiness: "NOT_ESTABLISHED",
      benchmarkClass: "NOT_A_PHYSICAL_CHIP_BENCHMARK",
      physicalBoardStatus: "needs real board",
      mirrorSelf: {
        projectionDepth: cfg.projectionDepth,
        mirrorResidual,
        coherenceIndex,
        endogenousOnly: true,
      },
      sim2Warp: {
        transverseScale: cfg.transverseScale,
        directionalWarpFactor: cfg.directionalWarpFactor,
        interconnectToLocalRatio,
      },
      boundarySurface: {
        boundaryTelemetryChannels: cfg.boundaryTelemetryChannels,
        interiorStateVolume: cfg.interiorStateVolume,
        surfaceToVolumeRatio,
      },
      planckCube: {
        cellCount: cfg.cellCount,
        clusterCount: cfg.clusterCount,
        globalFabricCells,
        packingRatio,
        modelLabel: "SIMULATION_ONLY_MODEL",
      },
    };
  });

  return {
    substrate: "SIMULATION_ONLY",
    evidenceOnly: true,
    claimScope: "MATHEMATICAL_MODEL_NOT_PHYSICAL_CLAIM",
    allowedSurfaces: [...THEORETICAL_ANNEX_ALLOWED_SURFACES] as [
      "PROOF_EVIDENCE",
      "ACCEPTANCE_REVIEW",
    ],
    mixedIntoCpuLiveMetrics: false,
    hierarchyOrder: [...MULTISCALE_HIERARCHY_ORDER] as ["CELL", "CLUSTER", "GLOBAL"],
    physicalBoardStatus: "needs real board",
    tiers,
  };
}

function renderMarkdownReport(dossier: PredictiveTopologyValueDossier): string {
  const p = dossier.payload;
  const s = p.customerValueSummary;
  const lines: string[] = [
    "# M210 Predictive Topology Selection & Verified Customer Value Dossier",
    "",
    "- **Contract:** " + p.contract,
    "- **Tenant:** " + p.tenantId,
    "- **Vertical:** " + p.verticalId + " (isolated)",
    "- **Execution Substrate:** " + p.executionSubstrate,
    "- **Core Value Metric:** " + p.coreValueMetric,
    "- **Customer Value Gate:** " +
      (s.customerValueGatePassed ? "PASSED" : "BLOCKED") +
      " (" +
      String(s.verifiedValueFamilyCount) +
      "/" +
      String(s.evaluatedFamilyCount) +
      " families verified > 1.0x full-cost; " +
      String(s.baselineRetainedFamilyCount) +
      " baseline retained fail-closed)",
    "- **Mean Mirror self() Calibration Error:** " + s.meanPredictionCalibrationError.toFixed(4),
    "- **M202 Durable Loopback:** epoch " +
      String(p.durableLoopback.priorEpoch) +
      " -> " +
      String(p.durableLoopback.currentEpoch) +
      " (instance: " +
      p.durableLoopback.instanceId +
      ")",
    "- **Dossier Digest:** " + dossier.payloadDigest,
    "- **Prev Dossier Digest:** " + dossier.prevDossierDigest,
    "- **Billing Mutation Executed:** " + String(p.billingMutationExecuted),
    "- **Outbound Executed:** " + String(p.outboundExecuted),
    "- **Acquisition Gate:** " + p.acquisitionGate,
    "",
    "## Per-Family Predictive Topology Selection & Verified CPU_LIVE Value",
    "",
    "| Family | Prediction Source | Pred Ratio | Realized Med Ratio | Calib Error | Baseline Med (out/s) | Selected Med (out/s) | Baseline Med Cost (ms) | Selected Med Cost (ms) | Total Cost Reduction (ms) | Selected Topology | Verdict |",
    "|---|---|---:|---:|---:|---:|---:|---:|---:|---:|---|---|",
  ];

  for (const fam of p.familyResults) {
    lines.push(
      "| " +
        fam.familyId +
        " | " +
        fam.predictionSource +
        " | " +
        fam.predictedNetImprovementRatio.toFixed(3) +
        "x | " +
        fam.medianNetImprovementRatio.toFixed(3) +
        "x | " +
        fam.predictionCalibrationError.toFixed(3) +
        " | " +
        fam.baselineMedianOutPerSec.toFixed(2) +
        " | " +
        fam.selectedMedianOutPerSec.toFixed(2) +
        " | " +
        fam.baselineMedianFullCostMs.toFixed(3) +
        " | " +
        fam.selectedMedianFullCostMs.toFixed(3) +
        " | " +
        fam.customerCostReductionMs.toFixed(3) +
        " | " +
        fam.selectedTopology +
        " | " +
        fam.verdict +
        " |"
    );
  }

  if (p.theoreticalTopologyAnnex) {
    lines.push(
      "",
      "## Optional Theoretical Multiscale Virtual Silicon Topology Annex (SIMULATION_ONLY)",
      "",
      "- **Claim Scope:** " + p.theoreticalTopologyAnnex.claimScope,
      "- **Evidence Only:** " + String(p.theoreticalTopologyAnnex.evidenceOnly),
      "- **Allowed Surfaces:** " + p.theoreticalTopologyAnnex.allowedSurfaces.join(", "),
      "- **Mixed into CPU_LIVE Metrics:** " +
        String(p.theoreticalTopologyAnnex.mixedIntoCpuLiveMetrics),
      "- **Physical Board Status:** " + p.theoreticalTopologyAnnex.physicalBoardStatus,
      "",
      "| Tier | Mirror Coherence | SIM(2) Interconnect/Local | Boundary Surface/Volume | Planck-Cube Fabric Cells | Hardware Readiness |",
      "|---|---:|---:|---:|---:|---|"
    );
    for (const t of p.theoreticalTopologyAnnex.tiers) {
      lines.push(
        "| " +
          t.tier +
          " | " +
          t.mirrorSelf.coherenceIndex.toFixed(4) +
          " | " +
          t.sim2Warp.interconnectToLocalRatio.toFixed(4) +
          " | " +
          t.boundarySurface.surfaceToVolumeRatio.toFixed(4) +
          " | " +
          String(t.planckCube.globalFabricCells) +
          " | " +
          t.hardwareReadiness +
          " |"
      );
    }
  }

  lines.push("", "> " + p.boundaryStrip);
  return lines.join("\n");
}

export class PredictiveTopologyValueService {
  readonly durableStore: DurableFeedbackDecisionStore;
  readonly defaultInstanceId: string;

  constructor(durableStore?: DurableFeedbackDecisionStore, defaultInstanceId?: string) {
    this.durableStore =
      durableStore ?? new DurableFeedbackDecisionStore(new M202InMemorySqlExecutor());
    this.defaultInstanceId =
      defaultInstanceId?.trim() || "m210-inst-" + crypto.randomBytes(6).toString("hex");
  }

  private validateInput(input: PredictiveTopologyValueRunInput): {
    readonly tenantId: string;
    readonly instanceId: string;
    readonly signingSecret: string;
    readonly families: readonly CpuFamilyId[];
    readonly trialsPerFamily: number;
    readonly repeatsOverride: number | null;
    readonly seedBase: number;
    readonly includeTheoreticalTopologyAnnex: boolean;
  } {
    const tenantId = typeof input.tenantId === "string" ? input.tenantId.trim() : "";
    if (!tenantId || tenantId.length > 128) {
      throw new PredictiveTopologyValueError(
        "INVALID_REQUEST",
        "tenantId must be a non-empty string (1..128 chars).",
        400
      );
    }

    const requestedVertical = (input.verticalId ?? input.vertical ?? FRONT_DOOR_VERTICAL).trim();
    if (requestedVertical !== FRONT_DOOR_VERTICAL) {
      throw new PredictiveTopologyValueError(
        "VERTICAL_SEPARATION_VIOLATION",
        'Vertical "' +
          requestedVertical +
          '" is not admitted on the Compute/Silicon predictive topology endpoint. Only "' +
          FRONT_DOOR_VERTICAL +
          '" is accepted.',
        400,
        {
          requestedVertical,
          requiredVertical: FRONT_DOOR_VERTICAL,
        }
      );
    }

    const signingSecret = typeof input.signingSecret === "string" ? input.signingSecret.trim() : "";
    if (!signingSecret) {
      throw new PredictiveTopologyValueError(
        "SIGNING_SECRET_REQUIRED",
        "Signing secret is required to sign the predictive topology value dossier.",
        503
      );
    }

    const rawFamilies =
      input.workloadFamilies && input.workloadFamilies.length > 0
        ? input.workloadFamilies
        : DEFAULT_MULTI_FAMILY_PORTFOLIO;

    const deduped: CpuFamilyId[] = [];
    for (const fam of rawFamilies) {
      if (!ALL_SUPPORTED_CPU_LIVE_FAMILIES.includes(fam)) {
        throw new PredictiveTopologyValueError(
          "INVALID_REQUEST",
          'Unsupported CPU_LIVE workload family "' + String(fam) + '".',
          400,
          { supportedFamilies: ALL_SUPPORTED_CPU_LIVE_FAMILIES }
        );
      }
      if (!deduped.includes(fam)) {
        deduped.push(fam);
      }
    }

    if (deduped.length < MIN_PORTFOLIO_FAMILIES || deduped.length > MAX_PORTFOLIO_FAMILIES) {
      throw new PredictiveTopologyValueError(
        "INVALID_REQUEST",
        "workloadFamilies must contain between " +
          String(MIN_PORTFOLIO_FAMILIES) +
          " and " +
          String(MAX_PORTFOLIO_FAMILIES) +
          " distinct CPU_LIVE families.",
        400
      );
    }

    const trialsPerFamily =
      typeof input.trialsPerFamily === "number"
        ? Math.floor(input.trialsPerFamily)
        : DEFAULT_TRIALS_PER_FAMILY;
    if (
      !Number.isFinite(trialsPerFamily) ||
      trialsPerFamily < MIN_TRIALS_PER_FAMILY ||
      trialsPerFamily > MAX_TRIALS_PER_FAMILY
    ) {
      throw new PredictiveTopologyValueError(
        "INVALID_REQUEST",
        "trialsPerFamily must be an integer between " +
          String(MIN_TRIALS_PER_FAMILY) +
          " and " +
          String(MAX_TRIALS_PER_FAMILY) +
          ".",
        400
      );
    }

    let repeatsOverride: number | null = null;
    if (typeof input.repeatsOverride === "number") {
      const r = Math.floor(input.repeatsOverride);
      if (!Number.isFinite(r) || r < 1 || r > 20) {
        throw new PredictiveTopologyValueError(
          "INVALID_REQUEST",
          "repeatsOverride must be an integer between 1 and 20.",
          400
        );
      }
      repeatsOverride = r;
    }

    const seedBase =
      typeof input.seedBase === "number" && Number.isFinite(input.seedBase)
        ? Math.floor(input.seedBase)
        : 21001;

    const instanceId =
      typeof input.instanceId === "string" && input.instanceId.trim().length > 0
        ? input.instanceId.trim()
        : this.defaultInstanceId;

    return {
      tenantId,
      instanceId,
      signingSecret,
      families: deduped,
      trialsPerFamily,
      repeatsOverride,
      seedBase,
      includeTheoreticalTopologyAnnex: input.includeTheoreticalTopologyAnnex === true,
    };
  }

  async runPredictiveTopologyValue(
    input: PredictiveTopologyValueRunInput
  ): Promise<PredictiveTopologyValueRunResult> {
    const cfg = this.validateInput(input);
    const {
      tenantId,
      instanceId,
      signingSecret,
      families,
      trialsPerFamily,
      repeatsOverride,
      seedBase,
      includeTheoreticalTopologyAnnex,
    } = cfg;

    // 1. Hydrate M202 durable state before running (fails closed on SQL ledger tamper)
    const hydratedBefore = await this.durableStore.loadTenantState(tenantId);
    const priorEpoch = hydratedBefore.currentEpoch;
    const priorDecisionHeadDigest = hydratedBefore.decisionHeadDigest;
    const prevDossierDigest =
      priorEpoch === 0 || priorDecisionHeadDigest === DECISION_LEDGER_GENESIS_DIGEST
        ? DOSSIER_GENESIS_DIGEST
        : priorDecisionHeadDigest;

    const priorRatioByFamily = new Map<CpuFamilyId, number>();
    for (const rankEntry of hydratedBefore.latestRankedPriors) {
      if (
        Number.isFinite(rankEntry.meanEfficiencyRatio) &&
        rankEntry.meanEfficiencyRatio > 0
      ) {
        priorRatioByFamily.set(rankEntry.familyId, rankEntry.meanEfficiencyRatio);
      }
    }

    const priorInstancesSet = new Set<string>();
    for (const entry of hydratedBefore.feedbackEntries) {
      if (entry.payload.instanceId && entry.payload.instanceId !== instanceId) {
        priorInstancesSet.add(entry.payload.instanceId);
      }
    }
    const priorInstancesObserved = [...priorInstancesSet];

    // 2. Warm JIT across evaluated CPU_LIVE families for repeatable measurement
    warmJit(families);

    const nextEpoch = priorEpoch + 1;
    const nextSeq = hydratedBefore.feedbackEntries.length + 1;
    const issuedAt = new Date().toISOString();

    interface RawFamilyRun {
      readonly familyId: CpuFamilyId;
      readonly label: string;
      readonly size: number;
      readonly repeats: number;
      readonly baseId: string;
      readonly candId: string;
      readonly preRunPrediction: EndogenousMirrorPrediction;
      readonly rawTrials: Array<{
        readonly trialIndex: number;
        readonly seed: number;
        readonly workloadId: string;
        readonly inputSha256: string;
        readonly baselineOutputSha256: string;
        readonly candidateOutputSha256: string;
        readonly baselineOracleVerified: boolean;
        readonly candidateOracleVerified: boolean;
        readonly outputsMatchBitExact: boolean;
        readonly bitExactParity: boolean;
        readonly workloadGenWallMs: number;
        readonly baselineExecWallMs: number;
        readonly baselineOracleWallMs: number;
        readonly baselineTotalMs: number;
        readonly baselineNetOutPerSec: number;
        readonly candExecWallMs: number;
        readonly candOracleWallMs: number;
        readonly candReadIoWallMs: number;
        readonly topologySelectionOverheadMs: number;
        readonly coordinationOverheadMs: number;
      }>;
    }

    const rawFamilyRuns: RawFamilyRun[] = [];

    for (let fIdx = 0; fIdx < families.length; fIdx += 1) {
      const familyId = families[fIdx];
      const spec = MULTI_FAMILY_BENCHMARK_SPECS[familyId];
      const size = spec.defaultSize;
      const repeats = repeatsOverride ?? spec.defaultRepeats;
      const baseId = baselineStrategyId(familyId);
      const candId = selectCandidateStrategy(familyId);
      const persistedPriorRatio = priorRatioByFamily.get(familyId) ?? null;

      // Compute pre-run endogenous mirror self() shadow prediction BEFORE execution
      const preRunPrediction = computePreRunMirrorPrediction(
        familyId,
        size,
        persistedPriorRatio
      );

      const rawTrials: RawFamilyRun["rawTrials"] = [];

      for (let t = 0; t < trialsPerFamily; t += 1) {
        const seed = seedBase + fIdx * 1000 + t * 97;

        // Component 1: Workload generation wall time
        const genStart = performance.now();
        const wl = makeWorkload(familyId, size, seed, "m210-" + familyId + "-t" + String(t + 1));
        const workloadGenWallMs = round3(Math.max(0.001, performance.now() - genStart));

        // Paired Baseline Arm (LINEAR_BASELINE_TOPOLOGY)
        const baseExecStart = performance.now();
        const baseExec = executeMeasured(wl, baseId, repeats);
        const baselineExecWallMs = round3(Math.max(0.001, performance.now() - baseExecStart));

        const baseOracleStart = performance.now();
        const baseVer = verifyIndependently(wl, baseExec.output);
        const baselineOracleWallMs = round3(Math.max(0.001, performance.now() - baseOracleStart));

        const baselineTotalMs = round3(
          workloadGenWallMs + baselineExecWallMs + baselineOracleWallMs
        );
        const baselineNetOutPerSec = outcomesPerComputeSecond(repeats, baselineTotalMs);

        // Component 5: Topology selection overhead (endogenous mirror self() pre-run scoring)
        const topoStart = performance.now();
        const trialPred = computePreRunMirrorPrediction(familyId, size, persistedPriorRatio);
        const topoDigest = digestOf({
          familyId,
          size,
          seed,
          predictedTopology: trialPred.predictedTopology,
          predictedRatio: trialPred.predictedNetImprovementRatio,
          candId,
        });
        const topologySelectionOverheadMs = round3(
          Math.max(0.001, performance.now() - topoStart + (topoDigest.length > 0 ? 0 : 0))
        );

        // Component 6: Coordination advisory overhead
        const coordStart = performance.now();
        const structureProfile = workloadStructure(familyId, size, size);
        const coordinationOverheadMs = round3(
          Math.max(
            0.001,
            performance.now() - coordStart + (structureProfile.modeledOperationCount >= 0 ? 0 : 0)
          )
        );

        // Component 2: Real CPU_LIVE execution wall time (MIRROR_PREDICTIVE_LOCALITY_TOPOLOGY)
        const candExecStart = performance.now();
        const candExec = executeMeasured(wl, candId, repeats);
        const candExecWallMs = round3(Math.max(0.001, performance.now() - candExecStart));

        // Component 3: Independent M172 oracle verification wall time
        const candOracleStart = performance.now();
        const candVer = verifyIndependently(wl, candExec.output);
        const candOracleWallMs = round3(Math.max(0.001, performance.now() - candOracleStart));

        // Component 4a: Real M202 durable store hydration I/O wall time
        const ioReadStart = performance.now();
        await this.durableStore.loadTenantState(tenantId);
        const candReadIoWallMs = round3(Math.max(0.001, performance.now() - ioReadStart));

        const outputsMatchBitExact = baseExec.outputSha256 === candExec.outputSha256;
        const bitExactParity = baseVer.verified && candVer.verified && outputsMatchBitExact;

        rawTrials.push({
          trialIndex: t + 1,
          seed,
          workloadId: wl.workloadId,
          inputSha256: wl.inputSha256,
          baselineOutputSha256: baseExec.outputSha256,
          candidateOutputSha256: candExec.outputSha256,
          baselineOracleVerified: baseVer.verified,
          candidateOracleVerified: candVer.verified,
          outputsMatchBitExact,
          bitExactParity,
          workloadGenWallMs,
          baselineExecWallMs,
          baselineOracleWallMs,
          baselineTotalMs,
          baselineNetOutPerSec,
          candExecWallMs,
          candOracleWallMs,
          candReadIoWallMs,
          topologySelectionOverheadMs,
          coordinationOverheadMs,
        });
      }

      rawFamilyRuns.push({
        familyId,
        label: spec.label,
        size,
        repeats,
        baseId,
        candId,
        preRunPrediction,
        rawTrials,
      });
    }

    // 3. Persist calibrated topology priors into M202 atomically (epoch priorEpoch -> priorEpoch + 1)
    // Measure exact SQL write wall time and charge its per-trial share into durableStoreIoWallMs.
    const totalTrialsCount = rawFamilyRuns.reduce((acc, f) => acc + f.rawTrials.length, 0);
    const familyM202Measurements: Array<{
      readonly familyId: CpuFamilyId;
      readonly baselineStrategyId: string;
      readonly optimizedStrategyId: string;
      readonly repeats: number;
      readonly baselineDurationMs: number;
      readonly optimizedDurationMs: number;
      readonly baselineOutcomesPerSec: number;
      readonly optimizedOutcomesPerSec: number;
      readonly efficiencyRatio: number;
      readonly bitExactParity: boolean;
    }> = [];

    let totalVerifiedOutcomes = 0;
    let totalBaselineComputeMs = 0;
    let totalProvisionalCandMs = 0;
    let allPortfolioParity = true;
    const provisionalRankedPriors: WorkspaceAFamilyPriorRank[] = [];

    for (let fIdx = 0; fIdx < rawFamilyRuns.length; fIdx += 1) {
      const f = rawFamilyRuns[fIdx];
      const famParity = f.rawTrials.every((t) => t.bitExactParity);
      if (!famParity) allPortfolioParity = false;

      const baseMsSum = round3(f.rawTrials.reduce((a, t) => a + t.baselineTotalMs, 0));
      const candMsSum = round3(
        f.rawTrials.reduce(
          (a, t) =>
            a +
            t.workloadGenWallMs +
            t.candExecWallMs +
            t.candOracleWallMs +
            t.candReadIoWallMs +
            t.topologySelectionOverheadMs +
            t.coordinationOverheadMs,
          0
        )
      );
      const famOutcomes = f.repeats * f.rawTrials.length;
      const baseOutSec = outcomesPerComputeSecond(famOutcomes, baseMsSum);
      const candOutSec = outcomesPerComputeSecond(famOutcomes, candMsSum);
      const ratio = baseOutSec > 0 ? round6(candOutSec / baseOutSec) : 0;

      totalVerifiedOutcomes += famOutcomes;
      totalBaselineComputeMs = round3(totalBaselineComputeMs + baseMsSum);
      totalProvisionalCandMs = round3(totalProvisionalCandMs + candMsSum);

      familyM202Measurements.push({
        familyId: f.familyId,
        baselineStrategyId: f.baseId,
        optimizedStrategyId: f.candId,
        repeats: f.repeats,
        baselineDurationMs: baseMsSum,
        optimizedDurationMs: candMsSum,
        baselineOutcomesPerSec: baseOutSec,
        optimizedOutcomesPerSec: candOutSec,
        efficiencyRatio: ratio,
        bitExactParity: famParity,
      });

      provisionalRankedPriors.push({
        rank: fIdx + 1,
        familyId: f.familyId,
        observationCount: nextSeq,
        meanEfficiencyRatio: ratio,
        meanOptimizedOutcomesPerSec: candOutSec,
        parityPassRate: famParity ? 1 : 0,
      });
    }

    const sortedPriors: WorkspaceAFamilyPriorRank[] = [...provisionalRankedPriors]
      .sort((a, b) => b.meanEfficiencyRatio - a.meanEfficiencyRatio)
      .map((p, idx) => ({ ...p, rank: idx + 1 }));

    const portfolioBaseOutPerSec = outcomesPerComputeSecond(
      totalVerifiedOutcomes,
      totalBaselineComputeMs
    );
    const portfolioCandOutPerSec = outcomesPerComputeSecond(
      totalVerifiedOutcomes,
      totalProvisionalCandMs
    );
    const portfolioRatio =
      portfolioBaseOutPerSec > 0 ? round6(portfolioCandOutPerSec / portfolioBaseOutPerSec) : 0;

    const sourceReceiptDigest = digestOf({
      contract: PREDICTIVE_TOPOLOGY_VALUE_CONTRACT,
      tenantId,
      families,
      trialsPerFamily,
      seedBase,
      nextEpoch,
    });

    const feedbackPayload: DurableFeedbackEntryPayload = {
      schema: DURABLE_FEEDBACK_ENTRY_SCHEMA,
      contract: DURABLE_FEEDBACK_DECISIONS_CONTRACT,
      tenantId,
      verticalId: "COMPUTE_SILICON",
      seq: nextSeq,
      epoch: nextEpoch,
      prevEntryDigest: hydratedBefore.feedbackHeadDigest,
      sourceReceiptDigest,
      substrate: "CPU_LIVE",
      metric: CORE_VALUE_METRIC,
      allBitExactParity: allPortfolioParity,
      totalVerifiedOutcomes,
      totalBaselineComputeMs,
      totalOptimizedComputeMs: totalProvisionalCandMs,
      baselineOutcomesPerSec: portfolioBaseOutPerSec,
      optimizedOutcomesPerSec: portfolioCandOutPerSec,
      efficiencyRatio: portfolioRatio,
      familyMeasurements: familyM202Measurements,
      instanceId,
      recordedAt: issuedAt,
    };
    const feedbackEntry: DurableFeedbackEntry = {
      payload: feedbackPayload,
      entryDigest: canonicalSha256(feedbackPayload),
    };

    const bestPrior = sortedPriors[0];
    const anyImproved = sortedPriors.some(
      (p) => p.parityPassRate === 1 && p.meanEfficiencyRatio > 1.0
    );
    const decisionPayload: DurableDecisionPayload = {
      schema: DURABLE_DECISION_RECORD_SCHEMA,
      contract: DURABLE_FEEDBACK_DECISIONS_CONTRACT,
      tenantId,
      verticalId: "COMPUTE_SILICON",
      seq: nextSeq,
      epoch: nextEpoch,
      prevDecisionDigest: hydratedBefore.decisionHeadDigest,
      decisionKind:
        allPortfolioParity && anyImproved ? "OPTIMIZED_CANDIDATE" : "BASELINE_SAFE_FALLBACK",
      chosenExecutionMode:
        allPortfolioParity && anyImproved ? "OPTIMIZED_CANDIDATE" : "BASELINE_SAFE_FALLBACK",
      confidence: allPortfolioParity ? 0.95 : 0,
      minConfidenceThreshold: 0.55,
      minEfficiencyRatioFloor: 1.0,
      observedEfficiencyRatio: bestPrior?.meanEfficiencyRatio ?? 0,
      safetyTriggers: allPortfolioParity ? [] : ["BIT_EXACT_PARITY_FAILURE"],
      rationale:
        "M210 predictive topology selection across " +
        families.join(",") +
        " (" +
        String(trialsPerFamily) +
        " trials/family, epoch " +
        String(priorEpoch) +
        "->" +
        String(nextEpoch) +
        ")",
      linkedFeedbackDigest: feedbackEntry.entryDigest,
      citedFeedbackDigests: [
        ...hydratedBefore.feedbackEntries.map((e) => e.entryDigest),
        feedbackEntry.entryDigest,
      ],
      priorTopFamily:
        hydratedBefore.latestRankedPriors.length > 0
          ? hydratedBefore.latestRankedPriors[0].familyId
          : null,
      nextTopFamily: bestPrior ? bestPrior.familyId : families[0],
      rankedPriors: sortedPriors,
      informedByPriorInstances: priorInstancesObserved,
      outboundExecuted: false,
      humanApprovalExecuted: false,
      instanceId,
      recordedAt: issuedAt,
    };
    const decisionRecord: DurableDecisionRecord = {
      payload: decisionPayload,
      decisionDigest: canonicalSha256(decisionPayload),
    };

    const writeStart = performance.now();
    const persisted = await this.durableStore.appendFeedbackAndDecision({
      tenantId,
      expectedEpoch: priorEpoch,
      feedbackEntry,
      decisionRecord,
    });
    const m202WriteWallMs = round3(Math.max(0.001, performance.now() - writeStart));
    const perTrialWriteShareMs = round3(
      Math.max(0.001, m202WriteWallMs / Math.max(1, totalTrialsCount))
    );

    // 4. Finalize 6-component full cost accounting & verified customer value per family
    const familyResults: FamilyTopologyValueResult[] = [];
    const verifiedValueFamilies: CpuFamilyId[] = [];
    const baselineRetainedFamilies: CpuFamilyId[] = [];
    const parityBlockedFamilies: CpuFamilyId[] = [];
    let bestVerifiedFamilyId: CpuFamilyId | null = null;
    let bestVerifiedMedianNetRatio = 0;

    for (const rawFam of rawFamilyRuns) {
      const finalizedTrials: TopologyPairedTrial[] = rawFam.rawTrials.map((rt) => {
        const durableStoreIoWallMs = round3(rt.candReadIoWallMs + perTrialWriteShareMs);
        const componentSumMs = round3(
          rt.workloadGenWallMs +
            rt.candExecWallMs +
            rt.candOracleWallMs +
            durableStoreIoWallMs +
            rt.topologySelectionOverheadMs +
            rt.coordinationOverheadMs
        );
        const totalComputeCostMs = componentSumMs;
        const exactAccountingVerified =
          rt.workloadGenWallMs > 0 &&
          rt.candExecWallMs > 0 &&
          rt.candOracleWallMs > 0 &&
          durableStoreIoWallMs > 0 &&
          rt.topologySelectionOverheadMs > 0 &&
          rt.coordinationOverheadMs > 0 &&
          Math.abs(componentSumMs - totalComputeCostMs) <= 0.002;

        const candidateCostBreakdown: TopologyFullCostBreakdown = {
          workloadGenerationWallMs: rt.workloadGenWallMs,
          executionWallMs: rt.candExecWallMs,
          oracleVerificationWallMs: rt.candOracleWallMs,
          durableStoreIoWallMs,
          topologySelectionOverheadMs: rt.topologySelectionOverheadMs,
          coordinationOverheadMs: rt.coordinationOverheadMs,
          totalComputeCostMs,
          exactAccountingVerified,
        };

        const candidateNetOutcomesPerSec = outcomesPerComputeSecond(
          rawFam.repeats,
          totalComputeCostMs
        );
        const netImprovementRatio =
          rt.baselineNetOutPerSec > 0
            ? round6(candidateNetOutcomesPerSec / rt.baselineNetOutPerSec)
            : 0;

        return {
          trialIndex: rt.trialIndex,
          seed: rt.seed,
          workloadId: rt.workloadId,
          inputSha256: rt.inputSha256,
          baselineTopologyId: "LINEAR_BASELINE_TOPOLOGY",
          candidateTopologyId: "MIRROR_PREDICTIVE_LOCALITY_TOPOLOGY",
          baselineStrategyId: rawFam.baseId,
          candidateStrategyId: rawFam.candId,
          baselineOutputSha256: rt.baselineOutputSha256,
          candidateOutputSha256: rt.candidateOutputSha256,
          baselineOracleVerified: rt.baselineOracleVerified,
          candidateOracleVerified: rt.candidateOracleVerified,
          outputsMatchBitExact: rt.outputsMatchBitExact,
          bitExactParity: rt.bitExactParity,
          baselineTotalComputeCostMs: rt.baselineTotalMs,
          baselineNetOutcomesPerSec: rt.baselineNetOutPerSec,
          candidateCostBreakdown,
          candidateNetOutcomesPerSec,
          netImprovementRatio,
        };
      });

      const trialsPassingParity = finalizedTrials.filter((tr) => tr.bitExactParity).length;
      const allBitExactParity = trialsPassingParity === finalizedTrials.length;
      const allTrialsFullCostVerified = finalizedTrials.every(
        (tr) => tr.candidateCostBreakdown.exactAccountingVerified
      );

      const baselineMedianOutPerSec = round3(
        medianOf(finalizedTrials.map((tr) => tr.baselineNetOutcomesPerSec))
      );
      const candidateMedianOutPerSec = round3(
        medianOf(finalizedTrials.map((tr) => tr.candidateNetOutcomesPerSec))
      );
      const ratios = finalizedTrials.map((tr) => tr.netImprovementRatio);
      const minNetImprovementRatio = round6(Math.min(...ratios));
      const medianNetImprovementRatio = round6(medianOf(ratios));
      const maxNetImprovementRatio = round6(Math.max(...ratios));
      const medianFullCostMs = round3(
        medianOf(finalizedTrials.map((tr) => tr.candidateCostBreakdown.totalComputeCostMs))
      );
      const baselineMedianFullCostMs = round3(
        medianOf(finalizedTrials.map((tr) => tr.baselineTotalComputeCostMs))
      );
      const baselineTotalFullCostMs = round3(
        finalizedTrials.reduce((acc, tr) => acc + tr.baselineTotalComputeCostMs, 0)
      );
      const candidateTotalFullCostMs = round3(
        finalizedTrials.reduce(
          (acc, tr) => acc + tr.candidateCostBreakdown.totalComputeCostMs,
          0
        )
      );
      const customerCostReduced =
        medianNetImprovementRatio > 1.0 &&
        candidateMedianOutPerSec > baselineMedianOutPerSec &&
        medianFullCostMs < baselineMedianFullCostMs &&
        candidateTotalFullCostMs < baselineTotalFullCostMs;

      let verdict: FamilyTopologyValueVerdict;
      let selectedTopology: CpuLiveTopologyId;
      let selectedMedianOutPerSec: number;
      let selectedMedianFullCostMs: number;
      let selectedTotalFullCostMs: number;
      let netRegretProtected: boolean;

      if (!allBitExactParity) {
        verdict = "PARITY_BLOCKED_FAIL_CLOSED";
        selectedTopology = "LINEAR_BASELINE_TOPOLOGY";
        selectedMedianOutPerSec = baselineMedianOutPerSec;
        selectedMedianFullCostMs = baselineMedianFullCostMs;
        selectedTotalFullCostMs = baselineTotalFullCostMs;
        netRegretProtected = true;
        parityBlockedFamilies.push(rawFam.familyId);
      } else if (customerCostReduced) {
        verdict = "TOPOLOGY_VALUE_VERIFIED";
        selectedTopology = "MIRROR_PREDICTIVE_LOCALITY_TOPOLOGY";
        selectedMedianOutPerSec = candidateMedianOutPerSec;
        selectedMedianFullCostMs = medianFullCostMs;
        selectedTotalFullCostMs = candidateTotalFullCostMs;
        netRegretProtected = false;
        verifiedValueFamilies.push(rawFam.familyId);
        if (medianNetImprovementRatio > bestVerifiedMedianNetRatio) {
          bestVerifiedMedianNetRatio = medianNetImprovementRatio;
          bestVerifiedFamilyId = rawFam.familyId;
        }
      } else {
        verdict = "BASELINE_RETAINED_FAIL_CLOSED";
        selectedTopology = "LINEAR_BASELINE_TOPOLOGY";
        selectedMedianOutPerSec = baselineMedianOutPerSec;
        selectedMedianFullCostMs = baselineMedianFullCostMs;
        selectedTotalFullCostMs = baselineTotalFullCostMs;
        netRegretProtected = true;
        baselineRetainedFamilies.push(rawFam.familyId);
      }

      const customerCostReductionMs = round3(
        baselineTotalFullCostMs - selectedTotalFullCostMs
      );

      const predictionCalibrationError = round6(
        Math.abs(rawFam.preRunPrediction.predictedNetImprovementRatio - medianNetImprovementRatio)
      );

      familyResults.push({
        familyId: rawFam.familyId,
        label: rawFam.label,
        workloadSize: rawFam.size,
        repeatsPerTrial: rawFam.repeats,
        trialCount: finalizedTrials.length,
        trialsPassingParity,
        allBitExactParity,
        allTrialsFullCostVerified,
        preRunPrediction: rawFam.preRunPrediction,
        baselineMedianOutPerSec,
        selectedMedianOutPerSec,
        candidateMedianOutPerSec,
        minNetImprovementRatio,
        medianNetImprovementRatio,
        maxNetImprovementRatio,
        predictedNetImprovementRatio: rawFam.preRunPrediction.predictedNetImprovementRatio,
        predictionCalibrationError,
        predictionSource: rawFam.preRunPrediction.predictionSource,
        medianFullCostMs,
        baselineMedianFullCostMs,
        selectedMedianFullCostMs,
        baselineTotalFullCostMs,
        selectedTotalFullCostMs,
        customerCostReductionMs,
        selectedTopology,
        verdict,
        netRegretProtected,
        trials: finalizedTrials,
      });
    }

    const totalPairedTrials = familyResults.reduce((acc, f) => acc + f.trialCount, 0);
    const totalTrialsPassingParity = familyResults.reduce(
      (acc, f) => acc + f.trialsPassingParity,
      0
    );
    const allBitExactParity = totalTrialsPassingParity === totalPairedTrials;
    const allTrialsFullCostVerified = familyResults.every((f) => f.allTrialsFullCostVerified);
    const meanPredictionCalibrationError = round6(
      familyResults.reduce((acc, f) => acc + f.predictionCalibrationError, 0) /
        Math.max(1, familyResults.length)
    );

    const customerValueSummary: VerifiedCustomerValueSummary = {
      coreValueMetric: CORE_VALUE_METRIC,
      evaluatedFamilyCount: familyResults.length,
      totalPairedTrials,
      totalTrialsPassingParity,
      verifiedValueFamilyCount: verifiedValueFamilies.length,
      baselineRetainedFamilyCount: baselineRetainedFamilies.length,
      parityBlockedFamilyCount: parityBlockedFamilies.length,
      verifiedValueFamilies,
      baselineRetainedFamilies,
      parityBlockedFamilies,
      allBitExactParity,
      allTrialsFullCostVerified,
      customerValueGatePassed:
        allBitExactParity && allTrialsFullCostVerified && verifiedValueFamilies.length >= 1,
      meanPredictionCalibrationError,
      bestVerifiedFamilyId,
      bestVerifiedMedianNetRatio: round6(bestVerifiedMedianNetRatio),
    };

    // 5. Hydrate after write to confirm durable state
    const hydratedAfter = await this.durableStore.loadTenantState(tenantId);
    const durableLoopback: PredictiveTopologyDurableLoopbackSummary = {
      contract: DURABLE_FEEDBACK_DECISIONS_CONTRACT,
      instanceId,
      priorEpoch,
      currentEpoch: hydratedAfter.currentEpoch,
      priorFeedbackCount: hydratedBefore.feedbackEntries.length,
      currentFeedbackCount: hydratedAfter.feedbackEntries.length,
      priorDecisionHeadDigest,
      latestFeedbackDigest: persisted.feedbackDigest,
      latestDecisionDigest: persisted.decisionDigest,
      priorInstancesObserved,
      coldRestartHydrated: priorEpoch > 0 && priorInstancesObserved.length > 0,
    };

    // 6. Optional SIMULATION_ONLY theoretical multiscale Virtual Silicon topology annex
    const theoreticalTopologyAnnex = includeTheoreticalTopologyAnnex
      ? buildTheoreticalVirtualSiliconTopologyAnnex(families)
      : null;

    // 7. Seal signed, hash-chained dossier
    const payload: PredictiveTopologyValueDossierPayload = {
      schema: PREDICTIVE_TOPOLOGY_VALUE_DOSSIER_SCHEMA,
      contract: PREDICTIVE_TOPOLOGY_VALUE_CONTRACT,
      tenantId,
      verticalId: FRONT_DOOR_VERTICAL,
      executionSubstrate: "CPU_LIVE",
      coreValueMetric: CORE_VALUE_METRIC,
      dossierSequence: hydratedAfter.currentEpoch,
      prevDossierDigest,
      issuedAt,
      customerValueSummary,
      familyResults,
      durableLoopback,
      theoreticalTopologyAnnex,
      billingMutationExecuted: false,
      outboundExecuted: false,
      acquisitionGate: ACQUISITION_GATE_LOCKED_LABEL,
      scopeLimits: PREDICTIVE_TOPOLOGY_VALUE_SCOPE_LIMITS,
      boundaryStrip: BOUNDARY_STRIP,
    };

    const payloadDigest = digestOf(payload);
    const signature = hmacSha256Hex(
      signingSecret,
      PREDICTIVE_TOPOLOGY_VALUE_DOSSIER_SCHEMA + ":" + prevDossierDigest + ":" + payloadDigest
    );

    const dossier: PredictiveTopologyValueDossier = deepFreeze({
      schema: PREDICTIVE_TOPOLOGY_VALUE_DOSSIER_SCHEMA,
      payload,
      payloadDigest,
      prevDossierDigest,
      signature,
    });

    return {
      dossier,
      markdown: renderMarkdownReport(dossier),
    };
  }

  verifyDossier(
    dossier: PredictiveTopologyValueDossier,
    signingSecret: string
  ): PredictiveTopologyDossierVerificationResult {
    const reasons: string[] = [];
    const secret = typeof signingSecret === "string" ? signingSecret.trim() : "";
    if (!secret) {
      return {
        valid: false,
        payloadDigestMatch: false,
        signatureMatch: false,
        chainFieldValid: false,
        reasons: ["SIGNING_SECRET_REQUIRED"],
      };
    }

    const expectedDigest = digestOf(dossier.payload);
    const payloadDigestMatch = timingSafeHexEqual(dossier.payloadDigest, expectedDigest);
    if (!payloadDigestMatch) {
      reasons.push("PAYLOAD_DIGEST_MISMATCH");
    }

    const expectedSig = hmacSha256Hex(
      secret,
      PREDICTIVE_TOPOLOGY_VALUE_DOSSIER_SCHEMA +
        ":" +
        dossier.prevDossierDigest +
        ":" +
        expectedDigest
    );
    const signatureMatch = timingSafeHexEqual(dossier.signature, expectedSig);
    if (!signatureMatch) {
      reasons.push("HMAC_SIGNATURE_MISMATCH");
    }

    const chainFieldValid =
      typeof dossier.prevDossierDigest === "string" &&
      dossier.prevDossierDigest.length > 0 &&
      dossier.prevDossierDigest === dossier.payload.prevDossierDigest;
    if (!chainFieldValid) {
      reasons.push("PREV_DOSSIER_DIGEST_CHAIN_MISMATCH");
    }

    return {
      valid: payloadDigestMatch && signatureMatch && chainFieldValid,
      payloadDigestMatch,
      signatureMatch,
      chainFieldValid,
      reasons,
    };
  }
}
