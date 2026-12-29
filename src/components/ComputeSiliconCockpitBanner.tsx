"use client";

import { useCallback, useEffect, useState } from "react";
import type { ReactNode } from "react";
import Link from "next/link";

/**
 * M248 - /workbench Unified Cockpit Compute/Silicon Commercial Banner & Stack Health Strip
 * (Pass 2, PR 6 of 10).
 *
 * Strictly display-only. On mount it issues read-only GET requests (cache: "no-store") against:
 *   - /api/v1/orchestrator/residual-virtual-chip?workload=default       (M238, live on main)
 *   - /api/v1/orchestrator/compute-silicon-commercial?workload=default  (M245, pending merge)
 * It never issues POST/PUT/PATCH/DELETE, never mutates server state, never uses credentials and
 * never fabricates a status, digest, revenue or savings figure. While the M245 commercial route is
 * not yet available the banner shows an honest pending note; once live it renders the M244
 * commercial manifest and the M243 residual stack-audit summary read from the live JSON.
 *
 * Two strictly non-mixing evidence lanes:
 *   Lane 1 - COMPUTE_SILICON commercial execution on CPU_LIVE (sole live customer substrate).
 *   Lane 2 - Virtual Silicon added-evidence annex (SIMULATION_ONLY, evidenceOnly: true).
 * Lane 2 evidence can never override the Lane 1 CPU_LIVE commercial gate (gateNonOverrideInvariant).
 */

export const RESIDUAL_VIRTUAL_CHIP_ROUTE = "/api/v1/orchestrator/residual-virtual-chip" as const;
export const COMPUTE_SILICON_COMMERCIAL_ROUTE = "/api/v1/orchestrator/compute-silicon-commercial" as const;
export const COCKPIT_WORKLOAD_PRESET = "default" as const;

export const COMMERCIAL_FIRST_VERTICAL = "COMPUTE_SILICON" as const;
export const CORE_COMMERCIAL_METRIC = "Verified useful outcomes / Total compute cost" as const;
export const CORE_ACCEPTANCE_CRITERION =
  "demonstrate repeatable, independently verified net compute improvement" as const;

export const COMMERCIAL_PENDING_NOTE =
  "Commercial manifest endpoint pending merge/availability: /api/v1/orchestrator/compute-silicon-commercial (M245) is not live on this deployment yet. Lane 1 commercial telemetry and the M243 stack-audit summary render from the live JSON once it is available." as const;

export const GATE_NON_OVERRIDE_STATEMENT =
  "Virtual Silicon added evidence can never override an unmeasured or failing CPU_LIVE commercial gate." as const;

export const CANONICAL_ARCHIVE_ROOT_DIGEST =
  "33a3efb3e623931181386ff262fc2015826e5102952ca5a8544687c7508f1671" as const;

export const CANONICAL_PORTABLE_MODEL_REF_DIGEST =
  "8cd9f51c6a3da9da872acf4e84cab0e0f6c8e024eefed02e34fe62367c451a69" as const;

export const COCKPIT_HONESTY_FOOTER =
  'CPU_LIVE sole live customer execution substrate · GPU/TPU NOT_AVAILABLE · Virtual Silicon SIMULATION_ONLY (CELL → CLUSTER → GLOBAL, evidenceOnly: true) · 4D-SCP STUB_ONLY · Physical chip NOT_ESTABLISHED · Acquisition gate LOCKED (0 of 5) · Physical board "needs real board".';

export interface PipelineStageLink {
  readonly order: number;
  readonly label: string;
  readonly routes: readonly string[];
}

/** Canonical 7-stage customer pipeline (M244 customerPipeline contract). */
export const COCKPIT_PIPELINE_STAGES: readonly PipelineStageLink[] = Object.freeze([
  { order: 1, label: "Commercial Entry", routes: ["/", "/marketplace"] },
  { order: 2, label: "Workspace A", routes: ["/workspace"] },
  { order: 3, label: "Workbench B", routes: ["/workbench"] },
  { order: 4, label: "Proof", routes: ["/workbench/proof"] },
  { order: 5, label: "Acceptance", routes: ["/workbench/acceptance"] },
  { order: 6, label: "Paid Conversion", routes: ["/workbench/convert", "/workbench/acquisition"] },
  { order: 7, label: "Workspace A Expansion", routes: ["/workspace"] },
]);

export interface VerticalPill {
  readonly vertical: string;
  readonly label: string;
  readonly role: string;
}

/** 3-stage vertical separation (M244 verticalSequencing). Verticals stay separate, never deleted. */
export const COCKPIT_VERTICAL_PILLS: readonly VerticalPill[] = Object.freeze([
  { vertical: "COMPUTE_SILICON", label: "Compute / Silicon", role: "Primary Front-Page Lead" },
  { vertical: "TELEMETRY_GOVERNANCE", label: "Telemetry / Governance", role: "Horizontal From Day One" },
  { vertical: "PHYSICAL_AI_ROBOTICS", label: "Physical AI / Robotics", role: "Adjacent Reuse Path" },
]);

type ManifestState = "LOADING" | "LIVE" | "PENDING" | "REJECTED" | "UNAVAILABLE";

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

function shortDigest(digest: string | null): string {
  if (!digest || !/^[0-9a-f]{64}$/.test(digest)) return "—";
  return digest.slice(0, 8) + "…" + digest.slice(-6);
}

function anchorAgreement(live: string | null, canonical: string): string {
  if (live === null) return "—";
  return live === canonical ? shortDigest(live) + " · matches canonical" : shortDigest(live) + " · MISMATCH (fail-closed)";
}

async function probeManifest(route: string, signal?: AbortSignal): Promise<ManifestProbe> {
  try {
    const response = await fetch(route + "?workload=" + encodeURIComponent(COCKPIT_WORKLOAD_PRESET), {
      method: "GET",
      cache: "no-store",
      signal,
    });
    if (response.status === 404) return { state: "PENDING", httpStatus: 404, body: null };
    const body: unknown = await response.json().catch(() => null);
    if (response.status === 400) return { state: "REJECTED", httpStatus: 400, body };
    if (!response.ok) return { state: "UNAVAILABLE", httpStatus: response.status, body: null };
    return { state: "LIVE", httpStatus: response.status, body };
  } catch {
    if (signal?.aborted) return LOADING_PROBE;
    return { state: "UNAVAILABLE", httpStatus: null, body: null };
  }
}

function stateLabel(probe: ManifestProbe, pendingText: string): string {
  switch (probe.state) {
    case "LIVE":
      return "LIVE (HTTP " + String(probe.httpStatus ?? 200) + ")";
    case "PENDING":
      return pendingText + " (HTTP 404)";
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
    case "PENDING":
    case "REJECTED":
      return "border-amber-500/40 bg-amber-500/10 text-amber-200";
    case "UNAVAILABLE":
      return "border-rose-500/40 bg-rose-500/10 text-rose-200";
    default:
      return "border-white/[0.1] bg-[#11151c] text-[#9aa6b8]";
  }
}

function StateBadge({ probe, pendingText }: { readonly probe: ManifestProbe; readonly pendingText: string }) {
  return (
    <span className={"rounded-full border px-2 py-0.5 font-mono text-[11px] " + stateClass(probe.state)}>
      {stateLabel(probe, pendingText)}
    </span>
  );
}

function verdictClass(verdict: string | null): string {
  if (verdict === "PASS") return "border-[#2dd4bf]/40 bg-[#2dd4bf]/10 text-[#2dd4bf]";
  if (verdict === "FAIL") return "border-rose-500/40 bg-rose-500/10 text-rose-200";
  return "border-white/[0.1] bg-[#11151c] text-[#9aa6b8]";
}

function VerdictBadge({ prefix, verdict }: { readonly prefix: string; readonly verdict: string | null }) {
  return (
    <span className={"rounded-full border px-2.5 py-0.5 font-mono text-[11px] " + verdictClass(verdict)}>
      {verdict === null ? prefix + " AWAITING" : prefix + " " + verdict}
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
  badge,
  children,
}: {
  readonly marker: string;
  readonly eyebrow: string;
  readonly title: string;
  readonly badge?: ReactNode;
  readonly children: ReactNode;
}) {
  return (
    <article data-cockpit-card={marker} className="rounded-xl border border-white/[0.08] bg-[#11151c] p-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="font-mono text-[11px] uppercase tracking-[0.18em] text-[#8b96a6]">{eyebrow}</p>
        {badge}
      </div>
      <h3 className="mt-1.5 text-sm font-semibold text-[#f3f5f8]">{title}</h3>
      <div className="mt-3">{children}</div>
    </article>
  );
}

export function ComputeSiliconCockpitBanner() {
  const [chip, setChip] = useState<ManifestProbe>(LOADING_PROBE);
  const [commercial, setCommercial] = useState<ManifestProbe>(LOADING_PROBE);
  const [refreshing, setRefreshing] = useState(false);
  const [lastCheckedAt, setLastCheckedAt] = useState<string | null>(null);

  const fetchPair = useCallback(
    (signal?: AbortSignal): Promise<readonly [ManifestProbe, ManifestProbe]> =>
      Promise.all([
        probeManifest(RESIDUAL_VIRTUAL_CHIP_ROUTE, signal),
        probeManifest(COMPUTE_SILICON_COMMERCIAL_ROUTE, signal),
      ]),
    []
  );

  const applyPair = useCallback((pair: readonly [ManifestProbe, ManifestProbe]) => {
    setChip(pair[0]);
    setCommercial(pair[1]);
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
  const commercialLive = commercial.state === "LIVE";
  const chipBody = chipLive ? chip.body : null;
  const comBody = commercialLive ? commercial.body : null;

  // Lane 1 commercial contract.
  const firstVertical =
    str(comBody, ["commercial", "firstVertical"]) ?? str(chipBody, ["commercial", "firstVertical"]) ?? COMMERCIAL_FIRST_VERTICAL;
  const liveMetric =
    str(comBody, ["commercial", "coreUnitEconomicsMetric"]) ??
    str(chipBody, ["commercial", "coreValueMetric"]) ??
    CORE_COMMERCIAL_METRIC;
  const opportunityStatus = str(comBody, ["commercial", "readiness", "commercialOpportunityStatus"]);
  const lane1Status = str(comBody, ["commercial", "unitEconomics", "lane1", "measurementStatus"]);
  const lane1Gate = str(comBody, ["commercial", "unitEconomics", "lane1", "lane1CommercialGate"]);
  const lane1ClaimedSavings = bool(comBody, ["commercial", "unitEconomics", "lane1", "claimedAchievedSavings"]);
  const lane1ClaimedRevenue = bool(comBody, ["commercial", "unitEconomics", "lane1", "claimedRevenue"]);
  const lane1OutcomesPerUsd = num(comBody, ["commercial", "unitEconomics", "lane1", "verifiedUsefulOutcomesPerUsd"]);
  const gateNonOverride =
    bool(comBody, ["commercial", "readiness", "gateNonOverrideInvariant"]) ??
    bool(chipBody, ["commercial", "gateNonOverrideInvariant"]);
  const acquisitionLabel =
    str(comBody, ["commercial", "readiness", "acquisitionGate", "label"]) ?? "LOCKED (0 of 5)";

  // Lane 2 Virtual Silicon annex.
  const m233Verdict =
    str(comBody, ["commercial", "unitEconomics", "lane2", "m233", "heldOutGateVerdict"]) ??
    str(chipBody, ["modules", "m233", "heldOutGateVerdict"]);
  const m233Advantage =
    num(comBody, ["commercial", "unitEconomics", "lane2", "m233", "riskAdjustedRelativeAdvantageA"]) ??
    num(chipBody, ["modules", "m233", "riskAdjustedRelativeAdvantageA"]);
  const m237Verdict = str(comBody, ["commercial", "unitEconomics", "lane2", "m237", "verdict"]);
  const m237Advantage = num(comBody, ["commercial", "unitEconomics", "lane2", "m237", "riskAdjustedRelativeAdvantageA"]);
  const m237Families = num(comBody, ["commercial", "unitEconomics", "lane2", "m237", "familyCount"]);
  const annexEvidenceOnly =
    bool(comBody, ["commercial", "unitEconomics", "lane2", "evidenceOnly"]) ??
    bool(chipBody, ["commercial", "virtualSiliconAnnex", "evidenceOnly"]);
  const mixedIntoCpu =
    bool(comBody, ["commercial", "unitEconomics", "lane2", "mixedIntoCpuLiveMetrics"]) ??
    bool(chipBody, ["commercial", "virtualSiliconAnnex", "mixedIntoCpuLiveMetrics"]);
  const annexRole =
    str(comBody, ["commercial", "unitEconomics", "lane2", "role"]) ??
    str(chipBody, ["commercial", "virtualSiliconAnnex", "role"]);

  // M243 stack-audit summary (via M245) and digests.
  const auditVerdict = str(comBody, ["stackAudit", "verdict"]);
  const auditDigest = str(comBody, ["stackAudit", "auditDigestSha256"]);
  const auditPresets = num(comBody, ["stackAudit", "presetsAudited"]);
  const auditScanned = num(comBody, ["stackAudit", "finiteNumbersScanned"]);
  const auditNonFinite = num(comBody, ["stackAudit", "nonFiniteCount"]);
  const auditPassed = num(comBody, ["stackAudit", "passedChecks"]);
  const auditFailed = num(comBody, ["stackAudit", "failedChecks"]);
  const auditNonMixing = bool(comBody, ["stackAudit", "laneNonMixingVerified"]);
  const auditAnchors = bool(comBody, ["stackAudit", "anchorsPreserved"]);
  const commercialManifestSha = str(comBody, ["commercial", "commercialManifestSha256"]);
  const apiManifestSha = str(comBody, ["apiManifestSha256"]);
  const chipManifestSha = str(chipBody, ["manifestSha256"]);
  const liveArchiveDigest = str(comBody, ["anchors", "archiveRootDigest"]);
  const livePortableDigest = str(comBody, ["anchors", "portableModelRefDigest"]);

  const commercialPending = commercial.state === "PENDING" || commercial.state === "UNAVAILABLE";

  return (
    <section
      data-compute-silicon-cockpit-banner
      aria-labelledby="compute-silicon-cockpit-heading"
      className="mt-6 rounded-2xl border border-emerald-900/60 bg-[#0b0e13] p-5 text-[#f3f5f8]"
    >
      <header className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="font-mono text-[11px] uppercase tracking-[0.2em] text-emerald-400">
            First vertical · {firstVertical} · Commercial cockpit
          </p>
          <h2 id="compute-silicon-cockpit-heading" className="mt-1 text-lg font-semibold">
            Compute / Silicon: solving the compute cost problem
          </h2>
          <p className="mt-1 text-sm text-[#c3cad6]">
            Core metric: <span className="font-mono text-emerald-300">&quot;{liveMetric}&quot;</span>. Goal:{" "}
            <span className="italic">&quot;{CORE_ACCEPTANCE_CRITERION}&quot;</span>.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <StateBadge probe={chip} pendingText="Residual manifest unavailable" />
          <StateBadge probe={commercial} pendingText="Commercial manifest pending" />
          <button
            type="button"
            onClick={() => void refresh()}
            disabled={refreshing}
            className="rounded-full border border-white/[0.12] px-3 py-0.5 font-mono text-[11px] text-[#c3cad6] hover:border-emerald-400/60 disabled:opacity-60"
          >
            {refreshing ? "Refreshing…" : "Refresh (read-only GET)"}
          </button>
        </div>
      </header>

      <nav aria-label="7-stage customer pipeline" data-cockpit-pipeline className="mt-4">
        <p className="font-mono text-[11px] uppercase tracking-[0.18em] text-[#8b96a6]">7-stage customer pipeline</p>
        <ol className="mt-2 grid gap-2 sm:grid-cols-2 lg:grid-cols-4">
          {COCKPIT_PIPELINE_STAGES.map((stage) => (
            <li
              key={String(stage.order) + "-" + stage.label}
              data-cockpit-pipeline-stage={String(stage.order)}
              className="rounded-lg border border-white/[0.08] bg-[#11151c] px-3 py-2"
            >
              <p className="text-xs font-semibold">
                <span className="font-mono text-emerald-400">{stage.order}.</span> {stage.label}
              </p>
              <p className="mt-1 flex flex-wrap gap-x-2 gap-y-0.5 font-mono text-[11px]">
                {stage.routes.map((route) => (
                  <Link key={stage.label + route} href={route} className="text-[#2dd4bf] underline underline-offset-2">
                    {route}
                  </Link>
                ))}
              </p>
            </li>
          ))}
        </ol>
        <p className="mt-2 flex flex-wrap gap-x-3 gap-y-1 text-xs text-[#b6c0ce]">
          <span>Related research pages:</span>
          <Link href="/workbench/network" className="text-[#2dd4bf] underline underline-offset-2">Actor network</Link>
          <Link href="/loop" className="text-[#2dd4bf] underline underline-offset-2">Execution loop</Link>
        </p>
      </nav>

      <div data-cockpit-verticals className="mt-4 flex flex-wrap gap-2">
        {COCKPIT_VERTICAL_PILLS.map((pill, index) => (
          <span
            key={pill.vertical}
            data-cockpit-vertical={pill.vertical}
            className={
              "rounded-full border px-3 py-1 text-[11px] " +
              (index === 0
                ? "border-emerald-400/50 bg-emerald-500/10 text-emerald-200"
                : "border-white/[0.1] bg-[#11151c] text-[#c3cad6]")
            }
          >
            <span className="font-semibold">{pill.label}</span> · {pill.role}
          </span>
        ))}
      </div>

      <div className="mt-4 grid gap-3 md:grid-cols-2">
        <div data-cockpit-lane="lane-1-cpu-live">
          <CardShell
            marker="lane-1"
            eyebrow="Lane 1 · CPU_LIVE commercial execution"
            title="Sole live customer execution substrate"
            badge={
              <span className="rounded-full border border-emerald-400/40 bg-emerald-500/10 px-2 py-0.5 font-mono text-[11px] text-emerald-200">
                CPU_LIVE
              </span>
            }
          >
            <dl>
              <Row label="Vertical" value={firstVertical} />
              <Row label="Metric" value={liveMetric} />
              <Row
                label="Commercial opportunity"
                value={commercialLive ? fmtText(opportunityStatus) : "Awaiting commercial manifest"}
              />
              <Row
                label="Measurement status"
                value={commercialLive ? fmtText(lane1Status) : "UNMEASURED_UNTIL_CUSTOMER_RUN"}
              />
              <Row label="Lane 1 commercial gate" value={commercialLive ? fmtText(lane1Gate) : "UNMEASURED"} />
              <Row
                label="Verified useful outcomes per USD"
                value={commercialLive ? (lane1OutcomesPerUsd === null ? "unmeasured" : fmt(lane1OutcomesPerUsd)) : "unmeasured"}
              />
              <Row label="claimedAchievedSavings" value={commercialLive ? fmtBool(lane1ClaimedSavings) : "false"} />
              <Row label="claimedRevenue" value={commercialLive ? fmtBool(lane1ClaimedRevenue) : "false"} />
              <Row label="gateNonOverrideInvariant" value={fmtBool(gateNonOverride ?? true)} />
              <Row label="Acquisition gate" value={acquisitionLabel} />
            </dl>
          </CardShell>
        </div>
        <div data-cockpit-lane="lane-2-simulation-annex">
          <CardShell
            marker="lane-2"
            eyebrow="Lane 2 · Virtual Silicon added-evidence annex"
            title="SIMULATION_ONLY · CELL → CLUSTER → GLOBAL"
            badge={
              <span className="rounded-full border border-amber-500/40 bg-amber-500/10 px-2 py-0.5 font-mono text-[11px] text-amber-200">
                SIMULATION_ONLY · EVIDENCE_ONLY
              </span>
            }
          >
            <div className="mb-2 flex flex-wrap gap-2">
              <VerdictBadge prefix="M233 held-out gate" verdict={m233Verdict} />
              <VerdictBadge prefix="M237 independent held-out" verdict={m237Verdict} />
            </div>
            <dl>
              <Row label="M233 risk-adjusted relative advantage A (simulation)" value={fmt(m233Advantage)} />
              <Row
                label="M237 risk-adjusted relative advantage A (simulation)"
                value={commercialLive ? fmt(m237Advantage) : "Awaiting commercial manifest"}
              />
              <Row label="M237 independent families" value={commercialLive ? fmt(m237Families) : "—"} />
              <Row label="evidenceOnly" value={fmtBool(annexEvidenceOnly)} />
              <Row label="mixedIntoCpuLiveMetrics" value={fmtBool(mixedIntoCpu)} />
              <Row label="Annex role" value={fmtText(annexRole)} />
              <Row
                label="Memory archive root (33a3efb3…)"
                value={commercialLive ? anchorAgreement(liveArchiveDigest, CANONICAL_ARCHIVE_ROOT_DIGEST) : shortDigest(CANONICAL_ARCHIVE_ROOT_DIGEST) + " · canonical pin"}
              />
              <Row
                label="Portable model ref (8cd9f51c…)"
                value={commercialLive ? anchorAgreement(livePortableDigest, CANONICAL_PORTABLE_MODEL_REF_DIGEST) : shortDigest(CANONICAL_PORTABLE_MODEL_REF_DIGEST) + " · canonical pin"}
              />
              <Row label="M238 manifestSha256" value={shortDigest(chipManifestSha)} />
            </dl>
            <p className="mt-2 text-[11px] text-[#8b96a6]">
              Simulation-only calibration evidence, not measured hardware advantage. {GATE_NON_OVERRIDE_STATEMENT}
            </p>
          </CardShell>
        </div>
      </div>

      <div data-cockpit-stack-health className="mt-4 rounded-xl border border-white/[0.08] bg-[#11151c] p-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <p className="font-mono text-[11px] uppercase tracking-[0.18em] text-[#8b96a6]">
            Residual stack health strip · M243 cross-module audit
          </p>
          <VerdictBadge prefix="M243 audit" verdict={auditVerdict} />
        </div>
        {commercialPending && (
          <p data-cockpit-commercial-pending role="status" className="mt-2 text-xs text-amber-200">
            {COMMERCIAL_PENDING_NOTE}
          </p>
        )}
        <dl className="mt-2 grid gap-x-6 sm:grid-cols-2">
          <Row label="Presets audited" value={fmt(auditPresets)} />
          <Row label="Finite numbers scanned" value={fmt(auditScanned)} />
          <Row label="Non-finite values" value={fmt(auditNonFinite)} />
          <Row label="Checks passed / failed" value={auditPassed === null ? "—" : fmt(auditPassed) + " / " + fmt(auditFailed)} />
          <Row label="laneNonMixingVerified" value={fmtBool(auditNonMixing)} />
          <Row label="anchorsPreserved" value={fmtBool(auditAnchors)} />
          <Row label="M243 auditDigestSha256" value={shortDigest(auditDigest)} />
          <Row label="M244 commercialManifestSha256" value={shortDigest(commercialManifestSha)} />
          <Row label="M245 apiManifestSha256" value={shortDigest(apiManifestSha)} />
          <Row label="Last checked" value={lastCheckedAt === null ? "—" : lastCheckedAt} />
        </dl>
      </div>

      <p data-cockpit-honesty-footer className="mt-4 border-t border-white/[0.06] pt-3 text-[11px] leading-relaxed text-[#8b96a6]">
        {COCKPIT_HONESTY_FOOTER}
      </p>
    </section>
  );
}

export default ComputeSiliconCockpitBanner;
