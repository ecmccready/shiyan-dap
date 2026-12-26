"use client";

/**
 * M384 - Blackwell-Reference Calibration Panel.
 * PR 17 of 20 in the M368-M387 Shiyan Multiscale Virtual Chip - Nonlinear Compute Dynamics Engine
 * sequential additive rollout (Pass 4: Calm /workbench UI/UX Loop).
 *
 * A calm, premium "use client" panel that places the M254 Blackwell-Reference 4-Class Benchmark
 * Suite (matrix-mult, memory-hierarchy, interconnect-network, llm-inference-runtime) beside the
 * nonlinear dynamics model: CPU_LIVE deterministic model units for the baseline and structured
 * schedules, the SIMULATION_ONLY nonlinear prediction of the structured-schedule cost ratio, the
 * prediction residual, and the residual bound.
 *
 * Browser safety: imports only React. The embedded reference view model carries the published M254
 * deterministic units (DETERMINISTIC_CPU_BENCHMARK_MODEL_UNITS); the verification script re-runs the
 * live M254 suite and confirms they match. The nonlinear predictions are illustrative
 * SIMULATION_ONLY reference predictions, not a calibration result and not a customer run.
 *
 * Fail-closed: validateBlackwellRefCalibrationViewModel rejects missing, malformed, non-finite,
 * inconsistent, non-CPU_LIVE, override, GPU-claim, or dishonest-boundary data. On failure, and in
 * the loading or error state, the panel renders only a calm unavailable card with no figures.
 */

import { useId, useState } from "react";

export const M384_MILESTONE = "M384" as const;
export const M384_CONTRACT = "aethel.nonlinear-compute-dynamics.m384-blackwell-ref-calibration-panel/1" as const;
export const M384_PR_POSITION = "PR 17 of 20 (M368-M387)" as const;
export const M384_SECTION = "blackwellReferenceCalibration" as const;

export const CALIBRATION_HONESTY_FOOTER =
  "CPU_LIVE sole live substrate · Virtual Silicon SIMULATION_ONLY · canOverrideCpuGate: false · Acquisition gate LOCKED (0 of 5) · Customer savings UNMEASURED_UNTIL_CUSTOMER_RUN · Physical board: needs real board" as const;

export const CALIBRATION_EYEBROW = "Multiscale Virtual Chip · Blackwell-Reference Calibration" as const;
export const CALIBRATION_HEADLINE = "Predictions earn trust only against verified CPU_LIVE units." as const;
export const CALIBRATION_SUBLINE =
  "Each Blackwell-reference workload class shows its verified CPU_LIVE deterministic units beside the simulated nonlinear prediction and the residual bound that decides whether the model holds." as const;
export const ZERO_GPU_CLAIM_NOTICE =
  "Zero GPU claim: Blackwell is a structural workload-class reference only. Nothing here is measured on a GPU, and no parity or speedup over Blackwell is claimed." as const;
export const DETERMINISTIC_UNIT_LABEL = "DETERMINISTIC_CPU_BENCHMARK_MODEL_UNITS" as const;
export const PREDICTION_BADGE = "Nonlinear prediction · SIMULATION_ONLY" as const;
export const REFERENCE_RECORD_LABEL = "M254 deterministic units · illustrative SIMULATION_ONLY predictions" as const;
export const CALIBRATION_DRAWER_LABEL = "Inspect class record and evidence boundaries" as const;
export const UNAVAILABLE_TITLE = "Calibration view unavailable" as const;
export const UNAVAILABLE_BODY =
  "The Blackwell-reference calibration record could not be confirmed, so no benchmark, prediction, or residual figures are shown. Refresh the studio view, or return once a confirmed record is available." as const;
export const LOADING_TITLE = "Loading calibration view" as const;
export const LOADING_BODY =
  "The Blackwell-reference calibration record is being retrieved. Figures appear only after it is confirmed." as const;

export const RATIO_TOLERANCE = 1e-9 as const;

export const BENCHMARK_CLASS_IDS = ["matrix-mult", "memory-hierarchy", "interconnect-network", "llm-inference-runtime"] as const;
export type BenchmarkClassId = (typeof BENCHMARK_CLASS_IDS)[number];

export const BENCHMARK_CLASS_TITLES: Readonly<Record<BenchmarkClassId, string>> = Object.freeze({
  "matrix-mult": "Compute-Intensive Matrix Multiplication",
  "memory-hierarchy": "Memory Hierarchy",
  "interconnect-network": "Interconnection Networks",
  "llm-inference-runtime": "LLM Inference Runtime",
});

export const RESIDUAL_STATUSES = ["WITHIN_RESIDUAL_BOUND", "OUTSIDE_RESIDUAL_BOUND"] as const;
export type ResidualStatus = (typeof RESIDUAL_STATUSES)[number];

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
  "MEASURED_ON_GPU",
]);

export interface CalibrationClassView {
  readonly classId: BenchmarkClassId;
  readonly title: string;
  readonly substrate: "CPU_LIVE";
  readonly unitLabel: typeof DETERMINISTIC_UNIT_LABEL;
  readonly baselineUnits: number;
  readonly structuredUnits: number;
  readonly observedCostRatio: number;
  readonly exactnessVerified: true;
  readonly predictionMode: "SIMULATION_ONLY";
  readonly predictionEvidenceOnly: true;
  readonly predictedCostRatio: number;
  readonly residual: number;
  readonly residualBound: number;
  readonly residualStatus: ResidualStatus;
  readonly blackwellReferenceDomain: string;
  readonly hardwareMeasurementStatus: "NOT_MEASURED_ON_GPU";
}

export interface CalibrationBoundariesView {
  readonly liveExecutionSubstrate: "CPU_LIVE";
  readonly gpuTpuStatus: "NOT_AVAILABLE";
  readonly hbmStatus: "NOT_AVAILABLE";
  readonly rdmaStatus: "NOT_AVAILABLE";
  readonly virtualSiliconStatus: "SIMULATION_ONLY";
  readonly virtualSiliconEvidenceOnly: true;
  readonly canOverrideCpuGate: false;
  readonly claimedParityOrSpeedupOverBlackwell: false;
  readonly acquisitionGateStatus: "LOCKED_0_OF_5";
  readonly customerSavingsStatus: "UNMEASURED_UNTIL_CUSTOMER_RUN";
  readonly claimedAchievedSavings: false;
  readonly physicalBoardStatus: "needs real board";
}

export interface BlackwellRefCalibrationViewModel {
  readonly contract: typeof M384_CONTRACT;
  readonly section: typeof M384_SECTION;
  readonly recordLabel: "M254_UNITS_WITH_ILLUSTRATIVE_PREDICTIONS" | "M254_UNITS_WITH_CALIBRATED_PREDICTIONS";
  readonly substrate: "CPU_LIVE";
  readonly classes: readonly CalibrationClassView[];
  readonly boundaries: CalibrationBoundariesView;
}

export type CalibrationRejectionCode =
  | "REJECTED_MISSING_DATA"
  | "REJECTED_MALFORMED_DATA"
  | "REJECTED_UNKNOWN_CONTRACT"
  | "REJECTED_FABRICATED_SUBSTRATE"
  | "REJECTED_NON_CPU_LIVE_SUBSTRATE"
  | "REJECTED_SIMULATION_OVERRIDE_FORBIDDEN"
  | "REJECTED_BOUNDARY_DISHONEST"
  | "REJECTED_CLASS_SET_MISMATCH"
  | "REJECTED_NON_FINITE_NUMBER"
  | "REJECTED_NEGATIVE_NUMBER"
  | "REJECTED_NON_POSITIVE_UNITS"
  | "REJECTED_STRUCTURED_NOT_REDUCED"
  | "REJECTED_OBSERVED_RATIO_MISMATCH"
  | "REJECTED_PREDICTION_NOT_SIMULATION_ONLY"
  | "REJECTED_PREDICTION_OUT_OF_RANGE"
  | "REJECTED_RESIDUAL_MISMATCH"
  | "REJECTED_RESIDUAL_STATUS_MISMATCH"
  | "REJECTED_EXACTNESS_NOT_VERIFIED"
  | "REJECTED_GPU_MEASUREMENT_CLAIM"
  | "REJECTED_ACHIEVED_SAVINGS_CLAIM";

export type CalibrationValidation =
  | { readonly ok: true; readonly viewModel: BlackwellRefCalibrationViewModel }
  | { readonly ok: false; readonly code: CalibrationRejectionCode; readonly detail: string };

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

function reject(code: CalibrationRejectionCode, detail: string): CalibrationValidation {
  return { ok: false, code, detail };
}

const SIGNED_KEYS: readonly string[] = Object.freeze(["residual"]);

function scanForbiddenClaims(value: unknown, depth: number, key: string | null): CalibrationRejectionCode | null {
  if (depth > 12) return "REJECTED_MALFORMED_DATA";
  if (typeof value === "number") {
    if (!Number.isFinite(value)) return "REJECTED_NON_FINITE_NUMBER";
    if (value < 0 && !(key !== null && SIGNED_KEYS.includes(key))) return "REJECTED_NEGATIVE_NUMBER";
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
      const hit = scanForbiddenClaims(item, depth + 1, key);
      if (hit !== null) return hit;
    }
    return null;
  }
  if (isRecord(value)) {
    for (const k of Object.keys(value)) {
      const child = value[k];
      if (k === "canOverrideCpuGate" && child !== false) return "REJECTED_SIMULATION_OVERRIDE_FORBIDDEN";
      if ((k === "virtualSiliconEvidenceOnly" || k === "predictionEvidenceOnly") && child !== true) {
        return "REJECTED_SIMULATION_OVERRIDE_FORBIDDEN";
      }
      if (k === "claimedParityOrSpeedupOverBlackwell" && child !== false) return "REJECTED_GPU_MEASUREMENT_CLAIM";
      if ((k === "claimedAchievedSavings" || k === "claimedCustomerSavings" || k === "achievedSavings") && child !== false) {
        return "REJECTED_ACHIEVED_SAVINGS_CLAIM";
      }
      const hit = scanForbiddenClaims(child, depth + 1, k);
      if (hit !== null) return hit;
    }
  }
  return null;
}

export function residualStatusFor(residual: number, bound: number): ResidualStatus {
  return Math.abs(residual) <= bound + RATIO_TOLERANCE ? "WITHIN_RESIDUAL_BOUND" : "OUTSIDE_RESIDUAL_BOUND";
}

export function validateBlackwellRefCalibrationViewModel(input: unknown): CalibrationValidation {
  try {
    if (input === undefined || input === null) return reject("REJECTED_MISSING_DATA", "view model missing");
    if (!isRecord(input)) return reject("REJECTED_MALFORMED_DATA", "view model is not an object");
    const forbidden = scanForbiddenClaims(input, 0, null);
    if (forbidden !== null) return reject(forbidden, "forbidden claim in view model");

    if (input.contract !== M384_CONTRACT) return reject("REJECTED_UNKNOWN_CONTRACT", "contract mismatch");
    if (input.section !== M384_SECTION) return reject("REJECTED_MALFORMED_DATA", "section mismatch");
    if (input.substrate !== "CPU_LIVE") return reject("REJECTED_NON_CPU_LIVE_SUBSTRATE", "substrate is not CPU_LIVE");
    if (input.recordLabel !== "M254_UNITS_WITH_ILLUSTRATIVE_PREDICTIONS" && input.recordLabel !== "M254_UNITS_WITH_CALIBRATED_PREDICTIONS") {
      return reject("REJECTED_MALFORMED_DATA", "record label unknown");
    }

    const classes = input.classes;
    if (!Array.isArray(classes) || classes.length !== BENCHMARK_CLASS_IDS.length) {
      return reject("REJECTED_CLASS_SET_MISMATCH", "four benchmark classes required");
    }
    for (let i = 0; i < BENCHMARK_CLASS_IDS.length; i += 1) {
      const c: unknown = classes[i];
      if (!isRecord(c)) return reject("REJECTED_CLASS_SET_MISMATCH", "class is not an object");
      if (c.classId !== BENCHMARK_CLASS_IDS[i]) return reject("REJECTED_CLASS_SET_MISMATCH", "class order or id mismatch");
      if (c.title !== BENCHMARK_CLASS_TITLES[BENCHMARK_CLASS_IDS[i]]) return reject("REJECTED_CLASS_SET_MISMATCH", "class title mismatch");
      if (c.substrate !== "CPU_LIVE") return reject("REJECTED_NON_CPU_LIVE_SUBSTRATE", "class substrate is not CPU_LIVE");
      if (c.unitLabel !== DETERMINISTIC_UNIT_LABEL) return reject("REJECTED_MALFORMED_DATA", "unit label mismatch");
      const base = c.baselineUnits;
      const structured = c.structuredUnits;
      if (!isFiniteNumber(base) || !isFiniteNumber(structured)) return reject("REJECTED_NON_FINITE_NUMBER", "units not finite");
      if (base <= 0 || structured <= 0) return reject("REJECTED_NON_POSITIVE_UNITS", "units must be positive");
      if (structured >= base) return reject("REJECTED_STRUCTURED_NOT_REDUCED", "structured units not reduced");
      if (!isFiniteNumber(c.observedCostRatio) || Math.abs(c.observedCostRatio - structured / base) > RATIO_TOLERANCE) {
        return reject("REJECTED_OBSERVED_RATIO_MISMATCH", "observed ratio is not structured/baseline");
      }
      if (c.exactnessVerified !== true) return reject("REJECTED_EXACTNESS_NOT_VERIFIED", "exactness not verified");
      if (c.predictionMode !== "SIMULATION_ONLY" || c.predictionEvidenceOnly !== true) {
        return reject("REJECTED_PREDICTION_NOT_SIMULATION_ONLY", "prediction must be SIMULATION_ONLY evidence");
      }
      const predicted = c.predictedCostRatio;
      if (!isFiniteNumber(predicted) || predicted <= 0 || predicted > 1) {
        return reject("REJECTED_PREDICTION_OUT_OF_RANGE", "predicted ratio outside (0, 1]");
      }
      if (!isFiniteNumber(c.residual) || Math.abs(c.residual - (predicted - structured / base)) > RATIO_TOLERANCE) {
        return reject("REJECTED_RESIDUAL_MISMATCH", "residual is not predicted minus observed");
      }
      if (!isFiniteNumber(c.residualBound) || c.residualBound <= 0) return reject("REJECTED_NON_POSITIVE_UNITS", "residual bound must be positive");
      if (c.residualStatus !== residualStatusFor(c.residual, c.residualBound)) {
        return reject("REJECTED_RESIDUAL_STATUS_MISMATCH", "residual status disagrees with bound");
      }
      if (!isNonEmptyString(c.blackwellReferenceDomain)) return reject("REJECTED_MALFORMED_DATA", "reference domain missing");
      if (c.hardwareMeasurementStatus !== "NOT_MEASURED_ON_GPU") return reject("REJECTED_GPU_MEASUREMENT_CLAIM", "GPU measurement claimed");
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
      b.claimedParityOrSpeedupOverBlackwell !== false ||
      b.acquisitionGateStatus !== "LOCKED_0_OF_5" ||
      b.physicalBoardStatus !== "needs real board"
    ) {
      return reject("REJECTED_BOUNDARY_DISHONEST", "honesty boundaries altered");
    }
    if (b.claimedAchievedSavings !== false || b.customerSavingsStatus !== "UNMEASURED_UNTIL_CUSTOMER_RUN") {
      return reject("REJECTED_ACHIEVED_SAVINGS_CLAIM", "customer savings status is not unmeasured");
    }

    return { ok: true, viewModel: input as unknown as BlackwellRefCalibrationViewModel };
  } catch {
    return reject("REJECTED_MALFORMED_DATA", "view model could not be read");
  }
}

function referenceClass(
  classId: BenchmarkClassId,
  baselineUnits: number,
  structuredUnits: number,
  predictedCostRatio: number,
  residualBound: number,
  blackwellReferenceDomain: string,
): CalibrationClassView {
  const observed = structuredUnits / baselineUnits;
  const residual = predictedCostRatio - observed;
  return {
    classId,
    title: BENCHMARK_CLASS_TITLES[classId],
    substrate: "CPU_LIVE",
    unitLabel: DETERMINISTIC_UNIT_LABEL,
    baselineUnits,
    structuredUnits,
    observedCostRatio: observed,
    exactnessVerified: true,
    predictionMode: "SIMULATION_ONLY",
    predictionEvidenceOnly: true,
    predictedCostRatio,
    residual,
    residualBound,
    residualStatus: residualStatusFor(residual, residualBound),
    blackwellReferenceDomain,
    hardwareMeasurementStatus: "NOT_MEASURED_ON_GPU",
  };
}

/** Published M254 deterministic units with illustrative SIMULATION_ONLY nonlinear predictions. */
export const M384_REFERENCE_VIEW_MODEL: BlackwellRefCalibrationViewModel = Object.freeze({
  contract: M384_CONTRACT,
  section: M384_SECTION,
  recordLabel: "M254_UNITS_WITH_ILLUSTRATIVE_PREDICTIONS",
  substrate: "CPU_LIVE",
  classes: Object.freeze([
    referenceClass("matrix-mult", 8847360, 59904, 0.0071, 0.002, "compute-matrix-engine"),
    referenceClass("memory-hierarchy", 1179648, 262144, 0.2315, 0.02, "hbm-cache-hierarchy"),
    referenceClass("interconnect-network", 3670240, 917952, 0.2442, 0.02, "fabric-collective-interconnect"),
    referenceClass("llm-inference-runtime", 39727104, 1787904, 0.0468, 0.005, "transformer-kv-inference-runtime"),
  ]),
  boundaries: Object.freeze({
    liveExecutionSubstrate: "CPU_LIVE",
    gpuTpuStatus: "NOT_AVAILABLE",
    hbmStatus: "NOT_AVAILABLE",
    rdmaStatus: "NOT_AVAILABLE",
    virtualSiliconStatus: "SIMULATION_ONLY",
    virtualSiliconEvidenceOnly: true,
    canOverrideCpuGate: false,
    claimedParityOrSpeedupOverBlackwell: false,
    acquisitionGateStatus: "LOCKED_0_OF_5",
    customerSavingsStatus: "UNMEASURED_UNTIL_CUSTOMER_RUN",
    claimedAchievedSavings: false,
    physicalBoardStatus: "needs real board",
  }),
} as const);

export interface BlackwellRefCalibrationPanelProps {
  readonly viewModel?: unknown;
  readonly loading?: boolean;
  readonly error?: boolean;
  readonly defaultClassId?: BenchmarkClassId;
  readonly defaultRecordExpanded?: boolean;
  readonly showHonestyFooter?: boolean;
}

function fmtUnits(value: number): string {
  return Math.round(value).toLocaleString("en-US");
}

function fmtRatio(value: number): string {
  return value.toFixed(4);
}

function fmtSigned(value: number): string {
  return (value >= 0 ? "+" : "−") + Math.abs(value).toFixed(4);
}

function UnavailableCard(props: { readonly loading: boolean }) {
  return (
    <section
      data-m384-calibration-panel
      data-m384-state={props.loading ? "loading" : "unavailable"}
      data-evidence-only="true"
      aria-label="Blackwell-reference calibration"
      className="space-y-6 rounded-3xl border border-slate-200 bg-white p-6 sm:p-8 dark:border-slate-800 dark:bg-slate-950"
    >
      <p className="text-[11px] font-medium uppercase tracking-wider text-slate-400 dark:text-slate-500">{CALIBRATION_EYEBROW}</p>
      <div
        data-m384-banner={props.loading ? "loading" : "unavailable"}
        role="status"
        className="rounded-2xl border border-slate-200 bg-slate-50 px-6 py-5 text-sm leading-relaxed text-slate-600 dark:border-slate-800 dark:bg-slate-900/40 dark:text-slate-300"
      >
        <p className="font-medium text-slate-700 dark:text-slate-200">{props.loading ? LOADING_TITLE : UNAVAILABLE_TITLE}</p>
        <p className="mt-1">{props.loading ? LOADING_BODY : UNAVAILABLE_BODY}</p>
      </div>
    </section>
  );
}

export function BlackwellRefCalibrationPanel(props: BlackwellRefCalibrationPanelProps) {
  const { viewModel, loading, error, defaultClassId, defaultRecordExpanded, showHonestyFooter } = props;
  const titleId = useId();
  const drawerId = useId();
  const [classId, setClassId] = useState<BenchmarkClassId>(
    defaultClassId !== undefined && includesString(BENCHMARK_CLASS_IDS, defaultClassId) ? defaultClassId : "matrix-mult",
  );
  const [recordExpanded, setRecordExpanded] = useState<boolean>(defaultRecordExpanded === true);

  if (loading === true) return <UnavailableCard loading={true} />;
  if (error === true) return <UnavailableCard loading={false} />;
  const candidate = viewModel === undefined ? M384_REFERENCE_VIEW_MODEL : viewModel;
  const validation = validateBlackwellRefCalibrationViewModel(candidate);
  if (!validation.ok) return <UnavailableCard loading={false} />;

  const vm = validation.viewModel;
  const selected = vm.classes.find((c) => c.classId === classId) ?? vm.classes[0];
  const showFooter = showHonestyFooter !== false;
  const withinCount = vm.classes.filter((c) => c.residualStatus === "WITHIN_RESIDUAL_BOUND").length;

  return (
    <section
      data-m384-calibration-panel
      data-m384-state="ready"
      data-m384-selected-class={selected.classId}
      data-evidence-only="true"
      aria-labelledby={titleId}
      className="space-y-8 rounded-3xl border border-slate-200 bg-white p-6 sm:p-10 dark:border-slate-800 dark:bg-slate-950"
    >
      <header className="flex flex-wrap items-start justify-between gap-4">
        <div className="max-w-2xl space-y-2">
          <p className="text-[11px] font-medium uppercase tracking-wider text-slate-400 dark:text-slate-500">{CALIBRATION_EYEBROW}</p>
          <h2 id={titleId} className="text-2xl font-medium tracking-tight text-slate-900 dark:text-slate-50">
            {CALIBRATION_HEADLINE}
          </h2>
          <p className="text-sm leading-relaxed text-slate-500 dark:text-slate-400">{CALIBRATION_SUBLINE}</p>
        </div>
        <div className="flex flex-col items-start gap-2 sm:items-end">
          <span
            data-m384-substrate-pill
            className="inline-flex items-center rounded-full border border-slate-300 bg-white px-3 py-1 text-[11px] font-medium tracking-wide text-slate-700 dark:border-slate-600 dark:bg-slate-950 dark:text-slate-200"
          >
            CPU_LIVE sole live substrate
          </span>
          <span
            data-m384-prediction-badge
            className="inline-flex items-center rounded-full border border-slate-200 bg-slate-50 px-3 py-1 text-[11px] font-medium text-slate-600 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300"
          >
            {PREDICTION_BADGE}
          </span>
          <span data-m384-reference-label className="text-[11px] tracking-wide text-slate-400 dark:text-slate-500">
            {REFERENCE_RECORD_LABEL}
          </span>
        </div>
      </header>

      <div
        data-m384-zero-gpu-notice
        role="note"
        className="rounded-2xl border border-slate-200 bg-slate-50/60 px-5 py-4 text-xs leading-relaxed text-slate-600 dark:border-slate-800 dark:bg-slate-900/40 dark:text-slate-300"
      >
        {ZERO_GPU_CLAIM_NOTICE}
      </div>

      <div role="tablist" aria-label="Benchmark class" className="grid gap-2 sm:grid-cols-2 lg:grid-cols-4">
        {vm.classes.map((c) => {
          const active = c.classId === selected.classId;
          return (
            <button
              key={c.classId}
              type="button"
              role="tab"
              data-m384-class-option={c.classId}
              aria-selected={active ? "true" : "false"}
              onClick={() => setClassId(c.classId)}
              className={
                "rounded-2xl border px-4 py-3 text-left transition-colors " +
                (active
                  ? "border-slate-900 bg-slate-50 dark:border-slate-100 dark:bg-slate-900/60"
                  : "border-slate-200 hover:border-slate-300 dark:border-slate-800 dark:hover:border-slate-700")
              }
            >
              <span className="block font-mono text-xs font-medium text-slate-800 dark:text-slate-100">{c.classId}</span>
              <span className="mt-1 block text-[11px] text-slate-500 dark:text-slate-400">{c.title}</span>
            </button>
          );
        })}
      </div>

      <div data-m384-class-detail={selected.classId} className="grid gap-4 md:grid-cols-3">
        <div data-m384-card="cpu-live-units" className="space-y-3 rounded-2xl border border-slate-200 bg-slate-50/60 p-5 dark:border-slate-800 dark:bg-slate-900/40">
          <p className="text-xs font-medium uppercase tracking-wider text-slate-400 dark:text-slate-500">CPU_LIVE deterministic units</p>
          <dl className="space-y-2 text-xs">
            <div className="flex items-baseline justify-between gap-3">
              <dt className="text-slate-500 dark:text-slate-400">Baseline schedule</dt>
              <dd data-m384-baseline-units className="font-mono text-sm text-slate-800 dark:text-slate-100">{fmtUnits(selected.baselineUnits)}</dd>
            </div>
            <div className="flex items-baseline justify-between gap-3">
              <dt className="text-slate-500 dark:text-slate-400">Structured schedule</dt>
              <dd data-m384-structured-units className="font-mono text-sm text-slate-800 dark:text-slate-100">{fmtUnits(selected.structuredUnits)}</dd>
            </div>
            <div className="flex items-baseline justify-between gap-3">
              <dt className="text-slate-500 dark:text-slate-400">Observed cost ratio</dt>
              <dd data-m384-observed-ratio className="font-mono text-sm text-slate-800 dark:text-slate-100">{fmtRatio(selected.observedCostRatio)}</dd>
            </div>
          </dl>
          <p className="font-mono text-[11px] text-slate-400 dark:text-slate-500">{selected.unitLabel}</p>
        </div>

        <div data-m384-card="nonlinear-prediction" className="space-y-3 rounded-2xl border border-slate-200 p-5 dark:border-slate-800">
          <p className="text-xs font-medium uppercase tracking-wider text-slate-400 dark:text-slate-500">Nonlinear prediction</p>
          <p data-m384-predicted-ratio className="font-mono text-2xl text-slate-900 dark:text-slate-50">{fmtRatio(selected.predictedCostRatio)}</p>
          <p className="text-xs text-slate-500 dark:text-slate-400">Predicted structured-schedule cost ratio</p>
          <span className="inline-flex items-center rounded-full border border-slate-200 bg-slate-50 px-3 py-1 text-[11px] font-medium text-slate-600 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300">
            SIMULATION_ONLY · evidence only · canOverrideCpuGate: false
          </span>
        </div>

        <div data-m384-card="residual" className="space-y-3 rounded-2xl border border-slate-200 p-5 dark:border-slate-800">
          <p className="text-xs font-medium uppercase tracking-wider text-slate-400 dark:text-slate-500">Prediction residual</p>
          <p data-m384-residual className="font-mono text-2xl text-slate-900 dark:text-slate-50">{fmtSigned(selected.residual)}</p>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            Residual bound <span data-m384-residual-bound className="font-mono">±{fmtRatio(selected.residualBound)}</span>
          </p>
          <span
            data-m384-residual-status={selected.residualStatus}
            className={
              "inline-flex items-center rounded-full border px-3 py-1 text-[11px] font-medium " +
              (selected.residualStatus === "WITHIN_RESIDUAL_BOUND"
                ? "border-emerald-200 bg-emerald-50 text-emerald-800 dark:border-emerald-900 dark:bg-emerald-950/40 dark:text-emerald-200"
                : "border-amber-200 bg-amber-50 text-amber-800 dark:border-amber-900 dark:bg-amber-950/40 dark:text-amber-200")
            }
          >
            {selected.residualStatus === "WITHIN_RESIDUAL_BOUND" ? "Within residual bound" : "Outside residual bound"}
          </span>
        </div>
      </div>

      <div className="overflow-x-auto rounded-2xl border border-slate-200 dark:border-slate-800">
        <table className="w-full text-xs">
          <thead>
            <tr className="text-left text-slate-500 dark:text-slate-400">
              <th className="px-4 py-3 font-medium">Class</th>
              <th className="px-4 py-3 font-medium">CPU_LIVE observed ratio</th>
              <th className="px-4 py-3 font-medium">SIMULATION_ONLY prediction</th>
              <th className="px-4 py-3 font-medium">Residual</th>
              <th className="px-4 py-3 font-medium">Bound</th>
              <th className="px-4 py-3 font-medium">Status</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100 dark:divide-slate-800/80">
            {vm.classes.map((c) => (
              <tr key={c.classId} data-m384-summary-row={c.classId}>
                <td className="px-4 py-2.5 font-mono text-slate-700 dark:text-slate-200">{c.classId}</td>
                <td className="px-4 py-2.5 font-mono text-slate-700 dark:text-slate-200">{fmtRatio(c.observedCostRatio)}</td>
                <td className="px-4 py-2.5 font-mono text-slate-700 dark:text-slate-200">{fmtRatio(c.predictedCostRatio)}</td>
                <td className="px-4 py-2.5 font-mono text-slate-700 dark:text-slate-200">{fmtSigned(c.residual)}</td>
                <td className="px-4 py-2.5 font-mono text-slate-700 dark:text-slate-200">±{fmtRatio(c.residualBound)}</td>
                <td className="px-4 py-2.5 text-slate-600 dark:text-slate-300">{c.residualStatus === "WITHIN_RESIDUAL_BOUND" ? "Within bound" : "Outside bound"}</td>
              </tr>
            ))}
          </tbody>
        </table>
        <p data-m384-within-count className="border-t border-slate-100 px-4 py-3 text-xs text-slate-500 dark:border-slate-800/80 dark:text-slate-400">
          {withinCount} of {vm.classes.length} classes within residual bound
        </p>
      </div>

      <div className="rounded-2xl border border-slate-200 dark:border-slate-800">
        <button
          type="button"
          data-m384-record-toggle
          aria-expanded={recordExpanded ? "true" : "false"}
          aria-controls={drawerId}
          onClick={() => setRecordExpanded(!recordExpanded)}
          className="flex w-full items-center justify-between px-5 py-4 text-left text-sm font-medium text-slate-700 dark:text-slate-200"
        >
          <span>{CALIBRATION_DRAWER_LABEL}</span>
          <span className="text-xs text-slate-400">{recordExpanded ? "Hide" : "Show"}</span>
        </button>
        {recordExpanded ? (
          <div id={drawerId} data-m384-record-drawer className="border-t border-slate-200 px-5 py-4 dark:border-slate-800">
            <dl className="divide-y divide-slate-100 text-xs dark:divide-slate-800/80">
              {[
                ["Benchmark class", selected.classId],
                ["Blackwell reference domain", selected.blackwellReferenceDomain + " (structural mapping only)"],
                ["Hardware measurement", selected.hardwareMeasurementStatus],
                ["Exactness verified", "true"],
                ["Live execution substrate", "CPU_LIVE sole live substrate"],
                ["GPU/TPU", "GPU/TPU NOT_AVAILABLE"],
                ["Virtual Silicon", "Virtual Silicon SIMULATION_ONLY (evidence only, canOverrideCpuGate: false)"],
                ["Acquisition gate", "Acquisition gate LOCKED (0 of 5)"],
                ["Customer savings", vm.boundaries.customerSavingsStatus],
                ["Physical board", "Physical board: needs real board"],
              ].map(([label, value]) => (
                <div key={label} data-m384-drawer-row={label} className="flex flex-wrap items-baseline justify-between gap-3 py-2.5">
                  <dt className="text-slate-500 dark:text-slate-400">{label}</dt>
                  <dd className="break-all font-mono text-slate-700 dark:text-slate-200">{value}</dd>
                </div>
              ))}
            </dl>
          </div>
        ) : null}
      </div>

      {showFooter ? (
        <p data-m384-honesty-footer className="text-[11px] leading-relaxed text-slate-400 dark:text-slate-500">
          {CALIBRATION_HONESTY_FOOTER}
        </p>
      ) : null}
    </section>
  );
}

export default BlackwellRefCalibrationPanel;
