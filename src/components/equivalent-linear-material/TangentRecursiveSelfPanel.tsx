"use client";

/**
 * M445 - Tangent-Accelerated Recursive self() Panel.
 * PR 18 of 20 in the M428-M447 Equivalent-Linear & Tangent-Modulus Virtual Material Engine
 * sequential additive rollout (Pass 4: Calm Equivalent-Linear Studio & Convergence Gate).
 *
 * A calm, premium "use client" view of the tangent-accelerated recursive self() trajectory
 * T_0 -> T_5, the verified rollbacks along that trajectory, and the SHA-256 Merkle lineage root.
 *
 * Until a confirmed record is supplied, every epoch reads "Pending", no decision or figure is shown,
 * and the Merkle root reads "Pending". When a record is supplied it is validated fail-closed:
 *   - T_0 is the baseline incumbent,
 *   - a promoted epoch must be marked verified on CPU_LIVE,
 *   - a rollback decision must be marked as a rollback, and a non-rollback decision must not be,
 *   - a pending epoch or lineage carries no decision, figure, or root.
 *
 * Browser safety: imports only React. The self() trajectory is SIMULATION_ONLY decision evidence
 * verified against CPU_LIVE; it cannot override the CPU gate.
 *
 * Fail-closed: invalid, tampered, dishonest, override, or inconsistent data renders only a calm
 * unavailable card with no figures, plus the honesty footer.
 */

import { useId, useState } from "react";

export const M445_MILESTONE = "M445" as const;
export const M445_CONTRACT = "aethel.equivalent-linear-material.m445-tangent-recursive-self-panel/1" as const;
export const M445_PR_POSITION = "PR 18 of 20 (M428-M447 Equivalent-Linear & Tangent-Modulus Virtual Material Engine)" as const;
export const M445_SECTION = "tangentRecursiveSelf" as const;

export const SELF_HONESTY_FOOTER =
  "CPU_LIVE sole live substrate · Virtual Silicon SIMULATION_ONLY · canOverrideCpuGate: false · Acquisition gate LOCKED (0 of 5) · Customer savings UNMEASURED_UNTIL_CUSTOMER_RUN · Physical board: needs real board" as const;

export const SELF_EYEBROW = "Compute / Silicon · Equivalent-Linear Virtual Material" as const;
export const SELF_HEADLINE = "Each self() step is kept only when CPU_LIVE verifies a joint gain." as const;
export const SELF_SUBLINE =
  "The tangent-accelerated recursive self() trajectory from T_0 to T_5, with verified rollbacks and the Merkle lineage root. Steps appear only once a confirmed record is available." as const;
export const SELF_BADGE = "Recursive self() · SIMULATION_ONLY · verified on CPU_LIVE" as const;
export const PENDING_LABEL = "Pending" as const;
export const DRAWER_LABEL = "Inspect decision rules and evidence boundaries" as const;
export const UNAVAILABLE_TITLE = "Recursive self() view unavailable" as const;
export const UNAVAILABLE_BODY =
  "The recursive self() record could not be confirmed, so no epochs, decisions, or lineage root are shown. Refresh the studio view, or return once a confirmed record is available." as const;
export const LOADING_TITLE = "Loading recursive self() view" as const;
export const LOADING_BODY = "The recursive self() record is being retrieved. Figures appear only after it is confirmed." as const;

export const EPOCH_IDS = ["T_0", "T_1", "T_2", "T_3", "T_4", "T_5"] as const;
export type EpochId = (typeof EPOCH_IDS)[number];

export const RECORD_STATUSES = ["PENDING_OPEN_PR", "RECORDED"] as const;
export type RecordStatus = (typeof RECORD_STATUSES)[number];

export const EPOCH_DECISIONS = [
  "BASELINE_INCUMBENT",
  "PROMOTED_VERIFIED_JOINT_GAIN",
  "ROLLED_BACK_REGRESSION",
  "ROLLED_BACK_NO_STRICT_JOINT_GAIN",
] as const;
export type EpochDecision = (typeof EPOCH_DECISIONS)[number];

export const DECISION_LABELS: Readonly<Record<EpochDecision, string>> = Object.freeze({
  BASELINE_INCUMBENT: "Baseline incumbent",
  PROMOTED_VERIFIED_JOINT_GAIN: "Promoted · verified joint gain",
  ROLLED_BACK_REGRESSION: "Rolled back · regression",
  ROLLED_BACK_NO_STRICT_JOINT_GAIN: "Rolled back · no strict joint gain",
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

export interface EpochView {
  readonly epochId: EpochId;
  readonly status: RecordStatus;
  readonly candidate: string | null;
  readonly decision: EpochDecision | null;
  readonly verifiedOnCpuLive: boolean | null;
  readonly rolledBack: boolean | null;
  readonly heldOutRmse: number | null;
}

export interface LineageView {
  readonly status: RecordStatus;
  readonly merkleRootSha256: string | null;
  readonly leafCount: number | null;
}

export interface SelfBoundariesView {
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

export interface TangentRecursiveSelfViewModel {
  readonly contract: typeof M445_CONTRACT;
  readonly section: typeof M445_SECTION;
  readonly substrate: "CPU_LIVE";
  readonly epochs: readonly EpochView[];
  readonly lineage: LineageView;
  readonly boundaries: SelfBoundariesView;
}

export type SelfRejectionCode =
  | "REJECTED_MISSING_DATA"
  | "REJECTED_MALFORMED_DATA"
  | "REJECTED_UNKNOWN_CONTRACT"
  | "REJECTED_FABRICATED_SUBSTRATE"
  | "REJECTED_NON_CPU_LIVE_SUBSTRATE"
  | "REJECTED_SIMULATION_OVERRIDE_FORBIDDEN"
  | "REJECTED_BOUNDARY_DISHONEST"
  | "REJECTED_ACHIEVED_SAVINGS_CLAIM"
  | "REJECTED_EPOCH_SET_ALTERED"
  | "REJECTED_STATUS_INVALID"
  | "REJECTED_PENDING_WITH_FIGURES"
  | "REJECTED_RECORDED_WITHOUT_DECISION"
  | "REJECTED_DECISION_INVALID"
  | "REJECTED_BASELINE_MISPLACED"
  | "REJECTED_UNVERIFIED_PROMOTION"
  | "REJECTED_ROLLBACK_INCONSISTENT"
  | "REJECTED_NON_FINITE_NUMBER"
  | "REJECTED_MERKLE_ROOT_INVALID"
  | "REJECTED_LINEAGE_INCONSISTENT";

export type SelfValidation =
  | { readonly ok: true; readonly viewModel: TangentRecursiveSelfViewModel }
  | { readonly ok: false; readonly code: SelfRejectionCode; readonly detail: string };

function pendingEpoch(epochId: EpochId): EpochView {
  return Object.freeze({ epochId, status: "PENDING_OPEN_PR", candidate: null, decision: null, verifiedOnCpuLive: null, rolledBack: null, heldOutRmse: null });
}

export const M445_REFERENCE_VIEW_MODEL: TangentRecursiveSelfViewModel = Object.freeze({
  contract: M445_CONTRACT,
  section: M445_SECTION,
  substrate: "CPU_LIVE",
  epochs: Object.freeze(EPOCH_IDS.map((id) => pendingEpoch(id))),
  lineage: Object.freeze({ status: "PENDING_OPEN_PR", merkleRootSha256: null, leafCount: null }),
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

function reject(code: SelfRejectionCode, detail: string): SelfValidation {
  return { ok: false, code, detail };
}

function containsFabricatedLabel(value: unknown, depth = 0): boolean {
  if (depth > 8) return false;
  if (typeof value === "string") return FABRICATED_SUBSTRATE_LABELS.includes(value);
  if (Array.isArray(value)) return value.some((v) => containsFabricatedLabel(v, depth + 1));
  if (isRecord(value)) return Object.values(value).some((v) => containsFabricatedLabel(v, depth + 1));
  return false;
}

function absent(value: unknown): boolean {
  return value === null || value === undefined;
}

function isDecision(value: unknown): value is EpochDecision {
  return typeof value === "string" && (EPOCH_DECISIONS as readonly string[]).includes(value);
}

export function isRollbackDecision(decision: EpochDecision): boolean {
  return decision === "ROLLED_BACK_REGRESSION" || decision === "ROLLED_BACK_NO_STRICT_JOINT_GAIN";
}

function isSha256(value: unknown): value is string {
  return typeof value === "string" && /^[0-9a-f]{64}$/.test(value);
}

export function validateTangentRecursiveSelfViewModel(input: unknown): SelfValidation {
  try {
    if (input === undefined || input === null) return reject("REJECTED_MISSING_DATA", "view model missing");
    if (!isRecord(input)) return reject("REJECTED_MALFORMED_DATA", "view model is not an object");
    if (containsFabricatedLabel(input)) return reject("REJECTED_FABRICATED_SUBSTRATE", "fabricated substrate label present");
    if (input.contract !== M445_CONTRACT || input.section !== M445_SECTION) return reject("REJECTED_UNKNOWN_CONTRACT", "contract mismatch");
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
      b.equivalentLinearModelStatus !== "SIMULATION_ONLY" ||
      b.noExternalCeilingAssumed !== true ||
      b.promotionRule !== "PROMOTE_ONLY_IF_BEATS_PURE_LINEAR_AND_GLOBAL_NONLINEAR" ||
      b.acquisitionGateStatus !== "LOCKED_0_OF_5" ||
      b.customerSavingsStatus !== "UNMEASURED_UNTIL_CUSTOMER_RUN" ||
      b.physicalBoardStatus !== "needs real board"
    ) {
      return reject("REJECTED_BOUNDARY_DISHONEST", "honesty boundaries missing or altered");
    }

    if (!Array.isArray(input.epochs) || input.epochs.length !== EPOCH_IDS.length) return reject("REJECTED_EPOCH_SET_ALTERED", "epoch list invalid");
    const epochs: EpochView[] = [];
    for (let i = 0; i < EPOCH_IDS.length; i += 1) {
      const e: unknown = input.epochs[i];
      if (!isRecord(e) || e.epochId !== EPOCH_IDS[i]) return reject("REJECTED_EPOCH_SET_ALTERED", "epoch id or order invalid");
      if (e.status === "PENDING_OPEN_PR") {
        if (!absent(e.candidate) || !absent(e.decision) || !absent(e.verifiedOnCpuLive) || !absent(e.rolledBack) || !absent(e.heldOutRmse)) {
          return reject("REJECTED_PENDING_WITH_FIGURES", EPOCH_IDS[i] + " pending epoch carries a decision or figure");
        }
        epochs.push(pendingEpoch(EPOCH_IDS[i]));
        continue;
      }
      if (e.status !== "RECORDED") return reject("REJECTED_STATUS_INVALID", EPOCH_IDS[i] + " status invalid");
      if (absent(e.decision)) return reject("REJECTED_RECORDED_WITHOUT_DECISION", EPOCH_IDS[i] + " recorded epoch lacks a decision");
      if (!isDecision(e.decision)) return reject("REJECTED_DECISION_INVALID", EPOCH_IDS[i] + " decision invalid");
      if (typeof e.candidate !== "string" || e.candidate.length === 0 || e.candidate.length > 80) return reject("REJECTED_MALFORMED_DATA", EPOCH_IDS[i] + " candidate invalid");
      if (typeof e.verifiedOnCpuLive !== "boolean" || typeof e.rolledBack !== "boolean") return reject("REJECTED_MALFORMED_DATA", EPOCH_IDS[i] + " verification flags invalid");
      if (i === 0 && e.decision !== "BASELINE_INCUMBENT") return reject("REJECTED_BASELINE_MISPLACED", "T_0 must be the baseline incumbent");
      if (i > 0 && e.decision === "BASELINE_INCUMBENT") return reject("REJECTED_BASELINE_MISPLACED", EPOCH_IDS[i] + " cannot be the baseline incumbent");
      if (e.decision === "PROMOTED_VERIFIED_JOINT_GAIN" && e.verifiedOnCpuLive !== true) return reject("REJECTED_UNVERIFIED_PROMOTION", EPOCH_IDS[i] + " promotion not verified on CPU_LIVE");
      if (e.rolledBack !== isRollbackDecision(e.decision)) return reject("REJECTED_ROLLBACK_INCONSISTENT", EPOCH_IDS[i] + " rollback flag inconsistent with decision");
      let rmse: number | null = null;
      if (!absent(e.heldOutRmse)) {
        if (typeof e.heldOutRmse !== "number" || !Number.isFinite(e.heldOutRmse) || e.heldOutRmse < 0) return reject("REJECTED_NON_FINITE_NUMBER", EPOCH_IDS[i] + " held-out RMSE invalid");
        rmse = e.heldOutRmse;
      }
      epochs.push({
        epochId: EPOCH_IDS[i],
        status: "RECORDED",
        candidate: e.candidate,
        decision: e.decision,
        verifiedOnCpuLive: e.verifiedOnCpuLive,
        rolledBack: e.rolledBack,
        heldOutRmse: rmse,
      });
    }

    const l = input.lineage;
    if (!isRecord(l)) return reject("REJECTED_MALFORMED_DATA", "lineage missing");
    let lineage: LineageView;
    if (l.status === "PENDING_OPEN_PR") {
      if (!absent(l.merkleRootSha256) || !absent(l.leafCount)) return reject("REJECTED_PENDING_WITH_FIGURES", "pending lineage carries a root");
      lineage = { status: "PENDING_OPEN_PR", merkleRootSha256: null, leafCount: null };
    } else if (l.status === "RECORDED") {
      if (!isSha256(l.merkleRootSha256)) return reject("REJECTED_MERKLE_ROOT_INVALID", "Merkle root is not a lowercase SHA-256 hex digest");
      if (typeof l.leafCount !== "number" || !Number.isInteger(l.leafCount) || l.leafCount < 1 || l.leafCount > 1024) return reject("REJECTED_LINEAGE_INCONSISTENT", "leaf count invalid");
      lineage = { status: "RECORDED", merkleRootSha256: l.merkleRootSha256, leafCount: l.leafCount };
    } else {
      return reject("REJECTED_STATUS_INVALID", "lineage status invalid");
    }

    return {
      ok: true,
      viewModel: { contract: M445_CONTRACT, section: M445_SECTION, substrate: "CPU_LIVE", epochs, lineage, boundaries: M445_REFERENCE_VIEW_MODEL.boundaries },
    };
  } catch {
    return reject("REJECTED_MALFORMED_DATA", "view model could not be read");
  }
}

export interface TangentRecursiveSelfPanelProps {
  readonly viewModel?: unknown;
  readonly loading?: boolean;
  readonly error?: boolean;
  readonly defaultDrawerExpanded?: boolean;
  readonly showHonestyFooter?: boolean;
}

function HonestyFooter() {
  return (
    <p data-m445-footer className="text-xs leading-relaxed text-slate-400 dark:text-slate-500">
      {SELF_HONESTY_FOOTER}
    </p>
  );
}

function UnavailableCard(props: { readonly loading: boolean }) {
  return (
    <section
      data-m445-self-panel
      data-m445-state={props.loading ? "loading" : "unavailable"}
      className="space-y-6 rounded-3xl border border-slate-200 bg-white p-6 sm:p-8 dark:border-slate-800 dark:bg-slate-950"
    >
      <p className="text-[11px] font-medium uppercase tracking-wider text-slate-400 dark:text-slate-500">{SELF_EYEBROW}</p>
      <div
        data-m445-banner={props.loading ? "loading" : "unavailable"}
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

function decisionTone(decision: EpochDecision | null): string {
  if (decision === "PROMOTED_VERIFIED_JOINT_GAIN") return "text-emerald-700 dark:text-emerald-300";
  if (decision !== null && isRollbackDecision(decision)) return "text-amber-700 dark:text-amber-300";
  if (decision === null) return "text-slate-400 dark:text-slate-500";
  return "text-slate-700 dark:text-slate-200";
}

export function TangentRecursiveSelfPanel(props: TangentRecursiveSelfPanelProps) {
  const { viewModel, loading, error, defaultDrawerExpanded, showHonestyFooter } = props;
  const titleId = useId();
  const drawerId = useId();
  const [drawerExpanded, setDrawerExpanded] = useState<boolean>(defaultDrawerExpanded === true);

  if (loading === true) return <UnavailableCard loading={true} />;
  if (error === true) return <UnavailableCard loading={false} />;
  const candidate = viewModel === undefined ? M445_REFERENCE_VIEW_MODEL : viewModel;
  const validation = validateTangentRecursiveSelfViewModel(candidate);
  if (!validation.ok) return <UnavailableCard loading={false} />;

  const vm = validation.viewModel;
  const showFooter = showHonestyFooter !== false;
  const recorded = vm.epochs.filter((e) => e.status === "RECORDED");
  const promoted = recorded.filter((e) => e.decision === "PROMOTED_VERIFIED_JOINT_GAIN").length;
  const rolledBack = recorded.filter((e) => e.rolledBack === true).length;
  const pending = vm.epochs.length - recorded.length;

  return (
    <section
      data-m445-self-panel
      data-m445-state="ready"
      data-evidence-only="true"
      aria-labelledby={titleId}
      className="space-y-8 rounded-3xl border border-slate-200 bg-white p-6 sm:p-10 dark:border-slate-800 dark:bg-slate-950"
    >
      <header className="flex flex-wrap items-start justify-between gap-4">
        <div className="max-w-2xl space-y-2">
          <p className="text-[11px] font-medium uppercase tracking-wider text-slate-400 dark:text-slate-500">{SELF_EYEBROW}</p>
          <h2 id={titleId} className="text-2xl font-medium tracking-tight text-slate-900 dark:text-slate-50">
            {SELF_HEADLINE}
          </h2>
          <p className="text-sm leading-relaxed text-slate-500 dark:text-slate-400">{SELF_SUBLINE}</p>
        </div>
        <span data-m445-badge className="inline-flex items-center rounded-full border border-slate-300 bg-white px-3 py-1 text-[11px] font-medium tracking-wide text-slate-700 dark:border-slate-600 dark:bg-slate-950 dark:text-slate-200">
          {SELF_BADGE}
        </span>
      </header>

      <div className="grid gap-4 sm:grid-cols-3">
        <div className="rounded-2xl bg-slate-50 p-4 dark:bg-slate-900/40">
          <p className="text-xs text-slate-500 dark:text-slate-400">Promoted steps</p>
          <p data-m445-promoted className="mt-1 font-mono text-2xl text-slate-900 dark:text-slate-50">{recorded.length === 0 ? PENDING_LABEL : String(promoted)}</p>
        </div>
        <div className="rounded-2xl bg-slate-50 p-4 dark:bg-slate-900/40">
          <p className="text-xs text-slate-500 dark:text-slate-400">Verified rollbacks</p>
          <p data-m445-rollbacks className="mt-1 font-mono text-2xl text-slate-900 dark:text-slate-50">{recorded.length === 0 ? PENDING_LABEL : String(rolledBack)}</p>
        </div>
        <div className="rounded-2xl bg-slate-50 p-4 dark:bg-slate-900/40">
          <p className="text-xs text-slate-500 dark:text-slate-400">Epochs pending</p>
          <p data-m445-pending className="mt-1 font-mono text-2xl text-slate-900 dark:text-slate-50">{String(pending)}</p>
        </div>
      </div>

      <ol data-m445-epochs className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
        {vm.epochs.map((e) => (
          <li key={e.epochId} data-m445-epoch={e.epochId} data-m445-epoch-status={e.status} className="rounded-2xl border border-slate-200 p-5 dark:border-slate-800">
            <div className="flex items-baseline justify-between gap-2">
              <p className="font-mono text-sm font-medium text-slate-800 dark:text-slate-100">{e.epochId}</p>
              <p className="text-[11px] tracking-wide text-slate-400 dark:text-slate-500">{e.status === "RECORDED" ? "Recorded" : PENDING_LABEL}</p>
            </div>
            <p data-m445-decision={e.decision ?? "PENDING"} className={"mt-2 text-sm " + decisionTone(e.decision)}>
              {e.decision === null ? PENDING_LABEL : DECISION_LABELS[e.decision]}
            </p>
            <dl className="mt-3 space-y-1 text-xs">
              <div className="flex justify-between gap-3">
                <dt className="text-slate-500 dark:text-slate-400">Candidate</dt>
                <dd data-m445-candidate={e.epochId} className="break-all text-right font-mono text-slate-700 dark:text-slate-200">{e.candidate ?? PENDING_LABEL}</dd>
              </div>
              <div className="flex justify-between gap-3">
                <dt className="text-slate-500 dark:text-slate-400">Held-out RMSE</dt>
                <dd data-m445-rmse={e.epochId} className="text-right font-mono text-slate-700 dark:text-slate-200">{e.heldOutRmse === null ? PENDING_LABEL : e.heldOutRmse.toFixed(4)}</dd>
              </div>
            </dl>
          </li>
        ))}
      </ol>

      <div data-m445-lineage={vm.lineage.status} className="flex flex-wrap items-baseline justify-between gap-3 rounded-2xl bg-slate-50 px-5 py-4 dark:bg-slate-900/40">
        <p className="text-sm text-slate-600 dark:text-slate-300">Merkle lineage root</p>
        <p data-m445-merkle className="break-all font-mono text-xs text-slate-800 dark:text-slate-100">
          {vm.lineage.merkleRootSha256 ?? PENDING_LABEL}
          {vm.lineage.leafCount === null ? "" : " · " + String(vm.lineage.leafCount) + " leaves"}
        </p>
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
          <div id={drawerId} data-m445-drawer className="border-t border-slate-200 px-5 py-4 dark:border-slate-800">
            <dl className="divide-y divide-slate-100 text-xs dark:divide-slate-800/80">
              {[
                ["Trajectory", "Tangent-accelerated recursive self() T_0 -> T_5"],
                ["Baseline", "T_0 is the baseline incumbent"],
                ["Promotion", "A step is promoted only with a joint gain verified on CPU_LIVE"],
                ["Rollback", "Regressions and steps without a strict joint gain are rolled back and preserved"],
                ["Lineage", "SHA-256 Merkle root over the recorded evidence leaves"],
                ["Equivalent-linear model", "SIMULATION_ONLY · promoted only if it beats pure linear and global nonlinear"],
                ["Benchmark ceiling", "noExternalCeilingAssumed: true"],
                ["Live execution substrate", "CPU_LIVE sole live substrate"],
                ["Virtual Silicon", "SIMULATION_ONLY · canOverrideCpuGate: false"],
                ["Acquisition gate", "Acquisition gate LOCKED (0 of 5)"],
                ["Customer savings", vm.boundaries.customerSavingsStatus],
                ["Physical board", "Physical board: needs real board"],
              ].map(([label, value]) => (
                <div key={label} data-m445-drawer-row={label} className="flex flex-wrap items-baseline justify-between gap-3 py-2.5">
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

export default TangentRecursiveSelfPanel;
