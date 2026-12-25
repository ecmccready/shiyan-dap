/**
 * M318: Commercial Pilot Scoping & Acceptance Criteria Engine.
 * PR 11 of 20 in the M308-M327 sequential additive rollout (starting Pass 3:
 * Commercial Acceleration & Agent-Native APIs).
 *
 * Deterministic and strictly fail-closed. Generates workload-specific commercial
 * pilot contracts anchored verbatim to
 * "demonstrate repeatable, independently verified net compute improvement",
 * defines explicit CPU_LIVE pass/fail acceptance thresholds, enforces optional
 * Virtual Silicon SIMULATION_ONLY boundaries (evidence only, allowed ONLY in
 * Proof and Acceptance, never overriding the CPU gate), maps all 7 stages of the
 * commercial customer pipeline, and keeps customerSavingsStatus
 * "UNMEASURED_UNTIL_CUSTOMER_RUN" with zero achieved-savings claims.
 *
 * Honesty: CPU is the sole live customer execution substrate. GPU/TPU NOT_AVAILABLE.
 * Virtual Silicon SIMULATION_ONLY (evidence only, never overrides the CPU gate).
 * 4D-SCP STUB_ONLY. Physical chip NOT_ESTABLISHED. Acquisition gate LOCKED (0 of 5).
 * Physical board: needs real board.
 */
import { createHash } from "node:crypto";

export const M318_CONTRACT = "aethel.product-studio.commercial-pilot-scoping-engine/1" as const;
export const M318_MILESTONE = "M318" as const;
export const M318_ACCEPTANCE_CRITERION =
  "demonstrate repeatable, independently verified net compute improvement" as const;
export const M318_CORE_METRIC = "Verified useful outcomes / Total compute cost" as const;
export const M318_VC_DEFINITION = "VC = Verified Useful Outcomes / Total Cost of Compute" as const;
export const M318_FRONT_PAGE_OWNER = "compute-silicon" as const;
export const M318_SELF_TEST_LABEL = "CONTRACT_SELF_TEST_FIXTURE_NOT_CUSTOMER_DATA" as const;
export const M318_MIN_REPEATABLE_RUNS_FLOOR = 2 as const;

export type PilotVertical = "compute-silicon" | "telemetry-governance" | "physical-ai-robotics";

export const M318_VERTICALS: readonly PilotVertical[] = Object.freeze([
  "compute-silicon",
  "telemetry-governance",
  "physical-ai-robotics",
]);

export const M318_VERTICAL_STAGE: Readonly<Record<PilotVertical, { readonly stage: 1 | 2 | 3; readonly label: string }>> =
  Object.freeze({
    "compute-silicon": Object.freeze({ stage: 1 as const, label: "Stage 1: Compute/Silicon (front-page owner)" }),
    "telemetry-governance": Object.freeze({ stage: 2 as const, label: "Stage 2: Telemetry/Governance" }),
    "physical-ai-robotics": Object.freeze({ stage: 3 as const, label: "Stage 3: Physical AI/Robotics" }),
  });

export type PilotScopeRejectionReason =
  | "REJECTED_NON_CPU_LIVE_SUBSTRATE"
  | "REJECTED_INSUFFICIENT_REPEATABILITY_THRESHOLD"
  | "REJECTED_NON_POSITIVE_IMPROVEMENT_THRESHOLD"
  | "REJECTED_MISSING_INDEPENDENT_VERIFIER_REQUIREMENT"
  | "REJECTED_MISSING_OUTPUT_PARITY_REQUIREMENT"
  | "REJECTED_INVALID_PILOT_IDENTITY"
  | "REJECTED_UNKNOWN_VERTICAL"
  | "REJECTED_INVALID_VIRTUAL_SILICON_OPTION";

export type PilotReadinessStatus =
  | "AWAITING_CUSTOMER_CPU_LIVE_RUN"
  | "INCOMPLETE_NEEDS_REPEATABLE_SECOND_RUN"
  | "READY_FOR_CUSTOMER_ACCEPTANCE_SIGN_OFF"
  | "REJECTED_INVALID_PILOT_CONTRACT"
  | "REJECTED_NON_CPU_LIVE_SUBSTRATE"
  | "REJECTED_OUTPUT_PARITY_FAILED"
  | "REJECTED_MISSING_INDEPENDENT_VERIFIER"
  | "REJECTED_INVALID_METRICS"
  | "REJECTED_NET_VC_IMPROVEMENT_BELOW_THRESHOLD"
  | "REJECTED_SCOPE_MISMATCH";

export type PipelineStageName =
  | "Commercial Entry"
  | "Workspace A"
  | "Workbench B"
  | "Proof"
  | "Acceptance"
  | "Paid Conversion"
  | "Workspace A Re-entry";

export const M318_PIPELINE_STAGE_NAMES: readonly PipelineStageName[] = Object.freeze([
  "Commercial Entry",
  "Workspace A",
  "Workbench B",
  "Proof",
  "Acceptance",
  "Paid Conversion",
  "Workspace A Re-entry",
]);

export interface M318HonestyBlock {
  readonly liveExecutionSubstrate: "CPU_LIVE";
  readonly gpuTpuStatus: "NOT_AVAILABLE";
  readonly virtualSiliconStatus: "SIMULATION_ONLY";
  readonly virtualSiliconEvidenceOnly: true;
  readonly virtualSiliconCanOverrideCpuGate: false;
  readonly scp4dStatus: "STUB_ONLY";
  readonly physicalChipStatus: "NOT_ESTABLISHED";
  readonly acquisitionGateStatus: "LOCKED (0 of 5)";
  readonly customerSavingsStatus: "UNMEASURED_UNTIL_CUSTOMER_RUN";
  readonly physicalBoardStatus: "needs real board";
}

export const M318_HONESTY: M318HonestyBlock = Object.freeze({
  liveExecutionSubstrate: "CPU_LIVE",
  gpuTpuStatus: "NOT_AVAILABLE",
  virtualSiliconStatus: "SIMULATION_ONLY",
  virtualSiliconEvidenceOnly: true,
  virtualSiliconCanOverrideCpuGate: false,
  scp4dStatus: "STUB_ONLY",
  physicalChipStatus: "NOT_ESTABLISHED",
  acquisitionGateStatus: "LOCKED (0 of 5)",
  customerSavingsStatus: "UNMEASURED_UNTIL_CUSTOMER_RUN",
  physicalBoardStatus: "needs real board",
});

/**
 * Input shape. Fields are unknown-tolerant so malformed or adversarial scope
 * requests are validated and rejected fail-closed rather than trusted by types.
 */
export interface PilotScopeInput {
  readonly pilotId: string;
  readonly vertical: PilotVertical | string;
  readonly workloadFamily: string;
  readonly executionSubstrate: string;
  readonly minRepeatableRuns: number;
  readonly minNetVcImprovementPct: number;
  readonly independentVerifierRequired: boolean;
  readonly exactOutputParityRequired: boolean;
  readonly includeOptionalVirtualSiliconEvidence: boolean;
}

export interface PilotPipelineStage {
  readonly order: number;
  readonly stage: PipelineStageName;
  readonly virtualSiliconEvidenceAllowed: boolean;
  readonly virtualSiliconEvidenceRequested: boolean;
  readonly virtualSiliconEvidenceOnly: true;
  readonly virtualSiliconCanOverrideCpuGate: false;
}

export interface PilotAcceptanceThresholds {
  readonly minRepeatableRuns: number;
  readonly exactOutputParityRequired: true;
  readonly minNetVcImprovementPct: number;
  readonly independentVerifierRequired: true;
  readonly independentVerifierMustDifferFromTenant: true;
  readonly distinctRunIdsRequired: true;
  readonly everyRunMustPass: true;
  readonly executionSubstrate: "CPU_LIVE";
}

export interface PilotScopeContract {
  readonly contract: typeof M318_CONTRACT;
  readonly milestone: typeof M318_MILESTONE;
  readonly pilotId: string;
  readonly vertical: PilotVertical;
  readonly verticalStage: 1 | 2 | 3;
  readonly verticalStageLabel: string;
  readonly frontPageOwner: typeof M318_FRONT_PAGE_OWNER;
  readonly workloadFamily: string;
  readonly executionSubstrate: "CPU_LIVE";
  readonly acceptanceCriterion: typeof M318_ACCEPTANCE_CRITERION;
  readonly coreMetric: typeof M318_CORE_METRIC;
  readonly vcDefinition: typeof M318_VC_DEFINITION;
  readonly thresholds: PilotAcceptanceThresholds;
  readonly includeOptionalVirtualSiliconEvidence: boolean;
  readonly virtualSiliconPolicy: {
    readonly status: "SIMULATION_ONLY";
    readonly evidenceOnly: true;
    readonly canOverrideCpuGate: false;
    readonly allowedStages: readonly ["Proof", "Acceptance"];
  };
  readonly pipelineStages: readonly PilotPipelineStage[];
  readonly pipelinePath: string;
  readonly customerSavingsStatus: "UNMEASURED_UNTIL_CUSTOMER_RUN";
  readonly achievedSavingsClaimed: false;
  readonly honesty: M318HonestyBlock;
  readonly pilotContractSha256: string;
}

export type PilotScopeResult =
  | { readonly accepted: true; readonly rejectionReason: null; readonly contract: PilotScopeContract }
  | { readonly accepted: false; readonly rejectionReason: PilotScopeRejectionReason; readonly contract: null };

export interface ObservedCpuLiveRun {
  readonly runId: string;
  readonly pilotId: string;
  readonly tenantId: string;
  readonly substrate: string;
  readonly outputParityVerified: boolean;
  readonly independentVerifierId: string;
  readonly baselineVerifiedUsefulOutcomes: number;
  readonly candidateVerifiedUsefulOutcomes: number;
  readonly baselineTotalComputeCost: number;
  readonly candidateTotalComputeCost: number;
}

export interface ObservedRunEvaluation {
  readonly index: number;
  readonly runId: string | null;
  readonly accepted: boolean;
  readonly rejectionReason: PilotReadinessStatus | null;
  readonly baselineVc: number | null;
  readonly candidateVc: number | null;
  readonly netVcImprovementPct: number | null;
}

export interface PilotReadinessResult {
  readonly contract: typeof M318_CONTRACT;
  readonly pilotId: string | null;
  readonly pilotContractSha256: string | null;
  readonly readinessStatus: PilotReadinessStatus;
  readonly readyForCustomerAcceptanceSignOff: boolean;
  readonly scopeNote: string;
  readonly observedRunCount: number;
  readonly distinctAcceptedRunCount: number;
  readonly minObservedNetVcImprovementPct: number | null;
  readonly evaluations: readonly ObservedRunEvaluation[];
  readonly customerSavingsStatus: "UNMEASURED_UNTIL_CUSTOMER_RUN";
  readonly defaultPlatformCustomerSavingsStatus: "UNMEASURED_UNTIL_CUSTOMER_RUN";
  readonly achievedSavingsClaimed: false;
  readonly honesty: M318HonestyBlock;
}

export function canonicalJson(value: unknown): string {
  if (value === null || typeof value !== "object") {
    if (typeof value === "number" && !Number.isFinite(value)) return JSON.stringify(String(value));
    return JSON.stringify(value) ?? "null";
  }
  if (Array.isArray(value)) return "[" + value.map(canonicalJson).join(",") + "]";
  const rec = value as Record<string, unknown>;
  const keys = Object.keys(rec)
    .filter((k) => rec[k] !== undefined)
    .sort();
  return "{" + keys.map((k) => JSON.stringify(k) + ":" + canonicalJson(rec[k])).join(",") + "}";
}

export function sha256Hex(text: string): string {
  return createHash("sha256").update(text, "utf8").digest("hex");
}

function isNonEmptyString(v: unknown): v is string {
  return typeof v === "string" && v.trim().length > 0;
}

function isPositiveFinite(v: unknown): v is number {
  return typeof v === "number" && Number.isFinite(v) && v > 0;
}

function isNonNegativeFinite(v: unknown): v is number {
  return typeof v === "number" && Number.isFinite(v) && v >= 0;
}

function isPilotVertical(v: unknown): v is PilotVertical {
  return typeof v === "string" && (M318_VERTICALS as readonly string[]).includes(v);
}

function buildPipelineStages(includeVs: boolean): readonly PilotPipelineStage[] {
  return M318_PIPELINE_STAGE_NAMES.map((stage, i) => {
    const allowed = stage === "Proof" || stage === "Acceptance";
    return Object.freeze({
      order: i + 1,
      stage,
      virtualSiliconEvidenceAllowed: allowed,
      virtualSiliconEvidenceRequested: allowed && includeVs,
      virtualSiliconEvidenceOnly: true as const,
      virtualSiliconCanOverrideCpuGate: false as const,
    });
  });
}

/** Canonical SHA-256 over every contract field except pilotContractSha256. */
export function computePilotContractSha256(contract: Omit<PilotScopeContract, "pilotContractSha256">): string {
  const src = contract as unknown as Record<string, unknown>;
  const body: Record<string, unknown> = {};
  for (const k of Object.keys(src)) {
    if (k === "pilotContractSha256") continue;
    body[k] = src[k];
  }
  return sha256Hex(M318_CONTRACT + "\n" + canonicalJson(body));
}

function reject(reason: PilotScopeRejectionReason): PilotScopeResult {
  return { accepted: false, rejectionReason: reason, contract: null };
}

/**
 * Strictly fail-closed validator and pilot contract generator.
 * Rejection precedence: substrate, repeatability, improvement, independent
 * verifier, output parity, then identity/vertical/VS-option validity.
 */
export function buildPilotScopeContract(input: PilotScopeInput): PilotScopeResult {
  const raw = (input ?? {}) as unknown as Record<string, unknown>;

  if (raw.executionSubstrate !== "CPU_LIVE") return reject("REJECTED_NON_CPU_LIVE_SUBSTRATE");

  const runs = raw.minRepeatableRuns;
  if (typeof runs !== "number" || !Number.isInteger(runs) || runs < M318_MIN_REPEATABLE_RUNS_FLOOR) {
    return reject("REJECTED_INSUFFICIENT_REPEATABILITY_THRESHOLD");
  }

  const pct = raw.minNetVcImprovementPct;
  if (typeof pct !== "number" || !Number.isFinite(pct) || pct <= 0) {
    return reject("REJECTED_NON_POSITIVE_IMPROVEMENT_THRESHOLD");
  }

  if (raw.independentVerifierRequired !== true) return reject("REJECTED_MISSING_INDEPENDENT_VERIFIER_REQUIREMENT");
  if (raw.exactOutputParityRequired !== true) return reject("REJECTED_MISSING_OUTPUT_PARITY_REQUIREMENT");

  if (!isNonEmptyString(raw.pilotId) || !isNonEmptyString(raw.workloadFamily)) {
    return reject("REJECTED_INVALID_PILOT_IDENTITY");
  }
  if (!isPilotVertical(raw.vertical)) return reject("REJECTED_UNKNOWN_VERTICAL");
  if (typeof raw.includeOptionalVirtualSiliconEvidence !== "boolean") {
    return reject("REJECTED_INVALID_VIRTUAL_SILICON_OPTION");
  }

  const vertical = raw.vertical;
  const includeVs = raw.includeOptionalVirtualSiliconEvidence;
  const stageInfo = M318_VERTICAL_STAGE[vertical];
  const body: Omit<PilotScopeContract, "pilotContractSha256"> = {
    contract: M318_CONTRACT,
    milestone: M318_MILESTONE,
    pilotId: raw.pilotId.trim(),
    vertical,
    verticalStage: stageInfo.stage,
    verticalStageLabel: stageInfo.label,
    frontPageOwner: M318_FRONT_PAGE_OWNER,
    workloadFamily: raw.workloadFamily.trim(),
    executionSubstrate: "CPU_LIVE",
    acceptanceCriterion: M318_ACCEPTANCE_CRITERION,
    coreMetric: M318_CORE_METRIC,
    vcDefinition: M318_VC_DEFINITION,
    thresholds: {
      minRepeatableRuns: runs,
      exactOutputParityRequired: true,
      minNetVcImprovementPct: pct,
      independentVerifierRequired: true,
      independentVerifierMustDifferFromTenant: true,
      distinctRunIdsRequired: true,
      everyRunMustPass: true,
      executionSubstrate: "CPU_LIVE",
    },
    includeOptionalVirtualSiliconEvidence: includeVs,
    virtualSiliconPolicy: {
      status: "SIMULATION_ONLY",
      evidenceOnly: true,
      canOverrideCpuGate: false,
      allowedStages: ["Proof", "Acceptance"],
    },
    pipelineStages: buildPipelineStages(includeVs),
    pipelinePath: M318_PIPELINE_STAGE_NAMES.join(" -> "),
    customerSavingsStatus: "UNMEASURED_UNTIL_CUSTOMER_RUN",
    achievedSavingsClaimed: false,
    honesty: M318_HONESTY,
  };
  return {
    accepted: true,
    rejectionReason: null,
    contract: { ...body, pilotContractSha256: computePilotContractSha256(body) },
  };
}

/** True only if the contract is well-formed and its canonical digest recomputes exactly. */
export function verifyPilotScopeContract(contract: PilotScopeContract | null | undefined): boolean {
  if (!contract || typeof contract !== "object") return false;
  if (contract.contract !== M318_CONTRACT) return false;
  if (contract.executionSubstrate !== "CPU_LIVE") return false;
  if (contract.customerSavingsStatus !== "UNMEASURED_UNTIL_CUSTOMER_RUN") return false;
  if (typeof contract.pilotContractSha256 !== "string" || !/^[0-9a-f]{64}$/.test(contract.pilotContractSha256)) {
    return false;
  }
  const rebuilt = buildPilotScopeContract({
    pilotId: contract.pilotId,
    vertical: contract.vertical,
    workloadFamily: contract.workloadFamily,
    executionSubstrate: contract.executionSubstrate,
    minRepeatableRuns: contract.thresholds?.minRepeatableRuns,
    minNetVcImprovementPct: contract.thresholds?.minNetVcImprovementPct,
    independentVerifierRequired: contract.thresholds?.independentVerifierRequired,
    exactOutputParityRequired: contract.thresholds?.exactOutputParityRequired,
    includeOptionalVirtualSiliconEvidence: contract.includeOptionalVirtualSiliconEvidence,
  });
  if (!rebuilt.accepted) return false;
  return canonicalJson(rebuilt.contract) === canonicalJson(contract);
}

function evaluateRun(
  run: ObservedCpuLiveRun,
  index: number,
  contract: PilotScopeContract,
  tenantScope: string | null,
): ObservedRunEvaluation {
  const r = (run ?? {}) as unknown as Record<string, unknown>;
  const runId = typeof r.runId === "string" ? r.runId : null;
  const fail = (reason: PilotReadinessStatus): ObservedRunEvaluation => ({
    index,
    runId,
    accepted: false,
    rejectionReason: reason,
    baselineVc: null,
    candidateVc: null,
    netVcImprovementPct: null,
  });

  if (r.substrate !== "CPU_LIVE") return fail("REJECTED_NON_CPU_LIVE_SUBSTRATE");
  if (!isNonEmptyString(r.runId) || !isNonEmptyString(r.pilotId) || !isNonEmptyString(r.tenantId)) {
    return fail("REJECTED_SCOPE_MISMATCH");
  }
  if (r.pilotId !== contract.pilotId) return fail("REJECTED_SCOPE_MISMATCH");
  if (tenantScope !== null && r.tenantId !== tenantScope) return fail("REJECTED_SCOPE_MISMATCH");
  if (r.outputParityVerified !== true) return fail("REJECTED_OUTPUT_PARITY_FAILED");
  if (!isNonEmptyString(r.independentVerifierId) || r.independentVerifierId.trim() === (r.tenantId as string).trim()) {
    return fail("REJECTED_MISSING_INDEPENDENT_VERIFIER");
  }
  if (
    !isNonNegativeFinite(r.baselineVerifiedUsefulOutcomes) ||
    !isNonNegativeFinite(r.candidateVerifiedUsefulOutcomes) ||
    !isPositiveFinite(r.baselineTotalComputeCost) ||
    !isPositiveFinite(r.candidateTotalComputeCost)
  ) {
    return fail("REJECTED_INVALID_METRICS");
  }
  const baselineVc = (r.baselineVerifiedUsefulOutcomes as number) / (r.baselineTotalComputeCost as number);
  const candidateVc = (r.candidateVerifiedUsefulOutcomes as number) / (r.candidateTotalComputeCost as number);
  if (!(baselineVc > 0) || !Number.isFinite(candidateVc)) return fail("REJECTED_INVALID_METRICS");
  const netVcImprovementPct = (candidateVc / baselineVc - 1) * 100;
  const accepted = netVcImprovementPct > 0 && netVcImprovementPct >= contract.thresholds.minNetVcImprovementPct;
  return {
    index,
    runId,
    accepted,
    rejectionReason: accepted ? null : "REJECTED_NET_VC_IMPROVEMENT_BELOW_THRESHOLD",
    baselineVc,
    candidateVc,
    netVcImprovementPct,
  };
}

/**
 * Fail-closed pilot readiness evaluator over supplied observed CPU_LIVE runs.
 * The verdict is scoped strictly to the supplied runs and never mutates the
 * platform default customerSavingsStatus "UNMEASURED_UNTIL_CUSTOMER_RUN".
 */
export function evaluatePilotReadiness(
  contract: PilotScopeContract | null | undefined,
  observedCpuLiveRuns: readonly ObservedCpuLiveRun[] | null | undefined,
): PilotReadinessResult {
  const runs = Array.isArray(observedCpuLiveRuns) ? observedCpuLiveRuns : [];
  const base = {
    contract: M318_CONTRACT,
    observedRunCount: runs.length,
    customerSavingsStatus: "UNMEASURED_UNTIL_CUSTOMER_RUN" as const,
    defaultPlatformCustomerSavingsStatus: "UNMEASURED_UNTIL_CUSTOMER_RUN" as const,
    achievedSavingsClaimed: false as const,
    honesty: M318_HONESTY,
  };
  if (!contract || !verifyPilotScopeContract(contract)) {
    return {
      ...base,
      pilotId: null,
      pilotContractSha256: null,
      readinessStatus: "REJECTED_INVALID_PILOT_CONTRACT",
      readyForCustomerAcceptanceSignOff: false,
      scopeNote: "Pilot contract missing, malformed, or digest mismatch; fail closed.",
      distinctAcceptedRunCount: 0,
      minObservedNetVcImprovementPct: null,
      evaluations: [],
    };
  }

  const evaluations: ObservedRunEvaluation[] = [];
  let tenantScope: string | null = null;
  for (let i = 0; i < runs.length; i++) {
    const ev = evaluateRun(runs[i], i, contract, tenantScope);
    evaluations.push(ev);
    if (ev.accepted && tenantScope === null) {
      const t = (runs[i] as unknown as Record<string, unknown>).tenantId;
      tenantScope = typeof t === "string" ? t : null;
    }
  }

  const finish = (
    status: PilotReadinessStatus,
    note: string,
    distinct: number,
    minPct: number | null,
  ): PilotReadinessResult => ({
    ...base,
    pilotId: contract.pilotId,
    pilotContractSha256: contract.pilotContractSha256,
    readinessStatus: status,
    readyForCustomerAcceptanceSignOff: status === "READY_FOR_CUSTOMER_ACCEPTANCE_SIGN_OFF",
    scopeNote: note,
    distinctAcceptedRunCount: distinct,
    minObservedNetVcImprovementPct: minPct,
    evaluations,
  });

  const firstRejected = evaluations.find((e) => !e.accepted);
  const acceptedIds = new Set(evaluations.filter((e) => e.accepted && e.runId !== null).map((e) => e.runId as string));
  const distinct = acceptedIds.size;

  if (firstRejected) {
    return finish(
      firstRejected.rejectionReason ?? "REJECTED_INVALID_METRICS",
      "At least one supplied run failed a CPU_LIVE acceptance threshold; fail closed.",
      distinct,
      null,
    );
  }
  if (runs.length === 0) {
    return finish("AWAITING_CUSTOMER_CPU_LIVE_RUN", "No customer CPU_LIVE runs supplied; awaiting customer run.", 0, null);
  }
  if (distinct < contract.thresholds.minRepeatableRuns) {
    return finish(
      "INCOMPLETE_NEEDS_REPEATABLE_SECOND_RUN",
      "Fewer distinct CPU_LIVE runs than minRepeatableRuns; a repeatable run is still required.",
      distinct,
      null,
    );
  }
  const pcts = evaluations.map((e) => e.netVcImprovementPct).filter((p): p is number => p !== null);
  return finish(
    "READY_FOR_CUSTOMER_ACCEPTANCE_SIGN_OFF",
    "Scoped only to the supplied runs; platform default remains UNMEASURED_UNTIL_CUSTOMER_RUN until customer acceptance.",
    distinct,
    pcts.length > 0 ? Math.min(...pcts) : null,
  );
}

export interface M318ReferencePilot {
  readonly vertical: PilotVertical;
  readonly verticalStage: 1 | 2 | 3;
  readonly accepted: boolean;
  readonly pilotId: string | null;
  readonly executionSubstrate: string | null;
  readonly pilotContractSha256: string | null;
  readonly contract: PilotScopeContract | null;
}

export interface M318AdversarialProbe {
  readonly probeId: string;
  readonly expected: PilotScopeRejectionReason;
  readonly accepted: boolean;
  readonly rejectionReason: PilotScopeRejectionReason | null;
  readonly passed: boolean;
}

export interface M318ReadinessSelfTest {
  readonly caseId: string;
  readonly label: typeof M318_SELF_TEST_LABEL;
  readonly expected: PilotReadinessStatus;
  readonly readinessStatus: PilotReadinessStatus;
  readonly passed: boolean;
  readonly customerSavingsStatus: "UNMEASURED_UNTIL_CUSTOMER_RUN";
}

export interface M318CommercialPilotScopingReport {
  readonly contract: typeof M318_CONTRACT;
  readonly milestone: typeof M318_MILESTONE;
  readonly acceptanceCriterion: typeof M318_ACCEPTANCE_CRITERION;
  readonly coreMetric: typeof M318_CORE_METRIC;
  readonly vcDefinition: typeof M318_VC_DEFINITION;
  readonly frontPageOwner: typeof M318_FRONT_PAGE_OWNER;
  readonly referencePilots: readonly M318ReferencePilot[];
  readonly adversarialProbes: readonly M318AdversarialProbe[];
  readonly adversarialAllRejected: boolean;
  readonly readinessSelfTests: readonly M318ReadinessSelfTest[];
  readonly readinessSelfTestsAllPassed: boolean;
  readonly realCustomerRunCount: 0;
  readonly customerSavingsStatus: "UNMEASURED_UNTIL_CUSTOMER_RUN";
  readonly honesty: M318HonestyBlock;
  readonly m318PilotScopingManifestSha256: string;
}

export const M318_REFERENCE_INPUTS: readonly PilotScopeInput[] = Object.freeze([
  Object.freeze({
    pilotId: "pilot-stage1-compute-silicon-tiled-gemm",
    vertical: "compute-silicon",
    workloadFamily: "cpu_live_tiled_gemm_f64",
    executionSubstrate: "CPU_LIVE",
    minRepeatableRuns: 2,
    minNetVcImprovementPct: 5,
    independentVerifierRequired: true,
    exactOutputParityRequired: true,
    includeOptionalVirtualSiliconEvidence: true,
  }),
  Object.freeze({
    pilotId: "pilot-stage2-telemetry-governance-stream-codec",
    vertical: "telemetry-governance",
    workloadFamily: "cpu_live_streaming_rle_delta_codec",
    executionSubstrate: "CPU_LIVE",
    minRepeatableRuns: 3,
    minNetVcImprovementPct: 2,
    independentVerifierRequired: true,
    exactOutputParityRequired: true,
    includeOptionalVirtualSiliconEvidence: false,
  }),
  Object.freeze({
    pilotId: "pilot-stage3-physical-ai-robotics-graph-planning",
    vertical: "physical-ai-robotics",
    workloadFamily: "cpu_live_graph_dijkstra_csr",
    executionSubstrate: "CPU_LIVE",
    minRepeatableRuns: 2,
    minNetVcImprovementPct: 5,
    independentVerifierRequired: true,
    exactOutputParityRequired: true,
    includeOptionalVirtualSiliconEvidence: true,
  }),
]);

export function buildM318AdversarialInputs(): readonly { readonly probeId: string; readonly expected: PilotScopeRejectionReason; readonly input: PilotScopeInput }[] {
  const base = M318_REFERENCE_INPUTS[0];
  return [
    {
      probeId: "simulationOnlySubstrate",
      expected: "REJECTED_NON_CPU_LIVE_SUBSTRATE",
      input: { ...base, executionSubstrate: "SIMULATION_ONLY" },
    },
    {
      probeId: "gpuSubstrate",
      expected: "REJECTED_NON_CPU_LIVE_SUBSTRATE",
      input: { ...base, executionSubstrate: "GPU" },
    },
    {
      probeId: "singleRunThreshold",
      expected: "REJECTED_INSUFFICIENT_REPEATABILITY_THRESHOLD",
      input: { ...base, minRepeatableRuns: 1 },
    },
    {
      probeId: "zeroImprovementThreshold",
      expected: "REJECTED_NON_POSITIVE_IMPROVEMENT_THRESHOLD",
      input: { ...base, minNetVcImprovementPct: 0 },
    },
    {
      probeId: "independentVerifierWaived",
      expected: "REJECTED_MISSING_INDEPENDENT_VERIFIER_REQUIREMENT",
      input: { ...base, independentVerifierRequired: false },
    },
    {
      probeId: "outputParityWaived",
      expected: "REJECTED_MISSING_OUTPUT_PARITY_REQUIREMENT",
      input: { ...base, exactOutputParityRequired: false },
    },
  ];
}

function selfTestRun(contract: PilotScopeContract, runId: string, overrides: Partial<Record<keyof ObservedCpuLiveRun, unknown>> = {}): ObservedCpuLiveRun {
  return {
    runId,
    pilotId: contract.pilotId,
    tenantId: "self-test-tenant",
    substrate: "CPU_LIVE",
    outputParityVerified: true,
    independentVerifierId: "self-test-independent-verifier",
    baselineVerifiedUsefulOutcomes: 100,
    candidateVerifiedUsefulOutcomes: 100,
    baselineTotalComputeCost: 1000,
    candidateTotalComputeCost: 800,
    ...(overrides as Partial<ObservedCpuLiveRun>),
  };
}

export function buildM318ReadinessSelfTests(contract: PilotScopeContract): readonly {
  readonly caseId: string;
  readonly expected: PilotReadinessStatus;
  readonly runs: readonly ObservedCpuLiveRun[];
  readonly contract: PilotScopeContract | null;
}[] {
  return [
    { caseId: "zeroRuns", expected: "AWAITING_CUSTOMER_CPU_LIVE_RUN", runs: [], contract },
    { caseId: "oneRun", expected: "INCOMPLETE_NEEDS_REPEATABLE_SECOND_RUN", runs: [selfTestRun(contract, "r1")], contract },
    {
      caseId: "duplicateRunId",
      expected: "INCOMPLETE_NEEDS_REPEATABLE_SECOND_RUN",
      runs: [selfTestRun(contract, "r1"), selfTestRun(contract, "r1")],
      contract,
    },
    {
      caseId: "twoDistinctRunsPass",
      expected: "READY_FOR_CUSTOMER_ACCEPTANCE_SIGN_OFF",
      runs: [selfTestRun(contract, "r1"), selfTestRun(contract, "r2", { candidateTotalComputeCost: 750 })],
      contract,
    },
    {
      caseId: "parityFailed",
      expected: "REJECTED_OUTPUT_PARITY_FAILED",
      runs: [selfTestRun(contract, "r1"), selfTestRun(contract, "r2", { outputParityVerified: false })],
      contract,
    },
    {
      caseId: "parityMissing",
      expected: "REJECTED_OUTPUT_PARITY_FAILED",
      runs: [selfTestRun(contract, "r1"), selfTestRun(contract, "r2", { outputParityVerified: undefined })],
      contract,
    },
    {
      caseId: "vcRegression",
      expected: "REJECTED_NET_VC_IMPROVEMENT_BELOW_THRESHOLD",
      runs: [selfTestRun(contract, "r1"), selfTestRun(contract, "r2", { candidateTotalComputeCost: 1200 })],
      contract,
    },
    {
      caseId: "noImprovement",
      expected: "REJECTED_NET_VC_IMPROVEMENT_BELOW_THRESHOLD",
      runs: [selfTestRun(contract, "r1"), selfTestRun(contract, "r2", { candidateTotalComputeCost: 1000 })],
      contract,
    },
    {
      caseId: "belowContractThreshold",
      expected: "REJECTED_NET_VC_IMPROVEMENT_BELOW_THRESHOLD",
      runs: [selfTestRun(contract, "r1"), selfTestRun(contract, "r2", { candidateTotalComputeCost: 980 })],
      contract,
    },
    {
      caseId: "simulationOnlyRun",
      expected: "REJECTED_NON_CPU_LIVE_SUBSTRATE",
      runs: [selfTestRun(contract, "r1"), selfTestRun(contract, "r2", { substrate: "SIMULATION_ONLY" })],
      contract,
    },
    {
      caseId: "selfVerified",
      expected: "REJECTED_MISSING_INDEPENDENT_VERIFIER",
      runs: [selfTestRun(contract, "r1"), selfTestRun(contract, "r2", { independentVerifierId: "self-test-tenant" })],
      contract,
    },
    {
      caseId: "missingVerifier",
      expected: "REJECTED_MISSING_INDEPENDENT_VERIFIER",
      runs: [selfTestRun(contract, "r1"), selfTestRun(contract, "r2", { independentVerifierId: "" })],
      contract,
    },
    {
      caseId: "scopeMismatch",
      expected: "REJECTED_SCOPE_MISMATCH",
      runs: [selfTestRun(contract, "r1"), selfTestRun(contract, "r2", { pilotId: "other-pilot" })],
      contract,
    },
    {
      caseId: "tenantMismatch",
      expected: "REJECTED_SCOPE_MISMATCH",
      runs: [selfTestRun(contract, "r1"), selfTestRun(contract, "r2", { tenantId: "other-tenant" })],
      contract,
    },
    {
      caseId: "invalidMetrics",
      expected: "REJECTED_INVALID_METRICS",
      runs: [selfTestRun(contract, "r1"), selfTestRun(contract, "r2", { candidateTotalComputeCost: 0 })],
      contract,
    },
    {
      caseId: "tamperedContractDigest",
      expected: "REJECTED_INVALID_PILOT_CONTRACT",
      runs: [selfTestRun(contract, "r1"), selfTestRun(contract, "r2")],
      contract: { ...contract, pilotContractSha256: "0".repeat(64) },
    },
  ];
}

export function buildM318CommercialPilotScopingReport(): M318CommercialPilotScopingReport {
  const referencePilots: M318ReferencePilot[] = M318_REFERENCE_INPUTS.map((input) => {
    const r = buildPilotScopeContract(input);
    const v = input.vertical as PilotVertical;
    return {
      vertical: v,
      verticalStage: M318_VERTICAL_STAGE[v].stage,
      accepted: r.accepted,
      pilotId: r.contract ? r.contract.pilotId : null,
      executionSubstrate: r.contract ? r.contract.executionSubstrate : null,
      pilotContractSha256: r.contract ? r.contract.pilotContractSha256 : null,
      contract: r.contract,
    };
  });

  const adversarialProbes: M318AdversarialProbe[] = buildM318AdversarialInputs().map((p) => {
    const r = buildPilotScopeContract(p.input);
    return {
      probeId: p.probeId,
      expected: p.expected,
      accepted: r.accepted,
      rejectionReason: r.rejectionReason,
      passed: !r.accepted && r.rejectionReason === p.expected && r.contract === null,
    };
  });

  const stage1 = referencePilots[0].contract;
  const readinessSelfTests: M318ReadinessSelfTest[] = stage1
    ? buildM318ReadinessSelfTests(stage1).map((c) => {
        const r = evaluatePilotReadiness(c.contract, c.runs);
        return {
          caseId: c.caseId,
          label: M318_SELF_TEST_LABEL,
          expected: c.expected,
          readinessStatus: r.readinessStatus,
          passed: r.readinessStatus === c.expected && r.customerSavingsStatus === "UNMEASURED_UNTIL_CUSTOMER_RUN",
          customerSavingsStatus: r.customerSavingsStatus,
        };
      })
    : [];

  const body = {
    contract: M318_CONTRACT,
    milestone: M318_MILESTONE,
    acceptanceCriterion: M318_ACCEPTANCE_CRITERION,
    coreMetric: M318_CORE_METRIC,
    vcDefinition: M318_VC_DEFINITION,
    frontPageOwner: M318_FRONT_PAGE_OWNER,
    referencePilots,
    adversarialProbes,
    adversarialAllRejected: adversarialProbes.every((p) => p.passed),
    readinessSelfTests,
    readinessSelfTestsAllPassed: readinessSelfTests.length > 0 && readinessSelfTests.every((t) => t.passed),
    realCustomerRunCount: 0 as const,
    customerSavingsStatus: "UNMEASURED_UNTIL_CUSTOMER_RUN" as const,
    honesty: M318_HONESTY,
  };
  return { ...body, m318PilotScopingManifestSha256: sha256Hex(canonicalJson(body)) };
}
