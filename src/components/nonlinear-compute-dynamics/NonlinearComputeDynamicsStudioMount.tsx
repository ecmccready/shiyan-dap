"use client";

import { isolateWorkbenchPanel } from "@/components/commercial/WorkbenchPanelBoundary";

/**
 * M386 - Additive /workbench Nonlinear Compute Dynamics Studio mount.
 * PR 19 of 20 in the M368-M387 Shiyan Multiscale Virtual Chip - Nonlinear Compute Dynamics Engine
 * sequential additive rollout (Pass 4: Calm /workbench UI/UX Loop).
 *
 * Browser-safe "use client" mount. Imports only React, so it compiles cleanly against origin/main
 * without importing any unmerged Pass 4 panel.
 *
 * On mount it reads the read-only Studio API:
 *   GET /api/v1/orchestrator/nonlinear-compute-dynamics
 * with cache: "no-store" and an AbortController. The body is validated fail-closed by
 * validateNonlinearDynamicsStudioPayload before any figure renders.
 *
 * The server-rendered frame is the calm loading state with the three dynamics tabs and zero figures.
 * On any non-200, network error, or invalid payload, the mount renders only the calm no-number
 * "Nonlinear compute dynamics unavailable" banner.
 *
 * Honesty: CPU_LIVE is the sole live customer execution substrate. Virtual Silicon and the virtual
 * chip dynamics are SIMULATION_ONLY added evidence (evidenceOnly: true, canOverrideCpuGate: false).
 * The acquisition gate stays LOCKED (0 of 5). Customer savings remain UNMEASURED_UNTIL_CUSTOMER_RUN.
 */

import { useEffect, useState } from "react";

export const M386_MILESTONE = "M386" as const;
export const M386_CONTRACT = "aethel.nonlinear-compute-dynamics.m386-nonlinear-dynamics-workbench-mount/1" as const;
export const M386_PR_POSITION = "PR 19 of 20 (M368-M387 Nonlinear Compute Dynamics Engine)" as const;

export const NONLINEAR_DYNAMICS_API_ROUTE = "/api/v1/orchestrator/nonlinear-compute-dynamics" as const;
export const NONLINEAR_DYNAMICS_FETCH_CACHE = "no-store" as const;
export const NONLINEAR_DYNAMICS_PAYLOAD_CONTRACT = "aethel.nonlinear-compute-dynamics.m382-nonlinear-compute-dynamics-studio-api/1" as const;

export const DYNAMICS_SECTION_LABEL = "Multiscale Virtual Chip · Nonlinear Compute Dynamics Studio" as const;
export const DYNAMICS_EYEBROW = "Multiscale Virtual Chip · Nonlinear Compute Dynamics" as const;
export const DYNAMICS_HEADLINE = "Model the contention. Verify the improvement on CPU_LIVE." as const;
export const DYNAMICS_SUBLINE =
  "Five interacting scales, Blackwell-reference calibration, and a recursive predict, execute, measure, learn loop, shown only from a confirmed read-only record." as const;
export const DYNAMICS_UNAVAILABLE_TITLE = "Nonlinear compute dynamics unavailable" as const;
export const DYNAMICS_UNAVAILABLE_BODY =
  "The nonlinear compute dynamics record could not be confirmed, so no state, calibration, or improvement figures are shown. Refresh the studio view, or return once the read-only dynamics record is available." as const;
export const DYNAMICS_LOADING_TEXT = "Loading the nonlinear compute dynamics." as const;
export const DYNAMICS_HONESTY_FOOTER =
  "CPU_LIVE sole live substrate · Virtual Silicon SIMULATION_ONLY · canOverrideCpuGate: false · Acquisition gate LOCKED (0 of 5) · Customer savings UNMEASURED_UNTIL_CUSTOMER_RUN · Physical board: needs real board" as const;

export const DYNAMICS_TABS = ["state_coupling", "blackwell_calibration", "predict_execute_learn"] as const;
export type DynamicsTab = (typeof DYNAMICS_TABS)[number];

export const DYNAMICS_TAB_LABELS: Readonly<Record<DynamicsTab, string>> = Object.freeze({
  state_coupling: "State & coupling",
  blackwell_calibration: "Blackwell-reference calibration",
  predict_execute_learn: "Predict → Execute → Measure → Learn",
});

export const STATE_COMPONENTS = ["C", "M", "B", "L", "P"] as const;
export type StateComponent = (typeof STATE_COMPONENTS)[number];

export const BENCHMARK_CLASSES = ["matrix-mult", "memory-hierarchy", "interconnect-network", "llm-inference-runtime"] as const;

const TOLERANCE = 1e-9;

export interface StateCouplingSection {
  readonly scales: readonly { readonly label: string; readonly mode: "CPU_LIVE_GOVERNED" | "SIMULATION_ONLY" }[];
  readonly stateVector: readonly { readonly component: StateComponent; readonly value: number }[];
  readonly quadraticDominanceOnset: number;
  readonly cliffThreshold: number;
}

export interface CalibrationSection {
  readonly classes: readonly {
    readonly classId: string;
    readonly observedCostRatio: number;
    readonly predictedCostRatio: number;
    readonly residual: number;
    readonly residualBound: number;
    readonly withinResidualBound: boolean;
  }[];
}

export interface LearnSection {
  readonly epochs: readonly { readonly epochId: string; readonly incumbentValue: number; readonly decision: string }[];
  readonly verifiedRollbackCount: number;
  readonly startValue: number;
  readonly endValue: number;
}

export interface NonlinearDynamicsStudioModel {
  readonly stateCoupling: StateCouplingSection;
  readonly calibration: CalibrationSection;
  readonly learn: LearnSection;
}

export type DynamicsRejectionCode =
  | "REJECTED_NON_200"
  | "REJECTED_MISSING_DATA"
  | "REJECTED_MALFORMED_DATA"
  | "REJECTED_UNKNOWN_CONTRACT"
  | "REJECTED_BOUNDARY_DISHONEST"
  | "REJECTED_SECTION_INVALID";

export type DynamicsValidation =
  | { readonly ok: true; readonly model: NonlinearDynamicsStudioModel }
  | { readonly ok: false; readonly code: DynamicsRejectionCode; readonly detail: string };

function isRecord(value: unknown): value is Record<string, unknown> {
  return value !== null && typeof value === "object" && !Array.isArray(value);
}

function finite(value: unknown): value is number {
  return typeof value === "number" && Number.isFinite(value);
}

function reject(code: DynamicsRejectionCode, detail: string): DynamicsValidation {
  return { ok: false, code, detail };
}

const SCALE_LABELS = ["Workload", "Kernel", "Virtual Chip (SIMULATION_ONLY)", "Interconnect", "Autonomous Optimization"] as const;
const EPOCH_IDS = ["E_0", "E_1", "E_2", "E_3", "E_4", "E_5"] as const;
const DECISIONS = ["BASELINE", "PROMOTED_VERIFIED_GAIN", "ROLLED_BACK_FAIL_CLOSED"] as const;

export function validateNonlinearDynamicsStudioPayload(payload: unknown): DynamicsValidation {
  try {
    if (payload === undefined || payload === null) return reject("REJECTED_MISSING_DATA", "payload missing");
    if (!isRecord(payload)) return reject("REJECTED_MALFORMED_DATA", "payload is not an object");
    if (payload.contract !== NONLINEAR_DYNAMICS_PAYLOAD_CONTRACT) return reject("REJECTED_UNKNOWN_CONTRACT", "contract mismatch");
    const b = payload.boundaries;
    if (
      !isRecord(b) ||
      b.liveExecutionSubstrate !== "CPU_LIVE" ||
      b.virtualSiliconStatus !== "SIMULATION_ONLY" ||
      b.canOverrideCpuGate !== false ||
      b.acquisitionGateStatus !== "LOCKED_0_OF_5" ||
      b.customerSavingsStatus !== "UNMEASURED_UNTIL_CUSTOMER_RUN" ||
      b.physicalBoardStatus !== "needs real board"
    ) {
      return reject("REJECTED_BOUNDARY_DISHONEST", "honesty boundaries missing or altered");
    }

    const sc = payload.stateCoupling;
    if (!isRecord(sc) || !Array.isArray(sc.scales) || sc.scales.length !== 5 || !Array.isArray(sc.stateVector) || sc.stateVector.length !== 5) {
      return reject("REJECTED_SECTION_INVALID", "state coupling section invalid");
    }
    const scales: { label: string; mode: "CPU_LIVE_GOVERNED" | "SIMULATION_ONLY" }[] = [];
    for (let i = 0; i < 5; i += 1) {
      const s: unknown = sc.scales[i];
      if (!isRecord(s) || s.label !== SCALE_LABELS[i]) return reject("REJECTED_SECTION_INVALID", "scale mismatch");
      const expectedMode = i === 2 ? "SIMULATION_ONLY" : "CPU_LIVE_GOVERNED";
      if (s.mode !== expectedMode) return reject("REJECTED_SECTION_INVALID", "scale mode mismatch");
      scales.push({ label: SCALE_LABELS[i], mode: expectedMode });
    }
    const stateVector: { component: StateComponent; value: number }[] = [];
    for (let i = 0; i < 5; i += 1) {
      const c: unknown = sc.stateVector[i];
      if (!isRecord(c) || c.component !== STATE_COMPONENTS[i] || !finite(c.value) || c.value < 0 || c.value > 1) {
        return reject("REJECTED_SECTION_INVALID", "state component invalid");
      }
      stateVector.push({ component: STATE_COMPONENTS[i], value: c.value });
    }
    if (!finite(sc.quadraticDominanceOnset) || !finite(sc.cliffThreshold) || sc.quadraticDominanceOnset <= 0 || sc.cliffThreshold <= sc.quadraticDominanceOnset) {
      return reject("REJECTED_SECTION_INVALID", "cliff thresholds invalid");
    }

    const cal = payload.calibration;
    if (!isRecord(cal) || !Array.isArray(cal.classes) || cal.classes.length !== 4) return reject("REJECTED_SECTION_INVALID", "calibration section invalid");
    const classes: CalibrationSection["classes"][number][] = [];
    for (let i = 0; i < 4; i += 1) {
      const c: unknown = cal.classes[i];
      if (!isRecord(c) || c.classId !== BENCHMARK_CLASSES[i]) return reject("REJECTED_SECTION_INVALID", "class mismatch");
      if (!finite(c.observedCostRatio) || !finite(c.predictedCostRatio) || !finite(c.residual) || !finite(c.residualBound)) {
        return reject("REJECTED_SECTION_INVALID", "class figures invalid");
      }
      if (c.observedCostRatio <= 0 || c.predictedCostRatio <= 0 || c.residualBound <= 0) return reject("REJECTED_SECTION_INVALID", "class figures non-positive");
      if (Math.abs(c.residual - (c.predictedCostRatio - c.observedCostRatio)) > TOLERANCE) return reject("REJECTED_SECTION_INVALID", "residual mismatch");
      const within = Math.abs(c.residual) <= c.residualBound + TOLERANCE;
      if (c.withinResidualBound !== within) return reject("REJECTED_SECTION_INVALID", "residual bound status mismatch");
      if (c.predictionMode !== "SIMULATION_ONLY") return reject("REJECTED_SECTION_INVALID", "prediction not SIMULATION_ONLY");
      classes.push({
        classId: BENCHMARK_CLASSES[i],
        observedCostRatio: c.observedCostRatio,
        predictedCostRatio: c.predictedCostRatio,
        residual: c.residual,
        residualBound: c.residualBound,
        withinResidualBound: within,
      });
    }

    const ln = payload.learn;
    if (!isRecord(ln) || !Array.isArray(ln.epochs) || ln.epochs.length !== 6) return reject("REJECTED_SECTION_INVALID", "learn section invalid");
    const epochs: { epochId: string; incumbentValue: number; decision: string }[] = [];
    let rollbacks = 0;
    for (let i = 0; i < 6; i += 1) {
      const e: unknown = ln.epochs[i];
      if (!isRecord(e) || e.epochId !== EPOCH_IDS[i] || !finite(e.incumbentValue) || e.incumbentValue <= 0) {
        return reject("REJECTED_SECTION_INVALID", "epoch invalid");
      }
      if (typeof e.decision !== "string" || !(DECISIONS as readonly string[]).includes(e.decision)) return reject("REJECTED_SECTION_INVALID", "decision invalid");
      if ((i === 0) !== (e.decision === "BASELINE")) return reject("REJECTED_SECTION_INVALID", "baseline position invalid");
      if (i > 0 && e.incumbentValue < epochs[i - 1].incumbentValue - TOLERANCE) return reject("REJECTED_SECTION_INVALID", "trajectory not monotone");
      if (e.decision === "ROLLED_BACK_FAIL_CLOSED") {
        if (i > 0 && Math.abs(e.incumbentValue - epochs[i - 1].incumbentValue) > TOLERANCE) return reject("REJECTED_SECTION_INVALID", "rollback did not restore incumbent");
        rollbacks += 1;
      }
      epochs.push({ epochId: EPOCH_IDS[i], incumbentValue: e.incumbentValue, decision: e.decision });
    }
    if (ln.verifiedRollbackCount !== rollbacks) return reject("REJECTED_SECTION_INVALID", "rollback count mismatch");

    return {
      ok: true,
      model: {
        stateCoupling: { scales, stateVector, quadraticDominanceOnset: sc.quadraticDominanceOnset, cliffThreshold: sc.cliffThreshold },
        calibration: { classes },
        learn: { epochs, verifiedRollbackCount: rollbacks, startValue: epochs[0].incumbentValue, endValue: epochs[5].incumbentValue },
      },
    };
  } catch {
    return reject("REJECTED_MALFORMED_DATA", "payload could not be read");
  }
}

export function readNonlinearDynamicsApiResponse(ok: boolean, body: unknown): DynamicsValidation {
  if (!ok) return reject("REJECTED_NON_200", "non-200 response");
  return validateNonlinearDynamicsStudioPayload(body);
}

export interface NonlinearDynamicsStudioFrameProps {
  readonly status: "loading" | "ready" | "unavailable";
  readonly model: NonlinearDynamicsStudioModel | null;
  readonly activeTab?: DynamicsTab;
}

const PILL = "rounded-full border px-3 py-1 text-xs font-medium transition-colors";
const PILL_ON = PILL + " border-slate-900 bg-slate-900 text-white dark:border-slate-100 dark:bg-slate-100 dark:text-slate-900";
const PILL_OFF = PILL + " border-slate-200 text-slate-600 hover:border-slate-400 dark:border-slate-800 dark:text-slate-300";

function fmt(value: number): string {
  return value.toFixed(2);
}

function fmtRatio(value: number): string {
  return value.toFixed(4);
}

function StateCouplingTab(props: { readonly section: StateCouplingSection }) {
  const s = props.section;
  return (
    <div data-nonlinear-dynamics-state className="space-y-5">
      <ul className="grid gap-2 sm:grid-cols-3 lg:grid-cols-5">
        {s.scales.map((scale) => (
          <li key={scale.label} data-nonlinear-dynamics-scale={scale.label} className="rounded-2xl border border-slate-200 px-4 py-3 dark:border-slate-800">
            <span className="block text-sm font-medium text-slate-800 dark:text-slate-100">{scale.label}</span>
            <span className="mt-1 block text-[11px] text-slate-500 dark:text-slate-400">{scale.mode === "SIMULATION_ONLY" ? "SIMULATION_ONLY" : "CPU_LIVE governed"}</span>
          </li>
        ))}
      </ul>
      <div className="grid gap-4 sm:grid-cols-2">
        <div className="rounded-2xl border border-slate-200 p-5 dark:border-slate-800">
          <p className="text-sm font-medium text-slate-800 dark:text-slate-100">State vector X(t) = [C, M, B, L, P]</p>
          <ul className="mt-3 space-y-2 text-xs">
            {s.stateVector.map((c) => (
              <li key={c.component} data-nonlinear-dynamics-component={c.component} className="flex justify-between gap-3">
                <span className="font-mono text-slate-700 dark:text-slate-200">{c.component}</span>
                <span className="font-mono text-slate-700 dark:text-slate-200">{fmt(c.value)}</span>
              </li>
            ))}
          </ul>
        </div>
        <div className="rounded-2xl border border-slate-200 p-5 text-xs dark:border-slate-800">
          <p className="text-sm font-medium text-slate-800 dark:text-slate-100">Quadratic u² contention thresholds</p>
          <p className="mt-3 flex justify-between text-slate-500 dark:text-slate-400">Dominance onset <span className="font-mono text-slate-700 dark:text-slate-200">{fmt(s.quadraticDominanceOnset)}</span></p>
          <p className="mt-2 flex justify-between text-slate-500 dark:text-slate-400">Contention cliff <span className="font-mono text-slate-700 dark:text-slate-200">{fmt(s.cliffThreshold)}</span></p>
        </div>
      </div>
    </div>
  );
}

function CalibrationTab(props: { readonly section: CalibrationSection }) {
  return (
    <div data-nonlinear-dynamics-calibration className="space-y-4">
      <p className="text-xs leading-relaxed text-slate-500 dark:text-slate-400">
        Zero GPU claim: Blackwell is a structural workload-class reference only. Nothing here is measured on a GPU.
      </p>
      <div className="overflow-x-auto rounded-2xl border border-slate-200 dark:border-slate-800">
        <table className="w-full text-xs">
          <thead>
            <tr className="text-left text-slate-500 dark:text-slate-400">
              <th className="px-4 py-3 font-medium">Class</th>
              <th className="px-4 py-3 font-medium">CPU_LIVE observed ratio</th>
              <th className="px-4 py-3 font-medium">SIMULATION_ONLY prediction</th>
              <th className="px-4 py-3 font-medium">Residual</th>
              <th className="px-4 py-3 font-medium">Bound</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100 dark:divide-slate-800/80">
            {props.section.classes.map((c) => (
              <tr key={c.classId} data-nonlinear-dynamics-class={c.classId}>
                <td className="px-4 py-2.5 font-mono text-slate-700 dark:text-slate-200">{c.classId}</td>
                <td className="px-4 py-2.5 font-mono text-slate-700 dark:text-slate-200">{fmtRatio(c.observedCostRatio)}</td>
                <td className="px-4 py-2.5 font-mono text-slate-700 dark:text-slate-200">{fmtRatio(c.predictedCostRatio)}</td>
                <td className="px-4 py-2.5 font-mono text-slate-700 dark:text-slate-200">{(c.residual >= 0 ? "+" : "−") + Math.abs(c.residual).toFixed(4)}</td>
                <td className="px-4 py-2.5 font-mono text-slate-700 dark:text-slate-200">±{fmtRatio(c.residualBound)} · {c.withinResidualBound ? "within" : "outside"}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}

function LearnTab(props: { readonly section: LearnSection }) {
  const s = props.section;
  return (
    <div data-nonlinear-dynamics-learn className="space-y-4">
      <div className="grid gap-4 sm:grid-cols-3">
        <div className="rounded-2xl border border-slate-200 bg-slate-50/60 p-5 dark:border-slate-800 dark:bg-slate-900/40">
          <p className="text-xs uppercase tracking-wider text-slate-400 dark:text-slate-500">Verified Value, E_0 → E_5</p>
          <p className="mt-2 font-mono text-xl text-slate-900 dark:text-slate-50">{fmt(s.startValue)} → {fmt(s.endValue)}</p>
        </div>
        <div className="rounded-2xl border border-slate-200 p-5 dark:border-slate-800">
          <p className="text-xs uppercase tracking-wider text-slate-400 dark:text-slate-500">Verified rollbacks</p>
          <p data-nonlinear-dynamics-rollbacks className="mt-2 font-mono text-xl text-slate-900 dark:text-slate-50">{s.verifiedRollbackCount}</p>
        </div>
        <div className="rounded-2xl border border-slate-200 p-5 dark:border-slate-800">
          <p className="text-xs uppercase tracking-wider text-slate-400 dark:text-slate-500">Value objective</p>
          <p className="mt-2 text-xs text-slate-600 dark:text-slate-300">Verified useful computation / total cost</p>
        </div>
      </div>
      <ol className="grid grid-cols-3 gap-2 sm:grid-cols-6">
        {s.epochs.map((e) => (
          <li key={e.epochId} data-nonlinear-dynamics-epoch={e.epochId} className="rounded-2xl border border-slate-200 px-3 py-3 text-center dark:border-slate-800">
            <span className="block font-mono text-xs font-medium text-slate-800 dark:text-slate-100">{e.epochId}</span>
            <span className="mt-1 block font-mono text-[11px] text-slate-500 dark:text-slate-400">{fmt(e.incumbentValue)}</span>
          </li>
        ))}
      </ol>
    </div>
  );
}

export function NonlinearDynamicsStudioFrame(props: NonlinearDynamicsStudioFrameProps) {
  const [tab, setTab] = useState<DynamicsTab>(props.activeTab ?? "state_coupling");
  const ready = props.status === "ready" && props.model !== null;

  if (props.status === "unavailable" || (props.status === "ready" && props.model === null)) {
    return (
      <section
        data-nonlinear-dynamics-studio
        data-nonlinear-dynamics-state="unavailable"
        aria-label={DYNAMICS_SECTION_LABEL}
        className="mt-10 space-y-6 rounded-3xl border border-slate-200 bg-white p-6 text-slate-700 sm:p-8 dark:border-slate-800 dark:bg-slate-950 dark:text-slate-300"
      >
        <p className="text-[11px] font-medium uppercase tracking-wider text-slate-400 dark:text-slate-500">{DYNAMICS_EYEBROW}</p>
        <div
          data-nonlinear-dynamics-banner="unavailable"
          role="status"
          className="rounded-2xl border border-slate-200 bg-slate-50 px-6 py-5 text-sm leading-relaxed text-slate-600 dark:border-slate-800 dark:bg-slate-900/40 dark:text-slate-300"
        >
          <p className="font-medium text-slate-700 dark:text-slate-200">{DYNAMICS_UNAVAILABLE_TITLE}</p>
          <p className="mt-1">{DYNAMICS_UNAVAILABLE_BODY}</p>
        </div>
        <p data-nonlinear-dynamics-footer className="text-xs leading-relaxed text-slate-400 dark:text-slate-500">{DYNAMICS_HONESTY_FOOTER}</p>
      </section>
    );
  }

  return (
    <section
      data-nonlinear-dynamics-studio
      data-nonlinear-dynamics-state={ready ? "ready" : "loading"}
      data-nonlinear-dynamics-tab={tab}
      aria-label={DYNAMICS_SECTION_LABEL}
      className="mt-10 space-y-6 rounded-3xl border border-slate-200 bg-white p-6 text-slate-700 sm:p-8 dark:border-slate-800 dark:bg-slate-950 dark:text-slate-300"
    >
      <header className="space-y-2">
        <p className="text-[11px] font-medium uppercase tracking-wider text-slate-400 dark:text-slate-500">{DYNAMICS_EYEBROW}</p>
        <h2 className="text-xl font-medium tracking-tight text-slate-900 dark:text-slate-50">{DYNAMICS_HEADLINE}</h2>
        <p className="text-sm leading-relaxed text-slate-500 dark:text-slate-400">{DYNAMICS_SUBLINE}</p>
      </header>

      <div role="tablist" aria-label="Nonlinear compute dynamics views" className="flex flex-wrap gap-2">
        {DYNAMICS_TABS.map((t) => (
          <button
            key={t}
            type="button"
            role="tab"
            data-nonlinear-dynamics-tab-button={t}
            aria-selected={tab === t ? "true" : "false"}
            onClick={() => setTab(t)}
            className={tab === t ? PILL_ON : PILL_OFF}
          >
            {DYNAMICS_TAB_LABELS[t]}
          </button>
        ))}
      </div>

      {!ready || props.model === null ? (
        <div
          data-nonlinear-dynamics-banner="loading"
          role="status"
          className="rounded-2xl border border-slate-200 bg-slate-50 px-6 py-5 text-sm leading-relaxed text-slate-600 dark:border-slate-800 dark:bg-slate-900/40 dark:text-slate-300"
        >
          {DYNAMICS_LOADING_TEXT}
        </div>
      ) : (
        <div data-nonlinear-dynamics-panel={tab} role="tabpanel">
          {tab === "state_coupling" ? (
            <StateCouplingTab section={props.model.stateCoupling} />
          ) : tab === "blackwell_calibration" ? (
            <CalibrationTab section={props.model.calibration} />
          ) : (
            <LearnTab section={props.model.learn} />
          )}
        </div>
      )}

      <p data-nonlinear-dynamics-footer className="text-xs leading-relaxed text-slate-400 dark:text-slate-500">{DYNAMICS_HONESTY_FOOTER}</p>
    </section>
  );
}

export function NonlinearComputeDynamicsStudioMount() {
  const [model, setModel] = useState<NonlinearDynamicsStudioModel | null>(null);
  const [status, setStatus] = useState<"loading" | "ready" | "unavailable">("loading");

  useEffect(() => {
    const controller = new AbortController();
    let active = true;

    async function load(): Promise<void> {
      setStatus("loading");
      try {
        const res = await fetch(NONLINEAR_DYNAMICS_API_ROUTE, {
          cache: NONLINEAR_DYNAMICS_FETCH_CACHE,
          signal: controller.signal,
        });
        let body: unknown = null;
        try {
          body = (await res.json()) as unknown;
        } catch {
          body = null;
        }
        if (!active) return;
        const read = readNonlinearDynamicsApiResponse(res.ok, body);
        if (!read.ok) {
          setModel(null);
          setStatus("unavailable");
        } else {
          setModel(read.model);
          setStatus("ready");
        }
      } catch {
        if (!active || controller.signal.aborted) return;
        setModel(null);
        setStatus("unavailable");
      }
    }

    void load();
    return () => {
      active = false;
      controller.abort();
    };
  }, []);

  return <NonlinearDynamicsStudioFrame status={status} model={model} />;
}

export default isolateWorkbenchPanel(NonlinearComputeDynamicsStudioMount);
