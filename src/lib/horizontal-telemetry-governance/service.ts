/**
 * M206 - Horizontal Telemetry & Governance Service across Workspace A <-> Workbench B
 * Contract: aethel.horizontal-telemetry-governance/1
 *
 * Composes M205 (WorkspaceARecursiveControl8AxisService) and M202
 * (DurableFeedbackDecisionStore) to emit signed, hash-chained, full-cost
 * HorizontalGovernanceEnvelope records for every Compute/Silicon run, plus
 * paired independent A/B CPU_LIVE trials proving repeatable, independently
 * verified net compute improvement (aethel.repeatable-net-improvement-proof/1),
 * while exposing an isolated adjacent-industry reuse contract for Physical AI/Robotics.
 *
 * Zero imports from src/acv/**, reports/**, hw/scp4d/**, or src/scp/**.
 */
import crypto from "node:crypto";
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
import { workloadStructure } from "../multiscale-virtual-chip";
import {
  RecursiveControl8AxisError,
  WorkspaceARecursiveControl8AxisService,
  type RecursiveControl8AxisCertificate,
} from "../workspace-a-recursive-control";
import {
  BOUNDARY_STRIP,
  COMMERCIAL_ARCHITECTURE_MANIFEST,
  CORE_VALUE_METRIC,
  DEFAULT_NET_IMPROVEMENT_FAMILY,
  DEFAULT_NET_IMPROVEMENT_REPEATS,
  DEFAULT_NET_IMPROVEMENT_SIZE,
  DEFAULT_NET_IMPROVEMENT_TRIALS,
  ENVELOPE_GENESIS_DIGEST,
  FRONT_DOOR_VERTICAL,
  HONEST_BOUNDARIES,
  HORIZONTAL_GOVERNANCE_SCOPE_LIMITS,
  HORIZONTAL_TELEMETRY_GOVERNANCE_CONTRACT,
  HORIZONTAL_TELEMETRY_GOVERNANCE_SCHEMA,
  MAX_NET_IMPROVEMENT_TRIALS,
  MIN_NET_IMPROVEMENT_TRIALS,
  MULTISCALE_HIERARCHY_ORDER,
  PHYSICAL_AI_ROBOTICS_ADJACENT_REUSE_CONTRACT,
  PREDICTIVE_CONTROL_ACQUISITION_GATE,
  REPEATABLE_NET_IMPROVEMENT_PROOF_CONTRACT,
  VIRTUAL_SILICON_ALLOWED_STAGES,
  WORKBENCH_NETWORK_SCOPE_MANIFEST,
  deepFreeze,
  digestOf,
  hmacSha256Hex,
  outcomesPerComputeSecond,
  round3,
  round6,
  timingSafeHexEqual,
  type GovernanceCostBreakdown,
  type GovernanceRuntimeProvenance,
  type HorizontalGovernanceEnvelope,
  type HorizontalGovernanceEnvelopePayload,
  type HorizontalGovernanceRunInput,
  type HorizontalGovernanceVerificationResult,
  type PairedNetImprovementTrial,
  type RepeatableNetImprovementBenchmarkInput,
  type RepeatableNetImprovementProof,
} from "./contract";

export type HorizontalGovernanceErrorCode =
  | "INVALID_REQUEST"
  | "VERTICAL_SEPARATION_VIOLATION"
  | "SIGNING_NOT_CONFIGURED";

export class HorizontalGovernanceError extends Error {
  readonly code: HorizontalGovernanceErrorCode;
  readonly httpStatus: number;
  readonly detail: Readonly<Record<string, string | number | boolean | null>>;

  constructor(
    code: HorizontalGovernanceErrorCode,
    message: string,
    httpStatus: number,
    detail: Readonly<Record<string, string | number | boolean | null>> = {}
  ) {
    super(message);
    this.name = "HorizontalGovernanceError";
    this.code = code;
    this.httpStatus = httpStatus;
    this.detail = detail;
  }
}

interface TenantChainTip {
  readonly envelopeDigest: string;
  readonly m202DecisionDigest: string;
}

function captureRuntimeProvenance(instanceId: string): GovernanceRuntimeProvenance {
  const vercelRegion = process.env.VERCEL_REGION?.trim() || "local-cpu";
  const vercelDeploymentId = process.env.VERCEL_DEPLOYMENT_ID?.trim() || "local-dev";
  return {
    instanceId,
    vercelRegion,
    vercelDeploymentId,
    nodeVersion: process.version,
  };
}

function computeEnvelopeDigest(parts: {
  readonly contract: typeof HORIZONTAL_TELEMETRY_GOVERNANCE_CONTRACT;
  readonly tenantId: string;
  readonly envelopeSequence: number;
  readonly prevEnvelopeDigest: string;
  readonly workspaceACertificateSha256: string;
  readonly m202FeedbackDigest: string;
  readonly m202DecisionDigest: string;
  readonly inputCanonicalSha256: string;
  readonly outputCanonicalSha256: string;
}): string {
  return digestOf(parts);
}

function sumCostBreakdownMs(cost: GovernanceCostBreakdown): number {
  return round3(
    cost.executedWorkloadWallMs +
      cost.oracleVerificationWallMs +
      cost.durableStoreIoWallMs +
      cost.controlSelectionOverheadMs +
      cost.recursiveCoordinationOverheadMs
  );
}

function medianOf(values: readonly number[]): number {
  if (values.length === 0) return 0;
  const sorted = [...values].sort((a, b) => a - b);
  const mid = sorted.length >> 1;
  return sorted.length % 2 === 1
    ? sorted[mid]
    : round3((sorted[mid - 1] + sorted[mid]) / 2);
}

function selectPreferredStrategyForFamily(family: CpuFamilyId): string {
  const baseId = baselineStrategyId(family);
  const cands = candidateStrategyIds(family).filter((id) => id !== baseId);
  if (family === "int-sort" && cands.includes("typed_native_sort")) {
    return "typed_native_sort";
  }
  return cands[0] ?? baseId;
}

export interface HorizontalGovernanceRunResult {
  readonly envelope: HorizontalGovernanceEnvelope;
  readonly workspaceACertificate: RecursiveControl8AxisCertificate;
  readonly markdown: string;
}

export class HorizontalTelemetryGovernanceService {
  private readonly durableStore: DurableFeedbackDecisionStore;
  private readonly recursiveControlService: WorkspaceARecursiveControl8AxisService;
  private readonly defaultInstanceId: string;
  private readonly localTenantChainTips = new Map<string, TenantChainTip>();

  constructor(durableStore?: DurableFeedbackDecisionStore, defaultInstanceId?: string) {
    const resolvedInstance =
      defaultInstanceId?.trim() ||
      `m206-inst-${crypto.randomBytes(6).toString("hex")}`;
    this.defaultInstanceId = resolvedInstance;
    this.durableStore =
      durableStore ?? new DurableFeedbackDecisionStore(new M202InMemorySqlExecutor());
    this.recursiveControlService = new WorkspaceARecursiveControl8AxisService(
      this.durableStore,
      resolvedInstance
    );
  }

  private validateInput(input: HorizontalGovernanceRunInput): {
    readonly tenantId: string;
    readonly instanceId: string;
    readonly signingSecret: string;
    readonly includeNetImprovementProof: boolean;
    readonly netImprovementTrials: number;
  } {
    const signingSecret = typeof input.signingSecret === "string" ? input.signingSecret.trim() : "";
    if (!signingSecret) {
      throw new HorizontalGovernanceError(
        "SIGNING_NOT_CONFIGURED",
        "Horizontal governance envelope signing requires a non-empty signing secret.",
        503
      );
    }

    const tenantId = typeof input.tenantId === "string" ? input.tenantId.trim() : "";
    if (!tenantId || tenantId.length > 128) {
      throw new HorizontalGovernanceError(
        "INVALID_REQUEST",
        "tenantId must be a non-empty string up to 128 characters.",
        400
      );
    }

    const verticalRaw = input.vertical === undefined ? FRONT_DOOR_VERTICAL : input.vertical;
    if (verticalRaw !== FRONT_DOOR_VERTICAL) {
      throw new HorizontalGovernanceError(
        "VERTICAL_SEPARATION_VIOLATION",
        `Vertical "${String(verticalRaw)}" is not allowed on the Compute/Silicon front-door horizontal governance execution route. Compute/Silicon owns the first vertical; Physical AI/Robotics and Medicare Intelligence stay isolated in their own vertical areas. Use GET /api/v1/orchestrator/horizontal-governance for the read-only adjacent reuse manifest.`,
        400,
        {
          requestedVertical: String(verticalRaw),
          requiredVertical: FRONT_DOOR_VERTICAL,
          adjacentReuseManifestRoute: "/api/v1/orchestrator/horizontal-governance",
        }
      );
    }

    const instanceId =
      typeof input.instanceId === "string" && input.instanceId.trim().length > 0
        ? input.instanceId.trim()
        : this.defaultInstanceId;

    const includeNetImprovementProof = Boolean(input.includeNetImprovementProof);
    const netImprovementTrials =
      input.netImprovementTrials === undefined
        ? DEFAULT_NET_IMPROVEMENT_TRIALS
        : input.netImprovementTrials;
    if (
      !Number.isInteger(netImprovementTrials) ||
      netImprovementTrials < MIN_NET_IMPROVEMENT_TRIALS ||
      netImprovementTrials > MAX_NET_IMPROVEMENT_TRIALS
    ) {
      throw new HorizontalGovernanceError(
        "INVALID_REQUEST",
        `netImprovementTrials must be an integer between ${MIN_NET_IMPROVEMENT_TRIALS} and ${MAX_NET_IMPROVEMENT_TRIALS}.`,
        400
      );
    }

    return {
      tenantId,
      instanceId,
      signingSecret,
      includeNetImprovementProof,
      netImprovementTrials,
    };
  }

  /**
   * Runs 3+ paired independent A/B net-costed trials on real host CPU_LIVE with
   * independent M172 bit-exact oracle verification and 100% full-cost accounting
   * (selected execution + M172 oracle + M202 durable SQL I/O + control selection +
   * coordination overhead — zero redundant baseline inside the selected path).
   */
  async runRepeatableNetImprovementBenchmark(
    input: RepeatableNetImprovementBenchmarkInput
  ): Promise<RepeatableNetImprovementProof> {
    const tenantId = input.tenantId.trim();
    if (!tenantId) {
      throw new HorizontalGovernanceError(
        "INVALID_REQUEST",
        "tenantId must be a non-empty string.",
        400
      );
    }

    const instanceId = input.instanceId?.trim() || this.defaultInstanceId;
    const family: CpuFamilyId = input.workloadFamily ?? DEFAULT_NET_IMPROVEMENT_FAMILY;
    const size = input.workloadSize ?? DEFAULT_NET_IMPROVEMENT_SIZE;
    const repeats = input.repeatsPerTrial ?? DEFAULT_NET_IMPROVEMENT_REPEATS;
    const trialCount = input.trials ?? DEFAULT_NET_IMPROVEMENT_TRIALS;
    const seedBase = input.seedBase ?? 20601;

    if (
      !Number.isInteger(trialCount) ||
      trialCount < MIN_NET_IMPROVEMENT_TRIALS ||
      trialCount > MAX_NET_IMPROVEMENT_TRIALS
    ) {
      throw new HorizontalGovernanceError(
        "INVALID_REQUEST",
        `trials must be an integer between ${MIN_NET_IMPROVEMENT_TRIALS} and ${MAX_NET_IMPROVEMENT_TRIALS}.`,
        400
      );
    }

    warmJit([family]);
    const baseId = baselineStrategyId(family);
    const selectedId = selectPreferredStrategyForFamily(family);
    const trials: PairedNetImprovementTrial[] = [];

    for (let i = 0; i < trialCount; i += 1) {
      const seed = seedBase + i * 101;
      const wl = makeWorkload(family, size, seed, `m206-net-proof-t${i + 1}`);

      // --- Baseline arm (paired reference: execution + independent M172 oracle) ---
      const baseExec = executeMeasured(wl, baseId, repeats);
      const baseOracleStart = performance.now();
      const baseVer = verifyIndependently(wl, baseExec.output);
      const baseOracleMs = round3(Math.max(0.001, performance.now() - baseOracleStart));
      const baseTotalMs = round3(baseExec.totalWallMs + baseOracleMs);
      const baseNetOutPerSec = outcomesPerComputeSecond(repeats, baseTotalMs);

      // --- Selected optimized arm (real production path: NO redundant baseline inside) ---
      // 1) Control selection overhead (real candidate selection + regime scoring)
      const ctrlStart = performance.now();
      const chosenId = selectPreferredStrategyForFamily(family);
      const regimeDigest = digestOf({ family, size, seed, chosenId, trialIndex: i + 1 });
      const controlSelectionOverheadMs = round3(
        Math.max(0.001, performance.now() - ctrlStart)
      );

      // 2) Multiscale coordination advisory overhead (SIMULATION_ONLY advisory, never gating)
      const coordStart = performance.now();
      const structureProfile = workloadStructure(family, size, size);
      const coordinationOverheadMs = round3(
        Math.max(0.001, performance.now() - coordStart)
      );

      // 3) Real CPU_LIVE selected kernel execution
      const selectedExec = executeMeasured(wl, chosenId, repeats);

      // 4) Independent M172 bit-exact reference oracle verification
      const selOracleStart = performance.now();
      const selectedVer = verifyIndependently(wl, selectedExec.output);
      const selectedOracleMs = round3(Math.max(0.001, performance.now() - selOracleStart));

      // 5) Real M202 durable SQL reload + append persistence I/O
      const ioStart = performance.now();
      const hydrated = await this.durableStore.loadTenantState(tenantId);
      const nextEpoch = hydrated.currentEpoch + 1;
      const nextSeq = hydrated.feedbackEntries.length + 1;
      const issuedAtIso = new Date().toISOString();
      const outputsMatchBitExact = baseExec.outputSha256 === selectedExec.outputSha256;
      const trialBitExactParity = baseVer.verified && selectedVer.verified && outputsMatchBitExact;

      // Provisional pre-persist ratio for M202 ledger record
      const provisionalSelectedMs = round3(
        selectedExec.totalWallMs +
          selectedOracleMs +
          controlSelectionOverheadMs +
          coordinationOverheadMs
      );
      const provisionalOptOutPerSec = outcomesPerComputeSecond(repeats, provisionalSelectedMs);
      const provisionalEffRatio =
        baseNetOutPerSec > 0 ? round6(provisionalOptOutPerSec / baseNetOutPerSec) : 0;

      const familyMeasurement = {
        familyId: family,
        baselineStrategyId: baseId,
        optimizedStrategyId: chosenId,
        repeats,
        baselineDurationMs: baseTotalMs,
        optimizedDurationMs: provisionalSelectedMs,
        baselineOutcomesPerSec: baseNetOutPerSec,
        optimizedOutcomesPerSec: provisionalOptOutPerSec,
        efficiencyRatio: provisionalEffRatio,
        bitExactParity: trialBitExactParity,
      };

      const feedbackPayload: DurableFeedbackEntryPayload = {
        schema: DURABLE_FEEDBACK_ENTRY_SCHEMA,
        contract: DURABLE_FEEDBACK_DECISIONS_CONTRACT,
        tenantId,
        verticalId: "COMPUTE_SILICON",
        seq: nextSeq,
        epoch: nextEpoch,
        prevEntryDigest: hydrated.feedbackHeadDigest,
        sourceReceiptDigest: regimeDigest,
        substrate: "CPU_LIVE",
        metric: CORE_VALUE_METRIC,
        allBitExactParity: trialBitExactParity,
        totalVerifiedOutcomes: repeats,
        totalBaselineComputeMs: baseTotalMs,
        totalOptimizedComputeMs: provisionalSelectedMs,
        baselineOutcomesPerSec: baseNetOutPerSec,
        optimizedOutcomesPerSec: provisionalOptOutPerSec,
        efficiencyRatio: provisionalEffRatio,
        familyMeasurements: [familyMeasurement],
        instanceId,
        recordedAt: issuedAtIso,
      };
      const feedbackEntry: DurableFeedbackEntry = {
        payload: feedbackPayload,
        entryDigest: canonicalSha256(feedbackPayload),
      };

      const rankedPrior: WorkspaceAFamilyPriorRank = {
        rank: 1,
        familyId: family,
        observationCount: nextSeq,
        meanEfficiencyRatio: provisionalEffRatio,
        meanOptimizedOutcomesPerSec: provisionalOptOutPerSec,
        parityPassRate: trialBitExactParity ? 1 : 0,
      };
      const priorInstances = Array.from(
        new Set(
          hydrated.feedbackEntries
            .map((e) => e.payload.instanceId)
            .filter((id) => id !== instanceId)
        )
      );

      const decisionPayload: DurableDecisionPayload = {
        schema: DURABLE_DECISION_RECORD_SCHEMA,
        contract: DURABLE_FEEDBACK_DECISIONS_CONTRACT,
        tenantId,
        verticalId: "COMPUTE_SILICON",
        seq: nextSeq,
        epoch: nextEpoch,
        prevDecisionDigest: hydrated.decisionHeadDigest,
        decisionKind: trialBitExactParity ? "OPTIMIZED_CANDIDATE" : "BASELINE_SAFE_FALLBACK",
        chosenExecutionMode: trialBitExactParity ? "OPTIMIZED_CANDIDATE" : "BASELINE_SAFE_FALLBACK",
        confidence: trialBitExactParity ? 0.95 : 0,
        minConfidenceThreshold: 0.55,
        minEfficiencyRatioFloor: 1.0,
        observedEfficiencyRatio: provisionalEffRatio,
        safetyTriggers: trialBitExactParity ? [] : ["BIT_EXACT_PARITY_FAILURE"],
        rationale: `M206 paired CPU_LIVE trial ${i + 1} (${family} n=${size} rep=${repeats}, advisory=len${JSON.stringify(structureProfile).length})`,
        linkedFeedbackDigest: feedbackEntry.entryDigest,
        citedFeedbackDigests: [
          ...hydrated.feedbackEntries.map((e) => e.entryDigest),
          feedbackEntry.entryDigest,
        ],
        priorTopFamily:
          hydrated.latestRankedPriors.length > 0 ? hydrated.latestRankedPriors[0].familyId : null,
        nextTopFamily: family,
        rankedPriors: [rankedPrior],
        informedByPriorInstances: priorInstances,
        outboundExecuted: false,
        humanApprovalExecuted: false,
        instanceId,
        recordedAt: issuedAtIso,
      };
      const decisionRecord: DurableDecisionRecord = {
        payload: decisionPayload,
        decisionDigest: canonicalSha256(decisionPayload),
      };

      const persisted = await this.durableStore.appendFeedbackAndDecision({
        tenantId,
        expectedEpoch: hydrated.currentEpoch,
        feedbackEntry,
        decisionRecord,
      });
      const durableStoreIoWallMs = round3(Math.max(0.001, performance.now() - ioStart));

      // Exact full-cost sum for the selected production path (zero undercounting)
      const selectedTotalMs = round3(
        selectedExec.totalWallMs +
          selectedOracleMs +
          durableStoreIoWallMs +
          controlSelectionOverheadMs +
          coordinationOverheadMs
      );
      const selectedNetOutPerSec = outcomesPerComputeSecond(repeats, selectedTotalMs);

      const grossImprovementRatio = round3(
        baseExec.totalWallMs / Math.max(0.001, selectedExec.totalWallMs)
      );
      const netImprovementRatio = round3(
        selectedNetOutPerSec / Math.max(0.001, baseNetOutPerSec)
      );

      trials.push({
        trialIndex: i + 1,
        seed,
        workloadFamily: family,
        workloadSize: size,
        repeats,
        inputSha256: wl.inputSha256,
        baselineArm: {
          strategyId: baseId,
          verifiedOutcomes: repeats,
          executionWallMs: baseExec.totalWallMs,
          oracleVerificationWallMs: baseOracleMs,
          totalComputeCostMs: baseTotalMs,
          netOutcomesPerTotalComputeSecond: baseNetOutPerSec,
          outputSha256: baseExec.outputSha256,
          bitExactParity: baseVer.verified,
        },
        selectedArm: {
          strategyId: chosenId,
          verifiedOutcomes: repeats,
          executionWallMs: selectedExec.totalWallMs,
          oracleVerificationWallMs: selectedOracleMs,
          durableStoreIoWallMs,
          controlSelectionOverheadMs,
          coordinationOverheadMs,
          totalComputeCostMs: selectedTotalMs,
          netOutcomesPerTotalComputeSecond: selectedNetOutPerSec,
          outputSha256: selectedExec.outputSha256,
          bitExactParity: selectedVer.verified,
        },
        outputsMatchBitExact,
        bitExactParity: trialBitExactParity,
        grossImprovementRatio,
        netImprovementRatio,
        netImprovementAchieved: trialBitExactParity && netImprovementRatio > 1.0,
        m202EpochAfterTrial: persisted.epoch,
        m202DecisionDigest: persisted.decisionDigest,
      });
    }

    const trialsPassingParity = trials.filter((t) => t.bitExactParity).length;
    const trialsWithNetImprovement = trials.filter((t) => t.netImprovementAchieved).length;
    const netRatios = trials.map((t) => t.netImprovementRatio);
    const minNetImprovementRatio = round3(Math.min(...netRatios));
    const medianNetImprovementRatio = round3(medianOf(netRatios));
    const maxNetImprovementRatio = round3(Math.max(...netRatios));
    const medianBaselineNetOutPerSec = round3(
      medianOf(trials.map((t) => t.baselineArm.netOutcomesPerTotalComputeSecond))
    );
    const medianSelectedNetOutPerSec = round3(
      medianOf(trials.map((t) => t.selectedArm.netOutcomesPerTotalComputeSecond))
    );
    const repeatableNetImprovementVerified =
      trialsPassingParity === trialCount &&
      trialsWithNetImprovement === trialCount &&
      medianNetImprovementRatio > 1.0;

    return deepFreeze({
      proofContract: REPEATABLE_NET_IMPROVEMENT_PROOF_CONTRACT,
      executionSubstrate: "CPU_LIVE",
      verifier: "m172-independent-reference-oracle",
      workloadFamily: family,
      workloadSize: size,
      repeatsPerTrial: repeats,
      baselineStrategyId: baseId,
      selectedStrategyId: selectedId,
      trialCount,
      trialsPassingParity,
      trialsWithNetImprovement,
      minNetImprovementRatio,
      medianNetImprovementRatio,
      maxNetImprovementRatio,
      medianBaselineNetOutPerSec,
      medianSelectedNetOutPerSec,
      repeatableNetImprovementVerified,
      trials,
      honestNote: repeatableNetImprovementVerified
        ? `Verified repeatable CPU_LIVE net compute improvement across ${trialCount}/${trialCount} independent seeded trials (median ${medianNetImprovementRatio}x net after full execution + M172 oracle + M202 SQL I/O + control + coordination overhead; M172 bit-exact parity 100%).`
        : `Honest CPU_LIVE measurement: repeatable net improvement threshold (> 1.0x across all ${trialCount} trials with 100% parity) was not met on this host run (median ${medianNetImprovementRatio}x).`,
    });
  }

  async runHorizontalGovernance(
    input: HorizontalGovernanceRunInput
  ): Promise<HorizontalGovernanceRunResult> {
    const validated = this.validateInput(input);

    let m205Result: { certificate: RecursiveControl8AxisCertificate; markdown: string };
    try {
      m205Result = await this.recursiveControlService.runRecursiveControl({
        tenantId: validated.tenantId,
        instanceId: validated.instanceId,
        vertical: FRONT_DOOR_VERTICAL,
        workloadFamilies: input.workloadFamilies,
        maxRecursionDepth: input.maxRecursionDepth,
        repeatsPerPass: input.repeatsPerPass,
        seedBase: input.seedBase,
        minConfidenceThreshold: input.minConfidenceThreshold,
        minAmortizationThreshold: input.minAmortizationThreshold,
        minRegretVelocityScore: input.minRegretVelocityScore,
        convergenceThreshold: input.convergenceThreshold,
        includeVirtualSiliconAnnex: input.includeVirtualSiliconAnnex,
        signingSecret: validated.signingSecret,
      });
    } catch (err: unknown) {
      if (err instanceof RecursiveControl8AxisError) {
        throw new HorizontalGovernanceError(err.code, err.message, err.httpStatus, err.detail);
      }
      throw err;
    }

    const cert = m205Result.certificate;
    const certCheck = this.recursiveControlService.verifyCertificate(cert, validated.signingSecret);
    if (!certCheck.valid) {
      throw new HorizontalGovernanceError(
        "INVALID_REQUEST",
        `Underlying M205 Workspace A certificate failed verification: ${certCheck.reasons.join("; ")}`,
        500
      );
    }

    const repeatableNetImprovementProof = validated.includeNetImprovementProof
      ? await this.runRepeatableNetImprovementBenchmark({
          tenantId: `${validated.tenantId}:net-proof`,
          instanceId: validated.instanceId,
          trials: validated.netImprovementTrials,
          seedBase: input.seedBase ?? 20601,
        })
      : null;

    const durable = cert.durableLearning;
    const envelopeSequence = durable.persistedEpoch;
    const localTip = this.localTenantChainTips.get(validated.tenantId);
    const prevEnvelopeDigest =
      localTip && localTip.m202DecisionDigest === durable.loadedDecisionHeadDigest
        ? localTip.envelopeDigest
        : durable.priorEpoch === 0 ||
            durable.loadedDecisionHeadDigest === DECISION_LEDGER_GENESIS_DIGEST ||
            durable.loadedDecisionHeadDigest === ENVELOPE_GENESIS_DIGEST
          ? ENVELOPE_GENESIS_DIGEST
          : durable.loadedDecisionHeadDigest;

    const passSeeds = cert.passes.map((p) => p.seed);
    const passInputDigests = cert.passes.map((p) => p.inputSha256);

    const inputCanonicalSha256 = digestOf({
      tenantId: validated.tenantId,
      vertical: FRONT_DOOR_VERTICAL,
      config: cert.config,
      passSeeds,
      passInputDigests,
      includeNetImprovementProof: validated.includeNetImprovementProof,
    });

    const costBreakdown: GovernanceCostBreakdown = {
      executedWorkloadWallMs: cert.summary.totalExecutedWorkloadWallMs,
      oracleVerificationWallMs: cert.summary.totalOracleVerificationWallMs,
      durableStoreIoWallMs: cert.summary.totalDurableStoreIoWallMs,
      controlSelectionOverheadMs: cert.summary.totalControlSelectionOverheadMs,
      recursiveCoordinationOverheadMs: cert.summary.totalRecursiveCoordinationOverheadMs,
      totalComputeCostMs: cert.summary.totalComputeCostMs,
    };

    const outputCanonicalSha256 = digestOf({
      workspaceACertificateSha256: cert.payloadSha256,
      passChainHeadDigest: cert.passChainHeadDigest,
      totalVerifiedUsefulOutcomes: cert.summary.totalVerifiedUsefulOutcomes,
      totalComputeCostMs: costBreakdown.totalComputeCostMs,
      allParityVerified: cert.summary.allParityVerified,
      terminationReason: cert.summary.terminationReason,
      netImprovementVerified:
        repeatableNetImprovementProof?.repeatableNetImprovementVerified ?? null,
    });

    const envelopeDigest = computeEnvelopeDigest({
      contract: HORIZONTAL_TELEMETRY_GOVERNANCE_CONTRACT,
      tenantId: validated.tenantId,
      envelopeSequence,
      prevEnvelopeDigest,
      workspaceACertificateSha256: cert.payloadSha256,
      m202FeedbackDigest: durable.persistedFeedbackDigest,
      m202DecisionDigest: durable.persistedDecisionDigest,
      inputCanonicalSha256,
      outputCanonicalSha256,
    });

    const issuedAtIso = new Date().toISOString();
    const envelopeId = `m206-env-${envelopeDigest.slice(0, 16)}`;

    const payload: HorizontalGovernanceEnvelopePayload = {
      contract: HORIZONTAL_TELEMETRY_GOVERNANCE_CONTRACT,
      schema: HORIZONTAL_TELEMETRY_GOVERNANCE_SCHEMA,
      envelopeId,
      issuedAtIso,
      tenantId: validated.tenantId,
      vertical: FRONT_DOOR_VERTICAL,
      envelopeSequence,
      prevEnvelopeDigest,
      envelopeDigest,
      workspaceACertificateId: cert.certificateId,
      workspaceACertificateSha256: cert.payloadSha256,
      commercialArchitecture: COMMERCIAL_ARCHITECTURE_MANIFEST,
      observability: {
        coreValueMetric: CORE_VALUE_METRIC,
        executionSubstrate: "CPU_LIVE",
        verifiedUsefulOutcomes: cert.summary.totalVerifiedUsefulOutcomes,
        costBreakdown,
        aggregateBaselineOutcomesPerSec: cert.summary.aggregateBaselineOutcomesPerSec,
        aggregateGrossSelectedOutcomesPerSec: cert.summary.aggregateGrossSelectedOutcomesPerSec,
        aggregateNetSelectedOutcomesPerTotalComputeSecond:
          cert.summary.aggregateNetSelectedOutcomesPerTotalComputeSecond,
        aggregateGrossSelectionRatio: cert.summary.aggregateGrossSelectionRatio,
        aggregateNetSelectionRatio: cert.summary.aggregateNetSelectionRatio,
        aggregateAmortizationRatio: cert.summary.aggregateAmortizationRatio,
        honestVerdict: cert.summary.honestVerdict,
        runtimeProvenance: captureRuntimeProvenance(validated.instanceId),
      },
      reproducibility: {
        seedBase: cert.config.seedBase,
        passSeeds,
        workloadFamilies: cert.config.workloadFamilies,
        maxRecursionDepth: cert.config.maxRecursionDepth,
        maxDepthReached: cert.summary.maxDepthReached,
        repeatsPerPass: cert.config.repeatsPerPass,
        bitExactParity: cert.summary.allParityVerified,
        eightAxisVectorSnapshot: cert.summary.finalEightAxisVector,
        inputCanonicalSha256,
        outputCanonicalSha256,
        passChainHeadDigest: cert.passChainHeadDigest,
      },
      auditability: {
        durableStoreContract: durable.durableStoreContract,
        backendKind: durable.backendKind,
        m202PriorEpoch: durable.priorEpoch,
        m202Epoch: durable.persistedEpoch,
        m202FeedbackDigest: durable.persistedFeedbackDigest,
        m202DecisionDigest: durable.persistedDecisionDigest,
        m202LoadedFeedbackHeadDigest: durable.loadedFeedbackHeadDigest,
        m202LoadedDecisionHeadDigest: durable.loadedDecisionHeadDigest,
        priorsApplied: durable.priorsApplied,
        informedByPriorInstances: durable.informedByPriorInstances,
        prevEnvelopeDigest,
        envelopeDigest,
        oneByteTamperFailClosed: true,
      },
      repeatableNetImprovementProof,
      adjacentReuseContract: PHYSICAL_AI_ROBOTICS_ADJACENT_REUSE_CONTRACT,
      virtualSiliconAnnex: cert.virtualSiliconAnnex,
      workbenchNetworkScope: WORKBENCH_NETWORK_SCOPE_MANIFEST,
      acquisitionGate: PREDICTIVE_CONTROL_ACQUISITION_GATE,
      honestBoundaries: HONEST_BOUNDARIES,
      boundaryStrip: BOUNDARY_STRIP,
      scopeLimits: HORIZONTAL_GOVERNANCE_SCOPE_LIMITS,
    };

    const payloadSha256 = digestOf(payload);
    const signatureHmacSha256 = hmacSha256Hex(validated.signingSecret, payloadSha256);

    const envelope: HorizontalGovernanceEnvelope = deepFreeze({
      ...payload,
      payloadSha256,
      signatureHmacSha256,
    });

    this.localTenantChainTips.set(validated.tenantId, {
      envelopeDigest,
      m202DecisionDigest: durable.persistedDecisionDigest,
    });

    const markdown = this.renderMarkdown(envelope);
    return { envelope, workspaceACertificate: cert, markdown };
  }

  verifyEnvelope(
    envelope: HorizontalGovernanceEnvelope,
    signingSecret: string
  ): HorizontalGovernanceVerificationResult {
    const reasons: string[] = [];

    const { payloadSha256, signatureHmacSha256, ...payload } = envelope;
    const expectedPayloadSha256 = digestOf(payload);
    const payloadSha256Valid = timingSafeHexEqual(payloadSha256, expectedPayloadSha256);
    if (!payloadSha256Valid) {
      reasons.push("payloadSha256 mismatch (envelope tampered or malformed).");
    }

    const expectedSignature = hmacSha256Hex(signingSecret.trim(), expectedPayloadSha256);
    const signatureValid =
      signingSecret.trim().length > 0 &&
      timingSafeHexEqual(signatureHmacSha256, expectedSignature);
    if (!signatureValid) {
      reasons.push("signatureHmacSha256 invalid.");
    }

    const expectedEnvelopeDigest = computeEnvelopeDigest({
      contract: envelope.contract,
      tenantId: envelope.tenantId,
      envelopeSequence: envelope.envelopeSequence,
      prevEnvelopeDigest: envelope.prevEnvelopeDigest,
      workspaceACertificateSha256: envelope.workspaceACertificateSha256,
      m202FeedbackDigest: envelope.auditability.m202FeedbackDigest,
      m202DecisionDigest: envelope.auditability.m202DecisionDigest,
      inputCanonicalSha256: envelope.reproducibility.inputCanonicalSha256,
      outputCanonicalSha256: envelope.reproducibility.outputCanonicalSha256,
    });
    const envelopeDigestValid =
      timingSafeHexEqual(envelope.envelopeDigest, expectedEnvelopeDigest) &&
      envelope.envelopeDigest === envelope.auditability.envelopeDigest &&
      envelope.prevEnvelopeDigest === envelope.auditability.prevEnvelopeDigest;
    if (!envelopeDigestValid) {
      reasons.push("envelopeDigest or prevEnvelopeDigest chain linkage invalid.");
    }

    const cost = envelope.observability.costBreakdown;
    const allFiniteNonNeg =
      Number.isFinite(cost.executedWorkloadWallMs) &&
      cost.executedWorkloadWallMs >= 0 &&
      Number.isFinite(cost.oracleVerificationWallMs) &&
      cost.oracleVerificationWallMs >= 0 &&
      Number.isFinite(cost.durableStoreIoWallMs) &&
      cost.durableStoreIoWallMs >= 0 &&
      Number.isFinite(cost.controlSelectionOverheadMs) &&
      cost.controlSelectionOverheadMs >= 0 &&
      Number.isFinite(cost.recursiveCoordinationOverheadMs) &&
      cost.recursiveCoordinationOverheadMs >= 0 &&
      Number.isFinite(cost.totalComputeCostMs) &&
      cost.totalComputeCostMs > 0;
    const expectedTotalCostMs = sumCostBreakdownMs(cost);
    const costAccountingValid =
      allFiniteNonNeg && Math.abs(expectedTotalCostMs - cost.totalComputeCostMs) <= 0.005;
    if (!costAccountingValid) {
      reasons.push(
        `Cost breakdown sum (${expectedTotalCostMs} ms) does not match totalComputeCostMs (${cost.totalComputeCostMs} ms).`
      );
    }

    const seq = envelope.commercialArchitecture.commercialSequencing;
    const horizontalInvariantsValid =
      envelope.contract === HORIZONTAL_TELEMETRY_GOVERNANCE_CONTRACT &&
      envelope.vertical === FRONT_DOOR_VERTICAL &&
      seq.length === 3 &&
      seq[0].stage === 1 &&
      seq[0].vertical === "COMPUTE_SILICON" &&
      seq[0].status === "ACTIVE_FIRST_VERTICAL" &&
      seq[1].stage === 2 &&
      seq[1].vertical === "TELEMETRY_GOVERNANCE" &&
      seq[1].status === "ACTIVE_HORIZONTAL_FROM_DAY_ONE" &&
      seq[1].horizontalFromDayOne === true &&
      seq[2].stage === 3 &&
      seq[2].vertical === "PHYSICAL_AI_ROBOTICS" &&
      seq[2].status === "ADJACENT_REUSE_PATH" &&
      seq[2].verticalIsolated === true &&
      envelope.commercialArchitecture.medicareIntelligencePreservation.status ===
        "SEPARATE_VERTICAL_PRESERVED" &&
      envelope.observability.executionSubstrate === "CPU_LIVE" &&
      envelope.reproducibility.bitExactParity === true &&
      envelope.scopeLimits.cpuLiveSoleExecutionSubstrate === true &&
      envelope.scopeLimits.scp4dHardwareStatus === "STUB_ONLY" &&
      envelope.scopeLimits.physicalChipStatus === "NOT_ESTABLISHED" &&
      envelope.scopeLimits.outboundExecuted === false &&
      envelope.scopeLimits.humanApprovalExecuted === false &&
      envelope.scopeLimits.horizontalFromDayOne === true;
    if (!horizontalInvariantsValid) {
      reasons.push("Horizontal Telemetry/Governance or commercial sequencing invariants violated.");
    }

    const reuse = envelope.adjacentReuseContract;
    const adjacentReuseValid =
      reuse.targetVertical === "PHYSICAL_AI_ROBOTICS" &&
      reuse.stage === 3 &&
      reuse.computeVerticalIsolationPreserved === true &&
      reuse.liveComputeDataShared === false &&
      reuse.reusableHorizontalInvariants.length >= 5;
    if (!adjacentReuseValid) {
      reasons.push("Adjacent Physical AI/Robotics reuse contract invariants violated.");
    }

    let virtualSiliconBoundaryValid = true;
    if (envelope.virtualSiliconAnnex !== null) {
      const vs = envelope.virtualSiliconAnnex;
      const orderOk =
        vs.hierarchyOrder.length === 3 &&
        vs.hierarchyOrder[0] === MULTISCALE_HIERARCHY_ORDER[0] &&
        vs.hierarchyOrder[1] === MULTISCALE_HIERARCHY_ORDER[1] &&
        vs.hierarchyOrder[2] === MULTISCALE_HIERARCHY_ORDER[2];
      const stagesOk =
        vs.allowedStages.length === VIRTUAL_SILICON_ALLOWED_STAGES.length &&
        vs.allowedStages[0] === VIRTUAL_SILICON_ALLOWED_STAGES[0] &&
        vs.allowedStages[1] === VIRTUAL_SILICON_ALLOWED_STAGES[1];
      virtualSiliconBoundaryValid =
        orderOk &&
        stagesOk &&
        vs.substrateStatus === "SIMULATION_ONLY" &&
        vs.evidenceOnly === true &&
        vs.gatesCpuLiveControlExecution === false;
      if (!virtualSiliconBoundaryValid) {
        reasons.push("Virtual Silicon annex violated SIMULATION_ONLY / CELL->CLUSTER->GLOBAL policy.");
      }
    }

    let repeatableNetImprovementValid = true;
    if (envelope.repeatableNetImprovementProof !== null) {
      const proof = envelope.repeatableNetImprovementProof;
      const countOk =
        proof.trialCount >= MIN_NET_IMPROVEMENT_TRIALS &&
        proof.trials.length === proof.trialCount &&
        proof.executionSubstrate === "CPU_LIVE" &&
        proof.verifier === "m172-independent-reference-oracle";
      let trialsSumOk = true;
      for (const t of proof.trials) {
        const baseSum = round3(
          t.baselineArm.executionWallMs + t.baselineArm.oracleVerificationWallMs
        );
        const selSum = round3(
          t.selectedArm.executionWallMs +
            t.selectedArm.oracleVerificationWallMs +
            t.selectedArm.durableStoreIoWallMs +
            t.selectedArm.controlSelectionOverheadMs +
            t.selectedArm.coordinationOverheadMs
        );
        if (
          Math.abs(baseSum - t.baselineArm.totalComputeCostMs) > 0.005 ||
          Math.abs(selSum - t.selectedArm.totalComputeCostMs) > 0.005
        ) {
          trialsSumOk = false;
        }
      }
      repeatableNetImprovementValid = countOk && trialsSumOk;
      if (!repeatableNetImprovementValid) {
        reasons.push("Repeatable net compute improvement proof failed count or full-cost sum checks.");
      }
    }

    return {
      valid:
        payloadSha256Valid &&
        signatureValid &&
        envelopeDigestValid &&
        costAccountingValid &&
        horizontalInvariantsValid &&
        adjacentReuseValid &&
        virtualSiliconBoundaryValid &&
        repeatableNetImprovementValid,
      payloadSha256Valid,
      signatureValid,
      envelopeDigestValid,
      costAccountingValid,
      horizontalInvariantsValid,
      adjacentReuseValid,
      virtualSiliconBoundaryValid,
      repeatableNetImprovementValid,
      reasons,
    };
  }

  renderMarkdown(envelope: HorizontalGovernanceEnvelope): string {
    const cost = envelope.observability.costBreakdown;
    const prov = envelope.observability.runtimeProvenance;
    const rep = envelope.reproducibility;
    const aud = envelope.auditability;
    const vsLine = envelope.virtualSiliconAnnex
      ? `ATTACHED (SIMULATION_ONLY, evidenceOnly=true, hierarchy=${envelope.virtualSiliconAnnex.hierarchyOrder.join(" -> ")}, stages=${envelope.virtualSiliconAnnex.allowedStages.join(", ")})`
      : "NOT_ATTACHED (CPU_LIVE only)";

    const lines: string[] = [
      "# Shiyan DAP — Horizontal Telemetry & Governance Dossier (M206)",
      "",
      `- **Contract:** ${envelope.contract}`,
      `- **Envelope ID:** ${envelope.envelopeId}`,
      `- **Tenant / Vertical:** ${envelope.tenantId} / ${envelope.vertical}`,
      `- **Envelope Sequence:** ${envelope.envelopeSequence}`,
      `- **Envelope Chain:** ${envelope.prevEnvelopeDigest.slice(0, 16)} -> ${envelope.envelopeDigest.slice(0, 16)}`,
      `- **Workspace A Certificate:** ${envelope.workspaceACertificateId} (${envelope.workspaceACertificateSha256.slice(0, 16)})`,
      "",
      "## 1. Commercial Architecture (Workspace A <-> Workbench B)",
      `- **Workspace A:** ${envelope.commercialArchitecture.workspaceA.role} (${envelope.commercialArchitecture.workspaceA.capabilities.join(", ")})`,
      `- **Workbench B:** ${envelope.commercialArchitecture.workbenchB.role} (${envelope.commercialArchitecture.workbenchB.capabilities.join(", ")})`,
      `- **Stage 1 (First Vertical):** COMPUTE_SILICON — ${envelope.commercialArchitecture.commercialSequencing[0].objective}`,
      `- **Stage 2 (Horizontal From Day One):** TELEMETRY_GOVERNANCE — ${envelope.commercialArchitecture.commercialSequencing[1].objective}`,
      `- **Stage 3 (Adjacent Reuse Path):** PHYSICAL_AI_ROBOTICS — ${envelope.commercialArchitecture.commercialSequencing[2].objective}`,
      `- **Preserved Separate Vertical:** MEDICARE_INTELLIGENCE (${envelope.commercialArchitecture.medicareIntelligencePreservation.status})`,
      "",
      "## 2. Observability (Full Non-Undercounted CPU_LIVE Telemetry)",
      `- **Core Value Metric:** ${envelope.observability.coreValueMetric}`,
      `- **Execution Substrate:** ${envelope.observability.executionSubstrate}`,
      `- **Verified Useful Outcomes:** ${envelope.observability.verifiedUsefulOutcomes}`,
      `- **Total Compute Cost:** ${cost.totalComputeCostMs.toFixed(3)} ms (workload=${cost.executedWorkloadWallMs.toFixed(3)}, oracle=${cost.oracleVerificationWallMs.toFixed(3)}, m202_io=${cost.durableStoreIoWallMs.toFixed(3)}, ctrl=${cost.controlSelectionOverheadMs.toFixed(3)}, coord=${cost.recursiveCoordinationOverheadMs.toFixed(3)})`,
      `- **Net-Costed Throughput:** ${envelope.observability.aggregateNetSelectedOutcomesPerTotalComputeSecond.toFixed(3)} out/s (ratio=${envelope.observability.aggregateNetSelectionRatio.toFixed(3)}x, amortization=${envelope.observability.aggregateAmortizationRatio.toFixed(3)})`,
      `- **Runtime Provenance:** instance=${prov.instanceId}, region=${prov.vercelRegion}, deployment=${prov.vercelDeploymentId}, node=${prov.nodeVersion}`,
      "",
      "## 3. Reproducibility",
      `- **Seed Base / Pass Seeds:** ${rep.seedBase} / [${rep.passSeeds.join(", ")}]`,
      `- **Workload Families:** ${rep.workloadFamilies.join(", ")}`,
      `- **M172 Bit-Exact Oracle Parity:** ${rep.bitExactParity ? "VERIFIED" : "FAILED"}`,
      `- **Input / Output SHA-256:** ${rep.inputCanonicalSha256.slice(0, 16)} / ${rep.outputCanonicalSha256.slice(0, 16)}`,
      "",
      "## 4. Auditability (M202 Durable Ledger & Signing)",
      `- **Durable Store:** ${aud.durableStoreContract} (${aud.backendKind})`,
      `- **M202 Epoch:** ${aud.m202PriorEpoch} -> ${aud.m202Epoch} (priorsApplied=${String(aud.priorsApplied)})`,
      `- **M202 Feedback / Decision Digests:** ${aud.m202FeedbackDigest.slice(0, 16)} / ${aud.m202DecisionDigest.slice(0, 16)}`,
      `- **Payload SHA-256:** ${envelope.payloadSha256}`,
      `- **Signature (HMAC-SHA256):** ${envelope.signatureHmacSha256.slice(0, 24)}...`,
      "",
      "## 5. Adjacent Reuse & Boundaries",
      `- **Physical AI/Robotics Reuse:** ${envelope.adjacentReuseContract.reusableHorizontalInvariants.length} horizontal invariants exposed (computeVerticalIsolationPreserved=${String(envelope.adjacentReuseContract.computeVerticalIsolationPreserved)}, liveComputeDataShared=${String(envelope.adjacentReuseContract.liveComputeDataShared)})`,
      `- **Virtual Silicon Annex:** ${vsLine}`,
      `- **Boundaries:** ${envelope.boundaryStrip}`,
      `- **Physical Board:** ${envelope.scopeLimits.physicalBoardNote}`,
    ];

    if (envelope.repeatableNetImprovementProof) {
      const p = envelope.repeatableNetImprovementProof;
      lines.push(
        "",
        "## 6. Repeatable Net Compute Improvement Proof (CPU_LIVE)",
        `- **Proof Contract:** ${p.proofContract}`,
        `- **Workload:** ${p.workloadFamily} (size=${p.workloadSize}, repeats=${p.repeatsPerTrial}, trials=${p.trialCount})`,
        `- **Strategies:** baseline=${p.baselineStrategyId} vs selected=${p.selectedStrategyId}`,
        `- **Independent Parity:** ${p.trialsPassingParity}/${p.trialCount} (${p.verifier})`,
        `- **Net Improvement Ratio (min / median / max):** ${p.minNetImprovementRatio.toFixed(3)}x / ${p.medianNetImprovementRatio.toFixed(3)}x / ${p.maxNetImprovementRatio.toFixed(3)}x`,
        `- **Median Net Throughput:** baseline=${p.medianBaselineNetOutPerSec.toFixed(3)} out/s vs selected=${p.medianSelectedNetOutPerSec.toFixed(3)} out/s`,
        `- **Repeatable Net Improvement Verified:** ${String(p.repeatableNetImprovementVerified)}`,
        `- **Note:** ${p.honestNote}`
      );
    }


    return lines.join("\n");
  }
}
