"use client";

import { isolateWorkbenchPanel } from "@/components/commercial/WorkbenchPanelBoundary";

/**
 * M406 - Additive /workbench Nonlinear Foundry Studio mount.
 * PR 19 of 20 in the M388-M407 Multiscale Nonlinear Foundry Dynamics & Virtual Material Engine
 * sequential additive rollout (Pass 4: Calm /workbench Studio UI & Full-Stack Convergence Gate).
 *
 * Browser-safe "use client" mount. Imports only React, so it compiles cleanly against origin/main
 * without importing any unmerged panel or API module.
 *
 * On mount it reads the read-only Studio API:
 *   GET /api/v1/orchestrator/nonlinear-foundry
 * with cache: "no-store" and an AbortController. The body is validated fail-closed by
 * validateNonlinearFoundryStudioPayload before any figure renders. The validator follows the
 * M402 payload contract (aethel.nonlinear-foundry.m402-nonlinear-foundry-studio-api/1).
 *
 * The server-rendered frame is the calm loading state with three tabs and zero figures.
 * On any non-200, network error, or invalid payload, the mount renders only the calm no-number
 * "Nonlinear foundry dynamics unavailable" banner.
 *
 * Honesty: CPU_LIVE is the sole live customer execution substrate. Virtual Silicon and the foundry
 * dynamics are SIMULATION_ONLY added evidence (canOverrideCpuGate: false). Black Matter is a virtual
 * material; Black Energy is an endogenous surface-measurement model with no external ceiling.
 * The acquisition gate stays LOCKED (0 of 5). Customer savings remain UNMEASURED_UNTIL_CUSTOMER_RUN.
 */

import { useEffect, useId, useState } from "react";

export const M406_MILESTONE = "M406" as const;
export const M406_CONTRACT = "aethel.nonlinear-foundry.m406-nonlinear-foundry-workbench-mount/1" as const;
export const M406_PR_POSITION = "PR 19 of 20 (M388-M407 Multiscale Nonlinear Foundry Dynamics & Virtual Material Engine)" as const;

export const NONLINEAR_FOUNDRY_API_ROUTE = "/api/v1/orchestrator/nonlinear-foundry" as const;
export const NONLINEAR_FOUNDRY_FETCH_CACHE = "no-store" as const;
export const NONLINEAR_FOUNDRY_PAYLOAD_CONTRACT = "aethel.nonlinear-foundry.m402-nonlinear-foundry-studio-api/1" as const;

export const FOUNDRY_SECTION_LABEL = "Multiscale Virtual Chip · Nonlinear Foundry Dynamics Studio" as const;
export const FOUNDRY_EYEBROW = "Multiscale Virtual Chip · Nonlinear Foundry Dynamics" as const;
export const FOUNDRY_HEADLINE = "Couple the scales. Predict first. Keep what the execution disproves." as const;
export const FOUNDRY_SUBLINE =
  "CELL to CLUSTER to GLOBAL coupling with the Black Matter virtual material, Workspace A predictions beside Workbench B CPU_LIVE rankings, and preserved failed predictions, shown only from a confirmed read-only record." as const;
export const FOUNDRY_UNAVAILABLE_TITLE = "Nonlinear foundry dynamics unavailable" as const;
export const FOUNDRY_UNAVAILABLE_BODY =
  "The nonlinear foundry record could not be confirmed, so no coupling, ranking, or learning figures are shown. Refresh the studio view, or return once the read-only foundry record is available." as const;
export const FOUNDRY_LOADING_TEXT = "Loading the nonlinear foundry dynamics." as const;
export const FOUNDRY_HONESTY_FOOTER =
  "CPU_LIVE sole live substrate · Virtual Silicon SIMULATION_ONLY · canOverrideCpuGate: false · Acquisition gate LOCKED (0 of 5) · Customer savings UNMEASURED_UNTIL_CUSTOMER_RUN · Physical board: needs real board" as const;

export const FOUNDRY_TABS = ["multiscale_coupling", "workspace_workbench_ranks", "failed_prediction_learning"] as const;
export type FoundryTab = (typeof FOUNDRY_TABS)[number];

export const FOUNDRY_TAB_LABELS: Readonly<Record<FoundryTab, string>> = Object.freeze({
  multiscale_coupling: "Multiscale coupling",
  workspace_workbench_ranks: "Workspace A → Workbench B",
  failed_prediction_learning: "Failed-prediction learning",
});

export const STATE_COMPONENTS = ["C", "M", "B", "L", "P"] as const;
export const BENCHMARK_CLASSES = ["matrix-mult", "memory-hierarchy", "interconnect-network", "llm-inference-runtime"] as const;
export const RANKING_MODELS = ["LINEAR", "M376_NONLINEAR", "BLACK_ENERGY_SURFACE"] as const;
export type RankingModel = (typeof RANKING_MODELS)[number];

export const RANKING_MODEL_LABELS: Readonly<Record<RankingModel, string>> = Object.freeze({
  LINEAR: "Linear",
  M376_NONLINEAR: "M376 nonlinear",
  BLACK_ENERGY_SURFACE: "Black Energy surface",
});

const TOLERANCE = 1e-9;

export interface CouplingModel {
  readonly cells: readonly { readonly cellId: string; readonly scheduleCount: number; readonly meanState: readonly number[]; readonly selfCoupling: number }[];
  readonly clusters: readonly { readonly clusterId: string; readonly crossCoupling: number }[];
  readonly globalMeanState: readonly number[];
  readonly globalSelfCoupling: number;
  readonly meanClusterCrossCoupling: number;
  readonly blackMatterVirtual: true;
  readonly physicalSiliconRequired: false;
  readonly noExternalCeilingAssumed: true;
  readonly interiorSurfaceRmse: number;
  readonly interiorLinearRmse: number;
  readonly interiorM376NonlinearRmse: number;
  readonly surfaceBeatsLinearInteriorRmse: boolean;
  readonly m376NonlinearReducesInteriorRmse: boolean;
}

export interface RankingTotal {
  readonly model: RankingModel;
  readonly concordantPairs: number;
  readonly discordantPairs: number;
  readonly unresolvedTiePairs: number;
  readonly classesWithTopChoiceMatch: number;
}

export interface RankingsModel {
  readonly classes: readonly {
    readonly classId: string;
    readonly actual: readonly { readonly scheduleId: string; readonly rank: number }[];
    readonly surfacePredicted: readonly { readonly scheduleId: string; readonly rank: number }[];
  }[];
  readonly totals: readonly RankingTotal[];
}

export interface LearningModel {
  readonly failureCount: number;
  readonly counts: readonly { readonly kind: string; readonly count: number }[];
  readonly ledgerHeadSha256: string;
  readonly merkleRootSha256: string;
  readonly anchorsMatchPublished: boolean;
}

export interface NonlinearFoundryStudioModel {
  readonly coupling: CouplingModel;
  readonly rankings: RankingsModel;
  readonly learning: LearningModel;
}

export type FoundryRejectionCode =
  | "REJECTED_NON_200"
  | "REJECTED_MISSING_DATA"
  | "REJECTED_MALFORMED_DATA"
  | "REJECTED_UNKNOWN_CONTRACT"
  | "REJECTED_BOUNDARY_DISHONEST"
  | "REJECTED_SECTION_INVALID";

export type FoundryValidation =
  | { readonly ok: true; readonly model: NonlinearFoundryStudioModel }
  | { readonly ok: false; readonly code: FoundryRejectionCode; readonly detail: string };

function isRecord(value: unknown): value is Record<string, unknown> {
  return value !== null && typeof value === "object" && !Array.isArray(value);
}

function finite(value: unknown): value is number {
  return typeof value === "number" && Number.isFinite(value);
}

function nonNegInt(value: unknown): value is number {
  return typeof value === "number" && Number.isInteger(value) && value >= 0;
}

function isSha(value: unknown): value is string {
  return typeof value === "string" && /^[0-9a-f]{64}$/.test(value);
}

function reject(code: FoundryRejectionCode, detail: string): FoundryValidation {
  return { ok: false, code, detail };
}

function readState(value: unknown): number[] | null {
  if (!Array.isArray(value) || value.length !== 5) return null;
  const out: number[] = [];
  for (const v of value as unknown[]) {
    if (!finite(v) || v < 0) return null;
    out.push(v);
  }
  return out;
}

function readRanked(value: unknown): { scheduleId: string; rank: number }[] | null {
  if (!Array.isArray(value) || value.length === 0) return null;
  const out: { scheduleId: string; rank: number }[] = [];
  for (const v of value as unknown[]) {
    if (!isRecord(v) || typeof v.scheduleId !== "string" || !nonNegInt(v.rank) || v.rank < 1 || !finite(v.value)) return null;
    out.push({ scheduleId: v.scheduleId, rank: v.rank });
  }
  return out;
}

export function validateNonlinearFoundryStudioPayload(payload: unknown): FoundryValidation {
  try {
    if (payload === undefined || payload === null) return reject("REJECTED_MISSING_DATA", "payload missing");
    if (!isRecord(payload)) return reject("REJECTED_MALFORMED_DATA", "payload is not an object");
    if (payload.ok !== true) return reject("REJECTED_MALFORMED_DATA", "payload not ok");
    if (payload.contract !== NONLINEAR_FOUNDRY_PAYLOAD_CONTRACT) return reject("REJECTED_UNKNOWN_CONTRACT", "contract mismatch");

    const b = payload.boundaries;
    if (
      !isRecord(b) ||
      b.liveExecutionSubstrate !== "CPU_LIVE" ||
      b.virtualSiliconStatus !== "SIMULATION_ONLY" ||
      b.canOverrideCpuGate !== false ||
      b.acquisitionGateStatus !== "LOCKED_0_OF_5" ||
      b.customerSavingsStatus !== "UNMEASURED_UNTIL_CUSTOMER_RUN" ||
      b.physicalBoardStatus !== "needs real board" ||
      b.virtualMaterialModel !== true ||
      b.physicalSiliconRequired !== false ||
      b.noExternalCeilingAssumed !== true
    ) {
      return reject("REJECTED_BOUNDARY_DISHONEST", "honesty boundaries missing or altered");
    }

    const mc = payload.multiscaleCoupling;
    if (
      !isRecord(mc) ||
      mc.mode !== "SIMULATION_ONLY" ||
      !Array.isArray(mc.couplingOrder) ||
      mc.couplingOrder.join(",") !== "CELL,CLUSTER,GLOBAL" ||
      !Array.isArray(mc.stateComponents) ||
      mc.stateComponents.join(",") !== STATE_COMPONENTS.join(",") ||
      !Array.isArray(mc.cells) ||
      mc.cells.length !== 4 ||
      !Array.isArray(mc.clusters) ||
      mc.clusters.length !== 6 ||
      !isRecord(mc.global)
    ) {
      return reject("REJECTED_SECTION_INVALID", "multiscale coupling section invalid");
    }
    const cells: CouplingModel["cells"][number][] = [];
    for (let i = 0; i < 4; i += 1) {
      const c: unknown = mc.cells[i];
      if (!isRecord(c) || c.cellId !== BENCHMARK_CLASSES[i] || !nonNegInt(c.scheduleCount) || !finite(c.selfCoupling) || c.selfCoupling < 0) {
        return reject("REJECTED_SECTION_INVALID", "cell summary invalid");
      }
      const meanState = readState(c.meanState);
      if (meanState === null) return reject("REJECTED_SECTION_INVALID", "cell mean state invalid");
      cells.push({ cellId: BENCHMARK_CLASSES[i], scheduleCount: c.scheduleCount, meanState, selfCoupling: c.selfCoupling });
    }
    const clusters: { clusterId: string; crossCoupling: number }[] = [];
    for (const c of mc.clusters as unknown[]) {
      if (!isRecord(c) || typeof c.clusterId !== "string" || !finite(c.crossCoupling) || c.crossCoupling < 0) {
        return reject("REJECTED_SECTION_INVALID", "cluster summary invalid");
      }
      clusters.push({ clusterId: c.clusterId, crossCoupling: c.crossCoupling });
    }
    const g = mc.global;
    const globalMeanState = readState(g.meanState);
    if (globalMeanState === null || g.cellCount !== 4 || g.clusterCount !== 6 || !finite(g.selfCoupling) || !finite(g.meanClusterCrossCoupling)) {
      return reject("REJECTED_SECTION_INVALID", "global summary invalid");
    }

    const vm = payload.virtualMaterial;
    if (!isRecord(vm) || !isRecord(vm.blackMatter) || !isRecord(vm.blackEnergy)) return reject("REJECTED_SECTION_INVALID", "virtual material section invalid");
    const bm = vm.blackMatter;
    const be = vm.blackEnergy;
    if (bm.reference !== "VIRTUAL_MATERIAL_NOT_PHYSICAL" || bm.virtualMaterialModel !== true || bm.physicalSiliconRequired !== false) {
      return reject("REJECTED_BOUNDARY_DISHONEST", "Black Matter must be a virtual material");
    }
    if (be.noExternalCeilingAssumed !== true || be.kind !== "ENDOGENOUS_SURFACE_MEASUREMENT_RESOURCE_MODEL") {
      return reject("REJECTED_BOUNDARY_DISHONEST", "Black Energy must assume no external ceiling");
    }
    if (!finite(be.interiorSurfaceRmse) || !finite(be.interiorLinearRmse) || !finite(be.interiorM376NonlinearRmse)) {
      return reject("REJECTED_SECTION_INVALID", "interior RMSE figures invalid");
    }
    if (be.interiorSurfaceRmse < 0 || be.interiorLinearRmse < 0 || be.interiorM376NonlinearRmse < 0) {
      return reject("REJECTED_SECTION_INVALID", "interior RMSE negative");
    }
    if (be.surfaceBeatsLinearInteriorRmse !== be.interiorSurfaceRmse < be.interiorLinearRmse - TOLERANCE) {
      return reject("REJECTED_SECTION_INVALID", "surface verdict inconsistent with figures");
    }
    if (be.m376NonlinearReducesInteriorRmse !== be.interiorM376NonlinearRmse < be.interiorLinearRmse - TOLERANCE) {
      return reject("REJECTED_SECTION_INVALID", "M376 nonlinear verdict inconsistent with figures");
    }

    const rk = payload.rankings;
    if (
      !isRecord(rk) ||
      rk.workspaceA !== "PREDICTED_RANKINGS_SIMULATION_ONLY" ||
      rk.workbenchB !== "CPU_LIVE_ACTUAL_RANKINGS" ||
      !Array.isArray(rk.classes) ||
      rk.classes.length !== 4 ||
      !Array.isArray(rk.totals) ||
      rk.totals.length !== 3
    ) {
      return reject("REJECTED_SECTION_INVALID", "rankings section invalid");
    }
    const classes: RankingsModel["classes"][number][] = [];
    for (let i = 0; i < 4; i += 1) {
      const c: unknown = rk.classes[i];
      if (!isRecord(c) || c.classId !== BENCHMARK_CLASSES[i] || !Array.isArray(c.models)) return reject("REJECTED_SECTION_INVALID", "ranking class invalid");
      const actual = readRanked(c.actual);
      if (actual === null) return reject("REJECTED_SECTION_INVALID", "actual ranking invalid");
      const surface = (c.models as unknown[]).find((m) => isRecord(m) && m.model === "BLACK_ENERGY_SURFACE");
      if (!isRecord(surface)) return reject("REJECTED_SECTION_INVALID", "surface model ranking missing");
      const surfacePredicted = readRanked(surface.predicted);
      if (surfacePredicted === null || surfacePredicted.length !== actual.length) return reject("REJECTED_SECTION_INVALID", "predicted ranking invalid");
      classes.push({ classId: BENCHMARK_CLASSES[i], actual, surfacePredicted });
    }
    const totals: RankingTotal[] = [];
    for (let i = 0; i < 3; i += 1) {
      const t: unknown = rk.totals[i];
      if (
        !isRecord(t) ||
        t.model !== RANKING_MODELS[i] ||
        !nonNegInt(t.concordantPairs) ||
        !nonNegInt(t.discordantPairs) ||
        !nonNegInt(t.unresolvedTiePairs) ||
        !nonNegInt(t.classesWithTopChoiceMatch) ||
        t.classesWithTopChoiceMatch > 4
      ) {
        return reject("REJECTED_SECTION_INVALID", "ranking totals invalid");
      }
      totals.push({
        model: RANKING_MODELS[i],
        concordantPairs: t.concordantPairs,
        discordantPairs: t.discordantPairs,
        unresolvedTiePairs: t.unresolvedTiePairs,
        classesWithTopChoiceMatch: t.classesWithTopChoiceMatch,
      });
    }

    const fp = payload.failedPredictionLearning;
    if (!isRecord(fp) || fp.preserved !== true || fp.appendOnly !== true || !nonNegInt(fp.failureCount) || !isRecord(fp.counts) || !Array.isArray(fp.failureIds) || !isSha(fp.ledgerHeadSha256)) {
      return reject("REJECTED_SECTION_INVALID", "failed prediction learning section invalid");
    }
    if (fp.failureIds.length !== fp.failureCount) return reject("REJECTED_SECTION_INVALID", "failure count mismatch");
    if (fp.m376NonlinearReducesInteriorRmse !== be.m376NonlinearReducesInteriorRmse) return reject("REJECTED_SECTION_INVALID", "learning verdict inconsistent");
    const counts: { kind: string; count: number }[] = [];
    let sum = 0;
    for (const kind of Object.keys(fp.counts).sort()) {
      const n = fp.counts[kind];
      if (!nonNegInt(n)) return reject("REJECTED_SECTION_INVALID", "failure count invalid");
      counts.push({ kind, count: n });
      sum += n;
    }
    if (sum !== fp.failureCount) return reject("REJECTED_SECTION_INVALID", "failure kind counts do not sum");

    const ln = payload.lineage;
    if (!isRecord(ln) || !isSha(ln.merkleRootSha256) || typeof ln.anchorsMatchPublished !== "boolean") {
      return reject("REJECTED_SECTION_INVALID", "lineage section invalid");
    }

    return {
      ok: true,
      model: {
        coupling: {
          cells,
          clusters,
          globalMeanState,
          globalSelfCoupling: g.selfCoupling,
          meanClusterCrossCoupling: g.meanClusterCrossCoupling,
          blackMatterVirtual: true,
          physicalSiliconRequired: false,
          noExternalCeilingAssumed: true,
          interiorSurfaceRmse: be.interiorSurfaceRmse,
          interiorLinearRmse: be.interiorLinearRmse,
          interiorM376NonlinearRmse: be.interiorM376NonlinearRmse,
          surfaceBeatsLinearInteriorRmse: be.surfaceBeatsLinearInteriorRmse,
          m376NonlinearReducesInteriorRmse: be.m376NonlinearReducesInteriorRmse,
        },
        rankings: { classes, totals },
        learning: {
          failureCount: fp.failureCount,
          counts,
          ledgerHeadSha256: fp.ledgerHeadSha256,
          merkleRootSha256: ln.merkleRootSha256,
          anchorsMatchPublished: ln.anchorsMatchPublished,
        },
      },
    };
  } catch {
    return reject("REJECTED_MALFORMED_DATA", "payload could not be read");
  }
}

export function readNonlinearFoundryApiResponse(ok: boolean, body: unknown): FoundryValidation {
  if (!ok) return reject("REJECTED_NON_200", "non-200 response");
  return validateNonlinearFoundryStudioPayload(body);
}

export interface NonlinearFoundryStudioFrameProps {
  readonly status: "loading" | "ready" | "unavailable";
  readonly model: NonlinearFoundryStudioModel | null;
  readonly activeTab?: FoundryTab;
}

function fmt(value: number): string {
  return value.toFixed(3);
}

function fmt4(value: number): string {
  return value.toFixed(4);
}

const PILL_ON = "rounded-full bg-slate-900 px-4 py-1.5 text-xs font-medium text-white dark:bg-slate-100 dark:text-slate-900";
const PILL_OFF =
  "rounded-full border border-slate-200 bg-white px-4 py-1.5 text-xs font-medium text-slate-600 hover:border-slate-300 dark:border-slate-800 dark:bg-slate-950 dark:text-slate-300";

function CouplingTab(props: { readonly section: CouplingModel }) {
  const s = props.section;
  return (
    <div className="space-y-6">
      <div className="grid gap-4 lg:grid-cols-3">
        <div data-foundry-scale="CELL" className="space-y-3 rounded-2xl border border-slate-200 p-5 dark:border-slate-800">
          <p className="text-sm font-medium text-slate-800 dark:text-slate-100">Cell · {String(s.cells.length)} benchmark-class cells</p>
          <ul className="space-y-2 text-xs">
            {s.cells.map((c) => (
              <li key={c.cellId} data-foundry-cell={c.cellId} className="flex items-baseline justify-between gap-3">
                <span className="text-slate-600 dark:text-slate-300">{c.cellId}</span>
                <span className="font-mono text-slate-700 dark:text-slate-200">self {fmt(c.selfCoupling)}</span>
              </li>
            ))}
          </ul>
        </div>
        <div data-foundry-scale="CLUSTER" className="space-y-3 rounded-2xl border border-slate-200 p-5 dark:border-slate-800">
          <p className="text-sm font-medium text-slate-800 dark:text-slate-100">Cluster · {String(s.clusters.length)} cell pairs</p>
          <ul className="space-y-2 text-xs">
            {s.clusters.map((c) => (
              <li key={c.clusterId} data-foundry-cluster={c.clusterId} className="flex items-baseline justify-between gap-3">
                <span className="text-slate-600 dark:text-slate-300">{c.clusterId}</span>
                <span className="font-mono text-slate-700 dark:text-slate-200">{fmt(c.crossCoupling)}</span>
              </li>
            ))}
          </ul>
        </div>
        <div data-foundry-scale="GLOBAL" className="space-y-3 rounded-2xl border border-slate-200 p-5 dark:border-slate-800">
          <p className="text-sm font-medium text-slate-800 dark:text-slate-100">Global · whole virtual fabric</p>
          <p className="font-mono text-xs text-slate-500 dark:text-slate-400">X = [C, M, B, L, P]</p>
          <ul className="space-y-2 text-xs">
            {STATE_COMPONENTS.map((c, i) => (
              <li key={c} data-foundry-global-component={c} className="flex items-baseline justify-between gap-3">
                <span className="font-mono text-slate-600 dark:text-slate-300">{c}</span>
                <span className="font-mono text-slate-700 dark:text-slate-200">{fmt(s.globalMeanState[i])}</span>
              </li>
            ))}
          </ul>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            Mean cluster cross-coupling <span className="font-mono">{fmt(s.meanClusterCrossCoupling)}</span>
          </p>
        </div>
      </div>
      <div data-foundry-virtual-material className="space-y-3 rounded-2xl border border-slate-200 p-5 dark:border-slate-800">
        <p className="text-sm font-medium text-slate-800 dark:text-slate-100">Black Matter virtual material · Black Energy surface model</p>
        <p className="text-xs leading-relaxed text-slate-500 dark:text-slate-400">
          Black Matter is a virtual material, not a physical material (physical silicon required: false). Black Energy is an endogenous resource model from surface measurement (no external ceiling assumed: true). SIMULATION_ONLY.
        </p>
        <dl className="grid gap-3 text-xs sm:grid-cols-3">
          <div className="rounded-xl bg-slate-50 p-3 dark:bg-slate-900/40">
            <dt className="text-slate-500 dark:text-slate-400">Linear interior RMSE</dt>
            <dd data-foundry-linear-rmse className="mt-1 font-mono text-base text-slate-800 dark:text-slate-100">{fmt4(s.interiorLinearRmse)}</dd>
          </div>
          <div className="rounded-xl bg-slate-50 p-3 dark:bg-slate-900/40">
            <dt className="text-slate-500 dark:text-slate-400">M376 nonlinear interior RMSE</dt>
            <dd data-foundry-nonlinear-rmse className="mt-1 font-mono text-base text-slate-800 dark:text-slate-100">{fmt4(s.interiorM376NonlinearRmse)}</dd>
          </div>
          <div className="rounded-xl bg-slate-50 p-3 dark:bg-slate-900/40">
            <dt className="text-slate-500 dark:text-slate-400">Black Energy surface interior RMSE</dt>
            <dd data-foundry-surface-rmse className="mt-1 font-mono text-base text-slate-800 dark:text-slate-100">{fmt4(s.interiorSurfaceRmse)}</dd>
          </div>
        </dl>
        <p data-foundry-rmse-note className="text-xs leading-relaxed text-slate-500 dark:text-slate-400">
          Surface model lower than linear on held-out interior schedules: {s.surfaceBeatsLinearInteriorRmse ? "true" : "false"} · M376 nonlinear reduces interior RMSE: {s.m376NonlinearReducesInteriorRmse ? "true" : "false"}. Interior error is not a ranking win and not a customer result.
        </p>
      </div>
    </div>
  );
}

function RankingsTab(props: { readonly section: RankingsModel }) {
  const s = props.section;
  return (
    <div className="space-y-6">
      <div className="overflow-x-auto rounded-2xl border border-slate-200 dark:border-slate-800">
        <table className="w-full text-sm">
          <thead>
            <tr className="border-b border-slate-200 text-left text-xs text-slate-500 dark:border-slate-800 dark:text-slate-400">
              <th className="px-5 py-3 font-medium">Workspace A model</th>
              <th className="px-5 py-3 font-medium">Concordant pairs</th>
              <th className="px-5 py-3 font-medium">Discordant pairs</th>
              <th className="px-5 py-3 font-medium">Unresolved ties</th>
              <th className="px-5 py-3 font-medium">Top choice matches Workbench B</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100 dark:divide-slate-800/80">
            {s.totals.map((t) => (
              <tr key={t.model} data-foundry-rank-total={t.model}>
                <td className="px-5 py-3 text-slate-800 dark:text-slate-100">{RANKING_MODEL_LABELS[t.model]}</td>
                <td className="px-5 py-3 font-mono text-slate-700 dark:text-slate-200">{String(t.concordantPairs)}</td>
                <td className="px-5 py-3 font-mono text-slate-700 dark:text-slate-200">{String(t.discordantPairs)}</td>
                <td className="px-5 py-3 font-mono text-slate-700 dark:text-slate-200">{String(t.unresolvedTiePairs)}</td>
                <td className="px-5 py-3 font-mono text-slate-700 dark:text-slate-200">{String(t.classesWithTopChoiceMatch)} of 4 classes</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <div className="grid gap-4 lg:grid-cols-2">
        {s.classes.map((c) => {
          const predictedById = new Map(c.surfacePredicted.map((p) => [p.scheduleId, p.rank]));
          return (
            <div key={c.classId} data-foundry-rank-class={c.classId} className="space-y-2 rounded-2xl border border-slate-200 p-5 dark:border-slate-800">
              <p className="text-sm font-medium text-slate-800 dark:text-slate-100">{c.classId}</p>
              <table className="w-full text-xs">
                <thead>
                  <tr className="text-left text-slate-500 dark:text-slate-400">
                    <th className="py-1 font-medium">Schedule</th>
                    <th className="py-1 font-medium">Workspace A predicted</th>
                    <th className="py-1 font-medium">Workbench B CPU_LIVE</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800/80">
                  {c.actual.map((a) => (
                    <tr key={a.scheduleId}>
                      <td className="py-1.5 text-slate-700 dark:text-slate-200">{a.scheduleId}</td>
                      <td className="py-1.5 font-mono text-slate-700 dark:text-slate-200">{String(predictedById.get(a.scheduleId) ?? "—")}</td>
                      <td className="py-1.5 font-mono text-slate-700 dark:text-slate-200">{String(a.rank)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          );
        })}
      </div>
      <p className="text-xs leading-relaxed text-slate-500 dark:text-slate-400">
        Per-class rows show the Black Energy surface prediction. Workspace A predictions are SIMULATION_ONLY; Workbench B rankings are CPU_LIVE execution.
      </p>
    </div>
  );
}

function LearningTab(props: { readonly section: LearningModel }) {
  const s = props.section;
  return (
    <div className="space-y-6">
      <div className="grid gap-4 sm:grid-cols-2">
        <div className="rounded-2xl bg-slate-50 p-4 dark:bg-slate-900/40">
          <p className="text-xs text-slate-500 dark:text-slate-400">Preserved failed predictions</p>
          <p data-foundry-failure-count className="mt-1 font-mono text-2xl text-slate-900 dark:text-slate-50">{String(s.failureCount)}</p>
        </div>
        <div className="rounded-2xl bg-slate-50 p-4 dark:bg-slate-900/40">
          <p className="text-xs text-slate-500 dark:text-slate-400">Published lineage anchors matched</p>
          <p data-foundry-anchors className="mt-1 font-mono text-2xl text-slate-900 dark:text-slate-50">{s.anchorsMatchPublished ? "true" : "false"}</p>
        </div>
      </div>
      <ul data-foundry-failure-kinds className="divide-y divide-slate-100 rounded-2xl border border-slate-200 px-5 dark:divide-slate-800/80 dark:border-slate-800">
        {s.counts.map((c) => (
          <li key={c.kind} data-foundry-failure-kind={c.kind} className="flex items-baseline justify-between gap-3 py-2.5 text-xs">
            <span className="font-mono text-slate-600 dark:text-slate-300">{c.kind}</span>
            <span className="font-mono text-slate-700 dark:text-slate-200">{String(c.count)}</span>
          </li>
        ))}
      </ul>
      <dl className="divide-y divide-slate-100 text-xs dark:divide-slate-800/80">
        <div className="flex flex-wrap items-baseline justify-between gap-3 py-2.5">
          <dt className="text-slate-500 dark:text-slate-400">Learning ledger head SHA-256</dt>
          <dd data-foundry-ledger-head className="break-all font-mono text-slate-700 dark:text-slate-200">{s.ledgerHeadSha256}</dd>
        </div>
        <div className="flex flex-wrap items-baseline justify-between gap-3 py-2.5">
          <dt className="text-slate-500 dark:text-slate-400">Foundry lineage Merkle root</dt>
          <dd data-foundry-merkle-root className="break-all font-mono text-slate-700 dark:text-slate-200">{s.merkleRootSha256}</dd>
        </div>
      </dl>
    </div>
  );
}

export function NonlinearFoundryStudioFrame(props: NonlinearFoundryStudioFrameProps) {
  const [tab, setTab] = useState<FoundryTab>(props.activeTab ?? "multiscale_coupling");
  const titleId = useId();
  const ready = props.status === "ready" && props.model !== null;

  if (props.status === "unavailable" || (props.status === "ready" && props.model === null)) {
    return (
      <section
        data-nonlinear-foundry-studio
        data-nonlinear-foundry-state="unavailable"
        aria-label={FOUNDRY_SECTION_LABEL}
        className="mt-10 space-y-6 rounded-3xl border border-slate-200 bg-white p-6 text-slate-700 sm:p-8 dark:border-slate-800 dark:bg-slate-950 dark:text-slate-300"
      >
        <p className="text-[11px] font-medium uppercase tracking-wider text-slate-400 dark:text-slate-500">{FOUNDRY_EYEBROW}</p>
        <div
          data-nonlinear-foundry-banner="unavailable"
          role="status"
          className="rounded-2xl border border-slate-200 bg-slate-50 px-6 py-5 text-sm leading-relaxed text-slate-600 dark:border-slate-800 dark:bg-slate-900/40 dark:text-slate-300"
        >
          <p className="font-medium text-slate-700 dark:text-slate-200">{FOUNDRY_UNAVAILABLE_TITLE}</p>
          <p className="mt-1">{FOUNDRY_UNAVAILABLE_BODY}</p>
        </div>
        <p data-nonlinear-foundry-footer className="text-xs leading-relaxed text-slate-400 dark:text-slate-500">{FOUNDRY_HONESTY_FOOTER}</p>
      </section>
    );
  }

  return (
    <section
      data-nonlinear-foundry-studio
      data-nonlinear-foundry-state={ready ? "ready" : "loading"}
      data-nonlinear-foundry-tab={tab}
      aria-labelledby={titleId}
      className="mt-10 space-y-6 rounded-3xl border border-slate-200 bg-white p-6 text-slate-700 sm:p-8 dark:border-slate-800 dark:bg-slate-950 dark:text-slate-300"
    >
      <header className="space-y-2">
        <p className="text-[11px] font-medium uppercase tracking-wider text-slate-400 dark:text-slate-500">{FOUNDRY_EYEBROW}</p>
        <h2 id={titleId} className="text-xl font-medium tracking-tight text-slate-900 dark:text-slate-50">{FOUNDRY_HEADLINE}</h2>
        <p className="text-sm leading-relaxed text-slate-500 dark:text-slate-400">{FOUNDRY_SUBLINE}</p>
      </header>

      <div role="tablist" aria-label="Nonlinear foundry dynamics views" className="flex flex-wrap gap-2">
        {FOUNDRY_TABS.map((t) => (
          <button
            key={t}
            type="button"
            role="tab"
            data-nonlinear-foundry-tab-button={t}
            aria-selected={tab === t ? "true" : "false"}
            onClick={() => setTab(t)}
            className={tab === t ? PILL_ON : PILL_OFF}
          >
            {FOUNDRY_TAB_LABELS[t]}
          </button>
        ))}
      </div>

      {!ready || props.model === null ? (
        <div
          data-nonlinear-foundry-banner="loading"
          role="status"
          className="rounded-2xl border border-slate-200 bg-slate-50 px-6 py-5 text-sm leading-relaxed text-slate-600 dark:border-slate-800 dark:bg-slate-900/40 dark:text-slate-300"
        >
          {FOUNDRY_LOADING_TEXT}
        </div>
      ) : (
        <div data-nonlinear-foundry-panel={tab} role="tabpanel">
          {tab === "multiscale_coupling" ? (
            <CouplingTab section={props.model.coupling} />
          ) : tab === "workspace_workbench_ranks" ? (
            <RankingsTab section={props.model.rankings} />
          ) : (
            <LearningTab section={props.model.learning} />
          )}
        </div>
      )}

      <p data-nonlinear-foundry-footer className="text-xs leading-relaxed text-slate-400 dark:text-slate-500">{FOUNDRY_HONESTY_FOOTER}</p>
    </section>
  );
}

export function NonlinearFoundryStudioMount() {
  const [model, setModel] = useState<NonlinearFoundryStudioModel | null>(null);
  const [status, setStatus] = useState<"loading" | "ready" | "unavailable">("loading");

  useEffect(() => {
    const controller = new AbortController();
    let active = true;

    async function load(): Promise<void> {
      setStatus("loading");
      try {
        const res = await fetch(NONLINEAR_FOUNDRY_API_ROUTE, {
          cache: NONLINEAR_FOUNDRY_FETCH_CACHE,
          signal: controller.signal,
        });
        let body: unknown = null;
        try {
          body = (await res.json()) as unknown;
        } catch {
          body = null;
        }
        if (!active) return;
        const read = readNonlinearFoundryApiResponse(res.ok, body);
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

  return <NonlinearFoundryStudioFrame status={status} model={model} />;
}

export default isolateWorkbenchPanel(NonlinearFoundryStudioMount);
