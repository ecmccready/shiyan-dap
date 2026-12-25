"use client";

/**
 * M302 - Proof, Acceptance & Conversion Clarity Surface.
 * PR 15 of 20 in the M288-M307 sequential additive rollout (Pass 2: Premium Calm Compute Product UI/UX).
 *
 * A calm, executive-ready "use client" surface anchored to the 7-stage customer pipeline:
 *   Commercial Entry -> Workspace A -> Workbench B -> Proof -> Acceptance -> Paid Conversion -> Workspace A Re-entry.
 *
 * It states the core acceptance criterion verbatim, keeps customer conversion honestly gated
 * (customer savings stay unmeasured until a customer run; acquisition gate LOCKED (0 of 5)), and
 * places every cryptographic digest inside a collapsible Proof & Verification Drawer that is
 * collapsed by default (progressive disclosure).
 *
 * Virtual Silicon appears strictly as optional added evidence in Proof and Acceptance
 * (SIMULATION_ONLY, evidenceOnly: true, canOverrideCpuGate: false). Attaching Virtual Silicon
 * evidence never turns a failed CPU_LIVE gate into a passing state.
 *
 * Browser safety: this component imports only React. Callers pass plain, self-contained props.
 */

import { useId, useState } from "react";

export const M302_MILESTONE = "M302" as const;
export const M302_CONTRACT = "aethel.product-studio.acceptance-proof-view/1" as const;
export const M302_PR_POSITION = "PR 15 of 20" as const;

export const ACCEPTANCE_PROOF_VIEW_HONESTY_FOOTER =
  'CPU is the sole live customer execution substrate · GPU/TPU NOT_AVAILABLE · Virtual Silicon SIMULATION_ONLY · 4D-SCP STUB_ONLY · Physical chip NOT_ESTABLISHED · Acquisition gate LOCKED (0 of 5) · Physical board remains "needs real board".' as const;

export const ACCEPTANCE_PROOF_TITLE = "Proof, Acceptance & Conversion" as const;
export const ACCEPTANCE_CRITERION = "demonstrate repeatable, independently verified net compute improvement" as const;
export const CUSTOMER_SAVINGS_PILL = "Unmeasured until customer run" as const;
export const ACQUISITION_GATE_BADGE = "Acquisition gate LOCKED (0 of 5)" as const;
export const VERDICT_READY = "CPU_LIVE gate verified on benchmark · Awaiting customer workload run" as const;
export const VERDICT_AWAITING = "Awaiting CPU_LIVE verification on benchmark" as const;
export const VERDICT_UNAVAILABLE = "Verification unavailable" as const;
export const OFFLINE_VERIFICATION_NOTE = "Offline reproducible verification supported" as const;
export const PROOF_DRAWER_LABEL = "Proof & Verification Drawer" as const;
export const VS_EVIDENCE_TAG = "VS Evidence" as const;
export const REFERENCE_M282_CERTIFICATE_DIGEST =
  "41e39d84615f0df082fbe5f80f23a1bc093e4d3ce9631d0946e841805a5f8a06" as const;

/** M308: explicit CPU_LIVE gate reasons. Only an explicit `true` can pass; anything else fails closed. */
export const CPU_LIVE_GATE_PASSED_REASON = "CPU_LIVE gate explicitly verified" as const;
export const CPU_LIVE_GATE_FAILED_REASON = "CPU_LIVE gate reported not verified — fail closed" as const;
export const CPU_LIVE_GATE_MISSING_REASON = "CPU_LIVE gate status missing — fail closed" as const;
export const CPU_LIVE_GATE_INVALID_REASON = "CPU_LIVE gate status is not an explicit boolean — fail closed" as const;

export type CpuLiveGateStatus = "PASSED" | "FAILED" | "MISSING" | "INVALID";

export type CustomerPipelineStageId =
  | "COMMERCIAL_ENTRY"
  | "WORKSPACE_A"
  | "WORKBENCH_B"
  | "PROOF"
  | "ACCEPTANCE"
  | "PAID_CONVERSION"
  | "WORKSPACE_A_REENTRY";

export interface CustomerPipelineStageMeta {
  readonly index: number;
  readonly id: CustomerPipelineStageId;
  readonly label: string;
  /** Virtual Silicon may appear only as optional added evidence, and only in Proof and Acceptance. */
  readonly acceptsOptionalVirtualSiliconEvidence: boolean;
}

export const CUSTOMER_PIPELINE_STAGES: readonly CustomerPipelineStageMeta[] = Object.freeze([
  Object.freeze({ index: 0, id: "COMMERCIAL_ENTRY", label: "Commercial Entry", acceptsOptionalVirtualSiliconEvidence: false }),
  Object.freeze({ index: 1, id: "WORKSPACE_A", label: "Workspace A", acceptsOptionalVirtualSiliconEvidence: false }),
  Object.freeze({ index: 2, id: "WORKBENCH_B", label: "Workbench B", acceptsOptionalVirtualSiliconEvidence: false }),
  Object.freeze({ index: 3, id: "PROOF", label: "Proof", acceptsOptionalVirtualSiliconEvidence: true }),
  Object.freeze({ index: 4, id: "ACCEPTANCE", label: "Acceptance", acceptsOptionalVirtualSiliconEvidence: true }),
  Object.freeze({ index: 5, id: "PAID_CONVERSION", label: "Paid Conversion", acceptsOptionalVirtualSiliconEvidence: false }),
  Object.freeze({ index: 6, id: "WORKSPACE_A_REENTRY", label: "Workspace A Re-entry", acceptsOptionalVirtualSiliconEvidence: false }),
] as const);

export interface ProofDigestItem {
  readonly milestone: string;
  readonly label: string;
  readonly digestSha256: string;
}

/** Published Pass 1 (M288-M297) manifest digests, shown only inside the collapsed-by-default drawer. */
export const PASS1_REFERENCE_DIGESTS: readonly ProofDigestItem[] = Object.freeze([
  Object.freeze({ milestone: "M288", label: "4D Tesseract Topology", digestSha256: "7a78e3f13b5acfcbfd659523e011cc7929bc0a843ee9cd5a7b6b221649e0ec91" }),
  Object.freeze({ milestone: "M289", label: "Cost-Conserving Projection", digestSha256: "b6b10d0146f44c699932e7e8621228cd253656e91c1dbafa1f6b029351d02328" }),
  Object.freeze({ milestone: "M290", label: "Latent Opportunity Field", digestSha256: "05643cf23301b87472b463cfa07706e1962707b1e8be2009527514ce727b82ca" }),
  Object.freeze({ milestone: "M291", label: "Recursive Multiscale self()", digestSha256: "ff0e418a39e97d7c557d74f4ac83c6fbf584b9bb9846573c341e5978ff29f6ff" }),
  Object.freeze({ milestone: "M292", label: "Fast-Path Audit Cache", digestSha256: "effa72273af10d34a68da97f6de536a7607ab67b5165aa5a8556ebcfe755dc53" }),
  Object.freeze({ milestone: "M293", label: "Bottleneck Coupling", digestSha256: "001c034376b313985e4efa80fa30fb2af51c354d9dd169cf2f052c14b2bdd87b" }),
  Object.freeze({ milestone: "M294", label: "Multiscale Artifact Reuse", digestSha256: "e106181d145d45fde96cd41827092f581e0de2e17471f052f89797195c0bb514" }),
  Object.freeze({ milestone: "M295", label: "Expanded Calibration Bench", digestSha256: "24b8d748e8a13bda830bdc9f67df66878ca77f2e6e5c20102064fb7320351ba1" }),
  Object.freeze({ milestone: "M296", label: "Adjacent Domain Contracts", digestSha256: "8630c2ca499ea6d56e495d27c5ba753ba5c48048ac86589550a91af0d03617f8" }),
  Object.freeze({ milestone: "M297", label: "Multiscale Chip Studio", digestSha256: "af70b3c92c661ab7df5c1c4865fd511c2760aab52461e92a3bcb8fb721d653e4" }),
] as const);

export type ConversionReadiness = "READY_FOR_CUSTOMER_CPU_LIVE_RUN" | "AWAITING_CPU_LIVE_VERIFICATION" | "UNAVAILABLE";

export interface AcceptanceReadinessInput {
  readonly cpuLiveGatePassed?: boolean;
  readonly m282CertificateDigest?: string | null;
  readonly optionalVirtualSiliconAttached?: boolean;
  /** Always treated as false: a customer live run has not happened until the customer runs their own workload. */
  readonly customerLiveRunCompleted?: boolean;
}

export interface AcceptanceReadinessView {
  readonly conversionReadiness: ConversionReadiness;
  readonly verdict: string;
  readonly cpuLiveGatePassed: boolean;
  /** M308: PASSED only when the caller supplied an explicit `true`. */
  readonly cpuLiveGateStatus: CpuLiveGateStatus;
  readonly cpuLiveGateReason: string;
  readonly m282CertificateDigestValid: boolean;
  readonly optionalVirtualSiliconAttached: boolean;
  readonly virtualSiliconEvidenceVisible: boolean;
  readonly virtualSiliconEvidenceStages: readonly CustomerPipelineStageId[];
  readonly customerLiveRunCompleted: false;
  readonly customerLiveRunInputIgnored: boolean;
  readonly canOverrideCpuGate: false;
  readonly virtualSiliconRole: "OPTIONAL_ADDED_EVIDENCE_ONLY";
  readonly virtualSiliconEvidenceOnly: true;
  readonly virtualSiliconLabel: "SIMULATION_ONLY";
  readonly customerSavingsStatus: "UNMEASURED_UNTIL_CUSTOMER_RUN";
  readonly paidConversionRequiresCustomerRun: true;
  readonly paidConversionUnlocked: false;
  readonly acquisitionGateStatus: "LOCKED (0 of 5)";
  readonly acceptanceCriterion: typeof ACCEPTANCE_CRITERION;
}

const SHA256_HEX = /^[0-9a-f]{64}$/;

export function isValidSha256Digest(value: string | null | undefined): boolean {
  return typeof value === "string" && SHA256_HEX.test(value);
}

/**
 * M308: strict fail-closed classification of the CPU_LIVE gate input.
 * Only the boolean `true` passes. `false`, omitted/undefined, and any non-boolean value fail closed,
 * each with a distinct reason.
 */
export function classifyCpuLiveGate(value: unknown): {
  readonly passed: boolean;
  readonly status: CpuLiveGateStatus;
  readonly reason: string;
} {
  if (value === true) return Object.freeze({ passed: true, status: "PASSED" as const, reason: CPU_LIVE_GATE_PASSED_REASON });
  if (value === false) return Object.freeze({ passed: false, status: "FAILED" as const, reason: CPU_LIVE_GATE_FAILED_REASON });
  if (value === undefined) return Object.freeze({ passed: false, status: "MISSING" as const, reason: CPU_LIVE_GATE_MISSING_REASON });
  return Object.freeze({ passed: false, status: "INVALID" as const, reason: CPU_LIVE_GATE_INVALID_REASON });
}

/**
 * Pure, deterministic readiness evaluation.
 * M308: strictly fail-closed — cpuLiveGatePassed passes ONLY when it is the explicit boolean `true`.
 * optionalVirtualSiliconAttached === true NEVER flips a failed, missing, or invalid CPU_LIVE gate into a passing state.
 */
export function evaluateAcceptanceReadinessView(input: AcceptanceReadinessInput): AcceptanceReadinessView {
  const digestValid = isValidSha256Digest(input.m282CertificateDigest);
  const gate = classifyCpuLiveGate(input.cpuLiveGatePassed);
  const cpuLiveGatePassed = gate.passed;
  const vsAttached = input.optionalVirtualSiliconAttached === true;

  let conversionReadiness: ConversionReadiness;
  if (!digestValid) {
    conversionReadiness = "UNAVAILABLE";
  } else if (cpuLiveGatePassed) {
    conversionReadiness = "READY_FOR_CUSTOMER_CPU_LIVE_RUN";
  } else {
    conversionReadiness = "AWAITING_CPU_LIVE_VERIFICATION";
  }

  const verdict =
    conversionReadiness === "READY_FOR_CUSTOMER_CPU_LIVE_RUN"
      ? VERDICT_READY
      : conversionReadiness === "AWAITING_CPU_LIVE_VERIFICATION"
        ? VERDICT_AWAITING
        : VERDICT_UNAVAILABLE;

  return Object.freeze({
    conversionReadiness,
    verdict,
    cpuLiveGatePassed: digestValid && cpuLiveGatePassed,
    cpuLiveGateStatus: gate.status,
    cpuLiveGateReason: gate.reason,
    m282CertificateDigestValid: digestValid,
    optionalVirtualSiliconAttached: vsAttached,
    virtualSiliconEvidenceVisible: vsAttached && digestValid,
    virtualSiliconEvidenceStages: Object.freeze(
      CUSTOMER_PIPELINE_STAGES.filter((s) => s.acceptsOptionalVirtualSiliconEvidence).map((s) => s.id),
    ),
    customerLiveRunCompleted: false,
    customerLiveRunInputIgnored: input.customerLiveRunCompleted === true,
    canOverrideCpuGate: false,
    virtualSiliconRole: "OPTIONAL_ADDED_EVIDENCE_ONLY",
    virtualSiliconEvidenceOnly: true,
    virtualSiliconLabel: "SIMULATION_ONLY",
    customerSavingsStatus: "UNMEASURED_UNTIL_CUSTOMER_RUN",
    paidConversionRequiresCustomerRun: true,
    paidConversionUnlocked: false,
    acquisitionGateStatus: "LOCKED (0 of 5)",
    acceptanceCriterion: ACCEPTANCE_CRITERION,
  });
}

export interface AcceptanceProofViewProps {
  readonly activeStageIndex?: number;
  readonly m282CertificateDigest: string;
  readonly pass1Digests: readonly ProofDigestItem[];
  readonly cpuLiveGatePassed?: boolean;
  readonly includeVirtualSilicon?: boolean;
  readonly defaultDrawerExpanded?: boolean;
  readonly errorMessage?: string | null;
  readonly showHonestyFooter?: boolean;
}

function HonestyFooter({ show }: { readonly show: boolean }) {
  if (!show) return null;
  return (
    <p data-m302-honesty-footer className="text-[11px] leading-relaxed text-slate-400 dark:text-slate-500">
      {ACCEPTANCE_PROOF_VIEW_HONESTY_FOOTER}
    </p>
  );
}

function clampStageIndex(value: number | undefined): number {
  if (typeof value !== "number" || !Number.isInteger(value)) return 4;
  if (value < 0) return 0;
  if (value > CUSTOMER_PIPELINE_STAGES.length - 1) return CUSTOMER_PIPELINE_STAGES.length - 1;
  return value;
}

function shortDigest(digest: string): string {
  return digest.slice(0, 8) + "\u2026" + digest.slice(-4);
}

export function AcceptanceProofView(props: AcceptanceProofViewProps) {
  const {
    activeStageIndex,
    m282CertificateDigest,
    pass1Digests,
    cpuLiveGatePassed,
    includeVirtualSilicon,
    defaultDrawerExpanded,
    errorMessage,
    showHonestyFooter,
  } = props;
  const titleId = useId();
  const drawerId = useId();
  const [drawerExpanded, setDrawerExpanded] = useState<boolean>(defaultDrawerExpanded === true);
  const showFooter = showHonestyFooter !== false;

  const readiness = evaluateAcceptanceReadinessView({
    cpuLiveGatePassed,
    m282CertificateDigest,
    optionalVirtualSiliconAttached: includeVirtualSilicon !== false,
  });

  const pass1Valid = Array.isArray(pass1Digests) && pass1Digests.every((d) => isValidSha256Digest(d.digestSha256));
  const hasError = typeof errorMessage === "string" && errorMessage.trim().length > 0;
  const failClosed = hasError || !readiness.m282CertificateDigestValid || !pass1Valid || readiness.conversionReadiness === "UNAVAILABLE";

  if (failClosed) {
    return (
      <section
        data-m302-acceptance-proof-view
        data-m302-state="unavailable"
        data-evidence-only="true"
        data-can-override-cpu-gate="false"
        aria-label={ACCEPTANCE_PROOF_TITLE}
        className="space-y-6 rounded-3xl border border-slate-200 bg-white p-6 sm:p-8 dark:border-slate-800 dark:bg-slate-950"
      >
        <h2 className="text-lg font-medium tracking-tight text-slate-800 dark:text-slate-100">{ACCEPTANCE_PROOF_TITLE}</h2>
        <div
          data-m302-banner="unavailable"
          role="status"
          className="rounded-2xl border border-slate-200 bg-slate-50 px-6 py-5 text-sm leading-relaxed text-slate-600 dark:border-slate-800 dark:bg-slate-900/40 dark:text-slate-300"
        >
          <p className="font-medium text-slate-700 dark:text-slate-200">{VERDICT_UNAVAILABLE}</p>
          <p className="mt-1">
            {hasError
              ? errorMessage
              : "The proof reference could not be confirmed, so no acceptance status or verification seal is shown."}
          </p>
        </div>
        <HonestyFooter show={showFooter} />
      </section>
    );
  }

  const active = clampStageIndex(activeStageIndex);
  const vsAttached = readiness.optionalVirtualSiliconAttached;
  const gateVerified = readiness.conversionReadiness === "READY_FOR_CUSTOMER_CPU_LIVE_RUN";

  return (
    <section
      data-m302-acceptance-proof-view
      data-m302-state="ready"
      data-m302-readiness={readiness.conversionReadiness}
      data-m302-cpu-gate-status={readiness.cpuLiveGateStatus}
      data-m302-virtual-silicon={vsAttached ? "attached" : "not-attached"}
      data-evidence-only="true"
      data-can-override-cpu-gate="false"
      aria-labelledby={titleId}
      className="space-y-8 rounded-3xl border border-slate-200 bg-white p-6 sm:p-10 dark:border-slate-800 dark:bg-slate-950"
    >
      <header className="flex flex-wrap items-start justify-between gap-4">
        <div className="space-y-2">
          <h2 id={titleId} className="text-xl font-medium tracking-tight text-slate-800 dark:text-slate-100">
            {ACCEPTANCE_PROOF_TITLE}
          </h2>
          <p className="max-w-xl text-sm leading-relaxed text-slate-500 dark:text-slate-400">
            Where this engagement stands on the path from first contact to a paid, repeatable result.
          </p>
        </div>
        <span
          data-m302-acquisition-badge
          className="inline-flex items-center rounded-full border border-slate-200 px-3 py-1 text-[11px] font-medium tracking-wide text-slate-600 dark:border-slate-700 dark:text-slate-300"
        >
          {ACQUISITION_GATE_BADGE}
        </span>
      </header>

      <ol
        data-m302-pipeline-strip
        aria-label="Customer pipeline"
        className="grid grid-cols-2 gap-3 sm:grid-cols-4 lg:grid-cols-7"
      >
        {CUSTOMER_PIPELINE_STAGES.map((stage) => {
          const isActive = stage.index === active;
          const isDone = stage.index < active;
          const showVsTag = vsAttached && stage.acceptsOptionalVirtualSiliconEvidence;
          return (
            <li
              key={stage.id}
              data-m302-stage={stage.id}
              data-m302-stage-state={isActive ? "active" : isDone ? "complete" : "upcoming"}
              aria-current={isActive ? "step" : undefined}
              className={
                "flex flex-col gap-2 rounded-2xl border px-3 py-3 " +
                (isActive
                  ? "border-slate-800 bg-slate-50 dark:border-slate-200 dark:bg-slate-900/60"
                  : "border-slate-200 dark:border-slate-800")
              }
            >
              <span
                aria-hidden="true"
                className={
                  "inline-flex h-6 w-6 items-center justify-center rounded-full text-[11px] font-medium " +
                  (isActive
                    ? "bg-slate-800 text-white dark:bg-slate-100 dark:text-slate-900"
                    : isDone
                      ? "bg-slate-200 text-slate-700 dark:bg-slate-700 dark:text-slate-100"
                      : "border border-slate-200 text-slate-400 dark:border-slate-700 dark:text-slate-500")
                }
              >
                {stage.index + 1}
              </span>
              <span
                className={
                  "text-xs leading-snug " +
                  (isActive ? "font-medium text-slate-800 dark:text-slate-100" : "text-slate-500 dark:text-slate-400")
                }
              >
                {stage.label}
              </span>
              {showVsTag ? (
                <span
                  data-m302-vs-evidence-tag={stage.id}
                  className="inline-flex w-fit items-center rounded-full border border-slate-200 px-2 py-0.5 text-[10px] tracking-wide text-slate-500 dark:border-slate-700 dark:text-slate-400"
                >
                  {VS_EVIDENCE_TAG}
                </span>
              ) : null}
            </li>
          );
        })}
      </ol>

      <div
        data-m302-acceptance-card
        data-m302-verdict={readiness.conversionReadiness}
        className="space-y-5 rounded-2xl border border-slate-200 bg-slate-50/60 p-6 sm:p-8 dark:border-slate-800 dark:bg-slate-900/40"
      >
        <div className="flex flex-wrap items-start justify-between gap-3">
          <p
            data-m302-verdict-text
            className="text-lg font-medium leading-snug tracking-tight text-slate-800 dark:text-slate-100"
          >
            {readiness.verdict}
          </p>
          <span
            data-m302-savings-pill
            className="inline-flex items-center rounded-full border border-slate-200 bg-white px-3 py-1 text-[11px] font-medium tracking-wide text-slate-500 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-400"
          >
            {CUSTOMER_SAVINGS_PILL}
          </span>
        </div>

        <div className="space-y-1">
          <p className="text-[11px] font-medium uppercase tracking-wider text-slate-400 dark:text-slate-500">
            Acceptance criterion
          </p>
          <p data-m302-acceptance-criterion className="text-base leading-relaxed text-slate-700 dark:text-slate-200">
            &ldquo;{ACCEPTANCE_CRITERION}&rdquo;
          </p>
        </div>

        <dl className="grid gap-4 sm:grid-cols-3">
          <div className="space-y-1">
            <dt className="text-[11px] font-medium uppercase tracking-wider text-slate-400 dark:text-slate-500">CPU_LIVE gate</dt>
            <dd data-m302-cpu-gate={gateVerified ? "verified" : "awaiting"} className="text-sm text-slate-700 dark:text-slate-200">
              {gateVerified ? "Verified on benchmark" : "Awaiting verification"}
              {gateVerified ? null : (
                <span data-m302-cpu-gate-reason className="mt-1 block text-xs text-slate-500 dark:text-slate-400">
                  {readiness.cpuLiveGateReason}
                </span>
              )}
            </dd>
          </div>
          <div className="space-y-1">
            <dt className="text-[11px] font-medium uppercase tracking-wider text-slate-400 dark:text-slate-500">
              Virtual Silicon
            </dt>
            <dd data-m302-vs-role className="text-sm text-slate-700 dark:text-slate-200">
              {vsAttached
                ? "Optional added evidence \u00b7 SIMULATION_ONLY"
                : "Not attached \u00b7 optional added evidence only"}
            </dd>
          </div>
          <div className="space-y-1">
            <dt className="text-[11px] font-medium uppercase tracking-wider text-slate-400 dark:text-slate-500">
              Paid conversion
            </dt>
            <dd data-m302-paid-conversion="requires-customer-run" className="text-sm text-slate-700 dark:text-slate-200">
              Requires a customer workload run
            </dd>
          </div>
        </dl>
      </div>

      <div data-m302-proof-drawer className="rounded-2xl border border-slate-200 dark:border-slate-800">
        <button
          type="button"
          data-m302-drawer-toggle
          aria-expanded={drawerExpanded}
          aria-controls={drawerId}
          onClick={() => setDrawerExpanded((v) => !v)}
          className="flex w-full items-center justify-between gap-3 px-5 py-4 text-left text-xs font-medium text-slate-600 dark:text-slate-300"
        >
          <span>{PROOF_DRAWER_LABEL}</span>
          <span aria-hidden="true" className="text-slate-400 dark:text-slate-500">
            {drawerExpanded ? "Hide" : "Show"}
          </span>
        </button>
        {drawerExpanded ? (
          <div id={drawerId} data-m302-drawer-panel className="space-y-4 border-t border-slate-200 px-5 py-4 dark:border-slate-800">
            <dl className="space-y-2">
              <div data-m302-digest-row="M282" className="flex flex-wrap items-baseline justify-between gap-2">
                <dt className="text-xs text-slate-600 dark:text-slate-300">M282 \u00b7 Proof-Acceptance Certificate</dt>
                <dd
                  data-m302-digest-value
                  title={m282CertificateDigest}
                  className="font-mono text-[11px] text-slate-500 dark:text-slate-400"
                >
                  {shortDigest(m282CertificateDigest)}
                </dd>
              </div>
              {pass1Digests.map((item) => (
                <div
                  key={item.milestone}
                  data-m302-digest-row={item.milestone}
                  className="flex flex-wrap items-baseline justify-between gap-2"
                >
                  <dt className="text-xs text-slate-600 dark:text-slate-300">
                    {item.milestone} \u00b7 {item.label}
                  </dt>
                  <dd
                    data-m302-digest-value
                    title={item.digestSha256}
                    className="font-mono text-[11px] text-slate-500 dark:text-slate-400"
                  >
                    {shortDigest(item.digestSha256)}
                  </dd>
                </div>
              ))}
            </dl>
            <p data-m302-offline-note className="text-[11px] leading-relaxed text-slate-400 dark:text-slate-500">
              {OFFLINE_VERIFICATION_NOTE}. Each digest is a SHA-256 seal that can be recomputed independently from the
              landed artifacts.
            </p>
          </div>
        ) : null}
      </div>

      <HonestyFooter show={showFooter} />
    </section>
  );
}

export default AcceptanceProofView;
