"use client";

/**
 * M385 - Predict, Execute, Measure, Learn Panel.
 * PR 18 of 20 in the M368-M387 Shiyan Multiscale Virtual Chip - Nonlinear Compute Dynamics Engine
 * sequential additive rollout (Pass 4: Calm /workbench UI/UX Loop).
 *
 * A calm, premium "use client" panel that presents the recursive
 * Predict -> Execute -> Measure -> Learn trajectory E_0 -> E_5: for each epoch the predicted and
 * measured Value, the prediction residual, the decision (promoted only on a strictly verified Value
 * gain, otherwise rolled back fail-closed), the verified rollback count, the Value objective
 * improvement (Verified useful computation / total cost), and the M367 agent-workload loop
 * integration status as observed on origin/main.
 *
 * Browser safety: imports only React. The embedded trajectory is an illustrative reference
 * trajectory in deterministic model units; it is not a customer run. The M367 integration record
 * is re-derived from the live M367 convergence gate by the verification script.
 *
 * Fail-closed: validatePredictExecuteLearnViewModel rejects missing, malformed, non-finite,
 * non-monotone, unverified-promotion, rollback-count, non-CPU_LIVE, override, GPU-claim, or
 * dishonest-boundary data. On failure, and in the loading or error state, the panel renders only a
 * calm unavailable card with no figures.
 */

import { useId, useState } from "react";

export const M385_MILESTONE = "M385" as const;
export const M385_CONTRACT = "aethel.nonlinear-compute-dynamics.m385-predict-execute-learn-panel/1" as const;
export const M385_PR_POSITION = "PR 18 of 20 (M368-M387)" as const;
export const M385_SECTION = "predictExecuteMeasureLearn" as const;

export const PEL_HONESTY_FOOTER =
  "CPU_LIVE sole live substrate · Virtual Silicon SIMULATION_ONLY · canOverrideCpuGate: false · Acquisition gate LOCKED (0 of 5) · Customer savings UNMEASURED_UNTIL_CUSTOMER_RUN · Physical board: needs real board" as const;

export const PEL_EYEBROW = "Multiscale Virtual Chip · Recursive Predict → Execute → Measure → Learn" as const;
export const PEL_HEADLINE = "Improve only when the improvement is verified." as const;
export const PEL_SUBLINE =
  "Each epoch predicts, executes on CPU_LIVE, measures verified Value, and learns: strictly verified gains are promoted, and every regression is rolled back fail-closed." as const;
export const VALUE_OBJECTIVE_LABEL = "Value = Verified useful computation / (Compute + Memory + Network + Coordination + Overhead)" as const;
export const LOOP_STAGES = ["Predict", "Execute", "Measure", "Learn"] as const;
export const REFERENCE_TRAJECTORY_LABEL = "Illustrative reference trajectory · deterministic model units" as const;
export const TRAJECTORY_DRAWER_LABEL = "Inspect epoch decisions and M367 integration" as const;
export const UNAVAILABLE_TITLE = "Improvement trajectory unavailable" as const;
export const UNAVAILABLE_BODY =
  "The recursive improvement trajectory could not be confirmed, so no epoch, rollback, or Value figures are shown. Refresh the studio view, or return once a confirmed trajectory is available." as const;
export const LOADING_TITLE = "Loading improvement trajectory" as const;
export const LOADING_BODY =
  "The recursive improvement trajectory is being retrieved. Figures appear only after it is confirmed." as const;

export const VALUE_TOLERANCE = 1e-9 as const;

export const EPOCH_IDS = ["E_0", "E_1", "E_2", "E_3", "E_4", "E_5"] as const;
export type EpochId = (typeof EPOCH_IDS)[number];

export const EPOCH_DECISIONS = ["BASELINE", "PROMOTED_VERIFIED_GAIN", "ROLLED_BACK_FAIL_CLOSED"] as const;
export type EpochDecision = (typeof EPOCH_DECISIONS)[number];

export const EPOCH_DECISION_LABELS: Readonly<Record<EpochDecision, string>> = Object.freeze({
  BASELINE: "Baseline",
  PROMOTED_VERIFIED_GAIN: "Promoted · verified gain",
  ROLLED_BACK_FAIL_CLOSED: "Rolled back · fail-closed",
});

export const M367_GATE_VERDICTS = ["CONVERGED_ZERO_DRIFT", "NOT_CONVERGED_FAIL_CLOSED"] as const;
export type M367GateVerdict = (typeof M367_GATE_VERDICTS)[number];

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

export interface EpochView {
  readonly epochId: EpochId;
  readonly candidateLabel: string;
  readonly executionSubstrate: "CPU_LIVE";
  readonly predictedValue: number;
  readonly measuredValue: number;
  readonly predictionResidual: number;
  readonly verifiedUsefulComputation: true;
  readonly incumbentValueBefore: number;
  readonly incumbentValueAfter: number;
  readonly decision: EpochDecision;
}

export interface TrajectorySummaryView {
  readonly epochCount: number;
  readonly promotedCount: number;
  readonly verifiedRollbackCount: number;
  readonly startValue: number;
  readonly endValue: number;
  readonly valueImprovement: number;
  readonly valueImprovementRatio: number;
  readonly monotoneNonDecreasing: true;
}

export interface M367IntegrationView {
  readonly milestone: "M367";
  readonly file: "src/lib/agent-workload-loop/m367-workload-loop-convergence-gate.ts";
  readonly status: "LANDED_ON_MAIN";
  readonly liveGateVerdict: M367GateVerdict;
  readonly landedMilestoneCount: number;
  readonly auditedMilestoneCount: number;
  readonly merkleRootSha256: string;
  readonly note: string;
}

export interface PelBoundariesView {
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

export interface PredictExecuteLearnViewModel {
  readonly contract: typeof M385_CONTRACT;
  readonly section: typeof M385_SECTION;
  readonly recordLabel: "ILLUSTRATIVE_REFERENCE_TRAJECTORY" | "CPU_LIVE_VERIFIED_TRAJECTORY";
  readonly substrate: "CPU_LIVE";
  readonly epochs: readonly EpochView[];
  readonly summary: TrajectorySummaryView;
  readonly m367Integration: M367IntegrationView;
  readonly boundaries: PelBoundariesView;
}

export type PelRejectionCode =
  | "REJECTED_MISSING_DATA"
  | "REJECTED_MALFORMED_DATA"
  | "REJECTED_UNKNOWN_CONTRACT"
  | "REJECTED_FABRICATED_SUBSTRATE"
  | "REJECTED_NON_CPU_LIVE_SUBSTRATE"
  | "REJECTED_SIMULATION_OVERRIDE_FORBIDDEN"
  | "REJECTED_BOUNDARY_DISHONEST"
  | "REJECTED_EPOCH_SET_MISMATCH"
  | "REJECTED_NON_FINITE_NUMBER"
  | "REJECTED_NEGATIVE_NUMBER"
  | "REJECTED_NON_POSITIVE_VALUE"
  | "REJECTED_RESIDUAL_MISMATCH"
  | "REJECTED_NOT_VERIFIED"
  | "REJECTED_INCUMBENT_CHAIN_BROKEN"
  | "REJECTED_UNVERIFIED_PROMOTION"
  | "REJECTED_ROLLBACK_NOT_RESTORED"
  | "REJECTED_NON_MONOTONE_TRAJECTORY"
  | "REJECTED_SUMMARY_MISMATCH"
  | "REJECTED_M367_INTEGRATION_DISHONEST"
  | "REJECTED_ACHIEVED_SAVINGS_CLAIM";

export type PelValidation =
  | { readonly ok: true; readonly viewModel: PredictExecuteLearnViewModel }
  | { readonly ok: false; readonly code: PelRejectionCode; readonly detail: string };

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

function reject(code: PelRejectionCode, detail: string): PelValidation {
  return { ok: false, code, detail };
}

const SIGNED_KEYS: readonly string[] = Object.freeze(["predictionResidual"]);

function scanForbiddenClaims(value: unknown, depth: number, key: string | null): PelRejectionCode | null {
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
      if (k === "virtualSiliconEvidenceOnly" && child !== true) return "REJECTED_SIMULATION_OVERRIDE_FORBIDDEN";
      if ((k === "claimedAchievedSavings" || k === "claimedCustomerSavings" || k === "achievedSavings") && child !== false) {
        return "REJECTED_ACHIEVED_SAVINGS_CLAIM";
      }
      const hit = scanForbiddenClaims(child, depth + 1, k);
      if (hit !== null) return hit;
    }
  }
  return null;
}

const HEX64 = /^[0-9a-f]{64}$/;

export function validatePredictExecuteLearnViewModel(input: unknown): PelValidation {
  try {
    if (input === undefined || input === null) return reject("REJECTED_MISSING_DATA", "view model missing");
    if (!isRecord(input)) return reject("REJECTED_MALFORMED_DATA", "view model is not an object");
    const forbidden = scanForbiddenClaims(input, 0, null);
    if (forbidden !== null) return reject(forbidden, "forbidden claim in view model");

    if (input.contract !== M385_CONTRACT) return reject("REJECTED_UNKNOWN_CONTRACT", "contract mismatch");
    if (input.section !== M385_SECTION) return reject("REJECTED_MALFORMED_DATA", "section mismatch");
    if (input.substrate !== "CPU_LIVE") return reject("REJECTED_NON_CPU_LIVE_SUBSTRATE", "substrate is not CPU_LIVE");
    if (input.recordLabel !== "ILLUSTRATIVE_REFERENCE_TRAJECTORY" && input.recordLabel !== "CPU_LIVE_VERIFIED_TRAJECTORY") {
      return reject("REJECTED_MALFORMED_DATA", "record label unknown");
    }

    const epochs = input.epochs;
    if (!Array.isArray(epochs) || epochs.length !== EPOCH_IDS.length) return reject("REJECTED_EPOCH_SET_MISMATCH", "six epochs E_0..E_5 required");
    let incumbent: number | null = null;
    let promoted = 0;
    let rolledBack = 0;
    for (let i = 0; i < EPOCH_IDS.length; i += 1) {
      const e: unknown = epochs[i];
      if (!isRecord(e)) return reject("REJECTED_EPOCH_SET_MISMATCH", "epoch is not an object");
      if (e.epochId !== EPOCH_IDS[i]) return reject("REJECTED_EPOCH_SET_MISMATCH", "epoch order mismatch");
      if (!isNonEmptyString(e.candidateLabel)) return reject("REJECTED_MALFORMED_DATA", "candidate label missing");
      if (e.executionSubstrate !== "CPU_LIVE") return reject("REJECTED_NON_CPU_LIVE_SUBSTRATE", "epoch not executed on CPU_LIVE");
      if (e.verifiedUsefulComputation !== true) return reject("REJECTED_NOT_VERIFIED", "epoch not verified");
      const predicted = e.predictedValue;
      const measured = e.measuredValue;
      const before = e.incumbentValueBefore;
      const after = e.incumbentValueAfter;
      if (!isFiniteNumber(predicted) || !isFiniteNumber(measured) || !isFiniteNumber(before) || !isFiniteNumber(after)) {
        return reject("REJECTED_NON_FINITE_NUMBER", "epoch values not finite");
      }
      if (predicted <= 0 || measured <= 0 || before <= 0 || after <= 0) return reject("REJECTED_NON_POSITIVE_VALUE", "Value must be positive");
      if (!isFiniteNumber(e.predictionResidual) || Math.abs(e.predictionResidual - (measured - predicted)) > VALUE_TOLERANCE) {
        return reject("REJECTED_RESIDUAL_MISMATCH", "prediction residual is not measured minus predicted");
      }
      if (i === 0) {
        if (e.decision !== "BASELINE") return reject("REJECTED_EPOCH_SET_MISMATCH", "E_0 must be the baseline");
        if (Math.abs(before - measured) > VALUE_TOLERANCE || Math.abs(after - measured) > VALUE_TOLERANCE) {
          return reject("REJECTED_INCUMBENT_CHAIN_BROKEN", "baseline incumbent must equal measured Value");
        }
      } else {
        if (incumbent === null || Math.abs(before - incumbent) > VALUE_TOLERANCE) {
          return reject("REJECTED_INCUMBENT_CHAIN_BROKEN", "incumbent chain broken");
        }
        if (e.decision === "PROMOTED_VERIFIED_GAIN") {
          if (!(measured > before + VALUE_TOLERANCE)) return reject("REJECTED_UNVERIFIED_PROMOTION", "promotion without strictly verified gain");
          if (Math.abs(after - measured) > VALUE_TOLERANCE) return reject("REJECTED_UNVERIFIED_PROMOTION", "promoted incumbent is not measured Value");
          promoted += 1;
        } else if (e.decision === "ROLLED_BACK_FAIL_CLOSED") {
          if (measured > before + VALUE_TOLERANCE) return reject("REJECTED_ROLLBACK_NOT_RESTORED", "verified gain was rolled back");
          if (Math.abs(after - before) > VALUE_TOLERANCE) return reject("REJECTED_ROLLBACK_NOT_RESTORED", "rollback did not restore incumbent");
          rolledBack += 1;
        } else {
          return reject("REJECTED_EPOCH_SET_MISMATCH", "epoch decision unknown");
        }
      }
      if (after < before - VALUE_TOLERANCE) return reject("REJECTED_NON_MONOTONE_TRAJECTORY", "incumbent decreased");
      incumbent = after;
    }

    const first = epochs[0] as Record<string, unknown>;
    const last = epochs[EPOCH_IDS.length - 1] as Record<string, unknown>;
    const s = input.summary;
    if (!isRecord(s)) return reject("REJECTED_SUMMARY_MISMATCH", "summary missing");
    const startValue = first.incumbentValueAfter as number;
    const endValue = last.incumbentValueAfter as number;
    if (
      s.epochCount !== EPOCH_IDS.length ||
      s.promotedCount !== promoted ||
      s.verifiedRollbackCount !== rolledBack ||
      !isFiniteNumber(s.startValue) ||
      !isFiniteNumber(s.endValue) ||
      !isFiniteNumber(s.valueImprovement) ||
      !isFiniteNumber(s.valueImprovementRatio) ||
      Math.abs(s.startValue - startValue) > VALUE_TOLERANCE ||
      Math.abs(s.endValue - endValue) > VALUE_TOLERANCE ||
      Math.abs(s.valueImprovement - (endValue - startValue)) > VALUE_TOLERANCE ||
      Math.abs(s.valueImprovementRatio - (endValue - startValue) / startValue) > VALUE_TOLERANCE ||
      s.monotoneNonDecreasing !== true
    ) {
      return reject("REJECTED_SUMMARY_MISMATCH", "summary disagrees with trajectory");
    }

    const m = input.m367Integration;
    if (!isRecord(m)) return reject("REJECTED_M367_INTEGRATION_DISHONEST", "M367 integration missing");
    if (
      m.milestone !== "M367" ||
      m.file !== "src/lib/agent-workload-loop/m367-workload-loop-convergence-gate.ts" ||
      m.status !== "LANDED_ON_MAIN" ||
      !includesString(M367_GATE_VERDICTS, m.liveGateVerdict) ||
      !isFiniteNumber(m.landedMilestoneCount) ||
      !isFiniteNumber(m.auditedMilestoneCount) ||
      m.auditedMilestoneCount !== 19 ||
      m.landedMilestoneCount > m.auditedMilestoneCount ||
      typeof m.merkleRootSha256 !== "string" ||
      !HEX64.test(m.merkleRootSha256) ||
      !isNonEmptyString(m.note)
    ) {
      return reject("REJECTED_M367_INTEGRATION_DISHONEST", "M367 integration record altered");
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

    return { ok: true, viewModel: input as unknown as PredictExecuteLearnViewModel };
  } catch {
    return reject("REJECTED_MALFORMED_DATA", "view model could not be read");
  }
}

interface EpochSeed {
  readonly epochId: EpochId;
  readonly candidateLabel: string;
  readonly predictedValue: number;
  readonly measuredValue: number;
}

const REFERENCE_SEEDS: readonly EpochSeed[] = Object.freeze([
  { epochId: "E_0", candidateLabel: "Baseline schedule", predictedValue: 5.1, measuredValue: 5.1 },
  { epochId: "E_1", candidateLabel: "Cache-aware tile sizing", predictedValue: 5.36, measuredValue: 5.32 },
  { epochId: "E_2", candidateLabel: "Aggressive partition count", predictedValue: 5.55, measuredValue: 5.21 },
  { epochId: "E_3", candidateLabel: "Barrier coalescing", predictedValue: 5.58, measuredValue: 5.61 },
  { epochId: "E_4", candidateLabel: "Warm-pool reuse", predictedValue: 5.9, measuredValue: 5.88 },
  { epochId: "E_5", candidateLabel: "IPC overlap pipeline", predictedValue: 6.1, measuredValue: 6.14 },
]);

function buildReferenceEpochs(): EpochView[] {
  const out: EpochView[] = [];
  let incumbent = 0;
  REFERENCE_SEEDS.forEach((seed, i) => {
    const before = i === 0 ? seed.measuredValue : incumbent;
    let decision: EpochDecision;
    let after: number;
    if (i === 0) {
      decision = "BASELINE";
      after = seed.measuredValue;
    } else if (seed.measuredValue > before + VALUE_TOLERANCE) {
      decision = "PROMOTED_VERIFIED_GAIN";
      after = seed.measuredValue;
    } else {
      decision = "ROLLED_BACK_FAIL_CLOSED";
      after = before;
    }
    incumbent = after;
    out.push({
      epochId: seed.epochId,
      candidateLabel: seed.candidateLabel,
      executionSubstrate: "CPU_LIVE",
      predictedValue: seed.predictedValue,
      measuredValue: seed.measuredValue,
      predictionResidual: seed.measuredValue - seed.predictedValue,
      verifiedUsefulComputation: true,
      incumbentValueBefore: before,
      incumbentValueAfter: after,
      decision,
    });
  });
  return out;
}

const REFERENCE_EPOCHS = buildReferenceEpochs();

function summarize(epochs: readonly EpochView[]): TrajectorySummaryView {
  const startValue = epochs[0].incumbentValueAfter;
  const endValue = epochs[epochs.length - 1].incumbentValueAfter;
  return {
    epochCount: epochs.length,
    promotedCount: epochs.filter((e) => e.decision === "PROMOTED_VERIFIED_GAIN").length,
    verifiedRollbackCount: epochs.filter((e) => e.decision === "ROLLED_BACK_FAIL_CLOSED").length,
    startValue,
    endValue,
    valueImprovement: endValue - startValue,
    valueImprovementRatio: (endValue - startValue) / startValue,
    monotoneNonDecreasing: true,
  };
}

/** Illustrative reference trajectory with the M367 integration status observed on origin/main. */
export const M385_REFERENCE_VIEW_MODEL: PredictExecuteLearnViewModel = Object.freeze({
  contract: M385_CONTRACT,
  section: M385_SECTION,
  recordLabel: "ILLUSTRATIVE_REFERENCE_TRAJECTORY",
  substrate: "CPU_LIVE",
  epochs: Object.freeze(REFERENCE_EPOCHS),
  summary: Object.freeze(summarize(REFERENCE_EPOCHS)),
  m367Integration: Object.freeze({
    milestone: "M367",
    file: "src/lib/agent-workload-loop/m367-workload-loop-convergence-gate.ts",
    status: "LANDED_ON_MAIN",
    liveGateVerdict: "NOT_CONVERGED_FAIL_CLOSED",
    landedMilestoneCount: 19,
    auditedMilestoneCount: 19,
    merkleRootSha256: "7fbb43df3e3358d073bbb3f1d3f2f3a98edd4c9d07c16d7a2380c03f3d819a9d",
    note: "M367 is landed on origin/main with 19 of 19 audited M348-M366 milestones landed; its live gate verdict is reported as computed.",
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

export interface PredictExecuteLearnPanelProps {
  readonly viewModel?: unknown;
  readonly loading?: boolean;
  readonly error?: boolean;
  readonly defaultEpochId?: EpochId;
  readonly defaultDrawerExpanded?: boolean;
  readonly showHonestyFooter?: boolean;
}

function fmt(value: number): string {
  return value.toFixed(2);
}

function fmtSigned(value: number): string {
  return (value >= 0 ? "+" : "−") + Math.abs(value).toFixed(2);
}

function UnavailableCard(props: { readonly loading: boolean }) {
  return (
    <section
      data-m385-pel-panel
      data-m385-state={props.loading ? "loading" : "unavailable"}
      data-evidence-only="true"
      aria-label="Recursive predict, execute, measure, learn trajectory"
      className="space-y-6 rounded-3xl border border-slate-200 bg-white p-6 sm:p-8 dark:border-slate-800 dark:bg-slate-950"
    >
      <p className="text-[11px] font-medium uppercase tracking-wider text-slate-400 dark:text-slate-500">{PEL_EYEBROW}</p>
      <div
        data-m385-banner={props.loading ? "loading" : "unavailable"}
        role="status"
        className="rounded-2xl border border-slate-200 bg-slate-50 px-6 py-5 text-sm leading-relaxed text-slate-600 dark:border-slate-800 dark:bg-slate-900/40 dark:text-slate-300"
      >
        <p className="font-medium text-slate-700 dark:text-slate-200">{props.loading ? LOADING_TITLE : UNAVAILABLE_TITLE}</p>
        <p className="mt-1">{props.loading ? LOADING_BODY : UNAVAILABLE_BODY}</p>
      </div>
    </section>
  );
}

const DECISION_TONES: Readonly<Record<EpochDecision, string>> = Object.freeze({
  BASELINE: "border-slate-200 bg-slate-50 text-slate-700 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200",
  PROMOTED_VERIFIED_GAIN: "border-emerald-200 bg-emerald-50 text-emerald-800 dark:border-emerald-900 dark:bg-emerald-950/40 dark:text-emerald-200",
  ROLLED_BACK_FAIL_CLOSED: "border-amber-200 bg-amber-50 text-amber-800 dark:border-amber-900 dark:bg-amber-950/40 dark:text-amber-200",
});

export function PredictExecuteLearnPanel(props: PredictExecuteLearnPanelProps) {
  const { viewModel, loading, error, defaultEpochId, defaultDrawerExpanded, showHonestyFooter } = props;
  const titleId = useId();
  const drawerId = useId();
  const [epochId, setEpochId] = useState<EpochId>(
    defaultEpochId !== undefined && includesString(EPOCH_IDS, defaultEpochId) ? defaultEpochId : "E_5",
  );
  const [drawerExpanded, setDrawerExpanded] = useState<boolean>(defaultDrawerExpanded === true);

  if (loading === true) return <UnavailableCard loading={true} />;
  if (error === true) return <UnavailableCard loading={false} />;
  const candidate = viewModel === undefined ? M385_REFERENCE_VIEW_MODEL : viewModel;
  const validation = validatePredictExecuteLearnViewModel(candidate);
  if (!validation.ok) return <UnavailableCard loading={false} />;

  const vm = validation.viewModel;
  const selected = vm.epochs.find((e) => e.epochId === epochId) ?? vm.epochs[0];
  const summary = vm.summary;
  const integration = vm.m367Integration;
  const showFooter = showHonestyFooter !== false;
  const maxValue = Math.max(...vm.epochs.map((e) => Math.max(e.measuredValue, e.incumbentValueAfter)));

  return (
    <section
      data-m385-pel-panel
      data-m385-state="ready"
      data-m385-selected-epoch={selected.epochId}
      data-evidence-only="true"
      aria-labelledby={titleId}
      className="space-y-8 rounded-3xl border border-slate-200 bg-white p-6 sm:p-10 dark:border-slate-800 dark:bg-slate-950"
    >
      <header className="flex flex-wrap items-start justify-between gap-4">
        <div className="max-w-2xl space-y-2">
          <p className="text-[11px] font-medium uppercase tracking-wider text-slate-400 dark:text-slate-500">{PEL_EYEBROW}</p>
          <h2 id={titleId} className="text-2xl font-medium tracking-tight text-slate-900 dark:text-slate-50">
            {PEL_HEADLINE}
          </h2>
          <p className="text-sm leading-relaxed text-slate-500 dark:text-slate-400">{PEL_SUBLINE}</p>
        </div>
        <div className="flex flex-col items-start gap-2 sm:items-end">
          <span
            data-m385-substrate-pill
            className="inline-flex items-center rounded-full border border-slate-300 bg-white px-3 py-1 text-[11px] font-medium tracking-wide text-slate-700 dark:border-slate-600 dark:bg-slate-950 dark:text-slate-200"
          >
            CPU_LIVE sole live substrate
          </span>
          <span data-m385-reference-label className="text-[11px] tracking-wide text-slate-400 dark:text-slate-500">
            {vm.recordLabel === "ILLUSTRATIVE_REFERENCE_TRAJECTORY" ? REFERENCE_TRAJECTORY_LABEL : "CPU_LIVE verified trajectory"}
          </span>
        </div>
      </header>

      <ol data-m385-loop-stages aria-label="Loop stages" className="flex flex-wrap items-center gap-2 text-xs">
        {LOOP_STAGES.map((stage, i) => (
          <li key={stage} className="flex items-center gap-2">
            <span data-m385-loop-stage={stage} className="rounded-full border border-slate-200 px-3 py-1 font-medium text-slate-700 dark:border-slate-700 dark:text-slate-200">
              {stage}
            </span>
            {i < LOOP_STAGES.length - 1 ? <span aria-hidden="true" className="text-slate-300 dark:text-slate-600">→</span> : null}
          </li>
        ))}
        <li aria-hidden="true" className="text-slate-300 dark:text-slate-600">↺</li>
      </ol>

      <div className="grid gap-4 sm:grid-cols-3">
        <div data-m385-card="value" className="space-y-2 rounded-2xl border border-slate-200 bg-slate-50/60 p-5 dark:border-slate-800 dark:bg-slate-900/40">
          <p className="text-xs font-medium uppercase tracking-wider text-slate-400 dark:text-slate-500">Verified Value, E_0 → E_5</p>
          <p className="font-mono text-2xl text-slate-900 dark:text-slate-50">
            <span data-m385-start-value>{fmt(summary.startValue)}</span> → <span data-m385-end-value>{fmt(summary.endValue)}</span>
          </p>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            Improvement <span data-m385-improvement className="font-mono">{fmtSigned(summary.valueImprovement)}</span> ({(summary.valueImprovementRatio * 100).toFixed(1)}%)
          </p>
        </div>
        <div data-m385-card="promotions" className="space-y-2 rounded-2xl border border-slate-200 p-5 dark:border-slate-800">
          <p className="text-xs font-medium uppercase tracking-wider text-slate-400 dark:text-slate-500">Verified promotions</p>
          <p data-m385-promoted-count className="font-mono text-2xl text-slate-900 dark:text-slate-50">{summary.promotedCount}</p>
          <p className="text-xs text-slate-500 dark:text-slate-400">Promoted only on a strictly verified Value gain</p>
        </div>
        <div data-m385-card="rollbacks" className="space-y-2 rounded-2xl border border-slate-200 p-5 dark:border-slate-800">
          <p className="text-xs font-medium uppercase tracking-wider text-slate-400 dark:text-slate-500">Verified rollbacks</p>
          <p data-m385-rollback-count className="font-mono text-2xl text-slate-900 dark:text-slate-50">{summary.verifiedRollbackCount}</p>
          <p className="text-xs text-slate-500 dark:text-slate-400">Regressions restored to the incumbent fail-closed</p>
        </div>
      </div>
      <p data-m385-value-objective className="text-xs leading-relaxed text-slate-500 dark:text-slate-400">{VALUE_OBJECTIVE_LABEL}</p>

      <div data-m385-trajectory className="space-y-3 rounded-2xl border border-slate-200 p-5 sm:p-6 dark:border-slate-800">
        <div role="tablist" aria-label="Epoch" className="grid grid-cols-3 gap-2 sm:grid-cols-6">
          {vm.epochs.map((e) => {
            const active = e.epochId === selected.epochId;
            const height = ((e.incumbentValueAfter / maxValue) * 100).toFixed(1);
            return (
              <button
                key={e.epochId}
                type="button"
                role="tab"
                data-m385-epoch-option={e.epochId}
                data-m385-epoch-decision={e.decision}
                aria-selected={active ? "true" : "false"}
                onClick={() => setEpochId(e.epochId)}
                className={
                  "flex flex-col items-center gap-2 rounded-2xl border px-2 py-3 transition-colors " +
                  (active
                    ? "border-slate-900 bg-slate-50 dark:border-slate-100 dark:bg-slate-900/60"
                    : "border-slate-200 hover:border-slate-300 dark:border-slate-800 dark:hover:border-slate-700")
                }
              >
                <span className="flex h-16 w-3 items-end overflow-hidden rounded-full bg-slate-100 dark:bg-slate-800" aria-hidden="true">
                  <span
                    className={"w-full rounded-full " + (e.decision === "ROLLED_BACK_FAIL_CLOSED" ? "bg-amber-400 dark:bg-amber-500" : "bg-slate-700 dark:bg-slate-300")}
                    style={{ height: height + "%" }}
                  />
                </span>
                <span className="font-mono text-xs font-medium text-slate-800 dark:text-slate-100">{e.epochId}</span>
                <span className="font-mono text-[11px] text-slate-500 dark:text-slate-400">{fmt(e.incumbentValueAfter)}</span>
              </button>
            );
          })}
        </div>

        <div data-m385-epoch-detail={selected.epochId} className="grid gap-4 border-t border-slate-100 pt-4 text-xs sm:grid-cols-2 lg:grid-cols-4 dark:border-slate-800/80">
          <div>
            <p className="text-slate-500 dark:text-slate-400">Candidate</p>
            <p className="mt-1 text-sm font-medium text-slate-800 dark:text-slate-100">{selected.candidateLabel}</p>
          </div>
          <div>
            <p className="text-slate-500 dark:text-slate-400">Predicted → measured Value</p>
            <p className="mt-1 font-mono text-sm text-slate-800 dark:text-slate-100">
              <span data-m385-predicted>{fmt(selected.predictedValue)}</span> → <span data-m385-measured>{fmt(selected.measuredValue)}</span>
            </p>
          </div>
          <div>
            <p className="text-slate-500 dark:text-slate-400">Prediction residual</p>
            <p data-m385-residual className="mt-1 font-mono text-sm text-slate-800 dark:text-slate-100">{fmtSigned(selected.predictionResidual)}</p>
          </div>
          <div>
            <p className="text-slate-500 dark:text-slate-400">Decision</p>
            <span data-m385-decision={selected.decision} className={"mt-1 inline-flex items-center rounded-full border px-3 py-1 text-[11px] font-medium " + DECISION_TONES[selected.decision]}>
              {EPOCH_DECISION_LABELS[selected.decision]}
            </span>
          </div>
        </div>
      </div>

      <div
        data-m385-m367-integration
        data-m385-m367-verdict={integration.liveGateVerdict}
        className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-slate-200 bg-slate-50/60 px-5 py-4 dark:border-slate-800 dark:bg-slate-900/40"
      >
        <div>
          <p className="text-sm font-medium text-slate-800 dark:text-slate-100">Agent-acquired workload loop integration</p>
          <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
            M367 convergence gate · {integration.status} · {integration.landedMilestoneCount} of {integration.auditedMilestoneCount} audited milestones landed
          </p>
        </div>
        <span className="inline-flex items-center rounded-full border border-slate-200 bg-white px-3 py-1 font-mono text-[11px] text-slate-700 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-200">
          Live gate verdict: {integration.liveGateVerdict}
        </span>
      </div>

      <div className="rounded-2xl border border-slate-200 dark:border-slate-800">
        <button
          type="button"
          data-m385-drawer-toggle
          aria-expanded={drawerExpanded ? "true" : "false"}
          aria-controls={drawerId}
          onClick={() => setDrawerExpanded(!drawerExpanded)}
          className="flex w-full items-center justify-between px-5 py-4 text-left text-sm font-medium text-slate-700 dark:text-slate-200"
        >
          <span>{TRAJECTORY_DRAWER_LABEL}</span>
          <span className="text-xs text-slate-400">{drawerExpanded ? "Hide" : "Show"}</span>
        </button>
        {drawerExpanded ? (
          <div id={drawerId} data-m385-drawer className="border-t border-slate-200 px-5 py-4 dark:border-slate-800">
            <dl className="divide-y divide-slate-100 text-xs dark:divide-slate-800/80">
              {vm.epochs.map((e) => (
                <div key={e.epochId} data-m385-drawer-epoch={e.epochId} className="flex flex-wrap items-baseline justify-between gap-3 py-2.5">
                  <dt className="text-slate-500 dark:text-slate-400">{e.epochId} · {e.candidateLabel}</dt>
                  <dd className="font-mono text-slate-700 dark:text-slate-200">
                    {fmt(e.incumbentValueBefore)} → {fmt(e.incumbentValueAfter)} · {EPOCH_DECISION_LABELS[e.decision]}
                  </dd>
                </div>
              ))}
              {[
                ["M367 integration", integration.note],
                ["M360 Merkle root (via M367)", integration.merkleRootSha256],
                ["Live execution substrate", "CPU_LIVE sole live substrate"],
                ["GPU/TPU", "GPU/TPU NOT_AVAILABLE"],
                ["Virtual Silicon", "Virtual Silicon SIMULATION_ONLY (evidence only, canOverrideCpuGate: false)"],
                ["Acquisition gate", "Acquisition gate LOCKED (0 of 5)"],
                ["Customer savings", vm.boundaries.customerSavingsStatus],
                ["Physical board", "Physical board: needs real board"],
              ].map(([label, value]) => (
                <div key={label} data-m385-drawer-row={label} className="flex flex-wrap items-baseline justify-between gap-3 py-2.5">
                  <dt className="text-slate-500 dark:text-slate-400">{label}</dt>
                  <dd className="break-all font-mono text-slate-700 dark:text-slate-200">{value}</dd>
                </div>
              ))}
            </dl>
          </div>
        ) : null}
      </div>

      {showFooter ? (
        <p data-m385-honesty-footer className="text-[11px] leading-relaxed text-slate-400 dark:text-slate-500">
          {PEL_HONESTY_FOOTER}
        </p>
      ) : null}
    </section>
  );
}

export default PredictExecuteLearnPanel;
