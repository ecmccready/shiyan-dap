"use client";

import { useCallback, useEffect, useState } from "react";
import type { ReactNode } from "react";
import Link from "next/link";

/**
 * M251 - /loop Recursive Self-Improvement & Residual Active-Learning UI Polish (Pass 2, PR 9 of 10).
 *
 * Strictly display-only. On mount, and whenever the workload preset changes, it issues read-only
 * GET requests (cache: "no-store") against:
 *   - /api/v1/orchestrator/residual-virtual-chip?workload=<preset>                   (M238, live on main)
 *   - /api/v1/orchestrator/residual-drift-guardrail?workload=<preset>&driftStress=0  (M247, live on main)
 *   - /api/v1/orchestrator/residual-workbench-infusion?workload=<preset>             (M240, live on main;
 *     the only live manifest that carries the M236 active-learning telemetry, because the M238 composer
 *     still reports the M236 slot as PENDING_MERGE)
 * It never issues POST/PUT/PATCH/DELETE, never mutates server state, never uses credentials and never
 * fabricates a verdict, digest or metric: every number rendered is read from the live JSON manifests.
 * A route that cannot be reached degrades to an honest unavailable state.
 *
 * The 4-stage recursive residual loop (M233 calibration -> M234 topology warping -> M236 Bayesian active
 * experiment selection -> M246/M247 drift guardrail) is SIMULATION_ONLY added evidence (evidenceOnly: true).
 * It can never override a failing CPU_LIVE commercial gate (gateNonOverrideInvariant: true).
 */

export const RESIDUAL_VIRTUAL_CHIP_ROUTE = "/api/v1/orchestrator/residual-virtual-chip" as const;
export const RESIDUAL_DRIFT_GUARDRAIL_ROUTE = "/api/v1/orchestrator/residual-drift-guardrail" as const;
export const RESIDUAL_WORKBENCH_INFUSION_ROUTE = "/api/v1/orchestrator/residual-workbench-infusion" as const;

export const LOOP_WORKLOAD_PRESETS = [
  "default",
  "compute-dense",
  "memory-heavy",
  "communication-heavy",
  "verification-heavy",
  "serial-small",
] as const;
export type LoopWorkloadPreset = (typeof LOOP_WORKLOAD_PRESETS)[number];

export const LOOP_NOMINAL_DRIFT_STRESS = 0 as const;

export const CORE_COMMERCIAL_METRIC = "Verified useful outcomes / Total compute cost" as const;

export const GATE_NON_OVERRIDE_STATEMENT =
  "Virtual Silicon residual-loop evidence can never override a failing CPU_LIVE commercial gate." as const;

/** Canonical read-only M213 deterministic archive root digest for shiyan-dap/founder-z. */
export const CANONICAL_ARCHIVE_ROOT_DIGEST =
  "33a3efb3e623931181386ff262fc2015826e5102952ca5a8544687c7508f1671" as const;

/** Canonical portable model reference digest (M218 model profile seal, grok_bot default). */
export const CANONICAL_PORTABLE_MODEL_REF_DIGEST =
  "8cd9f51c6a3da9da872acf4e84cab0e0f6c8e024eefed02e34fe62367c451a69" as const;

export const LOOP_LANE_BANNER = "SIMULATION_ONLY · EVIDENCE_ONLY · RECURSIVE RESIDUAL LOOP TELEMETRY" as const;

export const LOOP_HONESTY_FOOTER =
  'CPU_LIVE sole live customer execution substrate · GPU/TPU NOT_AVAILABLE · Virtual Silicon SIMULATION_ONLY (CELL → CLUSTER → GLOBAL, evidenceOnly: true) · 4D-SCP STUB_ONLY · Physical chip NOT_ESTABLISHED · Acquisition gate LOCKED (0 of 5) · Physical board "needs real board".';

export interface LoopNavLink {
  readonly href: string;
  readonly label: string;
}

export const LOOP_NAV_LINKS: readonly LoopNavLink[] = Object.freeze([
  { href: "/", label: "Compute / Silicon Commercial Entry" },
  { href: "/workbench", label: "/workbench" },
  { href: "/workbench/network", label: "/workbench/network" },
  { href: "/workbench/proof", label: "/workbench/proof" },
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

function fmt(value: number | null, digits = 4): string {
  if (value === null) return "—";
  if (Number.isInteger(value)) return String(value);
  return value.toFixed(digits);
}

function fmtPct(value: number | null): string {
  if (value === null) return "—";
  return (value * 100).toFixed(2) + "%";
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
  return live === canonical ? live + " · matches canonical" : live + " · MISMATCH (fail-closed)";
}

function scaleTopology(scale: string | null, topology: number | null): string {
  if (scale === null || topology === null) return "—";
  return scale + "/K" + String(topology);
}

async function probeManifest(url: string, signal?: AbortSignal): Promise<ManifestProbe> {
  try {
    const response = await fetch(url, {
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
      return "border-zinc-800 bg-zinc-900/60 text-zinc-400";
  }
}

function StateBadge({ probe }: { readonly probe: ManifestProbe }) {
  return (
    <span className={"rounded-full border px-2 py-0.5 font-mono text-[11px] " + stateClass(probe.state)}>
      {stateLabel(probe)}
    </span>
  );
}

function driftVerdictClass(verdict: string | null): string {
  if (verdict === "NOMINAL_CALIBRATED") return "border-emerald-500/40 bg-emerald-500/10 text-emerald-300";
  if (verdict === "CAUTION_MONITORING") return "border-amber-500/40 bg-amber-500/10 text-amber-200";
  if (verdict === "FALLBACK_TO_UNWARPED_BASELINE") return "border-rose-500/40 bg-rose-500/10 text-rose-200";
  return "border-zinc-800 bg-zinc-900/60 text-zinc-400";
}

function gateVerdictClass(verdict: string | null): string {
  if (verdict === "PASS") return "border-emerald-500/40 bg-emerald-500/10 text-emerald-300";
  if (verdict === "FAIL") return "border-rose-500/40 bg-rose-500/10 text-rose-200";
  return "border-zinc-800 bg-zinc-900/60 text-zinc-400";
}

function Row({ label, value }: { readonly label: string; readonly value: string }) {
  return (
    <div className="flex items-start justify-between gap-3 border-b border-zinc-800 py-1.5 last:border-b-0">
      <dt className="text-[11px] leading-relaxed text-zinc-500">{label}</dt>
      <dd className="break-all text-right font-mono text-[11px] leading-relaxed text-zinc-100">{value}</dd>
    </div>
  );
}

function StageCard({
  marker,
  stage,
  eyebrow,
  title,
  source,
  badge,
  children,
}: {
  readonly marker: string;
  readonly stage: string;
  readonly eyebrow: string;
  readonly title: string;
  readonly source: string;
  readonly badge?: ReactNode;
  readonly children: ReactNode;
}) {
  return (
    <article data-residual-loop-stage={marker} className="rounded-2xl border border-zinc-800 bg-zinc-900/60 p-5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="font-mono text-[11px] uppercase tracking-[0.18em] text-emerald-400">
          {stage} · {eyebrow}
        </p>
        <div className="flex flex-wrap items-center gap-2">
          <span className="rounded-full border border-zinc-700 px-2 py-0.5 font-mono text-[10px] text-zinc-400">
            {source}
          </span>
          {badge}
        </div>
      </div>
      <h3 className="mt-1.5 text-base font-semibold text-white">{title}</h3>
      <div className="mt-3">{children}</div>
    </article>
  );
}

type ProbeTriple = readonly [ManifestProbe, ManifestProbe, ManifestProbe];

export function ResidualLoopTelemetryPanel() {
  const [preset, setPreset] = useState<LoopWorkloadPreset>("default");
  const [chip, setChip] = useState<ManifestProbe>(LOADING_PROBE);
  const [drift, setDrift] = useState<ManifestProbe>(LOADING_PROBE);
  const [infusion, setInfusion] = useState<ManifestProbe>(LOADING_PROBE);
  const [refreshing, setRefreshing] = useState(false);
  const [lastCheckedAt, setLastCheckedAt] = useState<string | null>(null);

  const fetchTriple = useCallback(
    (signal?: AbortSignal): Promise<ProbeTriple> => {
      const workload = encodeURIComponent(preset);
      return Promise.all([
        probeManifest(RESIDUAL_VIRTUAL_CHIP_ROUTE + "?workload=" + workload, signal),
        probeManifest(
          RESIDUAL_DRIFT_GUARDRAIL_ROUTE +
            "?workload=" +
            workload +
            "&driftStress=" +
            String(LOOP_NOMINAL_DRIFT_STRESS),
          signal
        ),
        probeManifest(RESIDUAL_WORKBENCH_INFUSION_ROUTE + "?workload=" + workload, signal),
      ]);
    },
    [preset]
  );

  const applyTriple = useCallback((triple: ProbeTriple) => {
    setChip(triple[0]);
    setDrift(triple[1]);
    setInfusion(triple[2]);
    setLastCheckedAt(new Date().toISOString());
  }, []);

  useEffect(() => {
    const controller = new AbortController();
    void fetchTriple(controller.signal).then((triple) => {
      if (!controller.signal.aborted) applyTriple(triple);
    });
    return () => controller.abort();
  }, [fetchTriple, applyTriple]);

  const refresh = useCallback(async () => {
    setRefreshing(true);
    applyTriple(await fetchTriple());
    setRefreshing(false);
  }, [fetchTriple, applyTriple]);

  const chipLive = chip.state === "LIVE";
  const driftLive = drift.state === "LIVE";
  const infusionLive = infusion.state === "LIVE";
  const chipBody = chipLive ? chip.body : null;
  const driftBody = driftLive ? drift.body : null;
  const infusionBody = infusionLive ? infusion.body : null;

  // Stage 1 - M233 residual calibration (M238 manifest, cross-checked with M247 live baseline).
  const m233Verdict =
    str(chipBody, ["modules", "m233", "heldOutGateVerdict"]) ??
    str(driftBody, ["guardrail", "liveBaseline", "m233", "heldOutGateVerdict"]);
  const m233HeldOut = num(chipBody, ["modules", "m233", "heldOutCount"]);
  const m233RmseReference = num(chipBody, ["modules", "m233", "heldOutRmseReference"]);
  const m233RmseCalibrated = num(chipBody, ["modules", "m233", "heldOutRmseCalibrated"]);
  const m233Improvement = num(chipBody, ["modules", "m233", "heldOutRmseImprovementRatio"]);
  const m233Advantage = num(chipBody, ["modules", "m233", "riskAdjustedRelativeAdvantageA"]);
  const m233Coverage = num(chipBody, ["modules", "m233", "coverage95"]);
  const m233TrainBefore = num(chipBody, ["modules", "m233", "trainRmseBefore"]);
  const m233TrainAfter = num(chipBody, ["modules", "m233", "trainRmseAfter"]);
  const m233Disjoint = bool(chipBody, ["modules", "m233", "heldOutDisjoint"]);
  const m233NonDegradation = num(chipBody, ["modules", "m233", "nonDegradationRate"]);
  const m233AdvantageScope = str(chipBody, ["modules", "m233", "advantageScope"]);
  const m233ReportSha =
    str(chipBody, ["modules", "m233", "engineReportSha256"]) ??
    str(driftBody, ["guardrail", "liveBaseline", "m233", "reportSha256"]);
  const bandHalfWidth = num(driftBody, ["guardrail", "liveBaseline", "calibrationBand", "halfWidth"]);

  // Stage 2 - M234 tetrahedral topology warping.
  const m234Top = str(chipBody, ["modules", "m234", "topCandidate", "candidate"]);
  const m234BestConnected = str(chipBody, ["modules", "m234", "bestConnected", "candidate"]);
  const m234Candidates = num(chipBody, ["modules", "m234", "candidateCount"]);
  const m234BestConnectedExpansion = num(chipBody, ["modules", "m234", "bestConnected", "warpExpansionRatio"]);
  const m234BestConnectedConnectivity = num(chipBody, ["modules", "m234", "bestConnected", "algebraicConnectivity"]);
  const m234GraphsConnected = num(driftBody, ["guardrail", "liveBaseline", "m234", "graphsConnected"]);
  const m234GraphsChecked = num(driftBody, ["guardrail", "liveBaseline", "m234", "graphsChecked"]);
  const m234AllConnected = bool(driftBody, ["guardrail", "liveBaseline", "m234", "allGraphsConnected"]);
  const m234BaselineBestConnected = scaleTopology(
    str(driftBody, ["guardrail", "liveBaseline", "m234", "bestConnectedScale"]),
    num(driftBody, ["guardrail", "liveBaseline", "m234", "bestConnectedTopology"])
  );
  const m234ReportSha = str(driftBody, ["guardrail", "liveBaseline", "m234", "reportSha256"]);

  // Stage 3 - M236 Bayesian active experiment selection (M240 infusion).
  const m236Status = str(infusionBody, ["residualSources", "m236", "status"]);
  const m236ActiveGain = num(infusionBody, ["residualSources", "m236", "activeInfoGainNats"]);
  const m236BaselineGain = num(infusionBody, ["residualSources", "m236", "baselineInfoGainNats"]);
  const m236Advantage = num(infusionBody, ["residualSources", "m236", "infoGainAdvantageNats"]);
  const m236Ratio = num(infusionBody, ["residualSources", "m236", "informationGainRatio"]);
  const m236ActiveTrace = num(infusionBody, ["residualSources", "m236", "activeTraceReductionRatio"]);
  const m236BaselineTrace = num(infusionBody, ["residualSources", "m236", "baselineTraceReductionRatio"]);
  const m236Faster = bool(infusionBody, ["residualSources", "m236", "activeShrinksUncertaintyFaster"]);
  const m236Pool = num(infusionBody, ["residualSources", "m236", "candidatePoolSize"]);
  const m236Steps = num(infusionBody, ["residualSources", "m236", "comparedSteps"]);
  const m236Accepted = num(infusionBody, ["residualSources", "m236", "activeAcceptedCount"]);
  const m236Stop = str(infusionBody, ["residualSources", "m236", "activeStopReason"]);
  const m236Monotonic = bool(infusionBody, ["residualSources", "m236", "activeStrictMonotonicity"]);
  const m236Sha = str(infusionBody, ["residualSources", "m236", "comparisonSha256"]);
  const chipM236Slot = str(chipBody, ["modules", "m236", "status"]);

  // Stage 4 - M246/M247 drift guardrail at nominal stress.
  const verdict = str(driftBody, ["guardrail", "verdict"]);
  const fallbackTriggered = bool(driftBody, ["guardrail", "fallbackTriggered"]);
  const activeRoute = str(driftBody, ["guardrail", "activeRoute"]);
  const reasonCodes = strList(driftBody, ["guardrail", "reasonCodes"]);
  const stressLabel = str(driftBody, ["stressLabel"]);
  const bandCoverage = num(driftBody, ["guardrail", "selected", "epistemicBandCoverage"]);
  const stressedRmse = num(driftBody, ["guardrail", "selected", "stressedHeldOutRmseCalibrated"]);
  const driftZScore = num(driftBody, ["guardrail", "selected", "driftZScore"]);
  const heldOutRecords = num(driftBody, ["guardrail", "selected", "heldOutRecordCount"]);
  const gateNonOverride = bool(driftBody, ["guardrail", "dualLane", "gateNonOverrideInvariant"]);
  const mixedIntoCpuLive = bool(driftBody, ["guardrail", "dualLane", "mixedIntoCpuLiveMetrics"]);
  const lane2EvidenceOnly = bool(driftBody, ["guardrail", "dualLane", "lane2EvidenceOnly"]);
  const failingGateRemainsFail = bool(driftBody, ["guardrail", "dualLane", "negativeProof", "failingGateRemainsFail"]);
  const m237Verdict = str(driftBody, ["guardrail", "liveBaseline", "m237", "verdict"]);
  const m237Advantage = num(driftBody, ["guardrail", "liveBaseline", "m237", "riskAdjustedRelativeAdvantageA"]);
  const apiManifestSha = str(driftBody, ["apiManifestSha256"]);
  const guardrailSha = str(driftBody, ["guardrail", "driftGuardrailSha256"]);
  const chipManifestSha = str(chipBody, ["manifestSha256"]);
  const infusionSha = str(infusionBody, ["infusionSha256"]);
  const liveArchiveDigest = str(driftBody, ["anchors", "archiveRootDigest"]);
  const livePortableDigest = str(driftBody, ["anchors", "portableModelRefDigest"]);
  const liveMetric = str(chipBody, ["commercial", "coreValueMetric"]);

  const liveCount = [chipLive, driftLive, infusionLive].filter(Boolean).length;

  return (
    <section
      data-residual-loop-telemetry
      aria-label="Recursive residual active-learning loop telemetry"
      className="mt-10 space-y-6 rounded-2xl border border-zinc-800 bg-black p-6 text-white"
    >
      {/* Header */}
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <p className="text-xs uppercase tracking-widest text-emerald-400">
            Recursive self-improvement · Compute / Silicon first vertical
          </p>
          <h2 className="mt-2 text-2xl font-bold">Recursive Residual Active-Learning Loop</h2>
          <p className="mt-2 max-w-3xl text-sm text-zinc-400">
            Four recursive stages over the Residual Virtual Chip: M233 residual calibration, M234 tetrahedral
            topology warping, M236 Bayesian active experiment selection, and M246/M247 drift guardrail with
            fail-closed protection. Every value is read live from read-only manifests and is {LOOP_LANE_BANNER} —
            not measured hardware. Commercial value stays on the {fmtText(liveMetric) === "—" ? CORE_COMMERCIAL_METRIC : fmtText(liveMetric)}{" "}
            metric measured from CPU_LIVE customer runs only.
          </p>
        </div>
        <div className="flex flex-col items-end gap-2">
          <span className="rounded-full border border-emerald-500/40 bg-emerald-500/10 px-3 py-1 font-mono text-[11px] text-emerald-300">
            {LOOP_LANE_BANNER}
          </span>
          <span className="font-mono text-[11px] text-zinc-500">
            Live manifests: {String(liveCount)} of 3
          </span>
        </div>
      </div>

      {/* Route status */}
      <div data-residual-loop-routes className="flex flex-wrap items-center gap-2 text-[11px]">
        <span className="text-zinc-500">M238 residual-virtual-chip</span>
        <StateBadge probe={chip} />
        <span className="ml-2 text-zinc-500">M247 residual-drift-guardrail</span>
        <StateBadge probe={drift} />
        <span className="ml-2 text-zinc-500">M240 residual-workbench-infusion</span>
        <StateBadge probe={infusion} />
        <button
          type="button"
          onClick={() => void refresh()}
          disabled={refreshing}
          className="ml-auto h-8 rounded-full border border-zinc-700 px-4 text-xs text-zinc-200 disabled:opacity-50"
        >
          {refreshing ? "Refreshing…" : "Refresh manifests"}
        </button>
      </div>

      {/* Preset switcher */}
      <div data-residual-loop-presets className="space-y-2">
        <p className="text-[11px] uppercase tracking-widest text-zinc-500">Workload preset (6 canonical presets)</p>
        <div className="flex flex-wrap gap-2" role="group" aria-label="Loop workload preset">
          {LOOP_WORKLOAD_PRESETS.map((option) => (
            <button
              key={option}
              type="button"
              aria-pressed={option === preset}
              onClick={() => setPreset(option)}
              className={
                "h-9 rounded-full border px-3 font-mono text-xs " +
                (option === preset ? "border-emerald-600 bg-emerald-600 text-white" : "border-zinc-700 text-zinc-300")
              }
            >
              {option}
            </button>
          ))}
        </div>
      </div>

      {/* Recursive loop rail */}
      <ol data-residual-loop-rail className="grid gap-2 md:grid-cols-4" aria-label="Recursive residual loop stages">
        {[
          { n: "1", t: "M233 Residual Calibration" },
          { n: "2", t: "M234 Topology Warping" },
          { n: "3", t: "M236 Bayesian Active Selection" },
          { n: "4", t: "M246/M247 Drift Guardrail" },
        ].map((s) => (
          <li key={s.n} className="rounded-xl border border-zinc-800 px-3 py-2 font-mono text-[11px] text-zinc-300">
            <span className="text-emerald-400">{s.n}</span> → {s.t}
          </li>
        ))}
      </ol>

      {/* 4-stage cards */}
      <div className="grid gap-4 lg:grid-cols-2">
        <StageCard
          marker="m233-calibration"
          stage="Stage 1"
          eyebrow="M233 Residual Calibration"
          title="Held-out residual calibration"
          source="M238 modules.m233"
          badge={
            <span className={"rounded-full border px-2 py-0.5 font-mono text-[11px] " + gateVerdictClass(m233Verdict)}>
              {chipLive ? fmtText(m233Verdict) : stateLabel(chip)}
            </span>
          }
        >
          <dl>
            <Row
              label="Held-out RMSE reduction"
              value={
                chipLive
                  ? fmtPct(m233Improvement) +
                    " (" +
                    fmt(m233RmseReference, 6) +
                    " → " +
                    fmt(m233RmseCalibrated, 6) +
                    ")"
                  : stateLabel(chip)
              }
            />
            <Row label="Risk-adjusted advantage A" value={chipLive ? fmt(m233Advantage) : stateLabel(chip)} />
            <Row label="95% coverage" value={chipLive ? fmtPct(m233Coverage) : stateLabel(chip)} />
            <Row
              label="Epistemic uncertainty shrinkage (train RMSE)"
              value={
                chipLive ? fmt(m233TrainBefore, 6) + " → " + fmt(m233TrainAfter, 6) : stateLabel(chip)
              }
            />
            <Row label="Calibration band half-width (M247)" value={driftLive ? fmt(bandHalfWidth, 6) : stateLabel(drift)} />
            <Row label="Held-out observations / disjoint" value={chipLive ? fmt(m233HeldOut) + " / " + fmtBool(m233Disjoint) : stateLabel(chip)} />
            <Row label="Non-degradation rate" value={chipLive ? fmtPct(m233NonDegradation) : stateLabel(chip)} />
            <Row label="Advantage scope" value={chipLive ? fmtText(m233AdvantageScope) : stateLabel(chip)} />
            <Row label="M233 report SHA-256" value={chipLive || driftLive ? shortDigest(m233ReportSha) : stateLabel(chip)} />
          </dl>
        </StageCard>

        <StageCard
          marker="m234-topology"
          stage="Stage 2"
          eyebrow="M234 Tetrahedral Topology Warping"
          title="Workload-aware warped topology"
          source="M238 modules.m234 · M247 liveBaseline.m234"
        >
          <dl>
            <Row label="Top-ranked warped candidate" value={chipLive ? fmtText(m234Top) : stateLabel(chip)} />
            <Row label="Best-connected warped winner" value={chipLive ? fmtText(m234BestConnected) : stateLabel(chip)} />
            <Row
              label="Best-connected (M247 cross-check)"
              value={driftLive ? m234BaselineBestConnected : stateLabel(drift)}
            />
            <Row
              label="Connected graph guarantee (bestConnected)"
              value={
                driftLive
                  ? fmtBool(m234AllConnected) +
                    " · " +
                    fmt(m234GraphsConnected) +
                    "/" +
                    fmt(m234GraphsChecked) +
                    " graphs connected"
                  : stateLabel(drift)
              }
            />
            <Row label="Candidates ranked" value={chipLive ? fmt(m234Candidates) : stateLabel(chip)} />
            <Row
              label="Best-connected warp expansion / algebraic connectivity"
              value={
                chipLive
                  ? fmt(m234BestConnectedExpansion) + " / " + fmt(m234BestConnectedConnectivity)
                  : stateLabel(chip)
              }
            />
            <Row label="Multiscale framing" value="CELL → CLUSTER → GLOBAL (SIMULATION_ONLY)" />
            <Row label="M234 report SHA-256" value={driftLive ? shortDigest(m234ReportSha) : stateLabel(drift)} />
          </dl>
        </StageCard>

        <StageCard
          marker="m236-active-learning"
          stage="Stage 3"
          eyebrow="M236 Bayesian Active Experiment Selection"
          title="Active vs baseline information gain"
          source="M240 residualSources.m236"
          badge={
            <span className="rounded-full border border-zinc-700 px-2 py-0.5 font-mono text-[11px] text-zinc-300">
              {infusionLive ? fmtText(m236Status) : stateLabel(infusion)}
            </span>
          }
        >
          <dl>
            <Row
              label="Cumulative information gain, active vs baseline (nats)"
              value={
                infusionLive ? fmt(m236ActiveGain) + " vs " + fmt(m236BaselineGain) : stateLabel(infusion)
              }
            />
            <Row label="Information-gain advantage (nats)" value={infusionLive ? fmt(m236Advantage) : stateLabel(infusion)} />
            <Row label="Information-gain ratio (active / baseline)" value={infusionLive ? fmt(m236Ratio) : stateLabel(infusion)} />
            <Row
              label="Next-experiment selection efficiency, trace reduction active vs baseline"
              value={
                infusionLive ? fmtPct(m236ActiveTrace) + " vs " + fmtPct(m236BaselineTrace) : stateLabel(infusion)
              }
            />
            <Row label="Active shrinks uncertainty faster" value={infusionLive ? fmtBool(m236Faster) : stateLabel(infusion)} />
            <Row
              label="Candidate pool / compared steps / accepted"
              value={
                infusionLive
                  ? fmt(m236Pool) + " / " + fmt(m236Steps) + " / " + fmt(m236Accepted)
                  : stateLabel(infusion)
              }
            />
            <Row
              label="Stop reason / strict monotonicity"
              value={infusionLive ? fmtText(m236Stop) + " / " + fmtBool(m236Monotonic) : stateLabel(infusion)}
            />
            <Row label="M238 m236 slot (composer predates M236 merge)" value={chipLive ? fmtText(chipM236Slot) : stateLabel(chip)} />
            <Row label="M236 comparison SHA-256" value={infusionLive ? shortDigest(m236Sha) : stateLabel(infusion)} />
          </dl>
        </StageCard>

        <StageCard
          marker="m246-m247-drift-guardrail"
          stage="Stage 4"
          eyebrow="M246/M247 Drift Guardrail & Fail-Closed Protection"
          title="Nominal drift guardrail verdict"
          source="M247 guardrail (driftStress=0)"
          badge={
            <span className={"rounded-full border px-2 py-0.5 font-mono text-[11px] " + driftVerdictClass(verdict)}>
              {driftLive ? fmtText(verdict) : stateLabel(drift)}
            </span>
          }
        >
          <dl>
            <Row label="Nominal guardrail verdict" value={driftLive ? fmtText(verdict) + " (" + fmtText(stressLabel) + ")" : stateLabel(drift)} />
            <Row label="Active route" value={driftLive ? fmtText(activeRoute) : stateLabel(drift)} />
            <Row label="Fallback triggered" value={driftLive ? fmtBool(fallbackTriggered) : stateLabel(drift)} />
            <Row label="Reason codes" value={driftLive ? (reasonCodes.length ? reasonCodes.join(", ") : "none") : stateLabel(drift)} />
            <Row label="Calibrated-band coverage" value={driftLive ? fmtPct(bandCoverage) : stateLabel(drift)} />
            <Row
              label="Nominal held-out RMSE (calibrated) / drift z-score"
              value={driftLive ? fmt(stressedRmse, 6) + " / " + fmt(driftZScore) : stateLabel(drift)}
            />
            <Row label="Held-out records evaluated" value={driftLive ? fmt(heldOutRecords) : stateLabel(drift)} />
            <Row
              label="M237 independent disjoint held-out validation"
              value={driftLive ? fmtText(m237Verdict) + " · A = " + fmt(m237Advantage) : stateLabel(drift)}
            />
            <Row label="gateNonOverrideInvariant" value={driftLive ? fmtBool(gateNonOverride) : stateLabel(drift)} />
            <Row
              label="Lane 2 evidenceOnly / mixedIntoCpuLiveMetrics"
              value={driftLive ? fmtBool(lane2EvidenceOnly) + " / " + fmtBool(mixedIntoCpuLive) : stateLabel(drift)}
            />
            <Row
              label="Negative proof: failing CPU_LIVE gate remains FAIL"
              value={driftLive ? fmtBool(failingGateRemainsFail) : stateLabel(drift)}
            />
          </dl>
        </StageCard>
      </div>

      <p data-residual-loop-non-override className="text-xs text-zinc-500">
        {GATE_NON_OVERRIDE_STATEMENT} Residual loop telemetry is added evidence only; it is not measured hardware
        and claims no achieved savings.
      </p>

      {/* Anchors and manifest digests */}
      <div data-residual-loop-anchors className="rounded-2xl border border-zinc-800 bg-zinc-900/60 p-5">
        <p className="font-mono text-[11px] uppercase tracking-[0.18em] text-zinc-500">
          Canonical anchor digests &amp; live manifest SHA-256s
        </p>
        <dl className="mt-2">
          <Row
            label="Memory archive root (33a3efb3…)"
            value={driftLive ? anchorAgreement(liveArchiveDigest, CANONICAL_ARCHIVE_ROOT_DIGEST) : stateLabel(drift)}
          />
          <Row
            label="Portable model ref (8cd9f51c…)"
            value={driftLive ? anchorAgreement(livePortableDigest, CANONICAL_PORTABLE_MODEL_REF_DIGEST) : stateLabel(drift)}
          />
          <Row label="M238 manifestSha256" value={chipLive ? fmtText(chipManifestSha) : stateLabel(chip)} />
          <Row label="M247 apiManifestSha256" value={driftLive ? fmtText(apiManifestSha) : stateLabel(drift)} />
          <Row label="M246 driftGuardrailSha256" value={driftLive ? fmtText(guardrailSha) : stateLabel(drift)} />
          <Row label="M240 infusionSha256" value={infusionLive ? fmtText(infusionSha) : stateLabel(infusion)} />
          <Row label="Last checked (client)" value={fmtText(lastCheckedAt)} />
        </dl>
      </div>

      {/* End-to-end navigation */}
      <nav
        data-residual-loop-nav
        aria-label="Loop end-to-end navigation"
        className="flex flex-wrap items-center gap-3 border-t border-zinc-800 pt-4 text-sm"
      >
        {LOOP_NAV_LINKS.map((link) => (
          <Link
            key={link.href}
            href={link.href}
            className={
              link.href === "/"
                ? "inline-flex h-10 items-center rounded-full bg-white px-5 text-sm text-black"
                : link.href === "/loop"
                  ? "text-white underline decoration-emerald-400"
                  : "text-zinc-400 underline"
            }
          >
            {link.label}
          </Link>
        ))}
      </nav>

      {/* Honesty footer */}
      <div
        data-residual-loop-honesty-footer
        className="rounded-2xl border border-zinc-800 bg-zinc-900/60 px-4 py-3 font-mono text-xs leading-relaxed text-zinc-400"
      >
        {LOOP_HONESTY_FOOTER}
      </div>
    </section>
  );
}

export default ResidualLoopTelemetryPanel;
