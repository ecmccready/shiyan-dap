"use client";

import { useCallback, useEffect, useState } from "react";
import { RecursiveSelfWorkbenchPanel } from "@/components/RecursiveSelfWorkbenchPanel";

interface PipelineStageView {
  readonly order: number;
  readonly stageId: string;
  readonly title: string;
  readonly composedContracts: readonly string[];
  readonly summary: string;
}

interface RepeatablePolicyView {
  readonly proofContract: string;
  readonly defaultFamily: string;
  readonly defaultSize: number;
  readonly defaultRepeatsPerTrial: number;
  readonly minTrials: number;
  readonly maxTrials?: number;
  readonly defaultTrials?: number;
  readonly verifier: string;
  readonly selectedArmCostFormula?: string;
  readonly baselineArmCostFormula?: string;
  readonly zeroUndercounting: boolean;
}

interface VirtualSiliconPolicyView {
  readonly hierarchyOrder: readonly string[];
  readonly substrateStatus: string;
  readonly evidenceOnly: boolean;
  readonly allowedStages: readonly string[];
  readonly mixedIntoCpuLiveMetrics?: boolean;
}

interface CommercialLaunchManifest {
  readonly contract: string;
  readonly route: string;
  readonly verticalId: string;
  readonly coreValueMetric: string;
  readonly pipelineStages: readonly PipelineStageView[];
  readonly acceptanceChecklistIds: readonly string[];
  readonly repeatableNetImprovementPolicy: RepeatablePolicyView;
  readonly multiscaleVirtualSiliconPolicy: VirtualSiliconPolicyView;
  readonly paidConversionPolicy: {
    readonly billingMutationExecuted: boolean;
    readonly outboundExecuted: boolean;
    readonly acquisitionGate: string;
  };
  readonly boundaryStrip: string;
}

interface HorizontalGovernanceManifest {
  readonly contract: string;
  readonly route: string;
  readonly vertical: string;
  readonly coreValueMetric: string;
  readonly repeatableNetImprovementPolicy: RepeatablePolicyView;
  readonly multiscaleVirtualSiliconPolicy: VirtualSiliconPolicyView;
  readonly authPolicy: {
    readonly get: string;
    readonly post: string;
  };
  readonly boundaryStrip: string;
}

interface ContractFetchState {
  readonly status: "loading" | "live" | "degraded";
  readonly lastCheckedAt: string | null;
  readonly commercialLaunch: CommercialLaunchManifest | null;
  readonly horizontalGovernance: HorizontalGovernanceManifest | null;
  readonly launchHttpStatus: number | null;
  readonly governanceHttpStatus: number | null;
  readonly errorDetail: string | null;
}

const DEFAULT_PIPELINE_STAGES: readonly PipelineStageView[] = [
  {
    order: 1,
    stageId: "COMMERCIAL_ENTRY",
    title: "Commercial Entry & Tenant Admission",
    composedContracts: ["aethel.agent-orchestrator-api/1", "aethel.commercial-launch-consolidation/1"],
    summary:
      "Enforces COMPUTE_SILICON vertical isolation and M184 fail-closed bearer authentication (503 AUTH_NOT_CONFIGURED when secret unset).",
  },
  {
    order: 2,
    stageId: "WORKSPACE_A_TO_WORKBENCH_B",
    title: "Workspace A -> Workbench B Execution + Horizontal Governance",
    composedContracts: [
      "aethel.recursive-control-8axis/1",
      "aethel.durable-feedback-decisions/1",
      "aethel.horizontal-telemetry-governance/1",
      "aethel.repeatable-net-improvement-proof/1",
    ],
    summary:
      "Runs M205 8-axis recursive control backed by M202 durable SQL state, M172 independent bit-exact oracle verification, and paired seeded CPU_LIVE A/B trials.",
  },
  {
    order: 3,
    stageId: "PROOF_AND_ACCEPTANCE_GATE",
    title: "Commercial Proof & Acceptance Gate",
    composedContracts: ["aethel.commercial-launch-consolidation/1", "aethel.multiscale-virtual-chip/1"],
    summary:
      "Evaluates the 8-point fail-closed Commercial Acceptance Checklist (READY_FOR_CUSTOMER_ACCEPTANCE vs BLOCKED) with optional SIMULATION_ONLY Virtual Silicon annex.",
  },
  {
    order: 4,
    stageId: "PAID_CONVERSION_HANDOFF_AND_LOOP_BACK",
    title: "Paid-Conversion Handoff Readiness & Loop-Back to Workspace A",
    composedContracts: ["aethel.commercial-launch-consolidation/1", "aethel.durable-feedback-decisions/1"],
    summary:
      "Emits a signed, hash-chained dossier and persists durable M202 epoch priors back to Workspace A across cold restarts with zero unapproved billing or outbound actions.",
  },
];

const DEFAULT_ACCEPTANCE_CHECKS: readonly { readonly id: string; readonly label: string }[] = [
  { id: "COMPUTE_SILICON_VERTICAL_ISOLATED", label: "Compute / Silicon vertical isolation enforced" },
  { id: "CPU_LIVE_SUBSTRATE_HONESTY", label: "CPU_LIVE declared as sole live execution substrate" },
  { id: "M172_BIT_EXACT_PARITY_VERIFIED", label: "100% M172 independent bit-exact oracle parity" },
  { id: "FULL_COST_NON_UNDERCOUNTED", label: "Full non-undercounted compute cost accounting" },
  { id: "REPEATABLE_NET_IMPROVEMENT_VERIFIED", label: "Repeatable paired A/B net compute improvement (medianNetImprovementRatio > 1.0)" },
  { id: "DURABLE_STATE_PERSISTED_BACK_TO_WORKSPACE_A", label: "Durable M202 SQL state persisted back to Workspace A" },
  { id: "HORIZONTAL_GOVERNANCE_ENVELOPE_VERIFIED", label: "Signed M206 horizontal telemetry & governance envelope verified" },
  { id: "NO_UNAPPROVED_BILLING_OR_OUTBOUND", label: "Zero unapproved billing mutations or outbound calls" },
];

const CHECK_LABELS: Readonly<Record<string, string>> = Object.fromEntries(
  DEFAULT_ACCEPTANCE_CHECKS.map((item) => [item.id, item.label])
);

const HONESTY_BOUNDARY_STRIP =
  'CPU is the sole live customer execution substrate · GPU/TPU NOT_AVAILABLE · Virtual Silicon SIMULATION_ONLY · 4D-SCP STUB_ONLY · Physical chip NOT_ESTABLISHED · Acquisition gate LOCKED (0 of 5) · Physical board remains "needs real board".';

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function parseCommercialLaunchManifest(raw: unknown): CommercialLaunchManifest | null {
  if (!isRecord(raw)) return null;
  if (typeof raw.contract !== "string" || typeof raw.route !== "string") return null;
  if (!Array.isArray(raw.pipelineStages) || !Array.isArray(raw.acceptanceChecklistIds)) return null;
  if (!isRecord(raw.repeatableNetImprovementPolicy) || !isRecord(raw.multiscaleVirtualSiliconPolicy)) return null;
  if (!isRecord(raw.paidConversionPolicy)) return null;
  return raw as unknown as CommercialLaunchManifest;
}

function parseHorizontalGovernanceManifest(raw: unknown): HorizontalGovernanceManifest | null {
  if (!isRecord(raw)) return null;
  if (typeof raw.contract !== "string" || typeof raw.route !== "string") return null;
  if (!isRecord(raw.repeatableNetImprovementPolicy) || !isRecord(raw.multiscaleVirtualSiliconPolicy)) return null;
  return raw as unknown as HorizontalGovernanceManifest;
}

export default function CommercialProofAcceptancePanel() {
  const [fetchState, setFetchState] = useState<ContractFetchState>({
    status: "loading",
    lastCheckedAt: null,
    commercialLaunch: null,
    horizontalGovernance: null,
    launchHttpStatus: null,
    governanceHttpStatus: null,
    errorDetail: null,
  });
  const [showVirtualSiliconAnnex, setShowVirtualSiliconAnnex] = useState(false);

  const fetchContractSnapshot = useCallback(async (signal?: AbortSignal): Promise<ContractFetchState | null> => {
    try {
      const [launchRes, governanceRes] = await Promise.all([
        fetch("/api/v1/orchestrator/commercial-launch", {
          method: "GET",
          cache: "no-store",
          signal,
        }),
        fetch("/api/v1/orchestrator/horizontal-governance", {
          method: "GET",
          cache: "no-store",
          signal,
        }),
      ]);

      const [launchJson, governanceJson]: [unknown, unknown] = await Promise.all([
        launchRes.ok ? launchRes.json().catch(() => null) : Promise.resolve(null),
        governanceRes.ok ? governanceRes.json().catch(() => null) : Promise.resolve(null),
      ]);

      const parsedLaunch = parseCommercialLaunchManifest(launchJson);
      const parsedGovernance = parseHorizontalGovernanceManifest(governanceJson);
      const bothLive = launchRes.ok && governanceRes.ok && parsedLaunch !== null && parsedGovernance !== null;

      return {
        status: bothLive ? "live" : "degraded",
        lastCheckedAt: new Date().toISOString(),
        commercialLaunch: parsedLaunch,
        horizontalGovernance: parsedGovernance,
        launchHttpStatus: launchRes.status,
        governanceHttpStatus: governanceRes.status,
        errorDetail: bothLive
          ? null
          : "One or more read-only contract endpoints returned a non-200 status; showing canonical M206/M207 contract specification.",
      };
    } catch (error) {
      if (signal?.aborted) return null;
      const message = error instanceof Error ? error.message : "Network request failed";
      return {
        status: "degraded",
        lastCheckedAt: new Date().toISOString(),
        commercialLaunch: null,
        horizontalGovernance: null,
        launchHttpStatus: null,
        governanceHttpStatus: null,
        errorDetail: "Read-only contract fetch unavailable (" + message + "); showing canonical M206/M207 contract specification.",
      };
    }
  }, []);

  const loadContracts = useCallback(async () => {
    setFetchState((prev) => ({
      ...prev,
      status: "loading",
      errorDetail: null,
    }));
    const snapshot = await fetchContractSnapshot();
    if (snapshot) {
      setFetchState(snapshot);
    }
  }, [fetchContractSnapshot]);

  useEffect(() => {
    const controller = new AbortController();
    void fetchContractSnapshot(controller.signal).then((snapshot) => {
      if (snapshot && !controller.signal.aborted) {
        setFetchState(snapshot);
      }
    });
    return () => controller.abort();
  }, [fetchContractSnapshot]);

  const stages = fetchState.commercialLaunch?.pipelineStages ?? DEFAULT_PIPELINE_STAGES;
  const checkIds =
    fetchState.commercialLaunch?.acceptanceChecklistIds ??
    DEFAULT_ACCEPTANCE_CHECKS.map((item) => item.id);
  const netPolicy =
    fetchState.horizontalGovernance?.repeatableNetImprovementPolicy ??
    fetchState.commercialLaunch?.repeatableNetImprovementPolicy;
  const vsPolicy =
    fetchState.commercialLaunch?.multiscaleVirtualSiliconPolicy ??
    fetchState.horizontalGovernance?.multiscaleVirtualSiliconPolicy;
  const coreMetric =
    fetchState.commercialLaunch?.coreValueMetric ??
    fetchState.horizontalGovernance?.coreValueMetric ??
    "Verified useful outcomes / Total compute cost";
  const hierarchyText = (vsPolicy?.hierarchyOrder ?? ["CELL", "CLUSTER", "GLOBAL"]).join(" -> ");
  const allowedVsStages = (vsPolicy?.allowedStages ?? ["PROOF_EVIDENCE", "ACCEPTANCE_REVIEW"]).join(" / ");
  const costFormula =
    netPolicy?.selectedArmCostFormula ??
    "selectedExecWallMs + selectedOracleWallMs + durableStoreIoWallMs + controlSelectionOverheadMs + coordinationOverheadMs";

  return (
    <section
      id="commercial-proof-acceptance"
      data-commercial-proof-acceptance
      className="scroll-mt-8 space-y-6 rounded-2xl border border-white/[0.1] bg-[#11151c] p-6 sm:p-8"
    >
      {/* Header & Live Contract Status */}
      <div className="flex flex-wrap items-start justify-between gap-4 border-b border-white/[0.08] pb-5">
        <div className="max-w-3xl space-y-2">
          <div className="flex flex-wrap items-center gap-2">
            <span className="rounded-full border border-emerald-400/35 bg-emerald-500/10 px-2.5 py-0.5 font-mono text-[11px] font-medium text-emerald-300">
              CPU_LIVE · COMPUTE_SILICON
            </span>
            <span className="rounded-full border border-white/[0.14] bg-white/[0.05] px-2.5 py-0.5 font-mono text-[11px] text-[#cbd5e1]">
              M206 + M207 · Read-Only Contract Surface
            </span>
          </div>
          <h2 className="text-2xl font-semibold tracking-tight text-[#f3f5f8]">
            Commercial Proof &amp; Acceptance Surface
          </h2>
          <p className="text-sm leading-relaxed text-[#b6c0ce]">
            Live read-only inspection of the consolidated Compute / Silicon commercial launch gate. This panel reads only public GET manifests and never triggers unauthenticated POST runs or fabricates customer outcomes.
          </p>
        </div>

        <div className="flex flex-col items-start gap-2 sm:items-end">
          <button
            type="button"
            onClick={() => void loadContracts()}
            disabled={fetchState.status === "loading"}
            className="inline-flex items-center gap-2 rounded-lg border border-white/[0.16] bg-[#161c25] px-3.5 py-2 text-xs font-medium text-[#f3f5f8] transition-colors hover:border-[#2dd4bf]/50 hover:bg-[#1b2330] disabled:cursor-not-allowed disabled:opacity-60"
          >
            {fetchState.status === "loading" ? "Refreshing contracts..." : "Refresh live contracts"}
          </button>
          <div className="flex flex-wrap items-center gap-2 font-mono text-[11px]">
            <span
              className={
                fetchState.status === "live"
                  ? "rounded-full border border-emerald-400/35 bg-emerald-500/10 px-2.5 py-0.5 text-emerald-300"
                  : fetchState.status === "loading"
                    ? "rounded-full border border-sky-400/35 bg-sky-500/10 px-2.5 py-0.5 text-sky-200"
                    : "rounded-full border border-amber-400/35 bg-amber-500/10 px-2.5 py-0.5 text-amber-200"
              }
            >
              {fetchState.status === "live"
                ? "LIVE GET 200 (M207 + M206)"
                : fetchState.status === "loading"
                  ? "CHECKING LIVE GET CONTRACTS"
                  : "CANONICAL FALLBACK"}
            </span>
            {fetchState.lastCheckedAt ? (
              <span className="text-[#94a3b8]">Checked {fetchState.lastCheckedAt.slice(11, 19)} UTC</span>
            ) : null}
          </div>
        </div>
      </div>

      {fetchState.errorDetail ? (
        <div className="rounded-xl border border-amber-400/30 bg-amber-500/10 px-4 py-3 text-xs text-amber-100">
          {fetchState.errorDetail}
        </div>
      ) : null}

      {/* Live Endpoint Badges */}
      <div className="grid gap-3 sm:grid-cols-2">
        <div className="rounded-xl border border-white/[0.08] bg-[#0c0f14] p-4">
          <div className="flex items-center justify-between gap-2">
            <span className="font-mono text-xs text-[#2dd4bf]">GET /api/v1/orchestrator/commercial-launch</span>
            <span className="font-mono text-[11px] text-[#cbd5e1]">
              {fetchState.launchHttpStatus ? "HTTP " + String(fetchState.launchHttpStatus) : "M207"}
            </span>
          </div>
          <p className="mt-1 font-mono text-xs text-[#f3f5f8]">
            {fetchState.commercialLaunch?.contract ?? "aethel.commercial-launch-consolidation/1"}
          </p>
        </div>
        <div className="rounded-xl border border-white/[0.08] bg-[#0c0f14] p-4">
          <div className="flex items-center justify-between gap-2">
            <span className="font-mono text-xs text-[#2dd4bf]">GET /api/v1/orchestrator/horizontal-governance</span>
            <span className="font-mono text-[11px] text-[#cbd5e1]">
              {fetchState.governanceHttpStatus ? "HTTP " + String(fetchState.governanceHttpStatus) : "M206"}
            </span>
          </div>
          <p className="mt-1 font-mono text-xs text-[#f3f5f8]">
            {fetchState.horizontalGovernance?.contract ?? "aethel.horizontal-telemetry-governance/1"}
          </p>
        </div>
      </div>

      {/* Architecture Strip: Workspace A <-> Workbench B + Horizontal Governance */}
      <div className="space-y-3">
        <p className="font-mono text-xs uppercase tracking-[0.16em] text-[#94a3b8]">
          Commercial Architecture &amp; Vertical Isolation
        </p>
        <div className="grid gap-3 md:grid-cols-3">
          <div className="rounded-xl border border-white/[0.08] bg-[#0c0f14] p-4 space-y-1.5">
            <p className="font-mono text-xs font-semibold text-emerald-300">Workspace A</p>
            <p className="text-sm font-medium text-[#f3f5f8]">Autonomous Intelligence &amp; Orchestration</p>
            <p className="text-xs leading-relaxed text-[#b6c0ce]">
              M205 8-axis recursive control selects candidates from bounded priors persisted in M202 durable SQL across cold restarts.
            </p>
          </div>
          <div className="rounded-xl border border-white/[0.08] bg-[#0c0f14] p-4 space-y-1.5">
            <p className="font-mono text-xs font-semibold text-emerald-300">Workbench B</p>
            <p className="text-sm font-medium text-[#f3f5f8]">Execution, Experimentation &amp; Evidence</p>
            <p className="text-xs leading-relaxed text-[#b6c0ce]">
              Executes paired seeded CPU_LIVE workloads and verifies every trial bit-exact through the M172 independent reference oracle.
            </p>
          </div>
          <div className="rounded-xl border border-white/[0.08] bg-[#0c0f14] p-4 space-y-1.5">
            <p className="font-mono text-xs font-semibold text-sky-300">Horizontal Telemetry / Governance</p>
            <p className="text-sm font-medium text-[#f3f5f8]">Active Horizontally from Day One</p>
            <p className="text-xs leading-relaxed text-[#b6c0ce]">
              Signed hash-chained envelopes, fail-closed M184 bearer auth, and strict vertical separation keeping Physical AI / Robotics and Medicare isolated.
            </p>
          </div>
        </div>
      </div>

      {/* Core Value Metric & Repeatable Net Compute Improvement Acceptance Criterion */}
      <div className="grid gap-4 lg:grid-cols-2">
        <div className="rounded-xl border border-emerald-400/25 bg-[#0c0f14] p-5 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <p className="font-mono text-xs uppercase tracking-[0.14em] text-emerald-300">Core Value Metric</p>
            <span className="rounded-full border border-emerald-400/30 bg-emerald-500/10 px-2 py-0.5 font-mono text-[11px] text-emerald-200">
              Zero Undercounting
            </span>
          </div>
          <p className="font-mono text-base font-semibold text-[#f3f5f8]">{coreMetric}</p>
          <p className="text-xs leading-relaxed text-[#b6c0ce]">
            Every denominator charges 100% of real production overhead: execution wall time, M172 independent bit-exact oracle verification, M202 durable SQL I/O, Workspace A control selection, and coordination overhead.
          </p>
          <div className="rounded-lg border border-white/[0.08] bg-[#11151c] p-3 font-mono text-[11px] leading-relaxed text-[#cbd5e1]">
            {costFormula}
          </div>
        </div>

        <div className="rounded-xl border border-white/[0.1] bg-[#0c0f14] p-5 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <p className="font-mono text-xs uppercase tracking-[0.14em] text-[#2dd4bf]">
              Repeatable Net Compute Improvement Criterion
            </p>
            <span className="font-mono text-[11px] text-[#cbd5e1]">
              {netPolicy?.proofContract ?? "aethel.repeatable-net-improvement-proof/1"}
            </span>
          </div>
          <p className="text-xs leading-relaxed text-[#b6c0ce]">
            To pass customer acceptance, the Compute / Silicon vertical must demonstrate repeatable, independently verified net compute improvement across paired independent seeded CPU_LIVE A/B trials:
          </p>
          <ul className="space-y-1.5 text-xs text-[#e2e8f0]">
            <li className="flex items-start gap-2">
              <span className="mt-0.5 font-mono text-emerald-300">1.</span>
              <span>
                Minimum {String(netPolicy?.minTrials ?? 3)} paired independent seeded CPU_LIVE A/B trials (default family{" "}
                <span className="font-mono text-[#f3f5f8]">{netPolicy?.defaultFamily ?? "int-sort"}</span>).
              </span>
            </li>
            <li className="flex items-start gap-2">
              <span className="mt-0.5 font-mono text-emerald-300">2.</span>
              <span>
                100% bit-exact parity verified by <span className="font-mono text-[#f3f5f8]">{netPolicy?.verifier ?? "m172-independent-reference-oracle"}</span>.
              </span>
            </li>
            <li className="flex items-start gap-2">
              <span className="mt-0.5 font-mono text-emerald-300">3.</span>
              <span>
                <span className="font-mono text-[#f3f5f8]">medianNetImprovementRatio &gt; 1.0</span> after full overhead; otherwise fails closed to{" "}
                <span className="font-mono text-amber-200">BASELINE_SAFE_FALLBACK</span>.
              </span>
            </li>
          </ul>
          <p className="border-t border-white/[0.08] pt-2 text-[11px] text-[#94a3b8]">
            Contract specification only: achieved throughput ratios are produced exclusively by authenticated customer POST runs with signed evidence dossiers.
          </p>
        </div>
      </div>

      {/* 4-Stage Pipeline & 8-Point Fail-Closed Commercial Acceptance Gate */}
      <div className="grid gap-4 lg:grid-cols-2">
        <div className="rounded-xl border border-white/[0.08] bg-[#0c0f14] p-5 space-y-3">
          <p className="font-mono text-xs uppercase tracking-[0.14em] text-[#94a3b8]">
            Consolidated 4-Stage Commercial Pipeline
          </p>
          <ol className="space-y-2.5">
            {stages.map((stage) => (
              <li key={stage.stageId} className="rounded-lg border border-white/[0.07] bg-[#11151c] p-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="text-xs font-semibold text-[#f3f5f8]">
                    {String(stage.order)}. {stage.title}
                  </span>
                  <span className="font-mono text-[10px] text-[#94a3b8]">{stage.stageId}</span>
                </div>
                <p className="mt-1 text-xs leading-relaxed text-[#b6c0ce]">{stage.summary}</p>
              </li>
            ))}
          </ol>
        </div>

        <div className="rounded-xl border border-white/[0.08] bg-[#0c0f14] p-5 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <p className="font-mono text-xs uppercase tracking-[0.14em] text-[#94a3b8]">
              8-Point Fail-Closed Commercial Acceptance Gate
            </p>
            <span className="font-mono text-[11px] text-[#cbd5e1]">
              READY_FOR_CUSTOMER_ACCEPTANCE vs BLOCKED
            </span>
          </div>
          <ul className="space-y-2">
            {checkIds.map((checkId, index) => (
              <li
                key={checkId}
                className="flex items-start gap-2.5 rounded-lg border border-white/[0.07] bg-[#11151c] px-3 py-2"
              >
                <span className="font-mono text-[11px] font-semibold text-[#2dd4bf]">
                  {String(index + 1).padStart(2, "0")}
                </span>
                <div className="min-w-0">
                  <p className="font-mono text-[11px] text-[#f3f5f8]">{checkId}</p>
                  {CHECK_LABELS[checkId] ? (
                    <p className="text-xs text-[#b6c0ce]">{CHECK_LABELS[checkId]}</p>
                  ) : null}
                </div>
              </li>
            ))}
          </ul>
          <div className="flex flex-wrap items-center gap-2 pt-1 font-mono text-[11px]">
            <span className="rounded-full border border-white/[0.12] bg-white/[0.04] px-2.5 py-0.5 text-[#cbd5e1]">
              billingMutationExecuted: {String(fetchState.commercialLaunch?.paidConversionPolicy.billingMutationExecuted ?? false)}
            </span>
            <span className="rounded-full border border-white/[0.12] bg-white/[0.04] px-2.5 py-0.5 text-[#cbd5e1]">
              outboundExecuted: {String(fetchState.commercialLaunch?.paidConversionPolicy.outboundExecuted ?? false)}
            </span>
            <span className="rounded-full border border-amber-400/30 bg-amber-500/10 px-2.5 py-0.5 text-amber-200">
              {fetchState.commercialLaunch?.paidConversionPolicy.acquisitionGate ?? "Acquisition gate LOCKED (0 of 5)"}
            </span>
          </div>
        </div>
      </div>

      {/* Optional Virtual Silicon Hardware-Trajectory Annex (Collapsible) */}
      <div className="rounded-xl border border-dashed border-amber-400/30 bg-[#0c0f14] p-4 sm:p-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="space-y-1">
            <div className="flex flex-wrap items-center gap-2">
              <span className="text-sm font-semibold text-[#f3f5f8]">
                Optional Virtual Silicon Hardware-Trajectory Annex
              </span>
              <span className="rounded-full border border-amber-400/35 bg-amber-500/10 px-2.5 py-0.5 font-mono text-[11px] text-amber-200">
                SIMULATION_ONLY
              </span>
              <span className="rounded-full border border-white/[0.14] bg-white/[0.04] px-2.5 py-0.5 font-mono text-[11px] text-[#cbd5e1]">
                evidenceOnly: true
              </span>
            </div>
            <p className="text-xs text-[#b6c0ce]">
              Multiscale hierarchy ({hierarchyText}) restricted strictly to {allowedVsStages}. Never mixed into live CPU_LIVE execution metrics.
            </p>
          </div>
          <button
            type="button"
            aria-expanded={showVirtualSiliconAnnex}
            onClick={() => setShowVirtualSiliconAnnex((open) => !open)}
            className="rounded-lg border border-white/[0.14] bg-[#161c25] px-3 py-1.5 font-mono text-xs text-[#f3f5f8] transition-colors hover:border-amber-300/50 hover:bg-[#1c2330]"
          >
            {showVirtualSiliconAnnex ? "Hide annex details" : "Inspect annex boundary"}
          </button>
        </div>

        {showVirtualSiliconAnnex ? (
          <div className="mt-4 grid gap-3 border-t border-white/[0.08] pt-4 sm:grid-cols-3">
            <div className="rounded-lg border border-white/[0.08] bg-[#11151c] p-3">
              <p className="font-mono text-[11px] text-amber-200">Multiscale Trajectory</p>
              <p className="mt-1 font-mono text-xs text-[#f3f5f8]">{hierarchyText}</p>
              <p className="mt-1 text-xs text-[#b6c0ce]">
                Evaluated as non-gating hardware-trajectory context for proof and acceptance review only.
              </p>
            </div>
            <div className="rounded-lg border border-white/[0.08] bg-[#11151c] p-3">
              <p className="font-mono text-[11px] text-amber-200">Substrate Boundary</p>
              <p className="mt-1 font-mono text-xs text-[#f3f5f8]">
                {vsPolicy?.substrateStatus ?? "SIMULATION_ONLY"} · evidenceOnly: {String(vsPolicy?.evidenceOnly ?? true)}
              </p>
              <p className="mt-1 text-xs text-[#b6c0ce]">
                mixedIntoCpuLiveMetrics: {String(vsPolicy?.mixedIntoCpuLiveMetrics ?? false)}. Zero physical-board prerequisite.
              </p>
            </div>
            <div className="rounded-lg border border-white/[0.08] bg-[#11151c] p-3">
              <p className="font-mono text-[11px] text-amber-200">Allowed Stages</p>
              <p className="mt-1 font-mono text-xs text-[#f3f5f8]">{allowedVsStages}</p>
              <p className="mt-1 text-xs text-[#b6c0ce]">
                Physical chip remains NOT_ESTABLISHED and physical board remains &quot;needs real board&quot;.
              </p>
            </div>
          </div>
        ) : null}
      </div>

      {/* M216 additive: live read-only recursive self() Workbench manifest surface */}
      <RecursiveSelfWorkbenchPanel />

      {/* Always-Visible Honesty & Substrate Boundary Strip */}
      <div
        data-honesty-boundary-strip
        className="rounded-xl border border-white/[0.12] bg-[#090b0e] px-4 py-3 font-mono text-xs leading-relaxed text-[#cbd5e1]"
      >
        {fetchState.commercialLaunch?.boundaryStrip ?? HONESTY_BOUNDARY_STRIP}
      </div>
    </section>
  );
}
