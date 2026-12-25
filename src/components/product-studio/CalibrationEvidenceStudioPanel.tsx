"use client";

/**
 * M323 - Premium 12-Class CPU_LIVE Calibration & Evidence Studio Panel.
 * PR 16 of 20 in the M308-M327 sequential additive rollout (Pass 4: End-to-End Premium Product UI/UX Loop).
 *
 * A calm, executive-grade "use client" panel that presents:
 *   - real CPU_LIVE workload-class calibration coverage (12 / 12 measured live on CPU, deficit 0),
 *   - the honest Leave-One-Out CV and holdout status (a blocked LOO-CV gate is shown as
 *     LOO_CV_CRITERIA_NOT_PASSED_BLOCKED and is never hidden or softened),
 *   - the strict fail-closed promotion guard (SIMULATION_ONLY synthetic stress profiles contribute 0 classes),
 *   - a collapsed-by-default class-evidence drawer listing the CPU_LIVE classes and their parity verdicts.
 *
 * Browser safety: this component imports only React. Callers map the landed M311 calibration
 * manifest into plain, self-contained props outside the client bundle.
 *
 * Fail-closed: promotion is pending independent review ONLY when the real class count meets the
 * minimum AND looCvCriteriaPassed === true AND cpuLiveGatePassed === true. Omitted or non-boolean
 * values never pass. Meeting the threshold is never customer validation and never achieved savings.
 */

import { useId, useState } from "react";

export const M323_MILESTONE = "M323" as const;
export const M323_CONTRACT = "aethel.product-studio.calibration-evidence-studio-panel/1" as const;
export const M323_PR_POSITION = "PR 16 of 20 (M308-M327)" as const;

export const CALIBRATION_STUDIO_HONESTY_FOOTER =
  'CPU is the sole live customer execution substrate · GPU/TPU NOT_AVAILABLE · Virtual Silicon SIMULATION_ONLY · 4D-SCP STUB_ONLY · Physical chip NOT_ESTABLISHED · Acquisition gate LOCKED (0 of 5) · Physical board remains "needs real board".' as const;

export const CALIBRATION_STUDIO_EYEBROW = "Calibration & Evidence" as const;
export const CALIBRATION_STUDIO_HEADLINE = "Real CPU calibration, verified without shortcuts." as const;
export const CALIBRATION_STUDIO_SUBLINE =
  "Every class below was measured live on CPU. Promotion stays closed until the cross-validation criteria pass and an independent review confirms the result." as const;
export const CUSTOMER_SAVINGS_PILL = "Unmeasured until customer run" as const;
export const CLASS_DRAWER_LABEL = "Inspect 12 CPU_LIVE classes" as const;
export const SYNTHETIC_SEPARATION_NOTE =
  "Synthetic stress profiles are SIMULATION_ONLY and contribute 0 classes toward calibration coverage." as const;
export const UNAVAILABLE_TITLE = "Calibration evidence unavailable" as const;
export const UNAVAILABLE_BODY =
  "The calibration record could not be confirmed, so no coverage, gate status, or class evidence is shown." as const;

export const DEFAULT_MIN_REQUIRED_CPU_LIVE_CLASSES = 12 as const;
export const DEFAULT_LOO_FOLD_RESIDUAL_BOUND_PCT = 35 as const;

export const LOO_CV_BLOCKED_STATUS = "LOO_CV_CRITERIA_NOT_PASSED_BLOCKED" as const;
export const SMALL_SAMPLE_BLOCKED_STATUS = "SMALL_SAMPLE_GUARD_BLOCKED_NEEDS_MORE_CPU_LIVE_CLASSES" as const;
export const CPU_LIVE_GATE_BLOCKED_STATUS = "CPU_LIVE_GATE_NOT_VERIFIED_BLOCKED" as const;
export const SYNTHETIC_INFLATION_BLOCKED_STATUS = "SYNTHETIC_COUNT_INFLATION_REJECTED_BLOCKED" as const;
export const THRESHOLD_MET_STATUS = "PROMOTION_THRESHOLD_MET_PENDING_INDEPENDENT_CPU_LIVE_REVIEW" as const;

export type CalibrationStudioStatus =
  | "BLOCKED_SMALL_SAMPLE"
  | "BLOCKED_LOO_CV_OUTLIER"
  | "BLOCKED_CPU_LIVE_GATE"
  | "BLOCKED_SYNTHETIC_INFLATION"
  | "THRESHOLD_MET_PENDING_INDEPENDENT_REVIEW"
  | "UNAVAILABLE";

export type ExplicitBooleanStatus = "TRUE" | "FALSE" | "MISSING" | "INVALID";

export interface CalibrationClassEvidence {
  readonly classNumber: number;
  readonly classId: string;
  readonly source?: string;
  readonly substrate?: string;
  readonly synthetic?: boolean;
  /** true = exact output parity confirmed; false = parity not confirmed; omitted = parity not recorded. */
  readonly exactOutputParity?: boolean;
  readonly measuredReductionPct?: number;
}

export interface CalibrationStudioInput {
  readonly realCpuLiveClassCount?: unknown;
  readonly minRequiredCpuLiveClasses?: unknown;
  readonly looCvCriteriaPassed?: unknown;
  readonly cpuLiveGatePassed?: unknown;
  readonly holdoutCriteriaPassed?: unknown;
  readonly syntheticStressBenchProfileCount?: unknown;
  readonly requestCountSyntheticAsCpuLive?: unknown;
  readonly looCvMaxFoldResidualPct?: unknown;
  readonly looCvFoldResidualBoundPct?: unknown;
  readonly largestFoldResidualClassId?: unknown;
  readonly holdoutRmsePct?: unknown;
  readonly classes?: readonly CalibrationClassEvidence[];
}

export interface CalibrationStudioState {
  readonly available: boolean;
  readonly status: CalibrationStudioStatus;
  /** M295-compatible guard status string, shown verbatim so a blocked gate is never softened. */
  readonly guardStatus: string;
  readonly realCpuLiveClassCount: number;
  readonly minRequiredCpuLiveClasses: number;
  readonly deficitClassesNeeded: number;
  readonly coverageLabel: string;
  readonly syntheticStressBenchProfileCount: number;
  readonly syntheticClassesCounted: 0;
  readonly syntheticCountingRequested: boolean;
  readonly looCvCriteriaPassed: boolean;
  readonly looCvStatus: ExplicitBooleanStatus;
  readonly cpuLiveGatePassed: boolean;
  readonly cpuLiveGateStatus: ExplicitBooleanStatus;
  readonly holdoutCriteriaPassed: boolean;
  readonly holdoutStatus: ExplicitBooleanStatus;
  readonly looCvMaxFoldResidualPct: number | null;
  readonly looCvFoldResidualBoundPct: number;
  readonly largestFoldResidualClassId: string | null;
  readonly holdoutRmsePct: number | null;
  readonly promotionAllowed: boolean;
  readonly independentReviewRequired: true;
  readonly customerValidationClaimed: false;
  readonly claimedAchievedSavings: false;
  readonly customerSavingsStatus: "UNMEASURED_UNTIL_CUSTOMER_RUN";
  readonly classes: readonly CalibrationClassEvidence[];
}

export function classifyExplicitBoolean(value: unknown): ExplicitBooleanStatus {
  if (value === true) return "TRUE";
  if (value === false) return "FALSE";
  if (value === undefined || value === null) return "MISSING";
  return "INVALID";
}

function isNonNegativeInteger(value: unknown): value is number {
  return typeof value === "number" && Number.isInteger(value) && value >= 0;
}

function finiteOrNull(value: unknown): number | null {
  return typeof value === "number" && Number.isFinite(value) ? value : null;
}

function isRealCpuLiveClass(entry: CalibrationClassEvidence): boolean {
  return (
    entry !== null &&
    typeof entry === "object" &&
    typeof entry.classId === "string" &&
    entry.classId.length > 0 &&
    entry.synthetic !== true &&
    (entry.substrate === undefined || entry.substrate === "CPU_LIVE")
  );
}

function distinctRealClasses(classes: readonly CalibrationClassEvidence[] | undefined): CalibrationClassEvidence[] {
  if (!Array.isArray(classes)) return [];
  const seen = new Set<string>();
  const out: CalibrationClassEvidence[] = [];
  for (const entry of classes) {
    if (!isRealCpuLiveClass(entry) || seen.has(entry.classId)) continue;
    seen.add(entry.classId);
    out.push(entry);
  }
  return out;
}

function unavailableState(minRequired: number): CalibrationStudioState {
  return Object.freeze({
    available: false,
    status: "UNAVAILABLE" as const,
    guardStatus: "UNAVAILABLE",
    realCpuLiveClassCount: 0,
    minRequiredCpuLiveClasses: minRequired,
    deficitClassesNeeded: minRequired,
    coverageLabel: "",
    syntheticStressBenchProfileCount: 0,
    syntheticClassesCounted: 0 as const,
    syntheticCountingRequested: false,
    looCvCriteriaPassed: false,
    looCvStatus: "MISSING" as const,
    cpuLiveGatePassed: false,
    cpuLiveGateStatus: "MISSING" as const,
    holdoutCriteriaPassed: false,
    holdoutStatus: "MISSING" as const,
    looCvMaxFoldResidualPct: null,
    looCvFoldResidualBoundPct: DEFAULT_LOO_FOLD_RESIDUAL_BOUND_PCT,
    largestFoldResidualClassId: null,
    holdoutRmsePct: null,
    promotionAllowed: false,
    independentReviewRequired: true as const,
    customerValidationClaimed: false as const,
    claimedAchievedSavings: false as const,
    customerSavingsStatus: "UNMEASURED_UNTIL_CUSTOMER_RUN" as const,
    classes: Object.freeze([]),
  });
}

/**
 * Pure, deterministic, strictly fail-closed derivation of the studio state.
 * Synthetic profiles are never added to the real class count.
 */
export function deriveCalibrationStudioState(input: CalibrationStudioInput | null | undefined): CalibrationStudioState {
  if (input === null || input === undefined || typeof input !== "object") {
    return unavailableState(DEFAULT_MIN_REQUIRED_CPU_LIVE_CLASSES);
  }

  const minRequired =
    input.minRequiredCpuLiveClasses === undefined
      ? DEFAULT_MIN_REQUIRED_CPU_LIVE_CLASSES
      : input.minRequiredCpuLiveClasses;
  if (!isNonNegativeInteger(minRequired) || minRequired < 1) {
    return unavailableState(DEFAULT_MIN_REQUIRED_CPU_LIVE_CLASSES);
  }

  const realClasses = distinctRealClasses(input.classes);
  let realCount: number;
  if (input.realCpuLiveClassCount === undefined) {
    if (!Array.isArray(input.classes)) return unavailableState(minRequired);
    realCount = realClasses.length;
  } else if (isNonNegativeInteger(input.realCpuLiveClassCount)) {
    realCount = input.realCpuLiveClassCount;
  } else {
    return unavailableState(minRequired);
  }

  const syntheticCount = isNonNegativeInteger(input.syntheticStressBenchProfileCount)
    ? input.syntheticStressBenchProfileCount
    : 0;
  const syntheticRequested = input.requestCountSyntheticAsCpuLive === true;

  const looStatus = classifyExplicitBoolean(input.looCvCriteriaPassed);
  const gateStatus = classifyExplicitBoolean(input.cpuLiveGatePassed);
  const holdoutStatus = classifyExplicitBoolean(input.holdoutCriteriaPassed);
  const looPassed = looStatus === "TRUE";
  const gatePassed = gateStatus === "TRUE";

  const deficit = Math.max(0, minRequired - realCount);
  const smallSamplePassed = realCount >= minRequired;

  let status: CalibrationStudioStatus;
  let guardStatus: string;
  if (!smallSamplePassed) {
    status = "BLOCKED_SMALL_SAMPLE";
    guardStatus = SMALL_SAMPLE_BLOCKED_STATUS;
  } else if (syntheticRequested) {
    status = "BLOCKED_SYNTHETIC_INFLATION";
    guardStatus = SYNTHETIC_INFLATION_BLOCKED_STATUS;
  } else if (!looPassed) {
    status = "BLOCKED_LOO_CV_OUTLIER";
    guardStatus = LOO_CV_BLOCKED_STATUS;
  } else if (!gatePassed) {
    status = "BLOCKED_CPU_LIVE_GATE";
    guardStatus = CPU_LIVE_GATE_BLOCKED_STATUS;
  } else {
    status = "THRESHOLD_MET_PENDING_INDEPENDENT_REVIEW";
    guardStatus = THRESHOLD_MET_STATUS;
  }

  const promotionAllowed =
    smallSamplePassed && !syntheticRequested && input.looCvCriteriaPassed === true && input.cpuLiveGatePassed === true;

  const bound = finiteOrNull(input.looCvFoldResidualBoundPct);

  return Object.freeze({
    available: true,
    status,
    guardStatus,
    realCpuLiveClassCount: realCount,
    minRequiredCpuLiveClasses: minRequired,
    deficitClassesNeeded: deficit,
    coverageLabel: String(realCount) + " / " + String(minRequired),
    syntheticStressBenchProfileCount: syntheticCount,
    syntheticClassesCounted: 0 as const,
    syntheticCountingRequested: syntheticRequested,
    looCvCriteriaPassed: looPassed,
    looCvStatus: looStatus,
    cpuLiveGatePassed: gatePassed,
    cpuLiveGateStatus: gateStatus,
    holdoutCriteriaPassed: holdoutStatus === "TRUE",
    holdoutStatus,
    looCvMaxFoldResidualPct: finiteOrNull(input.looCvMaxFoldResidualPct),
    looCvFoldResidualBoundPct: bound !== null && bound > 0 ? bound : DEFAULT_LOO_FOLD_RESIDUAL_BOUND_PCT,
    largestFoldResidualClassId:
      typeof input.largestFoldResidualClassId === "string" && input.largestFoldResidualClassId.length > 0
        ? input.largestFoldResidualClassId
        : null,
    holdoutRmsePct: finiteOrNull(input.holdoutRmsePct),
    promotionAllowed: promotionAllowed && status === "THRESHOLD_MET_PENDING_INDEPENDENT_REVIEW",
    independentReviewRequired: true as const,
    customerValidationClaimed: false as const,
    claimedAchievedSavings: false as const,
    customerSavingsStatus: "UNMEASURED_UNTIL_CUSTOMER_RUN" as const,
    classes: Object.freeze(realClasses),
  });
}

export interface CalibrationEvidenceStudioProps extends CalibrationStudioInput {
  readonly defaultExpanded?: boolean;
  readonly error?: string | null;
  readonly showHonestyFooter?: boolean;
}

function HonestyFooter({ show }: { readonly show: boolean }) {
  if (!show) return null;
  return (
    <p data-m323-honesty-footer className="text-[11px] leading-relaxed text-slate-400 dark:text-slate-500">
      {CALIBRATION_STUDIO_HONESTY_FOOTER}
    </p>
  );
}

function formatPct(value: number): string {
  // Never round a near-complete reduction up to a full 100%.
  if (value < 100 && value > 99.995) return value.toFixed(4) + "%";
  return value.toFixed(2) + "%";
}

function parityLabel(value: boolean | undefined): { readonly label: string; readonly tone: "confirmed" | "unconfirmed" | "unrecorded" } {
  if (value === true) return { label: "Exact output parity", tone: "confirmed" };
  if (value === false) return { label: "Parity not confirmed", tone: "unconfirmed" };
  return { label: "Parity not recorded", tone: "unrecorded" };
}

function looHeadline(state: CalibrationStudioState): string {
  if (state.looCvStatus === "TRUE") return "Cross-validation criteria passed";
  if (state.looCvStatus === "FALSE") return "Blocked by a cross-validation outlier";
  if (state.looCvStatus === "MISSING") return "Blocked: cross-validation result missing";
  return "Blocked: cross-validation result invalid";
}

function holdoutHeadline(state: CalibrationStudioState): string {
  if (state.holdoutStatus === "TRUE") return "Holdout within bound";
  if (state.holdoutStatus === "FALSE") return "Holdout outside bound";
  return "Holdout not reported";
}

function promotionSummary(state: CalibrationStudioState): string {
  switch (state.status) {
    case "THRESHOLD_MET_PENDING_INDEPENDENT_REVIEW":
      return "Calibration threshold met. Promotion waits for independent CPU_LIVE review; this is not customer validation.";
    case "BLOCKED_SMALL_SAMPLE":
      return "Promotion blocked: more real CPU_LIVE workload classes are needed before calibration can be reviewed.";
    case "BLOCKED_SYNTHETIC_INFLATION":
      return "Promotion blocked: synthetic profiles were offered as CPU_LIVE classes and are rejected.";
    case "BLOCKED_CPU_LIVE_GATE":
      return "Promotion blocked: the CPU_LIVE gate is not explicitly verified.";
    case "BLOCKED_LOO_CV_OUTLIER":
    default:
      return "Promotion blocked: leave-one-out cross-validation did not pass. Coverage is complete, but the gate stays closed.";
  }
}

export function CalibrationEvidenceStudioPanel(props: CalibrationEvidenceStudioProps) {
  const { defaultExpanded, error, showHonestyFooter } = props;
  const titleId = useId();
  const drawerId = useId();
  const [expanded, setExpanded] = useState<boolean>(defaultExpanded === true);
  const showFooter = showHonestyFooter !== false;

  const state = deriveCalibrationStudioState(props);
  const hasError = typeof error === "string" && error.trim().length > 0;

  if (hasError || !state.available) {
    return (
      <section
        data-m323-calibration-studio
        data-m323-state="unavailable"
        data-evidence-only="true"
        aria-label={CALIBRATION_STUDIO_EYEBROW}
        className="space-y-6 rounded-3xl border border-slate-200 bg-white p-6 sm:p-8 dark:border-slate-800 dark:bg-slate-950"
      >
        <p className="text-[11px] font-medium uppercase tracking-wider text-slate-400 dark:text-slate-500">
          {CALIBRATION_STUDIO_EYEBROW}
        </p>
        <div
          data-m323-banner="unavailable"
          role="status"
          className="rounded-2xl border border-slate-200 bg-slate-50 px-6 py-5 text-sm leading-relaxed text-slate-600 dark:border-slate-800 dark:bg-slate-900/40 dark:text-slate-300"
        >
          <p className="font-medium text-slate-700 dark:text-slate-200">{UNAVAILABLE_TITLE}</p>
          <p className="mt-1">{UNAVAILABLE_BODY}</p>
        </div>
      </section>
    );
  }

  const classes = state.classes;
  const drawerLabel = classes.length === 12 ? CLASS_DRAWER_LABEL : "Inspect CPU_LIVE classes";
  const blocked = state.promotionAllowed !== true;

  return (
    <section
      data-m323-calibration-studio
      data-m323-state="ready"
      data-m323-status={state.status}
      data-m323-guard-status={state.guardStatus}
      data-m323-promotion-allowed={state.promotionAllowed ? "true" : "false"}
      data-evidence-only="true"
      aria-labelledby={titleId}
      className="space-y-8 rounded-3xl border border-slate-200 bg-white p-6 sm:p-10 dark:border-slate-800 dark:bg-slate-950"
    >
      <header className="flex flex-wrap items-start justify-between gap-4">
        <div className="max-w-2xl space-y-2">
          <p className="text-[11px] font-medium uppercase tracking-wider text-slate-400 dark:text-slate-500">
            {CALIBRATION_STUDIO_EYEBROW}
          </p>
          <h2 id={titleId} className="text-2xl font-medium tracking-tight text-slate-900 dark:text-slate-50">
            {CALIBRATION_STUDIO_HEADLINE}
          </h2>
          <p className="text-sm leading-relaxed text-slate-500 dark:text-slate-400">{CALIBRATION_STUDIO_SUBLINE}</p>
        </div>
        <div className="flex flex-col items-start gap-2 sm:items-end">
          <span
            data-m323-savings-pill
            data-m323-customer-savings={state.customerSavingsStatus}
            className="inline-flex items-center rounded-full border border-slate-200 bg-white px-3 py-1 text-[11px] font-medium tracking-wide text-slate-500 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-400"
          >
            {CUSTOMER_SAVINGS_PILL}
          </span>
          <span data-m323-customer-savings-code className="font-mono text-[10px] tracking-wide text-slate-400 dark:text-slate-500">
            {state.customerSavingsStatus}
          </span>
        </div>
      </header>

      <dl data-m323-metric-tiles className="grid gap-4 sm:grid-cols-3">
        <div
          data-m323-tile="coverage"
          className="space-y-2 rounded-2xl border border-slate-200 bg-slate-50/60 p-5 dark:border-slate-800 dark:bg-slate-900/40"
        >
          <dt className="text-[11px] font-medium uppercase tracking-wider text-slate-400 dark:text-slate-500">
            Real CPU_LIVE Classes
          </dt>
          <dd data-m323-coverage className="text-3xl font-medium tracking-tight text-slate-900 dark:text-slate-50">
            {state.coverageLabel}
          </dd>
          <dd className="text-xs text-slate-500 dark:text-slate-400">
            {state.deficitClassesNeeded === 0
              ? "Coverage complete · deficit " + String(state.deficitClassesNeeded)
              : "Deficit " + String(state.deficitClassesNeeded) + " real CPU_LIVE classes"}
          </dd>
        </div>

        <div
          data-m323-tile="loo-cv"
          data-m323-loo-status={state.looCvStatus}
          className="space-y-2 rounded-2xl border border-slate-200 bg-slate-50/60 p-5 dark:border-slate-800 dark:bg-slate-900/40"
        >
          <dt className="text-[11px] font-medium uppercase tracking-wider text-slate-400 dark:text-slate-500">
            LOO-CV Promotion Gate
          </dt>
          <dd className="text-base font-medium leading-snug text-slate-800 dark:text-slate-100">{looHeadline(state)}</dd>
          <dd data-m323-loo-guard className="font-mono text-[11px] leading-relaxed text-slate-600 dark:text-slate-300">
            {state.looCvStatus === "TRUE" ? "LOO_CV_CRITERIA_PASSED" : LOO_CV_BLOCKED_STATUS}
          </dd>
          {state.looCvMaxFoldResidualPct !== null ? (
            <dd data-m323-loo-fold className="text-xs leading-relaxed text-slate-500 dark:text-slate-400">
              {"Largest fold residual " +
                formatPct(state.looCvMaxFoldResidualPct) +
                " · bound " +
                formatPct(state.looCvFoldResidualBoundPct) +
                (state.largestFoldResidualClassId !== null ? " · " + state.largestFoldResidualClassId : "")}
            </dd>
          ) : null}
        </div>

        <div
          data-m323-tile="holdout"
          data-m323-holdout-status={state.holdoutStatus}
          className="space-y-2 rounded-2xl border border-slate-200 bg-slate-50/60 p-5 dark:border-slate-800 dark:bg-slate-900/40"
        >
          <dt className="text-[11px] font-medium uppercase tracking-wider text-slate-400 dark:text-slate-500">
            Holdout Generalization
          </dt>
          <dd className="text-base font-medium leading-snug text-slate-800 dark:text-slate-100">{holdoutHeadline(state)}</dd>
          {state.holdoutRmsePct !== null ? (
            <dd data-m323-holdout-rmse className="text-xs text-slate-500 dark:text-slate-400">
              {"Holdout RMSE " + formatPct(state.holdoutRmsePct)}
            </dd>
          ) : null}
          <dd className="text-xs leading-relaxed text-slate-500 dark:text-slate-400">
            Reported separately from the leave-one-out gate.
          </dd>
        </div>
      </dl>

      <div
        data-m323-promotion-summary
        data-m323-blocked={blocked ? "true" : "false"}
        className="space-y-2 rounded-2xl border border-slate-200 px-5 py-4 dark:border-slate-800"
      >
        <p className="text-sm leading-relaxed text-slate-700 dark:text-slate-200">{promotionSummary(state)}</p>
        <p data-m323-guard-status-text className="font-mono text-[11px] text-slate-500 dark:text-slate-400">
          {state.guardStatus}
        </p>
        <p data-m323-synthetic-note className="text-xs leading-relaxed text-slate-500 dark:text-slate-400">
          {SYNTHETIC_SEPARATION_NOTE}{" "}
          <span data-m323-synthetic-counted>{"Synthetic classes counted: " + String(state.syntheticClassesCounted)}</span>
          {state.syntheticStressBenchProfileCount > 0
            ? " · Synthetic profiles offered: " + String(state.syntheticStressBenchProfileCount)
            : ""}
        </p>
      </div>

      <div className="rounded-2xl border border-slate-200 dark:border-slate-800">
        <button
          type="button"
          data-m323-class-drawer-toggle
          aria-expanded={expanded ? "true" : "false"}
          aria-controls={drawerId}
          onClick={() => setExpanded((v) => !v)}
          className="flex w-full items-center justify-between gap-3 px-5 py-4 text-left text-sm font-medium text-slate-700 dark:text-slate-200"
        >
          <span>{drawerLabel}</span>
          <span aria-hidden="true" className="text-xs text-slate-400 dark:text-slate-500">
            {expanded ? "Hide" : "Show"}
          </span>
        </button>
        {expanded ? (
          <div id={drawerId} data-m323-class-drawer className="border-t border-slate-200 px-5 py-4 dark:border-slate-800">
            <ul className="divide-y divide-slate-100 dark:divide-slate-800/80">
              {classes.map((entry) => {
                const parity = parityLabel(entry.exactOutputParity);
                return (
                  <li
                    key={entry.classId}
                    data-m323-class-row={entry.classId}
                    className="flex flex-wrap items-center justify-between gap-3 py-3"
                  >
                    <span className="flex items-baseline gap-3">
                      <span className="w-6 text-xs tabular-nums text-slate-400 dark:text-slate-500">{entry.classNumber}</span>
                      <span className="font-mono text-xs text-slate-700 dark:text-slate-200">{entry.classId}</span>
                      <span className="text-[10px] tracking-wide text-slate-400 dark:text-slate-500">CPU_LIVE</span>
                    </span>
                    <span className="flex items-center gap-3">
                      {typeof entry.measuredReductionPct === "number" && Number.isFinite(entry.measuredReductionPct) ? (
                        <span className="text-xs text-slate-500 dark:text-slate-400">
                          {formatPct(entry.measuredReductionPct) + " work reduction"}
                        </span>
                      ) : null}
                      <span
                        data-m323-parity={parity.tone}
                        className={
                          "inline-flex items-center rounded-full border px-2.5 py-0.5 text-[10px] font-medium tracking-wide " +
                          (parity.tone === "confirmed"
                            ? "border-slate-300 text-slate-700 dark:border-slate-600 dark:text-slate-200"
                            : "border-slate-200 text-slate-500 dark:border-slate-700 dark:text-slate-400")
                        }
                      >
                        {parity.label}
                      </span>
                    </span>
                  </li>
                );
              })}
            </ul>
          </div>
        ) : null}
      </div>

      <HonestyFooter show={showFooter} />
    </section>
  );
}

export default CalibrationEvidenceStudioPanel;
