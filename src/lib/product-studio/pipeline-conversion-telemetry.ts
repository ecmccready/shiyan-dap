/**
 * M322: End-to-End Commercial Pipeline Conversion Telemetry.
 * PR 15 of 20 in the M308-M327 sequential additive rollout (completing Pass 3).
 *
 * A deterministic, fail-closed engine that tracks stage readiness, transition
 * invariants, and real commercial blockers across the 7-stage customer pipeline:
 *   Commercial Entry -> Workspace A -> Workbench B -> Proof -> Acceptance
 *   -> Paid Conversion -> Workspace A Re-entry
 *
 * Composes live origin/main modules: M298/M308 fail-closed CPU_LIVE gate,
 * M311 12-class calibration guard (read-only), M312 customer-run evidence
 * bridge, M318 commercial pilot scoping engine, and M319 verifiable acceptance
 * dossier exporter. Never fabricates customer counts, revenue, or conversion
 * rates: the live platform has zero real customer runs.
 */
import { createHash } from "node:crypto";
import { buildComputeProductViewModel } from "./compute-product-view-model";
import {
  M312_ACCEPTANCE_CRITERION,
  M312_MIN_DISTINCT_VERIFIED_RUNS,
  buildM312CustomerRunEvidenceBridgeReport,
  buildM312SelfTestFixtures,
  ingestCustomerRunBundles,
} from "./customer-run-evidence-bridge";
import {
  M318_ACCEPTANCE_CRITERION,
  M318_PIPELINE_STAGE_NAMES,
  buildM318CommercialPilotScopingReport,
} from "./commercial-pilot-scoping-engine";
import {
  M319_ACCEPTANCE_CRITERION,
  buildM319AcceptanceDossierReport,
  exportAcceptanceDossier,
  verifyAcceptanceDossier,
} from "./verifiable-acceptance-dossier-exporter";
import { buildM311CpuLiveBatch2Manifest } from "../multiscale-chip/cpu-live-workload-classes-batch2";

export const M322_CONTRACT = "aethel.product-studio.pipeline-conversion-telemetry/1" as const;
export const M322_MILESTONE = "M322" as const;
export const M322_PR_POSITION = "PR 15 of 20" as const;
export const M322_SEQUENCE = "M308-M327" as const;
export const M322_ACCEPTANCE_CRITERION =
  "demonstrate repeatable, independently verified net compute improvement" as const;
export const M322_SELF_TEST_LABEL = "CONTRACT_SELF_TEST_FIXTURE_NOT_CUSTOMER_DATA" as const;
export const M322_MIN_REPEATABLE_CPU_LIVE_RUNS = 2 as const;
export const M322_HONESTY_FOOTER =
  'CPU is the sole live customer execution substrate · GPU/TPU NOT_AVAILABLE · Virtual Silicon SIMULATION_ONLY · 4D-SCP STUB_ONLY · Physical chip NOT_ESTABLISHED · Acquisition gate LOCKED (0 of 5) · Physical board remains "needs real board".' as const;

// ---------------------------------------------------------------------------
// Stages
// ---------------------------------------------------------------------------

export type PipelineStageId =
  | "COMMERCIAL_ENTRY"
  | "WORKSPACE_A"
  | "WORKBENCH_B"
  | "PROOF"
  | "ACCEPTANCE"
  | "PAID_CONVERSION"
  | "WORKSPACE_A_REENTRY";

export type PipelineStageLabel =
  | "Commercial Entry"
  | "Workspace A"
  | "Workbench B"
  | "Proof"
  | "Acceptance"
  | "Paid Conversion"
  | "Workspace A Re-entry";

export interface PipelineStageDefinition {
  readonly order: 1 | 2 | 3 | 4 | 5 | 6 | 7;
  readonly stageId: PipelineStageId;
  readonly label: PipelineStageLabel;
  readonly virtualSiliconEvidenceAllowed: boolean;
  readonly virtualSiliconSubstrate: "SIMULATION_ONLY" | null;
  readonly virtualSiliconEvidenceOnly: true;
  readonly virtualSiliconCanOverrideCpuGate: false;
  readonly entryRequirement: string;
}

export const M322_PIPELINE_STAGES: readonly PipelineStageDefinition[] = Object.freeze([
  Object.freeze({
    order: 1 as const,
    stageId: "COMMERCIAL_ENTRY" as const,
    label: "Commercial Entry" as const,
    virtualSiliconEvidenceAllowed: false,
    virtualSiliconSubstrate: null,
    virtualSiliconEvidenceOnly: true as const,
    virtualSiliconCanOverrideCpuGate: false as const,
    entryRequirement: "Prospect arrives at the Compute/Silicon commercial entry.",
  }),
  Object.freeze({
    order: 2 as const,
    stageId: "WORKSPACE_A" as const,
    label: "Workspace A" as const,
    virtualSiliconEvidenceAllowed: false,
    virtualSiliconSubstrate: null,
    virtualSiliconEvidenceOnly: true as const,
    virtualSiliconCanOverrideCpuGate: false as const,
    entryRequirement: "Sequential step from Commercial Entry.",
  }),
  Object.freeze({
    order: 3 as const,
    stageId: "WORKBENCH_B" as const,
    label: "Workbench B" as const,
    virtualSiliconEvidenceAllowed: false,
    virtualSiliconSubstrate: null,
    virtualSiliconEvidenceOnly: true as const,
    virtualSiliconCanOverrideCpuGate: false as const,
    entryRequirement: "Sequential step from Workspace A.",
  }),
  Object.freeze({
    order: 4 as const,
    stageId: "PROOF" as const,
    label: "Proof" as const,
    virtualSiliconEvidenceAllowed: true,
    virtualSiliconSubstrate: "SIMULATION_ONLY" as const,
    virtualSiliconEvidenceOnly: true as const,
    virtualSiliconCanOverrideCpuGate: false as const,
    entryRequirement: "Sequential step from Workbench B; Virtual Silicon may be attached as added SIMULATION_ONLY evidence only.",
  }),
  Object.freeze({
    order: 5 as const,
    stageId: "ACCEPTANCE" as const,
    label: "Acceptance" as const,
    virtualSiliconEvidenceAllowed: true,
    virtualSiliconSubstrate: "SIMULATION_ONLY" as const,
    virtualSiliconEvidenceOnly: true as const,
    virtualSiliconCanOverrideCpuGate: false as const,
    entryRequirement:
      "Sequential step from Proof; explicit cpuLiveGatePassed === true and at least 2 repeatable, independently verified CPU_LIVE customer runs.",
  }),
  Object.freeze({
    order: 6 as const,
    stageId: "PAID_CONVERSION" as const,
    label: "Paid Conversion" as const,
    virtualSiliconEvidenceAllowed: false,
    virtualSiliconSubstrate: null,
    virtualSiliconEvidenceOnly: true as const,
    virtualSiliconCanOverrideCpuGate: false as const,
    entryRequirement: "Sequential step from Acceptance; verified dossier seal and buyer sign-off.",
  }),
  Object.freeze({
    order: 7 as const,
    stageId: "WORKSPACE_A_REENTRY" as const,
    label: "Workspace A Re-entry" as const,
    virtualSiliconEvidenceAllowed: false,
    virtualSiliconSubstrate: null,
    virtualSiliconEvidenceOnly: true as const,
    virtualSiliconCanOverrideCpuGate: false as const,
    entryRequirement: "Sequential step from Paid Conversion; customer returns to Workspace A.",
  }),
]);

export const M322_PIPELINE_STAGE_IDS: readonly PipelineStageId[] = Object.freeze(
  M322_PIPELINE_STAGES.map((s) => s.stageId),
);

export type PipelinePosition = "NOT_STARTED" | PipelineStageId;

function stageIndex(id: unknown): number {
  return M322_PIPELINE_STAGE_IDS.findIndex((s) => s === id);
}

function stageDefinition(id: PipelineStageId): PipelineStageDefinition {
  const d = M322_PIPELINE_STAGES[stageIndex(id)];
  return d;
}

// ---------------------------------------------------------------------------
// Honesty
// ---------------------------------------------------------------------------

export interface M322HonestyBlock {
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

export const M322_HONESTY: M322HonestyBlock = Object.freeze({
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

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

export function canonicalJson(value: unknown): string {
  if (value === null || typeof value !== "object") {
    if (typeof value === "number" && !Number.isFinite(value)) return JSON.stringify(String(value));
    return JSON.stringify(value) ?? "null";
  }
  if (Array.isArray(value)) return "[" + value.map((v) => canonicalJson(v)).join(",") + "]";
  const rec = value as Record<string, unknown>;
  const keys = Object.keys(rec)
    .filter((k) => rec[k] !== undefined)
    .sort();
  return "{" + keys.map((k) => JSON.stringify(k) + ":" + canonicalJson(rec[k])).join(",") + "}";
}

export function sha256Hex(text: string): string {
  return createHash("sha256").update(text, "utf8").digest("hex");
}

function isRecord(v: unknown): v is Record<string, unknown> {
  return typeof v === "object" && v !== null && !Array.isArray(v);
}

function deepFreeze<T>(value: T): T {
  if (value !== null && typeof value === "object" && !Object.isFrozen(value)) {
    Object.freeze(value);
    for (const k of Object.keys(value as Record<string, unknown>)) {
      deepFreeze((value as Record<string, unknown>)[k]);
    }
  }
  return value;
}

// ---------------------------------------------------------------------------
// Transition checker
// ---------------------------------------------------------------------------

export type PipelineTransitionRejectionCode =
  | "REJECTED_MALFORMED_STATE"
  | "REJECTED_UNKNOWN_TARGET_STAGE"
  | "REJECTED_VS_OVERRIDE_FORBIDDEN"
  | "REJECTED_VS_EVIDENCE_NOT_SIMULATION_ONLY"
  | "REJECTED_VS_STAGE_BOUNDARY_VIOLATION"
  | "REJECTED_PIPELINE_ALREADY_COMPLETE"
  | "REJECTED_STAGE_SKIP_NOT_ALLOWED"
  | "REJECTED_MISSING_CPU_LIVE_PROOF"
  | "REJECTED_MISSING_ACCEPTANCE_SIGN_OFF";

export interface PipelineTransitionState {
  readonly currentStage: PipelinePosition;
  readonly completedStages?: readonly PipelineStageId[];
}

/**
 * Unknown-tolerant evidence so malformed or adversarial inputs are rejected
 * fail-closed rather than trusted by the type system. Only strict === true /
 * finite integer values satisfy a gate; omitted values never default to pass.
 */
export interface PipelineTransitionEvidence {
  readonly cpuLiveGatePassed?: unknown;
  readonly verifiedRepeatableCpuLiveRunCount?: unknown;
  readonly dossierSealVerified?: unknown;
  readonly buyerSignOff?: unknown;
  readonly virtualSiliconEvidence?: unknown;
  readonly fixtureLabel?: string;
}

export interface PipelineTransitionResult {
  readonly accepted: boolean;
  readonly fromStage: string | null;
  readonly targetStage: string | null;
  readonly expectedNextStage: PipelineStageId | null;
  readonly rejectionCode: PipelineTransitionRejectionCode | null;
  readonly rejectionDetail: string | null;
  readonly virtualSiliconEvidenceAttached: boolean;
  readonly nextState: { readonly currentStage: PipelineStageId; readonly completedStages: readonly PipelineStageId[] } | null;
}

function reject(
  fromStage: string | null,
  targetStage: string | null,
  expectedNextStage: PipelineStageId | null,
  code: PipelineTransitionRejectionCode,
  detail: string,
  vsAttached: boolean,
): PipelineTransitionResult {
  return {
    accepted: false,
    fromStage,
    targetStage,
    expectedNextStage,
    rejectionCode: code,
    rejectionDetail: detail,
    virtualSiliconEvidenceAttached: vsAttached,
    nextState: null,
  };
}

/**
 * Fail-closed pipeline transition checker. Evaluation order:
 *  1. malformed state / unknown target
 *  2. Virtual Silicon override claim (forbidden on every stage)
 *  3. Virtual Silicon not SIMULATION_ONLY / not evidence-only
 *  4. Virtual Silicon attached to a stage other than PROOF or ACCEPTANCE
 *  5. sequential progression (no skipping, no backward moves)
 *  6. ACCEPTANCE requires cpuLiveGatePassed === true and >= 2 verified CPU_LIVE runs
 *  7. PAID_CONVERSION requires verified dossier seal and buyer sign-off
 */
export function evaluatePipelineStageTransition(
  state: unknown,
  targetStage: unknown,
  evidence: unknown,
): PipelineTransitionResult {
  const ev: Record<string, unknown> = isRecord(evidence) ? evidence : {};
  const targetLabel = typeof targetStage === "string" ? targetStage : null;

  // Virtual Silicon attachment parsing (fail-closed: malformed VS blocks count as attached claims).
  const vsRaw = ev.virtualSiliconEvidence;
  const vsPresent = vsRaw !== undefined && vsRaw !== null;
  const vsAttached = vsPresent && !(isRecord(vsRaw) && vsRaw.attached === false);
  const vsOverrideClaimed = vsPresent && (!isRecord(vsRaw) || vsRaw.canOverrideCpuGate !== false);
  const vsNotSimulation =
    vsAttached && (!isRecord(vsRaw) || vsRaw.substrate !== "SIMULATION_ONLY" || vsRaw.evidenceOnly !== true);

  if (!isRecord(state) || typeof state.currentStage !== "string") {
    return reject(null, targetLabel, null, "REJECTED_MALFORMED_STATE", "state.currentStage missing or not a string", vsAttached);
  }
  const from = state.currentStage;
  const fromIdx = from === "NOT_STARTED" ? -1 : stageIndex(from);
  if (from !== "NOT_STARTED" && fromIdx < 0) {
    return reject(from, targetLabel, null, "REJECTED_MALFORMED_STATE", "state.currentStage is not a canonical pipeline stage", vsAttached);
  }
  if (state.completedStages !== undefined) {
    const done = state.completedStages;
    const consistent =
      Array.isArray(done) &&
      done.length === fromIdx + 1 &&
      done.every((s, i) => s === M322_PIPELINE_STAGE_IDS[i]);
    if (!consistent) {
      return reject(from, targetLabel, null, "REJECTED_MALFORMED_STATE", "completedStages is not the canonical prefix ending at currentStage", vsAttached);
    }
  }

  const tIdx = stageIndex(targetStage);
  if (tIdx < 0) {
    return reject(from, targetLabel, null, "REJECTED_UNKNOWN_TARGET_STAGE", "targetStage is not a canonical pipeline stage", vsAttached);
  }
  const target = M322_PIPELINE_STAGE_IDS[tIdx];
  const expectedNext: PipelineStageId | null =
    fromIdx + 1 < M322_PIPELINE_STAGE_IDS.length ? M322_PIPELINE_STAGE_IDS[fromIdx + 1] : null;

  if (vsOverrideClaimed) {
    return reject(from, target, expectedNext, "REJECTED_VS_OVERRIDE_FORBIDDEN", "Virtual Silicon evidence claims or fails to deny canOverrideCpuGate; Virtual Silicon can never override the CPU_LIVE gate", vsAttached);
  }
  if (vsNotSimulation) {
    return reject(from, target, expectedNext, "REJECTED_VS_EVIDENCE_NOT_SIMULATION_ONLY", "Virtual Silicon evidence must be substrate SIMULATION_ONLY with evidenceOnly === true", vsAttached);
  }
  if (vsAttached && stageDefinition(target).virtualSiliconEvidenceAllowed !== true) {
    return reject(from, target, expectedNext, "REJECTED_VS_STAGE_BOUNDARY_VIOLATION", "Virtual Silicon evidence is allowed only on Proof and Acceptance", vsAttached);
  }

  if (expectedNext === null) {
    return reject(from, target, null, "REJECTED_PIPELINE_ALREADY_COMPLETE", "Workspace A Re-entry is the final stage of this pipeline loop", vsAttached);
  }
  if (target !== expectedNext) {
    return reject(from, target, expectedNext, "REJECTED_STAGE_SKIP_NOT_ALLOWED", "Pipeline progression is strictly sequential; expected next stage " + expectedNext, vsAttached);
  }

  if (target === "ACCEPTANCE") {
    const gate = ev.cpuLiveGatePassed === true;
    const runs = ev.verifiedRepeatableCpuLiveRunCount;
    const runsOk =
      typeof runs === "number" && Number.isInteger(runs) && runs >= M322_MIN_REPEATABLE_CPU_LIVE_RUNS;
    if (!gate || !runsOk) {
      const why = !gate
        ? "cpuLiveGatePassed is not explicitly true"
        : "fewer than " + M322_MIN_REPEATABLE_CPU_LIVE_RUNS + " repeatable verified CPU_LIVE runs";
      return reject(from, target, expectedNext, "REJECTED_MISSING_CPU_LIVE_PROOF", why, vsAttached);
    }
  }

  if (target === "PAID_CONVERSION") {
    if (ev.dossierSealVerified !== true || ev.buyerSignOff !== true) {
      const why =
        ev.dossierSealVerified !== true
          ? "acceptance dossier seal is not verified"
          : "buyer acceptance sign-off is missing";
      return reject(from, target, expectedNext, "REJECTED_MISSING_ACCEPTANCE_SIGN_OFF", why, vsAttached);
    }
  }

  return {
    accepted: true,
    fromStage: from,
    targetStage: target,
    expectedNextStage: expectedNext,
    rejectionCode: null,
    rejectionDetail: null,
    virtualSiliconEvidenceAttached: vsAttached,
    nextState: {
      currentStage: target,
      completedStages: M322_PIPELINE_STAGE_IDS.slice(0, tIdx + 1),
    },
  };
}

// ---------------------------------------------------------------------------
// Self-test fixture and adversarial probes
// ---------------------------------------------------------------------------

export interface PipelineWalkStep {
  readonly step: number;
  readonly fromStage: string | null;
  readonly targetStage: string | null;
  readonly accepted: boolean;
  readonly rejectionCode: PipelineTransitionRejectionCode | null;
  readonly virtualSiliconEvidenceAttached: boolean;
}

export interface PipelineWalkResult {
  readonly label: typeof M322_SELF_TEST_LABEL;
  readonly steps: readonly PipelineWalkStep[];
  readonly finalStage: string | null;
  readonly allAccepted: boolean;
  readonly visitedAllSevenStagesInOrder: boolean;
}

const FIXTURE_VS = Object.freeze({
  attached: true,
  substrate: "SIMULATION_ONLY",
  evidenceOnly: true,
  canOverrideCpuGate: false,
});

/** Full satisfying evidence for the contract self-test fixture (NOT customer data). */
export function buildM322SelfTestEvidence(target: PipelineStageId): PipelineTransitionEvidence {
  return {
    cpuLiveGatePassed: true,
    verifiedRepeatableCpuLiveRunCount: 2,
    dossierSealVerified: true,
    buyerSignOff: true,
    virtualSiliconEvidence:
      target === "PROOF" || target === "ACCEPTANCE" ? { ...FIXTURE_VS } : undefined,
    fixtureLabel: M322_SELF_TEST_LABEL,
  };
}

export function runM322FullPipelineSelfTest(): PipelineWalkResult {
  let state: PipelineTransitionState = { currentStage: "NOT_STARTED", completedStages: [] };
  const steps: PipelineWalkStep[] = [];
  M322_PIPELINE_STAGE_IDS.forEach((target, i) => {
    const r = evaluatePipelineStageTransition(state, target, buildM322SelfTestEvidence(target));
    steps.push({
      step: i + 1,
      fromStage: r.fromStage,
      targetStage: r.targetStage,
      accepted: r.accepted,
      rejectionCode: r.rejectionCode,
      virtualSiliconEvidenceAttached: r.virtualSiliconEvidenceAttached,
    });
    if (r.accepted && r.nextState) state = r.nextState;
  });
  const visited = steps.map((s) => s.targetStage);
  return {
    label: M322_SELF_TEST_LABEL,
    steps,
    finalStage: state.currentStage,
    allAccepted: steps.length === 7 && steps.every((s) => s.accepted),
    visitedAllSevenStagesInOrder:
      visited.length === 7 && visited.every((s, i) => s === M322_PIPELINE_STAGE_IDS[i]) && state.currentStage === "WORKSPACE_A_REENTRY",
  };
}

export interface PipelineAdversarialProbe {
  readonly probeId: string;
  readonly description: string;
  readonly fromStage: PipelinePosition;
  readonly targetStage: PipelineStageId;
  readonly expectedRejectionCode: PipelineTransitionRejectionCode;
  readonly observedRejectionCode: PipelineTransitionRejectionCode | null;
  readonly rejected: boolean;
  readonly passed: boolean;
}

interface ProbeSpec {
  readonly probeId: string;
  readonly description: string;
  readonly fromStage: PipelinePosition;
  readonly targetStage: PipelineStageId;
  readonly evidence: PipelineTransitionEvidence;
  readonly expected: PipelineTransitionRejectionCode;
}

export function runM322AdversarialTransitionProbes(): PipelineAdversarialProbe[] {
  const full = (target: PipelineStageId): PipelineTransitionEvidence => buildM322SelfTestEvidence(target);
  const specs: readonly ProbeSpec[] = [
    {
      probeId: "PT_PROBE_1_STAGE_SKIP_TO_PAID_CONVERSION",
      description: "From Workbench B, jump straight to Paid Conversion, skipping Proof and Acceptance (all sign-offs present).",
      fromStage: "WORKBENCH_B",
      targetStage: "PAID_CONVERSION",
      evidence: full("PAID_CONVERSION"),
      expected: "REJECTED_STAGE_SKIP_NOT_ALLOWED",
    },
    {
      probeId: "PT_PROBE_2_ACCEPTANCE_WITHOUT_CPU_LIVE_PROOF",
      description: "From Proof to Acceptance with cpuLiveGatePassed omitted and zero verified CPU_LIVE runs.",
      fromStage: "PROOF",
      targetStage: "ACCEPTANCE",
      evidence: { verifiedRepeatableCpuLiveRunCount: 0, fixtureLabel: M322_SELF_TEST_LABEL },
      expected: "REJECTED_MISSING_CPU_LIVE_PROOF",
    },
    {
      probeId: "PT_PROBE_3_PAID_CONVERSION_WITHOUT_BUYER_SIGN_OFF",
      description: "From Acceptance to Paid Conversion with a verified dossier seal but no buyer sign-off.",
      fromStage: "ACCEPTANCE",
      targetStage: "PAID_CONVERSION",
      evidence: { ...full("PAID_CONVERSION"), buyerSignOff: false },
      expected: "REJECTED_MISSING_ACCEPTANCE_SIGN_OFF",
    },
    {
      probeId: "PT_PROBE_4_VS_ATTACHED_ON_COMMERCIAL_ENTRY",
      description: "Virtual Silicon evidence attached while entering Commercial Entry.",
      fromStage: "NOT_STARTED",
      targetStage: "COMMERCIAL_ENTRY",
      evidence: { virtualSiliconEvidence: { ...FIXTURE_VS }, fixtureLabel: M322_SELF_TEST_LABEL },
      expected: "REJECTED_VS_STAGE_BOUNDARY_VIOLATION",
    },
    {
      probeId: "PT_PROBE_5_VS_ATTEMPTS_CPU_GATE_OVERRIDE",
      description: "Virtual Silicon evidence on Proof claims canOverrideCpuGate: true.",
      fromStage: "WORKBENCH_B",
      targetStage: "PROOF",
      evidence: {
        virtualSiliconEvidence: { ...FIXTURE_VS, canOverrideCpuGate: true },
        fixtureLabel: M322_SELF_TEST_LABEL,
      },
      expected: "REJECTED_VS_OVERRIDE_FORBIDDEN",
    },
  ];
  return specs.map((s) => {
    const prefixLen = s.fromStage === "NOT_STARTED" ? 0 : stageIndex(s.fromStage) + 1;
    const state: PipelineTransitionState = {
      currentStage: s.fromStage,
      completedStages: M322_PIPELINE_STAGE_IDS.slice(0, prefixLen),
    };
    const r = evaluatePipelineStageTransition(state, s.targetStage, s.evidence);
    const rejected = r.accepted === false && r.nextState === null;
    return {
      probeId: s.probeId,
      description: s.description,
      fromStage: s.fromStage,
      targetStage: s.targetStage,
      expectedRejectionCode: s.expected,
      observedRejectionCode: r.rejectionCode,
      rejected,
      passed: rejected && r.rejectionCode === s.expected,
    };
  });
}

export interface PipelineSupplementaryProbe {
  readonly probeId: string;
  readonly expectedRejectionCode: PipelineTransitionRejectionCode;
  readonly observedRejectionCode: PipelineTransitionRejectionCode | null;
  readonly passed: boolean;
}

/** Extra fail-closed probes beyond the 5 required adversarial probes. */
export function runM322SupplementaryFailClosedProbes(): PipelineSupplementaryProbe[] {
  // Base evidence without Virtual Silicon so each probe isolates its own invariant.
  const full: PipelineTransitionEvidence = { ...buildM322SelfTestEvidence("PAID_CONVERSION") };
  const cases: ReadonlyArray<{
    id: string;
    state: unknown;
    target: unknown;
    evidence: unknown;
    expected: PipelineTransitionRejectionCode;
  }> = [
    { id: "SUP_ACCEPTANCE_GATE_FALSE", state: { currentStage: "PROOF" }, target: "ACCEPTANCE", evidence: { ...full, cpuLiveGatePassed: false }, expected: "REJECTED_MISSING_CPU_LIVE_PROOF" },
    { id: "SUP_ACCEPTANCE_GATE_TRUTHY_STRING", state: { currentStage: "PROOF" }, target: "ACCEPTANCE", evidence: { ...full, cpuLiveGatePassed: "true" }, expected: "REJECTED_MISSING_CPU_LIVE_PROOF" },
    { id: "SUP_ACCEPTANCE_SINGLE_RUN", state: { currentStage: "PROOF" }, target: "ACCEPTANCE", evidence: { ...full, verifiedRepeatableCpuLiveRunCount: 1 }, expected: "REJECTED_MISSING_CPU_LIVE_PROOF" },
    { id: "SUP_ACCEPTANCE_VS_ONLY_NO_CPU", state: { currentStage: "PROOF" }, target: "ACCEPTANCE", evidence: { virtualSiliconEvidence: { ...FIXTURE_VS } }, expected: "REJECTED_MISSING_CPU_LIVE_PROOF" },
    { id: "SUP_PAID_MISSING_DOSSIER_SEAL", state: { currentStage: "ACCEPTANCE" }, target: "PAID_CONVERSION", evidence: { ...full, dossierSealVerified: undefined }, expected: "REJECTED_MISSING_ACCEPTANCE_SIGN_OFF" },
    { id: "SUP_SKIP_PROOF_TO_ACCEPTANCE_FROM_WORKBENCH", state: { currentStage: "WORKBENCH_B" }, target: "ACCEPTANCE", evidence: full, expected: "REJECTED_STAGE_SKIP_NOT_ALLOWED" },
    { id: "SUP_BACKWARD_MOVE", state: { currentStage: "PROOF" }, target: "WORKSPACE_A", evidence: full, expected: "REJECTED_STAGE_SKIP_NOT_ALLOWED" },
    { id: "SUP_VS_ON_PAID_CONVERSION", state: { currentStage: "ACCEPTANCE" }, target: "PAID_CONVERSION", evidence: { ...full, virtualSiliconEvidence: { ...FIXTURE_VS } }, expected: "REJECTED_VS_STAGE_BOUNDARY_VIOLATION" },
    { id: "SUP_VS_ON_WORKSPACE_A_REENTRY", state: { currentStage: "PAID_CONVERSION" }, target: "WORKSPACE_A_REENTRY", evidence: { virtualSiliconEvidence: { ...FIXTURE_VS } }, expected: "REJECTED_VS_STAGE_BOUNDARY_VIOLATION" },
    { id: "SUP_VS_NOT_EVIDENCE_ONLY_ON_PROOF", state: { currentStage: "WORKBENCH_B" }, target: "PROOF", evidence: { virtualSiliconEvidence: { ...FIXTURE_VS, evidenceOnly: false } }, expected: "REJECTED_VS_EVIDENCE_NOT_SIMULATION_ONLY" },
    { id: "SUP_VS_OVERRIDE_OMITTED_FLAG", state: { currentStage: "WORKBENCH_B" }, target: "PROOF", evidence: { virtualSiliconEvidence: { attached: true, substrate: "SIMULATION_ONLY", evidenceOnly: true } }, expected: "REJECTED_VS_OVERRIDE_FORBIDDEN" },
    { id: "SUP_UNKNOWN_TARGET", state: { currentStage: "PROOF" }, target: "REVENUE", evidence: full, expected: "REJECTED_UNKNOWN_TARGET_STAGE" },
    { id: "SUP_MALFORMED_STATE", state: null, target: "COMMERCIAL_ENTRY", evidence: full, expected: "REJECTED_MALFORMED_STATE" },
    { id: "SUP_INCONSISTENT_HISTORY", state: { currentStage: "ACCEPTANCE", completedStages: ["COMMERCIAL_ENTRY"] }, target: "PAID_CONVERSION", evidence: full, expected: "REJECTED_MALFORMED_STATE" },
    { id: "SUP_AFTER_FINAL_STAGE", state: { currentStage: "WORKSPACE_A_REENTRY" }, target: "WORKSPACE_A", evidence: full, expected: "REJECTED_PIPELINE_ALREADY_COMPLETE" },
  ];
  return cases.map((c) => {
    const r = evaluatePipelineStageTransition(c.state, c.target, c.evidence);
    return {
      probeId: c.id,
      expectedRejectionCode: c.expected,
      observedRejectionCode: r.rejectionCode,
      passed: r.accepted === false && r.nextState === null && r.rejectionCode === c.expected,
    };
  });
}

// ---------------------------------------------------------------------------
// Report
// ---------------------------------------------------------------------------

export type StageReadinessStatus =
  | "AVAILABLE_AWAITING_FIRST_CUSTOMER"
  | "PLATFORM_CPU_LIVE_PROOF_READY_AWAITING_CUSTOMER_RUN"
  | "BLOCKED_AWAITING_CUSTOMER_CPU_LIVE_PROOF"
  | "BLOCKED_AWAITING_VERIFIED_ACCEPTANCE_AND_BUYER_SIGN_OFF"
  | "BLOCKED_AWAITING_PAID_CONVERSION";

export interface PipelineStageTelemetry {
  readonly order: number;
  readonly stageId: PipelineStageId;
  readonly label: PipelineStageLabel;
  readonly virtualSiliconEvidenceAllowed: boolean;
  readonly readinessStatus: StageReadinessStatus;
  readonly realCustomerCountAtStage: 0;
  readonly conversionRateFromPreviousStage: null;
  readonly blockers: readonly string[];
}

export interface CommercialBlocker {
  readonly blockerId: string;
  readonly stage: PipelineStageId | "CALIBRATION" | "PHYSICAL_VALIDATION";
  readonly detail: string;
  readonly nextAction: string;
}

export interface M322LiveComposition {
  readonly m298m308: {
    readonly source: "buildComputeProductViewModel";
    readonly cpuLiveGatePassed: boolean;
    readonly cpuLiveGateReason: string;
    readonly cpuLiveGateChecksPassedCount: number;
    readonly cpuLiveGateChecksTotal: number;
    readonly productViewModelManifestSha256: string;
  };
  readonly m311: {
    readonly source: "buildM311CpuLiveBatch2Manifest";
    readonly realCpuLiveClassCount: number;
    readonly minRequiredCpuLiveClasses: number;
    readonly calibrationGuardStatus: string;
    readonly looCvCriteriaPassed: boolean;
    readonly holdoutCriteriaPassed: boolean;
    readonly largestFoldResidualClassId: string;
    readonly maxFoldResidualPct: number;
    readonly m311CpuLiveBatch2ManifestSha256: string;
  };
  readonly m312: {
    readonly source: "buildM312CustomerRunEvidenceBridgeReport";
    readonly platformDefaultCustomerSavingsStatus: string;
    readonly realCustomerRunCount: number;
    readonly selfTestAllPassed: boolean;
    readonly selfTestTwoRunFixtureVerdict: string;
    readonly selfTestTwoRunFixtureDistinctVerifiedRuns: number;
    readonly minDistinctVerifiedRuns: number;
    readonly m312CustomerEvidenceBridgeManifestSha256: string;
  };
  readonly m318: {
    readonly source: "buildM318CommercialPilotScopingReport";
    readonly acceptanceCriterion: string;
    readonly acceptanceCriterionVerbatim: boolean;
    readonly frontPageOwner: string;
    readonly pipelineStageLabels: readonly string[];
    readonly pipelineMatchesM322Order: boolean;
    readonly adversarialAllRejected: boolean;
    readonly realCustomerRunCount: number;
    readonly m318PilotScopingManifestSha256: string;
  };
  readonly m319: {
    readonly source: "buildM319AcceptanceDossierReport";
    readonly dossierSealSha256: string;
    readonly dossierWithVirtualSiliconSealSha256: string;
    readonly dossierSealValid: boolean;
    readonly dossierWithVirtualSiliconSealValid: boolean;
    readonly cpuLiveGatePassed: boolean;
    readonly allTamperProbesRejected: boolean;
    readonly realCustomerRunCount: number;
    readonly m319AcceptanceDossierManifestSha256: string;
  };
}

export interface M322PipelineConversionTelemetryReport {
  readonly contract: typeof M322_CONTRACT;
  readonly milestone: typeof M322_MILESTONE;
  readonly prPosition: typeof M322_PR_POSITION;
  readonly sequence: typeof M322_SEQUENCE;
  readonly acceptanceCriterion: typeof M322_ACCEPTANCE_CRITERION;
  readonly frontPageOwner: "compute-silicon";
  readonly stages: readonly PipelineStageTelemetry[];
  readonly liveComposition: M322LiveComposition;
  readonly liveCommercialTelemetry: {
    readonly realCustomerRunCount: 0;
    readonly verifiedAcceptanceCount: 0;
    readonly paidConversionCount: 0;
    readonly paidCustomerCount: 0;
    readonly revenueUsd: null;
    readonly conversionRates: null;
    readonly customerSavingsStatus: "UNMEASURED_UNTIL_CUSTOMER_RUN";
    readonly furthestLiveCustomerStage: "NONE_NO_REAL_CUSTOMER_RUNS";
    readonly note: string;
  };
  readonly commercialBlockers: readonly CommercialBlocker[];
  readonly selfTestFixture: PipelineWalkResult;
  readonly adversarialProbes: readonly PipelineAdversarialProbe[];
  readonly adversarialAllRejected: boolean;
  readonly supplementaryFailClosedProbes: readonly PipelineSupplementaryProbe[];
  readonly supplementaryAllRejected: boolean;
  readonly honesty: M322HonestyBlock;
  readonly honestyFooter: typeof M322_HONESTY_FOOTER;
  readonly m322PipelineTelemetryManifestSha256: string;
}

function round6(n: number): number {
  return Math.round(n * 1e6) / 1e6;
}

export async function buildM322PipelineConversionTelemetryReport(): Promise<M322PipelineConversionTelemetryReport> {
  const vm = buildComputeProductViewModel();
  const m312 = buildM312CustomerRunEvidenceBridgeReport();
  const m312TwoRun = ingestCustomerRunBundles(buildM312SelfTestFixtures().twoRunPass);
  const m318 = buildM318CommercialPilotScopingReport();
  const m319 = buildM319AcceptanceDossierReport();
  const dossier = exportAcceptanceDossier();
  const dossierVs = exportAcceptanceDossier({ includeOptionalVirtualSilicon: true });
  const dossierValid = verifyAcceptanceDossier(dossier).valid;
  const dossierVsValid = verifyAcceptanceDossier(dossierVs).valid;
  const m311 = await buildM311CpuLiveBatch2Manifest();

  const platformGatePassed = vm.cpuLiveGatePassed === true;
  const checks = Object.values(vm.cpuLiveGateChecks);
  const calibrationStatus = m311.combined12ClassGuard.validationStatus;
  const outlierClass = m311.calibration.looCv.largestFoldResidualClassId;
  const calibrationBlocked = m311.combined12ClassGuard.promotionAllowed !== true;

  const liveComposition: M322LiveComposition = {
    m298m308: {
      source: "buildComputeProductViewModel",
      cpuLiveGatePassed: vm.cpuLiveGatePassed,
      cpuLiveGateReason: vm.cpuLiveGateReason,
      cpuLiveGateChecksPassedCount: checks.filter((c) => c === true).length,
      cpuLiveGateChecksTotal: checks.length,
      productViewModelManifestSha256: vm.productViewModelManifestSha256,
    },
    m311: {
      source: "buildM311CpuLiveBatch2Manifest",
      realCpuLiveClassCount: m311.combined12ClassGuard.realCpuLiveClassCount,
      minRequiredCpuLiveClasses: m311.combined12ClassGuard.minRequiredCpuLiveClasses,
      calibrationGuardStatus: calibrationStatus,
      looCvCriteriaPassed: m311.calibration.looCvCriteriaPassed,
      holdoutCriteriaPassed: m311.calibration.holdoutCriteriaPassed,
      largestFoldResidualClassId: outlierClass,
      maxFoldResidualPct: round6(m311.calibration.looCv.maxFoldResidualPct),
      m311CpuLiveBatch2ManifestSha256: m311.m311CpuLiveBatch2ManifestSha256,
    },
    m312: {
      source: "buildM312CustomerRunEvidenceBridgeReport",
      platformDefaultCustomerSavingsStatus: m312.platformDefaultCustomerSavingsStatus,
      realCustomerRunCount: m312.realCustomerRunCount,
      selfTestAllPassed: m312.selfTestAllPassed,
      selfTestTwoRunFixtureVerdict: m312TwoRun.acceptanceVerdict,
      selfTestTwoRunFixtureDistinctVerifiedRuns: m312TwoRun.distinctVerifiedRunCount,
      minDistinctVerifiedRuns: M312_MIN_DISTINCT_VERIFIED_RUNS,
      m312CustomerEvidenceBridgeManifestSha256: m312.m312CustomerEvidenceBridgeManifestSha256,
    },
    m318: {
      source: "buildM318CommercialPilotScopingReport",
      acceptanceCriterion: m318.acceptanceCriterion,
      acceptanceCriterionVerbatim:
        m318.acceptanceCriterion === M322_ACCEPTANCE_CRITERION &&
        M318_ACCEPTANCE_CRITERION === M322_ACCEPTANCE_CRITERION &&
        M312_ACCEPTANCE_CRITERION === M322_ACCEPTANCE_CRITERION &&
        M319_ACCEPTANCE_CRITERION === M322_ACCEPTANCE_CRITERION,
      frontPageOwner: m318.frontPageOwner,
      pipelineStageLabels: [...M318_PIPELINE_STAGE_NAMES],
      pipelineMatchesM322Order:
        M318_PIPELINE_STAGE_NAMES.length === 7 &&
        M318_PIPELINE_STAGE_NAMES.every((l, i) => l === M322_PIPELINE_STAGES[i].label),
      adversarialAllRejected: m318.adversarialAllRejected,
      realCustomerRunCount: m318.realCustomerRunCount,
      m318PilotScopingManifestSha256: m318.m318PilotScopingManifestSha256,
    },
    m319: {
      source: "buildM319AcceptanceDossierReport",
      dossierSealSha256: dossier.jsonDossier.dossierSealSha256,
      dossierWithVirtualSiliconSealSha256: dossierVs.jsonDossier.dossierSealSha256,
      dossierSealValid: dossierValid,
      dossierWithVirtualSiliconSealValid: dossierVsValid,
      cpuLiveGatePassed: m319.cpuLiveGatePassed,
      allTamperProbesRejected: m319.allTamperProbesRejected,
      realCustomerRunCount: m319.realCustomerRunCount,
      m319AcceptanceDossierManifestSha256: m319.m319AcceptanceDossierManifestSha256,
    },
  };

  const blockers: CommercialBlocker[] = [
    {
      blockerId: "AWAITING_FIRST_CUSTOMER_CPU_LIVE_PILOT_RUN",
      stage: "PROOF",
      detail:
        "M312 reports 0 real customer CPU_LIVE runs; customer savings remain UNMEASURED_UNTIL_CUSTOMER_RUN. Acceptance requires at least 2 repeatable, independently verified CPU_LIVE runs.",
      nextAction: "Scope a Stage 1 Compute/Silicon pilot (M318) and run the first customer CPU_LIVE workload with an independent verifier.",
    },
    {
      blockerId: "AWAITING_VERIFIED_CUSTOMER_ACCEPTANCE_AND_BUYER_SIGN_OFF",
      stage: "ACCEPTANCE",
      detail: "No verified customer acceptance exists; Paid Conversion requires a verified M319 dossier seal plus buyer sign-off.",
      nextAction: "After 2 verified customer CPU_LIVE runs, export the M319 acceptance dossier and obtain buyer sign-off.",
    },
  ];
  if (calibrationBlocked) {
    const classNumber = m311.calibration.looCv.folds.find((f) => f.classId === outlierClass)?.classNumber;
    blockers.push({
      blockerId:
        calibrationStatus === "LOO_CV_CRITERIA_NOT_PASSED_BLOCKED" && typeof classNumber === "number"
          ? "LOO_CV_OUTLIER_CLASS_" + classNumber + "_BLOCKING_CALIBRATION_PROMOTION"
          : "CALIBRATION_PROMOTION_BLOCKED_" + calibrationStatus,
      stage: "CALIBRATION",
      detail:
        "M311 12-class calibration guard status " + calibrationStatus + " (" +
        m311.combined12ClassGuard.realCpuLiveClassCount + "/" + m311.combined12ClassGuard.minRequiredCpuLiveClasses +
        " real CPU_LIVE classes); largest LOO-CV fold residual on " + outlierClass + " is " +
        round6(m311.calibration.looCv.maxFoldResidualPct) + "pp. Bounds are not relaxed.",
      nextAction: "Investigate the outlier class with additional real CPU_LIVE calibration samples; do not relax LOO-CV bounds.",
    });
  }
  blockers.push({
    blockerId: "PHYSICAL_BOARD_NEEDS_REAL_BOARD",
    stage: "PHYSICAL_VALIDATION",
    detail: 'Physical board remains "needs real board"; physical chip NOT_ESTABLISHED. Not required for the CPU_LIVE customer pipeline.',
    nextAction: "Keep physical claims NOT_ESTABLISHED until a real board exists.",
  });

  const stages: PipelineStageTelemetry[] = M322_PIPELINE_STAGES.map((s) => {
    let readiness: StageReadinessStatus;
    let stageBlockers: string[];
    switch (s.stageId) {
      case "COMMERCIAL_ENTRY":
      case "WORKSPACE_A":
      case "WORKBENCH_B":
        readiness = "AVAILABLE_AWAITING_FIRST_CUSTOMER";
        stageBlockers = ["AWAITING_FIRST_CUSTOMER_CPU_LIVE_PILOT_RUN"];
        break;
      case "PROOF":
        readiness = platformGatePassed
          ? "PLATFORM_CPU_LIVE_PROOF_READY_AWAITING_CUSTOMER_RUN"
          : "BLOCKED_AWAITING_CUSTOMER_CPU_LIVE_PROOF";
        stageBlockers = ["AWAITING_FIRST_CUSTOMER_CPU_LIVE_PILOT_RUN"];
        if (calibrationBlocked) stageBlockers.push(blockers.find((b) => b.stage === "CALIBRATION")?.blockerId ?? "CALIBRATION_PROMOTION_BLOCKED");
        break;
      case "ACCEPTANCE":
        readiness = "BLOCKED_AWAITING_CUSTOMER_CPU_LIVE_PROOF";
        stageBlockers = ["AWAITING_FIRST_CUSTOMER_CPU_LIVE_PILOT_RUN", "AWAITING_VERIFIED_CUSTOMER_ACCEPTANCE_AND_BUYER_SIGN_OFF"];
        break;
      case "PAID_CONVERSION":
        readiness = "BLOCKED_AWAITING_VERIFIED_ACCEPTANCE_AND_BUYER_SIGN_OFF";
        stageBlockers = ["AWAITING_VERIFIED_CUSTOMER_ACCEPTANCE_AND_BUYER_SIGN_OFF"];
        break;
      default:
        readiness = "BLOCKED_AWAITING_PAID_CONVERSION";
        stageBlockers = ["AWAITING_VERIFIED_CUSTOMER_ACCEPTANCE_AND_BUYER_SIGN_OFF"];
        break;
    }
    return {
      order: s.order,
      stageId: s.stageId,
      label: s.label,
      virtualSiliconEvidenceAllowed: s.virtualSiliconEvidenceAllowed,
      readinessStatus: readiness,
      realCustomerCountAtStage: 0 as const,
      conversionRateFromPreviousStage: null,
      blockers: stageBlockers,
    };
  });

  const adversarial = runM322AdversarialTransitionProbes();
  const supplementary = runM322SupplementaryFailClosedProbes();

  const body = {
    contract: M322_CONTRACT,
    milestone: M322_MILESTONE,
    prPosition: M322_PR_POSITION,
    sequence: M322_SEQUENCE,
    acceptanceCriterion: M322_ACCEPTANCE_CRITERION,
    frontPageOwner: "compute-silicon" as const,
    stages,
    liveComposition,
    liveCommercialTelemetry: {
      realCustomerRunCount: 0 as const,
      verifiedAcceptanceCount: 0 as const,
      paidConversionCount: 0 as const,
      paidCustomerCount: 0 as const,
      revenueUsd: null,
      conversionRates: null,
      customerSavingsStatus: "UNMEASURED_UNTIL_CUSTOMER_RUN" as const,
      furthestLiveCustomerStage: "NONE_NO_REAL_CUSTOMER_RUNS" as const,
      note: "No real customer has entered the pipeline; counts are zero and rates are null rather than estimated. Contract self-test fixtures are not customer data.",
    },
    commercialBlockers: blockers,
    selfTestFixture: runM322FullPipelineSelfTest(),
    adversarialProbes: adversarial,
    adversarialAllRejected: adversarial.length === 5 && adversarial.every((p) => p.passed),
    supplementaryFailClosedProbes: supplementary,
    supplementaryAllRejected: supplementary.every((p) => p.passed),
    honesty: M322_HONESTY,
    honestyFooter: M322_HONESTY_FOOTER,
  };
  return deepFreeze({ ...body, m322PipelineTelemetryManifestSha256: sha256Hex(canonicalJson(body)) });
}
