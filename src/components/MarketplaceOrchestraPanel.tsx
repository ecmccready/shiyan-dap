"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";

/**
 * M221 - /marketplace Surface Wire: Peer-Visible Orchestra Evidence Packs,
 * Portable Grok/Hy4 Default Model Reference Registry & Endogenous ANT
 * Workbench Network Effect Topology.
 *
 * Strictly display-only: issues read-only GET requests against public
 * orchestrator manifest routes. Never issues POST/PUT/PATCH/DELETE, never
 * mutates server state, never fabricates a live status, digest, revenue or
 * performance figure. Upstream routes that are not yet merged degrade to a
 * deterministic read-only contract summary marked "Awaiting route activation".
 */

export type MarketplaceManifestKey = "M219" | "M218" | "M212" | "M213" | "M215";

export interface MarketplaceManifestEndpoint {
  readonly milestone: MarketplaceManifestKey;
  readonly title: string;
  readonly route: string;
  readonly expectedContract: string;
  readonly upstreamOnMain: boolean;
}

export const MARKETPLACE_MANIFEST_ENDPOINTS: readonly MarketplaceManifestEndpoint[] = Object.freeze([
  {
    milestone: "M212",
    title: "Compute Foundry Design Flywheel (Compute / Silicon Design Network)",
    route: "/api/v1/orchestrator/design-flywheel",
    expectedContract: "aethel.compute-foundry-design-flywheel/1",
    upstreamOnMain: true,
  },
  {
    milestone: "M215",
    title: "Workbench Commercial Utilization",
    route: "/api/v1/orchestrator/workbench-utilization",
    expectedContract: "aethel.workbench-commercial-utilization/1",
    upstreamOnMain: true,
  },
  {
    milestone: "M213",
    title: "Hugging Face Archive Root Topological Anchor",
    route: "/api/v1/orchestrator/hf-topological-anchor",
    expectedContract: "aethel.hf-topological-anchor/1",
    upstreamOnMain: true,
  },
  {
    milestone: "M218",
    title: "Portable Grok/Hy4 Topological Recursive self() & Endogenous ANT",
    route: "/api/v1/orchestrator/portable-grok-hy4-ant",
    expectedContract: "aethel.portable-grok-hy4-ant/1",
    upstreamOnMain: true,
  },
  {
    milestone: "M219",
    title: "Grok-Bot Orchestra for Global Clinical Error Reduction",
    route: "/api/v1/orchestrator/clinical-orchestra",
    expectedContract: "aethel.clinical-orchestra/1",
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
export const ORCHESTRA_VERTICAL = "CLINICAL_ERROR_REDUCTION" as const;

export const CPU_LIVE_PAIRED_BENCHMARK_METRIC =
  "Verified useful outcomes / Total compute cost" as const;

export const ANT_GATE_NON_OVERRIDE_INVARIANT =
  "ANT informs A; it never overrides M172 bit-exact parity or fail-closed acceptance gates" as const;

export const ANT_SCOPE_TAG = "COORDINATION_ARCHITECTURE_NOT_UNVERIFIED_SUPERINTELLIGENCE_CLAIM" as const;

export const MARKETPLACE_HONESTY_FOOTER =
  'CPU_LIVE sole live customer execution substrate · GPU/TPU NOT_AVAILABLE · Virtual Silicon SIMULATION_ONLY · 4D-SCP STUB_ONLY · Physical chip NOT_ESTABLISHED · Acquisition gate LOCKED (0 of 5) · Physical board "needs real board".';

export interface OrchestraStageView {
  readonly order: number;
  readonly stageId: "KNOW" | "KNOW_HOW" | "SHOW" | "DO";
  readonly botId: "know_sentinel" | "know_how_protocol" | "show_evidence" | "do_action_gate";
  readonly summary: string;
}

export const ORCHESTRA_STAGE_VIEWS: readonly OrchestraStageView[] = Object.freeze([
  {
    order: 1,
    stageId: "KNOW",
    botId: "know_sentinel",
    summary: "Ingests structured care-safety criteria, clinical-error taxonomy and verified reference guidelines; emits uncertainty flags.",
  },
  {
    order: 2,
    stageId: "KNOW_HOW",
    botId: "know_how_protocol",
    summary: "Maps differential verification protocols, escalation checklists and counterfactual safety checks.",
  },
  {
    order: 3,
    stageId: "SHOW",
    botId: "show_evidence",
    summary: "Constructs a reproducible, peer-reviewable evidence trace, Telemetry/Governance audit provenance and the M213 archive anchor reference.",
  },
  {
    order: 4,
    stageId: "DO",
    botId: "do_action_gate",
    summary: "Prepares a fail-closed clinician-gated action checklist and a marketplace-ready signed Evidence Pack; never auto-executes clinical orders.",
  },
]);

export const MARKETPLACE_SAFETY_BADGES: readonly string[] = Object.freeze([
  "NON-MEDICAL ADVICE",
  "EVIDENCE PACK ONLY",
  "CLINICIAN SIGN-OFF REQUIRED",
  "DISPLAY ONLY — ZERO SERVER WRITES",
]);

export interface PortableNamerView {
  readonly namerId: "grok_bot" | "grok_fast" | "hy4_deep";
  readonly role: string;
}

export const PORTABLE_NAMER_REGISTRY: readonly PortableNamerView[] = Object.freeze([
  { namerId: "grok_bot", role: "Default portable namer reference built into the stack" },
  { namerId: "grok_fast", role: "Fast-path portable namer reference" },
  { namerId: "hy4_deep", role: "Deep-reasoning portable namer reference" },
]);

export interface AntActorView {
  readonly actorId: string;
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

type ManifestState = "LOADING" | "LIVE" | "AWAITING_ROUTE" | "UNAVAILABLE";

interface ManifestProbe {
  readonly state: ManifestState;
  readonly httpStatus: number | null;
  readonly contract: string | null;
  readonly portableModelRefDigest: string | null;
  readonly archiveRootDigest: string | null;
  readonly evidencePackDigest: string | null;
}

type ProbeMap = Readonly<Record<string, ManifestProbe>>;

const EMPTY_DIGESTS = {
  portableModelRefDigest: null,
  archiveRootDigest: null,
  evidencePackDigest: null,
} as const;

const INITIAL_PROBES: ProbeMap = Object.freeze(
  Object.fromEntries(
    MARKETPLACE_MANIFEST_ENDPOINTS.map((endpoint) => [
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

async function probeEndpoint(endpoint: MarketplaceManifestEndpoint, signal?: AbortSignal): Promise<ManifestProbe> {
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
      portableModelRefDigest: findDigestField(body, ["portableModelRefDigest"]),
      archiveRootDigest: findDigestField(body, ["snapshotArchiveRootDigest", "archiveRootDigest"]),
      evidencePackDigest: findDigestField(body, ["marketplaceEvidencePackDigest", "evidencePackDigest", "packDigest"]),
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

export function MarketplaceOrchestraPanel() {
  const [probes, setProbes] = useState<ProbeMap>(INITIAL_PROBES);
  const [lastCheckedAt, setLastCheckedAt] = useState<string | null>(null);
  const [refreshing, setRefreshing] = useState(false);

  const runProbes = useCallback(async (signal?: AbortSignal): Promise<ProbeMap | null> => {
    const entries = await Promise.all(
      MARKETPLACE_MANIFEST_ENDPOINTS.map(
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

  const liveCount = MARKETPLACE_MANIFEST_ENDPOINTS.filter(
    (endpoint) => probes[endpoint.milestone]?.state === "LIVE"
  ).length;

  const p212 = probes.M212;
  const p215 = probes.M215;
  const p213 = probes.M213;
  const p218 = probes.M218;
  const p219 = probes.M219;

  const livePortableDigest = p218?.state === "LIVE" ? p218.portableModelRefDigest : null;
  const liveArchiveDigest =
    (p213?.state === "LIVE" ? p213.archiveRootDigest : null) ??
    (p218?.state === "LIVE" ? p218.archiveRootDigest : null) ??
    (p212?.state === "LIVE" ? p212.archiveRootDigest : null);
  const livePackDigest = p219?.state === "LIVE" ? p219.evidencePackDigest : null;

  return (
    <section
      data-marketplace-orchestra-panel
      className="mt-10 space-y-6 rounded-2xl border border-zinc-800 bg-zinc-900/60 p-6 text-left"
    >
      {/* Header */}
      <div className="flex flex-wrap items-start justify-between gap-4 border-b border-zinc-800 pb-4">
        <div className="max-w-3xl space-y-2">
          <p className="text-xs uppercase tracking-widest text-emerald-400">
            M221 · /marketplace Surface Wire · Peer-Visible · Read-Only
          </p>
          <h2 className="text-xl font-semibold">
            Orchestra Evidence Packs · Portable Grok/Hy4 Default Reference Registry · Endogenous ANT Workbench Network Effect
          </h2>
          <p className="text-sm leading-relaxed text-zinc-400">
            Display-only registry of the public orchestrator manifests behind the marketplace. This panel issues GET
            requests only, performs zero server writes, and never fabricates a live status, digest, revenue or
            performance figure.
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
          <span data-marketplace-orchestra-live-count className="font-mono text-[11px] text-zinc-400">
            {String(liveCount)} / {String(MARKETPLACE_MANIFEST_ENDPOINTS.length)} manifests LIVE
            {lastCheckedAt ? " · checked " + lastCheckedAt : ""}
          </span>
        </div>
      </div>

      {/* Manifest status strip */}
      <ul data-marketplace-orchestra-manifests className="grid gap-2 sm:grid-cols-2">
        {MARKETPLACE_MANIFEST_ENDPOINTS.map((endpoint) => {
          const probe = probes[endpoint.milestone];
          return (
            <li
              key={endpoint.milestone}
              className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-zinc-800 bg-black/30 px-3 py-2"
            >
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
            </li>
          );
        })}
      </ul>

      <div className="grid gap-4 lg:grid-cols-2">
        {/* 1. Commercial first vertical */}
        <div data-marketplace-compute-silicon className="rounded-xl border border-emerald-500/30 bg-black/30 p-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <p className="text-xs uppercase tracking-widest text-emerald-400">1 · Commercial First Vertical</p>
            <span className="rounded-full border border-emerald-500/40 bg-emerald-500/10 px-2 py-0.5 font-mono text-[11px] text-emerald-300">
              {FRONT_PAGE_COMMERCIAL_VERTICAL} · FRONT-PAGE OWNER
            </span>
          </div>
          <h3 className="mt-2 text-base font-semibold">Compute / Silicon Design Network (M212 + M215)</h3>
          <p className="mt-1 text-xs leading-relaxed text-zinc-400">
            The primary commercial vertical. Design Network provenance is verified through the M212 flywheel and M215
            Workbench commercial utilization handoff; results appear only as added evidence in proof and acceptance.
          </p>
          <dl className="mt-3 space-y-1.5 text-xs">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <dt className="text-zinc-400">M212 design-flywheel</dt>
              <dd><ProbeBadge probe={p212} /></dd>
            </div>
            <div className="flex flex-wrap items-center justify-between gap-2">
              <dt className="text-zinc-400">M215 workbench-utilization</dt>
              <dd><ProbeBadge probe={p215} /></dd>
            </div>
            <div>
              <dt className="text-zinc-400">CPU_LIVE paired-benchmark metric</dt>
              <dd className="font-mono text-[11px] text-zinc-200">{CPU_LIVE_PAIRED_BENCHMARK_METRIC}</dd>
            </div>
            <div>
              <dt className="text-zinc-400">Read-only archive root · {HF_ARCHIVE_DATASET} (M213)</dt>
              <dd className="font-mono text-[11px] text-zinc-200">
                {liveArchiveDigest ? shortDigest(liveArchiveDigest) + " (live)" : CANONICAL_ARCHIVE_ROOT_DIGEST.slice(0, 8) + "… (canonical reference)"}
              </dd>
            </div>
          </dl>
        </div>

        {/* 2. Global Clinical Error Reduction orchestra */}
        <div data-marketplace-orchestra-evidence-packs className="rounded-xl border border-zinc-800 bg-black/30 p-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <p className="text-xs uppercase tracking-widest text-sky-400">2 · Separated Vertical</p>
            <span className="rounded-full border border-sky-500/40 bg-sky-500/10 px-2 py-0.5 font-mono text-[11px] text-sky-300">
              {ORCHESTRA_VERTICAL}
            </span>
          </div>
          <h3 className="mt-2 text-base font-semibold">
            Global Clinical Error Reduction Orchestra Evidence Packs (Know → Know How → Show → Do, M219)
          </h3>
          <div className="mt-2 flex flex-wrap items-center gap-2">
            <span className="text-xs text-zinc-400">M219 clinical-orchestra</span>
            <ProbeBadge probe={p219} />
          </div>
          {p219?.state === "AWAITING_ROUTE" ? (
            <p className="mt-1 text-[11px] text-amber-200">
              Awaiting route activation — showing the deterministic read-only M219 contract summary.
            </p>
          ) : null}
          <ol className="mt-3 space-y-1.5">
            {ORCHESTRA_STAGE_VIEWS.map((stage, index) => (
              <li key={stage.stageId} className="text-xs leading-relaxed">
                <span className="font-mono text-[11px] text-zinc-500">{String(stage.order)}.</span>{" "}
                <span className="font-semibold text-zinc-200">{stage.stageId}</span>{" "}
                <span className="font-mono text-[11px] text-zinc-500">/ {stage.botId}</span>
                {index < ORCHESTRA_STAGE_VIEWS.length - 1 ? <span className="text-zinc-500"> →</span> : null}
                <span className="block text-zinc-400">{stage.summary}</span>
              </li>
            ))}
          </ol>
          <p className="mt-3 text-xs text-zinc-400">
            Horizontal Telemetry/Governance (M206) audit status:{" "}
            <span className="font-mono text-[11px] text-zinc-200">
              {p219?.state === "LIVE" ? "attached to LIVE signed Evidence Pack" : "contract: audit metadata attached per pack"}
            </span>
          </p>
          <p className="mt-1 text-xs text-zinc-400">
            Signed Evidence Pack digest:{" "}
            <span className="font-mono text-[11px] text-zinc-200">
              {livePackDigest ? shortDigest(livePackDigest) : "not published on this read (manifest lists packs only after a signed run)"}
            </span>
          </p>
          <div className="mt-3 flex flex-wrap gap-1.5">
            {MARKETPLACE_SAFETY_BADGES.map((badge) => (
              <span
                key={badge}
                className="rounded-full border border-amber-500/40 bg-amber-500/10 px-2 py-0.5 font-mono text-[10px] text-amber-200"
              >
                {badge}
              </span>
            ))}
          </div>
        </div>

        {/* 3. Portable Grok/Hy4 registry */}
        <div data-marketplace-portable-registry className="rounded-xl border border-zinc-800 bg-black/30 p-4">
          <p className="text-xs uppercase tracking-widest text-emerald-400">3 · Portable Model Reference Registry</p>
          <h3 className="mt-2 text-base font-semibold">
            Portable Grok / Hy4 Default Model Reference &amp; Recursive self() Registry (M218)
          </h3>
          <div className="mt-2 flex flex-wrap items-center gap-2">
            <span className="text-xs text-zinc-400">M218 portable-grok-hy4-ant</span>
            <ProbeBadge probe={p218} />
          </div>
          <ul className="mt-3 space-y-1.5">
            {PORTABLE_NAMER_REGISTRY.map((namer) => (
              <li key={namer.namerId} className="text-xs leading-relaxed">
                <span className="font-mono text-zinc-200">{namer.namerId}</span>
                {namer.namerId === "grok_bot" ? (
                  <span className="ml-1.5 rounded-full border border-emerald-500/40 px-1.5 font-mono text-[10px] text-emerald-300">
                    DEFAULT
                  </span>
                ) : null}
                <span className="block text-zinc-400">{namer.role}</span>
              </li>
            ))}
          </ul>
          <dl className="mt-3 space-y-1.5 text-xs">
            <div>
              <dt className="text-zinc-400">providerVendorLockIn</dt>
              <dd className="font-mono text-[11px] text-zinc-200">false</dd>
            </div>
            <div>
              <dt className="text-zinc-400">portableModelRefDigest</dt>
              <dd className="font-mono text-[11px] text-zinc-200">
                {livePortableDigest
                  ? shortDigest(livePortableDigest) + (livePortableDigest === CANONICAL_PORTABLE_MODEL_REF_DIGEST ? " (matches canonical)" : " (live)")
                  : CANONICAL_PORTABLE_MODEL_REF_DIGEST.slice(0, 8) + "… (canonical reference)"}
              </dd>
            </div>
            <div>
              <dt className="text-zinc-400">Anchored to M213 {HF_ARCHIVE_DATASET} + M214 CPU_LIVE recursive self() proof lineage</dt>
              <dd className="font-mono text-[11px] text-zinc-200">
                archive root {liveArchiveDigest ? shortDigest(liveArchiveDigest) + " (live)" : CANONICAL_ARCHIVE_ROOT_DIGEST.slice(0, 8) + "… (canonical reference)"}
              </dd>
            </div>
          </dl>
        </div>

        {/* 4. Endogenous ANT */}
        <div data-marketplace-ant-topology className="rounded-xl border border-zinc-800 bg-black/30 p-4">
          <p className="text-xs uppercase tracking-widest text-emerald-400">4 · Endogenous Actor Network Theory (5 actors)</p>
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
          <p className="mt-3 rounded-lg border border-zinc-800 bg-zinc-900/60 p-2 text-xs leading-relaxed text-zinc-200">
            {ANT_GATE_NON_OVERRIDE_INVARIANT}
          </p>
          <p className="mt-2 font-mono text-[11px] text-zinc-400">{ANT_SCOPE_TAG}</p>
        </div>
      </div>

      {/* Return navigation */}
      <div data-marketplace-orchestra-return-nav className="flex flex-wrap items-center gap-3 border-t border-zinc-800 pt-4">
        <Link
          href="/loop"
          className="inline-flex h-10 items-center rounded-full bg-emerald-600 px-5 text-sm font-medium text-white"
        >
          ← Return to /loop Orchestra &amp; ANT Surface
        </Link>
        <Link href="/workbench/network" className="text-sm text-zinc-300 underline">
          /workbench/network
        </Link>
        <Link href="/" className="text-sm text-zinc-300 underline">
          Compute / Silicon Commercial Entry
        </Link>
      </div>

      {/* Honesty footer */}
      <div
        data-marketplace-orchestra-honesty-footer
        className="rounded-xl border border-zinc-800 bg-black/40 px-4 py-3 font-mono text-xs leading-relaxed text-zinc-300"
      >
        {MARKETPLACE_HONESTY_FOOTER}
      </div>
    </section>
  );
}

export default MarketplaceOrchestraPanel;
