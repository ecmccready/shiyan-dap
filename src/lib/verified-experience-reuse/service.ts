/**
 * M211 - Verified Experience Reuse & Cross-Tenant Anonymized Prior Compounding Service
 * Contract: aethel.verified-experience-reuse/1
 *
 * Composes M210 (PredictiveTopologyValueService), M202 (DurableFeedbackDecisionStore),
 * and M172 (CPU_LIVE kernels + independent bit-exact oracle) to:
 *   1. Enforce Compute/Silicon vertical isolation & fail-closed cross-tenant boundaries.
 *   2. Extract strictly anonymized structural fingerprints from M172 bit-exact
 *      parity-verified runs into a durable M202 shared pool partition
 *      (__aethel_anonymized_verified_pool__) containing zero tenant identifiers,
 *      raw seeds, payloads, tokens, or secrets.
 *   3. Run a runtime Zero-Leakage Privacy Guard over the serialized pool and
 *      durable M202 pool rows.
 *   4. Prove cold-start vs warm-start prior compounding on real host CPU_LIVE
 *      for a brand-new tenant hydrated solely from the anonymized pool, while
 *      retaining LINEAR_BASELINE_TOPOLOGY fail-closed whenever unamortized.
 *   5. Emit a signed, hash-chained VerifiedExperienceReuseCertificate and
 *      deterministic Markdown report with fail-closed 1-byte tamper detection.
 */
import crypto from "node:crypto";
import type { CpuFamilyId } from "../autonomous-optimization-proof/contract";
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
import { PredictiveTopologyValueService } from "../predictive-topology-value/service";
import {
  ACQUISITION_GATE_LOCKED_LABEL,
  ALL_SUPPORTED_CPU_LIVE_FAMILIES,
  ANONYMIZED_VERIFIED_POOL_PARTITION_KEY,
  BOUNDARY_STRIP,
  CERTIFICATE_GENESIS_DIGEST,
  CORE_VALUE_METRIC,
  DEFAULT_MULTI_FAMILY_PORTFOLIO,
  DEFAULT_POOL_EMA_ALPHA,
  DEFAULT_TRIALS_PER_FAMILY,
  FRONT_DOOR_VERTICAL,
  HONEST_BOUNDARIES,
  MAX_PORTFOLIO_FAMILIES,
  MAX_TRIALS_PER_FAMILY,
  MIN_PORTFOLIO_FAMILIES,
  MIN_TRIALS_PER_FAMILY,
  MULTI_FAMILY_BENCHMARK_SPECS,
  POOL_GENESIS_DIGEST,
  VERIFIED_EXPERIENCE_REUSE_CERTIFICATE_SCHEMA,
  VERIFIED_EXPERIENCE_REUSE_CONTRACT,
  canonicalJson,
  classifyArithmeticIntensityBucket,
  classifySizeBucket,
  computeFingerprintId,
  computeFullCostBreakdownRatio,
  deepFreeze,
  digestOf,
  hmacSha256Hex,
  round3,
  round6,
  timingSafeHexEqual,
  type AnonymizedExperienceFingerprint,
  type AnonymizedExperiencePoolSnapshot,
  type CertificateVerificationResult,
  type CpuLiveTopologyId,
  type ExperienceReuseDurableContinuity,
  type ExperienceReuseMode,
  type FamilyTopologyValueResult,
  type FamilyWarmVsColdComparison,
  type FullCostBreakdownRatio,
  type UnverifiedExperienceCandidate,
  type VerifiedExperienceReuseCertificate,
  type VerifiedExperienceReuseCertificatePayload,
  type VerifiedExperienceReuseRunInput,
  type WarmStartCompoundingSummary,
  type ZeroTenantLeakageReport,
} from "./contract";

export type VerifiedExperienceReuseErrorCode =
  | "INVALID_REQUEST"
  | "VERTICAL_SEPARATION_VIOLATION"
  | "CROSS_TENANT_ACCESS_DENIED"
  | "UNVERIFIED_EXPERIENCE_REJECTED"
  | "TENANT_LEAKAGE_DETECTED"
  | "SIGNING_SECRET_REQUIRED"
  | "LEDGER_TAMPER_DETECTED";

export class VerifiedExperienceReuseError extends Error {
  readonly code: VerifiedExperienceReuseErrorCode;
  readonly httpStatus: number;
  readonly detail: Readonly<Record<string, unknown>>;

  constructor(
    code: VerifiedExperienceReuseErrorCode,
    message: string,
    httpStatus = 400,
    detail: Record<string, unknown> = {}
  ) {
    super(message);
    this.name = "VerifiedExperienceReuseError";
    this.code = code;
    this.httpStatus = httpStatus;
    this.detail = Object.freeze({ ...detail });
  }
}

export interface VerifiedExperienceReuseRunResult {
  readonly certificate: VerifiedExperienceReuseCertificate;
  readonly markdown: string;
}

const ANONYMIZED_POOL_WRITER_ID = "anonymized-pool-writer" as const;

function sanitizeTenantId(raw: string): string {
  const trimmed = raw.trim();
  if (trimmed.length === 0 || trimmed.length > 128) {
    throw new VerifiedExperienceReuseError(
      "INVALID_REQUEST",
      "tenantId must be a non-empty string up to 128 characters.",
      400
    );
  }
  if (trimmed === ANONYMIZED_VERIFIED_POOL_PARTITION_KEY) {
    throw new VerifiedExperienceReuseError(
      "CROSS_TENANT_ACCESS_DENIED",
      "Direct tenant impersonation of the anonymized pool partition is forbidden.",
      403
    );
  }
  return trimmed;
}

function validateVertical(verticalId: string): void {
  if (verticalId !== FRONT_DOOR_VERTICAL) {
    throw new VerifiedExperienceReuseError(
      "VERTICAL_SEPARATION_VIOLATION",
      "M211 verified experience reuse is restricted to " +
        FRONT_DOOR_VERTICAL +
        "; received '" +
        verticalId +
        "'.",
      400,
      { verticalId, requiredVertical: FRONT_DOOR_VERTICAL }
    );
  }
}

function validateFamilies(families?: readonly CpuFamilyId[]): readonly CpuFamilyId[] {
  const chosen = families && families.length > 0 ? families : DEFAULT_MULTI_FAMILY_PORTFOLIO;
  const deduped: CpuFamilyId[] = [];
  for (const f of chosen) {
    if (!ALL_SUPPORTED_CPU_LIVE_FAMILIES.includes(f)) {
      throw new VerifiedExperienceReuseError(
        "INVALID_REQUEST",
        "Unsupported CPU_LIVE workload family '" + String(f) + "'.",
        400,
        { familyId: f, supported: ALL_SUPPORTED_CPU_LIVE_FAMILIES }
      );
    }
    if (!deduped.includes(f)) {
      deduped.push(f);
    }
  }
  if (deduped.length < MIN_PORTFOLIO_FAMILIES || deduped.length > MAX_PORTFOLIO_FAMILIES) {
    throw new VerifiedExperienceReuseError(
      "INVALID_REQUEST",
      "Portfolio must include between " +
        String(MIN_PORTFOLIO_FAMILIES) +
        " and " +
        String(MAX_PORTFOLIO_FAMILIES) +
        " distinct families.",
      400
    );
  }
  return deduped;
}

function validateTrialsPerFamily(trials?: number): number {
  const value = trials ?? DEFAULT_TRIALS_PER_FAMILY;
  if (!Number.isInteger(value) || value < MIN_TRIALS_PER_FAMILY || value > MAX_TRIALS_PER_FAMILY) {
    throw new VerifiedExperienceReuseError(
      "INVALID_REQUEST",
      "trialsPerFamily must be an integer between " +
        String(MIN_TRIALS_PER_FAMILY) +
        " and " +
        String(MAX_TRIALS_PER_FAMILY) +
        ".",
      400
    );
  }
  return value;
}

function averageFullCostRatioFromFamily(
  family: FamilyTopologyValueResult
): FullCostBreakdownRatio {
  if (family.trials.length === 0) {
    return {
      workloadGenerationShare: 0,
      executionShare: 1,
      oracleVerificationShare: 0,
      durableStoreIoShare: 0,
      topologySelectionShare: 0,
      coordinationShare: 0,
      totalShareSum: 1,
    };
  }
  const ratios = family.trials.map((t) => computeFullCostBreakdownRatio(t.candidateCostBreakdown));
  const count = ratios.length;
  const workloadGenerationShare = round6(
    ratios.reduce((a, r) => a + r.workloadGenerationShare, 0) / count
  );
  const executionShare = round6(ratios.reduce((a, r) => a + r.executionShare, 0) / count);
  const oracleVerificationShare = round6(
    ratios.reduce((a, r) => a + r.oracleVerificationShare, 0) / count
  );
  const durableStoreIoShare = round6(
    ratios.reduce((a, r) => a + r.durableStoreIoShare, 0) / count
  );
  const topologySelectionShare = round6(
    ratios.reduce((a, r) => a + r.topologySelectionShare, 0) / count
  );
  const coordinationShare = round6(
    ratios.reduce((a, r) => a + r.coordinationShare, 0) / count
  );
  const totalShareSum = round6(
    workloadGenerationShare +
      executionShare +
      oracleVerificationShare +
      durableStoreIoShare +
      topologySelectionShare +
      coordinationShare
  );
  return {
    workloadGenerationShare,
    executionShare,
    oracleVerificationShare,
    durableStoreIoShare,
    topologySelectionShare,
    coordinationShare,
    totalShareSum,
  };
}

function defaultDurableCostBreakdownRatio(): FullCostBreakdownRatio {
  return {
    workloadGenerationShare: 0.05,
    executionShare: 0.6,
    oracleVerificationShare: 0.1,
    durableStoreIoShare: 0.15,
    topologySelectionShare: 0.05,
    coordinationShare: 0.05,
    totalShareSum: 1,
  };
}

function computePoolEntryDigest(input: {
  readonly prevPoolEntryDigest: string;
  readonly fingerprintId: string;
  readonly workloadFamily: CpuFamilyId;
  readonly sizeBucket: string;
  readonly arithmeticIntensityBucket: string;
  readonly winningTopologyId: CpuLiveTopologyId;
  readonly observedNetImprovementRatio: number;
  readonly sampleCount: number;
  readonly emaNetImprovementRatio: number;
  readonly m202EntryDigest: string;
}): string {
  return digestOf({
    schema: "aethel.m211.pool-entry/1",
    prevPoolEntryDigest: input.prevPoolEntryDigest,
    fingerprintId: input.fingerprintId,
    workloadFamily: input.workloadFamily,
    sizeBucket: input.sizeBucket,
    arithmeticIntensityBucket: input.arithmeticIntensityBucket,
    winningTopologyId: input.winningTopologyId,
    observedNetImprovementRatio: input.observedNetImprovementRatio,
    sampleCount: input.sampleCount,
    emaNetImprovementRatio: input.emaNetImprovementRatio,
    m202EntryDigest: input.m202EntryDigest,
  });
}

function coldStartUncalibratedPrediction(): {
  readonly predictedRatio: number;
  readonly predictedTopology: CpuLiveTopologyId;
} {
  return {
    predictedRatio: 1.0,
    predictedTopology: "LINEAR_BASELINE_TOPOLOGY",
  };
}

function buildMarkdownReport(certificate: VerifiedExperienceReuseCertificate): string {
  const p = certificate.payload;
  const s = p.compoundingSummary;
  const lines: string[] = [
    "# M211 Verified Experience Reuse & Cross-Tenant Anonymized Prior Compounding",
    "",
    "- **Contract:** `" + p.contract + "`",
    "- **Certificate ID:** `" + p.certificateId + "`",
    "- **Vertical:** `" + p.verticalId + "` · **Substrate:** `" + p.substrate + "`",
    "- **Mode:** `" + p.mode + "` · **Metric:** " + p.coreValueMetric,
    "- **Zero-Leakage Privacy Guard:** " +
      (p.zeroLeakageReport.passed ? "PASS (0 leaked tokens)" : "FAIL") +
      " (" +
      String(p.zeroLeakageReport.inspectedTokenCount) +
      " tokens inspected, " +
      String(p.zeroLeakageReport.serializedPoolBytes) +
      " bytes serialized)",
    "- **Pool Epoch:** " +
      String(p.poolSnapshot.poolEpoch) +
      " (" +
      String(p.poolSnapshot.totalFingerprints) +
      " fingerprints, " +
      String(p.poolSnapshot.totalVerifiedSamples) +
      " verified samples)",
    "- **Cold vs Warm Calibration Error:** cold=" +
      String(s.coldStartMeanCalibError) +
      " vs warm=" +
      String(s.warmStartMeanCalibError) +
      " (reduction=" +
      String(s.calibrationErrorReduction) +
      ", warmStartBenefitVerified=" +
      String(s.warmStartBenefitVerified) +
      ")",
    "- **Repeatable Net Improvement Verified:** " +
      String(s.repeatableNetImprovementVerified) +
      " (" +
      String(s.verifiedValueFamilyCount) +
      "/" +
      String(s.evaluatedFamilyCount) +
      " families verified, " +
      String(s.baselineRetainedFamilyCount) +
      " baseline-retained fail-closed)",
    "- **Durable Continuity:** tenant epoch " +
      String(p.durableContinuity.tenantPriorEpoch) +
      " -> " +
      String(p.durableContinuity.tenantNewEpoch) +
      "; pool epoch " +
      String(p.durableContinuity.poolPriorEpoch) +
      " -> " +
      String(p.durableContinuity.poolNewEpoch),
    "- **Commercial Safety:** billingMutationExecuted=" +
      String(p.billingMutationExecuted) +
      " · outboundExecuted=" +
      String(p.outboundExecuted) +
      " · Acquisition gate " +
      p.acquisitionGate,
    "",
    "## Per-Family CPU_LIVE Comparison",
    "| Family | Pool Hydrated | Cold Pred | Warm Pred | Observed Median | Cold Err | Warm Err | Selected Topology | Verdict |",
    "| --- | --- | ---: | ---: | ---: | ---: | ---: | --- | --- |",
  ];

  for (const fc of s.familyComparisons) {
    lines.push(
      "| " +
        fc.familyId +
        " | " +
        (fc.poolPriorHydrated ? "yes" : "no") +
        " | " +
        String(fc.coldStartPredictedRatio) +
        "x | " +
        String(fc.warmStartPredictedRatio) +
        "x | " +
        String(fc.observedMedianNetImprovementRatio) +
        "x | " +
        String(fc.coldStartCalibError) +
        " | " +
        String(fc.warmStartCalibError) +
        " | " +
        fc.selectedTopology +
        " | " +
        fc.verdict +
        " |"
    );
  }

  if (p.theoreticalVirtualSiliconAnnex !== null) {
    lines.push(
      "",
      "## Optional Virtual Silicon Annex (SIMULATION_ONLY · Proof/Acceptance Only)",
      "- **Substrate:** " +
        p.theoreticalVirtualSiliconAnnex.substrate +
        " · **evidenceOnly:** " +
        String(p.theoreticalVirtualSiliconAnnex.evidenceOnly) +
        " · **claimScope:** " +
        p.theoreticalVirtualSiliconAnnex.claimScope,
      "- **mixedIntoCpuLiveMetrics:** " +
        String(p.theoreticalVirtualSiliconAnnex.mixedIntoCpuLiveMetrics) +
        " · **physicalBoardStatus:** " +
        p.theoreticalVirtualSiliconAnnex.physicalBoardStatus
    );
  }

  lines.push(
    "",
    "> " + p.boundaryStrip,
    "- **Payload Digest:** `" + certificate.payloadDigest + "`",
    "- **Prev Certificate Digest:** `" + p.prevCertificateDigest + "`"
  );

  return lines.join("\n");
}

export class VerifiedExperienceReuseService {
  private readonly store: DurableFeedbackDecisionStore;
  private readonly m210Service: PredictiveTopologyValueService;
  private readonly instanceId: string;
  private prevCertificateDigest: string = CERTIFICATE_GENESIS_DIGEST;
  private readonly latestBreakdownRatioByFingerprint = new Map<string, FullCostBreakdownRatio>();

  constructor(store?: DurableFeedbackDecisionStore, instanceId?: string) {
    this.store = store ?? new DurableFeedbackDecisionStore(new M202InMemorySqlExecutor());
    this.instanceId = instanceId ?? "m211-inst-" + crypto.randomBytes(4).toString("hex");
    this.m210Service = new PredictiveTopologyValueService(this.store, this.instanceId);
  }

  assertVerifiedExperienceCandidate(candidate: UnverifiedExperienceCandidate): void {
    if (candidate.allBitExactParity !== true) {
      throw new VerifiedExperienceReuseError(
        "UNVERIFIED_EXPERIENCE_REJECTED",
        "Refusing to admit unverified or parity-failed experience for family '" +
          candidate.familyId +
          "'.",
        422,
        { familyId: candidate.familyId, allBitExactParity: candidate.allBitExactParity }
      );
    }
    if (
      !Number.isFinite(candidate.observedNetImprovementRatio) ||
      candidate.observedNetImprovementRatio <= 0
    ) {
      throw new VerifiedExperienceReuseError(
        "UNVERIFIED_EXPERIENCE_REJECTED",
        "Refusing to admit non-positive net improvement ratio for family '" +
          candidate.familyId +
          "'.",
        422,
        {
          familyId: candidate.familyId,
          observedNetImprovementRatio: candidate.observedNetImprovementRatio,
        }
      );
    }
  }

  async inspectTenantPartition(requestingTenantId: string, targetTenantId: string) {
    const reqTenant = sanitizeTenantId(requestingTenantId);
    const tgtTenant = sanitizeTenantId(targetTenantId);
    if (reqTenant !== tgtTenant) {
      throw new VerifiedExperienceReuseError(
        "CROSS_TENANT_ACCESS_DENIED",
        "Cross-tenant raw partition access is forbidden; only anonymized verified priors may be shared.",
        403,
        { requestingTenantId: reqTenant, targetTenantId: tgtTenant }
      );
    }
    return this.store.loadTenantState(tgtTenant);
  }

  async loadAnonymizedPoolSnapshot(): Promise<AnonymizedExperiencePoolSnapshot> {
    const poolState = await this.store.loadTenantState(ANONYMIZED_VERIFIED_POOL_PARTITION_KEY);
    const byFingerprint = new Map<string, AnonymizedExperienceFingerprint>();
    let prevPoolDigest: string = POOL_GENESIS_DIGEST;
    let totalSamples = 0;

    for (const entry of poolState.feedbackEntries) {
      if (entry.payload.allBitExactParity !== true) {
        throw new VerifiedExperienceReuseError(
          "LEDGER_TAMPER_DETECTED",
          "Unverified non-parity entry detected inside anonymized pool partition.",
          409
        );
      }
      for (const fm of entry.payload.familyMeasurements) {
        if (fm.bitExactParity !== true) {
          throw new VerifiedExperienceReuseError(
            "LEDGER_TAMPER_DETECTED",
            "Parity-failed family measurement detected inside anonymized pool partition.",
            409
          );
        }
        const spec = MULTI_FAMILY_BENCHMARK_SPECS[fm.familyId];
        const sizeBucket = classifySizeBucket(spec.defaultSize);
        const structure = workloadStructure(fm.familyId, spec.defaultSize, spec.defaultSize);
        const aiBucket = classifyArithmeticIntensityBucket(
          structure.arithmeticIntensityOpsPerByte
        );
        const fingerprintId = computeFingerprintId(fm.familyId, sizeBucket, aiBucket);
        const winningTopologyId: CpuLiveTopologyId =
          fm.optimizedStrategyId === "MIRROR_PREDICTIVE_LOCALITY_TOPOLOGY"
            ? "MIRROR_PREDICTIVE_LOCALITY_TOPOLOGY"
            : "LINEAR_BASELINE_TOPOLOGY";
        const observedRatio = round6(fm.efficiencyRatio);

        const existing = byFingerprint.get(fingerprintId);
        const sampleCount = (existing?.sampleCount ?? 0) + 1;
        const emaNetImprovementRatio = existing
          ? round6(
              DEFAULT_POOL_EMA_ALPHA * observedRatio +
                (1 - DEFAULT_POOL_EMA_ALPHA) * existing.emaNetImprovementRatio
            )
          : observedRatio;

        const poolEntryDigest = computePoolEntryDigest({
          prevPoolEntryDigest: prevPoolDigest,
          fingerprintId,
          workloadFamily: fm.familyId,
          sizeBucket,
          arithmeticIntensityBucket: aiBucket,
          winningTopologyId,
          observedNetImprovementRatio: observedRatio,
          sampleCount,
          emaNetImprovementRatio,
          m202EntryDigest: entry.entryDigest,
        });

        const fullCostBreakdownRatio =
          this.latestBreakdownRatioByFingerprint.get(fingerprintId) ??
          defaultDurableCostBreakdownRatio();

        const fp: AnonymizedExperienceFingerprint = {
          fingerprintId,
          workloadFamily: fm.familyId,
          sizeBucket,
          arithmeticIntensityBucket: aiBucket,
          winningTopologyId,
          observedNetImprovementRatio: observedRatio,
          fullCostBreakdownRatio,
          sampleCount,
          emaNetImprovementRatio,
          prevPoolEntryDigest: prevPoolDigest,
          poolEntryDigest,
        };
        byFingerprint.set(fingerprintId, fp);
        prevPoolDigest = poolEntryDigest;
        totalSamples += 1;
      }
    }

    const fingerprints = Array.from(byFingerprint.values()).sort((a, b) =>
      a.workloadFamily.localeCompare(b.workloadFamily)
    );

    return deepFreeze({
      partitionKey: ANONYMIZED_VERIFIED_POOL_PARTITION_KEY,
      poolEpoch: poolState.currentEpoch,
      poolHeadDigest: prevPoolDigest,
      totalFingerprints: fingerprints.length,
      totalVerifiedSamples: totalSamples,
      fingerprints,
    });
  }

  async verifyZeroTenantLeakage(
    poolSnapshot: AnonymizedExperiencePoolSnapshot,
    forbiddenTokens: readonly string[]
  ): Promise<ZeroTenantLeakageReport> {
    const poolState = await this.store.loadTenantState(ANONYMIZED_VERIFIED_POOL_PARTITION_KEY);
    const serializedSnapshot = canonicalJson(poolSnapshot);
    const serializedDurable = canonicalJson({
      feedbackEntries: poolState.feedbackEntries,
      decisionRecords: poolState.decisionRecords,
    });
    const combinedLower = (serializedSnapshot + "\n" + serializedDurable).toLowerCase();

    const uniqueTokens = Array.from(
      new Set(
        forbiddenTokens
          .map((t) => t.trim())
          .filter((t) => t.length >= 3 && t !== ANONYMIZED_VERIFIED_POOL_PARTITION_KEY)
      )
    );

    const leakedTokensFound: string[] = [];
    for (const token of uniqueTokens) {
      if (combinedLower.includes(token.toLowerCase())) {
        leakedTokensFound.push(token);
      }
    }

    const report: ZeroTenantLeakageReport = deepFreeze({
      passed: leakedTokensFound.length === 0,
      inspectedTokenCount: uniqueTokens.length,
      leakedTokensFound,
      serializedPoolBytes: Buffer.byteLength(serializedSnapshot, "utf8"),
      poolPartitionKey: ANONYMIZED_VERIFIED_POOL_PARTITION_KEY,
    });

    if (!report.passed) {
      throw new VerifiedExperienceReuseError(
        "TENANT_LEAKAGE_DETECTED",
        "Zero-leakage privacy guard detected forbidden tenant or secret tokens inside the anonymized pool.",
        500,
        { leakedTokenCount: leakedTokensFound.length }
      );
    }

    return report;
  }

  private async appendAnonymizedExperienceToPool(
    familyResults: readonly FamilyTopologyValueResult[]
  ): Promise<{
    readonly poolPriorEpoch: number;
    readonly poolNewEpoch: number;
    readonly poolSnapshot: AnonymizedExperiencePoolSnapshot;
    readonly extractedFingerprints: readonly AnonymizedExperienceFingerprint[];
  }> {
    for (const fam of familyResults) {
      this.assertVerifiedExperienceCandidate({
        familyId: fam.familyId,
        workloadSize: fam.workloadSize,
        allBitExactParity: fam.allBitExactParity,
        observedNetImprovementRatio: fam.medianNetImprovementRatio,
        winningTopologyId: fam.selectedTopology,
        fullCostBreakdownRatio: averageFullCostRatioFromFamily(fam),
      });
    }

    const poolBefore = await this.store.loadTenantState(ANONYMIZED_VERIFIED_POOL_PARTITION_KEY);
    const poolPriorEpoch = poolBefore.currentEpoch;
    const nextEpoch = poolPriorEpoch + 1;
    const nextSeq = poolBefore.feedbackEntries.length + 1;
    const recordedAt = new Date().toISOString();

    const familyMeasurements: Array<{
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

    const rankedPriors: WorkspaceAFamilyPriorRank[] = [];
    let totalVerifiedOutcomes = 0;
    let totalBaselineMs = 0;
    let totalSelectedMs = 0;

    for (let i = 0; i < familyResults.length; i += 1) {
      const fam = familyResults[i];
      const sizeBucket = classifySizeBucket(fam.workloadSize);
      const structure = workloadStructure(fam.familyId, fam.workloadSize, fam.workloadSize);
      const aiBucket = classifyArithmeticIntensityBucket(
        structure.arithmeticIntensityOpsPerByte
      );
      const fpId = computeFingerprintId(fam.familyId, sizeBucket, aiBucket);
      this.latestBreakdownRatioByFingerprint.set(fpId, averageFullCostRatioFromFamily(fam));

      const outcomes = fam.repeatsPerTrial * fam.trialCount;
      totalVerifiedOutcomes += outcomes;
      totalBaselineMs = round3(totalBaselineMs + fam.baselineTotalFullCostMs);
      totalSelectedMs = round3(totalSelectedMs + fam.selectedTotalFullCostMs);

      familyMeasurements.push({
        familyId: fam.familyId,
        baselineStrategyId: "LINEAR_BASELINE_TOPOLOGY",
        optimizedStrategyId: fam.selectedTopology,
        repeats: fam.repeatsPerTrial,
        baselineDurationMs: fam.baselineTotalFullCostMs,
        optimizedDurationMs: fam.selectedTotalFullCostMs,
        baselineOutcomesPerSec: fam.baselineMedianOutPerSec,
        optimizedOutcomesPerSec: fam.selectedMedianOutPerSec,
        efficiencyRatio: fam.medianNetImprovementRatio,
        bitExactParity: true,
      });

      rankedPriors.push({
        rank: i + 1,
        familyId: fam.familyId,
        observationCount: nextSeq,
        meanEfficiencyRatio: fam.medianNetImprovementRatio,
        meanOptimizedOutcomesPerSec: fam.selectedMedianOutPerSec,
        parityPassRate: 1,
      });
    }

    const sortedPriors = [...rankedPriors]
      .sort((a, b) => b.meanEfficiencyRatio - a.meanEfficiencyRatio)
      .map((p, idx) => ({ ...p, rank: idx + 1 }));

    const aggBaseOut = totalBaselineMs > 0 ? round6((totalVerifiedOutcomes * 1000) / totalBaselineMs) : 0;
    const aggSelOut = totalSelectedMs > 0 ? round6((totalVerifiedOutcomes * 1000) / totalSelectedMs) : 0;
    const aggRatio = aggBaseOut > 0 ? round6(aggSelOut / aggBaseOut) : 0;

    const anonymizedSourceDigest = digestOf({
      schema: "aethel.m211.anonymized-pool-batch/1",
      nextEpoch,
      nextSeq,
      families: familyMeasurements.map((m) => ({
        familyId: m.familyId,
        topology: m.optimizedStrategyId,
        ratio: m.efficiencyRatio,
      })),
    });

    const fbPayload: DurableFeedbackEntryPayload = {
      schema: DURABLE_FEEDBACK_ENTRY_SCHEMA,
      contract: DURABLE_FEEDBACK_DECISIONS_CONTRACT,
      tenantId: ANONYMIZED_VERIFIED_POOL_PARTITION_KEY,
      verticalId: "COMPUTE_SILICON",
      seq: nextSeq,
      epoch: nextEpoch,
      prevEntryDigest: poolBefore.feedbackHeadDigest,
      sourceReceiptDigest: anonymizedSourceDigest,
      substrate: "CPU_LIVE",
      metric: CORE_VALUE_METRIC,
      allBitExactParity: true,
      totalVerifiedOutcomes,
      totalBaselineComputeMs: totalBaselineMs,
      totalOptimizedComputeMs: totalSelectedMs,
      baselineOutcomesPerSec: aggBaseOut,
      optimizedOutcomesPerSec: aggSelOut,
      efficiencyRatio: aggRatio,
      familyMeasurements,
      instanceId: ANONYMIZED_POOL_WRITER_ID,
      recordedAt,
    };
    const feedbackEntry: DurableFeedbackEntry = {
      payload: fbPayload,
      entryDigest: canonicalSha256(fbPayload),
    };

    const topPrior = sortedPriors[0];
    const priorTopFamily =
      poolBefore.latestRankedPriors.length > 0 ? poolBefore.latestRankedPriors[0].familyId : null;
    const decPayload: DurableDecisionPayload = {
      schema: DURABLE_DECISION_RECORD_SCHEMA,
      contract: DURABLE_FEEDBACK_DECISIONS_CONTRACT,
      tenantId: ANONYMIZED_VERIFIED_POOL_PARTITION_KEY,
      verticalId: "COMPUTE_SILICON",
      seq: nextSeq,
      epoch: nextEpoch,
      prevDecisionDigest:
        poolBefore.decisionHeadDigest || DECISION_LEDGER_GENESIS_DIGEST,
      decisionKind: aggRatio > 1.0 ? "OPTIMIZED_CANDIDATE" : "BASELINE_SAFE_FALLBACK",
      chosenExecutionMode: aggRatio > 1.0 ? "OPTIMIZED_CANDIDATE" : "BASELINE_SAFE_FALLBACK",
      confidence: 0.92,
      minConfidenceThreshold: 0.55,
      minEfficiencyRatioFloor: 0.75,
      observedEfficiencyRatio: aggRatio,
      safetyTriggers: [],
      rationale: "Anonymized M172 bit-exact verified pool prior update.",
      linkedFeedbackDigest: feedbackEntry.entryDigest,
      citedFeedbackDigests: [feedbackEntry.entryDigest],
      priorTopFamily,
      nextTopFamily: topPrior ? topPrior.familyId : "int-sort",
      rankedPriors: sortedPriors,
      informedByPriorInstances: [ANONYMIZED_POOL_WRITER_ID],
      outboundExecuted: false,
      humanApprovalExecuted: false,
      instanceId: ANONYMIZED_POOL_WRITER_ID,
      recordedAt,
    };
    const decisionRecord: DurableDecisionRecord = {
      payload: decPayload,
      decisionDigest: canonicalSha256(decPayload),
    };

    await this.store.appendFeedbackAndDecision({
      tenantId: ANONYMIZED_VERIFIED_POOL_PARTITION_KEY,
      expectedEpoch: poolPriorEpoch,
      feedbackEntry,
      decisionRecord,
    });

    const poolSnapshot = await this.loadAnonymizedPoolSnapshot();
    const touchedFamilies = new Set(familyResults.map((f) => f.familyId));
    const extractedFingerprints = poolSnapshot.fingerprints.filter((fp) =>
      touchedFamilies.has(fp.workloadFamily)
    );

    return {
      poolPriorEpoch,
      poolNewEpoch: poolSnapshot.poolEpoch,
      poolSnapshot,
      extractedFingerprints,
    };
  }

  async executeExperienceReuse(
    input: VerifiedExperienceReuseRunInput
  ): Promise<VerifiedExperienceReuseRunResult> {
    const signingSecret = input.signingSecret.trim();
    if (signingSecret.length === 0) {
      throw new VerifiedExperienceReuseError(
        "SIGNING_SECRET_REQUIRED",
        "Non-empty signingSecret is required to sign M211 certificates.",
        503
      );
    }

    const tenantId = sanitizeTenantId(input.tenantId);
    validateVertical(input.verticalId);
    const families = validateFamilies(input.families);
    const trialsPerFamily = validateTrialsPerFamily(input.trialsPerFamily);
    const mode: ExperienceReuseMode = input.mode ?? "CONTRIBUTE_AND_EXTRACT";

    const poolBeforeRun = await this.loadAnonymizedPoolSnapshot();
    const poolByFingerprint = new Map<string, AnonymizedExperienceFingerprint>(
      poolBeforeRun.fingerprints.map((fp) => [fp.fingerprintId, fp])
    );

    const m210Result = await this.m210Service.runPredictiveTopologyValue({
      tenantId,
      verticalId: input.verticalId,
      workloadFamilies: families,
      trialsPerFamily,
      repeatsOverride: input.repeatsOverride,
      seedBase: input.seedBase,
      includeTheoreticalTopologyAnnex: input.includeTheoreticalVirtualSiliconAnnex === true,
      signingSecret,
    });

    const m210Payload = m210Result.dossier.payload;
    const familyResults = m210Payload.familyResults;

    const familyComparisons: FamilyWarmVsColdComparison[] = [];
    let familiesHydratedFromPool = 0;

    for (const fam of familyResults) {
      const sizeBucket = classifySizeBucket(fam.workloadSize);
      const structure = workloadStructure(fam.familyId, fam.workloadSize, fam.workloadSize);
      const aiBucket = classifyArithmeticIntensityBucket(
        structure.arithmeticIntensityOpsPerByte
      );
      const fingerprintId = computeFingerprintId(fam.familyId, sizeBucket, aiBucket);
      const poolPrior = poolByFingerprint.get(fingerprintId) ?? null;

      const cold = coldStartUncalibratedPrediction();
      const poolPriorHydrated = poolPrior !== null;
      if (poolPriorHydrated) {
        familiesHydratedFromPool += 1;
      }

      const warmStartPredictedRatio = poolPrior
        ? poolPrior.emaNetImprovementRatio
        : cold.predictedRatio;
      const warmStartPredictedTopology: CpuLiveTopologyId = poolPrior
        ? poolPrior.winningTopologyId
        : cold.predictedTopology;

      const observed = fam.medianNetImprovementRatio;
      const coldStartCalibError = round6(Math.abs(observed - cold.predictedRatio));
      const warmStartCalibError = round6(Math.abs(observed - warmStartPredictedRatio));
      const calibrationErrorReduction = round6(coldStartCalibError - warmStartCalibError);

      familyComparisons.push({
        familyId: fam.familyId,
        sizeBucket,
        arithmeticIntensityBucket: aiBucket,
        fingerprintId,
        poolPriorHydrated,
        poolSampleCount: poolPrior?.sampleCount ?? 0,
        poolEmaNetImprovementRatio: poolPrior?.emaNetImprovementRatio ?? null,
        coldStartPredictedRatio: cold.predictedRatio,
        coldStartPredictedTopology: cold.predictedTopology,
        warmStartPredictedRatio,
        warmStartPredictedTopology,
        observedMedianNetImprovementRatio: observed,
        coldStartCalibError,
        warmStartCalibError,
        calibrationErrorReduction,
        baselineMedianOutPerSec: fam.baselineMedianOutPerSec,
        selectedMedianOutPerSec: fam.selectedMedianOutPerSec,
        baselineMedianFullCostMs: fam.baselineMedianFullCostMs,
        selectedMedianFullCostMs: fam.selectedMedianFullCostMs,
        allBitExactParity: fam.allBitExactParity,
        allTrialsFullCostVerified: fam.allTrialsFullCostVerified,
        selectedTopology: fam.selectedTopology,
        verdict: fam.verdict,
        netRegretProtected: fam.netRegretProtected,
      });
    }

    const count = familyComparisons.length || 1;
    const coldStartMeanCalibError = round6(
      familyComparisons.reduce((a, c) => a + c.coldStartCalibError, 0) / count
    );
    const warmStartMeanCalibError = round6(
      familyComparisons.reduce((a, c) => a + c.warmStartCalibError, 0) / count
    );
    const calibrationErrorReduction = round6(
      coldStartMeanCalibError - warmStartMeanCalibError
    );
    const verifiedValueFamilyCount = familyComparisons.filter(
      (c) => c.verdict === "TOPOLOGY_VALUE_VERIFIED"
    ).length;
    const baselineRetainedFamilyCount = familyComparisons.filter(
      (c) => c.verdict === "BASELINE_RETAINED_FAIL_CLOSED"
    ).length;
    const parityBlockedFamilyCount = familyComparisons.filter(
      (c) => c.verdict === "PARITY_BLOCKED_FAIL_CLOSED"
    ).length;

    const compoundingSummary: WarmStartCompoundingSummary = {
      mode,
      coreValueMetric: CORE_VALUE_METRIC,
      evaluatedFamilyCount: familyComparisons.length,
      familiesHydratedFromPool,
      verifiedValueFamilyCount,
      baselineRetainedFamilyCount,
      parityBlockedFamilyCount,
      allBitExactParity: familyComparisons.every((c) => c.allBitExactParity),
      allTrialsFullCostVerified: familyComparisons.every((c) => c.allTrialsFullCostVerified),
      coldStartMeanCalibError,
      warmStartMeanCalibError,
      calibrationErrorReduction,
      warmStartBenefitVerified:
        familiesHydratedFromPool > 0 && warmStartMeanCalibError < coldStartMeanCalibError,
      repeatableNetImprovementVerified:
        verifiedValueFamilyCount >= 1 &&
        familyComparisons.every(
          (c) =>
            c.allBitExactParity &&
            (c.verdict === "TOPOLOGY_VALUE_VERIFIED" ||
              (c.selectedTopology === "LINEAR_BASELINE_TOPOLOGY" && c.netRegretProtected))
        ),
      netRegretProtected: familyComparisons.every(
        (c) =>
          c.verdict === "TOPOLOGY_VALUE_VERIFIED" ||
          (c.selectedTopology === "LINEAR_BASELINE_TOPOLOGY" && c.netRegretProtected)
      ),
      familyComparisons,
    };

    let poolPriorEpoch = poolBeforeRun.poolEpoch;
    let poolNewEpoch = poolBeforeRun.poolEpoch;
    let poolSnapshot = poolBeforeRun;
    let extractedFingerprints: readonly AnonymizedExperienceFingerprint[] = [];

    if (mode === "CONTRIBUTE_AND_EXTRACT" || compoundingSummary.allBitExactParity) {
      const appended = await this.appendAnonymizedExperienceToPool(familyResults);
      poolPriorEpoch = appended.poolPriorEpoch;
      poolNewEpoch = appended.poolNewEpoch;
      poolSnapshot = appended.poolSnapshot;
      extractedFingerprints = appended.extractedFingerprints;
    }

    const forbiddenTokens: string[] = [
      tenantId,
      signingSecret,
      ...(input.sensitiveTokensToGuard ?? []),
    ];
    for (const fam of familyResults) {
      for (const trial of fam.trials) {
        forbiddenTokens.push(trial.workloadId);
        forbiddenTokens.push(trial.inputSha256);
      }
    }
    const zeroLeakageReport = await this.verifyZeroTenantLeakage(
      poolSnapshot,
      forbiddenTokens
    );

    const durableContinuity: ExperienceReuseDurableContinuity = {
      durableContract: DURABLE_FEEDBACK_DECISIONS_CONTRACT,
      tenantId,
      tenantPriorEpoch: m210Payload.durableLoopback.priorEpoch,
      tenantNewEpoch: m210Payload.durableLoopback.currentEpoch,
      tenantFeedbackHeadDigest: m210Payload.durableLoopback.latestFeedbackDigest,
      tenantDecisionHeadDigest: m210Payload.durableLoopback.latestDecisionDigest,
      poolPartitionKey: ANONYMIZED_VERIFIED_POOL_PARTITION_KEY,
      poolPriorEpoch,
      poolNewEpoch,
      poolHeadDigest: poolSnapshot.poolHeadDigest,
      instanceId: this.instanceId,
    };

    const issuedAt = new Date().toISOString();
    const certificateId = "cert-m211-" + crypto.randomBytes(6).toString("hex");
    const payload: VerifiedExperienceReuseCertificatePayload = {
      schema: VERIFIED_EXPERIENCE_REUSE_CERTIFICATE_SCHEMA,
      contract: VERIFIED_EXPERIENCE_REUSE_CONTRACT,
      certificateId,
      prevCertificateDigest: this.prevCertificateDigest,
      issuedAt,
      verticalId: "COMPUTE_SILICON",
      substrate: "CPU_LIVE",
      tenantId,
      mode,
      coreValueMetric: CORE_VALUE_METRIC,
      extractedFingerprints,
      poolSnapshot,
      zeroLeakageReport,
      compoundingSummary,
      durableContinuity,
      theoreticalVirtualSiliconAnnex: m210Payload.theoreticalTopologyAnnex,
      billingMutationExecuted: false,
      outboundExecuted: false,
      humanApprovalExecuted: false,
      acquisitionGate: ACQUISITION_GATE_LOCKED_LABEL,
      honestBoundaries: HONEST_BOUNDARIES,
      boundaryStrip: BOUNDARY_STRIP,
    };

    const payloadDigest = digestOf(payload);
    const signature = hmacSha256Hex(signingSecret, payloadDigest);
    this.prevCertificateDigest = payloadDigest;

    const certificate: VerifiedExperienceReuseCertificate = deepFreeze({
      payload,
      payloadDigest,
      signature,
    });

    return {
      certificate,
      markdown: buildMarkdownReport(certificate),
    };
  }

  verifyCertificate(
    certificate: VerifiedExperienceReuseCertificate,
    signingSecret: string
  ): CertificateVerificationResult {
    const reasons: string[] = [];
    const p = certificate.payload;

    if (p.schema !== VERIFIED_EXPERIENCE_REUSE_CERTIFICATE_SCHEMA) {
      reasons.push("Unexpected certificate schema.");
    }
    if (p.contract !== VERIFIED_EXPERIENCE_REUSE_CONTRACT) {
      reasons.push("Unexpected contract identifier.");
    }
    if (p.verticalId !== FRONT_DOOR_VERTICAL) {
      reasons.push("Vertical separation invariant violated.");
    }
    if (p.substrate !== "CPU_LIVE") {
      reasons.push("Live substrate must be CPU_LIVE.");
    }
    if (p.billingMutationExecuted !== false) {
      reasons.push("billingMutationExecuted must be false.");
    }
    if (p.outboundExecuted !== false) {
      reasons.push("outboundExecuted must be false.");
    }
    if (p.humanApprovalExecuted !== false) {
      reasons.push("humanApprovalExecuted must be false.");
    }
    if (p.acquisitionGate !== ACQUISITION_GATE_LOCKED_LABEL) {
      reasons.push("Acquisition gate must remain LOCKED (0 of 5).");
    }
    if (!p.zeroLeakageReport.passed || p.zeroLeakageReport.leakedTokensFound.length > 0) {
      reasons.push("Zero-leakage privacy guard did not pass.");
    }
    if (p.theoreticalVirtualSiliconAnnex !== null) {
      const annex = p.theoreticalVirtualSiliconAnnex;
      if (
        annex.substrate !== "SIMULATION_ONLY" ||
        annex.evidenceOnly !== true ||
        annex.mixedIntoCpuLiveMetrics !== false ||
        annex.claimScope !== "MATHEMATICAL_MODEL_NOT_PHYSICAL_CLAIM"
      ) {
        reasons.push("Virtual Silicon annex violated SIMULATION_ONLY isolation invariants.");
      }
    }

    const recomputedPayloadDigest = digestOf(p);
    if (!timingSafeHexEqual(recomputedPayloadDigest, certificate.payloadDigest)) {
      reasons.push("payloadDigest mismatch (payload tampered).");
    }

    const expectedSignature = hmacSha256Hex(signingSecret.trim(), certificate.payloadDigest);
    const signatureValid = timingSafeHexEqual(expectedSignature, certificate.signature);
    if (!signatureValid) {
      reasons.push("HMAC-SHA256 signature verification failed.");
    }

    return deepFreeze({
      valid: reasons.length === 0,
      reasons,
      recomputedPayloadDigest,
      signatureValid,
    });
  }
}
