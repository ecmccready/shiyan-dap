"use client";

/**
 * M303 - Adjacent-Possible Vertical Switcher & Governance Badge Strip.
 * PR 16 of 20 in the M288-M307 sequential additive rollout (Pass 2: Premium Calm Compute Product UI/UX).
 *
 * A calm, restrained horizontal strip of the four retained commercial verticals plus a detail panel:
 *   1. Compute & Silicon        Stage 1 - Front-Page Owner      (CPU_LIVE sole live execution substrate)
 *   2. Telemetry & Governance   Stage 2 - Horizontal Evidence   (GOVERNANCE_COMPLIANT)
 *   3. Physical AI & Robotics   Stage 3 - Adjacent Reuse        (Contract Defined - Not Live Deployed)
 *   4. Medicare & Clinical      Retained Separate Vertical      (Never Deleted)
 *
 * Switching the detail preview lets a reader inspect each vertical's read-only reused primitives and
 * boundary rules. It never changes front-page ownership: the front-page owner stays "compute-silicon".
 * All four verticals stay strictly separated and none is deleted (deletedVerticalsCount: 0).
 *
 * Browser safety: this component imports only React. Callers map the landed M296 adjacent-domain
 * contracts and the M283 governance digest into plain, self-contained props outside the client bundle.
 *
 * Honesty: Virtual Silicon stays SIMULATION_ONLY added evidence, 4D-SCP stays STUB_ONLY, the physical
 * chip is NOT_ESTABLISHED, and Physical AI & Robotics is contract defined, not live deployed.
 */

import { useId, useState } from "react";

export const M303_MILESTONE = "M303" as const;
export const M303_CONTRACT = "aethel.product-studio.vertical-bridge-strip/1" as const;
export const M303_PR_POSITION = "PR 16 of 20" as const;

export const VERTICAL_BRIDGE_STRIP_HONESTY_FOOTER =
  'CPU is the sole live customer execution substrate · GPU/TPU NOT_AVAILABLE · Virtual Silicon SIMULATION_ONLY · 4D-SCP STUB_ONLY · Physical chip NOT_ESTABLISHED · Acquisition gate LOCKED (0 of 5) · Physical board remains "needs real board".' as const;

export const VERTICAL_STRIP_TITLE = "Commercial Verticals & Governance" as const;
export const FRONT_PAGE_OWNER_PILL = "Front-Page Owner: Compute & Silicon" as const;
export const GOVERNANCE_COMPLIANT_BADGE = "Telemetry & Governance: Compliant" as const;
export const FRONT_PAGE_OWNER_ID = "compute-silicon" as const;
export const SEPARATE_VERTICAL_BOUNDARY = "Separate vertical · Cannot alter Compute & Silicon front-page ownership" as const;
export const FRONT_PAGE_OWNER_BOUNDARY = "Owns the front page · Front-page ownership stays with Compute & Silicon" as const;
export const ROBOTICS_READINESS_NOTE = "Contract defined · Not live deployed · Needs real board and robot hardware" as const;
export const FAIL_CLOSED_NOTICE =
  "Vertical details are unavailable right now. Nothing is shown until the vertical contracts can be verified." as const;

export const REQUIRED_VERTICAL_IDS = Object.freeze([
  "compute-silicon",
  "telemetry-governance",
  "physical-ai-robotics",
  "medicare-clinical",
] as const);
export type RequiredVerticalId = (typeof REQUIRED_VERTICAL_IDS)[number];

export interface VerticalBridgeItemInput {
  readonly id: string;
  readonly title: string;
  readonly stageLabel: string;
  readonly statusBadge: string;
  readonly roleSummary: string;
  readonly reusedPrimitives: readonly string[];
  readonly boundaryLine?: string;
  readonly readinessNote?: string;
  readonly frontPageOwner: boolean;
  readonly canAlterFrontPageOwnership: boolean;
  readonly deleted?: boolean;
}

export interface VerticalBridgeStripProps {
  readonly verticals: readonly VerticalBridgeItemInput[];
  readonly initialSelectedId?: string;
  readonly governanceCompliant?: boolean;
  readonly m283Digest?: string;
  readonly errorMessage?: string | null;
  readonly showHonestyFooter?: boolean;
  readonly onSelectVertical?: (id: string) => void;
}

export interface VerticalStripContractValidation {
  readonly valid: boolean;
  readonly frontPageOwner: string | null;
  readonly violations: readonly string[];
  readonly deletedVerticalsCount: number;
  readonly presentVerticalIds: readonly string[];
}

/**
 * Pure, deterministic contract validation for the vertical strip.
 * Requires all four retained verticals, exactly one front-page owner (compute-silicon),
 * zero deletions, and no non-front-page vertical able to alter front-page ownership.
 */
export function validateVerticalStripContracts(
  verticals: readonly VerticalBridgeItemInput[],
): VerticalStripContractValidation {
  const violations: string[] = [];
  const list = Array.isArray(verticals) ? verticals : [];
  const ids = list.map((v) => v.id);

  const missing = REQUIRED_VERTICAL_IDS.filter((id) => !ids.includes(id));
  for (const id of missing) violations.push("MISSING_VERTICAL:" + id);

  const seen = new Set<string>();
  for (const id of ids) {
    if (seen.has(id)) violations.push("DUPLICATE_VERTICAL:" + id);
    seen.add(id);
  }
  for (const id of ids) {
    if (!(REQUIRED_VERTICAL_IDS as readonly string[]).includes(id)) violations.push("UNKNOWN_VERTICAL:" + id);
  }

  const flaggedDeleted = list.filter((v) => v.deleted === true).map((v) => v.id);
  for (const id of flaggedDeleted) violations.push("DELETED_VERTICAL:" + id);
  const deletedVerticalsCount = missing.length + flaggedDeleted.length;
  if (deletedVerticalsCount !== 0 && missing.length === 0 && flaggedDeleted.length === 0) {
    violations.push("DELETED_VERTICALS_COUNT_NONZERO");
  }

  const owners = list.filter((v) => v.frontPageOwner === true).map((v) => v.id);
  if (owners.length !== 1) violations.push("FRONT_PAGE_OWNER_COUNT:" + owners.length);
  if (owners.length === 1 && owners[0] !== FRONT_PAGE_OWNER_ID) violations.push("FRONT_PAGE_HIJACK:" + owners[0]);
  if (owners.length > 1 && owners.some((id) => id !== FRONT_PAGE_OWNER_ID)) {
    for (const id of owners) if (id !== FRONT_PAGE_OWNER_ID) violations.push("FRONT_PAGE_HIJACK:" + id);
  }

  for (const v of list) {
    if (v.id !== FRONT_PAGE_OWNER_ID && v.canAlterFrontPageOwnership === true) {
      violations.push("NON_FRONT_PAGE_VERTICAL_CAN_ALTER_OWNERSHIP:" + v.id);
    }
  }

  const compute = list.find((v) => v.id === FRONT_PAGE_OWNER_ID);
  if (compute && compute.frontPageOwner !== true) violations.push("COMPUTE_SILICON_NOT_FRONT_PAGE_OWNER");

  const uniqueOwners = Array.from(new Set(owners));
  const frontPageOwner = uniqueOwners.length === 1 ? uniqueOwners[0] : null;

  return Object.freeze({
    valid: violations.length === 0,
    frontPageOwner,
    violations: Object.freeze(violations),
    deletedVerticalsCount,
    presentVerticalIds: Object.freeze([...ids]),
  });
}

/** Resolve the detail-preview selection. Unknown ids fall back to compute-silicon. */
export function resolveSelectedVerticalId(
  verticals: readonly VerticalBridgeItemInput[],
  requestedId?: string,
): string {
  if (requestedId && verticals.some((v) => v.id === requestedId)) return requestedId;
  if (verticals.some((v) => v.id === FRONT_PAGE_OWNER_ID)) return FRONT_PAGE_OWNER_ID;
  return verticals.length > 0 ? verticals[0].id : FRONT_PAGE_OWNER_ID;
}

function orderedVerticals(verticals: readonly VerticalBridgeItemInput[]): readonly VerticalBridgeItemInput[] {
  const order = REQUIRED_VERTICAL_IDS as readonly string[];
  return [...verticals].sort((a, b) => order.indexOf(a.id) - order.indexOf(b.id));
}

function boundaryFor(item: VerticalBridgeItemInput): string {
  if (item.boundaryLine && item.boundaryLine.trim().length > 0) return item.boundaryLine;
  return item.id === FRONT_PAGE_OWNER_ID ? FRONT_PAGE_OWNER_BOUNDARY : SEPARATE_VERTICAL_BOUNDARY;
}

function shortDigest(digest: string): string {
  return digest.length > 16 ? digest.slice(0, 8) + "…" + digest.slice(-6) : digest;
}

function HonestyFooter({ show }: { readonly show: boolean }) {
  if (!show) return null;
  return (
    <p data-m303-honesty-footer className="text-[11px] leading-relaxed text-slate-400 dark:text-slate-500">
      {VERTICAL_BRIDGE_STRIP_HONESTY_FOOTER}
    </p>
  );
}

function FailClosed({ message, showFooter }: { readonly message: string; readonly showFooter: boolean }) {
  return (
    <section
      data-m303-vertical-bridge-strip
      data-m303-state="fail-closed"
      aria-label={VERTICAL_STRIP_TITLE}
      className="space-y-5 rounded-3xl border border-slate-200 bg-white p-6 sm:p-8 dark:border-slate-800 dark:bg-slate-950"
    >
      <h2 className="text-lg font-medium tracking-tight text-slate-800 dark:text-slate-100">{VERTICAL_STRIP_TITLE}</h2>
      <p
        role="status"
        data-m303-banner="fail-closed"
        className="rounded-2xl border border-slate-200 bg-slate-50 px-6 py-5 text-sm leading-relaxed text-slate-600 dark:border-slate-800 dark:bg-slate-900/40 dark:text-slate-300"
      >
        {message}
      </p>
      <HonestyFooter show={showFooter} />
    </section>
  );
}

export function VerticalBridgeStrip(props: VerticalBridgeStripProps) {
  const {
    verticals,
    initialSelectedId,
    governanceCompliant,
    m283Digest,
    errorMessage,
    showHonestyFooter,
    onSelectVertical,
  } = props;
  const titleId = useId();
  const detailId = useId();
  const [selectedId, setSelectedId] = useState<string>(() => resolveSelectedVerticalId(verticals, initialSelectedId));
  const showFooter = showHonestyFooter !== false;

  const validation = validateVerticalStripContracts(verticals);
  const hasError = typeof errorMessage === "string" && errorMessage.trim().length > 0;
  if (hasError || !validation.valid) {
    return <FailClosed message={hasError ? (errorMessage as string) : FAIL_CLOSED_NOTICE} showFooter={showFooter} />;
  }

  const ordered = orderedVerticals(verticals);
  const activeId = ordered.some((v) => v.id === selectedId)
    ? selectedId
    : resolveSelectedVerticalId(ordered, initialSelectedId);
  const selected = ordered.find((v) => v.id === activeId) ?? ordered[0];
  const showGovernance = governanceCompliant !== false;
  const selectedIsOwner = selected.id === FRONT_PAGE_OWNER_ID;

  function choose(id: string): void {
    setSelectedId(id);
    if (onSelectVertical) onSelectVertical(id);
  }

  return (
    <section
      data-m303-vertical-bridge-strip
      data-m303-state="ready"
      data-m303-front-page-owner={FRONT_PAGE_OWNER_ID}
      data-m303-selected-vertical={selected.id}
      aria-labelledby={titleId}
      className="space-y-6 rounded-3xl border border-slate-200 bg-white p-6 sm:p-8 dark:border-slate-800 dark:bg-slate-950"
    >
      <header className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <h2 id={titleId} className="text-lg font-medium tracking-tight text-slate-800 dark:text-slate-100">
          {VERTICAL_STRIP_TITLE}
        </h2>
        <div className="flex flex-wrap items-center gap-2">
          <span
            data-m303-front-page-owner-pill
            className="rounded-full border border-slate-200 bg-slate-50 px-3 py-1 text-xs font-medium text-slate-700 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200"
          >
            {FRONT_PAGE_OWNER_PILL}
          </span>
          {showGovernance ? (
            <span
              data-m303-compliance-badge
              className="rounded-full border border-emerald-200 bg-emerald-50 px-3 py-1 text-xs font-medium text-emerald-800 dark:border-emerald-900 dark:bg-emerald-950/40 dark:text-emerald-200"
            >
              {GOVERNANCE_COMPLIANT_BADGE}
            </span>
          ) : null}
        </div>
      </header>

      <div
        role="group"
        aria-label="Commercial verticals"
        data-m303-vertical-switcher
        className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4"
      >
        {ordered.map((item) => {
          const active = item.id === selected.id;
          return (
            <button
              key={item.id}
              type="button"
              aria-pressed={active}
              aria-controls={detailId}
              data-m303-vertical-card={item.id}
              data-m303-active={active ? "true" : "false"}
              onClick={() => choose(item.id)}
              className={
                "flex flex-col items-start gap-2 rounded-2xl border px-4 py-4 text-left transition-colors " +
                (active
                  ? "border-slate-800 bg-slate-50 shadow-sm dark:border-slate-200 dark:bg-slate-900"
                  : "border-slate-200 bg-white hover:border-slate-300 dark:border-slate-800 dark:bg-slate-950 dark:hover:border-slate-700")
              }
            >
              <span data-m303-stage-label className="text-[11px] uppercase tracking-wide text-slate-400 dark:text-slate-500">
                {item.stageLabel}
              </span>
              <span data-m303-vertical-title className="text-sm font-medium text-slate-800 dark:text-slate-100">
                {item.title}
              </span>
              <span
                data-m303-status-badge
                className="rounded-full bg-slate-100 px-2.5 py-0.5 text-[11px] text-slate-600 dark:bg-slate-800 dark:text-slate-300"
              >
                {item.statusBadge}
              </span>
            </button>
          );
        })}
      </div>

      <div
        id={detailId}
        data-m303-detail-panel={selected.id}
        data-m303-detail-front-page-owner={FRONT_PAGE_OWNER_ID}
        aria-live="polite"
        className="space-y-4 rounded-2xl border border-slate-200 px-5 py-5 dark:border-slate-800"
      >
        <div className="flex flex-wrap items-baseline justify-between gap-2">
          <h3 data-m303-detail-title className="text-base font-medium text-slate-800 dark:text-slate-100">
            {selected.title}
          </h3>
          <span className="text-xs text-slate-400 dark:text-slate-500">{selected.stageLabel}</span>
        </div>
        <p data-m303-role-summary className="text-sm leading-relaxed text-slate-600 dark:text-slate-300">
          {selected.roleSummary}
        </p>
        <div>
          <p className="mb-2 text-xs font-medium text-slate-500 dark:text-slate-400">Reused primitives (read-only)</p>
          <ul data-m303-reused-primitives className="flex flex-wrap gap-2">
            {selected.reusedPrimitives.map((primitive) => (
              <li
                key={primitive}
                data-m303-primitive={primitive}
                className="rounded-full border border-slate-200 px-2.5 py-0.5 text-[11px] text-slate-600 dark:border-slate-700 dark:text-slate-300"
              >
                {primitive}
              </li>
            ))}
          </ul>
        </div>
        <p
          data-m303-boundary-line
          data-m303-boundary-kind={selectedIsOwner ? "front-page-owner" : "separate-vertical"}
          className="text-xs leading-relaxed text-slate-500 dark:text-slate-400"
        >
          {boundaryFor(selected)}
        </p>
        {selected.readinessNote && selected.readinessNote.trim().length > 0 ? (
          <p data-m303-readiness-note className="text-xs leading-relaxed text-slate-500 dark:text-slate-400">
            {selected.readinessNote}
          </p>
        ) : null}
        {selected.id === "telemetry-governance" && m283Digest ? (
          <p data-m303-m283-digest={m283Digest} className="text-[11px] text-slate-400 dark:text-slate-500">
            Anchored to M283 governance digest {shortDigest(m283Digest)}
          </p>
        ) : null}
        <p data-m303-ownership-invariant className="sr-only">
          Front-page owner remains compute-silicon
        </p>
      </div>

      <HonestyFooter show={showFooter} />
    </section>
  );
}

export default VerticalBridgeStrip;
