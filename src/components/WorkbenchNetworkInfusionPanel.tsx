"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";

/**
 * M227 - /workbench/network Emergent Recursive self() & Endogenous ANT
 * Network-Effect UI Surface (Pass 2, PR 6 of 10).
 *
 * Strictly display-only: issues read-only GET requests against public
 * orchestrator manifest routes (M226, M225, M218, M222). Never issues
 * POST/PUT/PATCH/DELETE, never mutates server state, never fabricates a live
 * status, digest or performance figure. Upstream routes that are not yet
 * merged degrade to a deterministic read-only contract summary marked
 * "Awaiting route activation".
 */

export type NetworkManifestKey = "M226" | "M225" | "M218" | "M222";

export interface NetworkManifestEndpoint {
  readonly milestone: NetworkManifestKey;
  readonly title: string;
  readonly route: string;
  readonly expectedContract: string;
  readonly upstreamOnMain: boolean;
}

export const NETWORK_MANIFEST_ENDPOINTS: readonly NetworkManifestEndpoint[] = Object.freeze([
  {
    milestone: "M226",
    title: "Workbench Network-Effect & Endogenous ANT Infusion Engine",
    route: "/api/v1/orchestrator/workbench-network-effect",
    expectedContract: "aethel.workbench-network-effect/1",
    upstreamOnMain: false,
  },
  {
    milestone: "M225",
    title: "Emergent Recursive self() Sum-of-the-Whole Composer",
    route: "/api/v1/orchestrator/emergent-recursive-self",
    expectedContract: "aethel.emergent-recursive-self/1",
    upstreamOnMain: false,
  },
  {
    milestone: "M218",
    title: "Portable Grok/Hy4 Topological Recursive self() & Endogenous ANT",
    route: "/api/v1/orchestrator/portable-grok-hy4-ant",
    expectedContract: "aethel.portable-grok-hy4-ant/1",
    upstreamOnMain: true,
  },
  {
    milestone: "M222",
    title: "Cross-Surface Topological Lineage Integrity",
    route: "/api/v1/orchestrator/topological-lineage-integrity",
    expectedContract: "aethel.topological-lineage-integrity/1",
    upstreamOnMain: true,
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

export const ANT_GATE_NON_OVERRIDE_INVARIANT =
  "ANT and Workbench network-effect signals inform A; they never override M172 bit-exact parity or fail-closed acceptance gates" as const;

export const ANT_SCOPE_TAG = "COORDINATION_ARCHITECTURE_NOT_UNVERIFIED_SUPERINTELLIGENCE_CLAIM" as const;

export const NETWORK_HONESTY_FOOTER =
  'CPU_LIVE sole live customer execution substrate · GPU/TPU NOT_AVAILABLE · Virtual Silicon SIMULATION_ONLY · 4D-SCP STUB_ONLY · Physical chip NOT_ESTABLISHED · Acquisition gate LOCKED (0 of 5) · Physical board "needs real board".';

export interface AntActorView {
  readonly actorId: "CONTROL_A" | "ACTOR_NETWORK_N" | "WORKBENCH_B" | "MEMORY_ARCHIVE_M" | "MARKETPLACE_REGISTRY_K";
  readonly label: string;
  readonly role: string;
}

export const ANT_ACTOR_VIEWS: readonly AntActorView[] = Object.freeze([
  { actorId: "CONTROL_A", label: "Control A", role: "Orchestrator namer of y using the portable Grok/Hy4 model reference" },
  { actorId: "ACTOR_NETWORK_N", label: "Actor Network N", role: "Endogenous graph of actors, edges and missing-edge proposals (context, not a controller)" },
  { actorId: "WORKBENCH_B", label: "Workbench B", role: "Paired CPU_LIVE execution and M172 bit-exact oracle" },
  { actorId: "MEMORY_ARCHIVE_M", label: "Memory Archive M", role: "M202 SQL + verified experience pool + shiyan-dap/founder-z" },
  { actorId: "MARKETPLACE_REGISTRY_K", label: "Marketplace Registry K", role: "M212 Design Network provenance and peer-visible Evidence Packs" },
]);

export interface EmergentPillarView {
  readonly pillarId: "MEMORY" | "MODEL" | "MARKETPLACE" | "WORKBENCH" | "ENDOGENOUS_ANT";
  readonly label: string;
  readonly anchor: string;
  readonly infusedActor: AntActorView["actorId"];
}

export const EMERGENT_PILLAR_VIEWS: readonly EmergentPillarView[] = Object.freeze([
  { pillarId: "MEMORY", label: "Memory", anchor: "M202 durable ledger + M211 verified experience + M213 shiyan-dap/founder-z", infusedActor: "MEMORY_ARCHIVE_M" },
  { pillarId: "MODEL", label: "Model", anchor: "M218 portable Grok/Hy4 default reference (grok_bot, grok_fast, hy4_deep)", infusedActor: "CONTROL_A" },
  { pillarId: "MARKETPLACE", label: "Marketplace", anchor: "M212 Design Network + M219/M224 signed Evidence Pack bridge", infusedActor: "MARKETPLACE_REGISTRY_K" },
  { pillarId: "WORKBENCH", label: "Workbench", anchor: "M214 CPU_LIVE recursive self() + M215 commercial utilization", infusedActor: "WORKBENCH_B" },
  { pillarId: "ENDOGENOUS_ANT", label: "Endogenous ANT", anchor: "M218 5-actor endogenous Actor Network Theory graph", infusedActor: "ACTOR_NETWORK_N" },
]);

export interface NetworkNavLink {
  readonly href: string;
  readonly label: string;
}

export const NETWORK_NAV_LINKS: readonly NetworkNavLink[] = Object.freeze([
  { href: "/workbench/control", label: "/workbench/control" },
  { href: "/workbench/graph", label: "/workbench/graph" },
  { href: "/workbench/chain", label: "/workbench/chain" },
  { href: "/workbench/acceptance", label: "/workbench/acceptance" },
  { href: "/loop", label: "/loop" },
  { href: "/marketplace", label: "/marketplace" },
  { href: "/", label: "Compute / Silicon Commercial Entry" },
]);

type ManifestState = "LOADING" | "LIVE" | "AWAITING_ROUTE" | "UNAVAILABLE";

interface ManifestProbe {
  readonly state: ManifestState;
  readonly httpStatus: number | null;
  readonly contract: string | null;
  readonly portableModelRefDigest: string | null;
  readonly archiveRootDigest: string | null;
  readonly wholeDigest: string | null;
  readonly networkEffectDigest: string | null;
}

type ProbeMap = Readonly<Record<string, ManifestProbe>>;

const EMPTY_DIGESTS = {
  portableModelRefDigest: null,
  archiveRootDigest: null,
  wholeDigest: null,
  networkEffectDigest: null,
} as const;

const INITIAL_PROBES: ProbeMap = Object.freeze(
  Object.fromEntries(
    NETWORK_MANIFEST_ENDPOINTS.map((endpoint) => [
      endpoint.milestone,
      { state: "LOADING", httpStatus: null, contract: null, ...EMPTY_DIGESTS } satisfies ManifestProbe,
    ])
  )
);

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function isSha256(value: unknown): value is string {
  return typeof value === "string" && /^[0-9a-f]{64}$/.test(value);
}

/** Depth-limited search for a named string field anywhere in a read-only manifest body. */
function findStringField(body: unknown, key: string, depth = 0): string | null {
  if (depth > 8) return null;
  if (Array.isArray(body)) {
    for (const item of body) {
      const found = findStringField(item, key, depth + 1);
      if (found) return found;
    }
    return null;
  }
  if (!isRecord(body)) return null;
  const direct = body[key];
  if (typeof direct === "string") return direct;
  for (const value of Object.values(body)) {
    if (isRecord(value) || Array.isArray(value)) {
      const found = findStringField(value, key, depth + 1);
      if (found) return found;
    }
  }
  return null;
}

function findDigestField(body: unknown, keys: readonly string[]): string | null {
  for (const key of keys) {
    const value = findStringField(body, key);
    if (isSha256(value)) return value;
  }
  return null;
}

async function probeEndpoint(endpoint: NetworkManifestEndpoint, signal?: AbortSignal): Promise<ManifestProbe> {
  try {
    const response = await fetch(endpoint.route, { method: "GET", cache: "no-store", signal });
    if (response.status === 404) {
      return { state: "AWAITING_ROUTE", httpStatus: 404, contract: null, ...EMPTY_DIGESTS };
    }
    if (!response.ok) {
      return { state: "UNAVAILABLE", httpStatus: response.status, contract: null, ...EMPTY_DIGESTS };
    }
    const body: unknown = await response.json().catch(() => null);
    const contract = findStringField(body, "contract") ?? response.headers.get("X-Aethel-Contract");
    return {
      state: "LIVE",
      httpStatus: response.status,
      contract,
      portableModelRefDigest:
        findDigestField(body, ["portableModelRefDigest"]) ??
        findDigestField(body, ["canonicalPortableModelRefDigest"]),
      archiveRootDigest:
        findDigestField(body, ["snapshotArchiveRootDigest", "archiveRootDigest"]) ??
        findDigestField(body, ["canonicalArchiveRootDigest"]),
      wholeDigest: findDigestField(body, ["emergentWholeDigest", "wholeDigest", "emergentRecursiveSelfDigest"]),
      networkEffectDigest: findDigestField(body, ["networkEffectGraphDigest", "infusionDigest"]),
    };
  } catch {
    if (signal?.aborted) return { state: "LOADING", httpStatus: null, contract: null, ...EMPTY_DIGESTS };
    return { state: "UNAVAILABLE", httpStatus: null, contract: null, ...EMPTY_DIGESTS };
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

function fallbackSummary(endpoint: NetworkManifestEndpoint): string {
  switch (endpoint.milestone) {
    case "M226":
      return "Read-only contract summary: infuses the emergent recursive self() into the 5-actor Endogenous ANT graph and reports verified edge compounding on CPU_LIVE; POST is fail-closed bearer-authenticated.";
    case "M225":
      return "Read-only contract summary: composes Memory + Model + Marketplace + Workbench + Endogenous ANT into a signed EmergentRecursiveSelfCertificate; POST is fail-closed bearer-authenticated.";
    case "M218":
      return "Read-only contract summary: portable Grok/Hy4 default model reference anchored to the M213 archive root and the M214 CPU_LIVE recursive self().";
    default:
      return "Read-only contract summary: cryptographically binds the M213, M214, M218 and M219 references with M202 SQL cold-restart lineage.";
  }
}

function actorLabel(actorId: AntActorView["actorId"]): string {
  return ANT_ACTOR_VIEWS.find((actor) => actor.actorId === actorId)?.label ?? actorId;
}

export function WorkbenchNetworkInfusionPanel() {
  const [probes, setProbes] = useState<ProbeMap>(INITIAL_PROBES);
  const [lastCheckedAt, setLastCheckedAt] = useState<string | null>(null);
  const [refreshing, setRefreshing] = useState(false);

  const runProbes = useCallback(async (signal?: AbortSignal): Promise<ProbeMap | null> => {
    const entries = await Promise.all(
      NETWORK_MANIFEST_ENDPOINTS.map(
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

  const liveCount = NETWORK_MANIFEST_ENDPOINTS.filter(
    (endpoint) => probes[endpoint.milestone]?.state === "LIVE"
  ).length;

  const p226 = probes.M226;
  const p225 = probes.M225;
  const p218 = probes.M218;
  const p222 = probes.M222;

  const livePortableDigest =
    [p218, p226, p225, p222].map((p) => (p?.state === "LIVE" ? p.portableModelRefDigest : null)).find((d) => d !== null) ??
    null;
  const liveArchiveDigest =
    [p222, p218, p225, p226].map((p) => (p?.state === "LIVE" ? p.archiveRootDigest : null)).find((d) => d !== null) ??
    null;
  const liveWholeDigest = p225?.state === "LIVE" ? p225.wholeDigest : null;
  const liveNetworkEffectDigest = p226?.state === "LIVE" ? p226.networkEffectDigest : null;

  return (
    <section
      data-workbench-network-infusion-panel
      className="mt-10 space-y-6 rounded-3xl border border-zinc-800 bg-zinc-900/40 p-6 text-left"
    >
      {/* Header */}
      <div className="flex flex-wrap items-start justify-between gap-4 border-b border-zinc-800 pb-4">
        <div className="max-w-3xl space-y-2">
          <p className="text-xs uppercase tracking-widest text-emerald-400">
            M227 · /workbench/network Surface · Emergent Recursive self() · Read-Only
          </p>
          <h2 className="text-xl font-semibold">
            Emergent Recursive self() Sum of the Whole · Endogenous ANT Workbench Network Effect
          </h2>
          <p className="text-sm leading-relaxed text-zinc-400">
            Display-only view of the public orchestrator manifests that compose the stack as one emergent recursive
            self() and infuse it into the Workbench network effect. This panel issues GET requests only, performs zero
            server writes, and never fabricates a live status, digest or performance figure.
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
          <span data-workbench-network-infusion-live-count className="font-mono text-[11px] text-zinc-400">
            {String(liveCount)} / {String(NETWORK_MANIFEST_ENDPOINTS.length)} manifests LIVE
            {lastCheckedAt ? " · checked " + lastCheckedAt : ""}
          </span>
        </div>
      </div>

      {/* Manifest status strip */}
      <ul data-workbench-network-infusion-manifests className="grid gap-2 sm:grid-cols-2">
        {NETWORK_MANIFEST_ENDPOINTS.map((endpoint) => {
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

      <div className="grid gap-4 lg:grid-cols-2">
        {/* 1. Emergent recursive self() pillars */}
        <div data-workbench-network-emergent-pillars className="rounded-xl border border-emerald-500/30 bg-black/30 p-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <p className="text-xs uppercase tracking-widest text-emerald-400">1 · Emergent Recursive self()</p>
            <span className="rounded-full border border-emerald-500/40 bg-emerald-500/10 px-2 py-0.5 font-mono text-[11px] text-emerald-300">
              SUM OF THE WHOLE · 5 PILLARS
            </span>
          </div>
          <h3 className="mt-2 text-base font-semibold">Memory + Model + Marketplace + Workbench + Endogenous ANT</h3>
          <ul className="mt-2 space-y-1.5">
            {EMERGENT_PILLAR_VIEWS.map((pillar) => (
              <li key={pillar.pillarId} className="text-xs leading-relaxed">
                <span className="font-semibold text-zinc-200">{pillar.label}</span>{" "}
                <span className="font-mono text-[11px] text-zinc-500">{pillar.pillarId}</span>
                <span className="block text-zinc-400">
                  {pillar.anchor} → infused into {actorLabel(pillar.infusedActor)}
                </span>
              </li>
            ))}
          </ul>
          <dl className="mt-3 space-y-1.5 text-xs">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <dt className="text-zinc-400">M225 emergent-recursive-self</dt>
              <dd><ProbeBadge probe={p225} /></dd>
            </div>
            <div className="flex flex-wrap items-center justify-between gap-2">
              <dt className="text-zinc-400">emergentWholeDigest (live)</dt>
              <dd className="font-mono text-zinc-300" title={liveWholeDigest ?? undefined}>
                {liveWholeDigest ? shortDigest(liveWholeDigest) : "— (reported only by a live M225 response)"}
              </dd>
            </div>
          </dl>
          <p className="mt-3 font-mono text-[11px] text-zinc-400">{ANT_SCOPE_TAG}</p>
        </div>

        {/* 2. Endogenous ANT topology */}
        <div data-workbench-network-ant-topology className="rounded-xl border border-zinc-800 bg-black/30 p-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <p className="text-xs uppercase tracking-widest text-emerald-400">2 · Endogenous Actor Network Theory</p>
            <span className="rounded-full border border-zinc-700 px-2 py-0.5 font-mono text-[11px] text-zinc-300">
              5 ACTORS · gateNonOverrideInvariant
            </span>
          </div>
          <h3 className="mt-2 text-base font-semibold">Workbench Network Effect Topology</h3>
          <ul className="mt-2 space-y-1.5">
            {ANT_ACTOR_VIEWS.map((actor) => (
              <li key={actor.actorId} className="text-xs leading-relaxed">
                <span className="font-semibold text-zinc-200">{actor.label}</span>{" "}
                <span className="font-mono text-[11px] text-zinc-500">{actor.actorId}</span>
                <span className="block text-zinc-400">{actor.role}</span>
              </li>
            ))}
          </ul>
          <dl className="mt-3 space-y-1.5 text-xs">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <dt className="text-zinc-400">M226 workbench-network-effect</dt>
              <dd><ProbeBadge probe={p226} /></dd>
            </div>
            <div className="flex flex-wrap items-center justify-between gap-2">
              <dt className="text-zinc-400">networkEffectGraphDigest (live)</dt>
              <dd className="font-mono text-zinc-300" title={liveNetworkEffectDigest ?? undefined}>
                {liveNetworkEffectDigest
                  ? shortDigest(liveNetworkEffectDigest)
                  : "— (reported only by a live M226 response)"}
              </dd>
            </div>
          </dl>
          <p className="mt-3 rounded-lg border border-zinc-800 bg-zinc-900/60 p-2 text-xs leading-relaxed text-zinc-200">
            {ANT_GATE_NON_OVERRIDE_INVARIANT}
          </p>
        </div>

        {/* 3. Canonical anchors */}
        <div data-workbench-network-canonical-anchors className="rounded-xl border border-zinc-800 bg-black/30 p-4">
          <p className="text-xs uppercase tracking-widest text-emerald-400">3 · Canonical Anchors</p>
          <h3 className="mt-2 text-base font-semibold">Portable Grok/Hy4 Default Reference &amp; M213 Archive Root</h3>
          <dl className="mt-3 space-y-2 text-xs">
            <div>
              <dt className="text-zinc-400">Portable Grok/Hy4 model reference digest (canonical)</dt>
              <dd className="break-all font-mono text-[11px] text-zinc-300">{CANONICAL_PORTABLE_MODEL_REF_DIGEST}</dd>
              <dd className="font-mono text-[11px] text-zinc-500">
                live: {livePortableDigest ? shortDigest(livePortableDigest) : "not reported"}
                {livePortableDigest
                  ? livePortableDigest === CANONICAL_PORTABLE_MODEL_REF_DIGEST
                    ? " · matches canonical"
                    : " · differs from canonical"
                  : ""}
              </dd>
            </div>
            <div>
              <dt className="text-zinc-400">{HF_ARCHIVE_DATASET} archive root digest (canonical)</dt>
              <dd className="break-all font-mono text-[11px] text-zinc-300">{CANONICAL_ARCHIVE_ROOT_DIGEST}</dd>
              <dd className="font-mono text-[11px] text-zinc-500">
                live: {liveArchiveDigest ? shortDigest(liveArchiveDigest) : "not reported"}
                {liveArchiveDigest
                  ? liveArchiveDigest === CANONICAL_ARCHIVE_ROOT_DIGEST
                    ? " · matches canonical"
                    : " · differs from canonical"
                  : ""}
              </dd>
            </div>
            <div className="flex flex-wrap items-center justify-between gap-2">
              <dt className="text-zinc-400">M218 portable-grok-hy4-ant</dt>
              <dd><ProbeBadge probe={p218} /></dd>
            </div>
            <div className="flex flex-wrap items-center justify-between gap-2">
              <dt className="text-zinc-400">M222 topological-lineage-integrity</dt>
              <dd><ProbeBadge probe={p222} /></dd>
            </div>
          </dl>
        </div>

        {/* 4. Commercial first vertical */}
        <div data-workbench-network-compute-silicon className="rounded-xl border border-emerald-500/30 bg-black/30 p-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <p className="text-xs uppercase tracking-widest text-emerald-400">4 · Commercial First Vertical</p>
            <span className="rounded-full border border-emerald-500/40 bg-emerald-500/10 px-2 py-0.5 font-mono text-[11px] text-emerald-300">
              {FRONT_PAGE_COMMERCIAL_VERTICAL} · FRONT-PAGE OWNER
            </span>
          </div>
          <h3 className="mt-2 text-base font-semibold">Compute / Silicon</h3>
          <p className="mt-1 text-xs leading-relaxed text-zinc-400">
            The Workbench network effect is measured against the commercial first-vertical metric on paired CPU_LIVE
            runs. Network-effect results appear only as added evidence in proof and acceptance.
          </p>
          <p className="mt-3 rounded-lg border border-zinc-800 bg-zinc-900/60 p-2 font-mono text-xs text-zinc-200">
            {CPU_LIVE_PAIRED_BENCHMARK_METRIC}
          </p>
          <p className="mt-2 text-[11px] leading-relaxed text-zinc-500">
            No metric value is shown here unless a live manifest reports it; this panel never fabricates a result.
          </p>
        </div>
      </div>

      {/* End-to-end navigation */}
      <nav
        data-workbench-network-infusion-nav
        aria-label="Workbench end-to-end navigation"
        className="flex flex-wrap items-center gap-3 border-t border-zinc-800 pt-4 text-sm"
      >
        {NETWORK_NAV_LINKS.map((link) => (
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
        data-workbench-network-infusion-honesty-footer
        className="rounded-xl border border-zinc-800 bg-black/40 px-4 py-3 font-mono text-xs leading-relaxed text-zinc-300"
      >
        {NETWORK_HONESTY_FOOTER}
      </div>
    </section>
  );
}

export default WorkbenchNetworkInfusionPanel;
