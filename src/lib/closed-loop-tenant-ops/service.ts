/**
 * M199 - ClosedLoopTenantOpsService (aethel.closed-loop-tenant-ops/1).
 *
 * Verifies a signed M198 CustomerPilotAcceptanceCertificate fail-closed,
 * executes bounded recurring live CPU_LIVE verification cycles via M180 + M172
 * oracle parity, seals each cycle into a hash-chained operating ledger,
 * evaluates throughput drift and parity fail-closed, computes recursive
 * Workspace A discovery priors from real observed CPU_LIVE efficiency, attaches
 * an optional SIMULATION_ONLY Virtual Silicon annex strictly in Proof/Acceptance
 * context, and signs a tamper-evident SHA-256 + HMAC-SHA256 operating receipt.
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
import { CustomerPilotAcceptanceService } from "../customer-pilot-acceptance/service";
import type { StrategyExecutionTelemetry } from "../customer-pilot-acceptance/contract";
import { MultiscaleVirtualChipWorkbench } from "../multiscale-virtual-chip/evaluator";
import {
  ACQUISITION_GATE_NOTE,
  CLOSED_LOOP_TENANT_OPS_CONTRACT,
  CLOSED_LOOP_TENANT_OPS_RECEIPT_SCHEMA,
  CORE_VALUE_METRIC,
  DEFAULT_MIN_OPTIMIZED_VS_BASELINE_RATIO,
  DEFAULT_OPS_CYCLES,
  DEFAULT_REPEATS_PER_CYCLE,
  FRONT_DOOR_VERTICAL,
  HONEST_BOUNDARIES,
  MAX_OPS_CYCLES,
  MAX_REPEATS_PER_CYCLE,
  MIN_OPS_CYCLES,
  MIN_REPEATS_PER_CYCLE,
  PILOT_ACQUISITION_GATE,
  PILOT_VALID_FAMILIES,
  PILOT_WORKLOAD_CATALOG,
  TENANT_OPS_HONEST_SCOPE_LIMITS,
  VIRTUAL_SILICON_ALLOWED_STAGES,
  computeCycleDigest,
  computeLedgerGenesisDigest,
  deepFreeze,
  digestOf,
  hmacSha256Hex,
  outcomesPerComputeSecond,
  round3,
  round6,
  timingSafeHexEqual,
  type ClosedLoopTenantOpsReceipt,
  type ClosedLoopTenantOpsReceiptPayload,
  type CumulativeOpsTelemetry,
  type CustomerPilotAcceptanceCertificate,
  type FamilyExecutionComparison,
  type PilotFamilyCatalogEntry,
  type ReceiptVerificationResult,
  type TenantOpsCycleRecord,
  type TenantOpsEnrollmentInput,
  type TenantOpsHealthStatus,
  type TenantOpsVirtualSiliconAnnex,
  type ValidatedTenantOpsEnrollment,
  type WorkspaceAFamilyPrior,
  type WorkspaceAPriorFeedbackSummary,
} from "./contract";

export type TenantOpsErrorCode =
  | "INVALID_REQUEST"
  | "INVALID_ACCEPTANCE_CERTIFICATE"
  | "UNACCEPTED_PILOT_CERTIFICATE"
  | "VERTICAL_SEPARATION_VIOLATION"
  | "UNSUPPORTED_FAMILY"
  | "SIGNING_NOT_CONFIGURED"
  | "TENANT_OPS_EXECUTION_ERROR";

export class ClosedLoopTenantOpsError extends Error {
  readonly code: TenantOpsErrorCode;
  readonly httpStatus: number;
  readonly detail: Record<string, unknown>;

  constructor(
    code: TenantOpsErrorCode,
    message: string,
    httpStatus = 400,
    detail: Record<string, unknown> = {}
  ) {
    super(message);
    this.name = "ClosedLoopTenantOpsError";
    this.code = code;
    this.httpStatus = httpStatus;
    this.detail = detail;
  }
}

export interface RunTenantOpsLoopResult {
  readonly receipt: ClosedLoopTenantOpsReceipt;
  readonly markdown: string;
}

const DEFAULT_SEED_BASE = 19901;
const BT = String.fromCharCode(96);

function codeSpan(text: string): string {
  return BT + text + BT;
}

function catalogEntryFor(familyId: CpuFamilyId): PilotFamilyCatalogEntry {
  const found = PILOT_WORKLOAD_CATALOG.find((e) => e.familyId === familyId);
  if (!found) {
    throw new ClosedLoopTenantOpsError(
      "UNSUPPORTED_FAMILY",
      "Workload family is not in the verified CPU_LIVE catalog: " + familyId,
      400,
      { familyId }
    );
  }
  return found;
}

function isCpuFamilyId(value: unknown): value is CpuFamilyId {
  return typeof value === "string" && (PILOT_VALID_FAMILIES as readonly string[]).includes(value);
}

function buildStrategyTelemetry(
  strategyId: string,
  repeats: number,
  medianCpuMs: number,
  totalCpuMs: number,
  totalWallMs: number,
  verifierCpuMs: number,
  outputSha256: string,
  expectedOracleSha256: string,
  bitExact: boolean,
  digestMatch: boolean,
  verified: boolean
): StrategyExecutionTelemetry {
  const totalComputeCostCpuMs = round3(Math.max(0.001, totalCpuMs + verifierCpuMs));
  const verifiedOutcomes = verified ? repeats : 0;
  return {
    strategyId,
    repeats,
    medianCpuMs: round3(medianCpuMs),
    totalCpuMs: round3(totalCpuMs),
    totalWallMs: round3(totalWallMs),
    verifierCpuMs: round3(verifierCpuMs),
    totalComputeCostCpuMs,
    outputSha256,
    expectedOracleSha256,
    bitExact,
    digestMatch,
    verified,
    verifiedOutcomes,
    outcomesPerSec: outcomesPerComputeSecond(verifiedOutcomes, totalComputeCostCpuMs),
  };
}

export function renderTenantOpsMarkdown(receipt: ClosedLoopTenantOpsReceipt): string {
  const lines: string[] = [
    "# Shiyan DAP - Closed-Loop Post-Acceptance Tenant Operations Receipt (" +
      codeSpan(receipt.schemaVersion) +
      ")",
    "",
    "- **Loop Run ID:** " + codeSpan(receipt.loopRunId),
    "- **Stage:** " + codeSpan(receipt.stage),
    "- **Tenant / Organization:** " +
      codeSpan(receipt.enrollment.tenantId) +
      " / " +
      codeSpan(receipt.enrollment.organizationHandle),
    "- **Vertical:** " + codeSpan(receipt.enrollment.vertical),
    "- **Source M198 Pilot ID:** " + codeSpan(receipt.enrollment.acceptancePilotId),
    "- **Source M198 Certificate SHA-256:** " + codeSpan(receipt.enrollment.acceptanceCertificateSha256),
    "- **Overall Loop Health:** " + codeSpan(receipt.cumulative.overallHealth),
    "- **Cycles Executed:** " +
      codeSpan(String(receipt.cumulative.cyclesExecuted) + "/" + String(receipt.cumulative.cyclesRequested)),
    "- **Receipt SHA-256:** " + codeSpan(receipt.receiptSha256),
    "",
    "## Cumulative Value Verification (" + codeSpan(receipt.cumulative.metricName) + ")",
    "",
    "- **Substrate:** " + codeSpan(receipt.cumulative.substrate),
    "- **Cumulative Baseline:** " +
      codeSpan(
        String(receipt.cumulative.totalBaselineVerifiedOutcomes) +
          " verified outcomes / " +
          String(receipt.cumulative.totalBaselineComputeCostCpuMs) +
          " cpu-ms = " +
          String(receipt.cumulative.cumulativeBaselineOutcomesPerSec) +
          " outcomes/s"
      ),
    "- **Cumulative Optimized:** " +
      codeSpan(
        String(receipt.cumulative.totalOptimizedVerifiedOutcomes) +
          " verified outcomes / " +
          String(receipt.cumulative.totalOptimizedComputeCostCpuMs) +
          " cpu-ms = " +
          String(receipt.cumulative.cumulativeOptimizedOutcomesPerSec) +
          " outcomes/s"
      ),
    "- **Cumulative Efficiency Ratio:** " +
      codeSpan(
        String(receipt.cumulative.cumulativeEfficiencyRatio) +
          "x (min threshold " +
          String(receipt.cumulative.minOptimizedVsBaselineRatioThreshold) +
          "x)"
      ),
    "- **Bit-Exact Parity Across All Cycles:** " + codeSpan(String(receipt.cumulative.allCyclesVerifiedBitExact)),
    "- **Hash-Chained Ledger Head:** " + codeSpan(receipt.cumulative.ledgerHeadDigest),
    "",
    "## Recurring CPU_LIVE Cycle Ledger",
    "",
    "| Cycle | Seed | Baseline outcomes/s | Optimized outcomes/s | Ratio | Bit-Exact | Status | Cycle Digest |",
    "| ---: | ---: | ---: | ---: | ---: | --- | --- | --- |",
  ];

  for (const c of receipt.cycles) {
    lines.push(
      "| " +
        String(c.cycleIndex) +
        " | " +
        String(c.cycleSeed) +
        " | " +
        String(c.baselineOutcomesPerSec) +
        " | " +
        String(c.optimizedOutcomesPerSec) +
        " | " +
        String(c.measuredEfficiencyRatio) +
        "x | " +
        codeSpan(String(c.allFamiliesVerifiedBitExact && c.allFamiliesOutputParity)) +
        " | " +
        codeSpan(c.driftStatus) +
        " | " +
        codeSpan(c.cycleDigest.slice(0, 16) + "...") +
        " |"
    );
  }

  lines.push(
    "",
    "## Recursive Workspace A Prior Feedback (" + codeSpan(receipt.workspaceAPriorFeedback.targetStage) + ")",
    "",
    "- **Outbound Executed:** " +
      codeSpan(String(receipt.workspaceAPriorFeedback.outboundExecuted)) +
      " (externalCommsSent: " +
      String(receipt.workspaceAPriorFeedback.externalCommsSent) +
      ", billingWrites: " +
      String(receipt.workspaceAPriorFeedback.billingWrites) +
      ")",
    "- **Feedback Digest:** " + codeSpan(receipt.workspaceAPriorFeedback.feedbackDigest),
    "",
    "| Rank | Family | Recommended Strategy | Baseline outcomes/s | Optimized outcomes/s | Observed Ratio | Bit-Exact Rate |",
    "| ---: | --- | --- | ---: | ---: | ---: | ---: |"
  );

  for (const prior of receipt.workspaceAPriorFeedback.rankedFamilies) {
    lines.push(
      "| " +
        String(prior.priorityRank) +
        " | " +
        codeSpan(prior.familyId) +
        " | " +
        codeSpan(prior.recommendedStrategyId) +
        " | " +
        String(prior.baselineOutcomesPerSec) +
        " | " +
        String(prior.optimizedOutcomesPerSec) +
        " | " +
        String(prior.observedEfficiencyRatio) +
        "x | " +
        String(prior.bitExactRate) +
        " |"
    );
  }

  lines.push(
    "",
    "## Virtual Silicon Annex (" + codeSpan("SIMULATION_ONLY") + ", " + codeSpan("evidenceOnly: true") + ")",
    "",
    "- **Included:** " + codeSpan(String(receipt.virtualSiliconAnnex.included)),
    "- **Allowed Stages:** " + codeSpan(receipt.virtualSiliconAnnex.attachedOnlyIn.join(", ")),
    "- **Gates CPU_LIVE Cycle Health or Drift:** " + codeSpan("false"),
    "- **Annex SHA-256:** " +
      codeSpan(receipt.virtualSiliconAnnex.annex ? receipt.virtualSiliconAnnex.annex.annexSha256 : "NONE_CPU_ONLY_MODE"),
    "",
    "## Honest Boundaries",
    "",
    receipt.honestBoundaries.boundaryStrip,
    ""
  );

  return lines.join("\n");
}

export class ClosedLoopTenantOpsService {
  private readonly acceptanceService = new CustomerPilotAcceptanceService();
  private readonly virtualChipWorkbench = new MultiscaleVirtualChipWorkbench();

  validateEnrollment(input: TenantOpsEnrollmentInput): ValidatedTenantOpsEnrollment {
    const signingSecret = typeof input.signingSecret === "string" ? input.signingSecret.trim() : "";
    if (signingSecret.length < 16) {
      throw new ClosedLoopTenantOpsError(
        "SIGNING_NOT_CONFIGURED",
        "A signing secret (>= 16 chars) is required to verify M198 certificates and seal M199 operating receipts.",
        503
      );
    }

    if (input.vertical !== undefined && input.vertical !== FRONT_DOOR_VERTICAL) {
      throw new ClosedLoopTenantOpsError(
        "VERTICAL_SEPARATION_VIOLATION",
        "Only COMPUTE_SILICON is admitted on the front-door closed-loop tenant operations contract; other verticals remain strictly separate.",
        400,
        {
          receivedVertical: typeof input.vertical === "string" ? input.vertical : null,
          requiredVertical: FRONT_DOOR_VERTICAL,
        }
      );
    }

    const cert = input.acceptanceCertificate as unknown;
    const certCheck = this.acceptanceService.verifyCertificate(cert, signingSecret);
    if (!certCheck.valid) {
      throw new ClosedLoopTenantOpsError(
        "INVALID_ACCEPTANCE_CERTIFICATE",
        "Input M198 acceptance certificate failed fail-closed verification: " + certCheck.code + " (" + certCheck.detail + ")",
        400,
        { verificationCode: certCheck.code }
      );
    }

    const verifiedCert = cert as CustomerPilotAcceptanceCertificate;
    if (verifiedCert.intake.vertical !== FRONT_DOOR_VERTICAL) {
      throw new ClosedLoopTenantOpsError(
        "VERTICAL_SEPARATION_VIOLATION",
        "M198 acceptance certificate vertical is not COMPUTE_SILICON.",
        400,
        { receivedVertical: verifiedCert.intake.vertical, requiredVertical: FRONT_DOOR_VERTICAL }
      );
    }

    if (!verifiedCert.acceptance.acceptancePassed) {
      throw new ClosedLoopTenantOpsError(
        "UNACCEPTED_PILOT_CERTIFICATE",
        "Cannot enroll an unaccepted M198 pilot certificate into post-acceptance closed-loop tenant operations.",
        400,
        { pilotId: verifiedCert.pilotId, acceptancePassed: false }
      );
    }

    if (input.requireBitExactParity === false) {
      throw new ClosedLoopTenantOpsError(
        "INVALID_REQUEST",
        "requireBitExactParity cannot be disabled; bit-exact M172 reference oracle parity is mandatory.",
        400
      );
    }

    const cycles = input.cycles === undefined ? DEFAULT_OPS_CYCLES : input.cycles;
    if (!Number.isInteger(cycles) || cycles < MIN_OPS_CYCLES || cycles > MAX_OPS_CYCLES) {
      throw new ClosedLoopTenantOpsError(
        "INVALID_REQUEST",
        "cycles must be an integer between " + String(MIN_OPS_CYCLES) + " and " + String(MAX_OPS_CYCLES) + ".",
        400,
        { cycles }
      );
    }

    const repeatsPerCycle =
      input.repeatsPerCycle === undefined ? DEFAULT_REPEATS_PER_CYCLE : input.repeatsPerCycle;
    if (
      !Number.isInteger(repeatsPerCycle) ||
      repeatsPerCycle < MIN_REPEATS_PER_CYCLE ||
      repeatsPerCycle > MAX_REPEATS_PER_CYCLE
    ) {
      throw new ClosedLoopTenantOpsError(
        "INVALID_REQUEST",
        "repeatsPerCycle must be an integer between " +
          String(MIN_REPEATS_PER_CYCLE) +
          " and " +
          String(MAX_REPEATS_PER_CYCLE) +
          ".",
        400,
        { repeatsPerCycle }
      );
    }

    const seedBase = input.seedBase === undefined ? DEFAULT_SEED_BASE : input.seedBase;
    if (!Number.isInteger(seedBase) || seedBase < 1 || seedBase > 2_147_483_647) {
      throw new ClosedLoopTenantOpsError(
        "INVALID_REQUEST",
        "seedBase must be an integer between 1 and 2147483647.",
        400,
        { seedBase }
      );
    }

    const minOptimizedVsBaselineRatio =
      input.minOptimizedVsBaselineRatio === undefined
        ? DEFAULT_MIN_OPTIMIZED_VS_BASELINE_RATIO
        : input.minOptimizedVsBaselineRatio;
    if (
      typeof minOptimizedVsBaselineRatio !== "number" ||
      !Number.isFinite(minOptimizedVsBaselineRatio) ||
      minOptimizedVsBaselineRatio <= 0 ||
      minOptimizedVsBaselineRatio > 1000
    ) {
      throw new ClosedLoopTenantOpsError(
        "INVALID_REQUEST",
        "minOptimizedVsBaselineRatio must be a finite number in (0, 1000].",
        400,
        { minOptimizedVsBaselineRatio }
      );
    }

    let workloadFamilies: CpuFamilyId[];
    if (input.workloadFamilies === undefined) {
      workloadFamilies = [...verifiedCert.intake.workloadFamilies];
    } else {
      if (!Array.isArray(input.workloadFamilies) || input.workloadFamilies.length === 0) {
        throw new ClosedLoopTenantOpsError(
          "INVALID_REQUEST",
          "workloadFamilies must be a non-empty array of verified CPU_LIVE families.",
          400
        );
      }
      const seen = new Set<CpuFamilyId>();
      workloadFamilies = [];
      for (const raw of input.workloadFamilies) {
        if (!isCpuFamilyId(raw)) {
          throw new ClosedLoopTenantOpsError(
            "UNSUPPORTED_FAMILY",
            "Unsupported workload family; only verified CPU_LIVE families are permitted.",
            400,
            { family: raw, allowed: PILOT_VALID_FAMILIES }
          );
        }
        if (!seen.has(raw)) {
          seen.add(raw);
          workloadFamilies.push(raw);
        }
      }
    }

    const includeVirtualSiliconAnnex =
      input.includeVirtualSiliconAnnex === undefined ? false : input.includeVirtualSiliconAnnex;
    if (typeof includeVirtualSiliconAnnex !== "boolean") {
      throw new ClosedLoopTenantOpsError(
        "INVALID_REQUEST",
        "includeVirtualSiliconAnnex must be a boolean.",
        400
      );
    }

    return deepFreeze({
      tenantId: verifiedCert.intake.tenantId,
      organizationHandle: verifiedCert.intake.organizationHandle,
      vertical: FRONT_DOOR_VERTICAL,
      acceptancePilotId: verifiedCert.pilotId,
      acceptanceCertificateSha256: verifiedCert.certificateSha256,
      acceptanceProofBundleSha256: verifiedCert.acceptance.proofBundleSha256,
      cycles,
      repeatsPerCycle,
      seedBase,
      workloadFamilies,
      minOptimizedVsBaselineRatio: round6(minOptimizedVsBaselineRatio),
      requireBitExactParity: true,
      includeVirtualSiliconAnnex,
    });
  }

  private executeSingleCycle(
    enrollment: ValidatedTenantOpsEnrollment,
    cycleIndex: number,
    prevCycleDigest: string
  ): TenantOpsCycleRecord {
    const cycleSeed = enrollment.seedBase + (cycleIndex - 1) * 1009;
    const executedAt = new Date().toISOString();
    const familyComparisons: FamilyExecutionComparison[] = [];

    for (let i = 0; i < enrollment.workloadFamilies.length; i += 1) {
      const familyId = enrollment.workloadFamilies[i];
      const entry = catalogEntryFor(familyId);
      const familySeed = cycleSeed + i * 97;
      const workload = makeWorkload(familyId, entry.defaultSize, familySeed, "m199-ops");

      const baseId = baselineStrategyId(familyId);
      const baseExec = executeMeasured(workload, baseId, enrollment.repeatsPerCycle);
      const baseVer = verifyIndependently(workload, baseExec.output);
      const baselineTelemetry = buildStrategyTelemetry(
        baseId,
        enrollment.repeatsPerCycle,
        baseExec.medianCpuMs,
        baseExec.totalCpuMs,
        baseExec.totalWallMs,
        baseVer.verifierCpuMs,
        baseExec.outputSha256,
        baseVer.expectedSha256,
        baseVer.bitExact,
        baseVer.digestMatch,
        baseVer.verified
      );

      const candidates = candidateStrategyIds(familyId);
      let bestTelemetry: StrategyExecutionTelemetry = baselineTelemetry;

      for (const candidateId of candidates) {
        if (candidateId === baseId) continue;
        const exec = executeMeasured(workload, candidateId, enrollment.repeatsPerCycle);
        const ver = verifyIndependently(workload, exec.output);
        const tel = buildStrategyTelemetry(
          candidateId,
          enrollment.repeatsPerCycle,
          exec.medianCpuMs,
          exec.totalCpuMs,
          exec.totalWallMs,
          ver.verifierCpuMs,
          exec.outputSha256,
          ver.expectedSha256,
          ver.bitExact,
          ver.digestMatch,
          ver.verified
        );
        if (tel.verified && (!bestTelemetry.verified || tel.medianCpuMs < bestTelemetry.medianCpuMs)) {
          bestTelemetry = tel;
        }
      }

      const outputDigestEqual = baselineTelemetry.outputSha256 === bestTelemetry.outputSha256;
      const bothVerifiedBitExact = baselineTelemetry.verified && bestTelemetry.verified;
      const verifiedOutcomeRate = round6(bestTelemetry.verifiedOutcomes / enrollment.repeatsPerCycle);
      const measuredEfficiencyRatio =
        baselineTelemetry.outcomesPerSec > 0
          ? round6(bestTelemetry.outcomesPerSec / baselineTelemetry.outcomesPerSec)
          : 0;
      const measuredCpuMsRatio =
        bestTelemetry.totalComputeCostCpuMs > 0
          ? round6(baselineTelemetry.totalComputeCostCpuMs / bestTelemetry.totalComputeCostCpuMs)
          : 0;

      familyComparisons.push({
        familyId,
        substrate: "CPU_LIVE",
        size: entry.defaultSize,
        seed: familySeed,
        inputSha256: workload.inputSha256,
        candidatesEvaluated: candidates.length,
        baseline: baselineTelemetry,
        optimized: bestTelemetry,
        parity: {
          outputDigestEqual,
          bothVerifiedBitExact,
          verifiedOutcomeRate,
        },
        measuredEfficiencyRatio,
        measuredCpuMsRatio,
      });
    }

    const totalBaselineVerifiedOutcomes = familyComparisons.reduce(
      (s, r) => s + r.baseline.verifiedOutcomes,
      0
    );
    const totalBaselineComputeCostCpuMs = round3(
      familyComparisons.reduce((s, r) => s + r.baseline.totalComputeCostCpuMs, 0)
    );
    const baselineOutcomesPerSec = outcomesPerComputeSecond(
      totalBaselineVerifiedOutcomes,
      totalBaselineComputeCostCpuMs
    );

    const totalOptimizedVerifiedOutcomes = familyComparisons.reduce(
      (s, r) => s + r.optimized.verifiedOutcomes,
      0
    );
    const totalOptimizedComputeCostCpuMs = round3(
      familyComparisons.reduce((s, r) => s + r.optimized.totalComputeCostCpuMs, 0)
    );
    const optimizedOutcomesPerSec = outcomesPerComputeSecond(
      totalOptimizedVerifiedOutcomes,
      totalOptimizedComputeCostCpuMs
    );

    const measuredEfficiencyRatio =
      baselineOutcomesPerSec > 0 ? round6(optimizedOutcomesPerSec / baselineOutcomesPerSec) : 0;

    const allFamiliesVerifiedBitExact = familyComparisons.every((r) => r.parity.bothVerifiedBitExact);
    const allFamiliesOutputParity = familyComparisons.every((r) => r.parity.outputDigestEqual);

    let driftStatus: TenantOpsHealthStatus;
    let driftReason: string;
    if (!allFamiliesVerifiedBitExact || !allFamiliesOutputParity) {
      driftStatus = "PARITY_BREACH_HALT";
      driftReason = "Bit-exact M172 reference oracle parity failed; cycle halted fail-closed.";
    } else if (measuredEfficiencyRatio < enrollment.minOptimizedVsBaselineRatio) {
      driftStatus = "SLA_DRIFT_ALERT";
      driftReason =
        "Measured CPU_LIVE efficiency ratio (" +
        String(measuredEfficiencyRatio) +
        "x) fell below configured drift floor (" +
        String(enrollment.minOptimizedVsBaselineRatio) +
        "x).";
    } else {
      driftStatus = "HEALTHY";
      driftReason =
        "All families verified bit-exact and met configured CPU_LIVE efficiency floor (" +
        String(measuredEfficiencyRatio) +
        "x >= " +
        String(enrollment.minOptimizedVsBaselineRatio) +
        "x).";
    }

    const cycleDigest = computeCycleDigest({
      prevCycleDigest,
      cycleIndex,
      cycleSeed,
      familyComparisons,
      measuredEfficiencyRatio,
      driftStatus,
    });

    return {
      cycleIndex,
      cycleSeed,
      substrate: "CPU_LIVE",
      executedAt,
      familyComparisons,
      allFamiliesVerifiedBitExact,
      allFamiliesOutputParity,
      totalBaselineVerifiedOutcomes,
      totalBaselineComputeCostCpuMs,
      baselineOutcomesPerSec,
      totalOptimizedVerifiedOutcomes,
      totalOptimizedComputeCostCpuMs,
      optimizedOutcomesPerSec,
      measuredEfficiencyRatio,
      driftStatus,
      driftReason,
      prevCycleDigest,
      cycleDigest,
    };
  }

  private buildWorkspaceAPriorFeedback(
    enrollment: ValidatedTenantOpsEnrollment,
    cycles: readonly TenantOpsCycleRecord[]
  ): WorkspaceAPriorFeedbackSummary {
    const accum = new Map<
      CpuFamilyId,
      {
        cyclesObserved: number;
        baseOutcomes: number;
        baseCpuMs: number;
        optOutcomes: number;
        optCpuMs: number;
        bitExactCount: number;
        strategyWins: Map<string, number>;
      }
    >();

    for (const familyId of enrollment.workloadFamilies) {
      accum.set(familyId, {
        cyclesObserved: 0,
        baseOutcomes: 0,
        baseCpuMs: 0,
        optOutcomes: 0,
        optCpuMs: 0,
        bitExactCount: 0,
        strategyWins: new Map<string, number>(),
      });
    }

    for (const cycle of cycles) {
      for (const comp of cycle.familyComparisons) {
        const entry = accum.get(comp.familyId);
        if (!entry) continue;
        entry.cyclesObserved += 1;
        entry.baseOutcomes += comp.baseline.verifiedOutcomes;
        entry.baseCpuMs += comp.baseline.totalComputeCostCpuMs;
        entry.optOutcomes += comp.optimized.verifiedOutcomes;
        entry.optCpuMs += comp.optimized.totalComputeCostCpuMs;
        if (comp.parity.bothVerifiedBitExact && comp.parity.outputDigestEqual) {
          entry.bitExactCount += 1;
        }
        const prevWins = entry.strategyWins.get(comp.optimized.strategyId) ?? 0;
        entry.strategyWins.set(comp.optimized.strategyId, prevWins + 1);
      }
    }

    const unranked: Omit<WorkspaceAFamilyPrior, "priorityRank">[] = [];
    for (const [familyId, stats] of accum.entries()) {
      const baseCpuMs = round3(stats.baseCpuMs);
      const optCpuMs = round3(stats.optCpuMs);
      const baselineOutcomesPerSec = outcomesPerComputeSecond(stats.baseOutcomes, baseCpuMs);
      const optimizedOutcomesPerSec = outcomesPerComputeSecond(stats.optOutcomes, optCpuMs);
      const observedEfficiencyRatio =
        baselineOutcomesPerSec > 0 ? round6(optimizedOutcomesPerSec / baselineOutcomesPerSec) : 0;
      const bitExactRate = stats.cyclesObserved > 0 ? round6(stats.bitExactCount / stats.cyclesObserved) : 0;

      let recommendedStrategyId = baselineStrategyId(familyId);
      let topWins = -1;
      for (const [stratId, wins] of stats.strategyWins.entries()) {
        if (wins > topWins || (wins === topWins && stratId < recommendedStrategyId)) {
          topWins = wins;
          recommendedStrategyId = stratId;
        }
      }

      unranked.push({
        familyId,
        substrate: "CPU_LIVE",
        recommendedStrategyId,
        cyclesObserved: stats.cyclesObserved,
        totalBaselineVerifiedOutcomes: stats.baseOutcomes,
        totalBaselineComputeCostCpuMs: baseCpuMs,
        baselineOutcomesPerSec,
        totalOptimizedVerifiedOutcomes: stats.optOutcomes,
        totalOptimizedComputeCostCpuMs: optCpuMs,
        optimizedOutcomesPerSec,
        observedEfficiencyRatio,
        bitExactRate,
      });
    }

    unranked.sort((a, b) => {
      if (b.observedEfficiencyRatio !== a.observedEfficiencyRatio) {
        return b.observedEfficiencyRatio - a.observedEfficiencyRatio;
      }
      return a.familyId.localeCompare(b.familyId);
    });

    const rankedFamilies: WorkspaceAFamilyPrior[] = unranked.map((row, idx) => ({
      priorityRank: idx + 1,
      ...row,
    }));

    const feedbackDigest = digestOf({
      targetStage: "WORKSPACE_A_ACTIVE_LOOP",
      tenantId: enrollment.tenantId,
      rankedFamilies,
      outboundExecuted: false,
    });

    return {
      targetStage: "WORKSPACE_A_ACTIVE_LOOP",
      rankedFamilies,
      outboundExecuted: false,
      externalCommsSent: 0,
      invoicesIssued: 0,
      billingWrites: 0,
      stripeCalls: 0,
      feedbackDigest,
    };
  }

  async runTenantOpsLoop(input: TenantOpsEnrollmentInput): Promise<RunTenantOpsLoopResult> {
    const signingSecret = typeof input.signingSecret === "string" ? input.signingSecret.trim() : "";
    const enrollment = this.validateEnrollment(input);

    warmJit(enrollment.workloadFamilies);
    const ledgerGenesisDigest = computeLedgerGenesisDigest(enrollment.acceptanceCertificateSha256);
    const cycles: TenantOpsCycleRecord[] = [];
    let prevDigest = ledgerGenesisDigest;
    let haltedEarlyOnParityBreach = false;

    for (let cycleIndex = 1; cycleIndex <= enrollment.cycles; cycleIndex += 1) {
      const record = this.executeSingleCycle(enrollment, cycleIndex, prevDigest);
      cycles.push(record);
      prevDigest = record.cycleDigest;
      if (record.driftStatus === "PARITY_BREACH_HALT") {
        haltedEarlyOnParityBreach = cycleIndex < enrollment.cycles;
        break;
      }
    }

    const totalBaselineVerifiedOutcomes = cycles.reduce(
      (s, c) => s + c.totalBaselineVerifiedOutcomes,
      0
    );
    const totalBaselineComputeCostCpuMs = round3(
      cycles.reduce((s, c) => s + c.totalBaselineComputeCostCpuMs, 0)
    );
    const cumulativeBaselineOutcomesPerSec = outcomesPerComputeSecond(
      totalBaselineVerifiedOutcomes,
      totalBaselineComputeCostCpuMs
    );

    const totalOptimizedVerifiedOutcomes = cycles.reduce(
      (s, c) => s + c.totalOptimizedVerifiedOutcomes,
      0
    );
    const totalOptimizedComputeCostCpuMs = round3(
      cycles.reduce((s, c) => s + c.totalOptimizedComputeCostCpuMs, 0)
    );
    const cumulativeOptimizedOutcomesPerSec = outcomesPerComputeSecond(
      totalOptimizedVerifiedOutcomes,
      totalOptimizedComputeCostCpuMs
    );

    const cumulativeEfficiencyRatio =
      cumulativeBaselineOutcomesPerSec > 0
        ? round6(cumulativeOptimizedOutcomesPerSec / cumulativeBaselineOutcomesPerSec)
        : 0;

    const ratios = cycles.map((c) => c.measuredEfficiencyRatio);
    const minCycleEfficiencyRatio = ratios.length > 0 ? Math.min(...ratios) : 0;
    const maxCycleEfficiencyRatio = ratios.length > 0 ? Math.max(...ratios) : 0;

    const allCyclesVerifiedBitExact = cycles.every((c) => c.allFamiliesVerifiedBitExact);
    const allCyclesOutputParity = cycles.every((c) => c.allFamiliesOutputParity);

    let overallHealth: TenantOpsHealthStatus;
    if (cycles.some((c) => c.driftStatus === "PARITY_BREACH_HALT")) {
      overallHealth = "PARITY_BREACH_HALT";
    } else if (cycles.some((c) => c.driftStatus === "SLA_DRIFT_ALERT")) {
      overallHealth = "SLA_DRIFT_ALERT";
    } else {
      overallHealth = "HEALTHY";
    }

    const ledgerHeadDigest = prevDigest;
    const cumulative: CumulativeOpsTelemetry = {
      metricName: CORE_VALUE_METRIC,
      unit: "outcomes/s",
      substrate: "CPU_LIVE",
      cyclesRequested: enrollment.cycles,
      cyclesExecuted: cycles.length,
      haltedEarlyOnParityBreach,
      allCyclesVerifiedBitExact,
      allCyclesOutputParity,
      totalBaselineVerifiedOutcomes,
      totalBaselineComputeCostCpuMs,
      cumulativeBaselineOutcomesPerSec,
      totalOptimizedVerifiedOutcomes,
      totalOptimizedComputeCostCpuMs,
      cumulativeOptimizedOutcomesPerSec,
      cumulativeEfficiencyRatio,
      minCycleEfficiencyRatio,
      maxCycleEfficiencyRatio,
      minOptimizedVsBaselineRatioThreshold: enrollment.minOptimizedVsBaselineRatio,
      overallHealth,
      allCyclesHealthy: overallHealth === "HEALTHY",
      ledgerGenesisDigest,
      ledgerHeadDigest,
      ledgerChainValid: true,
    };

    const workspaceAPriorFeedback = this.buildWorkspaceAPriorFeedback(enrollment, cycles);

    let virtualSiliconAnnex: TenantOpsVirtualSiliconAnnex;
    if (enrollment.includeVirtualSiliconAnnex) {
      const report = this.virtualChipWorkbench.evaluatePortfolio(enrollment.tenantId);
      const annex = this.virtualChipWorkbench.toProofAcceptanceAnnex(report, {
        cpuLiveProofSha256: ledgerHeadDigest,
        cpuLiveProofSubstrate: "CPU_LIVE",
        cpuLiveProofVerified: allCyclesVerifiedBitExact && allCyclesOutputParity,
        substrate: "SIMULATION_ONLY",
        evidenceOnly: true,
      });
      virtualSiliconAnnex = {
        included: true,
        substrate: "SIMULATION_ONLY",
        evidenceOnly: true,
        attachedOnlyIn: VIRTUAL_SILICON_ALLOWED_STAGES,
        gatesCpuLiveCycleHealth: false,
        gatesDriftEvaluation: false,
        substitutesForCpuLiveProof: false,
        annex,
      };
    } else {
      virtualSiliconAnnex = {
        included: false,
        substrate: "SIMULATION_ONLY",
        evidenceOnly: true,
        attachedOnlyIn: VIRTUAL_SILICON_ALLOWED_STAGES,
        gatesCpuLiveCycleHealth: false,
        gatesDriftEvaluation: false,
        substitutesForCpuLiveProof: false,
        annex: null,
      };
    }

    const generatedAt = new Date().toISOString();
    const loopRunId =
      "m199-loop-" +
      digestOf({
        tenantId: enrollment.tenantId,
        acceptanceCertificateSha256: enrollment.acceptanceCertificateSha256,
        ledgerHeadDigest,
        generatedAt,
      }).slice(0, 16);

    const payload: ClosedLoopTenantOpsReceiptPayload = {
      schemaVersion: CLOSED_LOOP_TENANT_OPS_CONTRACT,
      schema: CLOSED_LOOP_TENANT_OPS_RECEIPT_SCHEMA,
      loopRunId,
      generatedAt,
      stage: "WORKSPACE_A_ACTIVE_LOOP",
      enrollment,
      cycles,
      cumulative,
      workspaceAPriorFeedback,
      virtualSiliconAnnex,
      acquisitionGate: PILOT_ACQUISITION_GATE,
      honestBoundaries: HONEST_BOUNDARIES,
      honestScopeLimits: TENANT_OPS_HONEST_SCOPE_LIMITS,
    };

    const receiptSha256 = digestOf(payload);
    const signature = hmacSha256Hex(signingSecret, "m199-ops-receipt:" + receiptSha256);

    const receipt: ClosedLoopTenantOpsReceipt = deepFreeze({
      ...payload,
      receiptSha256,
      signature,
    });

    return {
      receipt,
      markdown: renderTenantOpsMarkdown(receipt),
    };
  }

  verifyOperatingReceipt(receipt: unknown, signingSecret: string | null): ReceiptVerificationResult {
    if (!signingSecret || signingSecret.trim().length < 16) {
      return {
        valid: false,
        code: "SIGNING_NOT_CONFIGURED",
        recomputedReceiptSha256: "",
        detail: "Signing secret is missing or too short.",
      };
    }
    if (!receipt || typeof receipt !== "object" || Array.isArray(receipt)) {
      return {
        valid: false,
        code: "RECEIPT_TAMPER_DETECTED",
        recomputedReceiptSha256: "",
        detail: "Receipt must be a non-null object.",
      };
    }

    const rec = receipt as Record<string, unknown>;
    const claimedSha = typeof rec.receiptSha256 === "string" ? rec.receiptSha256 : "";
    const claimedSig = typeof rec.signature === "string" ? rec.signature : "";
    const payloadObj: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(rec)) {
      if (k !== "receiptSha256" && k !== "signature") {
        payloadObj[k] = v;
      }
    }

    const recomputedSha = digestOf(payloadObj);
    if (!timingSafeHexEqual(claimedSha, recomputedSha)) {
      return {
        valid: false,
        code: "RECEIPT_TAMPER_DETECTED",
        recomputedReceiptSha256: recomputedSha,
        detail: "Receipt payload SHA-256 mismatch (tamper detected).",
      };
    }

    const expectedSig = hmacSha256Hex(signingSecret, "m199-ops-receipt:" + recomputedSha);
    if (!timingSafeHexEqual(claimedSig, expectedSig)) {
      return {
        valid: false,
        code: "INVALID_RECEIPT_SIGNATURE",
        recomputedReceiptSha256: recomputedSha,
        detail: "HMAC-SHA256 receipt signature verification failed.",
      };
    }

    const typed = receipt as ClosedLoopTenantOpsReceipt;
    const expectedGenesis = computeLedgerGenesisDigest(typed.enrollment.acceptanceCertificateSha256);
    if (typed.cumulative.ledgerGenesisDigest !== expectedGenesis) {
      return {
        valid: false,
        code: "LEDGER_CHAIN_INVALID",
        recomputedReceiptSha256: recomputedSha,
        detail: "Ledger genesis digest mismatch.",
      };
    }

    let expectedPrev = expectedGenesis;
    for (let i = 0; i < typed.cycles.length; i += 1) {
      const c = typed.cycles[i];
      if (c.cycleIndex !== i + 1 || c.prevCycleDigest !== expectedPrev) {
        return {
          valid: false,
          code: "LEDGER_CHAIN_INVALID",
          recomputedReceiptSha256: recomputedSha,
          detail: "Ledger chain linkage broken at cycle " + String(i + 1) + ".",
        };
      }
      const recomputedCycle = computeCycleDigest({
        prevCycleDigest: c.prevCycleDigest,
        cycleIndex: c.cycleIndex,
        cycleSeed: c.cycleSeed,
        familyComparisons: c.familyComparisons,
        measuredEfficiencyRatio: c.measuredEfficiencyRatio,
        driftStatus: c.driftStatus,
      });
      if (!timingSafeHexEqual(c.cycleDigest, recomputedCycle)) {
        return {
          valid: false,
          code: "LEDGER_CHAIN_INVALID",
          recomputedReceiptSha256: recomputedSha,
          detail: "Ledger cycle digest mismatch at cycle " + String(i + 1) + ".",
        };
      }
      expectedPrev = c.cycleDigest;
    }

    if (!timingSafeHexEqual(typed.cumulative.ledgerHeadDigest, expectedPrev)) {
      return {
        valid: false,
        code: "LEDGER_CHAIN_INVALID",
        recomputedReceiptSha256: recomputedSha,
        detail: "Ledger head digest mismatch.",
      };
    }

    const b = typed.honestBoundaries;
    const fb = typed.workspaceAPriorFeedback;
    const vs = typed.virtualSiliconAnnex;
    const gate = typed.acquisitionGate;
    if (
      !b ||
      b.liveCustomerExecutionSubstrate !== "CPU_LIVE" ||
      b.gpuTpu !== "NOT_AVAILABLE" ||
      b.virtualSilicon !== "SIMULATION_ONLY" ||
      b.scp4d !== "STUB_ONLY" ||
      b.physicalChip !== "NOT_ESTABLISHED" ||
      b.acquisitionGate !== ACQUISITION_GATE_NOTE ||
      !gate ||
      gate.gateState !== "LOCKED" ||
      gate.verifiedExternalCustomerProofs !== 0 ||
      !fb ||
      fb.outboundExecuted !== false ||
      fb.externalCommsSent !== 0 ||
      fb.billingWrites !== 0 ||
      !vs ||
      vs.substrate !== "SIMULATION_ONLY" ||
      vs.evidenceOnly !== true ||
      vs.gatesCpuLiveCycleHealth !== false
    ) {
      return {
        valid: false,
        code: "BOUNDARY_VIOLATION",
        recomputedReceiptSha256: recomputedSha,
        detail: "Receipt failed honest-boundary invariant verification.",
      };
    }

    return {
      valid: true,
      code: "VERIFIED",
      recomputedReceiptSha256: recomputedSha,
      detail: "Receipt SHA-256, HMAC-SHA256 signature, hash-chained cycle ledger, and honest boundaries verified.",
    };
  }
}
