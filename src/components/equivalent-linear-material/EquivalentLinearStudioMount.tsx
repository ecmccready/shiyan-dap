"use client";

/**
 * M446 - Equivalent-Linear Studio Mount and dedicated /workbench/equivalent-linear route.
 * PR 19 of 20 in the M428-M447 Equivalent-Linear & Tangent-Modulus Virtual Material Engine
 * sequential additive rollout (Pass 4: Calm Equivalent-Linear Studio & Convergence Gate).
 *
 * Browser-safe "use client" mount. Imports only React, so it compiles against origin/main without
 * importing any unmerged panel or API module. It does not touch src/app/workbench/page.tsx; it is
 * mounted by the dedicated route src/app/workbench/equivalent-linear/page.tsx.
 *
 * On mount it reads the read-only Studio API:
 *   GET /api/v1/orchestrator/equivalent-linear-material
 * with cache: "no-store" and an AbortController. The body is validated fail-closed by
 * validateEquivalentLinearStudioPayload before any figure renders.
 *
 * The server-rendered frame is the calm loading state with three tabs and zero figures.
 * On any non-200 (including the route not yet being deployed), network error, or invalid payload,
 * the mount renders only the calm no-number "Equivalent-linear studio unavailable" banner.
 *
 * Honesty: CPU_LIVE is the sole live customer execution substrate. The equivalent-linear virtual
 * material model is SIMULATION_ONLY (canOverrideCpuGate: false). The acquisition gate stays
 * LOCKED (0 of 5). Customer savings remain UNMEASURED_UNTIL_CUSTOMER_RUN.
 */

import { useEffect, useId, useState } from "react";

export const M446_MILESTONE = "M446" as const;
export const M446_CONTRACT = "aethel.equivalent-linear-material.m446-equivalent-linear-studio-route/1" as const;
export const M446_PR_POSITION = "PR 19 of 20 (M428-M447 Equivalent-Linear & Tangent-Modulus Virtual Material Engine)" as const;
export const M446_ROUTE_PATH = "/workbench/equivalent-linear" as const;

export const EL_API_ROUTE = "/api/v1/orchestrator/equivalent-linear-material" as const;
export const EL_FETCH_CACHE = "no-store" as const;
export const EL_PAYLOAD_CONTRACT = "aethel.equivalent-linear-material.m442-equivalent-linear-material-studio-api/1" as const;

export const EL_EYEBROW = "Compute / Silicon · Equivalent-Linear Studio" as const;
export const EL_HEADLINE = "Linear where it holds. Nonlinear only where the curve bends." as const;
export const EL_SUBLINE =
  "Piecewise-linear regimes and secant modulus, the three-way held-out scoreboard, and the tangent-accelerated self() trajectory, shown only from a confirmed read-only record." as const;
export const EL_UNAVAILABLE_TITLE = "Equivalent-linear studio unavailable" as const;
export const EL_UNAVAILABLE_BODY =
  "The equivalent-linear record could not be confirmed, so no regimes, scores, or self() steps are shown. Refresh the studio view, or return once the read-only record is available." as const;
export const EL_LOADING_TEXT = "Loading the equivalent-linear studio." as const;
export const EL_HONESTY_FOOTER =
  "CPU_LIVE sole live substrate · Virtual Silicon SIMULATION_ONLY · canOverrideCpuGate: false · Acquisition gate LOCKED (0 of 5) · Customer savings UNMEASURED_UNTIL_CUSTOMER_RUN · Physical board: needs real board" as const;
export const SIMULATION_BADGE = "Equivalent-linear model · SIMULATION_ONLY · calibrated from CPU_LIVE" as const;
export const PENDING_LABEL = "Pending" as const;

export const EL_TABS = ["material", "scoreboard", "recursive_self"] as const;
export type ElTab = (typeof EL_TABS)[number];

export const EL_TAB_LABELS: Readonly<Record<ElTab, string>> = Object.freeze({
  material: "Piecewise & secant",
  scoreboard: "Three-way scoreboard",
  recursive_self: "Recursive self()",
});

export const MATERIAL_CLASSES = ["matrix-mult", "memory-hierarchy", "interconnect-network", "llm-inference-runtime"] as const;
export type MaterialClassId = (typeof MATERIAL_CLASSES)[number];

export const SCORE_ROW_IDS = ["ALL_HELD_OUT_INTERIOR", "matrix-mult", "memory-hierarchy", "interconnect-network", "llm-inference-runtime"] as const;
export type ScoreRowId = (typeof SCORE_ROW_IDS)[number];

export const EPOCH_IDS = ["T_0", "T_1", "T_2", "T_3", "T_4", "T_5"] as const;
export type EpochId = (typeof EPOCH_IDS)[number];

export const EPOCH_DECISIONS = [
  "BASELINE_INCUMBENT",
  "PROMOTED_VERIFIED_JOINT_GAIN",
  "ROLLED_BACK_REGRESSION",
  "ROLLED_BACK_NO_STRICT_JOINT_GAIN",
] as const;
export type EpochDecision = (typeof EPOCH_DECISIONS)[number];

export type RecordStatus = "RECORDED" | "PENDING_OPEN_PR";
export type PromotionBadge = "PROMOTED" | "NOT_PROMOTED" | "PENDING";

const TOLERANCE = 1e-9;

export interface MaterialClassModel {
  readonly classId: MaterialClassId;
  readonly status: RecordStatus;
  readonly kneeCount: number | null;
  readonly regimeCount: number | null;
  readonly secantEffectiveModulus: number | null;
  readonly localTangentRadius: number | null;
}

export interface ScoreRowModel {
  readonly rowId: ScoreRowId;
  readonly pureLinearRmse: number;
  readonly globalNonlinearRmse: number;
  readonly equivalentLinearStatus: RecordStatus;
  readonly equivalentLinearRmse: number | null;
  readonly promotionBadge: PromotionBadge;
}

export interface EpochModel {
  readonly epochId: EpochId;
  readonly status: RecordStatus;
  readonly decision: EpochDecision | null;
}

export interface EquivalentLinearStudioModel {
  readonly material: readonly MaterialClassModel[];
  readonly scoreboard: readonly ScoreRowModel[];
  readonly epochs: readonly EpochModel[];
  readonly lineageStatus: RecordStatus;
  readonly merkleRootSha256: string | null;
}

export type ElRejectionCode =
  | "REJECTED_NON_200"
  | "REJECTED_MISSING_DATA"
  | "REJECTED_MALFORMED_DATA"
  | "REJECTED_UNKNOWN_CONTRACT"
  | "REJECTED_BOUNDARY_DISHONEST"
  | "REJECTED_SIMULATION_OVERRIDE_FORBIDDEN"
  | "REJECTED_SECTION_INVALID"
  | "REJECTED_PENDING_WITH_FIGURES"
  | "REJECTED_UNSUPPORTED_PROMOTION"
  | "REJECTED_ROLLBACK_INCONSISTENT";

export type ElValidation =
  | { readonly ok: true; readonly model: EquivalentLinearStudioModel }
  | { readonly ok: false; readonly code: ElRejectionCode; readonly detail: string };

function isRecord(value: unknown): value is Record<string, unknown> {
  return value !== null && typeof value === "object" && !Array.isArray(value);
}

function finite(value: unknown): value is number {
  return typeof value === "number" && Number.isFinite(value);
}

function absent(value: unknown): boolean {
  return value === null || value === undefined;
}

function isSha(value: unknown): value is string {
  return typeof value === "string" && /^[0-9a-f]{64}$/.test(value);
}

function reject(code: ElRejectionCode, detail: string): ElValidation {
  return { ok: false, code, detail };
}

export function promotionFromFigures(equivalentLinear: number, pureLinear: number, globalNonlinear: number): "PROMOTED" | "NOT_PROMOTED" {
  return equivalentLinear < pureLinear - TOLERANCE && equivalentLinear < globalNonlinear - TOLERANCE ? "PROMOTED" : "NOT_PROMOTED";
}

function isDecision(value: unknown): value is EpochDecision {
  return typeof value === "string" && (EPOCH_DECISIONS as readonly string[]).includes(value);
}

function isRollback(decision: EpochDecision): boolean {
  return decision === "ROLLED_BACK_REGRESSION" || decision === "ROLLED_BACK_NO_STRICT_JOINT_GAIN";
}

/**
 * Expected payload (M442 contract aethel.equivalent-linear-material.m442-equivalent-linear-material-studio-api/1):
 * {
 *   ok: true, contract,
 *   boundaries: { liveExecutionSubstrate: "CPU_LIVE", virtualSiliconStatus: "SIMULATION_ONLY", canOverrideCpuGate: false,
 *     acquisitionGateStatus: "LOCKED_0_OF_5", customerSavingsStatus: "UNMEASURED_UNTIL_CUSTOMER_RUN",
 *     physicalBoardStatus: "needs real board", noExternalCeilingAssumed: true },
 *   material: { classes: [{ classId, status: "RECORDED" | "PENDING_OPEN_PR", kneeCount, regimeCount,
 *     secantEffectiveModulus, localTangentRadius }] },
 *   scoreboard: { rows: [{ rowId, pureLinearRmse, globalNonlinearRmse, equivalentLinearStatus,
 *     equivalentLinearRmse: number | null, promotionBadge: "PROMOTED" | "NOT_PROMOTED" | "PENDING" }] },
 *   recursiveSelf: { epochs: [{ epochId, status, decision: EpochDecision | null }],
 *     lineageStatus, merkleRootSha256: string | null }
 * }
 * Any other shape fails closed to the unavailable banner.
 */
export function validateEquivalentLinearStudioPayload(payload: unknown): ElValidation {
  try {
    if (payload === undefined || payload === null) return reject("REJECTED_MISSING_DATA", "payload missing");
    if (!isRecord(payload)) return reject("REJECTED_MALFORMED_DATA", "payload is not an object");
    if (payload.ok !== true) return reject("REJECTED_MALFORMED_DATA", "payload not ok");
    if (payload.contract !== EL_PAYLOAD_CONTRACT) return reject("REJECTED_UNKNOWN_CONTRACT", "contract mismatch");

    const b = payload.boundaries;
    if (!isRecord(b)) return reject("REJECTED_BOUNDARY_DISHONEST", "boundaries missing");
    if (b.canOverrideCpuGate !== false) return reject("REJECTED_SIMULATION_OVERRIDE_FORBIDDEN", "canOverrideCpuGate must be false");
    if (
      b.liveExecutionSubstrate !== "CPU_LIVE" ||
      b.virtualSiliconStatus !== "SIMULATION_ONLY" ||
      b.acquisitionGateStatus !== "LOCKED_0_OF_5" ||
      b.customerSavingsStatus !== "UNMEASURED_UNTIL_CUSTOMER_RUN" ||
      b.physicalBoardStatus !== "needs real board" ||
      b.noExternalCeilingAssumed !== true
    ) {
      return reject("REJECTED_BOUNDARY_DISHONEST", "honesty boundaries missing or altered");
    }

    const mat = payload.material;
    if (!isRecord(mat) || !Array.isArray(mat.classes) || mat.classes.length !== MATERIAL_CLASSES.length) return reject("REJECTED_SECTION_INVALID", "material section invalid");
    const material: MaterialClassModel[] = [];
    for (let i = 0; i < MATERIAL_CLASSES.length; i += 1) {
      const c: unknown = mat.classes[i];
      if (!isRecord(c) || c.classId !== MATERIAL_CLASSES[i]) return reject("REJECTED_SECTION_INVALID", "material class order invalid");
      if (c.status === "PENDING_OPEN_PR") {
        if (!absent(c.kneeCount) || !absent(c.regimeCount) || !absent(c.secantEffectiveModulus) || !absent(c.localTangentRadius)) {
          return reject("REJECTED_PENDING_WITH_FIGURES", "pending material class carries figures");
        }
        material.push({ classId: MATERIAL_CLASSES[i], status: "PENDING_OPEN_PR", kneeCount: null, regimeCount: null, secantEffectiveModulus: null, localTangentRadius: null });
      } else if (c.status === "RECORDED") {
        if (typeof c.kneeCount !== "number" || !Number.isInteger(c.kneeCount) || c.kneeCount < 0) return reject("REJECTED_SECTION_INVALID", "knee count invalid");
        if (c.regimeCount !== c.kneeCount + 1) return reject("REJECTED_SECTION_INVALID", "regime count must be knees + 1");
        if (!finite(c.secantEffectiveModulus) || c.secantEffectiveModulus < 0) return reject("REJECTED_SECTION_INVALID", "secant modulus invalid");
        if (!finite(c.localTangentRadius) || c.localTangentRadius < 0) return reject("REJECTED_SECTION_INVALID", "tangent radius invalid");
        material.push({
          classId: MATERIAL_CLASSES[i],
          status: "RECORDED",
          kneeCount: c.kneeCount,
          regimeCount: c.regimeCount,
          secantEffectiveModulus: c.secantEffectiveModulus,
          localTangentRadius: c.localTangentRadius,
        });
      } else {
        return reject("REJECTED_SECTION_INVALID", "material status invalid");
      }
    }

    const sb = payload.scoreboard;
    if (!isRecord(sb) || !Array.isArray(sb.rows) || sb.rows.length !== SCORE_ROW_IDS.length) return reject("REJECTED_SECTION_INVALID", "scoreboard section invalid");
    const scoreboard: ScoreRowModel[] = [];
    for (let i = 0; i < SCORE_ROW_IDS.length; i += 1) {
      const r: unknown = sb.rows[i];
      if (!isRecord(r) || r.rowId !== SCORE_ROW_IDS[i]) return reject("REJECTED_SECTION_INVALID", "scoreboard row order invalid");
      if (!finite(r.pureLinearRmse) || !finite(r.globalNonlinearRmse) || r.pureLinearRmse < 0 || r.globalNonlinearRmse < 0) {
        return reject("REJECTED_SECTION_INVALID", "recorded RMSE invalid");
      }
      if (r.equivalentLinearStatus === "PENDING_OPEN_PR") {
        if (!absent(r.equivalentLinearRmse)) return reject("REJECTED_PENDING_WITH_FIGURES", "pending scoreboard row carries a figure");
        if (r.promotionBadge !== "PENDING") return reject("REJECTED_UNSUPPORTED_PROMOTION", "pending scoreboard row carries a decision");
        scoreboard.push({ rowId: SCORE_ROW_IDS[i], pureLinearRmse: r.pureLinearRmse, globalNonlinearRmse: r.globalNonlinearRmse, equivalentLinearStatus: "PENDING_OPEN_PR", equivalentLinearRmse: null, promotionBadge: "PENDING" });
      } else if (r.equivalentLinearStatus === "RECORDED") {
        if (!finite(r.equivalentLinearRmse) || r.equivalentLinearRmse < 0) return reject("REJECTED_SECTION_INVALID", "equivalent-linear RMSE invalid");
        if (r.promotionBadge !== "PROMOTED" && r.promotionBadge !== "NOT_PROMOTED") return reject("REJECTED_SECTION_INVALID", "promotion badge invalid");
        const earned = promotionFromFigures(r.equivalentLinearRmse, r.pureLinearRmse, r.globalNonlinearRmse);
        if (r.promotionBadge === "PROMOTED" && earned !== "PROMOTED") return reject("REJECTED_UNSUPPORTED_PROMOTION", "claimed promotion not supported by figures");
        scoreboard.push({
          rowId: SCORE_ROW_IDS[i],
          pureLinearRmse: r.pureLinearRmse,
          globalNonlinearRmse: r.globalNonlinearRmse,
          equivalentLinearStatus: "RECORDED",
          equivalentLinearRmse: r.equivalentLinearRmse,
          promotionBadge: r.promotionBadge,
        });
      } else {
        return reject("REJECTED_SECTION_INVALID", "scoreboard status invalid");
      }
    }

    const rs = payload.recursiveSelf;
    if (!isRecord(rs) || !Array.isArray(rs.epochs) || rs.epochs.length !== EPOCH_IDS.length) return reject("REJECTED_SECTION_INVALID", "recursive self section invalid");
    const epochs: EpochModel[] = [];
    for (let i = 0; i < EPOCH_IDS.length; i += 1) {
      const e: unknown = rs.epochs[i];
      if (!isRecord(e) || e.epochId !== EPOCH_IDS[i]) return reject("REJECTED_SECTION_INVALID", "epoch order invalid");
      if (e.status === "PENDING_OPEN_PR") {
        if (!absent(e.decision)) return reject("REJECTED_PENDING_WITH_FIGURES", "pending epoch carries a decision");
        epochs.push({ epochId: EPOCH_IDS[i], status: "PENDING_OPEN_PR", decision: null });
      } else if (e.status === "RECORDED") {
        if (!isDecision(e.decision)) return reject("REJECTED_SECTION_INVALID", "epoch decision invalid");
        if (i === 0 && e.decision !== "BASELINE_INCUMBENT") return reject("REJECTED_SECTION_INVALID", "T_0 must be baseline");
        if (i > 0 && e.decision === "BASELINE_INCUMBENT") return reject("REJECTED_SECTION_INVALID", "baseline misplaced");
        if (e.rolledBack !== undefined && e.rolledBack !== isRollback(e.decision)) return reject("REJECTED_ROLLBACK_INCONSISTENT", "rollback flag inconsistent");
        if (e.decision === "PROMOTED_VERIFIED_JOINT_GAIN" && e.verifiedOnCpuLive === false) return reject("REJECTED_UNSUPPORTED_PROMOTION", "promotion not verified on CPU_LIVE");
        epochs.push({ epochId: EPOCH_IDS[i], status: "RECORDED", decision: e.decision });
      } else {
        return reject("REJECTED_SECTION_INVALID", "epoch status invalid");
      }
    }
    let lineageStatus: RecordStatus;
    let merkleRootSha256: string | null;
    if (rs.lineageStatus === "PENDING_OPEN_PR") {
      if (!absent(rs.merkleRootSha256)) return reject("REJECTED_PENDING_WITH_FIGURES", "pending lineage carries a root");
      lineageStatus = "PENDING_OPEN_PR";
      merkleRootSha256 = null;
    } else if (rs.lineageStatus === "RECORDED") {
      if (!isSha(rs.merkleRootSha256)) return reject("REJECTED_SECTION_INVALID", "Merkle root invalid");
      lineageStatus = "RECORDED";
      merkleRootSha256 = rs.merkleRootSha256;
    } else {
      return reject("REJECTED_SECTION_INVALID", "lineage status invalid");
    }

    return { ok: true, model: { material, scoreboard, epochs, lineageStatus, merkleRootSha256 } };
  } catch {
    return reject("REJECTED_MALFORMED_DATA", "payload could not be read");
  }
}

export function readEquivalentLinearApiResponse(ok: boolean, body: unknown): ElValidation {
  if (!ok) return reject("REJECTED_NON_200", "non-200 response");
  return validateEquivalentLinearStudioPayload(body);
}

export type StudioStatus = "loading" | "ready" | "unavailable";

export interface EquivalentLinearStudioFrameProps {
  readonly status: StudioStatus;
  readonly model: EquivalentLinearStudioModel | null;
  readonly initialTab?: ElTab;
}

function fmt(value: number | null): string {
  return value === null ? PENDING_LABEL : value.toFixed(4);
}

function MaterialTab(props: { readonly rows: readonly MaterialClassModel[] }) {
  return (
    <div data-el-material className="overflow-x-auto rounded-2xl border border-slate-200 dark:border-slate-800">
      <table className="w-full text-sm">
        <thead>
          <tr className="border-b border-slate-200 text-left text-xs text-slate-500 dark:border-slate-800 dark:text-slate-400">
            <th className="px-5 py-3 font-medium">Benchmark class</th>
            <th className="px-5 py-3 text-right font-medium">Yield knees</th>
            <th className="px-5 py-3 text-right font-medium">Regimes</th>
            <th className="px-5 py-3 text-right font-medium">Secant E_eff(X)</th>
            <th className="px-5 py-3 text-right font-medium">Tangent radius</th>
          </tr>
        </thead>
        <tbody className="divide-y divide-slate-100 dark:divide-slate-800/80">
          {props.rows.map((c) => (
            <tr key={c.classId} data-el-material-class={c.classId} data-el-status={c.status}>
              <td className="px-5 py-3 text-slate-800 dark:text-slate-100">{c.classId}</td>
              <td className="px-5 py-3 text-right font-mono text-slate-700 dark:text-slate-200">{c.kneeCount === null ? PENDING_LABEL : String(c.kneeCount)}</td>
              <td className="px-5 py-3 text-right font-mono text-slate-700 dark:text-slate-200">{c.regimeCount === null ? PENDING_LABEL : String(c.regimeCount)}</td>
              <td className="px-5 py-3 text-right font-mono text-slate-700 dark:text-slate-200">{fmt(c.secantEffectiveModulus)}</td>
              <td className="px-5 py-3 text-right font-mono text-slate-700 dark:text-slate-200">{fmt(c.localTangentRadius)}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

function ScoreboardTab(props: { readonly rows: readonly ScoreRowModel[] }) {
  return (
    <div data-el-scoreboard className="overflow-x-auto rounded-2xl border border-slate-200 dark:border-slate-800">
      <table className="w-full text-sm">
        <thead>
          <tr className="border-b border-slate-200 text-left text-xs text-slate-500 dark:border-slate-800 dark:text-slate-400">
            <th className="px-5 py-3 font-medium">Held-out set</th>
            <th className="px-5 py-3 text-right font-medium">Equivalent-linear</th>
            <th className="px-5 py-3 text-right font-medium">Pure linear</th>
            <th className="px-5 py-3 text-right font-medium">Global nonlinear</th>
            <th className="px-5 py-3 font-medium">Promotion</th>
          </tr>
        </thead>
        <tbody className="divide-y divide-slate-100 dark:divide-slate-800/80">
          {props.rows.map((r) => (
            <tr key={r.rowId} data-el-score-row={r.rowId} data-el-status={r.equivalentLinearStatus}>
              <td className="px-5 py-3 text-slate-800 dark:text-slate-100">{r.rowId === "ALL_HELD_OUT_INTERIOR" ? "All held-out interior probes" : r.rowId}</td>
              <td className="px-5 py-3 text-right font-mono text-slate-700 dark:text-slate-200">{fmt(r.equivalentLinearRmse)}</td>
              <td className="px-5 py-3 text-right font-mono text-slate-700 dark:text-slate-200">{fmt(r.pureLinearRmse)}</td>
              <td className="px-5 py-3 text-right font-mono text-slate-700 dark:text-slate-200">{fmt(r.globalNonlinearRmse)}</td>
              <td data-el-promotion={r.promotionBadge} className="px-5 py-3 text-xs text-slate-700 dark:text-slate-200">
                {r.promotionBadge === "PROMOTED" ? "Promoted" : r.promotionBadge === "NOT_PROMOTED" ? "Not promoted" : PENDING_LABEL}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

function SelfTab(props: { readonly model: EquivalentLinearStudioModel }) {
  return (
    <div data-el-self className="space-y-4">
      <ol className="grid gap-3 sm:grid-cols-3 lg:grid-cols-6">
        {props.model.epochs.map((e) => (
          <li key={e.epochId} data-el-epoch={e.epochId} data-el-status={e.status} className="rounded-2xl border border-slate-200 p-4 dark:border-slate-800">
            <p className="font-mono text-sm text-slate-800 dark:text-slate-100">{e.epochId}</p>
            <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">{e.decision === null ? PENDING_LABEL : e.decision.replace(/_/g, " ").toLowerCase()}</p>
          </li>
        ))}
      </ol>
      <div data-el-lineage={props.model.lineageStatus} className="flex flex-wrap items-baseline justify-between gap-3 rounded-2xl bg-slate-50 px-5 py-4 dark:bg-slate-900/40">
        <p className="text-sm text-slate-600 dark:text-slate-300">Merkle lineage root</p>
        <p data-el-merkle className="break-all font-mono text-xs text-slate-800 dark:text-slate-100">{props.model.merkleRootSha256 ?? PENDING_LABEL}</p>
      </div>
    </div>
  );
}

export function EquivalentLinearStudioFrame(props: EquivalentLinearStudioFrameProps) {
  const titleId = useId();
  const [tab, setTab] = useState<ElTab>(props.initialTab ?? "material");
  const ready = props.status === "ready" && props.model !== null;

  return (
    <section
      data-equivalent-linear-studio
      data-el-state={ready ? "ready" : props.status === "loading" ? "loading" : "unavailable"}
      aria-labelledby={titleId}
      className="space-y-8 rounded-3xl border border-slate-200 bg-white p-6 sm:p-10 dark:border-slate-800 dark:bg-slate-950"
    >
      <header className="flex flex-wrap items-start justify-between gap-4">
        <div className="max-w-2xl space-y-2">
          <p className="text-[11px] font-medium uppercase tracking-wider text-slate-400 dark:text-slate-500">{EL_EYEBROW}</p>
          <h2 id={titleId} className="text-2xl font-medium tracking-tight text-slate-900 dark:text-slate-50">{EL_HEADLINE}</h2>
          <p className="text-sm leading-relaxed text-slate-500 dark:text-slate-400">{EL_SUBLINE}</p>
        </div>
        <span data-el-badge className="inline-flex items-center rounded-full border border-slate-300 bg-white px-3 py-1 text-[11px] font-medium tracking-wide text-slate-700 dark:border-slate-600 dark:bg-slate-950 dark:text-slate-200">
          {SIMULATION_BADGE}
        </span>
      </header>

      <div role="tablist" aria-label="Equivalent-linear studio views" className="flex flex-wrap gap-2">
        {EL_TABS.map((t) => (
          <button
            key={t}
            type="button"
            role="tab"
            aria-selected={tab === t}
            data-el-tab={t}
            onClick={() => setTab(t)}
            className={
              "rounded-full border px-4 py-1.5 text-sm " +
              (tab === t
                ? "border-slate-900 bg-slate-900 text-white dark:border-slate-100 dark:bg-slate-100 dark:text-slate-900"
                : "border-slate-200 bg-white text-slate-600 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-300")
            }
          >
            {EL_TAB_LABELS[t]}
          </button>
        ))}
      </div>

      {ready && props.model !== null ? (
        <div data-el-panel={tab} role="tabpanel">
          {tab === "material" ? <MaterialTab rows={props.model.material} /> : tab === "scoreboard" ? <ScoreboardTab rows={props.model.scoreboard} /> : <SelfTab model={props.model} />}
        </div>
      ) : props.status === "loading" ? (
        <div data-el-banner="loading" role="status" className="rounded-2xl border border-slate-200 bg-slate-50 px-6 py-5 text-sm leading-relaxed text-slate-600 dark:border-slate-800 dark:bg-slate-900/40 dark:text-slate-300">
          {EL_LOADING_TEXT}
        </div>
      ) : (
        <div data-el-banner="unavailable" role="status" className="rounded-2xl border border-slate-200 bg-slate-50 px-6 py-5 text-sm leading-relaxed text-slate-600 dark:border-slate-800 dark:bg-slate-900/40 dark:text-slate-300">
          <p className="font-medium text-slate-700 dark:text-slate-200">{EL_UNAVAILABLE_TITLE}</p>
          <p className="mt-1">{EL_UNAVAILABLE_BODY}</p>
        </div>
      )}

      <p data-equivalent-linear-footer className="text-xs leading-relaxed text-slate-400 dark:text-slate-500">{EL_HONESTY_FOOTER}</p>
    </section>
  );
}

export function EquivalentLinearStudioMount() {
  const [model, setModel] = useState<EquivalentLinearStudioModel | null>(null);
  const [status, setStatus] = useState<StudioStatus>("loading");

  useEffect(() => {
    const controller = new AbortController();
    let active = true;

    async function load(): Promise<void> {
      setStatus("loading");
      try {
        const res = await fetch(EL_API_ROUTE, { cache: EL_FETCH_CACHE, signal: controller.signal });
        let body: unknown = null;
        try {
          body = (await res.json()) as unknown;
        } catch {
          body = null;
        }
        if (!active) return;
        const read = readEquivalentLinearApiResponse(res.ok, body);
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

  return <EquivalentLinearStudioFrame status={status} model={model} />;
}

export default EquivalentLinearStudioMount;
