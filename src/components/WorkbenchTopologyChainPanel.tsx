"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";

/**
 * M229 - /workbench/graph & /workbench/chain Topological Lineage &
 * Evidence-Chain UI Surface (Pass 2, PR 8 of 10).
 *
 * Strictly display-only: on mount it issues read-only GET requests against
 * public orchestrator manifest routes (M222, M213, M224, M226). It never
 * issues POST/PUT/PATCH/DELETE, never mutates server state, never writes to
 * the Hugging Face archive, and never fabricates a live status, digest or
 * performance figure. Upstream routes that are not yet merged degrade to a
 * deterministic read-only contract summary marked "Awaiting route activation".
 */

export type TopologyChainSurface = "graph" | "chain";

export interface WorkbenchTopologyChainPanelProps {
  readonly surface?: TopologyChainSurface;
}

export type TopologyManifestKey = "M222" | "M213" | "M224" | "M226";

export interface TopologyManifestEndpoint {
  readonly milestone: TopologyManifestKey;
  readonly title: string;
  readonly route: string;
  readonly expectedContract: string;
  readonly upstreamOnMain: boolean;
}

export const TOPOLOGY_MANIFEST_ENDPOINTS: readonly TopologyManifestEndpoint[] = Object.freeze([
  {
    milestone: "M222",
    title: "Cross-Surface Topological Lineage Integrity Hardening",
    route: "/api/v1/orchestrator/topological-lineage-integrity",
    expectedContract: "aethel.topological-lineage-integrity/1",
    upstreamOnMain: true,
  },
  {
    milestone: "M213",
    title: "Read-Only Hugging Face Topological Archive Anchor",
    route: "/api/v1/orchestrator/hf-topological-anchor",
    expectedContract: "aethel.hf-topological-anchor/1",
    upstreamOnMain: true,
  },
  {
    milestone: "M224",
    title: "Orchestra ↔ Marketplace Signed Evidence-Pack & Governance Bridge",
    route: "/api/v1/orchestrator/orchestra-marketplace-bridge",
    expectedContract: "aethel.orchestra-marketplace-bridge/1",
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

export const ISOLATED_ORCHESTRA_VERTICAL = "CLINICAL_ERROR_REDUCTION" as const;

export const CPU_LIVE_PAIRED_BENCHMARK_METRIC =
  "Verified useful outcomes / Total compute cost" as const;

export const TOPOLOGY_GATE_NON_OVERRIDE_INVARIANT =
  "ANT informs A; it never overrides M172 bit-exact parity or fail-closed acceptance gates" as const;

export const ANT_SCOPE_TAG = "COORDINATION_ARCHITECTURE_NOT_UNVERIFIED_SUPERINTELLIGENCE_CLAIM" as const;

export const TOPOLOGY_HONESTY_FOOTER =
  'CPU_LIVE sole live customer execution substrate · GPU/TPU NOT_AVAILABLE · Virtual Silicon SIMULATION_ONLY · 4D-SCP STUB_ONLY · Physical chip NOT_ESTABLISHED · Acquisition gate LOCKED (0 of 5) · Physical board "needs real board".';

export interface TopologyChainLinkView {
  readonly order: number;
  readonly milestone: string;
  readonly title: string;
  readonly digestLabel: string;
  readonly digest: string | null;
  readonly tags: readonly string[];
  readonly summary: string;
  readonly isolated: boolean;
}

export const TOPOLOGY_CHAIN_LINKS: readonly TopologyChainLinkView[] = Object.freeze([
  {
    order: 1,
    milestone: "M213",
    title: "Read-Only HF Archive Root",
    digestLabel: "archive root",
    digest: CANONICAL_ARCHIVE_ROOT_DIGEST,
    tags: ["shiyan-dap/founder-z", "READ ONLY", "ZERO HF WRITES"],
    summary:
      "The deterministic archive root of the read-only Hugging Face dataset anchors every downstream lineage binding; this surface never writes to the archive.",
    isolated: false,
  },
  {
    order: 2,
    milestone: "M214",
    title: "CPU_LIVE Recursive self() Proof",
    digestLabel: "substrate",
    digest: null,
    tags: ["CPU_LIVE", "100% M172 BIT-EXACT PARITY", "6-COMPONENT FULL COST", "FAIL-CLOSED NET-REGRET"],
    summary:
      "The recursive self() proof runs on CPU_LIVE and verifies M172 bit-exact parity, full six-component cost accounting and fail-closed net-regret protection.",
    isolated: false,
  },
  {
    order: 3,
    milestone: "M218",
    title: "Portable Grok/Hy4 & Endogenous ANT Reference",
    digestLabel: "portable model ref",
    digest: CANONICAL_PORTABLE_MODEL_REF_DIGEST,
    tags: [
      "grok_bot default",
      "gateNonOverrideInvariant: true",
      "COORDINATION_ARCHITECTURE_NOT_UNVERIFIED_SUPERINTELLIGENCE_CLAIM",
    ],
    summary:
      "Portable Grok/Hy4 drop-in namers of y inside Control A share one canonical model reference; the Endogenous ANT informs A and never overrides the gate.",
    isolated: false,
  },
  {
    order: 4,
    milestone: "M219 / M224",
    title: "Isolated Evidence-Pack Bridge",
    digestLabel: "portable model ref",
    digest: CANONICAL_PORTABLE_MODEL_REF_DIGEST,
    tags: [
      "CLINICAL_ERROR_REDUCTION",
      "KNOW → KNOW HOW → SHOW → DO",
      "NON-MEDICAL ADVICE",
      "CLINICIAN SIGN-OFF REQUIRED",
      "DISPLAY ONLY",
    ],
    summary:
      "Signed Know → Know How → Show → Do Evidence Packs are indexed display-only in an isolated registry and stay strictly separated from front-page Compute/Silicon commercial proof.",
    isolated: true,
  },
]);

export interface TopologyNavLink {
  readonly href: string;
  readonly label: string;
}

export const TOPOLOGY_NAV_LINKS: readonly TopologyNavLink[] = Object.freeze([
  { href: "/workbench/network", label: "/workbench/network" },
  { href: "/workbench/control", label: "/workbench/control" },
  { href: "/workbench/graph", label: "/workbench/graph" },
  { href: "/workbench/chain", label: "/workbench/chain" },
  { href: "/workbench/acceptance", label: "/workbench/acceptance" },
  { href: "/loop", label: "/loop" },
  { href: "/marketplace", label: "/marketplace" },
  { href: "/", label: "Compute / Silicon Commercial Entry" },
]);

const SURFACE_COPY: Readonly<Record<TopologyChainSurface, { readonly eyebrow: string; readonly subtitle: string }>> =
  Object.freeze({
    graph: {
      eyebrow: "Topological lineage on the actor graph",
      subtitle:
        "A missing edge on the actor graph is context, not the error score. This read-only lineage binds the graph to the verifiable M213 → M214 → M218 → M219/M224 chain so the actor network stays evidence, never a gate override.",
    },
    chain: {
      eyebrow: "Evidence chain across surfaces",
      subtitle:
        "The path is visible and the drop stays sealed. This read-only evidence chain shows how each link (M213 archive root, M214 CPU_LIVE recursive self(), M218 portable reference, M219/M224 isolated Evidence Packs) is bound to the next without rewriting the sealed reading.",
    },
  });

type ManifestState = "LOADING" | "LIVE" | "AWAITING_ROUTE" | "UNAVAILABLE";

interface ManifestProbe {
  readonly state: ManifestState;
  readonly httpStatus: number | null;
  readonly contract: string | null;
  readonly portableModelRefDigest: string | null;
  readonly archiveRootDigest: string | null;
  readonly lineageDigest: string | null;
  readonly networkEffectDigest: string | null;
}

type ProbeMap = Readonly<Record<string, ManifestProbe>>;

const EMPTY_FIELDS = {
  portableModelRefDigest: null,
  archiveRootDigest: null,
  lineageDigest: null,
  networkEffectDigest: null,
} as const;

const INITIAL_PROBES: ProbeMap = Object.freeze(
  Object.fromEntries(
    TOPOLOGY_MANIFEST_ENDPOINTS.map((endpoint) => [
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

async function probeEndpoint(endpoint: TopologyManifestEndpoint, signal?: AbortSignal): Promise<ManifestProbe> {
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
      portableModelRefDigest:
        findDigestField(body, ["portableModelRefDigest", "canonicalPortableModelRefDigest"]) ?? null,
      archiveRootDigest:
        findDigestField(body, ["archiveRootDigest", "canonicalArchiveRootDigest", "snapshotArchiveRootDigest"]) ??
        null,
      lineageDigest:
        findDigestField(body, ["crossSurfaceLineageDigest", "lineageDigest", "integrityCertificateDigest"]) ?? null,
      networkEffectDigest: findDigestField(body, ["networkEffectGraphDigest", "infusionDigest"]) ?? null,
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

function fallbackSummary(endpoint: TopologyManifestEndpoint, probe: ManifestProbe | undefined): string {
  if (probe?.state === "LIVE") {
    return "Live read-only manifest contract: " + (probe.contract ?? endpoint.expectedContract);
  }
  switch (endpoint.milestone) {
    case "M222":
      return "Read-only contract summary: binds M213, M214, M218 and the isolated M219 reference into a signed topological integrity certificate; POST is fail-closed bearer-authenticated.";
    case "M213":
      return "Read-only contract summary: deterministic archive root of shiyan-dap/founder-z with zero Hugging Face writes.";
    case "M224":
      return "Read-only contract summary: verifies signed M219 Evidence Packs and indexes them display-only in an isolated Marketplace registry.";
    default:
      return "Read-only contract summary: infuses the emergent recursive self() into the 5-actor Endogenous ANT Workbench network-effect graph on CPU_LIVE; POST is fail-closed bearer-authenticated.";
  }
}

function digestMatchText(live: string | null, canonical: string): string {
  if (live === null) return "canonical (live value not reported)";
  return live === canonical ? "live manifest matches canonical" : "live manifest differs from canonical — review lineage";
}

export function WorkbenchTopologyChainPanel({ surface = "graph" }: WorkbenchTopologyChainPanelProps) {
  const [probes, setProbes] = useState<ProbeMap>(INITIAL_PROBES);
  const [lastCheckedAt, setLastCheckedAt] = useState<string | null>(null);
  const [refreshing, setRefreshing] = useState(false);

  const runProbes = useCallback(async (signal?: AbortSignal): Promise<ProbeMap | null> => {
    const entries = await Promise.all(
      TOPOLOGY_MANIFEST_ENDPOINTS.map(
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

  const liveCount = TOPOLOGY_MANIFEST_ENDPOINTS.filter(
    (endpoint) => probes[endpoint.milestone]?.state === "LIVE"
  ).length;

  const liveList = TOPOLOGY_MANIFEST_ENDPOINTS.map((endpoint) => probes[endpoint.milestone]).filter(
    (p): p is ManifestProbe => p !== undefined && p.state === "LIVE"
  );
  const liveArchiveDigest = liveList.map((p) => p.archiveRootDigest).find((d) => d !== null) ?? null;
  const livePortableDigest = liveList.map((p) => p.portableModelRefDigest).find((d) => d !== null) ?? null;
  const p226 = probes.M226;
  const liveNetworkEffectDigest = p226?.state === "LIVE" ? p226.networkEffectDigest : null;

  const copy = SURFACE_COPY[surface];
  const headingId = "workbench-topology-chain-heading-" + surface;

  return (
    <section
      data-workbench-topology-chain-panel
      data-surface={surface}
      aria-labelledby={headingId}
      className="mt-10 space-y-6 rounded-3xl border border-zinc-800 bg-zinc-950/60 p-5 text-white sm:p-6"
    >
      {/* Header */}
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <p className="text-xs uppercase tracking-[0.18em] text-emerald-400">{copy.eyebrow}</p>
          <h2 id={headingId} className="mt-2 text-xl font-semibold tracking-tight">
            Topological Lineage &amp; Evidence Chain
          </h2>
          <p className="mt-2 max-w-2xl text-sm leading-6 text-zinc-400">{copy.subtitle}</p>
        </div>
        <div className="flex items-center gap-2">
          <span data-workbench-topology-chain-live-count className="font-mono text-[11px] text-zinc-400">
            {String(liveCount)}/{String(TOPOLOGY_MANIFEST_ENDPOINTS.length)} live manifests
          </span>
          <button
            type="button"
            onClick={() => void refresh()}
            disabled={refreshing}
            className="rounded-full border border-zinc-700 px-3 py-1 text-xs text-zinc-300 hover:border-emerald-500/60 disabled:opacity-50"
          >
            {refreshing ? "Refreshing…" : "Refresh (read-only)"}
          </button>
        </div>
      </div>

      {/* Read-only manifest probes */}
      <ul data-workbench-topology-chain-manifests className="grid gap-2 sm:grid-cols-2">
        {TOPOLOGY_MANIFEST_ENDPOINTS.map((endpoint) => {
          const probe = probes[endpoint.milestone];
          return (
            <li key={endpoint.milestone} className="rounded-xl border border-zinc-800 bg-black/30 p-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="text-xs font-medium text-zinc-200">
                  {endpoint.milestone} · {endpoint.title}
                </span>
                <ProbeBadge probe={probe} />
              </div>
              <p className="mt-1 break-all font-mono text-[11px] text-zinc-500">GET {endpoint.route}</p>
              <p className="mt-1 text-[11px] leading-relaxed text-zinc-400">{fallbackSummary(endpoint, probe)}</p>
            </li>
          );
        })}
      </ul>
      {lastCheckedAt ? (
        <p className="font-mono text-[11px] text-zinc-500">Last read-only check: {lastCheckedAt}</p>
      ) : null}

      {/* 4-link verifiable chain */}
      <div data-workbench-topology-chain-links>
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h3 className="text-base font-semibold">Four-link verifiable topological chain</h3>
          <span className="font-mono text-[11px] text-zinc-400">M213 → M214 → M218 → M219 / M224</span>
        </div>
        <ol className="mt-3 space-y-2">
          {TOPOLOGY_CHAIN_LINKS.map((link) => (
            <li
              key={link.milestone}
              className={
                "rounded-2xl border p-4 " +
                (link.isolated ? "border-amber-500/30 bg-amber-500/5" : "border-zinc-800 bg-black/30")
              }
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <p className="text-sm font-medium">
                  <span className="mr-2 font-mono text-xs text-emerald-400">{String(link.order)}</span>
                  {link.milestone} · {link.title}
                </p>
                {link.isolated ? (
                  <span className="rounded-full border border-amber-500/40 px-2 py-0.5 font-mono text-[10px] text-amber-200">
                    ISOLATED VERTICAL
                  </span>
                ) : null}
              </div>
              <div className="mt-2 flex flex-wrap gap-1.5">
                {link.tags.map((tag) => (
                  <span key={tag} className="rounded-md border border-zinc-700 bg-zinc-900/60 px-1.5 py-0.5 font-mono text-[10px] text-zinc-300">
                    {tag}
                  </span>
                ))}
              </div>
              <p className="mt-2 text-xs leading-relaxed text-zinc-400">{link.summary}</p>
              {link.digest ? (
                <p className="mt-2 break-all font-mono text-[11px] text-zinc-300" title={link.digest}>
                  {link.digestLabel}: {shortDigest(link.digest)}
                </p>
              ) : (
                <p className="mt-2 font-mono text-[11px] text-zinc-300">{link.digestLabel}: CPU_LIVE</p>
              )}
            </li>
          ))}
        </ol>
      </div>

      <div className="grid gap-3 sm:grid-cols-2">
        {/* Canonical anchors */}
        <div data-workbench-topology-canonical-anchors className="rounded-xl border border-zinc-800 bg-black/30 p-4">
          <h3 className="text-base font-semibold">Canonical lineage anchors</h3>
          <dl className="mt-3 space-y-2 font-mono text-[11px]">
            <div>
              <dt className="text-zinc-500">M213 {HF_ARCHIVE_DATASET} archive root</dt>
              <dd className="break-all text-zinc-200" title={CANONICAL_ARCHIVE_ROOT_DIGEST}>
                {shortDigest(CANONICAL_ARCHIVE_ROOT_DIGEST)} · {digestMatchText(liveArchiveDigest, CANONICAL_ARCHIVE_ROOT_DIGEST)}
              </dd>
            </div>
            <div>
              <dt className="text-zinc-500">M218 portable Grok/Hy4 model reference</dt>
              <dd className="break-all text-zinc-200" title={CANONICAL_PORTABLE_MODEL_REF_DIGEST}>
                {shortDigest(CANONICAL_PORTABLE_MODEL_REF_DIGEST)} ·{" "}
                {digestMatchText(livePortableDigest, CANONICAL_PORTABLE_MODEL_REF_DIGEST)}
              </dd>
            </div>
            <div>
              <dt className="text-zinc-500">M226 Workbench network-effect graph</dt>
              <dd className="break-all text-zinc-200">
                {liveNetworkEffectDigest
                  ? shortDigest(liveNetworkEffectDigest)
                  : p226?.state === "AWAITING_ROUTE"
                    ? "Awaiting route activation"
                    : "not reported"}
              </dd>
            </div>
          </dl>
        </div>

        {/* Gate non-override */}
        <div data-workbench-topology-gate-non-override className="rounded-xl border border-zinc-800 bg-black/30 p-4">
          <h3 className="text-base font-semibold">Gate-non-override invariant</h3>
          <p className="mt-2 text-xs leading-relaxed text-zinc-400">{TOPOLOGY_GATE_NON_OVERRIDE_INVARIANT}.</p>
          <p className="mt-3 break-all rounded-lg border border-zinc-800 bg-zinc-900/60 p-2 font-mono text-[11px] text-zinc-300">
            {ANT_SCOPE_TAG}
          </p>
          <p className="mt-2 font-mono text-[11px] text-zinc-400">gateNonOverrideInvariant: true</p>
        </div>

        {/* Vertical separation */}
        <div data-workbench-topology-vertical-separation className="rounded-xl border border-zinc-800 bg-black/30 p-4">
          <h3 className="text-base font-semibold">Strict vertical separation</h3>
          <div className="mt-3 space-y-2 text-xs">
            <p className="flex flex-wrap items-center gap-2">
              <span className="rounded-full border border-emerald-500/40 px-2 py-0.5 font-mono text-[10px] text-emerald-300">
                {FRONT_PAGE_COMMERCIAL_VERTICAL} · FRONT-PAGE OWNER
              </span>
              <span className="text-zinc-400">Compute / Silicon commercial first vertical</span>
            </p>
            <p className="flex flex-wrap items-center gap-2">
              <span className="rounded-full border border-amber-500/40 px-2 py-0.5 font-mono text-[10px] text-amber-200">
                {ISOLATED_ORCHESTRA_VERTICAL} · ISOLATED
              </span>
              <span className="text-zinc-400">NON-MEDICAL ADVICE · CLINICIAN SIGN-OFF REQUIRED · DISPLAY ONLY</span>
            </p>
          </div>
          <p className="mt-3 text-[11px] leading-relaxed text-zinc-500">
            Isolated Evidence Packs are never mixed into Compute/Silicon commercial proof; they appear only as
            separate, display-only evidence.
          </p>
        </div>

        {/* Compute / Silicon */}
        <div data-workbench-topology-compute-silicon className="rounded-xl border border-emerald-500/30 bg-black/30 p-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <p className="text-xs uppercase tracking-wider text-emerald-400">Commercial first vertical</p>
            <span className="rounded-full border border-emerald-500/40 px-2 py-0.5 font-mono text-[10px] text-emerald-300">
              {FRONT_PAGE_COMMERCIAL_VERTICAL} · FRONT-PAGE OWNER
            </span>
          </div>
          <h3 className="mt-2 text-base font-semibold">Compute / Silicon</h3>
          <p className="mt-1 text-xs leading-relaxed text-zinc-400">
            The lineage chain exists to make Compute/Silicon outcomes reproducible and auditable against the
            commercial first-vertical metric on paired CPU_LIVE runs.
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
        data-workbench-topology-chain-nav
        aria-label="Workbench end-to-end navigation"
        className="flex flex-wrap items-center gap-3 border-t border-zinc-800 pt-4 text-sm"
      >
        {TOPOLOGY_NAV_LINKS.map((link) => (
          <Link
            key={link.href}
            href={link.href}
            aria-current={link.href === "/workbench/" + surface ? "page" : undefined}
            className={
              link.href === "/"
                ? "inline-flex h-10 items-center rounded-full bg-emerald-600 px-5 font-medium text-white"
                : link.href === "/workbench/" + surface
                  ? "font-medium text-emerald-300 underline"
                  : "text-zinc-300 underline"
            }
          >
            {link.label}
          </Link>
        ))}
      </nav>

      {/* Honesty footer */}
      <div
        data-workbench-topology-chain-honesty-footer
        className="rounded-xl border border-zinc-800 bg-black/40 px-4 py-3 font-mono text-xs leading-relaxed text-zinc-300"
      >
        {TOPOLOGY_HONESTY_FOOTER}
      </div>
    </section>
  );
}

export default WorkbenchTopologyChainPanel;
