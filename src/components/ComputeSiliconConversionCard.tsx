"use client";

import { useCallback, useEffect, useState } from "react";
import type { ReactNode } from "react";
import Link from "next/link";

/**
 * M250 - /workbench/acceptance Compute/Silicon Commercial Opportunity & Conversion Readiness Card
 * (Pass 2, PR 8 of 10).
 *
 * Strictly display-only. On mount, and whenever the workload preset changes, it issues a read-only
 * GET request (cache: "no-store") against:
 *   - /api/v1/orchestrator/compute-silicon-commercial?workload=<preset>   (M245 over M244 + M243, live on main)
 * It never issues POST/PUT/PATCH/DELETE, never mutates server state, never uses credentials and
 * never fabricates a status, digest, revenue figure or savings figure: every value rendered is read
 * from the live JSON manifest. A route that cannot be reached degrades to an honest unavailable state.
 *
 * Two strictly non-mixing commercial lanes (M244 contract):
 *   Lane 1 - COMPUTE_SILICON commercial execution (CPU_LIVE): "Verified useful outcomes / Total compute cost".
 *            UNMEASURED_UNTIL_CUSTOMER_RUN with claimedAchievedSavings: false until a live customer run exists.
 *   Lane 2 - M233-M237 Recursive Residual Virtual Chip added-evidence annex (SIMULATION_ONLY, evidenceOnly)
 *            plus the M243 cross-module residual stack audit summary.
 * Lane 2 evidence can never override an unmeasured or failing CPU_LIVE commercial gate
 * (gateNonOverrideInvariant: true). The acquisition gate stays LOCKED (0 of 5).
 */

export const COMPUTE_SILICON_COMMERCIAL_ROUTE = "/api/v1/orchestrator/compute-silicon-commercial" as const;

export const CONVERSION_WORKLOAD_PRESETS = [
  "default",
  "compute-dense",
  "memory-heavy",
  "communication-heavy",
  "verification-heavy",
  "serial-small",
] as const;
export type ConversionWorkloadPreset = (typeof CONVERSION_WORKLOAD_PRESETS)[number];

export const COMMERCIAL_FIRST_VERTICAL = "COMPUTE_SILICON" as const;

export const CORE_ACCEPTANCE_CRITERION =
  "demonstrate repeatable, independently verified net compute improvement" as const;

export const CORE_COMMERCIAL_METRIC = "Verified useful outcomes / Total compute cost" as const;

export const GATE_NON_OVERRIDE_STATEMENT =
  "Virtual Silicon added evidence can never override an unmeasured or failing CPU_LIVE commercial gate." as const;

/** Canonical read-only M213 deterministic archive root digest for shiyan-dap/founder-z. */
export const CANONICAL_ARCHIVE_ROOT_DIGEST =
  "33a3efb3e623931181386ff262fc2015826e5102952ca5a8544687c7508f1671" as const;

/** Canonical portable model reference digest (M218 model profile seal, grok_bot default). */
export const CANONICAL_PORTABLE_MODEL_REF_DIGEST =
  "8cd9f51c6a3da9da872acf4e84cab0e0f6c8e024eefed02e34fe62367c451a69" as const;

export const LANE_2_BANNER = "SIMULATION_ONLY · EVIDENCE_ONLY · ADDED EVIDENCE IN ACCEPTANCE ONLY" as const;

export interface ConversionVerticalStage {
  readonly stage: 1 | 2 | 3;
  readonly vertical: string;
  readonly label: string;
  readonly role: string;
  readonly roleLabel: string;
}

/** M244 3-stage commercial sequencing (contract labels; live positioning text is read from the manifest). */
export const CONVERSION_VERTICAL_STAGES: readonly ConversionVerticalStage[] = Object.freeze([
  {
    stage: 1,
    vertical: "COMPUTE_SILICON",
    label: "Compute / Silicon",
    role: "FRONT_PAGE_OWNER",
    roleLabel: "Front-Page Lead",
  },
  {
    stage: 2,
    vertical: "TELEMETRY_GOVERNANCE",
    label: "Telemetry / Governance",
    role: "HORIZONTAL_FROM_DAY_ONE",
    roleLabel: "Horizontal From Day One",
  },
  {
    stage: 3,
    vertical: "PHYSICAL_AI_ROBOTICS",
    label: "Physical AI / Robotics",
    role: "ADJACENT_REUSE_PATH",
    roleLabel: "Adjacent Reuse Path",
  },
]);

export interface ConversionPipelineStage {
  readonly order: number;
  readonly stage: string;
  readonly label: string;
  readonly routes: readonly string[];
}

/** M244 7-stage customer pipeline (closed loop back to Workspace A). */
export const CONVERSION_PIPELINE_STAGES: readonly ConversionPipelineStage[] = Object.freeze([
  { order: 1, stage: "COMMERCIAL_ENTRY", label: "Commercial Entry", routes: ["/", "/marketplace"] },
  { order: 2, stage: "WORKSPACE_A", label: "Workspace A", routes: ["/workbench"] },
  { order: 3, stage: "WORKBENCH_B", label: "Workbench B", routes: ["/workbench/network", "/loop"] },
  { order: 4, stage: "PROOF", label: "Proof", routes: ["/workbench/proof"] },
  { order: 5, stage: "ACCEPTANCE", label: "Acceptance", routes: ["/workbench/acceptance"] },
  { order: 6, stage: "PAID_CONVERSION", label: "Paid Conversion", routes: ["/workbench/convert", "/workbench/acquisition"] },
  { order: 7, stage: "WORKSPACE_A_EXPANSION", label: "Workspace A Expansion", routes: ["/workbench"] },
]);

export const CONVERSION_HONESTY_FOOTER =
  'CPU_LIVE sole live customer execution substrate · GPU/TPU NOT_AVAILABLE · Virtual Silicon SIMULATION_ONLY (CELL → CLUSTER → GLOBAL, evidenceOnly: true) · 4D-SCP STUB_ONLY · Physical chip NOT_ESTABLISHED · Acquisition gate LOCKED (0 of 5) · Physical board "needs real board".';

export interface ConversionNavLink {
  readonly href: string;
  readonly label: string;
}

export const CONVERSION_NAV_LINKS: readonly ConversionNavLink[] = Object.freeze([
  { href: "/", label: "Compute / Silicon Commercial Entry" },
  { href: "/workbench", label: "/workbench" },
  { href: "/workbench/proof", label: "/workbench/proof" },
  { href: "/workbench/acceptance", label: "/workbench/acceptance" },
  { href: "/workbench/convert", label: "/workbench/convert" },
  { href: "/loop", label: "/loop" },
  { href: "/marketplace", label: "/marketplace" },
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

function fmtText(value: string | null): string {
  return value === null ? "—" : value;
}

function fmtBool(value: boolean | null): string {
  return value === null ? "—" : value ? "true" : "false";
}

function shortDigest(digest: string | null): string {
  if (!digest || !/^[0-9a-f]{64}$/.test(digest)) return "—";
  return digest.slice(0, 8) + "…" + digest.slice(-6);
}

function anchorAgreement(live: string | null, canonical: string): string {
  if (live === null) return "—";
  return live === canonical ? live + " · matches canonical" : live + " · MISMATCH (fail-closed)";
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
      return "CHECKING";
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

function gateClass(gate: string | null): string {
  if (gate === "PASS" || gate === "true") return "border-[#2dd4bf]/40 bg-[#2dd4bf]/10 text-[#2dd4bf]";
  if (gate === "FAIL" || gate === "false") return "border-rose-500/40 bg-rose-500/10 text-rose-200";
  if (gate === "UNMEASURED") return "border-amber-500/40 bg-amber-500/10 text-amber-200";
  return "border-white/[0.1] bg-[#11151c] text-[#9aa6b8]";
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
      data-compute-silicon-conversion-card={marker}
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

export function ComputeSiliconConversionCard() {
  const [preset, setPreset] = useState<ConversionWorkloadPreset>("default");
  const [commercial, setCommercial] = useState<ManifestProbe>(LOADING_PROBE);
  const [refreshing, setRefreshing] = useState(false);
  const [lastCheckedAt, setLastCheckedAt] = useState<string | null>(null);

  const fetchCommercial = useCallback(
    (signal?: AbortSignal): Promise<ManifestProbe> =>
      probeManifest(COMPUTE_SILICON_COMMERCIAL_ROUTE + "?workload=" + encodeURIComponent(preset), signal),
    [preset]
  );

  const applyProbe = useCallback((probe: ManifestProbe) => {
    setCommercial(probe);
    setLastCheckedAt(new Date().toISOString());
  }, []);

  useEffect(() => {
    const controller = new AbortController();
    void fetchCommercial(controller.signal).then((probe) => {
      if (!controller.signal.aborted) applyProbe(probe);
    });
    return () => controller.abort();
  }, [fetchCommercial, applyProbe]);

  const refresh = useCallback(async () => {
    setRefreshing(true);
    applyProbe(await fetchCommercial());
    setRefreshing(false);
  }, [fetchCommercial, applyProbe]);

  const live = commercial.state === "LIVE";
  const body = live ? commercial.body : null;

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
  const coreMetricAgrees = bool(body, ["commercial", "upstreamContracts", "coreMetricAgrees"]);
  const verticalStages = recordList(body, ["commercial", "verticalSequencing", "stages"]);
  const strictVerticalSeparation = bool(body, ["commercial", "verticalSequencing", "strictVerticalSeparation"]);
  const verticalsDeleted = bool(body, ["commercial", "verticalSequencing", "verticalsDeleted"]);
  const pipelineStages = recordList(body, ["commercial", "customerPipeline", "stages"]);
  const closedLoop = bool(body, ["commercial", "customerPipeline", "closedLoop"]);
  const vsStrengthens = bool(body, ["commercial", "customerPipeline", "virtualSiliconStrengthensPipeline"]);
  const vsAddedEvidenceOnly = bool(body, [
    "commercial",
    "customerPipeline",
    "virtualSiliconAppearsOnlyAsAddedEvidenceInProofAndAcceptance",
  ]);

  // Lane 1 - CPU_LIVE commercial execution.
  const lane1Substrate = str(body, ["commercial", "unitEconomics", "lane1", "substrate"]);
  const lane1Provenance = str(body, ["commercial", "unitEconomics", "lane1", "provenance"]);
  const lane1Status = str(body, ["commercial", "unitEconomics", "lane1", "measurementStatus"]);
  const lane1Gate = str(body, ["commercial", "unitEconomics", "lane1", "lane1CommercialGate"]);
  const lane1Reasons = strList(body, ["commercial", "unitEconomics", "lane1", "lane1GateReasons"]);
  const lane1Savings = bool(body, ["commercial", "unitEconomics", "lane1", "claimedAchievedSavings"]);
  const lane1Revenue = bool(body, ["commercial", "unitEconomics", "lane1", "claimedRevenue"]);
  const lane1MetricSource = str(body, ["commercial", "unitEconomics", "lane1", "metricSource"]);
  const lane1Outcomes = num(body, ["commercial", "unitEconomics", "lane1", "verifiedUsefulOutcomes"]);
  const lane1Cost = num(body, ["commercial", "unitEconomics", "lane1", "totalComputeCostUsd"]);
  const lane1PerUsd = num(body, ["commercial", "unitEconomics", "lane1", "verifiedUsefulOutcomesPerUsd"]);
  const lane1Sha = str(body, ["commercial", "unitEconomics", "lane1", "lane1Sha256"]);
  const dualLaneNonMixing = bool(body, ["commercial", "unitEconomics", "dualLaneNonMixing"]);
  const separationMixed = bool(body, ["commercial", "unitEconomics", "laneSeparation", "mixedIntoCpuLiveMetrics"]);

  // Lane 2 - SIMULATION_ONLY added-evidence annex (M233-M237).
  const lane2Mode = str(body, ["commercial", "unitEconomics", "lane2", "mode"]);
  const lane2EvidenceOnly = bool(body, ["commercial", "unitEconomics", "lane2", "evidenceOnly"]);
  const lane2Mixed = bool(body, ["commercial", "unitEconomics", "lane2", "mixedIntoCpuLiveMetrics"]);
  const lane2Role = str(body, ["commercial", "unitEconomics", "lane2", "role"]);
  const lane2Hierarchy = strList(body, ["commercial", "unitEconomics", "lane2", "multiscaleHierarchy"]);
  const lane2PresetCount = num(body, ["commercial", "unitEconomics", "lane2", "presetCount"]);
  const lane2DigestsVerified = bool(body, ["commercial", "unitEconomics", "lane2", "allPresetInfusionDigestsVerified"]);
  const lane2AnnexSha = str(body, ["commercial", "unitEconomics", "lane2", "annexSha256"]);
  const m233Verdict = str(body, ["commercial", "unitEconomics", "lane2", "m233", "heldOutGateVerdict"]);
  const m233Advantage = num(body, ["commercial", "unitEconomics", "lane2", "m233", "riskAdjustedRelativeAdvantageA"]);
  const m233Coverage = num(body, ["commercial", "unitEconomics", "lane2", "m233", "coverage95"]);
  const m234Winner = str(body, ["commercial", "unitEconomics", "lane2", "m234", "warpedWinner"]);
  const m234Candidates = num(body, ["commercial", "unitEconomics", "lane2", "m234", "candidateCount"]);
  const m235Status = str(body, ["commercial", "unitEconomics", "lane2", "m235", "paretoStatus"]);
  const m235Hypervolume = num(body, ["commercial", "unitEconomics", "lane2", "m235", "hypervolume5d"]);
  const m235Rank1 = strList(body, ["commercial", "unitEconomics", "lane2", "m235", "rank1Front"]);
  const m236Ratio = num(body, ["commercial", "unitEconomics", "lane2", "m236", "informationGainRatio"]);
  const m236Faster = bool(body, ["commercial", "unitEconomics", "lane2", "m236", "activeShrinksUncertaintyFaster"]);
  const m237Verdict = str(body, ["commercial", "unitEconomics", "lane2", "m237", "verdict"]);
  const m237Families = num(body, ["commercial", "unitEconomics", "lane2", "m237", "familyCount"]);
  const m237Disjoint = bool(body, ["commercial", "unitEconomics", "lane2", "m237", "disjoint"]);
  const m237Advantage = num(body, ["commercial", "unitEconomics", "lane2", "m237", "riskAdjustedRelativeAdvantageA"]);

  // Readiness and fail-closed gates.
  const opportunityStatus = str(body, ["commercial", "readiness", "commercialOpportunityStatus"]);
  const readinessLane1Gate = str(body, ["commercial", "readiness", "lane1CommercialGate"]);
  const gateNonOverride = bool(body, ["commercial", "readiness", "gateNonOverrideInvariant"]);
  const simulationOverride = bool(body, ["commercial", "readiness", "simulationCanOverrideUnmeasuredOrFailingLane1"]);
  const readinessAcquisition = str(body, ["commercial", "readiness", "acquisitionGate", "label"]);
  const unlockedBySimulation = bool(body, ["commercial", "readiness", "acquisitionGate", "unlockedBySimulationEvidence"]);

  // M243 cross-module residual stack audit summary.
  const auditDigest = str(body, ["stackAudit", "auditDigestSha256"]);
  const auditOverallPass = bool(body, ["stackAudit", "overallPass"]);
  const auditVerdict = str(body, ["stackAudit", "verdict"]);
  const auditPresets = num(body, ["stackAudit", "presetsAudited"]);
  const auditFinite = num(body, ["stackAudit", "finiteNumbersScanned"]);
  const auditNonFinite = num(body, ["stackAudit", "nonFiniteCount"]);
  const auditNegative = num(body, ["stackAudit", "negativeMagnitudeCount"]);
  const auditPassed = num(body, ["stackAudit", "passedChecks"]);
  const auditFailed = num(body, ["stackAudit", "failedChecks"]);
  const auditNonMixing = bool(body, ["stackAudit", "laneNonMixingVerified"]);
  const auditAnchors = bool(body, ["stackAudit", "anchorsPreserved"]);

  // Anchors.
  const liveArchiveDigest = str(body, ["anchors", "archiveRootDigest"]);
  const livePortableDigest = str(body, ["anchors", "portableModelRefDigest"]);
  const anchorsPreserved = bool(body, ["anchors", "anchorsPreserved"]);

  const lane1MeasurementLabel =
    lane1Status ?? (live ? "MEASUREMENT STATUS NOT REPORTED" : stateLabel(commercial));
  const acquisitionLabel =
    acquisitionStatus === null
      ? live
        ? "NOT REPORTED"
        : stateLabel(commercial)
      : acquisitionStatus + " (" + fmt(acquisitionMet) + " of " + fmt(acquisitionTotal) + ")";

  return (
    <section
      data-compute-silicon-conversion
      aria-labelledby="compute-silicon-conversion-title"
      className="space-y-5 border-t border-white/[0.08] pt-8"
    >
      {/* Header */}
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="space-y-2">
          <div className="flex flex-wrap items-center gap-2">
            <p className="font-mono text-xs uppercase tracking-[0.18em] text-[#8b96a6]">
              Compute / Silicon · Commercial Opportunity &amp; Conversion Readiness
            </p>
            <span className="rounded-full border border-[#2dd4bf]/35 bg-[#2dd4bf]/10 px-2.5 py-0.5 font-mono text-[11px] text-[#2dd4bf]">
              LANE 1 · CPU_LIVE
            </span>
            <span className="rounded-full border border-white/[0.1] bg-[#11151c] px-2.5 py-0.5 font-mono text-[11px] text-[#9aa6b8]">
              LANE 2 · SIMULATION_ONLY
            </span>
          </div>
          <h2 id="compute-silicon-conversion-title" className="text-2xl font-semibold tracking-tight text-[#f3f5f8]">
            Conversion readiness for the Compute / Silicon first vertical
          </h2>
          <p className="max-w-3xl text-sm leading-relaxed text-[#b6c0ce]">
            Read-only view of the M244 commercial opportunity manifest served by the live M245 route, with the M243
            cross-stack audit. Lane 1 commercial unit economics stay sourced from CPU_LIVE customer runs only; Virtual
            Silicon results appear only as added evidence.
          </p>
        </div>
        <button
          type="button"
          onClick={() => void refresh()}
          disabled={refreshing}
          className="inline-flex h-9 items-center rounded-full border border-white/[0.14] px-4 text-xs font-medium text-[#b6c0ce] transition-colors hover:border-white/[0.28] disabled:opacity-60"
        >
          {refreshing ? "Refreshing…" : "Refresh manifest"}
        </button>
      </div>

      {/* 6-preset workload selector */}
      <div data-compute-silicon-conversion-presets className="space-y-2">
        <p className="text-[11px] uppercase tracking-widest text-[#7b8798]">Workload preset (M245 commercial manifest)</p>
        <div className="flex flex-wrap gap-2" role="group" aria-label="Conversion workload preset">
          {CONVERSION_WORKLOAD_PRESETS.map((option) => (
            <button
              key={option}
              type="button"
              aria-pressed={option === preset}
              onClick={() => setPreset(option)}
              className={
                "rounded-full border px-3 py-1 font-mono text-xs " +
                (option === preset
                  ? "border-[#2dd4bf]/60 bg-[#2dd4bf]/15 text-[#2dd4bf]"
                  : "border-white/[0.12] text-[#b6c0ce] hover:border-white/[0.24]")
              }
            >
              {option}
            </button>
          ))}
        </div>
      </div>

      {/* Route status */}
      <div
        data-compute-silicon-conversion-route
        className="rounded-xl border border-white/[0.08] bg-[#11151c] px-3 py-2"
      >
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="min-w-0">
            <p className="text-xs font-semibold text-[#f3f5f8]">M245 · Compute/Silicon commercial opportunity route</p>
            <p className="truncate font-mono text-[11px] text-[#7b8798]">
              GET {COMPUTE_SILICON_COMMERCIAL_ROUTE}?workload={preset} · cache: no-store · read-only
            </p>
          </div>
          <StateBadge probe={commercial} />
        </div>
        {commercial.state === "LOADING" ? (
          <p className="mt-1.5 font-mono text-[11px] text-[#8b96a6]">
            Loading the deterministic commercial manifest. The first request after a cold start can take longer while
            the M243 stack audit is computed.
          </p>
        ) : null}
      </div>

      {/* Conversion readiness banner */}
      <div
        data-compute-silicon-conversion-readiness
        className={"rounded-xl border p-4 " + gateClass(readinessLane1Gate ?? lane1Gate)}
      >
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <p className="font-mono text-[11px] uppercase tracking-[0.18em] opacity-80">
              Commercial opportunity status · {workload ?? preset}
            </p>
            <p className="mt-1 break-all font-mono text-base font-semibold sm:text-lg">
              {opportunityStatus ?? (live ? "STATUS NOT REPORTED" : stateLabel(commercial))}
            </p>
          </div>
          <div className="flex flex-wrap gap-2 font-mono text-[11px]">
            <span className="rounded-full border border-current/30 px-2.5 py-0.5">
              lane1CommercialGate: {fmtText(readinessLane1Gate ?? lane1Gate)}
            </span>
            <span className="rounded-full border border-current/30 px-2.5 py-0.5">
              gateNonOverrideInvariant: {fmtBool(gateNonOverride)}
            </span>
            <span className="rounded-full border border-current/30 px-2.5 py-0.5">
              acquisitionGate: {readinessAcquisition ?? acquisitionLabel}
            </span>
          </div>
        </div>
        <p className="mt-3 text-xs leading-relaxed text-[#b6c0ce]">{GATE_NON_OVERRIDE_STATEMENT}</p>
      </div>

      {/* 3-stage commercial sequencing */}
      <div data-compute-silicon-conversion-sequencing className="space-y-2">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <p className="text-[11px] uppercase tracking-widest text-[#7b8798]">3-stage commercial sequencing</p>
          <p className="font-mono text-[11px] text-[#8b96a6]">
            strictVerticalSeparation: {fmtBool(strictVerticalSeparation)} · verticalsDeleted: {fmtBool(verticalsDeleted)}
          </p>
        </div>
        <ol className="grid gap-3 md:grid-cols-3">
          {CONVERSION_VERTICAL_STAGES.map((stage) => {
            const liveStage = verticalStages.find((entry) => entry.stage === stage.stage);
            const liveRole = liveStage && typeof liveStage.role === "string" ? liveStage.role : null;
            const livePositioning =
              liveStage && typeof liveStage.positioning === "string" ? liveStage.positioning : null;
            const lead = stage.stage === 1;
            return (
              <li
                key={stage.vertical}
                data-compute-silicon-conversion-vertical={stage.vertical}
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
                    (lead
                      ? "border-[#2dd4bf]/40 bg-[#2dd4bf]/10 text-[#2dd4bf]"
                      : "border-white/[0.1] text-[#9aa6b8]")
                  }
                >
                  {stage.roleLabel} · {liveRole ?? stage.role}
                </span>
                <p className="mt-2 text-xs leading-relaxed text-[#b6c0ce]">
                  {livePositioning ?? (live ? "Positioning not reported" : "Positioning renders from the live manifest.")}
                </p>
              </li>
            );
          })}
        </ol>
      </div>

      {/* 7-stage customer pipeline & conversion gate */}
      <div data-compute-silicon-conversion-pipeline className="space-y-2">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <p className="text-[11px] uppercase tracking-widest text-[#7b8798]">
            7-stage customer pipeline &amp; conversion gate
          </p>
          <p className="font-mono text-[11px] text-[#8b96a6]">
            closedLoop: {fmtBool(closedLoop)} · virtualSiliconStrengthensPipeline: {fmtBool(vsStrengthens)} ·
            addedEvidenceInProofAndAcceptanceOnly: {fmtBool(vsAddedEvidenceOnly)}
          </p>
        </div>
        <ol className="grid gap-2 sm:grid-cols-2 lg:grid-cols-7">
          {CONVERSION_PIPELINE_STAGES.map((stage) => {
            const liveStage = pipelineStages.find((entry) => entry.stage === stage.stage);
            const liveRoutes = liveStage ? strList(liveStage, ["routes"]) : [];
            const routes = liveRoutes.length > 0 ? liveRoutes : stage.routes;
            const presence =
              liveStage && typeof liveStage.virtualSiliconPresence === "string"
                ? liveStage.virtualSiliconPresence
                : null;
            const current = stage.stage === "ACCEPTANCE";
            const conversion = stage.stage === "PAID_CONVERSION";
            return (
              <li
                key={stage.stage}
                data-compute-silicon-conversion-stage={stage.stage}
                className={
                  "rounded-xl border p-3 " +
                  (current
                    ? "border-[#2dd4bf]/50 bg-[#2dd4bf]/[0.08]"
                    : conversion
                      ? "border-amber-500/35 bg-amber-500/[0.05]"
                      : "border-white/[0.08] bg-[#11151c]")
                }
              >
                <p className="font-mono text-[10px] uppercase tracking-[0.18em] text-[#8b96a6]">
                  {stage.order} {current ? "· you are here" : conversion ? "· conversion gate" : ""}
                </p>
                <p className="mt-1 text-xs font-semibold text-[#f3f5f8]">{stage.label}</p>
                <ul className="mt-1.5 space-y-0.5">
                  {routes.map((route) => (
                    <li key={stage.stage + route}>
                      <Link href={route} className="font-mono text-[11px] text-[#b6c0ce] underline hover:text-[#f3f5f8]">
                        {route}
                      </Link>
                    </li>
                  ))}
                </ul>
                {presence === "ADDED_EVIDENCE_ONLY" ? (
                  <p className="mt-1.5 font-mono text-[10px] text-[#9aa6b8]">Virtual Silicon: added evidence only</p>
                ) : null}
              </li>
            );
          })}
        </ol>
      </div>

      {/* Unit-economics acceptance criterion */}
      <div
        data-compute-silicon-conversion-criterion
        className="rounded-xl border border-white/[0.08] bg-[#11151c] p-4"
      >
        <p className="font-mono text-[11px] uppercase tracking-[0.18em] text-[#8b96a6]">
          Unit-economics acceptance criterion
        </p>
        <p className="mt-1.5 text-sm text-[#f3f5f8]">&ldquo;{CORE_ACCEPTANCE_CRITERION}&rdquo;</p>
        <p className="mt-1 font-mono text-xs text-[#b6c0ce]">
          &ldquo;{metric ?? CORE_COMMERCIAL_METRIC}&rdquo; · firstVertical: {firstVertical ?? COMMERCIAL_FIRST_VERTICAL} ·
          coreMetricAgrees: {fmtBool(coreMetricAgrees)} · dualLaneNonMixing: {fmtBool(dualLaneNonMixing)}
        </p>
      </div>

      {/* Dual-lane cards */}
      <div className="grid gap-4 lg:grid-cols-2">
        <CardShell
          marker="lane-1-cpu-live"
          eyebrow="Lane 1 · Commercial execution"
          title="CPU_LIVE unit economics"
          source="M244 lane1"
          badge={
            <span className={"rounded-full border px-2 py-0.5 font-mono text-[11px] " + gateClass(lane1Gate)}>
              {fmtText(lane1Gate)}
            </span>
          }
        >
          <div data-compute-silicon-conversion-lane="lane-1-cpu-live">
            <p className="font-mono text-sm font-semibold text-[#f3f5f8]" data-compute-silicon-conversion-lane1-status>
              measurementStatus: {lane1MeasurementLabel}
            </p>
            <dl className="mt-2">
              <Row label="Substrate" value={fmtText(lane1Substrate)} />
              <Row label="Provenance" value={fmtText(lane1Provenance)} />
              <Row label="Commercial metric" value={metric ?? CORE_COMMERCIAL_METRIC} />
              <Row label="Metric source" value={fmtText(lane1MetricSource)} />
              <Row
                label="Verified useful outcomes"
                value={lane1Outcomes === null ? (lane1Status === "UNMEASURED_UNTIL_CUSTOMER_RUN" ? "not measured" : "—") : fmt(lane1Outcomes)}
              />
              <Row
                label="Total compute cost (USD)"
                value={lane1Cost === null ? (lane1Status === "UNMEASURED_UNTIL_CUSTOMER_RUN" ? "not measured" : "—") : fmt(lane1Cost, 2)}
              />
              <Row
                label="Verified useful outcomes per USD"
                value={lane1PerUsd === null ? (lane1Status === "UNMEASURED_UNTIL_CUSTOMER_RUN" ? "not measured" : "—") : fmt(lane1PerUsd)}
              />
              <Row label="claimedAchievedSavings" value={fmtBool(lane1Savings)} />
              <Row label="claimedRevenue" value={fmtBool(lane1Revenue)} />
              <Row label="Lane 1 gate reasons" value={lane1Reasons.length > 0 ? lane1Reasons.join(", ") : "—"} />
              <Row label="gateNonOverrideInvariant" value={fmtBool(gateNonOverride)} />
              <Row label="acquisitionGate" value={acquisitionLabel} />
              <Row label="lane1Sha256" value={shortDigest(lane1Sha)} />
            </dl>
            <p className="mt-2 text-xs leading-relaxed text-[#b6c0ce]">
              No live customer run is supplied through this read-only surface, so Lane 1 reports
              UNMEASURED_UNTIL_CUSTOMER_RUN with claimedAchievedSavings: false. Nothing here claims revenue or achieved
              savings.
            </p>
          </div>
        </CardShell>

        <CardShell
          marker="lane-2-simulation-annex"
          eyebrow="Lane 2 · Added-evidence annex"
          title="M233–M237 residual virtual-chip evidence"
          source="M244 lane2"
          badge={
            <span className="rounded-full border border-white/[0.1] bg-[#0c0f14] px-2 py-0.5 font-mono text-[10px] text-[#9aa6b8]">
              {LANE_2_BANNER}
            </span>
          }
        >
          <div data-compute-silicon-conversion-lane="lane-2-simulation-annex">
            <p className="font-mono text-xs text-[#b6c0ce]">
              {lane2Hierarchy.length > 0 ? lane2Hierarchy.join(" → ") : "CELL → CLUSTER → GLOBAL"} · mode:{" "}
              {fmtText(lane2Mode)}
            </p>
            <dl className="mt-2">
              <Row label="evidenceOnly" value={fmtBool(lane2EvidenceOnly)} />
              <Row label="mixedIntoCpuLiveMetrics" value={fmtBool(lane2Mixed ?? separationMixed)} />
              <Row label="Role" value={fmtText(lane2Role)} />
              <Row
                label="M233 held-out calibration gate"
                value={fmtText(m233Verdict) + " · A = " + fmt(m233Advantage) + " · coverage95 = " + fmt(m233Coverage, 2)}
              />
              <Row
                label="M234 warped topology winner"
                value={fmtText(m234Winner) + " · candidates = " + fmt(m234Candidates)}
              />
              <Row
                label="M235 5-objective Pareto"
                value={
                  fmtText(m235Status) +
                  " · hypervolume5d = " +
                  fmt(m235Hypervolume) +
                  " · rank-1: " +
                  (m235Rank1.length > 0 ? m235Rank1.join(", ") : "—")
                }
              />
              <Row
                label="M236 active experiment selection"
                value={
                  "information-gain ratio = " +
                  fmt(m236Ratio) +
                  " · activeShrinksUncertaintyFaster = " +
                  fmtBool(m236Faster)
                }
              />
              <Row
                label="M237 disjoint held-out validation"
                value={
                  fmtText(m237Verdict) +
                  " · families = " +
                  fmt(m237Families) +
                  " · disjoint = " +
                  fmtBool(m237Disjoint) +
                  " · A = " +
                  fmt(m237Advantage)
                }
              />
              <Row label="Presets in annex" value={fmt(lane2PresetCount)} />
              <Row label="allPresetInfusionDigestsVerified" value={fmtBool(lane2DigestsVerified)} />
              <Row label="annexSha256" value={shortDigest(lane2AnnexSha)} />
            </dl>
            <p className="mt-2 text-xs leading-relaxed text-[#b6c0ce]">
              Simulation evidence about model calibration and selection accuracy on held-out workloads; not measured
              hardware and never mixed into CPU_LIVE metrics. simulationCanOverrideUnmeasuredOrFailingLane1:{" "}
              {fmtBool(simulationOverride)} · unlockedBySimulationEvidence: {fmtBool(unlockedBySimulation)}
            </p>
          </div>
        </CardShell>
      </div>

      {/* M243 cross-stack audit badge */}
      <div
        data-compute-silicon-conversion-audit
        className="rounded-xl border border-white/[0.08] bg-[#11151c] p-4"
      >
        <div className="flex flex-wrap items-center justify-between gap-2">
          <p className="font-mono text-[11px] uppercase tracking-[0.18em] text-[#8b96a6]">
            M243 cross-module residual stack audit
          </p>
          <span
            className={
              "rounded-full border px-2.5 py-0.5 font-mono text-[11px] " +
              gateClass(auditOverallPass === null ? null : auditOverallPass ? "PASS" : "FAIL")
            }
          >
            overallPass: {fmtBool(auditOverallPass)} · {fmtText(auditVerdict)}
          </span>
        </div>
        <dl className="mt-3 grid grid-cols-2 gap-px overflow-hidden rounded-lg border border-white/[0.08] bg-white/[0.08] sm:grid-cols-4">
          <div className="bg-[#0c0f14] p-3">
            <dt className="text-[11px] uppercase tracking-wider text-[#7b8798]">Finite numbers scanned</dt>
            <dd className="mt-1 font-mono text-sm text-[#f3f5f8]">{fmt(auditFinite)}</dd>
          </div>
          <div className="bg-[#0c0f14] p-3">
            <dt className="text-[11px] uppercase tracking-wider text-[#7b8798]">Non-finite / negative</dt>
            <dd className="mt-1 font-mono text-sm text-[#f3f5f8]">
              {fmt(auditNonFinite)} / {fmt(auditNegative)}
            </dd>
          </div>
          <div className="bg-[#0c0f14] p-3">
            <dt className="text-[11px] uppercase tracking-wider text-[#7b8798]">Checks passed / failed</dt>
            <dd className="mt-1 font-mono text-sm text-[#f3f5f8]">
              {fmt(auditPassed)} / {fmt(auditFailed)}
            </dd>
          </div>
          <div className="bg-[#0c0f14] p-3">
            <dt className="text-[11px] uppercase tracking-wider text-[#7b8798]">Presets audited</dt>
            <dd className="mt-1 font-mono text-sm text-[#f3f5f8]">{fmt(auditPresets)}</dd>
          </div>
        </dl>
        <dl className="mt-2">
          <Row label="auditDigestSha256" value={fmtText(auditDigest)} />
          <Row label="laneNonMixingVerified" value={fmtBool(auditNonMixing)} />
          <Row label="anchorsPreserved (audit)" value={fmtBool(auditAnchors)} />
          <Row label="M245 apiManifestSha256" value={fmtText(apiManifestSha)} />
          <Row label="M244 commercialManifestSha256" value={fmtText(commercialManifestSha)} />
          <Row label="M245 contract" value={fmtText(contract)} />
        </dl>
      </div>

      {/* Canonical anchors */}
      <div data-compute-silicon-conversion-anchors className="rounded-xl border border-white/[0.08] bg-[#11151c] p-4">
        <p className="font-mono text-[11px] uppercase tracking-[0.18em] text-[#8b96a6]">Canonical anchor digests</p>
        <dl className="mt-2">
          <Row
            label="Memory archive root (33a3efb3…)"
            value={live ? anchorAgreement(liveArchiveDigest, CANONICAL_ARCHIVE_ROOT_DIGEST) : stateLabel(commercial)}
          />
          <Row
            label="Portable model ref (8cd9f51c…)"
            value={live ? anchorAgreement(livePortableDigest, CANONICAL_PORTABLE_MODEL_REF_DIGEST) : stateLabel(commercial)}
          />
          <Row label="anchorsPreserved" value={fmtBool(anchorsPreserved)} />
          <Row label="Last checked (client)" value={fmtText(lastCheckedAt)} />
        </dl>
      </div>

      {/* End-to-end navigation */}
      <nav
        data-compute-silicon-conversion-nav
        aria-label="Acceptance conversion end-to-end navigation"
        className="flex flex-wrap items-center gap-3 border-t border-white/[0.08] pt-4 text-sm"
      >
        {CONVERSION_NAV_LINKS.map((link) => (
          <Link
            key={link.href}
            href={link.href}
            className={
              link.href === "/"
                ? "inline-flex h-10 items-center rounded-full bg-[#2dd4bf] px-5 font-medium text-[#061311]"
                : link.href === "/workbench/acceptance"
                  ? "text-[#f3f5f8] underline decoration-[#2dd4bf]"
                  : "text-[#b6c0ce] underline"
            }
          >
            {link.label}
          </Link>
        ))}
      </nav>

      {/* Honesty footer */}
      <div
        data-compute-silicon-conversion-honesty-footer
        className="rounded-xl border border-white/[0.08] bg-[#11151c] px-4 py-3 font-mono text-xs leading-relaxed text-[#b6c0ce]"
      >
        {CONVERSION_HONESTY_FOOTER}
      </div>
    </section>
  );
}

export default ComputeSiliconConversionCard;
