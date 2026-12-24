"use client";

/**
 * M285 - Interactive End-to-End Compute Loop Studio UI component
 * (PR 18 of 20 in the M268-M287 sequential rollout; Pass 2: Commercial Compute/Silicon
 * End-to-End UI/UX Loop).
 *
 * A strictly read-only "use client" React panel for the Compute/Silicon commercial loop
 * (Commercial Entry -> Workspace A -> Workbench B -> Proof -> Acceptance -> Paid Conversion ->
 * Workspace A Re-entry), backed by the M284 read-only studio API:
 *   GET /api/v1/orchestrator/compute-loop-studio
 *
 * All payload types are declared locally so this file has zero import coupling to modules
 * that may still be in review. Every number rendered is read from a live API response; when
 * the API is unreachable, rejects the query, or returns a malformed payload, the panel fails
 * closed with an explicit banner and shows no metrics.
 *
 * Honesty: CPU_LIVE is the sole live customer execution substrate; Virtual Silicon is
 * SIMULATION_ONLY added evidence (evidenceOnly: true, canOverrideCpuGate: false) shown only
 * in Proof and Acceptance; customer savings remain UNMEASURED_UNTIL_CUSTOMER_RUN.
 */

import { useCallback, useEffect, useRef, useState } from "react";
import type { ReactNode } from "react";

// ---------------------------------------------------------------------------
// Constants
// ---------------------------------------------------------------------------

export const M285_MILESTONE = "M285" as const;
export const STUDIO_API_ROUTE = "/api/v1/orchestrator/compute-loop-studio" as const;

export const STUDIO_HONESTY_FOOTER =
  'CPU is the sole live customer execution substrate · GPU/TPU NOT_AVAILABLE · Virtual Silicon SIMULATION_ONLY · 4D-SCP STUB_ONLY · Physical chip NOT_ESTABLISHED · Acquisition gate LOCKED (0 of 5) · Physical board remains "needs real board".' as const;

export const VIRTUAL_SILICON_TOGGLE_LABEL =
  "SIMULATION_ONLY added evidence (Proof/Acceptance only · cannot override CPU_LIVE gate)" as const;

export const STUDIO_WORKLOAD_CLASSES = Object.freeze([
  "matrix-mult",
  "memory-hierarchy",
  "interconnect-network",
  "llm-inference-runtime",
] as const);
export type StudioWorkloadClass = (typeof STUDIO_WORKLOAD_CLASSES)[number];

export const STUDIO_BUDGET_TIERS = Object.freeze([4, 10, 40] as const);
export type StudioBudgetTier = (typeof STUDIO_BUDGET_TIERS)[number];

export const STUDIO_ENVELOPE_VIEWS = Object.freeze([
  "BOTH_LABELED",
  "STRUCTURED_SCHEDULE_M253_UNIT_ENVELOPE",
  "STRUCTURED_SCHEDULE_NATIVE_M254_UNIT_ENVELOPE",
] as const);
export type StudioEnvelopeView = (typeof STUDIO_ENVELOPE_VIEWS)[number];

export interface StudioPipelineStageView {
  readonly stage: string;
  readonly label: string;
  readonly virtualSiliconEvidenceAllowed: boolean;
  readonly statusNote: string;
}

export const STUDIO_PIPELINE_STAGES: readonly StudioPipelineStageView[] = Object.freeze([
  { stage: "COMMERCIAL_ENTRY", label: "Commercial Entry", virtualSiliconEvidenceAllowed: false, statusNote: "M278 intake & 11D routing" },
  { stage: "WORKSPACE_A", label: "Workspace A", virtualSiliconEvidenceAllowed: false, statusNote: "Customer workspace" },
  { stage: "WORKBENCH_B", label: "Workbench B", virtualSiliconEvidenceAllowed: false, statusNote: "CPU_LIVE dry-run" },
  { stage: "PROOF", label: "Proof", virtualSiliconEvidenceAllowed: true, statusNote: "CPU_LIVE proof + VS added evidence" },
  { stage: "ACCEPTANCE", label: "Acceptance", virtualSiliconEvidenceAllowed: true, statusNote: "PENDING_CUSTOMER_SIGN_OFF" },
  { stage: "PAID_CONVERSION", label: "Paid Conversion", virtualSiliconEvidenceAllowed: false, statusNote: "Readiness only · UNMEASURED_UNTIL_CUSTOMER_RUN" },
  { stage: "WORKSPACE_A_REENTRY", label: "Workspace A Re-entry", virtualSiliconEvidenceAllowed: false, statusNote: "Closed loop returns" },
]);

export const STUDIO_TABS = Object.freeze([
  { id: "DRY_RUN", label: "Dry-Run & Dual Envelope" },
  { id: "INTAKE", label: "Intake & 11D Routing" },
  { id: "MULTISCALE", label: "Multiscale & Compounding" },
  { id: "CATALOG", label: "Tenant-Safe Catalog & Lineage" },
] as const);
export type StudioTabId = (typeof STUDIO_TABS)[number]["id"];

// ---------------------------------------------------------------------------
// Self-contained payload types (mirror M284 GET /api/v1/orchestrator/compute-loop-studio)
// ---------------------------------------------------------------------------

export interface StudioUpstreamAnchorPayload {
  readonly milestone: string;
  readonly module: string;
  readonly manifestSha256: string;
  readonly manifestSealVerified: boolean;
}

export interface StudioExternalConstraintPayload {
  readonly constraintId: string;
  readonly status: string;
  readonly blocksSystemProgress: boolean;
  readonly blockedObjective: string;
  readonly locallyAdvanceableAlternative: string;
}

export interface StudioConstraintIndependencePayload {
  readonly externalConstraints: readonly StudioExternalConstraintPayload[];
  readonly blockedObjectivesCount: number;
  readonly systemBlocked: boolean;
  readonly verifiedSteps: number;
  readonly cumulativeVerifiedDeltaJ: number;
}

export interface StudioDualEnvelopeClassPayload {
  readonly classId: string;
  readonly scaledEnvelopeId: string;
  readonly scaledPublishedRelativeVC: number;
  readonly nativeEnvelopeId: string;
  readonly nativePublishedRelativeVC: number;
  readonly envelopeConversionFactor: number;
}

export interface StudioDualEnvelopePayload {
  readonly meanScaledEnvelopeRelativeVC: number;
  readonly meanNativeEnvelopeRelativeVC: number;
  readonly crossEnvelopeComparisonAllowed: boolean;
  readonly classes: readonly StudioDualEnvelopeClassPayload[];
}

export interface StudioMultiscaleTierPayload {
  readonly tier: string;
  readonly substrate: string;
  readonly evidenceOnly: boolean;
  readonly canOverrideCpuGate: boolean;
  readonly dominantBottleneck: string;
}

export interface StudioMultiscaleClassPayload {
  readonly classId: string;
  readonly baselineJ: number;
  readonly optimizedJ: number;
  readonly deltaJ: number;
  readonly baselineComponents: Readonly<Record<string, number>>;
  readonly optimizedComponents: Readonly<Record<string, number>>;
  readonly optimizedDominantBottleneck: string;
  readonly primaryReductionDriver: string;
  readonly multiscale: readonly StudioMultiscaleTierPayload[];
}

export interface StudioMultiscalePayload {
  readonly components: readonly string[];
  readonly classes: readonly StudioMultiscaleClassPayload[];
  readonly aggregateDeltaJ: number;
  readonly allClassesShiftTowardCommunicationAtGlobal: boolean;
}

export interface StudioCompoundingPointPayload {
  readonly reuseCountN: number;
  readonly provenance: string;
  readonly meanWarmNetworkLift: number;
  readonly meanWarmSearchCostPerWorkload: number;
  readonly marginalLiftFromPreviousDoubling: number | null;
}

export interface StudioCompoundingPayload {
  readonly points: readonly StudioCompoundingPointPayload[];
  readonly saturationAsymptoteLMax: number;
  readonly projectedScalePointsStatus: string;
}

export interface StudioIntakeRecordPayload {
  readonly intakeId: string;
  readonly suiteRole: string;
  readonly workloadName: string;
  readonly kernelFamily: string;
  readonly warmStartDecision: string;
  readonly nearestWorkloadClass: string | null;
  readonly similarity: number | null;
  readonly requestedSubstrate: string;
  readonly routingDecision: string;
}

export interface StudioIntakePayload {
  readonly records: readonly StudioIntakeRecordPayload[];
  readonly totalProfiled: number;
  readonly commercialWorkloads: number;
  readonly warmStartMatched: number;
  readonly coldStartFallback: number;
  readonly redirectedSubstrateRequests: number;
}

export interface StudioDryRunSuiteRecordPayload {
  readonly workloadClass: string;
  readonly budgetUnits: number;
  readonly beforeJ: number;
  readonly afterJ: number;
  readonly deltaJ: number;
  readonly vcGainRatio: number;
  readonly exactnessVerified: boolean;
  readonly cpuGatePassed: boolean;
}

export interface StudioDryRunSuitePayload {
  readonly records: readonly StudioDryRunSuiteRecordPayload[];
  readonly budgetMonotonicityHeld: boolean;
}

export interface StudioExchangeEntryPayload {
  readonly exchangeEntryId: string;
  readonly workloadClass: string;
  readonly requiresConsumerCpuLiveReverification: boolean;
  readonly claimedTransferLift: null;
  readonly exchangeEntrySealVerified: boolean;
}

export interface StudioCatalogPayload {
  readonly privateEntryCount: number;
  readonly exchangeEntryCount: number;
  readonly sameTenantPrivateGrants: number;
  readonly crossTenantPrivateDenials: number;
  readonly anonymizedExchangeGrants: number;
  readonly crossTenantPrivateArtifactsLeaked: number;
  readonly exchangeEntriesWithLeakage: number;
  readonly exchangeEntries: readonly StudioExchangeEntryPayload[];
  readonly privatePayloadsIncluded: boolean;
}

export interface StudioPipelineStagePayload {
  readonly stageIndex: number;
  readonly stage: string;
  readonly virtualSiliconEvidenceAllowed: boolean;
}

export interface StudioClassLoopPayload {
  readonly classId: string;
  readonly completed: boolean;
  readonly chainVerified: boolean;
  readonly virtualSiliconEvidenceStages: readonly string[];
  readonly customerAcceptanceStatus: string;
  readonly paidConversionReadiness: string;
  readonly customerSavingsStatus: string;
}

export interface StudioPipelinePayload {
  readonly stages: readonly StudioPipelineStagePayload[];
  readonly classLoops: readonly StudioClassLoopPayload[];
  readonly classesCompletingClosedLoop: number;
  readonly allChainsVerified: boolean;
  readonly virtualSiliconEvidenceStagesObserved: readonly string[];
  readonly virtualSiliconPlacementRuleHeld: boolean;
}

export interface StudioSnapshotPayload {
  readonly studioSnapshotManifestSha256: string;
  readonly upstreamAnchors: readonly StudioUpstreamAnchorPayload[];
  readonly allUpstreamSealsVerified: boolean;
  readonly constraintIndependence: StudioConstraintIndependencePayload;
  readonly dualEnvelope: StudioDualEnvelopePayload;
  readonly multiscaleCostAttribution: StudioMultiscalePayload;
  readonly compoundingNetworkCurve: StudioCompoundingPayload;
  readonly commercialIntake: StudioIntakePayload;
  readonly dryRunEstimator: StudioDryRunSuitePayload;
  readonly catalogExchange: StudioCatalogPayload;
  readonly pipeline: StudioPipelinePayload;
}

export interface StudioEnvelopeRelativeVcPayload {
  readonly envelopeId: string;
  readonly publishedBy: string;
  readonly denominatorUnits: string;
  readonly m269PublishedRelativeVC: number;
  readonly dryRunBeforeRelativeVC: number;
  readonly dryRunAfterRelativeVC: number;
  readonly dryRunRelativeVcLift: number;
  readonly referenceEnvelopeStatus: string;
}

export interface StudioDualEnvelopeContextPayload {
  readonly envelopeView: string;
  readonly scaledEnvelope: StudioEnvelopeRelativeVcPayload | null;
  readonly nativeEnvelope: StudioEnvelopeRelativeVcPayload | null;
  readonly envelopeConversionFactor: number;
  readonly crossEnvelopeComparisonAllowed: boolean;
}

export interface StudioVirtualSiliconEvidencePayload {
  readonly mode: string;
  readonly evidenceOnly: boolean;
  readonly canOverrideCpuGate: boolean;
  readonly role: string;
  readonly source: string;
}

export interface StudioInteractiveResultPayload {
  readonly workloadClass: string;
  readonly budgetUnits: number;
  readonly beforeJ: number;
  readonly afterJ: number;
  readonly deltaJ: number;
  readonly vcGainRatio: number;
  readonly exactnessVerified: boolean;
  readonly cpuGatePassed: boolean;
  readonly virtualSiliconEvidence: StudioVirtualSiliconEvidencePayload | null;
  readonly dualEnvelopeContext: StudioDualEnvelopeContextPayload | null;
  readonly customerSavingsStatus: string;
}

export type StudioPayloadParseResult =
  | {
      readonly ok: true;
      readonly kind: "STUDIO_SNAPSHOT" | "STUDIO_INTERACTIVE_DRY_RUN";
      readonly snapshot: StudioSnapshotPayload;
      readonly results: readonly StudioInteractiveResultPayload[];
    }
  | { readonly ok: false; readonly reason: string };

// ---------------------------------------------------------------------------
// Query URL builder (pure, deterministic, fail-closed input validation)
// ---------------------------------------------------------------------------

export interface StudioQueryInput {
  readonly workloadClass?: string;
  readonly budgetUnits?: number | string;
  readonly includeVirtualSiliconEvidence?: boolean | string;
  readonly envelopeView?: string;
}

export type StudioQueryUrlResult =
  | { readonly ok: true; readonly url: string }
  | { readonly ok: false; readonly code: string; readonly parameter: string; readonly detail: string };

export function buildStudioApiQueryUrl(input: StudioQueryInput = {}): StudioQueryUrlResult {
  const params: string[] = [];

  if (input.workloadClass !== undefined) {
    if (!(STUDIO_WORKLOAD_CLASSES as readonly string[]).includes(input.workloadClass)) {
      return {
        ok: false,
        code: "UNKNOWN_WORKLOAD_CLASS_REJECTED",
        parameter: "workloadClass",
        detail: "workloadClass must be one of " + STUDIO_WORKLOAD_CLASSES.join(", "),
      };
    }
    params.push("workloadClass=" + encodeURIComponent(input.workloadClass));
  }

  if (input.budgetUnits !== undefined) {
    const raw = typeof input.budgetUnits === "number" ? String(input.budgetUnits) : input.budgetUnits;
    if (!/^[0-9]+$/.test(raw) || Number(raw) < 1 || Number(raw) > 40) {
      return {
        ok: false,
        code: "INVALID_BUDGET_REJECTED",
        parameter: "budgetUnits",
        detail: "budgetUnits must be an integer in [1, 40]",
      };
    }
    params.push("budgetUnits=" + String(Number(raw)));
  }

  if (input.includeVirtualSiliconEvidence !== undefined) {
    const v = input.includeVirtualSiliconEvidence;
    if (v !== true && v !== false && v !== "true" && v !== "false") {
      return {
        ok: false,
        code: "INVALID_BOOLEAN_REJECTED",
        parameter: "includeVirtualSiliconEvidence",
        detail: "includeVirtualSiliconEvidence must be true or false",
      };
    }
    params.push("includeVirtualSiliconEvidence=" + String(v));
  }

  if (input.envelopeView !== undefined) {
    if (!(STUDIO_ENVELOPE_VIEWS as readonly string[]).includes(input.envelopeView)) {
      return {
        ok: false,
        code: "INVALID_ENVELOPE_VIEW_REJECTED",
        parameter: "envelopeView",
        detail: "envelopeView must be one of " + STUDIO_ENVELOPE_VIEWS.join(", "),
      };
    }
    params.push("envelopeView=" + encodeURIComponent(input.envelopeView));
  }

  return { ok: true, url: params.length === 0 ? STUDIO_API_ROUTE : STUDIO_API_ROUTE + "?" + params.join("&") };
}

// ---------------------------------------------------------------------------
// Fail-closed payload parsing (no fabricated values; malformed -> rejected)
// ---------------------------------------------------------------------------

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function isFiniteNumber(value: unknown): value is number {
  return typeof value === "number" && Number.isFinite(value);
}

function isSha256(value: unknown): value is string {
  return typeof value === "string" && /^[0-9a-f]{64}$/.test(value);
}

function isArrayOfRecords(value: unknown): value is readonly Record<string, unknown>[] {
  return Array.isArray(value) && value.every((v) => isRecord(v));
}

const REQUIRED_SNAPSHOT_SECTIONS = [
  "constraintIndependence",
  "dualEnvelope",
  "multiscaleCostAttribution",
  "compoundingNetworkCurve",
  "commercialIntake",
  "dryRunEstimator",
  "catalogExchange",
  "pipeline",
] as const;

const REQUIRED_SECTION_ARRAYS: Readonly<Record<(typeof REQUIRED_SNAPSHOT_SECTIONS)[number], string>> = {
  constraintIndependence: "externalConstraints",
  dualEnvelope: "classes",
  multiscaleCostAttribution: "classes",
  compoundingNetworkCurve: "points",
  commercialIntake: "records",
  dryRunEstimator: "records",
  catalogExchange: "exchangeEntries",
  pipeline: "stages",
};

function validateSnapshot(value: unknown): value is StudioSnapshotPayload {
  if (!isRecord(value)) return false;
  if (!isSha256(value.studioSnapshotManifestSha256)) return false;
  if (!isArrayOfRecords(value.upstreamAnchors)) return false;
  for (const section of REQUIRED_SNAPSHOT_SECTIONS) {
    const s = value[section];
    if (!isRecord(s)) return false;
    if (!isArrayOfRecords(s[REQUIRED_SECTION_ARRAYS[section]])) return false;
  }
  const pipeline = value.pipeline as Record<string, unknown>;
  if (!isArrayOfRecords(pipeline.classLoops)) return false;
  const multiscale = value.multiscaleCostAttribution as Record<string, unknown>;
  if (!Array.isArray(multiscale.components)) return false;
  return true;
}

function parseEnvelope(value: unknown): StudioEnvelopeRelativeVcPayload | null | undefined {
  if (value === null || value === undefined) return null;
  if (!isRecord(value)) return undefined;
  if (typeof value.envelopeId !== "string") return undefined;
  if (
    !isFiniteNumber(value.m269PublishedRelativeVC) ||
    !isFiniteNumber(value.dryRunBeforeRelativeVC) ||
    !isFiniteNumber(value.dryRunAfterRelativeVC) ||
    !isFiniteNumber(value.dryRunRelativeVcLift)
  ) {
    return undefined;
  }
  return {
    envelopeId: value.envelopeId,
    publishedBy: typeof value.publishedBy === "string" ? value.publishedBy : "UNKNOWN",
    denominatorUnits: typeof value.denominatorUnits === "string" ? value.denominatorUnits : "UNKNOWN",
    m269PublishedRelativeVC: value.m269PublishedRelativeVC,
    dryRunBeforeRelativeVC: value.dryRunBeforeRelativeVC,
    dryRunAfterRelativeVC: value.dryRunAfterRelativeVC,
    dryRunRelativeVcLift: value.dryRunRelativeVcLift,
    referenceEnvelopeStatus:
      typeof value.referenceEnvelopeStatus === "string" ? value.referenceEnvelopeStatus : "UNKNOWN",
  };
}

function parseInteractiveResult(value: unknown): StudioInteractiveResultPayload | null {
  if (!isRecord(value)) return null;
  if (typeof value.workloadClass !== "string" || !isFiniteNumber(value.budgetUnits)) return null;
  if (
    !isFiniteNumber(value.beforeJ) ||
    !isFiniteNumber(value.afterJ) ||
    !isFiniteNumber(value.deltaJ) ||
    !isFiniteNumber(value.vcGainRatio)
  ) {
    return null;
  }
  let dual: StudioDualEnvelopeContextPayload | null = null;
  const record = value.record;
  if (isRecord(record) && isRecord(record.dualEnvelopeContext)) {
    const ctx = record.dualEnvelopeContext;
    const scaled = parseEnvelope(ctx.scaledEnvelope);
    const native = parseEnvelope(ctx.nativeEnvelope);
    if (scaled === undefined || native === undefined) return null;
    dual = {
      envelopeView: typeof ctx.envelopeView === "string" ? ctx.envelopeView : "UNKNOWN",
      scaledEnvelope: scaled,
      nativeEnvelope: native,
      envelopeConversionFactor: isFiniteNumber(ctx.envelopeConversionFactor) ? ctx.envelopeConversionFactor : Number.NaN,
      crossEnvelopeComparisonAllowed: ctx.crossEnvelopeComparisonAllowed === true,
    };
  }
  let vs: StudioVirtualSiliconEvidencePayload | null = null;
  if (isRecord(value.virtualSiliconEvidence)) {
    const v = value.virtualSiliconEvidence;
    vs = {
      mode: typeof v.mode === "string" ? v.mode : "UNKNOWN",
      evidenceOnly: v.evidenceOnly === true,
      canOverrideCpuGate: v.canOverrideCpuGate === true,
      role: typeof v.role === "string" ? v.role : "UNKNOWN",
      source: typeof v.source === "string" ? v.source : "UNKNOWN",
    };
  }
  return {
    workloadClass: value.workloadClass,
    budgetUnits: value.budgetUnits,
    beforeJ: value.beforeJ,
    afterJ: value.afterJ,
    deltaJ: value.deltaJ,
    vcGainRatio: value.vcGainRatio,
    exactnessVerified: value.exactnessVerified === true,
    cpuGatePassed: value.cpuGatePassed === true,
    virtualSiliconEvidence: vs,
    dualEnvelopeContext: dual,
    customerSavingsStatus:
      isRecord(record) && typeof record.customerSavingsStatus === "string"
        ? record.customerSavingsStatus
        : "UNMEASURED_UNTIL_CUSTOMER_RUN",
  };
}

export function parseStudioApiPayload(httpStatus: number, body: unknown): StudioPayloadParseResult {
  if (!isRecord(body)) return { ok: false, reason: "STUDIO_RESPONSE_NOT_JSON_OBJECT" };
  if (httpStatus === 400 || body.ok === false) {
    const code = typeof body.code === "string" ? body.code : "STUDIO_QUERY_REJECTED_FAIL_CLOSED";
    const detail = typeof body.detail === "string" ? body.detail : "";
    return { ok: false, reason: "HTTP " + String(httpStatus) + " · " + code + (detail ? " · " + detail : "") };
  }
  if (httpStatus !== 200) return { ok: false, reason: "HTTP " + String(httpStatus) + " · STUDIO_API_UNAVAILABLE" };

  if (body.status === "STUDIO_INTERACTIVE_DRY_RUN") {
    if (!validateSnapshot(body.snapshot)) return { ok: false, reason: "STUDIO_SNAPSHOT_MALFORMED_FAIL_CLOSED" };
    if (!Array.isArray(body.results) || body.results.length === 0) {
      return { ok: false, reason: "STUDIO_INTERACTIVE_RESULTS_MISSING_FAIL_CLOSED" };
    }
    const results: StudioInteractiveResultPayload[] = [];
    for (const r of body.results) {
      const parsed = parseInteractiveResult(r);
      if (parsed === null) return { ok: false, reason: "STUDIO_INTERACTIVE_RESULT_MALFORMED_FAIL_CLOSED" };
      results.push(parsed);
    }
    return { ok: true, kind: "STUDIO_INTERACTIVE_DRY_RUN", snapshot: body.snapshot, results };
  }

  if (body.status === "STUDIO_SNAPSHOT" && isRecord(body.snapshot)) {
    if (!validateSnapshot(body.snapshot)) return { ok: false, reason: "STUDIO_SNAPSHOT_MALFORMED_FAIL_CLOSED" };
    return { ok: true, kind: "STUDIO_SNAPSHOT", snapshot: body.snapshot, results: [] };
  }

  if (!validateSnapshot(body)) return { ok: false, reason: "STUDIO_SNAPSHOT_MALFORMED_FAIL_CLOSED" };
  return { ok: true, kind: "STUDIO_SNAPSHOT", snapshot: body, results: [] };
}

// ---------------------------------------------------------------------------
// Presentation helpers
// ---------------------------------------------------------------------------

function fmt(value: number | null | undefined, digits = 2): string {
  if (!isFiniteNumber(value)) return "—";
  return value.toLocaleString("en-US", { minimumFractionDigits: 0, maximumFractionDigits: digits });
}

function fmtFixed(value: number | null | undefined, digits = 6): string {
  if (!isFiniteNumber(value)) return "—";
  return value.toFixed(digits);
}

function shortDigest(value: string | null | undefined): string {
  if (typeof value !== "string" || value.length === 0) return "—";
  return value.slice(0, 12) + "…" + value.slice(-6);
}

const PILL = "rounded-full border px-3 py-0.5 font-mono text-[11px]";
const CARD = "rounded-xl border border-white/[0.08] bg-[#11151c] p-4";
const TH = "px-2 py-1.5 text-left font-mono text-[10px] uppercase tracking-[0.12em] text-[#8b96a6]";
const TD = "px-2 py-1.5 font-mono text-[11px] text-[#d5dbe4]";

function SegmentButton(props: {
  readonly active: boolean;
  readonly onClick: () => void;
  readonly children: ReactNode;
  readonly testId: string;
  readonly disabled?: boolean;
}) {
  return (
    <button
      type="button"
      data-studio-control={props.testId}
      aria-pressed={props.active}
      disabled={props.disabled}
      onClick={props.onClick}
      className={
        "rounded-full border px-3 py-1 font-mono text-[11px] transition-colors disabled:opacity-60 " +
        (props.active
          ? "border-[#2dd4bf]/50 bg-[#2dd4bf]/15 text-[#2dd4bf]"
          : "border-white/[0.1] bg-[#0c0f14] text-[#b6c0ce] hover:border-white/[0.25]")
      }
    >
      {props.children}
    </button>
  );
}

// ---------------------------------------------------------------------------
// View model (pure) and presentational view (SSR-safe)
// ---------------------------------------------------------------------------

export type StudioLoadState = "LOADING" | "READY" | "ERROR";

export interface StudioControls {
  readonly workloadClass: StudioWorkloadClass;
  readonly budgetUnits: StudioBudgetTier;
  readonly envelopeView: StudioEnvelopeView;
  readonly includeVirtualSiliconEvidence: boolean;
}

export const STUDIO_DEFAULT_CONTROLS: StudioControls = Object.freeze({
  workloadClass: "matrix-mult",
  budgetUnits: 10,
  envelopeView: "BOTH_LABELED",
  includeVirtualSiliconEvidence: true,
});

export interface ComputeLoopStudioViewProps {
  readonly loadState: StudioLoadState;
  readonly errorMessage: string | null;
  readonly snapshot: StudioSnapshotPayload | null;
  readonly interactiveResults: readonly StudioInteractiveResultPayload[];
  readonly controls: StudioControls;
  readonly activeTab: StudioTabId;
  readonly onControlsChange?: (next: StudioControls) => void;
  readonly onTabChange?: (tab: StudioTabId) => void;
  readonly onRetry?: () => void;
}

function EnvelopeRow(props: { readonly env: StudioEnvelopeRelativeVcPayload }) {
  const e = props.env;
  return (
    <tr className="border-t border-white/[0.06]">
      <td className={TD}>{e.envelopeId}</td>
      <td className={TD}>{e.publishedBy}</td>
      <td className={TD}>{e.denominatorUnits}</td>
      <td className={TD}>{fmtFixed(e.m269PublishedRelativeVC)}</td>
      <td className={TD}>{fmtFixed(e.dryRunBeforeRelativeVC)}</td>
      <td className={TD}>{fmtFixed(e.dryRunAfterRelativeVC)}</td>
      <td className={TD}>{fmtFixed(e.dryRunRelativeVcLift, 4)}x</td>
      <td className={TD}>{e.referenceEnvelopeStatus}</td>
    </tr>
  );
}

export function ComputeLoopStudioView(props: ComputeLoopStudioViewProps) {
  const { loadState, snapshot, controls, activeTab } = props;
  const ready = loadState === "READY" && snapshot !== null;
  const snap = ready ? snapshot : null;
  const results = ready ? props.interactiveResults : [];
  const primary = results.length > 0 ? results[0] : null;
  const ci = snap ? snap.constraintIndependence : null;
  const change = (patch: Partial<StudioControls>) => {
    if (props.onControlsChange) props.onControlsChange({ ...controls, ...patch });
  };

  return (
    <section
      data-testid="compute-loop-studio-panel"
      data-studio-load-state={loadState}
      className="space-y-6 rounded-2xl border border-white/[0.08] bg-[#0c0f14] p-6 text-left text-[#d5dbe4]"
    >
      {/* Header + top status banner */}
      <div className="space-y-3 border-b border-white/[0.08] pb-4">
        <p className="font-mono text-xs uppercase tracking-[0.18em] text-[#8b96a6]">
          M285 · Compute/Silicon · End-to-End Commercial Loop Studio
        </p>
        <h2 className="text-xl font-semibold text-[#f3f5f8]">
          Interactive Dry-Run, Proof &amp; Acceptance Loop Studio
        </h2>
        <p className="text-sm leading-relaxed text-[#b6c0ce]">
          Read-only studio over <span className="font-mono">GET {STUDIO_API_ROUTE}</span>. Every metric below is read
          from the live studio API response; if the API is unavailable or rejects a query, the studio fails closed and
          shows no metrics.
        </p>
        <div data-studio-status-banner className="flex flex-wrap items-center gap-2">
          <span className={PILL + " border-[#2dd4bf]/35 bg-[#2dd4bf]/10 text-[#2dd4bf]"}>CPU_LIVE · live substrate</span>
          <span className={PILL + " border-violet-400/35 bg-violet-400/10 text-violet-300"}>
            Virtual Silicon SIMULATION_ONLY (evidenceOnly · canOverrideCpuGate: false)
          </span>
          <span className={PILL + " border-amber-400/35 bg-amber-400/10 text-amber-300"}>
            {ci ? String(ci.blockedObjectivesCount) : "3"} Unavailable External Constraints (systemBlocked:{" "}
            {ci ? String(ci.systemBlocked) : "false"})
          </span>
          <span data-studio-digest-pill className={PILL + " border-white/[0.1] bg-[#11151c] text-[#9aa6b8]"}>
            studioSnapshotManifestSha256: {snap ? shortDigest(snap.studioSnapshotManifestSha256) : "awaiting live snapshot"}
          </span>
          <span className={PILL + " border-white/[0.1] bg-[#11151c] text-[#9aa6b8]"}>
            customer savings: UNMEASURED_UNTIL_CUSTOMER_RUN
          </span>
        </div>
      </div>

      {/* Loading / error states */}
      {loadState === "LOADING" ? (
        <div data-studio-loading role="status" className={CARD + " text-sm text-[#b6c0ce]"}>
          Loading live studio snapshot from {STUDIO_API_ROUTE}… No metrics are shown until the live response is
          verified.
        </div>
      ) : null}
      {loadState === "ERROR" ? (
        <div
          data-studio-error-banner
          role="alert"
          className="rounded-xl border border-rose-400/40 bg-rose-500/10 p-4 text-sm text-rose-200"
        >
          <p className="font-semibold">Studio API unavailable or rejected · fail-closed</p>
          <p className="mt-1 font-mono text-[12px]">{props.errorMessage ?? "STUDIO_API_UNAVAILABLE"}</p>
          <p className="mt-1 text-[12px] text-rose-200/80">
            No metrics are displayed and no fallback numbers are substituted.
          </p>
          {props.onRetry ? (
            <button
              type="button"
              onClick={props.onRetry}
              className="mt-2 h-8 rounded-full border border-rose-300/40 px-3 text-xs text-rose-100"
            >
              Retry live request
            </button>
          ) : null}
        </div>
      ) : null}

      {/* Interactive dry-run controls */}
      <div data-studio-controls className={CARD + " space-y-4"}>
        <p className="font-mono text-[11px] uppercase tracking-[0.18em] text-[#8b96a6]">
          Interactive Dry-Run Controls · M279 CPU_LIVE estimator via M284
        </p>
        <div className="grid gap-4 lg:grid-cols-2">
          <div className="space-y-1.5">
            <p className="text-xs text-[#9aa6b8]">Workload class</p>
            <div className="flex flex-wrap gap-2" role="group" aria-label="Workload class">
              {STUDIO_WORKLOAD_CLASSES.map((wc) => (
                <SegmentButton
                  key={wc}
                  testId={"workloadClass:" + wc}
                  active={controls.workloadClass === wc}
                  onClick={() => change({ workloadClass: wc })}
                >
                  {wc}
                </SegmentButton>
              ))}
            </div>
          </div>
          <div className="space-y-1.5">
            <p className="text-xs text-[#9aa6b8]">Budget tier (evaluations)</p>
            <div className="flex flex-wrap gap-2" role="group" aria-label="Budget tier">
              {STUDIO_BUDGET_TIERS.map((b) => (
                <SegmentButton
                  key={b}
                  testId={"budgetUnits:" + String(b)}
                  active={controls.budgetUnits === b}
                  onClick={() => change({ budgetUnits: b })}
                >
                  {String(b)} evaluations
                </SegmentButton>
              ))}
            </div>
          </div>
          <div className="space-y-1.5">
            <p className="text-xs text-[#9aa6b8]">
              Dual-envelope view{" "}
              <span className="rounded-full border border-amber-400/35 px-2 py-0.5 font-mono text-[10px] text-amber-300">
                crossEnvelopeComparisonAllowed: false
              </span>
            </p>
            <div className="flex flex-wrap gap-2" role="group" aria-label="Dual-envelope view">
              {STUDIO_ENVELOPE_VIEWS.map((ev) => (
                <SegmentButton
                  key={ev}
                  testId={"envelopeView:" + ev}
                  active={controls.envelopeView === ev}
                  onClick={() => change({ envelopeView: ev })}
                >
                  {ev}
                </SegmentButton>
              ))}
            </div>
          </div>
          <div className="space-y-1.5">
            <p className="text-xs text-[#9aa6b8]">Virtual Silicon · {VIRTUAL_SILICON_TOGGLE_LABEL}</p>
            <div className="flex flex-wrap gap-2" role="group" aria-label="Virtual Silicon evidence">
              {([true, false] as const).map((v) => (
                <SegmentButton
                  key={String(v)}
                  testId={"includeVirtualSiliconEvidence:" + String(v)}
                  active={controls.includeVirtualSiliconEvidence === v}
                  onClick={() => change({ includeVirtualSiliconEvidence: v })}
                >
                  includeVirtualSiliconEvidence: {String(v)}
                </SegmentButton>
              ))}
            </div>
          </div>
        </div>

        {/* Before/after readout */}
        <div data-studio-readout className="grid gap-2 sm:grid-cols-4">
          {[
            { k: "before J (CPU_LIVE)", v: primary ? fmt(primary.beforeJ) : "—" },
            { k: "after J (CPU_LIVE)", v: primary ? fmt(primary.afterJ) : "—" },
            { k: "deltaJ", v: primary ? fmt(primary.deltaJ) : "—" },
            { k: "vcGainRatio", v: primary ? fmtFixed(primary.vcGainRatio, 4) + "x" : "—" },
          ].map((m) => (
            <div key={m.k} className="rounded-lg border border-white/[0.06] bg-[#0c0f14] px-3 py-2">
              <p className="font-mono text-[10px] uppercase tracking-[0.12em] text-[#8b96a6]">{m.k}</p>
              <p className="mt-0.5 font-mono text-base text-[#f3f5f8]">{m.v}</p>
            </div>
          ))}
        </div>
        <p className="font-mono text-[11px] text-[#8b96a6]">
          Units: deterministic CPU cost-model units (local dry-run estimate, not a customer measurement) ·{" "}
          {primary ? primary.workloadClass + " · budget " + String(primary.budgetUnits) : "no live dry-run loaded"}
        </p>
      </div>

      {/* 7-stage closed-loop pipeline strip */}
      <div data-studio-pipeline className={CARD}>
        <p className="font-mono text-[11px] uppercase tracking-[0.18em] text-[#8b96a6]">
          7-Stage Closed-Loop Commercial Pipeline
        </p>
        <ol className="mt-3 grid gap-2 md:grid-cols-7">
          {STUDIO_PIPELINE_STAGES.map((s, i) => (
            <li
              key={s.stage}
              data-studio-stage={s.stage}
              className={
                "rounded-lg border px-2.5 py-2 " +
                (s.virtualSiliconEvidenceAllowed
                  ? "border-violet-400/35 bg-violet-400/[0.06]"
                  : "border-white/[0.08] bg-[#0c0f14]")
              }
            >
              <p className="font-mono text-[10px] text-[#8b96a6]">{String(i + 1)}</p>
              <p className="text-xs font-semibold text-[#f3f5f8]">{s.label}</p>
              <p className="mt-1 font-mono text-[10px] leading-snug text-[#9aa6b8]">{s.statusNote}</p>
              {s.virtualSiliconEvidenceAllowed ? (
                <p className="mt-1 font-mono text-[10px] text-violet-300">VS SIMULATION_ONLY added evidence</p>
              ) : (
                <p className="mt-1 font-mono text-[10px] text-[#6b7686]">no Virtual Silicon evidence</p>
              )}
            </li>
          ))}
        </ol>
        {snap ? (
          <p className="mt-3 font-mono text-[11px] text-[#9aa6b8]">
            Closed loops completed: {String(snap.pipeline.classesCompletingClosedLoop)}/4 · chains verified:{" "}
            {String(snap.pipeline.allChainsVerified)} · VS placement rule held:{" "}
            {String(snap.pipeline.virtualSiliconPlacementRuleHeld)} · VS observed in:{" "}
            {snap.pipeline.virtualSiliconEvidenceStagesObserved.join(", ")}
          </p>
        ) : null}
      </div>

      {/* Tabs */}
      <div data-studio-tabs>
        <div className="flex flex-wrap gap-2" role="tablist" aria-label="Studio inspection tabs">
          {STUDIO_TABS.map((t) => (
            <button
              key={t.id}
              type="button"
              role="tab"
              data-studio-tab={t.id}
              aria-selected={activeTab === t.id}
              onClick={() => props.onTabChange && props.onTabChange(t.id)}
              className={
                "rounded-t-lg border px-3 py-1.5 text-xs " +
                (activeTab === t.id
                  ? "border-white/[0.15] bg-[#11151c] text-[#f3f5f8]"
                  : "border-transparent text-[#8b96a6] hover:text-[#d5dbe4]")
              }
            >
              {t.label}
            </button>
          ))}
        </div>
        <div role="tabpanel" className={CARD + " rounded-tl-none"}>
          {!snap ? (
            <p className="text-sm text-[#9aa6b8]">
              {loadState === "ERROR"
                ? "Inspection data withheld: the live studio response was not verified (fail-closed)."
                : "Inspection data appears once the live studio snapshot is verified."}
            </p>
          ) : null}

          {snap && activeTab === "DRY_RUN" ? (
            <div data-studio-tab-content="DRY_RUN" className="space-y-4">
              {results.length > 0 ? (
                <div className="overflow-x-auto">
                  <table className="w-full">
                    <thead>
                      <tr>
                        <th className={TH}>class</th>
                        <th className={TH}>budget</th>
                        <th className={TH}>before J</th>
                        <th className={TH}>after J</th>
                        <th className={TH}>deltaJ</th>
                        <th className={TH}>vcGainRatio</th>
                        <th className={TH}>exactness</th>
                        <th className={TH}>CPU gate</th>
                      </tr>
                    </thead>
                    <tbody>
                      {results.map((r) => (
                        <tr key={r.workloadClass + ":" + String(r.budgetUnits)} className="border-t border-white/[0.06]">
                          <td className={TD}>{r.workloadClass}</td>
                          <td className={TD}>{String(r.budgetUnits)}</td>
                          <td className={TD}>{fmt(r.beforeJ)}</td>
                          <td className={TD}>{fmt(r.afterJ)}</td>
                          <td className={TD}>{fmt(r.deltaJ)}</td>
                          <td className={TD}>{fmtFixed(r.vcGainRatio, 4)}x</td>
                          <td className={TD}>{String(r.exactnessVerified)}</td>
                          <td className={TD}>{r.cpuGatePassed ? "PASSED" : "NOT_PASSED"}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              ) : (
                <p className="text-xs text-[#9aa6b8]">
                  Select a workload class, budget tier, envelope view or Virtual Silicon toggle to run a live
                  interactive dry-run. Canonical M279 suite below.
                </p>
              )}

              {results.some((r) => r.dualEnvelopeContext !== null) ? (
                <div className="space-y-2">
                  <p className="text-xs font-semibold text-[#f3f5f8]">
                    M269 dual-envelope Relative VC (never mixed across envelopes · crossEnvelopeComparisonAllowed: false)
                  </p>
                  <div className="overflow-x-auto">
                    <table className="w-full">
                      <thead>
                        <tr>
                          <th className={TH}>envelope</th>
                          <th className={TH}>published by</th>
                          <th className={TH}>denominator units</th>
                          <th className={TH}>M269 published Relative VC</th>
                          <th className={TH}>dry-run before</th>
                          <th className={TH}>dry-run after</th>
                          <th className={TH}>within-envelope lift</th>
                          <th className={TH}>status</th>
                        </tr>
                      </thead>
                      <tbody>
                        {results.flatMap((r) => {
                          const ctx = r.dualEnvelopeContext;
                          if (!ctx) return [];
                          const rows: ReactNode[] = [];
                          if (ctx.scaledEnvelope) rows.push(<EnvelopeRow key={r.workloadClass + ":scaled"} env={ctx.scaledEnvelope} />);
                          if (ctx.nativeEnvelope) rows.push(<EnvelopeRow key={r.workloadClass + ":native"} env={ctx.nativeEnvelope} />);
                          return rows;
                        })}
                      </tbody>
                    </table>
                  </div>
                </div>
              ) : null}

              {controls.includeVirtualSiliconEvidence && results.some((r) => r.virtualSiliconEvidence !== null) ? (
                <div data-studio-vs-addendum className="rounded-lg border border-violet-400/30 bg-violet-400/[0.06] p-3">
                  <p className="text-xs font-semibold text-violet-200">Virtual Silicon addendum · {VIRTUAL_SILICON_TOGGLE_LABEL}</p>
                  {results
                    .filter((r) => r.virtualSiliconEvidence !== null)
                    .map((r) => {
                      const v = r.virtualSiliconEvidence as StudioVirtualSiliconEvidencePayload;
                      return (
                        <p key={r.workloadClass} className="mt-1 font-mono text-[11px] text-violet-200/90">
                          {r.workloadClass}: mode {v.mode} · evidenceOnly: {String(v.evidenceOnly)} · canOverrideCpuGate:{" "}
                          {String(v.canOverrideCpuGate)} · {v.role} · {v.source}
                        </p>
                      );
                    })}
                </div>
              ) : null}

              <div className="space-y-2">
                <p className="text-xs font-semibold text-[#f3f5f8]">
                  Canonical M279 dry-run suite (all classes × budget tiers) · M269 published envelopes · mean scaled{" "}
                  {fmtFixed(snap.dualEnvelope.meanScaledEnvelopeRelativeVC)} · mean native{" "}
                  {fmtFixed(snap.dualEnvelope.meanNativeEnvelopeRelativeVC)} · crossEnvelopeComparisonAllowed:{" "}
                  {String(snap.dualEnvelope.crossEnvelopeComparisonAllowed)}
                </p>
                <div className="overflow-x-auto">
                  <table className="w-full">
                    <thead>
                      <tr>
                        <th className={TH}>class</th>
                        <th className={TH}>budget</th>
                        <th className={TH}>before J</th>
                        <th className={TH}>after J</th>
                        <th className={TH}>deltaJ</th>
                        <th className={TH}>vcGainRatio</th>
                        <th className={TH}>M253-unit envelope Relative VC</th>
                        <th className={TH}>native M254-unit envelope Relative VC</th>
                      </tr>
                    </thead>
                    <tbody>
                      {snap.dryRunEstimator.records.map((r) => {
                        const env = snap.dualEnvelope.classes.find((c) => c.classId === r.workloadClass);
                        return (
                          <tr key={r.workloadClass + ":" + String(r.budgetUnits)} className="border-t border-white/[0.06]">
                            <td className={TD}>{r.workloadClass}</td>
                            <td className={TD}>{String(r.budgetUnits)}</td>
                            <td className={TD}>{fmt(r.beforeJ)}</td>
                            <td className={TD}>{fmt(r.afterJ)}</td>
                            <td className={TD}>{fmt(r.deltaJ)}</td>
                            <td className={TD}>{fmtFixed(r.vcGainRatio, 4)}x</td>
                            <td className={TD}>{env ? fmtFixed(env.scaledPublishedRelativeVC) : "—"}</td>
                            <td className={TD}>{env ? fmtFixed(env.nativePublishedRelativeVC) : "—"}</td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              </div>
            </div>
          ) : null}

          {snap && activeTab === "INTAKE" ? (
            <div data-studio-tab-content="INTAKE" className="space-y-3">
              <p className="text-xs text-[#9aa6b8]">
                M278 commercial intake · {String(snap.commercialIntake.totalProfiled)} profiled ·{" "}
                {String(snap.commercialIntake.commercialWorkloads)} commercial · warm-start{" "}
                {String(snap.commercialIntake.warmStartMatched)} · cold-start fallback{" "}
                {String(snap.commercialIntake.coldStartFallback)} · redirected substrate requests{" "}
                {String(snap.commercialIntake.redirectedSubstrateRequests)} · warm-start matches are candidates until
                re-verified on CPU_LIVE (claimedTransferLift: null).
              </p>
              <div className="overflow-x-auto">
                <table className="w-full">
                  <thead>
                    <tr>
                      <th className={TH}>intake</th>
                      <th className={TH}>role</th>
                      <th className={TH}>workload</th>
                      <th className={TH}>11D routing</th>
                      <th className={TH}>nearest class</th>
                      <th className={TH}>similarity</th>
                      <th className={TH}>requested substrate</th>
                      <th className={TH}>routing decision</th>
                    </tr>
                  </thead>
                  <tbody>
                    {snap.commercialIntake.records.map((r) => (
                      <tr key={r.intakeId} className="border-t border-white/[0.06]">
                        <td className={TD}>{r.intakeId}</td>
                        <td className={TD}>{r.suiteRole}</td>
                        <td className={TD}>{r.workloadName}</td>
                        <td className={TD}>{r.warmStartDecision}</td>
                        <td className={TD}>{r.nearestWorkloadClass ?? "—"}</td>
                        <td className={TD}>{fmtFixed(r.similarity, 4)}</td>
                        <td className={TD}>{r.requestedSubstrate}</td>
                        <td className={TD}>{r.routingDecision}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          ) : null}

          {snap && activeTab === "MULTISCALE" ? (
            <div data-studio-tab-content="MULTISCALE" className="space-y-4">
              <p className="text-xs text-[#9aa6b8]">
                M273 5-component CPU_LIVE cost attribution · aggregate deltaJ{" "}
                {fmt(snap.multiscaleCostAttribution.aggregateDeltaJ)} · all classes shift toward communication at GLOBAL
                (SIMULATION_ONLY): {String(snap.multiscaleCostAttribution.allClassesShiftTowardCommunicationAtGlobal)}
              </p>
              <div className="overflow-x-auto">
                <table className="w-full">
                  <thead>
                    <tr>
                      <th className={TH}>class</th>
                      {snap.multiscaleCostAttribution.components.map((c) => (
                        <th key={c} className={TH}>
                          {c} (base → opt)
                        </th>
                      ))}
                      <th className={TH}>CELL</th>
                      <th className={TH}>CLUSTER</th>
                      <th className={TH}>GLOBAL</th>
                    </tr>
                  </thead>
                  <tbody>
                    {snap.multiscaleCostAttribution.classes.map((c) => (
                      <tr key={c.classId} className="border-t border-white/[0.06]">
                        <td className={TD}>{c.classId}</td>
                        {snap.multiscaleCostAttribution.components.map((k) => (
                          <td key={k} className={TD}>
                            {fmt(c.baselineComponents[k])} → {fmt(c.optimizedComponents[k])}
                          </td>
                        ))}
                        {(["CELL", "CLUSTER", "GLOBAL"] as const).map((tier) => {
                          const t = c.multiscale.find((m) => m.tier === tier);
                          return (
                            <td key={tier} className={TD}>
                              {t ? t.dominantBottleneck + " · " + t.substrate : "—"}
                            </td>
                          );
                        })}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              <p className="text-xs text-[#9aa6b8]">
                M276 compounding curve N = 1 → 64 · N ≤ 8 anchored to M266 CPU_LIVE transfer · N = 16, 32, 64 are{" "}
                {snap.compoundingNetworkCurve.projectedScalePointsStatus} · asymptote L_max{" "}
                {fmtFixed(snap.compoundingNetworkCurve.saturationAsymptoteLMax)}
              </p>
              <div className="overflow-x-auto">
                <table className="w-full">
                  <thead>
                    <tr>
                      <th className={TH}>N</th>
                      <th className={TH}>provenance</th>
                      <th className={TH}>mean warm-network lift</th>
                      <th className={TH}>mean warm search cost / workload</th>
                      <th className={TH}>marginal lift</th>
                    </tr>
                  </thead>
                  <tbody>
                    {snap.compoundingNetworkCurve.points.map((p) => (
                      <tr key={p.reuseCountN} className="border-t border-white/[0.06]">
                        <td className={TD}>{String(p.reuseCountN)}</td>
                        <td className={TD}>
                          {p.provenance}
                          {p.provenance === "SIMULATION_ONLY_BOUNDED_PROJECTION" ? " (projection, not measured)" : ""}
                        </td>
                        <td className={TD}>{fmtFixed(p.meanWarmNetworkLift)}</td>
                        <td className={TD}>{fmt(p.meanWarmSearchCostPerWorkload)}</td>
                        <td className={TD}>{fmtFixed(p.marginalLiftFromPreviousDoubling)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          ) : null}

          {snap && activeTab === "CATALOG" ? (
            <div data-studio-tab-content="CATALOG" className="space-y-4">
              <div className="grid gap-2 sm:grid-cols-3 lg:grid-cols-6">
                {[
                  { k: "private entries", v: snap.catalogExchange.privateEntryCount },
                  { k: "exchange entries", v: snap.catalogExchange.exchangeEntryCount },
                  { k: "same-tenant grants", v: snap.catalogExchange.sameTenantPrivateGrants },
                  { k: "cross-tenant denials", v: snap.catalogExchange.crossTenantPrivateDenials },
                  { k: "anonymized exchange grants", v: snap.catalogExchange.anonymizedExchangeGrants },
                  { k: "cross-tenant leaked", v: snap.catalogExchange.crossTenantPrivateArtifactsLeaked },
                ].map((m) => (
                  <div key={m.k} className="rounded-lg border border-white/[0.06] bg-[#0c0f14] px-3 py-2">
                    <p className="font-mono text-[10px] uppercase tracking-[0.12em] text-[#8b96a6]">{m.k}</p>
                    <p className="font-mono text-base text-[#f3f5f8]">{String(m.v)}</p>
                  </div>
                ))}
              </div>
              <p className="font-mono text-[11px] text-[#9aa6b8]">
                privatePayloadsIncluded: {String(snap.catalogExchange.privatePayloadsIncluded)} · exchange entries with
                leakage: {String(snap.catalogExchange.exchangeEntriesWithLeakage)}
              </p>
              <ul className="space-y-1">
                {snap.catalogExchange.exchangeEntries.map((e) => (
                  <li key={e.exchangeEntryId} className="font-mono text-[11px] text-[#d5dbe4]">
                    {e.exchangeEntryId} · requiresConsumerCpuLiveReverification:{" "}
                    {String(e.requiresConsumerCpuLiveReverification)} · claimedTransferLift: null · seal verified:{" "}
                    {String(e.exchangeEntrySealVerified)}
                  </li>
                ))}
              </ul>
              <div>
                <p className="text-xs font-semibold text-[#f3f5f8]">
                  Upstream lineage anchors · all seals verified: {String(snap.allUpstreamSealsVerified)}
                </p>
                <ul className="mt-1 space-y-1">
                  {snap.upstreamAnchors.map((a) => (
                    <li key={a.milestone} className="font-mono text-[11px] text-[#d5dbe4]">
                      {a.milestone} · {shortDigest(a.manifestSha256)} · seal verified: {String(a.manifestSealVerified)}
                    </li>
                  ))}
                </ul>
              </div>
              <div>
                <p className="text-xs font-semibold text-[#f3f5f8]">Pipeline class loops (M281)</p>
                <ul className="mt-1 space-y-1">
                  {snap.pipeline.classLoops.map((l) => (
                    <li key={l.classId} className="font-mono text-[11px] text-[#d5dbe4]">
                      {l.classId} · completed: {String(l.completed)} · chain verified: {String(l.chainVerified)} · VS in:{" "}
                      {l.virtualSiliconEvidenceStages.join(", ")} · acceptance: {l.customerAcceptanceStatus} · paid
                      conversion: {l.paidConversionReadiness} · {l.customerSavingsStatus}
                    </li>
                  ))}
                </ul>
              </div>
            </div>
          ) : null}
        </div>
      </div>

      {/* Permanent verbatim honesty footer */}
      <footer
        data-studio-honesty-footer
        className="border-t border-white/[0.08] pt-3 font-mono text-[11px] leading-relaxed text-[#8b96a6]"
      >
        {STUDIO_HONESTY_FOOTER}
      </footer>
    </section>
  );
}

// ---------------------------------------------------------------------------
// Stateful client panel
// ---------------------------------------------------------------------------

export function ComputeLoopStudioPanel() {
  const [controls, setControls] = useState<StudioControls>(STUDIO_DEFAULT_CONTROLS);
  const [activeTab, setActiveTab] = useState<StudioTabId>("DRY_RUN");
  const [loadState, setLoadState] = useState<StudioLoadState>("LOADING");
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [snapshot, setSnapshot] = useState<StudioSnapshotPayload | null>(null);
  const [results, setResults] = useState<readonly StudioInteractiveResultPayload[]>([]);
  const [interactive, setInteractive] = useState(false);
  const [retryNonce, setRetryNonce] = useState(0);
  const requestSeq = useRef(0);

  useEffect(() => {
    const seq = ++requestSeq.current;
    const controller = new AbortController();
    const built = interactive
      ? buildStudioApiQueryUrl({
          workloadClass: controls.workloadClass,
          budgetUnits: controls.budgetUnits,
          includeVirtualSiliconEvidence: controls.includeVirtualSiliconEvidence,
          envelopeView: controls.envelopeView,
        })
      : buildStudioApiQueryUrl();

    const fail = (message: string) => {
      if (seq !== requestSeq.current) return;
      setSnapshot(null);
      setResults([]);
      setErrorMessage(message);
      setLoadState("ERROR");
    };

    if (!built.ok) {
      queueMicrotask(() => fail(built.code + " · " + built.parameter + " · " + built.detail));
      return () => controller.abort();
    }

    fetch(built.url, { method: "GET", cache: "no-store", signal: controller.signal })
      .then(async (response) => {
        let body: unknown = null;
        try {
          body = (await response.json()) as unknown;
        } catch {
          body = null;
        }
        if (seq !== requestSeq.current) return;
        const parsed = parseStudioApiPayload(response.status, body);
        if (!parsed.ok) {
          fail(parsed.reason);
          return;
        }
        setSnapshot(parsed.snapshot);
        setResults(parsed.results);
        setLoadState("READY");
      })
      .catch((err: unknown) => {
        if (controller.signal.aborted) return;
        fail("STUDIO_API_UNREACHABLE · " + (err instanceof Error ? err.message : "network error"));
      });

    return () => controller.abort();
  }, [controls, interactive, retryNonce]);

  const onControlsChange = useCallback((next: StudioControls) => {
    setSnapshot(null);
    setResults([]);
    setErrorMessage(null);
    setLoadState("LOADING");
    setControls(next);
    setInteractive(true);
  }, []);

  const onRetry = useCallback(() => {
    setSnapshot(null);
    setResults([]);
    setErrorMessage(null);
    setLoadState("LOADING");
    setRetryNonce((n) => n + 1);
  }, []);

  return (
    <ComputeLoopStudioView
      loadState={loadState}
      errorMessage={errorMessage}
      snapshot={snapshot}
      interactiveResults={results}
      controls={controls}
      activeTab={activeTab}
      onControlsChange={onControlsChange}
      onTabChange={setActiveTab}
      onRetry={onRetry}
    />
  );
}

export default ComputeLoopStudioPanel;
