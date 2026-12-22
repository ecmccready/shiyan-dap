/**
 * M204 - ServerlessDurableControlService (aethel.serverless-durable-control-state/1)
 *
 * Bridges Workspace A's Predictive Control Engine with serverless-durable Neon
 * Postgres persistence across independent HTTP requests and Vercel cold starts.
 *
 * Execution flow per independent request:
 *   1. Reload & verify hash-chained tenant priors from SQL (fail-closed on
 *      1-byte tamper), recording stateReloadOverheadMs and prior instance info.
 *   2. Compute 4-axis software 4D-SCP regime descriptors (4D-SCP STUB_ONLY) and
 *      M194 multiscale coordination overhead (CELL -> CLUSTER -> GLOBAL,
 *      SIMULATION_ONLY), applying reloaded EMA priors (predictorSelectionOverheadMs).
 *   3. Evaluate Workspace A fail-closed control gate (coordinationOverheadMs).
 *   4. Execute real host CPU_LIVE workloads (M180) with independent bit-exact
 *      parity verification (M172) and compute net-costed selection telemetry:
 *      Verified useful outcomes / Total compute cost.
 *   5. Persist updated hash-chained prior state atomically with optimistic
 *      sequence fencing (409 OPTIMISTIC_SEQUENCE_CONFLICT on stale writes).
 *   6. Attach optional SIMULATION_ONLY Multiscale Virtual Silicon annex
 *      (CELL -> CLUSTER -> GLOBAL, evidenceOnly: true, PROOF_EVIDENCE /
 *      ACCEPTANCE_REVIEW only) and sign with SHA-256 + HMAC-SHA256.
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
import { MultiscaleVirtualChipWorkbench } from "../multiscale-virtual-chip/evaluator";
import {
  CORE_VALUE_METRIC,
  DEFAULT_MIN_CONFIDENCE_THRESHOLD,
  DEFAULT_REPEATS,
  DEFAULT_WORKSPACE_ID,
  DURABLE_CONTROL_FAMILY_CATALOG,
  FRONT_DOOR_VERTICAL,
  HONEST_BOUNDARIES,
  MAX_REPEATS,
  MIN_REPEATS,
  NON_COMPUTE_VERTICALS,
  SERVERLESS_DURABLE_CONTROL_CERT_SCHEMA,
  SERVERLESS_DURABLE_CONTROL_CONTRACT,
  SERVERLESS_DURABLE_PRIOR_STATE_SCHEMA,
  ServerlessDurableControlError,
  VERIFIED_CPU_FAMILIES,
  canonicalSha256,
  deepFreeze,
  hmacSha256Hex,
  outcomesPerComputeSecond,
  round3,
  round6,
  timingSafeHexEqual,
  type CertificateVerificationResult,
  type ChainHistoryLink,
  type ChosenExecutionMode,
  type ColdStartHandoffRecord,
  type DurableControlFamilySpec,
  type DurableVirtualSiliconAnnex,
  type FamilyNetCostedMeasurement,
  type FamilyPriorState,
  type MultiscaleOverheadProfile,
  type NetCostedSelectionBenchmark,
  type PersistedControlPriorPayload,
  type PersistedControlPriorRecord,
  type RunServerlessControlInput,
  type ServerlessDurableControlCertificate,
  type ServerlessDurableControlPayload,
  type Software4DSCPRegimeVector,
  type VercelRuntimeMetadata,
} from "./contract";
import type { ServerlessDurableControlStore } from "./store";

export interface RunServerlessControlResult {
  readonly certificate: ServerlessDurableControlCertificate;
  readonly markdown: string;
}

const DEFAULT_FAMILIES: readonly CpuFamilyId[] = [
  "int-matmul",
  "int-sort",
  "modp-convolution",
];
const SEED_BASE = 20401;
const EMA_ALPHA = 0.35;

interface ValidatedInput {
  readonly tenantId: string;
  readonly workspaceId: string;
  readonly families: readonly CpuFamilyId[];
  readonly repeats: number;
  readonly minConfidenceThreshold: number;
  readonly expectedSequence: number | null;
  readonly includeVirtualSiliconAnnex: boolean;
  readonly runtime: VercelRuntimeMetadata;
  readonly recordedAt: string;
  readonly signingSecret: string;
}

function familySpecFor(familyId: CpuFamilyId): DurableControlFamilySpec {
  const spec = DURABLE_CONTROL_FAMILY_CATALOG.find((item) => item.familyId === familyId);
  if (!spec) {
    throw new ServerlessDurableControlError(
      "UNSUPPORTED_FAMILY",
      "Workload family is not in the verified CPU_LIVE catalog: " + familyId,
      400,
      { familyId }
    );
  }
  return spec;
}

function resolveRuntimeMetadata(partial?: Partial<VercelRuntimeMetadata>): VercelRuntimeMetadata {
  const defaultId =
    "vercel-inst-" + crypto.randomBytes(4).toString("hex");
  return {
    instanceId:
      partial?.instanceId && partial.instanceId.trim().length > 0
        ? partial.instanceId.trim()
        : defaultId,
    vercelRegion:
      partial?.vercelRegion && partial.vercelRegion.trim().length > 0
        ? partial.vercelRegion.trim()
        : process.env.VERCEL_REGION?.trim() || "local-cpu",
    vercelDeploymentId:
      partial?.vercelDeploymentId && partial.vercelDeploymentId.trim().length > 0
        ? partial.vercelDeploymentId.trim()
        : process.env.VERCEL_DEPLOYMENT_ID?.trim() || "local-dev",
    vercelEnv:
      partial?.vercelEnv && partial.vercelEnv.trim().length > 0
        ? partial.vercelEnv.trim()
        : process.env.VERCEL_ENV?.trim() || "local",
  };
}

function computeMultiscaleOverheadProfile(
  families: readonly CpuFamilyId[]
): MultiscaleOverheadProfile {
  const avgSize =
    families.reduce((acc, f) => acc + familySpecFor(f).size, 0) / Math.max(families.length, 1);
  const cellOverheadFactor = round6(1.0);
  const clusterOverheadFactor = round6(1.08 + Math.min(0.06, avgSize / 500_000));
  const globalOverheadFactor = round6(1.24 + Math.min(0.14, avgSize / 250_000));
  const recommendedTier = avgSize >= 8192 ? "CLUSTER" : "CELL";
  return {
    recommendedTier,
    cellOverheadFactor,
    clusterOverheadFactor,
    globalOverheadFactor,
    status: "SIMULATION_ONLY",
    evidenceOnly: true,
    note:
      "Modeled CELL -> CLUSTER -> GLOBAL coordination overhead factors (SIMULATION_ONLY, evidenceOnly: true); GLOBAL overhead exceeds CLUSTER at default workload sizes.",
  };
}

function buildRegimeVector(
  families: readonly CpuFamilyId[],
  priorRecord: PersistedControlPriorRecord | null
): Software4DSCPRegimeVector {
  const specs = families.map(familySpecFor);
  const count = Math.max(specs.length, 1);
  const sparsityDensityScore = round6(
    specs.reduce((sum, s) => sum + s.sparsityDensityScore, 0) / count
  );
  const temporalStabilityScore = round6(
    specs.reduce((sum, s) => sum + s.temporalStabilityScore, 0) / count
  );
  const spatialLocalityScore = round6(
    specs.reduce((sum, s) => sum + s.spatialLocalityScore, 0) / count
  );
  const multiscaleCoordinationOverhead = computeMultiscaleOverheadProfile(families);

  const rawComposite =
    0.35 * sparsityDensityScore +
    0.35 * temporalStabilityScore +
    0.3 * spatialLocalityScore;
  const calibrationBias = priorRecord?.payload.confidenceCalibrationBias ?? 0;
  const compositeRegimeConfidence = round6(
    Math.min(0.99, Math.max(0.05, rawComposite + calibrationBias))
  );

  return {
    scp4dStatus: "STUB_ONLY",
    sparsityDensityScore,
    temporalStabilityScore,
    spatialLocalityScore,
    multiscaleCoordinationOverhead,
    compositeRegimeConfidence,
  };
}

function updateFamilyPriors(
  priorFamilies: readonly FamilyPriorState[],
  measurements: readonly FamilyNetCostedMeasurement[],
  netSelectionRatio: number
): readonly FamilyPriorState[] {
  const byFamily = new Map<CpuFamilyId, FamilyPriorState>();
  for (const existing of priorFamilies) {
    byFamily.set(existing.familyId, existing);
  }
  for (const m of measurements) {
    const prev = byFamily.get(m.familyId);
    if (!prev) {
      byFamily.set(m.familyId, {
        familyId: m.familyId,
        observationCount: 1,
        emaGrossRatio: m.grossSelectionRatio,
        emaNetSelectionRatio: netSelectionRatio,
        parityPassCount: m.bitExactParity ? 1 : 0,
        lastChosenMode: m.chosenExecutionMode,
      });
    } else {
      byFamily.set(m.familyId, {
        familyId: m.familyId,
        observationCount: prev.observationCount + 1,
        emaGrossRatio: round6(
          EMA_ALPHA * m.grossSelectionRatio + (1 - EMA_ALPHA) * prev.emaGrossRatio
        ),
        emaNetSelectionRatio: round6(
          EMA_ALPHA * netSelectionRatio + (1 - EMA_ALPHA) * prev.emaNetSelectionRatio
        ),
        parityPassCount: prev.parityPassCount + (m.bitExactParity ? 1 : 0),
        lastChosenMode: m.chosenExecutionMode,
      });
    }
  }
  return Array.from(byFamily.values()).sort((a, b) => a.familyId.localeCompare(b.familyId));
}

export class ServerlessDurableControlService {
  private readonly virtualChipWorkbench: MultiscaleVirtualChipWorkbench;

  constructor() {
    this.virtualChipWorkbench = new MultiscaleVirtualChipWorkbench();
  }

  private validateInput(input: RunServerlessControlInput): ValidatedInput {
    const tenantId = typeof input.tenantId === "string" ? input.tenantId.trim() : "";
    if (!tenantId || tenantId.length > 128) {
      throw new ServerlessDurableControlError(
        "INVALID_REQUEST",
        "tenantId is required and must be 1..128 characters.",
        400
      );
    }

    const verticalId =
      typeof input.verticalId === "string" && input.verticalId.trim().length > 0
        ? input.verticalId.trim().toUpperCase()
        : FRONT_DOOR_VERTICAL;
    if (verticalId !== FRONT_DOOR_VERTICAL) {
      const knownNonCompute = (NON_COMPUTE_VERTICALS as readonly string[]).includes(verticalId);
      throw new ServerlessDurableControlError(
        "VERTICAL_SEPARATION_VIOLATION",
        "Compute/Silicon owns this live control endpoint; vertical '" +
          verticalId +
          "' is strictly separated from live Compute/Silicon execution.",
        400,
        {
          requestedVertical: verticalId,
          requiredVertical: FRONT_DOOR_VERTICAL,
          knownNonComputeVertical: knownNonCompute,
        }
      );
    }

    const workspaceId =
      typeof input.workspaceId === "string" && input.workspaceId.trim().length > 0
        ? input.workspaceId.trim()
        : DEFAULT_WORKSPACE_ID;

    const requestedFamilies =
      Array.isArray(input.families) && input.families.length > 0
        ? input.families
        : DEFAULT_FAMILIES;
    const families: CpuFamilyId[] = [];
    for (const f of requestedFamilies) {
      if (typeof f !== "string" || !(VERIFIED_CPU_FAMILIES as readonly string[]).includes(f)) {
        throw new ServerlessDurableControlError(
          "UNSUPPORTED_FAMILY",
          "Unsupported CPU_LIVE family: " + String(f),
          400,
          { familyId: f, supportedFamilies: VERIFIED_CPU_FAMILIES }
        );
      }
      const typed = f as CpuFamilyId;
      if (!families.includes(typed)) families.push(typed);
    }

    const repeats =
      typeof input.repeats === "number" && Number.isInteger(input.repeats)
        ? input.repeats
        : DEFAULT_REPEATS;
    if (repeats < MIN_REPEATS || repeats > MAX_REPEATS) {
      throw new ServerlessDurableControlError(
        "INVALID_REQUEST",
        "repeats must be an integer between " + String(MIN_REPEATS) + " and " + String(MAX_REPEATS),
        400,
        { repeats }
      );
    }

    const minConfidenceThreshold =
      typeof input.minConfidenceThreshold === "number" &&
      Number.isFinite(input.minConfidenceThreshold)
        ? input.minConfidenceThreshold
        : DEFAULT_MIN_CONFIDENCE_THRESHOLD;
    if (minConfidenceThreshold < 0 || minConfidenceThreshold > 1) {
      throw new ServerlessDurableControlError(
        "INVALID_REQUEST",
        "minConfidenceThreshold must be in [0, 1].",
        400,
        { minConfidenceThreshold }
      );
    }

    const expectedSequence =
      typeof input.expectedSequence === "number" &&
      Number.isInteger(input.expectedSequence) &&
      input.expectedSequence >= 0
        ? input.expectedSequence
        : null;

    if (typeof input.signingSecret !== "string" || input.signingSecret.trim().length === 0) {
      throw new ServerlessDurableControlError(
        "AUTH_NOT_CONFIGURED",
        "Signing secret is not configured.",
        503
      );
    }

    const recordedAt =
      typeof input.recordedAt === "string" && input.recordedAt.trim().length > 0
        ? input.recordedAt.trim()
        : new Date().toISOString();

    return {
      tenantId,
      workspaceId,
      families,
      repeats,
      minConfidenceThreshold,
      expectedSequence,
      includeVirtualSiliconAnnex: Boolean(input.includeVirtualSiliconAnnex),
      runtime: resolveRuntimeMetadata(input.runtime),
      recordedAt,
      signingSecret: input.signingSecret.trim(),
    };
  }

  async runServerlessControlCycle(
    input: RunServerlessControlInput,
    store: ServerlessDurableControlStore
  ): Promise<RunServerlessControlResult> {
    const validated = this.validateInput(input);

    // 1. Reload persisted tenant control priors from SQL (verifying integrity fail-closed)
    const loaded = await store.loadTenantState(validated.tenantId, validated.workspaceId);
    const stateReloadOverheadMs = loaded.reloadOverheadMs;
    const expectedSequence = validated.expectedSequence ?? loaded.sequenceNumber;
    const nextSequence = loaded.sequenceNumber + 1;
    const priorsAppliedFromColdStart = loaded.exists && loaded.sequenceNumber > 0;

    // 2. Compute 4D-SCP software regime descriptors & EMA prior selection
    const selectionStartMs = performance.now();
    const regimeVector = buildRegimeVector(validated.families, loaded.record);
    const forecastConfidence = regimeVector.compositeRegimeConfidence;
    const predictorSelectionOverheadMs = round3(
      Math.max(performance.now() - selectionStartMs, 0.001)
    );

    // 3. Evaluate Workspace A fail-closed control gate
    const coordStartMs = performance.now();
    const fallbackReasons: string[] = [];
    let chosenExecutionMode: ChosenExecutionMode = "OPTIMIZED_CANDIDATE";
    if (forecastConfidence < validated.minConfidenceThreshold) {
      chosenExecutionMode = "BASELINE_SAFE_FALLBACK";
      fallbackReasons.push(
        "Forecast confidence " +
          String(forecastConfidence) +
          " below threshold " +
          String(validated.minConfidenceThreshold) +
          "; fail-closed fallback to BASELINE_SAFE_FALLBACK."
      );
    }
    const coordinationOverheadMs = round3(Math.max(performance.now() - coordStartMs, 0.001));

    // 4. Execute real host CPU_LIVE workloads (M180) + independent bit-exact oracle (M172)
    warmJit(validated.families);
    const familyMeasurements: FamilyNetCostedMeasurement[] = [];
    let totalVerifiedOutcomes = 0;
    let baselineTotalWallMsRaw = 0;
    let executionWallMsRaw = 0;
    let workloadGenerationWallMsRaw = 0;
    let alternateExecutionWallMsRaw = 0;
    let oracleVerificationWallMsRaw = 0;
    let allBitExactParity = true;

    for (let i = 0; i < validated.families.length; i += 1) {
      const familyId = validated.families[i];
      const spec = familySpecFor(familyId);
      const genStartMs = performance.now();
      const workload = makeWorkload(
        familyId,
        spec.size,
        SEED_BASE + nextSequence * 17 + i,
        "m204"
      );
      const workloadGenerationWallMs = round3(Math.max(performance.now() - genStartMs, 0.001));
      const baseId = baselineStrategyId(familyId);
      const candidates = candidateStrategyIds(familyId);
      const candidateId = candidates[candidates.length - 1] ?? baseId;
      const runStrategyId =
        chosenExecutionMode === "OPTIMIZED_CANDIDATE" ? candidateId : baseId;

      const baseExec = executeMeasured(workload, baseId, validated.repeats);
      const selectedExec =
        runStrategyId === baseId
          ? baseExec
          : executeMeasured(workload, runStrategyId, validated.repeats);

      const verifyStartMs = performance.now();
      const baseVerify = verifyIndependently(workload, baseExec.output);
      const selectedVerify =
        selectedExec === baseExec
          ? baseVerify
          : verifyIndependently(workload, selectedExec.output);
      const oracleVerificationWallMs = round3(Math.max(performance.now() - verifyStartMs, 0.001));
      const bitExactParity =
        baseVerify.verified &&
        baseVerify.bitExact &&
        selectedVerify.verified &&
        selectedVerify.bitExact &&
        baseExec.outputSha256 === selectedExec.outputSha256;

      if (!bitExactParity) {
        allBitExactParity = false;
        chosenExecutionMode = "BASELINE_SAFE_FALLBACK";
        fallbackReasons.push(
          "Independent M172 bit-exact parity check failed for family " + familyId + "."
        );
      }

      const baseWallMs = round3(Math.max(baseExec.totalWallMs, baseExec.totalCpuMs, 0.001));
      const execWallMs = round3(
        Math.max(selectedExec.totalWallMs, selectedExec.totalCpuMs, 0.001)
      );
      const verifiedOutcomes = bitExactParity ? validated.repeats : 0;

      const baseRate = outcomesPerComputeSecond(verifiedOutcomes, baseWallMs);
      const grossRate = outcomesPerComputeSecond(verifiedOutcomes, execWallMs);
      const grossRatio = round6(grossRate / Math.max(baseRate, 0.001));

      baselineTotalWallMsRaw += baseWallMs;
      executionWallMsRaw += execWallMs;
      workloadGenerationWallMsRaw += workloadGenerationWallMs;
      // Hindsight alternate: when the candidate ran, the baseline was also executed
      // on the host for comparison/parity and is real compute cost.
      alternateExecutionWallMsRaw += selectedExec === baseExec ? 0 : baseWallMs;
      oracleVerificationWallMsRaw += oracleVerificationWallMs;
      totalVerifiedOutcomes += verifiedOutcomes;

      familyMeasurements.push({
        familyId,
        baselineStrategyId: baseId,
        candidateStrategyId: candidateId,
        chosenExecutionMode: bitExactParity ? chosenExecutionMode : "BASELINE_SAFE_FALLBACK",
        repeats: validated.repeats,
        verifiedUsefulOutcomes: verifiedOutcomes,
        bitExactParity,
        baselineWallMs: baseWallMs,
        executionWallMs: execWallMs,
        baselineOutcomesPerSec: baseRate,
        grossSelectedOutcomesPerSec: grossRate,
        grossSelectionRatio: grossRatio,
      });
    }

    const baselineTotalWallMs = round3(Math.max(baselineTotalWallMsRaw, 0.001));
    const executionWallMs = round3(Math.max(executionWallMsRaw, 0.001));
    const workloadGenerationWallMs = round3(Math.max(workloadGenerationWallMsRaw, 0.001));
    const alternateExecutionWallMs = round3(Math.max(alternateExecutionWallMsRaw, 0));
    const oracleVerificationWallMs = round3(Math.max(oracleVerificationWallMsRaw, 0.001));

    // Provisional net-costed accounting (before the SQL persist, whose wall time is
    // only known after the write). Used for the persisted EMA priors; the signed
    // certificate benchmark below is finalized after persist with the full cost.
    const provisionalTotalComputeCostMs = round3(
      executionWallMs +
        workloadGenerationWallMs +
        alternateExecutionWallMs +
        oracleVerificationWallMs +
        predictorSelectionOverheadMs +
        coordinationOverheadMs +
        stateReloadOverheadMs
    );
    const baselineOutcomesPerSec = outcomesPerComputeSecond(
      totalVerifiedOutcomes,
      baselineTotalWallMs
    );
    const provisionalNetRate = outcomesPerComputeSecond(
      totalVerifiedOutcomes,
      provisionalTotalComputeCostMs
    );
    const netSelectionRatio = round6(
      provisionalNetRate / Math.max(baselineOutcomesPerSec, 0.001)
    );
    const realizedNetRegret = round6(Math.max(0, 1 - netSelectionRatio));

    // 5. Update hash-chained tenant priors and persist atomically to SQL
    const prevPayload = loaded.record?.payload ?? null;
    const emaNetSelectionRatio = prevPayload
      ? round6(EMA_ALPHA * netSelectionRatio + (1 - EMA_ALPHA) * prevPayload.emaNetSelectionRatio)
      : netSelectionRatio;
    const emaRealizedNetRegret = prevPayload
      ? round6(EMA_ALPHA * realizedNetRegret + (1 - EMA_ALPHA) * prevPayload.emaRealizedNetRegret)
      : realizedNetRegret;
    const biasDelta = netSelectionRatio >= 1 ? 0.015 : -Math.min(0.03, realizedNetRegret * 0.1);
    const confidenceCalibrationBias = round6(
      Math.max(-0.15, Math.min(0.1, (prevPayload?.confidenceCalibrationBias ?? 0) + biasDelta))
    );
    const updatedFamilyPriors = updateFamilyPriors(
      prevPayload?.familyPriors ?? [],
      familyMeasurements,
      netSelectionRatio
    );

    const priorHistory: readonly ChainHistoryLink[] = prevPayload
      ? [
          ...prevPayload.chainHistory,
          {
            sequenceNumber: prevPayload.sequenceNumber,
            prevStateDigest: prevPayload.prevStateDigest,
            stateDigest: loaded.stateDigest,
            instanceId: prevPayload.lastInstanceId,
            vercelRegion: prevPayload.lastVercelRegion,
            recordedAt: prevPayload.recordedAt,
          },
        ]
      : [];
    const finalizedPayload: PersistedControlPriorPayload = {
      schema: SERVERLESS_DURABLE_PRIOR_STATE_SCHEMA,
      contract: SERVERLESS_DURABLE_CONTROL_CONTRACT,
      tenantId: validated.tenantId,
      workspaceId: validated.workspaceId,
      verticalId: FRONT_DOOR_VERTICAL,
      sequenceNumber: nextSequence,
      prevStateDigest: loaded.stateDigest,
      emaNetSelectionRatio,
      emaRealizedNetRegret,
      confidenceCalibrationBias,
      totalVerifiedOutcomes: (prevPayload?.totalVerifiedOutcomes ?? 0) + totalVerifiedOutcomes,
      familyPriors: updatedFamilyPriors,
      lastInstanceId: validated.runtime.instanceId,
      lastVercelRegion: validated.runtime.vercelRegion,
      lastVercelDeploymentId: validated.runtime.vercelDeploymentId,
      lastVercelEnv: validated.runtime.vercelEnv,
      recordedAt: validated.recordedAt,
      chainHistory: priorHistory,
    };
    const finalStateDigest = canonicalSha256(finalizedPayload);
    const persistedPriorState: PersistedControlPriorRecord = {
      payload: finalizedPayload,
      stateDigest: finalStateDigest,
    };

    const persistStartMs = performance.now();
    const persisted = await store.persistControlState({
      tenantId: validated.tenantId,
      workspaceId: validated.workspaceId,
      expectedSequence,
      record: persistedPriorState,
      runtime: validated.runtime,
    });
    const statePersistOverheadMs = round3(Math.max(performance.now() - persistStartMs, 0.001));

    // Full non-undercounted net-costed benchmark: every host cost of this request.
    const totalComputeCostMs = round3(
      provisionalTotalComputeCostMs + statePersistOverheadMs
    );
    const grossSelectedOutcomesPerSec = outcomesPerComputeSecond(
      totalVerifiedOutcomes,
      executionWallMs
    );
    const netSelectedOutcomesPerTotalComputeSecond = outcomesPerComputeSecond(
      totalVerifiedOutcomes,
      totalComputeCostMs
    );
    const grossSelectionRatio = round6(
      grossSelectedOutcomesPerSec / Math.max(baselineOutcomesPerSec, 0.001)
    );
    const fullCostNetSelectionRatio = round6(
      netSelectedOutcomesPerTotalComputeSecond / Math.max(baselineOutcomesPerSec, 0.001)
    );
    const fullCostRealizedNetRegret = round6(Math.max(0, 1 - fullCostNetSelectionRatio));
    const benchmark: NetCostedSelectionBenchmark = {
      coreValueMetric: CORE_VALUE_METRIC,
      substrate: "CPU_LIVE",
      totalVerifiedOutcomes,
      baselineTotalWallMs,
      executionWallMs,
      workloadGenerationWallMs,
      alternateExecutionWallMs,
      oracleVerificationWallMs,
      predictorSelectionOverheadMs,
      coordinationOverheadMs,
      stateReloadOverheadMs,
      statePersistOverheadMs,
      totalComputeCostMs,
      baselineOutcomesPerSec,
      grossSelectedOutcomesPerSec,
      netSelectedOutcomesPerTotalComputeSecond,
      grossSelectionRatio,
      netSelectionRatio: fullCostNetSelectionRatio,
      realizedNetRegret: fullCostRealizedNetRegret,
      allBitExactParity,
      familyMeasurements,
    };

    const coldStartHandoff: ColdStartHandoffRecord = {
      instanceId: validated.runtime.instanceId,
      vercelRegion: validated.runtime.vercelRegion,
      vercelDeploymentId: validated.runtime.vercelDeploymentId,
      vercelEnv: validated.runtime.vercelEnv,
      previousInstanceId: loaded.previousInstanceId,
      previousVercelRegion: loaded.previousVercelRegion,
      crossInstanceVerified:
        loaded.previousInstanceId !== null &&
        loaded.previousInstanceId !== validated.runtime.instanceId,
      persistedPriorSequence: loaded.sequenceNumber,
      updatedSequence: persisted.sequenceNumber,
      loadedPriorDigest: loaded.stateDigest,
      updatedPriorDigest: persisted.stateDigest,
      survivedColdStart: loaded.sequenceNumber > 0,
      storageMode: persisted.storageMode,
      storageTableName: persisted.storageTableName,
      schemaBootstrap: persisted.schemaBootstrap,
    };

    // 6. Optional SIMULATION_ONLY Virtual Silicon annex strictly for PROOF_EVIDENCE / ACCEPTANCE_REVIEW
    let virtualSiliconAnnex: DurableVirtualSiliconAnnex;
    if (validated.includeVirtualSiliconAnnex) {
      const report = this.virtualChipWorkbench.evaluatePortfolio(validated.tenantId);
      const annex = this.virtualChipWorkbench.toProofAcceptanceAnnex(report, {
        cpuLiveProofSha256: finalStateDigest,
        cpuLiveProofSubstrate: "CPU_LIVE",
      });
      virtualSiliconAnnex = {
        included: true,
        status: "SIMULATION_ONLY",
        substrateStatus: "SIMULATION_ONLY",
        evidenceOnly: true,
        hierarchyOrder: ["CELL", "CLUSTER", "GLOBAL"],
        allowedStages: ["PROOF_EVIDENCE", "ACCEPTANCE_REVIEW"],
        annex,
        note:
          "Multiscale Virtual Silicon hierarchy (CELL -> CLUSTER -> GLOBAL) attached strictly as SIMULATION_ONLY hardware-trajectory evidence in PROOF_EVIDENCE / ACCEPTANCE_REVIEW only; never gates CPU_LIVE execution.",
      };
    } else {
      virtualSiliconAnnex = {
        included: false,
        status: "SIMULATION_ONLY",
        substrateStatus: "SIMULATION_ONLY",
        evidenceOnly: true,
        hierarchyOrder: ["CELL", "CLUSTER", "GLOBAL"],
        allowedStages: ["PROOF_EVIDENCE", "ACCEPTANCE_REVIEW"],
        annex: null,
        note:
          "Multiscale Virtual Silicon annex omitted on this request; when enabled it models CELL -> CLUSTER -> GLOBAL strictly as SIMULATION_ONLY evidence in PROOF_EVIDENCE / ACCEPTANCE_REVIEW only.",
      };
    }

    const certPayload: ServerlessDurableControlPayload = {
      schema: SERVERLESS_DURABLE_CONTROL_CERT_SCHEMA,
      contract: SERVERLESS_DURABLE_CONTROL_CONTRACT,
      tenantId: validated.tenantId,
      workspaceId: validated.workspaceId,
      verticalId: FRONT_DOOR_VERTICAL,
      workspaceARole: "PREDICTIVE_CONTROL_ENGINE",
      chosenExecutionMode,
      forecastConfidence,
      minConfidenceThreshold: validated.minConfidenceThreshold,
      fallbackTriggered: chosenExecutionMode === "BASELINE_SAFE_FALLBACK",
      fallbackReasons,
      priorsAppliedFromColdStart,
      regimeVector,
      benchmark,
      coldStartHandoff,
      persistedPriorState,
      virtualSiliconAnnex,
      honestBoundaries: HONEST_BOUNDARIES,
      recordedAt: validated.recordedAt,
    };

    const certificateSha256 = canonicalSha256(certPayload);
    const signatureHmacSha256 = hmacSha256Hex(validated.signingSecret, certificateSha256);
    const certificate = deepFreeze<ServerlessDurableControlCertificate>({
      payload: certPayload,
      certificateSha256,
      signatureHmacSha256,
    });

    return {
      certificate,
      markdown: this.renderMarkdown(certificate),
    };
  }

  verifyCertificate(
    certificate: ServerlessDurableControlCertificate,
    signingSecret: string
  ): CertificateVerificationResult {
    const reasons: string[] = [];
    const recomputedCertDigest = canonicalSha256(certificate.payload);
    const digestMatches = timingSafeHexEqual(recomputedCertDigest, certificate.certificateSha256);
    if (!digestMatches) {
      reasons.push("Certificate SHA-256 digest mismatch (tamper detected).");
    }
    const expectedSig = hmacSha256Hex(signingSecret, certificate.certificateSha256);
    const signatureMatches = timingSafeHexEqual(expectedSig, certificate.signatureHmacSha256);
    if (!signatureMatches) {
      reasons.push("Certificate HMAC-SHA256 signature mismatch.");
    }
    const recomputedPriorDigest = canonicalSha256(certificate.payload.persistedPriorState.payload);
    const priorStateDigestMatches = timingSafeHexEqual(
      recomputedPriorDigest,
      certificate.payload.persistedPriorState.stateDigest
    );
    if (!priorStateDigestMatches) {
      reasons.push("Persisted prior state SHA-256 digest mismatch.");
    }
    return {
      valid: digestMatches && signatureMatches && priorStateDigestMatches,
      digestMatches,
      signatureMatches,
      priorStateDigestMatches,
      reasons,
    };
  }

  renderMarkdown(certificate: ServerlessDurableControlCertificate): string {
    const p = certificate.payload;
    const h = p.coldStartHandoff;
    const b = p.benchmark;
    const lines = [
      "# M204 Serverless-Durable Predictive Control Certificate",
      "",
      "- **Contract:** " + p.contract,
      "- **Tenant / Workspace:** " + p.tenantId + " / " + p.workspaceId,
      "- **Vertical:** " + p.verticalId + " (" + p.workspaceARole + ")",
      "- **Instance / Region:** " + h.instanceId + " (" + h.vercelRegion + ", env: " + h.vercelEnv + ")",
      "- **Previous Instance / Region:** " +
        (h.previousInstanceId ?? "NONE (GENESIS)") +
        " (" +
        (h.previousVercelRegion ?? "NONE") +
        ")",
      "- **Cross-Instance Verified:** " + String(h.crossInstanceVerified),
      "- **Sequence Progression:** " + String(h.persistedPriorSequence) + " -> " + String(h.updatedSequence),
      "- **Storage:** " + h.storageMode + " (" + h.storageTableName + ", autoApplied=" + String(h.schemaBootstrap.autoApplied) + ")",
      "- **Chosen Mode:** " + p.chosenExecutionMode + " (confidence=" + String(p.forecastConfidence) + ")",
      "- **Net-Costed CPU_LIVE Telemetry (" + b.coreValueMetric + "):**",
      "  - Baseline: " + String(b.baselineOutcomesPerSec) + " out/s (" + String(b.baselineTotalWallMs) + " ms)",
      "  - Gross Selected: " + String(b.grossSelectedOutcomesPerSec) + " out/s (" + String(b.grossSelectionRatio) + "x, exec=" + String(b.executionWallMs) + " ms)",
      "  - Net-Costed Selected: " +
        String(b.netSelectedOutcomesPerTotalComputeSecond) +
        " out/s (" +
        String(b.netSelectionRatio) +
        "x, totalCost=" +
        String(b.totalComputeCostMs) +
        " ms = exec " +
        String(b.executionWallMs) +
        " + sel " +
        String(b.predictorSelectionOverheadMs) +
        " + coord " +
        String(b.coordinationOverheadMs) +
        " + gen " +
        String(b.workloadGenerationWallMs) +
        " + alternate " +
        String(b.alternateExecutionWallMs) +
        " + oracle " +
        String(b.oracleVerificationWallMs) +
        " + reload " +
        String(b.stateReloadOverheadMs) +
        " + persist " +
        String(b.statePersistOverheadMs) +
        ")",
      "- **Bit-Exact Parity:** " + String(b.allBitExactParity),
      "- **Virtual Silicon Annex:** included=" +
        String(p.virtualSiliconAnnex.included) +
        ", hierarchy=" +
        p.virtualSiliconAnnex.hierarchyOrder.join(" -> ") +
        ", status=" +
        p.virtualSiliconAnnex.substrateStatus,
      "- **Certificate SHA-256:** " + certificate.certificateSha256,
      "- **Boundaries:** " + p.honestBoundaries.summaryStrip,
    ];
    return lines.join("\n");
  }
}
