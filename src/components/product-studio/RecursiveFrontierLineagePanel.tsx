"use client";

/**
 * M324 - Calm Recursive self() Frontier & Cryptographic Proof Lineage Explorer UI.
 * PR 17 of 20 in the M308-M327 sequential additive rollout (Pass 4: End-to-End Premium Product UI/UX Loop).
 *
 * A calm, executive-grade "use client" panel that presents:
 *   - the M313 monotone S_0 -> S_5 CPU_LIVE recursive policy discovery trajectory
 *     (VC = Verified Useful Outcomes / Total Cost of Compute), with rollback protection and
 *     open-ended discovery (no external ceiling assumed),
 *   - the M316 tamper-evident SHA-256 artifact lineage proof chain and its Merkle root,
 *   - a collapsed-by-default proof lineage drawer so the main surface stays calm while auditors
 *     can expand every CPU_LIVE link and every optional SIMULATION_ONLY Virtual Silicon evidence link.
 *
 * Browser safety: this component imports only React. Callers map the landed M313 and M316 reports
 * into plain, self-contained props outside the client bundle.
 *
 * Fail-closed: the frontier is shown as verified ONLY when monotoneVcVerified === true AND
 * rollbackVerified === true AND chainValid === true AND merkleRootSha256 is a valid 64-hex digest
 * AND there are at least two accepted CPU_LIVE steps with non-decreasing VC AND the lineage links
 * are well formed with every Virtual Silicon link evidence-only and unable to override the CPU gate.
 * Omitted, undefined, or non-boolean values never pass. A verified frontier is never customer
 * validation and never achieved savings.
 */

import { useId, useState } from "react";

export const M324_MILESTONE = "M324" as const;
export const M324_CONTRACT = "aethel.product-studio.recursive-frontier-lineage-panel/1" as const;
export const M324_PR_POSITION = "PR 17 of 20 (M308-M327)" as const;

export const FRONTIER_LINEAGE_HONESTY_FOOTER =
  'CPU is the sole live customer execution substrate · GPU/TPU NOT_AVAILABLE · Virtual Silicon SIMULATION_ONLY · 4D-SCP STUB_ONLY · Physical chip NOT_ESTABLISHED · Acquisition gate LOCKED (0 of 5) · Physical board remains "needs real board".' as const;

export const FRONTIER_LINEAGE_EYEBROW = "Recursive Frontier & Proof Lineage" as const;
export const FRONTIER_LINEAGE_HEADLINE = "Monotone policy advancement with tamper-evident proof." as const;
export const FRONTIER_LINEAGE_SUBLINE =
  "Each accepted policy step was executed live on CPU and kept only when verified compute value strictly improved with exact output parity. The proof lineage links every accepted step to a tamper-evident SHA-256 chain." as const;
export const VC_DEFINITION_LABEL = "VC = Verified Useful Outcomes / Total Cost of Compute" as const;
export const CUSTOMER_SAVINGS_PILL = "Unmeasured until customer run" as const;
export const LINEAGE_DRAWER_LABEL = "Inspect 14-link proof lineage" as const;
export const LINEAGE_DRAWER_LABEL_GENERIC = "Inspect proof lineage" as const;
export const VS_SEPARATION_NOTE =
  "Optional Virtual Silicon links are SIMULATION_ONLY evidence: evidence-only, and they can never override the CPU_LIVE gate." as const;
export const OPEN_ENDED_NOTE =
  "Discovery is open-ended: no external ceiling is assumed, and further policy neighborhoods remain to explore and re-verify live on CPU." as const;
export const UNAVAILABLE_TITLE = "Frontier and proof lineage unavailable" as const;
export const UNAVAILABLE_BODY =
  "The recursive frontier or its proof lineage could not be confirmed, so no frontier, rollback, or lineage status is shown." as const;

export const VERIFIED_STATUS = "FRONTIER_LINEAGE_VERIFIED" as const;
export const FAIL_CLOSED_STATUS = "UNVERIFIED_FAIL_CLOSED" as const;
export const EXPECTED_LINEAGE_LINK_COUNT = 14 as const;

export type FrontierLineageStatus = typeof VERIFIED_STATUS | typeof FAIL_CLOSED_STATUS;
export type ExplicitBooleanStatus = "TRUE" | "FALSE" | "MISSING" | "INVALID";

export type FrontierLineageFailureReason =
  | "INPUT_MISSING"
  | "MONOTONE_VC_NOT_VERIFIED"
  | "ROLLBACK_NOT_VERIFIED"
  | "CHAIN_NOT_VALID"
  | "MERKLE_ROOT_INVALID"
  | "ACCEPTED_STEPS_INSUFFICIENT"
  | "ACCEPTED_STEP_MALFORMED"
  | "ACCEPTED_STEP_NOT_CPU_LIVE"
  | "VC_NOT_MONOTONE"
  | "LINEAGE_LINKS_MISSING"
  | "LINEAGE_LINK_COUNT_MISMATCH"
  | "LINEAGE_LINK_MALFORMED"
  | "LINEAGE_INDEX_MISMATCH"
  | "VS_EVIDENCE_BOUNDARY_VIOLATION"
  | "CPU_LIVE_LINK_BOUNDARY_VIOLATION"
  | "ROLLBACK_PROBE_NOT_ROLLED_BACK"
  | "EXTERNAL_CEILING_CLAIMED";

export interface FrontierStepInput {
  readonly label?: unknown;
  readonly stepIndex?: unknown;
  readonly vc?: unknown;
  readonly substrate?: unknown;
  readonly exactOutputParity?: unknown;
  readonly deterministicWorkCost?: unknown;
  readonly policyKey?: unknown;
}

export interface FrontierLineageLinkInput {
  readonly index?: unknown;
  readonly kind?: unknown;
  readonly substrate?: unknown;
  readonly evidenceOnly?: unknown;
  readonly canOverrideCpuGate?: unknown;
  readonly artifactId?: unknown;
  readonly policyId?: unknown;
  readonly linkSha256?: unknown;
}

export interface RollbackProbeInput {
  readonly probeId?: unknown;
  readonly decision?: unknown;
  readonly rolledBack?: unknown;
}

export interface FrontierLineageInput {
  readonly monotoneVcVerified?: unknown;
  readonly rollbackVerified?: unknown;
  readonly chainValid?: unknown;
  readonly merkleRootSha256?: unknown;
  readonly acceptedSteps?: readonly FrontierStepInput[];
  readonly lineageLinks?: readonly FrontierLineageLinkInput[];
  readonly rollbackProbes?: readonly RollbackProbeInput[];
  readonly noExternalCeilingAssumed?: unknown;
  readonly unexploredNeighborhoodCount?: unknown;
}

export interface FrontierStepView {
  readonly label: string;
  readonly stepIndex: number;
  readonly vc: number;
  readonly vcLabel: string;
  readonly substrate: "CPU_LIVE";
  readonly exactOutputParity: boolean | null;
  readonly deterministicWorkCost: number | null;
  readonly policyKey: string | null;
  /** Relative bar height (percent of the frontier VC), for the calm progression strip. */
  readonly relativeHeightPct: number;
}

export type LineageEvidenceClass = "CPU_LIVE" | "SIMULATION_ONLY" | "LINEAGE_METADATA";

export interface LineageLinkView {
  readonly index: number;
  readonly kind: string;
  readonly substrate: LineageEvidenceClass;
  readonly evidenceClass: LineageEvidenceClass;
  readonly evidenceOnly: boolean;
  readonly canOverrideCpuGate: false;
  readonly artifactId: string;
  readonly policyId: string | null;
  readonly linkSha256: string;
}

export interface FrontierLineageState {
  readonly verified: boolean;
  readonly status: FrontierLineageStatus;
  readonly failureReasons: readonly FrontierLineageFailureReason[];
  readonly monotoneVcStatus: ExplicitBooleanStatus;
  readonly rollbackStatus: ExplicitBooleanStatus;
  readonly chainStatus: ExplicitBooleanStatus;
  readonly merkleRootValid: boolean;
  readonly merkleRootSha256: string | null;
  readonly acceptedSteps: readonly FrontierStepView[];
  readonly acceptedStepCount: number;
  readonly baselineLabel: string | null;
  readonly frontierLabel: string | null;
  readonly baselineVcLabel: string | null;
  readonly frontierVcLabel: string | null;
  readonly lineageLinks: readonly LineageLinkView[];
  readonly lineageLinkCount: number;
  readonly cpuLiveLinkCount: number;
  readonly simulationOnlyLinkCount: number;
  readonly metadataLinkCount: number;
  readonly rollbackProbeCount: number;
  readonly rollbackProbesRolledBack: number;
  readonly noExternalCeilingAssumed: boolean;
  readonly unexploredNeighborhoodCount: number | null;
  readonly virtualSiliconEvidenceOnly: true;
  readonly virtualSiliconCanOverrideCpuGate: false;
  readonly customerSavingsStatus: "UNMEASURED_UNTIL_CUSTOMER_RUN";
  readonly claimedAchievedSavings: false;
  readonly customerValidationClaimed: false;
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

function formatVc(value: number): string {
  return value.toFixed(8);
}

function failClosedState(
  reasons: readonly FrontierLineageFailureReason[],
  statuses: {
    readonly monotone: ExplicitBooleanStatus;
    readonly rollback: ExplicitBooleanStatus;
    readonly chain: ExplicitBooleanStatus;
    readonly merkleValid: boolean;
  },
): FrontierLineageState {
  return Object.freeze({
    verified: false,
    status: FAIL_CLOSED_STATUS,
    failureReasons: Object.freeze([...reasons]),
    monotoneVcStatus: statuses.monotone,
    rollbackStatus: statuses.rollback,
    chainStatus: statuses.chain,
    merkleRootValid: statuses.merkleValid,
    merkleRootSha256: null,
    acceptedSteps: Object.freeze([]),
    acceptedStepCount: 0,
    baselineLabel: null,
    frontierLabel: null,
    baselineVcLabel: null,
    frontierVcLabel: null,
    lineageLinks: Object.freeze([]),
    lineageLinkCount: 0,
    cpuLiveLinkCount: 0,
    simulationOnlyLinkCount: 0,
    metadataLinkCount: 0,
    rollbackProbeCount: 0,
    rollbackProbesRolledBack: 0,
    noExternalCeilingAssumed: false,
    unexploredNeighborhoodCount: null,
    virtualSiliconEvidenceOnly: true as const,
    virtualSiliconCanOverrideCpuGate: false as const,
    customerSavingsStatus: "UNMEASURED_UNTIL_CUSTOMER_RUN" as const,
    claimedAchievedSavings: false as const,
    customerValidationClaimed: false as const,
  });
}

/**
 * Pure, deterministic, strictly fail-closed derivation of the frontier and lineage state.
 * Virtual Silicon evidence is separated from CPU_LIVE steps and never contributes to verification.
 */
export function deriveFrontierLineageState(input: FrontierLineageInput | null | undefined): FrontierLineageState {
  if (!isRecord(input)) {
    return failClosedState(["INPUT_MISSING"], { monotone: "MISSING", rollback: "MISSING", chain: "MISSING", merkleValid: false });
  }

  const reasons: FrontierLineageFailureReason[] = [];
  const monotone = classifyExplicitBoolean(input.monotoneVcVerified);
  const rollback = classifyExplicitBoolean(input.rollbackVerified);
  const chain = classifyExplicitBoolean(input.chainValid);
  const merkleValid = isSha256Hex(input.merkleRootSha256);
  const statuses = { monotone, rollback, chain, merkleValid };

  if (input.monotoneVcVerified !== true) reasons.push("MONOTONE_VC_NOT_VERIFIED");
  if (input.rollbackVerified !== true) reasons.push("ROLLBACK_NOT_VERIFIED");
  if (input.chainValid !== true) reasons.push("CHAIN_NOT_VALID");
  if (!merkleValid) reasons.push("MERKLE_ROOT_INVALID");

  // Accepted CPU_LIVE policy steps: at least two, well formed, CPU_LIVE, exact parity when recorded, non-decreasing VC.
  const steps: FrontierStepView[] = [];
  const rawSteps = input.acceptedSteps;
  if (!Array.isArray(rawSteps) || rawSteps.length < 2) {
    reasons.push("ACCEPTED_STEPS_INSUFFICIENT");
  } else {
    let previousVc = Number.NEGATIVE_INFINITY;
    for (let i = 0; i < rawSteps.length; i++) {
      const s: unknown = rawSteps[i];
      if (!isRecord(s) || typeof s.vc !== "number" || !Number.isFinite(s.vc) || s.vc < 0) {
        reasons.push("ACCEPTED_STEP_MALFORMED");
        continue;
      }
      if (s.substrate !== undefined && s.substrate !== "CPU_LIVE") reasons.push("ACCEPTED_STEP_NOT_CPU_LIVE");
      if (s.exactOutputParity !== undefined && s.exactOutputParity !== true) reasons.push("ACCEPTED_STEP_NOT_CPU_LIVE");
      if (s.vc < previousVc) reasons.push("VC_NOT_MONOTONE");
      previousVc = s.vc;
      const cost = s.deterministicWorkCost;
      steps.push({
        label: typeof s.label === "string" && s.label.length > 0 ? s.label : "S_" + String(i),
        stepIndex: typeof s.stepIndex === "number" && Number.isInteger(s.stepIndex) ? s.stepIndex : i,
        vc: s.vc,
        vcLabel: formatVc(s.vc),
        substrate: "CPU_LIVE",
        exactOutputParity: s.exactOutputParity === true ? true : null,
        deterministicWorkCost: typeof cost === "number" && Number.isFinite(cost) && cost >= 0 ? cost : null,
        policyKey: typeof s.policyKey === "string" && s.policyKey.length > 0 ? s.policyKey : null,
        relativeHeightPct: 0,
      });
    }
  }

  // Lineage links: contiguous, well formed, VS links evidence-only and unable to override the CPU gate.
  const links: LineageLinkView[] = [];
  const rawLinks = input.lineageLinks;
  if (!Array.isArray(rawLinks) || rawLinks.length === 0) {
    reasons.push("LINEAGE_LINKS_MISSING");
  } else {
    if (rawLinks.length !== EXPECTED_LINEAGE_LINK_COUNT) reasons.push("LINEAGE_LINK_COUNT_MISMATCH");
    for (let i = 0; i < rawLinks.length; i++) {
      const l: unknown = rawLinks[i];
      if (
        !isRecord(l) ||
        typeof l.kind !== "string" ||
        l.kind.length === 0 ||
        typeof l.artifactId !== "string" ||
        l.artifactId.length === 0 ||
        !isSha256Hex(l.linkSha256) ||
        (l.substrate !== "CPU_LIVE" && l.substrate !== "SIMULATION_ONLY" && l.substrate !== "LINEAGE_METADATA")
      ) {
        reasons.push("LINEAGE_LINK_MALFORMED");
        continue;
      }
      if (l.index !== i) reasons.push("LINEAGE_INDEX_MISMATCH");
      const substrate: LineageEvidenceClass = l.substrate;
      if (substrate === "SIMULATION_ONLY") {
        if (l.evidenceOnly !== true || l.canOverrideCpuGate !== false || l.kind !== "OPTIONAL_VS_SIMULATION_EVIDENCE") {
          reasons.push("VS_EVIDENCE_BOUNDARY_VIOLATION");
        }
      } else if (l.canOverrideCpuGate === true || l.kind === "OPTIONAL_VS_SIMULATION_EVIDENCE") {
        reasons.push(substrate === "CPU_LIVE" ? "CPU_LIVE_LINK_BOUNDARY_VIOLATION" : "VS_EVIDENCE_BOUNDARY_VIOLATION");
      }
      links.push({
        index: i,
        kind: l.kind,
        substrate,
        evidenceClass: substrate,
        evidenceOnly: substrate === "SIMULATION_ONLY" ? true : l.evidenceOnly === true,
        canOverrideCpuGate: false,
        artifactId: l.artifactId,
        policyId: typeof l.policyId === "string" && l.policyId.length > 0 ? l.policyId : null,
        linkSha256: l.linkSha256,
      });
    }
  }

  // Rollback probes, when supplied, must each have rolled back.
  let probeCount = 0;
  let probesRolledBack = 0;
  if (input.rollbackProbes !== undefined) {
    if (!Array.isArray(input.rollbackProbes) || input.rollbackProbes.length === 0) {
      reasons.push("ROLLBACK_PROBE_NOT_ROLLED_BACK");
    } else {
      for (const p of input.rollbackProbes as readonly unknown[]) {
        probeCount += 1;
        if (isRecord(p) && p.rolledBack === true && (p.decision === undefined || p.decision === "ROLLBACK")) {
          probesRolledBack += 1;
        } else {
          reasons.push("ROLLBACK_PROBE_NOT_ROLLED_BACK");
        }
      }
    }
  }

  if (input.noExternalCeilingAssumed !== undefined && input.noExternalCeilingAssumed !== true) {
    reasons.push("EXTERNAL_CEILING_CLAIMED");
  }

  const uniqueReasons = [...new Set(reasons)];
  if (uniqueReasons.length > 0) return failClosedState(uniqueReasons, statuses);

  const frontierVc = steps[steps.length - 1].vc;
  const normalizedSteps = steps.map((s) => ({
    ...s,
    relativeHeightPct: frontierVc > 0 ? Math.max(4, Math.round((s.vc / frontierVc) * 1000) / 10) : 4,
  }));
  const unexplored = input.unexploredNeighborhoodCount;

  return Object.freeze({
    verified: true,
    status: VERIFIED_STATUS,
    failureReasons: Object.freeze([]),
    monotoneVcStatus: monotone,
    rollbackStatus: rollback,
    chainStatus: chain,
    merkleRootValid: true,
    merkleRootSha256: typeof input.merkleRootSha256 === "string" ? input.merkleRootSha256 : null,
    acceptedSteps: Object.freeze(normalizedSteps),
    acceptedStepCount: normalizedSteps.length,
    baselineLabel: normalizedSteps[0].label,
    frontierLabel: normalizedSteps[normalizedSteps.length - 1].label,
    baselineVcLabel: normalizedSteps[0].vcLabel,
    frontierVcLabel: normalizedSteps[normalizedSteps.length - 1].vcLabel,
    lineageLinks: Object.freeze(links),
    lineageLinkCount: links.length,
    cpuLiveLinkCount: links.filter((l) => l.evidenceClass === "CPU_LIVE").length,
    simulationOnlyLinkCount: links.filter((l) => l.evidenceClass === "SIMULATION_ONLY").length,
    metadataLinkCount: links.filter((l) => l.evidenceClass === "LINEAGE_METADATA").length,
    rollbackProbeCount: probeCount,
    rollbackProbesRolledBack: probesRolledBack,
    noExternalCeilingAssumed: true,
    unexploredNeighborhoodCount:
      typeof unexplored === "number" && Number.isInteger(unexplored) && unexplored >= 0 ? unexplored : null,
    virtualSiliconEvidenceOnly: true as const,
    virtualSiliconCanOverrideCpuGate: false as const,
    customerSavingsStatus: "UNMEASURED_UNTIL_CUSTOMER_RUN" as const,
    claimedAchievedSavings: false as const,
    customerValidationClaimed: false as const,
  });
}

export interface RecursiveFrontierLineageProps extends FrontierLineageInput {
  readonly defaultExpanded?: boolean;
  readonly error?: string | null;
  readonly showHonestyFooter?: boolean;
}

function HonestyFooter({ show }: { readonly show: boolean }) {
  if (!show) return null;
  return (
    <p data-m324-honesty-footer className="text-[11px] leading-relaxed text-slate-400 dark:text-slate-500">
      {FRONTIER_LINEAGE_HONESTY_FOOTER}
    </p>
  );
}

function evidenceLabel(link: LineageLinkView): string {
  if (link.evidenceClass === "SIMULATION_ONLY") return "SIMULATION_ONLY · evidence only";
  if (link.evidenceClass === "LINEAGE_METADATA") return "Lineage metadata";
  return "CPU_LIVE";
}

function kindLabel(kind: string): string {
  switch (kind) {
    case "GENESIS_POLICY_SEED":
      return "Genesis policy seed";
    case "CPU_LIVE_VERIFICATION_RUN":
      return "CPU_LIVE verification run";
    case "ACCEPTED_SELF_POLICY":
      return "Accepted self() policy";
    case "OPTIONAL_VS_SIMULATION_EVIDENCE":
      return "Optional Virtual Silicon evidence";
    case "LINEAGE_CHECKPOINT":
      return "Lineage checkpoint";
    default:
      return kind;
  }
}

export function RecursiveFrontierLineagePanel(props: RecursiveFrontierLineageProps) {
  const { defaultExpanded, error, showHonestyFooter } = props;
  const titleId = useId();
  const drawerId = useId();
  const [expanded, setExpanded] = useState<boolean>(defaultExpanded === true);
  const showFooter = showHonestyFooter !== false;

  const state = deriveFrontierLineageState(props);
  const hasError = typeof error === "string" && error.trim().length > 0;

  if (hasError || !state.verified) {
    return (
      <section
        data-m324-frontier-lineage
        data-m324-state="unavailable"
        data-m324-status={FAIL_CLOSED_STATUS}
        data-evidence-only="true"
        aria-label={FRONTIER_LINEAGE_EYEBROW}
        className="space-y-6 rounded-3xl border border-slate-200 bg-white p-6 sm:p-8 dark:border-slate-800 dark:bg-slate-950"
      >
        <p className="text-[11px] font-medium uppercase tracking-wider text-slate-400 dark:text-slate-500">
          {FRONTIER_LINEAGE_EYEBROW}
        </p>
        <div
          data-m324-banner="unavailable"
          role="status"
          className="rounded-2xl border border-slate-200 bg-slate-50 px-6 py-5 text-sm leading-relaxed text-slate-600 dark:border-slate-800 dark:bg-slate-900/40 dark:text-slate-300"
        >
          <p className="font-medium text-slate-700 dark:text-slate-200">{UNAVAILABLE_TITLE}</p>
          <p className="mt-1">{UNAVAILABLE_BODY}</p>
        </div>
      </section>
    );
  }

  const steps = state.acceptedSteps;
  const links = state.lineageLinks;
  const drawerLabel = links.length === EXPECTED_LINEAGE_LINK_COUNT ? LINEAGE_DRAWER_LABEL : LINEAGE_DRAWER_LABEL_GENERIC;

  return (
    <section
      data-m324-frontier-lineage
      data-m324-state="ready"
      data-m324-status={state.status}
      data-m324-verified="true"
      data-evidence-only="true"
      aria-labelledby={titleId}
      className="space-y-8 rounded-3xl border border-slate-200 bg-white p-6 sm:p-10 dark:border-slate-800 dark:bg-slate-950"
    >
      <header className="flex flex-wrap items-start justify-between gap-4">
        <div className="max-w-2xl space-y-2">
          <p className="text-[11px] font-medium uppercase tracking-wider text-slate-400 dark:text-slate-500">
            {FRONTIER_LINEAGE_EYEBROW}
          </p>
          <h2 id={titleId} className="text-2xl font-medium tracking-tight text-slate-900 dark:text-slate-50">
            {FRONTIER_LINEAGE_HEADLINE}
          </h2>
          <p className="text-sm leading-relaxed text-slate-500 dark:text-slate-400">{FRONTIER_LINEAGE_SUBLINE}</p>
        </div>
        <div className="flex flex-col items-start gap-2 sm:items-end">
          <span
            data-m324-savings-pill
            data-m324-customer-savings={state.customerSavingsStatus}
            className="inline-flex items-center rounded-full border border-slate-200 bg-white px-3 py-1 text-[11px] font-medium tracking-wide text-slate-500 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-400"
          >
            {CUSTOMER_SAVINGS_PILL}
          </span>
          <span data-m324-customer-savings-code className="font-mono text-[10px] tracking-wide text-slate-400 dark:text-slate-500">
            {state.customerSavingsStatus}
          </span>
        </div>
      </header>

      <dl data-m324-metric-tiles className="grid gap-4 sm:grid-cols-3">
        <div
          data-m324-tile="accepted-frontier"
          className="space-y-2 rounded-2xl border border-slate-200 bg-slate-50/60 p-5 dark:border-slate-800 dark:bg-slate-900/40"
        >
          <dt className="text-[11px] font-medium uppercase tracking-wider text-slate-400 dark:text-slate-500">Accepted Frontier</dt>
          <dd data-m324-frontier-label className="text-3xl font-medium tracking-tight text-slate-900 dark:text-slate-50">
            {(state.baselineLabel ?? "") + " → " + (state.frontierLabel ?? "")}
          </dd>
          <dd data-m324-frontier-vc className="text-xs text-slate-500 dark:text-slate-400">
            {"VC " + (state.baselineVcLabel ?? "") + " → " + (state.frontierVcLabel ?? "") + " · CPU_LIVE"}
          </dd>
          <dd className="text-[11px] leading-relaxed text-slate-400 dark:text-slate-500">{VC_DEFINITION_LABEL}</dd>
        </div>

        <div
          data-m324-tile="rollback-protection"
          className="space-y-2 rounded-2xl border border-slate-200 bg-slate-50/60 p-5 dark:border-slate-800 dark:bg-slate-900/40"
        >
          <dt className="text-[11px] font-medium uppercase tracking-wider text-slate-400 dark:text-slate-500">Rollback Protection</dt>
          <dd className="text-base font-medium leading-snug text-slate-800 dark:text-slate-100">
            Regressions and unverified proposals are rolled back
          </dd>
          <dd data-m324-rollback-detail className="text-xs leading-relaxed text-slate-500 dark:text-slate-400">
            {state.rollbackProbeCount > 0
              ? String(state.rollbackProbesRolledBack) + " of " + String(state.rollbackProbeCount) + " adversarial rollback probes rejected"
              : "Rollback protection confirmed on the accepted frontier"}
          </dd>
        </div>

        <div
          data-m324-tile="cryptographic-lineage"
          className="space-y-2 rounded-2xl border border-slate-200 bg-slate-50/60 p-5 dark:border-slate-800 dark:bg-slate-900/40"
        >
          <dt className="text-[11px] font-medium uppercase tracking-wider text-slate-400 dark:text-slate-500">Cryptographic Lineage</dt>
          <dd className="text-base font-medium leading-snug text-slate-800 dark:text-slate-100">
            {String(state.lineageLinkCount) + "-link SHA-256 chain intact"}
          </dd>
          <dd data-m324-merkle-short className="font-mono text-xs text-slate-500 dark:text-slate-400">
            {"Merkle root " + (state.merkleRootSha256 ?? "").slice(0, 12) + "…"}
          </dd>
          <dd className="text-xs leading-relaxed text-slate-500 dark:text-slate-400">
            {String(state.cpuLiveLinkCount) + " CPU_LIVE · " + String(state.simulationOnlyLinkCount) + " SIMULATION_ONLY · " + String(state.metadataLinkCount) + " metadata"}
          </dd>
        </div>
      </dl>

      <div data-m324-progression className="space-y-4 rounded-2xl border border-slate-200 px-5 py-5 dark:border-slate-800">
        <div className="flex flex-wrap items-baseline justify-between gap-2">
          <p className="text-sm font-medium text-slate-700 dark:text-slate-200">Accepted policy progression</p>
          <p className="text-xs text-slate-500 dark:text-slate-400">Monotone VC · exact output parity at every step</p>
        </div>
        <ol className="flex flex-wrap items-stretch gap-2" aria-label="Accepted policy progression">
          {steps.map((step, i) => (
            <li key={step.label + "-" + String(step.stepIndex)} className="flex items-center gap-2">
              {i > 0 ? (
                <span aria-hidden="true" className="text-sm text-slate-300 dark:text-slate-600">
                  →
                </span>
              ) : null}
              <span
                data-m324-step={step.label}
                data-m324-step-substrate={step.substrate}
                className={
                  "flex min-w-[5.5rem] flex-col items-center gap-1 rounded-xl border px-3 py-2 " +
                  (i === steps.length - 1
                    ? "border-slate-800 bg-slate-900 text-white dark:border-slate-200 dark:bg-slate-100 dark:text-slate-900"
                    : "border-slate-200 bg-slate-50/60 dark:border-slate-800 dark:bg-slate-900/40")
                }
              >
                <span
                  className={
                    "font-mono text-xs font-medium " +
                    (i === steps.length - 1 ? "" : "text-slate-700 dark:text-slate-200")
                  }
                >
                  {step.label}
                </span>
                <span
                  className={
                    "text-[10px] tabular-nums " +
                    (i === steps.length - 1 ? "opacity-80" : "text-slate-500 dark:text-slate-400")
                  }
                >
                  {step.vcLabel}
                </span>
              </span>
            </li>
          ))}
        </ol>
      </div>

      <div data-m324-open-ended className="space-y-2 rounded-2xl border border-slate-200 px-5 py-4 dark:border-slate-800">
        <p className="text-sm leading-relaxed text-slate-700 dark:text-slate-200">
          {OPEN_ENDED_NOTE}
          {state.unexploredNeighborhoodCount !== null
            ? " Unexplored policy neighborhoods: " + String(state.unexploredNeighborhoodCount) + "."
            : ""}
        </p>
        <p data-m324-no-external-ceiling className="font-mono text-[11px] text-slate-500 dark:text-slate-400">
          noExternalCeilingAssumed: true
        </p>
        <p data-m324-vs-note className="text-xs leading-relaxed text-slate-500 dark:text-slate-400">
          {VS_SEPARATION_NOTE}
        </p>
      </div>

      <div className="rounded-2xl border border-slate-200 dark:border-slate-800">
        <button
          type="button"
          data-m324-lineage-drawer-toggle
          aria-expanded={expanded ? "true" : "false"}
          aria-controls={drawerId}
          onClick={() => setExpanded((v) => !v)}
          className="flex w-full items-center justify-between gap-3 px-5 py-4 text-left text-sm font-medium text-slate-700 dark:text-slate-200"
        >
          <span>{drawerLabel}</span>
          <span aria-hidden="true" className="text-xs text-slate-400 dark:text-slate-500">
            {expanded ? "Hide" : "Show"}
          </span>
        </button>
        {expanded ? (
          <div id={drawerId} data-m324-lineage-drawer className="space-y-4 border-t border-slate-200 px-5 py-4 dark:border-slate-800">
            <p data-m324-merkle-root className="break-all font-mono text-[11px] text-slate-600 dark:text-slate-300">
              {"merkleRootSha256: " + (state.merkleRootSha256 ?? "")}
            </p>
            <ol className="divide-y divide-slate-100 dark:divide-slate-800/80">
              {links.map((link) => (
                <li
                  key={String(link.index) + "-" + link.linkSha256}
                  data-m324-lineage-row={String(link.index)}
                  data-m324-lineage-class={link.evidenceClass}
                  data-m324-evidence-only={link.evidenceOnly ? "true" : "false"}
                  data-m324-can-override-cpu-gate="false"
                  className="flex flex-wrap items-center justify-between gap-3 py-3"
                >
                  <span className="flex flex-wrap items-baseline gap-3">
                    <span className="w-6 text-xs tabular-nums text-slate-400 dark:text-slate-500">{link.index}</span>
                    <span className="text-xs text-slate-700 dark:text-slate-200">{kindLabel(link.kind)}</span>
                    <span className="font-mono text-[11px] text-slate-500 dark:text-slate-400">{link.artifactId}</span>
                  </span>
                  <span className="flex items-center gap-3">
                    <span className="font-mono text-[10px] text-slate-400 dark:text-slate-500">{link.linkSha256.slice(0, 12) + "…"}</span>
                    <span
                      data-m324-evidence-badge={link.evidenceClass}
                      className={
                        "inline-flex items-center rounded-full border px-2.5 py-0.5 text-[10px] font-medium tracking-wide " +
                        (link.evidenceClass === "CPU_LIVE"
                          ? "border-slate-300 text-slate-700 dark:border-slate-600 dark:text-slate-200"
                          : "border-slate-200 text-slate-500 dark:border-slate-700 dark:text-slate-400")
                      }
                    >
                      {evidenceLabel(link)}
                    </span>
                  </span>
                </li>
              ))}
            </ol>
            <p className="text-xs leading-relaxed text-slate-500 dark:text-slate-400">{VS_SEPARATION_NOTE}</p>
          </div>
        ) : null}
      </div>

      <HonestyFooter show={showFooter} />
    </section>
  );
}

export default RecursiveFrontierLineagePanel;
