"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";

/**
 * M220 - /loop Surface Wire: Grok-Bot Orchestra (Know -> Know How -> Show -> Do),
 * Portable Grok/Hy4 Recursive self() Reference & Endogenous ANT.
 *
 * Read-only: issues GET requests only against public orchestrator manifest routes.
 * Never issues POST/PUT/PATCH/DELETE, never mutates server state, never fabricates
 * a live status, digest, or metric. Upstream routes that are not yet merged degrade
 * to a deterministic read-only contract summary marked "Awaiting route activation".
 */

export interface LoopOrchestraManifestEndpoint {
  readonly milestone: "M218" | "M219" | "M213" | "M217";
  readonly title: string;
  readonly route: string;
  readonly expectedContract: string;
  readonly upstreamMerged: boolean;
}

export const LOOP_ORCHESTRA_MANIFEST_ENDPOINTS: readonly LoopOrchestraManifestEndpoint[] = Object.freeze([
  {
    milestone: "M218",
    title: "Portable Grok/Hy4 Topological Recursive self() & Endogenous ANT",
    route: "/api/v1/orchestrator/portable-grok-hy4-ant",
    expectedContract: "aethel.portable-grok-hy4-ant/1",
    upstreamMerged: false,
  },
  {
    milestone: "M219",
    title: "Grok-Bot Orchestra for Global Clinical Error Reduction",
    route: "/api/v1/orchestrator/clinical-orchestra",
    expectedContract: "aethel.clinical-orchestra/1",
    upstreamMerged: false,
  },
  {
    milestone: "M213",
    title: "Hugging Face Archive Root Topological Anchor",
    route: "/api/v1/orchestrator/hf-topological-anchor",
    expectedContract: "aethel.hf-topological-anchor/1",
    upstreamMerged: true,
  },
  {
    milestone: "M217",
    title: "Trajectory Readiness Gate",
    route: "/api/v1/orchestrator/trajectory-readiness",
    expectedContract: "aethel.trajectory-readiness-gate/1",
    upstreamMerged: true,
  },
]);

/** Canonical portable model reference digest (M218 model profile seal, grok_bot default). */
export const CANONICAL_PORTABLE_MODEL_REF_DIGEST =
  "8cd9f51c6a3da9da872acf4e84cab0e0f6c8e024eefed02e34fe62367c451a69" as const;

/** Canonical read-only M213 deterministic archive root digest for shiyan-dap/founder-z. */
export const CANONICAL_ARCHIVE_ROOT_DIGEST =
  "33a3efb3e623931181386ff262fc2015826e5102952ca5a8544687c7508f1671" as const;

export const HF_ARCHIVE_DATASET = "shiyan-dap/founder-z" as const;

export const ANT_GATE_NON_OVERRIDE_INVARIANT =
  "ANT informs A; it never overrides M172 bit-exact parity or fail-closed acceptance gates" as const;

export const ANT_SCOPE_TAG = "COORDINATION_ARCHITECTURE_NOT_UNVERIFIED_SUPERINTELLIGENCE_CLAIM" as const;

export const ORCHESTRA_VERTICAL = "CLINICAL_ERROR_REDUCTION" as const;
export const FRONT_PAGE_COMMERCIAL_VERTICAL = "COMPUTE_SILICON" as const;

export const LOOP_ORCHESTRA_HONESTY_FOOTER =
  'CPU_LIVE sole customer execution substrate · GPU/TPU NOT_AVAILABLE · Virtual Silicon SIMULATION_ONLY · 4D-SCP STUB_ONLY · Physical chip NOT_ESTABLISHED · Acquisition gate LOCKED (0 of 5) · Physical board "needs real board".';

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
    summary: "Ingests structured case-safety criteria, clinical-error taxonomy and verified reference guidelines; emits uncertainty flags.",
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
    summary: "Constructs a reproducible, peer-reviewable evidence trace, audit provenance and the M213 archive anchor reference.",
  },
  {
    order: 4,
    stageId: "DO",
    botId: "do_action_gate",
    summary: "Prepares a fail-closed clinician-gated action checklist and a marketplace-ready signed Evidence Pack; never auto-executes clinical orders.",
  },
]);

export const ORCHESTRA_SAFETY_BADGES: readonly string[] = Object.freeze([
  "NON-MEDICAL ADVICE",
  "EVIDENCE PACK ONLY",
  "CLINICIAN SIGN-OFF REQUIRED",
  "COMPUTE/SILICON REMAINS FRONT-PAGE VERTICAL",
]);

export const PORTABLE_NAMER_FAMILY: readonly string[] = Object.freeze(["grok_bot", "grok_fast", "hy4_deep"]);

export interface AntActorView {
  readonly actorId: string;
  readonly label: string;
  readonly role: string;
}

export const ANT_ACTOR_VIEWS: readonly AntActorView[] = Object.freeze([
  { actorId: "CONTROL_A", label: "Control A", role: "Orchestrator namer of y using the portable Grok/Hy4 model reference" },
  { actorId: "ACTOR_NETWORK_N", label: "Actor Network N", role: "Endogenous graph of actors, edges and missing-edge proposals (context, not a controller)" },
  { actorId: "WORKBENCH_B", label: "Workbench B", role: "Paired CPU_LIVE execution and M172 bit-exact oracle" },
  { actorId: "MEMORY_ARCHIVE_M", label: "Memory Archive M", role: "M202 SQL + M211 zero-leakage experience pool + shiyan-dap/founder-z" },
  { actorId: "MARKETPLACE_REGISTRY_K", label: "Marketplace Registry K", role: "M212 Design Network provenance" },
]);

type ManifestState = "LOADING" | "LIVE" | "AWAITING_ROUTE" | "UNAVAILABLE";

interface ManifestProbe {
  readonly state: ManifestState;
  readonly httpStatus: number | null;
  readonly contract: string | null;
  readonly portableModelRefDigest: string | null;
  readonly archiveRootDigest: string | null;
}

type ProbeMap = Readonly<Record<string, ManifestProbe>>;

const INITIAL_PROBES: ProbeMap = Object.freeze(
  Object.fromEntries(
    LOOP_ORCHESTRA_MANIFEST_ENDPOINTS.map((endpoint) => [
      endpoint.milestone,
      {
        state: "LOADING",
        httpStatus: null,
        contract: null,
        portableModelRefDigest: null,
        archiveRootDigest: null,
      } satisfies ManifestProbe,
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
  if (depth > 6 || !isRecord(body)) {
    if (depth > 6 || !Array.isArray(body)) return null;
    for (const item of body) {
      const found = findStringField(item, key, depth + 1);
      if (found) return found;
    }
    return null;
  }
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

async function probeEndpoint(endpoint: LoopOrchestraManifestEndpoint, signal?: AbortSignal): Promise<ManifestProbe> {
  const empty = { portableModelRefDigest: null, archiveRootDigest: null };
  try {
    const response = await fetch(endpoint.route, { method: "GET", cache: "no-store", signal });
    if (response.status === 404) {
      return { state: "AWAITING_ROUTE", httpStatus: 404, contract: null, ...empty };
    }
    if (!response.ok) {
      return { state: "UNAVAILABLE", httpStatus: response.status, contract: null, ...empty };
    }
    const body: unknown = await response.json().catch(() => null);
    const contract = findStringField(body, "contract") ?? response.headers.get("X-Aethel-Contract");
    return {
      state: "LIVE",
      httpStatus: response.status,
      contract,
      portableModelRefDigest: findDigestField(body, ["portableModelRefDigest"]),
      archiveRootDigest: findDigestField(body, ["snapshotArchiveRootDigest", "archiveRootDigest"]),
    };
  } catch {
    if (signal?.aborted) return { state: "LOADING", httpStatus: null, contract: null, ...empty };
    return { state: "UNAVAILABLE", httpStatus: null, contract: null, ...empty };
  }
}

function badgeText(probe: ManifestProbe): string {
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

function badgeClass(state: ManifestState): string {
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

export function LoopOrchestraAntPanel() {
  const [probes, setProbes] = useState<ProbeMap>(INITIAL_PROBES);
  const [lastCheckedAt, setLastCheckedAt] = useState<string | null>(null);
  const [refreshing, setRefreshing] = useState(false);

  const runProbes = useCallback(async (signal?: AbortSignal): Promise<ProbeMap | null> => {
    const entries = await Promise.all(
      LOOP_ORCHESTRA_MANIFEST_ENDPOINTS.map(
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

  const liveCount = LOOP_ORCHESTRA_MANIFEST_ENDPOINTS.filter(
    (endpoint) => probes[endpoint.milestone]?.state === "LIVE"
  ).length;

  const m218 = probes.M218;
  const m213 = probes.M213;
  const livePortableDigest = m218?.state === "LIVE" ? m218.portableModelRefDigest : null;
  const liveArchiveDigest =
    (m213?.state === "LIVE" ? m213.archiveRootDigest : null) ??
    (m218?.state === "LIVE" ? m218.archiveRootDigest : null);

  return (
    <section
      data-loop-orchestra-ant-panel
      className="mt-10 space-y-6 rounded-2xl border border-zinc-800 bg-zinc-900/60 p-6"
    >
      {/* Header */}
      <div className="flex flex-wrap items-start justify-between gap-4 border-b border-zinc-800 pb-4">
        <div className="max-w-3xl space-y-2">
          <p className="text-xs uppercase tracking-widest text-emerald-400">
            M220 · /loop Surface Wire · Read-Only
          </p>
          <h2 className="text-xl font-semibold">
            Grok-Bot Orchestra (Know → Know How → Show → Do) · Portable Grok/Hy4 Recursive self() · Endogenous ANT
          </h2>
          <p className="text-sm leading-relaxed text-zinc-400">
            Read-only view of the public orchestrator manifests behind the loop. This panel issues GET requests only,
            never writes to the server, and never fabricates a live status, digest, or metric.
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
          <span data-loop-orchestra-live-count className="font-mono text-[11px] text-zinc-400">
            {String(liveCount)} / {String(LOOP_ORCHESTRA_MANIFEST_ENDPOINTS.length)} manifests LIVE
            {lastCheckedAt ? " · checked " + lastCheckedAt : ""}
          </span>
        </div>
      </div>

      {/* Live manifest hydration */}
      <div data-loop-orchestra-manifests className="space-y-3">
        <p className="text-xs uppercase tracking-widest text-emerald-400">Live Read-Only Manifest Hydration</p>
        <div className="grid gap-3 md:grid-cols-2">
          {LOOP_ORCHESTRA_MANIFEST_ENDPOINTS.map((endpoint) => {
            const probe = probes[endpoint.milestone] ?? INITIAL_PROBES[endpoint.milestone];
            return (
              <div key={endpoint.milestone} className="rounded-xl border border-zinc-800 bg-black/40 p-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="font-mono text-xs text-zinc-300">
                    {endpoint.milestone} · {endpoint.title}
                  </span>
                  <span className={"rounded-full border px-2 py-0.5 font-mono text-[11px] " + badgeClass(probe.state)}>
                    {badgeText(probe)}
                  </span>
                </div>
                <p className="mt-2 break-all font-mono text-[11px] text-zinc-500">GET {endpoint.route}</p>
                {probe.state === "LIVE" ? (
                  <p className="mt-1 font-mono text-[11px] text-zinc-300">
                    contract: {probe.contract ?? endpoint.expectedContract}
                    {probe.portableModelRefDigest ? " · portableModelRefDigest " + shortDigest(probe.portableModelRefDigest) : ""}
                    {probe.archiveRootDigest ? " · archiveRootDigest " + shortDigest(probe.archiveRootDigest) : ""}
                  </p>
                ) : probe.state === "AWAITING_ROUTE" ? (
                  <p className="mt-1 text-[11px] leading-relaxed text-amber-200/90">
                    Awaiting route activation — showing the deterministic read-only contract summary (
                    {endpoint.expectedContract}) until this upstream route is merged.
                  </p>
                ) : probe.state === "UNAVAILABLE" ? (
                  <p className="mt-1 text-[11px] leading-relaxed text-zinc-400">
                    Manifest unavailable — deterministic read-only contract summary ({endpoint.expectedContract}) shown.
                  </p>
                ) : (
                  <p className="mt-1 text-[11px] text-zinc-500">Checking read-only manifest…</p>
                )}
              </div>
            );
          })}
        </div>
      </div>

      {/* 4-stage orchestra strip */}
      <div data-loop-orchestra-stage-strip className="space-y-3">
        <div className="flex flex-wrap items-center gap-2">
          <p className="text-xs uppercase tracking-widest text-emerald-400">
            Grok-Bot Orchestra · Know → Know How → Show → Do
          </p>
          <span className="rounded-full border border-zinc-700 px-2 py-0.5 font-mono text-[11px] text-zinc-300">
            Isolated vertical · {ORCHESTRA_VERTICAL}
          </span>
        </div>
        <div className="flex flex-wrap gap-2">
          {ORCHESTRA_SAFETY_BADGES.map((badge) => (
            <span
              key={badge}
              className="rounded-full border border-amber-500/40 bg-amber-500/10 px-2.5 py-0.5 font-mono text-[11px] text-amber-200"
            >
              {badge}
            </span>
          ))}
        </div>
        <ol className="grid gap-3 md:grid-cols-4">
          {ORCHESTRA_STAGE_VIEWS.map((stage) => (
            <li key={stage.stageId} className="rounded-xl border border-zinc-800 bg-black/40 p-4">
              <p className="font-mono text-[11px] text-zinc-500">Stage {String(stage.order)}</p>
              <p className="mt-1 font-semibold text-emerald-300">{stage.stageId}</p>
              <p className="font-mono text-xs text-zinc-300">{stage.botId}</p>
              <p className="mt-2 text-xs leading-relaxed text-zinc-400">{stage.summary}</p>
            </li>
          ))}
        </ol>
        <p className="text-xs leading-relaxed text-zinc-500">
          Global Clinical Error Reduction (Medicare / Care-Safety Vertical) is an isolated vertical. Decision-support
          evidence only — not medical advice; a qualified human clinician must review and sign off before any care action.
          Front-page commercial first vertical: {FRONT_PAGE_COMMERCIAL_VERTICAL}.
        </p>
      </div>

      {/* Portable Grok/Hy4 recursive self() + endogenous ANT */}
      <div data-loop-orchestra-portable-ant className="grid gap-3 md:grid-cols-2">
        <div className="rounded-xl border border-zinc-800 bg-black/40 p-4">
          <p className="text-xs uppercase tracking-widest text-emerald-400">
            Portable Grok/Hy4 Recursive self() Reference
          </p>
          <div className="mt-2 flex flex-wrap gap-2">
            {PORTABLE_NAMER_FAMILY.map((namer) => (
              <span key={namer} className="rounded-full border border-zinc-700 px-2.5 py-0.5 font-mono text-[11px] text-zinc-200">
                {namer}
                {namer === "grok_bot" ? " · default" : ""}
              </span>
            ))}
          </div>
          <p className="mt-2 text-xs leading-relaxed text-zinc-400">
            Grok / Hy4 / Grok Bot are interchangeable, model-portable namers of y inside Control A — zero vendor lock-in.
          </p>
          <dl className="mt-3 space-y-2 font-mono text-[11px]">
            <div>
              <dt className="text-zinc-500">
                portableModelRefDigest {livePortableDigest ? "(verified from live M218 manifest)" : "(canonical M218 contract reference)"}
              </dt>
              <dd className="break-all text-zinc-200">{livePortableDigest ?? CANONICAL_PORTABLE_MODEL_REF_DIGEST}</dd>
            </div>
            <div>
              <dt className="text-zinc-500">
                M213 {HF_ARCHIVE_DATASET} archive root (read-only){" "}
                {liveArchiveDigest ? "(verified from live manifest)" : "(canonical M213 contract reference)"}
              </dt>
              <dd className="break-all text-zinc-200">{liveArchiveDigest ?? CANONICAL_ARCHIVE_ROOT_DIGEST}</dd>
            </div>
          </dl>
        </div>
        <div className="rounded-xl border border-zinc-800 bg-black/40 p-4">
          <p className="text-xs uppercase tracking-widest text-emerald-400">Endogenous Actor Network Theory (5 actors)</p>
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

      {/* Marketplace handoff */}
      <div data-loop-orchestra-marketplace-handoff className="flex flex-wrap items-center gap-3 border-t border-zinc-800 pt-4">
        <Link
          href="/marketplace"
          className="inline-flex h-10 items-center rounded-full bg-emerald-600 px-5 text-sm font-medium text-white"
        >
          Inspect Orchestra Evidence Packs &amp; Portable Grok/Hy4 Registry in Marketplace →
        </Link>
        <Link href="/workbench/network" className="text-sm text-zinc-300 underline">
          /workbench/network
        </Link>
        <Link href="/" className="text-sm text-zinc-300 underline">
          Compute / Silicon home
        </Link>
      </div>

      {/* Honesty footer */}
      <div
        data-loop-orchestra-honesty-footer
        className="rounded-xl border border-zinc-800 bg-black/40 px-4 py-3 font-mono text-xs leading-relaxed text-zinc-300"
      >
        {LOOP_ORCHESTRA_HONESTY_FOOTER}
      </div>
    </section>
  );
}

export default LoopOrchestraAntPanel;
