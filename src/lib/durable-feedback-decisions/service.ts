/**
 * M202 - DurableFeedbackDecisionService (aethel.durable-feedback-decisions/1)
 *
 * Runs live CPU_LIVE verification via M180 + M172 bit-exact oracle, appends
 * hash-chained durable feedback into DurableFeedbackDecisionStore, synthesizes
 * and persists the next Workspace A decision informed by all persisted durable
 * feedback across restarts, enforces fail-closed fallback on low confidence or
 * drift/parity breach, attaches an optional SIMULATION_ONLY Virtual Silicon
 * annex in Proof/Acceptance context only, signs the durable decision bundle
 * with SHA-256 + HMAC-SHA256, and renders deterministic Markdown.
 */
import type { CpuFamilyId } from "../autonomous-optimization-proof/contract";
import {
  baselineStrategyId,
  candidateStrategyIds,
  executeMeasured,
  makeWorkload,
  verifyIndependently,
  warmJit,
} from "../autonomous-optimization-proof/cpu-live-runner";
import { MultiscaleVirtualChipWorkbench } from "../multiscale-virtual-chip/evaluator";
import {
  CORE_VALUE_METRIC,
  DEFAULT_MIN_CONFIDENCE_THRESHOLD,
  DEFAULT_MIN_EFFICIENCY_RATIO_FLOOR,
  DEFAULT_REPEATS,
  DURABLE_DECISION_BUNDLE_SCHEMA,
  DURABLE_DECISION_RECORD_SCHEMA,
  DURABLE_FAMILY_CATALOG,
  DURABLE_FEEDBACK_DECISIONS_CONTRACT,
  DURABLE_FEEDBACK_ENTRY_SCHEMA,
  DurableFeedbackDecisionError,
  FRONT_DOOR_VERTICAL,
  HONEST_BOUNDARIES,
  MAX_REPEATS,
  MIN_REPEATS,
  VERIFIED_CPU_FAMILIES,
  WORKBENCH_NETWORK_SCOPE_MANIFEST,
  canonicalSha256,
  deepFreeze,
  hmacSha256Hex,
  outcomesPerComputeSecond,
  round3,
  round6,
  timingSafeHexEqual,
  type ChosenExecutionMode,
  type DurableBundleVerificationResult,
  type DurableDecisionBundle,
  type DurableDecisionBundlePayload,
  type DurableDecisionPayload,
  type DurableDecisionRecord,
  type DurableFamilyCatalogEntry,
  type DurableFeedbackEntry,
  type DurableFeedbackEntryPayload,
  type DurableVirtualSiliconAnnex,
  type FamilyFeedbackMeasurement,
  type RunDurableCycleInput,
  type WorkspaceADecisionKind,
  type WorkspaceAFamilyPriorRank,
} from "./contract";
import type { DurableFeedbackDecisionStore } from "./store";

export interface RunDurableCycleResult {
  readonly bundle: DurableDecisionBundle;
  readonly markdown: string;
}

interface ValidatedCycleInput {
  readonly tenantId: string;
  readonly families: readonly CpuFamilyId[];
  readonly repeats: number;
  readonly minConfidenceThreshold: number;
  readonly minEfficiencyRatioFloor: number;
  readonly expectedEpoch: number | null;
  readonly sourceReceiptDigest: string | null;
  readonly includeVirtualSiliconAnnex: boolean;
  readonly instanceId: string;
  readonly recordedAt: string;
  readonly signingSecret: string;
}

const DEFAULT_FAMILIES: readonly CpuFamilyId[] = ["int-matmul", "int-sort", "modp-convolution"];
const SEED_BASE = 20201;
const BT = String.fromCharCode(96);

function codeSpan(text: string): string {
  return BT + text + BT;
}

function catalogEntryFor(familyId: CpuFamilyId): DurableFamilyCatalogEntry {
  const found = DURABLE_FAMILY_CATALOG.find((e) => e.familyId === familyId);
  if (!found) {
    throw new DurableFeedbackDecisionError(
      "UNSUPPORTED_FAMILY",
      "Workload family is not in the verified CPU_LIVE catalog: " + familyId,
      400,
      { familyId }
    );
  }
  return found;
}

function computeRankedPriors(
  allFeedback: readonly DurableFeedbackEntry[]
): readonly WorkspaceAFamilyPriorRank[] {
  const buckets = new Map<
    CpuFamilyId,
    { ratios: number[]; optRates: number[]; parityPasses: number; count: number }
  >();

  for (const entry of allFeedback) {
    for (const m of entry.payload.familyMeasurements) {
      const existing = buckets.get(m.familyId) ?? {
        ratios: [],
        optRates: [],
        parityPasses: 0,
        count: 0,
      };
      existing.ratios.push(m.efficiencyRatio);
      existing.optRates.push(m.optimizedOutcomesPerSec);
      if (m.bitExactParity) existing.parityPasses += 1;
      existing.count += 1;
      buckets.set(m.familyId, existing);
    }
  }

  const unsorted: Array<Omit<WorkspaceAFamilyPriorRank, "rank">> = [];
  for (const [familyId, b] of buckets.entries()) {
    const meanEfficiencyRatio = round6(b.ratios.reduce((a, v) => a + v, 0) / b.count);
    const meanOptimizedOutcomesPerSec = round3(b.optRates.reduce((a, v) => a + v, 0) / b.count);
    const parityPassRate = round6(b.parityPasses / b.count);
    unsorted.push({
      familyId,
      observationCount: b.count,
      meanEfficiencyRatio,
      meanOptimizedOutcomesPerSec,
      parityPassRate,
    });
  }

  unsorted.sort((a, b) => {
    if (b.parityPassRate !== a.parityPassRate) return b.parityPassRate - a.parityPassRate;
    if (b.meanEfficiencyRatio !== a.meanEfficiencyRatio) {
      return b.meanEfficiencyRatio - a.meanEfficiencyRatio;
    }
    return a.familyId.localeCompare(b.familyId);
  });

  return unsorted.map((item, idx) => ({
    rank: idx + 1,
    ...item,
  }));
}

function computeConfidence(
  allFeedback: readonly DurableFeedbackEntry[],
  currentBitExact: boolean,
  currentEfficiencyRatio: number
): number {
  if (!currentBitExact) return 0;
  const depthFactor = Math.min(1, 0.55 + 0.12 * allFeedback.length);
  const parityCount = allFeedback.filter((e) => e.payload.allBitExactParity).length;
  const parityFactor = parityCount / Math.max(1, allFeedback.length);
  const efficiencyFactor = Math.min(1, Math.max(0.25, currentEfficiencyRatio / 1.25));
  return round6(Math.min(0.98, depthFactor * parityFactor * efficiencyFactor));
}

export class DurableFeedbackDecisionService {
  private readonly virtualChipWorkbench = new MultiscaleVirtualChipWorkbench();

  validateInput(input: RunDurableCycleInput): ValidatedCycleInput {
    const tenantId = typeof input.tenantId === "string" ? input.tenantId.trim() : "";
    if (!tenantId || !/^[a-zA-Z0-9._-]{2,64}$/.test(tenantId)) {
      throw new DurableFeedbackDecisionError(
        "INVALID_REQUEST",
        "tenantId must be 2..64 alphanumeric/._- characters.",
        400
      );
    }

    const verticalId = (input.verticalId ?? FRONT_DOOR_VERTICAL).trim().toUpperCase();
    if (verticalId !== FRONT_DOOR_VERTICAL) {
      throw new DurableFeedbackDecisionError(
        "VERTICAL_SEPARATION_VIOLATION",
        "Durable CPU_LIVE execution is strictly scoped to COMPUTE_SILICON; vertical " +
          verticalId +
          " must run in its own separated workbench scope.",
        400,
        { requestedVertical: verticalId, allowedVertical: FRONT_DOOR_VERTICAL }
      );
    }

    const signingSecret = typeof input.signingSecret === "string" ? input.signingSecret.trim() : "";
    if (!signingSecret) {
      throw new DurableFeedbackDecisionError(
        "SIGNING_NOT_CONFIGURED",
        "Signing secret is required for tamper-evident durable decision bundles.",
        503
      );
    }

    const rawFamilies =
      Array.isArray(input.families) && input.families.length > 0 ? input.families : DEFAULT_FAMILIES;
    const families: CpuFamilyId[] = [];
    const seen = new Set<string>();
    for (const raw of rawFamilies) {
      const f = String(raw).trim();
      if (!(VERIFIED_CPU_FAMILIES as readonly string[]).includes(f)) {
        throw new DurableFeedbackDecisionError(
          "UNSUPPORTED_FAMILY",
          "Unsupported CPU_LIVE family: " + f,
          400,
          { familyId: f, supportedFamilies: VERIFIED_CPU_FAMILIES }
        );
      }
      if (!seen.has(f)) {
        seen.add(f);
        families.push(f as CpuFamilyId);
      }
    }

    const repeats = input.repeats ?? DEFAULT_REPEATS;
    if (!Number.isInteger(repeats) || repeats < MIN_REPEATS || repeats > MAX_REPEATS) {
      throw new DurableFeedbackDecisionError(
        "INVALID_REQUEST",
        "repeats must be an integer between " + String(MIN_REPEATS) + " and " + String(MAX_REPEATS) + ".",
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
      throw new DurableFeedbackDecisionError(
        "INVALID_REQUEST",
        "minConfidenceThreshold must be a finite number in [0, 1].",
        400
      );
    }

    const minEfficiencyRatioFloor =
      input.minEfficiencyRatioFloor ?? DEFAULT_MIN_EFFICIENCY_RATIO_FLOOR;
    if (
      typeof minEfficiencyRatioFloor !== "number" ||
      !Number.isFinite(minEfficiencyRatioFloor) ||
      minEfficiencyRatioFloor <= 0
    ) {
      throw new DurableFeedbackDecisionError(
        "INVALID_REQUEST",
        "minEfficiencyRatioFloor must be a positive finite number.",
        400
      );
    }

    const expectedEpoch =
      input.expectedEpoch === undefined ? null : input.expectedEpoch;
    if (expectedEpoch !== null && (!Number.isInteger(expectedEpoch) || expectedEpoch < 0)) {
      throw new DurableFeedbackDecisionError(
        "INVALID_REQUEST",
        "expectedEpoch must be a non-negative integer when provided.",
        400
      );
    }

    const sourceReceiptDigest =
      typeof input.sourceReceiptDigest === "string" && input.sourceReceiptDigest.trim().length > 0
        ? input.sourceReceiptDigest.trim()
        : null;

    const instanceId =
      typeof input.instanceId === "string" && input.instanceId.trim().length > 0
        ? input.instanceId.trim()
        : "workspace-a-instance";

    const recordedAt =
      typeof input.recordedAt === "string" && input.recordedAt.trim().length > 0
        ? input.recordedAt.trim()
        : new Date().toISOString();

    return {
      tenantId,
      families,
      repeats,
      minConfidenceThreshold,
      minEfficiencyRatioFloor,
      expectedEpoch,
      sourceReceiptDigest,
      includeVirtualSiliconAnnex: Boolean(input.includeVirtualSiliconAnnex),
      instanceId,
      recordedAt,
      signingSecret,
    };
  }

  private measureFamilyCpuLive(
    familyId: CpuFamilyId,
    repeats: number,
    seedOffset: number
  ): FamilyFeedbackMeasurement {
    const entry = catalogEntryFor(familyId);
    const workload = makeWorkload(familyId, entry.size, SEED_BASE + seedOffset, "m202");
    const baseId = baselineStrategyId(familyId);
    const candidates = candidateStrategyIds(familyId);
    const optId = candidates[candidates.length - 1] ?? baseId;

    warmJit([familyId]);

    const baseExec = executeMeasured(workload, baseId, repeats);
    const optExec = executeMeasured(workload, optId, repeats);
    const totalBaseMs = Math.max(baseExec.totalCpuMs, baseExec.totalWallMs, 0.001);
    const totalOptMs = Math.max(optExec.totalCpuMs, optExec.totalWallMs, 0.001);
    const baseCheck = verifyIndependently(workload, baseExec.output);
    const optCheck = verifyIndependently(workload, optExec.output);
    const allParityOk =
      baseCheck.verified &&
      optCheck.verified &&
      baseCheck.bitExact &&
      optCheck.bitExact &&
      baseExec.outputSha256 === optExec.outputSha256;

    const baseRate = outcomesPerComputeSecond(repeats, totalBaseMs);
    const optRate = outcomesPerComputeSecond(repeats, totalOptMs);
    const ratio = round6(optRate / Math.max(baseRate, 0.001));

    return {
      familyId,
      baselineStrategyId: baseId,
      optimizedStrategyId: optId,
      repeats,
      baselineDurationMs: round3(totalBaseMs),
      optimizedDurationMs: round3(totalOptMs),
      baselineOutcomesPerSec: baseRate,
      optimizedOutcomesPerSec: optRate,
      efficiencyRatio: ratio,
      bitExactParity: allParityOk,
    };
  }

  async runDurableFeedbackDecisionCycle(
    input: RunDurableCycleInput,
    store: DurableFeedbackDecisionStore
  ): Promise<RunDurableCycleResult> {
    const validated = this.validateInput(input);

    // 1. Hydrate prior durable state (verifying full hash-chain integrity fail-closed)
    const priorState = await store.loadTenantState(validated.tenantId);
    const expectedEpoch = validated.expectedEpoch ?? priorState.currentEpoch;
    const nextEpoch = priorState.currentEpoch + 1;
    const nextSeq = priorState.feedbackEntries.length + 1;

    // 2. Execute real CPU_LIVE measurements with M172 bit-exact oracle verification
    const measurements: FamilyFeedbackMeasurement[] = validated.families.map((familyId, idx) =>
      this.measureFamilyCpuLive(familyId, validated.repeats, nextEpoch * 31 + idx)
    );

    const allBitExactParity = measurements.every((m) => m.bitExactParity);
    const totalVerifiedOutcomes = measurements.reduce(
      (sum, m) => sum + (m.bitExactParity ? m.repeats : 0),
      0
    );
    const totalBaselineComputeMs = round3(
      measurements.reduce((sum, m) => sum + m.baselineDurationMs, 0)
    );
    const totalOptimizedComputeMs = round3(
      measurements.reduce((sum, m) => sum + m.optimizedDurationMs, 0)
    );
    const baselineOutcomesPerSec = outcomesPerComputeSecond(
      totalVerifiedOutcomes,
      totalBaselineComputeMs
    );
    const optimizedOutcomesPerSec = outcomesPerComputeSecond(
      totalVerifiedOutcomes,
      totalOptimizedComputeMs
    );
    const efficiencyRatio = round6(
      optimizedOutcomesPerSec / Math.max(baselineOutcomesPerSec, 0.001)
    );

    const feedbackPayload: DurableFeedbackEntryPayload = {
      schema: DURABLE_FEEDBACK_ENTRY_SCHEMA,
      contract: DURABLE_FEEDBACK_DECISIONS_CONTRACT,
      tenantId: validated.tenantId,
      verticalId: FRONT_DOOR_VERTICAL,
      seq: nextSeq,
      epoch: nextEpoch,
      prevEntryDigest: priorState.feedbackHeadDigest,
      sourceReceiptDigest: validated.sourceReceiptDigest,
      substrate: "CPU_LIVE",
      metric: CORE_VALUE_METRIC,
      allBitExactParity,
      totalVerifiedOutcomes,
      totalBaselineComputeMs,
      totalOptimizedComputeMs,
      baselineOutcomesPerSec,
      optimizedOutcomesPerSec,
      efficiencyRatio,
      familyMeasurements: measurements,
      instanceId: validated.instanceId,
      recordedAt: validated.recordedAt,
    };

    const feedbackEntry: DurableFeedbackEntry = {
      payload: feedbackPayload,
      entryDigest: canonicalSha256(feedbackPayload),
    };

    // 3. Synthesize next Workspace A decision informed by ALL persisted durable feedback
    const combinedFeedback: readonly DurableFeedbackEntry[] = [
      ...priorState.feedbackEntries,
      feedbackEntry,
    ];
    const rankedPriors = computeRankedPriors(combinedFeedback);
    const priorTopFamily =
      priorState.latestRankedPriors.length > 0 ? priorState.latestRankedPriors[0].familyId : null;
    const nextTopFamily = rankedPriors[0].familyId;
    const confidence = computeConfidence(combinedFeedback, allBitExactParity, efficiencyRatio);

    const safetyTriggers: string[] = [];
    if (!allBitExactParity) {
      safetyTriggers.push("PARITY_BREACH_DETECTED");
    }
    if (efficiencyRatio < validated.minEfficiencyRatioFloor) {
      safetyTriggers.push(
        "EFFICIENCY_BELOW_FLOOR:" +
          String(efficiencyRatio) +
          "<" +
          String(validated.minEfficiencyRatioFloor)
      );
    }
    if (confidence < validated.minConfidenceThreshold) {
      safetyTriggers.push(
        "CONFIDENCE_BELOW_THRESHOLD:" +
          String(confidence) +
          "<" +
          String(validated.minConfidenceThreshold)
      );
    }

    let decisionKind: WorkspaceADecisionKind;
    let chosenExecutionMode: ChosenExecutionMode;
    let rationale: string;

    if (!allBitExactParity || efficiencyRatio < validated.minEfficiencyRatioFloor) {
      decisionKind = "DRIFT_CONTAINMENT_HALT";
      chosenExecutionMode = "BASELINE_SAFE_FALLBACK";
      rationale =
        "Fail-closed drift/parity containment triggered (" +
        safetyTriggers.join(", ") +
        "); routing next cycle to BASELINE_SAFE_FALLBACK with zero outbound execution.";
    } else if (confidence < validated.minConfidenceThreshold) {
      decisionKind = "BASELINE_SAFE_FALLBACK";
      chosenExecutionMode = "BASELINE_SAFE_FALLBACK";
      rationale =
        "Confidence " +
        String(confidence) +
        " is below threshold " +
        String(validated.minConfidenceThreshold) +
        "; falling back deterministically to BASELINE_SAFE_FALLBACK.";
    } else if (priorTopFamily !== null && priorTopFamily !== nextTopFamily) {
      decisionKind = "PRIOR_RERANK";
      chosenExecutionMode = "OPTIMIZED_CANDIDATE";
      rationale =
        "Durable cumulative CPU_LIVE feedback reranked top Workspace A prior from " +
        priorTopFamily +
        " to " +
        nextTopFamily +
        " at confidence " +
        String(confidence) +
        ".";
    } else {
      decisionKind = "OPTIMIZED_CANDIDATE";
      chosenExecutionMode = "OPTIMIZED_CANDIDATE";
      rationale =
        "Verified CPU_LIVE feedback (" +
        String(efficiencyRatio) +
        "x efficiency, bit-exact parity) across " +
        String(combinedFeedback.length) +
        " durable ledger entries supports OPTIMIZED_CANDIDATE with top prior " +
        nextTopFamily +
        ".";
    }

    const informedByPriorInstances = Array.from(
      new Set(priorState.feedbackEntries.map((e) => e.payload.instanceId))
    );

    const decisionPayload: DurableDecisionPayload = {
      schema: DURABLE_DECISION_RECORD_SCHEMA,
      contract: DURABLE_FEEDBACK_DECISIONS_CONTRACT,
      tenantId: validated.tenantId,
      verticalId: FRONT_DOOR_VERTICAL,
      seq: nextSeq,
      epoch: nextEpoch,
      prevDecisionDigest: priorState.decisionHeadDigest,
      decisionKind,
      chosenExecutionMode,
      confidence,
      minConfidenceThreshold: validated.minConfidenceThreshold,
      minEfficiencyRatioFloor: validated.minEfficiencyRatioFloor,
      observedEfficiencyRatio: efficiencyRatio,
      safetyTriggers,
      rationale,
      linkedFeedbackDigest: feedbackEntry.entryDigest,
      citedFeedbackDigests: combinedFeedback.map((e) => e.entryDigest),
      priorTopFamily,
      nextTopFamily,
      rankedPriors,
      informedByPriorInstances,
      outboundExecuted: false,
      humanApprovalExecuted: false,
      instanceId: validated.instanceId,
      recordedAt: validated.recordedAt,
    };

    const decisionRecord: DurableDecisionRecord = {
      payload: decisionPayload,
      decisionDigest: canonicalSha256(decisionPayload),
    };

    // 4. Persist atomically with optimistic epoch fencing
    await store.appendFeedbackAndDecision({
      tenantId: validated.tenantId,
      expectedEpoch,
      feedbackEntry,
      decisionRecord,
    });

    // 5. Optional SIMULATION_ONLY Virtual Silicon annex strictly for Proof/Acceptance
    let virtualSiliconAnnex: DurableVirtualSiliconAnnex;
    if (validated.includeVirtualSiliconAnnex) {
      const report = this.virtualChipWorkbench.evaluatePortfolio(validated.tenantId);
      const annex = this.virtualChipWorkbench.toProofAcceptanceAnnex(report, {
        cpuLiveProofSha256: feedbackEntry.entryDigest,
        cpuLiveProofSubstrate: "CPU_LIVE",
      });
      virtualSiliconAnnex = {
        included: true,
        status: "SIMULATION_ONLY",
        evidenceOnly: true,
        allowedStages: ["PROOF", "ACCEPTANCE"],
        annex,
        note: "Multiscale Virtual Silicon (CELL -> CLUSTER -> GLOBAL) attached strictly as SIMULATION_ONLY evidence toward physical hardware; never gates CPU_LIVE execution or decision pass/fail.",
      };
    } else {
      virtualSiliconAnnex = {
        included: false,
        status: "SIMULATION_ONLY",
        evidenceOnly: true,
        allowedStages: ["PROOF", "ACCEPTANCE"],
        annex: null,
        note: "Virtual Silicon annex omitted (CPU_LIVE-only durable decision bundle).",
      };
    }

    // 6. Seal and sign DurableDecisionBundle
    const bundlePayload: DurableDecisionBundlePayload = {
      schema: DURABLE_DECISION_BUNDLE_SCHEMA,
      contract: DURABLE_FEEDBACK_DECISIONS_CONTRACT,
      tenantId: validated.tenantId,
      verticalId: FRONT_DOOR_VERTICAL,
      backendKind: store.backendKind,
      instanceId: validated.instanceId,
      epoch: nextEpoch,
      totalPersistedFeedbackCount: combinedFeedback.length,
      totalPersistedDecisionCount: combinedFeedback.length,
      feedbackHeadDigest: feedbackEntry.entryDigest,
      decisionHeadDigest: decisionRecord.decisionDigest,
      latestFeedback: feedbackEntry,
      latestDecision: decisionRecord,
      virtualSiliconAnnex,
      workbenchNetworkScope: WORKBENCH_NETWORK_SCOPE_MANIFEST,
      honestBoundaries: HONEST_BOUNDARIES,
      issuedAt: validated.recordedAt,
    };

    const bundleSha256 = canonicalSha256(bundlePayload);
    const signatureHmacSha256 = hmacSha256Hex(validated.signingSecret, bundleSha256);

    const bundle: DurableDecisionBundle = deepFreeze({
      payload: bundlePayload,
      bundleSha256,
      signatureHmacSha256,
    });

    const markdown = this.renderMarkdown(bundle);
    return { bundle, markdown };
  }

  verifyBundle(
    bundle: DurableDecisionBundle,
    signingSecret: string
  ): DurableBundleVerificationResult {
    const cleanSecret = signingSecret.trim();
    const recomputed = canonicalSha256(bundle.payload);
    if (recomputed !== bundle.bundleSha256) {
      return {
        valid: false,
        reason: "BUNDLE_SHA256_MISMATCH",
        expectedSha256: recomputed,
        observedSha256: bundle.bundleSha256,
      };
    }
    const expectedSig = hmacSha256Hex(cleanSecret, recomputed);
    if (!timingSafeHexEqual(expectedSig, bundle.signatureHmacSha256)) {
      return {
        valid: false,
        reason: "BUNDLE_HMAC_SIGNATURE_MISMATCH",
        expectedSha256: recomputed,
        observedSha256: bundle.bundleSha256,
      };
    }
    if (
      bundle.payload.latestDecision.payload.outboundExecuted !== false ||
      bundle.payload.latestDecision.payload.humanApprovalExecuted !== false
    ) {
      return {
        valid: false,
        reason: "FAIL_CLOSED_BOUNDARY_VIOLATION",
        expectedSha256: recomputed,
        observedSha256: bundle.bundleSha256,
      };
    }
    return {
      valid: true,
      reason: "OK",
      expectedSha256: recomputed,
      observedSha256: bundle.bundleSha256,
    };
  }

  renderMarkdown(bundle: DurableDecisionBundle): string {
    const p = bundle.payload;
    const fb = p.latestFeedback.payload;
    const dec = p.latestDecision.payload;

    const lines: string[] = [
      "# Shiyan DAP - Durable Feedback & Decision Bundle (M202)",
      "",
      "- **Contract:** " + codeSpan(p.contract),
      "- **Tenant:** " + codeSpan(p.tenantId) + " | **Vertical:** " + codeSpan(p.verticalId),
      "- **Backend:** " + codeSpan(p.backendKind) + " | **Instance:** " + codeSpan(p.instanceId) + " | **Epoch:** " + String(p.epoch),
      "- **Persisted Ledger Depth:** " + String(p.totalPersistedFeedbackCount) + " feedback entries, " + String(p.totalPersistedDecisionCount) + " decisions",
      "- **Decision:** " + codeSpan(dec.decisionKind) + " -> " + codeSpan(dec.chosenExecutionMode) + " (confidence " + String(dec.confidence) + ")",
      "- **Metric:** " + p.latestFeedback.payload.metric,
      "- **CPU_LIVE Throughput:** " + String(fb.baselineOutcomesPerSec) + " -> " + String(fb.optimizedOutcomesPerSec) + " outcomes/s (" + String(fb.efficiencyRatio) + "x, parity=" + String(fb.allBitExactParity) + ")",
      "- **Informed By Prior Instances:** " + (dec.informedByPriorInstances.length > 0 ? dec.informedByPriorInstances.map(codeSpan).join(", ") : "none (initial epoch)"),
      "- **Cited Durable Feedback Digests:** " + String(dec.citedFeedbackDigests.length),
      "- **Fail-Closed Flags:** outboundExecuted=" + String(dec.outboundExecuted) + ", humanApprovalExecuted=" + String(dec.humanApprovalExecuted),
      "- **Virtual Silicon Annex:** " + (p.virtualSiliconAnnex.included ? "INCLUDED (SIMULATION_ONLY, evidenceOnly=true)" : "OMITTED (CPU_LIVE-only)"),
      "- **Honest Boundaries:** " + p.honestBoundaries.executionSubstrateNote + " | GPU/TPU " + p.honestBoundaries.gpuTpuStatus + " | Virtual Silicon " + p.honestBoundaries.virtualSiliconStatus + " | 4D-SCP " + p.honestBoundaries.scp4dStatus + " | Physical chip " + p.honestBoundaries.physicalChipStatus + " | Acquisition gate " + p.honestBoundaries.acquisitionGate.label,
      "- **Bundle SHA-256:** " + codeSpan(bundle.bundleSha256),
      "",
      "## Workspace A Durable Prior Ranking",
      "",
      "| Rank | Family | Observations | Mean Efficiency Ratio | Mean Opt Outcomes/s | Parity Pass Rate |",
      "| --- | --- | --- | --- | --- | --- |",
      ...dec.rankedPriors.map(
        (r) =>
          "| " +
          String(r.rank) +
          " | " +
          codeSpan(r.familyId) +
          " | " +
          String(r.observationCount) +
          " | " +
          String(r.meanEfficiencyRatio) +
          "x | " +
          String(r.meanOptimizedOutcomesPerSec) +
          " | " +
          String(r.parityPassRate) +
          " |"
      ),
      "",
    ];

    return lines.join("\n");
  }
}
