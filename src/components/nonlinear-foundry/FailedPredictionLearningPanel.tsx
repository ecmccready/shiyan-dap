"use client";

/**
 * M405 - Failed Prediction Learning Panel.
 * PR 18 of 20 in the M388-M407 Multiscale Nonlinear Foundry Dynamics & Virtual Material Engine
 * sequential additive rollout (Pass 4: Calm /workbench Studio UI & Full-Stack Convergence Gate).
 *
 * A calm, premium "use client" panel that shows failed and unconfirmed predictions preserved as
 * immutable SHA-256 learning evidence in a hash chain, and the failure-driven recalibration epochs
 * with strict rollback tracking (a rolled-back epoch leaves the incumbent unchanged).
 *
 * Browser safety: imports only React. The preserved evidence entries record results already merged
 * on origin/main (M375 and M376), including that the nonlinear model has not yet beaten linear on
 * uncalibrated interior RMSE. The epoch trace is an illustrative reference trace, not a customer run.
 * Evidence digests are verified by scripts/check-m405-failed-prediction-learning-panel.ts.
 *
 * Fail-closed: invalid, tampered, dishonest, override, or inconsistent data renders only a calm
 * unavailable card with no figures, plus the honesty footer.
 */

import { useId, useState } from "react";

export const M405_MILESTONE = "M405" as const;
export const M405_CONTRACT = "aethel.nonlinear-foundry.m405-failed-prediction-learning-panel/1" as const;
export const M405_PR_POSITION = "PR 18 of 20 (M388-M407 Multiscale Nonlinear Foundry Dynamics & Virtual Material Engine)" as const;
export const M405_SECTION = "failedPredictionLearning" as const;

export const LEARNING_HONESTY_FOOTER =
  "CPU_LIVE sole live substrate · Virtual Silicon SIMULATION_ONLY · canOverrideCpuGate: false · Acquisition gate LOCKED (0 of 5) · Customer savings UNMEASURED_UNTIL_CUSTOMER_RUN · Physical board: needs real board" as const;

export const LEARNING_EYEBROW = "Multiscale Virtual Chip · Nonlinear Foundry Dynamics" as const;
export const LEARNING_HEADLINE = "Keep every failed prediction. Learn only from verified gains." as const;
export const LEARNING_SUBLINE =
  "Failed predictions stay as immutable SHA-256 learning evidence, and each recalibration epoch is promoted only on a verified improvement or rolled back to the incumbent." as const;
export const REFERENCE_TRACE_LABEL = "Illustrative reference epoch trace · not a customer run" as const;
export const EVIDENCE_BADGE = "Preserved evidence · SHA-256 chained" as const;
export const GENESIS_SHA256 = "0000000000000000000000000000000000000000000000000000000000000000" as const;
export const LEDGER_DRAWER_LABEL = "Inspect evidence digests and rollback rule" as const;
export const UNAVAILABLE_TITLE = "Learning evidence unavailable" as const;
export const UNAVAILABLE_BODY =
  "The failed-prediction learning record could not be confirmed, so no evidence, digest, or epoch figures are shown. Refresh the studio view, or return once a confirmed record is available." as const;
export const LOADING_TITLE = "Loading learning evidence" as const;
export const LOADING_BODY = "The learning evidence record is being retrieved. Figures appear only after it is confirmed." as const;

export const LEARNING_TOLERANCE = 1e-9 as const;

export const FAILURE_KINDS = ["INTERIOR_RESIDUAL_BREACH", "NO_RANK_ORDER_SEPARATION", "CLASS_INTERIOR_REGRESSION", "RANK_INVERSION"] as const;
export type FailureKind = (typeof FAILURE_KINDS)[number];

export const EPOCH_DECISIONS = ["BASELINE_ACCEPTED", "PROMOTED_VERIFIED_IMPROVEMENT", "ROLLED_BACK_NO_VERIFIED_IMPROVEMENT"] as const;
export type EpochDecision = (typeof EPOCH_DECISIONS)[number];

export const EPOCH_DECISION_LABELS: Readonly<Record<EpochDecision, string>> = Object.freeze({
  BASELINE_ACCEPTED: "Baseline accepted",
  PROMOTED_VERIFIED_IMPROVEMENT: "Promoted · verified improvement",
  ROLLED_BACK_NO_VERIFIED_IMPROVEMENT: "Rolled back · incumbent kept",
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

export interface PreservedEvidenceView {
  readonly evidenceId: string;
  readonly source: "M375" | "M376";
  readonly failureKind: FailureKind;
  readonly summary: string;
  readonly nonlinearValue: number;
  readonly linearValue: number;
  readonly preserved: true;
  readonly previousEvidenceSha256: string;
  readonly evidenceSha256: string;
}

export interface RecalibrationEpochView {
  readonly epochId: string;
  readonly proposal: string;
  readonly candidateInteriorRmse: number;
  readonly incumbentInteriorRmse: number;
  readonly decision: EpochDecision;
  readonly drivenByEvidenceId: string | null;
  readonly mode: "SIMULATION_ONLY";
}

export interface LearningBoundariesView {
  readonly liveExecutionSubstrate: "CPU_LIVE";
  readonly gpuTpuStatus: "NOT_AVAILABLE";
  readonly virtualSiliconStatus: "SIMULATION_ONLY";
  readonly virtualSiliconEvidenceOnly: true;
  readonly canOverrideCpuGate: false;
  readonly acquisitionGateStatus: "LOCKED_0_OF_5";
  readonly customerSavingsStatus: "UNMEASURED_UNTIL_CUSTOMER_RUN";
  readonly claimedAchievedSavings: false;
  readonly nonlinearReducesInteriorRmse: false;
  readonly physicalBoardStatus: "needs real board";
}

export interface FailedPredictionLearningViewModel {
  readonly contract: typeof M405_CONTRACT;
  readonly section: typeof M405_SECTION;
  readonly recordLabel: "ILLUSTRATIVE_REFERENCE_EPOCH_TRACE";
  readonly substrate: "CPU_LIVE";
  readonly evidence: readonly PreservedEvidenceView[];
  readonly epochs: readonly RecalibrationEpochView[];
  readonly boundaries: LearningBoundariesView;
}

export type LearningRejectionCode =
  | "REJECTED_MISSING_DATA"
  | "REJECTED_MALFORMED_DATA"
  | "REJECTED_UNKNOWN_CONTRACT"
  | "REJECTED_FABRICATED_SUBSTRATE"
  | "REJECTED_NON_CPU_LIVE_SUBSTRATE"
  | "REJECTED_SIMULATION_OVERRIDE_FORBIDDEN"
  | "REJECTED_BOUNDARY_DISHONEST"
  | "REJECTED_ACHIEVED_SAVINGS_CLAIM"
  | "REJECTED_EVIDENCE_NOT_PRESERVED"
  | "REJECTED_EVIDENCE_CHAIN_BROKEN"
  | "REJECTED_EVIDENCE_DIGEST_MALFORMED"
  | "REJECTED_EVIDENCE_ALTERED"
  | "REJECTED_NON_FINITE_NUMBER"
  | "REJECTED_EPOCH_SEQUENCE_INVALID"
  | "REJECTED_EPOCH_NOT_SIMULATION_ONLY"
  | "REJECTED_PROMOTION_WITHOUT_IMPROVEMENT"
  | "REJECTED_ROLLBACK_CHANGED_INCUMBENT"
  | "REJECTED_UNKNOWN_EVIDENCE_REFERENCE"
  | "REJECTED_LINEAR_GAP_CLAIM";

export type LearningValidation =
  | { readonly ok: true; readonly viewModel: FailedPredictionLearningViewModel }
  | { readonly ok: false; readonly code: LearningRejectionCode; readonly detail: string };

export const M405_REFERENCE_VIEW_MODEL: FailedPredictionLearningViewModel = Object.freeze({
  contract: M405_CONTRACT,
  section: M405_SECTION,
  recordLabel: "ILLUSTRATIVE_REFERENCE_EPOCH_TRACE",
  substrate: "CPU_LIVE",
  evidence: Object.freeze([
    Object.freeze({
      evidenceId: "FP-001",
      source: "M376",
      failureKind: "INTERIOR_RESIDUAL_BREACH",
      summary: "Uncalibrated interior RMSE 0.3866 nonlinear vs 0.3769 linear",
      nonlinearValue: 0.386642298968,
      linearValue: 0.376917678937,
      preserved: true,
      previousEvidenceSha256: GENESIS_SHA256,
      evidenceSha256: "092ba014f50412d6124b7c15167105231063e0cb31c426053f4c99b4c0646dd5",
    }),
    Object.freeze({
      evidenceId: "FP-002",
      source: "M375",
      failureKind: "NO_RANK_ORDER_SEPARATION",
      summary: "Nonlinear ranking produced 0 rank-order flips versus linear (Kendall tau 1)",
      nonlinearValue: 0,
      linearValue: 0,
      preserved: true,
      previousEvidenceSha256: "092ba014f50412d6124b7c15167105231063e0cb31c426053f4c99b4c0646dd5",
      evidenceSha256: "b88b33cb475e521309edb57cac9e7836cf0734d859fba599c5c19087e1eb5629",
    }),
    Object.freeze({
      evidenceId: "FP-003",
      source: "M376",
      failureKind: "CLASS_INTERIOR_REGRESSION",
      summary: "Interconnect-network interior RMSE 0.1443 nonlinear vs 0.1223 linear",
      nonlinearValue: 0.144332310796,
      linearValue: 0.122271466847,
      preserved: true,
      previousEvidenceSha256: "b88b33cb475e521309edb57cac9e7836cf0734d859fba599c5c19087e1eb5629",
      evidenceSha256: "4588f505ef1b39c66953e1bb01ed27081a438ab9094e2c5a8ece43b4d542ccbd",
    }),
  ] as const),
  epochs: Object.freeze([
    Object.freeze({ epochId: "E_0", proposal: "Recorded M376 nonlinear baseline", candidateInteriorRmse: 0.386642298968, incumbentInteriorRmse: 0.386642298968, decision: "BASELINE_ACCEPTED", drivenByEvidenceId: null, mode: "SIMULATION_ONLY" }),
    Object.freeze({ epochId: "E_1", proposal: "Refit coupling from preserved interior residuals", candidateInteriorRmse: 0.3791, incumbentInteriorRmse: 0.3791, decision: "PROMOTED_VERIFIED_IMPROVEMENT", drivenByEvidenceId: "FP-001", mode: "SIMULATION_ONLY" }),
    Object.freeze({ epochId: "E_2", proposal: "Add rank-separation term from preserved ranking evidence", candidateInteriorRmse: 0.3812, incumbentInteriorRmse: 0.3791, decision: "ROLLED_BACK_NO_VERIFIED_IMPROVEMENT", drivenByEvidenceId: "FP-002", mode: "SIMULATION_ONLY" }),
    Object.freeze({ epochId: "E_3", proposal: "Class-weighted surface-energy correction", candidateInteriorRmse: 0.3748, incumbentInteriorRmse: 0.3748, decision: "PROMOTED_VERIFIED_IMPROVEMENT", drivenByEvidenceId: "FP-003", mode: "SIMULATION_ONLY" }),
    Object.freeze({ epochId: "E_4", proposal: "Wider coupling bounds across cluster scale", candidateInteriorRmse: 0.3748, incumbentInteriorRmse: 0.3748, decision: "ROLLED_BACK_NO_VERIFIED_IMPROVEMENT", drivenByEvidenceId: "FP-001", mode: "SIMULATION_ONLY" }),
  ] as const),
  boundaries: Object.freeze({
    liveExecutionSubstrate: "CPU_LIVE",
    gpuTpuStatus: "NOT_AVAILABLE",
    virtualSiliconStatus: "SIMULATION_ONLY",
    virtualSiliconEvidenceOnly: true,
    canOverrideCpuGate: false,
    acquisitionGateStatus: "LOCKED_0_OF_5",
    customerSavingsStatus: "UNMEASURED_UNTIL_CUSTOMER_RUN",
    claimedAchievedSavings: false,
    nonlinearReducesInteriorRmse: false,
    physicalBoardStatus: "needs real board",
  }),
});

function isRecord(value: unknown): value is Record<string, unknown> {
  return value !== null && typeof value === "object" && !Array.isArray(value);
}

function reject(code: LearningRejectionCode, detail: string): LearningValidation {
  return { ok: false, code, detail };
}

function containsFabricatedLabel(value: unknown, depth = 0): boolean {
  if (depth > 8) return false;
  if (typeof value === "string") return FABRICATED_SUBSTRATE_LABELS.includes(value);
  if (Array.isArray(value)) return value.some((v) => containsFabricatedLabel(v, depth + 1));
  if (isRecord(value)) return Object.values(value).some((v) => containsFabricatedLabel(v, depth + 1));
  return false;
}

function isSha256(value: unknown): value is string {
  return typeof value === "string" && /^[0-9a-f]{64}$/.test(value);
}

function finite(value: unknown): value is number {
  return typeof value === "number" && Number.isFinite(value);
}

export function validateFailedPredictionLearningViewModel(input: unknown): LearningValidation {
  try {
    if (input === undefined || input === null) return reject("REJECTED_MISSING_DATA", "view model missing");
    if (!isRecord(input)) return reject("REJECTED_MALFORMED_DATA", "view model is not an object");
    if (containsFabricatedLabel(input)) return reject("REJECTED_FABRICATED_SUBSTRATE", "fabricated substrate label present");
    if (input.contract !== M405_CONTRACT || input.section !== M405_SECTION) return reject("REJECTED_UNKNOWN_CONTRACT", "contract mismatch");
    if (input.substrate !== "CPU_LIVE") return reject("REJECTED_NON_CPU_LIVE_SUBSTRATE", "substrate is not CPU_LIVE");
    if (input.recordLabel !== "ILLUSTRATIVE_REFERENCE_EPOCH_TRACE") return reject("REJECTED_MALFORMED_DATA", "record label invalid");

    const b = input.boundaries;
    if (!isRecord(b)) return reject("REJECTED_BOUNDARY_DISHONEST", "boundaries missing");
    if (b.canOverrideCpuGate !== false) return reject("REJECTED_SIMULATION_OVERRIDE_FORBIDDEN", "canOverrideCpuGate must be false");
    if (b.claimedAchievedSavings !== false) return reject("REJECTED_ACHIEVED_SAVINGS_CLAIM", "achieved savings claimed");
    if (b.nonlinearReducesInteriorRmse !== false) return reject("REJECTED_LINEAR_GAP_CLAIM", "recorded interior RMSE gap must not be overwritten");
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

    if (!Array.isArray(input.evidence) || input.evidence.length !== M405_REFERENCE_VIEW_MODEL.evidence.length) {
      return reject("REJECTED_EVIDENCE_NOT_PRESERVED", "preserved evidence set incomplete");
    }
    const evidence: PreservedEvidenceView[] = [];
    let prev: string = GENESIS_SHA256;
    for (let i = 0; i < input.evidence.length; i += 1) {
      const e: unknown = input.evidence[i];
      const ref = M405_REFERENCE_VIEW_MODEL.evidence[i];
      if (!isRecord(e)) return reject("REJECTED_MALFORMED_DATA", "evidence entry malformed");
      if (e.preserved !== true) return reject("REJECTED_EVIDENCE_NOT_PRESERVED", "failed prediction not preserved");
      if (!isSha256(e.evidenceSha256) || !isSha256(e.previousEvidenceSha256)) return reject("REJECTED_EVIDENCE_DIGEST_MALFORMED", "digest malformed");
      if (e.previousEvidenceSha256 !== prev) return reject("REJECTED_EVIDENCE_CHAIN_BROKEN", "previous digest does not link");
      if (e.evidenceSha256 !== ref.evidenceSha256) return reject("REJECTED_EVIDENCE_CHAIN_BROKEN", "evidence digest does not match sealed entry");
      if (!finite(e.nonlinearValue) || !finite(e.linearValue)) return reject("REJECTED_NON_FINITE_NUMBER", "evidence value not finite");
      if (
        e.evidenceId !== ref.evidenceId ||
        e.source !== ref.source ||
        e.failureKind !== ref.failureKind ||
        e.summary !== ref.summary ||
        Math.abs(e.nonlinearValue - ref.nonlinearValue) > LEARNING_TOLERANCE ||
        Math.abs(e.linearValue - ref.linearValue) > LEARNING_TOLERANCE
      ) {
        return reject("REJECTED_EVIDENCE_ALTERED", "preserved evidence differs from recorded M375/M376 result");
      }
      evidence.push(ref);
      prev = e.evidenceSha256;
    }
    const evidenceIds = new Set(evidence.map((e) => e.evidenceId));

    if (!Array.isArray(input.epochs) || input.epochs.length < 2) return reject("REJECTED_EPOCH_SEQUENCE_INVALID", "at least two epochs required");
    const epochs: RecalibrationEpochView[] = [];
    for (let i = 0; i < input.epochs.length; i += 1) {
      const e: unknown = input.epochs[i];
      if (!isRecord(e) || e.epochId !== "E_" + String(i)) return reject("REJECTED_EPOCH_SEQUENCE_INVALID", "epoch ids must be sequential");
      if (typeof e.proposal !== "string" || e.proposal.length === 0) return reject("REJECTED_MALFORMED_DATA", "proposal missing");
      if (e.mode !== "SIMULATION_ONLY") return reject("REJECTED_EPOCH_NOT_SIMULATION_ONLY", "recalibration epoch must be SIMULATION_ONLY");
      if (typeof e.decision !== "string" || !(EPOCH_DECISIONS as readonly string[]).includes(e.decision)) return reject("REJECTED_EPOCH_SEQUENCE_INVALID", "decision invalid");
      if ((i === 0) !== (e.decision === "BASELINE_ACCEPTED")) return reject("REJECTED_EPOCH_SEQUENCE_INVALID", "baseline position invalid");
      if (!finite(e.candidateInteriorRmse) || !finite(e.incumbentInteriorRmse)) return reject("REJECTED_NON_FINITE_NUMBER", "epoch RMSE not finite");
      if (e.candidateInteriorRmse < 0 || e.incumbentInteriorRmse < 0) return reject("REJECTED_NON_FINITE_NUMBER", "epoch RMSE negative");
      if (i === 0) {
        if (e.drivenByEvidenceId !== null) return reject("REJECTED_UNKNOWN_EVIDENCE_REFERENCE", "baseline is not driven by evidence");
        if (Math.abs(e.candidateInteriorRmse - e.incumbentInteriorRmse) > LEARNING_TOLERANCE) return reject("REJECTED_EPOCH_SEQUENCE_INVALID", "baseline incumbent mismatch");
      } else {
        if (typeof e.drivenByEvidenceId !== "string" || !evidenceIds.has(e.drivenByEvidenceId)) {
          return reject("REJECTED_UNKNOWN_EVIDENCE_REFERENCE", "epoch must cite preserved evidence");
        }
        const prior = epochs[i - 1].incumbentInteriorRmse;
        if (e.decision === "PROMOTED_VERIFIED_IMPROVEMENT") {
          if (!(e.candidateInteriorRmse < prior - LEARNING_TOLERANCE)) return reject("REJECTED_PROMOTION_WITHOUT_IMPROVEMENT", "promotion without strict improvement");
          if (Math.abs(e.incumbentInteriorRmse - e.candidateInteriorRmse) > LEARNING_TOLERANCE) return reject("REJECTED_EPOCH_SEQUENCE_INVALID", "promoted incumbent mismatch");
        } else {
          if (e.candidateInteriorRmse < prior - LEARNING_TOLERANCE) return reject("REJECTED_EPOCH_SEQUENCE_INVALID", "rollback despite strict improvement");
          if (Math.abs(e.incumbentInteriorRmse - prior) > LEARNING_TOLERANCE) return reject("REJECTED_ROLLBACK_CHANGED_INCUMBENT", "rollback changed the incumbent");
        }
      }
      epochs.push({
        epochId: e.epochId,
        proposal: e.proposal,
        candidateInteriorRmse: e.candidateInteriorRmse,
        incumbentInteriorRmse: e.incumbentInteriorRmse,
        decision: e.decision as EpochDecision,
        drivenByEvidenceId: e.drivenByEvidenceId as string | null,
        mode: "SIMULATION_ONLY",
      });
    }

    return {
      ok: true,
      viewModel: {
        contract: M405_CONTRACT,
        section: M405_SECTION,
        recordLabel: "ILLUSTRATIVE_REFERENCE_EPOCH_TRACE",
        substrate: "CPU_LIVE",
        evidence,
        epochs,
        boundaries: M405_REFERENCE_VIEW_MODEL.boundaries,
      },
    };
  } catch {
    return reject("REJECTED_MALFORMED_DATA", "view model could not be read");
  }
}

export interface FailedPredictionLearningPanelProps {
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
    <p data-m405-honesty-footer className="text-[11px] leading-relaxed text-slate-400 dark:text-slate-500">
      {LEARNING_HONESTY_FOOTER}
    </p>
  );
}

function UnavailableCard(props: { readonly loading: boolean }) {
  return (
    <section
      data-m405-learning-panel
      data-m405-state={props.loading ? "loading" : "unavailable"}
      data-evidence-only="true"
      aria-label="Failed prediction learning evidence"
      className="space-y-6 rounded-3xl border border-slate-200 bg-white p-6 sm:p-8 dark:border-slate-800 dark:bg-slate-950"
    >
      <p className="text-[11px] font-medium uppercase tracking-wider text-slate-400 dark:text-slate-500">{LEARNING_EYEBROW}</p>
      <div
        data-m405-banner={props.loading ? "loading" : "unavailable"}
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

const DECISION_TONES: Readonly<Record<EpochDecision, string>> = Object.freeze({
  BASELINE_ACCEPTED: "text-slate-600 dark:text-slate-300",
  PROMOTED_VERIFIED_IMPROVEMENT: "text-slate-800 dark:text-slate-100",
  ROLLED_BACK_NO_VERIFIED_IMPROVEMENT: "text-amber-700 dark:text-amber-300",
});

export function FailedPredictionLearningPanel(props: FailedPredictionLearningPanelProps) {
  const { viewModel, loading, error, defaultDrawerExpanded, showHonestyFooter } = props;
  const titleId = useId();
  const drawerId = useId();
  const [drawerExpanded, setDrawerExpanded] = useState<boolean>(defaultDrawerExpanded === true);

  if (loading === true) return <UnavailableCard loading={true} />;
  if (error === true) return <UnavailableCard loading={false} />;
  const candidate = viewModel === undefined ? M405_REFERENCE_VIEW_MODEL : viewModel;
  const validation = validateFailedPredictionLearningViewModel(candidate);
  if (!validation.ok) return <UnavailableCard loading={false} />;

  const vm = validation.viewModel;
  const rollbacks = vm.epochs.filter((e) => e.decision === "ROLLED_BACK_NO_VERIFIED_IMPROVEMENT").length;
  const promotions = vm.epochs.filter((e) => e.decision === "PROMOTED_VERIFIED_IMPROVEMENT").length;
  const start = vm.epochs[0].incumbentInteriorRmse;
  const end = vm.epochs[vm.epochs.length - 1].incumbentInteriorRmse;
  const head = vm.evidence[vm.evidence.length - 1].evidenceSha256;
  const showFooter = showHonestyFooter !== false;

  return (
    <section
      data-m405-learning-panel
      data-m405-state="ready"
      data-evidence-only="true"
      aria-labelledby={titleId}
      className="space-y-8 rounded-3xl border border-slate-200 bg-white p-6 sm:p-10 dark:border-slate-800 dark:bg-slate-950"
    >
      <header className="flex flex-wrap items-start justify-between gap-4">
        <div className="max-w-2xl space-y-2">
          <p className="text-[11px] font-medium uppercase tracking-wider text-slate-400 dark:text-slate-500">{LEARNING_EYEBROW}</p>
          <h2 id={titleId} className="text-2xl font-medium tracking-tight text-slate-900 dark:text-slate-50">
            {LEARNING_HEADLINE}
          </h2>
          <p className="text-sm leading-relaxed text-slate-500 dark:text-slate-400">{LEARNING_SUBLINE}</p>
        </div>
        <div className="flex flex-col items-start gap-2 sm:items-end">
          <span data-m405-evidence-badge className="inline-flex items-center rounded-full border border-slate-300 bg-white px-3 py-1 text-[11px] font-medium tracking-wide text-slate-700 dark:border-slate-600 dark:bg-slate-950 dark:text-slate-200">
            {EVIDENCE_BADGE}
          </span>
          <span data-m405-reference-label className="text-[11px] tracking-wide text-slate-400 dark:text-slate-500">
            {REFERENCE_TRACE_LABEL}
          </span>
        </div>
      </header>

      <div className="grid gap-4 sm:grid-cols-3">
        <div className="rounded-2xl bg-slate-50 p-4 dark:bg-slate-900/40">
          <p className="text-xs text-slate-500 dark:text-slate-400">Preserved failed predictions</p>
          <p data-m405-evidence-count className="mt-1 font-mono text-2xl text-slate-900 dark:text-slate-50">{String(vm.evidence.length)}</p>
        </div>
        <div className="rounded-2xl bg-slate-50 p-4 dark:bg-slate-900/40">
          <p className="text-xs text-slate-500 dark:text-slate-400">Verified promotions</p>
          <p data-m405-promotions className="mt-1 font-mono text-2xl text-slate-900 dark:text-slate-50">{String(promotions)}</p>
        </div>
        <div className="rounded-2xl bg-slate-50 p-4 dark:bg-slate-900/40">
          <p className="text-xs text-slate-500 dark:text-slate-400">Strict rollbacks</p>
          <p data-m405-rollbacks className="mt-1 font-mono text-2xl text-slate-900 dark:text-slate-50">{String(rollbacks)}</p>
        </div>
      </div>

      <div data-m405-evidence-ledger className="space-y-3 rounded-2xl border border-slate-200 p-5 sm:p-6 dark:border-slate-800">
        <div className="flex flex-wrap items-baseline justify-between gap-2">
          <p className="text-sm font-medium text-slate-800 dark:text-slate-100">Preserved learning evidence</p>
          <p data-m405-chain-head className="font-mono text-xs text-slate-500 dark:text-slate-400">Chain head {shortHash(head)}</p>
        </div>
        <ul className="divide-y divide-slate-100 dark:divide-slate-800/80">
          {vm.evidence.map((e) => (
            <li key={e.evidenceId} data-m405-evidence={e.evidenceId} className="flex flex-wrap items-baseline justify-between gap-3 py-3">
              <div className="max-w-xl space-y-1">
                <p className="text-sm text-slate-800 dark:text-slate-100">
                  <span className="font-mono text-xs text-slate-500 dark:text-slate-400">{e.evidenceId} · {e.source}</span> {e.summary}
                </p>
                <p className="text-[11px] text-slate-500 dark:text-slate-400">{e.failureKind} · preserved</p>
              </div>
              <span className="font-mono text-xs text-slate-600 dark:text-slate-300">{shortHash(e.evidenceSha256)}</span>
            </li>
          ))}
        </ul>
      </div>

      <div data-m405-epochs className="overflow-x-auto rounded-2xl border border-slate-200 dark:border-slate-800">
        <table className="w-full text-sm">
          <thead>
            <tr className="border-b border-slate-200 text-left text-xs text-slate-500 dark:border-slate-800 dark:text-slate-400">
              <th className="px-5 py-3 font-medium">Epoch</th>
              <th className="px-5 py-3 font-medium">Proposal</th>
              <th className="px-5 py-3 font-medium">Driven by</th>
              <th className="px-5 py-3 font-medium">Candidate RMSE</th>
              <th className="px-5 py-3 font-medium">Incumbent RMSE</th>
              <th className="px-5 py-3 font-medium">Decision</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100 dark:divide-slate-800/80">
            {vm.epochs.map((e) => (
              <tr key={e.epochId} data-m405-epoch={e.epochId} data-m405-decision={e.decision}>
                <td className="px-5 py-3 font-mono text-slate-800 dark:text-slate-100">{e.epochId}</td>
                <td className="px-5 py-3 text-slate-700 dark:text-slate-200">{e.proposal}</td>
                <td className="px-5 py-3 font-mono text-xs text-slate-500 dark:text-slate-400">{e.drivenByEvidenceId ?? "—"}</td>
                <td className="px-5 py-3 font-mono text-slate-700 dark:text-slate-200">{fmt4(e.candidateInteriorRmse)}</td>
                <td className="px-5 py-3 font-mono text-slate-700 dark:text-slate-200">{fmt4(e.incumbentInteriorRmse)}</td>
                <td className={"px-5 py-3 text-xs font-medium " + DECISION_TONES[e.decision]}>{EPOCH_DECISION_LABELS[e.decision]}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <p data-m405-honest-note className="text-sm leading-relaxed text-slate-500 dark:text-slate-400">
        Illustrative trace: incumbent interior RMSE moves from {fmt4(start)} to {fmt4(end)} across SIMULATION_ONLY recalibration epochs.
        This trace does not establish that the nonlinear model beats linear on held-out CPU_LIVE probes; the recorded M376 result remains
        nonlinearReducesInteriorRmse: false until a confirmed held-out result says otherwise.
      </p>

      <div className="rounded-2xl border border-slate-200 dark:border-slate-800">
        <button
          type="button"
          data-m405-drawer-toggle
          aria-expanded={drawerExpanded ? "true" : "false"}
          aria-controls={drawerId}
          onClick={() => setDrawerExpanded(!drawerExpanded)}
          className="flex w-full items-center justify-between px-5 py-4 text-left text-sm font-medium text-slate-700 dark:text-slate-200"
        >
          <span>{LEDGER_DRAWER_LABEL}</span>
          <span className="text-xs text-slate-400">{drawerExpanded ? "Hide" : "Show"}</span>
        </button>
        {drawerExpanded ? (
          <div id={drawerId} data-m405-drawer className="border-t border-slate-200 px-5 py-4 dark:border-slate-800">
            <dl className="divide-y divide-slate-100 text-xs dark:divide-slate-800/80">
              {vm.evidence.map((e) => (
                <div key={e.evidenceId} data-m405-digest-row={e.evidenceId} className="flex flex-wrap items-baseline justify-between gap-3 py-2.5">
                  <dt className="text-slate-500 dark:text-slate-400">{e.evidenceId} SHA-256</dt>
                  <dd className="break-all font-mono text-slate-700 dark:text-slate-200">{e.evidenceSha256}</dd>
                </div>
              ))}
              {[
                ["Rollback rule", "Promote only on strict verified improvement; otherwise keep the incumbent"],
                ["Recalibration mode", "SIMULATION_ONLY (evidence only, canOverrideCpuGate: false)"],
                ["Live execution substrate", "CPU_LIVE sole live substrate"],
                ["Acquisition gate", "Acquisition gate LOCKED (0 of 5)"],
                ["Customer savings", vm.boundaries.customerSavingsStatus],
                ["Physical board", "Physical board: needs real board"],
              ].map(([label, value]) => (
                <div key={label} data-m405-drawer-row={label} className="flex flex-wrap items-baseline justify-between gap-3 py-2.5">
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

export default FailedPredictionLearningPanel;
