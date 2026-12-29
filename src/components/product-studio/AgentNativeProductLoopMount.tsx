"use client";

import { isolateWorkbenchPanel } from "@/components/commercial/WorkbenchPanelBoundary";

/**
 * M326 - Additive /workbench Agent-Native End-to-End Product Loop mount.
 * PR 19 of 20 in the M308-M327 sequential additive rollout (Pass 4).
 *
 * Browser-safe "use client" mount. Imports only react, because M321 (PR #340) and M323-M325
 * (PRs #342-#344) are not yet on origin/main; nothing that is absent from origin/main is imported.
 * It renders the calm, fail-closed Agent-Native Product Loop shell:
 *   eyebrow  "Shiyan Agent-Native Compute Loop"
 *   headline "Calibration, recursive proof, and pilot acceptance in one loop."
 *   one synchronized SIMULATION_ONLY Virtual Silicon toggle
 *   one verbatim honesty footer
 *
 * On mount (and whenever the Virtual Silicon toggle changes) it reads the read-only API:
 *   GET /api/v1/orchestrator/agent-native-product-studio?includeVirtualSilicon=<false|true>
 * with cache: "no-store" and an AbortController, then validates the body with the pure
 * fail-closed validator validateAgentNativeLoopPayload.
 *
 * The server-rendered frame is the calm loading state: eyebrow, headline and the single verbatim
 * honesty footer, with zero numbers and zero passing verdicts. While the API route is not yet on
 * this deployment (M321, open PR #340), or on any non-200, network error, or invalid payload, the
 * mount fails closed with "Agent-Native Product Studio API unavailable — no metrics displayed."
 * and shows no figures.
 *
 * Honesty: CPU_LIVE is the sole live customer execution substrate. Virtual Silicon is SIMULATION_ONLY
 * added evidence (evidenceOnly: true, canOverrideCpuGate: false) and never overrides the CPU_LIVE
 * gate. Customer savings remain UNMEASURED_UNTIL_CUSTOMER_RUN until real customer runs exist.
 */

import { useEffect, useState } from "react";

export const M326_MILESTONE = "M326" as const;
export const M326_CONTRACT = "aethel.product-studio.workbench-agent-native-product-loop-mount/1" as const;
export const M326_PR_POSITION = "PR 19 of 20 (M308-M327)" as const;

export const AGENT_NATIVE_LOOP_API_ROUTE = "/api/v1/orchestrator/agent-native-product-studio" as const;
export const AGENT_NATIVE_LOOP_FETCH_CACHE = "no-store" as const;
export const AGENT_NATIVE_LOOP_SECTION_LABEL = "Shiyan Agent-Native Compute Loop" as const;
export const AGENT_NATIVE_LOOP_EYEBROW = "Shiyan Agent-Native Compute Loop" as const;
export const AGENT_NATIVE_LOOP_HEADLINE =
  "Calibration, recursive proof, and pilot acceptance in one loop." as const;
export const AGENT_NATIVE_LOOP_SUBLINE =
  "One read-only view of CPU_LIVE calibration, the recursive self() frontier, and pilot acceptance, shown only after the response passes a fail-closed check." as const;
export const AGENT_NATIVE_LOOP_UNAVAILABLE_MESSAGE =
  "Agent-Native Product Studio API unavailable — no metrics displayed." as const;
export const AGENT_NATIVE_LOOP_LOADING_MESSAGE = "Reading the Agent-Native Product Studio snapshot." as const;
export const AGENT_NATIVE_LOOP_VS_TOGGLE_LABEL = "Include optional Virtual Silicon evidence" as const;
export const AGENT_NATIVE_LOOP_VS_TOGGLE_NOTE =
  "Virtual Silicon is SIMULATION_ONLY added evidence. It never overrides the CPU_LIVE acceptance gate." as const;
export const AGENT_NATIVE_LOOP_HONESTY_FOOTER =
  'CPU is the sole live customer execution substrate · GPU/TPU NOT_AVAILABLE · Virtual Silicon SIMULATION_ONLY · 4D-SCP STUB_ONLY · Physical chip NOT_ESTABLISHED · Acquisition gate LOCKED (0 of 5) · Physical board remains "needs real board".' as const;

export const UNMEASURED_STATUS = "UNMEASURED_UNTIL_CUSTOMER_RUN" as const;
export const ACCEPTANCE_CRITERION = "demonstrate repeatable, independently verified net compute improvement" as const;

export const GATE_PASSED_LABEL = "CPU_LIVE acceptance gate passed" as const;
export const GATE_NOT_PASSED_LABEL = "CPU_LIVE acceptance gate not passed — acceptance stays closed" as const;

export type AgentNativeLoopRejectReason =
  | "PAYLOAD_NOT_OBJECT"
  | "CPU_LIVE_GATE_MISSING_OR_NON_BOOLEAN"
  | "CPU_LIVE_GATE_SECTION_INCONSISTENT"
  | "VIRTUAL_SILICON_OVERRIDE_CLAIM"
  | "VIRTUAL_SILICON_NOT_SIMULATION_ONLY"
  | "CUSTOMER_RUN_COUNT_INVALID"
  | "CUSTOMER_SAVINGS_NOT_UNMEASURED";

export interface AgentNativeLoopView {
  readonly cpuLiveGatePassed: boolean;
  readonly gateLabel: typeof GATE_PASSED_LABEL | typeof GATE_NOT_PASSED_LABEL;
  readonly showsPassingVerdict: boolean;
  readonly customerSavingsStatus: string;
  readonly realCustomerRunCount: number | null;
  readonly calibrationStatus: string | null;
  readonly realCpuLiveClassCount: number | null;
  readonly minRequiredCpuLiveClasses: number | null;
  readonly promotionAllowed: boolean | null;
  readonly frontierStrictlyMonotone: boolean | null;
  readonly rollbackVerified: boolean | null;
  readonly virtualSiliconAttached: boolean;
  readonly acceptanceCriterion: string;
}

export type AgentNativeLoopValidation =
  | { readonly ok: true; readonly view: AgentNativeLoopView }
  | { readonly ok: false; readonly reason: AgentNativeLoopRejectReason };

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

/** Walks the payload and reports any Virtual Silicon claim that it can override the CPU_LIVE gate. */
function claimsCpuGateOverride(value: unknown, depth: number): boolean {
  if (depth > 12 || value === null || typeof value !== "object") return false;
  if (Array.isArray(value)) return value.some((v) => claimsCpuGateOverride(v, depth + 1));
  const obj = value as Record<string, unknown>;
  for (const key of Object.keys(obj)) {
    const v = obj[key];
    if ((key === "canOverrideCpuGate" || key === "virtualSiliconCanOverrideCpuGate" || key === "cpuLiveGateAlteredByVirtualSilicon") && v === true) {
      return true;
    }
    if (claimsCpuGateOverride(v, depth + 1)) return true;
  }
  return false;
}

function optionalBoolean(value: unknown): boolean | null {
  return typeof value === "boolean" ? value : null;
}

function optionalCount(value: unknown): number | null {
  return typeof value === "number" && Number.isFinite(value) ? value : null;
}

function optionalString(value: unknown): string | null {
  return typeof value === "string" && value.length > 0 ? value : null;
}

/**
 * Pure, fail-closed validator for the Agent-Native Product Studio API payload.
 * - Rejects non-object payloads and missing / undefined / non-boolean cpuLiveGatePassed.
 * - cpuLiveGatePassed !== true is accepted as data but never yields a passing verdict.
 * - Rejects any Virtual Silicon evidence claiming canOverrideCpuGate: true (or an equivalent override flag).
 * - Enforces UNMEASURED_UNTIL_CUSTOMER_RUN whenever realCustomerRunCount === 0.
 */
export function validateAgentNativeLoopPayload(raw: unknown): AgentNativeLoopValidation {
  if (!isRecord(raw)) return { ok: false, reason: "PAYLOAD_NOT_OBJECT" };

  const gate = raw.cpuLiveGatePassed;
  if (typeof gate !== "boolean") return { ok: false, reason: "CPU_LIVE_GATE_MISSING_OR_NON_BOOLEAN" };

  if (raw.cpuLiveGate !== undefined) {
    if (!isRecord(raw.cpuLiveGate)) return { ok: false, reason: "CPU_LIVE_GATE_SECTION_INCONSISTENT" };
    const nested = raw.cpuLiveGate.cpuLiveGatePassed;
    if (nested !== undefined && nested !== gate) return { ok: false, reason: "CPU_LIVE_GATE_SECTION_INCONSISTENT" };
  }

  if (claimsCpuGateOverride(raw, 0)) return { ok: false, reason: "VIRTUAL_SILICON_OVERRIDE_CLAIM" };

  const vs = raw.optionalVirtualSiliconEvidence;
  if (vs !== undefined && vs !== null) {
    if (!isRecord(vs)) return { ok: false, reason: "VIRTUAL_SILICON_NOT_SIMULATION_ONLY" };
    if (vs.substrate !== "SIMULATION_ONLY" || vs.evidenceOnly !== true) {
      return { ok: false, reason: "VIRTUAL_SILICON_NOT_SIMULATION_ONLY" };
    }
  }

  const evidence = isRecord(raw.customerRunEvidence) ? raw.customerRunEvidence : null;
  const rawCount = evidence ? evidence.realCustomerRunCount : raw.realCustomerRunCount;
  let realCustomerRunCount: number | null = null;
  if (rawCount !== undefined && rawCount !== null) {
    if (typeof rawCount !== "number" || !Number.isInteger(rawCount) || rawCount < 0) {
      return { ok: false, reason: "CUSTOMER_RUN_COUNT_INVALID" };
    }
    realCustomerRunCount = rawCount;
  }

  const topStatus = optionalString(raw.customerSavingsStatus);
  const evidenceStatus = evidence ? optionalString(evidence.customerSavingsStatus) : null;
  const noCustomerRuns = realCustomerRunCount === null || realCustomerRunCount === 0;
  if (noCustomerRuns) {
    if (topStatus !== null && topStatus !== UNMEASURED_STATUS) return { ok: false, reason: "CUSTOMER_SAVINGS_NOT_UNMEASURED" };
    if (evidenceStatus !== null && evidenceStatus !== UNMEASURED_STATUS) return { ok: false, reason: "CUSTOMER_SAVINGS_NOT_UNMEASURED" };
    if (raw.claimedAchievedSavings === true) return { ok: false, reason: "CUSTOMER_SAVINGS_NOT_UNMEASURED" };
  }
  const customerSavingsStatus = noCustomerRuns ? UNMEASURED_STATUS : (topStatus ?? evidenceStatus ?? UNMEASURED_STATUS);

  const calibration = isRecord(raw.calibrationCorpus) ? raw.calibrationCorpus : null;
  const frontier = isRecord(raw.recursiveSelfFrontier) ? raw.recursiveSelfFrontier : null;
  const passed = gate === true;

  return {
    ok: true,
    view: {
      cpuLiveGatePassed: passed,
      gateLabel: passed ? GATE_PASSED_LABEL : GATE_NOT_PASSED_LABEL,
      showsPassingVerdict: passed,
      customerSavingsStatus,
      realCustomerRunCount,
      calibrationStatus: calibration ? optionalString(calibration.validationStatus) : null,
      realCpuLiveClassCount: calibration ? optionalCount(calibration.realCpuLiveClassCount) : null,
      minRequiredCpuLiveClasses: calibration ? optionalCount(calibration.minRequiredCpuLiveClasses) : null,
      promotionAllowed: calibration ? optionalBoolean(calibration.promotionAllowed) : null,
      frontierStrictlyMonotone: frontier ? optionalBoolean(frontier.strictlyMonotoneAcceptedChain) : null,
      rollbackVerified: frontier ? optionalBoolean(frontier.rollbackVerified) : null,
      virtualSiliconAttached: raw.virtualSiliconAttached === true && vs !== undefined && vs !== null,
      acceptanceCriterion: optionalString(raw.acceptanceCriterion) ?? ACCEPTANCE_CRITERION,
    },
  };
}

export type AgentNativeLoopRead =
  | { readonly ok: true; readonly view: AgentNativeLoopView }
  | { readonly ok: false; readonly message: typeof AGENT_NATIVE_LOOP_UNAVAILABLE_MESSAGE };

/** Combines the HTTP outcome with payload validation; any non-200 or invalid payload fails closed. */
export function readAgentNativeLoopApiResponse(httpOk: boolean, body: unknown): AgentNativeLoopRead {
  if (!httpOk) return { ok: false, message: AGENT_NATIVE_LOOP_UNAVAILABLE_MESSAGE };
  const v = validateAgentNativeLoopPayload(body);
  if (!v.ok) return { ok: false, message: AGENT_NATIVE_LOOP_UNAVAILABLE_MESSAGE };
  return { ok: true, view: v.view };
}

export function agentNativeLoopApiUrl(includeVirtualSilicon: boolean): string {
  return AGENT_NATIVE_LOOP_API_ROUTE + "?includeVirtualSilicon=" + (includeVirtualSilicon ? "true" : "false");
}

export interface AgentNativeProductLoopFrameProps {
  readonly view: AgentNativeLoopView | null;
  readonly loading: boolean;
  readonly errorMessage: string | null;
  readonly includeVirtualSilicon: boolean;
  readonly onToggleVirtualSilicon?: (next: boolean) => void;
}

function yesNo(value: boolean | null, yes: string, no: string): string {
  if (value === null) return "Not reported";
  return value ? yes : no;
}

/** Presentational frame; the server-rendered output is this frame in its loading state. */
export function AgentNativeProductLoopFrame(props: AgentNativeProductLoopFrameProps) {
  const { view, loading, errorMessage, includeVirtualSilicon, onToggleVirtualSilicon } = props;
  const failed = !loading && typeof errorMessage === "string" && errorMessage.length > 0;
  const ready = !loading && !failed && view !== null;
  const state = loading ? "loading" : ready ? "ready" : "error";

  return (
    <section
      aria-label={AGENT_NATIVE_LOOP_SECTION_LABEL}
      data-m326-agent-native-product-loop
      data-m326-state={state}
      className="mt-10 rounded-3xl border border-zinc-800 bg-zinc-950/40 px-6 py-8 sm:px-10 sm:py-10"
    >
      <p className="text-xs uppercase tracking-widest text-emerald-400">{AGENT_NATIVE_LOOP_EYEBROW}</p>
      <h2 className="mt-3 text-2xl font-medium tracking-tight text-white sm:text-3xl">{AGENT_NATIVE_LOOP_HEADLINE}</h2>

      {loading ? (
        <p className="mt-4 text-sm text-zinc-500" data-m326-banner="loading">
          {AGENT_NATIVE_LOOP_LOADING_MESSAGE}
        </p>
      ) : null}

      {state === "error" ? (
        <div className="mt-6 rounded-2xl border border-zinc-800 bg-zinc-950 px-5 py-4" data-m326-banner="error" role="status">
          <p className="text-sm text-zinc-300">{AGENT_NATIVE_LOOP_UNAVAILABLE_MESSAGE}</p>
        </div>
      ) : null}

      {ready && view ? (
        <div className="mt-6" data-m326-loop="ready">
          <p className="text-sm text-zinc-400">{AGENT_NATIVE_LOOP_SUBLINE}</p>

          <div className="mt-5 flex flex-wrap items-center gap-3">
            <span
              data-m326-gate={view.showsPassingVerdict ? "passed" : "not-passed"}
              className={
                "rounded-full border px-3 py-1 text-xs " +
                (view.showsPassingVerdict
                  ? "border-emerald-800 bg-emerald-950/40 text-emerald-300"
                  : "border-amber-800 bg-amber-950/30 text-amber-300")
              }
            >
              {view.gateLabel}
            </span>
            <span className="rounded-full border border-zinc-800 px-3 py-1 text-xs text-zinc-400" data-m326-savings>
              Customer savings: {view.customerSavingsStatus}
            </span>
          </div>

          <ol className="mt-6 grid gap-4 sm:grid-cols-3">
            <li className="rounded-2xl border border-zinc-800 bg-zinc-950 p-5" data-m326-step="calibration">
              <p className="text-xs uppercase tracking-widest text-zinc-500">Calibration</p>
              <p className="mt-2 text-sm text-zinc-200">Real CPU_LIVE workload classes</p>
              {view.realCpuLiveClassCount !== null && view.minRequiredCpuLiveClasses !== null ? (
                <p className="mt-2 text-lg text-white">
                  {String(view.realCpuLiveClassCount)} of {String(view.minRequiredCpuLiveClasses)} classes
                </p>
              ) : null}
              <p className="mt-2 text-xs text-zinc-400">{view.calibrationStatus ?? "Calibration status not reported"}</p>
              <p className="mt-1 text-xs text-zinc-500">
                Promotion: {yesNo(view.promotionAllowed, "allowed pending independent CPU_LIVE review", "held by the calibration guard")}
              </p>
            </li>
            <li className="rounded-2xl border border-zinc-800 bg-zinc-950 p-5" data-m326-step="recursive-proof">
              <p className="text-xs uppercase tracking-widest text-zinc-500">Recursive proof</p>
              <p className="mt-2 text-sm text-zinc-200">Recursive self() frontier on CPU_LIVE</p>
              <p className="mt-2 text-xs text-zinc-400">
                Accepted chain: {yesNo(view.frontierStrictlyMonotone, "strictly monotone", "not strictly monotone")}
              </p>
              <p className="mt-1 text-xs text-zinc-400">
                Rollback probes: {yesNo(view.rollbackVerified, "all rolled back", "rollback not verified")}
              </p>
            </li>
            <li className="rounded-2xl border border-zinc-800 bg-zinc-950 p-5" data-m326-step="pilot-acceptance">
              <p className="text-xs uppercase tracking-widest text-zinc-500">Pilot acceptance</p>
              <p className="mt-2 text-sm text-zinc-200">Every pilot must {view.acceptanceCriterion}.</p>
              <p className="mt-2 text-xs text-zinc-400">
                Real customer runs: {view.realCustomerRunCount === null ? "none recorded" : String(view.realCustomerRunCount)}
              </p>
              <p className="mt-1 text-xs text-zinc-500">{view.customerSavingsStatus}</p>
            </li>
          </ol>

          <div className="mt-6 rounded-2xl border border-zinc-800 bg-zinc-950 px-5 py-4">
            <label className="flex cursor-pointer items-center gap-3 text-sm text-zinc-300">
              <input
                type="checkbox"
                checked={includeVirtualSilicon}
                onChange={(e) => onToggleVirtualSilicon?.(e.target.checked)}
                className="h-4 w-4 accent-emerald-500"
                data-m326-vs-toggle
              />
              <span>{AGENT_NATIVE_LOOP_VS_TOGGLE_LABEL}</span>
              <span className="rounded-full border border-zinc-800 px-2 py-0.5 text-xs text-zinc-500">SIMULATION_ONLY</span>
            </label>
            <p className="mt-2 text-xs text-zinc-500">{AGENT_NATIVE_LOOP_VS_TOGGLE_NOTE}</p>
            {includeVirtualSilicon ? (
              <p className="mt-2 text-xs text-zinc-400" data-m326-vs-state={view.virtualSiliconAttached ? "attached" : "not-attached"}>
                {view.virtualSiliconAttached
                  ? "Virtual Silicon evidence attached as SIMULATION_ONLY added evidence for Proof and Acceptance."
                  : "Virtual Silicon evidence was requested but not attached."}
              </p>
            ) : null}
          </div>
        </div>
      ) : null}

      <p className="mt-8 border-t border-zinc-900 pt-4 text-xs leading-relaxed text-zinc-500" data-m326-honesty-footer>
        {AGENT_NATIVE_LOOP_HONESTY_FOOTER}
      </p>
    </section>
  );
}

export function AgentNativeProductLoopMount() {
  const [view, setView] = useState<AgentNativeLoopView | null>(null);
  const [loading, setLoading] = useState<boolean>(true);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [includeVirtualSilicon, setIncludeVirtualSilicon] = useState<boolean>(false);

  useEffect(() => {
    const controller = new AbortController();
    let active = true;

    async function load(): Promise<void> {
      setLoading(true);
      try {
        const res = await fetch(agentNativeLoopApiUrl(includeVirtualSilicon), {
          cache: "no-store",
          signal: controller.signal,
        });
        let body: unknown = null;
        try {
          body = (await res.json()) as unknown;
        } catch {
          body = null;
        }
        if (!active) return;
        const read = readAgentNativeLoopApiResponse(res.ok, body);
        if (!read.ok) {
          setView(null);
          setErrorMessage(read.message);
        } else {
          setView(read.view);
          setErrorMessage(null);
        }
        setLoading(false);
      } catch {
        if (!active || controller.signal.aborted) return;
        setView(null);
        setErrorMessage(AGENT_NATIVE_LOOP_UNAVAILABLE_MESSAGE);
        setLoading(false);
      }
    }

    void load();
    return () => {
      active = false;
      controller.abort();
    };
  }, [includeVirtualSilicon]);

  return (
    <AgentNativeProductLoopFrame
      view={view}
      loading={loading}
      errorMessage={errorMessage}
      includeVirtualSilicon={includeVirtualSilicon}
      onToggleVirtualSilicon={setIncludeVirtualSilicon}
    />
  );
}

export default isolateWorkbenchPanel(AgentNativeProductLoopMount);
