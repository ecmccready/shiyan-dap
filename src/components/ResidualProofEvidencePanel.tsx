"use client";

import { useCallback, useEffect, useState } from "react";
import type { ReactNode } from "react";
import Link from "next/link";

/**
 * M249 - /workbench/proof End-to-End Dual-Lane Proof & Drift Guardrail Panel (Pass 2, PR 7 of 10).
 *
 * Strictly display-only. On mount, and whenever the workload preset or drift stress level changes,
 * it issues read-only GET requests (cache: "no-store") against:
 *   - /api/v1/orchestrator/residual-drift-guardrail?workload=<preset>&driftStress=<0|1|2>  (M247, live on main)
 *   - /api/v1/orchestrator/residual-virtual-chip?workload=<preset>                        (M238, live on main)
 * It never issues POST/PUT/PATCH/DELETE, never mutates server state, never uses credentials and
 * never fabricates a verdict, digest or metric: every number rendered is read from the live JSON
 * manifests. A route that cannot be reached degrades to an honest unavailable state.
 *
 * Two strictly non-mixing proof lanes (M239 contract):
 *   Lane 1 - Commercial First Vertical (COMPUTE_SILICON, CPU_LIVE): "Verified useful outcomes / Total compute cost".
 *   Lane 2 - Recursive Residual Virtual Chip added-evidence annex (SIMULATION_ONLY, evidenceOnly),
 *            including the M246/M247 drift guardrail verdict.
 * Lane 2 evidence can never override a failing CPU_LIVE commercial gate (gateNonOverrideInvariant: true).
 */

export const RESIDUAL_DRIFT_GUARDRAIL_ROUTE = "/api/v1/orchestrator/residual-drift-guardrail" as const;
export const RESIDUAL_VIRTUAL_CHIP_ROUTE = "/api/v1/orchestrator/residual-virtual-chip" as const;

export const PROOF_WORKLOAD_PRESETS = [
  "default",
  "compute-dense",
  "memory-heavy",
  "communication-heavy",
  "verification-heavy",
  "serial-small",
] as const;
export type ProofWorkloadPreset = (typeof PROOF_WORKLOAD_PRESETS)[number];

export const PROOF_DRIFT_STRESS_LEVELS = [0, 1, 2] as const;
export type ProofDriftStress = (typeof PROOF_DRIFT_STRESS_LEVELS)[number];

export interface ProofDriftStressOption {
  readonly level: ProofDriftStress;
  readonly label: string;
}

export const PROOF_DRIFT_STRESS_OPTIONS: readonly ProofDriftStressOption[] = Object.freeze([
  { level: 0, label: "0 · Nominal" },
  { level: 1, label: "1 · Moderate Shift" },
  { level: 2, label: "2 · Severe Drift — Fail-Closed Fallback" },
]);

export const COMMERCIAL_FIRST_VERTICAL = "COMPUTE_SILICON" as const;
export const CORE_COMMERCIAL_METRIC = "Verified useful outcomes / Total compute cost" as const;

export const GATE_NON_OVERRIDE_STATEMENT =
  "Virtual Silicon drift-guardrail and residual evidence can never override a failing CPU_LIVE commercial gate." as const;

/** Canonical read-only M213 deterministic archive root digest for shiyan-dap/founder-z. */
export const CANONICAL_ARCHIVE_ROOT_DIGEST =
  "33a3efb3e623931181386ff262fc2015826e5102952ca5a8544687c7508f1671" as const;

/** Canonical portable model reference digest (M218 model profile seal, grok_bot default). */
export const CANONICAL_PORTABLE_MODEL_REF_DIGEST =
  "8cd9f51c6a3da9da872acf4e84cab0e0f6c8e024eefed02e34fe62367c451a69" as const;

/** Fail-closed reason codes emitted by the M246 guardrail (rendered live from the M247 manifest). */
export const DRIFT_FAIL_CLOSED_REASON_CODES: readonly string[] = Object.freeze([
  "RMSE_THRESHOLD_EXCEEDED",
  "EPISTEMIC_COVERAGE_DROP",
  "DRIFT_ZSCORE_EXCEEDED",
]);

export const LANE_2_BANNER = "SIMULATION_ONLY · EVIDENCE_ONLY · ADDED EVIDENCE IN PROOF ONLY" as const;

export const PROOF_HONESTY_FOOTER =
  'CPU_LIVE sole live customer execution substrate · GPU/TPU NOT_AVAILABLE · Virtual Silicon SIMULATION_ONLY (CELL → CLUSTER → GLOBAL, evidenceOnly: true) · 4D-SCP STUB_ONLY · Physical chip NOT_ESTABLISHED · Acquisition gate LOCKED (0 of 5) · Physical board "needs real board".';

export interface ProofNavLink {
  readonly href: string;
  readonly label: string;
}

export const PROOF_NAV_LINKS: readonly ProofNavLink[] = Object.freeze([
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
      return "border-[#2dd4bf]/40 bg-[#2dd4bf]/10 text-[#2dd4bf]";
    case "AWAITING_ROUTE":
    case "REJECTED":
      return "border-amber-500/40 bg-amber-500/10 text-amber-200";
    case "UNAVAILABLE":
      return "border-rose-500/40 bg-rose-500/10 text-rose-200";
    default:
      return "border-white/[0.1] bg-[#11151c] text-[#9aa6b8]";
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
  if (verdict === "NOMINAL_CALIBRATED") return "border-[#2dd4bf]/40 bg-[#2dd4bf]/10 text-[#2dd4bf]";
  if (verdict === "CAUTION_MONITORING") return "border-amber-500/40 bg-amber-500/10 text-amber-200";
  if (verdict === "FALLBACK_TO_UNWARPED_BASELINE") return "border-rose-500/40 bg-rose-500/10 text-rose-200";
  return "border-white/[0.1] bg-[#11151c] text-[#9aa6b8]";
}

function gateVerdictClass(verdict: string | null): string {
  if (verdict === "PASS") return "border-[#2dd4bf]/40 bg-[#2dd4bf]/10 text-[#2dd4bf]";
  if (verdict === "FAIL") return "border-rose-500/40 bg-rose-500/10 text-rose-200";
  return "border-white/[0.1] bg-[#11151c] text-[#9aa6b8]";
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
  source,
  badge,
  children,
}: {
  readonly marker: string;
  readonly eyebrow: string;
  readonly title: string;
  readonly source: string;
  readonly badge?: ReactNode;
  readonly children: ReactNode;
}) {
  return (
    <article data-residual-proof-card={marker} className="rounded-xl border border-white/[0.08] bg-[#11151c] p-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="font-mono text-[11px] uppercase tracking-[0.18em] text-[#8b96a6]">{eyebrow}</p>
        <div className="flex flex-wrap items-center gap-2">
          <span className="rounded-full border border-white/[0.1] px-2 py-0.5 font-mono text-[10px] text-[#9aa6b8]">
            {source}
          </span>
          {badge}
        </div>
      </div>
      <h3 className="mt-1.5 text-base font-semibold text-[#f3f5f8]">{title}</h3>
      <div className="mt-3">{children}</div>
    </article>
  );
}

interface StressCurvePoint {
  readonly stress: number;
  readonly verdict: string;
  readonly rmse: number | null;
  readonly coverage: number | null;
  readonly zScore: number | null;
  readonly fallback: boolean | null;
}

function readStressCurve(body: unknown): readonly StressCurvePoint[] {
  const curve = at(body, ["guardrail", "stressCurve"]);
  if (!Array.isArray(curve)) return [];
  const points: StressCurvePoint[] = [];
  for (const entry of curve) {
    const stress = num(entry, ["stress"]);
    const verdict = str(entry, ["verdict"]);
    if (stress === null || verdict === null) continue;
    points.push({
      stress,
      verdict,
      rmse: num(entry, ["stressedHeldOutRmseCalibrated"]),
      coverage: num(entry, ["epistemicBandCoverage"]),
      zScore: num(entry, ["driftZScore"]),
      fallback: bool(entry, ["fallbackTriggered"]),
    });
  }
  return points;
}

export function ResidualProofEvidencePanel() {
  const [preset, setPreset] = useState<ProofWorkloadPreset>("default");
  const [stress, setStress] = useState<ProofDriftStress>(0);
  const [drift, setDrift] = useState<ManifestProbe>(LOADING_PROBE);
  const [chip, setChip] = useState<ManifestProbe>(LOADING_PROBE);
  const [refreshing, setRefreshing] = useState(false);
  const [lastCheckedAt, setLastCheckedAt] = useState<string | null>(null);

  const fetchPair = useCallback(
    (signal?: AbortSignal): Promise<readonly [ManifestProbe, ManifestProbe]> => {
      const workload = encodeURIComponent(preset);
      return Promise.all([
        probeManifest(
          RESIDUAL_DRIFT_GUARDRAIL_ROUTE + "?workload=" + workload + "&driftStress=" + String(stress),
          signal
        ),
        probeManifest(RESIDUAL_VIRTUAL_CHIP_ROUTE + "?workload=" + workload, signal),
      ]);
    },
    [preset, stress]
  );

  const applyPair = useCallback((pair: readonly [ManifestProbe, ManifestProbe]) => {
    setDrift(pair[0]);
    setChip(pair[1]);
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

  const driftLive = drift.state === "LIVE";
  const chipLive = chip.state === "LIVE";
  const driftBody = driftLive ? drift.body : null;
  const chipBody = chipLive ? chip.body : null;

  // Live drift-guardrail verdict (M247 over M246).
  const verdict = str(driftBody, ["guardrail", "verdict"]);
  const fallbackTriggered = bool(driftBody, ["guardrail", "fallbackTriggered"]);
  const activeRoute = str(driftBody, ["guardrail", "activeRoute"]);
  const reasonCodes = strList(driftBody, ["guardrail", "reasonCodes"]);
  const stressLabel = str(driftBody, ["stressLabel"]);
  const stressedRmse = num(driftBody, ["guardrail", "selected", "stressedHeldOutRmseCalibrated"]);
  const stressedRmseReference = num(driftBody, ["guardrail", "selected", "stressedHeldOutRmseReference"]);
  const nominalRmse = num(driftBody, ["guardrail", "selected", "nominalHeldOutRmseCalibrated"]);
  const bandCoverage = num(driftBody, ["guardrail", "selected", "epistemicBandCoverage"]);
  const driftZScore = num(driftBody, ["guardrail", "selected", "driftZScore"]);
  const heldOutRecords = num(driftBody, ["guardrail", "selected", "heldOutRecordCount"]);
  const apiManifestSha = str(driftBody, ["apiManifestSha256"]);
  const guardrailSha = str(driftBody, ["guardrail", "driftGuardrailSha256"]);
  const stressCurve = readStressCurve(driftBody);
  const fallbackRmseThreshold = num(driftBody, ["guardrail", "thresholds", "fallbackRmse"]);
  const fallbackCoverageThreshold = num(driftBody, ["guardrail", "thresholds", "fallbackCoverage"]);
  const fallbackZThreshold = num(driftBody, ["guardrail", "thresholds", "fallbackZScore"]);

  // Lane 1 commercial contract (M238) and dual-lane guardrail evidence (M246/M247).
  const firstVertical = str(chipBody, ["commercial", "firstVertical"]);
  const liveMetric = str(chipBody, ["commercial", "coreValueMetric"]);
  const pipeline = strList(chipBody, ["commercial", "pipeline"]);
  const chipGateNonOverride = bool(chipBody, ["commercial", "gateNonOverrideInvariant"]);
  const annexStatus = str(chipBody, ["commercial", "virtualSiliconAnnex", "status"]);
  const annexEvidenceOnly = bool(chipBody, ["commercial", "virtualSiliconAnnex", "evidenceOnly"]);
  const annexRole = str(chipBody, ["commercial", "virtualSiliconAnnex", "role"]);
  const annexMixed =
    bool(chipBody, ["commercial", "virtualSiliconAnnex", "mixedIntoCpuLiveMetrics"]) ??
    bool(driftBody, ["guardrail", "dualLane", "mixedIntoCpuLiveMetrics"]);
  const lane1Substrate = str(driftBody, ["guardrail", "dualLane", "lane1SubstrateMode"]);
  const lane1Gate = str(driftBody, ["guardrail", "dualLane", "lane1CpuLiveGate"]);
  const lane2Substrate = str(driftBody, ["guardrail", "dualLane", "lane2SubstrateMode"]);
  const lane2EvidenceOnly = bool(driftBody, ["guardrail", "dualLane", "lane2EvidenceOnly"]);
  const driftGateNonOverride = bool(driftBody, ["guardrail", "dualLane", "gateNonOverrideInvariant"]);
  const nonMixingGuardPassed = bool(driftBody, ["guardrail", "dualLane", "nonMixingGuardPassed"]);
  const failingGateRemainsFail = bool(driftBody, ["guardrail", "dualLane", "negativeProof", "failingGateRemainsFail"]);
  const tamperedOverrideRejected = bool(
    driftBody,
    ["guardrail", "dualLane", "negativeProof", "tamperedOverrideRejected"]
  );
  const driftResultsRole = str(driftBody, ["guardrail", "dualLane", "driftResultsRole"]);
  const gateNonOverride = driftGateNonOverride ?? chipGateNonOverride;

  // Lane 2 residual evidence: M238 manifest + M246 live baseline (M233/M234/M237).
  const m233Verdict =
    str(driftBody, ["guardrail", "liveBaseline", "m233", "heldOutGateVerdict"]) ??
    str(chipBody, ["modules", "m233", "heldOutGateVerdict"]);
  const m233Advantage = num(driftBody, ["guardrail", "liveBaseline", "m233", "riskAdjustedRelativeAdvantageA"]);
  const m233HeldOut = num(driftBody, ["guardrail", "liveBaseline", "m233", "heldOutCount"]);
  const m237Verdict = str(driftBody, ["guardrail", "liveBaseline", "m237", "verdict"]);
  const m237Advantage = num(driftBody, ["guardrail", "liveBaseline", "m237", "riskAdjustedRelativeAdvantageA"]);
  const m237Families = num(driftBody, ["guardrail", "liveBaseline", "m237", "familyCount"]);
  const m237Disjoint = bool(driftBody, ["guardrail", "liveBaseline", "m237", "disjoint"]);
  const m234Scale = str(driftBody, ["guardrail", "liveBaseline", "m234", "bestConnectedScale"]);
  const m234Connected = bool(driftBody, ["guardrail", "liveBaseline", "m234", "allGraphsConnected"]);
  const m234Graphs = num(driftBody, ["guardrail", "liveBaseline", "m234", "graphsChecked"]);
  const m235Pareto = str(chipBody, ["modules", "m235", "paretoStatus"]);
  const chipManifestSha = str(chipBody, ["manifestSha256"]);
  const chipM237Slot = str(chipBody, ["modules", "m237", "status"]);

  const liveArchiveDigest =
    str(driftBody, ["anchors", "archiveRootDigest"]) ?? str(driftBody, ["guardrail", "anchors", "archiveRootDigest"]);
  const livePortableDigest =
    str(driftBody, ["anchors", "portableModelRefDigest"]) ??
    str(driftBody, ["guardrail", "anchors", "portableModelRefDigest"]);

  return (
    <section
      data-residual-proof-evidence-panel
      aria-label="Dual-lane proof and live drift guardrail"
      className="space-y-6 rounded-2xl border border-white/[0.08] bg-[#0c0f14] p-6 text-left"
    >
      {/* Header */}
      <div className="flex flex-wrap items-start justify-between gap-4 border-b border-white/[0.08] pb-4">
        <div className="max-w-3xl space-y-2">
          <div className="flex flex-wrap items-center gap-2.5">
            <p className="font-mono text-xs uppercase tracking-[0.18em] text-[#8b96a6]">
              M249 · /workbench/proof · Dual-Lane Proof &amp; Live Drift Guardrail
            </p>
            <span className="rounded-full border border-[#2dd4bf]/35 bg-[#2dd4bf]/10 px-3 py-0.5 font-mono text-[11px] text-[#2dd4bf]">
              LANE 1: CPU_LIVE COMMERCIAL PROOF
            </span>
            <span className="rounded-full border border-white/[0.1] bg-[#11151c] px-3 py-0.5 font-mono text-[11px] text-[#9aa6b8]">
              LANE 2: SIMULATION_ONLY ADDED EVIDENCE
            </span>
          </div>
          <h2 className="text-xl font-semibold text-[#f3f5f8]">
            Compute/Silicon Proof Separation &amp; Residual Drift Guardrail Stress Test
          </h2>
          <p className="text-sm leading-relaxed text-[#b6c0ce]">
            Display-only proof surface that keeps the two evidence lanes strictly separate (M239 dual-lane contract). It
            issues read-only GET requests to the M247 drift-guardrail route and the M238 residual virtual-chip manifest,
            re-hydrating whenever the workload preset or drift stress level changes, and shows a verdict or metric only
            when a live manifest reports it.
          </p>
        </div>
        <button
          type="button"
          onClick={() => void refresh()}
          disabled={refreshing}
          className="h-9 rounded-full border border-white/[0.12] bg-[#11151c] px-4 text-xs text-[#f3f5f8] disabled:opacity-60"
        >
          {refreshing ? "Refreshing…" : "Refresh manifests"}
        </button>
      </div>

      {/* Preset switcher */}
      <div data-residual-proof-presets className="space-y-2">
        <p className="text-[11px] uppercase tracking-widest text-[#7b8798]">Workload preset (6 canonical presets)</p>
        <div className="flex flex-wrap gap-2" role="group" aria-label="Proof workload preset">
          {PROOF_WORKLOAD_PRESETS.map((option) => (
            <button
              key={option}
              type="button"
              aria-pressed={option === preset}
              onClick={() => setPreset(option)}
              className={
                "rounded-full border px-3 py-1 font-mono text-xs " +
                (option === preset
                  ? "border-[#2dd4bf]/60 bg-[#2dd4bf]/15 text-[#2dd4bf]"
                  : "border-white/[0.12] text-[#b6c0ce] hover:border-white/[0.24]")
              }
            >
              {option}
            </button>
          ))}
        </div>
      </div>

      {/* Drift stress switcher */}
      <div data-residual-proof-stress className="space-y-2">
        <p className="text-[11px] uppercase tracking-widest text-[#7b8798]">Drift stress level (M246 guardrail)</p>
        <div className="flex flex-wrap gap-2" role="group" aria-label="Proof drift stress level">
          {PROOF_DRIFT_STRESS_OPTIONS.map((option) => (
            <button
              key={option.level}
              type="button"
              aria-pressed={option.level === stress}
              onClick={() => setStress(option.level)}
              className={
                "rounded-full border px-3 py-1 font-mono text-xs " +
                (option.level === stress
                  ? "border-[#2dd4bf]/60 bg-[#2dd4bf]/15 text-[#2dd4bf]"
                  : "border-white/[0.12] text-[#b6c0ce] hover:border-white/[0.24]")
              }
            >
              {option.label}
            </button>
          ))}
        </div>
      </div>

      {/* Route status strip */}
      <ul data-residual-proof-routes className="grid gap-2 sm:grid-cols-2">
        <li className="rounded-xl border border-white/[0.08] bg-[#11151c] px-3 py-2">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="min-w-0">
              <p className="text-xs font-semibold text-[#f3f5f8]">M247 · Residual drift guardrail route</p>
              <p className="truncate font-mono text-[11px] text-[#7b8798]">
                GET {RESIDUAL_DRIFT_GUARDRAIL_ROUTE}?workload={preset}&amp;driftStress={String(stress)}
              </p>
            </div>
            <StateBadge probe={drift} />
          </div>
        </li>
        <li className="rounded-xl border border-white/[0.08] bg-[#11151c] px-3 py-2">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="min-w-0">
              <p className="text-xs font-semibold text-[#f3f5f8]">M238 · Recursive Residual Virtual Chip manifest</p>
              <p className="truncate font-mono text-[11px] text-[#7b8798]">
                GET {RESIDUAL_VIRTUAL_CHIP_ROUTE}?workload={preset}
              </p>
            </div>
            <StateBadge probe={chip} />
          </div>
        </li>
      </ul>

      {/* Live drift-guardrail verdict banner */}
      <div
        data-residual-proof-drift-banner
        className={"rounded-xl border p-4 " + driftVerdictClass(verdict)}
      >
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <p className="font-mono text-[11px] uppercase tracking-[0.18em] opacity-80">
              Live drift-guardrail verdict · {preset} · stress {String(stress)}
              {stressLabel === null ? "" : " · " + stressLabel}
            </p>
            <p className="mt-1 font-mono text-lg font-semibold">
              {verdict === null ? (driftLive ? "VERDICT NOT REPORTED" : stateLabel(drift)) : verdict}
            </p>
          </div>
          <div className="flex flex-wrap gap-2 font-mono text-[11px]">
            <span className="rounded-full border border-current/30 px-2.5 py-0.5">
              fallbackTriggered: {fmtBool(fallbackTriggered)}
            </span>
            <span className="rounded-full border border-current/30 px-2.5 py-0.5">
              activeRoute: {fmtText(activeRoute)}
            </span>
          </div>
        </div>
        <div className="mt-3 flex flex-wrap gap-2" data-residual-proof-reason-codes>
          {reasonCodes.length === 0 ? (
            <span className="font-mono text-[11px] opacity-80">
              reasonCodes: {driftLive ? "none reported" : "—"}
            </span>
          ) : (
            reasonCodes.map((code) => (
              <span key={code} className="rounded-full border border-current/30 px-2.5 py-0.5 font-mono text-[11px]">
                {code}
              </span>
            ))
          )}
        </div>
        <dl className="mt-3 grid grid-cols-2 gap-px overflow-hidden rounded-lg border border-white/[0.08] bg-white/[0.08] sm:grid-cols-4">
          <div className="bg-[#11151c] p-3">
            <dt className="text-[11px] uppercase tracking-wider text-[#7b8798]">Stressed held-out RMSE</dt>
            <dd className="mt-1 font-mono text-sm text-[#f3f5f8]">{fmt(stressedRmse, 6)}</dd>
          </div>
          <div className="bg-[#11151c] p-3">
            <dt className="text-[11px] uppercase tracking-wider text-[#7b8798]">Calibrated-band coverage</dt>
            <dd className="mt-1 font-mono text-sm text-[#f3f5f8]">{fmtPct(bandCoverage)}</dd>
          </div>
          <div className="bg-[#11151c] p-3">
            <dt className="text-[11px] uppercase tracking-wider text-[#7b8798]">Drift z-score</dt>
            <dd className="mt-1 font-mono text-sm text-[#f3f5f8]">{fmt(driftZScore)}</dd>
          </div>
          <div className="bg-[#11151c] p-3">
            <dt className="text-[11px] uppercase tracking-wider text-[#7b8798]">apiManifestSha256</dt>
            <dd className="mt-1 break-all font-mono text-sm text-[#f3f5f8]">{shortDigest(apiManifestSha)}</dd>
          </div>
        </dl>
        <p className="mt-2 font-mono text-[11px] text-[#8b96a6]" data-residual-proof-reason-vocabulary>
          Fail-closed reason-code vocabulary: {DRIFT_FAIL_CLOSED_REASON_CODES.join(" · ")}
        </p>
        <p className="mt-3 text-xs leading-relaxed text-[#b6c0ce]">
          Fail-closed behaviour: when stressed error, coverage loss or drift z-score breaches the guardrail thresholds, the
          SIMULATION_ONLY residual route falls back to the unwarped baseline simulation. This never changes the CPU_LIVE
          commercial proof lane.
        </p>
      </div>

      {/* Dual-lane proof separation */}
      <div className="grid gap-4 lg:grid-cols-2">
        <article
          data-residual-proof-lane="lane-1-cpu-live"
          className="rounded-xl border border-[#2dd4bf]/30 bg-[#11151c] p-4"
        >
          <div className="flex flex-wrap items-center justify-between gap-2">
            <p className="font-mono text-[11px] uppercase tracking-[0.18em] text-[#2dd4bf]">
              Lane 1 · Commercial First Vertical
            </p>
            <span
              className={
                "rounded-full border px-2.5 py-0.5 font-mono text-[11px] " + gateVerdictClass(lane1Gate)
              }
            >
              {lane1Gate === null ? "CPU_LIVE GATE —" : "CPU_LIVE GATE " + lane1Gate}
            </span>
          </div>
          <h3 className="mt-1.5 text-base font-semibold text-[#f3f5f8]">CPU_LIVE commercial proof</h3>
          <dl className="mt-3">
            <Row label="First vertical" value={chipLive ? fmtText(firstVertical) : stateLabel(chip)} />
            <Row label="Core commercial metric" value={CORE_COMMERCIAL_METRIC} />
            <Row label="Metric reported by M238" value={chipLive ? fmtText(liveMetric) : stateLabel(chip)} />
            <Row label="Lane 1 substrate" value={driftLive ? fmtText(lane1Substrate) : stateLabel(drift)} />
            <Row label="gateNonOverrideInvariant" value={fmtBool(gateNonOverride)} />
            <Row label="Commercial pipeline" value={pipeline.length > 0 ? pipeline.join(" → ") : "—"} />
            <Row
              label="Lane 1 CPU_LIVE measurement"
              value="Measured only from real customer CPU_LIVE runs (never from simulation)"
            />
          </dl>
          <p className="mt-3 text-xs leading-relaxed text-[#b6c0ce]">
            {GATE_NON_OVERRIDE_STATEMENT} No measured hardware advantage or achieved savings are claimed here.
          </p>
        </article>

        <article
          data-residual-proof-lane="lane-2-simulation-annex"
          className="rounded-xl border border-white/[0.08] bg-[#11151c] p-4"
        >
          <div className="flex flex-wrap items-center justify-between gap-2">
            <p className="font-mono text-[11px] uppercase tracking-[0.18em] text-[#9aa6b8]">
              Lane 2 · Virtual Silicon added-evidence annex
            </p>
            <span className="rounded-full border border-white/[0.1] px-2.5 py-0.5 font-mono text-[11px] text-[#9aa6b8]">
              {LANE_2_BANNER}
            </span>
          </div>
          <h3 className="mt-1.5 text-base font-semibold text-[#f3f5f8]">
            SIMULATION_ONLY · CELL → CLUSTER → GLOBAL
          </h3>
          <dl className="mt-3">
            <Row label="Lane 2 substrate" value={driftLive ? fmtText(lane2Substrate) : fmtText(annexStatus)} />
            <Row label="evidenceOnly" value={fmtBool(lane2EvidenceOnly ?? annexEvidenceOnly)} />
            <Row label="mixedIntoCpuLiveMetrics" value={fmtBool(annexMixed)} />
            <Row label="Drift results role" value={fmtText(driftResultsRole ?? annexRole)} />
            <Row label="nonMixingGuardPassed" value={fmtBool(nonMixingGuardPassed)} />
            <Row label="Negative proof: failing Lane 1 gate remains FAIL" value={fmtBool(failingGateRemainsFail)} />
            <Row label="Negative proof: tampered override rejected" value={fmtBool(tamperedOverrideRejected)} />
          </dl>
          <p className="mt-3 text-xs leading-relaxed text-[#b6c0ce]">
            Virtual Silicon results appear only as added evidence in proof and acceptance; they are not measured hardware
            advantage.
          </p>
        </article>
      </div>

      {/* Telemetry cards */}
      <div className="grid gap-4 lg:grid-cols-3">
        <CardShell
          marker="drift-stress-detail"
          eyebrow="M246 / M247 · Drift stress detail"
          title="Stressed held-out evaluation"
          source="M247"
          badge={<StateBadge probe={drift} />}
        >
          <dl>
            <Row label="Held-out records" value={fmt(heldOutRecords)} />
            <Row label="Nominal held-out RMSE (calibrated)" value={fmt(nominalRmse, 6)} />
            <Row label="Stressed held-out RMSE (reference)" value={fmt(stressedRmseReference, 6)} />
            <Row label="Fallback RMSE threshold" value={fmt(fallbackRmseThreshold)} />
            <Row label="Fallback coverage threshold" value={fmt(fallbackCoverageThreshold)} />
            <Row label="Fallback z-score threshold" value={fmt(fallbackZThreshold)} />
            <Row label="M246 driftGuardrailSha256" value={shortDigest(guardrailSha)} />
          </dl>
        </CardShell>

        <CardShell
          marker="stress-curve"
          eyebrow="M246 · Stress curve (same preset)"
          title="Verdict across stress 0 → 1 → 2"
          source="M247"
        >
          {stressCurve.length === 0 ? (
            <p className="font-mono text-[11px] text-[#8b96a6]">{driftLive ? "No stress curve reported" : stateLabel(drift)}</p>
          ) : (
            <ul className="space-y-2">
              {stressCurve.map((point) => (
                <li
                  key={point.stress}
                  className="rounded-lg border border-white/[0.08] bg-[#0c0f14] px-3 py-2"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="font-mono text-[11px] text-[#b6c0ce]">stress {String(point.stress)}</span>
                    <span
                      className={"rounded-full border px-2 py-0.5 font-mono text-[10px] " + driftVerdictClass(point.verdict)}
                    >
                      {point.verdict}
                    </span>
                  </div>
                  <p className="mt-1 font-mono text-[11px] text-[#8b96a6]">
                    RMSE {fmt(point.rmse, 6)} · coverage {fmtPct(point.coverage)} · z {fmt(point.zScore)} · fallback{" "}
                    {fmtBool(point.fallback)}
                  </p>
                </li>
              ))}
            </ul>
          )}
        </CardShell>

        <CardShell
          marker="residual-baseline"
          eyebrow="M233 · M234 · M235 · M237 · Baseline evidence"
          title="Residual calibration & held-out validation"
          source="M238 + M247"
          badge={<StateBadge probe={chip} />}
        >
          <dl>
            <Row label="M233 held-out calibration gate" value={fmtText(m233Verdict)} />
            <Row label="M233 held-out records" value={fmt(m233HeldOut)} />
            <Row label="M233 risk-adjusted advantage A (SIMULATION_ONLY)" value={fmt(m233Advantage)} />
            <Row label="M237 independent held-out verdict" value={fmtText(m237Verdict)} />
            <Row label="M237 families / disjoint" value={fmt(m237Families) + " / " + fmtBool(m237Disjoint)} />
            <Row label="M237 risk-adjusted advantage A (SIMULATION_ONLY)" value={fmt(m237Advantage)} />
            <Row
              label="M234 best connected scale"
              value={fmtText(m234Scale) + " · all graphs connected " + fmtBool(m234Connected) + " (" + fmt(m234Graphs) + ")"}
            />
            <Row label="M235 Pareto status" value={chipLive ? fmtText(m235Pareto) : stateLabel(chip)} />
            <Row label="M238 m237 slot" value={chipLive ? fmtText(chipM237Slot) : stateLabel(chip)} />
            <Row label="M238 manifestSha256" value={chipLive ? shortDigest(chipManifestSha) : stateLabel(chip)} />
          </dl>
        </CardShell>
      </div>

      {/* Canonical anchors */}
      <div data-residual-proof-anchors className="rounded-xl border border-white/[0.08] bg-[#11151c] p-4">
        <p className="font-mono text-[11px] uppercase tracking-[0.18em] text-[#8b96a6]">Canonical anchor digests</p>
        <dl className="mt-2">
          <Row
            label="Memory archive root (33a3efb3…)"
            value={driftLive ? anchorAgreement(liveArchiveDigest, CANONICAL_ARCHIVE_ROOT_DIGEST) : stateLabel(drift)}
          />
          <Row
            label="Portable model ref (8cd9f51c…)"
            value={driftLive ? anchorAgreement(livePortableDigest, CANONICAL_PORTABLE_MODEL_REF_DIGEST) : stateLabel(drift)}
          />
          <Row label="M247 apiManifestSha256" value={driftLive ? fmtText(apiManifestSha) : stateLabel(drift)} />
          <Row label="Last checked (client)" value={fmtText(lastCheckedAt)} />
        </dl>
      </div>

      {/* End-to-end navigation */}
      <nav
        data-residual-proof-nav
        aria-label="Proof end-to-end navigation"
        className="flex flex-wrap items-center gap-3 border-t border-white/[0.08] pt-4 text-sm"
      >
        {PROOF_NAV_LINKS.map((link) => (
          <Link
            key={link.href}
            href={link.href}
            className={
              link.href === "/"
                ? "inline-flex h-10 items-center rounded-full bg-[#2dd4bf] px-5 font-medium text-[#061311]"
                : link.href === "/workbench/proof"
                  ? "text-[#f3f5f8] underline decoration-[#2dd4bf]"
                  : "text-[#b6c0ce] underline"
            }
          >
            {link.label}
          </Link>
        ))}
      </nav>

      {/* Honesty footer */}
      <div
        data-residual-proof-honesty-footer
        className="rounded-xl border border-white/[0.08] bg-[#11151c] px-4 py-3 font-mono text-xs leading-relaxed text-[#b6c0ce]"
      >
        {PROOF_HONESTY_FOOTER}
      </div>
    </section>
  );
}

export default ResidualProofEvidencePanel;
