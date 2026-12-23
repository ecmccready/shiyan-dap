"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";

/**
 * M228 - /workbench/control Portable Grok/Hy4 & Gate-Non-Override Control
 * UI Surface (Pass 2, PR 7 of 10).
 *
 * Strictly display-only: issues read-only GET requests against public
 * orchestrator manifest routes (M223, M218, M225, M226). Never issues
 * POST/PUT/PATCH/DELETE, never mutates server state, never fabricates a live
 * status, digest or performance figure. Upstream routes that are not yet
 * merged degrade to a deterministic read-only contract summary marked
 * "Awaiting route activation".
 */

export type ControlManifestKey = "M223" | "M218" | "M225" | "M226";

export interface ControlManifestEndpoint {
  readonly milestone: ControlManifestKey;
  readonly title: string;
  readonly route: string;
  readonly expectedContract: string;
  readonly upstreamOnMain: boolean;
}

export const CONTROL_MANIFEST_ENDPOINTS: readonly ControlManifestEndpoint[] = Object.freeze([
  {
    milestone: "M223",
    title: "Portable Grok/Hy4 Drop-In Namer Parity & Fail-Closed Calibration Harness",
    route: "/api/v1/orchestrator/portable-model-parity",
    expectedContract: "aethel.portable-model-parity/1",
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

export const CONTROL_GATE_NON_OVERRIDE_INVARIANT =
  "ANT and portable namers inform A; they never override M172 bit-exact parity or fail-closed acceptance gates" as const;

export const ANT_SCOPE_TAG = "COORDINATION_ARCHITECTURE_NOT_UNVERIFIED_SUPERINTELLIGENCE_CLAIM" as const;

export const CALIBRATION_PARITY_POLICY =
  "Fail-closed calibration parity: every drop-in namer must report the identical canonical portable model reference digest and 100% M172 bit-exact parity on paired CPU_LIVE runs; calibration-error spread beyond the configured ceiling is rejected with CALIBRATION_DRIFT_REJECTED. Callers may only tighten the ceiling." as const;

export const CONTROL_HONESTY_FOOTER =
  'CPU_LIVE sole live customer execution substrate · GPU/TPU NOT_AVAILABLE · Virtual Silicon SIMULATION_ONLY · 4D-SCP STUB_ONLY · Physical chip NOT_ESTABLISHED · Acquisition gate LOCKED (0 of 5) · Physical board "needs real board".';

export interface PortableNamerView {
  readonly namerId: "grok_bot" | "grok_fast" | "hy4_deep";
  readonly isDefault: boolean;
  readonly summary: string;
}

export const PORTABLE_NAMER_VIEWS: readonly PortableNamerView[] = Object.freeze([
  {
    namerId: "grok_bot",
    isDefault: true,
    summary: "Default drop-in namer of y inside Control A; anchors the canonical portable model reference.",
  },
  {
    namerId: "grok_fast",
    isDefault: false,
    summary: "Drop-in alternative namer; must match the canonical portable model reference and M172 bit-exact oracle.",
  },
  {
    namerId: "hy4_deep",
    isDefault: false,
    summary: "Drop-in deep-reasoning namer; must match the canonical portable model reference and M172 bit-exact oracle.",
  },
]);

export interface ControlNavLink {
  readonly href: string;
  readonly label: string;
}

export const CONTROL_NAV_LINKS: readonly ControlNavLink[] = Object.freeze([
  { href: "/workbench/network", label: "/workbench/network" },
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
  readonly providerVendorLockIn: boolean | null;
}

type ProbeMap = Readonly<Record<string, ManifestProbe>>;

const EMPTY_FIELDS = {
  portableModelRefDigest: null,
  archiveRootDigest: null,
  wholeDigest: null,
  networkEffectDigest: null,
  providerVendorLockIn: null,
} as const;

const INITIAL_PROBES: ProbeMap = Object.freeze(
  Object.fromEntries(
    CONTROL_MANIFEST_ENDPOINTS.map((endpoint) => [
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

async function probeEndpoint(endpoint: ControlManifestEndpoint, signal?: AbortSignal): Promise<ManifestProbe> {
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
        findDigestField(body, ["portableModelRefDigest"]) ??
        findDigestField(body, ["canonicalPortableModelRefDigest"]),
      archiveRootDigest:
        findDigestField(body, ["snapshotArchiveRootDigest", "archiveRootDigest"]) ??
        findDigestField(body, ["canonicalArchiveRootDigest"]),
      wholeDigest: findDigestField(body, ["emergentWholeDigest", "wholeDigest", "emergentRecursiveSelfDigest"]),
      networkEffectDigest: findDigestField(body, ["networkEffectGraphDigest", "infusionDigest"]),
      providerVendorLockIn: findBooleanField(body, "providerVendorLockIn"),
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

function fallbackSummary(endpoint: ControlManifestEndpoint): string {
  switch (endpoint.milestone) {
    case "M223":
      return "Read-only contract summary: paired CPU_LIVE parity across grok_bot, grok_fast and hy4_deep with one canonical portable model reference and fail-closed calibration drift rejection; POST is fail-closed bearer-authenticated.";
    case "M218":
      return "Read-only contract summary: portable Grok/Hy4 default model reference anchored to the M213 archive root and the M214 CPU_LIVE recursive self().";
    case "M225":
      return "Read-only contract summary: composes Memory + Model + Marketplace + Workbench + Endogenous ANT into a signed EmergentRecursiveSelfCertificate; POST is fail-closed bearer-authenticated.";
    default:
      return "Read-only contract summary: infuses the emergent recursive self() into the 5-actor Endogenous ANT Workbench network-effect graph on CPU_LIVE; POST is fail-closed bearer-authenticated.";
  }
}

export function WorkbenchControlPortablePanel() {
  const [probes, setProbes] = useState<ProbeMap>(INITIAL_PROBES);
  const [lastCheckedAt, setLastCheckedAt] = useState<string | null>(null);
  const [refreshing, setRefreshing] = useState(false);

  const runProbes = useCallback(async (signal?: AbortSignal): Promise<ProbeMap | null> => {
    const entries = await Promise.all(
      CONTROL_MANIFEST_ENDPOINTS.map(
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

  const liveCount = CONTROL_MANIFEST_ENDPOINTS.filter(
    (endpoint) => probes[endpoint.milestone]?.state === "LIVE"
  ).length;

  const p223 = probes.M223;
  const p218 = probes.M218;
  const p225 = probes.M225;
  const p226 = probes.M226;

  const livePortableDigest =
    [p223, p218, p225, p226].map((p) => (p?.state === "LIVE" ? p.portableModelRefDigest : null)).find((d) => d !== null) ??
    null;
  const liveArchiveDigest =
    [p218, p223, p225, p226].map((p) => (p?.state === "LIVE" ? p.archiveRootDigest : null)).find((d) => d !== null) ??
    null;
  const liveVendorLockIn =
    [p223, p218].map((p) => (p?.state === "LIVE" ? p.providerVendorLockIn : null)).find((v) => v !== null) ?? null;
  const liveWholeDigest = p225?.state === "LIVE" ? p225.wholeDigest : null;
  const liveNetworkEffectDigest = p226?.state === "LIVE" ? p226.networkEffectDigest : null;

  return (
    <section
      data-workbench-control-portable-panel
      className="mt-10 space-y-6 rounded-3xl border border-zinc-800 bg-zinc-900/40 p-6 text-left"
    >
      {/* Header */}
      <div className="flex flex-wrap items-start justify-between gap-4 border-b border-zinc-800 pb-4">
        <div className="max-w-3xl space-y-2">
          <p className="text-xs uppercase tracking-widest text-emerald-400">
            M228 · /workbench/control Surface · Portable Grok/Hy4 · Gate-Non-Override · Read-Only
          </p>
          <h2 className="text-xl font-semibold">
            Control A · Portable Grok/Hy4 Drop-In Namers &amp; Gate-Non-Override Invariant
          </h2>
          <p className="text-sm leading-relaxed text-zinc-400">
            Display-only view of the public orchestrator manifests behind Control A&apos;s portable model reference.
            This panel issues GET requests only, performs zero server writes, and never fabricates a live status,
            digest or performance figure.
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
          <span data-workbench-control-portable-live-count className="font-mono text-[11px] text-zinc-400">
            {String(liveCount)} / {String(CONTROL_MANIFEST_ENDPOINTS.length)} manifests LIVE
            {lastCheckedAt ? " · checked " + lastCheckedAt : ""}
          </span>
        </div>
      </div>

      {/* Manifest status strip */}
      <ul data-workbench-control-portable-manifests className="grid gap-2 sm:grid-cols-2">
        {CONTROL_MANIFEST_ENDPOINTS.map((endpoint) => {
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
        {/* 1. Portable namers inside Control A */}
        <div data-workbench-control-portable-namers className="rounded-xl border border-emerald-500/30 bg-black/30 p-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <p className="text-xs uppercase tracking-widest text-emerald-400">1 · Control A Portable Namers</p>
            <span className="rounded-full border border-emerald-500/40 bg-emerald-500/10 px-2 py-0.5 font-mono text-[11px] text-emerald-300">
              DROP-IN · providerVendorLockIn: false
            </span>
          </div>
          <h3 className="mt-2 text-base font-semibold">grok_bot (default) · grok_fast · hy4_deep</h3>
          <ul className="mt-2 space-y-1.5">
            {PORTABLE_NAMER_VIEWS.map((namer) => (
              <li key={namer.namerId} className="text-xs leading-relaxed">
                <span className="font-mono font-semibold text-zinc-200">{namer.namerId}</span>{" "}
                {namer.isDefault ? (
                  <span className="rounded-full border border-emerald-500/40 px-1.5 py-0.5 font-mono text-[10px] text-emerald-300">
                    DEFAULT
                  </span>
                ) : (
                  <span className="rounded-full border border-zinc-700 px-1.5 py-0.5 font-mono text-[10px] text-zinc-400">
                    DROP-IN
                  </span>
                )}
                <span className="block text-zinc-400">{namer.summary}</span>
              </li>
            ))}
          </ul>
          <dl className="mt-3 space-y-1.5 text-xs">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <dt className="text-zinc-400">Zero vendor lock-in (providerVendorLockIn: false)</dt>
              <dd className="font-mono text-zinc-300">
                {liveVendorLockIn === null ? "contract: false" : "live: " + String(liveVendorLockIn)}
              </dd>
            </div>
            <div className="flex flex-wrap items-center justify-between gap-2">
              <dt className="text-zinc-400">M223 portable-model-parity</dt>
              <dd><ProbeBadge probe={p223} /></dd>
            </div>
          </dl>
          <p className="mt-3 rounded-lg border border-zinc-800 bg-zinc-900/60 p-2 text-xs leading-relaxed text-zinc-300">
            {CALIBRATION_PARITY_POLICY}
          </p>
        </div>

        {/* 2. Gate-non-override invariant */}
        <div data-workbench-control-gate-non-override className="rounded-xl border border-zinc-800 bg-black/30 p-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <p className="text-xs uppercase tracking-widest text-emerald-400">2 · Gate-Non-Override Invariant</p>
            <span className="rounded-full border border-zinc-700 px-2 py-0.5 font-mono text-[11px] text-zinc-300">
              gateNonOverrideInvariant: true
            </span>
          </div>
          <h3 className="mt-2 text-base font-semibold">M172 Bit-Exact Parity &amp; Fail-Closed Acceptance Stay Authoritative</h3>
          <p className="mt-3 rounded-lg border border-zinc-800 bg-zinc-900/60 p-2 text-xs leading-relaxed text-zinc-200">
            {CONTROL_GATE_NON_OVERRIDE_INVARIANT}
          </p>
          <dl className="mt-3 space-y-1.5 text-xs">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <dt className="text-zinc-400">M225 emergent-recursive-self (sum of the whole)</dt>
              <dd><ProbeBadge probe={p225} /></dd>
            </div>
            <div className="flex flex-wrap items-center justify-between gap-2">
              <dt className="text-zinc-400">emergentWholeDigest (live)</dt>
              <dd className="font-mono text-zinc-300" title={liveWholeDigest ?? undefined}>
                {liveWholeDigest ? shortDigest(liveWholeDigest) : "— (reported only by a live M225 response)"}
              </dd>
            </div>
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
          <p className="mt-3 font-mono text-[11px] text-zinc-400">{ANT_SCOPE_TAG}</p>
        </div>

        {/* 3. Canonical anchors */}
        <div data-workbench-control-canonical-anchors className="rounded-xl border border-zinc-800 bg-black/30 p-4">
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
              <dt className="text-zinc-400">{HF_ARCHIVE_DATASET} archive root digest (canonical, read-only)</dt>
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
          </dl>
        </div>

        {/* 4. Commercial first vertical */}
        <div data-workbench-control-compute-silicon className="rounded-xl border border-emerald-500/30 bg-black/30 p-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <p className="text-xs uppercase tracking-widest text-emerald-400">4 · Commercial First Vertical</p>
            <span className="rounded-full border border-emerald-500/40 bg-emerald-500/10 px-2 py-0.5 font-mono text-[11px] text-emerald-300">
              {FRONT_PAGE_COMMERCIAL_VERTICAL} · FRONT-PAGE OWNER
            </span>
          </div>
          <h3 className="mt-2 text-base font-semibold">Compute / Silicon</h3>
          <p className="mt-1 text-xs leading-relaxed text-zinc-400">
            Control A names y with a portable namer; the outcome is measured against the commercial first-vertical
            metric on paired CPU_LIVE runs. Portable-model results appear only as added evidence in proof and
            acceptance.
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
        data-workbench-control-portable-nav
        aria-label="Workbench end-to-end navigation"
        className="flex flex-wrap items-center gap-3 border-t border-zinc-800 pt-4 text-sm"
      >
        {CONTROL_NAV_LINKS.map((link) => (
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
        data-workbench-control-portable-honesty-footer
        className="rounded-xl border border-zinc-800 bg-black/40 px-4 py-3 font-mono text-xs leading-relaxed text-zinc-300"
      >
        {CONTROL_HONESTY_FOOTER}
      </div>
    </section>
  );
}

export default WorkbenchControlPortablePanel;
