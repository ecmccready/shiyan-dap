"use client";

import { useCallback, useEffect, useState } from "react";
import type { ReactNode } from "react";
import Link from "next/link";

/**
 * M252 - /marketplace Compute/Silicon First-Vertical Commercial Opportunity & Reuse Shelf
 * (Pass 2, PR 10 of 10, final PR of the M243-M252 rollout).
 *
 * Strictly display-only. On mount, and whenever the workload preset changes, it issues a read-only
 * GET request (cache: "no-store") against:
 *   - /api/v1/orchestrator/compute-silicon-commercial?workload=<preset>   (M245 over M244 + M243, live on main)
 * It never issues POST/PUT/PATCH/DELETE, never mutates server state, never bills, never uses
 * credentials and never fabricates a status, digest, revenue figure or savings figure: every live
 * value rendered is read from the live JSON manifest. Before client hydration the panel renders a
 * deterministic structured shell from contract constants, and a route that cannot be reached degrades
 * to an honest unavailable state.
 *
 * Vertical separation (all verticals preserved, none removed):
 *   1. First Vertical (Lead): Compute / Silicon
 *   2. Horizontal from Day One: Telemetry / Governance
 *   3. Adjacent Reuse Path: Physical AI / Robotics
 *
 * Two strictly non-mixing commercial lanes (M244 contract):
 *   Lane 1 - Compute / Silicon commercial execution (CPU_LIVE): "Verified useful outcomes / Total compute cost".
 *   Lane 2 - Recursive Residual Virtual Chip added proof evidence (SIMULATION_ONLY, EVIDENCE_ONLY).
 * Lane 2 evidence can never override an unmeasured or failing CPU_LIVE commercial gate
 * (gateNonOverrideInvariant: true). The acquisition gate stays LOCKED (0 of 5).
 */

export const COMPUTE_SILICON_COMMERCIAL_ROUTE = "/api/v1/orchestrator/compute-silicon-commercial" as const;

export const MARKETPLACE_WORKLOAD_PRESETS = [
  "default",
  "compute-dense",
  "memory-heavy",
  "communication-heavy",
  "verification-heavy",
  "serial-small",
] as const;
export type MarketplaceWorkloadPreset = (typeof MARKETPLACE_WORKLOAD_PRESETS)[number];

export const CORE_COMMERCIAL_METRIC = "Verified useful outcomes / Total compute cost" as const;

export const GATE_NON_OVERRIDE_STATEMENT =
  "Virtual Silicon added proof evidence can never override an unmeasured or failing CPU_LIVE commercial gate." as const;

/** Canonical read-only deterministic archive root digest. */
export const CANONICAL_ARCHIVE_ROOT_DIGEST =
  "33a3efb3e623931181386ff262fc2015826e5102952ca5a8544687c7508f1671" as const;

/** Canonical portable model reference digest. */
export const CANONICAL_PORTABLE_MODEL_REF_DIGEST =
  "8cd9f51c6a3da9da872acf4e84cab0e0f6c8e024eefed02e34fe62367c451a69" as const;

/** Deterministic M243 cross-module residual stack audit digest pinned by M245. */
export const M243_STACK_AUDIT_DIGEST =
  "13aa585860cd4c4ab170bafc34a815f3fba03cf5e474e5dabf6036df130f7d6d" as const;

export const LANE_2_BANNER = "SIMULATION_ONLY · EVIDENCE_ONLY" as const;

export const MARKETPLACE_HONESTY_FOOTER =
  'CPU is the sole live customer execution substrate · GPU/TPU NOT_AVAILABLE · Virtual Silicon SIMULATION_ONLY · 4D-SCP STUB_ONLY · Physical chip NOT_ESTABLISHED · Acquisition gate LOCKED (0 of 5) · Physical board remains "needs real board".';

export interface MarketplaceVerticalStage {
  readonly stage: 1 | 2 | 3;
  readonly vertical: "COMPUTE_SILICON" | "TELEMETRY_GOVERNANCE" | "PHYSICAL_AI_ROBOTICS";
  readonly label: string;
  readonly role: "FRONT_PAGE_OWNER" | "HORIZONTAL_FROM_DAY_ONE" | "ADJACENT_REUSE_PATH";
  readonly roleLabel: string;
  readonly marketplaceFraming: string;
}

/** M244 3-stage commercial sequencing, framed for the marketplace reuse shelf. */
export const MARKETPLACE_VERTICAL_STAGES: readonly MarketplaceVerticalStage[] = Object.freeze([
  {
    stage: 1,
    vertical: "COMPUTE_SILICON",
    label: "Compute / Silicon",
    role: "FRONT_PAGE_OWNER",
    roleLabel: "First Vertical (Lead)",
    marketplaceFraming:
      "Owns the commercial entry and the front page, targeting Verified useful outcomes / Total compute cost across customer CPU workloads.",
  },
  {
    stage: 2,
    vertical: "TELEMETRY_GOVERNANCE",
    label: "Telemetry / Governance",
    role: "HORIZONTAL_FROM_DAY_ONE",
    roleLabel: "Horizontal from Day One",
    marketplaceFraming:
      "Deterministic digests, audit trails, fail-closed calibration and drift guardrails across every run.",
  },
  {
    stage: 3,
    vertical: "PHYSICAL_AI_ROBOTICS",
    label: "Physical AI / Robotics",
    role: "ADJACENT_REUSE_PATH",
    roleLabel: "Adjacent Reuse Path",
    marketplaceFraming:
      "Downstream reuse of the same deterministic execution, proof and governance primitives, without mixing vertical claims.",
  },
]);

export interface MarketplaceNavLink {
  readonly href: string;
  readonly label: string;
  readonly stage: string;
}

/** End-to-end commercial journey: entry, workbench, network, proof, acceptance, loop, marketplace, back to workbench. */
export const MARKETPLACE_NAV_LINKS: readonly MarketplaceNavLink[] = Object.freeze([
  { href: "/", label: "Commercial Entry", stage: "1" },
  { href: "/workbench", label: "Workspace A / Workbench B", stage: "2" },
  { href: "/workbench/network", label: "Network", stage: "3" },
  { href: "/workbench/proof", label: "Proof", stage: "4" },
  { href: "/workbench/acceptance", label: "Acceptance", stage: "5" },
  { href: "/loop", label: "Recursive Loop", stage: "6" },
  { href: "/marketplace", label: "Marketplace & Reuse", stage: "7" },
  { href: "/workbench", label: "Back to /workbench", stage: "↻" },
]);

type ManifestState = "LOADING" | "LIVE" | "AWAITING_ROUTE" | "REJECTED" | "UNAVAILABLE";

interface ManifestProbe {
  readonly state: ManifestState;
  readonly httpStatus: number | null;
  readonly body: unknown;
}

const LOADING_PROBE: ManifestProbe = Object.freeze({ state: "LOADING", httpStatus: null, body: null });

type JsonRecord = Record<string, unknown>;

function isRecord(value: unknown): value is JsonRecord {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function at(body: unknown, path: readonly string[]): unknown {
  let current: unknown = body;
  for (const key of path) {
    if (!isRecord(current)) return undefined;
    current = current[key];
  }
  return current;
}

function num(body: unknown, path: readonly string[]): number | null {
  const value = at(body, path);
  return typeof value === "number" && Number.isFinite(value) ? value : null;
}

function str(body: unknown, path: readonly string[]): string | null {
  const value = at(body, path);
  return typeof value === "string" ? value : null;
}

function bool(body: unknown, path: readonly string[]): boolean | null {
  const value = at(body, path);
  return typeof value === "boolean" ? value : null;
}

function strList(body: unknown, path: readonly string[]): readonly string[] {
  const value = at(body, path);
  return Array.isArray(value) ? value.filter((item): item is string => typeof item === "string") : [];
}

function recordList(body: unknown, path: readonly string[]): readonly JsonRecord[] {
  const value = at(body, path);
  return Array.isArray(value) ? value.filter(isRecord) : [];
}

function fmt(value: number | null, digits = 4): string {
  if (value === null) return "—";
  if (Number.isInteger(value)) return value.toLocaleString("en-US");
  return value.toFixed(digits);
}

function fmtBool(value: boolean | null): string {
  return value === null ? "—" : value ? "true" : "false";
}

function shortDigest(digest: string | null): string {
  if (!digest || !/^[0-9a-f]{64}$/.test(digest)) return "—";
  return digest.slice(0, 8) + "…" + digest.slice(-6);
}

function anchorAgreement(live: string | null, canonical: string): string {
  if (live === null) return "canonical " + canonical.slice(0, 8) + "… (awaiting live manifest)";
  return live === canonical ? shortDigest(live) + " · matches canonical" : live + " · MISMATCH (fail-closed)";
}

async function probeManifest(url: string, signal?: AbortSignal): Promise<ManifestProbe> {
  try {
    const response = await fetch(url, {
      method: "GET",
      cache: "no-store",
      signal,
    });
    if (response.status === 404) return { state: "AWAITING_ROUTE", httpStatus: 404, body: null };
    const body: unknown = await response.json().catch(() => null);
    if (response.status === 400) return { state: "REJECTED", httpStatus: 400, body };
    if (!response.ok) return { state: "UNAVAILABLE", httpStatus: response.status, body: null };
    return { state: "LIVE", httpStatus: response.status, body };
  } catch {
    if (signal?.aborted) return LOADING_PROBE;
    return { state: "UNAVAILABLE", httpStatus: null, body: null };
  }
}

function stateLabel(probe: ManifestProbe): string {
  switch (probe.state) {
    case "LIVE":
      return "LIVE (HTTP " + String(probe.httpStatus ?? 200) + ")";
    case "AWAITING_ROUTE":
      return "Awaiting route activation (HTTP 404)";
    case "REJECTED":
      return "Fail-closed rejection (HTTP 400)";
    case "UNAVAILABLE":
      return probe.httpStatus === null ? "UNAVAILABLE" : "UNAVAILABLE (HTTP " + String(probe.httpStatus) + ")";
    default:
      return "Awaiting live hydration";
  }
}

function stateClass(state: ManifestState): string {
  switch (state) {
    case "LIVE":
      return "border-[#2dd4bf]/40 bg-[#2dd4bf]/10 text-[#2dd4bf]";
    case "AWAITING_ROUTE":
    case "REJECTED":
      return "border-amber-500/40 bg-amber-500/10 text-amber-200";
    case "UNAVAILABLE":
      return "border-rose-500/40 bg-rose-500/10 text-rose-200";
    default:
      return "border-white/[0.1] bg-[#11151c] text-[#9aa6b8]";
  }
}

function StateBadge({ probe }: { readonly probe: ManifestProbe }) {
  return (
    <span className={"rounded-full border px-2 py-0.5 font-mono text-[11px] " + stateClass(probe.state)}>
      {stateLabel(probe)}
    </span>
  );
}

function Row({ label, value }: { readonly label: string; readonly value: string }) {
  return (
    <div className="flex items-start justify-between gap-3 border-b border-white/[0.06] py-1.5 last:border-b-0">
      <dt className="text-[11px] leading-relaxed text-[#8b96a6]">{label}</dt>
      <dd className="break-all text-right font-mono text-[11px] leading-relaxed text-[#f3f5f8]">{value}</dd>
    </div>
  );
}

function CardShell({
  marker,
  eyebrow,
  title,
  source,
  badge,
  className,
  children,
}: {
  readonly marker: string;
  readonly eyebrow: string;
  readonly title: string;
  readonly source: string;
  readonly badge?: ReactNode;
  readonly className?: string;
  readonly children: ReactNode;
}) {
  return (
    <article
      data-compute-silicon-marketplace-card={marker}
      className={"rounded-xl border border-white/[0.08] bg-[#11151c] p-4 " + (className ?? "")}
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="font-mono text-[11px] uppercase tracking-[0.18em] text-[#8b96a6]">{eyebrow}</p>
        <div className="flex flex-wrap items-center gap-2">
          <span className="rounded-full border border-white/[0.1] px-2 py-0.5 font-mono text-[10px] text-[#9aa6b8]">
            {source}
          </span>
          {badge}
        </div>
      </div>
      <h3 className="mt-1.5 text-base font-semibold text-[#f3f5f8]">{title}</h3>
      <div className="mt-3">{children}</div>
    </article>
  );
}

export function ComputeSiliconMarketplacePanel() {
  const [preset, setPreset] = useState<MarketplaceWorkloadPreset>("default");
  const [commercial, setCommercial] = useState<ManifestProbe>(LOADING_PROBE);
  const [refreshing, setRefreshing] = useState(false);

  const fetchCommercial = useCallback(
    (signal?: AbortSignal): Promise<ManifestProbe> =>
      probeManifest(COMPUTE_SILICON_COMMERCIAL_ROUTE + "?workload=" + encodeURIComponent(preset), signal),
    [preset],
  );

  useEffect(() => {
    const controller = new AbortController();
    void fetchCommercial(controller.signal).then((probe) => {
      if (!controller.signal.aborted) setCommercial(probe);
    });
    return () => controller.abort();
  }, [fetchCommercial]);

  const refresh = useCallback(async () => {
    setRefreshing(true);
    setCommercial(await fetchCommercial());
    setRefreshing(false);
  }, [fetchCommercial]);

  const live = commercial.state === "LIVE";
  const body = live ? commercial.body : null;
  const pending = stateLabel(commercial);
  const orPending = (value: string | null): string => value ?? pending;

  // Top-level M245 manifest.
  const workload = str(body, ["workload"]);
  const apiManifestSha = str(body, ["apiManifestSha256"]);
  const contract = str(body, ["contract"]);
  const firstVertical = str(body, ["firstVertical"]);
  const acquisitionStatus = str(body, ["acquisitionGate", "status"]);
  const acquisitionMet = num(body, ["acquisitionGate", "metCriteria"]);
  const acquisitionTotal = num(body, ["acquisitionGate", "totalCriteria"]);

  // M244 commercial manifest.
  const metric = str(body, ["commercial", "coreUnitEconomicsMetric"]);
  const commercialManifestSha = str(body, ["commercial", "commercialManifestSha256"]);
  const verticalStages = recordList(body, ["commercial", "verticalSequencing", "stages"]);
  const strictVerticalSeparation = bool(body, ["commercial", "verticalSequencing", "strictVerticalSeparation"]);
  const verticalsDeleted = bool(body, ["commercial", "verticalSequencing", "verticalsDeleted"]);
  const closedLoop = bool(body, ["commercial", "customerPipeline", "closedLoop"]);
  const vsStrengthens = bool(body, ["commercial", "customerPipeline", "virtualSiliconStrengthensPipeline"]);

  // Lane 1 - CPU_LIVE commercial execution.
  const lane1Substrate = str(body, ["commercial", "unitEconomics", "lane1", "substrate"]);
  const lane1Status = str(body, ["commercial", "unitEconomics", "lane1", "measurementStatus"]);
  const lane1Gate = str(body, ["commercial", "unitEconomics", "lane1", "lane1CommercialGate"]);
  const lane1Savings = bool(body, ["commercial", "unitEconomics", "lane1", "claimedAchievedSavings"]);
  const lane1Revenue = bool(body, ["commercial", "unitEconomics", "lane1", "claimedRevenue"]);
  const lane1MetricSource = str(body, ["commercial", "unitEconomics", "lane1", "metricSource"]);
  const lane1PerUsd = num(body, ["commercial", "unitEconomics", "lane1", "verifiedUsefulOutcomesPerUsd"]);
  const dualLaneNonMixing = bool(body, ["commercial", "unitEconomics", "dualLaneNonMixing"]);

  // Lane 2 - SIMULATION_ONLY added proof evidence annex.
  const lane2Mode = str(body, ["commercial", "unitEconomics", "lane2", "mode"]);
  const lane2EvidenceOnly = bool(body, ["commercial", "unitEconomics", "lane2", "evidenceOnly"]);
  const lane2Mixed = bool(body, ["commercial", "unitEconomics", "lane2", "mixedIntoCpuLiveMetrics"]);
  const lane2Role = str(body, ["commercial", "unitEconomics", "lane2", "role"]);
  const lane2Hierarchy = strList(body, ["commercial", "unitEconomics", "lane2", "multiscaleHierarchy"]);
  const lane2Selected = str(body, ["commercial", "unitEconomics", "lane2", "selectedPreset"]);
  const m233Verdict = str(body, ["commercial", "unitEconomics", "lane2", "m233", "heldOutGateVerdict"]);
  const m233Advantage = num(body, ["commercial", "unitEconomics", "lane2", "m233", "riskAdjustedRelativeAdvantageA"]);
  const m234Winner = str(body, ["commercial", "unitEconomics", "lane2", "m234", "warpedWinner"]);
  const m235Status = str(body, ["commercial", "unitEconomics", "lane2", "m235", "paretoStatus"]);
  const m236Ratio = num(body, ["commercial", "unitEconomics", "lane2", "m236", "informationGainRatio"]);
  const m237Verdict = str(body, ["commercial", "unitEconomics", "lane2", "m237", "verdict"]);
  const m237Disjoint = bool(body, ["commercial", "unitEconomics", "lane2", "m237", "disjoint"]);
  const m237Advantage = num(body, ["commercial", "unitEconomics", "lane2", "m237", "riskAdjustedRelativeAdvantageA"]);
  const annexSha = str(body, ["commercial", "unitEconomics", "lane2", "annexSha256"]);

  // Readiness.
  const opportunityStatus = str(body, ["commercial", "readiness", "commercialOpportunityStatus"]);
  const gateNonOverride = bool(body, ["commercial", "readiness", "gateNonOverrideInvariant"]);
  const readinessAcquisition = str(body, ["commercial", "readiness", "acquisitionGate", "label"]);

  // M243 stack audit summary.
  const auditDigest = str(body, ["stackAudit", "auditDigestSha256"]);
  const auditVerdict = str(body, ["stackAudit", "verdict"]);
  const auditPresets = num(body, ["stackAudit", "presetsAudited"]);
  const auditFinite = num(body, ["stackAudit", "finiteNumbersScanned"]);
  const auditNonMixing = bool(body, ["stackAudit", "laneNonMixingVerified"]);

  // Anchors.
  const liveArchiveDigest = str(body, ["anchors", "archiveRootDigest"]);
  const livePortableDigest = str(body, ["anchors", "portableModelRefDigest"]);
  const anchorsPreserved = bool(body, ["anchors", "anchorsPreserved"]);

  const acquisitionLabel = live
    ? acquisitionStatus === null
      ? "NOT REPORTED"
      : acquisitionStatus + " (" + fmt(acquisitionMet) + " of " + fmt(acquisitionTotal) + ")"
    : "LOCKED (0 of 5)";

  return (
    <section
      data-compute-silicon-marketplace
      aria-labelledby="compute-silicon-marketplace-title"
      className="mt-10 space-y-5 border-t border-white/[0.08] pt-8"
    >
      {/* Header */}
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="space-y-2">
          <div className="flex flex-wrap items-center gap-2">
            <p className="font-mono text-xs uppercase tracking-[0.18em] text-[#8b96a6]">
              Compute / Silicon · First Vertical Commercial Opportunity &amp; Reuse
            </p>
            <span className="rounded-full border border-[#2dd4bf]/35 bg-[#2dd4bf]/10 px-2.5 py-0.5 font-mono text-[11px] text-[#2dd4bf]">
              LANE 1 · CPU_LIVE
            </span>
            <span className="rounded-full border border-white/[0.1] bg-[#11151c] px-2.5 py-0.5 font-mono text-[11px] text-[#9aa6b8]">
              LANE 2 · SIMULATION_ONLY
            </span>
          </div>
          <h2 id="compute-silicon-marketplace-title" className="text-2xl font-semibold tracking-tight text-[#f3f5f8]">
            Marketplace reuse shelf for the Compute / Silicon first vertical
          </h2>
          <p className="max-w-3xl text-sm leading-relaxed text-[#b6c0ce]">
            Read-only view of the M244 commercial opportunity manifest served by the live M245 route, with the M243
            cross-stack audit. Commercial unit economics stay sourced from CPU_LIVE customer runs only; Virtual Silicon
            results appear only as added proof evidence. Existing marketplace surfaces above are preserved unchanged.
          </p>
        </div>
        <StateBadge probe={commercial} />
      </div>

      {/* 6-preset selector */}
      <div data-compute-silicon-marketplace-presets className="flex flex-wrap items-center gap-2">
        <span className="font-mono text-[11px] uppercase tracking-[0.18em] text-[#8b96a6]">Workload preset</span>
        {MARKETPLACE_WORKLOAD_PRESETS.map((option) => (
          <button
            key={option}
            type="button"
            onClick={() => setPreset(option)}
            aria-pressed={preset === option}
            data-compute-silicon-marketplace-preset={option}
            className={
              "rounded-full border px-3 py-1 font-mono text-xs " +
              (preset === option
                ? "border-[#2dd4bf]/60 bg-[#2dd4bf]/15 text-[#2dd4bf]"
                : "border-white/[0.1] bg-[#11151c] text-[#b6c0ce] hover:border-white/[0.25]")
            }
          >
            {option}
          </button>
        ))}
        <button
          type="button"
          onClick={() => void refresh()}
          disabled={refreshing}
          className="rounded-full border border-white/[0.1] px-3 py-1 font-mono text-xs text-[#9aa6b8] disabled:opacity-50"
        >
          {refreshing ? "Refreshing…" : "Refresh"}
        </button>
        <span className="font-mono text-[11px] text-[#8b96a6]">
          selected: {preset} · live workload: {orPending(workload)}
        </span>
      </div>

      {/* 3-stage commercial sequencing & vertical separation */}
      <div data-compute-silicon-marketplace-sequencing className="space-y-2">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <p className="text-[11px] uppercase tracking-widest text-[#7b8798]">
            3-stage commercial sequencing &amp; vertical separation
          </p>
          <p className="font-mono text-[11px] text-[#8b96a6]">
            firstVertical: {firstVertical ?? "COMPUTE_SILICON"} · strictVerticalSeparation:{" "}
            {live ? fmtBool(strictVerticalSeparation) : "true"} · verticalsDeleted:{" "}
            {live ? fmtBool(verticalsDeleted) : "false"}
          </p>
        </div>
        <ol className="grid gap-3 md:grid-cols-3">
          {MARKETPLACE_VERTICAL_STAGES.map((stage) => {
            const liveStage = verticalStages.find((entry) => entry.stage === stage.stage);
            const liveRole = liveStage && typeof liveStage.role === "string" ? liveStage.role : null;
            const livePositioning =
              liveStage && typeof liveStage.positioning === "string" ? liveStage.positioning : null;
            const lead = stage.stage === 1;
            return (
              <li
                key={stage.vertical}
                data-compute-silicon-marketplace-vertical={stage.vertical}
                className={
                  "rounded-xl border p-4 " +
                  (lead ? "border-[#2dd4bf]/40 bg-[#2dd4bf]/[0.06]" : "border-white/[0.08] bg-[#11151c]")
                }
              >
                <p className="font-mono text-[11px] uppercase tracking-[0.18em] text-[#8b96a6]">Stage {stage.stage}</p>
                <p className="mt-1 text-sm font-semibold text-[#f3f5f8]">{stage.label}</p>
                <p className="font-mono text-[11px] text-[#9aa6b8]">{stage.vertical}</p>
                <span
                  className={
                    "mt-2 inline-block rounded-full border px-2 py-0.5 font-mono text-[10px] " +
                    (lead ? "border-[#2dd4bf]/40 bg-[#2dd4bf]/10 text-[#2dd4bf]" : "border-white/[0.1] text-[#9aa6b8]")
                  }
                >
                  {stage.roleLabel} · {liveRole ?? stage.role}
                </span>
                <p className="mt-2 text-xs leading-relaxed text-[#b6c0ce]">{stage.marketplaceFraming}</p>
                {livePositioning ? (
                  <p className="mt-1 text-[11px] leading-relaxed text-[#8b96a6]">Manifest: {livePositioning}</p>
                ) : null}
                <p className="mt-2 font-mono text-[10px] text-[#7b8798]">own vertical area preserved · not removed</p>
              </li>
            );
          })}
        </ol>
      </div>

      {/* Dual lane */}
      <div className="grid gap-4 lg:grid-cols-2">
        <CardShell
          marker="lane-1-cpu-live"
          eyebrow="Lane 1 · Sole live commercial substrate"
          title="CPU_LIVE commercial posture"
          source="M245 / M244"
        >
          <div data-compute-silicon-marketplace-lane="lane-1-cpu-live">
            <p className="text-sm font-semibold text-[#2dd4bf]">{metric ?? CORE_COMMERCIAL_METRIC}</p>
            <dl className="mt-2">
              <Row label="substrate" value={live ? orPending(lane1Substrate) : "CPU_LIVE"} />
              <Row
                label="measurementStatus"
                value={live ? orPending(lane1Status) : "UNMEASURED_UNTIL_CUSTOMER_RUN"}
              />
              <Row label="lane1CommercialGate" value={live ? orPending(lane1Gate) : "UNMEASURED"} />
              <Row label="claimedAchievedSavings" value={live ? fmtBool(lane1Savings) : "false"} />
              <Row label="claimedRevenue" value={live ? fmtBool(lane1Revenue) : "false"} />
              <Row label="metricSource" value={live ? orPending(lane1MetricSource) : "CPU_LIVE_CUSTOMER_RUN_ONLY"} />
              <Row
                label="verifiedUsefulOutcomesPerUsd"
                value={lane1PerUsd === null ? "not measured until a customer run" : fmt(lane1PerUsd)}
              />
              <Row label="commercialOpportunityStatus" value={orPending(opportunityStatus)} />
              <Row label="gateNonOverrideInvariant" value={live ? fmtBool(gateNonOverride) : "true"} />
              <Row label="Acquisition gate" value={acquisitionLabel + (readinessAcquisition ? " · " + readinessAcquisition : "")} />
              <Row label="dualLaneNonMixing" value={live ? fmtBool(dualLaneNonMixing) : "true"} />
            </dl>
            <p className="mt-3 text-xs leading-relaxed text-[#b6c0ce]">
              Commercial packaging: a repeatable, independently verified improvement in {CORE_COMMERCIAL_METRIC} on the
              customer&apos;s own CPU workloads. Opportunity framing only; no achieved savings or revenue is claimed until
              a live CPU_LIVE customer run is recorded and the acquisition gate criteria are met.
            </p>
          </div>
        </CardShell>

        <CardShell
          marker="lane-2-simulation-annex"
          eyebrow={"Lane 2 · " + LANE_2_BANNER}
          title="Virtual Silicon added proof evidence"
          source="M233–M237 · M243"
        >
          <div data-compute-silicon-marketplace-lane="lane-2-simulation-annex">
            <p className="font-mono text-xs text-[#9aa6b8]">
              Multiscale: {lane2Hierarchy.length > 0 ? lane2Hierarchy.join(" → ") : "CELL → CLUSTER → GLOBAL"}
            </p>
            <dl className="mt-2">
              <Row label="mode" value={live ? orPending(lane2Mode) : "SIMULATION_ONLY"} />
              <Row label="evidenceOnly" value={live ? fmtBool(lane2EvidenceOnly) : "true"} />
              <Row label="mixedIntoCpuLiveMetrics" value={live ? fmtBool(lane2Mixed) : "false"} />
              <Row label="role" value={live ? orPending(lane2Role) : "ADDED_EVIDENCE_IN_PROOF_AND_ACCEPTANCE_ONLY"} />
              <Row label="selectedPreset" value={orPending(lane2Selected)} />
              <Row
                label="M233 held-out gate (A)"
                value={live ? orPending(m233Verdict) + " · " + fmt(m233Advantage) : pending}
              />
              <Row label="M234 warped winner" value={orPending(m234Winner)} />
              <Row label="M235 Pareto status" value={orPending(m235Status)} />
              <Row label="M236 information gain ratio" value={live ? fmt(m236Ratio) : pending} />
              <Row
                label="M237 disjoint held-out validation (A)"
                value={live ? orPending(m237Verdict) + " · disjoint " + fmtBool(m237Disjoint) + " · " + fmt(m237Advantage) : pending}
              />
              <Row label="Lane 2 annex digest" value={shortDigest(annexSha)} />
            </dl>
            <div data-compute-silicon-marketplace-audit className="mt-3 border-t border-white/[0.08] pt-2">
              <p className="font-mono text-[11px] uppercase tracking-[0.18em] text-[#8b96a6]">
                Deterministic digests &amp; canonical anchors
              </p>
              <dl className="mt-2">
                <Row
                  label="M243 stack audit digest (13aa5858…)"
                  value={
                    live
                      ? shortDigest(auditDigest) +
                        (auditDigest === M243_STACK_AUDIT_DIGEST ? " · matches pinned" : " · MISMATCH (fail-closed)") +
                        " · " +
                        orPending(auditVerdict)
                      : "pinned " + M243_STACK_AUDIT_DIGEST.slice(0, 8) + "… (awaiting live manifest)"
                  }
                />
                <Row
                  label="M243 presets audited · finite values · lane non-mixing"
                  value={live ? fmt(auditPresets) + " · " + fmt(auditFinite) + " · " + fmtBool(auditNonMixing) : pending}
                />
                <Row label="M244 commercial manifest digest" value={shortDigest(commercialManifestSha)} />
                <Row label="M245 API manifest digest" value={shortDigest(apiManifestSha)} />
                <Row label="M245 contract" value={orPending(contract)} />
                <Row
                  label="Memory archive root (33a3efb3…)"
                  value={anchorAgreement(liveArchiveDigest, CANONICAL_ARCHIVE_ROOT_DIGEST)}
                />
                <Row
                  label="Portable model ref (8cd9f51c…)"
                  value={anchorAgreement(livePortableDigest, CANONICAL_PORTABLE_MODEL_REF_DIGEST)}
                />
                <Row label="anchorsPreserved" value={live ? fmtBool(anchorsPreserved) : "pending"} />
              </dl>
            </div>
            <p className="mt-3 text-xs leading-relaxed text-[#b6c0ce]">{GATE_NON_OVERRIDE_STATEMENT}</p>
          </div>
        </CardShell>
      </div>

      {/* 7-stage customer pipeline navigation strip */}
      <nav
        data-compute-silicon-marketplace-nav
        aria-label="Marketplace end-to-end commercial journey"
        className="space-y-2 border-t border-white/[0.08] pt-4"
      >
        <p className="text-[11px] uppercase tracking-widest text-[#7b8798]">
          7-stage customer pipeline · end-to-end commercial journey
          {live ? " · closedLoop: " + fmtBool(closedLoop) + " · virtualSiliconStrengthensPipeline: " + fmtBool(vsStrengthens) : ""}
        </p>
        <ol className="flex flex-wrap items-center gap-2 text-sm">
          {MARKETPLACE_NAV_LINKS.map((link, index) => {
            const here = link.href === "/marketplace";
            return (
              <li key={link.href + "-" + String(index)} className="flex items-center gap-2">
                <Link
                  href={link.href}
                  data-compute-silicon-marketplace-link={link.href}
                  aria-current={here ? "page" : undefined}
                  className={
                    here
                      ? "inline-flex items-center gap-1.5 rounded-full border border-[#2dd4bf]/50 bg-[#2dd4bf]/10 px-3 py-1.5 text-[#2dd4bf]"
                      : link.href === "/"
                        ? "inline-flex items-center gap-1.5 rounded-full bg-[#2dd4bf] px-3 py-1.5 font-medium text-[#061311]"
                        : "inline-flex items-center gap-1.5 rounded-full border border-white/[0.1] px-3 py-1.5 text-[#b6c0ce] hover:border-white/[0.25]"
                  }
                >
                  <span className="font-mono text-[10px] opacity-70">{link.stage}</span>
                  {link.label}
                </Link>
                {index < MARKETPLACE_NAV_LINKS.length - 1 ? <span className="text-[#7b8798]">→</span> : null}
              </li>
            );
          })}
        </ol>
      </nav>

      {/* Honesty footer */}
      <div
        data-compute-silicon-marketplace-honesty-footer
        className="rounded-xl border border-white/[0.08] bg-[#11151c] px-4 py-3 font-mono text-xs leading-relaxed text-[#b6c0ce]"
      >
        {MARKETPLACE_HONESTY_FOOTER}
      </div>
    </section>
  );
}

export default ComputeSiliconMarketplacePanel;
