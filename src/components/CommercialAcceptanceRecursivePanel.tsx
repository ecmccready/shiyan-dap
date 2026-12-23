"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";

/**
 * M230 - /workbench/acceptance Commercial Proof & End-to-End
 * Sum-of-the-Whole Acceptance Surface (Pass 2, PR 9 of 10).
 *
 * Strictly display-only: issues read-only GET requests against public
 * orchestrator manifest routes (M217, M215, M225, M226). Never issues
 * POST/PUT/PATCH/DELETE, never mutates server state, never fabricates a live
 * status, digest, performance or revenue figure. Upstream routes that are not
 * yet merged degrade to a deterministic read-only contract summary marked
 * "Awaiting route activation".
 */

export type AcceptanceManifestKey = "M217" | "M215" | "M225" | "M226";

export interface AcceptanceManifestEndpoint {
  readonly milestone: AcceptanceManifestKey;
  readonly title: string;
  readonly route: string;
  readonly expectedContract: string;
  readonly upstreamOnMain: boolean;
}

export const ACCEPTANCE_MANIFEST_ENDPOINTS: readonly AcceptanceManifestEndpoint[] = Object.freeze([
  {
    milestone: "M217",
    title: "Commercial Trajectory Readiness Gate",
    route: "/api/v1/orchestrator/trajectory-readiness",
    expectedContract: "aethel.trajectory-readiness-gate/1",
    upstreamOnMain: true,
  },
  {
    milestone: "M215",
    title: "Workbench Commercial Utilization (Workspace A <-> Workbench B)",
    route: "/api/v1/orchestrator/workbench-utilization",
    expectedContract: "aethel.workbench-commercial-utilization/1",
    upstreamOnMain: true,
  },
  {
    milestone: "M225",
    title: "Emergent Recursive self() Sum-of-the-Whole Composer",
    route: "/api/v1/orchestrator/emergent-recursive-self",
    expectedContract: "aethel.emergent-recursive-self/1",
    upstreamOnMain: true,
  },
  {
    milestone: "M226",
    title: "Workbench Network-Effect & Endogenous ANT Infusion Engine",
    route: "/api/v1/orchestrator/workbench-network-effect",
    expectedContract: "aethel.workbench-network-effect/1",
    upstreamOnMain: false,
  },
]);

/** Canonical portable model reference digest (M218 model profile seal, grok_bot default). */
export const CANONICAL_PORTABLE_MODEL_REF_DIGEST =
  "8cd9f51c6a3da9da872acf4e84cab0e0f6c8e024eefed02e34fe62367c451a69" as const;

/** Canonical read-only M213 deterministic archive root digest for shiyan-dap/founder-z. */
export const CANONICAL_ARCHIVE_ROOT_DIGEST =
  "33a3efb3e623931181386ff262fc2015826e5102952ca5a8544687c7508f1671" as const;

export const HF_ARCHIVE_DATASET = "shiyan-dap/founder-z" as const;

export const FRONT_PAGE_COMMERCIAL_VERTICAL = "COMPUTE_SILICON" as const;

export const CPU_LIVE_PAIRED_BENCHMARK_METRIC =
  "Verified useful outcomes / Total compute cost" as const;

export const CORE_ACCEPTANCE_CRITERION =
  "demonstrate repeatable, independently verified net compute improvement" as const;

export const ACCEPTANCE_GATE_NON_OVERRIDE_INVARIANT =
  "The emergent recursive self() and Endogenous ANT inform acceptance evidence; they never override M172 bit-exact parity or fail-closed acceptance gates" as const;

export const ANT_SCOPE_TAG = "COORDINATION_ARCHITECTURE_NOT_UNVERIFIED_SUPERINTELLIGENCE_CLAIM" as const;

export const VIRTUAL_SILICON_ANNEX_POLICY =
  "Virtual Silicon results appear only as added evidence in proof and acceptance (evidenceOnly: true, mixedIntoCpuLiveMetrics: false). They are never mixed into CPU_LIVE commercial acceptance." as const;

export const ACCEPTANCE_HONESTY_FOOTER =
  'CPU_LIVE sole live customer execution substrate · GPU/TPU NOT_AVAILABLE · Virtual Silicon SIMULATION_ONLY · 4D-SCP STUB_ONLY · Physical chip NOT_ESTABLISHED · Acquisition gate LOCKED (0 of 5) · Physical board "needs real board".';

export interface PipelineStageView {
  readonly stageId: string;
  readonly label: string;
  readonly summary: string;
}

export const COMMERCIAL_PIPELINE_STAGES: readonly PipelineStageView[] = Object.freeze([
  { stageId: "COMMERCIAL_ENTRY", label: "Commercial Entry", summary: "Compute / Silicon front door." },
  { stageId: "WORKSPACE_A_ORCHESTRATION", label: "Workspace A", summary: "Control A names y under policy." },
  { stageId: "WORKBENCH_B_EXECUTION", label: "Workbench B", summary: "Plant B executes and measures." },
  { stageId: "PROOF_VERIFICATION", label: "Proof", summary: "Paired CPU_LIVE proof with M172 bit-exact parity." },
  { stageId: "COMMERCIAL_ACCEPTANCE", label: "Acceptance", summary: "This surface: commercial acceptance review." },
  { stageId: "PAID_CONVERSION", label: "Paid Conversion", summary: "Human-approved conversion; no billing mutation here." },
  { stageId: "WORKSPACE_A_RETURN", label: "Workspace A", summary: "Verified experience returns to Workspace A." },
]);

export interface AcceptancePillarView {
  readonly pillarId: string;
  readonly title: string;
  readonly points: readonly string[];
}

export const ACCEPTANCE_PILLARS: readonly AcceptancePillarView[] = Object.freeze([
  {
    pillarId: "CPU_LIVE_PAIRED_BENCHMARKS",
    title: "CPU_LIVE Paired Benchmarks",
    points: [
      "Paired baseline vs candidate runs on the sole live customer execution substrate.",
      "100% M172 bit-exact parity required; any mismatch fails acceptance closed.",
      "6-component full cost accounting (every measured cost component counted, none omitted).",
    ],
  },
  {
    pillarId: "EMERGENT_RECURSIVE_SELF",
    title: "Emergent Recursive self() Sum-of-the-Whole (M225)",
    points: [
      "Memory + Model + Marketplace + Workbench + Endogenous ANT composed into one signed certificate.",
      "Anchored to the shiyan-dap/founder-z archive root and the portable Grok/Hy4 model reference.",
    ],
  },
  {
    pillarId: "ENDOGENOUS_ANT_NETWORK_EFFECT",
    title: "Endogenous ANT Workbench Network-Effect Invariant (M226)",
    points: [
      "gateNonOverrideInvariant: true",
      "COORDINATION_ARCHITECTURE_NOT_UNVERIFIED_SUPERINTELLIGENCE_CLAIM",
    ],
  },
]);

export const VIRTUAL_SILICON_ANNEX_FIELDS: readonly string[] = Object.freeze([
  "SIMULATION_ONLY",
  "evidenceOnly: true",
  "CELL → CLUSTER → GLOBAL",
  "mixedIntoCpuLiveMetrics: false",
  "NOT_A_PHYSICAL_CHIP_BENCHMARK",
  '"needs real board"',
]);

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
  { href: "/loop", label: "/loop" },
  { href: "/marketplace", label: "/marketplace" },
]);

type ManifestState = "LOADING" | "LIVE" | "AWAITING_ROUTE" | "UNAVAILABLE";

interface ManifestProbe {
  readonly state: ManifestState;
  readonly httpStatus: number | null;
  readonly contract: string | null;
  readonly verticalId: string | null;
  readonly portableModelRefDigest: string | null;
  readonly archiveRootDigest: string | null;
  readonly gateNonOverride: boolean | null;
  readonly mixedIntoCpuLiveMetrics: boolean | null;
}

type ProbeMap = Readonly<Record<string, ManifestProbe>>;

const EMPTY_FIELDS = {
  verticalId: null,
  portableModelRefDigest: null,
  archiveRootDigest: null,
  gateNonOverride: null,
  mixedIntoCpuLiveMetrics: null,
} as const;

const INITIAL_PROBES: ProbeMap = Object.freeze(
  Object.fromEntries(
    ACCEPTANCE_MANIFEST_ENDPOINTS.map((endpoint) => [
      endpoint.milestone,
      { state: "LOADING", httpStatus: null, contract: null, ...EMPTY_FIELDS } satisfies ManifestProbe,
    ])
  )
);

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function isSha256(value: unknown): value is string {
  return typeof value === "string" && /^[0-9a-f]{64}$/.test(value);
}

/** Depth-limited search for a named field anywhere in a read-only manifest body. */
function findField(body: unknown, key: string, depth = 0): unknown {
  if (depth > 8) return undefined;
  if (Array.isArray(body)) {
    for (const item of body) {
      const found = findField(item, key, depth + 1);
      if (found !== undefined) return found;
    }
    return undefined;
  }
  if (!isRecord(body)) return undefined;
  if (key in body && body[key] !== undefined && body[key] !== null && typeof body[key] !== "object") {
    return body[key];
  }
  for (const value of Object.values(body)) {
    if (isRecord(value) || Array.isArray(value)) {
      const found = findField(value, key, depth + 1);
      if (found !== undefined) return found;
    }
  }
  return undefined;
}

function findStringField(body: unknown, key: string): string | null {
  const value = findField(body, key);
  return typeof value === "string" ? value : null;
}

function findDigestField(body: unknown, keys: readonly string[]): string | null {
  for (const key of keys) {
    const value = findStringField(body, key);
    if (isSha256(value)) return value;
  }
  return null;
}

function findBooleanField(body: unknown, key: string): boolean | null {
  const value = findField(body, key);
  return typeof value === "boolean" ? value : null;
}

async function probeEndpoint(endpoint: AcceptanceManifestEndpoint, signal?: AbortSignal): Promise<ManifestProbe> {
  try {
    const response = await fetch(endpoint.route, { method: "GET", cache: "no-store", signal });
    if (response.status === 404) {
      return { state: "AWAITING_ROUTE", httpStatus: 404, contract: null, ...EMPTY_FIELDS };
    }
    if (!response.ok) {
      return { state: "UNAVAILABLE", httpStatus: response.status, contract: null, ...EMPTY_FIELDS };
    }
    const body: unknown = await response.json().catch(() => null);
    const contract = findStringField(body, "contract") ?? response.headers.get("X-Aethel-Contract");
    return {
      state: "LIVE",
      httpStatus: response.status,
      contract,
      verticalId: findStringField(body, "verticalId"),
      portableModelRefDigest: findDigestField(body, [
        "portableModelRefDigest",
        "canonicalPortableModelRefDigest",
      ]),
      archiveRootDigest: findDigestField(body, [
        "archiveRootDigest",
        "snapshotArchiveRootDigest",
        "canonicalArchiveRootDigest",
      ]),
      gateNonOverride: findBooleanField(body, "gateNonOverrideInvariant"),
      mixedIntoCpuLiveMetrics: findBooleanField(body, "mixedIntoCpuLiveMetrics"),
    };
  } catch {
    if (signal?.aborted) return { state: "LOADING", httpStatus: null, contract: null, ...EMPTY_FIELDS };
    return { state: "UNAVAILABLE", httpStatus: null, contract: null, ...EMPTY_FIELDS };
  }
}

function badgeText(probe: ManifestProbe | undefined): string {
  if (!probe) return "CHECKING";
  switch (probe.state) {
    case "LIVE":
      return "LIVE (HTTP " + String(probe.httpStatus ?? 200) + ")";
    case "AWAITING_ROUTE":
      return "Awaiting route activation (HTTP 404)";
    case "UNAVAILABLE":
      return probe.httpStatus === null ? "UNAVAILABLE" : "UNAVAILABLE (HTTP " + String(probe.httpStatus) + ")";
    default:
      return "CHECKING";
  }
}

function badgeClass(state: ManifestState | undefined): string {
  switch (state) {
    case "LIVE":
      return "border-emerald-500/40 bg-emerald-500/10 text-emerald-300";
    case "AWAITING_ROUTE":
      return "border-amber-500/40 bg-amber-500/10 text-amber-200";
    case "UNAVAILABLE":
      return "border-rose-500/40 bg-rose-500/10 text-rose-200";
    default:
      return "border-zinc-700 bg-zinc-900/60 text-zinc-300";
  }
}

function shortDigest(digest: string): string {
  return digest.slice(0, 8) + "…" + digest.slice(-6);
}

function ProbeBadge({ probe }: { readonly probe: ManifestProbe | undefined }) {
  return (
    <span className={"rounded-full border px-2 py-0.5 font-mono text-[11px] " + badgeClass(probe?.state)}>
      {badgeText(probe)}
    </span>
  );
}

function fallbackSummary(endpoint: AcceptanceManifestEndpoint): string {
  switch (endpoint.milestone) {
    case "M217":
      return "Read-only contract summary: commercial trajectory readiness for the Compute/Silicon first vertical with the core value metric and honesty boundaries.";
    case "M215":
      return "Read-only contract summary: Workbench commercial utilization across the 7-stage customer pipeline with a fail-closed acceptance gate.";
    case "M225":
      return "Read-only contract summary: composes Memory + Model + Marketplace + Workbench + Endogenous ANT into a signed EmergentRecursiveSelfCertificate; POST is fail-closed bearer-authenticated.";
    default:
      return "Read-only contract summary: infuses the emergent recursive self() into the 5-actor Endogenous ANT Workbench network-effect graph on CPU_LIVE; POST is fail-closed bearer-authenticated.";
  }
}

export function CommercialAcceptanceRecursivePanel() {
  const [probes, setProbes] = useState<ProbeMap>(INITIAL_PROBES);
  const [lastCheckedAt, setLastCheckedAt] = useState<string | null>(null);
  const [refreshing, setRefreshing] = useState(false);

  const runProbes = useCallback(async (signal?: AbortSignal): Promise<ProbeMap | null> => {
    const entries = await Promise.all(
      ACCEPTANCE_MANIFEST_ENDPOINTS.map(
        async (endpoint) => [endpoint.milestone, await probeEndpoint(endpoint, signal)] as const
      )
    );
    if (signal?.aborted) return null;
    return Object.fromEntries(entries);
  }, []);

  const refresh = useCallback(async () => {
    setRefreshing(true);
    const next = await runProbes();
    if (next) {
      setProbes(next);
      setLastCheckedAt(new Date().toISOString());
    }
    setRefreshing(false);
  }, [runProbes]);

  useEffect(() => {
    const controller = new AbortController();
    void runProbes(controller.signal).then((next) => {
      if (next && !controller.signal.aborted) {
        setProbes(next);
        setLastCheckedAt(new Date().toISOString());
      }
    });
    return () => controller.abort();
  }, [runProbes]);

  const liveCount = ACCEPTANCE_MANIFEST_ENDPOINTS.filter(
    (endpoint) => probes[endpoint.milestone]?.state === "LIVE"
  ).length;

  const allProbes = ACCEPTANCE_MANIFEST_ENDPOINTS.map((e) => probes[e.milestone]);
  const livePortableDigest =
    allProbes.map((p) => (p?.state === "LIVE" ? p.portableModelRefDigest : null)).find((d) => d !== null) ?? null;
  const liveArchiveDigest =
    allProbes.map((p) => (p?.state === "LIVE" ? p.archiveRootDigest : null)).find((d) => d !== null) ?? null;
  const liveGateNonOverride =
    allProbes.map((p) => (p?.state === "LIVE" ? p.gateNonOverride : null)).find((v) => v !== null) ?? null;

  return (
    <section
      data-commercial-acceptance-recursive-panel
      className="space-y-6 rounded-3xl border border-zinc-800 bg-zinc-900/40 p-6 text-left text-[#f3f5f8]"
    >
      {/* Header */}
      <div className="flex flex-wrap items-start justify-between gap-4 border-b border-zinc-800 pb-4">
        <div className="max-w-3xl space-y-2">
          <p className="text-xs uppercase tracking-widest text-emerald-400">
            M230 · /workbench/acceptance Surface · Commercial Proof · Sum-of-the-Whole Acceptance · Read-Only
          </p>
          <h2 className="text-xl font-semibold">
            Commercial Acceptance · Compute / Silicon Proof &amp; Emergent Recursive self()
          </h2>
          <p className="text-sm leading-relaxed text-zinc-400">
            Display-only view of the public orchestrator manifests behind commercial acceptance. This panel issues
            GET requests only, performs zero server writes, and never fabricates a live status, digest, performance
            or revenue figure.
          </p>
        </div>
        <div className="flex flex-col items-start gap-2 sm:items-end">
          <button
            type="button"
            onClick={() => void refresh()}
            disabled={refreshing}
            className="h-9 rounded-full border border-zinc-700 px-4 text-xs disabled:opacity-60"
          >
            {refreshing ? "Refreshing…" : "Refresh manifests"}
          </button>
          <span data-commercial-acceptance-live-count className="font-mono text-[11px] text-zinc-400">
            {String(liveCount)} / {String(ACCEPTANCE_MANIFEST_ENDPOINTS.length)} manifests LIVE
            {lastCheckedAt ? " · checked " + lastCheckedAt : ""}
          </span>
        </div>
      </div>

      {/* Manifest status strip */}
      <ul data-commercial-acceptance-manifests className="grid gap-2 sm:grid-cols-2">
        {ACCEPTANCE_MANIFEST_ENDPOINTS.map((endpoint) => {
          const probe = probes[endpoint.milestone];
          const awaiting = probe?.state === "AWAITING_ROUTE" || probe?.state === "UNAVAILABLE";
          return (
            <li key={endpoint.milestone} className="rounded-xl border border-zinc-800 bg-black/30 px-3 py-2">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="min-w-0">
                  <p className="text-xs font-semibold text-zinc-200">
                    {endpoint.milestone} · {endpoint.title}
                  </p>
                  <p className="truncate font-mono text-[11px] text-zinc-500">GET {endpoint.route}</p>
                  <p className="truncate font-mono text-[11px] text-zinc-500">
                    contract: {probe?.state === "LIVE" && probe.contract ? probe.contract : endpoint.expectedContract}
                    {probe?.state === "LIVE" && probe.verticalId ? " · " + probe.verticalId : ""}
                  </p>
                </div>
                <ProbeBadge probe={probe} />
              </div>
              {awaiting ? (
                <p className="mt-1.5 text-[11px] leading-relaxed text-zinc-500">{fallbackSummary(endpoint)}</p>
              ) : null}
            </li>
          );
        })}
      </ul>

      {/* Core acceptance criterion & pipeline */}
      <div data-commercial-acceptance-criterion className="rounded-xl border border-emerald-500/30 bg-black/30 p-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <p className="text-xs uppercase tracking-widest text-emerald-400">Core Commercial Acceptance Criterion</p>
          <span className="rounded-full border border-emerald-500/40 bg-emerald-500/10 px-2 py-0.5 font-mono text-[11px] text-emerald-300">
            {FRONT_PAGE_COMMERCIAL_VERTICAL} · FRONT-PAGE OWNER
          </span>
        </div>
        <p className="mt-2 text-base font-semibold">&ldquo;{CORE_ACCEPTANCE_CRITERION}&rdquo;</p>
        <p className="mt-3 rounded-lg border border-zinc-800 bg-zinc-900/60 p-2 font-mono text-xs text-zinc-200">
          {CPU_LIVE_PAIRED_BENCHMARK_METRIC}
        </p>
        <ol data-commercial-acceptance-pipeline className="mt-4 flex flex-wrap items-stretch gap-2">
          {COMMERCIAL_PIPELINE_STAGES.map((stage, index) => (
            <li
              key={stage.stageId + String(index)}
              className={
                "flex min-w-[8.5rem] flex-1 flex-col rounded-lg border px-3 py-2 " +
                (stage.stageId === "COMMERCIAL_ACCEPTANCE"
                  ? "border-emerald-500/50 bg-emerald-500/10"
                  : "border-zinc-800 bg-zinc-900/60")
              }
            >
              <span className="font-mono text-[10px] text-zinc-500">
                {String(index + 1)} · {stage.stageId}
              </span>
              <span className="text-xs font-semibold text-zinc-200">{stage.label}</span>
              <span className="text-[11px] leading-relaxed text-zinc-400">{stage.summary}</span>
            </li>
          ))}
        </ol>
        <p className="mt-2 text-[11px] leading-relaxed text-zinc-500">
          Commercial Entry → Workspace A → Workbench B → Proof → Acceptance → Paid Conversion → Workspace A.
          No metric value is shown here unless a live manifest reports it; this panel never fabricates a result.
        </p>
      </div>

      {/* Acceptance pillars */}
      <div className="grid gap-4 lg:grid-cols-3">
        {ACCEPTANCE_PILLARS.map((pillar, index) => (
          <div
            key={pillar.pillarId}
            data-commercial-acceptance-pillar={pillar.pillarId}
            className="rounded-xl border border-zinc-800 bg-black/30 p-4"
          >
            <p className="text-xs uppercase tracking-widest text-emerald-400">
              {String(index + 1)} · Acceptance Pillar
            </p>
            <h3 className="mt-2 text-base font-semibold">{pillar.title}</h3>
            {pillar.pillarId === "ENDOGENOUS_ANT_NETWORK_EFFECT" ? (
              <p className="mt-1 font-mono text-[11px] text-zinc-500">gate-non-override invariant</p>
            ) : null}
            <ul className="mt-2 space-y-1.5 text-xs leading-relaxed text-zinc-400">
              {pillar.points.map((point) => (
                <li key={point}>· {point}</li>
              ))}
            </ul>
            {pillar.pillarId === "EMERGENT_RECURSIVE_SELF" ? (
              <dl className="mt-3 space-y-1.5 text-xs">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <dt className="text-zinc-400">{HF_ARCHIVE_DATASET} archive root</dt>
                  <dd className="font-mono text-zinc-300" title={CANONICAL_ARCHIVE_ROOT_DIGEST}>
                    {shortDigest(CANONICAL_ARCHIVE_ROOT_DIGEST)}
                  </dd>
                </div>
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <dt className="text-zinc-400">Portable Grok/Hy4 model reference</dt>
                  <dd className="font-mono text-zinc-300" title={CANONICAL_PORTABLE_MODEL_REF_DIGEST}>
                    {shortDigest(CANONICAL_PORTABLE_MODEL_REF_DIGEST)}
                  </dd>
                </div>
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <dt className="text-zinc-400">Live archive root (manifest)</dt>
                  <dd className="font-mono text-zinc-300">
                    {liveArchiveDigest ? shortDigest(liveArchiveDigest) : "not reported"}
                  </dd>
                </div>
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <dt className="text-zinc-400">Live portable model reference (manifest)</dt>
                  <dd className="font-mono text-zinc-300">
                    {livePortableDigest ? shortDigest(livePortableDigest) : "not reported"}
                  </dd>
                </div>
              </dl>
            ) : null}
            {pillar.pillarId === "ENDOGENOUS_ANT_NETWORK_EFFECT" ? (
              <div className="mt-3 space-y-2">
                <p className="rounded-lg border border-zinc-800 bg-zinc-900/60 p-2 text-xs leading-relaxed text-zinc-200">
                  {ACCEPTANCE_GATE_NON_OVERRIDE_INVARIANT}
                </p>
                <dl className="space-y-1.5 text-xs">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <dt className="text-zinc-400">M226 workbench-network-effect</dt>
                    <dd><ProbeBadge probe={probes.M226} /></dd>
                  </div>
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <dt className="text-zinc-400">gateNonOverrideInvariant (live)</dt>
                    <dd className="font-mono text-zinc-300">
                      {liveGateNonOverride === null ? "contract: true" : "live: " + String(liveGateNonOverride)}
                    </dd>
                  </div>
                </dl>
              </div>
            ) : null}
          </div>
        ))}
      </div>

      {/* Virtual Silicon added-evidence annex */}
      <div
        data-commercial-acceptance-virtual-silicon-annex
        className="rounded-xl border border-dashed border-sky-500/40 bg-black/30 p-4"
      >
        <div className="flex flex-wrap items-center justify-between gap-2">
          <p className="text-xs uppercase tracking-widest text-sky-300">
            4 · Virtual Silicon Added-Evidence Annex
          </p>
          <span className="rounded-full border border-sky-500/40 bg-sky-500/10 px-2 py-0.5 font-mono text-[11px] text-sky-200">
            SIMULATION_ONLY · ADDED EVIDENCE ONLY
          </span>
        </div>
        <ul className="mt-3 flex flex-wrap gap-2">
          {VIRTUAL_SILICON_ANNEX_FIELDS.map((field) => (
            <li key={field} className="rounded-full border border-zinc-700 px-2.5 py-0.5 font-mono text-[11px] text-zinc-300">
              {field}
            </li>
          ))}
        </ul>
        <p className="mt-3 text-xs leading-relaxed text-zinc-400">{VIRTUAL_SILICON_ANNEX_POLICY}</p>
      </div>

      {/* End-to-end navigation */}
      <nav
        data-commercial-acceptance-nav
        aria-label="Workbench end-to-end navigation"
        className="flex flex-wrap items-center gap-3 border-t border-zinc-800 pt-4 text-sm"
      >
        {ACCEPTANCE_NAV_LINKS.map((link) => (
          <Link
            key={link.href}
            href={link.href}
            className={
              link.href === "/"
                ? "inline-flex h-10 items-center rounded-full bg-emerald-600 px-5 font-medium text-white"
                : "text-zinc-300 underline"
            }
          >
            {link.label}
          </Link>
        ))}
      </nav>

      {/* Honesty footer */}
      <div
        data-commercial-acceptance-honesty-footer
        className="rounded-xl border border-zinc-800 bg-black/40 px-4 py-3 font-mono text-xs leading-relaxed text-zinc-300"
      >
        {ACCEPTANCE_HONESTY_FOOTER}
      </div>
    </section>
  );
}

export default CommercialAcceptanceRecursivePanel;
