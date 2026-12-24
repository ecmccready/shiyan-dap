"use client";

/**
 * M301 - Latent Opportunity Field (Phi) Visualizer.
 * PR 14 of 20 in the M288-M307 sequential additive rollout (Pass 2: Premium Calm Compute Product UI/UX).
 *
 * A calm, executive-grade "use client" surface that shows the landed M290 Latent Opportunity Field
 * across the four orthogonal axes (Compute, Memory, Communication, Synchronization). Each axis is a
 * single stacked bar split into three plain segments:
 *   - CPU_LIVE Verified reduction (phiVerified),
 *   - SIMULATION_ONLY Unverified Latent Headroom (phiResidual, UNVERIFIED_LATENT_HEADROOM),
 *   - Irreducible Floor (cFloor > 0, so 100% elimination is never claimed).
 *
 * Browser safety: this component imports only React. Callers pass plain, self-contained props that
 * are mapped from the landed M290 snapshot outside the client bundle.
 *
 * Honesty: the unverified headroom is optional SIMULATION_ONLY added evidence. Turning Virtual
 * Silicon off hides it without changing the CPU_LIVE verified segment. Axes with no verified
 * CPU_LIVE reduction are shown as "0% captured on CPU_LIVE" without inflation. Customer savings
 * stay unmeasured until a customer run.
 */

import { useId, useState } from "react";

export const M301_MILESTONE = "M301" as const;
export const M301_CONTRACT = "aethel.product-studio.opportunity-field-view/1" as const;
export const M301_PR_POSITION = "PR 14 of 20" as const;

export const OPPORTUNITY_FIELD_VIEW_HONESTY_FOOTER =
  'CPU is the sole live customer execution substrate · GPU/TPU NOT_AVAILABLE · Virtual Silicon SIMULATION_ONLY · 4D-SCP STUB_ONLY · Physical chip NOT_ESTABLISHED · Acquisition gate LOCKED (0 of 5) · Physical board remains "needs real board".' as const;

export const OPPORTUNITY_FIELD_TITLE = "Latent Opportunity Field (\u03a6)" as const;
export const CUSTOMER_SAVINGS_PILL = "Unmeasured until customer run" as const;
export const ZERO_CAPTURE_LABEL = "0% captured on CPU_LIVE" as const;
export const HEADROOM_HIDDEN_LABEL = "Hidden" as const;
export const SEGMENT_SUM_TOLERANCE = 1e-6 as const;

export const OPPORTUNITY_AXES = Object.freeze(["compute", "memory", "communication", "synchronization"] as const);
export type OpportunityAxis = (typeof OPPORTUNITY_AXES)[number];

export const OPPORTUNITY_AXIS_LABELS: Readonly<Record<OpportunityAxis, string>> = Object.freeze({
  compute: "Compute",
  memory: "Memory",
  communication: "Communication",
  synchronization: "Synchronization",
});

export interface OpportunityAxisBarInput {
  readonly axis: OpportunityAxis;
  readonly label: string;
  readonly baselineCost: number;
  readonly phiVerified: number;
  readonly phiEstimated: number;
  readonly phiResidual: number;
  readonly cFloor: number;
  readonly captureRatio: number;
}

export interface OpportunityFieldViewProps {
  readonly workloadLabel: string;
  readonly axes: readonly OpportunityAxisBarInput[];
  readonly dominantTargetAxis: OpportunityAxis;
  readonly includeVirtualSilicon?: boolean;
  readonly errorMessage?: string | null;
  readonly showHonestyFooter?: boolean;
}

export interface OpportunityBarSegments {
  readonly axis: OpportunityAxis;
  readonly label: string;
  readonly baselineCost: number;
  readonly phiVerified: number;
  readonly phiEstimated: number;
  readonly phiResidual: number;
  readonly cFloor: number;
  readonly captureRatio: number;
  readonly includeVirtualSilicon: boolean;
  readonly verifiedPct: number;
  readonly residualPct: number;
  readonly floorPct: number;
  /** Share of the baseline not shown as verified CPU_LIVE reduction (residual + floor when shown). */
  readonly remainingPct: number;
  readonly segmentSumPct: number;
  readonly sumsToFullBaseline: boolean;
  readonly unverifiedHeadroomHidden: boolean;
  readonly zeroCapturedOnCpuLive: boolean;
  readonly captureLabel: string;
  readonly conservationResidual: number;
}

function finiteOrZero(value: number): number {
  return typeof value === "number" && Number.isFinite(value) ? value : 0;
}

function clampPct(value: number): number {
  if (!Number.isFinite(value)) return 0;
  if (value < 0) return 0;
  if (value > 100) return 100;
  return value;
}

function isOpportunityAxis(value: string): value is OpportunityAxis {
  return (OPPORTUNITY_AXES as readonly string[]).includes(value);
}

/**
 * Pure, deterministic segment layout for one axis bar.
 * verified + residual + floor = baseline, so the three widths sum to 100% when baselineCost > 0.
 * With Virtual Silicon off, the residual width is 0 and remainingPct = 100 - verifiedPct.
 */
export function computeOpportunityBarSegments(
  axisInput: OpportunityAxisBarInput,
  includeVirtualSilicon?: boolean,
): OpportunityBarSegments {
  const includeVs = includeVirtualSilicon !== false;
  const baselineCost = finiteOrZero(axisInput.baselineCost);
  const phiVerified = Math.max(0, finiteOrZero(axisInput.phiVerified));
  const phiEstimated = Math.max(0, finiteOrZero(axisInput.phiEstimated));
  const phiResidual = Math.max(0, finiteOrZero(axisInput.phiResidual));
  const cFloor = Math.max(0, finiteOrZero(axisInput.cFloor));
  const captureRatio = finiteOrZero(axisInput.captureRatio);

  const verifiedPct = baselineCost > 0 ? clampPct((phiVerified / baselineCost) * 100) : 0;
  const residualPct = includeVs && baselineCost > 0 ? clampPct((phiResidual / baselineCost) * 100) : 0;
  const floorPct = baselineCost > 0 ? clampPct((cFloor / baselineCost) * 100) : 0;
  const remainingPct = 100 - verifiedPct;
  const segmentSumPct = verifiedPct + residualPct + floorPct;
  const conservationResidual = baselineCost - (phiVerified + phiResidual + cFloor);
  const zeroCapturedOnCpuLive = captureRatio === 0 || phiVerified === 0;

  const captureLabel = zeroCapturedOnCpuLive
    ? ZERO_CAPTURE_LABEL
    : (captureRatio * 100).toFixed(1) + "% of estimated opportunity captured on CPU_LIVE";

  return Object.freeze({
    axis: axisInput.axis,
    label: axisInput.label,
    baselineCost,
    phiVerified,
    phiEstimated,
    phiResidual,
    cFloor,
    captureRatio,
    includeVirtualSilicon: includeVs,
    verifiedPct,
    residualPct,
    floorPct,
    remainingPct,
    segmentSumPct,
    sumsToFullBaseline: includeVs ? Math.abs(segmentSumPct - 100) <= SEGMENT_SUM_TOLERANCE : Math.abs(verifiedPct + remainingPct - 100) <= SEGMENT_SUM_TOLERANCE,
    unverifiedHeadroomHidden: !includeVs,
    zeroCapturedOnCpuLive,
    captureLabel,
    conservationResidual,
  });
}

export interface OpportunityFieldSummary {
  readonly baselineCost: number;
  readonly phiVerified: number;
  readonly phiEstimated: number;
  readonly phiResidual: number;
  readonly cFloor: number;
  readonly includeVirtualSilicon: boolean;
  readonly segments: readonly OpportunityBarSegments[];
}

/** Aggregate the per-axis inputs into the three executive numbers. */
export function summarizeOpportunityField(
  axes: readonly OpportunityAxisBarInput[],
  includeVirtualSilicon?: boolean,
): OpportunityFieldSummary {
  const includeVs = includeVirtualSilicon !== false;
  const segments = axes.map((axis) => computeOpportunityBarSegments(axis, includeVs));
  let baselineCost = 0;
  let phiVerified = 0;
  let phiEstimated = 0;
  let phiResidual = 0;
  let cFloor = 0;
  for (const s of segments) {
    baselineCost += s.baselineCost;
    phiVerified += s.phiVerified;
    phiEstimated += s.phiEstimated;
    phiResidual += s.phiResidual;
    cFloor += s.cFloor;
  }
  return Object.freeze({
    baselineCost,
    phiVerified,
    phiEstimated,
    phiResidual,
    cFloor,
    includeVirtualSilicon: includeVs,
    segments: Object.freeze(segments),
  });
}

function formatUnits(value: number): string {
  return value.toLocaleString("en-US", { maximumFractionDigits: 1, minimumFractionDigits: 0 });
}

function formatPct(value: number): string {
  if (value === 0) return "0%";
  if (value > 0 && value < 0.1) return "<0.1%";
  return value.toFixed(1) + "%";
}

function axisDisplayLabel(input: { readonly axis: OpportunityAxis; readonly label: string }): string {
  if (input.label && input.label.trim().length > 0) return input.label;
  return OPPORTUNITY_AXIS_LABELS[input.axis];
}

const VERIFIED_COLOR = "#3f7d6a";
const RESIDUAL_COLOR = "#c7cbe3";
const RESIDUAL_BORDER = "#8b90b8";
const FLOOR_COLOR = "#e2e8f0";
const TRACK_COLOR = "#f8fafc";

function HonestyFooter({ show }: { readonly show: boolean }) {
  if (!show) return null;
  return (
    <p data-m301-honesty-footer className="text-[11px] leading-relaxed text-slate-400 dark:text-slate-500">
      {OPPORTUNITY_FIELD_VIEW_HONESTY_FOOTER}
    </p>
  );
}

function FailClosedNotice({
  state,
  message,
  showFooter,
}: {
  readonly state: "error" | "empty";
  readonly message: string;
  readonly showFooter: boolean;
}) {
  return (
    <section
      data-m301-opportunity-field-view
      data-m301-state={state}
      aria-label={OPPORTUNITY_FIELD_TITLE}
      className="space-y-6 rounded-3xl border border-slate-200 bg-white p-6 sm:p-8 dark:border-slate-800 dark:bg-slate-950"
    >
      <header>
        <h2 className="text-lg font-medium tracking-tight text-slate-800 dark:text-slate-100">{OPPORTUNITY_FIELD_TITLE}</h2>
      </header>
      <p
        role="alert"
        data-m301-banner={state}
        className="rounded-2xl border border-slate-200 bg-slate-50 px-6 py-5 text-sm leading-relaxed text-slate-600 dark:border-slate-800 dark:bg-slate-900/40 dark:text-slate-300"
      >
        {message}
      </p>
      <HonestyFooter show={showFooter} />
    </section>
  );
}

function axisIsUsable(axis: OpportunityAxisBarInput): boolean {
  return (
    isOpportunityAxis(axis.axis) &&
    Number.isFinite(axis.baselineCost) &&
    axis.baselineCost > 0 &&
    Number.isFinite(axis.phiVerified) &&
    Number.isFinite(axis.phiResidual) &&
    Number.isFinite(axis.cFloor) &&
    axis.phiVerified >= 0 &&
    axis.phiResidual >= 0 &&
    axis.cFloor > 0
  );
}

export function OpportunityFieldView(props: OpportunityFieldViewProps) {
  const { workloadLabel, axes, dominantTargetAxis, includeVirtualSilicon, errorMessage, showHonestyFooter } = props;
  const titleId = useId();
  const [methodologyOpen, setMethodologyOpen] = useState<boolean>(false);
  const showFooter = showHonestyFooter !== false;
  const includeVs = includeVirtualSilicon !== false;

  if (typeof errorMessage === "string" && errorMessage.length > 0) {
    return (
      <FailClosedNotice
        state="error"
        message={"Opportunity field unavailable. " + errorMessage + " No figures are shown until they can be verified."}
        showFooter={showFooter}
      />
    );
  }

  const list = axes ?? [];
  if (list.length === 0) {
    return (
      <FailClosedNotice
        state="empty"
        message="No opportunity field is available for this workload yet. No figures are shown until they can be verified."
        showFooter={showFooter}
      />
    );
  }

  if (!list.every(axisIsUsable)) {
    return (
      <FailClosedNotice
        state="error"
        message="Opportunity field unavailable. One or more axis values could not be verified. No figures are shown until they can be verified."
        showFooter={showFooter}
      />
    );
  }

  const summary = summarizeOpportunityField(list, includeVs);
  const dominantLabel = isOpportunityAxis(dominantTargetAxis) ? OPPORTUNITY_AXIS_LABELS[dominantTargetAxis] : null;

  return (
    <section
      data-m301-opportunity-field-view
      data-m301-state="ready"
      data-m301-virtual-silicon={includeVs ? "included" : "hidden"}
      data-evidence-only="true"
      data-can-override-cpu-gate="false"
      aria-labelledby={titleId}
      className="space-y-8 rounded-3xl border border-slate-200 bg-white p-6 sm:p-10 dark:border-slate-800 dark:bg-slate-950"
    >
      <header className="flex flex-wrap items-start justify-between gap-4">
        <div className="space-y-2">
          <h2 id={titleId} className="text-xl font-medium tracking-tight text-slate-800 dark:text-slate-100">
            {OPPORTUNITY_FIELD_TITLE}
          </h2>
          <p data-m301-workload-label className="max-w-xl text-sm leading-relaxed text-slate-500 dark:text-slate-400">
            {workloadLabel}
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {includeVs && dominantLabel ? (
            <span
              data-m301-dominant-axis-pill
              data-m301-dominant-axis={dominantTargetAxis}
              className="inline-flex items-center rounded-full border border-slate-200 px-3 py-1 text-[11px] font-medium tracking-wide text-slate-600 dark:border-slate-700 dark:text-slate-300"
            >
              Dominant target axis · Dominant next target: {dominantLabel}
            </span>
          ) : null}
          <span
            data-m301-savings-pill
            className="inline-flex items-center rounded-full border border-slate-200 px-3 py-1 text-[11px] font-medium tracking-wide text-slate-500 dark:border-slate-700 dark:text-slate-400"
          >
            {CUSTOMER_SAVINGS_PILL}
          </span>
        </div>
      </header>

      <dl data-m301-executive-strip className="grid gap-4 sm:grid-cols-3">
        <div data-m301-metric="verified-reduction" className="rounded-2xl border border-slate-200 px-5 py-4 dark:border-slate-800">
          <dt className="text-[11px] uppercase tracking-wide text-slate-400">Verified Reduction (CPU_LIVE)</dt>
          <dd className="mt-1 text-2xl font-light tracking-tight text-slate-800 dark:text-slate-100">{formatUnits(summary.phiVerified)}</dd>
        </div>
        <div data-m301-metric="unverified-latent-headroom" className="rounded-2xl border border-slate-200 px-5 py-4 dark:border-slate-800">
          <dt className="text-[11px] uppercase tracking-wide text-slate-400">Unverified Latent Headroom (SIMULATION_ONLY)</dt>
          <dd
            data-m301-headroom-value={includeVs ? "shown" : "hidden"}
            className="mt-1 text-2xl font-light tracking-tight text-slate-800 dark:text-slate-100"
          >
            {includeVs ? formatUnits(summary.phiResidual) : HEADROOM_HIDDEN_LABEL}
          </dd>
        </div>
        <div data-m301-metric="irreducible-floor" className="rounded-2xl border border-slate-200 px-5 py-4 dark:border-slate-800">
          <dt className="text-[11px] uppercase tracking-wide text-slate-400">Irreducible Floor</dt>
          <dd className="mt-1 text-2xl font-light tracking-tight text-slate-800 dark:text-slate-100">{formatUnits(summary.cFloor)}</dd>
        </div>
      </dl>

      <ul data-m301-axis-bars className="space-y-5">
        {summary.segments.map((segment) => {
          const label = axisDisplayLabel(segment);
          const hiddenResidualPct = includeVs ? 0 : Math.max(0, segment.remainingPct - segment.floorPct);
          const ariaLabel =
            label +
            " axis. Baseline " +
            formatUnits(segment.baselineCost) +
            ". CPU_LIVE verified reduction " +
            formatUnits(segment.phiVerified) +
            " (" +
            formatPct(segment.verifiedPct) +
            "). " +
            (includeVs
              ? "SIMULATION_ONLY unverified latent headroom " +
                formatUnits(segment.phiResidual) +
                " (" +
                formatPct(segment.residualPct) +
                "). "
              : "SIMULATION_ONLY unverified latent headroom hidden. ") +
            "Irreducible floor " +
            formatUnits(segment.cFloor) +
            " (" +
            formatPct(segment.floorPct) +
            "). " +
            segment.captureLabel +
            ".";
          return (
            <li key={segment.axis} data-m301-axis-bar={segment.axis} data-m301-zero-capture={segment.zeroCapturedOnCpuLive ? "true" : "false"}>
              <div className="mb-2 flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
                <span className="text-sm font-medium text-slate-700 dark:text-slate-200">{label}</span>
                <span data-m301-capture-label className="text-xs text-slate-500 dark:text-slate-400">
                  {segment.captureLabel}
                </span>
              </div>
              <div
                role="img"
                aria-label={ariaLabel}
                data-m301-bar-track={segment.axis}
                className="flex h-3 w-full overflow-hidden rounded-full"
                style={{ backgroundColor: TRACK_COLOR }}
              >
                {segment.verifiedPct > 0 ? (
                  <span
                    data-m301-segment="verified"
                    data-m301-segment-pct={segment.verifiedPct.toFixed(6)}
                    className="h-full"
                    style={{ width: segment.verifiedPct + "%", backgroundColor: VERIFIED_COLOR }}
                  />
                ) : null}
                {includeVs && segment.residualPct > 0 ? (
                  <span
                    data-m301-segment="residual"
                    data-m301-segment-pct={segment.residualPct.toFixed(6)}
                    className="h-full border-y border-dashed"
                    style={{
                      width: segment.residualPct + "%",
                      backgroundColor: RESIDUAL_COLOR,
                      borderColor: RESIDUAL_BORDER,
                    }}
                  />
                ) : null}
                {!includeVs && hiddenResidualPct > 0 ? (
                  <span
                    data-m301-segment="headroom-hidden"
                    aria-hidden="true"
                    className="h-full"
                    style={{ width: hiddenResidualPct + "%", backgroundColor: TRACK_COLOR }}
                  />
                ) : null}
                {segment.floorPct > 0 ? (
                  <span
                    data-m301-segment="floor"
                    data-m301-segment-pct={segment.floorPct.toFixed(6)}
                    className="h-full"
                    style={{ width: segment.floorPct + "%", backgroundColor: FLOOR_COLOR }}
                  />
                ) : null}
              </div>
              <dl className="mt-2 flex flex-wrap gap-x-5 gap-y-1 text-xs text-slate-500 dark:text-slate-400">
                <div className="flex gap-1">
                  <dt>Verified</dt>
                  <dd data-m301-axis-value="verified" className="text-slate-700 dark:text-slate-200">
                    {formatUnits(segment.phiVerified)}
                  </dd>
                </div>
                <div className="flex gap-1">
                  <dt>Unverified headroom</dt>
                  <dd data-m301-axis-value="residual" className="text-slate-700 dark:text-slate-200">
                    {includeVs ? formatUnits(segment.phiResidual) : HEADROOM_HIDDEN_LABEL}
                  </dd>
                </div>
                <div className="flex gap-1">
                  <dt>Floor</dt>
                  <dd data-m301-axis-value="floor" className="text-slate-700 dark:text-slate-200">
                    {formatUnits(segment.cFloor)}
                  </dd>
                </div>
              </dl>
            </li>
          );
        })}
      </ul>

      <ul data-m301-legend className="grid gap-3 text-xs leading-relaxed text-slate-500 sm:grid-cols-3 dark:text-slate-400">
        <li className="flex items-start gap-2">
          <span aria-hidden="true" className="mt-1 inline-block h-2.5 w-4 rounded-sm" style={{ backgroundColor: VERIFIED_COLOR }} />
          <span>
            <span className="font-medium text-slate-700 dark:text-slate-200">CPU_LIVE Verified.</span> Reduction already measured on
            the live CPU benchmark.
          </span>
        </li>
        <li className="flex items-start gap-2">
          <span
            aria-hidden="true"
            className="mt-1 inline-block h-2.5 w-4 rounded-sm border border-dashed"
            style={{ backgroundColor: RESIDUAL_COLOR, borderColor: RESIDUAL_BORDER }}
          />
          <span>
            <span className="font-medium text-slate-700 dark:text-slate-200">SIMULATION_ONLY Unverified Latent Headroom.</span>{" "}
            {includeVs
              ? "Estimated room beyond the verified reduction. It is optional added evidence and is not a verified result."
              : "Hidden while Virtual Silicon is off. The CPU_LIVE verified reduction is unchanged."}
          </span>
        </li>
        <li className="flex items-start gap-2">
          <span aria-hidden="true" className="mt-1 inline-block h-2.5 w-4 rounded-sm" style={{ backgroundColor: FLOOR_COLOR }} />
          <span>
            <span className="font-medium text-slate-700 dark:text-slate-200">Irreducible Floor.</span> Cost that remains even after
            the estimated opportunity, so full elimination is never claimed.
          </span>
        </li>
      </ul>

      <details
        data-m301-methodology-note
        data-default-expanded="false"
        open={methodologyOpen}
        onToggle={(event) => setMethodologyOpen(event.currentTarget.open)}
        className="group rounded-xl border border-slate-200 px-4 py-3 dark:border-slate-800"
      >
        <summary className="cursor-pointer text-xs font-medium text-slate-600 dark:text-slate-300">How to read this field</summary>
        <div className="mt-3 space-y-2 text-xs leading-relaxed text-slate-500 dark:text-slate-400">
          <p>
            <span className="font-medium text-slate-700 dark:text-slate-200">Verified opportunity (Φ_verified)</span> is the
            reduction measured on CPU_LIVE: baseline cost minus optimized cost on that axis.
          </p>
          <p>
            <span className="font-medium text-slate-700 dark:text-slate-200">Estimated opportunity (Φ_estimated)</span> is a
            SIMULATION_ONLY envelope: the verified reduction plus half of the remaining optimized cost.
          </p>
          <p>
            <span className="font-medium text-slate-700 dark:text-slate-200">Residual headroom (Φ_residual)</span> is the gap
            between the estimated and verified opportunity. It is labeled UNVERIFIED_LATENT_HEADROOM and never counts as a verified
            reduction.
          </p>
          <p>
            The irreducible floor is what stays after the estimated opportunity. Customer savings are unmeasured until a customer
            run.
          </p>
        </div>
      </details>

      <HonestyFooter show={showFooter} />
    </section>
  );
}

export default OpportunityFieldView;
