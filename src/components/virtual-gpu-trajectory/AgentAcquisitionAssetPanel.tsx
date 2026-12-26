"use client";

/**
 * M425 - Agent Acquisition Asset Panel.
 * PR 18 of 20 in the M408-M427 Virtual GPU Metrics Trajectory, Internal Gap Closure & Agent-Ready Asset Moat
 * sequential additive rollout (Pass 4: Calm /workbench Virtual GPU Studio & Convergence Gate).
 *
 * A calm, premium "use client" view of the compounding recursive self() trace, the verified playbook,
 * the SHA-256 Merkle lineage, and the agent-ready acquisition dossier status.
 *
 * Recorded on origin/main and shown by default:
 *   - M399 failure-driven recalibration R_0 -> R_4 (2 verified promotions, 2 strict rollbacks,
 *     final interior RMSE 0.2105 vs linear 0.3769).
 *   - M400 7-leaf foundry Merkle root ea520c3f... with 17 preserved failures.
 * The next-sequence compounding self() V_0 -> V_5 (M418), expanded playbook (M419), agent-ready
 * dossier (M420), and unified Merkle lineage (M421) read "Pending" until a confirmed record supplies
 * them. The acquisition gate stays LOCKED (0 of 5) and customer savings stay
 * UNMEASURED_UNTIL_CUSTOMER_RUN.
 *
 * Browser safety: imports only React. scripts/check-m425-agent-acquisition-asset-panel.ts verifies the
 * recorded figures and Merkle root against the live M399 and M400 modules on origin/main.
 *
 * Fail-closed: invalid, tampered, dishonest, override, gate-opening, or inconsistent data renders only
 * a calm unavailable card with no figures, plus the honesty footer.
 */

import { useId, useState } from "react";

export const M425_MILESTONE = "M425" as const;
export const M425_CONTRACT = "aethel.virtual-gpu-trajectory.m425-agent-acquisition-asset-panel/1" as const;
export const M425_PR_POSITION = "PR 18 of 20 (M408-M427 Virtual GPU Metrics Trajectory, Internal Gap Closure & Agent-Ready Asset Moat)" as const;
export const M425_SECTION = "agentAcquisitionAsset" as const;

export const ASSET_HONESTY_FOOTER =
  "CPU_LIVE sole live substrate · Virtual Silicon SIMULATION_ONLY · canOverrideCpuGate: false · Acquisition gate LOCKED (0 of 5) · Customer savings UNMEASURED_UNTIL_CUSTOMER_RUN · Physical board: needs real board" as const;

export const ASSET_EYEBROW = "Compute / Silicon · Agent-Ready Asset" as const;
export const ASSET_HEADLINE = "A verifiable asset that compounds only on verified gains." as const;
export const ASSET_SUBLINE =
  "Recorded recalibration with strict rollbacks, the sealed Merkle lineage, and the acquisition dossier status. Next-sequence compounding steps appear only once confirmed." as const;
export const ASSET_BADGE = "Agent-ready dossier · acquisition gate LOCKED (0 of 5)" as const;
export const PENDING_LABEL = "Pending" as const;
export const DRAWER_LABEL = "Inspect Merkle root and dossier boundaries" as const;
export const UNAVAILABLE_TITLE = "Agent acquisition asset unavailable" as const;
export const UNAVAILABLE_BODY =
  "The acquisition asset record could not be confirmed, so no recalibration, playbook, or lineage figures are shown. Refresh the studio view, or return once a confirmed record is available." as const;
export const LOADING_TITLE = "Loading agent acquisition asset" as const;
export const LOADING_BODY = "The acquisition asset record is being retrieved. Figures appear only after it is confirmed." as const;

export const ASSET_TOLERANCE = 1e-9 as const;

export const RECORDED_DECISIONS = ["BASELINE_INCUMBENT", "PROMOTED_VERIFIED_INTERIOR_GAIN", "ROLLED_BACK_REGRESSION"] as const;
export type RecordedDecision = (typeof RECORDED_DECISIONS)[number];

export const RECORDED_DECISION_LABELS: Readonly<Record<RecordedDecision, string>> = Object.freeze({
  BASELINE_INCUMBENT: "Baseline incumbent",
  PROMOTED_VERIFIED_INTERIOR_GAIN: "Promoted · verified interior gain",
  ROLLED_BACK_REGRESSION: "Rolled back · incumbent kept",
});

export const NEXT_STATUSES = ["PENDING_OPEN_PR", "LANDED_ON_MAIN"] as const;
export type NextStatus = (typeof NEXT_STATUSES)[number];

export const SELF_EPOCH_IDS = ["V_0", "V_1", "V_2", "V_3", "V_4", "V_5"] as const;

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

export interface RecordedEpochView {
  readonly epochId: string;
  readonly candidateModel: string;
  readonly candidateInteriorRmse: number;
  readonly incumbentInteriorRmseAfter: number;
  readonly decision: RecordedDecision;
}

export interface SelfEpochView {
  readonly epochId: string;
  readonly decision: string;
  readonly score: number;
}

export interface NextSequenceView {
  readonly selfStatus: NextStatus;
  readonly selfEpochs: readonly SelfEpochView[] | null;
  readonly playbookStatus: NextStatus;
  readonly verifiedPlaybookCount: number | null;
  readonly lineageStatus: NextStatus;
  readonly lineageMerkleRootSha256: string | null;
  readonly dossierStatus: NextStatus;
  readonly dossierReadyForAgents: boolean | null;
}

export interface AssetBoundariesView {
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

export interface AgentAcquisitionAssetViewModel {
  readonly contract: typeof M425_CONTRACT;
  readonly section: typeof M425_SECTION;
  readonly substrate: "CPU_LIVE";
  readonly recordedEpochs: readonly RecordedEpochView[];
  readonly recordedMerkleRootSha256: string;
  readonly recordedMerkleLeafCount: 7;
  readonly recordedPreservedFailureCount: 17;
  readonly next: NextSequenceView;
  readonly boundaries: AssetBoundariesView;
}

export type AssetRejectionCode =
  | "REJECTED_MISSING_DATA"
  | "REJECTED_MALFORMED_DATA"
  | "REJECTED_UNKNOWN_CONTRACT"
  | "REJECTED_FABRICATED_SUBSTRATE"
  | "REJECTED_NON_CPU_LIVE_SUBSTRATE"
  | "REJECTED_SIMULATION_OVERRIDE_FORBIDDEN"
  | "REJECTED_BOUNDARY_DISHONEST"
  | "REJECTED_ACHIEVED_SAVINGS_CLAIM"
  | "REJECTED_RECORDED_EPOCH_ALTERED"
  | "REJECTED_ROLLBACK_CHANGED_INCUMBENT"
  | "REJECTED_RECORDED_LINEAGE_ALTERED"
  | "REJECTED_NON_FINITE_NUMBER"
  | "REJECTED_NEXT_STATUS_INVALID"
  | "REJECTED_PENDING_WITH_FIGURES"
  | "REJECTED_LANDED_WITHOUT_FIGURES"
  | "REJECTED_SELF_SEQUENCE_INVALID"
  | "REJECTED_DIGEST_MALFORMED";

export type AssetValidation =
  | { readonly ok: true; readonly viewModel: AgentAcquisitionAssetViewModel }
  | { readonly ok: false; readonly code: AssetRejectionCode; readonly detail: string };

export const M425_REFERENCE_VIEW_MODEL: AgentAcquisitionAssetViewModel = Object.freeze({
  contract: M425_CONTRACT,
  section: M425_SECTION,
  substrate: "CPU_LIVE",
  recordedEpochs: Object.freeze([
    Object.freeze({ epochId: "R_0", candidateModel: "M376_NONLINEAR_K_OF_X", candidateInteriorRmse: 0.386642298968, incumbentInteriorRmseAfter: 0.386642298968, decision: "BASELINE_INCUMBENT" }),
    Object.freeze({ epochId: "R_1", candidateModel: "LINEAR_DRIFT", candidateInteriorRmse: 0.376917678937, incumbentInteriorRmseAfter: 0.376917678937, decision: "PROMOTED_VERIFIED_INTERIOR_GAIN" }),
    Object.freeze({ epochId: "R_2", candidateModel: "BLACK_ENERGY_SURFACE_LOG_LINEAR", candidateInteriorRmse: 0.210500613324, incumbentInteriorRmseAfter: 0.210500613324, decision: "PROMOTED_VERIFIED_INTERIOR_GAIN" }),
    Object.freeze({ epochId: "R_3", candidateModel: "BLACK_ENERGY_SURFACE_LOCO_EXPONENT", candidateInteriorRmse: 0.225553376973, incumbentInteriorRmseAfter: 0.210500613324, decision: "ROLLED_BACK_REGRESSION" }),
    Object.freeze({ epochId: "R_4", candidateModel: "FAILURE_DRIVEN_BLEND_SURFACE_NONLINEAR", candidateInteriorRmse: 0.291335540648, incumbentInteriorRmseAfter: 0.210500613324, decision: "ROLLED_BACK_REGRESSION" }),
  ] as const),
  recordedMerkleRootSha256: "ea520c3ff4e25d6987055a7c80f4aad29c90063e3306cf6255d665c4b317ec27",
  recordedMerkleLeafCount: 7,
  recordedPreservedFailureCount: 17,
  next: Object.freeze({
    selfStatus: "PENDING_OPEN_PR",
    selfEpochs: null,
    playbookStatus: "PENDING_OPEN_PR",
    verifiedPlaybookCount: null,
    lineageStatus: "PENDING_OPEN_PR",
    lineageMerkleRootSha256: null,
    dossierStatus: "PENDING_OPEN_PR",
    dossierReadyForAgents: null,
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

function reject(code: AssetRejectionCode, detail: string): AssetValidation {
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

function isSha256(value: unknown): value is string {
  return typeof value === "string" && /^[0-9a-f]{64}$/.test(value);
}

function statusOk(value: unknown): value is NextStatus {
  return value === "PENDING_OPEN_PR" || value === "LANDED_ON_MAIN";
}

export function validateAgentAcquisitionAssetViewModel(input: unknown): AssetValidation {
  try {
    if (input === undefined || input === null) return reject("REJECTED_MISSING_DATA", "view model missing");
    if (!isRecord(input)) return reject("REJECTED_MALFORMED_DATA", "view model is not an object");
    if (containsFabricatedLabel(input)) return reject("REJECTED_FABRICATED_SUBSTRATE", "fabricated substrate label present");
    if (input.contract !== M425_CONTRACT || input.section !== M425_SECTION) return reject("REJECTED_UNKNOWN_CONTRACT", "contract mismatch");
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

    const ref = M425_REFERENCE_VIEW_MODEL;
    if (!Array.isArray(input.recordedEpochs) || input.recordedEpochs.length !== ref.recordedEpochs.length) {
      return reject("REJECTED_RECORDED_EPOCH_ALTERED", "recorded epoch trace incomplete");
    }
    for (let i = 0; i < ref.recordedEpochs.length; i += 1) {
      const e: unknown = input.recordedEpochs[i];
      const r = ref.recordedEpochs[i];
      if (!isRecord(e)) return reject("REJECTED_MALFORMED_DATA", "epoch malformed");
      if (!finite(e.candidateInteriorRmse) || !finite(e.incumbentInteriorRmseAfter)) return reject("REJECTED_NON_FINITE_NUMBER", "epoch RMSE not finite");
      if (e.epochId !== r.epochId || e.candidateModel !== r.candidateModel || e.decision !== r.decision) {
        return reject("REJECTED_RECORDED_EPOCH_ALTERED", "recorded epoch differs from M399");
      }
      if (Math.abs(e.candidateInteriorRmse - r.candidateInteriorRmse) > ASSET_TOLERANCE) return reject("REJECTED_RECORDED_EPOCH_ALTERED", "recorded candidate RMSE differs from M399");
      if (Math.abs(e.incumbentInteriorRmseAfter - r.incumbentInteriorRmseAfter) > ASSET_TOLERANCE) {
        return r.decision === "ROLLED_BACK_REGRESSION"
          ? reject("REJECTED_ROLLBACK_CHANGED_INCUMBENT", "rollback changed the incumbent")
          : reject("REJECTED_RECORDED_EPOCH_ALTERED", "recorded incumbent differs from M399");
      }
    }

    if (input.recordedMerkleRootSha256 !== ref.recordedMerkleRootSha256 || input.recordedMerkleLeafCount !== 7 || input.recordedPreservedFailureCount !== 17) {
      return reject("REJECTED_RECORDED_LINEAGE_ALTERED", "recorded M400 lineage differs");
    }

    const n = input.next;
    if (!isRecord(n)) return reject("REJECTED_MALFORMED_DATA", "next sequence missing");
    if (!statusOk(n.selfStatus) || !statusOk(n.playbookStatus) || !statusOk(n.lineageStatus) || !statusOk(n.dossierStatus)) {
      return reject("REJECTED_NEXT_STATUS_INVALID", "next sequence status invalid");
    }

    let selfEpochs: SelfEpochView[] | null = null;
    if (n.selfStatus === "PENDING_OPEN_PR") {
      if (n.selfEpochs !== null) return reject("REJECTED_PENDING_WITH_FIGURES", "pending self() must carry no epochs");
    } else {
      if (n.selfEpochs === null || n.selfEpochs === undefined) return reject("REJECTED_LANDED_WITHOUT_FIGURES", "landed self() must carry epochs");
      if (!Array.isArray(n.selfEpochs) || n.selfEpochs.length !== SELF_EPOCH_IDS.length) return reject("REJECTED_SELF_SEQUENCE_INVALID", "self() must be V_0 -> V_5");
      selfEpochs = [];
      for (let i = 0; i < SELF_EPOCH_IDS.length; i += 1) {
        const e: unknown = n.selfEpochs[i];
        if (!isRecord(e) || e.epochId !== SELF_EPOCH_IDS[i] || typeof e.decision !== "string" || e.decision.length === 0) {
          return reject("REJECTED_SELF_SEQUENCE_INVALID", "self() epoch invalid");
        }
        if (!finite(e.score)) return reject("REJECTED_NON_FINITE_NUMBER", "self() score not finite");
        selfEpochs.push({ epochId: SELF_EPOCH_IDS[i], decision: e.decision, score: e.score });
      }
    }

    let verifiedPlaybookCount: number | null = null;
    if (n.playbookStatus === "PENDING_OPEN_PR") {
      if (n.verifiedPlaybookCount !== null) return reject("REJECTED_PENDING_WITH_FIGURES", "pending playbook must carry no count");
    } else {
      if (n.verifiedPlaybookCount === null || n.verifiedPlaybookCount === undefined) return reject("REJECTED_LANDED_WITHOUT_FIGURES", "landed playbook must carry a count");
      if (typeof n.verifiedPlaybookCount !== "number" || !Number.isInteger(n.verifiedPlaybookCount) || n.verifiedPlaybookCount < 0) {
        return reject("REJECTED_NON_FINITE_NUMBER", "playbook count invalid");
      }
      verifiedPlaybookCount = n.verifiedPlaybookCount;
    }

    let lineageMerkleRootSha256: string | null = null;
    if (n.lineageStatus === "PENDING_OPEN_PR") {
      if (n.lineageMerkleRootSha256 !== null) return reject("REJECTED_PENDING_WITH_FIGURES", "pending lineage must carry no root");
    } else {
      if (n.lineageMerkleRootSha256 === null || n.lineageMerkleRootSha256 === undefined) return reject("REJECTED_LANDED_WITHOUT_FIGURES", "landed lineage must carry a root");
      if (!isSha256(n.lineageMerkleRootSha256)) return reject("REJECTED_DIGEST_MALFORMED", "lineage root malformed");
      lineageMerkleRootSha256 = n.lineageMerkleRootSha256;
    }

    let dossierReadyForAgents: boolean | null = null;
    if (n.dossierStatus === "PENDING_OPEN_PR") {
      if (n.dossierReadyForAgents !== null) return reject("REJECTED_PENDING_WITH_FIGURES", "pending dossier must carry no readiness");
    } else {
      if (typeof n.dossierReadyForAgents !== "boolean") return reject("REJECTED_LANDED_WITHOUT_FIGURES", "landed dossier must carry readiness");
      dossierReadyForAgents = n.dossierReadyForAgents;
    }

    return {
      ok: true,
      viewModel: {
        contract: M425_CONTRACT,
        section: M425_SECTION,
        substrate: "CPU_LIVE",
        recordedEpochs: ref.recordedEpochs,
        recordedMerkleRootSha256: ref.recordedMerkleRootSha256,
        recordedMerkleLeafCount: 7,
        recordedPreservedFailureCount: 17,
        next: {
          selfStatus: n.selfStatus,
          selfEpochs,
          playbookStatus: n.playbookStatus,
          verifiedPlaybookCount,
          lineageStatus: n.lineageStatus,
          lineageMerkleRootSha256,
          dossierStatus: n.dossierStatus,
          dossierReadyForAgents,
        },
        boundaries: ref.boundaries,
      },
    };
  } catch {
    return reject("REJECTED_MALFORMED_DATA", "view model could not be read");
  }
}

export interface AgentAcquisitionAssetPanelProps {
  readonly viewModel?: unknown;
  readonly loading?: boolean;
  readonly error?: boolean;
  readonly defaultDrawerExpanded?: boolean;
  readonly showHonestyFooter?: boolean;
}

function fmt4(value: number): string {
  return value.toFixed(4);
}

function shortHash(value: string): string {
  return value.slice(0, 12) + "…";
}

function HonestyFooter() {
  return (
    <p data-m425-honesty-footer className="text-[11px] leading-relaxed text-slate-400 dark:text-slate-500">
      {ASSET_HONESTY_FOOTER}
    </p>
  );
}

function UnavailableCard(props: { readonly loading: boolean }) {
  return (
    <section
      data-m425-asset-panel
      data-m425-state={props.loading ? "loading" : "unavailable"}
      data-evidence-only="true"
      aria-label="Agent acquisition asset"
      className="space-y-6 rounded-3xl border border-slate-200 bg-white p-6 sm:p-8 dark:border-slate-800 dark:bg-slate-950"
    >
      <p className="text-[11px] font-medium uppercase tracking-wider text-slate-400 dark:text-slate-500">{ASSET_EYEBROW}</p>
      <div
        data-m425-banner={props.loading ? "loading" : "unavailable"}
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

const DECISION_TONES: Readonly<Record<RecordedDecision, string>> = Object.freeze({
  BASELINE_INCUMBENT: "text-slate-600 dark:text-slate-300",
  PROMOTED_VERIFIED_INTERIOR_GAIN: "text-slate-800 dark:text-slate-100",
  ROLLED_BACK_REGRESSION: "text-amber-700 dark:text-amber-300",
});

export function AgentAcquisitionAssetPanel(props: AgentAcquisitionAssetPanelProps) {
  const { viewModel, loading, error, defaultDrawerExpanded, showHonestyFooter } = props;
  const titleId = useId();
  const drawerId = useId();
  const [drawerExpanded, setDrawerExpanded] = useState<boolean>(defaultDrawerExpanded === true);

  if (loading === true) return <UnavailableCard loading={true} />;
  if (error === true) return <UnavailableCard loading={false} />;
  const candidate = viewModel === undefined ? M425_REFERENCE_VIEW_MODEL : viewModel;
  const validation = validateAgentAcquisitionAssetViewModel(candidate);
  if (!validation.ok) return <UnavailableCard loading={false} />;

  const vm = validation.viewModel;
  const promotions = vm.recordedEpochs.filter((e) => e.decision === "PROMOTED_VERIFIED_INTERIOR_GAIN").length;
  const rollbacks = vm.recordedEpochs.filter((e) => e.decision === "ROLLED_BACK_REGRESSION").length;
  const finalRmse = vm.recordedEpochs[vm.recordedEpochs.length - 1].incumbentInteriorRmseAfter;
  const next = vm.next;
  const showFooter = showHonestyFooter !== false;

  const nextCards: { key: string; milestone: string; label: string; status: NextStatus; value: string }[] = [
    {
      key: "self",
      milestone: "M418",
      label: "Compounding self() · V_0 → V_5",
      status: next.selfStatus,
      value: next.selfEpochs === null ? PENDING_LABEL : String(next.selfEpochs.length) + " epochs",
    },
    {
      key: "playbook",
      milestone: "M419",
      label: "Expanded verified playbook",
      status: next.playbookStatus,
      value: next.verifiedPlaybookCount === null ? PENDING_LABEL : String(next.verifiedPlaybookCount) + " verified entries",
    },
    {
      key: "lineage",
      milestone: "M421",
      label: "Unified Merkle lineage",
      status: next.lineageStatus,
      value: next.lineageMerkleRootSha256 === null ? PENDING_LABEL : shortHash(next.lineageMerkleRootSha256),
    },
    {
      key: "dossier",
      milestone: "M420",
      label: "Agent-ready acquisition dossier",
      status: next.dossierStatus,
      value: next.dossierReadyForAgents === null ? PENDING_LABEL : next.dossierReadyForAgents ? "Prepared · gate stays locked" : "Not yet prepared",
    },
  ];

  return (
    <section
      data-m425-asset-panel
      data-m425-state="ready"
      data-evidence-only="true"
      aria-labelledby={titleId}
      className="space-y-8 rounded-3xl border border-slate-200 bg-white p-6 sm:p-10 dark:border-slate-800 dark:bg-slate-950"
    >
      <header className="flex flex-wrap items-start justify-between gap-4">
        <div className="max-w-2xl space-y-2">
          <p className="text-[11px] font-medium uppercase tracking-wider text-slate-400 dark:text-slate-500">{ASSET_EYEBROW}</p>
          <h2 id={titleId} className="text-2xl font-medium tracking-tight text-slate-900 dark:text-slate-50">
            {ASSET_HEADLINE}
          </h2>
          <p className="text-sm leading-relaxed text-slate-500 dark:text-slate-400">{ASSET_SUBLINE}</p>
        </div>
        <span data-m425-badge className="inline-flex items-center rounded-full border border-slate-300 bg-white px-3 py-1 text-[11px] font-medium tracking-wide text-slate-700 dark:border-slate-600 dark:bg-slate-950 dark:text-slate-200">
          {ASSET_BADGE}
        </span>
      </header>

      <div className="grid gap-4 sm:grid-cols-4">
        <div className="rounded-2xl bg-slate-50 p-4 dark:bg-slate-900/40">
          <p className="text-xs text-slate-500 dark:text-slate-400">Recorded final interior RMSE</p>
          <p data-m425-final-rmse className="mt-1 font-mono text-2xl text-slate-900 dark:text-slate-50">{fmt4(finalRmse)}</p>
        </div>
        <div className="rounded-2xl bg-slate-50 p-4 dark:bg-slate-900/40">
          <p className="text-xs text-slate-500 dark:text-slate-400">Verified promotions · rollbacks</p>
          <p className="mt-1 font-mono text-2xl text-slate-900 dark:text-slate-50">
            <span data-m425-promotions>{String(promotions)}</span> · <span data-m425-rollbacks>{String(rollbacks)}</span>
          </p>
        </div>
        <div className="rounded-2xl bg-slate-50 p-4 dark:bg-slate-900/40">
          <p className="text-xs text-slate-500 dark:text-slate-400">Preserved failures in lineage</p>
          <p data-m425-failures className="mt-1 font-mono text-2xl text-slate-900 dark:text-slate-50">{String(vm.recordedPreservedFailureCount)}</p>
        </div>
        <div className="rounded-2xl bg-slate-50 p-4 dark:bg-slate-900/40">
          <p className="text-xs text-slate-500 dark:text-slate-400">Acquisition gate</p>
          <p data-m425-gate className="mt-1 font-mono text-lg text-slate-900 dark:text-slate-50">LOCKED (0 of 5)</p>
        </div>
      </div>

      <div data-m425-recorded-epochs className="overflow-x-auto rounded-2xl border border-slate-200 dark:border-slate-800">
        <table className="w-full text-sm">
          <thead>
            <tr className="border-b border-slate-200 text-left text-xs text-slate-500 dark:border-slate-800 dark:text-slate-400">
              <th className="px-5 py-3 font-medium">Recorded epoch · M399</th>
              <th className="px-5 py-3 font-medium">Candidate model</th>
              <th className="px-5 py-3 text-right font-medium">Candidate interior RMSE</th>
              <th className="px-5 py-3 text-right font-medium">Incumbent after</th>
              <th className="px-5 py-3 font-medium">Decision</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100 dark:divide-slate-800/80">
            {vm.recordedEpochs.map((e) => (
              <tr key={e.epochId} data-m425-epoch={e.epochId} data-m425-decision={e.decision}>
                <td className="px-5 py-3 font-mono text-slate-700 dark:text-slate-200">{e.epochId}</td>
                <td className="px-5 py-3 font-mono text-xs text-slate-600 dark:text-slate-300">{e.candidateModel}</td>
                <td className="px-5 py-3 text-right font-mono text-slate-700 dark:text-slate-200">{fmt4(e.candidateInteriorRmse)}</td>
                <td className="px-5 py-3 text-right font-mono text-slate-700 dark:text-slate-200">{fmt4(e.incumbentInteriorRmseAfter)}</td>
                <td className={"px-5 py-3 text-xs " + DECISION_TONES[e.decision]}>{RECORDED_DECISION_LABELS[e.decision]}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <div data-m425-next className="grid gap-4 sm:grid-cols-2">
        {nextCards.map((c) => (
          <div key={c.key} data-m425-next-card={c.key} data-m425-next-status={c.status} className="rounded-2xl border border-slate-200 p-5 dark:border-slate-800">
            <div className="flex items-baseline justify-between gap-3">
              <p className="text-sm font-medium text-slate-800 dark:text-slate-100">{c.label}</p>
              <span className="font-mono text-[11px] text-slate-400 dark:text-slate-500">{c.milestone}</span>
            </div>
            <p data-m425-next-value={c.key} className={"mt-2 font-mono text-lg " + (c.status === "PENDING_OPEN_PR" ? "text-slate-400 dark:text-slate-500" : "text-slate-900 dark:text-slate-50")}>
              {c.value}
            </p>
          </div>
        ))}
      </div>

      {next.selfEpochs !== null ? (
        <ol data-m425-self-epochs className="flex flex-wrap gap-2">
          {next.selfEpochs.map((e) => (
            <li key={e.epochId} data-m425-self-epoch={e.epochId} className="rounded-full border border-slate-200 px-3 py-1 font-mono text-xs text-slate-700 dark:border-slate-800 dark:text-slate-200">
              {e.epochId} · {e.decision} · {fmt4(e.score)}
            </li>
          ))}
        </ol>
      ) : null}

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
          <div id={drawerId} data-m425-drawer className="border-t border-slate-200 px-5 py-4 dark:border-slate-800">
            <dl className="divide-y divide-slate-100 text-xs dark:divide-slate-800/80">
              {[
                ["Recorded M400 Merkle root", vm.recordedMerkleRootSha256],
                ["Recorded Merkle leaves", String(vm.recordedMerkleLeafCount)],
                ["Dossier acquisition gate", "LOCKED_0_OF_5"],
                ["Dossier customer savings", "UNMEASURED_UNTIL_CUSTOMER_RUN"],
                ["Benchmark ceiling", "noExternalCeilingAssumed: true"],
                ["Live execution substrate", "CPU_LIVE sole live substrate"],
                ["Virtual Silicon", "SIMULATION_ONLY · canOverrideCpuGate: false"],
                ["Physical board", "Physical board: needs real board"],
              ].map(([label, value]) => (
                <div key={label} data-m425-drawer-row={label} className="flex flex-wrap items-baseline justify-between gap-3 py-2.5">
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

export default AgentAcquisitionAssetPanel;
