"use client";

/**
 * M424 - Virtual GPU Metrics Plane Panel.
 * PR 17 of 20 in the M408-M427 Virtual GPU Metrics Trajectory, Internal Gap Closure & Agent-Ready Asset Moat
 * sequential additive rollout (Pass 4: Calm /workbench Virtual GPU Studio & Convergence Gate).
 *
 * A calm, premium "use client" view of the VIRTUAL_GPU_SIMULATION_ONLY_MODEL_UNITS metric plane:
 * occupancy, memory-bandwidth proxy, KV-cache residency, collective saturation, and virtual Roofline
 * ridge distance. Each metric is a SIMULATION_ONLY model unit. It is never a physical GPU, NVIDIA, or
 * Blackwell measurement, and the panel carries an explicit zero-physical-GPU-claim badge.
 *
 * A metric value renders only when it is supplied with status RECORDED_SIMULATION_ONLY; otherwise the
 * metric reads "Pending" with no figure. The default reference view lists the five metrics as pending.
 *
 * Browser safety: imports only React.
 * Fail-closed: invalid, tampered, dishonest, override, physical-GPU-claim, or inconsistent data renders
 * only a calm unavailable card with no figures, plus the honesty footer.
 */

import { useId, useState } from "react";

export const M424_MILESTONE = "M424" as const;
export const M424_CONTRACT = "aethel.virtual-gpu-trajectory.m424-virtual-gpu-metrics-plane-panel/1" as const;
export const M424_PR_POSITION = "PR 17 of 20 (M408-M427 Virtual GPU Metrics Trajectory, Internal Gap Closure & Agent-Ready Asset Moat)" as const;
export const M424_SECTION = "virtualGpuMetricsPlane" as const;
export const VIRTUAL_GPU_UNIT_SYSTEM = "VIRTUAL_GPU_SIMULATION_ONLY_MODEL_UNITS" as const;

export const METRICS_HONESTY_FOOTER =
  "CPU_LIVE sole live substrate · Virtual Silicon SIMULATION_ONLY · canOverrideCpuGate: false · Acquisition gate LOCKED (0 of 5) · Customer savings UNMEASURED_UNTIL_CUSTOMER_RUN · Physical board: needs real board" as const;

export const METRICS_EYEBROW = "Compute / Silicon · Virtual GPU Trajectory" as const;
export const METRICS_HEADLINE = "GPU-style bottlenecks, modeled in virtual units." as const;
export const METRICS_SUBLINE =
  "Occupancy, memory-bandwidth pressure, KV-cache residency, collective saturation, and virtual Roofline ridge distance, expressed only as simulation model units and shown only once a confirmed record supplies them." as const;
export const ZERO_GPU_CLAIM_BADGE = "Zero physical GPU claim · SIMULATION_ONLY model units" as const;
export const PENDING_LABEL = "Pending" as const;
export const DRAWER_LABEL = "Inspect metric definitions and claim boundary" as const;
export const UNAVAILABLE_TITLE = "Virtual GPU metrics unavailable" as const;
export const UNAVAILABLE_BODY =
  "The virtual GPU metrics record could not be confirmed, so no metric figures are shown. Refresh the studio view, or return once a confirmed record is available." as const;
export const LOADING_TITLE = "Loading virtual GPU metrics" as const;
export const LOADING_BODY = "The virtual GPU metrics record is being retrieved. Figures appear only after it is confirmed." as const;

export const METRIC_IDS = [
  "OCCUPANCY",
  "MEMORY_BANDWIDTH_PROXY",
  "KV_CACHE_RESIDENCY",
  "COLLECTIVE_SATURATION",
  "VIRTUAL_ROOFLINE_RIDGE_DISTANCE",
] as const;
export type MetricId = (typeof METRIC_IDS)[number];

export const METRIC_STATUSES = ["PENDING_OPEN_PR", "RECORDED_SIMULATION_ONLY"] as const;
export type MetricStatus = (typeof METRIC_STATUSES)[number];

export interface MetricDefinition {
  readonly metricId: MetricId;
  readonly label: string;
  readonly definition: string;
  readonly sourceMilestone: "M413" | "M414" | "M415" | "M416";
  readonly boundedUnitInterval: boolean;
}

export const METRIC_DEFINITIONS: readonly MetricDefinition[] = Object.freeze([
  Object.freeze({ metricId: "OCCUPANCY", label: "Occupancy", definition: "Share of modeled parallel slots kept busy by the schedule, in model units", sourceMilestone: "M413", boundedUnitInterval: true }),
  Object.freeze({ metricId: "MEMORY_BANDWIDTH_PROXY", label: "Memory-bandwidth proxy", definition: "Modeled memory movement pressure relative to modeled bandwidth, in model units", sourceMilestone: "M413", boundedUnitInterval: false }),
  Object.freeze({ metricId: "KV_CACHE_RESIDENCY", label: "KV-cache residency", definition: "Modeled share of decode working set retained in fast memory, in model units", sourceMilestone: "M415", boundedUnitInterval: true }),
  Object.freeze({ metricId: "COLLECTIVE_SATURATION", label: "Collective saturation", definition: "Modeled fabric load from collective communication across scales, in model units", sourceMilestone: "M416", boundedUnitInterval: true }),
  Object.freeze({ metricId: "VIRTUAL_ROOFLINE_RIDGE_DISTANCE", label: "Virtual Roofline ridge distance", definition: "Modeled arithmetic intensity relative to the virtual Roofline ridge point, in model units", sourceMilestone: "M414", boundedUnitInterval: false }),
] as const);

export const FABRICATED_SUBSTRATE_LABELS: readonly string[] = Object.freeze([
  "GPU_LIVE",
  "TPU_LIVE",
  "FPGA_LIVE",
  "ASIC_LIVE",
  "HBM_LIVE",
  "RDMA_LIVE",
  "GPU_AVAILABLE",
  "TPU_AVAILABLE",
  "PHYSICAL_CHIP_LIVE",
  "PHYSICAL_SILICON_LIVE",
  "SILICON_LIVE",
  "BLACKWELL_MEASURED",
  "MEASURED_ON_GPU",
  "NVIDIA_MEASURED",
]);

export interface MetricView {
  readonly metricId: MetricId;
  readonly label: string;
  readonly definition: string;
  readonly sourceMilestone: "M413" | "M414" | "M415" | "M416";
  readonly unitSystem: typeof VIRTUAL_GPU_UNIT_SYSTEM;
  readonly mode: "SIMULATION_ONLY";
  readonly status: MetricStatus;
  readonly value: number | null;
}

export interface MetricsBoundariesView {
  readonly liveExecutionSubstrate: "CPU_LIVE";
  readonly gpuTpuStatus: "NOT_AVAILABLE";
  readonly virtualSiliconStatus: "SIMULATION_ONLY";
  readonly virtualSiliconEvidenceOnly: true;
  readonly canOverrideCpuGate: false;
  readonly physicalGpuClaimed: false;
  readonly claimedParityOrSpeedupOverBlackwell: false;
  readonly hardwareMeasurementStatus: "NOT_MEASURED_ON_GPU";
  readonly noExternalCeilingAssumed: true;
  readonly acquisitionGateStatus: "LOCKED_0_OF_5";
  readonly customerSavingsStatus: "UNMEASURED_UNTIL_CUSTOMER_RUN";
  readonly claimedAchievedSavings: false;
  readonly physicalBoardStatus: "needs real board";
}

export interface VirtualGpuMetricsPlaneViewModel {
  readonly contract: typeof M424_CONTRACT;
  readonly section: typeof M424_SECTION;
  readonly substrate: "CPU_LIVE";
  readonly unitSystem: typeof VIRTUAL_GPU_UNIT_SYSTEM;
  readonly metrics: readonly MetricView[];
  readonly boundaries: MetricsBoundariesView;
}

export type MetricsRejectionCode =
  | "REJECTED_MISSING_DATA"
  | "REJECTED_MALFORMED_DATA"
  | "REJECTED_UNKNOWN_CONTRACT"
  | "REJECTED_FABRICATED_SUBSTRATE"
  | "REJECTED_NON_CPU_LIVE_SUBSTRATE"
  | "REJECTED_UNIT_SYSTEM_INVALID"
  | "REJECTED_SIMULATION_OVERRIDE_FORBIDDEN"
  | "REJECTED_PHYSICAL_GPU_CLAIM"
  | "REJECTED_BOUNDARY_DISHONEST"
  | "REJECTED_ACHIEVED_SAVINGS_CLAIM"
  | "REJECTED_METRIC_SET_INVALID"
  | "REJECTED_METRIC_NOT_SIMULATION_ONLY"
  | "REJECTED_METRIC_DEFINITION_ALTERED"
  | "REJECTED_PENDING_WITH_FIGURES"
  | "REJECTED_RECORDED_WITHOUT_FIGURE"
  | "REJECTED_NON_FINITE_NUMBER"
  | "REJECTED_METRIC_OUT_OF_RANGE"
  | "REJECTED_METRIC_STATUS_INVALID";

export type MetricsValidation =
  | { readonly ok: true; readonly viewModel: VirtualGpuMetricsPlaneViewModel }
  | { readonly ok: false; readonly code: MetricsRejectionCode; readonly detail: string };

export const M424_REFERENCE_VIEW_MODEL: VirtualGpuMetricsPlaneViewModel = Object.freeze({
  contract: M424_CONTRACT,
  section: M424_SECTION,
  substrate: "CPU_LIVE",
  unitSystem: VIRTUAL_GPU_UNIT_SYSTEM,
  metrics: Object.freeze(
    METRIC_DEFINITIONS.map((d) =>
      Object.freeze({
        metricId: d.metricId,
        label: d.label,
        definition: d.definition,
        sourceMilestone: d.sourceMilestone,
        unitSystem: VIRTUAL_GPU_UNIT_SYSTEM,
        mode: "SIMULATION_ONLY" as const,
        status: "PENDING_OPEN_PR" as const,
        value: null,
      }),
    ),
  ),
  boundaries: Object.freeze({
    liveExecutionSubstrate: "CPU_LIVE",
    gpuTpuStatus: "NOT_AVAILABLE",
    virtualSiliconStatus: "SIMULATION_ONLY",
    virtualSiliconEvidenceOnly: true,
    canOverrideCpuGate: false,
    physicalGpuClaimed: false,
    claimedParityOrSpeedupOverBlackwell: false,
    hardwareMeasurementStatus: "NOT_MEASURED_ON_GPU",
    noExternalCeilingAssumed: true,
    acquisitionGateStatus: "LOCKED_0_OF_5",
    customerSavingsStatus: "UNMEASURED_UNTIL_CUSTOMER_RUN",
    claimedAchievedSavings: false,
    physicalBoardStatus: "needs real board",
  }),
});

function isRecord(value: unknown): value is Record<string, unknown> {
  return value !== null && typeof value === "object" && !Array.isArray(value);
}

function reject(code: MetricsRejectionCode, detail: string): MetricsValidation {
  return { ok: false, code, detail };
}

function containsFabricatedLabel(value: unknown, depth = 0): boolean {
  if (depth > 8) return false;
  if (typeof value === "string") return FABRICATED_SUBSTRATE_LABELS.includes(value);
  if (Array.isArray(value)) return value.some((v) => containsFabricatedLabel(v, depth + 1));
  if (isRecord(value)) return Object.values(value).some((v) => containsFabricatedLabel(v, depth + 1));
  return false;
}

function finite(value: unknown): value is number {
  return typeof value === "number" && Number.isFinite(value);
}

export function validateVirtualGpuMetricsPlaneViewModel(input: unknown): MetricsValidation {
  try {
    if (input === undefined || input === null) return reject("REJECTED_MISSING_DATA", "view model missing");
    if (!isRecord(input)) return reject("REJECTED_MALFORMED_DATA", "view model is not an object");
    if (containsFabricatedLabel(input)) return reject("REJECTED_FABRICATED_SUBSTRATE", "fabricated hardware label present");
    if (input.contract !== M424_CONTRACT || input.section !== M424_SECTION) return reject("REJECTED_UNKNOWN_CONTRACT", "contract mismatch");
    if (input.substrate !== "CPU_LIVE") return reject("REJECTED_NON_CPU_LIVE_SUBSTRATE", "substrate is not CPU_LIVE");
    if (input.unitSystem !== VIRTUAL_GPU_UNIT_SYSTEM) return reject("REJECTED_UNIT_SYSTEM_INVALID", "unit system must be virtual simulation model units");

    const b = input.boundaries;
    if (!isRecord(b)) return reject("REJECTED_BOUNDARY_DISHONEST", "boundaries missing");
    if (b.canOverrideCpuGate !== false) return reject("REJECTED_SIMULATION_OVERRIDE_FORBIDDEN", "canOverrideCpuGate must be false");
    if (b.claimedAchievedSavings !== false) return reject("REJECTED_ACHIEVED_SAVINGS_CLAIM", "achieved savings claimed");
    if (b.physicalGpuClaimed !== false || b.claimedParityOrSpeedupOverBlackwell !== false || b.hardwareMeasurementStatus !== "NOT_MEASURED_ON_GPU") {
      return reject("REJECTED_PHYSICAL_GPU_CLAIM", "physical GPU measurement or parity claimed");
    }
    if (
      b.liveExecutionSubstrate !== "CPU_LIVE" ||
      b.gpuTpuStatus !== "NOT_AVAILABLE" ||
      b.virtualSiliconStatus !== "SIMULATION_ONLY" ||
      b.virtualSiliconEvidenceOnly !== true ||
      b.noExternalCeilingAssumed !== true ||
      b.acquisitionGateStatus !== "LOCKED_0_OF_5" ||
      b.customerSavingsStatus !== "UNMEASURED_UNTIL_CUSTOMER_RUN" ||
      b.physicalBoardStatus !== "needs real board"
    ) {
      return reject("REJECTED_BOUNDARY_DISHONEST", "honesty boundaries missing or altered");
    }

    if (!Array.isArray(input.metrics) || input.metrics.length !== METRIC_DEFINITIONS.length) {
      return reject("REJECTED_METRIC_SET_INVALID", "exactly five metrics required");
    }
    const metrics: MetricView[] = [];
    for (let i = 0; i < METRIC_DEFINITIONS.length; i += 1) {
      const d = METRIC_DEFINITIONS[i];
      const m: unknown = input.metrics[i];
      if (!isRecord(m) || m.metricId !== d.metricId) return reject("REJECTED_METRIC_SET_INVALID", "metric order or id invalid");
      if (m.label !== d.label || m.definition !== d.definition || m.sourceMilestone !== d.sourceMilestone) {
        return reject("REJECTED_METRIC_DEFINITION_ALTERED", "metric definition altered");
      }
      if (m.mode !== "SIMULATION_ONLY") return reject("REJECTED_METRIC_NOT_SIMULATION_ONLY", "metric must be SIMULATION_ONLY");
      if (m.unitSystem !== VIRTUAL_GPU_UNIT_SYSTEM) return reject("REJECTED_UNIT_SYSTEM_INVALID", "metric unit system invalid");
      let status: MetricStatus;
      let value: number | null;
      if (m.status === "PENDING_OPEN_PR") {
        if (m.value !== null) return reject("REJECTED_PENDING_WITH_FIGURES", "pending metric must carry no figure");
        status = "PENDING_OPEN_PR";
        value = null;
      } else if (m.status === "RECORDED_SIMULATION_ONLY") {
        if (m.value === null || m.value === undefined) return reject("REJECTED_RECORDED_WITHOUT_FIGURE", "recorded metric must carry a figure");
        if (!finite(m.value)) return reject("REJECTED_NON_FINITE_NUMBER", "metric value not finite");
        if (m.value < 0) return reject("REJECTED_METRIC_OUT_OF_RANGE", "metric value negative");
        if (d.boundedUnitInterval && m.value > 1) return reject("REJECTED_METRIC_OUT_OF_RANGE", "bounded metric above 1");
        status = "RECORDED_SIMULATION_ONLY";
        value = m.value;
      } else {
        return reject("REJECTED_METRIC_STATUS_INVALID", "metric status invalid");
      }
      metrics.push({
        metricId: d.metricId,
        label: d.label,
        definition: d.definition,
        sourceMilestone: d.sourceMilestone,
        unitSystem: VIRTUAL_GPU_UNIT_SYSTEM,
        mode: "SIMULATION_ONLY",
        status,
        value,
      });
    }

    return {
      ok: true,
      viewModel: {
        contract: M424_CONTRACT,
        section: M424_SECTION,
        substrate: "CPU_LIVE",
        unitSystem: VIRTUAL_GPU_UNIT_SYSTEM,
        metrics,
        boundaries: M424_REFERENCE_VIEW_MODEL.boundaries,
      },
    };
  } catch {
    return reject("REJECTED_MALFORMED_DATA", "view model could not be read");
  }
}

export interface VirtualGpuMetricsPlanePanelProps {
  readonly viewModel?: unknown;
  readonly loading?: boolean;
  readonly error?: boolean;
  readonly defaultDrawerExpanded?: boolean;
  readonly showHonestyFooter?: boolean;
}

function fmt3(value: number): string {
  return value.toFixed(3);
}

function HonestyFooter() {
  return (
    <p data-m424-honesty-footer className="text-[11px] leading-relaxed text-slate-400 dark:text-slate-500">
      {METRICS_HONESTY_FOOTER}
    </p>
  );
}

function UnavailableCard(props: { readonly loading: boolean }) {
  return (
    <section
      data-m424-metrics-panel
      data-m424-state={props.loading ? "loading" : "unavailable"}
      data-evidence-only="true"
      aria-label="Virtual GPU metrics plane"
      className="space-y-6 rounded-3xl border border-slate-200 bg-white p-6 sm:p-8 dark:border-slate-800 dark:bg-slate-950"
    >
      <p className="text-[11px] font-medium uppercase tracking-wider text-slate-400 dark:text-slate-500">{METRICS_EYEBROW}</p>
      <div
        data-m424-banner={props.loading ? "loading" : "unavailable"}
        role="status"
        className="rounded-2xl border border-slate-200 bg-slate-50 px-6 py-5 text-sm leading-relaxed text-slate-600 dark:border-slate-800 dark:bg-slate-900/40 dark:text-slate-300"
      >
        <p className="font-medium text-slate-700 dark:text-slate-200">{props.loading ? LOADING_TITLE : UNAVAILABLE_TITLE}</p>
        <p className="mt-1">{props.loading ? LOADING_BODY : UNAVAILABLE_BODY}</p>
      </div>
      <HonestyFooter />
    </section>
  );
}

export function VirtualGpuMetricsPlanePanel(props: VirtualGpuMetricsPlanePanelProps) {
  const { viewModel, loading, error, defaultDrawerExpanded, showHonestyFooter } = props;
  const titleId = useId();
  const drawerId = useId();
  const [drawerExpanded, setDrawerExpanded] = useState<boolean>(defaultDrawerExpanded === true);

  if (loading === true) return <UnavailableCard loading={true} />;
  if (error === true) return <UnavailableCard loading={false} />;
  const candidate = viewModel === undefined ? M424_REFERENCE_VIEW_MODEL : viewModel;
  const validation = validateVirtualGpuMetricsPlaneViewModel(candidate);
  if (!validation.ok) return <UnavailableCard loading={false} />;

  const vm = validation.viewModel;
  const recorded = vm.metrics.filter((m) => m.status === "RECORDED_SIMULATION_ONLY").length;
  const showFooter = showHonestyFooter !== false;

  return (
    <section
      data-m424-metrics-panel
      data-m424-state="ready"
      data-evidence-only="true"
      aria-labelledby={titleId}
      className="space-y-8 rounded-3xl border border-slate-200 bg-white p-6 sm:p-10 dark:border-slate-800 dark:bg-slate-950"
    >
      <header className="flex flex-wrap items-start justify-between gap-4">
        <div className="max-w-2xl space-y-2">
          <p className="text-[11px] font-medium uppercase tracking-wider text-slate-400 dark:text-slate-500">{METRICS_EYEBROW}</p>
          <h2 id={titleId} className="text-2xl font-medium tracking-tight text-slate-900 dark:text-slate-50">
            {METRICS_HEADLINE}
          </h2>
          <p className="text-sm leading-relaxed text-slate-500 dark:text-slate-400">{METRICS_SUBLINE}</p>
        </div>
        <div className="flex flex-col items-start gap-2 sm:items-end">
          <span data-m424-zero-gpu-claim-badge className="inline-flex items-center rounded-full border border-slate-300 bg-white px-3 py-1 text-[11px] font-medium tracking-wide text-slate-700 dark:border-slate-600 dark:bg-slate-950 dark:text-slate-200">
            {ZERO_GPU_CLAIM_BADGE}
          </span>
          <span data-m424-unit-system className="font-mono text-[11px] tracking-wide text-slate-400 dark:text-slate-500">
            {vm.unitSystem}
          </span>
        </div>
      </header>

      <div className="grid gap-4 sm:grid-cols-3">
        <div className="rounded-2xl bg-slate-50 p-4 dark:bg-slate-900/40">
          <p className="text-xs text-slate-500 dark:text-slate-400">Virtual metrics defined</p>
          <p data-m424-metric-count className="mt-1 font-mono text-2xl text-slate-900 dark:text-slate-50">{String(vm.metrics.length)}</p>
        </div>
        <div className="rounded-2xl bg-slate-50 p-4 dark:bg-slate-900/40">
          <p className="text-xs text-slate-500 dark:text-slate-400">Recorded simulation values</p>
          <p data-m424-recorded-count className="mt-1 font-mono text-2xl text-slate-900 dark:text-slate-50">{String(recorded)}</p>
        </div>
        <div className="rounded-2xl bg-slate-50 p-4 dark:bg-slate-900/40">
          <p className="text-xs text-slate-500 dark:text-slate-400">Physical GPU measurements</p>
          <p data-m424-physical-count className="mt-1 font-mono text-2xl text-slate-900 dark:text-slate-50">0</p>
        </div>
      </div>

      <ul data-m424-metrics className="divide-y divide-slate-100 rounded-2xl border border-slate-200 dark:divide-slate-800/80 dark:border-slate-800">
        {vm.metrics.map((m) => (
          <li key={m.metricId} data-m424-metric={m.metricId} data-m424-metric-status={m.status} className="flex flex-wrap items-center justify-between gap-4 px-5 py-4">
            <div className="max-w-xl space-y-1">
              <p className="text-sm text-slate-800 dark:text-slate-100">{m.label}</p>
              <p className="text-[11px] leading-relaxed text-slate-500 dark:text-slate-400">{m.definition}</p>
            </div>
            <div className="flex flex-col items-end gap-1">
              <span data-m424-metric-value={m.metricId} className={"font-mono text-lg " + (m.value === null ? "text-slate-400 dark:text-slate-500" : "text-slate-900 dark:text-slate-50")}>
                {m.value === null ? PENDING_LABEL : fmt3(m.value)}
              </span>
              <span className="text-[11px] text-slate-400 dark:text-slate-500">{m.sourceMilestone} · SIMULATION_ONLY</span>
            </div>
          </li>
        ))}
      </ul>

      <div className="rounded-2xl border border-slate-200 dark:border-slate-800">
        <button
          type="button"
          aria-expanded={drawerExpanded ? "true" : "false"}
          aria-controls={drawerId}
          onClick={() => setDrawerExpanded(!drawerExpanded)}
          className="flex w-full items-center justify-between px-5 py-3 text-left text-sm text-slate-700 dark:text-slate-200"
        >
          <span>{DRAWER_LABEL}</span>
          <span className="text-xs text-slate-400">{drawerExpanded ? "Hide" : "Show"}</span>
        </button>
        {drawerExpanded ? (
          <div id={drawerId} data-m424-drawer className="border-t border-slate-200 px-5 py-4 dark:border-slate-800">
            <dl className="divide-y divide-slate-100 text-xs dark:divide-slate-800/80">
              {[
                ["Unit system", vm.unitSystem],
                ["Hardware measurement", vm.boundaries.hardwareMeasurementStatus],
                ["Blackwell parity or speedup claimed", "claimedParityOrSpeedupOverBlackwell: false"],
                ["GPU / TPU", "NOT_AVAILABLE"],
                ["Benchmark ceiling", "noExternalCeilingAssumed: true"],
                ["Live execution substrate", "CPU_LIVE sole live substrate"],
                ["Virtual Silicon", "SIMULATION_ONLY · canOverrideCpuGate: false"],
                ["Acquisition gate", "Acquisition gate LOCKED (0 of 5)"],
                ["Customer savings", vm.boundaries.customerSavingsStatus],
                ["Physical board", "Physical board: needs real board"],
              ].map(([label, value]) => (
                <div key={label} data-m424-drawer-row={label} className="flex flex-wrap items-baseline justify-between gap-3 py-2.5">
                  <dt className="text-slate-500 dark:text-slate-400">{label}</dt>
                  <dd className="break-all text-right font-mono text-slate-700 dark:text-slate-200">{value}</dd>
                </div>
              ))}
            </dl>
          </div>
        ) : null}
      </div>

      {showFooter ? <HonestyFooter /> : null}
    </section>
  );
}

export default VirtualGpuMetricsPlanePanel;
