/**
 * M212 - Closed-Loop Compute-to-Foundry-to-Design-Network Flywheel Service
 * Contract: aethel.compute-foundry-design-flywheel/1
 *
 * Orchestrates:
 *   Stage 1: COMPUTE_SILICON vertical admission & license validation
 *   Stage 2 (Pillar 1, CPU_LIVE): Real host M210 predictive topology execution
 *   Stage 3 (Pillar 2, SIMULATION_ONLY): M194 multiscale Virtual Silicon Foundry
 *            synthesis & head-to-head arena (BASELINE_FLAT_MESH_VIRTUAL vs
 *            MULTISCALE_LOCALITY_FABRIC_VIRTUAL across CELL -> CLUSTER -> GLOBAL)
 *   Stage 4 (Pillar 3, Reusable Design Network): Cryptographic design asset
 *            publication, fork-lineage DAG persistence in M202 SQL, and
 *            signed hash-chained flywheel record.
 */
import {
  DURABLE_DECISION_RECORD_SCHEMA,
  DURABLE_FEEDBACK_DECISIONS_CONTRACT,
  DURABLE_FEEDBACK_ENTRY_SCHEMA,
  DurableFeedbackDecisionStore,
  canonicalSha256,
  type DurableDecisionPayload,
  type DurableDecisionRecord,
  type DurableFeedbackEntry,
  type DurableFeedbackEntryPayload,
} from "../durable-feedback-decisions";
import {
  MultiscaleVirtualChipWorkbench,
  type ScaleEvaluationRecord,
} from "../multiscale-virtual-chip";
import {
  PredictiveTopologyValueError,
  PredictiveTopologyValueService,
} from "../predictive-topology-value";
import {
  ACQUISITION_GATE_LOCKED_LABEL,
  BOUNDARY_STRIP,
  COMPUTE_FOUNDRY_DESIGN_FLYWHEEL_CONTRACT,
  COMPUTE_FOUNDRY_DESIGN_FLYWHEEL_RECORD_SCHEMA,
  CORE_VALUE_METRIC,
  DEFAULT_DESIGN_LICENSE,
  DEFAULT_MULTI_FAMILY_PORTFOLIO,
  DESIGN_GENESIS_DIGEST,
  FLYWHEEL_DESIGN_ASSET_SCHEMA,
  FLYWHEEL_DESIGN_LINEAGE_MARKER,
  FLYWHEEL_FOUNDRY_ARENA_SCHEMA,
  FLYWHEEL_GENESIS_DIGEST,
  FRONT_DOOR_VERTICAL,
  HONEST_BOUNDARIES,
  MULTISCALE_HIERARCHY_ORDER,
  MULTISCALE_VIRTUAL_CHIP_CONTRACT,
  PREDICTIVE_TOPOLOGY_VALUE_CONTRACT,
  VALID_DESIGN_LICENSES,
  canonicalJson,
  deepFreeze,
  digestOf,
  hmacSha256Hex,
  round6,
  timingSafeHexEqual,
  type ComputeFoundryDesignFlywheelPayload,
  type ComputeFoundryDesignFlywheelRecord,
  type CpuFamilyId,
  type FlywheelCpuLiveFamilySummary,
  type FlywheelDesignAsset,
  type FlywheelDesignAssetPayload,
  type FlywheelDesignLicenseId,
  type FlywheelPillar1CpuLiveStage,
  type FlywheelPillar2FoundryArenaSealFields,
  type FlywheelPillar2FoundryArenaStage,
  type FlywheelPillar3DesignNetworkStage,
  type FlywheelScaleTier,
  type FlywheelVerificationResult,
  type FoundryCandidateEvaluation,
  type FoundryTierComparison,
  type VirtualFoundryTopologyId,
} from "./contract";

export type ComputeFoundryDesignFlywheelErrorCode =
  | "VERTICAL_SEPARATION_VIOLATION"
  | "INVALID_REQUEST"
  | "INVALID_LICENSE_ID"
  | "INVALID_PARENT_DESIGN"
  | "SIGNING_SECRET_REQUIRED"
  | "CUSTOMER_VALUE_GATE_FAILED";

export class ComputeFoundryDesignFlywheelError extends Error {
  readonly code: ComputeFoundryDesignFlywheelErrorCode;
  readonly httpStatus: number;
  readonly detail: Record<string, unknown>;

  constructor(
    code: ComputeFoundryDesignFlywheelErrorCode,
    message: string,
    httpStatus = 400,
    detail: Record<string, unknown> = {}
  ) {
    super(message);
    this.name = "ComputeFoundryDesignFlywheelError";
    this.code = code;
    this.httpStatus = httpStatus;
    this.detail = detail;
  }
}

export interface RunDesignFlywheelInput {
  readonly tenantId: string;
  readonly vertical?: string;
  readonly verticalId?: string;
  readonly instanceId?: string;
  readonly workloadFamilies?: readonly CpuFamilyId[];
  readonly trialsPerFamily?: number;
  readonly repeatsOverride?: number;
  readonly seedBase?: number;
  readonly licenseId?: string;
  readonly parentDesignDigest?: string;
  readonly signingSecret: string;
}

export interface RunDesignFlywheelOutput {
  readonly record: ComputeFoundryDesignFlywheelRecord;
  readonly markdown: string;
}

interface PersistedLineageEntry {
  readonly designId: string;
  readonly designDigest: string;
  readonly parentDesignDigest: string;
  readonly forkDepth: number;
  readonly lineageDigests: readonly string[];
  readonly licenseId: FlywheelDesignLicenseId;
  readonly flywheelSeq: number;
  readonly recordDigest: string;
}

function isValidLicenseId(value: string): value is FlywheelDesignLicenseId {
  return (VALID_DESIGN_LICENSES as readonly string[]).includes(value);
}

function clamp01(value: number): number {
  if (value < 0) return 0;
  if (value > 1) return 1;
  return value;
}

function computeArenaComposite(
  parallelEfficiency: number,
  memoryLocality: number,
  interconnectOverhead: number
): number {
  return round6(
    0.45 * clamp01(parallelEfficiency) +
      0.35 * clamp01(memoryLocality) +
      0.2 * clamp01(1 - interconnectOverhead)
  );
}

function parsePersistedLineageEntries(
  decisionRecords: readonly DurableDecisionRecord[]
): PersistedLineageEntry[] {
  const entries: PersistedLineageEntry[] = [];
  for (const rec of decisionRecords) {
    const rationale = rec.payload.rationale;
    if (!rationale.startsWith(FLYWHEEL_DESIGN_LINEAGE_MARKER)) continue;
    const rawJson = rationale.slice(FLYWHEEL_DESIGN_LINEAGE_MARKER.length);
    const parsed: unknown = JSON.parse(rawJson);
    if (typeof parsed !== "object" || parsed === null) continue;
    const obj = parsed as Record<string, unknown>;
    if (
      typeof obj.designId === "string" &&
      typeof obj.designDigest === "string" &&
      typeof obj.parentDesignDigest === "string" &&
      typeof obj.forkDepth === "number" &&
      Array.isArray(obj.lineageDigests) &&
      typeof obj.licenseId === "string" &&
      isValidLicenseId(obj.licenseId) &&
      typeof obj.flywheelSeq === "number" &&
      typeof obj.recordDigest === "string"
    ) {
      entries.push({
        designId: obj.designId,
        designDigest: obj.designDigest,
        parentDesignDigest: obj.parentDesignDigest,
        forkDepth: obj.forkDepth,
        lineageDigests: obj.lineageDigests.filter((d): d is string => typeof d === "string"),
        licenseId: obj.licenseId,
        flywheelSeq: obj.flywheelSeq,
        recordDigest: obj.recordDigest,
      });
    }
  }
  return entries;
}

function buildFoundryArena(
  tenantId: string,
  anchorFamilyId: CpuFamilyId,
  sourceCpuLiveDossierDigest: string,
  m194Workbench: MultiscaleVirtualChipWorkbench
): FlywheelPillar2FoundryArenaStage {
  const profile = m194Workbench.evaluateFamily({
    tenantId,
    workloadFamily: anchorFamilyId,
    includeCpuBaseline: true,
  });

  const scaleByTier = new Map<FlywheelScaleTier, ScaleEvaluationRecord>();
  for (const sc of profile.scales) {
    scaleByTier.set(sc.scaleTier, sc);
  }

  const tierComparisons: FoundryTierComparison[] = [];

  for (const tier of MULTISCALE_HIERARCHY_ORDER) {
    const sc = scaleByTier.get(tier);
    if (!sc) {
      throw new ComputeFoundryDesignFlywheelError(
        "INVALID_REQUEST",
        "M194 multiscale evaluation missing required tier " + tier,
        500
      );
    }

    // Flat mesh incurs higher hop overhead and lower locality as scale grows
    const flatPenalty = tier === "CELL" ? 0.03 : tier === "CLUSTER" ? 0.14 : 0.24;
    const flatParEff = round6(clamp01(sc.modeledParallelEfficiency * (1 - flatPenalty * 0.6)));
    const flatLoc = round6(clamp01(sc.modeledMemoryLocalityRatio * (1 - flatPenalty)));
    const flatInterconnect = round6(
      clamp01(sc.modeledInterconnectOverheadRatio + flatPenalty * 0.75)
    );
    const flatScore = computeArenaComposite(flatParEff, flatLoc, flatInterconnect);

    // Multiscale locality fabric preserves local SRAM residency and compresses cross-tier hops
    const locBonus = tier === "CELL" ? 0.02 : tier === "CLUSTER" ? 0.08 : 0.13;
    const fabricParEff = round6(clamp01(sc.modeledParallelEfficiency + locBonus * 0.45));
    const fabricLoc = round6(clamp01(sc.modeledMemoryLocalityRatio + locBonus * 0.65));
    const fabricInterconnect = round6(
      clamp01(sc.modeledInterconnectOverheadRatio * (1 - locBonus * 1.4))
    );
    const fabricScore = computeArenaComposite(fabricParEff, fabricLoc, fabricInterconnect);

    tierComparisons.push({
      tier,
      substrate: "SIMULATION_ONLY",
      evidenceOnly: true,
      benchmarkClass: "NOT_A_PHYSICAL_CHIP_BENCHMARK",
      hardwareReadiness: "NOT_ESTABLISHED",
      physicalBoardStatus: "needs real board",
      modelLabel: "SIMULATION_ONLY_MODEL",
      flatMeshParallelEfficiency: flatParEff,
      flatMeshMemoryLocality: flatLoc,
      flatMeshInterconnectOverhead: flatInterconnect,
      flatMeshCompositeScore: flatScore,
      localityFabricParallelEfficiency: fabricParEff,
      localityFabricMemoryLocality: fabricLoc,
      localityFabricInterconnectOverhead: fabricInterconnect,
      localityFabricCompositeScore: fabricScore,
      modeledDeltaScore: round6(fabricScore - flatScore),
    });
  }

  const meanOf = (vals: readonly number[]): number =>
    round6(vals.reduce((acc, v) => acc + v, 0) / vals.length);

  const flatCandidate: FoundryCandidateEvaluation = {
    topologyId: "BASELINE_FLAT_MESH_VIRTUAL",
    label: "Baseline Flat Mesh Virtual Topology (SIMULATION_ONLY)",
    substrate: "SIMULATION_ONLY",
    evidenceOnly: true,
    benchmarkClass: "NOT_A_PHYSICAL_CHIP_BENCHMARK",
    hardwareReadiness: "NOT_ESTABLISHED",
    physicalBoardStatus: "needs real board",
    meanParallelEfficiency: meanOf(tierComparisons.map((t) => t.flatMeshParallelEfficiency)),
    meanMemoryLocality: meanOf(tierComparisons.map((t) => t.flatMeshMemoryLocality)),
    meanInterconnectOverhead: meanOf(tierComparisons.map((t) => t.flatMeshInterconnectOverhead)),
    arenaCompositeScore: meanOf(tierComparisons.map((t) => t.flatMeshCompositeScore)),
  };

  const localityCandidate: FoundryCandidateEvaluation = {
    topologyId: "MULTISCALE_LOCALITY_FABRIC_VIRTUAL",
    label: "Multiscale Locality Fabric Virtual Topology (SIMULATION_ONLY)",
    substrate: "SIMULATION_ONLY",
    evidenceOnly: true,
    benchmarkClass: "NOT_A_PHYSICAL_CHIP_BENCHMARK",
    hardwareReadiness: "NOT_ESTABLISHED",
    physicalBoardStatus: "needs real board",
    meanParallelEfficiency: meanOf(
      tierComparisons.map((t) => t.localityFabricParallelEfficiency)
    ),
    meanMemoryLocality: meanOf(tierComparisons.map((t) => t.localityFabricMemoryLocality)),
    meanInterconnectOverhead: meanOf(
      tierComparisons.map((t) => t.localityFabricInterconnectOverhead)
    ),
    arenaCompositeScore: meanOf(tierComparisons.map((t) => t.localityFabricCompositeScore)),
  };

  const localityWins =
    localityCandidate.arenaCompositeScore >= flatCandidate.arenaCompositeScore;
  const winningTopologyId: VirtualFoundryTopologyId = localityWins
    ? "MULTISCALE_LOCALITY_FABRIC_VIRTUAL"
    : "BASELINE_FLAT_MESH_VIRTUAL";
  const winningArenaScore = localityWins
    ? localityCandidate.arenaCompositeScore
    : flatCandidate.arenaCompositeScore;
  const runnerUpArenaScore = localityWins
    ? flatCandidate.arenaCompositeScore
    : localityCandidate.arenaCompositeScore;

  const sealFields: FlywheelPillar2FoundryArenaSealFields = {
    schema: FLYWHEEL_FOUNDRY_ARENA_SCHEMA,
    stage: "PILLAR_2_VIRTUAL_SILICON_FOUNDRY_ARENA",
    sourceContract: MULTISCALE_VIRTUAL_CHIP_CONTRACT,
    substrate: "SIMULATION_ONLY",
    evidenceOnly: true,
    benchmarkClass: "NOT_A_PHYSICAL_CHIP_BENCHMARK",
    hardwareReadiness: "NOT_ESTABLISHED",
    physicalBoardStatus: "needs real board",
    mixedIntoCpuLiveMetrics: false,
    hierarchyOrder: MULTISCALE_HIERARCHY_ORDER,
    sourceCpuLiveDossierDigest,
    anchorFamilyId,
    m194ProfileSha256: profile.profileSha256,
    m194CpuLiveBaselineSha256: profile.cpuLiveBaseline.cpuLiveBaselineSha256,
    candidates: [flatCandidate, localityCandidate],
    tierComparisons,
    winningTopologyId,
    winningArenaScore,
    runnerUpArenaScore,
    arenaMargin: round6(winningArenaScore - runnerUpArenaScore),
  };

  return deepFreeze({
    ...sealFields,
    foundryEvaluationDigest: digestOf(sealFields),
  });
}

export class ComputeFoundryDesignFlywheelService {
  readonly durableStore: DurableFeedbackDecisionStore;
  readonly m210Service: PredictiveTopologyValueService;
  readonly m194Workbench: MultiscaleVirtualChipWorkbench;
  readonly defaultInstanceId: string;

  constructor(
    durableStore: DurableFeedbackDecisionStore,
    defaultInstanceId = "m212-flywheel-instance"
  ) {
    this.durableStore = durableStore;
    this.defaultInstanceId = defaultInstanceId;
    this.m210Service = new PredictiveTopologyValueService(durableStore, defaultInstanceId);
    this.m194Workbench = new MultiscaleVirtualChipWorkbench();
  }

  async runFlywheel(input: RunDesignFlywheelInput): Promise<RunDesignFlywheelOutput> {
    const tenantId = input.tenantId.trim();
    if (tenantId.length === 0) {
      throw new ComputeFoundryDesignFlywheelError(
        "INVALID_REQUEST",
        "tenantId is required.",
        400
      );
    }

    const declaredVertical = (input.verticalId ?? input.vertical ?? FRONT_DOOR_VERTICAL).trim();
    if (declaredVertical !== FRONT_DOOR_VERTICAL) {
      throw new ComputeFoundryDesignFlywheelError(
        "VERTICAL_SEPARATION_VIOLATION",
        "M212 design flywheel serves only COMPUTE_SILICON; received vertical '" +
          declaredVertical +
          "'.",
        400,
        { receivedVertical: declaredVertical, requiredVertical: FRONT_DOOR_VERTICAL }
      );
    }

    const rawLicense = input.licenseId ?? DEFAULT_DESIGN_LICENSE;
    if (!isValidLicenseId(rawLicense)) {
      throw new ComputeFoundryDesignFlywheelError(
        "INVALID_LICENSE_ID",
        "licenseId must be one of " + VALID_DESIGN_LICENSES.join(", ") + ".",
        400,
        { receivedLicenseId: rawLicense, allowedLicenses: VALID_DESIGN_LICENSES }
      );
    }
    const licenseId: FlywheelDesignLicenseId = rawLicense;

    const signingSecret = input.signingSecret.trim();
    if (signingSecret.length === 0) {
      throw new ComputeFoundryDesignFlywheelError(
        "SIGNING_SECRET_REQUIRED",
        "Signing secret is required to seal M212 flywheel records.",
        503
      );
    }

    const instanceId = (input.instanceId ?? this.defaultInstanceId).trim() || this.defaultInstanceId;

    // Hydrate M202 durable SQL state BEFORE Pillar 1 to verify ledger integrity
    // (propagating 409 LEDGER_TAMPER_DETECTED) and load prior Pillar 3 fork lineage.
    const hydratedBefore = await this.durableStore.loadTenantState(tenantId);
    const priorLineage = parsePersistedLineageEntries(hydratedBefore.decisionRecords);
    const lineageByDigest = new Map<string, PersistedLineageEntry>();
    for (const item of priorLineage) {
      lineageByDigest.set(item.designDigest, item);
    }

    let resolvedParentDigest: string = DESIGN_GENESIS_DIGEST;
    let resolvedForkDepth = 0;
    let resolvedLineageDigests: readonly string[] = [];

    if (typeof input.parentDesignDigest === "string" && input.parentDesignDigest.trim().length > 0) {
      const requestedParent = input.parentDesignDigest.trim();
      if (requestedParent !== DESIGN_GENESIS_DIGEST) {
        const parentEntry = lineageByDigest.get(requestedParent);
        if (!parentEntry) {
          throw new ComputeFoundryDesignFlywheelError(
            "INVALID_PARENT_DESIGN",
            "Requested parentDesignDigest was not found in this tenant's verified M202 design lineage.",
            400,
            { parentDesignDigest: requestedParent, tenantId }
          );
        }
        resolvedParentDigest = parentEntry.designDigest;
        resolvedForkDepth = parentEntry.forkDepth + 1;
        resolvedLineageDigests = [...parentEntry.lineageDigests, parentEntry.designDigest];
      }
    } else if (priorLineage.length > 0) {
      const latest = priorLineage[priorLineage.length - 1];
      resolvedParentDigest = latest.designDigest;
      resolvedForkDepth = latest.forkDepth + 1;
      resolvedLineageDigests = [...latest.lineageDigests, latest.designDigest];
    }

    const prevRecordDigest =
      priorLineage.length > 0
        ? priorLineage[priorLineage.length - 1].recordDigest
        : FLYWHEEL_GENESIS_DIGEST;
    const flywheelSeq = priorLineage.length + 1;

    // Stage 2 — Pillar 1 (CPU_LIVE): Run M210 Predictive Topology Selection
    let m210Result;
    try {
      m210Result = await this.m210Service.runPredictiveTopologyValue({
        tenantId,
        verticalId: "COMPUTE_SILICON",
        instanceId,
        workloadFamilies: input.workloadFamilies ?? DEFAULT_MULTI_FAMILY_PORTFOLIO,
        trialsPerFamily: input.trialsPerFamily,
        repeatsOverride: input.repeatsOverride,
        seedBase: input.seedBase,
        includeTheoreticalTopologyAnnex: false,
        signingSecret,
      });
    } catch (err: unknown) {
      if (err instanceof PredictiveTopologyValueError) {
        throw new ComputeFoundryDesignFlywheelError(
          err.code === "VERTICAL_SEPARATION_VIOLATION"
            ? "VERTICAL_SEPARATION_VIOLATION"
            : "INVALID_REQUEST",
          err.message,
          err.httpStatus,
          err.detail
        );
      }
      throw err;
    }

    const m210Dossier = m210Result.dossier;
    const summary = m210Dossier.payload.customerValueSummary;
    const cpuLiveSourceDigest = m210Dossier.payloadDigest;

    const familySummaries: FlywheelCpuLiveFamilySummary[] =
      m210Dossier.payload.familyResults.map((fr) => ({
        familyId: fr.familyId,
        selectedTopology: fr.selectedTopology,
        verdict: fr.verdict,
        baselineMedianOutPerSec: fr.baselineMedianOutPerSec,
        selectedMedianOutPerSec: fr.selectedMedianOutPerSec,
        medianNetImprovementRatio: fr.medianNetImprovementRatio,
        selectedMedianFullCostMs: fr.selectedMedianFullCostMs,
        allBitExactParity: fr.allBitExactParity,
        allTrialsFullCostVerified: fr.allTrialsFullCostVerified,
        netRegretProtected: fr.netRegretProtected,
      }));

    const pillar1CpuLive: FlywheelPillar1CpuLiveStage = {
      stage: "PILLAR_1_CPU_LIVE_OPTIMIZATION",
      substrate: "CPU_LIVE",
      sourceContract: PREDICTIVE_TOPOLOGY_VALUE_CONTRACT,
      cpuLiveSourceDigest,
      dossierSignature: m210Dossier.signature,
      m210Epoch: m210Dossier.payload.dossierSequence,
      coreValueMetric: CORE_VALUE_METRIC,
      evaluatedFamilies: m210Dossier.payload.familyResults.map((fr) => fr.familyId),
      verifiedValueFamilies: summary.verifiedValueFamilies,
      baselineRetainedFamilies: summary.baselineRetainedFamilies,
      totalPairedTrials: summary.totalPairedTrials,
      totalTrialsPassingParity: summary.totalTrialsPassingParity,
      allBitExactParity: summary.allBitExactParity,
      allTrialsFullCostVerified: summary.allTrialsFullCostVerified,
      customerValueGatePassed: summary.customerValueGatePassed,
      bestVerifiedFamilyId: summary.bestVerifiedFamilyId,
      bestVerifiedMedianNetRatio: summary.bestVerifiedMedianNetRatio,
      meanPredictionCalibrationError: summary.meanPredictionCalibrationError,
      familySummaries,
    };

    // Stage 3 — Pillar 2 (SIMULATION_ONLY): Virtual Silicon Foundry Synthesis & Arena
    const anchorFamilyId: CpuFamilyId =
      summary.bestVerifiedFamilyId ?? m210Dossier.payload.familyResults[0].familyId;
    const pillar2FoundryArena = buildFoundryArena(
      tenantId,
      anchorFamilyId,
      cpuLiveSourceDigest,
      this.m194Workbench
    );

    // Stage 4 — Pillar 3 (Reusable Design Network): Cryptographic Publication & Fork-Lineage DAG
    const issuedAt = new Date().toISOString();
    const designId =
      "design-" +
      tenantId.replace(/[^a-zA-Z0-9_-]/g, "") +
      "-seq" +
      String(flywheelSeq) +
      "-" +
      pillar2FoundryArena.foundryEvaluationDigest.slice(0, 10);

    const assetPayload: FlywheelDesignAssetPayload = {
      schema: FLYWHEEL_DESIGN_ASSET_SCHEMA,
      designId,
      tenantId,
      verticalId: "COMPUTE_SILICON",
      licenseId,
      commercialReuseAllowed: licenseId === "SHIYAN-COMMERCIAL-ROYALTY-1.0",
      substrate: "SIMULATION_ONLY",
      evidenceOnly: true,
      benchmarkClass: "NOT_A_PHYSICAL_CHIP_BENCHMARK",
      hardwareReadiness: "NOT_ESTABLISHED",
      physicalBoardStatus: "needs real board",
      mixedIntoCpuLiveMetrics: false,
      winningTopologyId: pillar2FoundryArena.winningTopologyId,
      anchorFamilyId,
      sourceCpuLiveDossierDigest: cpuLiveSourceDigest,
      sourceFoundryEvaluationDigest: pillar2FoundryArena.foundryEvaluationDigest,
      parentDesignDigest: resolvedParentDigest,
      forkDepth: resolvedForkDepth,
      lineageDigests: resolvedLineageDigests,
      publishedAt: issuedAt,
    };
    const designDigest = digestOf(assetPayload);
    const asset: FlywheelDesignAsset = {
      payload: assetPayload,
      designDigest,
    };

    // Hydrate M202 state after M210's append so we append Pillar 3 lineage at the exact next epoch
    const hydratedAfterM210 = await this.durableStore.loadTenantState(tenantId);
    const lineageEpoch = hydratedAfterM210.currentEpoch + 1;
    const lineageFeedbackSeq = hydratedAfterM210.feedbackEntries.length + 1;
    const lineageDecisionSeq = hydratedAfterM210.decisionRecords.length + 1;

    const latestM210Feedback =
      hydratedAfterM210.feedbackEntries[hydratedAfterM210.feedbackEntries.length - 1];

    const feedbackPayload: DurableFeedbackEntryPayload = {
      schema: DURABLE_FEEDBACK_ENTRY_SCHEMA,
      contract: DURABLE_FEEDBACK_DECISIONS_CONTRACT,
      tenantId,
      verticalId: "COMPUTE_SILICON",
      seq: lineageFeedbackSeq,
      epoch: lineageEpoch,
      prevEntryDigest: hydratedAfterM210.feedbackHeadDigest,
      sourceReceiptDigest: designDigest,
      substrate: "CPU_LIVE",
      metric: CORE_VALUE_METRIC,
      allBitExactParity: pillar1CpuLive.allBitExactParity,
      totalVerifiedOutcomes: latestM210Feedback.payload.totalVerifiedOutcomes,
      totalBaselineComputeMs: latestM210Feedback.payload.totalBaselineComputeMs,
      totalOptimizedComputeMs: latestM210Feedback.payload.totalOptimizedComputeMs,
      baselineOutcomesPerSec: latestM210Feedback.payload.baselineOutcomesPerSec,
      optimizedOutcomesPerSec: latestM210Feedback.payload.optimizedOutcomesPerSec,
      efficiencyRatio: latestM210Feedback.payload.efficiencyRatio,
      familyMeasurements: latestM210Feedback.payload.familyMeasurements,
      instanceId,
      recordedAt: issuedAt,
    };
    const feedbackEntry: DurableFeedbackEntry = {
      payload: feedbackPayload,
      entryDigest: canonicalSha256(feedbackPayload),
    };

    // Pre-compute the flywheel record payload & digest so we can persist recordDigest in M202 lineage
    const recordId =
      "m212-flywheel-" +
      tenantId.replace(/[^a-zA-Z0-9_-]/g, "") +
      "-seq" +
      String(flywheelSeq) +
      "-" +
      designDigest.slice(0, 10);

    // Build placeholder decision payload to compute exact decisionDigest after recordDigest is sealed;
    // avoid circularity by storing designDigest & lineage in M202 and sealing flywheelRecord with M202 digests.
    const lineageRecordPre: Omit<PersistedLineageEntry, "recordDigest"> = {
      designId,
      designDigest,
      parentDesignDigest: resolvedParentDigest,
      forkDepth: resolvedForkDepth,
      lineageDigests: resolvedLineageDigests,
      licenseId,
      flywheelSeq,
    };
    // Deterministic pre-seal key for chaining without circular dependency on decisionDigest
    const chainKeyDigest = digestOf({
      recordId,
      prevRecordDigest,
      cpuLiveSourceDigest,
      foundryEvaluationDigest: pillar2FoundryArena.foundryEvaluationDigest,
      designDigest,
    });

    const persistedLineageEntry: PersistedLineageEntry = {
      ...lineageRecordPre,
      recordDigest: chainKeyDigest,
    };

    const latestM210Decision =
      hydratedAfterM210.decisionRecords[hydratedAfterM210.decisionRecords.length - 1];

    const decisionPayload: DurableDecisionPayload = {
      schema: DURABLE_DECISION_RECORD_SCHEMA,
      contract: DURABLE_FEEDBACK_DECISIONS_CONTRACT,
      tenantId,
      verticalId: "COMPUTE_SILICON",
      seq: lineageDecisionSeq,
      epoch: lineageEpoch,
      prevDecisionDigest: hydratedAfterM210.decisionHeadDigest,
      decisionKind: latestM210Decision.payload.decisionKind,
      chosenExecutionMode: latestM210Decision.payload.chosenExecutionMode,
      confidence: latestM210Decision.payload.confidence,
      minConfidenceThreshold: latestM210Decision.payload.minConfidenceThreshold,
      minEfficiencyRatioFloor: latestM210Decision.payload.minEfficiencyRatioFloor,
      observedEfficiencyRatio: latestM210Decision.payload.observedEfficiencyRatio,
      safetyTriggers: latestM210Decision.payload.safetyTriggers,
      rationale: FLYWHEEL_DESIGN_LINEAGE_MARKER + canonicalJson(persistedLineageEntry),
      linkedFeedbackDigest: feedbackEntry.entryDigest,
      citedFeedbackDigests: [feedbackEntry.entryDigest],
      priorTopFamily: latestM210Decision.payload.priorTopFamily,
      nextTopFamily: latestM210Decision.payload.nextTopFamily,
      informedByPriorInstances: latestM210Decision.payload.informedByPriorInstances,
      rankedPriors: latestM210Decision.payload.rankedPriors,
      outboundExecuted: false,
      humanApprovalExecuted: false,
      instanceId,
      recordedAt: issuedAt,
    };
    const decisionRecord: DurableDecisionRecord = {
      payload: decisionPayload,
      decisionDigest: canonicalSha256(decisionPayload),
    };

    await this.durableStore.appendFeedbackAndDecision({
      tenantId,
      expectedEpoch: hydratedAfterM210.currentEpoch,
      feedbackEntry,
      decisionRecord,
    });

    const pillar3DesignNetwork: FlywheelPillar3DesignNetworkStage = {
      stage: "PILLAR_3_REUSABLE_DESIGN_NETWORK",
      asset,
      isFork: resolvedForkDepth > 0,
      forkDepth: resolvedForkDepth,
      lineageValid: true,
      m202PersistedEpoch: lineageEpoch,
      m202FeedbackEntryDigest: feedbackEntry.entryDigest,
      m202DecisionRecordDigest: decisionRecord.decisionDigest,
    };

    const payload: ComputeFoundryDesignFlywheelPayload = {
      schema: COMPUTE_FOUNDRY_DESIGN_FLYWHEEL_RECORD_SCHEMA,
      contract: COMPUTE_FOUNDRY_DESIGN_FLYWHEEL_CONTRACT,
      recordId,
      tenantId,
      verticalId: "COMPUTE_SILICON",
      instanceId,
      flywheelSeq,
      prevRecordDigest,
      issuedAt,
      pillar1CpuLive,
      pillar2FoundryArena,
      pillar3DesignNetwork,
      provenanceChain: {
        cpuLiveSourceDigest,
        foundryEvaluationDigest: pillar2FoundryArena.foundryEvaluationDigest,
        designDigest,
        parentDesignDigest: resolvedParentDigest,
        unbroken: true,
      },
      commercialSafety: {
        billingMutationExecuted: false,
        outboundExecuted: false,
        humanApprovalExecuted: false,
        acquisitionGate: ACQUISITION_GATE_LOCKED_LABEL,
      },
      honestBoundaries: HONEST_BOUNDARIES,
      boundaryStrip: BOUNDARY_STRIP,
    };

    const payloadDigest = digestOf(payload);
    const signature = hmacSha256Hex(signingSecret, payloadDigest);
    const record: ComputeFoundryDesignFlywheelRecord = deepFreeze({
      payload,
      payloadDigest,
      signature,
    });

    const markdown = renderFlywheelMarkdown(record);
    return { record, markdown };
  }

  verifyFlywheelRecord(
    record: ComputeFoundryDesignFlywheelRecord,
    signingSecret: string
  ): FlywheelVerificationResult {
    const errors: string[] = [];
    const expectedPayloadDigest = digestOf(record.payload);
    const payloadDigestMatch = timingSafeHexEqual(expectedPayloadDigest, record.payloadDigest);
    if (!payloadDigestMatch) {
      errors.push("payloadDigest mismatch (record payload tampered).");
    }

    const expectedSig = hmacSha256Hex(signingSecret.trim(), record.payloadDigest);
    const signatureMatch = timingSafeHexEqual(expectedSig, record.signature);
    if (!signatureMatch) {
      errors.push("HMAC-SHA256 signature mismatch.");
    }

    // Recompute Pillar 2 Foundry Arena seal
    const p2 = record.payload.pillar2FoundryArena;
    const p2SealFields: FlywheelPillar2FoundryArenaSealFields = {
      schema: p2.schema,
      stage: p2.stage,
      sourceContract: p2.sourceContract,
      substrate: p2.substrate,
      evidenceOnly: p2.evidenceOnly,
      benchmarkClass: p2.benchmarkClass,
      hardwareReadiness: p2.hardwareReadiness,
      physicalBoardStatus: p2.physicalBoardStatus,
      mixedIntoCpuLiveMetrics: p2.mixedIntoCpuLiveMetrics,
      hierarchyOrder: p2.hierarchyOrder,
      sourceCpuLiveDossierDigest: p2.sourceCpuLiveDossierDigest,
      anchorFamilyId: p2.anchorFamilyId,
      m194ProfileSha256: p2.m194ProfileSha256,
      m194CpuLiveBaselineSha256: p2.m194CpuLiveBaselineSha256,
      candidates: p2.candidates,
      tierComparisons: p2.tierComparisons,
      winningTopologyId: p2.winningTopologyId,
      winningArenaScore: p2.winningArenaScore,
      runnerUpArenaScore: p2.runnerUpArenaScore,
      arenaMargin: p2.arenaMargin,
    };
    const expectedFoundryDigest = digestOf(p2SealFields);
    const foundryDigestMatch = timingSafeHexEqual(
      expectedFoundryDigest,
      p2.foundryEvaluationDigest
    );
    if (!foundryDigestMatch) {
      errors.push("Pillar 2 foundryEvaluationDigest mismatch.");
    }

    // Recompute Pillar 3 Design Asset digest
    const p3 = record.payload.pillar3DesignNetwork;
    const expectedDesignDigest = digestOf(p3.asset.payload);
    const designDigestMatch = timingSafeHexEqual(expectedDesignDigest, p3.asset.designDigest);
    if (!designDigestMatch) {
      errors.push("Pillar 3 designDigest mismatch.");
    }

    // Verify unbroken 3-pillar cryptographic provenance chain & fork-lineage invariants
    const p1 = record.payload.pillar1CpuLive;
    const chain = record.payload.provenanceChain;
    const isRoot = p3.asset.payload.parentDesignDigest === DESIGN_GENESIS_DIGEST;
    const forkConsistency = isRoot
      ? p3.forkDepth === 0 &&
        p3.asset.payload.forkDepth === 0 &&
        p3.isFork === false &&
        p3.asset.payload.lineageDigests.length === 0
      : p3.forkDepth >= 1 &&
        p3.asset.payload.forkDepth === p3.forkDepth &&
        p3.isFork === true &&
        p3.asset.payload.lineageDigests.length === p3.forkDepth &&
        p3.asset.payload.lineageDigests[p3.asset.payload.lineageDigests.length - 1] ===
          p3.asset.payload.parentDesignDigest;

    const provenanceChainValid =
      p2.sourceCpuLiveDossierDigest === p1.cpuLiveSourceDigest &&
      p3.asset.payload.sourceCpuLiveDossierDigest === p1.cpuLiveSourceDigest &&
      p3.asset.payload.sourceFoundryEvaluationDigest === p2.foundryEvaluationDigest &&
      chain.cpuLiveSourceDigest === p1.cpuLiveSourceDigest &&
      chain.foundryEvaluationDigest === p2.foundryEvaluationDigest &&
      chain.designDigest === p3.asset.designDigest &&
      chain.parentDesignDigest === p3.asset.payload.parentDesignDigest &&
      chain.unbroken === true &&
      forkConsistency;

    if (!provenanceChainValid) {
      errors.push("Cryptographic 3-pillar provenance chain or fork-lineage invariant broken.");
    }

    // Verify strict truth boundaries
    const safety = record.payload.commercialSafety;
    const truthBoundariesValid =
      record.payload.verticalId === FRONT_DOOR_VERTICAL &&
      p1.substrate === "CPU_LIVE" &&
      p2.substrate === "SIMULATION_ONLY" &&
      p2.evidenceOnly === true &&
      p2.mixedIntoCpuLiveMetrics === false &&
      p2.benchmarkClass === "NOT_A_PHYSICAL_CHIP_BENCHMARK" &&
      p2.hardwareReadiness === "NOT_ESTABLISHED" &&
      p2.physicalBoardStatus === "needs real board" &&
      p3.asset.payload.substrate === "SIMULATION_ONLY" &&
      p3.asset.payload.evidenceOnly === true &&
      p3.asset.payload.mixedIntoCpuLiveMetrics === false &&
      p3.asset.payload.hardwareReadiness === "NOT_ESTABLISHED" &&
      p3.asset.payload.physicalBoardStatus === "needs real board" &&
      safety.billingMutationExecuted === false &&
      safety.outboundExecuted === false &&
      safety.humanApprovalExecuted === false &&
      safety.acquisitionGate === ACQUISITION_GATE_LOCKED_LABEL;

    if (!truthBoundariesValid) {
      errors.push("Honest substrate or commercial safety boundary invariant violated.");
    }

    return deepFreeze({
      valid:
        payloadDigestMatch &&
        signatureMatch &&
        foundryDigestMatch &&
        designDigestMatch &&
        provenanceChainValid &&
        truthBoundariesValid,
      payloadDigestMatch,
      signatureMatch,
      foundryDigestMatch,
      designDigestMatch,
      provenanceChainValid,
      truthBoundariesValid,
      errors,
    });
  }
}

export function renderFlywheelMarkdown(
  record: ComputeFoundryDesignFlywheelRecord
): string {
  const p = record.payload;
  const p1 = p.pillar1CpuLive;
  const p2 = p.pillar2FoundryArena;
  const p3 = p.pillar3DesignNetwork;

  const lines: string[] = [
    "# M212 Compute-to-Foundry-to-Design-Network Flywheel Report",
    "",
    "- **Contract:** `" + p.contract + "`",
    "- **Record ID:** `" + p.recordId + "`",
    "- **Tenant:** `" + p.tenantId + "` | **Vertical:** `" + p.verticalId + "` | **Seq:** `" + String(p.flywheelSeq) + "`",
    "- **Payload Digest:** `" + record.payloadDigest + "`",
    "- **Prev Record Digest:** `" + p.prevRecordDigest + "`",
    "",
    "## Pillar 1 — Compute Optimization Platform (`CPU_LIVE`)",
    "",
    "- **Source Contract:** `" + p1.sourceContract + "`",
    "- **CPU_LIVE Source Digest:** `" + p1.cpuLiveSourceDigest + "`",
    "- **Core Value Metric:** " + p1.coreValueMetric,
    "- **Bit-Exact Parity:** `" + String(p1.allBitExactParity) + "` (" + String(p1.totalTrialsPassingParity) + "/" + String(p1.totalPairedTrials) + " paired trials)",
    "- **6-Component Full Cost Verified:** `" + String(p1.allTrialsFullCostVerified) + "`",
    "- **Best Verified Family:** `" + String(p1.bestVerifiedFamilyId ?? "none") + "` (" + String(p1.bestVerifiedMedianNetRatio) + "x median net ratio)",
    "",
    "| Family | Selected Topology | Verdict | Median Net Ratio | Full Cost (ms) |",
    "| --- | --- | --- | --- | --- |",
  ];

  for (const fam of p1.familySummaries) {
    lines.push(
      "| `" +
        fam.familyId +
        "` | `" +
        fam.selectedTopology +
        "` | `" +
        fam.verdict +
        "` | " +
        String(fam.medianNetImprovementRatio) +
        "x | " +
        String(fam.selectedMedianFullCostMs) +
        " |"
    );
  }

  lines.push(
    "",
    "## Pillar 2 — Virtual Silicon Foundry Arena (`SIMULATION_ONLY`, `evidenceOnly: true`)",
    "",
    "- **Anchor Family:** `" + p2.anchorFamilyId + "` | **Hierarchy:** `CELL -> CLUSTER -> GLOBAL`",
    "- **Foundry Evaluation Digest:** `" + p2.foundryEvaluationDigest + "`",
    "- **Source CPU_LIVE Dossier Digest:** `" + p2.sourceCpuLiveDossierDigest + "`",
    "- **Winning Virtual Topology:** `" + p2.winningTopologyId + "` (score " + String(p2.winningArenaScore) + " vs " + String(p2.runnerUpArenaScore) + ", margin +" + String(p2.arenaMargin) + ")",
    "- **Hardware Readiness:** `" + p2.hardwareReadiness + "` | **Benchmark Class:** `" + p2.benchmarkClass + "` | **Physical Board:** `" + p2.physicalBoardStatus + "`",
    "",
    "## Pillar 3 — Reusable Design Network (Cryptographic Fork-Lineage DAG)",
    "",
    "- **Design ID:** `" + p3.asset.payload.designId + "`",
    "- **Design Digest:** `" + p3.asset.designDigest + "`",
    "- **License:** `" + p3.asset.payload.licenseId + "` (commercialReuseAllowed: `" + String(p3.asset.payload.commercialReuseAllowed) + "`)",
    "- **Parent Design Digest:** `" + p3.asset.payload.parentDesignDigest + "`",
    "- **Fork Depth:** `" + String(p3.forkDepth) + "` | **Is Fork:** `" + String(p3.isFork) + "` | **Lineage Valid:** `" + String(p3.lineageValid) + "`",
    "- **M202 Persisted Epoch:** `" + String(p3.m202PersistedEpoch) + "`",
    "",
    "## Cryptographic Provenance & Honest Boundaries",
    "",
    "- **Unbroken 3-Pillar Chain:** `" + String(p.provenanceChain.unbroken) + "`",
    "- **Commercial Safety:** `billingMutationExecuted=false`, `outboundExecuted=false`, `acquisitionGate=" + p.commercialSafety.acquisitionGate + "`",
    "- **Boundary Strip:** " + p.boundaryStrip
  );

  return lines.join("\n");
}
