"use client";

import { useCallback, useEffect, useState } from "react";
import type { ReactNode } from "react";
import Link from "next/link";

/**
 * M242 - /workbench/acceptance Commercial Proof & Held-Out Advantage Gate UI (Pass 2, PR 10 of 10).
 *
 * Strictly display-only. On mount it issues read-only GET requests (cache: "no-store") against:
 *   - /api/v1/orchestrator/residual-virtual-chip?workload=default        (M238, live on main)
 *   - /api/v1/orchestrator/residual-workbench-infusion?workload=default   (M240, live on main)
 * It never issues POST/PUT/PATCH/DELETE, never mutates server state, never uses credentials and
 * never fabricates a status, digest or metric: every number rendered is read from the live JSON
 * manifests. A route that cannot be reached degrades to an honest unavailable state.
 *
 * Two strictly non-mixing evidence lanes (M239 contract):
 *   Lane 1 - Commercial First Vertical (COMPUTE_SILICON, CPU_LIVE): the commercial acceptance gate.
 *   Lane 2 - Recursive Residual Virtual Chip added-evidence annex (SIMULATION_ONLY, evidenceOnly).
 * Lane 2 evidence can never override a failing CPU_LIVE commercial acceptance gate
 * (gateNonOverrideInvariant: true).
 */

export const RESIDUAL_VIRTUAL_CHIP_ROUTE = "/api/v1/orchestrator/residual-virtual-chip" as const;
export const RESIDUAL_WORKBENCH_INFUSION_ROUTE = "/api/v1/orchestrator/residual-workbench-infusion" as const;
export const ACCEPTANCE_WORKLOAD_PRESET = "default" as const;

export const COMMERCIAL_FIRST_VERTICAL = "COMPUTE_SILICON" as const;

export const CORE_ACCEPTANCE_CRITERION =
  "demonstrate repeatable, independently verified net compute improvement" as const;

export const CORE_COMMERCIAL_METRIC = "Verified useful outcomes / Total compute cost" as const;

/** M239 dual-lane commercial pipeline (canonical capitalisation). */
export const COMMERCIAL_PIPELINE_STAGES: readonly string[] = Object.freeze([
  "Commercial Entry",
  "Workspace A",
  "Workbench B",
  "Proof",
  "Acceptance",
  "Paid Conversion",
  "Workspace A",
]);

export const GATE_NON_OVERRIDE_STATEMENT =
  "Virtual Silicon added evidence can never override a failing CPU_LIVE commercial acceptance gate." as const;

/** Canonical read-only M213 deterministic archive root digest for shiyan-dap/founder-z. */
export const CANONICAL_ARCHIVE_ROOT_DIGEST =
  "33a3efb3e623931181386ff262fc2015826e5102952ca5a8544687c7508f1671" as const;

/** Canonical portable model reference digest (M218 model profile seal, grok_bot default). */
export const CANONICAL_PORTABLE_MODEL_REF_DIGEST =
  "8cd9f51c6a3da9da872acf4e84cab0e0f6c8e024eefed02e34fe62367c451a69" as const;

export const LANE_2_BANNER = "SIMULATION_ONLY · EVIDENCE_ONLY · ADDED EVIDENCE IN ACCEPTANCE ONLY" as const;

export const ACCEPTANCE_HONESTY_FOOTER =
  'CPU_LIVE sole live customer execution substrate · GPU/TPU NOT_AVAILABLE · Virtual Silicon SIMULATION_ONLY (CELL → CLUSTER → GLOBAL, evidenceOnly: true) · 4D-SCP STUB_ONLY · Physical chip NOT_ESTABLISHED · Acquisition gate LOCKED (0 of 5) · Physical board "needs real board".';

export interface AcceptanceNavLink {
  readonly href: string;
  readonly label: string;
}

export const ACCEPTANCE_NAV_LINKS: readonly AcceptanceNavLink[] = Object.freeze([
  { href: "/", label: "Compute / Silicon Commercial Entry" },
  { href: "/workbench", label: "/workbench" },
  { href: "/workbench/network", label: "/workbench/network" },
  { href: "/workbench/control", label: "/workbench/control" },
  { href: "/workbench/graph", label: "/workbench/graph" },
  { href: "/workbench/chain", label: "/workbench/chain" },
  { href: "/workbench/acceptance", label: "/workbench/acceptance" },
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

function countOf(body: unknown, path: readonly string[]): number | null {
  const value = at(body, path);
  return Array.isArray(value) ? value.length : null;
}

function fmt(value: number | null, digits = 4): string {
  if (value === null) return "—";
  if (Number.isInteger(value)) return String(value);
  return value.toFixed(digits);
}

function fmtText(value: string | null): string {
  return value === null ? "—" : value;
}

function fmtBool(value: boolean | null): string {
  return value === null ? "—" : value ? "true" : "false";
}

function fmtList(values: readonly string[]): string {
  return values.length > 0 ? values.join(", ") : "—";
}

function shortDigest(digest: string | null): string {
  if (!digest || !/^[0-9a-f]{64}$/.test(digest)) return "—";
  return digest.slice(0, 8) + "…" + digest.slice(-6);
}

function verdictClass(verdict: string | null): string {
  if (verdict === "PASS") return "border-[#2dd4bf]/40 bg-[#2dd4bf]/10 text-[#2dd4bf]";
  if (verdict === "FAIL") return "border-rose-500/40 bg-rose-500/10 text-rose-200";
  return "border-white/[0.1] bg-[#11151c] text-[#9aa6b8]";
}

async function probeManifest(route: string, signal?: AbortSignal): Promise<ManifestProbe> {
  try {
    const response = await fetch(route + "?workload=" + encodeURIComponent(ACCEPTANCE_WORKLOAD_PRESET), {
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

function VerdictBadge({ verdict }: { readonly verdict: string | null }) {
  return (
    <span className={"rounded-full border px-2.5 py-0.5 font-mono text-[11px] " + verdictClass(verdict)}>
      {verdict === null ? "AWAITING MANIFEST" : "GATE " + verdict}
    </span>
  );
}

function Row({ label, value }: { readonly label: string; readonly value: string }) {
  return (
    <div className="flex items-start justify-between gap-3 border-b border-white/[0.06] py-1.5 last:border-b-0">
      <dt className="text-[11px] leading-relaxed text-[#8b96a6]">{label}</dt>
      <dd className="text-right font-mono text-[11px] leading-relaxed text-[#f3f5f8]">{value}</dd>
    </div>
  );
}

function CardShell({
  marker,
  eyebrow,
  title,
  source,
  badge,
  children,
}: {
  readonly marker: string;
  readonly eyebrow: string;
  readonly title: string;
  readonly source: string;
  readonly badge?: ReactNode;
  readonly children: ReactNode;
}) {
  return (
    <article data-residual-acceptance-card={marker} className="rounded-xl border border-white/[0.08] bg-[#11151c] p-4">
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

function anchorAgreement(live: string | null, canonical: string): string {
  if (live === null) return "—";
  return live === canonical ? shortDigest(live) + " · matches canonical" : shortDigest(live) + " · MISMATCH (fail-closed)";
}

export function ResidualAcceptanceGatePanel() {
  const [chip, setChip] = useState<ManifestProbe>(LOADING_PROBE);
  const [infusion, setInfusion] = useState<ManifestProbe>(LOADING_PROBE);
  const [refreshing, setRefreshing] = useState(false);
  const [lastCheckedAt, setLastCheckedAt] = useState<string | null>(null);

  const fetchPair = useCallback(
    (signal?: AbortSignal): Promise<readonly [ManifestProbe, ManifestProbe]> =>
      Promise.all([
        probeManifest(RESIDUAL_VIRTUAL_CHIP_ROUTE, signal),
        probeManifest(RESIDUAL_WORKBENCH_INFUSION_ROUTE, signal),
      ]),
    []
  );

  const applyPair = useCallback((pair: readonly [ManifestProbe, ManifestProbe]) => {
    setChip(pair[0]);
    setInfusion(pair[1]);
    setLastCheckedAt(new Date().toISOString());
  }, []);

  useEffect(() => {
    const controller = new AbortController();
    void fetchPair(controller.signal).then((pair) => {
      if (!controller.signal.aborted) applyPair(pair);
    });
    return () => controller.abort();
  }, [fetchPair, applyPair]);

  const refresh = useCallback(async () => {
    setRefreshing(true);
    applyPair(await fetchPair());
    setRefreshing(false);
  }, [fetchPair, applyPair]);

  const chipLive = chip.state === "LIVE";
  const infusionLive = infusion.state === "LIVE";
  const chipBody = chipLive ? chip.body : null;
  const infusionBody = infusionLive ? infusion.body : null;
  const anyLive = chipLive || infusionLive;
  const primaryBody = chipLive ? chipBody : infusionBody;

  // Lane 1 commercial contract fields (read from the live manifests).
  const firstVertical = str(primaryBody, ["commercial", "firstVertical"]);
  const liveMetric = str(primaryBody, ["commercial", "coreValueMetric"]);
  const manifestPipeline = strList(primaryBody, ["commercial", "pipeline"]);
  const gateNonOverride =
    bool(chipBody, ["commercial", "gateNonOverrideInvariant"]) ??
    bool(infusionBody, ["commercial", "gateNonOverrideInvariant"]);
  const annexStatus =
    str(chipBody, ["commercial", "virtualSiliconAnnex", "status"]) ??
    str(infusionBody, ["commercial", "virtualSiliconAnnex", "status"]);
  const annexEvidenceOnly =
    bool(chipBody, ["commercial", "virtualSiliconAnnex", "evidenceOnly"]) ??
    bool(infusionBody, ["commercial", "virtualSiliconAnnex", "evidenceOnly"]);
  const mixedIntoCpu =
    bool(chipBody, ["commercial", "virtualSiliconAnnex", "mixedIntoCpuLiveMetrics"]) ??
    bool(infusionBody, ["commercial", "virtualSiliconAnnex", "mixedIntoCpuLiveMetrics"]);
  const annexRole =
    str(chipBody, ["commercial", "virtualSiliconAnnex", "role"]) ??
    str(infusionBody, ["commercial", "virtualSiliconAnnex", "role"]);

  // Lane 2: M233 held-out calibration gate.
  const m233Verdict =
    str(chipBody, ["modules", "m233", "heldOutGateVerdict"]) ??
    str(infusionBody, ["residualSources", "m233", "heldOutGateVerdict"]);
  const m233Reasons = [
    ...strList(chipBody, ["modules", "m233", "heldOutGateReasons"]),
    ...strList(infusionBody, ["residualSources", "m233", "heldOutGateReasons"]),
  ];

  // Lane 2: M237 independent disjoint held-out validation (M240 infusion; M238 slot may read PENDING_MERGE).
  const m237Verdict = str(infusionBody, ["residualSources", "m237", "verdict"]);
  const m238M237Slot = str(chipBody, ["modules", "m237", "status"]);

  const chipManifestSha = str(chipBody, ["manifestSha256"]);
  const infusionSha = str(infusionBody, ["infusionSha256"]);
  const liveArchiveDigest = str(infusionBody, ["anchors", "memoryArchive", "archiveRootDigest"]);
  const livePortableDigest = str(infusionBody, ["anchors", "portableModel", "portableModelRefDigest"]);

  return (
    <section
      data-residual-acceptance-gate-panel
      className="space-y-6 rounded-2xl border border-white/[0.08] bg-[#0c0f14] p-6 text-left"
    >
      {/* Header */}
      <div className="flex flex-wrap items-start justify-between gap-4 border-b border-white/[0.08] pb-4">
        <div className="max-w-3xl space-y-2">
          <div className="flex flex-wrap items-center gap-2.5">
            <p className="font-mono text-xs uppercase tracking-[0.18em] text-[#8b96a6]">
              M242 · /workbench/acceptance · Commercial Proof &amp; Held-Out Advantage Gate
            </p>
            <span className="rounded-full border border-[#2dd4bf]/35 bg-[#2dd4bf]/10 px-3 py-0.5 font-mono text-[11px] text-[#2dd4bf]">
              LANE 1: CPU_LIVE COMMERCIAL GATE
            </span>
            <span className="rounded-full border border-white/[0.1] bg-[#11151c] px-3 py-0.5 font-mono text-[11px] text-[#9aa6b8]">
              LANE 2: SIMULATION_ONLY ADDED EVIDENCE
            </span>
          </div>
          <h2 className="text-xl font-semibold text-[#f3f5f8]">
            Commercial Acceptance Criterion &amp; Residual Held-Out Advantage Annex
          </h2>
          <p className="text-sm leading-relaxed text-[#b6c0ce]">
            Display-only surface that keeps the two evidence lanes strictly separate (M239 dual-lane contract). It issues
            read-only GET requests to the M238 and M240 manifests for workload preset{" "}
            <span className="font-mono">{ACCEPTANCE_WORKLOAD_PRESET}</span>, performs zero server writes, and renders a
            metric only when a live manifest reports it.
          </p>
        </div>
        <button
          type="button"
          onClick={() => void refresh()}
          disabled={refreshing}
          className="h-9 rounded-full border border-white/[0.12] px-4 text-xs text-[#b6c0ce] disabled:opacity-60"
        >
          {refreshing ? "Refreshing…" : "Refresh manifests"}
        </button>
      </div>

      {/* Route status strip */}
      <ul data-residual-acceptance-routes className="grid gap-2 sm:grid-cols-2">
        <li className="rounded-xl border border-white/[0.08] bg-[#11151c] px-3 py-2">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="min-w-0">
              <p className="text-xs font-semibold text-[#f3f5f8]">M238 · Recursive Residual Virtual Chip manifest</p>
              <p className="truncate font-mono text-[11px] text-[#8b96a6]">
                GET {RESIDUAL_VIRTUAL_CHIP_ROUTE}?workload={ACCEPTANCE_WORKLOAD_PRESET}
              </p>
              <p className="truncate font-mono text-[11px] text-[#8b96a6]">
                preset: {fmtText(str(chipBody, ["workloadPreset", "workloadId"]))} · manifestSha256:{" "}
                {shortDigest(chipManifestSha)}
              </p>
            </div>
            <StateBadge probe={chip} />
          </div>
        </li>
        <li className="rounded-xl border border-white/[0.08] bg-[#11151c] px-3 py-2">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="min-w-0">
              <p className="text-xs font-semibold text-[#f3f5f8]">M240 · Residual Workbench network-effect infusion</p>
              <p className="truncate font-mono text-[11px] text-[#8b96a6]">
                GET {RESIDUAL_WORKBENCH_INFUSION_ROUTE}?workload={ACCEPTANCE_WORKLOAD_PRESET}
              </p>
              <p className="truncate font-mono text-[11px] text-[#8b96a6]">
                preset: {fmtText(str(infusionBody, ["workloadPreset", "workloadId"]))} · infusionSha256:{" "}
                {shortDigest(infusionSha)}
              </p>
            </div>
            <StateBadge probe={infusion} />
          </div>
        </li>
      </ul>

      {/* Lane 1: commercial first vertical */}
      <div
        data-residual-acceptance-lane="lane-1-cpu-live"
        className="space-y-4 rounded-xl border border-[#2dd4bf]/30 bg-[#2dd4bf]/[0.04] p-4"
      >
        <div className="flex flex-wrap items-center justify-between gap-2">
          <p className="font-mono text-[11px] uppercase tracking-[0.18em] text-[#2dd4bf]">
            Lane 1 · Commercial First Vertical · {firstVertical ?? COMMERCIAL_FIRST_VERTICAL} · CPU_LIVE
          </p>
          <span className="rounded-full border border-[#2dd4bf]/35 bg-[#2dd4bf]/10 px-2.5 py-0.5 font-mono text-[11px] text-[#2dd4bf]">
            gateNonOverrideInvariant: {anyLive ? fmtBool(gateNonOverride) : "—"}
          </span>
        </div>
        <p className="text-sm leading-relaxed text-[#f3f5f8]">
          Core acceptance criterion: the Compute / Silicon vertical must{" "}
          <span className="font-medium">{CORE_ACCEPTANCE_CRITERION}</span>, measured as{" "}
          <span className="font-mono">{liveMetric ?? CORE_COMMERCIAL_METRIC}</span> from live CPU_LIVE paired executions
          only.
        </p>
        <ol
          data-residual-acceptance-pipeline
          aria-label="Commercial customer pipeline"
          className="flex flex-wrap items-center gap-1.5 font-mono text-[11px]"
        >
          {COMMERCIAL_PIPELINE_STAGES.map((stage, index) => (
            <li key={stage + "-" + String(index)} className="flex items-center gap-1.5">
              <span className="rounded-full border border-white/[0.1] bg-[#11151c] px-2.5 py-1 text-[#f3f5f8]">
                {stage}
              </span>
              {index < COMMERCIAL_PIPELINE_STAGES.length - 1 ? (
                <span aria-hidden="true" className="text-[#8b96a6]">
                  →
                </span>
              ) : null}
            </li>
          ))}
        </ol>
        <dl className="grid gap-x-6 sm:grid-cols-2">
          <Row label="First vertical (live manifest)" value={fmtText(firstVertical)} />
          <Row label="Commercial metric (live manifest)" value={fmtText(liveMetric)} />
          <Row label="Pipeline (live manifest)" value={fmtList(manifestPipeline)} />
          <Row label="Live execution substrate" value="CPU_LIVE" />
        </dl>
        <p className="text-xs leading-relaxed text-[#b6c0ce]">
          {GATE_NON_OVERRIDE_STATEMENT} The CPU_LIVE acceptance verdict itself is decided by the CPU_LIVE acceptance
          surfaces above; this panel reads no CPU_LIVE measurement and reports none. Lane 2 results below are never
          substituted for Lane 1 outcomes.
        </p>
      </div>

      {/* Lane 2: added-evidence annex */}
      <div
        data-residual-acceptance-lane="lane-2-simulation-annex"
        className="space-y-4 rounded-xl border border-amber-500/30 bg-amber-500/[0.04] p-4"
      >
        <div
          data-residual-acceptance-annex-banner
          className="rounded-lg border border-amber-500/40 bg-amber-500/10 px-3 py-2"
        >
          <p className="font-mono text-xs font-semibold tracking-wide text-amber-200">
            Lane 2 · Recursive Residual Virtual Chip Added-Evidence Annex · {LANE_2_BANNER}
          </p>
          <p className="mt-1 text-xs leading-relaxed text-amber-100/80">
            annex status: <span className="font-mono">{fmtText(annexStatus)}</span> · evidenceOnly:{" "}
            <span className="font-mono">{fmtBool(annexEvidenceOnly)}</span> · mixedIntoCpuLiveMetrics:{" "}
            <span className="font-mono">{fmtBool(mixedIntoCpu)}</span> · role:{" "}
            <span className="font-mono">{fmtText(annexRole)}</span>. Advantage figures below measure model calibration and
            selection accuracy on held-out synthetic harness workloads; they are not measured hardware advantage.
          </p>
        </div>

        <div className="grid gap-4 lg:grid-cols-2">
          <CardShell
            marker="m233"
            eyebrow="M233 · Residual Calibration"
            title="Held-Out Calibration Gate"
            source="M238 + M240"
            badge={<VerdictBadge verdict={m233Verdict} />}
          >
            <dl>
              <Row label="Gate verdict" value={fmtText(m233Verdict)} />
              <Row label="Gate reasons" value={m233Reasons.length > 0 ? m233Reasons.join(", ") : "none"} />
              <Row
                label="Held-out RMSE (reference → calibrated)"
                value={
                  fmt(num(chipBody, ["modules", "m233", "heldOutRmseReference"])) +
                  " → " +
                  fmt(num(chipBody, ["modules", "m233", "heldOutRmseCalibrated"]))
                }
              />
              <Row
                label="Held-out RMSE reduction ratio"
                value={fmt(
                  num(chipBody, ["modules", "m233", "heldOutRmseImprovementRatio"]) ??
                    num(infusionBody, ["residualSources", "m233", "heldOutRmseReductionRatio"])
                )}
              />
              <Row
                label="Risk-adjusted calibration advantage A"
                value={fmt(
                  num(chipBody, ["modules", "m233", "riskAdjustedRelativeAdvantageA"]) ??
                    num(infusionBody, ["residualSources", "m233", "riskAdjustedRelativeAdvantageA"])
                )}
              />
              <Row
                label="Advantage scope"
                value={fmtText(
                  str(chipBody, ["modules", "m233", "advantageScope"]) ??
                    str(infusionBody, ["residualSources", "m233", "advantageScope"])
                )}
              />
              <Row
                label="95% epistemic coverage"
                value={fmt(
                  num(chipBody, ["modules", "m233", "coverage95"]) ??
                    num(infusionBody, ["residualSources", "m233", "coverage95"])
                )}
              />
              <Row
                label="Non-degradation rate"
                value={fmt(
                  num(chipBody, ["modules", "m233", "nonDegradationRate"]) ??
                    num(infusionBody, ["residualSources", "m233", "nonDegradationRate"])
                )}
              />
              <Row
                label="Epistemic σ shrinkage (points shrunk)"
                value={
                  infusionLive
                    ? fmt(num(infusionBody, ["residualSources", "m233", "epistemicUncertainty", "meanPriorSigma"])) +
                      " → " +
                      fmt(num(infusionBody, ["residualSources", "m233", "epistemicUncertainty", "meanPosteriorSigma"])) +
                      " · " +
                      fmt(num(infusionBody, ["residualSources", "m233", "epistemicUncertainty", "pointsShrunk"]), 0) +
                      "/" +
                      fmt(num(infusionBody, ["residualSources", "m233", "epistemicUncertainty", "heldOutPoints"]), 0)
                    : stateLabel(infusion)
                }
              />
              <Row
                label="Held-out disjoint"
                value={fmtBool(
                  bool(chipBody, ["modules", "m233", "heldOutDisjoint"]) ??
                    bool(infusionBody, ["residualSources", "m233", "heldOutDisjoint"])
                )}
              />
              <Row
                label="Held-out count"
                value={fmt(
                  num(chipBody, ["modules", "m233", "heldOutCount"]) ??
                    num(infusionBody, ["residualSources", "m233", "heldOutCount"]),
                  0
                )}
              />
              <Row label="Competence" value={fmtText(str(chipBody, ["modules", "m233", "competenceLevel"]))} />
            </dl>
          </CardShell>

          <CardShell
            marker="m237"
            eyebrow="M237 · Independent Workload Validation"
            title="Disjoint Held-Out Advantage Gate"
            source="M240"
            badge={<VerdictBadge verdict={m237Verdict} />}
          >
            {infusionLive ? (
              <dl>
                <Row label="Verdict" value={fmtText(m237Verdict)} />
                <Row
                  label="Reasons"
                  value={
                    strList(infusionBody, ["residualSources", "m237", "reasons"]).length > 0
                      ? strList(infusionBody, ["residualSources", "m237", "reasons"]).join(", ")
                      : "none"
                  }
                />
                <Row label="Competence stage" value={fmtText(str(infusionBody, ["residualSources", "m237", "competenceStage"]))} />
                <Row
                  label="Families / held-out records / training records"
                  value={
                    fmt(num(infusionBody, ["residualSources", "m237", "familyCount"]), 0) +
                    " / " +
                    fmt(num(infusionBody, ["residualSources", "m237", "heldOutRecordCount"]), 0) +
                    " / " +
                    fmt(num(infusionBody, ["residualSources", "m237", "trainingObservationCount"]), 0)
                  }
                />
                <Row
                  label="Aggregate RMSE (reference → calibrated)"
                  value={
                    fmt(num(infusionBody, ["residualSources", "m237", "aggregateRmseReference"])) +
                    " → " +
                    fmt(num(infusionBody, ["residualSources", "m237", "aggregateRmseCalibrated"]))
                  }
                />
                <Row
                  label="Aggregate RMSE reduction ratio"
                  value={fmt(num(infusionBody, ["residualSources", "m237", "aggregateRmseReductionRatio"]))}
                />
                <Row
                  label="Aggregate risk-adjusted relative advantage A"
                  value={fmt(num(infusionBody, ["residualSources", "m237", "aggregateRiskAdjustedRelativeAdvantageA"]))}
                />
                <Row
                  label="Worst family (A)"
                  value={
                    fmtText(str(infusionBody, ["residualSources", "m237", "worstFamilyByAdvantageA"])) +
                    " (" +
                    fmt(num(infusionBody, ["residualSources", "m237", "worstFamilyAdvantageA"])) +
                    ")"
                  }
                />
                <Row
                  label="Train / held-out disjoint (zero leakage)"
                  value={fmtBool(bool(infusionBody, ["residualSources", "m237", "disjoint"]))}
                />
                <Row
                  label="Tail p10 Δ / min Δ"
                  value={
                    fmt(num(infusionBody, ["residualSources", "m237", "tailP10Delta"])) +
                    " / " +
                    fmt(num(infusionBody, ["residualSources", "m237", "tailMinDelta"]))
                  }
                />
                <Row
                  label="Non-degradation rate"
                  value={fmt(num(infusionBody, ["residualSources", "m237", "nonDegradationRate"]))}
                />
                <Row label="95% coverage" value={fmt(num(infusionBody, ["residualSources", "m237", "coverage95"]))} />
                <Row
                  label="Live CPU_LIVE validation records"
                  value={fmt(num(infusionBody, ["residualSources", "m237", "liveCpuValidationCount"]), 0)}
                />
                <Row
                  label="Mixed provenance"
                  value={fmtBool(bool(infusionBody, ["residualSources", "m237", "mixedProvenance"]))}
                />
                <Row label="Advantage scope" value={fmtText(str(infusionBody, ["residualSources", "m237", "advantageScope"]))} />
                <Row label="M238 m237 slot" value={fmtText(m238M237Slot)} />
              </dl>
            ) : (
              <p className="text-xs leading-relaxed text-[#8b96a6]">
                M237 independent held-out validation is carried by the M240 infusion manifest: {stateLabel(infusion)}.
              </p>
            )}
          </CardShell>
        </div>

        <CardShell
          marker="m234-m235-m236"
          eyebrow="M234 · M235 · M236 · Multiscale Evidence"
          title="Warped Topology · Pareto Frontier · Active Experiment Selection"
          source="M238 + M240"
        >
          <dl className="grid gap-x-6 sm:grid-cols-2">
            <Row
              label="M234 warped topology winner"
              value={fmtText(str(chipBody, ["modules", "m234", "topCandidate", "candidate"]))}
            />
            <Row
              label="M234 bestConnected (multi-vertex interconnect)"
              value={
                fmtText(str(chipBody, ["modules", "m234", "bestConnected", "candidate"])) +
                " · algebraic connectivity " +
                fmt(num(chipBody, ["modules", "m234", "bestConnected", "algebraicConnectivity"]))
              }
            />
            <Row label="M235 Pareto status" value={fmtText(str(chipBody, ["modules", "m235", "paretoStatus"]))} />
            <Row
              label="M235 rank-1 front"
              value={fmtList(strList(chipBody, ["modules", "m235", "rank1Front"]))}
            />
            <Row label="M235 knee point" value={fmtText(str(chipBody, ["modules", "m235", "kneePointId"]))} />
            <Row
              label="M235 feasible / candidates"
              value={
                fmt(num(chipBody, ["modules", "m235", "feasibleCount"]), 0) +
                " / " +
                fmt(num(chipBody, ["modules", "m235", "candidateCount"]), 0)
              }
            />
            <Row label="M235 5D hypervolume" value={fmt(num(chipBody, ["modules", "m235", "hypervolume"]), 10)} />
            <Row
              label="M235 non-bypassable verification overhead floor"
              value={fmt(num(chipBody, ["modules", "m235", "nonBypassableVerificationOverheadFloor"]))}
            />
            <Row
              label="M235 verification coverage hard floor"
              value={fmt(num(chipBody, ["modules", "m235", "verificationCoverageHardFloor"]))}
            />
            <Row
              label="M235 fail-closed reasons"
              value={
                countOf(chipBody, ["modules", "m235", "failClosedReasons"]) === 0
                  ? "none"
                  : fmtList(strList(chipBody, ["modules", "m235", "failClosedReasons"]))
              }
            />
            <Row
              label="M236 active vs baseline info gain (nats)"
              value={
                infusionLive
                  ? fmt(num(infusionBody, ["residualSources", "m236", "activeInfoGainNats"])) +
                    " vs " +
                    fmt(num(infusionBody, ["residualSources", "m236", "baselineInfoGainNats"]))
                  : stateLabel(infusion)
              }
            />
            <Row
              label="M236 information gain ratio"
              value={fmt(num(infusionBody, ["residualSources", "m236", "informationGainRatio"]))}
            />
            <Row
              label="M236 active shrinks uncertainty faster"
              value={fmtBool(bool(infusionBody, ["residualSources", "m236", "activeShrinksUncertaintyFaster"]))}
            />
            <Row
              label="M240 active residual pillars"
              value={fmtList(strList(infusionBody, ["compoundingCoordinationTelemetry", "activeResidualPillarIds"]))}
            />
          </dl>
          {str(chipBody, ["modules", "m235", "paretoStatus"]) === "FEASIBLE_FRONT_EMPTY" ? (
            <p className="mt-2 text-xs text-amber-200">Pareto front empty: constraints exclude every candidate (fail-closed).</p>
          ) : null}
        </CardShell>

        <CardShell
          marker="anchors"
          eyebrow="Canonical Anchors &amp; Live Digests"
          title="Integrity Anchors"
          source="M238 + M240"
        >
          <dl className="grid gap-x-6 sm:grid-cols-2">
            <Row
              label="Memory archive root (33a3efb3…)"
              value={infusionLive ? anchorAgreement(liveArchiveDigest, CANONICAL_ARCHIVE_ROOT_DIGEST) : stateLabel(infusion)}
            />
            <Row
              label="Portable model ref (8cd9f51c…)"
              value={infusionLive ? anchorAgreement(livePortableDigest, CANONICAL_PORTABLE_MODEL_REF_DIGEST) : stateLabel(infusion)}
            />
            <Row label="M238 manifestSha256" value={chipLive ? shortDigest(chipManifestSha) : stateLabel(chip)} />
            <Row label="M240 infusionSha256" value={infusionLive ? shortDigest(infusionSha) : stateLabel(infusion)} />
            <Row
              label="M237 reportSha256"
              value={shortDigest(str(infusionBody, ["residualSources", "m237", "reportSha256"]))}
            />
            <Row label="Last checked (client)" value={fmtText(lastCheckedAt)} />
          </dl>
        </CardShell>
      </div>

      {/* End-to-end navigation */}
      <nav
        data-residual-acceptance-nav
        aria-label="Acceptance end-to-end navigation"
        className="flex flex-wrap items-center gap-3 border-t border-white/[0.08] pt-4 text-sm"
      >
        {ACCEPTANCE_NAV_LINKS.map((link) => (
          <Link
            key={link.href}
            href={link.href}
            className={
              link.href === "/"
                ? "inline-flex h-10 items-center rounded-full bg-[#2dd4bf] px-5 font-medium text-[#061311]"
                : "text-[#b6c0ce] underline"
            }
          >
            {link.label}
          </Link>
        ))}
      </nav>

      {/* Honesty footer */}
      <div
        data-residual-acceptance-honesty-footer
        className="rounded-xl border border-white/[0.08] bg-[#11151c] px-4 py-3 font-mono text-xs leading-relaxed text-[#b6c0ce]"
      >
        {ACCEPTANCE_HONESTY_FOOTER}
      </div>
    </section>
  );
}

export default ResidualAcceptanceGatePanel;
