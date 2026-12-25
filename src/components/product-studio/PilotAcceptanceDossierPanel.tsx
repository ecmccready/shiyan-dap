"use client";

/**
 * M325 - Interactive Pilot Acceptance & Verifiable Dossier Studio UI.
 * PR 18 of 20 in the M308-M327 sequential additive rollout (Pass 4: End-to-End Premium Product UI/UX Loop).
 *
 * A calm, executive-grade "use client" panel that lets a commercial evaluator:
 *   - inspect the Stage 1 (Compute/Silicon, front-page owner), Stage 2 (Telemetry/Governance) and
 *     Stage 3 (Physical AI/Robotics) pilot acceptance criteria from M318, anchored verbatim to
 *     "demonstrate repeatable, independently verified net compute improvement" with core metric
 *     "Verified useful outcomes / Total compute cost",
 *   - toggle optional SIMULATION_ONLY Virtual Silicon evidence (evidence only, never able to override
 *     the CPU_LIVE gate) and see the sealed M319 dossier switch to its matching variant,
 *   - follow the 7-stage commercial pipeline, where Virtual Silicon evidence appears only on Proof and Acceptance,
 *   - preview, copy and download the sealed M319 verifiable acceptance dossier (JSON and Markdown).
 *
 * Browser safety: this component imports only React. Callers map the landed M318 and M319 outputs into
 * plain, self-contained props outside the client bundle.
 *
 * Fail-closed: the panel is ready ONLY when cpuLiveGatePassed === true, the active dossier variant carries
 * valid 64-hex dossierSealSha256 and markdownSha256 digests with a Markdown preview, every supplied dossier
 * variant is verified and consistent with its CPU_LIVE gate, the three pilot contracts are accepted with the
 * verbatim criterion, the pipeline is the canonical 7-stage path with Virtual Silicon allowed only on Proof
 * and Acceptance, and customer savings stay "UNMEASURED_UNTIL_CUSTOMER_RUN" while realCustomerRunCount is 0.
 * Omitted, undefined, false, or non-boolean cpuLiveGatePassed never passes, and includeVirtualSilicon === true
 * never turns a failing or missing CPU_LIVE gate into a pass.
 */

import { useId, useState } from "react";

export const M325_MILESTONE = "M325" as const;
export const M325_CONTRACT = "aethel.product-studio.pilot-acceptance-dossier-panel/1" as const;
export const M325_PR_POSITION = "PR 18 of 20 (M308-M327)" as const;

export const PILOT_DOSSIER_HONESTY_FOOTER =
  'CPU is the sole live customer execution substrate · GPU/TPU NOT_AVAILABLE · Virtual Silicon SIMULATION_ONLY · 4D-SCP STUB_ONLY · Physical chip NOT_ESTABLISHED · Acquisition gate LOCKED (0 of 5) · Physical board remains "needs real board".' as const;

export const PILOT_DOSSIER_EYEBROW = "Pilot Acceptance & Verifiable Dossier" as const;
export const PILOT_DOSSIER_HEADLINE = "Pilot acceptance criteria and sealed proof dossier." as const;
export const PILOT_DOSSIER_SUBLINE =
  "Review what a pilot must demonstrate, follow the commercial path from first contact to re-entry, and preview the sealed acceptance dossier a buyer can verify independently." as const;
export const ACCEPTANCE_CRITERION = "demonstrate repeatable, independently verified net compute improvement" as const;
export const CORE_METRIC = "Verified useful outcomes / Total compute cost" as const;
export const VC_DEFINITION_LABEL = "VC = Verified Useful Outcomes / Total Cost of Compute" as const;
export const ACCEPTANCE_CRITERION_LEAD = "Every pilot must" as const;
export const CUSTOMER_SAVINGS_PILL = "Unmeasured until customer run" as const;
export const VS_TOGGLE_LABEL = "Include optional Virtual Silicon evidence" as const;
export const VS_TOGGLE_NOTE =
  "Virtual Silicon evidence is SIMULATION_ONLY and evidence only. It never changes the CPU_LIVE acceptance gate." as const;
export const VS_EVIDENCE_TAG = "VS Evidence" as const;
export const PIPELINE_NOTE =
  "Optional Virtual Silicon evidence may be added only at Proof and Acceptance, and only as SIMULATION_ONLY evidence." as const;
export const DOSSIER_DRAWER_LABEL = "Preview verifiable acceptance dossier" as const;
export const CPU_GATE_PASSED_LABEL = "CPU_LIVE acceptance gate passed" as const;
export const UNAVAILABLE_TITLE = "Pilot acceptance and dossier unavailable" as const;
export const UNAVAILABLE_BODY =
  "The CPU_LIVE acceptance gate or the sealed dossier could not be confirmed, so no acceptance criteria, pipeline, or dossier is shown." as const;

export const READY_STATUS = "PILOT_DOSSIER_READY" as const;
export const FAIL_CLOSED_STATUS = "UNVERIFIED_FAIL_CLOSED" as const;

export const PIPELINE_STAGE_NAMES = Object.freeze([
  "Commercial Entry",
  "Workspace A",
  "Workbench B",
  "Proof",
  "Acceptance",
  "Paid Conversion",
  "Workspace A Re-entry",
] as const);

export const VS_ALLOWED_STAGES: readonly string[] = Object.freeze(["Proof", "Acceptance"]);

export const PILOT_VERTICAL_ORDER = Object.freeze([
  "compute-silicon",
  "telemetry-governance",
  "physical-ai-robotics",
] as const);

export type PilotDossierStatus = typeof READY_STATUS | typeof FAIL_CLOSED_STATUS;
export type ExplicitBooleanStatus = "TRUE" | "FALSE" | "MISSING" | "INVALID";
export type DossierVariantKey = "withoutVirtualSilicon" | "withVirtualSilicon";

export type PilotDossierFailureReason =
  | "INPUT_MISSING"
  | "CPU_LIVE_GATE_NOT_PASSED"
  | "INCLUDE_VIRTUAL_SILICON_INVALID"
  | "DOSSIERS_MISSING"
  | "ACTIVE_DOSSIER_MISSING"
  | "DOSSIER_SEAL_INVALID"
  | "MARKDOWN_SHA256_INVALID"
  | "MARKDOWN_PREVIEW_MISSING"
  | "DOSSIER_NOT_VERIFIED"
  | "DOSSIER_VARIANT_MISMATCH"
  | "DOSSIER_CPU_GATE_MISMATCH"
  | "VS_EVIDENCE_BOUNDARY_VIOLATION"
  | "DOSSIER_VARIANTS_NOT_DISTINCT"
  | "PILOTS_MISSING"
  | "PILOT_MALFORMED"
  | "PILOT_NOT_ACCEPTED"
  | "PILOT_CRITERION_MISMATCH"
  | "PILOT_CORE_METRIC_MISMATCH"
  | "PIPELINE_MISSING"
  | "PIPELINE_STAGE_MISMATCH"
  | "PIPELINE_VS_BOUNDARY_VIOLATION"
  | "CUSTOMER_RUN_COUNT_INVALID"
  | "CUSTOMER_SAVINGS_STATUS_VIOLATION"
  | "ACHIEVED_SAVINGS_CLAIMED";

export interface DossierVariantInput {
  readonly includeOptionalVirtualSilicon?: unknown;
  readonly dossierSealSha256?: unknown;
  readonly markdownSha256?: unknown;
  readonly markdownDossier?: unknown;
  readonly jsonText?: unknown;
  readonly dossierVerified?: unknown;
  readonly cpuLiveGatePassed?: unknown;
  readonly virtualSiliconEvidenceOnly?: unknown;
  readonly virtualSiliconCanOverrideCpuGate?: unknown;
}

export interface PilotContractInput {
  readonly accepted?: unknown;
  readonly pilotId?: unknown;
  readonly vertical?: unknown;
  readonly verticalStage?: unknown;
  readonly verticalStageLabel?: unknown;
  readonly workloadFamily?: unknown;
  readonly acceptanceCriterion?: unknown;
  readonly coreMetric?: unknown;
  readonly minRepeatableRuns?: unknown;
  readonly minNetVcImprovementPct?: unknown;
  readonly exactOutputParityRequired?: unknown;
  readonly independentVerifierRequired?: unknown;
  readonly pilotContractSha256?: unknown;
}

export interface PipelineStageInput {
  readonly order?: unknown;
  readonly stage?: unknown;
  readonly virtualSiliconEvidenceAllowed?: unknown;
  readonly virtualSiliconEvidenceOnly?: unknown;
  readonly virtualSiliconCanOverrideCpuGate?: unknown;
}

export interface PilotDossierUiInput {
  readonly cpuLiveGatePassed?: unknown;
  readonly includeVirtualSilicon?: unknown;
  readonly dossierWithoutVirtualSilicon?: DossierVariantInput | null;
  readonly dossierWithVirtualSilicon?: DossierVariantInput | null;
  readonly pilots?: readonly PilotContractInput[];
  readonly pipelineStages?: readonly PipelineStageInput[];
  readonly acceptanceCriterion?: unknown;
  readonly coreMetric?: unknown;
  readonly realCustomerRunCount?: unknown;
  readonly customerSavingsStatus?: unknown;
  readonly achievedSavingsClaimed?: unknown;
  readonly virtualSiliconEvidenceOnly?: unknown;
  readonly virtualSiliconCanOverrideCpuGate?: unknown;
}

export interface DossierVariantView {
  readonly variant: DossierVariantKey;
  readonly includeVirtualSilicon: boolean;
  readonly dossierSealSha256: string;
  readonly markdownSha256: string;
  readonly markdownDossier: string;
  readonly jsonText: string | null;
  readonly virtualSiliconEvidenceIncluded: boolean;
}

export interface PilotContractView {
  readonly pilotId: string;
  readonly vertical: string;
  readonly verticalStage: 1 | 2 | 3;
  readonly verticalStageLabel: string;
  readonly workloadFamily: string;
  readonly minRepeatableRuns: number;
  readonly minNetVcImprovementPct: number;
  readonly exactOutputParityRequired: true;
  readonly independentVerifierRequired: true;
  readonly pilotContractSha256: string | null;
}

export interface PipelineStageView {
  readonly order: number;
  readonly stage: string;
  readonly virtualSiliconEvidenceAllowed: boolean;
}

export interface PilotDossierUiState {
  readonly ready: boolean;
  readonly status: PilotDossierStatus;
  readonly failureReasons: readonly PilotDossierFailureReason[];
  readonly cpuLiveGateStatus: ExplicitBooleanStatus;
  readonly cpuLiveGatePassed: boolean;
  readonly includeVirtualSilicon: boolean;
  readonly activeVariant: DossierVariantKey | null;
  readonly activeDossier: DossierVariantView | null;
  readonly dossierWithoutVirtualSilicon: DossierVariantView | null;
  readonly dossierWithVirtualSilicon: DossierVariantView | null;
  readonly pilots: readonly PilotContractView[];
  readonly pipelineStages: readonly PipelineStageView[];
  readonly acceptanceCriterion: typeof ACCEPTANCE_CRITERION;
  readonly coreMetric: typeof CORE_METRIC;
  readonly realCustomerRunCount: number | null;
  readonly customerSavingsStatus: "UNMEASURED_UNTIL_CUSTOMER_RUN" | string | null;
  readonly virtualSiliconEvidenceOnly: true;
  readonly canOverrideCpuGate: false;
  readonly virtualSiliconChangedCpuGate: false;
  readonly claimedAchievedSavings: false;
}

const HEX64 = /^[0-9a-f]{64}$/;

export function classifyExplicitBoolean(value: unknown): ExplicitBooleanStatus {
  if (value === true) return "TRUE";
  if (value === false) return "FALSE";
  if (value === undefined || value === null) return "MISSING";
  return "INVALID";
}

export function isSha256Hex(value: unknown): value is string {
  return typeof value === "string" && HEX64.test(value);
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return value !== null && typeof value === "object" && !Array.isArray(value);
}

function isNonEmptyString(value: unknown): value is string {
  return typeof value === "string" && value.trim().length > 0;
}

function failClosedState(
  reasons: readonly PilotDossierFailureReason[],
  cpuStatus: ExplicitBooleanStatus,
  includeVirtualSilicon: boolean,
): PilotDossierUiState {
  return Object.freeze({
    ready: false,
    status: FAIL_CLOSED_STATUS,
    failureReasons: Object.freeze([...reasons]),
    cpuLiveGateStatus: cpuStatus,
    cpuLiveGatePassed: false,
    includeVirtualSilicon,
    activeVariant: null,
    activeDossier: null,
    dossierWithoutVirtualSilicon: null,
    dossierWithVirtualSilicon: null,
    pilots: Object.freeze([]),
    pipelineStages: Object.freeze([]),
    acceptanceCriterion: ACCEPTANCE_CRITERION,
    coreMetric: CORE_METRIC,
    realCustomerRunCount: null,
    customerSavingsStatus: null,
    virtualSiliconEvidenceOnly: true as const,
    canOverrideCpuGate: false as const,
    virtualSiliconChangedCpuGate: false as const,
    claimedAchievedSavings: false as const,
  });
}

interface VariantCheck {
  readonly view: DossierVariantView | null;
  readonly reasons: PilotDossierFailureReason[];
}

function checkVariant(raw: unknown, expectVs: boolean, key: DossierVariantKey): VariantCheck {
  const reasons: PilotDossierFailureReason[] = [];
  if (!isRecord(raw)) {
    reasons.push("ACTIVE_DOSSIER_MISSING");
    return { view: null, reasons };
  }
  if (!isSha256Hex(raw.dossierSealSha256)) reasons.push("DOSSIER_SEAL_INVALID");
  if (!isSha256Hex(raw.markdownSha256)) reasons.push("MARKDOWN_SHA256_INVALID");
  if (!isNonEmptyString(raw.markdownDossier)) reasons.push("MARKDOWN_PREVIEW_MISSING");
  if (raw.dossierVerified !== undefined && raw.dossierVerified !== true) reasons.push("DOSSIER_NOT_VERIFIED");
  if (raw.includeOptionalVirtualSilicon !== undefined && raw.includeOptionalVirtualSilicon !== expectVs) {
    reasons.push("DOSSIER_VARIANT_MISMATCH");
  }
  // A dossier variant carries its own CPU_LIVE gate verdict; it must be an explicit pass.
  if (raw.cpuLiveGatePassed !== undefined && raw.cpuLiveGatePassed !== true) reasons.push("DOSSIER_CPU_GATE_MISMATCH");
  if (raw.virtualSiliconCanOverrideCpuGate !== undefined && raw.virtualSiliconCanOverrideCpuGate !== false) {
    reasons.push("VS_EVIDENCE_BOUNDARY_VIOLATION");
  }
  if (raw.virtualSiliconEvidenceOnly !== undefined && raw.virtualSiliconEvidenceOnly !== true) {
    reasons.push("VS_EVIDENCE_BOUNDARY_VIOLATION");
  }
  if (reasons.length > 0) return { view: null, reasons };
  return {
    view: {
      variant: key,
      includeVirtualSilicon: expectVs,
      dossierSealSha256: raw.dossierSealSha256 as string,
      markdownSha256: raw.markdownSha256 as string,
      markdownDossier: raw.markdownDossier as string,
      jsonText: isNonEmptyString(raw.jsonText) ? raw.jsonText : null,
      virtualSiliconEvidenceIncluded: expectVs,
    },
    reasons,
  };
}

/**
 * Pure, deterministic, strictly fail-closed derivation of the pilot acceptance and dossier UI state.
 * Virtual Silicon is optional added evidence only; it never contributes to, and never overrides, the CPU_LIVE gate.
 */
export function derivePilotDossierUiState(
  input: PilotDossierUiInput | null | undefined,
  includeVirtualSiliconOverride?: boolean,
): PilotDossierUiState {
  if (!isRecord(input)) return failClosedState(["INPUT_MISSING"], "MISSING", false);

  const reasons: PilotDossierFailureReason[] = [];
  const cpuStatus = classifyExplicitBoolean(input.cpuLiveGatePassed);

  // Strict: only an explicit boolean true passes. Omitted, undefined, null, false, or non-boolean fails closed.
  if (input.cpuLiveGatePassed !== true) reasons.push("CPU_LIVE_GATE_NOT_PASSED");

  let includeVs = false;
  // A supplied includeVirtualSilicon must be a real boolean even when the UI toggle overrides the active variant.
  if (
    input.includeVirtualSilicon !== undefined &&
    input.includeVirtualSilicon !== true &&
    input.includeVirtualSilicon !== false
  ) {
    reasons.push("INCLUDE_VIRTUAL_SILICON_INVALID");
  }
  if (includeVirtualSiliconOverride !== undefined) {
    if (includeVirtualSiliconOverride === true) includeVs = true;
    else if (includeVirtualSiliconOverride !== false) reasons.push("INCLUDE_VIRTUAL_SILICON_INVALID");
  } else if (input.includeVirtualSilicon !== undefined) {
    if (input.includeVirtualSilicon === true) includeVs = true;
    else if (input.includeVirtualSilicon !== false) reasons.push("INCLUDE_VIRTUAL_SILICON_INVALID");
  }

  if (input.virtualSiliconCanOverrideCpuGate !== undefined && input.virtualSiliconCanOverrideCpuGate !== false) {
    reasons.push("VS_EVIDENCE_BOUNDARY_VIOLATION");
  }
  if (input.virtualSiliconEvidenceOnly !== undefined && input.virtualSiliconEvidenceOnly !== true) {
    reasons.push("VS_EVIDENCE_BOUNDARY_VIOLATION");
  }

  // Dossier variants: the active variant must be valid; any supplied variant must be consistent.
  let withoutView: DossierVariantView | null = null;
  let withView: DossierVariantView | null = null;
  const rawWithout = input.dossierWithoutVirtualSilicon;
  const rawWith = input.dossierWithVirtualSilicon;
  if ((rawWithout === undefined || rawWithout === null) && (rawWith === undefined || rawWith === null)) {
    reasons.push("DOSSIERS_MISSING");
  } else {
    if (rawWithout !== undefined && rawWithout !== null) {
      const c = checkVariant(rawWithout, false, "withoutVirtualSilicon");
      withoutView = c.view;
      reasons.push(...c.reasons);
    }
    if (rawWith !== undefined && rawWith !== null) {
      const c = checkVariant(rawWith, true, "withVirtualSilicon");
      withView = c.view;
      reasons.push(...c.reasons);
    }
    const activeRaw = includeVs ? rawWith : rawWithout;
    if (activeRaw === undefined || activeRaw === null) reasons.push("ACTIVE_DOSSIER_MISSING");
    if (withoutView && withView && withoutView.dossierSealSha256 === withView.dossierSealSha256) {
      reasons.push("DOSSIER_VARIANTS_NOT_DISTINCT");
    }
  }

  if (input.acceptanceCriterion !== undefined && input.acceptanceCriterion !== ACCEPTANCE_CRITERION) {
    reasons.push("PILOT_CRITERION_MISMATCH");
  }
  if (input.coreMetric !== undefined && input.coreMetric !== CORE_METRIC) {
    reasons.push("PILOT_CORE_METRIC_MISMATCH");
  }

  // Pilot contracts: Stage 1, Stage 2, Stage 3 in order, each accepted with the verbatim criterion.
  const pilots: PilotContractView[] = [];
  const rawPilots = input.pilots;
  if (!Array.isArray(rawPilots) || rawPilots.length !== PILOT_VERTICAL_ORDER.length) {
    reasons.push("PILOTS_MISSING");
  } else {
    for (let i = 0; i < rawPilots.length; i++) {
      const p: unknown = rawPilots[i];
      if (!isRecord(p)) {
        reasons.push("PILOT_MALFORMED");
        continue;
      }
      if (p.accepted !== true) reasons.push("PILOT_NOT_ACCEPTED");
      if (p.acceptanceCriterion !== ACCEPTANCE_CRITERION) reasons.push("PILOT_CRITERION_MISMATCH");
      if (p.coreMetric !== CORE_METRIC) reasons.push("PILOT_CORE_METRIC_MISMATCH");
      const runs = p.minRepeatableRuns;
      const pct = p.minNetVcImprovementPct;
      if (
        p.vertical !== PILOT_VERTICAL_ORDER[i] ||
        p.verticalStage !== i + 1 ||
        !isNonEmptyString(p.pilotId) ||
        !isNonEmptyString(p.verticalStageLabel) ||
        !isNonEmptyString(p.workloadFamily) ||
        typeof runs !== "number" ||
        !Number.isInteger(runs) ||
        runs < 2 ||
        typeof pct !== "number" ||
        !Number.isFinite(pct) ||
        pct <= 0 ||
        p.exactOutputParityRequired !== true ||
        p.independentVerifierRequired !== true
      ) {
        reasons.push("PILOT_MALFORMED");
        continue;
      }
      if (p.pilotContractSha256 !== undefined && p.pilotContractSha256 !== null && !isSha256Hex(p.pilotContractSha256)) {
        reasons.push("PILOT_MALFORMED");
        continue;
      }
      pilots.push({
        pilotId: p.pilotId as string,
        vertical: p.vertical as string,
        verticalStage: (i + 1) as 1 | 2 | 3,
        verticalStageLabel: p.verticalStageLabel as string,
        workloadFamily: p.workloadFamily as string,
        minRepeatableRuns: runs,
        minNetVcImprovementPct: pct,
        exactOutputParityRequired: true,
        independentVerifierRequired: true,
        pilotContractSha256: isSha256Hex(p.pilotContractSha256) ? p.pilotContractSha256 : null,
      });
    }
  }

  // Pipeline: canonical 7 stages; Virtual Silicon evidence allowed only on Proof and Acceptance.
  const stages: PipelineStageView[] = [];
  const rawStages = input.pipelineStages;
  if (!Array.isArray(rawStages) || rawStages.length !== PIPELINE_STAGE_NAMES.length) {
    reasons.push("PIPELINE_MISSING");
  } else {
    for (let i = 0; i < rawStages.length; i++) {
      const s: unknown = rawStages[i];
      if (!isRecord(s)) {
        reasons.push("PIPELINE_STAGE_MISMATCH");
        continue;
      }
      const expected = PIPELINE_STAGE_NAMES[i];
      if (s.stage !== expected || (s.order !== undefined && s.order !== i + 1)) reasons.push("PIPELINE_STAGE_MISMATCH");
      const allowedExpected = VS_ALLOWED_STAGES.includes(expected);
      if (s.virtualSiliconEvidenceAllowed !== undefined && s.virtualSiliconEvidenceAllowed !== allowedExpected) {
        reasons.push("PIPELINE_VS_BOUNDARY_VIOLATION");
      }
      if (s.virtualSiliconCanOverrideCpuGate !== undefined && s.virtualSiliconCanOverrideCpuGate !== false) {
        reasons.push("PIPELINE_VS_BOUNDARY_VIOLATION");
      }
      if (s.virtualSiliconEvidenceOnly !== undefined && s.virtualSiliconEvidenceOnly !== true) {
        reasons.push("PIPELINE_VS_BOUNDARY_VIOLATION");
      }
      stages.push({ order: i + 1, stage: expected, virtualSiliconEvidenceAllowed: allowedExpected });
    }
  }

  // Customer savings honesty.
  const count = input.realCustomerRunCount;
  let runCount: number | null = null;
  if (typeof count !== "number" || !Number.isInteger(count) || count < 0) {
    reasons.push("CUSTOMER_RUN_COUNT_INVALID");
  } else {
    runCount = count;
    if (count === 0 && input.customerSavingsStatus !== "UNMEASURED_UNTIL_CUSTOMER_RUN") {
      reasons.push("CUSTOMER_SAVINGS_STATUS_VIOLATION");
    }
  }
  if (input.customerSavingsStatus !== undefined && typeof input.customerSavingsStatus !== "string") {
    reasons.push("CUSTOMER_SAVINGS_STATUS_VIOLATION");
  }
  if (input.achievedSavingsClaimed !== undefined && input.achievedSavingsClaimed !== false) {
    reasons.push("ACHIEVED_SAVINGS_CLAIMED");
  }

  const uniqueReasons = [...new Set(reasons)];
  const active = includeVs ? withView : withoutView;
  if (uniqueReasons.length > 0 || active === null) {
    if (active === null && uniqueReasons.length === 0) uniqueReasons.push("ACTIVE_DOSSIER_MISSING");
    return failClosedState(uniqueReasons, cpuStatus, includeVs);
  }

  return Object.freeze({
    ready: true,
    status: READY_STATUS,
    failureReasons: Object.freeze([]),
    cpuLiveGateStatus: cpuStatus,
    cpuLiveGatePassed: true,
    includeVirtualSilicon: includeVs,
    activeVariant: active.variant,
    activeDossier: active,
    dossierWithoutVirtualSilicon: withoutView,
    dossierWithVirtualSilicon: withView,
    pilots: Object.freeze(pilots),
    pipelineStages: Object.freeze(stages),
    acceptanceCriterion: ACCEPTANCE_CRITERION,
    coreMetric: CORE_METRIC,
    realCustomerRunCount: runCount,
    customerSavingsStatus: typeof input.customerSavingsStatus === "string" ? input.customerSavingsStatus : null,
    virtualSiliconEvidenceOnly: true as const,
    canOverrideCpuGate: false as const,
    virtualSiliconChangedCpuGate: false as const,
    claimedAchievedSavings: false as const,
  });
}

export interface PilotAcceptanceDossierPanelProps extends PilotDossierUiInput {
  readonly defaultIncludeVirtualSilicon?: boolean;
  readonly defaultExpanded?: boolean;
  readonly error?: string | null;
  readonly showHonestyFooter?: boolean;
}

function HonestyFooter({ show }: { readonly show: boolean }) {
  if (!show) return null;
  return (
    <p data-m325-honesty-footer className="text-[11px] leading-relaxed text-slate-400 dark:text-slate-500">
      {PILOT_DOSSIER_HONESTY_FOOTER}
    </p>
  );
}

function downloadText(filename: string, text: string, mime: string): void {
  if (typeof document === "undefined" || typeof URL === "undefined" || typeof Blob === "undefined") return;
  const blob = new Blob([text], { type: mime });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}

function copyText(text: string, done: (ok: boolean) => void): void {
  if (typeof navigator !== "undefined" && navigator.clipboard && typeof navigator.clipboard.writeText === "function") {
    navigator.clipboard.writeText(text).then(
      () => done(true),
      () => done(false),
    );
    return;
  }
  done(false);
}

const ACTION_CLASS =
  "inline-flex items-center rounded-full border border-slate-200 px-3 py-1 text-xs font-medium text-slate-600 transition hover:border-slate-300 hover:text-slate-900 dark:border-slate-700 dark:text-slate-300 dark:hover:text-white";

export function PilotAcceptanceDossierPanel(props: PilotAcceptanceDossierPanelProps) {
  const { defaultIncludeVirtualSilicon, defaultExpanded, error, showHonestyFooter } = props;
  const titleId = useId();
  const drawerId = useId();
  const toggleId = useId();
  const [includeVs, setIncludeVs] = useState<boolean>(defaultIncludeVirtualSilicon === true);
  const [expanded, setExpanded] = useState<boolean>(defaultExpanded === true);
  const [actionNote, setActionNote] = useState<string | null>(null);
  const showFooter = showHonestyFooter !== false;

  const state = derivePilotDossierUiState(props, includeVs);
  const hasError = typeof error === "string" && error.trim().length > 0;

  if (hasError || !state.ready || state.activeDossier === null) {
    return (
      <section
        data-m325-pilot-dossier
        data-m325-state="unavailable"
        data-m325-status={FAIL_CLOSED_STATUS}
        data-evidence-only="true"
        aria-label={PILOT_DOSSIER_EYEBROW}
        className="space-y-6 rounded-3xl border border-slate-200 bg-white p-6 sm:p-8 dark:border-slate-800 dark:bg-slate-950"
      >
        <p className="text-[11px] font-medium uppercase tracking-wider text-slate-400 dark:text-slate-500">
          {PILOT_DOSSIER_EYEBROW}
        </p>
        <div
          data-m325-banner="unavailable"
          role="status"
          className="rounded-2xl border border-slate-200 bg-slate-50 px-6 py-5 text-sm leading-relaxed text-slate-600 dark:border-slate-800 dark:bg-slate-900/40 dark:text-slate-300"
        >
          <p className="font-medium text-slate-700 dark:text-slate-200">{UNAVAILABLE_TITLE}</p>
          <p className="mt-1">{UNAVAILABLE_BODY}</p>
        </div>
      </section>
    );
  }

  const dossier = state.activeDossier;
  const jsonText = dossier.jsonText;

  return (
    <section
      data-m325-pilot-dossier
      data-m325-state="ready"
      data-m325-status={state.status}
      data-m325-cpu-live-gate-passed="true"
      data-m325-include-virtual-silicon={includeVs ? "true" : "false"}
      data-m325-active-variant={dossier.variant}
      data-m325-can-override-cpu-gate="false"
      data-evidence-only="true"
      aria-labelledby={titleId}
      className="space-y-8 rounded-3xl border border-slate-200 bg-white p-6 sm:p-10 dark:border-slate-800 dark:bg-slate-950"
    >
      <header className="flex flex-wrap items-start justify-between gap-4">
        <div className="max-w-2xl space-y-2">
          <p className="text-[11px] font-medium uppercase tracking-wider text-slate-400 dark:text-slate-500">
            {PILOT_DOSSIER_EYEBROW}
          </p>
          <h2 id={titleId} className="text-2xl font-semibold tracking-tight text-slate-900 dark:text-white">
            {PILOT_DOSSIER_HEADLINE}
          </h2>
          <p className="text-sm leading-relaxed text-slate-500 dark:text-slate-400">{PILOT_DOSSIER_SUBLINE}</p>
        </div>
        <div className="flex flex-col items-start gap-2 sm:items-end">
          <span
            data-m325-cpu-gate-badge
            className="inline-flex items-center rounded-full border border-slate-300 px-3 py-1 text-xs font-medium text-slate-700 dark:border-slate-600 dark:text-slate-200"
          >
            {CPU_GATE_PASSED_LABEL}
          </span>
          <span
            data-m325-savings-status="UNMEASURED_UNTIL_CUSTOMER_RUN"
            className="inline-flex items-center rounded-full bg-slate-100 px-3 py-1 text-xs text-slate-500 dark:bg-slate-900 dark:text-slate-400"
          >
            {CUSTOMER_SAVINGS_PILL}
          </span>
        </div>
      </header>

      <figure
        data-m325-criterion
        className="rounded-2xl border border-slate-200 bg-slate-50/70 px-6 py-5 dark:border-slate-800 dark:bg-slate-900/40"
      >
        <blockquote className="text-lg font-medium leading-snug text-slate-800 dark:text-slate-100">
          {ACCEPTANCE_CRITERION_LEAD} &ldquo;{ACCEPTANCE_CRITERION}&rdquo;.
        </blockquote>
        <figcaption className="mt-2 text-xs text-slate-500 dark:text-slate-400">
          Core metric: <span data-m325-core-metric className="font-medium text-slate-700 dark:text-slate-200">{CORE_METRIC}</span>
          <span className="mx-2 text-slate-300 dark:text-slate-600">·</span>
          {VC_DEFINITION_LABEL}
        </figcaption>
      </figure>

      <div data-m325-pilots className="grid gap-4 md:grid-cols-3">
        {state.pilots.map((p) => (
          <article
            key={p.pilotId}
            data-m325-pilot={p.vertical}
            data-m325-pilot-stage={p.verticalStage}
            className="space-y-3 rounded-2xl border border-slate-200 p-5 dark:border-slate-800"
          >
            <p className="text-[11px] font-medium uppercase tracking-wider text-slate-400 dark:text-slate-500">
              {p.verticalStageLabel}
            </p>
            <p className="font-mono text-xs text-slate-600 dark:text-slate-300">{p.workloadFamily}</p>
            <dl className="space-y-1.5 text-xs text-slate-500 dark:text-slate-400">
              <div className="flex justify-between gap-3">
                <dt>Repeatable CPU_LIVE runs</dt>
                <dd className="tabular-nums text-slate-700 dark:text-slate-200">at least {p.minRepeatableRuns}</dd>
              </div>
              <div className="flex justify-between gap-3">
                <dt>Minimum net VC improvement</dt>
                <dd className="tabular-nums text-slate-700 dark:text-slate-200">{p.minNetVcImprovementPct}%</dd>
              </div>
              <div className="flex justify-between gap-3">
                <dt>Exact output parity</dt>
                <dd className="text-slate-700 dark:text-slate-200">Required</dd>
              </div>
              <div className="flex justify-between gap-3">
                <dt>Independent verifier</dt>
                <dd className="text-slate-700 dark:text-slate-200">Required</dd>
              </div>
            </dl>
            {p.pilotContractSha256 ? (
              <p className="font-mono text-[10px] text-slate-400 dark:text-slate-500">
                Contract {p.pilotContractSha256.slice(0, 12)}&hellip;
              </p>
            ) : null}
          </article>
        ))}
      </div>

      <div
        data-m325-vs-toggle
        className="flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-slate-200 px-5 py-4 dark:border-slate-800"
      >
        <div className="max-w-xl space-y-1">
          <label htmlFor={toggleId} className="text-sm font-medium text-slate-800 dark:text-slate-100">
            {VS_TOGGLE_LABEL}
          </label>
          <p className="text-xs leading-relaxed text-slate-500 dark:text-slate-400">{VS_TOGGLE_NOTE}</p>
        </div>
        <button
          id={toggleId}
          type="button"
          role="switch"
          aria-checked={includeVs ? "true" : "false"}
          data-m325-vs-switch={includeVs ? "on" : "off"}
          onClick={() => {
            setIncludeVs((v) => !v);
            setActionNote(null);
          }}
          className={
            "relative inline-flex h-6 w-11 shrink-0 items-center rounded-full border transition " +
            (includeVs
              ? "border-slate-800 bg-slate-800 dark:border-slate-200 dark:bg-slate-200"
              : "border-slate-300 bg-slate-100 dark:border-slate-700 dark:bg-slate-800")
          }
        >
          <span
            aria-hidden="true"
            className={
              "inline-block h-4 w-4 rounded-full bg-white shadow transition dark:bg-slate-950 " +
              (includeVs ? "translate-x-6" : "translate-x-1")
            }
          />
          <span className="sr-only">{includeVs ? "Included" : "Not included"}</span>
        </button>
      </div>

      <div data-m325-pipeline className="space-y-3">
        <p className="text-[11px] font-medium uppercase tracking-wider text-slate-400 dark:text-slate-500">
          Commercial pipeline
        </p>
        <ol className="flex flex-wrap items-stretch gap-2">
          {state.pipelineStages.map((s, i) => (
            <li
              key={s.stage}
              data-m325-pipeline-stage={s.stage}
              data-m325-vs-allowed={s.virtualSiliconEvidenceAllowed ? "true" : "false"}
              className="flex items-center gap-2"
            >
              <span className="flex min-w-[7.5rem] flex-col gap-1 rounded-xl border border-slate-200 px-3 py-2 dark:border-slate-800">
                <span className="text-[10px] tabular-nums text-slate-400 dark:text-slate-500">{s.order}</span>
                <span className="text-xs font-medium text-slate-700 dark:text-slate-200">{s.stage}</span>
                {s.virtualSiliconEvidenceAllowed ? (
                  <span
                    data-m325-vs-tag={s.stage}
                    className={
                      "inline-flex w-fit items-center rounded-full border px-2 py-0.5 text-[10px] " +
                      (includeVs
                        ? "border-slate-300 text-slate-600 dark:border-slate-600 dark:text-slate-300"
                        : "border-dashed border-slate-200 text-slate-400 dark:border-slate-700 dark:text-slate-500")
                    }
                  >
                    {VS_EVIDENCE_TAG} &middot; SIMULATION_ONLY{includeVs ? "" : " (optional)"}
                  </span>
                ) : null}
              </span>
              {i < state.pipelineStages.length - 1 ? (
                <span aria-hidden="true" className="text-slate-300 dark:text-slate-600">
                  &rarr;
                </span>
              ) : null}
            </li>
          ))}
        </ol>
        <p className="text-xs leading-relaxed text-slate-500 dark:text-slate-400">{PIPELINE_NOTE}</p>
      </div>

      <div data-m325-drawer className="rounded-2xl border border-slate-200 dark:border-slate-800">
        <button
          type="button"
          aria-expanded={expanded ? "true" : "false"}
          aria-controls={drawerId}
          data-m325-drawer-toggle
          onClick={() => setExpanded((v) => !v)}
          className="flex w-full items-center justify-between gap-4 px-5 py-4 text-left text-sm font-medium text-slate-800 dark:text-slate-100"
        >
          <span>{DOSSIER_DRAWER_LABEL}</span>
          <span aria-hidden="true" className="text-slate-400 dark:text-slate-500">
            {expanded ? "\u2212" : "+"}
          </span>
        </button>
        {expanded ? (
          <div id={drawerId} data-m325-dossier-preview className="space-y-5 border-t border-slate-200 px-5 py-5 dark:border-slate-800">
            <p className="text-xs text-slate-500 dark:text-slate-400">
              {includeVs
                ? "Dossier variant: with optional Virtual Silicon evidence (SIMULATION_ONLY, evidence only)."
                : "Dossier variant: CPU_LIVE platform proof only."}
            </p>
            <dl className="grid gap-3 sm:grid-cols-2">
              <div className="space-y-1">
                <dt className="text-[11px] uppercase tracking-wider text-slate-400 dark:text-slate-500">Dossier seal (SHA-256)</dt>
                <dd data-m325-dossier-seal className="break-all font-mono text-[11px] text-slate-700 dark:text-slate-200">
                  {dossier.dossierSealSha256}
                </dd>
              </div>
              <div className="space-y-1">
                <dt className="text-[11px] uppercase tracking-wider text-slate-400 dark:text-slate-500">Markdown digest (SHA-256)</dt>
                <dd data-m325-markdown-sha className="break-all font-mono text-[11px] text-slate-700 dark:text-slate-200">
                  {dossier.markdownSha256}
                </dd>
              </div>
            </dl>
            <div className="flex flex-wrap items-center gap-2">
              {jsonText ? (
                <button
                  type="button"
                  data-m325-action="copy-json"
                  className={ACTION_CLASS}
                  onClick={() => copyText(jsonText, (ok) => setActionNote(ok ? "JSON copied" : "Copy unavailable in this browser"))}
                >
                  Copy JSON
                </button>
              ) : null}
              <button
                type="button"
                data-m325-action="copy-markdown"
                className={ACTION_CLASS}
                onClick={() =>
                  copyText(dossier.markdownDossier, (ok) => setActionNote(ok ? "Markdown copied" : "Copy unavailable in this browser"))
                }
              >
                Copy Markdown
              </button>
              {jsonText ? (
                <button
                  type="button"
                  data-m325-action="download-json"
                  className={ACTION_CLASS}
                  onClick={() => downloadText("shiyan-acceptance-dossier.json", jsonText, "application/json")}
                >
                  Download JSON
                </button>
              ) : null}
              <button
                type="button"
                data-m325-action="download-markdown"
                className={ACTION_CLASS}
                onClick={() => downloadText("shiyan-acceptance-dossier.md", dossier.markdownDossier, "text/markdown")}
              >
                Download Markdown
              </button>
              {actionNote ? (
                <span role="status" className="text-xs text-slate-500 dark:text-slate-400">
                  {actionNote}
                </span>
              ) : null}
            </div>
            <pre
              data-m325-markdown-preview
              className="max-h-96 overflow-auto whitespace-pre-wrap rounded-xl bg-slate-50 p-4 font-mono text-[11px] leading-relaxed text-slate-600 dark:bg-slate-900/50 dark:text-slate-300"
            >
              {dossier.markdownDossier}
            </pre>
          </div>
        ) : null}
      </div>

      <HonestyFooter show={showFooter} />
    </section>
  );
}

export default PilotAcceptanceDossierPanel;
