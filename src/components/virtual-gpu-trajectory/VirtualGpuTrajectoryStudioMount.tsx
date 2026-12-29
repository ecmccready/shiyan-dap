"use client";

import { isolateWorkbenchPanel } from "@/components/commercial/WorkbenchPanelBoundary";

/**
 * M426 - Additive /workbench Virtual GPU Trajectory Studio mount.
 * PR 19 of 20 in the M408-M427 Virtual GPU Metrics Trajectory, Internal Gap Closure & Agent-Ready Asset Moat
 * sequential additive rollout (Pass 4: Calm /workbench Virtual GPU Studio & Convergence Gate).
 *
 * Browser-safe "use client" mount. Imports only React, so it compiles cleanly against origin/main
 * without importing any unmerged panel or API module.
 *
 * On mount it reads the read-only Studio API:
 *   GET /api/v1/orchestrator/virtual-gpu-trajectory
 * with cache: "no-store" and an AbortController. The body is validated fail-closed by
 * validateVirtualGpuTrajectoryStudioPayload before any figure renders.
 *
 * The server-rendered frame is the calm loading state with three tabs and zero figures.
 * On any non-200 (including the route not yet being deployed), network error, or invalid payload,
 * the mount renders only the calm no-number "Virtual GPU trajectory unavailable" banner.
 *
 * Honesty: CPU_LIVE is the sole live customer execution substrate. Virtual Silicon and the virtual
 * GPU metrics are SIMULATION_ONLY (canOverrideCpuGate: false) with zero physical GPU claim.
 * The acquisition gate stays LOCKED (0 of 5). Customer savings remain UNMEASURED_UNTIL_CUSTOMER_RUN.
 */

import { useEffect, useId, useState } from "react";

export const M426_MILESTONE = "M426" as const;
export const M426_CONTRACT = "aethel.virtual-gpu-trajectory.m426-vgpu-trajectory-workbench-mount/1" as const;
export const M426_PR_POSITION = "PR 19 of 20 (M408-M427 Virtual GPU Metrics Trajectory, Internal Gap Closure & Agent-Ready Asset Moat)" as const;

export const VGPU_API_ROUTE = "/api/v1/orchestrator/virtual-gpu-trajectory" as const;
export const VGPU_FETCH_CACHE = "no-store" as const;
export const VGPU_PAYLOAD_CONTRACT = "aethel.virtual-gpu-trajectory.m422-virtual-gpu-trajectory-studio-api/1" as const;
export const VIRTUAL_GPU_UNIT_SYSTEM = "VIRTUAL_GPU_SIMULATION_ONLY_MODEL_UNITS" as const;

export const VGPU_EYEBROW = "Compute / Silicon · Virtual GPU Trajectory Studio" as const;
export const VGPU_HEADLINE = "Close the gaps. Model the bottlenecks. Package the proof." as const;
export const VGPU_SUBLINE =
  "Gap closure against linear, the virtual GPU metrics plane in simulation model units, and the agent-ready acquisition asset, shown only from a confirmed read-only record." as const;
export const VGPU_UNAVAILABLE_TITLE = "Virtual GPU trajectory unavailable" as const;
export const VGPU_UNAVAILABLE_BODY =
  "The virtual GPU trajectory record could not be confirmed, so no gap, metric, or asset figures are shown. Refresh the studio view, or return once the read-only record is available." as const;
export const VGPU_LOADING_TEXT = "Loading the virtual GPU trajectory." as const;
export const VGPU_HONESTY_FOOTER =
  "CPU_LIVE sole live substrate · Virtual Silicon SIMULATION_ONLY · canOverrideCpuGate: false · Acquisition gate LOCKED (0 of 5) · Customer savings UNMEASURED_UNTIL_CUSTOMER_RUN · Physical board: needs real board" as const;
export const ZERO_GPU_CLAIM_BADGE = "Zero physical GPU claim · SIMULATION_ONLY model units" as const;
export const PENDING_LABEL = "Pending" as const;

export const VGPU_TABS = ["gap_closure", "virtual_gpu_metrics", "agent_acquisition_asset"] as const;
export type VgpuTab = (typeof VGPU_TABS)[number];

export const VGPU_TAB_LABELS: Readonly<Record<VgpuTab, string>> = Object.freeze({
  gap_closure: "Gap closure",
  virtual_gpu_metrics: "Virtual GPU metrics",
  agent_acquisition_asset: "Agent acquisition asset",
});

export const METRIC_IDS = [
  "virtualWarpOccupancyEfficiencyProxy",
  "virtualMemoryBandwidthUtilizationProxy",
  "virtualSramKvCacheResidencyRatio",
  "virtualCollectiveFabricSaturationProxy",
  "virtualRooflineRidgeDistance",
] as const;
export type MetricId = (typeof METRIC_IDS)[number];

export const METRIC_LABELS: Readonly<Record<MetricId, string>> = Object.freeze({
  virtualWarpOccupancyEfficiencyProxy: "Occupancy (virtual warp efficiency proxy)",
  virtualMemoryBandwidthUtilizationProxy: "Memory-bandwidth proxy",
  virtualSramKvCacheResidencyRatio: "KV-cache residency",
  virtualCollectiveFabricSaturationProxy: "Collective saturation",
  virtualRooflineRidgeDistance: "Virtual Roofline ridge distance",
});

const TOLERANCE = 1e-9;

export type SectionStatus = "RECORDED" | "PENDING_OPEN_PR";

export interface GapRow {
  readonly gapId: "MEMORY_HIERARCHY_INTERIOR_RMSE" | "FULL_LIVE_STRATEGY_RANK_ORDER";
  readonly label: string;
  readonly metricLabel: string;
  readonly beforeSource: string;
  readonly beforeNonlinear: number;
  readonly beforeLinear: number;
  readonly beforeVerdict: string;
  readonly higherIsBetter: boolean;
}

export interface GapClosureModel {
  readonly rows: readonly GapRow[];
}

export interface MetricRow {
  readonly metricId: MetricId;
  readonly status: SectionStatus;
  readonly value: number | null;
}

export interface MetricsModel {
  readonly unitSystem: typeof VIRTUAL_GPU_UNIT_SYSTEM;
  readonly metrics: readonly MetricRow[];
}

export interface AssetModel {
  readonly selfStatus: SectionStatus;
  readonly selfEpochIds: readonly string[] | null;
  readonly playbookStatus: SectionStatus;
  readonly verifiedPlaybookCount: number | null;
  readonly lineageStatus: SectionStatus;
  readonly merkleRootSha256: string | null;
  readonly dossierAcquisitionGate: "LOCKED_0_OF_5";
  readonly dossierCustomerSavings: "UNMEASURED_UNTIL_CUSTOMER_RUN";
}

export interface VirtualGpuTrajectoryStudioModel {
  readonly gapClosure: GapClosureModel;
  readonly metrics: MetricsModel;
  readonly asset: AssetModel;
}

export type VgpuRejectionCode =
  | "REJECTED_NON_200"
  | "REJECTED_MISSING_DATA"
  | "REJECTED_MALFORMED_DATA"
  | "REJECTED_UNKNOWN_CONTRACT"
  | "REJECTED_BOUNDARY_DISHONEST"
  | "REJECTED_PHYSICAL_GPU_CLAIM"
  | "REJECTED_SECTION_INVALID"
  | "REJECTED_VERDICT_INCONSISTENT"
  | "REJECTED_PENDING_WITH_FIGURES";

export type VgpuValidation =
  | { readonly ok: true; readonly model: VirtualGpuTrajectoryStudioModel }
  | { readonly ok: false; readonly code: VgpuRejectionCode; readonly detail: string };

function isRecord(value: unknown): value is Record<string, unknown> {
  return value !== null && typeof value === "object" && !Array.isArray(value);
}

function finite(value: unknown): value is number {
  return typeof value === "number" && Number.isFinite(value);
}

function isSha(value: unknown): value is string {
  return typeof value === "string" && /^[0-9a-f]{64}$/.test(value);
}

function reject(code: VgpuRejectionCode, detail: string): VgpuValidation {
  return { ok: false, code, detail };
}

function lowerBetterVerdict(nl: number, lin: number): string {
  if (nl < lin - TOLERANCE) return "NONLINEAR_LOWER_RMSE";
  if (lin < nl - TOLERANCE) return "LINEAR_LOWER_RMSE";
  return "TIE_ON_RMSE";
}

function higherBetterVerdict(nl: number, lin: number): string {
  if (nl > lin + TOLERANCE) return "NONLINEAR_RANKS_LIVE_BETTER";
  if (lin > nl + TOLERANCE) return "LINEAR_RANKS_LIVE_BETTER";
  return "TIE_ON_KENDALL";
}

/**
 * Expected payload (M422 contract aethel.virtual-gpu-trajectory.m422-virtual-gpu-trajectory-studio-api/1):
 * {
 *   ok: true, contract,
 *   boundaries: { liveExecutionSubstrate: "CPU_LIVE", virtualSiliconStatus: "SIMULATION_ONLY", canOverrideCpuGate: false,
 *     acquisitionGateStatus: "LOCKED_0_OF_5", customerSavingsStatus: "UNMEASURED_UNTIL_CUSTOMER_RUN",
 *     physicalBoardStatus: "needs real board", noExternalCeilingAssumed: true },
 *   gapClosure: {
 *     memoryHierarchy: { beforeSource: "M393", beforeNonlinearRmse, beforeLinearRmse, beforeVerdict },
 *     rankOrder: { beforeSource: "M397", beforeNonlinearKendall, beforeLinearKendall, beforeVerdict } },
 *   metricsPlane: { unitSystem: "VIRTUAL_GPU_SIMULATION_ONLY_MODEL_UNITS", physicalGpuClaimed: false,
 *     metrics: [{ metricId, status: "RECORDED" | "PENDING_OPEN_PR", value: number | null }] },
 *   acquisitionAsset: { selfStatus, selfEpochIds: string[] | null, playbookStatus, verifiedPlaybookCount: number | null,
 *     lineageStatus, merkleRootSha256: string | null, dossierAcquisitionGate: "LOCKED_0_OF_5",
 *     dossierCustomerSavings: "UNMEASURED_UNTIL_CUSTOMER_RUN" }
 * }
 */
export function validateVirtualGpuTrajectoryStudioPayload(payload: unknown): VgpuValidation {
  try {
    if (payload === undefined || payload === null) return reject("REJECTED_MISSING_DATA", "payload missing");
    if (!isRecord(payload)) return reject("REJECTED_MALFORMED_DATA", "payload is not an object");
    if (payload.ok !== true) return reject("REJECTED_MALFORMED_DATA", "payload not ok");
    if (payload.contract !== VGPU_PAYLOAD_CONTRACT) return reject("REJECTED_UNKNOWN_CONTRACT", "contract mismatch");

    const b = payload.boundaries;
    if (!isRecord(b)) return reject("REJECTED_BOUNDARY_DISHONEST", "boundaries missing");
    if (b.physicalGpuClaimed === true || b.claimedParityOrSpeedupOverBlackwell === true) return reject("REJECTED_PHYSICAL_GPU_CLAIM", "physical GPU claim");
    if (
      b.liveExecutionSubstrate !== "CPU_LIVE" ||
      b.virtualSiliconStatus !== "SIMULATION_ONLY" ||
      b.canOverrideCpuGate !== false ||
      b.acquisitionGateStatus !== "LOCKED_0_OF_5" ||
      b.customerSavingsStatus !== "UNMEASURED_UNTIL_CUSTOMER_RUN" ||
      b.physicalBoardStatus !== "needs real board" ||
      b.noExternalCeilingAssumed !== true
    ) {
      return reject("REJECTED_BOUNDARY_DISHONEST", "honesty boundaries missing or altered");
    }

    const gc = payload.gapClosure;
    if (!isRecord(gc) || !isRecord(gc.memoryHierarchy) || !isRecord(gc.rankOrder)) return reject("REJECTED_SECTION_INVALID", "gap closure section invalid");
    const mh = gc.memoryHierarchy;
    const ro = gc.rankOrder;
    if (mh.beforeSource !== "M393" || !finite(mh.beforeNonlinearRmse) || !finite(mh.beforeLinearRmse) || mh.beforeNonlinearRmse < 0 || mh.beforeLinearRmse < 0) {
      return reject("REJECTED_SECTION_INVALID", "memory gap invalid");
    }
    if (mh.beforeVerdict !== lowerBetterVerdict(mh.beforeNonlinearRmse, mh.beforeLinearRmse)) return reject("REJECTED_VERDICT_INCONSISTENT", "memory verdict inconsistent");
    if (ro.beforeSource !== "M397" || !finite(ro.beforeNonlinearKendall) || !finite(ro.beforeLinearKendall)) return reject("REJECTED_SECTION_INVALID", "rank gap invalid");
    if (Math.abs(ro.beforeNonlinearKendall) > 1 || Math.abs(ro.beforeLinearKendall) > 1) return reject("REJECTED_SECTION_INVALID", "Kendall out of range");
    if (ro.beforeVerdict !== higherBetterVerdict(ro.beforeNonlinearKendall, ro.beforeLinearKendall)) return reject("REJECTED_VERDICT_INCONSISTENT", "rank verdict inconsistent");
    const rows: GapRow[] = [
      {
        gapId: "MEMORY_HIERARCHY_INTERIOR_RMSE",
        label: "memory-hierarchy held-out interior RMSE",
        metricLabel: "RMSE",
        beforeSource: "M393",
        beforeNonlinear: mh.beforeNonlinearRmse,
        beforeLinear: mh.beforeLinearRmse,
        beforeVerdict: String(mh.beforeVerdict),
        higherIsBetter: false,
      },
      {
        gapId: "FULL_LIVE_STRATEGY_RANK_ORDER",
        label: "Full 16-strategy live rank order",
        metricLabel: "Kendall tau-b vs live",
        beforeSource: "M397",
        beforeNonlinear: ro.beforeNonlinearKendall,
        beforeLinear: ro.beforeLinearKendall,
        beforeVerdict: String(ro.beforeVerdict),
        higherIsBetter: true,
      },
    ];

    const mp = payload.metricsPlane;
    if (!isRecord(mp) || mp.unitSystem !== VIRTUAL_GPU_UNIT_SYSTEM || mp.physicalGpuClaimed !== false || !Array.isArray(mp.metrics) || mp.metrics.length !== METRIC_IDS.length) {
      return reject("REJECTED_SECTION_INVALID", "metrics plane invalid");
    }
    const metrics: MetricRow[] = [];
    for (let i = 0; i < METRIC_IDS.length; i += 1) {
      const m: unknown = mp.metrics[i];
      if (!isRecord(m) || m.metricId !== METRIC_IDS[i]) return reject("REJECTED_SECTION_INVALID", "metric id or order invalid");
      if (m.physicalGpuMeasured === true) return reject("REJECTED_PHYSICAL_GPU_CLAIM", "metric claims physical GPU measurement");
      if (m.status === "PENDING_OPEN_PR") {
        if (m.value !== null && m.value !== undefined) return reject("REJECTED_PENDING_WITH_FIGURES", "pending metric carries a figure");
        metrics.push({ metricId: METRIC_IDS[i], status: "PENDING_OPEN_PR", value: null });
      } else if (m.status === "RECORDED") {
        if (!finite(m.value)) return reject("REJECTED_SECTION_INVALID", "recorded metric value invalid");
        const ridge = METRIC_IDS[i] === "virtualRooflineRidgeDistance";
        if (ridge ? m.value < -0.5 - TOLERANCE || m.value > 0.5 + TOLERANCE : m.value < -TOLERANCE || m.value > 1 + TOLERANCE) {
          return reject("REJECTED_SECTION_INVALID", "metric out of declared range");
        }
        metrics.push({ metricId: METRIC_IDS[i], status: "RECORDED", value: m.value });
      } else {
        return reject("REJECTED_SECTION_INVALID", "metric status invalid");
      }
    }

    const aa = payload.acquisitionAsset;
    if (!isRecord(aa)) return reject("REJECTED_SECTION_INVALID", "acquisition asset section invalid");
    if (aa.dossierAcquisitionGate !== "LOCKED_0_OF_5" || aa.dossierCustomerSavings !== "UNMEASURED_UNTIL_CUSTOMER_RUN") {
      return reject("REJECTED_BOUNDARY_DISHONEST", "dossier status altered");
    }
    const statusOf = (v: unknown): SectionStatus | null => (v === "RECORDED" || v === "PENDING_OPEN_PR" ? v : null);
    const selfStatus = statusOf(aa.selfStatus);
    const playbookStatus = statusOf(aa.playbookStatus);
    const lineageStatus = statusOf(aa.lineageStatus);
    if (selfStatus === null || playbookStatus === null || lineageStatus === null) return reject("REJECTED_SECTION_INVALID", "asset status invalid");
    let selfEpochIds: string[] | null = null;
    if (selfStatus === "PENDING_OPEN_PR") {
      if (aa.selfEpochIds !== null && aa.selfEpochIds !== undefined) return reject("REJECTED_PENDING_WITH_FIGURES", "pending self() carries epochs");
    } else {
      if (!Array.isArray(aa.selfEpochIds) || aa.selfEpochIds.join(",") !== "V_0,V_1,V_2,V_3,V_4,V_5") return reject("REJECTED_SECTION_INVALID", "self() must be V_0 -> V_5");
      selfEpochIds = ["V_0", "V_1", "V_2", "V_3", "V_4", "V_5"];
    }
    let verifiedPlaybookCount: number | null = null;
    if (playbookStatus === "PENDING_OPEN_PR") {
      if (aa.verifiedPlaybookCount !== null && aa.verifiedPlaybookCount !== undefined) return reject("REJECTED_PENDING_WITH_FIGURES", "pending playbook carries a count");
    } else {
      if (typeof aa.verifiedPlaybookCount !== "number" || !Number.isInteger(aa.verifiedPlaybookCount) || aa.verifiedPlaybookCount < 0) {
        return reject("REJECTED_SECTION_INVALID", "playbook count invalid");
      }
      verifiedPlaybookCount = aa.verifiedPlaybookCount;
    }
    let merkleRootSha256: string | null = null;
    if (lineageStatus === "PENDING_OPEN_PR") {
      if (aa.merkleRootSha256 !== null && aa.merkleRootSha256 !== undefined) return reject("REJECTED_PENDING_WITH_FIGURES", "pending lineage carries a root");
    } else {
      if (!isSha(aa.merkleRootSha256)) return reject("REJECTED_SECTION_INVALID", "lineage root invalid");
      merkleRootSha256 = aa.merkleRootSha256;
    }

    return {
      ok: true,
      model: {
        gapClosure: { rows },
        metrics: { unitSystem: VIRTUAL_GPU_UNIT_SYSTEM, metrics },
        asset: {
          selfStatus,
          selfEpochIds,
          playbookStatus,
          verifiedPlaybookCount,
          lineageStatus,
          merkleRootSha256,
          dossierAcquisitionGate: "LOCKED_0_OF_5",
          dossierCustomerSavings: "UNMEASURED_UNTIL_CUSTOMER_RUN",
        },
      },
    };
  } catch {
    return reject("REJECTED_MALFORMED_DATA", "payload could not be read");
  }
}

export function readVirtualGpuTrajectoryApiResponse(ok: boolean, body: unknown): VgpuValidation {
  if (!ok) return reject("REJECTED_NON_200", "non-200 response");
  return validateVirtualGpuTrajectoryStudioPayload(body);
}

export interface VirtualGpuTrajectoryStudioFrameProps {
  readonly status: "loading" | "ready" | "unavailable";
  readonly model: VirtualGpuTrajectoryStudioModel | null;
  readonly activeTab?: VgpuTab;
}

function fmt4(value: number): string {
  return value.toFixed(4);
}

function fmt3(value: number): string {
  return value.toFixed(3);
}

function shortHash(value: string): string {
  return value.slice(0, 12) + "…";
}

const PILL_ON = "rounded-full bg-slate-900 px-4 py-1.5 text-xs font-medium text-white dark:bg-slate-100 dark:text-slate-900";
const PILL_OFF =
  "rounded-full border border-slate-200 bg-white px-4 py-1.5 text-xs font-medium text-slate-600 hover:border-slate-300 dark:border-slate-800 dark:bg-slate-950 dark:text-slate-300";

const VERDICT_LABELS: Readonly<Record<string, string>> = Object.freeze({
  NONLINEAR_LOWER_RMSE: "Nonlinear lower error",
  LINEAR_LOWER_RMSE: "Linear lower error",
  TIE_ON_RMSE: "Tie on error",
  NONLINEAR_RANKS_LIVE_BETTER: "Nonlinear ranks live better",
  LINEAR_RANKS_LIVE_BETTER: "Linear ranks live better",
  TIE_ON_KENDALL: "Tie on Kendall tau-b",
});

function GapTab(props: { readonly section: GapClosureModel }) {
  return (
    <div data-vgpu-gap-table className="overflow-x-auto rounded-2xl border border-slate-200 dark:border-slate-800">
      <table className="w-full text-sm">
        <thead>
          <tr className="border-b border-slate-200 text-left text-xs text-slate-500 dark:border-slate-800 dark:text-slate-400">
            <th className="px-5 py-3 font-medium">Gap</th>
            <th className="px-5 py-3 text-right font-medium">Nonlinear</th>
            <th className="px-5 py-3 text-right font-medium">Linear</th>
            <th className="px-5 py-3 font-medium">Recorded verdict</th>
          </tr>
        </thead>
        <tbody className="divide-y divide-slate-100 dark:divide-slate-800/80">
          {props.section.rows.map((r) => (
            <tr key={r.gapId} data-vgpu-gap={r.gapId}>
              <td className="px-5 py-3 text-slate-800 dark:text-slate-100">
                {r.label}
                <span className="block text-[11px] text-slate-500 dark:text-slate-400">{r.metricLabel} · recorded by {r.beforeSource}</span>
              </td>
              <td className="px-5 py-3 text-right font-mono text-slate-700 dark:text-slate-200">{fmt4(r.beforeNonlinear)}</td>
              <td className="px-5 py-3 text-right font-mono text-slate-700 dark:text-slate-200">{fmt4(r.beforeLinear)}</td>
              <td data-vgpu-gap-verdict={r.beforeVerdict} className="px-5 py-3 text-xs text-slate-700 dark:text-slate-200">{VERDICT_LABELS[r.beforeVerdict] ?? r.beforeVerdict}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

function MetricsTab(props: { readonly section: MetricsModel }) {
  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <span data-vgpu-unit-system className="font-mono text-[11px] text-slate-500 dark:text-slate-400">{props.section.unitSystem}</span>
        <span data-vgpu-zero-gpu-claim-badge className="inline-flex items-center rounded-full border border-slate-300 bg-white px-3 py-1 text-[11px] font-medium tracking-wide text-slate-700 dark:border-slate-600 dark:bg-slate-950 dark:text-slate-200">
          {ZERO_GPU_CLAIM_BADGE}
        </span>
      </div>
      <ul className="divide-y divide-slate-100 rounded-2xl border border-slate-200 dark:divide-slate-800/80 dark:border-slate-800">
        {props.section.metrics.map((m) => (
          <li key={m.metricId} data-vgpu-metric={m.metricId} data-vgpu-metric-status={m.status} className="flex items-center justify-between gap-4 px-5 py-3.5">
            <span className="text-sm text-slate-800 dark:text-slate-100">{METRIC_LABELS[m.metricId]}</span>
            <span className={"font-mono " + (m.value === null ? "text-sm text-slate-400 dark:text-slate-500" : "text-slate-900 dark:text-slate-50")}>
              {m.value === null ? PENDING_LABEL : fmt3(m.value)}
            </span>
          </li>
        ))}
      </ul>
    </div>
  );
}

function AssetTab(props: { readonly section: AssetModel }) {
  const s = props.section;
  const cards: { key: string; label: string; status: SectionStatus; value: string }[] = [
    { key: "self", label: "Compounding self() · V_0 → V_5", status: s.selfStatus, value: s.selfEpochIds === null ? PENDING_LABEL : s.selfEpochIds.join(" → ") },
    { key: "playbook", label: "Expanded verified playbook", status: s.playbookStatus, value: s.verifiedPlaybookCount === null ? PENDING_LABEL : String(s.verifiedPlaybookCount) + " verified entries" },
    { key: "lineage", label: "Unified Merkle lineage", status: s.lineageStatus, value: s.merkleRootSha256 === null ? PENDING_LABEL : shortHash(s.merkleRootSha256) },
  ];
  return (
    <div className="space-y-4">
      <div className="grid gap-4 sm:grid-cols-3">
        {cards.map((c) => (
          <div key={c.key} data-vgpu-asset-card={c.key} data-vgpu-asset-status={c.status} className="rounded-2xl border border-slate-200 p-5 dark:border-slate-800">
            <p className="text-sm font-medium text-slate-800 dark:text-slate-100">{c.label}</p>
            <p className={"mt-2 font-mono text-sm " + (c.status === "PENDING_OPEN_PR" ? "text-slate-400 dark:text-slate-500" : "text-slate-900 dark:text-slate-50")}>{c.value}</p>
          </div>
        ))}
      </div>
      <dl className="divide-y divide-slate-100 rounded-2xl bg-slate-50 px-5 text-xs dark:divide-slate-800/80 dark:bg-slate-900/40">
        <div data-vgpu-dossier="gate" className="flex items-baseline justify-between gap-3 py-3">
          <dt className="text-slate-500 dark:text-slate-400">Agent-ready dossier · acquisition gate</dt>
          <dd className="font-mono text-slate-700 dark:text-slate-200">{s.dossierAcquisitionGate}</dd>
        </div>
        <div data-vgpu-dossier="savings" className="flex items-baseline justify-between gap-3 py-3">
          <dt className="text-slate-500 dark:text-slate-400">Agent-ready dossier · customer savings</dt>
          <dd className="font-mono text-slate-700 dark:text-slate-200">{s.dossierCustomerSavings}</dd>
        </div>
      </dl>
    </div>
  );
}

export function VirtualGpuTrajectoryStudioFrame(props: VirtualGpuTrajectoryStudioFrameProps) {
  const titleId = useId();
  const [tab, setTab] = useState<VgpuTab>(props.activeTab ?? "gap_closure");
  const ready = props.status === "ready" && props.model !== null;

  if (props.status === "unavailable" || (props.status === "ready" && props.model === null)) {
    return (
      <section
        data-vgpu-trajectory-studio
        data-vgpu-trajectory-state="unavailable"
        aria-label={VGPU_EYEBROW}
        className="mt-10 space-y-6 rounded-3xl border border-slate-200 bg-white p-6 text-slate-700 sm:p-8 dark:border-slate-800 dark:bg-slate-950 dark:text-slate-300"
      >
        <p className="text-[11px] font-medium uppercase tracking-wider text-slate-400 dark:text-slate-500">{VGPU_EYEBROW}</p>
        <div
          data-vgpu-trajectory-banner="unavailable"
          role="status"
          className="rounded-2xl border border-slate-200 bg-slate-50 px-6 py-5 text-sm leading-relaxed text-slate-600 dark:border-slate-800 dark:bg-slate-900/40 dark:text-slate-300"
        >
          <p className="font-medium text-slate-700 dark:text-slate-200">{VGPU_UNAVAILABLE_TITLE}</p>
          <p className="mt-1">{VGPU_UNAVAILABLE_BODY}</p>
        </div>
        <p data-vgpu-trajectory-footer className="text-xs leading-relaxed text-slate-400 dark:text-slate-500">{VGPU_HONESTY_FOOTER}</p>
      </section>
    );
  }

  return (
    <section
      data-vgpu-trajectory-studio
      data-vgpu-trajectory-state={ready ? "ready" : "loading"}
      data-vgpu-trajectory-tab={tab}
      aria-labelledby={titleId}
      className="mt-10 space-y-6 rounded-3xl border border-slate-200 bg-white p-6 text-slate-700 sm:p-8 dark:border-slate-800 dark:bg-slate-950 dark:text-slate-300"
    >
      <header className="space-y-2">
        <p className="text-[11px] font-medium uppercase tracking-wider text-slate-400 dark:text-slate-500">{VGPU_EYEBROW}</p>
        <h2 id={titleId} className="text-xl font-medium tracking-tight text-slate-900 dark:text-slate-50">{VGPU_HEADLINE}</h2>
        <p className="text-sm leading-relaxed text-slate-500 dark:text-slate-400">{VGPU_SUBLINE}</p>
      </header>

      <div role="tablist" aria-label="Virtual GPU trajectory views" className="flex flex-wrap gap-2">
        {VGPU_TABS.map((t) => (
          <button
            key={t}
            type="button"
            role="tab"
            data-vgpu-trajectory-tab-button={t}
            aria-selected={tab === t ? "true" : "false"}
            onClick={() => setTab(t)}
            className={tab === t ? PILL_ON : PILL_OFF}
          >
            {VGPU_TAB_LABELS[t]}
          </button>
        ))}
      </div>

      {!ready || props.model === null ? (
        <div
          data-vgpu-trajectory-banner="loading"
          role="status"
          className="rounded-2xl border border-slate-200 bg-slate-50 px-6 py-5 text-sm leading-relaxed text-slate-600 dark:border-slate-800 dark:bg-slate-900/40 dark:text-slate-300"
        >
          {VGPU_LOADING_TEXT}
        </div>
      ) : (
        <div data-vgpu-trajectory-panel={tab} role="tabpanel">
          {tab === "gap_closure" ? (
            <GapTab section={props.model.gapClosure} />
          ) : tab === "virtual_gpu_metrics" ? (
            <MetricsTab section={props.model.metrics} />
          ) : (
            <AssetTab section={props.model.asset} />
          )}
        </div>
      )}

      <p data-vgpu-trajectory-footer className="text-xs leading-relaxed text-slate-400 dark:text-slate-500">{VGPU_HONESTY_FOOTER}</p>
    </section>
  );
}

export function VirtualGpuTrajectoryStudioMount() {
  const [model, setModel] = useState<VirtualGpuTrajectoryStudioModel | null>(null);
  const [status, setStatus] = useState<"loading" | "ready" | "unavailable">("loading");

  useEffect(() => {
    const controller = new AbortController();
    let active = true;

    async function load(): Promise<void> {
      setStatus("loading");
      try {
        const res = await fetch(VGPU_API_ROUTE, {
          cache: VGPU_FETCH_CACHE,
          signal: controller.signal,
        });
        let body: unknown = null;
        try {
          body = (await res.json()) as unknown;
        } catch {
          body = null;
        }
        if (!active) return;
        const read = readVirtualGpuTrajectoryApiResponse(res.ok, body);
        if (!read.ok) {
          setModel(null);
          setStatus("unavailable");
        } else {
          setModel(read.model);
          setStatus("ready");
        }
      } catch {
        if (!active || controller.signal.aborted) return;
        setModel(null);
        setStatus("unavailable");
      }
    }

    void load();
    return () => {
      active = false;
      controller.abort();
    };
  }, []);

  return <VirtualGpuTrajectoryStudioFrame status={status} model={model} />;
}

export default isolateWorkbenchPanel(VirtualGpuTrajectoryStudioMount);
