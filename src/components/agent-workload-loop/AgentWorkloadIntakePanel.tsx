"use client";

/**
 * M363 - Agent Workload Intake & Constraint Discovery Panel.
 * PR 16 of 20 in the M348-M367 Agent-Acquired Distributed Workload Loop sequential additive rollout
 * (Pass 4: Premium /workbench UI/UX Loop).
 *
 * A calm, premium "use client" panel that presents the intakeAndDiscovery section of the
 * agent-workload loop Studio API: agent-acquired distributed workloads admitted on CPU_LIVE,
 * the acquisition channel each arrived through, the discovered dominant and secondary
 * computational bottlenecks, the conserved five-term cost share breakdown, the feasible
 * CPU_LIVE worker envelope and warm-pool requirement, the M331 calibration guard, the
 * independent M351 oracle verdict, and the signed M352 discovery dossier seal.
 *
 * One workload is shown at a time through a profile / channel selector.
 *
 * Browser safety: imports only React. Callers map landed M348/M350/M351/M352 records into a
 * plain, self-contained view model outside the client bundle.
 *
 * Fail-closed: validateAgentWorkloadIntakeViewModel rejects missing, malformed, non-conserving,
 * non-CPU_LIVE, override, unverified, unsealed, or dishonest-savings data. On failure, and in
 * the loading or error state, the panel renders only a calm unavailable card with no figures.
 */

import { useId, useState } from "react";

export const M363_MILESTONE = "M363" as const;
export const M363_CONTRACT = "aethel.agent-workload-loop.m363-agent-workload-intake-panel/1" as const;
export const M363_PR_POSITION = "PR 16 of 20 (M348-M367)" as const;
export const M363_SECTION = "intakeAndDiscovery" as const;

export const AGENT_INTAKE_HONESTY_FOOTER =
  "CPU_LIVE sole live substrate · Virtual Silicon SIMULATION_ONLY · Acquisition gate LOCKED (0 of 5) · Customer savings UNMEASURED_UNTIL_CUSTOMER_RUN · Physical board: needs real board" as const;

export const AGENT_INTAKE_EYEBROW = "Agent-Acquired Workload Loop · Intake & Constraint Discovery" as const;
export const AGENT_INTAKE_HEADLINE = "Every agent-acquired workload, understood before it runs." as const;
export const AGENT_INTAKE_SUBLINE =
  "See where each admitted workload came from, what limits it on CPU_LIVE, and the signed discovery record that clears it for strategy selection." as const;
export const EXAMPLE_REFERENCE_LABEL = "Example reference workloads" as const;
export const CPU_LIVE_VERIFIED_LABEL = "CPU_LIVE verified" as const;
export const FIVE_SHARES_CONSERVED_LABEL = "Five cost shares conserved" as const;
export const LOO_CV_BLOCKED_LABEL = "LOO_CV_CRITERIA_NOT_PASSED_BLOCKED" as const;
export const ORACLE_VERIFIED_LABEL = "VERIFIED_USEFUL_COMPUTATION" as const;
export const READY_FOR_STRATEGY_LABEL = "READY_FOR_STRATEGY_SELECTION" as const;
export const CUSTOMER_RUN_UNMEASURED = "UNMEASURED_UNTIL_CUSTOMER_RUN" as const;
export const DISCOVERY_DRAWER_LABEL = "Inspect signed discovery record" as const;
export const UNAVAILABLE_TITLE = "Workload intake view unavailable" as const;
export const UNAVAILABLE_BODY =
  "The intake and constraint discovery record could not be confirmed, so no workload, cost, or verification figures are shown. Refresh the studio view, or return once a verified intake record is available." as const;
export const LOADING_TITLE = "Loading workload intake" as const;
export const LOADING_BODY =
  "The intake and constraint discovery record is being retrieved. Figures appear only after it is confirmed." as const;

export const SHARE_SUM_TOLERANCE = 1e-9 as const;

export const COST_TERM_IDS = ["compute", "memory", "network_ipc", "coordination", "overhead_spawn"] as const;
export type CostTermId = (typeof COST_TERM_IDS)[number];

export const COST_TERM_LABELS: Readonly<Record<CostTermId, string>> = Object.freeze({
  compute: "Compute",
  memory: "Memory",
  network_ipc: "Network",
  coordination: "Coordination",
  overhead_spawn: "Overhead",
});

export const ACQUISITION_CHANNELS = ["agent_api", "agent_marketplace", "partner_agent", "workspace_a_intake"] as const;
export type AcquisitionChannel = (typeof ACQUISITION_CHANNELS)[number];

export const ACQUISITION_CHANNEL_LABELS: Readonly<Record<AcquisitionChannel, string>> = Object.freeze({
  agent_api: "Agent API",
  agent_marketplace: "Marketplace",
  partner_agent: "Partner Agent",
  workspace_a_intake: "Workspace A",
});

export const BOTTLENECK_CLASSES = [
  "COMPUTE_BOUND",
  "MEMORY_STRIDE_BOUND",
  "COORDINATION_BARRIER_BOUND",
  "IPC_TRANSPORT_BOUND",
  "SPAWN_OVERHEAD_BOUND",
] as const;
export type BottleneckClass = (typeof BOTTLENECK_CLASSES)[number];

export const BOTTLENECK_LABELS: Readonly<Record<BottleneckClass, string>> = Object.freeze({
  COMPUTE_BOUND: "Compute bound",
  MEMORY_STRIDE_BOUND: "Memory stride bound",
  COORDINATION_BARRIER_BOUND: "Coordination barrier bound",
  IPC_TRANSPORT_BOUND: "IPC transport bound",
  SPAWN_OVERHEAD_BOUND: "Spawn overhead bound",
});

export const BOTTLENECK_TERM: Readonly<Record<BottleneckClass, CostTermId>> = Object.freeze({
  COMPUTE_BOUND: "compute",
  MEMORY_STRIDE_BOUND: "memory",
  COORDINATION_BARRIER_BOUND: "coordination",
  IPC_TRANSPORT_BOUND: "network_ipc",
  SPAWN_OVERHEAD_BOUND: "overhead_spawn",
});

export const FABRICATED_SUBSTRATE_LABELS: readonly string[] = Object.freeze([
  "GPU_LIVE",
  "TPU_LIVE",
  "FPGA_LIVE",
  "ASIC_LIVE",
  "HBM_LIVE",
  "RDMA_LIVE",
  "GPU_AVAILABLE",
  "TPU_AVAILABLE",
  "HBM_AVAILABLE",
  "RDMA_AVAILABLE",
  "PHYSICAL_CHIP_LIVE",
  "PHYSICAL_SILICON_LIVE",
  "SILICON_LIVE",
]);

const HEX64 = /^[0-9a-f]{64}$/;

export interface CostShareView {
  readonly termId: CostTermId;
  readonly costUnits: number;
  readonly costShare: number;
}

export interface WorkerEnvelopeView {
  readonly minRecommendedWorkers: number;
  readonly maxRecommendedWorkers: number;
  readonly warmPoolRequired: boolean;
}

export interface AgentWorkloadIntakeRecordView {
  readonly profileId: string;
  readonly workloadId: string;
  readonly workloadKind: string;
  readonly acquisitionChannel: AcquisitionChannel;
  readonly admitted: true;
  readonly receiptVerified: true;
  readonly substrate: "CPU_LIVE";
  readonly cpuLiveVerified: true;
  readonly dominantBottleneck: BottleneckClass;
  readonly secondaryBottleneck: BottleneckClass;
  readonly costShares: readonly CostShareView[];
  readonly totalCostUnits: number;
  readonly conservationResidual: number;
  readonly costShareSum: number;
  readonly workerEnvelope: WorkerEnvelopeView;
  readonly looCvGateStatus: "LOO_CV_CRITERIA_NOT_PASSED_BLOCKED";
  readonly oracleVerdict: "VERIFIED_USEFUL_COMPUTATION";
  readonly oracleReplayDeterministic: true;
  readonly discoveryGateDecision: "READY_FOR_STRATEGY_SELECTION";
  readonly discoveryDossierSha256: string;
  readonly dossierSignatureRecomputes: true;
}

export interface AgentWorkloadIntakeBoundariesView {
  readonly liveExecutionSubstrate: "CPU_LIVE";
  readonly gpuTpuStatus: "NOT_AVAILABLE";
  readonly hbmStatus: "NOT_AVAILABLE";
  readonly rdmaStatus: "NOT_AVAILABLE";
  readonly virtualSiliconStatus: "SIMULATION_ONLY";
  readonly virtualSiliconEvidenceOnly: true;
  readonly canOverrideCpuGate: false;
  readonly acquisitionGateStatus: "LOCKED_0_OF_5";
  readonly customerSavingsStatus: "UNMEASURED_UNTIL_CUSTOMER_RUN";
  readonly claimedAchievedSavings: false;
  readonly physicalBoardStatus: "needs real board";
}

export interface AgentWorkloadIntakeViewModel {
  readonly contract: typeof M363_CONTRACT;
  readonly section: typeof M363_SECTION;
  readonly recordLabel: "EXAMPLE_REFERENCE_WORKLOADS" | "CPU_LIVE_ADMITTED_WORKLOADS";
  readonly substrate: "CPU_LIVE";
  readonly workloads: readonly AgentWorkloadIntakeRecordView[];
  readonly boundaries: AgentWorkloadIntakeBoundariesView;
}

export type AgentWorkloadIntakeRejectionCode =
  | "REJECTED_MISSING_DATA"
  | "REJECTED_MALFORMED_DATA"
  | "REJECTED_UNKNOWN_CONTRACT"
  | "REJECTED_FABRICATED_SUBSTRATE"
  | "REJECTED_NON_CPU_LIVE_SUBSTRATE"
  | "REJECTED_SIMULATION_OVERRIDE_FORBIDDEN"
  | "REJECTED_BOUNDARY_DISHONEST"
  | "REJECTED_EMPTY_WORKLOADS"
  | "REJECTED_MALFORMED_WORKLOAD"
  | "REJECTED_DUPLICATE_WORKLOAD"
  | "REJECTED_NOT_ADMITTED"
  | "REJECTED_UNKNOWN_CHANNEL"
  | "REJECTED_UNKNOWN_BOTTLENECK"
  | "REJECTED_MALFORMED_COST_SHARES"
  | "REJECTED_NON_FINITE_NUMBER"
  | "REJECTED_NEGATIVE_NUMBER"
  | "REJECTED_NON_ZERO_CONSERVATION_RESIDUAL"
  | "REJECTED_COST_SHARES_NOT_CONSERVED"
  | "REJECTED_SHARE_SUM_NOT_ONE"
  | "REJECTED_INVALID_WORKER_ENVELOPE"
  | "REJECTED_LOO_CV_GUARD_NOT_PRESERVED"
  | "REJECTED_ORACLE_NOT_VERIFIED"
  | "REJECTED_DISCOVERY_GATE_NOT_CLEARED"
  | "REJECTED_MISSING_DOSSIER_SEAL"
  | "REJECTED_ACHIEVED_SAVINGS_CLAIM";

export type AgentWorkloadIntakeValidation =
  | { readonly ok: true; readonly viewModel: AgentWorkloadIntakeViewModel }
  | { readonly ok: false; readonly code: AgentWorkloadIntakeRejectionCode; readonly detail: string };

function isRecord(value: unknown): value is Record<string, unknown> {
  return value !== null && typeof value === "object" && !Array.isArray(value);
}

function isFiniteNumber(value: unknown): value is number {
  return typeof value === "number" && Number.isFinite(value);
}

function isNonEmptyString(value: unknown): value is string {
  return typeof value === "string" && value.trim().length > 0;
}

function reject(code: AgentWorkloadIntakeRejectionCode, detail: string): AgentWorkloadIntakeValidation {
  return { ok: false, code, detail };
}

function includesString(list: readonly string[], value: unknown): boolean {
  return typeof value === "string" && list.includes(value);
}

/** Recursive scan for fabricated substrate claims, override flags, non-finite numbers, and savings claims. */
function scanForbiddenClaims(value: unknown, depth: number): AgentWorkloadIntakeRejectionCode | null {
  if (depth > 12) return "REJECTED_MALFORMED_DATA";
  if (typeof value === "number") {
    if (!Number.isFinite(value)) return "REJECTED_NON_FINITE_NUMBER";
    if (value < 0) return "REJECTED_NEGATIVE_NUMBER";
    return null;
  }
  if (typeof value === "string") {
    const upper = value.trim().toUpperCase();
    if (FABRICATED_SUBSTRATE_LABELS.includes(upper)) return "REJECTED_FABRICATED_SUBSTRATE";
    if (upper === "SAVINGS_ACHIEVED" || upper === "ACHIEVED_SAVINGS" || upper === "CUSTOMER_SAVINGS_ACHIEVED") {
      return "REJECTED_ACHIEVED_SAVINGS_CLAIM";
    }
    return null;
  }
  if (Array.isArray(value)) {
    for (const item of value) {
      const hit = scanForbiddenClaims(item, depth + 1);
      if (hit !== null) return hit;
    }
    return null;
  }
  if (isRecord(value)) {
    for (const key of Object.keys(value)) {
      const child = value[key];
      if (key === "canOverrideCpuGate" && child !== false) return "REJECTED_SIMULATION_OVERRIDE_FORBIDDEN";
      if ((key === "virtualSiliconEvidenceOnly" || key === "evidenceOnly") && child !== true) {
        return "REJECTED_SIMULATION_OVERRIDE_FORBIDDEN";
      }
      if ((key === "claimedAchievedSavings" || key === "claimedCustomerSavings" || key === "achievedSavings") && child !== false) {
        return "REJECTED_ACHIEVED_SAVINGS_CLAIM";
      }
      if (/^(gpu|tpu|hbm|rdma)/i.test(key) && typeof child === "string" && child.trim().toUpperCase() !== "NOT_AVAILABLE") {
        return "REJECTED_FABRICATED_SUBSTRATE";
      }
      if (key === "substrate" && child !== "CPU_LIVE") return "REJECTED_NON_CPU_LIVE_SUBSTRATE";
      const hit = scanForbiddenClaims(child, depth + 1);
      if (hit !== null) return hit;
    }
  }
  return null;
}

type WorkloadCheck = { readonly ok: true } | { readonly ok: false; readonly code: AgentWorkloadIntakeRejectionCode; readonly detail: string };

function fail(code: AgentWorkloadIntakeRejectionCode, detail: string): WorkloadCheck {
  return { ok: false, code, detail };
}

function checkWorkload(w: unknown, index: number): WorkloadCheck {
  const name = "workload " + String(index);
  if (!isRecord(w)) return fail("REJECTED_MALFORMED_WORKLOAD", name + " missing or malformed");
  for (const key of ["profileId", "workloadId", "workloadKind"]) {
    if (!isNonEmptyString(w[key])) return fail("REJECTED_MALFORMED_WORKLOAD", name + " " + key + " missing");
  }
  if (!includesString(ACQUISITION_CHANNELS, w.acquisitionChannel)) return fail("REJECTED_UNKNOWN_CHANNEL", name + " channel unknown");
  if (w.admitted !== true || w.receiptVerified !== true) return fail("REJECTED_NOT_ADMITTED", name + " not admitted with a verified receipt");
  if (w.substrate !== "CPU_LIVE") return fail("REJECTED_NON_CPU_LIVE_SUBSTRATE", name + " substrate is not CPU_LIVE");
  if (w.cpuLiveVerified !== true) return fail("REJECTED_NOT_ADMITTED", name + " CPU_LIVE verification missing");

  if (!includesString(BOTTLENECK_CLASSES, w.dominantBottleneck) || !includesString(BOTTLENECK_CLASSES, w.secondaryBottleneck)) {
    return fail("REJECTED_UNKNOWN_BOTTLENECK", name + " bottleneck class unknown");
  }

  const shares = w.costShares;
  if (!Array.isArray(shares) || shares.length !== COST_TERM_IDS.length) {
    return fail("REJECTED_MALFORMED_COST_SHARES", name + " must carry exactly five cost shares");
  }
  const seen = new Set<string>();
  let unitsSum = 0;
  let shareSum = 0;
  let maxShare = -1;
  let dominantTermByShare: string | null = null;
  for (const s of shares) {
    if (!isRecord(s) || !includesString(COST_TERM_IDS, s.termId)) return fail("REJECTED_MALFORMED_COST_SHARES", name + " cost term unknown");
    const termId = s.termId as string;
    if (seen.has(termId)) return fail("REJECTED_MALFORMED_COST_SHARES", name + " duplicate cost term");
    seen.add(termId);
    if (!isFiniteNumber(s.costUnits) || !isFiniteNumber(s.costShare)) return fail("REJECTED_NON_FINITE_NUMBER", name + " cost share not finite");
    if (s.costUnits < 0 || s.costShare < 0) return fail("REJECTED_NEGATIVE_NUMBER", name + " cost share negative");
    if (s.costShare > 1) return fail("REJECTED_SHARE_SUM_NOT_ONE", name + " cost share above one");
    unitsSum += s.costUnits;
    shareSum += s.costShare;
    if (s.costShare > maxShare) {
      maxShare = s.costShare;
      dominantTermByShare = termId;
    }
  }
  if (!isFiniteNumber(w.totalCostUnits)) return fail("REJECTED_NON_FINITE_NUMBER", name + " total cost not finite");
  if (w.totalCostUnits <= 0) return fail("REJECTED_NEGATIVE_NUMBER", name + " total cost must be positive");
  if (!isFiniteNumber(w.conservationResidual)) return fail("REJECTED_NON_FINITE_NUMBER", name + " conservation residual not finite");
  if (w.conservationResidual !== 0) return fail("REJECTED_NON_ZERO_CONSERVATION_RESIDUAL", name + " conservation residual is not zero");
  if (Math.abs(unitsSum - w.totalCostUnits) > SHARE_SUM_TOLERANCE * w.totalCostUnits) {
    return fail("REJECTED_COST_SHARES_NOT_CONSERVED", name + " cost units do not conserve the total");
  }
  if (!isFiniteNumber(w.costShareSum)) return fail("REJECTED_NON_FINITE_NUMBER", name + " cost share sum not finite");
  if (Math.abs(shareSum - 1) > SHARE_SUM_TOLERANCE || Math.abs(w.costShareSum - 1) > SHARE_SUM_TOLERANCE) {
    return fail("REJECTED_SHARE_SUM_NOT_ONE", name + " cost shares do not sum to one");
  }
  for (const s of shares as readonly Record<string, unknown>[]) {
    const units = s.costUnits as number;
    const share = s.costShare as number;
    if (Math.abs(units / w.totalCostUnits - share) > SHARE_SUM_TOLERANCE) {
      return fail("REJECTED_COST_SHARES_NOT_CONSERVED", name + " cost share disagrees with cost units");
    }
  }
  const dominant = w.dominantBottleneck as BottleneckClass;
  if (dominantTermByShare !== BOTTLENECK_TERM[dominant]) {
    return fail("REJECTED_UNKNOWN_BOTTLENECK", name + " dominant bottleneck does not match the largest cost share");
  }
  if (w.secondaryBottleneck === w.dominantBottleneck) {
    return fail("REJECTED_UNKNOWN_BOTTLENECK", name + " secondary bottleneck repeats the dominant bottleneck");
  }

  const env = w.workerEnvelope;
  if (!isRecord(env)) return fail("REJECTED_INVALID_WORKER_ENVELOPE", name + " worker envelope missing");
  const min = env.minRecommendedWorkers;
  const max = env.maxRecommendedWorkers;
  if (!isFiniteNumber(min) || !isFiniteNumber(max)) return fail("REJECTED_NON_FINITE_NUMBER", name + " worker envelope not finite");
  if (!Number.isInteger(min) || !Number.isInteger(max) || min < 1 || max < min) {
    return fail("REJECTED_INVALID_WORKER_ENVELOPE", name + " worker envelope invalid");
  }
  if (typeof env.warmPoolRequired !== "boolean") return fail("REJECTED_INVALID_WORKER_ENVELOPE", name + " warm pool requirement missing");

  if (w.looCvGateStatus !== LOO_CV_BLOCKED_LABEL) return fail("REJECTED_LOO_CV_GUARD_NOT_PRESERVED", name + " calibration guard altered");
  if (w.oracleVerdict !== ORACLE_VERIFIED_LABEL || w.oracleReplayDeterministic !== true) {
    return fail("REJECTED_ORACLE_NOT_VERIFIED", name + " independent oracle did not verify useful computation");
  }
  if (w.discoveryGateDecision !== READY_FOR_STRATEGY_LABEL) {
    return fail("REJECTED_DISCOVERY_GATE_NOT_CLEARED", name + " discovery gate did not clear the workload");
  }
  if (typeof w.discoveryDossierSha256 !== "string" || !HEX64.test(w.discoveryDossierSha256)) {
    return fail("REJECTED_MISSING_DOSSIER_SEAL", name + " signed discovery dossier seal missing or malformed");
  }
  if (w.dossierSignatureRecomputes !== true) return fail("REJECTED_MISSING_DOSSIER_SEAL", name + " dossier signature does not recompute");
  return { ok: true };
}

/**
 * Strict, pure, fail-closed validator for the intake view model. Never throws.
 */
export function validateAgentWorkloadIntakeViewModel(vm: unknown): AgentWorkloadIntakeValidation {
  try {
    if (vm === undefined || vm === null) return reject("REJECTED_MISSING_DATA", "view model missing");
    if (!isRecord(vm)) return reject("REJECTED_MALFORMED_DATA", "view model is not an object");

    const forbidden = scanForbiddenClaims(vm, 0);
    if (forbidden !== null) return reject(forbidden, "forbidden substrate, override, savings, or non-finite claim");

    if (vm.contract !== M363_CONTRACT) return reject("REJECTED_UNKNOWN_CONTRACT", "contract mismatch");
    if (vm.section !== M363_SECTION) return reject("REJECTED_MALFORMED_DATA", "section mismatch");
    if (vm.substrate !== "CPU_LIVE") return reject("REJECTED_NON_CPU_LIVE_SUBSTRATE", "substrate is not CPU_LIVE");
    if (vm.recordLabel !== "EXAMPLE_REFERENCE_WORKLOADS" && vm.recordLabel !== "CPU_LIVE_ADMITTED_WORKLOADS") {
      return reject("REJECTED_MALFORMED_DATA", "record label unknown");
    }

    const list = vm.workloads;
    if (!Array.isArray(list)) return reject("REJECTED_MALFORMED_DATA", "workloads missing");
    if (list.length === 0) return reject("REJECTED_EMPTY_WORKLOADS", "no admitted workloads");
    const ids = new Set<string>();
    const profiles = new Set<string>();
    for (let i = 0; i < list.length; i += 1) {
      const check = checkWorkload(list[i], i);
      if (!check.ok) return reject(check.code, check.detail);
      const rec = list[i] as Record<string, unknown>;
      const id = rec.workloadId as string;
      const profile = rec.profileId as string;
      if (ids.has(id) || profiles.has(profile)) return reject("REJECTED_DUPLICATE_WORKLOAD", "duplicate workload or profile");
      ids.add(id);
      profiles.add(profile);
    }

    const b = vm.boundaries;
    if (!isRecord(b)) return reject("REJECTED_BOUNDARY_DISHONEST", "honesty boundaries missing");
    if (
      b.liveExecutionSubstrate !== "CPU_LIVE" ||
      b.gpuTpuStatus !== "NOT_AVAILABLE" ||
      b.hbmStatus !== "NOT_AVAILABLE" ||
      b.rdmaStatus !== "NOT_AVAILABLE" ||
      b.virtualSiliconStatus !== "SIMULATION_ONLY" ||
      b.virtualSiliconEvidenceOnly !== true ||
      b.canOverrideCpuGate !== false ||
      b.acquisitionGateStatus !== "LOCKED_0_OF_5" ||
      b.physicalBoardStatus !== "needs real board"
    ) {
      return reject("REJECTED_BOUNDARY_DISHONEST", "honesty boundaries altered");
    }
    if (b.claimedAchievedSavings !== false) return reject("REJECTED_ACHIEVED_SAVINGS_CLAIM", "achieved savings claimed");
    if (b.customerSavingsStatus !== CUSTOMER_RUN_UNMEASURED) {
      return reject("REJECTED_ACHIEVED_SAVINGS_CLAIM", "customer savings status is not unmeasured");
    }

    return { ok: true, viewModel: vm as unknown as AgentWorkloadIntakeViewModel };
  } catch {
    return reject("REJECTED_MALFORMED_DATA", "view model could not be read");
  }
}

export interface AgentWorkloadIntakePanelProps {
  readonly viewModel?: unknown;
  readonly loading?: boolean;
  readonly error?: boolean;
  readonly defaultWorkloadId?: string;
  readonly defaultChannel?: AcquisitionChannel | "all";
  readonly defaultDiscoveryExpanded?: boolean;
  readonly showHonestyFooter?: boolean;
}

const TERM_BAR_TONES: Readonly<Record<CostTermId, string>> = Object.freeze({
  compute: "bg-slate-800 dark:bg-slate-200",
  memory: "bg-slate-600 dark:bg-slate-400",
  network_ipc: "bg-slate-500 dark:bg-slate-500",
  coordination: "bg-slate-400 dark:bg-slate-600",
  overhead_spawn: "bg-slate-300 dark:bg-slate-700",
});

const PROFILE_LABELS: Readonly<Record<string, string>> = Object.freeze({
  compute_heavy_reduction: "Compute-heavy reduction",
  memory_stride_kernel: "Memory stride kernel",
  barrier_heavy_stencil: "Barrier-heavy stencil",
  mixed_pipeline_transform: "Mixed pipeline transform",
});

function profileLabel(profileId: string): string {
  return PROFILE_LABELS[profileId] ?? profileId.replace(/_/g, " ");
}

function formatShare(share: number): string {
  return (share * 100).toFixed(1) + "%";
}

function formatUnits(value: number): string {
  return Number.isInteger(value) ? String(value) : value.toFixed(2);
}

function shortSeal(seal: string): string {
  return seal.slice(0, 12) + "…" + seal.slice(-8);
}

function UnavailableCard(props: { readonly loading: boolean }) {
  return (
    <section
      data-m363-intake-panel
      data-m363-state={props.loading ? "loading" : "unavailable"}
      data-evidence-only="true"
      aria-label="Agent workload intake and constraint discovery"
      className="space-y-6 rounded-3xl border border-slate-200 bg-white p-6 sm:p-8 dark:border-slate-800 dark:bg-slate-950"
    >
      <p className="text-[11px] font-medium uppercase tracking-wider text-slate-400 dark:text-slate-500">{AGENT_INTAKE_EYEBROW}</p>
      <div
        data-m363-banner={props.loading ? "loading" : "unavailable"}
        role="status"
        className="rounded-2xl border border-slate-200 bg-slate-50 px-6 py-5 text-sm leading-relaxed text-slate-600 dark:border-slate-800 dark:bg-slate-900/40 dark:text-slate-300"
      >
        <p className="font-medium text-slate-700 dark:text-slate-200">{props.loading ? LOADING_TITLE : UNAVAILABLE_TITLE}</p>
        <p className="mt-1">{props.loading ? LOADING_BODY : UNAVAILABLE_BODY}</p>
      </div>
    </section>
  );
}

export function AgentWorkloadIntakePanel(props: AgentWorkloadIntakePanelProps) {
  const { viewModel, loading, error, defaultWorkloadId, defaultChannel, defaultDiscoveryExpanded, showHonestyFooter } = props;
  const titleId = useId();
  const drawerId = useId();
  const [selectedId, setSelectedId] = useState<string | null>(typeof defaultWorkloadId === "string" ? defaultWorkloadId : null);
  const [channel, setChannel] = useState<AcquisitionChannel | "all">(
    defaultChannel !== undefined && (defaultChannel === "all" || includesString(ACQUISITION_CHANNELS, defaultChannel)) ? defaultChannel : "all",
  );
  const [discoveryExpanded, setDiscoveryExpanded] = useState<boolean>(defaultDiscoveryExpanded === true);

  if (loading === true) return <UnavailableCard loading={true} />;
  if (error === true) return <UnavailableCard loading={false} />;
  const validation = validateAgentWorkloadIntakeViewModel(viewModel);
  if (!validation.ok) return <UnavailableCard loading={false} />;

  const vm = validation.viewModel;
  const workloads = vm.workloads;
  const visible = channel === "all" ? workloads : workloads.filter((w) => w.acquisitionChannel === channel);
  const pool = visible.length > 0 ? visible : workloads;
  const selected = pool.find((w) => w.workloadId === selectedId) ?? pool[0];
  const showFooter = showHonestyFooter !== false;
  const referenceLabel = vm.recordLabel === "EXAMPLE_REFERENCE_WORKLOADS" ? EXAMPLE_REFERENCE_LABEL : "CPU_LIVE admitted workloads";
  const env = selected.workerEnvelope;
  const orderedShares = COST_TERM_IDS.map((term) => selected.costShares.find((s) => s.termId === term)).filter(
    (s): s is CostShareView => s !== undefined,
  );

  const channelOptions: readonly { readonly id: AcquisitionChannel | "all"; readonly label: string }[] = [
    { id: "all", label: "All channels" },
    ...ACQUISITION_CHANNELS.map((c) => ({ id: c, label: ACQUISITION_CHANNEL_LABELS[c] })),
  ];

  return (
    <section
      data-m363-intake-panel
      data-m363-state="ready"
      data-m363-selected={selected.workloadId}
      data-m363-channel-filter={channel}
      data-evidence-only="true"
      aria-labelledby={titleId}
      className="space-y-8 rounded-3xl border border-slate-200 bg-white p-6 sm:p-10 dark:border-slate-800 dark:bg-slate-950"
    >
      <header className="flex flex-wrap items-start justify-between gap-4">
        <div className="max-w-2xl space-y-2">
          <p className="text-[11px] font-medium uppercase tracking-wider text-slate-400 dark:text-slate-500">{AGENT_INTAKE_EYEBROW}</p>
          <h2 id={titleId} className="text-2xl font-medium tracking-tight text-slate-900 dark:text-slate-50">
            {AGENT_INTAKE_HEADLINE}
          </h2>
          <p className="text-sm leading-relaxed text-slate-500 dark:text-slate-400">{AGENT_INTAKE_SUBLINE}</p>
        </div>
        <div className="flex flex-col items-start gap-2 sm:items-end">
          <span
            data-m363-substrate-pill
            className="inline-flex items-center rounded-full border border-slate-300 bg-white px-3 py-1 text-[11px] font-medium tracking-wide text-slate-700 dark:border-slate-600 dark:bg-slate-950 dark:text-slate-200"
          >
            CPU_LIVE substrate
          </span>
          <span data-m363-reference-label className="text-[11px] tracking-wide text-slate-400 dark:text-slate-500">
            {referenceLabel}
          </span>
        </div>
      </header>

      <div data-m363-selector className="space-y-3">
        <div role="group" aria-label="Acquisition channel" className="flex flex-wrap gap-2">
          {channelOptions.map((option) => {
            const active = option.id === channel;
            return (
              <button
                key={option.id}
                type="button"
                data-m363-channel-option={option.id}
                aria-pressed={active ? "true" : "false"}
                onClick={() => setChannel(option.id)}
                className={
                  "rounded-full border px-3 py-1 text-xs font-medium transition-colors " +
                  (active
                    ? "border-slate-900 bg-slate-900 text-white dark:border-slate-100 dark:bg-slate-100 dark:text-slate-900"
                    : "border-slate-200 text-slate-500 hover:text-slate-800 dark:border-slate-700 dark:text-slate-400 dark:hover:text-slate-100")
                }
              >
                {option.label}
              </button>
            );
          })}
        </div>
        <div role="tablist" aria-label="Admitted workload" className="grid gap-2 sm:grid-cols-2 lg:grid-cols-4">
          {pool.map((w) => {
            const active = w.workloadId === selected.workloadId;
            return (
              <button
                key={w.workloadId}
                type="button"
                role="tab"
                data-m363-workload-option={w.workloadId}
                aria-selected={active ? "true" : "false"}
                onClick={() => setSelectedId(w.workloadId)}
                className={
                  "rounded-2xl border px-4 py-3 text-left transition-colors " +
                  (active
                    ? "border-slate-900 bg-slate-50 dark:border-slate-100 dark:bg-slate-900/60"
                    : "border-slate-200 hover:border-slate-300 dark:border-slate-800 dark:hover:border-slate-700")
                }
              >
                <span className="block text-sm font-medium text-slate-800 dark:text-slate-100">{profileLabel(w.profileId)}</span>
                <span className="mt-1 block text-[11px] text-slate-500 dark:text-slate-400">
                  {ACQUISITION_CHANNEL_LABELS[w.acquisitionChannel]}
                </span>
              </button>
            );
          })}
        </div>
      </div>

      <div
        data-m363-workload-detail={selected.workloadId}
        className="space-y-6 rounded-2xl border border-slate-200 p-5 sm:p-6 dark:border-slate-800"
      >
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="space-y-1">
            <p className="text-lg font-medium tracking-tight text-slate-900 dark:text-slate-50">{profileLabel(selected.profileId)}</p>
            <p data-m363-workload-id className="font-mono text-xs text-slate-500 dark:text-slate-400">{selected.workloadId}</p>
          </div>
          <div className="flex flex-wrap gap-2">
            <span
              data-m363-channel-badge={selected.acquisitionChannel}
              className="inline-flex items-center rounded-full border border-slate-200 bg-slate-50 px-3 py-1 text-[11px] font-medium text-slate-700 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200"
            >
              {ACQUISITION_CHANNEL_LABELS[selected.acquisitionChannel]}
            </span>
            <span
              data-m363-cpu-live-badge
              className="inline-flex items-center rounded-full border border-emerald-200 bg-emerald-50 px-3 py-1 text-[11px] font-medium text-emerald-800 dark:border-emerald-900 dark:bg-emerald-950/40 dark:text-emerald-200"
            >
              {CPU_LIVE_VERIFIED_LABEL}
            </span>
          </div>
        </div>

        <dl data-m363-summary-cards className="grid gap-4 sm:grid-cols-3">
          <div data-m363-card="dominant-bottleneck" className="space-y-2 rounded-2xl border border-slate-200 bg-slate-50/60 p-5 dark:border-slate-800 dark:bg-slate-900/40">
            <dt className="text-[11px] font-medium uppercase tracking-wider text-slate-400 dark:text-slate-500">Dominant bottleneck</dt>
            <dd data-m363-dominant className="text-lg font-medium leading-snug text-slate-900 dark:text-slate-50">
              {BOTTLENECK_LABELS[selected.dominantBottleneck]}
            </dd>
            <dd className="font-mono text-[11px] text-slate-400 dark:text-slate-500">{selected.dominantBottleneck}</dd>
          </div>
          <div data-m363-card="secondary-bottleneck" className="space-y-2 rounded-2xl border border-slate-200 bg-slate-50/60 p-5 dark:border-slate-800 dark:bg-slate-900/40">
            <dt className="text-[11px] font-medium uppercase tracking-wider text-slate-400 dark:text-slate-500">Secondary bottleneck</dt>
            <dd data-m363-secondary className="text-lg font-medium leading-snug text-slate-900 dark:text-slate-50">
              {BOTTLENECK_LABELS[selected.secondaryBottleneck]}
            </dd>
            <dd className="font-mono text-[11px] text-slate-400 dark:text-slate-500">{selected.secondaryBottleneck}</dd>
          </div>
          <div data-m363-card="worker-envelope" className="space-y-2 rounded-2xl border border-slate-200 bg-slate-50/60 p-5 dark:border-slate-800 dark:bg-slate-900/40">
            <dt className="text-[11px] font-medium uppercase tracking-wider text-slate-400 dark:text-slate-500">Feasible worker envelope</dt>
            <dd data-m363-envelope className="text-lg font-medium leading-snug text-slate-900 dark:text-slate-50">
              {env.minRecommendedWorkers === env.maxRecommendedWorkers
                ? String(env.minRecommendedWorkers) + " CPU_LIVE workers"
                : String(env.minRecommendedWorkers) + "–" + String(env.maxRecommendedWorkers) + " CPU_LIVE workers"}
            </dd>
            <dd data-m363-warm-pool={env.warmPoolRequired ? "required" : "optional"} className="text-xs text-slate-500 dark:text-slate-400">
              {env.warmPoolRequired ? "Warm pool required" : "Warm pool optional"}
            </dd>
          </div>
        </dl>

        <div data-m363-cost-strip className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <p className="text-sm font-medium text-slate-700 dark:text-slate-200">Where the cost goes</p>
            <p data-m363-conserved className="text-xs text-slate-500 dark:text-slate-400">
              {FIVE_SHARES_CONSERVED_LABEL + " · residual " + String(selected.conservationResidual)}
            </p>
          </div>
          <div data-m363-proportion-bar className="flex h-2.5 w-full overflow-hidden rounded-full bg-slate-100 dark:bg-slate-800" aria-hidden="true">
            {orderedShares.map((s) => (
              <span key={s.termId} data-m363-bar-segment={s.termId} className={TERM_BAR_TONES[s.termId]} style={{ width: s.costShare * 100 + "%" }} />
            ))}
          </div>
          <ul className="grid gap-3 sm:grid-cols-5">
            {orderedShares.map((s) => (
              <li key={s.termId} data-m363-cost-term={s.termId} className="space-y-1">
                <p className="flex items-center gap-2 text-xs font-medium text-slate-600 dark:text-slate-300">
                  <span aria-hidden="true" className={"inline-block h-2 w-2 rounded-full " + TERM_BAR_TONES[s.termId]} />
                  {COST_TERM_LABELS[s.termId]}
                </p>
                <p className="text-sm tabular-nums text-slate-900 dark:text-slate-50">{formatUnits(s.costUnits)}</p>
                <p className="text-[11px] tabular-nums text-slate-400 dark:text-slate-500">{formatShare(s.costShare)}</p>
              </li>
            ))}
          </ul>
        </div>

        <dl data-m363-verification-row className="grid gap-4 sm:grid-cols-3">
          <div data-m363-guard="m331" className="space-y-1">
            <dt className="text-xs text-slate-500 dark:text-slate-400">Calibration guard</dt>
            <dd className="font-mono text-[11px] text-slate-700 dark:text-slate-200">{selected.looCvGateStatus}</dd>
          </div>
          <div data-m363-oracle className="space-y-1">
            <dt className="text-xs text-slate-500 dark:text-slate-400">Independent oracle</dt>
            <dd className="font-mono text-[11px] text-slate-700 dark:text-slate-200">{selected.oracleVerdict}</dd>
          </div>
          <div data-m363-dossier className="space-y-1">
            <dt className="text-xs text-slate-500 dark:text-slate-400">Signed discovery dossier</dt>
            <dd className="font-mono text-[11px] text-slate-700 dark:text-slate-200" title={selected.discoveryDossierSha256}>
              {shortSeal(selected.discoveryDossierSha256)}
            </dd>
          </div>
        </dl>
      </div>

      <div className="rounded-2xl border border-slate-200 dark:border-slate-800">
        <button
          type="button"
          data-m363-discovery-toggle
          aria-expanded={discoveryExpanded ? "true" : "false"}
          aria-controls={drawerId}
          onClick={() => setDiscoveryExpanded(!discoveryExpanded)}
          className="flex w-full items-center justify-between gap-3 px-5 py-4 text-left text-sm font-medium text-slate-700 dark:text-slate-200"
        >
          <span>{DISCOVERY_DRAWER_LABEL}</span>
          <span aria-hidden="true" className="text-xs text-slate-400 dark:text-slate-500">
            {discoveryExpanded ? "Hide" : "Show"}
          </span>
        </button>
        {discoveryExpanded ? (
          <div id={drawerId} data-m363-discovery-drawer className="border-t border-slate-200 px-5 py-4 dark:border-slate-800">
            <dl className="divide-y divide-slate-100 text-xs dark:divide-slate-800/80">
              {[
                ["Workload kind", selected.workloadKind],
                ["Discovery gate", selected.discoveryGateDecision],
                ["Discovery dossier SHA-256", selected.discoveryDossierSha256],
                ["Total cost units", formatUnits(selected.totalCostUnits)],
                ["Cost share sum", selected.costShareSum.toFixed(2)],
                ["Customer savings", vm.boundaries.customerSavingsStatus],
                ["Acquisition gate", "LOCKED (0 of 5)"],
                ["Live execution substrate", vm.boundaries.liveExecutionSubstrate],
                ["GPU/TPU", "GPU/TPU " + vm.boundaries.gpuTpuStatus],
                ["Virtual Silicon", "Virtual Silicon " + vm.boundaries.virtualSiliconStatus + " (evidence only, cannot override CPU gate)"],
                ["Physical board", "Physical board: needs real board"],
              ].map(([label, value]) => (
                <div key={label} data-m363-discovery-row={label} className="flex flex-wrap items-baseline justify-between gap-3 py-2.5">
                  <dt className="text-slate-500 dark:text-slate-400">{label}</dt>
                  <dd className="break-all font-mono text-slate-700 dark:text-slate-200">{value}</dd>
                </div>
              ))}
            </dl>
          </div>
        ) : null}
      </div>

      {showFooter ? (
        <p data-m363-honesty-footer className="text-[11px] leading-relaxed text-slate-400 dark:text-slate-500">
          {AGENT_INTAKE_HONESTY_FOOTER}
        </p>
      ) : null}
    </section>
  );
}

export default AgentWorkloadIntakePanel;
