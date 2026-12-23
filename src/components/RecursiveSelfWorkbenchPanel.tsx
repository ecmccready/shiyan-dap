"use client";

import { useCallback, useEffect, useState } from "react";

/**
 * M216 - Live Commercial Proof & Recursive self() Workbench UI Surface.
 * Read-only: issues GET requests only against public M210-M215 manifest routes.
 * Never issues POST, never mutates state, never fabricates a live status or metric.
 */

export interface WorkbenchManifestEndpoint {
  readonly milestone: "M210" | "M211" | "M212" | "M213" | "M214" | "M215";
  readonly title: string;
  readonly route: string;
  readonly expectedContract: string;
  readonly role: "MEMORY" | "MODEL" | "MARKETPLACE" | "RECURSIVE_SELF" | "WORKBENCH";
}

export const WORKBENCH_MANIFEST_ENDPOINTS: readonly WorkbenchManifestEndpoint[] = Object.freeze([
  {
    milestone: "M210",
    title: "Predictive Topology Selection",
    route: "/api/v1/orchestrator/predictive-topology-value",
    expectedContract: "aethel.predictive-topology-value/1",
    role: "MODEL",
  },
  {
    milestone: "M211",
    title: "Verified Experience Reuse",
    route: "/api/v1/orchestrator/experience-reuse",
    expectedContract: "aethel.verified-experience-reuse/1",
    role: "MEMORY",
  },
  {
    milestone: "M212",
    title: "Compute-to-Foundry-to-Design-Network Flywheel",
    route: "/api/v1/orchestrator/design-flywheel",
    expectedContract: "aethel.compute-foundry-design-flywheel/1",
    role: "MARKETPLACE",
  },
  {
    milestone: "M213",
    title: "Hugging Face Archive Root Topological Anchor",
    route: "/api/v1/orchestrator/hf-topological-anchor",
    expectedContract: "aethel.hf-topological-anchor/1",
    role: "MEMORY",
  },
  {
    milestone: "M214",
    title: "Global Recursive self() Proof Engine",
    route: "/api/v1/orchestrator/recursive-self-global",
    expectedContract: "aethel.recursive-self-global-proof/1",
    role: "RECURSIVE_SELF",
  },
  {
    milestone: "M215",
    title: "Generalized Workbench Commercial Utilization",
    route: "/api/v1/orchestrator/workbench-utilization",
    expectedContract: "aethel.workbench-commercial-utilization/1",
    role: "WORKBENCH",
  },
]);

export const HF_ARCHIVE_URL = "https://huggingface.co/shiyan-dap" as const;
export const HF_ARCHIVE_DATASET = "shiyan-dap/founder-z" as const;
export const CORE_VALUE_METRIC = "Verified useful outcomes / Total compute cost" as const;

export const WORKBENCH_HONESTY_BOUNDARY_STRIP =
  'CPU_LIVE sole live execution substrate · GPU/TPU NOT_AVAILABLE · Virtual Silicon SIMULATION_ONLY (evidenceOnly) · 4D-SCP STUB_ONLY · Physical chip NOT_ESTABLISHED · Acquisition gate LOCKED (0 of 5) · Physical board remains "needs real board".';

export interface WorkbenchPipelineStageView {
  readonly order: number;
  readonly label: string;
  readonly stageId: string;
}

export const WORKBENCH_PIPELINE_STAGE_VIEWS: readonly WorkbenchPipelineStageView[] = Object.freeze([
  { order: 1, label: "Commercial Entry", stageId: "COMMERCIAL_ENTRY" },
  { order: 2, label: "Workspace A", stageId: "WORKSPACE_A_ORCHESTRATION" },
  { order: 3, label: "Workbench B", stageId: "WORKBENCH_B_EXECUTION" },
  { order: 4, label: "Proof", stageId: "PROOF_VERIFICATION" },
  { order: 5, label: "Acceptance", stageId: "COMMERCIAL_ACCEPTANCE" },
  { order: 6, label: "Paid Conversion Ready", stageId: "PAID_CONVERSION_READY" },
  { order: 7, label: "Workspace A Return", stageId: "WORKSPACE_A_RETURN" },
]);

type ManifestState = "LOADING" | "LIVE" | "AWAITING_ROUTE" | "UNAVAILABLE";

interface ManifestProbe {
  readonly state: ManifestState;
  readonly httpStatus: number | null;
  readonly contract: string | null;
}

type ProbeMap = Readonly<Record<string, ManifestProbe>>;

const INITIAL_PROBES: ProbeMap = Object.freeze(
  Object.fromEntries(
    WORKBENCH_MANIFEST_ENDPOINTS.map((endpoint) => [
      endpoint.milestone,
      { state: "LOADING", httpStatus: null, contract: null } satisfies ManifestProbe,
    ])
  )
);

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function extractContract(body: unknown): string | null {
  if (!isRecord(body)) return null;
  if (typeof body.contract === "string") return body.contract;
  if (isRecord(body.manifest) && typeof body.manifest.contract === "string") return body.manifest.contract;
  return null;
}

async function probeEndpoint(endpoint: WorkbenchManifestEndpoint, signal?: AbortSignal): Promise<ManifestProbe> {
  try {
    const response = await fetch(endpoint.route, { method: "GET", cache: "no-store", signal });
    if (response.status === 404) {
      return { state: "AWAITING_ROUTE", httpStatus: 404, contract: null };
    }
    if (!response.ok) {
      return { state: "UNAVAILABLE", httpStatus: response.status, contract: null };
    }
    const body: unknown = await response.json().catch(() => null);
    const contract = extractContract(body) ?? response.headers.get("X-Aethel-Contract");
    return { state: "LIVE", httpStatus: response.status, contract };
  } catch {
    if (signal?.aborted) return { state: "LOADING", httpStatus: null, contract: null };
    return { state: "UNAVAILABLE", httpStatus: null, contract: null };
  }
}

function badgeText(probe: ManifestProbe): string {
  switch (probe.state) {
    case "LIVE":
      return "LIVE (HTTP " + String(probe.httpStatus ?? 200) + ")";
    case "AWAITING_ROUTE":
      return "AWAITING_ROUTE (HTTP 404)";
    case "UNAVAILABLE":
      return probe.httpStatus === null ? "UNAVAILABLE" : "UNAVAILABLE (HTTP " + String(probe.httpStatus) + ")";
    default:
      return "CHECKING";
  }
}

function badgeClass(state: ManifestState): string {
  switch (state) {
    case "LIVE":
      return "border-emerald-400/35 bg-emerald-500/10 text-emerald-300";
    case "AWAITING_ROUTE":
      return "border-amber-400/35 bg-amber-500/10 text-amber-200";
    case "UNAVAILABLE":
      return "border-rose-400/35 bg-rose-500/10 text-rose-200";
    default:
      return "border-white/[0.14] bg-white/[0.05] text-[#cbd5e1]";
  }
}

const ROLE_LABELS: Readonly<Record<WorkbenchManifestEndpoint["role"], string>> = {
  MEMORY: "Memory",
  MODEL: "Model",
  MARKETPLACE: "Marketplace",
  RECURSIVE_SELF: "Recursive self()",
  WORKBENCH: "Workbench",
};

export function RecursiveSelfWorkbenchPanel() {
  const [probes, setProbes] = useState<ProbeMap>(INITIAL_PROBES);
  const [lastCheckedAt, setLastCheckedAt] = useState<string | null>(null);
  const [refreshing, setRefreshing] = useState(false);

  const runProbes = useCallback(async (signal?: AbortSignal): Promise<ProbeMap | null> => {
    const entries = await Promise.all(
      WORKBENCH_MANIFEST_ENDPOINTS.map(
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

  const liveCount = WORKBENCH_MANIFEST_ENDPOINTS.filter(
    (endpoint) => probes[endpoint.milestone]?.state === "LIVE"
  ).length;
  const hfProbe = probes.M213;

  return (
    <div
      data-recursive-self-workbench
      className="space-y-5 rounded-xl border border-white/[0.1] bg-[#0c0f14] p-5 sm:p-6"
    >
      {/* Header */}
      <div className="flex flex-wrap items-start justify-between gap-4 border-b border-white/[0.08] pb-4">
        <div className="max-w-3xl space-y-2">
          <div className="flex flex-wrap items-center gap-2">
            <span className="rounded-full border border-emerald-400/35 bg-emerald-500/10 px-2.5 py-0.5 font-mono text-[11px] font-medium text-emerald-300">
              CPU_LIVE · COMPUTE_SILICON
            </span>
            <span className="rounded-full border border-white/[0.14] bg-white/[0.05] px-2.5 py-0.5 font-mono text-[11px] text-[#cbd5e1]">
              M210–M215 · Read-Only Manifest Surface
            </span>
          </div>
          <h3 className="text-xl font-semibold tracking-tight text-[#f3f5f8]">
            Recursive self() Workbench &amp; Commercial Utilization
          </h3>
          <p className="text-sm leading-relaxed text-[#b6c0ce]">
            Live read-only view of the Memory, Model, and Marketplace stack behind recursive self(), generalized into
            Workspace A &lt;-&gt; Workbench B with Compute / Silicon as the demonstrating first vertical. This surface reads
            public GET manifests only and never fabricates a live status.
          </p>
        </div>
        <div className="flex flex-col items-start gap-2 sm:items-end">
          <button
            type="button"
            onClick={() => void refresh()}
            disabled={refreshing}
            className="inline-flex items-center gap-2 rounded-lg border border-white/[0.16] bg-[#161c25] px-3.5 py-2 text-xs font-medium text-[#f3f5f8] transition-colors hover:border-[#2dd4bf]/50 hover:bg-[#1b2330] disabled:cursor-not-allowed disabled:opacity-60"
          >
            {refreshing ? "Refreshing manifests..." : "Refresh manifests"}
          </button>
          <span data-workbench-live-count className="font-mono text-[11px] text-[#cbd5e1]">
            {String(liveCount)} / {String(WORKBENCH_MANIFEST_ENDPOINTS.length)} manifests LIVE
            {lastCheckedAt ? " · checked " + lastCheckedAt : ""}
          </span>
        </div>
      </div>

      {/* Memory · Model · Marketplace & Recursive self() Strip */}
      <div data-memory-model-marketplace-strip className="space-y-3">
        <p className="font-mono text-[11px] uppercase tracking-wide text-amber-200">
          Memory · Model · Marketplace &amp; Recursive self()
        </p>
        <div className="grid gap-3 md:grid-cols-3">
          <div className="rounded-lg border border-white/[0.08] bg-[#11151c] p-3">
            <p className="font-mono text-[11px] text-amber-200">Memory</p>
            <p className="mt-1 text-xs leading-relaxed text-[#f3f5f8]">
              M202 durable SQL state + M211 anonymized cross-tenant experience pool + M213 Hugging Face archive root
              topological anchor.
            </p>
            <p className="mt-2 font-mono text-[11px] text-[#b6c0ce]">
              Archive:{" "}
              <a
                href={HF_ARCHIVE_URL}
                target="_blank"
                rel="noopener noreferrer"
                className="text-[#5eead4] underline decoration-dotted underline-offset-2 hover:text-[#99f6e4]"
              >
                {HF_ARCHIVE_URL}
              </a>{" "}
              ({HF_ARCHIVE_DATASET}, read-only)
              {hfProbe ? " · anchor " + badgeText(hfProbe) : ""}
            </p>
          </div>
          <div className="rounded-lg border border-white/[0.08] bg-[#11151c] p-3">
            <p className="font-mono text-[11px] text-amber-200">Model</p>
            <p className="mt-1 text-xs leading-relaxed text-[#f3f5f8]">
              M210 CPU_LIVE predictive topology selection with mirror self() evaluation, M172 independent bit-exact
              oracle parity, and 6-component full cost accounting.
            </p>
          </div>
          <div className="rounded-lg border border-white/[0.08] bg-[#11151c] p-3">
            <p className="font-mono text-[11px] text-amber-200">Marketplace</p>
            <p className="mt-1 text-xs leading-relaxed text-[#f3f5f8]">
              M212 Compute-to-Foundry-to-Design-Network flywheel with tamper-evident Design Network provenance and
              fork-lineage DAG.
            </p>
          </div>
        </div>
      </div>

      {/* Live Manifest Grid */}
      <div data-workbench-manifest-grid className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
        {WORKBENCH_MANIFEST_ENDPOINTS.map((endpoint) => {
          const probe = probes[endpoint.milestone] ?? { state: "LOADING", httpStatus: null, contract: null };
          return (
            <div
              key={endpoint.milestone}
              data-workbench-manifest={endpoint.milestone}
              data-workbench-manifest-state={probe.state}
              className="rounded-lg border border-white/[0.08] bg-[#11151c] p-3"
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="font-mono text-[11px] text-[#cbd5e1]">
                  {endpoint.milestone} · {ROLE_LABELS[endpoint.role]}
                </span>
                <span
                  className={
                    "rounded-full border px-2 py-0.5 font-mono text-[10px] font-medium " + badgeClass(probe.state)
                  }
                >
                  {badgeText(probe)}
                </span>
              </div>
              <p className="mt-2 text-sm font-medium text-[#f3f5f8]">{endpoint.title}</p>
              <p className="mt-1 break-all font-mono text-[11px] text-[#b6c0ce]">GET {endpoint.route}</p>
              <p className="mt-1 break-all font-mono text-[11px] text-[#b6c0ce]">
                {probe.state === "LIVE"
                  ? "contract: " + (probe.contract ?? "not reported by route")
                  : "expected contract: " + endpoint.expectedContract}
              </p>
            </div>
          );
        })}
      </div>

      {/* Generalized Workspace A <-> Workbench B Commercial Pipeline */}
      <div data-workbench-pipeline className="space-y-3">
        <p className="font-mono text-[11px] uppercase tracking-wide text-amber-200">
          Generalized Workspace A &lt;-&gt; Workbench B Commercial Pipeline
        </p>
        <ol className="grid gap-2 sm:grid-cols-2 lg:grid-cols-7">
          {WORKBENCH_PIPELINE_STAGE_VIEWS.map((stage) => (
            <li
              key={stage.stageId}
              className="rounded-lg border border-white/[0.08] bg-[#11151c] p-3"
            >
              <p className="font-mono text-[10px] text-[#b6c0ce]">Stage {String(stage.order)}</p>
              <p className="mt-1 text-xs font-medium text-[#f3f5f8]">{stage.label}</p>
              <p className="mt-1 break-all font-mono text-[10px] text-[#b6c0ce]">{stage.stageId}</p>
            </li>
          ))}
        </ol>
        <p className="font-mono text-xs text-[#cbd5e1]">
          Commercial Entry → Workspace A → Workbench B → Proof → Acceptance → Paid Conversion Ready → Workspace A Return
        </p>
        <div className="grid gap-3 md:grid-cols-3">
          <div className="rounded-lg border border-emerald-400/25 bg-[#11151c] p-3">
            <p className="font-mono text-[11px] text-emerald-300">First Vertical · Active</p>
            <p className="mt-1 text-xs leading-relaxed text-[#f3f5f8]">
              Compute / Silicon demonstrates first-vertical commercial utilization on CPU_LIVE.
            </p>
          </div>
          <div className="rounded-lg border border-white/[0.08] bg-[#11151c] p-3">
            <p className="font-mono text-[11px] text-amber-200">Horizontal · Day One</p>
            <p className="mt-1 text-xs leading-relaxed text-[#f3f5f8]">
              Telemetry/Governance runs horizontally across every pipeline stage from day one.
            </p>
          </div>
          <div className="rounded-lg border border-white/[0.08] bg-[#11151c] p-3">
            <p className="font-mono text-[11px] text-amber-200">Adjacent Reuse Path · Isolated</p>
            <p className="mt-1 text-xs leading-relaxed text-[#f3f5f8]">
              Physical AI/Robotics stays cleanly isolated as an adjacent reuse path of the generalized Workbench.
            </p>
          </div>
        </div>
      </div>

      {/* Core Value Metric */}
      <div data-workbench-core-metric className="rounded-lg border border-white/[0.08] bg-[#11151c] p-3">
        <p className="font-mono text-[11px] text-amber-200">Core Value Metric</p>
        <p className="mt-1 font-mono text-sm text-[#f3f5f8]">{CORE_VALUE_METRIC}</p>
        <p className="mt-1 text-xs text-[#b6c0ce]">
          Solves the compute cost problem by counting verified useful outcomes against total compute cost. No outcome
          claims are inferred from manifest availability alone.
        </p>
      </div>

      {/* Explicit Honesty Boundary Strip */}
      <div
        data-workbench-honesty-boundary-strip
        className="rounded-xl border border-white/[0.12] bg-[#090b0e] px-4 py-3 font-mono text-xs leading-relaxed text-[#cbd5e1]"
      >
        {WORKBENCH_HONESTY_BOUNDARY_STRIP}
      </div>
    </div>
  );
}

export default RecursiveSelfWorkbenchPanel;
