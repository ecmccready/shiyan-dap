"use client";

/**
 * M304 - Unified Premium Compute Product Studio Shell.
 * PR 17 of 20 in the M288-M307 sequential additive rollout (Pass 2: Premium Calm Compute Product UI/UX).
 *
 * A serene, executive-ready "use client" shell that composes the landed calm product surfaces
 * (M299 WorkloadValueFlow, M300 MultiscaleTopologyView, M301 OpportunityFieldView) behind one
 * horizontal section tab bar, so only one calm focus area is active at a time. A single
 * synchronized "Virtual Silicon Evidence (SIMULATION_ONLY)" toggle in the top utility bar
 * propagates to every child view. Raw SHA-256 digests live only inside a collapsed-by-default
 * proof drawer, and the verbatim honesty footer appears once, at the bottom of the shell.
 *
 * M302 (AcceptanceProofView) and M303 (VerticalBridgeStrip) landed on origin/main before this
 * shell was finalized, so the Proof & Acceptance tab composes them directly.
 *
 * Honesty: CPU_LIVE is the sole live customer execution substrate. Virtual Silicon evidence is
 * SIMULATION_ONLY, optional, evidence-only, and can never override the CPU_LIVE gate. Customer
 * savings stay unmeasured until a customer run.
 */

import { useId, useState, type ReactNode } from "react";
import WorkloadValueFlow, {
  type WorkloadValueCardInput,
} from "./WorkloadValueFlow";
import MultiscaleTopologyView from "./MultiscaleTopologyView";
import OpportunityFieldView, {
  type OpportunityAxis,
  type OpportunityAxisBarInput,
} from "./OpportunityFieldView";
import AcceptanceProofView, {
  PASS1_REFERENCE_DIGESTS,
  REFERENCE_M282_CERTIFICATE_DIGEST,
} from "./AcceptanceProofView";
import VerticalBridgeStrip, { type VerticalBridgeItemInput } from "./VerticalBridgeStrip";

export const M304_MILESTONE = "M304" as const;
export const M304_CONTRACT = "aethel.product-studio.compute-product-studio-shell/1" as const;
export const M304_PR_POSITION = "PR 17 of 20" as const;

export const COMPUTE_PRODUCT_STUDIO_HONESTY_FOOTER =
  'CPU is the sole live customer execution substrate · GPU/TPU NOT_AVAILABLE · Virtual Silicon SIMULATION_ONLY · 4D-SCP STUB_ONLY · Physical chip NOT_ESTABLISHED · Acquisition gate LOCKED (0 of 5) · Physical board remains "needs real board".' as const;

export const STUDIO_EYEBROW = "Shiyan Compute Studio · Compute & Silicon" as const;
export const STUDIO_HEADLINE = "Verify compute cost efficiency before you scale." as const;
export const CORE_METRIC_LABEL = "Verified useful outcomes / Total compute cost" as const;
export const CUSTOMER_SAVINGS_PILL = "Unmeasured until customer run" as const;
export const VIRTUAL_SILICON_TOGGLE_LABEL = "Virtual Silicon Evidence (SIMULATION_ONLY)" as const;
export const ACCEPTANCE_CRITERION = "demonstrate repeatable, independently verified net compute improvement" as const;
export const ACQUISITION_GATE_BADGE = "Acquisition gate LOCKED (0 of 5)" as const;
export const PROOF_DRAWER_LABEL = "Proof & Verification Drawer" as const;
export const VS_EVIDENCE_TAG = "VS Evidence" as const;

export const STUDIO_TABS = ["value", "topology", "opportunity", "proof"] as const;
export type StudioTabId = (typeof STUDIO_TABS)[number];

export const STUDIO_TAB_LABELS: Readonly<Record<StudioTabId, string>> = Object.freeze({
  value: "Estimate Value",
  topology: "Multiscale Topology",
  opportunity: "Opportunity Field (\u03a6)",
  proof: "Proof & Acceptance",
});

export const STUDIO_AXES = Object.freeze(["compute", "memory", "communication", "synchronization"] as const);

export const CUSTOMER_PIPELINE_STAGES = Object.freeze([
  Object.freeze({ id: "COMMERCIAL_ENTRY", label: "Commercial Entry", acceptsOptionalVirtualSiliconEvidence: false }),
  Object.freeze({ id: "WORKSPACE_A", label: "Workspace A", acceptsOptionalVirtualSiliconEvidence: false }),
  Object.freeze({ id: "WORKBENCH_B", label: "Workbench B", acceptsOptionalVirtualSiliconEvidence: false }),
  Object.freeze({ id: "PROOF", label: "Proof", acceptsOptionalVirtualSiliconEvidence: true }),
  Object.freeze({ id: "ACCEPTANCE", label: "Acceptance", acceptsOptionalVirtualSiliconEvidence: true }),
  Object.freeze({ id: "PAID_CONVERSION", label: "Paid Conversion", acceptsOptionalVirtualSiliconEvidence: false }),
  Object.freeze({ id: "WORKSPACE_A_REENTRY", label: "Workspace A Re-entry", acceptsOptionalVirtualSiliconEvidence: false }),
] as const);

export interface StudioProofDigestInput {
  readonly milestone: string;
  readonly label: string;
  readonly sha256: string;
}

export interface StudioVerticalInput {
  readonly verticalId: string;
  readonly displayName: string;
  readonly stageLabel: string;
  readonly statusBadge: string;
  readonly frontPageOwner: boolean;
}

/** Published Pass 1 manifest digests, rendered only inside the collapsed-by-default proof drawer. */
export const STUDIO_REFERENCE_DIGESTS: readonly StudioProofDigestInput[] = Object.freeze([
  Object.freeze({ milestone: "M288", label: "4D Tesseract Topology", sha256: "7a78e3f13b5acfcbfd659523e011cc7929bc0a843ee9cd5a7b6b221649e0ec91" }),
  Object.freeze({ milestone: "M289", label: "Cost-Conserving Projection", sha256: "b6b10d0146f44c699932e7e8621228cd253656e91c1dbafa1f6b029351d02328" }),
  Object.freeze({ milestone: "M290", label: "Latent Opportunity Field", sha256: "05643cf23301b87472b463cfa07706e1962707b1e8be2009527514ce727b82ca" }),
  Object.freeze({ milestone: "M291", label: "Recursive Multiscale self()", sha256: "ff0e418a39e97d7c557d74f4ac83c6fbf584b9bb9846573c341e5978ff29f6ff" }),
  Object.freeze({ milestone: "M292", label: "Fast-Path Audit Cache", sha256: "effa72273af10d34a68da97f6de536a7607ab67b5165aa5a8556ebcfe755dc53" }),
  Object.freeze({ milestone: "M293", label: "Bottleneck Coupling", sha256: "001c034376b313985e4efa80fa30fb2af51c354d9dd169cf2f052c14b2bdd87b" }),
  Object.freeze({ milestone: "M294", label: "Multiscale Artifact Reuse", sha256: "e106181d145d45fde96cd41827092f581e0de2e17471f052f89797195c0bb514" }),
  Object.freeze({ milestone: "M295", label: "Expanded Calibration Bench", sha256: "24b8d748e8a13bda830bdc9f67df66878ca77f2e6e5c20102064fb7320351ba1" }),
  Object.freeze({ milestone: "M296", label: "Adjacent Domain Contracts", sha256: "8630c2ca499ea6d56e495d27c5ba753ba5c48048ac86589550a91af0d03617f8" }),
  Object.freeze({ milestone: "M297", label: "Multiscale Chip Studio", sha256: "af70b3c92c661ab7df5c1c4865fd511c2760aab52461e92a3bcb8fb721d653e4" }),
] as const);

/** Four retained, separated commercial verticals. Compute & Silicon alone owns the front page. */
export const STUDIO_REFERENCE_VERTICALS: readonly StudioVerticalInput[] = Object.freeze([
  Object.freeze({
    verticalId: "compute-silicon",
    displayName: "Compute & Silicon",
    stageLabel: "Stage 1",
    statusBadge: "Front-page owner",
    frontPageOwner: true,
  }),
  Object.freeze({
    verticalId: "telemetry-governance",
    displayName: "Telemetry & Governance",
    stageLabel: "Stage 2",
    statusBadge: "Separate vertical \u00b7 Horizontal reuse",
    frontPageOwner: false,
  }),
  Object.freeze({
    verticalId: "physical-ai-robotics",
    displayName: "Physical AI & Robotics",
    stageLabel: "Stage 3",
    statusBadge: "Contract defined \u00b7 Not live deployed",
    frontPageOwner: false,
  }),
  Object.freeze({
    verticalId: "medicare-clinical",
    displayName: "Medicare & Clinical",
    stageLabel: "Stage 4",
    statusBadge: "Separate vertical \u00b7 Retained",
    frontPageOwner: false,
  }),
] as const);

export interface StudioHonestyFlags {
  readonly liveCustomerSubstrate: "CPU_LIVE";
  readonly virtualSiliconStatus: "SIMULATION_ONLY";
  readonly customerSavingsStatus: "UNMEASURED_UNTIL_CUSTOMER_RUN";
  readonly evidenceOnly: true;
  readonly canOverrideCpuGate: false;
}

export interface StudioOpportunityInput {
  readonly workloadLabel: string;
  readonly axes: readonly OpportunityAxisBarInput[];
  readonly dominantTargetAxis: OpportunityAxis;
}

export interface StudioTopologyInput {
  readonly conservationResidual?: number;
  readonly balancedCongestionRatio?: number;
  readonly dimensionOrderedCongestionRatio?: number;
}

export interface ComputeProductStudioPayload {
  readonly workloads: readonly WorkloadValueCardInput[];
  readonly opportunity: StudioOpportunityInput;
  readonly topology?: StudioTopologyInput;
  readonly honesty: StudioHonestyFlags;
  readonly proofDigests?: readonly StudioProofDigestInput[];
  readonly verticals?: readonly StudioVerticalInput[];
  /**
   * M308: explicit CPU_LIVE acceptance gate. Required to be a boolean; missing or non-boolean
   * values fail the payload closed. Only `true` lets AcceptanceProofView report the gate verified.
   */
  readonly cpuLiveGatePassed: boolean;
  readonly cpuLiveGateReason?: string;
}

export interface ComputeProductStudioProps {
  readonly payload: ComputeProductStudioPayload | null;
  readonly initialTab?: StudioTabId;
  readonly initialIncludeVirtualSilicon?: boolean;
  readonly loading?: boolean;
  readonly errorMessage?: string | null;
}

export interface StudioPayloadValidation {
  readonly valid: boolean;
  readonly reason: string | null;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function isFiniteNumber(value: unknown): value is number {
  return typeof value === "number" && Number.isFinite(value);
}

function isNonEmptyString(value: unknown): value is string {
  return typeof value === "string" && value.trim().length > 0;
}

function isStudioAxis(value: unknown): value is OpportunityAxis {
  return typeof value === "string" && (STUDIO_AXES as readonly string[]).includes(value);
}

const SHA256_HEX = /^[0-9a-f]{64}$/;

/**
 * Pure validation of an incoming studio payload. Returns { valid, reason } and never throws.
 * Requires non-empty usable workloads, exactly four valid axes in canonical order, and honest
 * substrate flags (CPU_LIVE live substrate, SIMULATION_ONLY Virtual Silicon, savings unmeasured).
 */
export function normalizeStudioPayload(payload: unknown): StudioPayloadValidation {
  if (!isRecord(payload)) return { valid: false, reason: "PAYLOAD_MISSING_OR_NOT_OBJECT" };

  const workloads = payload.workloads;
  if (!Array.isArray(workloads) || workloads.length === 0) {
    return { valid: false, reason: "WORKLOADS_EMPTY" };
  }
  for (const card of workloads) {
    if (!isRecord(card)) return { valid: false, reason: "WORKLOAD_CARD_INVALID" };
    if (!isNonEmptyString(card.workloadClassId) || !isNonEmptyString(card.title)) {
      return { valid: false, reason: "WORKLOAD_CARD_MISSING_IDENTITY" };
    }
    if (
      !isFiniteNumber(card.baselineCostUnits) ||
      card.baselineCostUnits <= 0 ||
      !isFiniteNumber(card.verifiedReducibleUnits) ||
      card.verifiedReducibleUnits < 0 ||
      !isFiniteNumber(card.unverifiedLatentHeadroomUnits) ||
      card.unverifiedLatentHeadroomUnits < 0
    ) {
      return { valid: false, reason: "WORKLOAD_CARD_INVALID_NUMBERS" };
    }
  }

  const opportunity = payload.opportunity;
  if (!isRecord(opportunity)) return { valid: false, reason: "OPPORTUNITY_MISSING" };
  if (!isNonEmptyString(opportunity.workloadLabel)) return { valid: false, reason: "OPPORTUNITY_LABEL_MISSING" };
  if (!isStudioAxis(opportunity.dominantTargetAxis)) return { valid: false, reason: "OPPORTUNITY_DOMINANT_AXIS_INVALID" };
  const axes = opportunity.axes;
  if (!Array.isArray(axes) || axes.length !== STUDIO_AXES.length) {
    return { valid: false, reason: "OPPORTUNITY_AXES_NOT_FOUR" };
  }
  for (let i = 0; i < STUDIO_AXES.length; i += 1) {
    const axis: unknown = axes[i];
    if (!isRecord(axis) || axis.axis !== STUDIO_AXES[i]) {
      return { valid: false, reason: "OPPORTUNITY_AXIS_ORDER_INVALID" };
    }
    const numbers = [axis.baselineCost, axis.phiVerified, axis.phiEstimated, axis.phiResidual, axis.cFloor, axis.captureRatio];
    if (!numbers.every((n) => isFiniteNumber(n) && n >= 0)) {
      return { valid: false, reason: "OPPORTUNITY_AXIS_INVALID_NUMBERS" };
    }
  }

  if (payload.topology !== undefined) {
    if (!isRecord(payload.topology)) return { valid: false, reason: "TOPOLOGY_INVALID" };
    for (const key of ["conservationResidual", "balancedCongestionRatio", "dimensionOrderedCongestionRatio"]) {
      const v = payload.topology[key];
      if (v !== undefined && !isFiniteNumber(v)) return { valid: false, reason: "TOPOLOGY_INVALID_NUMBERS" };
    }
  }

  const honesty = payload.honesty;
  if (!isRecord(honesty)) return { valid: false, reason: "HONESTY_FLAGS_MISSING" };
  if (honesty.liveCustomerSubstrate !== "CPU_LIVE") return { valid: false, reason: "HONESTY_LIVE_SUBSTRATE_INVALID" };
  if (honesty.virtualSiliconStatus !== "SIMULATION_ONLY") return { valid: false, reason: "HONESTY_VIRTUAL_SILICON_INVALID" };
  if (honesty.customerSavingsStatus !== "UNMEASURED_UNTIL_CUSTOMER_RUN") {
    return { valid: false, reason: "HONESTY_SAVINGS_STATUS_INVALID" };
  }
  if (honesty.evidenceOnly !== true || honesty.canOverrideCpuGate !== false) {
    return { valid: false, reason: "HONESTY_EVIDENCE_BOUNDARY_INVALID" };
  }

  if (payload.proofDigests !== undefined) {
    if (!Array.isArray(payload.proofDigests)) return { valid: false, reason: "PROOF_DIGESTS_INVALID" };
    for (const d of payload.proofDigests) {
      if (!isRecord(d) || !isNonEmptyString(d.milestone) || typeof d.sha256 !== "string" || !SHA256_HEX.test(d.sha256)) {
        return { valid: false, reason: "PROOF_DIGEST_INVALID" };
      }
    }
  }

  // M308: the CPU_LIVE gate must be an explicit boolean. Missing, undefined, or non-boolean fails closed.
  if (typeof payload.cpuLiveGatePassed !== "boolean") {
    return { valid: false, reason: "CPU_LIVE_GATE_MISSING_OR_NON_BOOLEAN" };
  }
  if (
    payload.cpuLiveGateReason !== undefined &&
    (typeof payload.cpuLiveGateReason !== "string" || payload.cpuLiveGateReason.trim().length === 0)
  ) {
    return { valid: false, reason: "CPU_LIVE_GATE_REASON_INVALID" };
  }

  if (payload.verticals !== undefined) {
    if (!Array.isArray(payload.verticals) || payload.verticals.length !== 4) {
      return { valid: false, reason: "VERTICALS_NOT_FOUR" };
    }
    const owners = payload.verticals.filter((v) => isRecord(v) && v.frontPageOwner === true);
    if (owners.length !== 1 || !isRecord(owners[0]) || owners[0].verticalId !== "compute-silicon") {
      return { valid: false, reason: "VERTICAL_FRONT_PAGE_OWNER_INVALID" };
    }
  }

  return { valid: true, reason: null };
}

export function isStudioTabId(value: unknown): value is StudioTabId {
  return typeof value === "string" && (STUDIO_TABS as readonly string[]).includes(value);
}

function HonestyFooter() {
  return (
    <footer
      data-m304-honesty-footer
      className="border-t border-slate-100 pt-6 text-[11px] leading-relaxed text-slate-400 dark:border-slate-900 dark:text-slate-500"
    >
      {COMPUTE_PRODUCT_STUDIO_HONESTY_FOOTER}
    </footer>
  );
}

function ShellFrame({ children, state }: { readonly children: ReactNode; readonly state: string }) {
  return (
    <div
      data-m304-compute-product-studio
      data-m304-state={state}
      className="mx-auto w-full max-w-5xl space-y-10 px-4 py-10 sm:px-8 sm:py-14"
    >
      {children}
      <HonestyFooter />
    </div>
  );
}

function FailClosedState({ state, message }: { readonly state: "loading" | "error"; readonly message: string }) {
  return (
    <ShellFrame state={state}>
      <header className="space-y-3">
        <p className="text-[11px] uppercase tracking-[0.22em] text-slate-400 dark:text-slate-500">{STUDIO_EYEBROW}</p>
        <h1 className="text-3xl font-light tracking-tight text-slate-900 sm:text-4xl dark:text-white">{STUDIO_HEADLINE}</h1>
      </header>
      <div
        role={state === "error" ? "alert" : "status"}
        data-m304-banner={state}
        className="rounded-3xl border border-slate-200 bg-slate-50 px-6 py-10 text-center text-sm leading-relaxed text-slate-600 dark:border-slate-800 dark:bg-slate-900/40 dark:text-slate-300"
      >
        {message}
      </div>
    </ShellFrame>
  );
}

/** Four retained, separated commercial verticals mapped from the landed M296 adjacent-domain contracts. */
export const STUDIO_VERTICAL_BRIDGE_ITEMS: readonly VerticalBridgeItemInput[] = Object.freeze([
  Object.freeze({
    id: "compute-silicon",
    title: "Compute & Silicon",
    stageLabel: "Stage 1 \u00b7 Front-Page Owner",
    statusBadge: "CPU_LIVE sole live execution substrate",
    roleSummary:
      "Compute & Silicon is the primary commercial vertical and the sole owner of the front page. Customers move through Commercial Entry, Workspace A, Workbench B, proof, acceptance and paid conversion, measured on the CPU_LIVE substrate. Virtual Silicon appears only as SIMULATION_ONLY added evidence in proof and acceptance.",
    reusedPrimitives: Object.freeze([
      "4d-tesseract-routing",
      "cell-cluster-global-projection",
      "latent-opportunity-field-phi",
      "monotone-rollback-gate",
      "provenance-dag",
      "sealed-audit-manifest",
      "honesty-boundary-check",
      "cost-conservation-receipt",
    ]),
    boundaryLine: "Owns the front page \u00b7 Front-page ownership stays with Compute & Silicon",
    readinessNote: "Live customer execution on CPU_LIVE \u00b7 Customer savings unmeasured until customer run",
    frontPageOwner: true,
    canAlterFrontPageOwnership: false,
    deleted: false,
  }),
  Object.freeze({
    id: "telemetry-governance",
    title: "Telemetry & Governance",
    stageLabel: "Stage 2 \u00b7 Horizontal Evidence",
    statusBadge: "GOVERNANCE_COMPLIANT",
    roleSummary:
      "Telemetry & Governance supplies horizontal day-one evidence across verticals, anchored to the landed M283 governance record. It is read-only evidence and keeps its own separate vertical area.",
    reusedPrimitives: Object.freeze([
      "provenance-dag",
      "sealed-audit-manifest",
      "honesty-boundary-check",
      "cost-conservation-receipt",
    ]),
    boundaryLine: "Separate vertical \u00b7 Cannot alter Compute & Silicon front-page ownership",
    readinessNote: "Horizontal evidence \u00b7 Read-only reuse",
    frontPageOwner: false,
    canAlterFrontPageOwnership: false,
    deleted: false,
  }),
  Object.freeze({
    id: "physical-ai-robotics",
    title: "Physical AI & Robotics",
    stageLabel: "Stage 3 \u00b7 Adjacent Reuse",
    statusBadge: "Contract Defined \u00b7 Not Live Deployed",
    roleSummary:
      "Physical AI & Robotics is the adjacent-possible reuse path. It may reuse Compute & Silicon primitives read-only in its own vertical area, subject to its own verification.",
    reusedPrimitives: Object.freeze([
      "4d-tesseract-routing",
      "cell-cluster-global-projection",
      "latent-opportunity-field-phi",
      "monotone-rollback-gate",
    ]),
    boundaryLine: "Separate vertical \u00b7 Cannot alter Compute & Silicon front-page ownership",
    readinessNote: "Contract defined \u00b7 Not live deployed \u00b7 Needs real board and robot hardware",
    frontPageOwner: false,
    canAlterFrontPageOwnership: false,
    deleted: false,
  }),
  Object.freeze({
    id: "medicare-clinical",
    title: "Medicare & Clinical",
    stageLabel: "Retained Separate Vertical",
    statusBadge: "Never Deleted",
    roleSummary:
      "Medicare & Clinical is retained as its own separate vertical. Its content stays in its own vertical area and is never deleted or moved onto the Compute & Silicon front page.",
    reusedPrimitives: Object.freeze(["sealed-evidence-ledger", "honesty-boundary-check"]),
    boundaryLine: "Separate vertical \u00b7 Cannot alter Compute & Silicon front-page ownership",
    readinessNote: "Retained separate vertical \u00b7 Never deleted",
    frontPageOwner: false,
    canAlterFrontPageOwnership: false,
    deleted: false,
  }),
] as const);

export const STUDIO_M283_GOVERNANCE_DIGEST =
  "2ffde15eb93803ec32e468e3cfc34351a451ba9173f12123b03044ffd9af115a" as const;

function ProofAndAcceptance({
  includeVirtualSilicon,
  digests,
  cpuLiveGatePassed,
}: {
  readonly includeVirtualSilicon: boolean;
  readonly digests: readonly StudioProofDigestInput[];
  readonly cpuLiveGatePassed: boolean;
}) {
  return (
    <div data-m304-proof-panel className="space-y-8">
      <AcceptanceProofView
        m282CertificateDigest={REFERENCE_M282_CERTIFICATE_DIGEST}
        pass1Digests={digests.map((d) => ({ milestone: d.milestone, label: d.label, digestSha256: d.sha256 }))}
        includeVirtualSilicon={includeVirtualSilicon}
        cpuLiveGatePassed={cpuLiveGatePassed === true}
        defaultDrawerExpanded={false}
        showHonestyFooter={false}
      />
      <VerticalBridgeStrip
        verticals={STUDIO_VERTICAL_BRIDGE_ITEMS}
        governanceCompliant={true}
        m283Digest={STUDIO_M283_GOVERNANCE_DIGEST}
        showHonestyFooter={false}
      />
    </div>
  );
}

export function ComputeProductStudio(props: ComputeProductStudioProps) {
  const { payload, initialTab, initialIncludeVirtualSilicon, loading, errorMessage } = props;
  const baseId = useId();
  const [activeTab, setActiveTab] = useState<StudioTabId>(isStudioTabId(initialTab) ? initialTab : "value");
  const [includeVirtualSilicon, setIncludeVirtualSilicon] = useState<boolean>(initialIncludeVirtualSilicon ?? true);

  if (loading === true) {
    return (
      <FailClosedState
        state="loading"
        message="Preparing the compute studio. No figures are shown until the benchmark references are verified."
      />
    );
  }
  if (typeof errorMessage === "string" && errorMessage.length > 0) {
    return (
      <FailClosedState
        state="error"
        message={"Compute studio unavailable. " + errorMessage + " No figures are shown until they can be verified."}
      />
    );
  }
  const validation = normalizeStudioPayload(payload);
  if (!validation.valid || payload === null) {
    return (
      <FailClosedState
        state="error"
        message="Compute studio data could not be verified. No figures are shown until they can be verified."
      />
    );
  }

  const topology = payload.topology ?? {};
  const digests =
    payload.proofDigests && payload.proofDigests.length > 0
      ? payload.proofDigests
      : PASS1_REFERENCE_DIGESTS.map((d) => ({ milestone: d.milestone, label: d.label, sha256: d.digestSha256 }));

  let panel: ReactNode;
  if (activeTab === "topology") {
    panel = (
      <MultiscaleTopologyView
        conservationResidual={topology.conservationResidual}
        balancedCongestionRatio={topology.balancedCongestionRatio}
        dimensionOrderedCongestionRatio={topology.dimensionOrderedCongestionRatio}
        enabled={includeVirtualSilicon}
        showHonestyFooter={false}
      />
    );
  } else if (activeTab === "opportunity") {
    panel = (
      <OpportunityFieldView
        workloadLabel={payload.opportunity.workloadLabel}
        axes={payload.opportunity.axes}
        dominantTargetAxis={payload.opportunity.dominantTargetAxis}
        includeVirtualSilicon={includeVirtualSilicon}
        showHonestyFooter={false}
      />
    );
  } else if (activeTab === "proof") {
    panel = (
      <ProofAndAcceptance
        includeVirtualSilicon={includeVirtualSilicon}
        digests={digests}
        cpuLiveGatePassed={payload.cpuLiveGatePassed === true}
      />
    );
  } else {
    panel = (
      <div data-m304-value-panel>
        <style>{"[data-m304-value-panel] [data-m299-virtual-silicon-toggle]{display:none}"}
        </style>
        <WorkloadValueFlow
          key={includeVirtualSilicon ? "vs-included" : "vs-hidden"}
          workloads={payload.workloads}
          initialIncludeVirtualSilicon={includeVirtualSilicon}
          showHonestyFooter={false}
        />
      </div>
    );
  }

  return (
    <ShellFrame state="ready">
      <header data-m304-hero className="space-y-6">
        <div className="max-w-2xl space-y-4">
          <p className="text-[11px] uppercase tracking-[0.22em] text-slate-400 dark:text-slate-500">{STUDIO_EYEBROW}</p>
          <h1 className="text-3xl font-light tracking-tight text-slate-900 sm:text-4xl dark:text-white">{STUDIO_HEADLINE}</h1>
          <p className="text-sm leading-relaxed text-slate-500 dark:text-slate-400">
            One calm view at a time: estimate value, explore the multiscale topology, compare the opportunity field, and
            review proof and acceptance.
          </p>
        </div>
        <div data-m304-utility-bar className="flex flex-wrap items-center justify-between gap-4">
          <div className="flex flex-wrap gap-2 text-[11px]">
            <span
              data-m304-core-metric-pill
              className="rounded-full border border-emerald-200 px-3 py-1 text-emerald-700 dark:border-emerald-900/60 dark:text-emerald-300"
            >
              {CORE_METRIC_LABEL} · CPU_LIVE
            </span>
            <span
              data-m304-savings-pill
              className="rounded-full border border-slate-200 px-3 py-1 text-slate-500 dark:border-slate-800 dark:text-slate-400"
            >
              {CUSTOMER_SAVINGS_PILL}
            </span>
          </div>
          <button
            type="button"
            aria-pressed={includeVirtualSilicon}
            data-m304-virtual-silicon-toggle
            data-m304-virtual-silicon={includeVirtualSilicon ? "included" : "hidden"}
            data-evidence-only="true"
            data-can-override-cpu-gate="false"
            onClick={() => setIncludeVirtualSilicon((v) => !v)}
            className="inline-flex items-center gap-3 rounded-full border border-slate-200 px-4 py-2 text-xs text-slate-600 transition-colors hover:border-slate-300 focus:outline-none focus-visible:ring-2 focus-visible:ring-slate-400 dark:border-slate-800 dark:text-slate-300"
          >
            <span>{VIRTUAL_SILICON_TOGGLE_LABEL}</span>
            <span
              aria-hidden="true"
              className={
                "inline-flex h-5 w-9 shrink-0 items-center rounded-full px-0.5 transition-colors " +
                (includeVirtualSilicon ? "justify-end bg-slate-900 dark:bg-white" : "justify-start bg-slate-200 dark:bg-slate-700")
              }
            >
              <span className="h-4 w-4 rounded-full bg-white dark:bg-slate-950" />
            </span>
          </button>
        </div>
      </header>

      <nav aria-label="Studio sections" data-m304-tab-bar>
        <div role="group" aria-label="Studio section" className="flex flex-wrap gap-1 border-b border-slate-100 pb-3 dark:border-slate-900">
          {STUDIO_TABS.map((tab) => {
            const active = tab === activeTab;
            return (
              <button
                key={tab}
                type="button"
                id={baseId + "-tab-" + tab}
                aria-pressed={active}
                aria-controls={baseId + "-panel"}
                data-m304-tab={tab}
                data-m304-tab-active={active ? "true" : "false"}
                onClick={() => setActiveTab(tab)}
                className={
                  "rounded-full px-4 py-2 text-sm transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-slate-400 " +
                  (active
                    ? "bg-slate-900 text-white dark:bg-white dark:text-slate-950"
                    : "text-slate-500 hover:text-slate-800 dark:text-slate-400 dark:hover:text-slate-200")
                }
              >
                {STUDIO_TAB_LABELS[tab]}
              </button>
            );
          })}
        </div>
      </nav>

      <div
        id={baseId + "-panel"}
        aria-labelledby={baseId + "-tab-" + activeTab}
        data-m304-active-tab={activeTab}
        data-m304-include-virtual-silicon={includeVirtualSilicon ? "true" : "false"}
        className="min-h-[24rem]"
      >
        {panel}
      </div>
    </ShellFrame>
  );
}

export default ComputeProductStudio;
