"use client";

import { useCallback, useEffect, useState } from "react";
import type { ReactNode } from "react";
import Link from "next/link";

/**
 * M241 - /workbench/network Residual Virtual Chip UI/UX Infusion (Pass 2, PR 9 of 10).
 *
 * Strictly display-only. Issues read-only GET requests (cache: "no-store") against:
 *   - /api/v1/orchestrator/residual-virtual-chip?workload=<preset>      (M238, live on main)
 *   - /api/v1/orchestrator/residual-workbench-infusion?workload=<preset> (M240, may be unmerged)
 * Never issues POST/PUT/PATCH/DELETE, never mutates server state, never uses credentials, and
 * never fabricates a status, digest or metric: every number rendered is read from the live
 * JSON manifest. A route that is not yet merged degrades to "Awaiting route activation".
 * All residual virtual-chip results are SIMULATION_ONLY added evidence and are never mixed
 * into CPU_LIVE metrics.
 */

export type ResidualWorkloadPreset =
  | "default"
  | "compute-dense"
  | "memory-heavy"
  | "communication-heavy"
  | "verification-heavy"
  | "serial-small";

export const RESIDUAL_WORKLOAD_PRESETS: readonly ResidualWorkloadPreset[] = Object.freeze([
  "default",
  "compute-dense",
  "memory-heavy",
  "communication-heavy",
  "verification-heavy",
  "serial-small",
]);

export const RESIDUAL_VIRTUAL_CHIP_ROUTE = "/api/v1/orchestrator/residual-virtual-chip" as const;
export const RESIDUAL_WORKBENCH_INFUSION_ROUTE = "/api/v1/orchestrator/residual-workbench-infusion" as const;

/** Canonical read-only M213 deterministic archive root digest for shiyan-dap/founder-z. */
export const CANONICAL_ARCHIVE_ROOT_DIGEST =
  "33a3efb3e623931181386ff262fc2015826e5102952ca5a8544687c7508f1671" as const;

/** Canonical portable model reference digest (M218 model profile seal, grok_bot default). */
export const CANONICAL_PORTABLE_MODEL_REF_DIGEST =
  "8cd9f51c6a3da9da872acf4e84cab0e0f6c8e024eefed02e34fe62367c451a69" as const;

export const FRONT_PAGE_COMMERCIAL_VERTICAL = "COMPUTE_SILICON" as const;

export const SIMULATION_BANNER = "SIMULATION_ONLY · EVIDENCE_ONLY · NOT A PHYSICAL CHIP BENCHMARK" as const;

export const ANT_SCOPE_TAG = "COORDINATION_ARCHITECTURE_NOT_UNVERIFIED_SUPERINTELLIGENCE_CLAIM" as const;

export const RESIDUAL_HONESTY_FOOTER =
  'CPU_LIVE sole live customer execution substrate · GPU/TPU NOT_AVAILABLE · Virtual Silicon SIMULATION_ONLY · 4D-SCP STUB_ONLY · Physical chip NOT_ESTABLISHED · Acquisition gate LOCKED (0 of 5) · Physical board "needs real board".';

export interface ResidualNavLink {
  readonly href: string;
  readonly label: string;
}

export const RESIDUAL_NAV_LINKS: readonly ResidualNavLink[] = Object.freeze([
  { href: "/workbench", label: "/workbench" },
  { href: "/workbench/network", label: "/workbench/network" },
  { href: "/workbench/control", label: "/workbench/control" },
  { href: "/workbench/graph", label: "/workbench/graph" },
  { href: "/workbench/chain", label: "/workbench/chain" },
  { href: "/workbench/acceptance", label: "/workbench/acceptance" },
  { href: "/loop", label: "/loop" },
  { href: "/marketplace", label: "/marketplace" },
  { href: "/", label: "Compute / Silicon Commercial Entry" },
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

function counts(body: unknown, path: readonly string[]): string | null {
  const value = at(body, path);
  if (!isRecord(value)) return null;
  const parts = Object.entries(value)
    .filter((entry): entry is [string, number] => typeof entry[1] === "number")
    .map(([key, count]) => key + "=" + String(count));
  return parts.length > 0 ? parts.join(" · ") : null;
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

async function probeManifest(route: string, preset: ResidualWorkloadPreset, signal?: AbortSignal): Promise<ManifestProbe> {
  try {
    const response = await fetch(route + "?workload=" + encodeURIComponent(preset), {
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
      return "border-emerald-500/40 bg-emerald-500/10 text-emerald-300";
    case "AWAITING_ROUTE":
    case "REJECTED":
      return "border-amber-500/40 bg-amber-500/10 text-amber-200";
    case "UNAVAILABLE":
      return "border-rose-500/40 bg-rose-500/10 text-rose-200";
    default:
      return "border-zinc-700 bg-zinc-900/60 text-zinc-300";
  }
}

function StateBadge({ probe }: { readonly probe: ManifestProbe }) {
  return (
    <span className={"rounded-full border px-2 py-0.5 font-mono text-[11px] " + stateClass(probe.state)}>
      {stateLabel(probe)}
    </span>
  );
}

function Row({ label, value, mono = true }: { readonly label: string; readonly value: string; readonly mono?: boolean }) {
  return (
    <div className="flex items-start justify-between gap-3 border-b border-zinc-800/70 py-1.5 last:border-b-0">
      <dt className="text-[11px] leading-relaxed text-zinc-500">{label}</dt>
      <dd className={"text-right text-[11px] leading-relaxed text-zinc-200 " + (mono ? "font-mono" : "")}>{value}</dd>
    </div>
  );
}

function CardShell({
  marker,
  eyebrow,
  title,
  source,
  children,
}: {
  readonly marker: string;
  readonly eyebrow: string;
  readonly title: string;
  readonly source: string;
  readonly children: ReactNode;
}) {
  return (
    <article data-residual-card={marker} className="rounded-2xl border border-zinc-800 bg-black/30 p-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="text-[11px] uppercase tracking-widest text-emerald-400">{eyebrow}</p>
        <span className="rounded-full border border-zinc-700 px-2 py-0.5 font-mono text-[10px] text-zinc-400">
          {source}
        </span>
      </div>
      <h3 className="mt-1 text-base font-semibold">{title}</h3>
      <div className="mt-3">{children}</div>
    </article>
  );
}

function PendingNote({ text }: { readonly text: string }) {
  return <p className="text-xs leading-relaxed text-zinc-500">{text}</p>;
}

interface ActorRow {
  readonly actorId: string;
  readonly actorLabel: string;
  readonly sources: string;
  readonly overridesGate: string;
}

function actorRows(body: unknown): readonly ActorRow[] {
  const value = at(body, ["antActorInfusions"]);
  if (!Array.isArray(value)) return [];
  return value.filter(isRecord).map((actor) => ({
    actorId: typeof actor.actorId === "string" ? actor.actorId : "—",
    actorLabel: typeof actor.actorLabel === "string" ? actor.actorLabel : "—",
    sources: Array.isArray(actor.residualSources)
      ? actor.residualSources.filter((s): s is string => typeof s === "string").join(", ")
      : "—",
    overridesGate: typeof actor.overridesGate === "boolean" ? String(actor.overridesGate) : "—",
  }));
}

export function ResidualVirtualChipPanel() {
  const [preset, setPreset] = useState<ResidualWorkloadPreset>("default");
  const [chip, setChip] = useState<ManifestProbe>(LOADING_PROBE);
  const [infusion, setInfusion] = useState<ManifestProbe>(LOADING_PROBE);
  const [refreshing, setRefreshing] = useState(false);
  const [lastCheckedAt, setLastCheckedAt] = useState<string | null>(null);

  const fetchPair = useCallback(
    (target: ResidualWorkloadPreset, signal?: AbortSignal): Promise<readonly [ManifestProbe, ManifestProbe]> =>
      Promise.all([
        probeManifest(RESIDUAL_VIRTUAL_CHIP_ROUTE, target, signal),
        probeManifest(RESIDUAL_WORKBENCH_INFUSION_ROUTE, target, signal),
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
    void fetchPair(preset, controller.signal).then((pair) => {
      if (!controller.signal.aborted) applyPair(pair);
    });
    return () => controller.abort();
  }, [preset, fetchPair, applyPair]);

  const refresh = useCallback(async () => {
    setRefreshing(true);
    applyPair(await fetchPair(preset));
    setRefreshing(false);
  }, [fetchPair, applyPair, preset]);

  const chipLive = chip.state === "LIVE";
  const infusionLive = infusion.state === "LIVE";
  const chipBody = chipLive ? chip.body : null;
  const infusionBody = infusionLive ? infusion.body : null;

  const chipPreset = str(chipBody, ["workloadPreset", "workloadId"]);
  const infusionPreset = str(infusionBody, ["workloadPreset", "workloadId"]);
  const chipManifestSha = str(chipBody, ["manifestSha256"]);
  const infusionSha = str(infusionBody, ["infusionSha256"]);

  // M236 / M237 live inside the M240 infusion manifest; M238 may report them as PENDING_MERGE.
  const m238M236Status = str(chipBody, ["modules", "m236", "status"]);
  const m238M237Status = str(chipBody, ["modules", "m237", "status"]);

  const mixedIntoCpu =
    bool(chipBody, ["commercial", "virtualSiliconAnnex", "mixedIntoCpuLiveMetrics"]) ??
    bool(infusionBody, ["commercial", "virtualSiliconAnnex", "mixedIntoCpuLiveMetrics"]);

  const paretoStatus = str(chipBody, ["modules", "m235", "paretoStatus"]);
  const paretoEmpty = paretoStatus === "FEASIBLE_FRONT_EMPTY";

  const liveArchiveDigest = str(infusionBody, ["anchors", "memoryArchive", "archiveRootDigest"]);
  const livePortableDigest = str(infusionBody, ["anchors", "portableModel", "portableModelRefDigest"]);
  const actors = actorRows(infusionBody);

  return (
    <section
      data-residual-virtual-chip-panel
      className="mt-10 space-y-6 rounded-3xl border border-zinc-800 bg-zinc-900/40 p-6 text-left"
    >
      {/* Honesty banner */}
      <div
        data-residual-virtual-chip-banner
        className="rounded-xl border border-amber-500/40 bg-amber-500/10 px-4 py-3"
      >
        <p className="font-mono text-xs font-semibold tracking-wide text-amber-200">{SIMULATION_BANNER}</p>
        <p className="mt-1 text-xs leading-relaxed text-amber-100/80">
          Recursive Residual Virtual Chip telemetry is added evidence only. mixedIntoCpuLiveMetrics:{" "}
          <span className="font-mono">{chipLive || infusionLive ? fmtBool(mixedIntoCpu) : "false"}</span>. CPU_LIVE is the
          sole live customer execution substrate; nothing here is a measured hardware benchmark or a hardware advantage
          claim.
        </p>
      </div>

      {/* Header */}
      <div className="flex flex-wrap items-start justify-between gap-4 border-b border-zinc-800 pb-4">
        <div className="max-w-3xl space-y-2">
          <p className="text-xs uppercase tracking-widest text-emerald-400">
            M241 · /workbench/network Surface · Recursive Residual Virtual Chip · Read-Only
          </p>
          <h2 className="text-xl font-semibold">
            Residual Calibration · Tetrahedral Topology Warping · Pareto Frontier · Active Experiment Selection
          </h2>
          <p className="text-sm leading-relaxed text-zinc-400">
            Display-only view of the residual virtual-chip manifests (M233–M237) composed by M238 and infused into the
            5-actor Endogenous ANT network by M240. This panel issues GET requests only, performs zero server writes, and
            shows a metric only when a live manifest reports it.
          </p>
        </div>
        <button
          type="button"
          onClick={() => void refresh()}
          disabled={refreshing}
          className="h-9 rounded-full border border-zinc-700 px-4 text-xs disabled:opacity-60"
        >
          {refreshing ? "Refreshing…" : "Refresh manifests"}
        </button>
      </div>

      {/* Preset switcher */}
      <div data-residual-virtual-chip-presets className="space-y-2">
        <p className="text-[11px] uppercase tracking-widest text-zinc-500">Workload preset (11D workload state)</p>
        <div className="flex flex-wrap gap-2" role="group" aria-label="Residual virtual chip workload preset">
          {RESIDUAL_WORKLOAD_PRESETS.map((option) => (
            <button
              key={option}
              type="button"
              aria-pressed={option === preset}
              onClick={() => setPreset(option)}
              className={
                "rounded-full border px-3 py-1 font-mono text-xs " +
                (option === preset
                  ? "border-emerald-500/60 bg-emerald-500/15 text-emerald-200"
                  : "border-zinc-700 text-zinc-300 hover:border-zinc-500")
              }
            >
              {option}
            </button>
          ))}
        </div>
      </div>

      {/* Route status strip */}
      <ul data-residual-virtual-chip-routes className="grid gap-2 sm:grid-cols-2">
        <li className="rounded-xl border border-zinc-800 bg-black/30 px-3 py-2">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="min-w-0">
              <p className="text-xs font-semibold text-zinc-200">M238 · Recursive Residual Virtual Chip manifest</p>
              <p className="truncate font-mono text-[11px] text-zinc-500">
                GET {RESIDUAL_VIRTUAL_CHIP_ROUTE}?workload={preset}
              </p>
              <p className="truncate font-mono text-[11px] text-zinc-500">
                preset: {fmtText(chipPreset)} · manifestSha256: {shortDigest(chipManifestSha)}
              </p>
            </div>
            <StateBadge probe={chip} />
          </div>
        </li>
        <li className="rounded-xl border border-zinc-800 bg-black/30 px-3 py-2">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="min-w-0">
              <p className="text-xs font-semibold text-zinc-200">M240 · Residual Workbench network-effect infusion</p>
              <p className="truncate font-mono text-[11px] text-zinc-500">
                GET {RESIDUAL_WORKBENCH_INFUSION_ROUTE}?workload={preset}
              </p>
              <p className="truncate font-mono text-[11px] text-zinc-500">
                preset: {fmtText(infusionPreset)} · infusionSha256: {shortDigest(infusionSha)}
              </p>
            </div>
            <StateBadge probe={infusion} />
          </div>
          {infusion.state === "AWAITING_ROUTE" ? (
            <p className="mt-1.5 text-[11px] leading-relaxed text-zinc-500">
              Read-only contract summary: infuses M232–M237 residual evidence into the 5-actor Endogenous ANT graph with
              gateNonOverrideInvariant: true. Shown once the route is merged and deployed.
            </p>
          ) : null}
        </li>
      </ul>
      {lastCheckedAt ? (
        <p className="font-mono text-[11px] text-zinc-500">checked {lastCheckedAt}</p>
      ) : null}

      <div className="grid gap-4 lg:grid-cols-2">
        {/* 1. Residual calibration (M233) */}
        <CardShell
          marker="m233"
          eyebrow="M233 · Residual Calibration"
          title="Predicted vs measured residual correction"
          source={chipLive ? "M238 live" : stateLabel(chip)}
        >
          {chipLive ? (
            <dl>
              <Row label="Held-out gate" value={fmtText(str(chipBody, ["modules", "m233", "heldOutGateVerdict"]))} />
              <Row
                label="Held-out RMSE (reference → calibrated)"
                value={
                  fmt(num(chipBody, ["modules", "m233", "heldOutRmseReference"])) +
                  " → " +
                  fmt(num(chipBody, ["modules", "m233", "heldOutRmseCalibrated"]))
                }
              />
              <Row
                label="Risk-adjusted calibration advantage A"
                value={fmt(num(chipBody, ["modules", "m233", "riskAdjustedRelativeAdvantageA"]))}
              />
              <Row label="Advantage scope" value={fmtText(str(chipBody, ["modules", "m233", "advantageScope"]))} />
              <Row label="95% epistemic coverage" value={fmt(num(chipBody, ["modules", "m233", "coverage95"]))} />
              <Row label="Non-degradation rate" value={fmt(num(chipBody, ["modules", "m233", "nonDegradationRate"]))} />
              <Row label="Held-out disjoint" value={fmtBool(bool(chipBody, ["modules", "m233", "heldOutDisjoint"]))} />
              <Row label="Held-out count" value={fmt(num(chipBody, ["modules", "m233", "heldOutCount"]), 0)} />
              <Row
                label="Provenance (train)"
                value={fmtText(counts(chipBody, ["modules", "m233", "provenanceCounts", "train"]))}
              />
              <Row
                label="Provenance (held-out)"
                value={fmtText(counts(chipBody, ["modules", "m233", "provenanceCounts", "heldOut"]))}
              />
              <Row
                label="Recursive self() unified J (initial → final)"
                value={
                  fmtText(str(chipBody, ["modules", "m233", "recursiveSelfOnPreset", "status"])) +
                  " · " +
                  fmt(num(chipBody, ["modules", "m233", "recursiveSelfOnPreset", "initialUnifiedJ"])) +
                  " → " +
                  fmt(num(chipBody, ["modules", "m233", "recursiveSelfOnPreset", "finalUnifiedJ"]))
                }
              />
              <Row label="Competence" value={fmtText(str(chipBody, ["modules", "m233", "competenceLevel"]))} />
              <Row
                label="Epistemic σ shrinkage (M240)"
                value={
                  infusionLive
                    ? fmt(num(infusionBody, ["residualSources", "m233", "epistemicUncertainty", "meanPriorSigma"])) +
                      " → " +
                      fmt(num(infusionBody, ["residualSources", "m233", "epistemicUncertainty", "meanPosteriorSigma"])) +
                      " · points shrunk " +
                      fmt(num(infusionBody, ["residualSources", "m233", "epistemicUncertainty", "pointsShrunk"]), 0) +
                      "/" +
                      fmt(num(infusionBody, ["residualSources", "m233", "epistemicUncertainty", "heldOutPoints"]), 0)
                    : stateLabel(infusion)
                }
              />
            </dl>
          ) : (
            <PendingNote text={"M238 manifest " + stateLabel(chip) + "; no calibration metric is shown without a live manifest."} />
          )}
        </CardShell>

        {/* 2. Tetrahedral topology warping (M234) */}
        <CardShell
          marker="m234"
          eyebrow="M234 · Tetrahedral Topology Warping"
          title="Workload-aware K1 / K2 / K4 / K8 edge weights"
          source={chipLive ? "M238 live" : stateLabel(chip)}
        >
          {chipLive ? (
            <dl>
              <Row label="Top candidate" value={fmtText(str(chipBody, ["modules", "m234", "topCandidate", "candidate"]))} />
              <Row
                label="Top selection score · congestion"
                value={
                  fmt(num(chipBody, ["modules", "m234", "topCandidate", "selectionScore"])) +
                  " · " +
                  fmt(num(chipBody, ["modules", "m234", "topCandidate", "congestion"]))
                }
              />
              <Row label="bestConnected" value={fmtText(str(chipBody, ["modules", "m234", "bestConnected", "candidate"]))} />
              <Row
                label="bestConnected algebraic connectivity (Jacobi λ2)"
                value={fmt(num(chipBody, ["modules", "m234", "bestConnected", "algebraicConnectivity"]))}
              />
              <Row
                label="bestConnected spectral headroom · congestion"
                value={
                  fmt(num(chipBody, ["modules", "m234", "bestConnected", "spectralHeadroom"])) +
                  " · " +
                  fmt(num(chipBody, ["modules", "m234", "bestConnected", "congestion"]))
                }
              />
              <Row
                label="bestConnected warp expansion ratio"
                value={fmt(num(chipBody, ["modules", "m234", "bestConnected", "warpExpansionRatio"]))}
              />
              <Row label="Candidates ranked" value={fmt(num(chipBody, ["modules", "m234", "candidateCount"]), 0)} />
              <Row label="Top bottleneck axes" value={fmtList(strList(chipBody, ["modules", "m234", "topBottleneckAxes"]))} />
              <Row label="Top relief axes" value={fmtList(strList(chipBody, ["modules", "m234", "topReliefAxes"]))} />
              <Row
                label="bestConnected bottleneck axes"
                value={fmtList(strList(chipBody, ["modules", "m234", "bestConnectedBottleneckAxes"]))}
              />
            </dl>
          ) : (
            <PendingNote text={"M238 manifest " + stateLabel(chip) + "; no topology metric is shown without a live manifest."} />
          )}
        </CardShell>

        {/* 3. Constrained 5-objective Pareto frontier (M235) */}
        <CardShell
          marker="m235"
          eyebrow="M235 · Constrained 5-Objective Pareto Frontier"
          title="Latency · energy proxy · cost · throughput · verification"
          source={chipLive ? "M238 live" : stateLabel(chip)}
        >
          {chipLive ? (
            <dl>
              <Row label="Pareto status" value={fmtText(paretoStatus)} />
              <Row
                label="Feasible / total candidates"
                value={
                  fmt(num(chipBody, ["modules", "m235", "feasibleCount"]), 0) +
                  " / " +
                  fmt(num(chipBody, ["modules", "m235", "candidateCount"]), 0)
                }
              />
              {paretoEmpty ? (
                <Row
                  label="Fail-closed reasons"
                  value={fmtList(strList(chipBody, ["modules", "m235", "failClosedReasons"]))}
                />
              ) : (
                <>
                  <Row label="Rank-1 front" value={fmtList(strList(chipBody, ["modules", "m235", "rank1Front"]))} />
                  <Row label="Knee point" value={fmtText(str(chipBody, ["modules", "m235", "kneePointId"]))} />
                  <Row
                    label="Commercial-metric pick (throughput / computeCost)"
                    value={fmtText(str(chipBody, ["modules", "m235", "commercialSelectionId"]))}
                  />
                  <Row
                    label="Modeled useful outcome per cost (SIMULATION_ONLY)"
                    value={fmt(num(chipBody, ["modules", "m235", "commercialUsefulOutcomePerCost"]))}
                  />
                </>
              )}
              <Row label="Exact 5D hypervolume" value={fmt(num(chipBody, ["modules", "m235", "hypervolume"]), 10)} />
              <Row
                label="Non-bypassable verification overhead floor"
                value={fmt(num(chipBody, ["modules", "m235", "nonBypassableVerificationOverheadFloor"]))}
              />
              <Row
                label="Verification coverage hard floor"
                value={fmt(num(chipBody, ["modules", "m235", "verificationCoverageHardFloor"]))}
              />
              <Row
                label="Commercial metric label"
                value={fmtText(str(chipBody, ["modules", "m235", "commercialMetric"]))}
                mono={false}
              />
            </dl>
          ) : (
            <PendingNote text={"M238 manifest " + stateLabel(chip) + "; no Pareto metric is shown without a live manifest."} />
          )}
          {chipLive && paretoEmpty ? (
            <p className="mt-2 text-[11px] leading-relaxed text-amber-200">
              FEASIBLE_FRONT_EMPTY: every candidate violated at least one constraint for this preset, so the optimizer
              fails closed and selects nothing.
            </p>
          ) : null}
        </CardShell>

        {/* 4. Active experiment selection & 5-actor ANT infusion (M236/M237/M240) */}
        <CardShell
          marker="m236-m237-m240"
          eyebrow="M236 · M237 · M240 · Active Selection & 5-Actor ANT Infusion"
          title="Bayesian information gain · held-out validation · network infusion"
          source={infusionLive ? "M240 live" : stateLabel(infusion)}
        >
          {infusionLive ? (
            <>
              <dl>
                <Row
                  label="Information gain, active vs baseline (nats)"
                  value={
                    fmt(num(infusionBody, ["residualSources", "m236", "activeInfoGainNats"])) +
                    " vs " +
                    fmt(num(infusionBody, ["residualSources", "m236", "baselineInfoGainNats"]))
                  }
                />
                <Row
                  label="Information gain advantage (nats) · ratio"
                  value={
                    fmt(num(infusionBody, ["residualSources", "m236", "infoGainAdvantageNats"])) +
                    " · " +
                    fmt(num(infusionBody, ["residualSources", "m236", "informationGainRatio"]))
                  }
                />
                <Row
                  label="Active shrinks uncertainty faster"
                  value={fmtBool(bool(infusionBody, ["residualSources", "m236", "activeShrinksUncertaintyFaster"]))}
                />
                <Row
                  label="Active stop reason"
                  value={fmtText(str(infusionBody, ["residualSources", "m236", "activeStopReason"]))}
                />
                <Row
                  label="M237 independent held-out verdict"
                  value={fmtText(str(infusionBody, ["residualSources", "m237", "verdict"]))}
                />
                <Row
                  label="M237 competence stage"
                  value={fmtText(str(infusionBody, ["residualSources", "m237", "competenceStage"]))}
                />
                <Row
                  label="M237 families · held-out records · disjoint"
                  value={
                    fmt(num(infusionBody, ["residualSources", "m237", "familyCount"]), 0) +
                    " · " +
                    fmt(num(infusionBody, ["residualSources", "m237", "heldOutRecordCount"]), 0) +
                    " · " +
                    fmtBool(bool(infusionBody, ["residualSources", "m237", "disjoint"]))
                  }
                />
                <Row
                  label="M237 aggregate risk-adjusted advantage A"
                  value={fmt(num(infusionBody, ["residualSources", "m237", "aggregateRiskAdjustedRelativeAdvantageA"]))}
                />
                <Row
                  label="M237 worst family"
                  value={
                    fmtText(str(infusionBody, ["residualSources", "m237", "worstFamilyByAdvantageA"])) +
                    " · " +
                    fmt(num(infusionBody, ["residualSources", "m237", "worstFamilyAdvantageA"]))
                  }
                />
                <Row
                  label="M237 CPU_LIVE validation records"
                  value={fmt(num(infusionBody, ["residualSources", "m237", "liveCpuValidationCount"]), 0)}
                />
                <Row
                  label="5-actor ANT active residual pillars"
                  value={fmt(num(infusionBody, ["compoundingCoordinationTelemetry", "activeResidualPillars"]), 0)}
                />
                <Row
                  label="Infusion edges (SIMULATION_ONLY, not CPU_LIVE verified)"
                  value={fmt(num(infusionBody, ["compoundingCoordinationTelemetry", "infusionEdgeCount"]), 0)}
                />
                <Row
                  label="gateNonOverrideInvariant"
                  value={fmtBool(bool(infusionBody, ["compoundingCoordinationTelemetry", "gateNonOverrideInvariant"]))}
                />
                <Row
                  label="Coordination scope"
                  value={
                    str(infusionBody, ["compoundingCoordinationTelemetry", "coordinationFraming"]) ?? ANT_SCOPE_TAG
                  }
                />
                <Row
                  label="Archive root (canonical 33a3efb3…)"
                  value={shortDigest(CANONICAL_ARCHIVE_ROOT_DIGEST) + " · live " + shortDigest(liveArchiveDigest)}
                />
                <Row
                  label="Portable model ref (canonical 8cd9f51c…)"
                  value={shortDigest(CANONICAL_PORTABLE_MODEL_REF_DIGEST) + " · live " + shortDigest(livePortableDigest)}
                />
                <Row label="Live infusionSha256" value={shortDigest(infusionSha)} />
                <Row label="Live M238 manifestSha256" value={shortDigest(chipManifestSha)} />
              </dl>
              {actors.length > 0 ? (
                <ul className="mt-3 space-y-1">
                  {actors.map((actor) => (
                    <li
                      key={actor.actorId}
                      className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-zinc-800 px-2 py-1 font-mono text-[11px] text-zinc-300"
                    >
                      <span>{actor.actorLabel}</span>
                      <span className="text-zinc-500">
                        sources: {actor.sources} · overridesGate: {actor.overridesGate}
                      </span>
                    </li>
                  ))}
                </ul>
              ) : null}
            </>
          ) : (
            <dl>
              <Row label="M240 infusion route" value={stateLabel(infusion)} />
              <Row label="M238 slot for M236" value={fmtText(m238M236Status)} />
              <Row label="M238 slot for M237" value={fmtText(m238M237Status)} />
              <Row label="gateNonOverrideInvariant" value="true (declared invariant)" />
              <Row label="Coordination scope" value={ANT_SCOPE_TAG} />
              <Row label="Archive root (canonical 33a3efb3…)" value={shortDigest(CANONICAL_ARCHIVE_ROOT_DIGEST)} />
              <Row
                label="Portable model ref (canonical 8cd9f51c…)"
                value={shortDigest(CANONICAL_PORTABLE_MODEL_REF_DIGEST)}
              />
              <Row label="Live M238 manifestSha256" value={shortDigest(chipManifestSha)} />
            </dl>
          )}
        </CardShell>
      </div>

      {/* Commercial framing */}
      <div className="rounded-xl border border-emerald-500/30 bg-black/30 p-4">
        <p className="text-[11px] uppercase tracking-widest text-emerald-400">
          {FRONT_PAGE_COMMERCIAL_VERTICAL} · front-page owner
        </p>
        <p className="mt-2 text-xs leading-relaxed text-zinc-400">
          Residual virtual-chip results strengthen the customer pipeline only as added evidence in proof and acceptance.
          The commercial metric is computed strictly from paired CPU_LIVE runs:{" "}
          <span className="font-mono text-zinc-200">Verified useful outcomes / Total compute cost</span>.
        </p>
      </div>

      {/* End-to-end navigation */}
      <nav
        data-residual-virtual-chip-nav
        aria-label="Workbench end-to-end navigation"
        className="flex flex-wrap items-center gap-3 border-t border-zinc-800 pt-4 text-sm"
      >
        {RESIDUAL_NAV_LINKS.map((link) => (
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
        data-residual-virtual-chip-honesty-footer
        className="rounded-xl border border-zinc-800 bg-black/40 px-4 py-3 font-mono text-xs leading-relaxed text-zinc-300"
      >
        {RESIDUAL_HONESTY_FOOTER}
      </div>
    </section>
  );
}

export default ResidualVirtualChipPanel;
