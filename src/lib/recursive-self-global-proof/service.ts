/**
 * M214 - Global Recursive self() Prediction, Advancement & Proof Engine Service
 * Contract: aethel.recursive-self-global-proof/1
 *
 * Stages:
 *   1. COMPUTE_SILICON vertical admission, license, resolution and cycle validation
 *   2. M202 SQL ledger integrity check (409 LEDGER_TAMPER_DETECTED) and prior
 *      recursive self() lineage hydration across cold restarts
 *   3. Memory: read-only M213 HF archive resolution + M211 anonymized verified pool
 *   4. Model: N >= 2 chained M210 CPU_LIVE predictive topology cycles; each cycle
 *      predicts from prior Memory (M211 pool) + Model (prior cycle observed) state
 *   5. Marketplace: M212 Reusable Design Network publication and fork-lineage provenance
 *   6. Seal hash-chained recursive self() cycles anchored to archiveRootDigest and
 *      the Marketplace design provenance digest; persist lineage in M202 SQL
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
  PredictiveTopologyValueError,
  PredictiveTopologyValueService,
} from "../predictive-topology-value";
import {
  HfTopologicalAnchorError,
  resolveHfArchiveReference,
  type HfReadOnlyFetch,
} from "../hf-topological-anchor/service";
import {
  HF_ARCHIVE_RESOLUTION_REQUESTS,
  archiveReferenceSealFields,
} from "../hf-topological-anchor/contract";
import {
  VerifiedExperienceReuseError,
  VerifiedExperienceReuseService,
} from "../verified-experience-reuse";
import {
  ComputeFoundryDesignFlywheelError,
  ComputeFoundryDesignFlywheelService,
} from "../compute-foundry-design-flywheel";
import {
  ACQUISITION_GATE_LOCKED_LABEL,
  BOUNDARY_STRIP,
  COMPUTE_FOUNDRY_DESIGN_FLYWHEEL_CONTRACT,
  CORE_VALUE_METRIC,
  DEFAULT_DESIGN_LICENSE,
  DEFAULT_MULTI_FAMILY_PORTFOLIO,
  DEFAULT_RECURSIVE_CYCLES,
  FRONT_DOOR_VERTICAL,
  HF_DATASET_REPO,
  HF_HUB_PROFILE_URL,
  HF_TOPOLOGICAL_ANCHOR_CONTRACT,
  HONEST_BOUNDARIES,
  MAX_RECURSIVE_CYCLES,
  MEMORY_POOL_PRIOR_WEIGHT,
  MIN_RECURSIVE_CYCLES,
  PREDICTIVE_TOPOLOGY_VALUE_CONTRACT,
  RECURSIVE_SELF_CYCLE_SCHEMA,
  RECURSIVE_SELF_GENESIS_DIGEST,
  RECURSIVE_SELF_GLOBAL_CERTIFICATE_SCHEMA,
  RECURSIVE_SELF_GLOBAL_PROOF_CONTRACT,
  VALID_DESIGN_LICENSES,
  VERIFIED_EXPERIENCE_REUSE_CONTRACT,
  canonicalJson,
  cycleSealFields,
  deepFreeze,
  digestOf,
  hmacSha256Hex,
  omitField,
  round6,
  timingSafeHexEqual,
  type CalibrationTrajectoryStatus,
  type CpuFamilyId,
  type FlywheelDesignLicenseId,
  type HfArchiveResolutionRequest,
  type RecursivePredictionSource,
  type RecursiveSelfCalibrationTrajectory,
  type RecursiveSelfChainSummary,
  type RecursiveSelfCycle,
  type RecursiveSelfCycleSealFields,
  type RecursiveSelfFamilyOutcome,
  type RecursiveSelfFamilyPrediction,
  type RecursiveSelfGlobalCertificate,
  type RecursiveSelfGlobalCertificatePayload,
  type RecursiveSelfMarketplacePillar,
  type RecursiveSelfMemoryPillar,
  type RecursiveSelfModelPillar,
  type RecursiveSelfTriPillarBinding,
  type RecursiveSelfVerificationResult,
  type RecursiveSelfVirtualSiliconAnnex,
  type TheoreticalVirtualSiliconTopologyAnnex,
} from "./contract";

export type RecursiveSelfGlobalErrorCode =
  | "VERTICAL_SEPARATION_VIOLATION"
  | "INVALID_REQUEST"
  | "INVALID_LICENSE_ID"
  | "INVALID_RESOLUTION_MODE"
  | "INVALID_CYCLE_COUNT"
  | "SIGNING_SECRET_REQUIRED"
  | "UPSTREAM_STAGE_FAILED";

export class RecursiveSelfGlobalError extends Error {
  readonly code: RecursiveSelfGlobalErrorCode;
  readonly httpStatus: number;
  readonly detail: Record<string, unknown>;

  constructor(
    code: RecursiveSelfGlobalErrorCode,
    message: string,
    httpStatus = 400,
    detail: Record<string, unknown> = {}
  ) {
    super(message);
    this.name = "RecursiveSelfGlobalError";
    this.code = code;
    this.httpStatus = httpStatus;
    this.detail = detail;
  }
}

export interface RunRecursiveSelfGlobalInput {
  readonly tenantId: string;
  readonly vertical?: string;
  readonly verticalId?: string;
  readonly instanceId?: string;
  readonly workloadFamilies?: readonly CpuFamilyId[];
  readonly trialsPerFamily?: number;
  readonly repeatsOverride?: number;
  readonly seedBase?: number;
  readonly cycles?: number;
  readonly licenseId?: string;
  readonly resolutionMode?: string;
  readonly includeVirtualSiliconAnnex?: boolean;
  readonly signingSecret: string;
}

export interface RunRecursiveSelfGlobalOutput {
  readonly certificate: RecursiveSelfGlobalCertificate;
  readonly markdown: string;
}

export const RECURSIVE_SELF_LINEAGE_MARKER = "M214_RECURSIVE_SELF_GLOBAL:" as const;

interface PersistedRecursiveRunEntry {
  readonly runSeq: number;
  readonly certificateDigest: string;
  readonly prevRunCertificateDigest: string;
  readonly runStartRecursiveSelfDigest: string;
  readonly finalRecursiveSelfDigest: string;
  readonly archiveRootDigest: string;
  readonly cycleCount: number;
  readonly instanceId: string;
}

interface RawCycleRun {
  readonly cycleIndex: number;
  readonly memoryPoolHeadDigest: string;
  readonly modelCpuLiveDossierDigest: string;
  readonly m202EpochBefore: number;
  readonly m202EpochAfter: number;
  readonly predictions: readonly RecursiveSelfFamilyPrediction[];
  readonly outcomes: readonly RecursiveSelfFamilyOutcome[];
  readonly meanCalibrationError: number;
  readonly meanColdModelCalibrationError: number;
  readonly allBitExactParity: boolean;
  readonly allTrialsFullCostVerified: boolean;
  readonly netRegretProtected: boolean;
  readonly totalPairedTrials: number;
  readonly totalTrialsPassingParity: number;
  readonly annexSource: TheoreticalVirtualSiliconTopologyAnnex | null;
}

function isValidLicenseId(value: string): value is FlywheelDesignLicenseId {
  return (VALID_DESIGN_LICENSES as readonly string[]).includes(value);
}

function isResolutionRequest(value: string): value is HfArchiveResolutionRequest {
  return (HF_ARCHIVE_RESOLUTION_REQUESTS as readonly string[]).includes(value);
}

function mean(values: readonly number[]): number {
  if (values.length === 0) return 0;
  return round6(values.reduce((acc, v) => acc + v, 0) / values.length);
}

function mapUpstreamError(err: unknown, stage: string): unknown {
  if (
    err instanceof PredictiveTopologyValueError ||
    err instanceof VerifiedExperienceReuseError ||
    err instanceof ComputeFoundryDesignFlywheelError ||
    err instanceof HfTopologicalAnchorError
  ) {
    const code: RecursiveSelfGlobalErrorCode =
      err.code === "VERTICAL_SEPARATION_VIOLATION"
        ? "VERTICAL_SEPARATION_VIOLATION"
        : err.code === "INVALID_LICENSE_ID"
          ? "INVALID_LICENSE_ID"
          : "UPSTREAM_STAGE_FAILED";
    return new RecursiveSelfGlobalError(code, stage + ": " + err.message, err.httpStatus, {
      stage,
      upstreamCode: err.code,
      ...err.detail,
    });
  }
  return err;
}

function parsePersistedRuns(
  decisionRecords: readonly DurableDecisionRecord[]
): PersistedRecursiveRunEntry[] {
  const entries: PersistedRecursiveRunEntry[] = [];
  for (const rec of decisionRecords) {
    const rationale = rec.payload.rationale;
    if (!rationale.startsWith(RECURSIVE_SELF_LINEAGE_MARKER)) continue;
    const parsed: unknown = JSON.parse(rationale.slice(RECURSIVE_SELF_LINEAGE_MARKER.length));
    if (typeof parsed !== "object" || parsed === null) continue;
    const obj = parsed as Record<string, unknown>;
    if (
      typeof obj.runSeq === "number" &&
      typeof obj.certificateDigest === "string" &&
      typeof obj.prevRunCertificateDigest === "string" &&
      typeof obj.runStartRecursiveSelfDigest === "string" &&
      typeof obj.finalRecursiveSelfDigest === "string" &&
      typeof obj.archiveRootDigest === "string" &&
      typeof obj.cycleCount === "number" &&
      typeof obj.instanceId === "string"
    ) {
      entries.push({
        runSeq: obj.runSeq,
        certificateDigest: obj.certificateDigest,
        prevRunCertificateDigest: obj.prevRunCertificateDigest,
        runStartRecursiveSelfDigest: obj.runStartRecursiveSelfDigest,
        finalRecursiveSelfDigest: obj.finalRecursiveSelfDigest,
        archiveRootDigest: obj.archiveRootDigest,
        cycleCount: obj.cycleCount,
        instanceId: obj.instanceId,
      });
    }
  }
  return entries.sort((a, b) => a.runSeq - b.runSeq);
}

export class RecursiveSelfGlobalProofService {
  readonly durableStore: DurableFeedbackDecisionStore;
  readonly defaultInstanceId: string;
  readonly m210Service: PredictiveTopologyValueService;
  readonly m211Service: VerifiedExperienceReuseService;
  readonly m212Service: ComputeFoundryDesignFlywheelService;
  private readonly fetchImpl?: HfReadOnlyFetch;

  constructor(
    durableStore: DurableFeedbackDecisionStore,
    defaultInstanceId = "m214-recursive-self-instance",
    fetchImpl?: HfReadOnlyFetch
  ) {
    this.durableStore = durableStore;
    this.defaultInstanceId = defaultInstanceId;
    this.fetchImpl = fetchImpl;
    this.m210Service = new PredictiveTopologyValueService(durableStore, defaultInstanceId);
    this.m211Service = new VerifiedExperienceReuseService(durableStore, defaultInstanceId);
    this.m212Service = new ComputeFoundryDesignFlywheelService(durableStore, defaultInstanceId);
  }

  private async runModelCycle(args: {
    readonly tenantId: string;
    readonly instanceId: string;
    readonly cycleIndex: number;
    readonly workloadFamilies?: readonly CpuFamilyId[];
    readonly trialsPerFamily?: number;
    readonly repeatsOverride?: number;
    readonly seedBase?: number;
    readonly includeAnnex: boolean;
    readonly signingSecret: string;
    readonly priorCycleObserved: ReadonlyMap<CpuFamilyId, number>;
  }): Promise<RawCycleRun> {
    const poolBefore = await this.m211Service.loadAnonymizedPoolSnapshot();
    const epochBefore = (await this.durableStore.loadTenantState(args.tenantId)).currentEpoch;

    let m210Result;
    try {
      m210Result = await this.m210Service.runPredictiveTopologyValue({
        tenantId: args.tenantId,
        verticalId: "COMPUTE_SILICON",
        instanceId: args.instanceId,
        workloadFamilies: args.workloadFamilies ?? DEFAULT_MULTI_FAMILY_PORTFOLIO,
        trialsPerFamily: args.trialsPerFamily,
        repeatsOverride: args.repeatsOverride,
        seedBase: args.seedBase,
        includeTheoreticalTopologyAnnex: args.includeAnnex,
        signingSecret: args.signingSecret,
      });
    } catch (err: unknown) {
      throw mapUpstreamError(err, "M210 CPU_LIVE cycle " + String(args.cycleIndex));
    }

    const epochAfter = (await this.durableStore.loadTenantState(args.tenantId)).currentEpoch;
    const dossier = m210Result.dossier;
    const mp = dossier.payload;

    const predictions: RecursiveSelfFamilyPrediction[] = [];
    const outcomes: RecursiveSelfFamilyOutcome[] = [];
    for (const fr of mp.familyResults) {
      const poolMatches = poolBefore.fingerprints.filter((fp) => fp.workloadFamily === fr.familyId);
      let memoryPoolPrior: number | null = null;
      if (poolMatches.length > 0) {
        const samples = poolMatches.reduce((acc, fp) => acc + Math.max(1, fp.sampleCount), 0);
        memoryPoolPrior = round6(
          poolMatches.reduce(
            (acc, fp) => acc + fp.emaNetImprovementRatio * Math.max(1, fp.sampleCount),
            0
          ) / samples
        );
      }
      const priorCycle = args.priorCycleObserved.get(fr.familyId) ?? null;
      const modelPredicted = fr.preRunPrediction.predictedNetImprovementRatio;

      let predicted: number;
      let source: RecursivePredictionSource;
      if (memoryPoolPrior !== null && priorCycle !== null) {
        predicted = round6(
          MEMORY_POOL_PRIOR_WEIGHT * memoryPoolPrior +
            (1 - MEMORY_POOL_PRIOR_WEIGHT) * priorCycle
        );
        source = "MEMORY_AND_PRIOR_CYCLE_COMPOUNDED";
      } else if (priorCycle !== null) {
        predicted = round6(0.8 * priorCycle + 0.2 * modelPredicted);
        source = "PRIOR_CYCLE_MODEL_CALIBRATED";
      } else if (memoryPoolPrior !== null) {
        predicted = round6(
          MEMORY_POOL_PRIOR_WEIGHT * memoryPoolPrior +
            (1 - MEMORY_POOL_PRIOR_WEIGHT) * modelPredicted
        );
        source = "MEMORY_POOL_WARM_START";
      } else {
        predicted = modelPredicted;
        source = "COLD_START_MODEL_MIRROR_SELF";
      }
      const observed = fr.medianNetImprovementRatio;
      predictions.push({
        familyId: fr.familyId,
        recursivePredictionSource: source,
        modelPredictedNetRatio: modelPredicted,
        modelPredictionSource: fr.preRunPrediction.predictionSource,
        memoryPoolPriorNetRatio: memoryPoolPrior,
        priorCycleObservedNetRatio: priorCycle,
        predictedNetImprovementRatio: predicted,
        predictedTopology:
          predicted > 1.0 ? "MIRROR_PREDICTIVE_LOCALITY_TOPOLOGY" : "LINEAR_BASELINE_TOPOLOGY",
        observedMedianNetImprovementRatio: observed,
        calibrationError: round6(Math.abs(predicted - observed)),
        coldModelCalibrationError: fr.predictionCalibrationError,
      });
      outcomes.push({
        familyId: fr.familyId,
        selectedTopology: fr.selectedTopology,
        verdict: fr.verdict,
        baselineMedianOutPerSec: fr.baselineMedianOutPerSec,
        selectedMedianOutPerSec: fr.selectedMedianOutPerSec,
        medianNetImprovementRatio: fr.medianNetImprovementRatio,
        baselineMedianFullCostMs: fr.baselineMedianFullCostMs,
        selectedMedianFullCostMs: fr.selectedMedianFullCostMs,
        allBitExactParity: fr.allBitExactParity,
        allTrialsFullCostVerified: fr.allTrialsFullCostVerified,
        netRegretProtected: fr.netRegretProtected,
      });
    }

    const allParity = outcomes.every((o) => o.allBitExactParity);
    const allFullCost = outcomes.every((o) => o.allTrialsFullCostVerified);
    // Net-regret protection: every family whose candidate failed to amortize full
    // cost (or failed parity) must be served by LINEAR_BASELINE_TOPOLOGY.
    const netRegret = outcomes.every((o) =>
      o.verdict === "TOPOLOGY_VALUE_VERIFIED"
        ? o.medianNetImprovementRatio > 1.0
        : o.selectedTopology === "LINEAR_BASELINE_TOPOLOGY" && o.netRegretProtected
    );

    return {
      cycleIndex: args.cycleIndex,
      memoryPoolHeadDigest: poolBefore.poolHeadDigest,
      modelCpuLiveDossierDigest: dossier.payloadDigest,
      m202EpochBefore: epochBefore,
      m202EpochAfter: epochAfter,
      predictions,
      outcomes,
      meanCalibrationError: mean(predictions.map((p) => p.calibrationError)),
      meanColdModelCalibrationError: mean(predictions.map((p) => p.coldModelCalibrationError)),
      allBitExactParity: allParity && mp.customerValueSummary.allBitExactParity,
      allTrialsFullCostVerified: allFullCost && mp.customerValueSummary.allTrialsFullCostVerified,
      netRegretProtected: netRegret,
      totalPairedTrials: mp.customerValueSummary.totalPairedTrials,
      totalTrialsPassingParity: mp.customerValueSummary.totalTrialsPassingParity,
      annexSource: mp.theoreticalTopologyAnnex,
    };
  }

  async runRecursiveSelfGlobal(
    input: RunRecursiveSelfGlobalInput
  ): Promise<RunRecursiveSelfGlobalOutput> {
    const tenantId = input.tenantId.trim();
    if (tenantId.length === 0) {
      throw new RecursiveSelfGlobalError("INVALID_REQUEST", "tenantId is required.", 400);
    }

    const declaredVertical = (input.verticalId ?? input.vertical ?? FRONT_DOOR_VERTICAL).trim();
    if (declaredVertical !== FRONT_DOOR_VERTICAL) {
      throw new RecursiveSelfGlobalError(
        "VERTICAL_SEPARATION_VIOLATION",
        "M214 recursive self() global proof serves only COMPUTE_SILICON; received vertical '" +
          declaredVertical +
          "'.",
        400,
        { receivedVertical: declaredVertical, requiredVertical: FRONT_DOOR_VERTICAL }
      );
    }

    const rawLicense = input.licenseId ?? DEFAULT_DESIGN_LICENSE;
    if (!isValidLicenseId(rawLicense)) {
      throw new RecursiveSelfGlobalError(
        "INVALID_LICENSE_ID",
        "licenseId must be one of " + VALID_DESIGN_LICENSES.join(", ") + ".",
        400,
        { receivedLicenseId: rawLicense, allowedLicenses: VALID_DESIGN_LICENSES }
      );
    }
    const licenseId: FlywheelDesignLicenseId = rawLicense;

    const rawResolution = input.resolutionMode ?? "DETERMINISTIC_ARCHIVE_SNAPSHOT";
    if (!isResolutionRequest(rawResolution)) {
      throw new RecursiveSelfGlobalError(
        "INVALID_RESOLUTION_MODE",
        "resolutionMode must be one of " + HF_ARCHIVE_RESOLUTION_REQUESTS.join(", ") + ".",
        400,
        { receivedResolutionMode: rawResolution }
      );
    }

    const cycles = input.cycles === undefined ? DEFAULT_RECURSIVE_CYCLES : input.cycles;
    if (
      typeof cycles !== "number" ||
      !Number.isInteger(cycles) ||
      cycles < MIN_RECURSIVE_CYCLES ||
      cycles > MAX_RECURSIVE_CYCLES
    ) {
      throw new RecursiveSelfGlobalError(
        "INVALID_CYCLE_COUNT",
        "cycles must be an integer between " +
          String(MIN_RECURSIVE_CYCLES) +
          " and " +
          String(MAX_RECURSIVE_CYCLES) +
          ".",
        400,
        { receivedCycles: cycles }
      );
    }

    const signingSecret = input.signingSecret.trim();
    if (signingSecret.length === 0) {
      throw new RecursiveSelfGlobalError(
        "SIGNING_SECRET_REQUIRED",
        "Signing secret is required to seal M214 recursive self() certificates.",
        503
      );
    }

    const instanceId = (input.instanceId ?? this.defaultInstanceId).trim() || this.defaultInstanceId;
    const includeAnnex = input.includeVirtualSiliconAnnex === true;

    // Stage 2: M202 integrity + prior lineage (409 on tamper before any work).
    const hydratedBefore = await this.durableStore.loadTenantState(tenantId);
    const priorRuns = parsePersistedRuns(hydratedBefore.decisionRecords);
    const runSeq = priorRuns.length + 1;
    const lastPrior = priorRuns.length > 0 ? priorRuns[priorRuns.length - 1] : null;
    const prevRunCertificateDigest = lastPrior
      ? lastPrior.certificateDigest
      : RECURSIVE_SELF_GENESIS_DIGEST;
    const runStartRecursiveSelfDigest = lastPrior
      ? lastPrior.finalRecursiveSelfDigest
      : RECURSIVE_SELF_GENESIS_DIGEST;

    // Stage 3a: read-only HF archive root anchor (M213).
    let archiveReference;
    try {
      archiveReference = await resolveHfArchiveReference(rawResolution, this.fetchImpl);
    } catch (err: unknown) {
      throw mapUpstreamError(err, "M213 HF archive resolution");
    }
    const archiveRootDigest = archiveReference.archiveRootDigest;

    // Stage 4a: cold recursive cycle 1 (prior Memory pool + Model state as hydrated).
    const rawCycles: RawCycleRun[] = [];
    const priorCycleObserved = new Map<CpuFamilyId, number>();
    rawCycles.push(
      await this.runModelCycle({
        tenantId,
        instanceId,
        cycleIndex: 1,
        workloadFamilies: input.workloadFamilies,
        trialsPerFamily: input.trialsPerFamily,
        repeatsOverride: input.repeatsOverride,
        seedBase: input.seedBase,
        includeAnnex: false,
        signingSecret,
        priorCycleObserved,
      })
    );

    // Stage 3b: M211 anonymized verified experience memory (contribute verified priors).
    let m211Result;
    try {
      m211Result = await this.m211Service.executeExperienceReuse({
        tenantId,
        verticalId: "COMPUTE_SILICON",
        mode: "CONTRIBUTE_AND_EXTRACT",
        families: input.workloadFamilies,
        trialsPerFamily: input.trialsPerFamily,
        repeatsOverride: input.repeatsOverride,
        seedBase: input.seedBase,
        sensitiveTokensToGuard: [tenantId],
        signingSecret,
      });
    } catch (err: unknown) {
      throw mapUpstreamError(err, "M211 verified experience reuse");
    }
    const m211Payload = m211Result.certificate.payload;
    const poolAfterM211 = await this.m211Service.loadAnonymizedPoolSnapshot();

    // Stage 4b: warm recursive cycles 2..N.
    for (let c = 2; c <= cycles; c += 1) {
      const prev = rawCycles[rawCycles.length - 1];
      priorCycleObserved.clear();
      for (const o of prev.outcomes) {
        priorCycleObserved.set(o.familyId, o.medianNetImprovementRatio);
      }
      rawCycles.push(
        await this.runModelCycle({
          tenantId,
          instanceId,
          cycleIndex: c,
          workloadFamilies: input.workloadFamilies,
          trialsPerFamily: input.trialsPerFamily,
          repeatsOverride: input.repeatsOverride,
          seedBase: input.seedBase,
          includeAnnex: includeAnnex && c === cycles,
          signingSecret,
          priorCycleObserved,
        })
      );
    }

    // Stage 5: M212 Marketplace design network publication & fork-lineage provenance.
    let m212Result;
    try {
      m212Result = await this.m212Service.runFlywheel({
        tenantId,
        verticalId: "COMPUTE_SILICON",
        instanceId,
        workloadFamilies: input.workloadFamilies,
        trialsPerFamily: input.trialsPerFamily,
        repeatsOverride: input.repeatsOverride,
        seedBase: input.seedBase,
        licenseId,
        signingSecret,
      });
    } catch (err: unknown) {
      throw mapUpstreamError(err, "M212 design network flywheel");
    }
    const m212Payload = m212Result.record.payload;
    const p3 = m212Payload.pillar3DesignNetwork;
    const designProvenanceDigest = digestOf({
      designNetworkContract: COMPUTE_FOUNDRY_DESIGN_FLYWHEEL_CONTRACT,
      designDigest: p3.asset.designDigest,
      parentDesignDigest: p3.asset.payload.parentDesignDigest,
      lineageDigests: p3.asset.payload.lineageDigests,
      licenseId: p3.asset.payload.licenseId,
      provenanceChain: m212Payload.provenanceChain,
    });
    const marketplaceSeal = {
      pillarKind: "MARKETPLACE" as const,
      designNetworkContract: COMPUTE_FOUNDRY_DESIGN_FLYWHEEL_CONTRACT,
      licenseId,
      licensePolicy: VALID_DESIGN_LICENSES,
      commercialReuseAllowed: licenseId === "SHIYAN-COMMERCIAL-ROYALTY-1.0",
      m212RecordDigest: m212Result.record.payloadDigest,
      designId: p3.asset.payload.designId,
      designDigest: p3.asset.designDigest,
      parentDesignDigest: p3.asset.payload.parentDesignDigest,
      forkDepth: p3.forkDepth,
      lineageDigests: p3.asset.payload.lineageDigests,
      lineageValid: p3.lineageValid,
      designProvenanceDigest,
      billingMutationExecuted: false as const,
      stripeWritesExecuted: false as const,
      outboundExecuted: false as const,
    };
    const marketplacePillar: RecursiveSelfMarketplacePillar = {
      ...marketplaceSeal,
      marketplacePillarDigest: digestOf(marketplaceSeal),
    };

    // Stage 6: seal recursive cycles.
    const priorGlobalCycles = priorRuns.reduce((acc, r) => acc + r.cycleCount, 0);
    const sealedCycles: RecursiveSelfCycle[] = [];
    let prevDigest = runStartRecursiveSelfDigest;
    for (const rc of rawCycles) {
      const seal: RecursiveSelfCycleSealFields = {
        schema: RECURSIVE_SELF_CYCLE_SCHEMA,
        runSeq,
        cycleIndex: rc.cycleIndex,
        globalCycleIndex: priorGlobalCycles + rc.cycleIndex,
        instanceId,
        prevRecursiveSelfDigest: prevDigest,
        archiveRootDigest,
        marketplaceDesignProvenanceDigest: designProvenanceDigest,
        memoryPoolHeadDigest: rc.memoryPoolHeadDigest,
        modelCpuLiveDossierDigest: rc.modelCpuLiveDossierDigest,
        m202EpochBefore: rc.m202EpochBefore,
        m202EpochAfter: rc.m202EpochAfter,
        predictions: rc.predictions,
        outcomes: rc.outcomes,
        meanCalibrationError: rc.meanCalibrationError,
        meanColdModelCalibrationError: rc.meanColdModelCalibrationError,
        allBitExactParity: rc.allBitExactParity,
        allTrialsFullCostVerified: rc.allTrialsFullCostVerified,
        netRegretProtected: rc.netRegretProtected,
      };
      const recursiveSelfDigest = digestOf(cycleSealFields(seal));
      sealedCycles.push({
        ...seal,
        substrate: "CPU_LIVE",
        totalPairedTrials: rc.totalPairedTrials,
        totalTrialsPassingParity: rc.totalTrialsPassingParity,
        recursiveSelfDigest,
      });
      prevDigest = recursiveSelfDigest;
    }
    const finalRecursiveSelfDigest = prevDigest;

    const chainSummary: RecursiveSelfChainSummary = {
      runSeq,
      prevRunCertificateDigest,
      runStartRecursiveSelfDigest,
      finalRecursiveSelfDigest,
      cycleCount: sealedCycles.length,
      cycleDigests: sealedCycles.map((c) => c.recursiveSelfDigest),
      chainContinuous: sealedCycles.every(
        (c, i) =>
          c.prevRecursiveSelfDigest ===
          (i === 0 ? runStartRecursiveSelfDigest : sealedCycles[i - 1].recursiveSelfDigest)
      ),
      advancedBeyondStart:
        sealedCycles.length >= MIN_RECURSIVE_CYCLES &&
        finalRecursiveSelfDigest !== runStartRecursiveSelfDigest &&
        new Set(sealedCycles.map((c) => c.recursiveSelfDigest)).size === sealedCycles.length,
    };

    const perCycle = sealedCycles.map((c) => c.meanCalibrationError);
    const coldErr = perCycle[0];
    const finalErr = perCycle[perCycle.length - 1];
    const allFinite = perCycle.every((v) => Number.isFinite(v) && v >= 0);
    const improved = finalErr < coldErr;
    const converged = Math.abs(finalErr - coldErr) <= 1e-9;
    const status: CalibrationTrajectoryStatus = improved
      ? "IMPROVED_COLD_TO_WARM"
      : converged
        ? "BOUNDED_CONVERGED"
        : "BOUNDED_NOT_IMPROVED";
    const calibrationTrajectory: RecursiveSelfCalibrationTrajectory = {
      coldStartMeanCalibrationError: coldErr,
      finalMeanCalibrationError: finalErr,
      calibrationErrorReduction: round6(coldErr - finalErr),
      perCycleMeanCalibrationError: perCycle,
      maxCycleMeanCalibrationError: Math.max(...perCycle),
      allErrorsFiniteAndNonNegative: allFinite,
      improvedFromColdToWarm: improved,
      bounded: allFinite,
      status,
    };

    const hydratedAfterM212 = await this.durableStore.loadTenantState(tenantId);
    const runEpoch = hydratedAfterM212.currentEpoch + 1;
    const runFeedbackSeq = hydratedAfterM212.feedbackEntries.length + 1;
    const runDecisionSeq = hydratedAfterM212.decisionRecords.length + 1;
    const latestFeedback =
      hydratedAfterM212.feedbackEntries[hydratedAfterM212.feedbackEntries.length - 1];
    const latestDecision =
      hydratedAfterM212.decisionRecords[hydratedAfterM212.decisionRecords.length - 1];
    if (!latestFeedback || !latestDecision) {
      throw new RecursiveSelfGlobalError(
        "INVALID_REQUEST",
        "Composed stages did not persist M202 durable feedback and decision records.",
        500
      );
    }

    const priorInstances = new Set(priorRuns.map((r) => r.instanceId));
    const memorySeal = {
      pillarKind: "MEMORY" as const,
      hfAnchorContract: HF_TOPOLOGICAL_ANCHOR_CONTRACT,
      hubProfileUrl: HF_HUB_PROFILE_URL,
      datasetRepo: HF_DATASET_REPO,
      datasetSha: archiveReference.datasetSha,
      archiveRootDigest,
      resolutionMode: archiveReference.resolutionMode,
      archiveReadOnly: true as const,
      experienceReuseContract: VERIFIED_EXPERIENCE_REUSE_CONTRACT,
      m211CertificateDigest: m211Result.certificate.payloadDigest,
      m211ZeroTenantLeakagePassed: m211Payload.zeroLeakageReport.passed,
      anonymizedPoolEpoch: poolAfterM211.poolEpoch,
      anonymizedPoolHeadDigest: poolAfterM211.poolHeadDigest,
      anonymizedPoolFingerprints: poolAfterM211.totalFingerprints,
      anonymizedPoolVerifiedSamples: poolAfterM211.totalVerifiedSamples,
      durableContract: DURABLE_FEEDBACK_DECISIONS_CONTRACT,
      m202PriorEpoch: hydratedBefore.currentEpoch,
      m202PersistedEpoch: runEpoch,
      m202FeedbackHeadDigest: hydratedAfterM212.feedbackHeadDigest,
      m202DecisionHeadDigest: hydratedAfterM212.decisionHeadDigest,
      priorRunCount: priorRuns.length,
      priorRunCertificateDigests: priorRuns.map((r) => r.certificateDigest),
      coldRestartHydrated: priorRuns.length > 0 && !priorInstances.has(instanceId),
      lineageContinuous:
        priorRuns.length === 0
          ? prevRunCertificateDigest === RECURSIVE_SELF_GENESIS_DIGEST &&
            runStartRecursiveSelfDigest === RECURSIVE_SELF_GENESIS_DIGEST
          : prevRunCertificateDigest === priorRuns[priorRuns.length - 1].certificateDigest &&
            runStartRecursiveSelfDigest === priorRuns[priorRuns.length - 1].finalRecursiveSelfDigest &&
            priorRuns.every(
              (r, i) =>
                r.runSeq === i + 1 &&
                r.prevRunCertificateDigest ===
                  (i === 0 ? RECURSIVE_SELF_GENESIS_DIGEST : priorRuns[i - 1].certificateDigest) &&
                r.runStartRecursiveSelfDigest ===
                  (i === 0
                    ? RECURSIVE_SELF_GENESIS_DIGEST
                    : priorRuns[i - 1].finalRecursiveSelfDigest)
            ),
    };
    const memoryPillar: RecursiveSelfMemoryPillar = {
      ...memorySeal,
      memoryPillarDigest: digestOf(memorySeal),
    };

    const lastCycle = sealedCycles[sealedCycles.length - 1];
    const finalOutcomes = lastCycle.outcomes;
    const intSort = finalOutcomes.find((o) => o.familyId === "int-sort");
    const endogenousMirrorSelfCalibrationDigest = digestOf(
      sealedCycles.map((c) => ({
        cycleIndex: c.cycleIndex,
        modelCpuLiveDossierDigest: c.modelCpuLiveDossierDigest,
        predictions: c.predictions,
      }))
    );
    const modelSeal = {
      pillarKind: "MODEL" as const,
      substrate: "CPU_LIVE" as const,
      selectorContract: PREDICTIVE_TOPOLOGY_VALUE_CONTRACT,
      coreValueMetric: CORE_VALUE_METRIC,
      evaluatedFamilies: finalOutcomes.map((o) => o.familyId),
      cycleDossierDigests: sealedCycles.map((c) => c.modelCpuLiveDossierDigest),
      cycleCount: sealedCycles.length,
      totalPairedTrials: sealedCycles.reduce((acc, c) => acc + c.totalPairedTrials, 0),
      totalTrialsPassingParity: sealedCycles.reduce(
        (acc, c) => acc + c.totalTrialsPassingParity,
        0
      ),
      allBitExactParity: sealedCycles.every((c) => c.allBitExactParity),
      allTrialsFullCostVerified: sealedCycles.every((c) => c.allTrialsFullCostVerified),
      finalCycleFamilyOutcomes: finalOutcomes,
      verifiedValueFamilies: finalOutcomes
        .filter((o) => o.verdict === "TOPOLOGY_VALUE_VERIFIED")
        .map((o) => o.familyId),
      baselineRetainedFamilies: finalOutcomes
        .filter((o) => o.verdict === "BASELINE_RETAINED_FAIL_CLOSED")
        .map((o) => o.familyId),
      intSortFinalMedianNetImprovementRatio: intSort ? intSort.medianNetImprovementRatio : null,
      endogenousMirrorSelfCalibrationDigest,
    };
    const modelPillar: RecursiveSelfModelPillar = {
      ...modelSeal,
      modelPillarDigest: digestOf(modelSeal),
    };

    const triPillarDigest = digestOf({
      memoryPillarDigest: memoryPillar.memoryPillarDigest,
      modelPillarDigest: modelPillar.modelPillarDigest,
      marketplacePillarDigest: marketplacePillar.marketplacePillarDigest,
    });
    const triPillarBinding: RecursiveSelfTriPillarBinding = {
      memoryPillarDigest: memoryPillar.memoryPillarDigest,
      modelPillarDigest: modelPillar.modelPillarDigest,
      marketplacePillarDigest: marketplacePillar.marketplacePillarDigest,
      triPillarDigest,
    };

    let virtualSiliconAnnex: RecursiveSelfVirtualSiliconAnnex | null = null;
    const annexSource = rawCycles[rawCycles.length - 1].annexSource;
    if (includeAnnex && annexSource !== null) {
      virtualSiliconAnnex = {
        substrate: "SIMULATION_ONLY",
        evidenceOnly: true,
        claimScope: "MATHEMATICAL_MODEL_NOT_PHYSICAL_CLAIM",
        benchmarkClass: "NOT_A_PHYSICAL_CHIP_BENCHMARK",
        hardwareReadiness: "NOT_ESTABLISHED",
        mixedIntoCpuLiveMetrics: false,
        hierarchyOrder: ["CELL", "CLUSTER", "GLOBAL"],
        physicalBoardStatus: "needs real board",
        sourceAnnex: annexSource,
        annexDigest: digestOf(annexSource),
      };
    }

    const issuedAt = new Date().toISOString();
    const certificateId =
      "m214-recursive-self-" +
      tenantId.replace(/[^a-zA-Z0-9_-]/g, "") +
      "-run" +
      String(runSeq) +
      "-" +
      finalRecursiveSelfDigest.slice(0, 10);

    const payload: RecursiveSelfGlobalCertificatePayload = {
      schema: RECURSIVE_SELF_GLOBAL_CERTIFICATE_SCHEMA,
      contract: RECURSIVE_SELF_GLOBAL_PROOF_CONTRACT,
      certificateId,
      tenantId,
      verticalId: "COMPUTE_SILICON",
      instanceId,
      runSeq,
      prevRunCertificateDigest,
      issuedAt,
      archiveReference,
      archiveRootDigest,
      memoryPillar,
      modelPillar,
      marketplacePillar,
      triPillarBinding,
      cycles: sealedCycles,
      chainSummary,
      calibrationTrajectory,
      netRegretProtectedAcrossCycles: sealedCycles.every((c) => c.netRegretProtected),
      virtualSiliconAnnex,
      commercialSafety: {
        billingMutationExecuted: false,
        outboundExecuted: false,
        humanApprovalExecuted: false,
        huggingFaceWritesExecuted: false,
        acquisitionGate: ACQUISITION_GATE_LOCKED_LABEL,
      },
      honestBoundaries: HONEST_BOUNDARIES,
      boundaryStrip: BOUNDARY_STRIP,
    };

    const payloadDigest = digestOf(payload);
    const signature = hmacSha256Hex(signingSecret, payloadDigest);
    const certificate: RecursiveSelfGlobalCertificate = deepFreeze({
      payload,
      payloadDigest,
      signature,
    });

    const feedbackPayload: DurableFeedbackEntryPayload = {
      schema: DURABLE_FEEDBACK_ENTRY_SCHEMA,
      contract: DURABLE_FEEDBACK_DECISIONS_CONTRACT,
      tenantId,
      verticalId: "COMPUTE_SILICON",
      seq: runFeedbackSeq,
      epoch: runEpoch,
      prevEntryDigest: hydratedAfterM212.feedbackHeadDigest,
      sourceReceiptDigest: payloadDigest,
      substrate: "CPU_LIVE",
      metric: CORE_VALUE_METRIC,
      allBitExactParity: modelPillar.allBitExactParity,
      totalVerifiedOutcomes: latestFeedback.payload.totalVerifiedOutcomes,
      totalBaselineComputeMs: latestFeedback.payload.totalBaselineComputeMs,
      totalOptimizedComputeMs: latestFeedback.payload.totalOptimizedComputeMs,
      baselineOutcomesPerSec: latestFeedback.payload.baselineOutcomesPerSec,
      optimizedOutcomesPerSec: latestFeedback.payload.optimizedOutcomesPerSec,
      efficiencyRatio: latestFeedback.payload.efficiencyRatio,
      familyMeasurements: latestFeedback.payload.familyMeasurements,
      instanceId,
      recordedAt: issuedAt,
    };
    const feedbackEntry: DurableFeedbackEntry = {
      payload: feedbackPayload,
      entryDigest: canonicalSha256(feedbackPayload),
    };

    const persistedEntry: PersistedRecursiveRunEntry = {
      runSeq,
      certificateDigest: payloadDigest,
      prevRunCertificateDigest,
      runStartRecursiveSelfDigest,
      finalRecursiveSelfDigest,
      archiveRootDigest,
      cycleCount: sealedCycles.length,
      instanceId,
    };

    const decisionPayload: DurableDecisionPayload = {
      schema: DURABLE_DECISION_RECORD_SCHEMA,
      contract: DURABLE_FEEDBACK_DECISIONS_CONTRACT,
      tenantId,
      verticalId: "COMPUTE_SILICON",
      seq: runDecisionSeq,
      epoch: runEpoch,
      prevDecisionDigest: hydratedAfterM212.decisionHeadDigest,
      decisionKind: latestDecision.payload.decisionKind,
      chosenExecutionMode: latestDecision.payload.chosenExecutionMode,
      confidence: latestDecision.payload.confidence,
      minConfidenceThreshold: latestDecision.payload.minConfidenceThreshold,
      minEfficiencyRatioFloor: latestDecision.payload.minEfficiencyRatioFloor,
      observedEfficiencyRatio: latestDecision.payload.observedEfficiencyRatio,
      safetyTriggers: latestDecision.payload.safetyTriggers,
      rationale: RECURSIVE_SELF_LINEAGE_MARKER + canonicalJson(persistedEntry),
      linkedFeedbackDigest: feedbackEntry.entryDigest,
      citedFeedbackDigests: [feedbackEntry.entryDigest],
      priorTopFamily: latestDecision.payload.priorTopFamily,
      nextTopFamily: latestDecision.payload.nextTopFamily,
      informedByPriorInstances: latestDecision.payload.informedByPriorInstances,
      rankedPriors: latestDecision.payload.rankedPriors,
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
      expectedEpoch: hydratedAfterM212.currentEpoch,
      feedbackEntry,
      decisionRecord,
    });

    return { certificate, markdown: renderRecursiveSelfMarkdown(certificate) };
  }

  verifyCertificate(
    certificate: RecursiveSelfGlobalCertificate,
    signingSecret: string
  ): RecursiveSelfVerificationResult {
    const errors: string[] = [];
    const p = certificate.payload;

    const payloadDigestMatch = timingSafeHexEqual(digestOf(p), certificate.payloadDigest);
    if (!payloadDigestMatch) errors.push("payloadDigest mismatch (certificate payload tampered).");

    const signatureMatch = timingSafeHexEqual(
      hmacSha256Hex(signingSecret.trim(), certificate.payloadDigest),
      certificate.signature
    );
    if (!signatureMatch) errors.push("HMAC-SHA256 signature mismatch.");

    const ref = p.archiveReference;
    const recomputedRoot = digestOf(archiveReferenceSealFields(ref));
    const archiveRootDigestMatch =
      timingSafeHexEqual(recomputedRoot, ref.archiveRootDigest) &&
      timingSafeHexEqual(recomputedRoot, p.archiveRootDigest) &&
      timingSafeHexEqual(recomputedRoot, p.memoryPillar.archiveRootDigest) &&
      ref.readOnly === true &&
      ref.unauthenticatedWritesPermitted === false &&
      ref.datasetRepo === HF_DATASET_REPO &&
      p.cycles.every((c) => timingSafeHexEqual(c.archiveRootDigest, recomputedRoot));
    if (!archiveRootDigestMatch) errors.push("archiveRootDigest mismatch (HF archive anchor tampered).");

    const cs = p.chainSummary;
    let recursiveChainMatch =
      p.cycles.length >= MIN_RECURSIVE_CYCLES &&
      cs.cycleCount === p.cycles.length &&
      cs.cycleDigests.length === p.cycles.length &&
      cs.runSeq === p.runSeq &&
      cs.prevRunCertificateDigest === p.prevRunCertificateDigest;
    for (let i = 0; i < p.cycles.length && recursiveChainMatch; i += 1) {
      const c = p.cycles[i];
      const expectedPrev =
        i === 0 ? cs.runStartRecursiveSelfDigest : p.cycles[i - 1].recursiveSelfDigest;
      if (
        c.cycleIndex !== i + 1 ||
        c.prevRecursiveSelfDigest !== expectedPrev ||
        cs.cycleDigests[i] !== c.recursiveSelfDigest ||
        !timingSafeHexEqual(digestOf(cycleSealFields(c)), c.recursiveSelfDigest) ||
        c.marketplaceDesignProvenanceDigest !== p.marketplacePillar.designProvenanceDigest
      ) {
        recursiveChainMatch = false;
      }
    }
    if (
      recursiveChainMatch &&
      cs.finalRecursiveSelfDigest !== p.cycles[p.cycles.length - 1].recursiveSelfDigest
    ) {
      recursiveChainMatch = false;
    }
    if (!recursiveChainMatch) errors.push("Recursive self() hash chain mismatch (cycle digest or link tampered).");

    const memOk = timingSafeHexEqual(
      digestOf(omitField({ ...p.memoryPillar }, "memoryPillarDigest")),
      p.memoryPillar.memoryPillarDigest
    );
    const modelOk =
      timingSafeHexEqual(
        digestOf(omitField({ ...p.modelPillar }, "modelPillarDigest")),
        p.modelPillar.modelPillarDigest
      ) &&
      timingSafeHexEqual(
        digestOf(
          p.cycles.map((c) => ({
            cycleIndex: c.cycleIndex,
            modelCpuLiveDossierDigest: c.modelCpuLiveDossierDigest,
            predictions: c.predictions,
          }))
        ),
        p.modelPillar.endogenousMirrorSelfCalibrationDigest
      );
    const marketOk =
      timingSafeHexEqual(
        digestOf(omitField({ ...p.marketplacePillar }, "marketplacePillarDigest")),
        p.marketplacePillar.marketplacePillarDigest
      );
    const tri = p.triPillarBinding;
    const triPillarMatch =
      memOk &&
      modelOk &&
      marketOk &&
      tri.memoryPillarDigest === p.memoryPillar.memoryPillarDigest &&
      tri.modelPillarDigest === p.modelPillar.modelPillarDigest &&
      tri.marketplacePillarDigest === p.marketplacePillar.marketplacePillarDigest &&
      timingSafeHexEqual(
        digestOf({
          memoryPillarDigest: tri.memoryPillarDigest,
          modelPillarDigest: tri.modelPillarDigest,
          marketplacePillarDigest: tri.marketplacePillarDigest,
        }),
        tri.triPillarDigest
      );
    if (!triPillarMatch) errors.push("Memory/Model/Marketplace tri-pillar binding mismatch.");

    const cpuLiveBindingValid =
      p.modelPillar.substrate === "CPU_LIVE" &&
      p.cycles.every(
        (c) =>
          c.substrate === "CPU_LIVE" &&
          c.allBitExactParity === true &&
          c.allTrialsFullCostVerified === true &&
          c.totalTrialsPassingParity === c.totalPairedTrials
      ) &&
      p.modelPillar.allBitExactParity === true &&
      p.modelPillar.allTrialsFullCostVerified === true &&
      p.modelPillar.cycleDossierDigests.every(
        (d, i) => d === p.cycles[i].modelCpuLiveDossierDigest
      );
    if (!cpuLiveBindingValid) errors.push("CPU_LIVE proof binding invalid.");

    let annexIsolationValid = true;
    if (p.virtualSiliconAnnex !== null) {
      const a = p.virtualSiliconAnnex;
      annexIsolationValid =
        a.substrate === "SIMULATION_ONLY" &&
        a.evidenceOnly === true &&
        a.claimScope === "MATHEMATICAL_MODEL_NOT_PHYSICAL_CLAIM" &&
        a.mixedIntoCpuLiveMetrics === false &&
        a.benchmarkClass === "NOT_A_PHYSICAL_CHIP_BENCHMARK" &&
        a.physicalBoardStatus === "needs real board" &&
        a.sourceAnnex.substrate === "SIMULATION_ONLY" &&
        a.sourceAnnex.mixedIntoCpuLiveMetrics === false &&
        timingSafeHexEqual(digestOf(a.sourceAnnex), a.annexDigest);
    }
    if (!annexIsolationValid) errors.push("Virtual Silicon annex isolation violated.");

    const s = p.commercialSafety;
    const truthBoundariesValid =
      p.schema === RECURSIVE_SELF_GLOBAL_CERTIFICATE_SCHEMA &&
      p.contract === RECURSIVE_SELF_GLOBAL_PROOF_CONTRACT &&
      p.verticalId === FRONT_DOOR_VERTICAL &&
      s.billingMutationExecuted === false &&
      s.outboundExecuted === false &&
      s.humanApprovalExecuted === false &&
      s.huggingFaceWritesExecuted === false &&
      s.acquisitionGate === ACQUISITION_GATE_LOCKED_LABEL &&
      p.marketplacePillar.billingMutationExecuted === false &&
      p.marketplacePillar.stripeWritesExecuted === false &&
      p.marketplacePillar.outboundExecuted === false &&
      p.memoryPillar.lineageContinuous === true &&
      p.memoryPillar.archiveReadOnly === true;
    if (!truthBoundariesValid) errors.push("Truth or commercial safety boundary violated.");

    return deepFreeze({
      valid: errors.length === 0,
      payloadDigestMatch,
      signatureMatch,
      archiveRootDigestMatch,
      recursiveChainMatch,
      triPillarMatch,
      cpuLiveBindingValid,
      annexIsolationValid,
      truthBoundariesValid,
      errors,
    });
  }
}

export function renderRecursiveSelfMarkdown(certificate: RecursiveSelfGlobalCertificate): string {
  const p = certificate.payload;
  const lines: string[] = [
    "# M214 Global Recursive self() Prediction, Advancement & Proof",
    "",
    "- **Contract:** `" + p.contract + "` | **Certificate:** `" + p.certificateId + "`",
    "- **Tenant:** `" + p.tenantId + "` | **Instance:** `" + p.instanceId + "` | **Run:** " + String(p.runSeq),
    "- **archiveRootDigest (HF `" + p.archiveReference.datasetRepo + "`, `" + p.archiveReference.resolutionMode + "`):** `" + p.archiveRootDigest + "`",
    "",
    "## Recursive self() Cycles (CPU_LIVE)",
    "",
    "| Cycle | Global Cycle | Mean Calibration Error | Parity | prev -> recursiveSelfDigest |",
    "|---|---|---|---|---|",
  ];
  for (const c of p.cycles) {
    lines.push(
      "| " +
        String(c.cycleIndex) +
        " | " +
        String(c.globalCycleIndex) +
        " | " +
        String(c.meanCalibrationError) +
        " | " +
        String(c.totalTrialsPassingParity) +
        "/" +
        String(c.totalPairedTrials) +
        " | `" +
        c.prevRecursiveSelfDigest.slice(0, 12) +
        "` -> `" +
        c.recursiveSelfDigest.slice(0, 12) +
        "` |"
    );
  }
  lines.push(
    "",
    "- **Calibration trajectory:** `" +
      p.calibrationTrajectory.status +
      "` (cold " +
      String(p.calibrationTrajectory.coldStartMeanCalibrationError) +
      " -> final " +
      String(p.calibrationTrajectory.finalMeanCalibrationError) +
      ")",
    "- **Net-regret protection across cycles:** `" + String(p.netRegretProtectedAcrossCycles) + "`",
    "",
    "## Memory / Model / Marketplace",
    "",
    "- **Memory:** `" + p.triPillarBinding.memoryPillarDigest + "` (M202 epoch " + String(p.memoryPillar.m202PersistedEpoch) + ")",
    "- **Model:** `" + p.triPillarBinding.modelPillarDigest + "`",
    "- **Marketplace:** `" + p.triPillarBinding.marketplacePillarDigest + "` (design `" + p.marketplacePillar.designDigest.slice(0, 12) + "`, forkDepth " + String(p.marketplacePillar.forkDepth) + ", license `" + p.marketplacePillar.licenseId + "`)",
    "- **Tri-pillar digest:** `" + p.triPillarBinding.triPillarDigest + "`",
    ""
  );
  if (p.virtualSiliconAnnex !== null) {
    lines.push(
      "## Optional Virtual Silicon Annex (`SIMULATION_ONLY`, `evidenceOnly: true`)",
      "",
      "- **Benchmark Class:** `" + p.virtualSiliconAnnex.benchmarkClass + "` | **Physical Board:** `" + p.virtualSiliconAnnex.physicalBoardStatus + "`",
      "- **Mixed Into CPU_LIVE Metrics:** `" + String(p.virtualSiliconAnnex.mixedIntoCpuLiveMetrics) + "`",
      ""
    );
  }
  lines.push("## Honest Boundaries", "", "- " + p.boundaryStrip);
  return lines.join("\n");
}
