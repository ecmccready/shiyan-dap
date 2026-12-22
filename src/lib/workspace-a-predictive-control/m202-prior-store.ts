/**
 * M203 -> M202 Durable Feedback & Learning Store Adapter.
 *
 * Bridges Workspace A Predictive Control Engine (M203) directly onto M202's
 * hash-chained DurableFeedbackDecisionStore (aethel_m202_feedback_ledger +
 * aethel_m202_decision_records).
 *
 * - Supports NeonPostgresExecutor when DATABASE_URL is configured, or
 *   M202InMemorySqlExecutor for deterministic offline/CI verification.
 * - Reloads tenant-scoped priors exclusively from M202's verified SQL ledger
 *   (zero hidden in-memory state), so fresh cold-started runtimes sharing only
 *   the M202 SQL store deterministically reconstruct identical prior digests.
 * - Preserves strict tenant isolation, optimistic epoch fencing, and fail-closed
 *   1-byte tamper detection from M202's DurableFeedbackDecisionStore.
 */
import type { CpuFamilyId } from "../autonomous-optimization-proof/contract";
import { NeonPostgresExecutor, type SqlQueryExecutor } from "../cloud-persistence-neon";
import {
  CORE_VALUE_METRIC as M202_CORE_VALUE_METRIC,
  DURABLE_DECISION_RECORD_SCHEMA,
  DURABLE_FEEDBACK_DECISIONS_CONTRACT,
  DURABLE_FEEDBACK_ENTRY_SCHEMA,
  FRONT_DOOR_VERTICAL as M202_FRONT_DOOR_VERTICAL,
  canonicalSha256 as m202CanonicalSha256,
  type DurableDecisionPayload,
  type DurableDecisionRecord,
  type DurableFeedbackEntry,
  type DurableFeedbackEntryPayload,
  type FamilyFeedbackMeasurement,
  type WorkspaceADecisionKind,
  type WorkspaceAFamilyPriorRank,
} from "../durable-feedback-decisions/contract";
import {
  DurableFeedbackDecisionStore,
  M202InMemorySqlExecutor,
  type HydratedTenantDurableState,
} from "../durable-feedback-decisions/store";
import {
  PREDICTOR_PRIOR_STATE_SCHEMA,
  clampRange,
  digestOf,
  round6,
  type ControlExecutionMode,
  type DurableLearningStoreRecord,
  type FamilyPredictorPrior,
  type PredictiveControlCycleRecord,
  type TenantPredictorPriorState,
} from "./contract";

const EMA_ALPHA = 0.4;

export function emptyPredictorPriorState(tenantId: string): TenantPredictorPriorState {
  return {
    schema: PREDICTOR_PRIOR_STATE_SCHEMA,
    tenantId,
    requestSequence: 0,
    prevPriorStateDigest: "GENESIS",
    familyPriors: {},
    priorStateDigest: "GENESIS",
  };
}

export function sealPredictorPriorState(
  unsigned: Omit<TenantPredictorPriorState, "priorStateDigest">
): TenantPredictorPriorState {
  return {
    ...unsigned,
    priorStateDigest: digestOf(unsigned),
  };
}

/**
 * Deterministically replay M202's verified feedback ledger entries into M203's
 * hash-chained TenantPredictorPriorState. Because this pure replay depends only
 * on persisted M202 rows, a cold-started runtime instance reconstructs the
 * exact same priorStateDigest as the instance that wrote the previous epoch.
 */
export function derivePriorStateFromM202Feedback(
  tenantId: string,
  feedbackEntries: readonly DurableFeedbackEntry[]
): TenantPredictorPriorState {
  let state = emptyPredictorPriorState(tenantId);

  for (let i = 0; i < feedbackEntries.length; i += 1) {
    const entry = feedbackEntries[i];
    const nextRequestSequence = state.requestSequence + 1;
    const updatedFamilyPriors: Record<string, FamilyPredictorPrior> = {
      ...state.familyPriors,
    };

    for (const fm of entry.payload.familyMeasurements) {
      const prev = state.familyPriors[fm.familyId];
      const priorObs = prev ? prev.observations : 0;
      const updatedObs = priorObs + Math.max(1, fm.repeats);

      const avgNetSel = fm.optimizedOutcomesPerSec;
      const avgNetBase = fm.baselineOutcomesPerSec;
      const avgNetRatio = fm.efficiencyRatio;
      const estNetRegret =
        avgNetRatio >= 1 ? 0 : round6(Math.max(0, Math.min(1, 1 - avgNetRatio)));

      const emaNetSelectedOutcomesPerSec = prev
        ? round6(EMA_ALPHA * avgNetSel + (1 - EMA_ALPHA) * prev.emaNetSelectedOutcomesPerSec)
        : round6(avgNetSel);
      const emaNetBaselineOutcomesPerSec = prev
        ? round6(EMA_ALPHA * avgNetBase + (1 - EMA_ALPHA) * prev.emaNetBaselineOutcomesPerSec)
        : round6(avgNetBase);
      const emaNetSelectionRatio = prev
        ? round6(EMA_ALPHA * avgNetRatio + (1 - EMA_ALPHA) * prev.emaNetSelectionRatio)
        : round6(avgNetRatio);
      const emaRealizedNetRegret = prev
        ? round6(EMA_ALPHA * estNetRegret + (1 - EMA_ALPHA) * prev.emaRealizedNetRegret)
        : round6(estNetRegret);

      const priorBias = prev ? prev.confidenceCalibrationBias : 0;
      const biasStep = !fm.bitExactParity
        ? -0.15
        : avgNetRatio >= 1.05 && estNetRegret <= 0.05
          ? 0.03
          : avgNetRatio < 0.95
            ? -0.04
            : 0.005;
      const updatedBias = clampRange(priorBias + biasStep, -0.25, 0.15);
      const preferredMode: ControlExecutionMode =
        fm.bitExactParity && emaNetSelectionRatio >= 1.0
          ? "OPTIMIZED_CANDIDATE"
          : "BASELINE_SAFE_FALLBACK";

      updatedFamilyPriors[fm.familyId] = {
        familyId: fm.familyId,
        observations: updatedObs,
        emaNetSelectedOutcomesPerSec,
        emaNetBaselineOutcomesPerSec,
        emaNetSelectionRatio,
        emaRealizedNetRegret,
        confidenceCalibrationBias: updatedBias,
        preferredMode,
        lastUpdatedRequestSequence: nextRequestSequence,
      };
    }

    state = sealPredictorPriorState({
      schema: PREDICTOR_PRIOR_STATE_SCHEMA,
      tenantId,
      requestSequence: nextRequestSequence,
      prevPriorStateDigest: state.priorStateDigest,
      familyPriors: updatedFamilyPriors,
    });
  }

  return state;
}

function buildCumulativeRankedPriors(
  entries: readonly DurableFeedbackEntry[]
): readonly WorkspaceAFamilyPriorRank[] {
  const buckets = new Map<
    CpuFamilyId,
    { count: number; ratioSum: number; optOutSum: number; parityPasses: number }
  >();

  for (const e of entries) {
    for (const fm of e.payload.familyMeasurements) {
      const existing = buckets.get(fm.familyId) ?? {
        count: 0,
        ratioSum: 0,
        optOutSum: 0,
        parityPasses: 0,
      };
      existing.count += 1;
      existing.ratioSum += fm.efficiencyRatio;
      existing.optOutSum += fm.optimizedOutcomesPerSec;
      if (fm.bitExactParity) existing.parityPasses += 1;
      buckets.set(fm.familyId, existing);
    }
  }

  const rows: Array<Omit<WorkspaceAFamilyPriorRank, "rank">> = [];
  for (const [familyId, b] of buckets.entries()) {
    rows.push({
      familyId,
      observationCount: b.count,
      meanEfficiencyRatio: round6(b.ratioSum / b.count),
      meanOptimizedOutcomesPerSec: round6(b.optOutSum / b.count),
      parityPassRate: round6(b.parityPasses / b.count),
    });
  }

  rows.sort((a, b) => {
    if (b.parityPassRate !== a.parityPassRate) return b.parityPassRate - a.parityPassRate;
    if (b.meanEfficiencyRatio !== a.meanEfficiencyRatio) {
      return b.meanEfficiencyRatio - a.meanEfficiencyRatio;
    }
    return a.familyId.localeCompare(b.familyId);
  });

  return rows.map((r, idx) => ({ rank: idx + 1, ...r }));
}

export interface LoadedM202TenantPriors {
  readonly priorState: TenantPredictorPriorState;
  readonly hydrated: HydratedTenantDurableState;
  readonly priorInstanceIds: readonly string[];
  readonly priorM202Epoch: number;
}

export interface PersistM203ControlRunInput {
  readonly tenantId: string;
  readonly hydrated: HydratedTenantDurableState;
  readonly cycleRecords: readonly PredictiveControlCycleRecord[];
  readonly workloadFamilies: readonly CpuFamilyId[];
  readonly finalControlDigest: string;
  readonly allCyclesBitExact: boolean;
  readonly totalVerifiedOutcomes: number;
  readonly totalBaselineWallMs: number;
  readonly totalNetComputeCostMs: number;
  readonly netBaselineOutcomesPerSec: number;
  readonly netSelectedOutcomesPerSec: number;
  readonly netSelectionRatio: number;
  readonly minConfidenceThreshold: number;
  readonly optimizedModeCycles: number;
  readonly safeFallbackCycles: number;
  readonly recordedAt: string;
}

export interface PersistM203ControlRunResult {
  readonly updatedPriorState: TenantPredictorPriorState;
  readonly durableLearningStore: DurableLearningStoreRecord;
}

export interface M202DurablePriorStoreOptions {
  readonly store?: DurableFeedbackDecisionStore;
  readonly sql?: SqlQueryExecutor;
  readonly databaseUrl?: string | null;
  readonly instanceId?: string;
}

let instanceCounter = 0;

function generateInstanceId(): string {
  instanceCounter += 1;
  const region = process.env.VERCEL_REGION?.trim() || "local";
  return "m203-ctrl-" + region + "-" + String(process.pid) + "-" + String(instanceCounter);
}

export class M202DurablePredictiveControlPriorStore {
  readonly m202Store: DurableFeedbackDecisionStore;
  readonly instanceId: string;
  private readonly ownedExecutor: NeonPostgresExecutor | null;

  constructor(options?: M202DurablePriorStoreOptions) {
    this.instanceId = options?.instanceId?.trim() || generateInstanceId();
    if (options?.store) {
      this.m202Store = options.store;
      this.ownedExecutor = null;
    } else if (options?.sql) {
      this.m202Store = new DurableFeedbackDecisionStore(options.sql);
      this.ownedExecutor = null;
    } else if (options?.databaseUrl && options.databaseUrl.trim().length > 0) {
      const exec = new NeonPostgresExecutor(options.databaseUrl.trim());
      this.ownedExecutor = exec;
      this.m202Store = new DurableFeedbackDecisionStore(exec);
    } else {
      this.ownedExecutor = null;
      this.m202Store = new DurableFeedbackDecisionStore(new M202InMemorySqlExecutor());
    }
  }

  get backendKind(): "neon-postgres" | "in-memory-transactional-sql" {
    return this.m202Store.backendKind;
  }

  async close(): Promise<void> {
    if (this.ownedExecutor) {
      await this.ownedExecutor.close();
    }
  }

  async loadTenantPriors(tenantId: string): Promise<LoadedM202TenantPriors> {
    const hydrated = await this.m202Store.loadTenantState(tenantId);
    const priorState = derivePriorStateFromM202Feedback(tenantId, hydrated.feedbackEntries);
    const priorInstanceIds = Array.from(
      new Set(hydrated.feedbackEntries.map((e) => e.payload.instanceId))
    );
    return {
      priorState,
      hydrated,
      priorInstanceIds,
      priorM202Epoch: hydrated.currentEpoch,
    };
  }

  async persistControlRun(input: PersistM203ControlRunInput): Promise<PersistM203ControlRunResult> {
    const nextSeq = input.hydrated.currentEpoch + 1;
    const nextEpoch = nextSeq;

    const familyMeasurements: FamilyFeedbackMeasurement[] = [];
    for (const familyId of input.workloadFamilies) {
      const famCycles = input.cycleRecords.filter((c) => c.workloadFamily === familyId);
      if (famCycles.length === 0) continue;

      const avgNetSel = round6(
        famCycles.reduce((a, c) => a + c.netCosted.netSelectedOutcomesPerTotalComputeSecond, 0) /
          famCycles.length
      );
      const avgNetBase = round6(
        famCycles.reduce((a, c) => a + c.netCosted.netBaselineOutcomesPerTotalComputeSecond, 0) /
          famCycles.length
      );
      const avgNetRatio = round6(
        famCycles.reduce((a, c) => a + c.netCosted.netSelectionRatio, 0) / famCycles.length
      );
      const baselineDurationMs = round6(
        famCycles.reduce((a, c) => a + c.baselineSample.totalComputeCostCpuMs, 0)
      );
      const optimizedDurationMs = round6(
        famCycles.reduce((a, c) => a + c.netCosted.totalComputeCostMs, 0)
      );
      const famAllBitExact = famCycles.every(
        (c) => c.executedSample.verified && c.executedSample.bitExact
      );

      familyMeasurements.push({
        familyId,
        baselineStrategyId: famCycles[0].decision.baselineStrategyId,
        optimizedStrategyId: famCycles[0].decision.candidateStrategyId,
        repeats: famCycles.length,
        baselineDurationMs,
        optimizedDurationMs,
        baselineOutcomesPerSec: avgNetBase,
        optimizedOutcomesPerSec: avgNetSel,
        efficiencyRatio: avgNetRatio,
        bitExactParity: famAllBitExact,
      });
    }

    const feedbackPayload: DurableFeedbackEntryPayload = {
      schema: DURABLE_FEEDBACK_ENTRY_SCHEMA,
      contract: DURABLE_FEEDBACK_DECISIONS_CONTRACT,
      tenantId: input.tenantId,
      verticalId: M202_FRONT_DOOR_VERTICAL,
      seq: nextSeq,
      epoch: nextEpoch,
      prevEntryDigest: input.hydrated.feedbackHeadDigest,
      sourceReceiptDigest: input.finalControlDigest,
      substrate: "CPU_LIVE",
      metric: M202_CORE_VALUE_METRIC,
      allBitExactParity: input.allCyclesBitExact,
      totalVerifiedOutcomes: input.totalVerifiedOutcomes,
      totalBaselineComputeMs: round6(input.totalBaselineWallMs),
      totalOptimizedComputeMs: round6(input.totalNetComputeCostMs),
      baselineOutcomesPerSec: round6(input.netBaselineOutcomesPerSec),
      optimizedOutcomesPerSec: round6(input.netSelectedOutcomesPerSec),
      efficiencyRatio: round6(input.netSelectionRatio),
      familyMeasurements,
      instanceId: this.instanceId,
      recordedAt: input.recordedAt,
    };
    const feedbackEntry: DurableFeedbackEntry = {
      payload: feedbackPayload,
      entryDigest: m202CanonicalSha256(feedbackPayload),
    };

    const allEntries = [...input.hydrated.feedbackEntries, feedbackEntry];
    const rankedPriors = buildCumulativeRankedPriors(allEntries);
    const priorTopFamily =
      input.hydrated.latestRankedPriors.length > 0
        ? input.hydrated.latestRankedPriors[0].familyId
        : null;
    const nextTopFamily =
      rankedPriors.length > 0 ? rankedPriors[0].familyId : input.workloadFamilies[0];

    const meanConfidence =
      input.cycleRecords.length > 0
        ? round6(
            input.cycleRecords.reduce((a, c) => a + c.decision.confidence, 0) /
              input.cycleRecords.length
          )
        : 0;

    const safetyTriggers = Array.from(
      new Set(
        input.cycleRecords
          .filter((c) => c.decision.fallbackTriggered)
          .map((c) => c.decision.fallbackReason)
      )
    );

    const chosenExecutionMode: ControlExecutionMode =
      input.optimizedModeCycles >= input.safeFallbackCycles
        ? "OPTIMIZED_CANDIDATE"
        : "BASELINE_SAFE_FALLBACK";

    let decisionKind: WorkspaceADecisionKind = chosenExecutionMode;
    if (!input.allCyclesBitExact) {
      decisionKind = "DRIFT_CONTAINMENT_HALT";
    } else if (priorTopFamily !== null && priorTopFamily !== nextTopFamily) {
      decisionKind = "PRIOR_RERANK";
    }

    const citedFeedbackDigests = allEntries.map((e) => e.entryDigest);
    const priorInstanceIds = Array.from(
      new Set(input.hydrated.feedbackEntries.map((e) => e.payload.instanceId))
    );

    const decisionPayload: DurableDecisionPayload = {
      schema: DURABLE_DECISION_RECORD_SCHEMA,
      contract: DURABLE_FEEDBACK_DECISIONS_CONTRACT,
      tenantId: input.tenantId,
      verticalId: M202_FRONT_DOOR_VERTICAL,
      seq: nextSeq,
      epoch: nextEpoch,
      prevDecisionDigest: input.hydrated.decisionHeadDigest,
      decisionKind,
      chosenExecutionMode,
      confidence: meanConfidence,
      minConfidenceThreshold: input.minConfidenceThreshold,
      minEfficiencyRatioFloor: 0.75,
      observedEfficiencyRatio: round6(input.netSelectionRatio),
      safetyTriggers,
      rationale:
        "M203 Workspace A Predictive Control Engine persisted net-costed CPU_LIVE run (controlDigest=" +
        input.finalControlDigest.slice(0, 12) +
        ", netSelectionRatio=" +
        String(round6(input.netSelectionRatio)) +
        "x, mode=" +
        chosenExecutionMode +
        ") into M202 DurableFeedbackDecisionStore.",
      linkedFeedbackDigest: feedbackEntry.entryDigest,
      citedFeedbackDigests,
      priorTopFamily,
      nextTopFamily,
      rankedPriors,
      informedByPriorInstances: priorInstanceIds,
      outboundExecuted: false,
      humanApprovalExecuted: false,
      instanceId: this.instanceId,
      recordedAt: input.recordedAt,
    };
    const decisionRecord: DurableDecisionRecord = {
      payload: decisionPayload,
      decisionDigest: m202CanonicalSha256(decisionPayload),
    };

    const appended = await this.m202Store.appendFeedbackAndDecision({
      tenantId: input.tenantId,
      expectedEpoch: input.hydrated.currentEpoch,
      feedbackEntry,
      decisionRecord,
    });

    const updatedPriorState = derivePriorStateFromM202Feedback(input.tenantId, allEntries);
    const survivedColdRestart =
      input.hydrated.currentEpoch > 0 && priorInstanceIds.some((id) => id !== this.instanceId);

    return {
      updatedPriorState,
      durableLearningStore: {
        backedBy: "M202_DURABLE_FEEDBACK_DECISION_STORE",
        backendKind: this.backendKind,
        instanceId: this.instanceId,
        priorInstanceIds,
        priorM202Epoch: input.hydrated.currentEpoch,
        m202Epoch: appended.epoch,
        m202FeedbackDigest: appended.feedbackDigest,
        m202DecisionDigest: appended.decisionDigest,
        survivedColdRestart,
      },
    };
  }
}
