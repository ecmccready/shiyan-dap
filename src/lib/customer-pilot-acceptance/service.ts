/**
 * M198 - CustomerPilotAcceptanceService (aethel.customer-pilot-acceptance/1).
 *
 * Executes live CPU_LIVE baseline-vs-optimized comparisons across selected
 * Compute / Silicon workload families, verifies bit-exact parity against the
 * independent M172 reference oracle, computes honest Verified useful outcomes /
 * Total compute cost, attaches an optional SIMULATION_ONLY Virtual Silicon
 * annex solely in PROOF_EVIDENCE and ACCEPTANCE_REVIEW, enforces a fail-closed
 * HumanCommitmentApproval commercial conversion gate, and seals a signed
 * SHA-256 / HMAC-SHA256 acceptance certificate with deterministic Markdown.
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
  ACQUISITION_GATE_NOTE,
  CORE_VALUE_METRIC,
  CUSTOMER_PILOT_ACCEPTANCE_CONTRACT,
  CUSTOMER_PILOT_ACCEPTANCE_SCHEMA,
  FRONT_DOOR_VERTICAL,
  HONEST_BOUNDARIES,
  PILOT_ACQUISITION_GATE,
  PILOT_HONEST_SCOPE_LIMITS,
  PILOT_PIPELINE_STAGES,
  PILOT_VALID_FAMILIES,
  PILOT_WORKLOAD_CATALOG,
  VIRTUAL_SILICON_ALLOWED_STAGES,
  deepFreeze,
  digestOf,
  hmacSha256Hex,
  outcomesPerComputeSecond,
  round3,
  round6,
  timingSafeHexEqual,
  verifyPilotHumanCommitmentApproval,
  type AcceptanceEvaluation,
  type CertificateVerificationResult,
  type CommercialConversionGateRecord,
  type CustomerPilotAcceptanceCertificate,
  type CustomerPilotAcceptanceCertificatePayload,
  type CustomerPilotIntakeInput,
  type FamilyExecutionComparison,
  type PilotFamilyCatalogEntry,
  type PilotVirtualSiliconAnnex,
  type PipelineStageTraceRow,
  type StrategyExecutionTelemetry,
  type ValidatedPilotIntakeSpec,
} from "./contract";

export type PilotAcceptanceErrorCode =
  | "INVALID_REQUEST"
  | "VERTICAL_SEPARATION_VIOLATION"
  | "UNSUPPORTED_FAMILY"
  | "SIGNING_NOT_CONFIGURED"
  | "PILOT_EXECUTION_ERROR";

export class CustomerPilotAcceptanceError extends Error {
  readonly code: PilotAcceptanceErrorCode;
  readonly httpStatus: number;
  readonly detail: Record<string, unknown>;

  constructor(
    code: PilotAcceptanceErrorCode,
    message: string,
    httpStatus = 400,
    detail: Record<string, unknown> = {}
  ) {
    super(message);
    this.name = "CustomerPilotAcceptanceError";
    this.code = code;
    this.httpStatus = httpStatus;
    this.detail = detail;
  }
}

export interface RunPilotAcceptanceResult {
  readonly certificate: CustomerPilotAcceptanceCertificate;
  readonly markdown: string;
}

const TENANT_RE = /^[a-zA-Z0-9][a-zA-Z0-9_.:-]{1,63}$/;
const ORG_RE = /^[a-z0-9][a-z0-9_-]{1,62}$/;
const DEFAULT_SEED = 19801;
const DEFAULT_REPEATS = 3;
const BT = String.fromCharCode(96);

function codeSpan(text: string): string {
  return BT + text + BT;
}

function catalogEntryFor(familyId: CpuFamilyId): PilotFamilyCatalogEntry {
  const found = PILOT_WORKLOAD_CATALOG.find((e) => e.familyId === familyId);
  if (!found) {
    throw new CustomerPilotAcceptanceError(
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

export function renderPilotAcceptanceMarkdown(cert: CustomerPilotAcceptanceCertificate): string {
  const lines: string[] = [
    "# Shiyan Customer Pilot Acceptance Certificate",
    "",
    "- **Contract:** " + codeSpan(cert.schemaVersion),
    "- **Pilot ID:** " + codeSpan(cert.pilotId),
    "- **Tenant:** " + codeSpan(cert.intake.tenantId),
    "- **Organization:** " + codeSpan(cert.intake.organizationHandle),
    "- **Vertical:** " + codeSpan(cert.intake.vertical) + " (front-door Compute / Silicon)",
    "- **Workload Kind:** " + codeSpan(cert.intake.workloadKind),
    "- **Core Value Metric:** " + cert.acceptance.metricName + " (" + codeSpan("CPU_LIVE") + ")",
    "- **Acceptance Passed:** " + codeSpan(String(cert.acceptance.acceptancePassed)),
    "- **Conversion Gate Decision:** " +
      codeSpan(cert.conversionGate.decision) +
      " (" +
      codeSpan("executed: " + String(cert.conversionGate.executed)) +
      ")",
    "- **Acquisition Gate:** " + codeSpan(cert.conversionGate.acquisitionGate.note),
    "- **Certificate SHA-256:** " + codeSpan(cert.certificateSha256),
    "- **Signature (HMAC-SHA256):** " + codeSpan(cert.signature),
    "",
    "## Aggregate CPU_LIVE Acceptance Summary",
    "",
    "| Metric | Baseline (" + codeSpan("CPU_LIVE") + ") | Optimized (" + codeSpan("CPU_LIVE") + ") |",
    "| --- | ---: | ---: |",
    "| Verified useful outcomes | " +
      String(cert.acceptance.totalBaselineVerifiedOutcomes) +
      " | " +
      String(cert.acceptance.totalOptimizedVerifiedOutcomes) +
      " |",
    "| Total compute cost (CPU ms) | " +
      cert.acceptance.totalBaselineComputeCostCpuMs.toFixed(3) +
      " | " +
      cert.acceptance.totalOptimizedComputeCostCpuMs.toFixed(3) +
      " |",
    "| Outcomes / compute second | " +
      cert.acceptance.baselineOutcomesPerSec.toFixed(3) +
      " | " +
      cert.acceptance.optimizedOutcomesPerSec.toFixed(3) +
      " |",
    "",
    "- **Aggregate Efficiency Ratio (Optimized / Baseline):** " +
      codeSpan(cert.acceptance.aggregateEfficiencyRatio.toFixed(6)),
    "- **Verified Outcome Rate:** " +
      codeSpan(cert.acceptance.verifiedOutcomeRate.toFixed(6)) +
      " (threshold: " +
      codeSpan(cert.acceptance.thresholds.minVerifiedOutcomeRate.toFixed(6)) +
      ")",
    "- **Bit-Exact Parity Across All Families:** " +
      codeSpan(String(cert.acceptance.allFamiliesVerifiedBitExact && cert.acceptance.allFamiliesOutputParity)),
    "",
    "## Per-Family CPU_LIVE Baseline vs Optimized Comparison",
    "",
    "| Family | Size | Baseline Strategy | Baseline (outcomes/s) | Optimized Strategy | Optimized (outcomes/s) | Efficiency Ratio | Bit-Exact Parity |",
    "| --- | ---: | --- | ---: | --- | ---: | ---: | --- |",
  ];

  for (const row of cert.familyComparisons) {
    lines.push(
      "| " +
        codeSpan(row.familyId) +
        " | " +
        String(row.size) +
        " | " +
        codeSpan(row.baseline.strategyId) +
        " | " +
        row.baseline.outcomesPerSec.toFixed(3) +
        " | " +
        codeSpan(row.optimized.strategyId) +
        " | " +
        row.optimized.outcomesPerSec.toFixed(3) +
        " | " +
        row.measuredEfficiencyRatio.toFixed(4) +
        " | " +
        codeSpan(String(row.parity.bothVerifiedBitExact && row.parity.outputDigestEqual)) +
        " |"
    );
  }

  lines.push(
    "",
    "## 7-Stage Commercial Pipeline Trace",
    "",
    "| # | Stage | Status | Virtual Silicon Annex Attached | Evidence SHA-256 |",
    "| ---: | --- | --- | --- | --- |"
  );

  for (const stage of cert.pipelineTrace) {
    lines.push(
      "| " +
        String(stage.order) +
        " | " +
        codeSpan(stage.stage) +
        " | " +
        codeSpan(stage.status) +
        " | " +
        codeSpan(String(stage.virtualSiliconAnnexAttached)) +
        " | " +
        codeSpan(stage.evidenceSha256.slice(0, 16) + "...") +
        " |"
    );
  }

  lines.push(
    "",
    "## Virtual Silicon Annex (" + codeSpan("SIMULATION_ONLY") + ", " + codeSpan("evidenceOnly: true") + ")",
    "",
    "- **Included:** " + codeSpan(String(cert.virtualSiliconAnnex.included)),
    "- **Allowed Stages:** " + codeSpan(cert.virtualSiliconAnnex.attachedOnlyIn.join(", ")),
    "- **Gates CPU_LIVE Execution or Acceptance:** " + codeSpan("false"),
    "- **Annex SHA-256:** " +
      codeSpan(cert.virtualSiliconAnnex.annex ? cert.virtualSiliconAnnex.annex.annexSha256 : "NONE_CPU_ONLY_MODE"),
    "",
    "## Honest Boundaries",
    "",
    cert.honestBoundaries.boundaryStrip,
    ""
  );

  return lines.join("\n");
}

export class CustomerPilotAcceptanceService {
  private readonly virtualChipWorkbench = new MultiscaleVirtualChipWorkbench();

  validateIntake(input: CustomerPilotIntakeInput): ValidatedPilotIntakeSpec {
    const tenantId = typeof input.tenantId === "string" ? input.tenantId.trim() : "";
    if (!TENANT_RE.test(tenantId)) {
      throw new CustomerPilotAcceptanceError("INVALID_REQUEST", "tenantId must be a valid identifier (2-64 chars).", 400);
    }

    const organizationHandle =
      typeof input.organizationHandle === "string" ? input.organizationHandle.trim().toLowerCase() : "";
    if (!ORG_RE.test(organizationHandle)) {
      throw new CustomerPilotAcceptanceError(
        "INVALID_REQUEST",
        "organizationHandle must be a lowercase slug (2-63 chars: a-z, 0-9, -, _).",
        400
      );
    }

    const verticalRaw = input.vertical === undefined ? FRONT_DOOR_VERTICAL : input.vertical;
    if (verticalRaw !== FRONT_DOOR_VERTICAL) {
      throw new CustomerPilotAcceptanceError(
        "VERTICAL_SEPARATION_VIOLATION",
        "Only COMPUTE_SILICON is admitted on the front-door customer pilot acceptance contract; other verticals remain strictly separate.",
        400,
        { receivedVertical: typeof verticalRaw === "string" ? verticalRaw : null, requiredVertical: FRONT_DOOR_VERTICAL }
      );
    }

    let workloadFamilies: CpuFamilyId[];
    if (input.workloadFamilies === undefined) {
      workloadFamilies = [...PILOT_VALID_FAMILIES];
    } else {
      if (!Array.isArray(input.workloadFamilies) || input.workloadFamilies.length === 0) {
        throw new CustomerPilotAcceptanceError(
          "INVALID_REQUEST",
          "workloadFamilies must be a non-empty array of verified CPU_LIVE families.",
          400
        );
      }
      const seen = new Set<CpuFamilyId>();
      workloadFamilies = [];
      for (const item of input.workloadFamilies) {
        if (!isCpuFamilyId(item)) {
          throw new CustomerPilotAcceptanceError(
            "UNSUPPORTED_FAMILY",
            "Unsupported workload family; allowed CPU_LIVE families: " + PILOT_VALID_FAMILIES.join(", "),
            400,
            { family: typeof item === "string" ? item : null }
          );
        }
        if (!seen.has(item)) {
          seen.add(item);
          workloadFamilies.push(item);
        }
      }
    }

    const repeats = input.repeats === undefined ? DEFAULT_REPEATS : input.repeats;
    if (typeof repeats !== "number" || !Number.isInteger(repeats) || repeats < 1 || repeats > 7) {
      throw new CustomerPilotAcceptanceError("INVALID_REQUEST", "repeats must be an integer in [1, 7].", 400);
    }

    const seed = input.seed === undefined ? DEFAULT_SEED : input.seed;
    if (typeof seed !== "number" || !Number.isInteger(seed) || seed < 1 || seed > 1_000_000_000) {
      throw new CustomerPilotAcceptanceError("INVALID_REQUEST", "seed must be an integer in [1, 1000000000].", 400);
    }

    const minVerifiedOutcomeRate =
      input.minVerifiedOutcomeRate === undefined ? 1.0 : input.minVerifiedOutcomeRate;
    if (
      typeof minVerifiedOutcomeRate !== "number" ||
      !Number.isFinite(minVerifiedOutcomeRate) ||
      minVerifiedOutcomeRate <= 0 ||
      minVerifiedOutcomeRate > 1
    ) {
      throw new CustomerPilotAcceptanceError(
        "INVALID_REQUEST",
        "minVerifiedOutcomeRate must be a finite number in (0, 1].",
        400
      );
    }

    const minEfficiencyRatio = input.minEfficiencyRatio === undefined ? 1.0 : input.minEfficiencyRatio;
    if (
      typeof minEfficiencyRatio !== "number" ||
      !Number.isFinite(minEfficiencyRatio) ||
      minEfficiencyRatio <= 0 ||
      minEfficiencyRatio > 10
    ) {
      throw new CustomerPilotAcceptanceError(
        "INVALID_REQUEST",
        "minEfficiencyRatio must be a finite number in (0, 10].",
        400
      );
    }

    const includeVirtualSiliconAnnex =
      input.includeVirtualSiliconAnnex === undefined ? true : input.includeVirtualSiliconAnnex;
    if (typeof includeVirtualSiliconAnnex !== "boolean") {
      throw new CustomerPilotAcceptanceError("INVALID_REQUEST", "includeVirtualSiliconAnnex must be a boolean.", 400);
    }

    const workloadKind = input.workloadKind === undefined ? "CONTROLLED_INTERNAL" : input.workloadKind;
    if (workloadKind !== "CONTROLLED_INTERNAL" && workloadKind !== "EXTERNAL_CUSTOMER") {
      throw new CustomerPilotAcceptanceError(
        "INVALID_REQUEST",
        "workloadKind must be CONTROLLED_INTERNAL or EXTERNAL_CUSTOMER.",
        400
      );
    }

    return deepFreeze({
      tenantId,
      organizationHandle,
      vertical: "COMPUTE_SILICON",
      workloadFamilies,
      repeats,
      seed,
      minVerifiedOutcomeRate: round6(minVerifiedOutcomeRate),
      minEfficiencyRatio: round6(minEfficiencyRatio),
      includeVirtualSiliconAnnex,
      workloadKind,
    });
  }

  async runPilotAcceptance(input: CustomerPilotIntakeInput): Promise<RunPilotAcceptanceResult> {
    const signingSecret = input.signingSecret && input.signingSecret.trim().length >= 16 ? input.signingSecret : null;
    if (!signingSecret) {
      throw new CustomerPilotAcceptanceError(
        "SIGNING_NOT_CONFIGURED",
        "A signing secret (>= 16 chars) is required to seal a customer pilot acceptance certificate.",
        503
      );
    }

    const intake = this.validateIntake(input);
    const generatedAt = new Date().toISOString();

    warmJit(intake.workloadFamilies);

    const familyComparisons: FamilyExecutionComparison[] = [];

    for (let idx = 0; idx < intake.workloadFamilies.length; idx += 1) {
      const familyId = intake.workloadFamilies[idx];
      const entry = catalogEntryFor(familyId);
      const familySeed = intake.seed + idx * 17;
      const workload = makeWorkload(familyId, entry.defaultSize, familySeed, "m198-pilot");

      const baseId = baselineStrategyId(familyId);
      const baseExec = executeMeasured(workload, baseId, intake.repeats);
      const baseVer = verifyIndependently(workload, baseExec.output);
      const baselineTelemetry = buildStrategyTelemetry(
        baseId,
        intake.repeats,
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
        const exec = executeMeasured(workload, candidateId, intake.repeats);
        const ver = verifyIndependently(workload, exec.output);
        const tel = buildStrategyTelemetry(
          candidateId,
          intake.repeats,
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
      const verifiedOutcomeRate = round6(bestTelemetry.verifiedOutcomes / intake.repeats);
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

    const totalBaselineVerifiedOutcomes = familyComparisons.reduce((s, r) => s + r.baseline.verifiedOutcomes, 0);
    const totalBaselineComputeCostCpuMs = round3(
      familyComparisons.reduce((s, r) => s + r.baseline.totalComputeCostCpuMs, 0)
    );
    const baselineOutcomesPerSec = outcomesPerComputeSecond(
      totalBaselineVerifiedOutcomes,
      totalBaselineComputeCostCpuMs
    );

    const totalOptimizedVerifiedOutcomes = familyComparisons.reduce((s, r) => s + r.optimized.verifiedOutcomes, 0);
    const totalOptimizedComputeCostCpuMs = round3(
      familyComparisons.reduce((s, r) => s + r.optimized.totalComputeCostCpuMs, 0)
    );
    const optimizedOutcomesPerSec = outcomesPerComputeSecond(
      totalOptimizedVerifiedOutcomes,
      totalOptimizedComputeCostCpuMs
    );

    const totalExpectedOutcomes = intake.workloadFamilies.length * intake.repeats;
    const verifiedOutcomeRate =
      totalExpectedOutcomes > 0 ? round6(totalOptimizedVerifiedOutcomes / totalExpectedOutcomes) : 0;
    const aggregateEfficiencyRatio =
      baselineOutcomesPerSec > 0 ? round6(optimizedOutcomesPerSec / baselineOutcomesPerSec) : 0;

    const allFamiliesVerifiedBitExact = familyComparisons.every((r) => r.parity.bothVerifiedBitExact);
    const allFamiliesOutputParity = familyComparisons.every((r) => r.parity.outputDigestEqual);

    const acceptancePassed =
      allFamiliesVerifiedBitExact &&
      allFamiliesOutputParity &&
      verifiedOutcomeRate >= intake.minVerifiedOutcomeRate &&
      aggregateEfficiencyRatio >= intake.minEfficiencyRatio;

    const proofBundleSha256 = digestOf({
      tenantId: intake.tenantId,
      organizationHandle: intake.organizationHandle,
      vertical: intake.vertical,
      families: familyComparisons.map((f) => ({
        familyId: f.familyId,
        inputSha256: f.inputSha256,
        baselineOut: f.baseline.outputSha256,
        optimizedOut: f.optimized.outputSha256,
        verified: f.parity.bothVerifiedBitExact,
      })),
    });

    const acceptance: AcceptanceEvaluation = {
      metricName: CORE_VALUE_METRIC,
      unit: "outcomes/s",
      substrate: "CPU_LIVE",
      familiesEvaluated: familyComparisons.length,
      allFamiliesVerifiedBitExact,
      allFamiliesOutputParity,
      verifiedOutcomeRate,
      totalBaselineVerifiedOutcomes,
      totalBaselineComputeCostCpuMs,
      baselineOutcomesPerSec,
      totalOptimizedVerifiedOutcomes,
      totalOptimizedComputeCostCpuMs,
      optimizedOutcomesPerSec,
      aggregateEfficiencyRatio,
      thresholds: {
        minVerifiedOutcomeRate: intake.minVerifiedOutcomeRate,
        minEfficiencyRatio: intake.minEfficiencyRatio,
      },
      acceptancePassed,
      proofBundleSha256,
      evaluationNote: acceptancePassed
        ? "All selected CPU_LIVE families passed bit-exact oracle verification and met acceptance thresholds."
        : "Measured CPU_LIVE execution did not meet one or more declared acceptance thresholds; recorded honestly.",
    };

    let virtualSiliconAnnex: PilotVirtualSiliconAnnex;
    if (intake.includeVirtualSiliconAnnex) {
      const report = this.virtualChipWorkbench.evaluatePortfolio(intake.tenantId);
      const annex = this.virtualChipWorkbench.toProofAcceptanceAnnex(report, {
        cpuLiveProofSha256: proofBundleSha256,
        cpuLiveProofSubstrate: "CPU_LIVE",
        cpuLiveProofVerified: allFamiliesVerifiedBitExact,
        substrate: "SIMULATION_ONLY",
        evidenceOnly: true,
      });
      virtualSiliconAnnex = {
        included: true,
        substrate: "SIMULATION_ONLY",
        evidenceOnly: true,
        attachedOnlyIn: VIRTUAL_SILICON_ALLOWED_STAGES,
        gatesCpuLiveExecution: false,
        gatesAcceptanceDecision: false,
        substitutesForCpuLiveProof: false,
        annex,
      };
    } else {
      virtualSiliconAnnex = {
        included: false,
        substrate: "SIMULATION_ONLY",
        evidenceOnly: true,
        attachedOnlyIn: VIRTUAL_SILICON_ALLOWED_STAGES,
        gatesCpuLiveExecution: false,
        gatesAcceptanceDecision: false,
        substitutesForCpuLiveProof: false,
        annex: null,
      };
    }

    const approvalProvided = Boolean(input.humanApproval);
    let conversionGate: CommercialConversionGateRecord;

    if (!acceptancePassed) {
      conversionGate = {
        scope: "PAID_CONVERSION",
        approvalProvided,
        approvalVerified: false,
        approvalId: null,
        approvedBy: null,
        decision: "BLOCKED_ACCEPTANCE_CRITERIA_UNMET",
        executed: false,
        externalCommsSent: 0,
        invoicesIssued: 0,
        billingWrites: 0,
        stripeCalls: 0,
        reason: "CPU_LIVE acceptance criteria were not met; conversion gate remains fail-closed.",
        acquisitionGate: PILOT_ACQUISITION_GATE,
      };
    } else if (!approvalProvided) {
      conversionGate = {
        scope: "PAID_CONVERSION",
        approvalProvided: false,
        approvalVerified: false,
        approvalId: null,
        approvedBy: null,
        decision: "BLOCKED_HUMAN_APPROVAL_REQUIRED",
        executed: false,
        externalCommsSent: 0,
        invoicesIssued: 0,
        billingWrites: 0,
        stripeCalls: 0,
        reason: "Paid conversion requires an explicit signed HumanCommitmentApproval; fail-closed by default.",
        acquisitionGate: PILOT_ACQUISITION_GATE,
      };
    } else {
      const check = verifyPilotHumanCommitmentApproval(signingSecret, input.humanApproval, {
        tenantId: intake.tenantId,
        organizationHandle: intake.organizationHandle,
        proofBundleSha256,
      });
      if (!check.valid) {
        conversionGate = {
          scope: "PAID_CONVERSION",
          approvalProvided: true,
          approvalVerified: false,
          approvalId:
            input.humanApproval && typeof input.humanApproval.approvalId === "string"
              ? input.humanApproval.approvalId
              : null,
          approvedBy: null,
          decision: "BLOCKED_INVALID_APPROVAL",
          executed: false,
          externalCommsSent: 0,
          invoicesIssued: 0,
          billingWrites: 0,
          stripeCalls: 0,
          reason: "Signed HumanCommitmentApproval failed verification: " + check.reason,
          acquisitionGate: PILOT_ACQUISITION_GATE,
        };
      } else {
        conversionGate = {
          scope: "PAID_CONVERSION",
          approvalProvided: true,
          approvalVerified: true,
          approvalId: input.humanApproval ? input.humanApproval.approvalId : null,
          approvedBy: input.humanApproval ? input.humanApproval.approvedBy : null,
          decision: "ACCEPTED_RECORDED_NOT_EXECUTED",
          executed: false,
          externalCommsSent: 0,
          invoicesIssued: 0,
          billingWrites: 0,
          stripeCalls: 0,
          reason:
            "Valid HumanCommitmentApproval recorded for paid conversion; executed remains false with zero external comms or billing writes.",
          acquisitionGate: PILOT_ACQUISITION_GATE,
        };
      }
    }

    const stageEvidence: readonly {
      readonly stage: (typeof PILOT_PIPELINE_STAGES)[number];
      readonly status: "COMPLETED" | "BLOCKED_FAIL_CLOSED";
      readonly vsAttached: boolean;
      readonly evidence: unknown;
      readonly note: string;
    }[] = [
      {
        stage: "COMMERCIAL_ENTRY",
        status: "COMPLETED",
        vsAttached: false,
        evidence: { tenantId: intake.tenantId, organizationHandle: intake.organizationHandle, vertical: intake.vertical },
        note: "Front-door Compute / Silicon commercial entry validated.",
      },
      {
        stage: "WORKSPACE_A_INTAKE",
        status: "COMPLETED",
        vsAttached: false,
        evidence: intake,
        note: "Workspace A bounded pilot intake registered for " + String(intake.workloadFamilies.length) + " CPU_LIVE families.",
      },
      {
        stage: "WORKBENCH_B_EXECUTION",
        status: allFamiliesVerifiedBitExact ? "COMPLETED" : "BLOCKED_FAIL_CLOSED",
        vsAttached: false,
        evidence: familyComparisons.map((f) => ({
          familyId: f.familyId,
          baseline: f.baseline.strategyId,
          optimized: f.optimized.strategyId,
          verified: f.parity.bothVerifiedBitExact,
        })),
        note: "Workbench B executed live CPU_LIVE baseline vs optimized strategies with independent oracle verification.",
      },
      {
        stage: "PROOF_EVIDENCE",
        status: allFamiliesVerifiedBitExact ? "COMPLETED" : "BLOCKED_FAIL_CLOSED",
        vsAttached: virtualSiliconAnnex.included,
        evidence: {
          proofBundleSha256,
          virtualSiliconAnnexSha256: virtualSiliconAnnex.annex ? virtualSiliconAnnex.annex.annexSha256 : null,
        },
        note: virtualSiliconAnnex.included
          ? "CPU_LIVE proof sealed; SIMULATION_ONLY Virtual Silicon annex attached as added evidence only."
          : "CPU_LIVE proof sealed in CPU-only mode (Virtual Silicon annex omitted).",
      },
      {
        stage: "ACCEPTANCE_REVIEW",
        status: acceptancePassed ? "COMPLETED" : "BLOCKED_FAIL_CLOSED",
        vsAttached: virtualSiliconAnnex.included,
        evidence: acceptance,
        note: acceptance.evaluationNote,
      },
      {
        stage: "PAID_CONVERSION_APPROVAL",
        status: conversionGate.decision === "ACCEPTED_RECORDED_NOT_EXECUTED" ? "COMPLETED" : "BLOCKED_FAIL_CLOSED",
        vsAttached: false,
        evidence: conversionGate,
        note: conversionGate.reason,
      },
      {
        stage: "WORKSPACE_A_ACTIVE_LOOP",
        status: "COMPLETED",
        vsAttached: false,
        evidence: {
          returnedToWorkspaceA: true,
          verifiedFamilies: familyComparisons.map((f) => f.familyId),
          proofBundleSha256,
        },
        note: "Verified CPU_LIVE receipts returned to Workspace A active optimization loop.",
      },
    ];

    const pipelineTrace: PipelineStageTraceRow[] = stageEvidence.map((row, i) => ({
      stage: row.stage,
      order: i + 1,
      status: row.status,
      virtualSiliconAnnexAttached: row.vsAttached,
      evidenceSha256: digestOf(row.evidence),
      note: row.note,
    }));

    const pilotId =
      "m198-pilot-" +
      digestOf({
        tenantId: intake.tenantId,
        organizationHandle: intake.organizationHandle,
        proofBundleSha256,
        generatedAt,
      }).slice(0, 16);

    const payload: CustomerPilotAcceptanceCertificatePayload = {
      schemaVersion: CUSTOMER_PILOT_ACCEPTANCE_CONTRACT,
      schema: CUSTOMER_PILOT_ACCEPTANCE_SCHEMA,
      pilotId,
      generatedAt,
      intake,
      familyComparisons,
      acceptance,
      virtualSiliconAnnex,
      conversionGate,
      pipelineTrace,
      returnedToWorkspaceALoop: pipelineTrace[pipelineTrace.length - 1]?.stage === "WORKSPACE_A_ACTIVE_LOOP",
      honestBoundaries: HONEST_BOUNDARIES,
      honestScopeLimits: PILOT_HONEST_SCOPE_LIMITS,
    };

    const certificateSha256 = digestOf(payload);
    const signature = hmacSha256Hex(signingSecret, "m198-cert:" + certificateSha256);

    const certificate: CustomerPilotAcceptanceCertificate = deepFreeze({
      ...payload,
      certificateSha256,
      signature,
    });

    return {
      certificate,
      markdown: renderPilotAcceptanceMarkdown(certificate),
    };
  }

  verifyCertificate(certificate: unknown, signingSecret: string | null): CertificateVerificationResult {
    if (!signingSecret || signingSecret.trim().length < 16) {
      return {
        valid: false,
        code: "SIGNING_NOT_CONFIGURED",
        recomputedCertificateSha256: "",
        detail: "Signing secret is missing or too short.",
      };
    }
    if (!certificate || typeof certificate !== "object" || Array.isArray(certificate)) {
      return {
        valid: false,
        code: "CERTIFICATE_TAMPER_DETECTED",
        recomputedCertificateSha256: "",
        detail: "Certificate must be a non-null object.",
      };
    }

    const rec = certificate as Record<string, unknown>;
    const claimedSha = typeof rec.certificateSha256 === "string" ? rec.certificateSha256 : "";
    const claimedSig = typeof rec.signature === "string" ? rec.signature : "";
    const payloadObj: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(rec)) {
      if (k !== "certificateSha256" && k !== "signature") {
        payloadObj[k] = v;
      }
    }

    const recomputedSha = digestOf(payloadObj);
    if (!timingSafeHexEqual(claimedSha, recomputedSha)) {
      return {
        valid: false,
        code: "CERTIFICATE_TAMPER_DETECTED",
        recomputedCertificateSha256: recomputedSha,
        detail: "Certificate payload SHA-256 mismatch (tamper detected).",
      };
    }

    const expectedSig = hmacSha256Hex(signingSecret, "m198-cert:" + recomputedSha);
    if (!timingSafeHexEqual(claimedSig, expectedSig)) {
      return {
        valid: false,
        code: "INVALID_CERTIFICATE_SIGNATURE",
        recomputedCertificateSha256: recomputedSha,
        detail: "HMAC-SHA256 certificate signature verification failed.",
      };
    }

    const boundaries = payloadObj.honestBoundaries as Record<string, unknown> | undefined;
    const gate = payloadObj.conversionGate as Record<string, unknown> | undefined;
    const vs = payloadObj.virtualSiliconAnnex as Record<string, unknown> | undefined;
    if (
      !boundaries ||
      boundaries.liveCustomerExecutionSubstrate !== "CPU_LIVE" ||
      boundaries.gpuTpu !== "NOT_AVAILABLE" ||
      boundaries.virtualSilicon !== "SIMULATION_ONLY" ||
      boundaries.scp4d !== "STUB_ONLY" ||
      boundaries.physicalChip !== "NOT_ESTABLISHED" ||
      boundaries.acquisitionGate !== ACQUISITION_GATE_NOTE ||
      !gate ||
      gate.executed !== false ||
      !vs ||
      vs.substrate !== "SIMULATION_ONLY" ||
      vs.evidenceOnly !== true
    ) {
      return {
        valid: false,
        code: "BOUNDARY_VIOLATION",
        recomputedCertificateSha256: recomputedSha,
        detail: "Certificate failed honest-boundary invariant verification.",
      };
    }

    return {
      valid: true,
      code: "VERIFIED",
      recomputedCertificateSha256: recomputedSha,
      detail: "Certificate SHA-256, HMAC-SHA256 signature, and honest-boundary invariants verified.",
    };
  }
}
