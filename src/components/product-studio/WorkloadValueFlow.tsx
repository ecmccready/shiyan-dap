"use client";

/**
 * M299 - Interactive Workload Selector & One-Click Dry-Run Value Flow.
 * PR 12 of 20 in the M288-M307 sequential additive rollout (Pass 2: Premium Calm Compute Product UI/UX).
 *
 * A calm, self-contained "use client" product surface: pick a workload, choose a compute budget,
 * optionally attach Virtual Silicon evidence, and see a three-number dry-run preview anchored to
 * the CPU_LIVE benchmark reference. Prop types are defined locally so this component has zero
 * import coupling to modules still in review (M298 #317) and stays independently mergeable.
 *
 * Honesty: the preview is a benchmark reference scaled to the chosen budget, never a customer
 * result. Customer savings stay UNMEASURED_UNTIL_CUSTOMER_RUN and every estimate requires a
 * customer CPU_LIVE run. Virtual Silicon headroom is SIMULATION_ONLY added evidence
 * (evidenceOnly: true, canOverrideCpuGate: false) and is omitted entirely when not attached.
 */

import { useId, useState } from "react";

export const M299_MILESTONE = "M299" as const;
export const M299_CONTRACT = "aethel.product-studio.workload-value-flow/1" as const;
export const M299_PR_POSITION = "PR 12 of 20" as const;

export const WORKLOAD_VALUE_FLOW_HONESTY_FOOTER =
  'CPU is the sole live customer execution substrate · GPU/TPU NOT_AVAILABLE · Virtual Silicon SIMULATION_ONLY · 4D-SCP STUB_ONLY · Physical chip NOT_ESTABLISHED · Acquisition gate LOCKED (0 of 5) · Physical board remains "needs real board".' as const;

export const CORE_METRIC_LABEL = "Verified useful outcomes / Total compute cost" as const;
export const CUSTOMER_SAVINGS_PILL = "Unmeasured until customer run" as const;
export const CPU_LIVE_VERIFIED_BADGE = "CPU_LIVE Verified" as const;
export const SIMULATION_EVIDENCE_BADGE = "SIMULATION_ONLY · Evidence Only" as const;
export const BENCHMARK_REFERENCE_LABEL =
  "Benchmark reference · Customer savings unmeasured until run" as const;

export const MIN_BUDGET_UNITS = 100 as const;
export const MAX_BUDGET_UNITS = 100000 as const;
export const DEFAULT_BUDGET_UNITS = 10000 as const;
export const BUDGET_PRESETS = Object.freeze([1000, 10000, 50000] as const);

export const WORKLOAD_CLASS_IDS = Object.freeze([
  "matrix-mult",
  "memory-hierarchy",
  "interconnect-network",
  "llm-inference-runtime",
] as const);
export type WorkloadClassId = (typeof WORKLOAD_CLASS_IDS)[number];

export type DominantAxis = "compute" | "memory" | "communication" | "synchronization";

/**
 * Self-contained workload card. Field names intentionally line up with the M298 executive
 * workload card (workloadClassId, baselineCostUnits, verifiedReducibleUnits,
 * unverifiedLatentHeadroomUnits, dominantOpportunityAxis) so a later mount can pass those
 * cards straight through without an adapter.
 */
export interface WorkloadValueCardInput {
  readonly workloadClassId: string;
  readonly title: string;
  readonly description?: string;
  readonly baselineCostUnits: number;
  readonly verifiedReducibleUnits: number;
  readonly unverifiedLatentHeadroomUnits: number;
  readonly dominantOpportunityAxis: string;
}

export type BudgetValidationStatus =
  | "BUDGET_ACCEPTED"
  | "BUDGET_CLAMPED_TO_MIN"
  | "BUDGET_CLAMPED_TO_MAX"
  | "BUDGET_REJECTED_NOT_FINITE"
  | "BUDGET_REJECTED_NOT_POSITIVE";

export interface BudgetValidation {
  readonly requestedBudgetUnits: number | null;
  readonly budgetUnits: number;
  readonly status: BudgetValidationStatus;
  readonly valid: boolean;
  readonly adjusted: boolean;
}

export interface DryRunPreview {
  readonly contract: typeof M299_CONTRACT;
  readonly workloadClassId: string;
  readonly title: string;
  readonly dominantOpportunityAxis: string;
  readonly budget: BudgetValidation;
  readonly scaleFactor: number;
  readonly benchmarkBaselineUnits: number;
  readonly benchmarkBaselineSubstrate: "CPU_LIVE";
  readonly benchmarkVerifiedReductionUnits: number;
  readonly benchmarkVerifiedReductionSubstrate: "CPU_LIVE";
  readonly benchmarkVerifiedReductionLabel: typeof BENCHMARK_REFERENCE_LABEL;
  readonly optionalLatentHeadroomUnits: number | null;
  readonly optionalLatentHeadroomSubstrate: "SIMULATION_ONLY" | null;
  readonly virtualSiliconAttached: boolean;
  readonly virtualSiliconEvidenceOnly: true;
  readonly virtualSiliconCanOverrideCpuGate: false;
  readonly customerSavingsStatus: "UNMEASURED_UNTIL_CUSTOMER_RUN";
  readonly requiresCustomerCpuLiveRun: true;
  readonly claimedAchievedSavings: false;
  readonly coreMetricLabel: typeof CORE_METRIC_LABEL;
}

export interface WorkloadValueSelection {
  readonly workloadClassId: string;
  readonly budgetUnits: number;
  readonly includeVirtualSilicon: boolean;
  readonly preview: DryRunPreview;
}

export interface WorkloadValueFlowProps {
  readonly workloads: readonly WorkloadValueCardInput[];
  readonly initialWorkloadId?: string;
  readonly initialBudgetUnits?: number;
  readonly initialIncludeVirtualSilicon?: boolean;
  readonly onRunEstimate?: (selection: WorkloadValueSelection) => void;
  readonly loading?: boolean;
  readonly errorMessage?: string | null;
  readonly showHonestyFooter?: boolean;
}

/**
 * Canonical CPU_LIVE benchmark anchors from the landed M289 cost projection and M290 latent
 * opportunity field (aggregate verified delta 376,663). Provided as a convenience default for
 * callers; the component itself renders only the cards it is given.
 */
export const CANONICAL_WORKLOAD_VALUE_CARDS: readonly WorkloadValueCardInput[] = Object.freeze([
  Object.freeze({
    workloadClassId: "matrix-mult",
    title: "Matrix Compute",
    description: "Dense matrix multiplication, where arithmetic and memory traffic dominate.",
    baselineCostUnits: 151644.64,
    verifiedReducibleUnits: 109199,
    unverifiedLatentHeadroomUnits: 21222.82,
    dominantOpportunityAxis: "memory",
  }),
  Object.freeze({
    workloadClassId: "memory-hierarchy",
    title: "Memory Systems",
    description: "Cache and memory-hierarchy bound work with repeated data movement.",
    baselineCostUnits: 106740.64,
    verifiedReducibleUnits: 76440,
    unverifiedLatentHeadroomUnits: 15150.32,
    dominantOpportunityAxis: "memory",
  }),
  Object.freeze({
    workloadClassId: "interconnect-network",
    title: "Interconnect Fabric",
    description: "Communication-heavy exchange between cooperating compute units.",
    baselineCostUnits: 168110.315,
    verifiedReducibleUnits: 91588,
    unverifiedLatentHeadroomUnits: 38261.1575,
    dominantOpportunityAxis: "communication",
  }),
  Object.freeze({
    workloadClassId: "llm-inference-runtime",
    title: "LLM Inference Runtime",
    description: "Token generation runtime where memory bandwidth shapes throughput.",
    baselineCostUnits: 155779.34,
    verifiedReducibleUnits: 99436,
    unverifiedLatentHeadroomUnits: 28171.67,
    dominantOpportunityAxis: "memory",
  }),
]);

const AXIS_LABELS: Readonly<Record<string, string>> = Object.freeze({
  compute: "Compute axis",
  memory: "Memory axis",
  communication: "Communication axis",
  synchronization: "Synchronization axis",
});

function roundUnits(value: number): number {
  return Math.round(value * 1e6) / 1e6;
}

function roundFactor(value: number): number {
  return Math.round(value * 1e12) / 1e12;
}

export function validateBudgetUnits(requested: number): BudgetValidation {
  if (typeof requested !== "number" || !Number.isFinite(requested)) {
    return {
      requestedBudgetUnits: typeof requested === "number" && !Number.isNaN(requested) ? requested : null,
      budgetUnits: DEFAULT_BUDGET_UNITS,
      status: "BUDGET_REJECTED_NOT_FINITE",
      valid: false,
      adjusted: true,
    };
  }
  if (requested <= 0) {
    return {
      requestedBudgetUnits: requested,
      budgetUnits: DEFAULT_BUDGET_UNITS,
      status: "BUDGET_REJECTED_NOT_POSITIVE",
      valid: false,
      adjusted: true,
    };
  }
  if (requested < MIN_BUDGET_UNITS) {
    return {
      requestedBudgetUnits: requested,
      budgetUnits: MIN_BUDGET_UNITS,
      status: "BUDGET_CLAMPED_TO_MIN",
      valid: true,
      adjusted: true,
    };
  }
  if (requested > MAX_BUDGET_UNITS) {
    return {
      requestedBudgetUnits: requested,
      budgetUnits: MAX_BUDGET_UNITS,
      status: "BUDGET_CLAMPED_TO_MAX",
      valid: true,
      adjusted: true,
    };
  }
  return {
    requestedBudgetUnits: requested,
    budgetUnits: requested,
    status: "BUDGET_ACCEPTED",
    valid: true,
    adjusted: false,
  };
}

export function isUsableWorkloadCard(card: WorkloadValueCardInput | null | undefined): card is WorkloadValueCardInput {
  if (!card) return false;
  if (typeof card.workloadClassId !== "string" || card.workloadClassId.length === 0) return false;
  const baseline = card.baselineCostUnits;
  const verified = card.verifiedReducibleUnits;
  const latent = card.unverifiedLatentHeadroomUnits;
  if (!Number.isFinite(baseline) || baseline <= 0) return false;
  if (!Number.isFinite(verified) || verified < 0 || verified > baseline) return false;
  if (!Number.isFinite(latent) || latent < 0) return false;
  return true;
}

/**
 * Pure, deterministic dry-run preview. Scales the card's CPU_LIVE benchmark anchor so the
 * benchmark baseline equals the validated budget, and scales the verified reduction and the
 * optional SIMULATION_ONLY latent headroom by the same factor.
 */
export function computeDryRunPreview(
  card: WorkloadValueCardInput,
  budgetUnits: number,
  includeVirtualSilicon: boolean,
): DryRunPreview {
  if (!isUsableWorkloadCard(card)) {
    throw new RangeError("WORKLOAD_CARD_UNVERIFIED");
  }
  const budget = validateBudgetUnits(budgetUnits);
  const scaleFactor = budget.budgetUnits / card.baselineCostUnits;
  const attached = includeVirtualSilicon === true;
  return Object.freeze({
    contract: M299_CONTRACT,
    workloadClassId: card.workloadClassId,
    title: card.title,
    dominantOpportunityAxis: card.dominantOpportunityAxis,
    budget: Object.freeze(budget),
    scaleFactor: roundFactor(scaleFactor),
    benchmarkBaselineUnits: roundUnits(card.baselineCostUnits * scaleFactor),
    benchmarkBaselineSubstrate: "CPU_LIVE" as const,
    benchmarkVerifiedReductionUnits: roundUnits(card.verifiedReducibleUnits * scaleFactor),
    benchmarkVerifiedReductionSubstrate: "CPU_LIVE" as const,
    benchmarkVerifiedReductionLabel: BENCHMARK_REFERENCE_LABEL,
    optionalLatentHeadroomUnits: attached ? roundUnits(card.unverifiedLatentHeadroomUnits * scaleFactor) : null,
    optionalLatentHeadroomSubstrate: attached ? ("SIMULATION_ONLY" as const) : null,
    virtualSiliconAttached: attached,
    virtualSiliconEvidenceOnly: true as const,
    virtualSiliconCanOverrideCpuGate: false as const,
    customerSavingsStatus: "UNMEASURED_UNTIL_CUSTOMER_RUN" as const,
    requiresCustomerCpuLiveRun: true as const,
    claimedAchievedSavings: false as const,
    coreMetricLabel: CORE_METRIC_LABEL,
  });
}

function fmt(value: number): string {
  return value.toLocaleString("en-US", { maximumFractionDigits: 2 });
}

function axisLabel(axis: string): string {
  return AXIS_LABELS[axis] ?? "Primary axis";
}

const CARD_BASE =
  "rounded-2xl border p-6 text-left transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-slate-400";

function HonestyFooter({ show }: { readonly show: boolean }) {
  if (!show) return null;
  return (
    <p data-m299-honesty-footer className="text-[11px] leading-relaxed text-slate-400 dark:text-slate-500">
      {WORKLOAD_VALUE_FLOW_HONESTY_FOOTER}
    </p>
  );
}

function FailClosedBanner({
  tone,
  message,
  showFooter,
}: {
  readonly tone: "loading" | "error";
  readonly message: string;
  readonly showFooter: boolean;
}) {
  return (
    <section
      data-m299-workload-value-flow
      data-m299-state={tone}
      aria-label="Workload value flow"
      className="space-y-6 rounded-3xl border border-slate-200 bg-white p-6 sm:p-8 dark:border-slate-800 dark:bg-slate-950"
    >
      <div
        role={tone === "error" ? "alert" : "status"}
        data-m299-banner={tone}
        className="rounded-2xl border border-slate-200 bg-slate-50 px-6 py-5 text-sm leading-relaxed text-slate-600 dark:border-slate-800 dark:bg-slate-900/40 dark:text-slate-300"
      >
        {message}
      </div>
      <HonestyFooter show={showFooter} />
    </section>
  );
}

export function WorkloadValueFlow(props: WorkloadValueFlowProps) {
  const {
    workloads,
    initialWorkloadId,
    initialBudgetUnits,
    initialIncludeVirtualSilicon,
    onRunEstimate,
    loading,
    errorMessage,
    showHonestyFooter,
  } = props;
  const groupId = useId();
  const usable = (workloads ?? []).filter((card) => isUsableWorkloadCard(card));
  const initialCard =
    usable.find((card) => card.workloadClassId === initialWorkloadId) ?? usable[0] ?? null;
  const [selectedId, setSelectedId] = useState<string>(initialCard ? initialCard.workloadClassId : "");
  const [budgetUnits, setBudgetUnits] = useState<number>(
    validateBudgetUnits(initialBudgetUnits ?? DEFAULT_BUDGET_UNITS).budgetUnits,
  );
  const [includeVirtualSilicon, setIncludeVirtualSilicon] = useState<boolean>(
    initialIncludeVirtualSilicon ?? true,
  );
  const [ranSelection, setRanSelection] = useState<WorkloadValueSelection | null>(null);

  const showFooter = showHonestyFooter !== false;

  if (loading === true) {
    return (
      <FailClosedBanner
        tone="loading"
        message="Preparing your workload options. No estimate is shown until the benchmark reference is verified."
        showFooter={showFooter}
      />
    );
  }
  if (typeof errorMessage === "string" && errorMessage.length > 0) {
    return (
      <FailClosedBanner
        tone="error"
        message={"Estimate unavailable. " + errorMessage + " No figures are shown until they can be verified."}
        showFooter={showFooter}
      />
    );
  }
  if (usable.length === 0) {
    return (
      <FailClosedBanner
        tone="error"
        message="No verified workload benchmarks are available yet. No figures are shown until they can be verified."
        showFooter={showFooter}
      />
    );
  }

  const selected = usable.find((card) => card.workloadClassId === selectedId) ?? usable[0];
  const preview = computeDryRunPreview(selected, budgetUnits, includeVirtualSilicon);
  const budgetCheck = validateBudgetUnits(budgetUnits);

  const runEstimate = () => {
    const selection: WorkloadValueSelection = {
      workloadClassId: selected.workloadClassId,
      budgetUnits: preview.budget.budgetUnits,
      includeVirtualSilicon,
      preview,
    };
    setRanSelection(selection);
    if (onRunEstimate) onRunEstimate(selection);
  };

  return (
    <section
      data-m299-workload-value-flow
      data-m299-state="ready"
      aria-labelledby={groupId + "-title"}
      className="space-y-8 rounded-3xl border border-slate-200 bg-white p-6 sm:p-8 dark:border-slate-800 dark:bg-slate-950"
    >
      <header className="flex flex-wrap items-start justify-between gap-4">
        <div className="max-w-xl">
          <p className="text-[11px] uppercase tracking-[0.2em] text-slate-400 dark:text-slate-500">Compute / Silicon</p>
          <h2
            id={groupId + "-title"}
            className="mt-2 text-2xl font-light tracking-tight text-slate-900 dark:text-white"
          >
            See what a workload could return
          </h2>
          <p className="mt-2 text-sm leading-relaxed text-slate-500 dark:text-slate-400">
            Choose a workload and a compute budget. The preview scales a verified CPU benchmark to your
            budget, measured as {CORE_METRIC_LABEL}.
          </p>
        </div>
        <div className="flex flex-wrap gap-2 text-[11px]">
          <span className="rounded-full border border-emerald-200 px-3 py-1 text-emerald-700 dark:border-emerald-900/60 dark:text-emerald-300">
            {CPU_LIVE_VERIFIED_BADGE}
          </span>
          <span className="rounded-full border border-slate-200 px-3 py-1 text-slate-500 dark:border-slate-800 dark:text-slate-400">
            {SIMULATION_EVIDENCE_BADGE}
          </span>
        </div>
      </header>

      {/* Step 1 - Select workload */}
      <div className="space-y-4">
        <div className="flex items-baseline gap-3">
          <span className="text-xs text-slate-400">Step 1</span>
          <h3 id={groupId + "-workload"} className="text-sm font-medium text-slate-800 dark:text-slate-200">
            Select a workload
          </h3>
        </div>
        <div
          role="radiogroup"
          aria-labelledby={groupId + "-workload"}
          data-m299-workload-selector
          className="grid gap-4 sm:grid-cols-2"
        >
          {usable.map((card) => {
            const active = card.workloadClassId === selected.workloadClassId;
            return (
              <button
                key={card.workloadClassId}
                type="button"
                aria-pressed={active}
                data-m299-workload-card={card.workloadClassId}
                onClick={() => setSelectedId(card.workloadClassId)}
                className={
                  CARD_BASE +
                  " " +
                  (active
                    ? "border-slate-900 bg-slate-50 dark:border-slate-200 dark:bg-slate-900/60"
                    : "border-slate-200 bg-white hover:border-slate-300 dark:border-slate-800 dark:bg-slate-950 dark:hover:border-slate-700")
                }
              >
                <span className="flex items-start justify-between gap-3">
                  <span className="text-base font-medium text-slate-900 dark:text-white">{card.title}</span>
                  <span className="shrink-0 rounded-full border border-slate-200 px-2.5 py-0.5 text-[11px] text-slate-500 dark:border-slate-800 dark:text-slate-400">
                    {axisLabel(card.dominantOpportunityAxis)}
                  </span>
                </span>
                {card.description ? (
                  <span className="mt-2 block text-sm leading-relaxed text-slate-500 dark:text-slate-400">
                    {card.description}
                  </span>
                ) : null}
              </button>
            );
          })}
        </div>
      </div>

      {/* Step 2 - Configure run */}
      <div className="space-y-4">
        <div className="flex items-baseline gap-3">
          <span className="text-xs text-slate-400">Step 2</span>
          <h3 id={groupId + "-budget"} className="text-sm font-medium text-slate-800 dark:text-slate-200">
            Configure the run
          </h3>
        </div>
        <div className="flex flex-col gap-5 rounded-2xl border border-slate-200 p-6 dark:border-slate-800">
          <div
            role="group"
            aria-labelledby={groupId + "-budget"}
            data-m299-budget-selector
            className="flex flex-wrap items-center gap-2"
          >
            <span className="mr-2 text-sm text-slate-500 dark:text-slate-400">Compute budget</span>
            {BUDGET_PRESETS.map((preset) => {
              const active = budgetCheck.budgetUnits === preset;
              return (
                <button
                  key={preset}
                  type="button"
                  aria-pressed={active}
                  data-m299-budget-preset={preset}
                  onClick={() => setBudgetUnits(preset)}
                  className={
                    "rounded-full px-4 py-1.5 text-sm transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-slate-400 " +
                    (active
                      ? "bg-slate-900 text-white dark:bg-white dark:text-slate-950"
                      : "border border-slate-200 text-slate-600 hover:border-slate-300 dark:border-slate-800 dark:text-slate-300")
                  }
                >
                  {preset.toLocaleString("en-US")} units
                </button>
              );
            })}
          </div>
          <button
            type="button"
            aria-pressed={includeVirtualSilicon}
            data-m299-virtual-silicon-toggle
            data-evidence-only="true"
            data-can-override-cpu-gate="false"
            onClick={() => setIncludeVirtualSilicon((v) => !v)}
            className="flex w-full items-center justify-between gap-4 rounded-xl border border-slate-200 px-4 py-3 text-left text-sm text-slate-600 transition-colors hover:border-slate-300 focus:outline-none focus-visible:ring-2 focus-visible:ring-slate-400 dark:border-slate-800 dark:text-slate-300"
          >
            <span>
              Attach Virtual Silicon evidence
              <span className="ml-2 text-xs text-slate-400">({SIMULATION_EVIDENCE_BADGE})</span>
            </span>
            <span
              aria-hidden="true"
              className={
                "inline-flex h-5 w-9 shrink-0 items-center rounded-full px-0.5 transition-colors " +
                (includeVirtualSilicon ? "justify-end bg-slate-900 dark:bg-white" : "justify-start bg-slate-200 dark:bg-slate-700")
              }
            >
              <span className="h-4 w-4 rounded-full bg-white dark:bg-slate-950" />
            </span>
          </button>
          <div>
            <button
              type="button"
              data-m299-run-estimate
              onClick={runEstimate}
              className="rounded-full bg-slate-900 px-6 py-2.5 text-sm font-medium text-white transition-colors hover:bg-slate-700 focus:outline-none focus-visible:ring-2 focus-visible:ring-slate-400 dark:bg-white dark:text-slate-950 dark:hover:bg-slate-200"
            >
              Run dry-run estimate
            </button>
          </div>
        </div>
      </div>

      {/* Step 3 - Calm value preview */}
      <div className="space-y-4" aria-live="polite">
        <div className="flex items-baseline gap-3">
          <span className="text-xs text-slate-400">Step 3</span>
          <h3 className="text-sm font-medium text-slate-800 dark:text-slate-200">Your dry-run preview</h3>
        </div>
        <div
          data-m299-value-preview
          data-m299-preview-workload={preview.workloadClassId}
          data-m299-estimate-ran={ranSelection ? "true" : "false"}
          className="space-y-6 rounded-2xl border border-slate-200 bg-slate-50/60 p-6 sm:p-8 dark:border-slate-800 dark:bg-slate-900/30"
        >
          <div className="flex flex-wrap items-center justify-between gap-3">
            <p className="text-sm text-slate-600 dark:text-slate-300">
              {preview.title} · {fmt(preview.budget.budgetUnits)} compute units
            </p>
            <span
              data-m299-savings-pill
              className="rounded-full border border-amber-200 px-3 py-1 text-[11px] text-amber-700 dark:border-amber-900/60 dark:text-amber-300"
            >
              {CUSTOMER_SAVINGS_PILL}
            </span>
          </div>
          <dl data-m299-executive-strip className="grid gap-6 sm:grid-cols-3">
            <div data-m299-metric="benchmark-baseline">
              <dt className="text-xs text-slate-500 dark:text-slate-400">Benchmark baseline</dt>
              <dd className="mt-2 text-3xl font-light tracking-tight text-slate-900 dark:text-white">
                {fmt(preview.benchmarkBaselineUnits)}
              </dd>
              <dd className="mt-1 text-[11px] text-emerald-700 dark:text-emerald-300">CPU_LIVE benchmark reference</dd>
            </div>
            <div data-m299-metric="benchmark-verified-reduction">
              <dt className="text-xs text-slate-500 dark:text-slate-400">Verified reduction</dt>
              <dd className="mt-2 text-3xl font-light tracking-tight text-slate-900 dark:text-white">
                {fmt(preview.benchmarkVerifiedReductionUnits)}
              </dd>
              <dd className="mt-1 text-[11px] text-emerald-700 dark:text-emerald-300">{CPU_LIVE_VERIFIED_BADGE}</dd>
              <dd className="mt-1 text-[11px] leading-relaxed text-slate-400">{BENCHMARK_REFERENCE_LABEL}</dd>
            </div>
            <div data-m299-metric="optional-latent-headroom">
              <dt className="text-xs text-slate-500 dark:text-slate-400">Optional latent headroom</dt>
              {preview.optionalLatentHeadroomUnits === null ? (
                <dd className="mt-2 text-sm leading-relaxed text-slate-400">Not attached</dd>
              ) : (
                <>
                  <dd className="mt-2 text-3xl font-light tracking-tight text-slate-500 dark:text-slate-300">
                    {fmt(preview.optionalLatentHeadroomUnits)}
                  </dd>
                  <dd className="mt-1 text-[11px] text-slate-400">{SIMULATION_EVIDENCE_BADGE}</dd>
                </>
              )}
            </div>
          </dl>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            Framed as {CORE_METRIC_LABEL}. Your own result stays unmeasured until a customer CPU_LIVE run.
          </p>
          <details data-m299-bounds-note className="group rounded-xl border border-slate-200 px-4 py-3 dark:border-slate-800">
            <summary className="cursor-pointer text-xs font-medium text-slate-600 dark:text-slate-300">
              How this estimate is bounded
            </summary>
            <ul className="mt-3 space-y-2 text-xs leading-relaxed text-slate-500 dark:text-slate-400">
              <li>
                The baseline and verified reduction come from a deterministic CPU_LIVE benchmark and are scaled
                proportionally to your chosen budget ({fmt(MIN_BUDGET_UNITS)} to {fmt(MAX_BUDGET_UNITS)} units).
              </li>
              <li>
                Optional latent headroom is SIMULATION_ONLY evidence. It never overrides the CPU gate and is not
                counted as verified.
              </li>
              <li>
                Nothing here is a measured customer outcome. A customer CPU_LIVE run is required before any
                savings can be stated.
              </li>
            </ul>
          </details>
        </div>
      </div>

      <HonestyFooter show={showFooter} />
    </section>
  );
}

export default WorkloadValueFlow;
