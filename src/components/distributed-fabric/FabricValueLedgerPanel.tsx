"use client";

/**
 * M343 - Fabric Value Ledger Panel.
 * PR 16 of 20 in the M328-M347 Distributed Compute Fabric sequential additive rollout
 * (Pass 4: Premium Product UI/UX Loop).
 *
 * A calm, premium "use client" panel that presents the 5-term system-level objective
 *   Value = Verified useful computation / (Compute + Memory + Network + Coordination + Overhead)
 * together with CPU_LIVE partition efficiency (warm_pool vs cold_spawn), the fail-closed
 * distributed acceptance state (UNMEASURED_UNTIL_CUSTOMER_RUN), and a collapsed-by-default
 * verification and honesty-boundary drawer.
 *
 * Browser safety: imports only React. Callers map landed ledger manifests into plain,
 * self-contained view data outside the client bundle.
 *
 * Fail-closed: validateFabricValueLedgerViewData rejects missing, malformed, non-conserving,
 * fabricated-substrate, override, or dishonest-savings data. On failure the panel renders only
 * a calm unavailable banner with no figures.
 */

import { useId, useState } from "react";

export const M343_MILESTONE = "M343" as const;
export const M343_CONTRACT = "aethel.distributed-fabric.m343-fabric-value-ledger-panel/1" as const;
export const M343_PR_POSITION = "PR 16 of 20 (M328-M347)" as const;

export const FABRIC_VALUE_EQUATION =
  "Value = Verified useful computation / (Compute + Memory + Network + Coordination + Overhead)" as const;

export const FABRIC_LEDGER_HONESTY_FOOTER =
  'CPU is the sole live customer execution substrate · GPU/TPU NOT_AVAILABLE · RDMA NOT_AVAILABLE · Virtual Silicon SIMULATION_ONLY · 4D-SCP STUB_ONLY · Physical chip NOT_ESTABLISHED · Acquisition gate LOCKED (0 of 5) · Customer savings UNMEASURED_UNTIL_CUSTOMER_RUN · Physical board remains "needs real board".' as const;

export const FABRIC_LEDGER_EYEBROW = "Distributed Compute Fabric · Value Ledger" as const;
export const FABRIC_LEDGER_HEADLINE = "System-level value, accounted across every cost." as const;
export const FABRIC_LEDGER_SUBLINE =
  "Useful verified work divided by the full cost of producing it: compute, memory, network, coordination, and overhead." as const;
export const EXAMPLE_REFERENCE_LABEL = "Example reference" as const;
export const FIVE_TERMS_CONSERVED_LABEL = "5 terms conserved" as const;
export const ACCEPTANCE_BLOCKED_LABEL = "Blocked until verified customer runs" as const;
export const AUDIT_DRAWER_LABEL = "Inspect verification & honesty boundaries" as const;
export const BASELINE_VIEW_LABEL = "Baseline (P=1)" as const;
export const WARM_POOL_VIEW_LABEL = "Warm Pool (P=4/8)" as const;
export const UNAVAILABLE_TITLE = "Fabric value ledger unavailable" as const;
export const UNAVAILABLE_BODY =
  "The ledger record could not be confirmed, so no value, cost, efficiency, or acceptance figures are shown." as const;

export const CONSERVATION_TOLERANCE = 1e-12 as const;
export const CUSTOMER_RUN_UNMEASURED = "UNMEASURED_UNTIL_CUSTOMER_RUN" as const;

export const FABRIC_COST_TERMS = ["compute", "memory", "network", "coordination", "overhead"] as const;
export type FabricCostTerm = (typeof FABRIC_COST_TERMS)[number];

export const FABRIC_COST_TERM_LABELS: Readonly<Record<FabricCostTerm, string>> = Object.freeze({
  compute: "Compute",
  memory: "Memory",
  network: "Network",
  coordination: "Coordination",
  overhead: "Overhead",
});

export const FABRICATED_SUBSTRATE_LABELS: readonly string[] = Object.freeze([
  "GPU_LIVE",
  "TPU_LIVE",
  "FPGA_LIVE",
  "ASIC_LIVE",
  "RDMA_LIVE",
  "PHYSICAL_CHIP_LIVE",
  "PHYSICAL_SILICON_LIVE",
  "SILICON_LIVE",
]);

export type FabricCostBreakdownView = Readonly<Record<FabricCostTerm, number>>;

export interface FabricLedgerSliceView {
  readonly viewId: string;
  readonly partitionCount: number;
  readonly poolMode: "single_worker" | "cold_spawn" | "warm_pool";
  readonly substrate: "CPU_LIVE";
  readonly verifiedUsefulComputation: number;
  readonly costs: FabricCostBreakdownView;
  readonly declaredTotalCost: number;
  readonly systemValue: number;
}

export interface FabricPartitionEfficiencyView {
  readonly substrate: "CPU_LIVE";
  readonly warmPoolPartitionCount: 4 | 8;
  readonly coldSpawnSpeedupVsBaseline: number;
  readonly warmPoolSpeedupVsBaseline: number;
  readonly coldSpawnCoordinationEfficiency: number;
  readonly warmPoolCoordinationEfficiency: number;
  readonly outputParityConfirmed: true;
}

export interface FabricAcceptanceView {
  readonly status: "BLOCKED_FAIL_CLOSED" | "ACCEPTED_CPU_LIVE_VERIFIED";
  readonly customerRunStatus: "UNMEASURED_UNTIL_CUSTOMER_RUN" | "MEASURED_CUSTOMER_RUN";
  readonly realCustomerRunCount: number;
  readonly claimedCustomerSavings: boolean;
  readonly claimedCustomerSavingsPct?: number | null;
}

export interface FabricBoundariesView {
  readonly liveExecutionSubstrate: "CPU_LIVE";
  readonly gpuTpuStatus: "NOT_AVAILABLE";
  readonly rdmaStatus: "NOT_AVAILABLE";
  readonly virtualSiliconStatus: "SIMULATION_ONLY";
  readonly virtualSiliconEvidenceOnly: true;
  readonly canOverrideCpuGate: false;
  readonly physicalBoardStatus: "needs real board";
}

export interface FabricValueLedgerViewData {
  readonly contract: typeof M343_CONTRACT;
  readonly ledgerLabel: "EXAMPLE_REFERENCE_LEDGER" | "CPU_LIVE_MEASURED_LEDGER";
  readonly substrate: "CPU_LIVE";
  readonly baseline: FabricLedgerSliceView;
  readonly warmPool: FabricLedgerSliceView;
  readonly partitionEfficiency: FabricPartitionEfficiencyView;
  readonly acceptance: FabricAcceptanceView;
  readonly boundaries: FabricBoundariesView;
}

export type FabricLedgerRejectionCode =
  | "REJECTED_MISSING_DATA"
  | "REJECTED_MALFORMED_DATA"
  | "REJECTED_UNKNOWN_CONTRACT"
  | "REJECTED_FABRICATED_SUBSTRATE"
  | "REJECTED_NON_CPU_LIVE_SUBSTRATE"
  | "REJECTED_SIMULATION_OVERRIDE_FORBIDDEN"
  | "REJECTED_BOUNDARY_DISHONEST"
  | "REJECTED_MALFORMED_SLICE"
  | "REJECTED_NON_FINITE_COST"
  | "REJECTED_NEGATIVE_COST"
  | "REJECTED_ZERO_TOTAL_COST"
  | "REJECTED_CONSERVATION_MISMATCH"
  | "REJECTED_VALUE_MISMATCH"
  | "REJECTED_NON_FINITE_COMPUTATION"
  | "REJECTED_INVALID_PARTITION"
  | "REJECTED_MALFORMED_EFFICIENCY"
  | "REJECTED_MALFORMED_ACCEPTANCE"
  | "REJECTED_SAVINGS_CLAIMED_WITHOUT_CUSTOMER_RUN"
  | "REJECTED_ACCEPTANCE_DISHONEST";

export type FabricValueLedgerValidation =
  | { readonly ok: true; readonly data: FabricValueLedgerViewData; readonly conservationResiduals: readonly [number, number] }
  | { readonly ok: false; readonly code: FabricLedgerRejectionCode; readonly detail: string };

function isRecord(value: unknown): value is Record<string, unknown> {
  return value !== null && typeof value === "object" && !Array.isArray(value);
}

function isFiniteNumber(value: unknown): value is number {
  return typeof value === "number" && Number.isFinite(value);
}

/** Sum of the five cost terms and the absolute residual against the declared total. */
export function computeFabricCostConservation(
  costs: FabricCostBreakdownView,
  declaredTotalCost: number,
): { readonly sumOfTerms: number; readonly residual: number; readonly conserved: boolean } {
  const sumOfTerms =
    costs.compute + costs.memory + costs.network + costs.coordination + costs.overhead;
  const residual = Math.abs(sumOfTerms - declaredTotalCost);
  return { sumOfTerms, residual, conserved: Number.isFinite(residual) && residual <= CONSERVATION_TOLERANCE };
}

function scanForbiddenClaims(value: unknown, depth: number): FabricLedgerRejectionCode | null {
  if (depth > 12) return "REJECTED_MALFORMED_DATA";
  if (typeof value === "string") {
    const upper = value.trim().toUpperCase();
    if (FABRICATED_SUBSTRATE_LABELS.includes(upper)) return "REJECTED_FABRICATED_SUBSTRATE";
    return null;
  }
  if (Array.isArray(value)) {
    for (const item of value) {
      const hit = scanForbiddenClaims(item, depth + 1);
      if (hit !== null) return hit;
    }
    return null;
  }
  if (isRecord(value)) {
    for (const key of Object.keys(value)) {
      const child = value[key];
      if (key === "canOverrideCpuGate" && child !== false) return "REJECTED_SIMULATION_OVERRIDE_FORBIDDEN";
      if ((key === "evidenceOnly" || key === "virtualSiliconEvidenceOnly") && child !== true) {
        return "REJECTED_SIMULATION_OVERRIDE_FORBIDDEN";
      }
      const hit = scanForbiddenClaims(child, depth + 1);
      if (hit !== null) return hit;
    }
  }
  return null;
}

type SliceCheck = { readonly ok: true; readonly residual: number } | { readonly ok: false; readonly code: FabricLedgerRejectionCode; readonly detail: string };

function checkSlice(slice: unknown, name: string, allowedPartitions: readonly number[], allowedModes: readonly string[]): SliceCheck {
  if (!isRecord(slice)) return { ok: false, code: "REJECTED_MALFORMED_SLICE", detail: name + " missing or malformed" };
  if (slice.substrate !== "CPU_LIVE") return { ok: false, code: "REJECTED_NON_CPU_LIVE_SUBSTRATE", detail: name + " substrate is not CPU_LIVE" };
  if (typeof slice.viewId !== "string" || slice.viewId.length === 0) return { ok: false, code: "REJECTED_MALFORMED_SLICE", detail: name + " viewId missing" };
  if (typeof slice.partitionCount !== "number" || !allowedPartitions.includes(slice.partitionCount)) {
    return { ok: false, code: "REJECTED_INVALID_PARTITION", detail: name + " partition count invalid" };
  }
  if (typeof slice.poolMode !== "string" || !allowedModes.includes(slice.poolMode)) {
    return { ok: false, code: "REJECTED_INVALID_PARTITION", detail: name + " pool mode invalid" };
  }
  const costs = slice.costs;
  if (!isRecord(costs)) return { ok: false, code: "REJECTED_MALFORMED_SLICE", detail: name + " costs missing" };
  const values: number[] = [];
  for (const term of FABRIC_COST_TERMS) {
    const v = costs[term];
    if (!isFiniteNumber(v)) return { ok: false, code: "REJECTED_NON_FINITE_COST", detail: name + " " + term + " is not a finite number" };
    if (v < 0) return { ok: false, code: "REJECTED_NEGATIVE_COST", detail: name + " " + term + " is negative" };
    values.push(v);
  }
  if (!isFiniteNumber(slice.declaredTotalCost)) return { ok: false, code: "REJECTED_NON_FINITE_COST", detail: name + " declared total is not finite" };
  if (slice.declaredTotalCost < 0) return { ok: false, code: "REJECTED_NEGATIVE_COST", detail: name + " declared total is negative" };
  const breakdown: FabricCostBreakdownView = {
    compute: values[0],
    memory: values[1],
    network: values[2],
    coordination: values[3],
    overhead: values[4],
  };
  const conservation = computeFabricCostConservation(breakdown, slice.declaredTotalCost);
  if (!(conservation.sumOfTerms > 0)) return { ok: false, code: "REJECTED_ZERO_TOTAL_COST", detail: name + " total cost is zero" };
  if (!conservation.conserved) return { ok: false, code: "REJECTED_CONSERVATION_MISMATCH", detail: name + " five cost terms do not conserve the declared total" };
  if (!isFiniteNumber(slice.verifiedUsefulComputation) || slice.verifiedUsefulComputation < 0) {
    return { ok: false, code: "REJECTED_NON_FINITE_COMPUTATION", detail: name + " verified useful computation invalid" };
  }
  if (!isFiniteNumber(slice.systemValue)) return { ok: false, code: "REJECTED_VALUE_MISMATCH", detail: name + " system value is not finite" };
  const expected = slice.verifiedUsefulComputation / conservation.sumOfTerms;
  if (Math.abs(expected - slice.systemValue) > CONSERVATION_TOLERANCE * Math.max(1, Math.abs(expected))) {
    return { ok: false, code: "REJECTED_VALUE_MISMATCH", detail: name + " system value does not equal verified work divided by total cost" };
  }
  return { ok: true, residual: conservation.residual };
}

function reject(code: FabricLedgerRejectionCode, detail: string): FabricValueLedgerValidation {
  return { ok: false, code, detail };
}

/**
 * Strict, pure, fail-closed validator for the ledger view data. Never throws.
 */
export function validateFabricValueLedgerViewData(data: unknown): FabricValueLedgerValidation {
  try {
    if (data === undefined || data === null) return reject("REJECTED_MISSING_DATA", "view data missing");
    if (!isRecord(data)) return reject("REJECTED_MALFORMED_DATA", "view data is not an object");

    const forbidden = scanForbiddenClaims(data, 0);
    if (forbidden !== null) return reject(forbidden, "forbidden substrate or override claim");

    if (data.contract !== M343_CONTRACT) return reject("REJECTED_UNKNOWN_CONTRACT", "contract mismatch");
    if (data.substrate !== "CPU_LIVE") return reject("REJECTED_NON_CPU_LIVE_SUBSTRATE", "ledger substrate is not CPU_LIVE");
    if (data.ledgerLabel !== "EXAMPLE_REFERENCE_LEDGER" && data.ledgerLabel !== "CPU_LIVE_MEASURED_LEDGER") {
      return reject("REJECTED_MALFORMED_DATA", "ledger label unknown");
    }

    const baseline = checkSlice(data.baseline, "baseline", [1], ["single_worker"]);
    if (!baseline.ok) return reject(baseline.code, baseline.detail);
    const warm = checkSlice(data.warmPool, "warmPool", [4, 8], ["warm_pool"]);
    if (!warm.ok) return reject(warm.code, warm.detail);

    const eff = data.partitionEfficiency;
    if (!isRecord(eff)) return reject("REJECTED_MALFORMED_EFFICIENCY", "partition efficiency missing");
    if (eff.substrate !== "CPU_LIVE") return reject("REJECTED_NON_CPU_LIVE_SUBSTRATE", "efficiency substrate is not CPU_LIVE");
    if (eff.outputParityConfirmed !== true) return reject("REJECTED_MALFORMED_EFFICIENCY", "output parity not confirmed");
    const warmSlice = data.warmPool as Record<string, unknown>;
    if (eff.warmPoolPartitionCount !== warmSlice.partitionCount) {
      return reject("REJECTED_INVALID_PARTITION", "warm pool partition count disagrees with warm pool slice");
    }
    for (const key of [
      "coldSpawnSpeedupVsBaseline",
      "warmPoolSpeedupVsBaseline",
      "coldSpawnCoordinationEfficiency",
      "warmPoolCoordinationEfficiency",
    ]) {
      const v = eff[key];
      if (!isFiniteNumber(v) || v < 0) return reject("REJECTED_MALFORMED_EFFICIENCY", key + " invalid");
    }

    const acc = data.acceptance;
    if (!isRecord(acc)) return reject("REJECTED_MALFORMED_ACCEPTANCE", "acceptance missing");
    if (typeof acc.realCustomerRunCount !== "number" || !Number.isInteger(acc.realCustomerRunCount) || acc.realCustomerRunCount < 0) {
      return reject("REJECTED_MALFORMED_ACCEPTANCE", "real customer run count invalid");
    }
    if (typeof acc.claimedCustomerSavings !== "boolean") return reject("REJECTED_MALFORMED_ACCEPTANCE", "claimed savings flag invalid");
    const pct = acc.claimedCustomerSavingsPct;
    if (pct !== undefined && pct !== null && !isFiniteNumber(pct)) return reject("REJECTED_MALFORMED_ACCEPTANCE", "claimed savings percent invalid");
    if (acc.realCustomerRunCount === 0) {
      if (acc.claimedCustomerSavings === true) return reject("REJECTED_SAVINGS_CLAIMED_WITHOUT_CUSTOMER_RUN", "savings claimed with zero customer runs");
      if (typeof pct === "number" && pct !== 0) return reject("REJECTED_SAVINGS_CLAIMED_WITHOUT_CUSTOMER_RUN", "savings percent claimed with zero customer runs");
      if (acc.customerRunStatus !== CUSTOMER_RUN_UNMEASURED) return reject("REJECTED_ACCEPTANCE_DISHONEST", "customer run status must be unmeasured with zero runs");
      if (acc.status !== "BLOCKED_FAIL_CLOSED") return reject("REJECTED_ACCEPTANCE_DISHONEST", "acceptance must stay blocked with zero customer runs");
    } else {
      if (acc.customerRunStatus !== "MEASURED_CUSTOMER_RUN" && acc.customerRunStatus !== CUSTOMER_RUN_UNMEASURED) {
        return reject("REJECTED_MALFORMED_ACCEPTANCE", "customer run status unknown");
      }
      if (acc.status !== "BLOCKED_FAIL_CLOSED" && acc.status !== "ACCEPTED_CPU_LIVE_VERIFIED") {
        return reject("REJECTED_MALFORMED_ACCEPTANCE", "acceptance status unknown");
      }
    }

    const b = data.boundaries;
    if (!isRecord(b)) return reject("REJECTED_BOUNDARY_DISHONEST", "honesty boundaries missing");
    if (
      b.liveExecutionSubstrate !== "CPU_LIVE" ||
      b.gpuTpuStatus !== "NOT_AVAILABLE" ||
      b.rdmaStatus !== "NOT_AVAILABLE" ||
      b.virtualSiliconStatus !== "SIMULATION_ONLY" ||
      b.virtualSiliconEvidenceOnly !== true ||
      b.canOverrideCpuGate !== false ||
      b.physicalBoardStatus !== "needs real board"
    ) {
      return reject("REJECTED_BOUNDARY_DISHONEST", "honesty boundaries altered");
    }

    return { ok: true, data: data as unknown as FabricValueLedgerViewData, conservationResiduals: [baseline.residual, warm.residual] };
  } catch {
    return reject("REJECTED_MALFORMED_DATA", "view data could not be read");
  }
}

/** Canonical example reference view data (M328 reference ledger figures; not customer measurements). */
export const FABRIC_VALUE_LEDGER_EXAMPLE_REFERENCE: FabricValueLedgerViewData = Object.freeze({
  contract: M343_CONTRACT,
  ledgerLabel: "EXAMPLE_REFERENCE_LEDGER" as const,
  substrate: "CPU_LIVE" as const,
  baseline: Object.freeze({
    viewId: "baseline_p1",
    partitionCount: 1,
    poolMode: "single_worker" as const,
    substrate: "CPU_LIVE" as const,
    verifiedUsefulComputation: 160,
    costs: Object.freeze({ compute: 40, memory: 20, network: 10, coordination: 8, overhead: 2 }),
    declaredTotalCost: 80,
    systemValue: 2,
  }),
  warmPool: Object.freeze({
    viewId: "warm_pool_p8",
    partitionCount: 8,
    poolMode: "warm_pool" as const,
    substrate: "CPU_LIVE" as const,
    verifiedUsefulComputation: 174,
    costs: Object.freeze({ compute: 30, memory: 16, network: 6, coordination: 4, overhead: 2 }),
    declaredTotalCost: 58,
    systemValue: 3,
  }),
  partitionEfficiency: Object.freeze({
    substrate: "CPU_LIVE" as const,
    warmPoolPartitionCount: 8 as const,
    coldSpawnSpeedupVsBaseline: 0.73,
    warmPoolSpeedupVsBaseline: 6.01,
    coldSpawnCoordinationEfficiency: 0.0913,
    warmPoolCoordinationEfficiency: 0.7513,
    outputParityConfirmed: true as const,
  }),
  acceptance: Object.freeze({
    status: "BLOCKED_FAIL_CLOSED" as const,
    customerRunStatus: CUSTOMER_RUN_UNMEASURED,
    realCustomerRunCount: 0,
    claimedCustomerSavings: false,
    claimedCustomerSavingsPct: null,
  }),
  boundaries: Object.freeze({
    liveExecutionSubstrate: "CPU_LIVE" as const,
    gpuTpuStatus: "NOT_AVAILABLE" as const,
    rdmaStatus: "NOT_AVAILABLE" as const,
    virtualSiliconStatus: "SIMULATION_ONLY" as const,
    virtualSiliconEvidenceOnly: true as const,
    canOverrideCpuGate: false as const,
    physicalBoardStatus: "needs real board" as const,
  }),
});

export interface FabricValueLedgerPanelProps {
  readonly data?: unknown;
  readonly defaultAuditExpanded?: boolean;
  readonly defaultView?: "baseline" | "warm_pool";
  readonly showHonestyFooter?: boolean;
}

type LedgerView = "baseline" | "warm_pool";

const TERM_BAR_TONES: Readonly<Record<FabricCostTerm, string>> = Object.freeze({
  compute: "bg-slate-800 dark:bg-slate-200",
  memory: "bg-slate-600 dark:bg-slate-400",
  network: "bg-slate-500 dark:bg-slate-500",
  coordination: "bg-slate-400 dark:bg-slate-600",
  overhead: "bg-slate-300 dark:bg-slate-700",
});

function formatValue(value: number): string {
  return value.toFixed(2);
}

function formatShare(share: number): string {
  return (share * 100).toFixed(1) + "%";
}

function formatUnits(value: number): string {
  return Number.isInteger(value) ? String(value) : value.toFixed(2);
}

function formatSpeedup(value: number): string {
  return value.toFixed(2) + "×";
}

function UnavailableBanner() {
  return (
    <section
      data-m343-fabric-ledger
      data-m343-state="unavailable"
      data-evidence-only="true"
      aria-label="Distributed Compute Fabric value ledger"
      className="space-y-6 rounded-3xl border border-slate-200 bg-white p-6 sm:p-8 dark:border-slate-800 dark:bg-slate-950"
    >
      <p className="text-[11px] font-medium uppercase tracking-wider text-slate-400 dark:text-slate-500">{FABRIC_LEDGER_EYEBROW}</p>
      <div
        data-m343-banner="unavailable"
        role="status"
        className="rounded-2xl border border-slate-200 bg-slate-50 px-6 py-5 text-sm leading-relaxed text-slate-600 dark:border-slate-800 dark:bg-slate-900/40 dark:text-slate-300"
      >
        <p className="font-medium text-slate-700 dark:text-slate-200">{UNAVAILABLE_TITLE}</p>
        <p className="mt-1">{UNAVAILABLE_BODY}</p>
      </div>
    </section>
  );
}

export function FabricValueLedgerPanel(props: FabricValueLedgerPanelProps) {
  const { data, defaultAuditExpanded, defaultView, showHonestyFooter } = props;
  const titleId = useId();
  const drawerId = useId();
  const [auditExpanded, setAuditExpanded] = useState<boolean>(defaultAuditExpanded === true);
  const [view, setView] = useState<LedgerView>(defaultView === "warm_pool" ? "warm_pool" : "baseline");

  const validation = validateFabricValueLedgerViewData(data);
  if (!validation.ok) return <UnavailableBanner />;

  const ledger = validation.data;
  const slice = view === "warm_pool" ? ledger.warmPool : ledger.baseline;
  const conservation = computeFabricCostConservation(slice.costs, slice.declaredTotalCost);
  const total = conservation.sumOfTerms;
  const residuals = validation.conservationResiduals;
  const maxResidual = Math.max(residuals[0], residuals[1]);
  const eff = ledger.partitionEfficiency;
  const acc = ledger.acceptance;
  const bounds = ledger.boundaries;
  const showFooter = showHonestyFooter !== false;
  const referenceLabel = ledger.ledgerLabel === "EXAMPLE_REFERENCE_LEDGER" ? EXAMPLE_REFERENCE_LABEL : "CPU_LIVE measured ledger";

  const viewOptions: readonly { readonly id: LedgerView; readonly label: string }[] = [
    { id: "baseline", label: BASELINE_VIEW_LABEL },
    { id: "warm_pool", label: WARM_POOL_VIEW_LABEL },
  ];

  return (
    <section
      data-m343-fabric-ledger
      data-m343-state="ready"
      data-m343-view={view}
      data-m343-acceptance={acc.status}
      data-evidence-only="true"
      aria-labelledby={titleId}
      className="space-y-8 rounded-3xl border border-slate-200 bg-white p-6 sm:p-10 dark:border-slate-800 dark:bg-slate-950"
    >
      <header className="flex flex-wrap items-start justify-between gap-4">
        <div className="max-w-2xl space-y-2">
          <p className="text-[11px] font-medium uppercase tracking-wider text-slate-400 dark:text-slate-500">{FABRIC_LEDGER_EYEBROW}</p>
          <h2 id={titleId} className="text-2xl font-medium tracking-tight text-slate-900 dark:text-slate-50">
            {FABRIC_LEDGER_HEADLINE}
          </h2>
          <p className="text-sm leading-relaxed text-slate-500 dark:text-slate-400">{FABRIC_LEDGER_SUBLINE}</p>
          <p data-m343-equation className="font-mono text-xs leading-relaxed text-slate-500 dark:text-slate-400">
            {FABRIC_VALUE_EQUATION}
          </p>
        </div>
        <div className="flex flex-col items-start gap-2 sm:items-end">
          <span
            data-m343-substrate-pill
            className="inline-flex items-center rounded-full border border-slate-300 bg-white px-3 py-1 text-[11px] font-medium tracking-wide text-slate-700 dark:border-slate-600 dark:bg-slate-950 dark:text-slate-200"
          >
            CPU_LIVE substrate
          </span>
          <span
            data-m343-customer-savings={acc.customerRunStatus}
            className="font-mono text-[10px] tracking-wide text-slate-400 dark:text-slate-500"
          >
            {acc.customerRunStatus}
          </span>
        </div>
      </header>

      <dl data-m343-metric-cards className="grid gap-4 sm:grid-cols-3">
        <div data-m343-card="system-value" className="space-y-2 rounded-2xl border border-slate-200 bg-slate-50/60 p-5 dark:border-slate-800 dark:bg-slate-900/40">
          <dt className="text-[11px] font-medium uppercase tracking-wider text-slate-400 dark:text-slate-500">System Value Ratio</dt>
          <dd data-m343-system-value className="text-3xl font-medium tracking-tight text-slate-900 dark:text-slate-50">
            {formatValue(slice.systemValue)}
          </dd>
          <dd className="text-xs text-slate-500 dark:text-slate-400">
            {referenceLabel + " · " + (view === "warm_pool" ? WARM_POOL_VIEW_LABEL : BASELINE_VIEW_LABEL)}
          </dd>
        </div>
        <div data-m343-card="conservation" className="space-y-2 rounded-2xl border border-slate-200 bg-slate-50/60 p-5 dark:border-slate-800 dark:bg-slate-900/40">
          <dt className="text-[11px] font-medium uppercase tracking-wider text-slate-400 dark:text-slate-500">Cost Conservation</dt>
          <dd className="text-base font-medium leading-snug text-slate-800 dark:text-slate-100">{FIVE_TERMS_CONSERVED_LABEL}</dd>
          <dd className="text-xs leading-relaxed text-slate-500 dark:text-slate-400">
            {"Compute, Memory, Network, Coordination, and Overhead sum to the declared total of " + formatUnits(slice.declaredTotalCost) + " cost units."}
          </dd>
        </div>
        <div data-m343-card="acceptance" className="space-y-2 rounded-2xl border border-slate-200 bg-slate-50/60 p-5 dark:border-slate-800 dark:bg-slate-900/40">
          <dt className="text-[11px] font-medium uppercase tracking-wider text-slate-400 dark:text-slate-500">Customer Acceptance</dt>
          <dd className="text-base font-medium leading-snug text-slate-800 dark:text-slate-100">
            {acc.status === "BLOCKED_FAIL_CLOSED" ? ACCEPTANCE_BLOCKED_LABEL : "Accepted on verified CPU_LIVE customer runs"}
          </dd>
          <dd className="text-xs leading-relaxed text-slate-500 dark:text-slate-400">
            {acc.realCustomerRunCount === 0
              ? "No customer runs recorded yet. Savings stay unmeasured."
              : "Customer runs recorded: " + String(acc.realCustomerRunCount)}
          </dd>
        </div>
      </dl>

      <div data-m343-cost-strip className="space-y-4 rounded-2xl border border-slate-200 px-5 py-5 dark:border-slate-800">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <p className="text-sm font-medium text-slate-700 dark:text-slate-200">Where the cost goes</p>
          <div role="group" aria-label="Partition view" className="inline-flex rounded-full border border-slate-200 p-0.5 dark:border-slate-700">
            {viewOptions.map((option) => {
              const active = option.id === view;
              return (
                <button
                  key={option.id}
                  type="button"
                  data-m343-view-toggle={option.id}
                  aria-pressed={active ? "true" : "false"}
                  onClick={() => setView(option.id)}
                  className={
                    "rounded-full px-3 py-1 text-xs font-medium transition-colors " +
                    (active
                      ? "bg-slate-900 text-white dark:bg-slate-100 dark:text-slate-900"
                      : "text-slate-500 hover:text-slate-800 dark:text-slate-400 dark:hover:text-slate-100")
                  }
                >
                  {option.label}
                </button>
              );
            })}
          </div>
        </div>

        <div data-m343-proportion-bar className="flex h-2.5 w-full overflow-hidden rounded-full bg-slate-100 dark:bg-slate-800" aria-hidden="true">
          {FABRIC_COST_TERMS.map((term) => (
            <span
              key={term}
              data-m343-bar-segment={term}
              className={TERM_BAR_TONES[term]}
              style={{ width: (slice.costs[term] / total) * 100 + "%" }}
            />
          ))}
        </div>

        <ul className="grid gap-3 sm:grid-cols-5">
          {FABRIC_COST_TERMS.map((term) => (
            <li key={term} data-m343-cost-term={term} className="space-y-1">
              <p className="flex items-center gap-2 text-xs font-medium text-slate-600 dark:text-slate-300">
                <span aria-hidden="true" className={"inline-block h-2 w-2 rounded-full " + TERM_BAR_TONES[term]} />
                {FABRIC_COST_TERM_LABELS[term]}
              </p>
              <p className="text-sm tabular-nums text-slate-900 dark:text-slate-50">{formatUnits(slice.costs[term])}</p>
              <p className="text-[11px] tabular-nums text-slate-400 dark:text-slate-500">{formatShare(slice.costs[term] / total)}</p>
            </li>
          ))}
        </ul>
      </div>

      <div data-m343-partition-efficiency className="space-y-3 rounded-2xl border border-slate-200 px-5 py-4 dark:border-slate-800">
        <p className="text-sm font-medium text-slate-700 dark:text-slate-200">CPU_LIVE partition efficiency</p>
        <dl className="grid gap-4 sm:grid-cols-2">
          <div data-m343-efficiency="warm_pool" className="space-y-1">
            <dt className="text-xs text-slate-500 dark:text-slate-400">{"Warm pool · P=" + String(eff.warmPoolPartitionCount)}</dt>
            <dd className="text-lg font-medium tabular-nums text-slate-900 dark:text-slate-50">
              {formatSpeedup(eff.warmPoolSpeedupVsBaseline) + " vs baseline"}
            </dd>
            <dd className="text-xs text-slate-500 dark:text-slate-400">
              {"Coordination efficiency " + formatShare(eff.warmPoolCoordinationEfficiency)}
            </dd>
          </div>
          <div data-m343-efficiency="cold_spawn" className="space-y-1">
            <dt className="text-xs text-slate-500 dark:text-slate-400">{"Cold spawn · P=" + String(eff.warmPoolPartitionCount)}</dt>
            <dd className="text-lg font-medium tabular-nums text-slate-900 dark:text-slate-50">
              {formatSpeedup(eff.coldSpawnSpeedupVsBaseline) + " vs baseline"}
            </dd>
            <dd className="text-xs text-slate-500 dark:text-slate-400">
              {"Coordination efficiency " + formatShare(eff.coldSpawnCoordinationEfficiency)}
            </dd>
          </div>
        </dl>
        <p className="text-xs leading-relaxed text-slate-500 dark:text-slate-400">
          {referenceLabel + ". Keeping workers warm removes repeated start-up cost; every partitioned run reproduced the single-worker output exactly. Host timings vary between runs."}
        </p>
      </div>

      <div className="rounded-2xl border border-slate-200 dark:border-slate-800">
        <button
          type="button"
          data-m343-audit-drawer-toggle
          aria-expanded={auditExpanded ? "true" : "false"}
          aria-controls={drawerId}
          onClick={() => setAuditExpanded((v) => !v)}
          className="flex w-full items-center justify-between gap-3 px-5 py-4 text-left text-sm font-medium text-slate-700 dark:text-slate-200"
        >
          <span>{AUDIT_DRAWER_LABEL}</span>
          <span aria-hidden="true" className="text-xs text-slate-400 dark:text-slate-500">
            {auditExpanded ? "Hide" : "Show"}
          </span>
        </button>
        {auditExpanded ? (
          <div id={drawerId} data-m343-audit-drawer className="border-t border-slate-200 px-5 py-4 dark:border-slate-800">
            <dl className="divide-y divide-slate-100 text-xs dark:divide-slate-800/80">
              {[
                ["Conservation residual (baseline)", maxResidual === 0 ? "0" : residuals[0].toExponential(2)],
                ["Conservation residual (warm pool)", residuals[1] === 0 ? "0" : residuals[1].toExponential(2)],
                ["realCustomerRunCount", String(acc.realCustomerRunCount)],
                ["Customer savings", acc.customerRunStatus],
                ["Acceptance gate", acc.status],
                ["Live execution substrate", bounds.liveExecutionSubstrate],
                ["GPU/TPU", "GPU/TPU " + bounds.gpuTpuStatus],
                ["RDMA", "RDMA " + bounds.rdmaStatus],
                ["Virtual Silicon", "Virtual Silicon " + bounds.virtualSiliconStatus + " (cannot override CPU gate)"],
                ["Physical board", 'Physical board remains "needs real board"'],
              ].map(([label, value]) => (
                <div key={label} data-m343-audit-row={label} className="flex flex-wrap items-baseline justify-between gap-3 py-2.5">
                  <dt className="text-slate-500 dark:text-slate-400">{label}</dt>
                  <dd className="font-mono text-slate-700 dark:text-slate-200">{value}</dd>
                </div>
              ))}
            </dl>
          </div>
        ) : null}
      </div>

      {showFooter ? (
        <p data-m343-honesty-footer className="text-[11px] leading-relaxed text-slate-400 dark:text-slate-500">
          {FABRIC_LEDGER_HONESTY_FOOTER}
        </p>
      ) : null}
    </section>
  );
}

export default FabricValueLedgerPanel;
