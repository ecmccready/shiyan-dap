"use client";

/**
 * M404 - Workspace A to Workbench B Rank Panel.
 * PR 17 of 20 in the M388-M407 Multiscale Nonlinear Foundry Dynamics & Virtual Material Engine
 * sequential additive rollout (Pass 4: Calm /workbench Studio UI & Full-Stack Convergence Gate).
 *
 * A calm, premium "use client" panel that places Workspace A pre-execution strategy rankings
 * (SIMULATION_ONLY predictions) beside Workbench B CPU_LIVE execution rankings, reports rank
 * agreement (Kendall tau-b and Spearman rho, recomputed in the browser from the displayed ranks),
 * and compares nonlinear and linear prediction error against the recorded M375 and M376 results.
 *
 * Browser safety: imports only React. The reference view model is an illustrative reference ranking
 * over the four M254 Blackwell-reference benchmark classes. It is not a customer run. The recorded
 * M375/M376 figures are the results already merged on origin/main and are shown plainly, including
 * that the nonlinear model has not yet beaten linear on uncalibrated interior RMSE.
 *
 * Fail-closed: invalid, dishonest, non-finite, override, fabricated-substrate, or inconsistent data
 * renders only a calm unavailable card with no figures, plus the honesty footer.
 */

import { useId, useState } from "react";

export const M404_MILESTONE = "M404" as const;
export const M404_CONTRACT = "aethel.nonlinear-foundry.m404-workspace-to-workbench-rank-panel/1" as const;
export const M404_PR_POSITION = "PR 17 of 20 (M388-M407 Multiscale Nonlinear Foundry Dynamics & Virtual Material Engine)" as const;
export const M404_SECTION = "workspaceToWorkbenchRank" as const;

export const RANK_HONESTY_FOOTER =
  "CPU_LIVE sole live substrate · Virtual Silicon SIMULATION_ONLY · canOverrideCpuGate: false · Acquisition gate LOCKED (0 of 5) · Customer savings UNMEASURED_UNTIL_CUSTOMER_RUN · Physical board: needs real board" as const;

export const RANK_EYEBROW = "Multiscale Virtual Chip · Nonlinear Foundry Dynamics" as const;
export const RANK_HEADLINE = "Compare what Workspace A predicted with what Workbench B measured." as const;
export const RANK_SUBLINE =
  "Pre-execution strategy rankings from Workspace A, CPU_LIVE execution rankings from Workbench B, and an honest nonlinear versus linear error comparison." as const;
export const REFERENCE_RANK_LABEL = "Illustrative reference ranking · not a customer run" as const;
export const WORKSPACE_BADGE = "Workspace A · SIMULATION_ONLY prediction" as const;
export const WORKBENCH_BADGE = "Workbench B · CPU_LIVE execution" as const;
export const AGREEMENT_DRAWER_LABEL = "Inspect rank agreement and recorded model comparison" as const;
export const UNAVAILABLE_TITLE = "Ranking comparison unavailable" as const;
export const UNAVAILABLE_BODY =
  "The Workspace A and Workbench B ranking record could not be confirmed, so no ranks, agreement, or error figures are shown. Refresh the studio view, or return once a confirmed record is available." as const;
export const LOADING_TITLE = "Loading ranking comparison" as const;
export const LOADING_BODY = "The ranking record is being retrieved. Figures appear only after it is confirmed." as const;

export const RANK_TOLERANCE = 1e-9 as const;

export const BENCHMARK_CLASSES = ["matrix-mult", "memory-hierarchy", "interconnect-network", "llm-inference-runtime"] as const;
export type BenchmarkClassId = (typeof BENCHMARK_CLASSES)[number];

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

export interface RankRowView {
  readonly strategyId: string;
  readonly classId: BenchmarkClassId;
  readonly workspaceAPredictedRank: number;
  readonly workbenchBExecutedRank: number;
  readonly predictionMode: "SIMULATION_ONLY";
  readonly executionSubstrate: "CPU_LIVE";
  readonly exactOutputAgreement: true;
}

export interface RecordedModelComparisonView {
  readonly m375KendallTauLinearVsNonlinear: number;
  readonly m375RankOrderFlips: number;
  readonly m376InteriorLinearRmse: number;
  readonly m376InteriorNonlinearRmse: number;
  readonly m376NonlinearReducesInteriorRmse: boolean;
  readonly foundryInteriorComparisonStatus: "PENDING_FOUNDRY_CALIBRATION_RESULT";
}

export interface RankBoundariesView {
  readonly liveExecutionSubstrate: "CPU_LIVE";
  readonly gpuTpuStatus: "NOT_AVAILABLE";
  readonly virtualSiliconStatus: "SIMULATION_ONLY";
  readonly virtualSiliconEvidenceOnly: true;
  readonly canOverrideCpuGate: false;
  readonly acquisitionGateStatus: "LOCKED_0_OF_5";
  readonly customerSavingsStatus: "UNMEASURED_UNTIL_CUSTOMER_RUN";
  readonly claimedAchievedSavings: false;
  readonly physicalBoardStatus: "needs real board";
}

export interface WorkspaceToWorkbenchRankViewModel {
  readonly contract: typeof M404_CONTRACT;
  readonly section: typeof M404_SECTION;
  readonly recordLabel: "ILLUSTRATIVE_REFERENCE_RANKING";
  readonly substrate: "CPU_LIVE";
  readonly rows: readonly RankRowView[];
  readonly recordedComparison: RecordedModelComparisonView;
  readonly boundaries: RankBoundariesView;
}

export type RankRejectionCode =
  | "REJECTED_MISSING_DATA"
  | "REJECTED_MALFORMED_DATA"
  | "REJECTED_UNKNOWN_CONTRACT"
  | "REJECTED_FABRICATED_SUBSTRATE"
  | "REJECTED_NON_CPU_LIVE_SUBSTRATE"
  | "REJECTED_PREDICTION_NOT_SIMULATION_ONLY"
  | "REJECTED_SIMULATION_OVERRIDE_FORBIDDEN"
  | "REJECTED_BOUNDARY_DISHONEST"
  | "REJECTED_ACHIEVED_SAVINGS_CLAIM"
  | "REJECTED_RANK_SET_INVALID"
  | "REJECTED_NON_FINITE_NUMBER"
  | "REJECTED_EXACTNESS_NOT_VERIFIED"
  | "REJECTED_RECORDED_COMPARISON_ALTERED";

export type RankValidation =
  | { readonly ok: true; readonly viewModel: WorkspaceToWorkbenchRankViewModel }
  | { readonly ok: false; readonly code: RankRejectionCode; readonly detail: string };

/** Recorded on origin/main by M375 (global Kendall tau 1, 0 shifted rankings) and M376 (interior RMSE). */
export const RECORDED_M375_M376_COMPARISON: RecordedModelComparisonView = Object.freeze({
  m375KendallTauLinearVsNonlinear: 1,
  m375RankOrderFlips: 0,
  m376InteriorLinearRmse: 0.376917678937,
  m376InteriorNonlinearRmse: 0.386642298968,
  m376NonlinearReducesInteriorRmse: false,
  foundryInteriorComparisonStatus: "PENDING_FOUNDRY_CALIBRATION_RESULT",
});

function row(strategyId: string, classId: BenchmarkClassId, predicted: number, executed: number): RankRowView {
  return Object.freeze({
    strategyId,
    classId,
    workspaceAPredictedRank: predicted,
    workbenchBExecutedRank: executed,
    predictionMode: "SIMULATION_ONLY",
    executionSubstrate: "CPU_LIVE",
    exactOutputAgreement: true,
  });
}

export const M404_REFERENCE_VIEW_MODEL: WorkspaceToWorkbenchRankViewModel = Object.freeze({
  contract: M404_CONTRACT,
  section: M404_SECTION,
  recordLabel: "ILLUSTRATIVE_REFERENCE_RANKING",
  substrate: "CPU_LIVE",
  rows: Object.freeze([
    row("llm-inference-runtime · structured", "llm-inference-runtime", 1, 1),
    row("memory-hierarchy · structured", "memory-hierarchy", 2, 2),
    row("matrix-mult · structured", "matrix-mult", 3, 3),
    row("interconnect-network · structured", "interconnect-network", 4, 4),
  ]),
  recordedComparison: RECORDED_M375_M376_COMPARISON,
  boundaries: Object.freeze({
    liveExecutionSubstrate: "CPU_LIVE",
    gpuTpuStatus: "NOT_AVAILABLE",
    virtualSiliconStatus: "SIMULATION_ONLY",
    virtualSiliconEvidenceOnly: true,
    canOverrideCpuGate: false,
    acquisitionGateStatus: "LOCKED_0_OF_5",
    customerSavingsStatus: "UNMEASURED_UNTIL_CUSTOMER_RUN",
    claimedAchievedSavings: false,
    physicalBoardStatus: "needs real board",
  }),
});

function isRecord(value: unknown): value is Record<string, unknown> {
  return value !== null && typeof value === "object" && !Array.isArray(value);
}

function reject(code: RankRejectionCode, detail: string): RankValidation {
  return { ok: false, code, detail };
}

function containsFabricatedLabel(value: unknown, depth = 0): boolean {
  if (depth > 8) return false;
  if (typeof value === "string") return FABRICATED_SUBSTRATE_LABELS.includes(value);
  if (Array.isArray(value)) return value.some((v) => containsFabricatedLabel(v, depth + 1));
  if (isRecord(value)) return Object.values(value).some((v) => containsFabricatedLabel(v, depth + 1));
  return false;
}

function isPermutation(values: readonly number[], n: number): boolean {
  if (values.length !== n) return false;
  const seen = new Set<number>();
  for (const v of values) {
    if (!Number.isInteger(v) || v < 1 || v > n || seen.has(v)) return false;
    seen.add(v);
  }
  return true;
}

/** Kendall tau-b between two rank vectors. */
export function kendallTauB(a: readonly number[], b: readonly number[]): number {
  let concordant = 0;
  let discordant = 0;
  let tiesA = 0;
  let tiesB = 0;
  for (let i = 0; i < a.length; i += 1) {
    for (let j = i + 1; j < a.length; j += 1) {
      const da = Math.sign(a[i] - a[j]);
      const db = Math.sign(b[i] - b[j]);
      if (da === 0 && db === 0) continue;
      if (da === 0) tiesA += 1;
      else if (db === 0) tiesB += 1;
      else if (da === db) concordant += 1;
      else discordant += 1;
    }
  }
  const denom = Math.sqrt((concordant + discordant + tiesA) * (concordant + discordant + tiesB));
  return denom === 0 ? 0 : (concordant - discordant) / denom;
}

/** Spearman rho between two rank vectors (no ties expected for permutations). */
export function spearmanRho(a: readonly number[], b: readonly number[]): number {
  const n = a.length;
  if (n < 2) return 0;
  let sumSq = 0;
  for (let i = 0; i < n; i += 1) sumSq += (a[i] - b[i]) * (a[i] - b[i]);
  return 1 - (6 * sumSq) / (n * (n * n - 1));
}

export function validateWorkspaceToWorkbenchRankViewModel(input: unknown): RankValidation {
  try {
    if (input === undefined || input === null) return reject("REJECTED_MISSING_DATA", "view model missing");
    if (!isRecord(input)) return reject("REJECTED_MALFORMED_DATA", "view model is not an object");
    if (containsFabricatedLabel(input)) return reject("REJECTED_FABRICATED_SUBSTRATE", "fabricated substrate label present");
    if (input.contract !== M404_CONTRACT || input.section !== M404_SECTION) return reject("REJECTED_UNKNOWN_CONTRACT", "contract mismatch");
    if (input.substrate !== "CPU_LIVE") return reject("REJECTED_NON_CPU_LIVE_SUBSTRATE", "substrate is not CPU_LIVE");
    if (input.recordLabel !== "ILLUSTRATIVE_REFERENCE_RANKING") return reject("REJECTED_MALFORMED_DATA", "record label invalid");

    const b = input.boundaries;
    if (!isRecord(b)) return reject("REJECTED_BOUNDARY_DISHONEST", "boundaries missing");
    if (b.canOverrideCpuGate !== false) return reject("REJECTED_SIMULATION_OVERRIDE_FORBIDDEN", "canOverrideCpuGate must be false");
    if (b.claimedAchievedSavings !== false) return reject("REJECTED_ACHIEVED_SAVINGS_CLAIM", "achieved savings claimed");
    if (
      b.liveExecutionSubstrate !== "CPU_LIVE" ||
      b.gpuTpuStatus !== "NOT_AVAILABLE" ||
      b.virtualSiliconStatus !== "SIMULATION_ONLY" ||
      b.virtualSiliconEvidenceOnly !== true ||
      b.acquisitionGateStatus !== "LOCKED_0_OF_5" ||
      b.customerSavingsStatus !== "UNMEASURED_UNTIL_CUSTOMER_RUN" ||
      b.physicalBoardStatus !== "needs real board"
    ) {
      return reject("REJECTED_BOUNDARY_DISHONEST", "honesty boundaries missing or altered");
    }

    if (!Array.isArray(input.rows) || input.rows.length < 2) return reject("REJECTED_RANK_SET_INVALID", "at least two ranked strategies required");
    const rows: RankRowView[] = [];
    const ids = new Set<string>();
    for (const r of input.rows as unknown[]) {
      if (!isRecord(r) || typeof r.strategyId !== "string" || r.strategyId.length === 0 || ids.has(r.strategyId)) {
        return reject("REJECTED_RANK_SET_INVALID", "strategy id missing or duplicated");
      }
      ids.add(r.strategyId);
      if (typeof r.classId !== "string" || !(BENCHMARK_CLASSES as readonly string[]).includes(r.classId)) {
        return reject("REJECTED_RANK_SET_INVALID", "unknown benchmark class");
      }
      if (r.predictionMode !== "SIMULATION_ONLY") return reject("REJECTED_PREDICTION_NOT_SIMULATION_ONLY", "Workspace A prediction must be SIMULATION_ONLY");
      if (r.executionSubstrate !== "CPU_LIVE") return reject("REJECTED_NON_CPU_LIVE_SUBSTRATE", "Workbench B execution must be CPU_LIVE");
      if (r.exactOutputAgreement !== true) return reject("REJECTED_EXACTNESS_NOT_VERIFIED", "execution output not exactly verified");
      for (const key of ["workspaceAPredictedRank", "workbenchBExecutedRank"] as const) {
        if (typeof r[key] !== "number" || !Number.isFinite(r[key])) return reject("REJECTED_NON_FINITE_NUMBER", key + " not finite");
      }
      rows.push({
        strategyId: r.strategyId,
        classId: r.classId as BenchmarkClassId,
        workspaceAPredictedRank: r.workspaceAPredictedRank as number,
        workbenchBExecutedRank: r.workbenchBExecutedRank as number,
        predictionMode: "SIMULATION_ONLY",
        executionSubstrate: "CPU_LIVE",
        exactOutputAgreement: true,
      });
    }
    const n = rows.length;
    if (!isPermutation(rows.map((r) => r.workspaceAPredictedRank), n) || !isPermutation(rows.map((r) => r.workbenchBExecutedRank), n)) {
      return reject("REJECTED_RANK_SET_INVALID", "ranks must be permutations of 1..n");
    }

    const rc = input.recordedComparison;
    if (!isRecord(rc)) return reject("REJECTED_RECORDED_COMPARISON_ALTERED", "recorded comparison missing");
    const ref = RECORDED_M375_M376_COMPARISON;
    for (const key of ["m375KendallTauLinearVsNonlinear", "m375RankOrderFlips", "m376InteriorLinearRmse", "m376InteriorNonlinearRmse"] as const) {
      if (typeof rc[key] !== "number" || !Number.isFinite(rc[key])) return reject("REJECTED_NON_FINITE_NUMBER", key + " not finite");
      if (Math.abs((rc[key] as number) - ref[key]) > RANK_TOLERANCE) return reject("REJECTED_RECORDED_COMPARISON_ALTERED", key + " differs from recorded M375/M376 result");
    }
    const reduces = ref.m376InteriorNonlinearRmse < ref.m376InteriorLinearRmse;
    if (rc.m376NonlinearReducesInteriorRmse !== reduces) return reject("REJECTED_RECORDED_COMPARISON_ALTERED", "interior RMSE verdict inconsistent");
    if (rc.foundryInteriorComparisonStatus !== "PENDING_FOUNDRY_CALIBRATION_RESULT") {
      return reject("REJECTED_RECORDED_COMPARISON_ALTERED", "foundry comparison status must stay pending until a confirmed result");
    }

    return {
      ok: true,
      viewModel: {
        contract: M404_CONTRACT,
        section: M404_SECTION,
        recordLabel: "ILLUSTRATIVE_REFERENCE_RANKING",
        substrate: "CPU_LIVE",
        rows,
        recordedComparison: ref,
        boundaries: {
          liveExecutionSubstrate: "CPU_LIVE",
          gpuTpuStatus: "NOT_AVAILABLE",
          virtualSiliconStatus: "SIMULATION_ONLY",
          virtualSiliconEvidenceOnly: true,
          canOverrideCpuGate: false,
          acquisitionGateStatus: "LOCKED_0_OF_5",
          customerSavingsStatus: "UNMEASURED_UNTIL_CUSTOMER_RUN",
          claimedAchievedSavings: false,
          physicalBoardStatus: "needs real board",
        },
      },
    };
  } catch {
    return reject("REJECTED_MALFORMED_DATA", "view model could not be read");
  }
}

export interface WorkspaceToWorkbenchRankPanelProps {
  readonly viewModel?: unknown;
  readonly loading?: boolean;
  readonly error?: boolean;
  readonly defaultDrawerExpanded?: boolean;
  readonly showHonestyFooter?: boolean;
}

function fmt2(value: number): string {
  return value.toFixed(2);
}

function fmt4(value: number): string {
  return value.toFixed(4);
}

function HonestyFooter() {
  return (
    <p data-m404-honesty-footer className="text-[11px] leading-relaxed text-slate-400 dark:text-slate-500">
      {RANK_HONESTY_FOOTER}
    </p>
  );
}

function UnavailableCard(props: { readonly loading: boolean }) {
  return (
    <section
      data-m404-rank-panel
      data-m404-state={props.loading ? "loading" : "unavailable"}
      data-evidence-only="true"
      aria-label="Workspace A to Workbench B ranking comparison"
      className="space-y-6 rounded-3xl border border-slate-200 bg-white p-6 sm:p-8 dark:border-slate-800 dark:bg-slate-950"
    >
      <p className="text-[11px] font-medium uppercase tracking-wider text-slate-400 dark:text-slate-500">{RANK_EYEBROW}</p>
      <div
        data-m404-banner={props.loading ? "loading" : "unavailable"}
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

export function WorkspaceToWorkbenchRankPanel(props: WorkspaceToWorkbenchRankPanelProps) {
  const { viewModel, loading, error, defaultDrawerExpanded, showHonestyFooter } = props;
  const titleId = useId();
  const drawerId = useId();
  const [drawerExpanded, setDrawerExpanded] = useState<boolean>(defaultDrawerExpanded === true);

  if (loading === true) return <UnavailableCard loading={true} />;
  if (error === true) return <UnavailableCard loading={false} />;
  const candidate = viewModel === undefined ? M404_REFERENCE_VIEW_MODEL : viewModel;
  const validation = validateWorkspaceToWorkbenchRankViewModel(candidate);
  if (!validation.ok) return <UnavailableCard loading={false} />;

  const vm = validation.viewModel;
  const predicted = vm.rows.map((r) => r.workspaceAPredictedRank);
  const executed = vm.rows.map((r) => r.workbenchBExecutedRank);
  const tau = kendallTauB(predicted, executed);
  const rho = spearmanRho(predicted, executed);
  const mismatches = vm.rows.filter((r) => r.workspaceAPredictedRank !== r.workbenchBExecutedRank).length;
  const rc = vm.recordedComparison;
  const showFooter = showHonestyFooter !== false;
  const sorted = [...vm.rows].sort((x, y) => x.workspaceAPredictedRank - y.workspaceAPredictedRank);

  return (
    <section
      data-m404-rank-panel
      data-m404-state="ready"
      data-evidence-only="true"
      aria-labelledby={titleId}
      className="space-y-8 rounded-3xl border border-slate-200 bg-white p-6 sm:p-10 dark:border-slate-800 dark:bg-slate-950"
    >
      <header className="flex flex-wrap items-start justify-between gap-4">
        <div className="max-w-2xl space-y-2">
          <p className="text-[11px] font-medium uppercase tracking-wider text-slate-400 dark:text-slate-500">{RANK_EYEBROW}</p>
          <h2 id={titleId} className="text-2xl font-medium tracking-tight text-slate-900 dark:text-slate-50">
            {RANK_HEADLINE}
          </h2>
          <p className="text-sm leading-relaxed text-slate-500 dark:text-slate-400">{RANK_SUBLINE}</p>
        </div>
        <div className="flex flex-col items-start gap-2 sm:items-end">
          <span data-m404-workspace-badge className="inline-flex items-center rounded-full border border-slate-300 bg-white px-3 py-1 text-[11px] font-medium tracking-wide text-slate-700 dark:border-slate-600 dark:bg-slate-950 dark:text-slate-200">
            {WORKSPACE_BADGE}
          </span>
          <span data-m404-workbench-badge className="inline-flex items-center rounded-full border border-slate-200 bg-slate-50 px-3 py-1 text-[11px] font-medium text-slate-600 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300">
            {WORKBENCH_BADGE}
          </span>
          <span data-m404-reference-label className="text-[11px] tracking-wide text-slate-400 dark:text-slate-500">
            {REFERENCE_RANK_LABEL}
          </span>
        </div>
      </header>

      <div className="grid gap-4 sm:grid-cols-3">
        <div className="rounded-2xl bg-slate-50 p-4 dark:bg-slate-900/40">
          <p className="text-xs text-slate-500 dark:text-slate-400">Kendall tau-b (predicted vs executed)</p>
          <p data-m404-kendall className="mt-1 font-mono text-2xl text-slate-900 dark:text-slate-50">{fmt2(tau)}</p>
        </div>
        <div className="rounded-2xl bg-slate-50 p-4 dark:bg-slate-900/40">
          <p className="text-xs text-slate-500 dark:text-slate-400">Spearman rho (predicted vs executed)</p>
          <p data-m404-spearman className="mt-1 font-mono text-2xl text-slate-900 dark:text-slate-50">{fmt2(rho)}</p>
        </div>
        <div className="rounded-2xl bg-slate-50 p-4 dark:bg-slate-900/40">
          <p className="text-xs text-slate-500 dark:text-slate-400">Strategies ranked differently</p>
          <p data-m404-mismatches className="mt-1 font-mono text-2xl text-slate-900 dark:text-slate-50">{String(mismatches)}</p>
        </div>
      </div>

      <div data-m404-rank-table className="overflow-x-auto rounded-2xl border border-slate-200 dark:border-slate-800">
        <table className="w-full text-sm">
          <thead>
            <tr className="border-b border-slate-200 text-left text-xs text-slate-500 dark:border-slate-800 dark:text-slate-400">
              <th className="px-5 py-3 font-medium">Strategy</th>
              <th className="px-5 py-3 font-medium">Workspace A predicted rank</th>
              <th className="px-5 py-3 font-medium">Workbench B CPU_LIVE rank</th>
              <th className="px-5 py-3 font-medium">Agreement</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100 dark:divide-slate-800/80">
            {sorted.map((r) => {
              const same = r.workspaceAPredictedRank === r.workbenchBExecutedRank;
              return (
                <tr key={r.strategyId} data-m404-rank-row={r.classId}>
                  <td className="px-5 py-3 text-slate-800 dark:text-slate-100">{r.strategyId}</td>
                  <td className="px-5 py-3 font-mono text-slate-700 dark:text-slate-200">{String(r.workspaceAPredictedRank)}</td>
                  <td className="px-5 py-3 font-mono text-slate-700 dark:text-slate-200">{String(r.workbenchBExecutedRank)}</td>
                  <td className={"px-5 py-3 text-xs font-medium " + (same ? "text-slate-600 dark:text-slate-300" : "text-amber-700 dark:text-amber-300")}>
                    {same ? "Matched" : "Rank differed · kept as learning evidence"}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>

      <div data-m404-rmse className="space-y-4 rounded-2xl border border-slate-200 p-5 sm:p-6 dark:border-slate-800">
        <div className="flex flex-wrap items-baseline justify-between gap-2">
          <p className="text-sm font-medium text-slate-800 dark:text-slate-100">Nonlinear versus linear prediction error</p>
          <p className="text-xs text-slate-500 dark:text-slate-400">Recorded M376 uncalibrated interior RMSE</p>
        </div>
        <dl className="grid gap-3 text-xs sm:grid-cols-3">
          <div className="rounded-xl bg-slate-50 p-3 dark:bg-slate-900/40">
            <dt className="text-slate-500 dark:text-slate-400">Linear interior RMSE</dt>
            <dd data-m404-linear-rmse className="mt-1 font-mono text-base text-slate-800 dark:text-slate-100">{fmt4(rc.m376InteriorLinearRmse)}</dd>
          </div>
          <div className="rounded-xl bg-slate-50 p-3 dark:bg-slate-900/40">
            <dt className="text-slate-500 dark:text-slate-400">Nonlinear interior RMSE</dt>
            <dd data-m404-nonlinear-rmse className="mt-1 font-mono text-base text-slate-800 dark:text-slate-100">{fmt4(rc.m376InteriorNonlinearRmse)}</dd>
          </div>
          <div className="rounded-xl bg-slate-50 p-3 dark:bg-slate-900/40">
            <dt className="text-slate-500 dark:text-slate-400">Nonlinear reduces interior RMSE</dt>
            <dd data-m404-reduces className="mt-1 font-mono text-base text-slate-800 dark:text-slate-100">{rc.m376NonlinearReducesInteriorRmse ? "true" : "false"}</dd>
          </div>
        </dl>
        <p data-m404-honest-note className="text-sm leading-relaxed text-slate-500 dark:text-slate-400">
          On the recorded M376 result the nonlinear model has not yet beaten linear on uncalibrated interior points. M375 recorded{" "}
          {String(rc.m375RankOrderFlips)} rank-order flips between linear and nonlinear rankings (Kendall tau {fmt2(rc.m375KendallTauLinearVsNonlinear)}).
          A foundry interior comparison is shown only once a confirmed result exists.
        </p>
      </div>

      <div className="rounded-2xl border border-slate-200 dark:border-slate-800">
        <button
          type="button"
          data-m404-drawer-toggle
          aria-expanded={drawerExpanded ? "true" : "false"}
          aria-controls={drawerId}
          onClick={() => setDrawerExpanded(!drawerExpanded)}
          className="flex w-full items-center justify-between px-5 py-4 text-left text-sm font-medium text-slate-700 dark:text-slate-200"
        >
          <span>{AGREEMENT_DRAWER_LABEL}</span>
          <span className="text-xs text-slate-400">{drawerExpanded ? "Hide" : "Show"}</span>
        </button>
        {drawerExpanded ? (
          <div id={drawerId} data-m404-drawer className="border-t border-slate-200 px-5 py-4 dark:border-slate-800">
            <dl className="divide-y divide-slate-100 text-xs dark:divide-slate-800/80">
              {[
                ["Workspace A", "Pre-execution ranking · SIMULATION_ONLY"],
                ["Workbench B", "Execution ranking · CPU_LIVE · exact SHA-256 output agreement"],
                ["Foundry interior comparison", rc.foundryInteriorComparisonStatus],
                ["Virtual Silicon", "Virtual Silicon SIMULATION_ONLY (evidence only, canOverrideCpuGate: false)"],
                ["GPU/TPU", "GPU/TPU NOT_AVAILABLE"],
                ["Acquisition gate", "Acquisition gate LOCKED (0 of 5)"],
                ["Customer savings", vm.boundaries.customerSavingsStatus],
                ["Physical board", "Physical board: needs real board"],
              ].map(([label, value]) => (
                <div key={label} data-m404-drawer-row={label} className="flex flex-wrap items-baseline justify-between gap-3 py-2.5">
                  <dt className="text-slate-500 dark:text-slate-400">{label}</dt>
                  <dd className="break-all font-mono text-slate-700 dark:text-slate-200">{value}</dd>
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

export default WorkspaceToWorkbenchRankPanel;
