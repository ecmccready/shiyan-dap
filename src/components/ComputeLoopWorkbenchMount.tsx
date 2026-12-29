"use client";

import { isolateWorkbenchPanel } from "@/components/commercial/WorkbenchPanelBoundary";

/**
 * M286 - Additive /workbench mount for the Compute/Silicon End-to-End Commercial Loop Studio
 * (PR 19 of 20 in the M268-M287 sequential rollout).
 *
 * Case B mount: the M285 ComputeLoopStudioPanel component is not yet on origin/main, so this
 * file is a self-contained "use client" section with zero import coupling to modules still in
 * review (M284 #303, M285 #304). It reads the read-only studio API:
 *   GET /api/v1/orchestrator/compute-loop-studio
 * with cache: "no-store". Until that route lands on main, the section fails closed with an
 * explicit "studio API not yet available" banner and shows no metrics.
 *
 * Honesty: CPU_LIVE is the sole live customer execution substrate; Virtual Silicon is
 * SIMULATION_ONLY added evidence (evidenceOnly: true, canOverrideCpuGate: false) shown only
 * in Proof and Acceptance; customer savings remain UNMEASURED_UNTIL_CUSTOMER_RUN.
 */

import { useEffect, useRef, useState } from "react";

export const M286_MILESTONE = "M286" as const;
export const STUDIO_API_ROUTE = "/api/v1/orchestrator/compute-loop-studio" as const;
export const STUDIO_FETCH_CACHE = "no-store" as const;

export const WORKBENCH_STUDIO_HONESTY_FOOTER =
  'CPU is the sole live customer execution substrate · GPU/TPU NOT_AVAILABLE · Virtual Silicon SIMULATION_ONLY · 4D-SCP STUB_ONLY · Physical chip NOT_ESTABLISHED · Acquisition gate LOCKED (0 of 5) · Physical board remains "needs real board".' as const;

export const WORKBENCH_STUDIO_HEADING = "Compute Loop Studio" as const;

export const STUDIO_WORKLOAD_CLASSES = Object.freeze([
  "matrix-mult",
  "memory-hierarchy",
  "interconnect-network",
  "llm-inference-runtime",
] as const);
export type StudioWorkloadClass = (typeof STUDIO_WORKLOAD_CLASSES)[number];

export const STUDIO_BUDGET_TIERS = Object.freeze([4, 10, 40] as const);
export type StudioBudgetTier = (typeof STUDIO_BUDGET_TIERS)[number];

export interface WorkbenchStudioStage {
  readonly stage: string;
  readonly label: string;
  readonly virtualSiliconEvidenceAllowed: boolean;
}

export const WORKBENCH_STUDIO_STAGES: readonly WorkbenchStudioStage[] = Object.freeze([
  { stage: "COMMERCIAL_ENTRY", label: "Commercial Entry", virtualSiliconEvidenceAllowed: false },
  { stage: "WORKSPACE_A", label: "Workspace A", virtualSiliconEvidenceAllowed: false },
  { stage: "WORKBENCH_B", label: "Workbench B", virtualSiliconEvidenceAllowed: false },
  { stage: "PROOF", label: "Proof", virtualSiliconEvidenceAllowed: true },
  { stage: "ACCEPTANCE", label: "Acceptance", virtualSiliconEvidenceAllowed: true },
  { stage: "PAID_CONVERSION", label: "Paid Conversion", virtualSiliconEvidenceAllowed: false },
  { stage: "WORKSPACE_A_REENTRY", label: "Workspace A Re-entry", virtualSiliconEvidenceAllowed: false },
]);

export interface WorkbenchStudioControls {
  readonly workloadClass: StudioWorkloadClass;
  readonly budgetUnits: StudioBudgetTier;
  readonly includeVirtualSiliconEvidence: boolean;
}

export const WORKBENCH_STUDIO_DEFAULT_CONTROLS: WorkbenchStudioControls = Object.freeze({
  workloadClass: "matrix-mult",
  budgetUnits: 10,
  includeVirtualSiliconEvidence: true,
});

export function buildWorkbenchStudioQueryUrl(controls: WorkbenchStudioControls): string {
  return (
    STUDIO_API_ROUTE +
    "?workloadClass=" +
    encodeURIComponent(controls.workloadClass) +
    "&budgetUnits=" +
    String(controls.budgetUnits) +
    "&includeVirtualSiliconEvidence=" +
    String(controls.includeVirtualSiliconEvidence)
  );
}

// ---------------------------------------------------------------------------
// Fail-closed payload reading (no fabricated values)
// ---------------------------------------------------------------------------

export interface WorkbenchStudioResultRow {
  readonly workloadClass: string;
  readonly budgetUnits: number;
  readonly beforeJ: number;
  readonly afterJ: number;
  readonly deltaJ: number;
  readonly vcGainRatio: number;
  readonly exactnessVerified: boolean;
  readonly cpuGatePassed: boolean;
  readonly virtualSiliconMode: string | null;
  readonly evidenceOnly: boolean | null;
  readonly canOverrideCpuGate: boolean | null;
  readonly customerSavingsStatus: string;
}

export interface WorkbenchStudioView {
  readonly kind: "STUDIO_SNAPSHOT" | "STUDIO_INTERACTIVE_DRY_RUN";
  readonly studioSnapshotManifestSha256: string;
  readonly rows: readonly WorkbenchStudioResultRow[];
}

export type WorkbenchStudioReadResult =
  | { readonly ok: true; readonly view: WorkbenchStudioView }
  | { readonly ok: false; readonly reason: string };

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function isFiniteNumber(value: unknown): value is number {
  return typeof value === "number" && Number.isFinite(value);
}

function isSha256(value: unknown): value is string {
  return typeof value === "string" && /^[0-9a-f]{64}$/.test(value);
}

function readRow(value: unknown): WorkbenchStudioResultRow | null {
  if (!isRecord(value)) return null;
  if (typeof value.workloadClass !== "string" || !isFiniteNumber(value.budgetUnits)) return null;
  if (
    !isFiniteNumber(value.beforeJ) ||
    !isFiniteNumber(value.afterJ) ||
    !isFiniteNumber(value.deltaJ) ||
    !isFiniteNumber(value.vcGainRatio)
  ) {
    return null;
  }
  const vs = isRecord(value.virtualSiliconEvidence) ? value.virtualSiliconEvidence : null;
  const record = isRecord(value.record) ? value.record : null;
  return {
    workloadClass: value.workloadClass,
    budgetUnits: value.budgetUnits,
    beforeJ: value.beforeJ,
    afterJ: value.afterJ,
    deltaJ: value.deltaJ,
    vcGainRatio: value.vcGainRatio,
    exactnessVerified: value.exactnessVerified === true,
    cpuGatePassed: value.cpuGatePassed === true,
    virtualSiliconMode: vs && typeof vs.mode === "string" ? vs.mode : null,
    evidenceOnly: vs ? vs.evidenceOnly === true : null,
    canOverrideCpuGate: vs ? vs.canOverrideCpuGate === true : null,
    customerSavingsStatus:
      record && typeof record.customerSavingsStatus === "string"
        ? record.customerSavingsStatus
        : "UNMEASURED_UNTIL_CUSTOMER_RUN",
  };
}

export function readWorkbenchStudioPayload(httpStatus: number, body: unknown): WorkbenchStudioReadResult {
  if (httpStatus === 404) return { ok: false, reason: "STUDIO_API_NOT_YET_AVAILABLE_ON_THIS_DEPLOYMENT" };
  if (!isRecord(body)) return { ok: false, reason: "HTTP " + String(httpStatus) + " · STUDIO_RESPONSE_NOT_JSON_OBJECT" };
  if (httpStatus === 400 || body.ok === false) {
    const code = typeof body.code === "string" ? body.code : "STUDIO_QUERY_REJECTED_FAIL_CLOSED";
    return { ok: false, reason: "HTTP " + String(httpStatus) + " · " + code };
  }
  if (httpStatus !== 200) return { ok: false, reason: "HTTP " + String(httpStatus) + " · STUDIO_API_UNAVAILABLE" };

  const snapshotCandidate = isRecord(body.snapshot) ? body.snapshot : body;
  if (!isSha256(snapshotCandidate.studioSnapshotManifestSha256)) {
    return { ok: false, reason: "STUDIO_SNAPSHOT_MALFORMED_FAIL_CLOSED" };
  }
  const digest = snapshotCandidate.studioSnapshotManifestSha256;

  if (body.status === "STUDIO_INTERACTIVE_DRY_RUN") {
    if (!Array.isArray(body.results) || body.results.length === 0) {
      return { ok: false, reason: "STUDIO_INTERACTIVE_RESULTS_MISSING_FAIL_CLOSED" };
    }
    const rows: WorkbenchStudioResultRow[] = [];
    for (const r of body.results) {
      const row = readRow(r);
      if (row === null) return { ok: false, reason: "STUDIO_INTERACTIVE_RESULT_MALFORMED_FAIL_CLOSED" };
      if (row.virtualSiliconMode !== null && (row.virtualSiliconMode !== "SIMULATION_ONLY" || row.canOverrideCpuGate === true)) {
        return { ok: false, reason: "VIRTUAL_SILICON_BOUNDARY_VIOLATION_FAIL_CLOSED" };
      }
      rows.push(row);
    }
    return { ok: true, view: { kind: "STUDIO_INTERACTIVE_DRY_RUN", studioSnapshotManifestSha256: digest, rows } };
  }

  return { ok: true, view: { kind: "STUDIO_SNAPSHOT", studioSnapshotManifestSha256: digest, rows: [] } };
}

type LoadState =
  | { readonly phase: "LOADING" }
  | { readonly phase: "READY"; readonly view: WorkbenchStudioView }
  | { readonly phase: "ERROR"; readonly reason: string };

function fmt(value: number, digits = 2): string {
  return value.toLocaleString("en-US", { maximumFractionDigits: digits });
}

export function ComputeLoopWorkbenchMount() {
  const [controls, setControls] = useState<WorkbenchStudioControls>(WORKBENCH_STUDIO_DEFAULT_CONTROLS);
  const [state, setState] = useState<LoadState>({ phase: "LOADING" });
  const requestSeq = useRef(0);

  useEffect(() => {
    const seq = ++requestSeq.current;
    const controller = new AbortController();
    fetch(buildWorkbenchStudioQueryUrl(controls), { method: "GET", cache: "no-store", signal: controller.signal })
      .then(async (res) => {
        let body: unknown = null;
        try {
          body = (await res.json()) as unknown;
        } catch {
          body = null;
        }
        if (seq !== requestSeq.current) return;
        const read = readWorkbenchStudioPayload(res.status, body);
        setState(read.ok ? { phase: "READY", view: read.view } : { phase: "ERROR", reason: read.reason });
      })
      .catch((err: unknown) => {
        if (controller.signal.aborted || seq !== requestSeq.current) return;
        setState({ phase: "ERROR", reason: "STUDIO_API_UNREACHABLE · " + (err instanceof Error ? err.message : "network error") });
      });
    return () => controller.abort();
  }, [controls]);

  const pill = (active: boolean) =>
    "rounded-full px-3 py-1 text-xs transition-colors " +
    (active ? "bg-white text-zinc-950" : "border border-zinc-800 text-zinc-400 hover:text-zinc-200");

  return (
    <section
      data-m286-compute-loop-workbench-mount
      aria-label={WORKBENCH_STUDIO_HEADING}
      className="mt-10 rounded-2xl border border-zinc-800/80 bg-zinc-950/60 p-8"
    >
      <header className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <p className="text-[11px] uppercase tracking-[0.2em] text-zinc-500">Compute / Silicon</p>
          <h2 className="mt-2 text-2xl font-light tracking-tight text-white">{WORKBENCH_STUDIO_HEADING}</h2>
          <p className="mt-2 max-w-xl text-sm leading-relaxed text-zinc-400">
            One calm view of the commercial loop, from first contact to acceptance. Every figure is read
            live from the read-only studio API; if it cannot be verified, nothing is shown.
          </p>
        </div>
        <div className="flex flex-wrap gap-2 text-[11px]">
          <span className="rounded-full border border-emerald-900/60 px-3 py-1 text-emerald-300">CPU_LIVE sole live substrate</span>
          <span className="rounded-full border border-violet-900/60 px-3 py-1 text-violet-300">
            Virtual Silicon SIMULATION_ONLY · evidenceOnly · canOverrideCpuGate: false
          </span>
          <span className="rounded-full border border-zinc-800 px-3 py-1 text-zinc-400">
            customer savings: UNMEASURED_UNTIL_CUSTOMER_RUN
          </span>
        </div>
      </header>

      {/* 7-stage commercial pipeline strip */}
      <ol data-m286-pipeline-strip className="mt-8 grid grid-cols-2 gap-2 sm:grid-cols-4 lg:grid-cols-7">
        {WORKBENCH_STUDIO_STAGES.map((s, i) => (
          <li key={s.stage} data-workbench-studio-stage={s.stage} className="rounded-xl border border-zinc-800/70 px-3 py-3">
            <span className="block text-[10px] text-zinc-600">{String(i + 1).padStart(2, "0")}</span>
            <span className="mt-1 block text-xs text-zinc-200">{s.label}</span>
            {s.virtualSiliconEvidenceAllowed ? (
              <span className="mt-1 block text-[10px] text-violet-300">VS SIMULATION_ONLY added evidence</span>
            ) : null}
          </li>
        ))}
      </ol>

      {/* Interactive controls */}
      <div className="mt-8 flex flex-wrap gap-6 text-sm">
        <div role="group" aria-label="Workload class" className="flex flex-wrap items-center gap-2">
          <span className="mr-1 text-xs text-zinc-500">Workload</span>
          {STUDIO_WORKLOAD_CLASSES.map((c) => (
            <button
              key={c}
              type="button"
              aria-pressed={controls.workloadClass === c}
              onClick={() => { setState({ phase: "LOADING" }); setControls((prev) => ({ ...prev, workloadClass: c })); }}
              className={pill(controls.workloadClass === c)}
            >
              {c}
            </button>
          ))}
        </div>
        <div role="group" aria-label="Budget tier" className="flex flex-wrap items-center gap-2">
          <span className="mr-1 text-xs text-zinc-500">Budget</span>
          {STUDIO_BUDGET_TIERS.map((b) => (
            <button
              key={b}
              type="button"
              aria-pressed={controls.budgetUnits === b}
              onClick={() => { setState({ phase: "LOADING" }); setControls((prev) => ({ ...prev, budgetUnits: b })); }}
              className={pill(controls.budgetUnits === b)}
            >
              {b}
            </button>
          ))}
        </div>
        <label className="flex items-center gap-2 text-xs text-zinc-400">
          <input
            type="checkbox"
            checked={controls.includeVirtualSiliconEvidence}
            onChange={(e) => {
              const checked = e.target.checked;
              setState({ phase: "LOADING" });
              setControls((prev) => ({ ...prev, includeVirtualSiliconEvidence: checked }));
            }}
          />
          Show Virtual Silicon SIMULATION_ONLY evidence (Proof / Acceptance only)
        </label>
      </div>

      {/* Results / fail-closed states */}
      <div className="mt-8 min-h-[96px]" aria-live="polite">
        {state.phase === "LOADING" ? (
          <p data-m286-state="LOADING" className="text-sm text-zinc-500">Loading studio evidence…</p>
        ) : null}
        {state.phase === "ERROR" ? (
          <div data-m286-state="ERROR" role="alert" className="rounded-xl border border-zinc-700 bg-zinc-900/40 px-4 py-3 text-sm text-zinc-200">
            Studio evidence unavailable — failed closed. No metrics are shown.
            <span className="mt-1 block font-mono text-[11px] text-zinc-400">{state.reason}</span>
          </div>
        ) : null}
        {state.phase === "READY" ? (
          <div data-m286-state="READY">
            <p className="text-xs text-zinc-500">
              {state.view.kind} · studioSnapshotManifestSha256{" "}
              <span className="font-mono text-zinc-400">{state.view.studioSnapshotManifestSha256.slice(0, 16)}…</span>
            </p>
            {state.view.rows.length > 0 ? (
              <ul className="mt-4 divide-y divide-zinc-800/70">
                {state.view.rows.map((r) => (
                  <li key={r.workloadClass + ":" + String(r.budgetUnits)} className="flex flex-wrap items-baseline justify-between gap-3 py-3 text-sm">
                    <span className="text-zinc-200">
                      {r.workloadClass} · budget {r.budgetUnits}
                    </span>
                    <span className="text-zinc-400">
                      CPU_LIVE deterministic cost {fmt(r.beforeJ, 0)} → {fmt(r.afterJ, 0)} · ΔJ {fmt(r.deltaJ, 0)} · VC gain{" "}
                      {fmt(r.vcGainRatio)}x · exact {String(r.exactnessVerified)} · CPU gate {String(r.cpuGatePassed)}
                    </span>
                    <span className="w-full text-[11px] text-zinc-500">
                      VS {r.virtualSiliconMode ?? "not requested"}
                      {r.evidenceOnly !== null ? " · evidenceOnly: " + String(r.evidenceOnly) : ""}
                      {r.canOverrideCpuGate !== null ? " · canOverrideCpuGate: " + String(r.canOverrideCpuGate) : ""} ·{" "}
                      {r.customerSavingsStatus}
                    </span>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="mt-3 text-sm text-zinc-400">Sealed studio snapshot loaded. Choose a workload to run a dry-run estimate.</p>
            )}
          </div>
        ) : null}
      </div>

      <footer data-m286-honesty-footer className="mt-8 border-t border-zinc-800/70 pt-4 text-[11px] leading-relaxed text-zinc-500">
        {WORKBENCH_STUDIO_HONESTY_FOOTER}
      </footer>
    </section>
  );
}

export default isolateWorkbenchPanel(ComputeLoopWorkbenchMount);
