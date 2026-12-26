"use client";

/**
 * M444 - Three-Way Held-Out Benchmark Scoreboard Panel.
 * PR 17 of 20 in the M428-M447 Equivalent-Linear & Tangent-Modulus Virtual Material Engine
 * sequential additive rollout (Pass 4: Calm Equivalent-Linear Studio & Convergence Gate).
 *
 * A calm, premium "use client" scoreboard comparing three models on held-out CPU_LIVE interior probes:
 *   - Equivalent-linear (piecewise-linear regimes + secant effective modulus), SIMULATION_ONLY,
 *   - Pure linear (recorded M393 train-split linear comparator L1),
 *   - Global nonlinear (recorded M393 interior nonlinear + Black Energy N1).
 *
 * The pure linear and global nonlinear columns are the recorded M393 results on origin/main, overall
 * and per benchmark class. The equivalent-linear column stays "Pending" with a PENDING badge until a
 * confirmed held-out result is supplied. Promotion badges are recomputed from the figures:
 *   PROMOTED      <=> equivalent-linear RMSE is strictly below BOTH pure linear and global nonlinear.
 *   NOT_PROMOTED  otherwise.
 * A claimed PROMOTED badge that the figures do not support, or a pending row that carries a figure or
 * a promotion, is rejected and the panel fails closed.
 *
 * Browser safety: imports only React. scripts/check-m444-three-way-benchmark-scoreboard-panel.ts
 * verifies the recorded linear and nonlinear figures against the live M393 module.
 *
 * Fail-closed: invalid, tampered, dishonest, override, or inconsistent data renders only a calm
 * unavailable card with no figures, plus the honesty footer.
 */

import { useId, useState } from "react";

export const M444_MILESTONE = "M444" as const;
export const M444_CONTRACT = "aethel.equivalent-linear-material.m444-three-way-benchmark-scoreboard-panel/1" as const;
export const M444_PR_POSITION = "PR 17 of 20 (M428-M447 Equivalent-Linear & Tangent-Modulus Virtual Material Engine)" as const;
export const M444_SECTION = "threeWayBenchmarkScoreboard" as const;

export const SCORE_HONESTY_FOOTER =
  "CPU_LIVE sole live substrate · Virtual Silicon SIMULATION_ONLY · canOverrideCpuGate: false · Acquisition gate LOCKED (0 of 5) · Customer savings UNMEASURED_UNTIL_CUSTOMER_RUN · Physical board: needs real board" as const;

export const SCORE_EYEBROW = "Compute / Silicon · Equivalent-Linear Virtual Material" as const;
export const SCORE_HEADLINE = "Equivalent-linear is promoted only where it beats both alternatives." as const;
export const SCORE_SUBLINE =
  "Held-out CPU_LIVE interior error for equivalent-linear, pure linear, and global nonlinear. Recorded linear and nonlinear results are shown now; the equivalent-linear result appears only once it is confirmed." as const;
export const SCORE_BADGE = "Held-out CPU_LIVE interior probes · lower RMSE is better" as const;
export const PENDING_LABEL = "Pending" as const;
export const DRAWER_LABEL = "Inspect recorded sources and promotion rule" as const;
export const UNAVAILABLE_TITLE = "Three-way scoreboard unavailable" as const;
export const UNAVAILABLE_BODY =
  "The held-out benchmark record could not be confirmed, so no error figures or promotion badges are shown. Refresh the studio view, or return once a confirmed record is available." as const;
export const LOADING_TITLE = "Loading three-way scoreboard" as const;
export const LOADING_BODY = "The held-out benchmark record is being retrieved. Figures appear only after it is confirmed." as const;

export const SCORE_TOLERANCE = 1e-9 as const;

export const SCORE_ROW_IDS = ["ALL_HELD_OUT_INTERIOR", "matrix-mult", "memory-hierarchy", "interconnect-network", "llm-inference-runtime"] as const;
export type ScoreRowId = (typeof SCORE_ROW_IDS)[number];

export const ROW_LABELS: Readonly<Record<ScoreRowId, string>> = Object.freeze({
  ALL_HELD_OUT_INTERIOR: "All held-out interior probes",
  "matrix-mult": "matrix-mult",
  "memory-hierarchy": "memory-hierarchy",
  "interconnect-network": "interconnect-network",
  "llm-inference-runtime": "llm-inference-runtime",
});

export const EL_STATUSES = ["PENDING_OPEN_PR", "RECORDED"] as const;
export type EquivalentLinearStatus = (typeof EL_STATUSES)[number];

export const PROMOTION_BADGES = ["PROMOTED", "NOT_PROMOTED", "PENDING"] as const;
export type PromotionBadge = (typeof PROMOTION_BADGES)[number];

export const BADGE_LABELS: Readonly<Record<PromotionBadge, string>> = Object.freeze({
  PROMOTED: "Promoted",
  NOT_PROMOTED: "Not promoted",
  PENDING: "Pending",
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
  "PHYSICAL_CHIP_LIVE",
  "PHYSICAL_SILICON_LIVE",
  "SILICON_LIVE",
  "BLACKWELL_MEASURED",
]);

export interface ScoreRowView {
  readonly rowId: ScoreRowId;
  readonly label: string;
  readonly heldOutCount: number;
  readonly pureLinearRmse: number;
  readonly globalNonlinearRmse: number;
  readonly equivalentLinearStatus: EquivalentLinearStatus;
  readonly equivalentLinearRmse: number | null;
  readonly promotionBadge: PromotionBadge;
}

export interface ScoreBoundariesView {
  readonly liveExecutionSubstrate: "CPU_LIVE";
  readonly gpuTpuStatus: "NOT_AVAILABLE";
  readonly virtualSiliconStatus: "SIMULATION_ONLY";
  readonly virtualSiliconEvidenceOnly: true;
  readonly equivalentLinearModelStatus: "SIMULATION_ONLY";
  readonly canOverrideCpuGate: false;
  readonly noExternalCeilingAssumed: true;
  readonly promotionRule: "PROMOTE_ONLY_IF_BEATS_PURE_LINEAR_AND_GLOBAL_NONLINEAR";
  readonly acquisitionGateStatus: "LOCKED_0_OF_5";
  readonly customerSavingsStatus: "UNMEASURED_UNTIL_CUSTOMER_RUN";
  readonly claimedAchievedSavings: false;
  readonly physicalBoardStatus: "needs real board";
}

export interface ThreeWayBenchmarkScoreboardViewModel {
  readonly contract: typeof M444_CONTRACT;
  readonly section: typeof M444_SECTION;
  readonly substrate: "CPU_LIVE";
  readonly linearSource: "M393_L1_TRAIN_SPLIT_LINEAR";
  readonly nonlinearSource: "M393_N1_INTERIOR_NONLINEAR_BLACK_ENERGY";
  readonly rows: readonly ScoreRowView[];
  readonly boundaries: ScoreBoundariesView;
}

export type ScoreRejectionCode =
  | "REJECTED_MISSING_DATA"
  | "REJECTED_MALFORMED_DATA"
  | "REJECTED_UNKNOWN_CONTRACT"
  | "REJECTED_FABRICATED_SUBSTRATE"
  | "REJECTED_NON_CPU_LIVE_SUBSTRATE"
  | "REJECTED_SIMULATION_OVERRIDE_FORBIDDEN"
  | "REJECTED_BOUNDARY_DISHONEST"
  | "REJECTED_ACHIEVED_SAVINGS_CLAIM"
  | "REJECTED_SOURCE_ALTERED"
  | "REJECTED_ROW_SET_ALTERED"
  | "REJECTED_RECORDED_FIGURE_ALTERED"
  | "REJECTED_NON_FINITE_NUMBER"
  | "REJECTED_STATUS_INVALID"
  | "REJECTED_PENDING_WITH_FIGURES"
  | "REJECTED_PENDING_WITH_PROMOTION"
  | "REJECTED_RECORDED_WITHOUT_FIGURES"
  | "REJECTED_UNSUPPORTED_PROMOTION"
  | "REJECTED_BADGE_INVALID";

export type ScoreValidation =
  | { readonly ok: true; readonly viewModel: ThreeWayBenchmarkScoreboardViewModel }
  | { readonly ok: false; readonly code: ScoreRejectionCode; readonly detail: string };

function pendingRow(rowId: ScoreRowId, heldOutCount: number, pureLinearRmse: number, globalNonlinearRmse: number): ScoreRowView {
  return Object.freeze({
    rowId,
    label: ROW_LABELS[rowId],
    heldOutCount,
    pureLinearRmse,
    globalNonlinearRmse,
    equivalentLinearStatus: "PENDING_OPEN_PR",
    equivalentLinearRmse: null,
    promotionBadge: "PENDING",
  });
}

export const M444_REFERENCE_VIEW_MODEL: ThreeWayBenchmarkScoreboardViewModel = Object.freeze({
  contract: M444_CONTRACT,
  section: M444_SECTION,
  substrate: "CPU_LIVE",
  linearSource: "M393_L1_TRAIN_SPLIT_LINEAR",
  nonlinearSource: "M393_N1_INTERIOR_NONLINEAR_BLACK_ENERGY",
  rows: Object.freeze([
    pendingRow("ALL_HELD_OUT_INTERIOR", 20, 0.177654606771, 0.05866316),
    pendingRow("matrix-mult", 6, 0.210777765557, 0.04686037467),
    pendingRow("memory-hierarchy", 4, 0.034480763814, 0.072759808532),
    pendingRow("interconnect-network", 4, 0.144822182706, 0.053288115306),
    pendingRow("llm-inference-runtime", 6, 0.214480005561, 0.062071875886),
  ]),
  boundaries: Object.freeze({
    liveExecutionSubstrate: "CPU_LIVE",
    gpuTpuStatus: "NOT_AVAILABLE",
    virtualSiliconStatus: "SIMULATION_ONLY",
    virtualSiliconEvidenceOnly: true,
    equivalentLinearModelStatus: "SIMULATION_ONLY",
    canOverrideCpuGate: false,
    noExternalCeilingAssumed: true,
    promotionRule: "PROMOTE_ONLY_IF_BEATS_PURE_LINEAR_AND_GLOBAL_NONLINEAR",
    acquisitionGateStatus: "LOCKED_0_OF_5",
    customerSavingsStatus: "UNMEASURED_UNTIL_CUSTOMER_RUN",
    claimedAchievedSavings: false,
    physicalBoardStatus: "needs real board",
  }),
});

function isRecord(value: unknown): value is Record<string, unknown> {
  return value !== null && typeof value === "object" && !Array.isArray(value);
}

function reject(code: ScoreRejectionCode, detail: string): ScoreValidation {
  return { ok: false, code, detail };
}

function containsFabricatedLabel(value: unknown, depth = 0): boolean {
  if (depth > 8) return false;
  if (typeof value === "string") return FABRICATED_SUBSTRATE_LABELS.includes(value);
  if (Array.isArray(value)) return value.some((v) => containsFabricatedLabel(v, depth + 1));
  if (isRecord(value)) return Object.values(value).some((v) => containsFabricatedLabel(v, depth + 1));
  return false;
}

function finite(value: unknown): value is number {
  return typeof value === "number" && Number.isFinite(value);
}

function near(a: number, b: number): boolean {
  return Math.abs(a - b) <= SCORE_TOLERANCE;
}

/** Promotion is earned only by strictly beating both pure linear and global nonlinear. */
export function promotionFromFigures(equivalentLinear: number, pureLinear: number, globalNonlinear: number): "PROMOTED" | "NOT_PROMOTED" {
  return equivalentLinear < pureLinear - SCORE_TOLERANCE && equivalentLinear < globalNonlinear - SCORE_TOLERANCE ? "PROMOTED" : "NOT_PROMOTED";
}

export function validateThreeWayBenchmarkScoreboardViewModel(input: unknown): ScoreValidation {
  try {
    if (input === undefined || input === null) return reject("REJECTED_MISSING_DATA", "view model missing");
    if (!isRecord(input)) return reject("REJECTED_MALFORMED_DATA", "view model is not an object");
    if (containsFabricatedLabel(input)) return reject("REJECTED_FABRICATED_SUBSTRATE", "fabricated substrate label present");
    if (input.contract !== M444_CONTRACT || input.section !== M444_SECTION) return reject("REJECTED_UNKNOWN_CONTRACT", "contract mismatch");
    if (input.substrate !== "CPU_LIVE") return reject("REJECTED_NON_CPU_LIVE_SUBSTRATE", "substrate is not CPU_LIVE");
    if (input.linearSource !== "M393_L1_TRAIN_SPLIT_LINEAR" || input.nonlinearSource !== "M393_N1_INTERIOR_NONLINEAR_BLACK_ENERGY") {
      return reject("REJECTED_SOURCE_ALTERED", "recorded sources altered");
    }

    const b = input.boundaries;
    if (!isRecord(b)) return reject("REJECTED_BOUNDARY_DISHONEST", "boundaries missing");
    if (b.canOverrideCpuGate !== false) return reject("REJECTED_SIMULATION_OVERRIDE_FORBIDDEN", "canOverrideCpuGate must be false");
    if (b.claimedAchievedSavings !== false) return reject("REJECTED_ACHIEVED_SAVINGS_CLAIM", "achieved savings claimed");
    if (
      b.liveExecutionSubstrate !== "CPU_LIVE" ||
      b.gpuTpuStatus !== "NOT_AVAILABLE" ||
      b.virtualSiliconStatus !== "SIMULATION_ONLY" ||
      b.virtualSiliconEvidenceOnly !== true ||
      b.equivalentLinearModelStatus !== "SIMULATION_ONLY" ||
      b.noExternalCeilingAssumed !== true ||
      b.promotionRule !== "PROMOTE_ONLY_IF_BEATS_PURE_LINEAR_AND_GLOBAL_NONLINEAR" ||
      b.acquisitionGateStatus !== "LOCKED_0_OF_5" ||
      b.customerSavingsStatus !== "UNMEASURED_UNTIL_CUSTOMER_RUN" ||
      b.physicalBoardStatus !== "needs real board"
    ) {
      return reject("REJECTED_BOUNDARY_DISHONEST", "honesty boundaries missing or altered");
    }

    if (!Array.isArray(input.rows) || input.rows.length !== SCORE_ROW_IDS.length) return reject("REJECTED_ROW_SET_ALTERED", "row list invalid");
    const rows: ScoreRowView[] = [];
    for (let i = 0; i < SCORE_ROW_IDS.length; i += 1) {
      const ref = M444_REFERENCE_VIEW_MODEL.rows[i];
      const r: unknown = input.rows[i];
      if (!isRecord(r) || r.rowId !== ref.rowId || r.label !== ref.label) return reject("REJECTED_ROW_SET_ALTERED", "row id or label altered");
      if (r.heldOutCount !== ref.heldOutCount) return reject("REJECTED_RECORDED_FIGURE_ALTERED", ref.rowId + " held-out count altered");
      if (!finite(r.pureLinearRmse) || !finite(r.globalNonlinearRmse)) return reject("REJECTED_NON_FINITE_NUMBER", ref.rowId + " recorded RMSE not finite");
      if (!near(r.pureLinearRmse, ref.pureLinearRmse) || !near(r.globalNonlinearRmse, ref.globalNonlinearRmse)) {
        return reject("REJECTED_RECORDED_FIGURE_ALTERED", ref.rowId + " recorded RMSE differs from M393");
      }

      if (r.equivalentLinearStatus === "PENDING_OPEN_PR") {
        if (r.equivalentLinearRmse !== null && r.equivalentLinearRmse !== undefined) return reject("REJECTED_PENDING_WITH_FIGURES", ref.rowId + " pending row carries a figure");
        if (r.promotionBadge !== "PENDING") return reject("REJECTED_PENDING_WITH_PROMOTION", ref.rowId + " pending row carries a promotion decision");
        rows.push(pendingRow(ref.rowId, ref.heldOutCount, ref.pureLinearRmse, ref.globalNonlinearRmse));
      } else if (r.equivalentLinearStatus === "RECORDED") {
        if (r.equivalentLinearRmse === null || r.equivalentLinearRmse === undefined) return reject("REJECTED_RECORDED_WITHOUT_FIGURES", ref.rowId + " recorded row lacks a figure");
        if (!finite(r.equivalentLinearRmse) || r.equivalentLinearRmse < 0) return reject("REJECTED_NON_FINITE_NUMBER", ref.rowId + " equivalent-linear RMSE invalid");
        if (r.promotionBadge !== "PROMOTED" && r.promotionBadge !== "NOT_PROMOTED") return reject("REJECTED_BADGE_INVALID", ref.rowId + " badge invalid for recorded row");
        const earned = promotionFromFigures(r.equivalentLinearRmse, ref.pureLinearRmse, ref.globalNonlinearRmse);
        if (r.promotionBadge === "PROMOTED" && earned !== "PROMOTED") return reject("REJECTED_UNSUPPORTED_PROMOTION", ref.rowId + " claimed promotion not supported by figures");
        rows.push({
          rowId: ref.rowId,
          label: ref.label,
          heldOutCount: ref.heldOutCount,
          pureLinearRmse: ref.pureLinearRmse,
          globalNonlinearRmse: ref.globalNonlinearRmse,
          equivalentLinearStatus: "RECORDED",
          equivalentLinearRmse: r.equivalentLinearRmse,
          promotionBadge: r.promotionBadge,
        });
      } else {
        return reject("REJECTED_STATUS_INVALID", ref.rowId + " equivalent-linear status invalid");
      }
    }
    return {
      ok: true,
      viewModel: {
        contract: M444_CONTRACT,
        section: M444_SECTION,
        substrate: "CPU_LIVE",
        linearSource: "M393_L1_TRAIN_SPLIT_LINEAR",
        nonlinearSource: "M393_N1_INTERIOR_NONLINEAR_BLACK_ENERGY",
        rows,
        boundaries: M444_REFERENCE_VIEW_MODEL.boundaries,
      },
    };
  } catch {
    return reject("REJECTED_MALFORMED_DATA", "view model could not be read");
  }
}

export function fmt(value: number, digits = 4): string {
  return value.toFixed(digits);
}

export interface ThreeWayBenchmarkScoreboardPanelProps {
  readonly viewModel?: unknown;
  readonly loading?: boolean;
  readonly error?: boolean;
  readonly defaultDrawerExpanded?: boolean;
  readonly showHonestyFooter?: boolean;
}

function HonestyFooter() {
  return (
    <p data-m444-footer className="text-xs leading-relaxed text-slate-400 dark:text-slate-500">
      {SCORE_HONESTY_FOOTER}
    </p>
  );
}

function UnavailableCard(props: { readonly loading: boolean }) {
  return (
    <section
      data-m444-score-panel
      data-m444-state={props.loading ? "loading" : "unavailable"}
      className="space-y-6 rounded-3xl border border-slate-200 bg-white p-6 sm:p-8 dark:border-slate-800 dark:bg-slate-950"
    >
      <p className="text-[11px] font-medium uppercase tracking-wider text-slate-400 dark:text-slate-500">{SCORE_EYEBROW}</p>
      <div
        data-m444-banner={props.loading ? "loading" : "unavailable"}
        role="status"
        className="rounded-2xl border border-slate-200 bg-slate-50 px-6 py-5 text-sm leading-relaxed text-slate-600 dark:border-slate-800 dark:bg-slate-900/40 dark:text-slate-300"
      >
        <p className="font-medium text-slate-700 dark:text-slate-200">{props.loading ? LOADING_TITLE : UNAVAILABLE_TITLE}</p>
        <p className="mt-1">{props.loading ? LOADING_BODY : UNAVAILABLE_BODY}</p>
      </div>
      <HonestyFooter />
    </section>
  );
}

function badgeTone(badge: PromotionBadge): string {
  if (badge === "PROMOTED") return "border-emerald-300 bg-emerald-50 text-emerald-800 dark:border-emerald-700 dark:bg-emerald-950/40 dark:text-emerald-200";
  if (badge === "NOT_PROMOTED") return "border-amber-300 bg-amber-50 text-amber-800 dark:border-amber-700 dark:bg-amber-950/40 dark:text-amber-200";
  return "border-slate-200 bg-slate-50 text-slate-500 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-400";
}

function bestOf(row: ScoreRowView): string {
  const candidates: { name: string; value: number }[] = [
    { name: "Pure linear", value: row.pureLinearRmse },
    { name: "Global nonlinear", value: row.globalNonlinearRmse },
  ];
  if (row.equivalentLinearRmse !== null) candidates.push({ name: "Equivalent-linear", value: row.equivalentLinearRmse });
  const best = candidates.reduce((acc, c) => (c.value < acc.value - SCORE_TOLERANCE ? c : acc), candidates[0]);
  const ties = candidates.filter((c) => Math.abs(c.value - best.value) <= SCORE_TOLERANCE);
  return ties.length > 1 ? "Tie" : best.name;
}

export function ThreeWayBenchmarkScoreboardPanel(props: ThreeWayBenchmarkScoreboardPanelProps) {
  const { viewModel, loading, error, defaultDrawerExpanded, showHonestyFooter } = props;
  const titleId = useId();
  const drawerId = useId();
  const [drawerExpanded, setDrawerExpanded] = useState<boolean>(defaultDrawerExpanded === true);

  if (loading === true) return <UnavailableCard loading={true} />;
  if (error === true) return <UnavailableCard loading={false} />;
  const candidate = viewModel === undefined ? M444_REFERENCE_VIEW_MODEL : viewModel;
  const validation = validateThreeWayBenchmarkScoreboardViewModel(candidate);
  if (!validation.ok) return <UnavailableCard loading={false} />;

  const vm = validation.viewModel;
  const showFooter = showHonestyFooter !== false;
  const promoted = vm.rows.filter((r) => r.promotionBadge === "PROMOTED").length;
  const notPromoted = vm.rows.filter((r) => r.promotionBadge === "NOT_PROMOTED").length;
  const pending = vm.rows.filter((r) => r.promotionBadge === "PENDING").length;

  return (
    <section
      data-m444-score-panel
      data-m444-state="ready"
      data-evidence-only="true"
      aria-labelledby={titleId}
      className="space-y-8 rounded-3xl border border-slate-200 bg-white p-6 sm:p-10 dark:border-slate-800 dark:bg-slate-950"
    >
      <header className="flex flex-wrap items-start justify-between gap-4">
        <div className="max-w-2xl space-y-2">
          <p className="text-[11px] font-medium uppercase tracking-wider text-slate-400 dark:text-slate-500">{SCORE_EYEBROW}</p>
          <h2 id={titleId} className="text-2xl font-medium tracking-tight text-slate-900 dark:text-slate-50">
            {SCORE_HEADLINE}
          </h2>
          <p className="text-sm leading-relaxed text-slate-500 dark:text-slate-400">{SCORE_SUBLINE}</p>
        </div>
        <span data-m444-badge className="inline-flex items-center rounded-full border border-slate-300 bg-white px-3 py-1 text-[11px] font-medium tracking-wide text-slate-700 dark:border-slate-600 dark:bg-slate-950 dark:text-slate-200">
          {SCORE_BADGE}
        </span>
      </header>

      <div className="grid gap-4 sm:grid-cols-3">
        <div className="rounded-2xl bg-slate-50 p-4 dark:bg-slate-900/40">
          <p className="text-xs text-slate-500 dark:text-slate-400">Rows promoted</p>
          <p data-m444-promoted className="mt-1 font-mono text-2xl text-slate-900 dark:text-slate-50">{String(promoted)}</p>
        </div>
        <div className="rounded-2xl bg-slate-50 p-4 dark:bg-slate-900/40">
          <p className="text-xs text-slate-500 dark:text-slate-400">Rows not promoted</p>
          <p data-m444-not-promoted className="mt-1 font-mono text-2xl text-slate-900 dark:text-slate-50">{String(notPromoted)}</p>
        </div>
        <div className="rounded-2xl bg-slate-50 p-4 dark:bg-slate-900/40">
          <p className="text-xs text-slate-500 dark:text-slate-400">Rows awaiting equivalent-linear result</p>
          <p data-m444-pending className="mt-1 font-mono text-2xl text-slate-900 dark:text-slate-50">{String(pending)}</p>
        </div>
      </div>

      <div data-m444-scoreboard className="overflow-x-auto rounded-2xl border border-slate-200 dark:border-slate-800">
        <table className="w-full text-sm">
          <thead>
            <tr className="border-b border-slate-200 text-left text-xs text-slate-500 dark:border-slate-800 dark:text-slate-400">
              <th className="px-5 py-3 font-medium">Held-out set</th>
              <th className="px-5 py-3 text-right font-medium">Equivalent-linear</th>
              <th className="px-5 py-3 text-right font-medium">Pure linear</th>
              <th className="px-5 py-3 text-right font-medium">Global nonlinear</th>
              <th className="px-5 py-3 font-medium">Lowest error</th>
              <th className="px-5 py-3 font-medium">Promotion</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100 dark:divide-slate-800/80">
            {vm.rows.map((r) => {
              const isPending = r.equivalentLinearStatus === "PENDING_OPEN_PR" || r.equivalentLinearRmse === null;
              return (
                <tr key={r.rowId} data-m444-row={r.rowId} data-m444-el-status={r.equivalentLinearStatus}>
                  <td className="px-5 py-3 text-slate-800 dark:text-slate-100">
                    {r.label}
                    <span className="block text-[11px] text-slate-500 dark:text-slate-400">{String(r.heldOutCount)} held-out probes · RMSE</span>
                  </td>
                  <td data-m444-el={r.rowId} className={"px-5 py-3 text-right font-mono " + (isPending ? "text-slate-400 dark:text-slate-500" : "text-slate-700 dark:text-slate-200")}>
                    {isPending || r.equivalentLinearRmse === null ? PENDING_LABEL : fmt(r.equivalentLinearRmse)}
                  </td>
                  <td data-m444-linear={r.rowId} className="px-5 py-3 text-right font-mono text-slate-700 dark:text-slate-200">{fmt(r.pureLinearRmse)}</td>
                  <td data-m444-nonlinear={r.rowId} className="px-5 py-3 text-right font-mono text-slate-700 dark:text-slate-200">{fmt(r.globalNonlinearRmse)}</td>
                  <td data-m444-best={r.rowId} className="px-5 py-3 text-xs text-slate-700 dark:text-slate-200">{bestOf(r)}</td>
                  <td className="px-5 py-3">
                    <span data-m444-promotion={r.promotionBadge} className={"inline-flex items-center rounded-full border px-2.5 py-0.5 text-[11px] font-medium " + badgeTone(r.promotionBadge)}>
                      {BADGE_LABELS[r.promotionBadge]}
                    </span>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>

      <div className="rounded-2xl border border-slate-200 dark:border-slate-800">
        <button
          type="button"
          aria-expanded={drawerExpanded}
          aria-controls={drawerId}
          onClick={() => setDrawerExpanded((v) => !v)}
          className="flex w-full items-center justify-between px-5 py-4 text-left text-sm font-medium text-slate-700 dark:text-slate-200"
        >
          <span>{DRAWER_LABEL}</span>
          <span className="text-xs text-slate-400">{drawerExpanded ? "Hide" : "Show"}</span>
        </button>
        {drawerExpanded ? (
          <div id={drawerId} data-m444-drawer className="border-t border-slate-200 px-5 py-4 dark:border-slate-800">
            <dl className="divide-y divide-slate-100 text-xs dark:divide-slate-800/80">
              {[
                ["Pure linear", "M393 train-split linear comparator (L1), recorded on origin/main"],
                ["Global nonlinear", "M393 interior nonlinear + Black Energy (N1), recorded on origin/main"],
                ["Equivalent-linear", "SIMULATION_ONLY · shown only from a confirmed held-out CPU_LIVE result"],
                ["Promotion rule", "PROMOTED only if equivalent-linear RMSE is strictly below both pure linear and global nonlinear"],
                ["Benchmark ceiling", "noExternalCeilingAssumed: true"],
                ["Live execution substrate", "CPU_LIVE sole live substrate"],
                ["Virtual Silicon", "SIMULATION_ONLY · canOverrideCpuGate: false"],
                ["Acquisition gate", "Acquisition gate LOCKED (0 of 5)"],
                ["Customer savings", vm.boundaries.customerSavingsStatus],
                ["Physical board", "Physical board: needs real board"],
              ].map(([label, value]) => (
                <div key={label} data-m444-drawer-row={label} className="flex flex-wrap items-baseline justify-between gap-3 py-2.5">
                  <dt className="text-slate-500 dark:text-slate-400">{label}</dt>
                  <dd className="break-all text-right font-mono text-slate-700 dark:text-slate-200">{value}</dd>
                </div>
              ))}
            </dl>
          </div>
        ) : null}
      </div>

      {showFooter ? <HonestyFooter /> : null}
    </section>
  );
}

export default ThreeWayBenchmarkScoreboardPanel;
