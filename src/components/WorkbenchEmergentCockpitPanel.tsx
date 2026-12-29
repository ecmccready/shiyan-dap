"use client";

import { isolateWorkbenchPanel } from "@/components/commercial/WorkbenchPanelBoundary";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";

/**
 * M231 - /workbench Unified End-to-End Navigation & Stack-Wide
 * Honesty/Readiness Cockpit (Pass 2, PR 10 of 10, final).
 *
 * Strictly display-only: on mount it issues read-only GET requests against
 * public orchestrator manifest routes (M225, M222, M223, M224, M226). It never
 * issues POST/PUT/PATCH/DELETE, never mutates server state, never writes to
 * the Hugging Face archive, and never fabricates a live status, digest,
 * performance or revenue figure. Upstream routes that are not yet merged
 * degrade to a deterministic read-only contract summary marked
 * "Awaiting route activation".
 */

export type CockpitManifestKey = "M225" | "M222" | "M223" | "M224" | "M226";

export interface CockpitManifestEndpoint {
  readonly milestone: CockpitManifestKey;
  readonly title: string;
  readonly route: string;
  readonly expectedContract: string;
  readonly upstreamOnMain: boolean;
}

export const COCKPIT_MANIFEST_ENDPOINTS: readonly CockpitManifestEndpoint[] = Object.freeze([
  {
    milestone: "M225",
    title: "Emergent Recursive self() Sum-of-the-Whole Composer",
    route: "/api/v1/orchestrator/emergent-recursive-self",
    expectedContract: "aethel.emergent-recursive-self/1",
    upstreamOnMain: true,
  },
  {
    milestone: "M222",
    title: "Cross-Surface Topological Lineage Integrity Hardening",
    route: "/api/v1/orchestrator/topological-lineage-integrity",
    expectedContract: "aethel.topological-lineage-integrity/1",
    upstreamOnMain: true,
  },
  {
    milestone: "M223",
    title: "Portable Grok/Hy4 Model Parity Harness",
    route: "/api/v1/orchestrator/portable-model-parity",
    expectedContract: "aethel.portable-model-parity/1",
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

export const HORIZONTAL_GOVERNANCE_VERTICAL = "TELEMETRY_GOVERNANCE" as const;

export const ISOLATED_VERTICALS: readonly string[] = Object.freeze([
  "PHYSICAL_AI_ROBOTICS",
  "CLINICAL_ERROR_REDUCTION",
]);

export const CPU_LIVE_PAIRED_BENCHMARK_METRIC =
  "Verified useful outcomes / Total compute cost" as const;

export const CORE_ACCEPTANCE_CRITERION =
  "demonstrate repeatable, independently verified net compute improvement" as const;

export const COCKPIT_GATE_NON_OVERRIDE_INVARIANT =
  "gateNonOverrideInvariant: true — ANT informs A; it never overrides M172 bit-exact parity or fail-closed acceptance gates" as const;

export const ANT_SCOPE_TAG = "COORDINATION_ARCHITECTURE_NOT_UNVERIFIED_SUPERINTELLIGENCE_CLAIM" as const;

export const COMMERCIAL_SPINE =
  "Commercial Entry → Workspace A → Workbench B → Proof → Acceptance → Paid Conversion → Workspace A" as const;

export const COCKPIT_HONESTY_FOOTER =
  'CPU_LIVE sole live customer execution substrate · GPU/TPU NOT_AVAILABLE · Virtual Silicon SIMULATION_ONLY (CELL → CLUSTER → GLOBAL, evidenceOnly: true) · 4D-SCP STUB_ONLY · Physical chip NOT_ESTABLISHED · Acquisition gate LOCKED (0 of 5) · Physical board "needs real board".';

export interface CockpitSurfaceCard {
  readonly href: string;
  readonly title: string;
  readonly badge: string;
  readonly purpose: string;
  readonly milestones: string;
}

export const COCKPIT_SURFACE_CARDS: readonly CockpitSurfaceCard[] = Object.freeze([
  {
    href: "/",
    title: "Commercial Entry",
    badge: "COMPUTE_SILICON first vertical",
    purpose: "Front page of the Compute/Silicon commercial entry; every other vertical stays in its own area.",
    milestones: "Workspace A entry",
  },
  {
    href: "/workbench",
    title: "Unified Workbench B Cockpit",
    badge: "current surface",
    purpose: "Stack-wide end-to-end navigation and honesty/readiness cockpit for Workbench B.",
    milestones: "M231",
  },
  {
    href: "/workbench/network",
    title: "Emergent Recursive self() & 5-Actor ANT Network Effect",
    badge: "network effect",
    purpose: "Infuses the emergent recursive self() into the 5-actor Endogenous ANT Workbench network.",
    milestones: "M226 / M227",
  },
  {
    href: "/workbench/control",
    title: "Portable Grok/Hy4 & Gate-Non-Override Control",
    badge: "grok_bot / grok_fast / hy4_deep",
    purpose: "Portable Grok/Hy4 model references inside Control A with the gate-non-override invariant.",
    milestones: "M223 / M228",
  },
  {
    href: "/workbench/graph",
    title: "4-Link Topological Lineage Graph",
    badge: "lineage graph",
    purpose: "Binds the actor graph to the verifiable M213 → M214 → M218 → M219/M224 lineage chain.",
    milestones: "M222 / M229",
  },
  {
    href: "/workbench/chain",
    title: "Signed Evidence-Pack & Bridge Chain",
    badge: "evidence chain",
    purpose: "Signed Evidence Packs indexed display-only through the isolated orchestra ↔ marketplace bridge.",
    milestones: "M224 / M229",
  },
  {
    href: "/workbench/acceptance",
    title: "Commercial Proof & Sum-of-the-Whole Acceptance",
    badge: "acceptance",
    purpose: "Commercial acceptance against the core criterion, with Virtual Silicon shown as added evidence only.",
    milestones: "M230",
  },
  {
    href: "/loop",
    title: "Autonomous Execution Loop & Orchestra Surface",
    badge: "execution loop",
    purpose: "Autonomous execution loop and orchestra surface; actions stay safety-checked and recorded.",
    milestones: "M220",
  },
  {
    href: "/marketplace",
    title: "Governed Skill & Evidence-Pack Marketplace",
    badge: "governed marketplace",
    purpose: "Governed skill and Evidence-Pack marketplace listings under the same honesty boundaries.",
    milestones: "M221",
  },
]);

export interface EmergentPillarView {
  readonly pillarId: string;
  readonly title: string;
  readonly summary: string;
}

export const EMERGENT_SELF_PILLARS: readonly EmergentPillarView[] = Object.freeze([
  {
    pillarId: "MEMORY",
    title: "Memory",
    summary: "Verified experience anchored to the shiyan-dap/founder-z read-only archive root.",
  },
  {
    pillarId: "MODEL",
    title: "Model",
    summary: "Portable Grok/Hy4 model reference shared across Control A.",
  },
  {
    pillarId: "MARKETPLACE",
    title: "Marketplace",
    summary: "Governed design and Evidence-Pack records with lineage to their parents.",
  },
  {
    pillarId: "WORKBENCH",
    title: "Workbench",
    summary: "CPU_LIVE recursive self() proof and Workbench B commercial utilization.",
  },
  {
    pillarId: "ENDOGENOUS_ANT",
    title: "Endogenous ANT",
    summary: "5-actor coordination network that informs A and never overrides the gate.",
  },
]);

type ManifestState = "LOADING" | "LIVE" | "AWAITING_ROUTE" | "UNAVAILABLE";

interface ManifestProbe {
  readonly state: ManifestState;
  readonly httpStatus: number | null;
  readonly contract: string | null;
  readonly portableModelRefDigest: string | null;
  readonly archiveRootDigest: string | null;
  readonly certificateDigest: string | null;
  readonly gateNonOverride: boolean | null;
}

type ProbeMap = Readonly<Record<string, ManifestProbe>>;

const EMPTY_FIELDS = {
  portableModelRefDigest: null,
  archiveRootDigest: null,
  certificateDigest: null,
  gateNonOverride: null,
} as const;

const INITIAL_PROBES: ProbeMap = Object.freeze(
  Object.fromEntries(
    COCKPIT_MANIFEST_ENDPOINTS.map((endpoint) => [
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

async function probeEndpoint(endpoint: CockpitManifestEndpoint, signal?: AbortSignal): Promise<ManifestProbe> {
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
    const gate = findField(body, "gateNonOverrideInvariant");
    return {
      state: "LIVE",
      httpStatus: response.status,
      contract,
      portableModelRefDigest: findDigestField(body, [
        "portableModelRefDigest",
        "canonicalPortableModelRefDigest",
      ]),
      archiveRootDigest: findDigestField(body, [
        "archiveRootDigest",
        "canonicalArchiveRootDigest",
        "snapshotArchiveRootDigest",
      ]),
      certificateDigest: findDigestField(body, [
        "coherenceDigest",
        "emergentRecursiveSelfDigest",
        "certificateDigest",
        "crossSurfaceLineageDigest",
        "manifestDigest",
      ]),
      gateNonOverride: typeof gate === "boolean" ? gate : null,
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

function digestMatchText(live: string | null, canonical: string): string {
  if (live === null) return "canonical (live value not reported)";
  return live === canonical ? "live manifest matches canonical" : "live manifest differs from canonical — review lineage";
}

export function WorkbenchEmergentCockpitPanel() {
  const [probes, setProbes] = useState<ProbeMap>(INITIAL_PROBES);
  const [lastCheckedAt, setLastCheckedAt] = useState<string | null>(null);
  const [refreshing, setRefreshing] = useState(false);

  const runProbes = useCallback(async (signal?: AbortSignal): Promise<ProbeMap | null> => {
    const entries = await Promise.all(
      COCKPIT_MANIFEST_ENDPOINTS.map(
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

  const liveCount = COCKPIT_MANIFEST_ENDPOINTS.filter(
    (endpoint) => probes[endpoint.milestone]?.state === "LIVE"
  ).length;

  const liveList = COCKPIT_MANIFEST_ENDPOINTS.map((endpoint) => probes[endpoint.milestone]).filter(
    (p): p is ManifestProbe => p !== undefined && p.state === "LIVE"
  );
  const liveArchiveDigest = liveList.map((p) => p.archiveRootDigest).find((d) => d !== null) ?? null;
  const livePortableDigest = liveList.map((p) => p.portableModelRefDigest).find((d) => d !== null) ?? null;
  const p225 = probes.M225;
  const liveCoherenceDigest = p225?.state === "LIVE" ? p225.certificateDigest : null;
  const reportedGates = liveList.map((p) => p.gateNonOverride).filter((g): g is boolean => g !== null);
  const gateStatus =
    reportedGates.length === 0
      ? "gate status not reported by live manifests"
      : reportedGates.every((g) => g)
        ? "live manifests report gateNonOverrideInvariant: true"
        : "a live manifest reports gateNonOverrideInvariant: false — review";

  const headingId = "workbench-emergent-cockpit-heading";

  return (
    <section
      data-workbench-emergent-cockpit-panel
      aria-labelledby={headingId}
      className="mt-10 space-y-6 rounded-3xl border border-zinc-800 bg-zinc-950/60 p-5 text-left text-white sm:p-6"
    >
      {/* Header */}
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <p className="text-xs uppercase tracking-[0.18em] text-emerald-400">
            Unified end-to-end navigation · stack-wide honesty &amp; readiness
          </p>
          <h2 id={headingId} className="mt-2 text-xl font-semibold tracking-tight">
            Workbench Emergent Cockpit
          </h2>
          <p className="mt-2 max-w-2xl text-sm leading-6 text-zinc-400">
            Read-only cockpit for Workbench B. It hydrates the live orchestrator manifests of the stack, maps every
            end-to-end surface of the commercial spine (Workspace A ↔ Workbench B), and shows the sum of the whole as
            the emergent recursive self() with every honesty boundary intact.
          </p>
        </div>
        <div className="flex items-center gap-2">
          <span data-workbench-emergent-cockpit-live-count className="font-mono text-[11px] text-zinc-400">
            {liveCount}/{COCKPIT_MANIFEST_ENDPOINTS.length} manifests live
          </span>
          <button
            type="button"
            onClick={() => void refresh()}
            disabled={refreshing}
            className="rounded-full border border-zinc-700 px-3 py-1 text-xs text-zinc-200 disabled:opacity-60"
          >
            {refreshing ? "Refreshing…" : "Refresh (GET)"}
          </button>
        </div>
      </div>

      {/* Live read-only manifest hydration */}
      <div data-workbench-emergent-cockpit-manifests className="space-y-2">
        <h3 className="text-sm font-semibold text-zinc-200">Live read-only stack manifests</h3>
        <ul className="grid gap-2 md:grid-cols-2">
          {COCKPIT_MANIFEST_ENDPOINTS.map((endpoint) => {
            const probe = probes[endpoint.milestone];
            return (
              <li
                key={endpoint.milestone}
                data-cockpit-manifest={endpoint.milestone}
                className="rounded-xl border border-zinc-800 bg-black/40 p-3"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="text-xs font-semibold text-zinc-200">
                    {endpoint.milestone} · {endpoint.title}
                  </span>
                  <ProbeBadge probe={probe} />
                </div>
                <p className="mt-1 break-all font-mono text-[11px] text-zinc-500">GET {endpoint.route}</p>
                <p className="mt-1 text-[11px] leading-relaxed text-zinc-400">
                  {probe?.state === "LIVE"
                    ? "Live read-only manifest contract: " + (probe.contract ?? endpoint.expectedContract)
                    : "Read-only contract summary: " + endpoint.expectedContract}
                </p>
              </li>
            );
          })}
        </ul>
        <p className="text-[11px] text-zinc-500">
          Strictly read-only GET hydration; zero server writes.{lastCheckedAt ? " Last checked " + lastCheckedAt + "." : ""}
        </p>
      </div>

      {/* End-to-end surface map & commercial spine */}
      <div data-workbench-emergent-cockpit-surface-map className="space-y-3">
        <div>
          <h3 className="text-sm font-semibold text-zinc-200">End-to-end surface map · Workspace A ↔ Workbench B</h3>
          <p className="mt-1 font-mono text-[11px] text-zinc-400">{COMMERCIAL_SPINE}</p>
        </div>
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {COCKPIT_SURFACE_CARDS.map((card) => {
            const current = card.href === "/workbench";
            return (
              <Link
                key={card.href}
                href={card.href}
                data-cockpit-surface={card.href}
                aria-current={current ? "page" : undefined}
                className={
                  "block rounded-xl border p-3 transition-colors " +
                  (current
                    ? "border-emerald-500/50 bg-emerald-500/5"
                    : "border-zinc-800 bg-black/40 hover:border-zinc-600")
                }
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="font-mono text-[11px] text-emerald-300">{card.href}</span>
                  <span className="rounded-full border border-zinc-700 px-2 py-0.5 text-[10px] text-zinc-300">
                    {card.badge}
                  </span>
                </div>
                <h4 className="mt-2 text-sm font-semibold text-zinc-100">{card.title}</h4>
                <p className="mt-1 text-xs leading-relaxed text-zinc-400">{card.purpose}</p>
                <p className="mt-2 font-mono text-[10px] text-zinc-500">{card.milestones}</p>
              </Link>
            );
          })}
        </div>
      </div>

      {/* Sum-of-the-whole emergent recursive self() & honesty matrix */}
      <div data-workbench-emergent-cockpit-self className="space-y-3">
        <h3 className="text-sm font-semibold text-zinc-200">
          Sum of the whole · emergent recursive self() &amp; honesty matrix
        </h3>
        <div className="grid gap-2 sm:grid-cols-2">
          <div className="rounded-xl border border-zinc-800 bg-black/40 p-3">
            <p className="text-[11px] uppercase tracking-wide text-zinc-500">{HF_ARCHIVE_DATASET} archive root</p>
            <p className="mt-1 font-mono text-xs text-zinc-200" title={CANONICAL_ARCHIVE_ROOT_DIGEST}>
              {shortDigest(CANONICAL_ARCHIVE_ROOT_DIGEST)}
            </p>
            <p className="mt-1 text-[11px] text-zinc-500">{digestMatchText(liveArchiveDigest, CANONICAL_ARCHIVE_ROOT_DIGEST)}</p>
          </div>
          <div className="rounded-xl border border-zinc-800 bg-black/40 p-3">
            <p className="text-[11px] uppercase tracking-wide text-zinc-500">Portable Grok/Hy4 model reference</p>
            <p className="mt-1 font-mono text-xs text-zinc-200" title={CANONICAL_PORTABLE_MODEL_REF_DIGEST}>
              {shortDigest(CANONICAL_PORTABLE_MODEL_REF_DIGEST)}
            </p>
            <p className="mt-1 text-[11px] text-zinc-500">
              {digestMatchText(livePortableDigest, CANONICAL_PORTABLE_MODEL_REF_DIGEST)}
            </p>
          </div>
        </div>
        <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-5">
          {EMERGENT_SELF_PILLARS.map((pillar) => (
            <div
              key={pillar.pillarId}
              data-cockpit-pillar={pillar.pillarId}
              className="rounded-xl border border-zinc-800 bg-black/40 p-3"
            >
              <p className="font-mono text-[10px] text-emerald-300">{pillar.pillarId}</p>
              <p className="mt-1 text-sm font-semibold text-zinc-100">{pillar.title}</p>
              <p className="mt-1 text-[11px] leading-relaxed text-zinc-400">{pillar.summary}</p>
            </div>
          ))}
        </div>
        <p className="text-[11px] text-zinc-500">
          {liveCoherenceDigest
            ? "M225 live sum-of-the-whole coherence digest: " + shortDigest(liveCoherenceDigest)
            : "M225 sum-of-the-whole coherence digest: shown only when the live manifest reports it."}
        </p>
        <div className="grid gap-2 md:grid-cols-2">
          <div className="rounded-xl border border-zinc-800 bg-black/40 p-3 text-xs leading-relaxed text-zinc-300">
            <p>
              Commercial first vertical: <span className="font-mono">{FRONT_PAGE_COMMERCIAL_VERTICAL}</span>
            </p>
            <p className="mt-1">
              Horizontal Telemetry/Governance: <span className="font-mono">{HORIZONTAL_GOVERNANCE_VERTICAL}</span>
            </p>
            <p className="mt-1">
              Isolated verticals:{" "}
              {ISOLATED_VERTICALS.map((v) => (
                <span key={v} className="mr-2 font-mono">
                  {v}
                </span>
              ))}
            </p>
          </div>
          <div className="rounded-xl border border-zinc-800 bg-black/40 p-3 text-xs leading-relaxed text-zinc-300">
            <p>{COCKPIT_GATE_NON_OVERRIDE_INVARIANT}</p>
            <p className="mt-1 text-[11px] text-zinc-500">{gateStatus}</p>
            <p className="mt-1 break-all font-mono text-[11px]">{ANT_SCOPE_TAG}</p>
          </div>
        </div>
        <div className="rounded-xl border border-zinc-800 bg-black/40 p-3">
          <p className="text-[11px] uppercase tracking-wide text-zinc-500">Core commercial metric</p>
          <p className="mt-1 font-mono text-xs text-zinc-200">{CPU_LIVE_PAIRED_BENCHMARK_METRIC}</p>
          <p className="mt-1 text-xs text-zinc-400">&quot;{CORE_ACCEPTANCE_CRITERION}&quot;</p>
          <p className="mt-1 text-[11px] text-zinc-500">
            No metric value is shown here unless a live manifest reports it; this cockpit never fabricates a result.
          </p>
        </div>
        <div
          data-workbench-emergent-cockpit-virtual-silicon
          className="rounded-xl border border-dashed border-zinc-700 bg-black/40 p-3 text-xs leading-relaxed text-zinc-400"
        >
          Virtual Silicon is strictly isolated and <span className="font-mono">SIMULATION_ONLY</span> (
          <span className="font-mono">CELL → CLUSTER → GLOBAL</span>, <span className="font-mono">evidenceOnly: true</span>
          ). Its results appear only as added evidence in proof and acceptance and are never mixed into CPU_LIVE
          commercial metrics.
        </div>
      </div>

      {/* End-to-end navigation */}
      <nav
        data-workbench-emergent-cockpit-nav
        aria-label="Workbench end-to-end navigation"
        className="flex flex-wrap items-center gap-3 border-t border-zinc-800 pt-4 text-sm"
      >
        {COCKPIT_SURFACE_CARDS.map((card) => (
          <Link
            key={card.href}
            href={card.href}
            aria-current={card.href === "/workbench" ? "page" : undefined}
            className={
              card.href === "/"
                ? "inline-flex h-10 items-center rounded-full bg-emerald-600 px-5 font-medium text-white"
                : card.href === "/workbench"
                  ? "font-medium text-emerald-300 underline"
                  : "text-zinc-300 underline"
            }
          >
            {card.href === "/" ? "Compute / Silicon Commercial Entry" : card.href}
          </Link>
        ))}
      </nav>

      {/* Honesty footer */}
      <div
        data-workbench-emergent-cockpit-honesty-footer
        className="rounded-xl border border-zinc-800 bg-black/40 px-4 py-3 font-mono text-xs leading-relaxed text-zinc-300"
      >
        {COCKPIT_HONESTY_FOOTER}
      </div>
    </section>
  );
}

export default isolateWorkbenchPanel(WorkbenchEmergentCockpitPanel);
