"use client";

/**
 * M423 - Gap Closure Leaderboard Panel.
 * PR 16 of 20 in the M408-M427 Virtual GPU Metrics Trajectory, Internal Gap Closure & Agent-Ready Asset Moat
 * sequential additive rollout (Pass 4: Calm /workbench Virtual GPU Studio & Convergence Gate).
 *
 * A calm, premium "use client" before/after scoreboard for the two internal gaps recorded on
 * origin/main against linear:
 *   - memory-hierarchy held-out interior RMSE (M393): 0.0728 nonlinear vs 0.0345 linear.
 *   - full 16-strategy live rank order (M397): nonlinear Kendall tau-b 0.4500 (33 inversions) vs
 *     linear 0.5667 (26 inversions), verdict LINEAR_RANKS_LIVE_BETTER.
 * The "after" column is shown only when a later result is supplied and validated; otherwise it reads
 * "Pending" with no figure. Verdicts are recomputed from the figures, so a claimed closure that the
 * figures do not support is rejected.
 *
 * Browser safety: imports only React. scripts/check-m423-gap-closure-leaderboard-panel.ts verifies
 * the recorded before figures against the live M393 and M397 modules on origin/main.
 *
 * Fail-closed: invalid, tampered, dishonest, override, or inconsistent data renders only a calm
 * unavailable card with no figures, plus the honesty footer.
 */

import { useId, useState } from "react";

export const M423_MILESTONE = "M423" as const;
export const M423_CONTRACT = "aethel.virtual-gpu-trajectory.m423-gap-closure-leaderboard-panel/1" as const;
export const M423_PR_POSITION = "PR 16 of 20 (M408-M427 Virtual GPU Metrics Trajectory, Internal Gap Closure & Agent-Ready Asset Moat)" as const;
export const M423_SECTION = "gapClosureLeaderboard" as const;

export const GAP_HONESTY_FOOTER =
  "CPU_LIVE sole live substrate · Virtual Silicon SIMULATION_ONLY · canOverrideCpuGate: false · Acquisition gate LOCKED (0 of 5) · Customer savings UNMEASURED_UNTIL_CUSTOMER_RUN · Physical board: needs real board" as const;

export const GAP_EYEBROW = "Compute / Silicon · Virtual GPU Trajectory" as const;
export const GAP_HEADLINE = "Two open gaps against linear, scored before and after." as const;
export const GAP_SUBLINE =
  "The recorded memory-hierarchy interior error and the full live strategy rank order, each compared with linear. A later result appears only once it is confirmed; until then the after column stays pending." as const;
export const SCOREBOARD_BADGE = "Recorded on origin/main · CPU_LIVE evidence" as const;
export const PENDING_LABEL = "Pending" as const;
export const DRAWER_LABEL = "Inspect recorded sources and scoring rule" as const;
export const UNAVAILABLE_TITLE = "Gap closure scoreboard unavailable" as const;
export const UNAVAILABLE_BODY =
  "The gap closure record could not be confirmed, so no before or after figures are shown. Refresh the studio view, or return once a confirmed record is available." as const;
export const LOADING_TITLE = "Loading gap closure scoreboard" as const;
export const LOADING_BODY = "The gap closure record is being retrieved. Figures appear only after it is confirmed." as const;

export const GAP_TOLERANCE = 1e-9 as const;

export const GAP_IDS = ["MEMORY_HIERARCHY_INTERIOR_RMSE", "FULL_LIVE_STRATEGY_RANK_ORDER"] as const;
export type GapId = (typeof GAP_IDS)[number];

export const AFTER_STATUSES = ["PENDING_OPEN_PR", "LANDED_ON_MAIN"] as const;
export type AfterStatus = (typeof AFTER_STATUSES)[number];

export const RMSE_VERDICTS = ["NONLINEAR_LOWER_RMSE", "LINEAR_LOWER_RMSE", "TIE_ON_RMSE"] as const;
export type RmseVerdict = (typeof RMSE_VERDICTS)[number];
export const RANK_VERDICTS = ["NONLINEAR_RANKS_LIVE_BETTER", "LINEAR_RANKS_LIVE_BETTER", "TIE_ON_KENDALL"] as const;
export type RankVerdict = (typeof RANK_VERDICTS)[number];

export const VERDICT_LABELS: Readonly<Record<string, string>> = Object.freeze({
  NONLINEAR_LOWER_RMSE: "Nonlinear lower error",
  LINEAR_LOWER_RMSE: "Linear lower error",
  TIE_ON_RMSE: "Tie on error",
  NONLINEAR_RANKS_LIVE_BETTER: "Nonlinear ranks live better",
  LINEAR_RANKS_LIVE_BETTER: "Linear ranks live better",
  TIE_ON_KENDALL: "Tie on Kendall tau-b",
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

export interface MemoryGapView {
  readonly gapId: "MEMORY_HIERARCHY_INTERIOR_RMSE";
  readonly title: string;
  readonly beforeSource: "M393";
  readonly beforeNonlinearRmse: number;
  readonly beforeLinearRmse: number;
  readonly beforeVerdict: RmseVerdict;
  readonly afterMilestone: "M408";
  readonly afterStatus: AfterStatus;
  readonly afterNonlinearRmse: number | null;
  readonly afterLinearRmse: number | null;
  readonly afterVerdict: RmseVerdict | null;
}

export interface RankGapView {
  readonly gapId: "FULL_LIVE_STRATEGY_RANK_ORDER";
  readonly title: string;
  readonly beforeSource: "M397";
  readonly strategyCount: 16;
  readonly beforeNonlinearKendall: number;
  readonly beforeLinearKendall: number;
  readonly beforeNonlinearInversions: number;
  readonly beforeLinearInversions: number;
  readonly beforeVerdict: RankVerdict;
  readonly afterMilestone: "M410";
  readonly afterStatus: AfterStatus;
  readonly afterNonlinearKendall: number | null;
  readonly afterLinearKendall: number | null;
  readonly afterNonlinearInversions: number | null;
  readonly afterLinearInversions: number | null;
  readonly afterVerdict: RankVerdict | null;
}

export interface GapBoundariesView {
  readonly liveExecutionSubstrate: "CPU_LIVE";
  readonly gpuTpuStatus: "NOT_AVAILABLE";
  readonly virtualSiliconStatus: "SIMULATION_ONLY";
  readonly virtualSiliconEvidenceOnly: true;
  readonly canOverrideCpuGate: false;
  readonly noExternalCeilingAssumed: true;
  readonly acquisitionGateStatus: "LOCKED_0_OF_5";
  readonly customerSavingsStatus: "UNMEASURED_UNTIL_CUSTOMER_RUN";
  readonly claimedAchievedSavings: false;
  readonly physicalBoardStatus: "needs real board";
}

export interface GapClosureLeaderboardViewModel {
  readonly contract: typeof M423_CONTRACT;
  readonly section: typeof M423_SECTION;
  readonly substrate: "CPU_LIVE";
  readonly memoryGap: MemoryGapView;
  readonly rankGap: RankGapView;
  readonly boundaries: GapBoundariesView;
}

export type GapRejectionCode =
  | "REJECTED_MISSING_DATA"
  | "REJECTED_MALFORMED_DATA"
  | "REJECTED_UNKNOWN_CONTRACT"
  | "REJECTED_FABRICATED_SUBSTRATE"
  | "REJECTED_NON_CPU_LIVE_SUBSTRATE"
  | "REJECTED_SIMULATION_OVERRIDE_FORBIDDEN"
  | "REJECTED_BOUNDARY_DISHONEST"
  | "REJECTED_ACHIEVED_SAVINGS_CLAIM"
  | "REJECTED_BEFORE_ALTERED"
  | "REJECTED_NON_FINITE_NUMBER"
  | "REJECTED_VERDICT_INCONSISTENT"
  | "REJECTED_PENDING_WITH_FIGURES"
  | "REJECTED_LANDED_WITHOUT_FIGURES"
  | "REJECTED_AFTER_STATUS_INVALID";

export type GapValidation =
  | { readonly ok: true; readonly viewModel: GapClosureLeaderboardViewModel }
  | { readonly ok: false; readonly code: GapRejectionCode; readonly detail: string };

export const M423_REFERENCE_VIEW_MODEL: GapClosureLeaderboardViewModel = Object.freeze({
  contract: M423_CONTRACT,
  section: M423_SECTION,
  substrate: "CPU_LIVE",
  memoryGap: Object.freeze({
    gapId: "MEMORY_HIERARCHY_INTERIOR_RMSE",
    title: "memory-hierarchy held-out interior RMSE",
    beforeSource: "M393",
    beforeNonlinearRmse: 0.072759808532,
    beforeLinearRmse: 0.034480763814,
    beforeVerdict: "LINEAR_LOWER_RMSE",
    afterMilestone: "M408",
    afterStatus: "PENDING_OPEN_PR",
    afterNonlinearRmse: null,
    afterLinearRmse: null,
    afterVerdict: null,
  }),
  rankGap: Object.freeze({
    gapId: "FULL_LIVE_STRATEGY_RANK_ORDER",
    title: "Full 16-strategy live rank order",
    beforeSource: "M397",
    strategyCount: 16,
    beforeNonlinearKendall: 0.45,
    beforeLinearKendall: 0.566666666667,
    beforeNonlinearInversions: 33,
    beforeLinearInversions: 26,
    beforeVerdict: "LINEAR_RANKS_LIVE_BETTER",
    afterMilestone: "M410",
    afterStatus: "PENDING_OPEN_PR",
    afterNonlinearKendall: null,
    afterLinearKendall: null,
    afterNonlinearInversions: null,
    afterLinearInversions: null,
    afterVerdict: null,
  }),
  boundaries: Object.freeze({
    liveExecutionSubstrate: "CPU_LIVE",
    gpuTpuStatus: "NOT_AVAILABLE",
    virtualSiliconStatus: "SIMULATION_ONLY",
    virtualSiliconEvidenceOnly: true,
    canOverrideCpuGate: false,
    noExternalCeilingAssumed: true,
    acquisitionGateStatus: "LOCKED_0_OF_5",
    customerSavingsStatus: "UNMEASURED_UNTIL_CUSTOMER_RUN",
    claimedAchievedSavings: false,
    physicalBoardStatus: "needs real board",
  }),
});

function isRecord(value: unknown): value is Record<string, unknown> {
  return value !== null && typeof value === "object" && !Array.isArray(value);
}

function reject(code: GapRejectionCode, detail: string): GapValidation {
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
  return Math.abs(a - b) <= GAP_TOLERANCE;
}

/** Lower RMSE is better. */
export function rmseVerdict(nonlinear: number, linear: number): RmseVerdict {
  if (nonlinear < linear - GAP_TOLERANCE) return "NONLINEAR_LOWER_RMSE";
  if (linear < nonlinear - GAP_TOLERANCE) return "LINEAR_LOWER_RMSE";
  return "TIE_ON_RMSE";
}

/** Higher Kendall tau-b against live is better. */
export function rankVerdict(nonlinear: number, linear: number): RankVerdict {
  if (nonlinear > linear + GAP_TOLERANCE) return "NONLINEAR_RANKS_LIVE_BETTER";
  if (linear > nonlinear + GAP_TOLERANCE) return "LINEAR_RANKS_LIVE_BETTER";
  return "TIE_ON_KENDALL";
}

function kendallOk(value: unknown): value is number {
  return finite(value) && value >= -1 && value <= 1;
}

function inversionsOk(value: unknown): value is number {
  return typeof value === "number" && Number.isInteger(value) && value >= 0 && value <= 120;
}

export function validateGapClosureLeaderboardViewModel(input: unknown): GapValidation {
  try {
    if (input === undefined || input === null) return reject("REJECTED_MISSING_DATA", "view model missing");
    if (!isRecord(input)) return reject("REJECTED_MALFORMED_DATA", "view model is not an object");
    if (containsFabricatedLabel(input)) return reject("REJECTED_FABRICATED_SUBSTRATE", "fabricated substrate label present");
    if (input.contract !== M423_CONTRACT || input.section !== M423_SECTION) return reject("REJECTED_UNKNOWN_CONTRACT", "contract mismatch");
    if (input.substrate !== "CPU_LIVE") return reject("REJECTED_NON_CPU_LIVE_SUBSTRATE", "substrate is not CPU_LIVE");

    const b = input.boundaries;
    if (!isRecord(b)) return reject("REJECTED_BOUNDARY_DISHONEST", "boundaries missing");
    if (b.canOverrideCpuGate !== false) return reject("REJECTED_SIMULATION_OVERRIDE_FORBIDDEN", "canOverrideCpuGate must be false");
    if (b.claimedAchievedSavings !== false) return reject("REJECTED_ACHIEVED_SAVINGS_CLAIM", "achieved savings claimed");
    if (
      b.liveExecutionSubstrate !== "CPU_LIVE" ||
      b.gpuTpuStatus !== "NOT_AVAILABLE" ||
      b.virtualSiliconStatus !== "SIMULATION_ONLY" ||
      b.virtualSiliconEvidenceOnly !== true ||
      b.noExternalCeilingAssumed !== true ||
      b.acquisitionGateStatus !== "LOCKED_0_OF_5" ||
      b.customerSavingsStatus !== "UNMEASURED_UNTIL_CUSTOMER_RUN" ||
      b.physicalBoardStatus !== "needs real board"
    ) {
      return reject("REJECTED_BOUNDARY_DISHONEST", "honesty boundaries missing or altered");
    }

    const refM = M423_REFERENCE_VIEW_MODEL.memoryGap;
    const m = input.memoryGap;
    if (!isRecord(m) || m.gapId !== refM.gapId || m.beforeSource !== "M393" || m.afterMilestone !== "M408" || m.title !== refM.title) {
      return reject("REJECTED_MALFORMED_DATA", "memory gap malformed");
    }
    if (!finite(m.beforeNonlinearRmse) || !finite(m.beforeLinearRmse)) return reject("REJECTED_NON_FINITE_NUMBER", "memory before not finite");
    if (!near(m.beforeNonlinearRmse, refM.beforeNonlinearRmse) || !near(m.beforeLinearRmse, refM.beforeLinearRmse)) {
      return reject("REJECTED_BEFORE_ALTERED", "memory before differs from recorded M393");
    }
    if (m.beforeVerdict !== rmseVerdict(refM.beforeNonlinearRmse, refM.beforeLinearRmse)) return reject("REJECTED_VERDICT_INCONSISTENT", "memory before verdict inconsistent");

    let memoryAfter: Pick<MemoryGapView, "afterStatus" | "afterNonlinearRmse" | "afterLinearRmse" | "afterVerdict">;
    if (m.afterStatus === "PENDING_OPEN_PR") {
      if (m.afterNonlinearRmse !== null || m.afterLinearRmse !== null || m.afterVerdict !== null) {
        return reject("REJECTED_PENDING_WITH_FIGURES", "pending memory result must carry no figures");
      }
      memoryAfter = { afterStatus: "PENDING_OPEN_PR", afterNonlinearRmse: null, afterLinearRmse: null, afterVerdict: null };
    } else if (m.afterStatus === "LANDED_ON_MAIN") {
      if (m.afterNonlinearRmse === null || m.afterLinearRmse === null || m.afterVerdict === null) {
        return reject("REJECTED_LANDED_WITHOUT_FIGURES", "landed memory result must carry figures");
      }
      if (!finite(m.afterNonlinearRmse) || !finite(m.afterLinearRmse)) return reject("REJECTED_NON_FINITE_NUMBER", "memory after not finite");
      if (m.afterNonlinearRmse < 0 || m.afterLinearRmse < 0) return reject("REJECTED_NON_FINITE_NUMBER", "memory after negative");
      const v = rmseVerdict(m.afterNonlinearRmse, m.afterLinearRmse);
      if (m.afterVerdict !== v) return reject("REJECTED_VERDICT_INCONSISTENT", "memory after verdict inconsistent with figures");
      memoryAfter = { afterStatus: "LANDED_ON_MAIN", afterNonlinearRmse: m.afterNonlinearRmse, afterLinearRmse: m.afterLinearRmse, afterVerdict: v };
    } else {
      return reject("REJECTED_AFTER_STATUS_INVALID", "memory after status invalid");
    }

    const refR = M423_REFERENCE_VIEW_MODEL.rankGap;
    const r = input.rankGap;
    if (!isRecord(r) || r.gapId !== refR.gapId || r.beforeSource !== "M397" || r.afterMilestone !== "M410" || r.title !== refR.title || r.strategyCount !== 16) {
      return reject("REJECTED_MALFORMED_DATA", "rank gap malformed");
    }
    if (!kendallOk(r.beforeNonlinearKendall) || !kendallOk(r.beforeLinearKendall)) return reject("REJECTED_NON_FINITE_NUMBER", "rank before Kendall invalid");
    if (
      !near(r.beforeNonlinearKendall, refR.beforeNonlinearKendall) ||
      !near(r.beforeLinearKendall, refR.beforeLinearKendall) ||
      r.beforeNonlinearInversions !== refR.beforeNonlinearInversions ||
      r.beforeLinearInversions !== refR.beforeLinearInversions
    ) {
      return reject("REJECTED_BEFORE_ALTERED", "rank before differs from recorded M397");
    }
    if (r.beforeVerdict !== rankVerdict(refR.beforeNonlinearKendall, refR.beforeLinearKendall)) return reject("REJECTED_VERDICT_INCONSISTENT", "rank before verdict inconsistent");

    let rankAfter: Pick<RankGapView, "afterStatus" | "afterNonlinearKendall" | "afterLinearKendall" | "afterNonlinearInversions" | "afterLinearInversions" | "afterVerdict">;
    if (r.afterStatus === "PENDING_OPEN_PR") {
      if (r.afterNonlinearKendall !== null || r.afterLinearKendall !== null || r.afterNonlinearInversions !== null || r.afterLinearInversions !== null || r.afterVerdict !== null) {
        return reject("REJECTED_PENDING_WITH_FIGURES", "pending rank result must carry no figures");
      }
      rankAfter = { afterStatus: "PENDING_OPEN_PR", afterNonlinearKendall: null, afterLinearKendall: null, afterNonlinearInversions: null, afterLinearInversions: null, afterVerdict: null };
    } else if (r.afterStatus === "LANDED_ON_MAIN") {
      if (r.afterNonlinearKendall === null || r.afterLinearKendall === null || r.afterNonlinearInversions === null || r.afterLinearInversions === null || r.afterVerdict === null) {
        return reject("REJECTED_LANDED_WITHOUT_FIGURES", "landed rank result must carry figures");
      }
      if (!kendallOk(r.afterNonlinearKendall) || !kendallOk(r.afterLinearKendall)) return reject("REJECTED_NON_FINITE_NUMBER", "rank after Kendall invalid");
      if (!inversionsOk(r.afterNonlinearInversions) || !inversionsOk(r.afterLinearInversions)) return reject("REJECTED_NON_FINITE_NUMBER", "rank after inversions invalid");
      const v = rankVerdict(r.afterNonlinearKendall, r.afterLinearKendall);
      if (r.afterVerdict !== v) return reject("REJECTED_VERDICT_INCONSISTENT", "rank after verdict inconsistent with figures");
      rankAfter = {
        afterStatus: "LANDED_ON_MAIN",
        afterNonlinearKendall: r.afterNonlinearKendall,
        afterLinearKendall: r.afterLinearKendall,
        afterNonlinearInversions: r.afterNonlinearInversions,
        afterLinearInversions: r.afterLinearInversions,
        afterVerdict: v,
      };
    } else {
      return reject("REJECTED_AFTER_STATUS_INVALID", "rank after status invalid");
    }

    return {
      ok: true,
      viewModel: {
        contract: M423_CONTRACT,
        section: M423_SECTION,
        substrate: "CPU_LIVE",
        memoryGap: { ...refM, ...memoryAfter },
        rankGap: { ...refR, ...rankAfter },
        boundaries: M423_REFERENCE_VIEW_MODEL.boundaries,
      },
    };
  } catch {
    return reject("REJECTED_MALFORMED_DATA", "view model could not be read");
  }
}

export interface GapClosureLeaderboardPanelProps {
  readonly viewModel?: unknown;
  readonly loading?: boolean;
  readonly error?: boolean;
  readonly defaultDrawerExpanded?: boolean;
  readonly showHonestyFooter?: boolean;
}

function fmt4(value: number): string {
  return value.toFixed(4);
}

function HonestyFooter() {
  return (
    <p data-m423-honesty-footer className="text-[11px] leading-relaxed text-slate-400 dark:text-slate-500">
      {GAP_HONESTY_FOOTER}
    </p>
  );
}

function UnavailableCard(props: { readonly loading: boolean }) {
  return (
    <section
      data-m423-gap-panel
      data-m423-state={props.loading ? "loading" : "unavailable"}
      data-evidence-only="true"
      aria-label="Gap closure leaderboard"
      className="space-y-6 rounded-3xl border border-slate-200 bg-white p-6 sm:p-8 dark:border-slate-800 dark:bg-slate-950"
    >
      <p className="text-[11px] font-medium uppercase tracking-wider text-slate-400 dark:text-slate-500">{GAP_EYEBROW}</p>
      <div
        data-m423-banner={props.loading ? "loading" : "unavailable"}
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

function verdictTone(verdict: string): string {
  return verdict === "LINEAR_LOWER_RMSE" || verdict === "LINEAR_RANKS_LIVE_BETTER"
    ? "text-amber-700 dark:text-amber-300"
    : "text-slate-800 dark:text-slate-100";
}

function Cell(props: { readonly children: string; readonly muted?: boolean; readonly attr?: string; readonly value?: string }) {
  return (
    <td data-m423-cell={props.attr} data-m423-value={props.value} className={"px-5 py-3 text-right font-mono " + (props.muted ? "text-slate-400 dark:text-slate-500" : "text-slate-700 dark:text-slate-200")}>
      {props.children}
    </td>
  );
}

export function GapClosureLeaderboardPanel(props: GapClosureLeaderboardPanelProps) {
  const { viewModel, loading, error, defaultDrawerExpanded, showHonestyFooter } = props;
  const titleId = useId();
  const drawerId = useId();
  const [drawerExpanded, setDrawerExpanded] = useState<boolean>(defaultDrawerExpanded === true);

  if (loading === true) return <UnavailableCard loading={true} />;
  if (error === true) return <UnavailableCard loading={false} />;
  const candidate = viewModel === undefined ? M423_REFERENCE_VIEW_MODEL : viewModel;
  const validation = validateGapClosureLeaderboardViewModel(candidate);
  if (!validation.ok) return <UnavailableCard loading={false} />;

  const vm = validation.viewModel;
  const mg = vm.memoryGap;
  const rg = vm.rankGap;
  const pendingCount = (mg.afterStatus === "PENDING_OPEN_PR" ? 1 : 0) + (rg.afterStatus === "PENDING_OPEN_PR" ? 1 : 0);
  const showFooter = showHonestyFooter !== false;
  const memAfterPending = mg.afterStatus === "PENDING_OPEN_PR";
  const rankAfterPending = rg.afterStatus === "PENDING_OPEN_PR";

  return (
    <section
      data-m423-gap-panel
      data-m423-state="ready"
      data-evidence-only="true"
      aria-labelledby={titleId}
      className="space-y-8 rounded-3xl border border-slate-200 bg-white p-6 sm:p-10 dark:border-slate-800 dark:bg-slate-950"
    >
      <header className="flex flex-wrap items-start justify-between gap-4">
        <div className="max-w-2xl space-y-2">
          <p className="text-[11px] font-medium uppercase tracking-wider text-slate-400 dark:text-slate-500">{GAP_EYEBROW}</p>
          <h2 id={titleId} className="text-2xl font-medium tracking-tight text-slate-900 dark:text-slate-50">
            {GAP_HEADLINE}
          </h2>
          <p className="text-sm leading-relaxed text-slate-500 dark:text-slate-400">{GAP_SUBLINE}</p>
        </div>
        <span data-m423-badge className="inline-flex items-center rounded-full border border-slate-300 bg-white px-3 py-1 text-[11px] font-medium tracking-wide text-slate-700 dark:border-slate-600 dark:bg-slate-950 dark:text-slate-200">
          {SCOREBOARD_BADGE}
        </span>
      </header>

      <div className="grid gap-4 sm:grid-cols-3">
        <div className="rounded-2xl bg-slate-50 p-4 dark:bg-slate-900/40">
          <p className="text-xs text-slate-500 dark:text-slate-400">Gaps tracked</p>
          <p data-m423-gap-count className="mt-1 font-mono text-2xl text-slate-900 dark:text-slate-50">2</p>
        </div>
        <div className="rounded-2xl bg-slate-50 p-4 dark:bg-slate-900/40">
          <p className="text-xs text-slate-500 dark:text-slate-400">Recorded before results led by linear</p>
          <p data-m423-linear-led className="mt-1 font-mono text-2xl text-slate-900 dark:text-slate-50">
            {String((mg.beforeVerdict === "LINEAR_LOWER_RMSE" ? 1 : 0) + (rg.beforeVerdict === "LINEAR_RANKS_LIVE_BETTER" ? 1 : 0))}
          </p>
        </div>
        <div className="rounded-2xl bg-slate-50 p-4 dark:bg-slate-900/40">
          <p className="text-xs text-slate-500 dark:text-slate-400">After results pending</p>
          <p data-m423-pending-count className="mt-1 font-mono text-2xl text-slate-900 dark:text-slate-50">{String(pendingCount)}</p>
        </div>
      </div>

      <div data-m423-scoreboard className="overflow-x-auto rounded-2xl border border-slate-200 dark:border-slate-800">
        <table className="w-full text-sm">
          <thead>
            <tr className="border-b border-slate-200 text-left text-xs text-slate-500 dark:border-slate-800 dark:text-slate-400">
              <th className="px-5 py-3 font-medium">Gap</th>
              <th className="px-5 py-3 text-right font-medium">Before · nonlinear</th>
              <th className="px-5 py-3 text-right font-medium">Before · linear</th>
              <th className="px-5 py-3 font-medium">Before verdict</th>
              <th className="px-5 py-3 text-right font-medium">After · nonlinear</th>
              <th className="px-5 py-3 text-right font-medium">After · linear</th>
              <th className="px-5 py-3 font-medium">After verdict</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100 dark:divide-slate-800/80">
            <tr data-m423-gap={mg.gapId} data-m423-after-status={mg.afterStatus}>
              <td className="px-5 py-3 text-slate-800 dark:text-slate-100">
                {mg.title}
                <span className="block text-[11px] text-slate-500 dark:text-slate-400">Before from {mg.beforeSource} · after from {mg.afterMilestone}</span>
              </td>
              <Cell attr="mem-before-nl">{fmt4(mg.beforeNonlinearRmse)}</Cell>
              <Cell attr="mem-before-lin">{fmt4(mg.beforeLinearRmse)}</Cell>
              <td data-m423-before-verdict={mg.beforeVerdict} className={"px-5 py-3 text-xs " + verdictTone(mg.beforeVerdict)}>{VERDICT_LABELS[mg.beforeVerdict]}</td>
              <Cell attr="mem-after-nl" muted={memAfterPending}>{memAfterPending || mg.afterNonlinearRmse === null ? PENDING_LABEL : fmt4(mg.afterNonlinearRmse)}</Cell>
              <Cell attr="mem-after-lin" muted={memAfterPending}>{memAfterPending || mg.afterLinearRmse === null ? PENDING_LABEL : fmt4(mg.afterLinearRmse)}</Cell>
              <td data-m423-after-verdict={mg.afterVerdict ?? "PENDING"} className={"px-5 py-3 text-xs " + (mg.afterVerdict === null ? "text-slate-400 dark:text-slate-500" : verdictTone(mg.afterVerdict))}>
                {mg.afterVerdict === null ? PENDING_LABEL : VERDICT_LABELS[mg.afterVerdict]}
              </td>
            </tr>
            <tr data-m423-gap={rg.gapId} data-m423-after-status={rg.afterStatus}>
              <td className="px-5 py-3 text-slate-800 dark:text-slate-100">
                {rg.title}
                <span className="block text-[11px] text-slate-500 dark:text-slate-400">Kendall tau-b vs live · before from {rg.beforeSource} · after from {rg.afterMilestone}</span>
              </td>
              <Cell attr="rank-before-nl">{fmt4(rg.beforeNonlinearKendall)}</Cell>
              <Cell attr="rank-before-lin">{fmt4(rg.beforeLinearKendall)}</Cell>
              <td data-m423-before-verdict={rg.beforeVerdict} className={"px-5 py-3 text-xs " + verdictTone(rg.beforeVerdict)}>{VERDICT_LABELS[rg.beforeVerdict]}</td>
              <Cell attr="rank-after-nl" muted={rankAfterPending}>{rankAfterPending || rg.afterNonlinearKendall === null ? PENDING_LABEL : fmt4(rg.afterNonlinearKendall)}</Cell>
              <Cell attr="rank-after-lin" muted={rankAfterPending}>{rankAfterPending || rg.afterLinearKendall === null ? PENDING_LABEL : fmt4(rg.afterLinearKendall)}</Cell>
              <td data-m423-after-verdict={rg.afterVerdict ?? "PENDING"} className={"px-5 py-3 text-xs " + (rg.afterVerdict === null ? "text-slate-400 dark:text-slate-500" : verdictTone(rg.afterVerdict))}>
                {rg.afterVerdict === null ? PENDING_LABEL : VERDICT_LABELS[rg.afterVerdict]}
              </td>
            </tr>
          </tbody>
        </table>
      </div>

      <div className="grid gap-4 sm:grid-cols-2">
        <div data-m423-inversions="before" className="rounded-2xl border border-slate-200 p-5 dark:border-slate-800">
          <p className="text-sm font-medium text-slate-800 dark:text-slate-100">Rank inversions against live · before</p>
          <p className="mt-2 text-xs text-slate-500 dark:text-slate-400">
            Nonlinear <span className="font-mono text-slate-700 dark:text-slate-200">{String(rg.beforeNonlinearInversions)}</span> · Linear{" "}
            <span className="font-mono text-slate-700 dark:text-slate-200">{String(rg.beforeLinearInversions)}</span> · preserved as learning evidence
          </p>
        </div>
        <div data-m423-inversions="after" className="rounded-2xl border border-slate-200 p-5 dark:border-slate-800">
          <p className="text-sm font-medium text-slate-800 dark:text-slate-100">Rank inversions against live · after</p>
          <p className="mt-2 text-xs text-slate-500 dark:text-slate-400">
            {rankAfterPending || rg.afterNonlinearInversions === null || rg.afterLinearInversions === null ? (
              PENDING_LABEL + " · " + rg.afterMilestone + " result not yet confirmed"
            ) : (
              <>
                Nonlinear <span className="font-mono text-slate-700 dark:text-slate-200">{String(rg.afterNonlinearInversions)}</span> · Linear{" "}
                <span className="font-mono text-slate-700 dark:text-slate-200">{String(rg.afterLinearInversions)}</span>
              </>
            )}
          </p>
        </div>
      </div>

      <div className="rounded-2xl border border-slate-200 dark:border-slate-800">
        <button
          type="button"
          aria-expanded={drawerExpanded ? "true" : "false"}
          aria-controls={drawerId}
          onClick={() => setDrawerExpanded(!drawerExpanded)}
          className="flex w-full items-center justify-between px-5 py-3 text-left text-sm text-slate-700 dark:text-slate-200"
        >
          <span>{DRAWER_LABEL}</span>
          <span className="text-xs text-slate-400">{drawerExpanded ? "Hide" : "Show"}</span>
        </button>
        {drawerExpanded ? (
          <div id={drawerId} data-m423-drawer className="border-t border-slate-200 px-5 py-4 dark:border-slate-800">
            <dl className="divide-y divide-slate-100 text-xs dark:divide-slate-800/80">
              {[
                ["memory-hierarchy before", "M393 interior-calibrated nonlinear + Black Energy vs train-split linear, 20 held-out interior probes"],
                ["Rank order before", "M397 predicted vs actual CPU_LIVE ranking across 16 strategies"],
                ["Scoring rule", "Lower RMSE is better; higher Kendall tau-b against live is better; verdicts recomputed from figures"],
                ["Benchmark ceiling", "noExternalCeilingAssumed: true"],
                ["Live execution substrate", "CPU_LIVE sole live substrate"],
                ["Virtual Silicon", "SIMULATION_ONLY · canOverrideCpuGate: false"],
                ["Acquisition gate", "Acquisition gate LOCKED (0 of 5)"],
                ["Customer savings", vm.boundaries.customerSavingsStatus],
                ["Physical board", "Physical board: needs real board"],
              ].map(([label, value]) => (
                <div key={label} data-m423-drawer-row={label} className="flex flex-wrap items-baseline justify-between gap-3 py-2.5">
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

export default GapClosureLeaderboardPanel;
