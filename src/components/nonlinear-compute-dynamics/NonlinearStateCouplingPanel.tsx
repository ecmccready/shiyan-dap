"use client";

/**
 * M383 - Nonlinear State & Coupling Panel.
 * PR 16 of 20 in the M368-M387 Shiyan Multiscale Virtual Chip - Nonlinear Compute Dynamics Engine
 * sequential additive rollout (Pass 4: Calm /workbench UI/UX Loop).
 *
 * A calm, premium "use client" panel that presents the five interacting scales of the nonlinear
 * compute dynamics model (Workload, Kernel, Virtual Chip (SIMULATION_ONLY), Interconnect,
 * Autonomous Optimization), the state vector X(t) = [C, M, B, L, P], the dynamics
 * dX/dt = F(X, U) + K(X), and the Schwarzschild-inspired quadratic u^2 contention-cliff thresholds.
 *
 * Browser safety: imports only React. The reference view model embedded below is an illustrative
 * reference state for the dynamics model. It is not a CPU_LIVE measurement and not a customer run.
 * Callers may pass a different plain view model; it is validated fail-closed before anything renders.
 *
 * Fail-closed: validateNonlinearStateCouplingViewModel rejects missing, malformed, non-finite,
 * out-of-range, non-CPU_LIVE, override, GPU-claim, or dishonest-boundary data. On failure, and in
 * the loading or error state, the panel renders only a calm unavailable card with no figures.
 */

import { useId, useState } from "react";

export const M383_MILESTONE = "M383" as const;
export const M383_CONTRACT = "aethel.nonlinear-compute-dynamics.m383-nonlinear-state-coupling-panel/1" as const;
export const M383_PR_POSITION = "PR 16 of 20 (M368-M387)" as const;
export const M383_SECTION = "nonlinearStateAndCoupling" as const;

export const NONLINEAR_STATE_HONESTY_FOOTER =
  "CPU_LIVE sole live substrate · Virtual Silicon SIMULATION_ONLY · canOverrideCpuGate: false · Acquisition gate LOCKED (0 of 5) · Customer savings UNMEASURED_UNTIL_CUSTOMER_RUN · Physical board: needs real board" as const;

export const NONLINEAR_STATE_EYEBROW = "Multiscale Virtual Chip · Nonlinear Compute Dynamics" as const;
export const NONLINEAR_STATE_HEADLINE = "See where contention turns nonlinear, before it costs you." as const;
export const NONLINEAR_STATE_SUBLINE =
  "Five interacting scales, one state vector, and the quadratic contention thresholds that decide when a schedule stops scaling." as const;
export const NONLINEAR_STATE_EQUATION = "dX/dt = F(X, U) + K(X)" as const;
export const STATE_VECTOR_LABEL = "X(t) = [C, M, B, L, P]" as const;
export const REFERENCE_STATE_LABEL = "Illustrative reference state · not a CPU_LIVE measurement" as const;
export const VIRTUAL_CHIP_BADGE = "Virtual Chip · SIMULATION_ONLY" as const;
export const CLIFF_DRAWER_LABEL = "Inspect coupling terms and cliff rule" as const;
export const UNAVAILABLE_TITLE = "Nonlinear state view unavailable" as const;
export const UNAVAILABLE_BODY =
  "The nonlinear state and coupling record could not be confirmed, so no state, coupling, or threshold figures are shown. Refresh the studio view, or return once a confirmed record is available." as const;
export const LOADING_TITLE = "Loading nonlinear state view" as const;
export const LOADING_BODY =
  "The nonlinear state and coupling record is being retrieved. Figures appear only after it is confirmed." as const;

export const CLIFF_TOLERANCE = 1e-9 as const;

export const SCALE_IDS = ["workload", "kernel", "virtual_chip", "interconnect", "autonomous_optimization"] as const;
export type ScaleId = (typeof SCALE_IDS)[number];

export const SCALE_LABELS: Readonly<Record<ScaleId, string>> = Object.freeze({
  workload: "Workload",
  kernel: "Kernel",
  virtual_chip: "Virtual Chip (SIMULATION_ONLY)",
  interconnect: "Interconnect",
  autonomous_optimization: "Autonomous Optimization",
});

export const STATE_COMPONENT_IDS = ["C", "M", "B", "L", "P"] as const;
export type StateComponentId = (typeof STATE_COMPONENT_IDS)[number];

export const STATE_COMPONENT_LABELS: Readonly<Record<StateComponentId, string>> = Object.freeze({
  C: "Compute occupancy",
  M: "Memory pressure",
  B: "Interconnect bandwidth pressure",
  L: "Coordination latency pressure",
  P: "Parallelism pressure",
});

export const CLIFF_REGIMES = ["LINEAR_REGIME", "QUADRATIC_DOMINANT", "CONTENTION_CLIFF"] as const;
export type CliffRegime = (typeof CLIFF_REGIMES)[number];

export const CLIFF_REGIME_LABELS: Readonly<Record<CliffRegime, string>> = Object.freeze({
  LINEAR_REGIME: "Linear regime",
  QUADRATIC_DOMINANT: "Quadratic term dominant",
  CONTENTION_CLIFF: "Past contention cliff",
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
  "BLACKWELL_MEASURED",
]);

export interface ScaleView {
  readonly scaleId: ScaleId;
  readonly label: string;
  readonly role: string;
  readonly mode: "CPU_LIVE_GOVERNED" | "SIMULATION_ONLY";
  readonly evidenceOnly: boolean;
}

export interface StateComponentView {
  readonly componentId: StateComponentId;
  readonly label: string;
  readonly value: number;
}

export interface CouplingTermView {
  readonly termId: string;
  readonly left: StateComponentId;
  readonly right: StateComponentId;
  readonly coefficient: number;
  readonly kind: "QUADRATIC_SELF" | "BILINEAR_CROSS";
}

export interface ContentionSampleView {
  readonly utilization: number;
  readonly linearDrift: number;
  readonly quadraticCoupling: number;
  readonly regime: CliffRegime;
}

export interface ContentionCliffView {
  readonly controlLabel: "u";
  readonly inspiration: "SCHWARZSCHILD_QUADRATIC_U2_TERM_MATHEMATICAL_INSPIRATION_ONLY";
  readonly linearCoefficient: number;
  readonly quadraticCoefficient: number;
  readonly quadraticDominanceOnset: number;
  readonly cliffThreshold: number;
  readonly samples: readonly ContentionSampleView[];
}

export interface NonlinearStateBoundariesView {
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

export interface NonlinearStateCouplingViewModel {
  readonly contract: typeof M383_CONTRACT;
  readonly section: typeof M383_SECTION;
  readonly recordLabel: "ILLUSTRATIVE_REFERENCE_STATE" | "CPU_LIVE_CALIBRATED_STATE";
  readonly substrate: "CPU_LIVE";
  readonly scales: readonly ScaleView[];
  readonly stateVector: readonly StateComponentView[];
  readonly couplingTerms: readonly CouplingTermView[];
  readonly contentionCliff: ContentionCliffView;
  readonly boundaries: NonlinearStateBoundariesView;
}

export type NonlinearStateRejectionCode =
  | "REJECTED_MISSING_DATA"
  | "REJECTED_MALFORMED_DATA"
  | "REJECTED_UNKNOWN_CONTRACT"
  | "REJECTED_FABRICATED_SUBSTRATE"
  | "REJECTED_NON_CPU_LIVE_SUBSTRATE"
  | "REJECTED_SIMULATION_OVERRIDE_FORBIDDEN"
  | "REJECTED_BOUNDARY_DISHONEST"
  | "REJECTED_SCALE_SET_MISMATCH"
  | "REJECTED_VIRTUAL_CHIP_NOT_SIMULATION_ONLY"
  | "REJECTED_STATE_VECTOR_MISMATCH"
  | "REJECTED_STATE_OUT_OF_RANGE"
  | "REJECTED_MALFORMED_COUPLING"
  | "REJECTED_NON_FINITE_NUMBER"
  | "REJECTED_NEGATIVE_NUMBER"
  | "REJECTED_CLIFF_RULE_MISMATCH"
  | "REJECTED_REGIME_MISMATCH"
  | "REJECTED_ACHIEVED_SAVINGS_CLAIM";

export type NonlinearStateValidation =
  | { readonly ok: true; readonly viewModel: NonlinearStateCouplingViewModel }
  | { readonly ok: false; readonly code: NonlinearStateRejectionCode; readonly detail: string };

function isRecord(value: unknown): value is Record<string, unknown> {
  return value !== null && typeof value === "object" && !Array.isArray(value);
}

function isFiniteNumber(value: unknown): value is number {
  return typeof value === "number" && Number.isFinite(value);
}

function isNonEmptyString(value: unknown): value is string {
  return typeof value === "string" && value.trim().length > 0;
}

function includesString(list: readonly string[], value: unknown): boolean {
  return typeof value === "string" && list.includes(value);
}

function reject(code: NonlinearStateRejectionCode, detail: string): NonlinearStateValidation {
  return { ok: false, code, detail };
}

function scanForbiddenClaims(value: unknown, depth: number): NonlinearStateRejectionCode | null {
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
      if ((key === "virtualSiliconEvidenceOnly" || key === "evidenceOnly") && child === false && key !== "evidenceOnly") {
        return "REJECTED_SIMULATION_OVERRIDE_FORBIDDEN";
      }
      if (key === "virtualSiliconEvidenceOnly" && child !== true) return "REJECTED_SIMULATION_OVERRIDE_FORBIDDEN";
      if ((key === "claimedAchievedSavings" || key === "claimedCustomerSavings" || key === "achievedSavings") && child !== false) {
        return "REJECTED_ACHIEVED_SAVINGS_CLAIM";
      }
      const hit = scanForbiddenClaims(child, depth + 1);
      if (hit !== null) return hit;
    }
  }
  return null;
}

/** Regime implied by the quadratic u^2 rule: dominance onset a/k, cliff 2a/k. */
export function classifyContentionRegime(utilization: number, linearCoefficient: number, quadraticCoefficient: number): CliffRegime {
  const quadratic = quadraticCoefficient * utilization * utilization;
  const linear = linearCoefficient * utilization;
  if (quadratic > 2 * linear + CLIFF_TOLERANCE) return "CONTENTION_CLIFF";
  if (quadratic > linear + CLIFF_TOLERANCE) return "QUADRATIC_DOMINANT";
  return "LINEAR_REGIME";
}

export function validateNonlinearStateCouplingViewModel(input: unknown): NonlinearStateValidation {
  try {
    if (input === undefined || input === null) return reject("REJECTED_MISSING_DATA", "view model missing");
    if (!isRecord(input)) return reject("REJECTED_MALFORMED_DATA", "view model is not an object");
    const forbidden = scanForbiddenClaims(input, 0);
    if (forbidden !== null) return reject(forbidden, "forbidden claim in view model");

    if (input.contract !== M383_CONTRACT) return reject("REJECTED_UNKNOWN_CONTRACT", "contract mismatch");
    if (input.section !== M383_SECTION) return reject("REJECTED_MALFORMED_DATA", "section mismatch");
    if (input.substrate !== "CPU_LIVE") return reject("REJECTED_NON_CPU_LIVE_SUBSTRATE", "substrate is not CPU_LIVE");
    if (input.recordLabel !== "ILLUSTRATIVE_REFERENCE_STATE" && input.recordLabel !== "CPU_LIVE_CALIBRATED_STATE") {
      return reject("REJECTED_MALFORMED_DATA", "record label unknown");
    }

    const scales = input.scales;
    if (!Array.isArray(scales) || scales.length !== SCALE_IDS.length) return reject("REJECTED_SCALE_SET_MISMATCH", "five scales required");
    for (let i = 0; i < SCALE_IDS.length; i += 1) {
      const s: unknown = scales[i];
      if (!isRecord(s)) return reject("REJECTED_SCALE_SET_MISMATCH", "scale is not an object");
      if (s.scaleId !== SCALE_IDS[i]) return reject("REJECTED_SCALE_SET_MISMATCH", "scale order or id mismatch");
      if (s.label !== SCALE_LABELS[SCALE_IDS[i]]) return reject("REJECTED_SCALE_SET_MISMATCH", "scale label mismatch");
      if (!isNonEmptyString(s.role)) return reject("REJECTED_MALFORMED_DATA", "scale role missing");
      if (s.scaleId === "virtual_chip") {
        if (s.mode !== "SIMULATION_ONLY" || s.evidenceOnly !== true) {
          return reject("REJECTED_VIRTUAL_CHIP_NOT_SIMULATION_ONLY", "virtual chip must be SIMULATION_ONLY evidence");
        }
      } else if (s.mode !== "CPU_LIVE_GOVERNED" && s.mode !== "SIMULATION_ONLY") {
        return reject("REJECTED_MALFORMED_DATA", "scale mode unknown");
      }
    }

    const state = input.stateVector;
    if (!Array.isArray(state) || state.length !== STATE_COMPONENT_IDS.length) {
      return reject("REJECTED_STATE_VECTOR_MISMATCH", "state vector must have five components");
    }
    for (let i = 0; i < STATE_COMPONENT_IDS.length; i += 1) {
      const c: unknown = state[i];
      if (!isRecord(c)) return reject("REJECTED_STATE_VECTOR_MISMATCH", "state component is not an object");
      if (c.componentId !== STATE_COMPONENT_IDS[i]) return reject("REJECTED_STATE_VECTOR_MISMATCH", "state component order mismatch");
      if (!isFiniteNumber(c.value)) return reject("REJECTED_NON_FINITE_NUMBER", "state value not finite");
      if (c.value < 0 || c.value > 1) return reject("REJECTED_STATE_OUT_OF_RANGE", "state value outside [0, 1]");
    }

    const terms = input.couplingTerms;
    if (!Array.isArray(terms) || terms.length === 0) return reject("REJECTED_MALFORMED_COUPLING", "coupling terms missing");
    const termIds = new Set<string>();
    for (const t of terms as readonly unknown[]) {
      if (!isRecord(t)) return reject("REJECTED_MALFORMED_COUPLING", "coupling term is not an object");
      if (!isNonEmptyString(t.termId) || termIds.has(t.termId)) return reject("REJECTED_MALFORMED_COUPLING", "coupling term id missing or duplicate");
      termIds.add(t.termId);
      if (!includesString(STATE_COMPONENT_IDS, t.left) || !includesString(STATE_COMPONENT_IDS, t.right)) {
        return reject("REJECTED_MALFORMED_COUPLING", "coupling term references unknown component");
      }
      if (!isFiniteNumber(t.coefficient)) return reject("REJECTED_NON_FINITE_NUMBER", "coupling coefficient not finite");
      const expectedKind = t.left === t.right ? "QUADRATIC_SELF" : "BILINEAR_CROSS";
      if (t.kind !== expectedKind) return reject("REJECTED_MALFORMED_COUPLING", "coupling kind mismatch");
    }

    const cliff = input.contentionCliff;
    if (!isRecord(cliff)) return reject("REJECTED_CLIFF_RULE_MISMATCH", "contention cliff missing");
    if (cliff.controlLabel !== "u") return reject("REJECTED_CLIFF_RULE_MISMATCH", "control label mismatch");
    if (cliff.inspiration !== "SCHWARZSCHILD_QUADRATIC_U2_TERM_MATHEMATICAL_INSPIRATION_ONLY") {
      return reject("REJECTED_CLIFF_RULE_MISMATCH", "inspiration label mismatch");
    }
    const a = cliff.linearCoefficient;
    const k = cliff.quadraticCoefficient;
    if (!isFiniteNumber(a) || !isFiniteNumber(k) || a <= 0 || k <= 0) return reject("REJECTED_CLIFF_RULE_MISMATCH", "coefficients must be positive");
    if (!isFiniteNumber(cliff.quadraticDominanceOnset) || Math.abs(cliff.quadraticDominanceOnset - a / k) > CLIFF_TOLERANCE) {
      return reject("REJECTED_CLIFF_RULE_MISMATCH", "dominance onset is not a/k");
    }
    if (!isFiniteNumber(cliff.cliffThreshold) || Math.abs(cliff.cliffThreshold - (2 * a) / k) > CLIFF_TOLERANCE) {
      return reject("REJECTED_CLIFF_RULE_MISMATCH", "cliff threshold is not 2a/k");
    }
    const samples = cliff.samples;
    if (!Array.isArray(samples) || samples.length < 2) return reject("REJECTED_CLIFF_RULE_MISMATCH", "contention samples missing");
    let previous = -1;
    for (const s of samples as readonly unknown[]) {
      if (!isRecord(s)) return reject("REJECTED_CLIFF_RULE_MISMATCH", "sample is not an object");
      const u = s.utilization;
      if (!isFiniteNumber(u) || u > 1) return reject("REJECTED_STATE_OUT_OF_RANGE", "utilization outside [0, 1]");
      if (u <= previous) return reject("REJECTED_CLIFF_RULE_MISMATCH", "samples not strictly increasing");
      previous = u;
      if (!isFiniteNumber(s.linearDrift) || Math.abs(s.linearDrift - a * u) > CLIFF_TOLERANCE) {
        return reject("REJECTED_CLIFF_RULE_MISMATCH", "linear drift is not a*u");
      }
      if (!isFiniteNumber(s.quadraticCoupling) || Math.abs(s.quadraticCoupling - k * u * u) > CLIFF_TOLERANCE) {
        return reject("REJECTED_CLIFF_RULE_MISMATCH", "quadratic coupling is not k*u^2");
      }
      if (s.regime !== classifyContentionRegime(u, a, k)) return reject("REJECTED_REGIME_MISMATCH", "sample regime disagrees with rule");
    }

    const b = input.boundaries;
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
    if (b.claimedAchievedSavings !== false || b.customerSavingsStatus !== "UNMEASURED_UNTIL_CUSTOMER_RUN") {
      return reject("REJECTED_ACHIEVED_SAVINGS_CLAIM", "customer savings status is not unmeasured");
    }

    return { ok: true, viewModel: input as unknown as NonlinearStateCouplingViewModel };
  } catch {
    return reject("REJECTED_MALFORMED_DATA", "view model could not be read");
  }
}

const REFERENCE_LINEAR = 0.6;
const REFERENCE_QUADRATIC = 1.5;

function referenceSample(u: number): ContentionSampleView {
  return {
    utilization: u,
    linearDrift: REFERENCE_LINEAR * u,
    quadraticCoupling: REFERENCE_QUADRATIC * u * u,
    regime: classifyContentionRegime(u, REFERENCE_LINEAR, REFERENCE_QUADRATIC),
  };
}

/** Illustrative reference state for the dynamics model. Not a CPU_LIVE measurement. */
export const M383_REFERENCE_VIEW_MODEL: NonlinearStateCouplingViewModel = Object.freeze({
  contract: M383_CONTRACT,
  section: M383_SECTION,
  recordLabel: "ILLUSTRATIVE_REFERENCE_STATE",
  substrate: "CPU_LIVE",
  scales: Object.freeze([
    { scaleId: "workload", label: SCALE_LABELS.workload, role: "Arrival intensity and useful-work demand of the acquired workload", mode: "CPU_LIVE_GOVERNED", evidenceOnly: false },
    { scaleId: "kernel", label: SCALE_LABELS.kernel, role: "Tile size, partition count, and schedule shape executed on CPU_LIVE", mode: "CPU_LIVE_GOVERNED", evidenceOnly: false },
    { scaleId: "virtual_chip", label: SCALE_LABELS.virtual_chip, role: "Simulated multiscale chip model used only as added evidence", mode: "SIMULATION_ONLY", evidenceOnly: true },
    { scaleId: "interconnect", label: SCALE_LABELS.interconnect, role: "In-process transfer and collective pressure between CPU_LIVE workers", mode: "CPU_LIVE_GOVERNED", evidenceOnly: false },
    { scaleId: "autonomous_optimization", label: SCALE_LABELS.autonomous_optimization, role: "Verified strategy search that proposes the control U", mode: "CPU_LIVE_GOVERNED", evidenceOnly: false },
  ] as const),
  stateVector: Object.freeze([
    { componentId: "C", label: STATE_COMPONENT_LABELS.C, value: 0.72 },
    { componentId: "M", label: STATE_COMPONENT_LABELS.M, value: 0.61 },
    { componentId: "B", label: STATE_COMPONENT_LABELS.B, value: 0.48 },
    { componentId: "L", label: STATE_COMPONENT_LABELS.L, value: 0.39 },
    { componentId: "P", label: STATE_COMPONENT_LABELS.P, value: 0.55 },
  ] as const),
  couplingTerms: Object.freeze([
    { termId: "K_MM", left: "M", right: "M", coefficient: 0.42, kind: "QUADRATIC_SELF" },
    { termId: "K_BB", left: "B", right: "B", coefficient: 0.58, kind: "QUADRATIC_SELF" },
    { termId: "K_LL", left: "L", right: "L", coefficient: 0.31, kind: "QUADRATIC_SELF" },
    { termId: "K_MB", left: "M", right: "B", coefficient: 0.27, kind: "BILINEAR_CROSS" },
    { termId: "K_BL", left: "B", right: "L", coefficient: 0.22, kind: "BILINEAR_CROSS" },
    { termId: "K_CP", left: "C", right: "P", coefficient: 0.18, kind: "BILINEAR_CROSS" },
  ] as const),
  contentionCliff: Object.freeze({
    controlLabel: "u",
    inspiration: "SCHWARZSCHILD_QUADRATIC_U2_TERM_MATHEMATICAL_INSPIRATION_ONLY",
    linearCoefficient: REFERENCE_LINEAR,
    quadraticCoefficient: REFERENCE_QUADRATIC,
    quadraticDominanceOnset: REFERENCE_LINEAR / REFERENCE_QUADRATIC,
    cliffThreshold: (2 * REFERENCE_LINEAR) / REFERENCE_QUADRATIC,
    samples: Object.freeze([0.2, 0.4, 0.6, 0.8, 0.95].map(referenceSample)),
  }),
  boundaries: Object.freeze({
    liveExecutionSubstrate: "CPU_LIVE",
    gpuTpuStatus: "NOT_AVAILABLE",
    hbmStatus: "NOT_AVAILABLE",
    rdmaStatus: "NOT_AVAILABLE",
    virtualSiliconStatus: "SIMULATION_ONLY",
    virtualSiliconEvidenceOnly: true,
    canOverrideCpuGate: false,
    acquisitionGateStatus: "LOCKED_0_OF_5",
    customerSavingsStatus: "UNMEASURED_UNTIL_CUSTOMER_RUN",
    claimedAchievedSavings: false,
    physicalBoardStatus: "needs real board",
  }),
} as const);

export interface NonlinearStateCouplingPanelProps {
  readonly viewModel?: unknown;
  readonly loading?: boolean;
  readonly error?: boolean;
  readonly defaultScaleId?: ScaleId;
  readonly defaultCliffExpanded?: boolean;
  readonly showHonestyFooter?: boolean;
}

function fmt(value: number): string {
  return value.toFixed(2);
}

function UnavailableCard(props: { readonly loading: boolean }) {
  return (
    <section
      data-m383-state-panel
      data-m383-state={props.loading ? "loading" : "unavailable"}
      data-evidence-only="true"
      aria-label="Nonlinear state and coupling"
      className="space-y-6 rounded-3xl border border-slate-200 bg-white p-6 sm:p-8 dark:border-slate-800 dark:bg-slate-950"
    >
      <p className="text-[11px] font-medium uppercase tracking-wider text-slate-400 dark:text-slate-500">{NONLINEAR_STATE_EYEBROW}</p>
      <div
        data-m383-banner={props.loading ? "loading" : "unavailable"}
        role="status"
        className="rounded-2xl border border-slate-200 bg-slate-50 px-6 py-5 text-sm leading-relaxed text-slate-600 dark:border-slate-800 dark:bg-slate-900/40 dark:text-slate-300"
      >
        <p className="font-medium text-slate-700 dark:text-slate-200">{props.loading ? LOADING_TITLE : UNAVAILABLE_TITLE}</p>
        <p className="mt-1">{props.loading ? LOADING_BODY : UNAVAILABLE_BODY}</p>
      </div>
    </section>
  );
}

const REGIME_TONES: Readonly<Record<CliffRegime, string>> = Object.freeze({
  LINEAR_REGIME: "text-slate-600 dark:text-slate-300",
  QUADRATIC_DOMINANT: "text-amber-700 dark:text-amber-300",
  CONTENTION_CLIFF: "text-rose-700 dark:text-rose-300",
});

export function NonlinearStateCouplingPanel(props: NonlinearStateCouplingPanelProps) {
  const { viewModel, loading, error, defaultScaleId, defaultCliffExpanded, showHonestyFooter } = props;
  const titleId = useId();
  const drawerId = useId();
  const [scaleId, setScaleId] = useState<ScaleId>(
    defaultScaleId !== undefined && includesString(SCALE_IDS, defaultScaleId) ? defaultScaleId : "workload",
  );
  const [cliffExpanded, setCliffExpanded] = useState<boolean>(defaultCliffExpanded === true);

  if (loading === true) return <UnavailableCard loading={true} />;
  if (error === true) return <UnavailableCard loading={false} />;
  const candidate = viewModel === undefined ? M383_REFERENCE_VIEW_MODEL : viewModel;
  const validation = validateNonlinearStateCouplingViewModel(candidate);
  if (!validation.ok) return <UnavailableCard loading={false} />;

  const vm = validation.viewModel;
  const selectedScale = vm.scales.find((s) => s.scaleId === scaleId) ?? vm.scales[0];
  const cliff = vm.contentionCliff;
  const showFooter = showHonestyFooter !== false;
  const maxTerm = Math.max(0.01, ...cliff.samples.map((s) => Math.max(s.linearDrift, s.quadraticCoupling)));

  return (
    <section
      data-m383-state-panel
      data-m383-state="ready"
      data-m383-selected-scale={selectedScale.scaleId}
      data-evidence-only="true"
      aria-labelledby={titleId}
      className="space-y-8 rounded-3xl border border-slate-200 bg-white p-6 sm:p-10 dark:border-slate-800 dark:bg-slate-950"
    >
      <header className="flex flex-wrap items-start justify-between gap-4">
        <div className="max-w-2xl space-y-2">
          <p className="text-[11px] font-medium uppercase tracking-wider text-slate-400 dark:text-slate-500">{NONLINEAR_STATE_EYEBROW}</p>
          <h2 id={titleId} className="text-2xl font-medium tracking-tight text-slate-900 dark:text-slate-50">
            {NONLINEAR_STATE_HEADLINE}
          </h2>
          <p className="text-sm leading-relaxed text-slate-500 dark:text-slate-400">{NONLINEAR_STATE_SUBLINE}</p>
        </div>
        <div className="flex flex-col items-start gap-2 sm:items-end">
          <span
            data-m383-substrate-pill
            className="inline-flex items-center rounded-full border border-slate-300 bg-white px-3 py-1 text-[11px] font-medium tracking-wide text-slate-700 dark:border-slate-600 dark:bg-slate-950 dark:text-slate-200"
          >
            CPU_LIVE sole live substrate
          </span>
          <span
            data-m383-virtual-chip-badge
            className="inline-flex items-center rounded-full border border-slate-200 bg-slate-50 px-3 py-1 text-[11px] font-medium text-slate-600 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300"
          >
            {VIRTUAL_CHIP_BADGE}
          </span>
          <span data-m383-reference-label className="text-[11px] tracking-wide text-slate-400 dark:text-slate-500">
            {vm.recordLabel === "ILLUSTRATIVE_REFERENCE_STATE" ? REFERENCE_STATE_LABEL : "CPU_LIVE calibrated state"}
          </span>
        </div>
      </header>

      <div data-m383-scales role="tablist" aria-label="Dynamics scale" className="grid gap-2 sm:grid-cols-3 lg:grid-cols-5">
        {vm.scales.map((s) => {
          const active = s.scaleId === selectedScale.scaleId;
          return (
            <button
              key={s.scaleId}
              type="button"
              role="tab"
              data-m383-scale-option={s.scaleId}
              aria-selected={active ? "true" : "false"}
              onClick={() => setScaleId(s.scaleId)}
              className={
                "rounded-2xl border px-4 py-3 text-left transition-colors " +
                (active
                  ? "border-slate-900 bg-slate-50 dark:border-slate-100 dark:bg-slate-900/60"
                  : "border-slate-200 hover:border-slate-300 dark:border-slate-800 dark:hover:border-slate-700")
              }
            >
              <span className="block text-sm font-medium text-slate-800 dark:text-slate-100">{s.label}</span>
              <span className="mt-1 block text-[11px] text-slate-500 dark:text-slate-400">
                {s.mode === "SIMULATION_ONLY" ? "SIMULATION_ONLY" : "CPU_LIVE governed"}
              </span>
            </button>
          );
        })}
      </div>

      <div
        data-m383-scale-detail={selectedScale.scaleId}
        className="space-y-2 rounded-2xl border border-slate-200 bg-slate-50/60 p-5 dark:border-slate-800 dark:bg-slate-900/40"
      >
        <p className="text-sm font-medium text-slate-800 dark:text-slate-100">{selectedScale.label}</p>
        <p className="text-sm leading-relaxed text-slate-500 dark:text-slate-400">{selectedScale.role}</p>
        {selectedScale.mode === "SIMULATION_ONLY" ? (
          <p data-m383-scale-sim-note className="text-xs text-slate-500 dark:text-slate-400">
            Added evidence only · cannot override the CPU gate (canOverrideCpuGate: false)
          </p>
        ) : null}
      </div>

      <div className="grid gap-6 lg:grid-cols-2">
        <div data-m383-state-vector className="space-y-4 rounded-2xl border border-slate-200 p-5 sm:p-6 dark:border-slate-800">
          <div className="flex flex-wrap items-baseline justify-between gap-2">
            <p className="text-sm font-medium text-slate-800 dark:text-slate-100">State vector</p>
            <p data-m383-state-vector-label className="font-mono text-xs text-slate-500 dark:text-slate-400">{STATE_VECTOR_LABEL}</p>
          </div>
          <ul className="space-y-3">
            {vm.stateVector.map((c) => (
              <li key={c.componentId} data-m383-state-component={c.componentId} className="space-y-1">
                <div className="flex items-baseline justify-between gap-3 text-xs">
                  <span className="text-slate-600 dark:text-slate-300">
                    <span className="font-mono font-medium text-slate-800 dark:text-slate-100">{c.componentId}</span> · {c.label}
                  </span>
                  <span className="font-mono text-slate-700 dark:text-slate-200">{fmt(c.value)}</span>
                </div>
                <div className="h-1.5 w-full overflow-hidden rounded-full bg-slate-100 dark:bg-slate-800" aria-hidden="true">
                  <div className="h-full rounded-full bg-slate-700 dark:bg-slate-300" style={{ width: (c.value * 100).toFixed(1) + "%" }} />
                </div>
              </li>
            ))}
          </ul>
          <p data-m383-equation className="font-mono text-xs text-slate-500 dark:text-slate-400">
            {NONLINEAR_STATE_EQUATION}
          </p>
          <p className="text-xs leading-relaxed text-slate-500 dark:text-slate-400">
            F(X, U) is the drift under control U; K(X) holds the nonlinear interactions, calibrated from measurements.
          </p>
        </div>

        <div data-m383-cliff className="space-y-4 rounded-2xl border border-slate-200 p-5 sm:p-6 dark:border-slate-800">
          <div className="flex flex-wrap items-baseline justify-between gap-2">
            <p className="text-sm font-medium text-slate-800 dark:text-slate-100">Quadratic u² contention cliff</p>
            <p className="font-mono text-xs text-slate-500 dark:text-slate-400">K(u) = k·u²</p>
          </div>
          <dl className="grid grid-cols-2 gap-3 text-xs">
            <div className="rounded-xl bg-slate-50 p-3 dark:bg-slate-900/40">
              <dt className="text-slate-500 dark:text-slate-400">Quadratic dominance onset (a/k)</dt>
              <dd data-m383-onset className="mt-1 font-mono text-base text-slate-800 dark:text-slate-100">{fmt(cliff.quadraticDominanceOnset)}</dd>
            </div>
            <div className="rounded-xl bg-slate-50 p-3 dark:bg-slate-900/40">
              <dt className="text-slate-500 dark:text-slate-400">Contention cliff (2a/k)</dt>
              <dd data-m383-cliff-threshold className="mt-1 font-mono text-base text-slate-800 dark:text-slate-100">{fmt(cliff.cliffThreshold)}</dd>
            </div>
          </dl>
          <table className="w-full text-xs">
            <thead>
              <tr className="text-left text-slate-500 dark:text-slate-400">
                <th className="py-1 font-medium">u</th>
                <th className="py-1 font-medium">Linear a·u</th>
                <th className="py-1 font-medium">Quadratic k·u²</th>
                <th className="py-1 font-medium">Regime</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800/80">
              {cliff.samples.map((s) => (
                <tr key={s.utilization.toFixed(2)} data-m383-cliff-sample={s.utilization.toFixed(2)} data-m383-regime={s.regime}>
                  <td className="py-2 font-mono text-slate-700 dark:text-slate-200">{fmt(s.utilization)}</td>
                  <td className="py-2">
                    <span className="font-mono text-slate-700 dark:text-slate-200">{fmt(s.linearDrift)}</span>
                    <span className="ml-2 inline-block h-1 rounded-full bg-slate-300 align-middle dark:bg-slate-600" style={{ width: ((s.linearDrift / maxTerm) * 40).toFixed(1) + "%" }} aria-hidden="true" />
                  </td>
                  <td className="py-2 font-mono text-slate-700 dark:text-slate-200">{fmt(s.quadraticCoupling)}</td>
                  <td className={"py-2 font-medium " + REGIME_TONES[s.regime]}>{CLIFF_REGIME_LABELS[s.regime]}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      <div className="rounded-2xl border border-slate-200 dark:border-slate-800">
        <button
          type="button"
          data-m383-cliff-toggle
          aria-expanded={cliffExpanded ? "true" : "false"}
          aria-controls={drawerId}
          onClick={() => setCliffExpanded(!cliffExpanded)}
          className="flex w-full items-center justify-between px-5 py-4 text-left text-sm font-medium text-slate-700 dark:text-slate-200"
        >
          <span>{CLIFF_DRAWER_LABEL}</span>
          <span className="text-xs text-slate-400">{cliffExpanded ? "Hide" : "Show"}</span>
        </button>
        {cliffExpanded ? (
          <div id={drawerId} data-m383-cliff-drawer className="border-t border-slate-200 px-5 py-4 dark:border-slate-800">
            <dl className="divide-y divide-slate-100 text-xs dark:divide-slate-800/80">
              {vm.couplingTerms.map((t) => (
                <div key={t.termId} data-m383-coupling-term={t.termId} className="flex flex-wrap items-baseline justify-between gap-3 py-2.5">
                  <dt className="text-slate-500 dark:text-slate-400">
                    {t.termId} · {t.kind === "QUADRATIC_SELF" ? t.left + "²" : t.left + "·" + t.right}
                  </dt>
                  <dd className="font-mono text-slate-700 dark:text-slate-200">{fmt(t.coefficient)}</dd>
                </div>
              ))}
              {[
                ["Cliff rule", "Quadratic term exceeds twice the linear drift"],
                ["Inspiration", "Schwarzschild quadratic u² term, mathematical inspiration only"],
                ["Live execution substrate", "CPU_LIVE sole live substrate"],
                ["GPU/TPU", "GPU/TPU NOT_AVAILABLE"],
                ["Virtual Silicon", "Virtual Silicon SIMULATION_ONLY (evidence only, canOverrideCpuGate: false)"],
                ["Acquisition gate", "Acquisition gate LOCKED (0 of 5)"],
                ["Customer savings", vm.boundaries.customerSavingsStatus],
                ["Physical board", "Physical board: needs real board"],
              ].map(([label, value]) => (
                <div key={label} data-m383-drawer-row={label} className="flex flex-wrap items-baseline justify-between gap-3 py-2.5">
                  <dt className="text-slate-500 dark:text-slate-400">{label}</dt>
                  <dd className="break-all font-mono text-slate-700 dark:text-slate-200">{value}</dd>
                </div>
              ))}
            </dl>
          </div>
        ) : null}
      </div>

      {showFooter ? (
        <p data-m383-honesty-footer className="text-[11px] leading-relaxed text-slate-400 dark:text-slate-500">
          {NONLINEAR_STATE_HONESTY_FOOTER}
        </p>
      ) : null}
    </section>
  );
}

export default NonlinearStateCouplingPanel;
