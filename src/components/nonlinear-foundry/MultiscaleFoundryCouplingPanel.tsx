"use client";

/**
 * M403 - Multiscale Foundry Coupling Panel.
 * PR 16 of 20 in the M388-M407 Multiscale Nonlinear Foundry Dynamics & Virtual Material Engine
 * sequential additive rollout (Pass 4: Calm /workbench Studio UI & Full-Stack Convergence Gate).
 *
 * A calm, premium "use client" panel that presents the coupled CELL -> CLUSTER -> GLOBAL foundry
 * simulations, each carrying the nonlinear state X = [C, M, B, L, P] under
 * dX/dt = F(X, U) + K(X), the Black Matter virtual material model, and the Black Energy endogenous
 * surface-measurement resource model (noExternalCeilingAssumed: true, physicalSiliconRequired: false).
 *
 * Browser safety: imports only React. The reference view model embedded below is an illustrative
 * reference state for the foundry dynamics model. It is not a CPU_LIVE measurement, not a customer
 * run, and not a hardware measurement. Callers may pass a different plain view model; it is validated
 * fail-closed before anything renders.
 *
 * Fail-closed: validateMultiscaleFoundryCouplingViewModel rejects missing, malformed, non-finite,
 * out-of-range, non-CPU_LIVE, override, fabricated-substrate, external-ceiling, physical-silicon,
 * or dishonest-boundary data. On failure, and in the loading or error state, the panel renders only
 * a calm unavailable card with no figures, plus the honesty footer.
 */

import { useId, useState } from "react";

export const M403_MILESTONE = "M403" as const;
export const M403_CONTRACT = "aethel.nonlinear-foundry.m403-multiscale-foundry-coupling-panel/1" as const;
export const M403_PR_POSITION = "PR 16 of 20 (M388-M407 Multiscale Nonlinear Foundry Dynamics & Virtual Material Engine)" as const;
export const M403_SECTION = "multiscaleFoundryCoupling" as const;

export const FOUNDRY_COUPLING_HONESTY_FOOTER =
  "CPU_LIVE sole live substrate · Virtual Silicon SIMULATION_ONLY · canOverrideCpuGate: false · Acquisition gate LOCKED (0 of 5) · Customer savings UNMEASURED_UNTIL_CUSTOMER_RUN · Physical board: needs real board" as const;

export const FOUNDRY_COUPLING_EYEBROW = "Multiscale Virtual Chip · Nonlinear Foundry Dynamics" as const;
export const FOUNDRY_COUPLING_HEADLINE = "See how contention travels from one cell to the whole fabric." as const;
export const FOUNDRY_COUPLING_SUBLINE =
  "Three coupled simulation scales, one nonlinear state per scale, and a virtual material model measured from the surface, with no external ceiling assumed." as const;
export const FOUNDRY_STATE_EQUATION = "dX/dt = F(X, U) + K(X),  X = [C, M, B, L, P]" as const;
export const FOUNDRY_COUPLING_CHAIN = "CELL -> CLUSTER -> GLOBAL" as const;
export const REFERENCE_STATE_LABEL = "Illustrative reference state · not a CPU_LIVE measurement" as const;
export const SIMULATION_BADGE = "Foundry simulation · SIMULATION_ONLY" as const;
export const VIRTUAL_MATERIAL_BADGE = "Black Matter · virtual material" as const;
export const MATERIAL_DRAWER_LABEL = "Inspect virtual material and resource boundaries" as const;
export const UNAVAILABLE_TITLE = "Foundry coupling view unavailable" as const;
export const UNAVAILABLE_BODY =
  "The multiscale foundry coupling record could not be confirmed, so no scale, state, or virtual material figures are shown. Refresh the studio view, or return once a confirmed record is available." as const;
export const LOADING_TITLE = "Loading foundry coupling view" as const;
export const LOADING_BODY =
  "The multiscale foundry coupling record is being retrieved. Figures appear only after it is confirmed." as const;

export const COUPLING_TOLERANCE = 1e-9 as const;

export const FOUNDRY_TIER_IDS = ["CELL", "CLUSTER", "GLOBAL"] as const;
export type FoundryTierId = (typeof FOUNDRY_TIER_IDS)[number];

export const FOUNDRY_TIER_LABELS: Readonly<Record<FoundryTierId, string>> = Object.freeze({
  CELL: "Cell",
  CLUSTER: "Cluster",
  GLOBAL: "Global",
});

export const STATE_COMPONENT_IDS = ["C", "M", "B", "L", "P"] as const;
export type StateComponentId = (typeof STATE_COMPONENT_IDS)[number];

export const STATE_COMPONENT_LABELS: Readonly<Record<StateComponentId, string>> = Object.freeze({
  C: "Compute occupancy",
  M: "Memory pressure",
  B: "Bandwidth pressure",
  L: "Latency pressure",
  P: "Power and energy proxy",
});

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
]);

export interface StateComponentView {
  readonly componentId: StateComponentId;
  readonly label: string;
  readonly value: number;
}

export interface FoundryTierView {
  readonly tierId: FoundryTierId;
  readonly label: string;
  readonly role: string;
  readonly mode: "SIMULATION_ONLY";
  readonly evidenceOnly: true;
  readonly state: readonly StateComponentView[];
  readonly couplingInFromLowerTier: number;
  readonly nonlinearCouplingNorm: number;
}

export interface BlackMatterView {
  readonly name: "Black Matter";
  readonly kind: "VIRTUAL_MATERIAL";
  readonly virtualMaterialModel: true;
  readonly physicalSiliconRequired: false;
  readonly physicalMaterialClaimed: false;
  readonly densityByTier: readonly { readonly tierId: FoundryTierId; readonly density: number }[];
  readonly description: string;
}

export interface BlackEnergyView {
  readonly name: "Black Energy";
  readonly kind: "ENDOGENOUS_SURFACE_MEASUREMENT_RESOURCE";
  readonly measurementSource: "SURFACE_MEASUREMENT";
  readonly noExternalCeilingAssumed: true;
  readonly externalCeiling: null;
  readonly endogenousBudgetByTier: readonly { readonly tierId: FoundryTierId; readonly budget: number }[];
  readonly description: string;
}

export interface FoundryCouplingBoundariesView {
  readonly liveExecutionSubstrate: "CPU_LIVE";
  readonly gpuTpuStatus: "NOT_AVAILABLE";
  readonly virtualSiliconStatus: "SIMULATION_ONLY";
  readonly virtualSiliconEvidenceOnly: true;
  readonly canOverrideCpuGate: false;
  readonly acquisitionGateStatus: "LOCKED_0_OF_5";
  readonly customerSavingsStatus: "UNMEASURED_UNTIL_CUSTOMER_RUN";
  readonly claimedAchievedSavings: false;
  readonly physicalChipStatus: "NOT_ESTABLISHED";
  readonly physicalBoardStatus: "needs real board";
}

export interface MultiscaleFoundryCouplingViewModel {
  readonly contract: typeof M403_CONTRACT;
  readonly section: typeof M403_SECTION;
  readonly recordLabel: "ILLUSTRATIVE_REFERENCE_STATE";
  readonly substrate: "CPU_LIVE";
  readonly couplingChain: typeof FOUNDRY_COUPLING_CHAIN;
  readonly tiers: readonly FoundryTierView[];
  readonly blackMatter: BlackMatterView;
  readonly blackEnergy: BlackEnergyView;
  readonly boundaries: FoundryCouplingBoundariesView;
}

export type FoundryCouplingRejectionCode =
  | "REJECTED_MISSING_DATA"
  | "REJECTED_MALFORMED_DATA"
  | "REJECTED_UNKNOWN_CONTRACT"
  | "REJECTED_FABRICATED_SUBSTRATE"
  | "REJECTED_NON_CPU_LIVE_SUBSTRATE"
  | "REJECTED_SIMULATION_OVERRIDE_FORBIDDEN"
  | "REJECTED_BOUNDARY_DISHONEST"
  | "REJECTED_TIER_SET_MISMATCH"
  | "REJECTED_TIER_NOT_SIMULATION_ONLY"
  | "REJECTED_STATE_VECTOR_MISMATCH"
  | "REJECTED_STATE_OUT_OF_RANGE"
  | "REJECTED_NON_FINITE_NUMBER"
  | "REJECTED_NEGATIVE_NUMBER"
  | "REJECTED_COUPLING_CHAIN_MISMATCH"
  | "REJECTED_VIRTUAL_MATERIAL_DISHONEST"
  | "REJECTED_EXTERNAL_CEILING_ASSUMED"
  | "REJECTED_ACHIEVED_SAVINGS_CLAIM";

export type FoundryCouplingValidation =
  | { readonly ok: true; readonly viewModel: MultiscaleFoundryCouplingViewModel }
  | { readonly ok: false; readonly code: FoundryCouplingRejectionCode; readonly detail: string };

function tierState(values: readonly [number, number, number, number, number]): readonly StateComponentView[] {
  return Object.freeze(
    STATE_COMPONENT_IDS.map((componentId, i) =>
      Object.freeze({ componentId, label: STATE_COMPONENT_LABELS[componentId], value: values[i] }),
    ),
  );
}

export const M403_REFERENCE_VIEW_MODEL: MultiscaleFoundryCouplingViewModel = Object.freeze({
  contract: M403_CONTRACT,
  section: M403_SECTION,
  recordLabel: "ILLUSTRATIVE_REFERENCE_STATE",
  substrate: "CPU_LIVE",
  couplingChain: FOUNDRY_COUPLING_CHAIN,
  tiers: Object.freeze([
    Object.freeze({
      tierId: "CELL",
      label: FOUNDRY_TIER_LABELS.CELL,
      role: "One virtual compute cell: kernel work, local memory movement, and its own power and energy proxy.",
      mode: "SIMULATION_ONLY",
      evidenceOnly: true,
      state: tierState([0.68, 0.52, 0.34, 0.27, 0.49]),
      couplingInFromLowerTier: 0,
      nonlinearCouplingNorm: 0.21,
    }),
    Object.freeze({
      tierId: "CLUSTER",
      label: FOUNDRY_TIER_LABELS.CLUSTER,
      role: "A cluster of cells sharing bandwidth and coordination; cell contention enters as a coupling term.",
      mode: "SIMULATION_ONLY",
      evidenceOnly: true,
      state: tierState([0.74, 0.63, 0.51, 0.42, 0.57]),
      couplingInFromLowerTier: 0.36,
      nonlinearCouplingNorm: 0.38,
    }),
    Object.freeze({
      tierId: "GLOBAL",
      label: FOUNDRY_TIER_LABELS.GLOBAL,
      role: "The whole virtual fabric: cluster contention aggregates into fabric-wide bandwidth and latency pressure.",
      mode: "SIMULATION_ONLY",
      evidenceOnly: true,
      state: tierState([0.79, 0.7, 0.66, 0.55, 0.62]),
      couplingInFromLowerTier: 0.47,
      nonlinearCouplingNorm: 0.52,
    }),
  ] as const),
  blackMatter: Object.freeze({
    name: "Black Matter",
    kind: "VIRTUAL_MATERIAL",
    virtualMaterialModel: true,
    physicalSiliconRequired: false,
    physicalMaterialClaimed: false,
    densityByTier: Object.freeze([
      Object.freeze({ tierId: "CELL", density: 0.41 }),
      Object.freeze({ tierId: "CLUSTER", density: 0.55 }),
      Object.freeze({ tierId: "GLOBAL", density: 0.63 }),
    ] as const),
    description:
      "A virtual material that stands for the latent contention capacity of the simulated fabric. It is a modeling construct, not a physical material or chip.",
  }),
  blackEnergy: Object.freeze({
    name: "Black Energy",
    kind: "ENDOGENOUS_SURFACE_MEASUREMENT_RESOURCE",
    measurementSource: "SURFACE_MEASUREMENT",
    noExternalCeilingAssumed: true,
    externalCeiling: null,
    endogenousBudgetByTier: Object.freeze([
      Object.freeze({ tierId: "CELL", budget: 0.58 }),
      Object.freeze({ tierId: "CLUSTER", budget: 0.66 }),
      Object.freeze({ tierId: "GLOBAL", budget: 0.71 }),
    ] as const),
    description:
      "An endogenous resource budget inferred from surface measurement of the virtual material. No external ceiling and no silicon chip requirement is assumed.",
  }),
  boundaries: Object.freeze({
    liveExecutionSubstrate: "CPU_LIVE",
    gpuTpuStatus: "NOT_AVAILABLE",
    virtualSiliconStatus: "SIMULATION_ONLY",
    virtualSiliconEvidenceOnly: true,
    canOverrideCpuGate: false,
    acquisitionGateStatus: "LOCKED_0_OF_5",
    customerSavingsStatus: "UNMEASURED_UNTIL_CUSTOMER_RUN",
    claimedAchievedSavings: false,
    physicalChipStatus: "NOT_ESTABLISHED",
    physicalBoardStatus: "needs real board",
  }),
});

function isRecord(value: unknown): value is Record<string, unknown> {
  return value !== null && typeof value === "object" && !Array.isArray(value);
}

function reject(code: FoundryCouplingRejectionCode, detail: string): FoundryCouplingValidation {
  return { ok: false, code, detail };
}

function containsFabricatedLabel(value: unknown, depth = 0): boolean {
  if (depth > 8) return false;
  if (typeof value === "string") return FABRICATED_SUBSTRATE_LABELS.includes(value);
  if (Array.isArray(value)) return value.some((v) => containsFabricatedLabel(v, depth + 1));
  if (isRecord(value)) return Object.values(value).some((v) => containsFabricatedLabel(v, depth + 1));
  return false;
}

function unitInterval(value: unknown): "ok" | "non_finite" | "negative" | "range" {
  if (typeof value !== "number" || !Number.isFinite(value)) return "non_finite";
  if (value < 0) return "negative";
  if (value > 1) return "range";
  return "ok";
}

function includesString(list: readonly string[], value: unknown): boolean {
  return typeof value === "string" && list.includes(value);
}

export function validateMultiscaleFoundryCouplingViewModel(input: unknown): FoundryCouplingValidation {
  try {
    if (input === undefined || input === null) return reject("REJECTED_MISSING_DATA", "view model missing");
    if (!isRecord(input)) return reject("REJECTED_MALFORMED_DATA", "view model is not an object");
    if (containsFabricatedLabel(input)) return reject("REJECTED_FABRICATED_SUBSTRATE", "fabricated substrate label present");
    if (input.contract !== M403_CONTRACT || input.section !== M403_SECTION) return reject("REJECTED_UNKNOWN_CONTRACT", "contract mismatch");
    if (input.substrate !== "CPU_LIVE") return reject("REJECTED_NON_CPU_LIVE_SUBSTRATE", "substrate is not CPU_LIVE");
    if (input.recordLabel !== "ILLUSTRATIVE_REFERENCE_STATE") return reject("REJECTED_MALFORMED_DATA", "record label invalid");
    if (input.couplingChain !== FOUNDRY_COUPLING_CHAIN) return reject("REJECTED_COUPLING_CHAIN_MISMATCH", "coupling chain must be CELL -> CLUSTER -> GLOBAL");

    const b = input.boundaries;
    if (!isRecord(b)) return reject("REJECTED_BOUNDARY_DISHONEST", "boundaries missing");
    if (b.canOverrideCpuGate !== false) return reject("REJECTED_SIMULATION_OVERRIDE_FORBIDDEN", "canOverrideCpuGate must be false");
    if (b.claimedAchievedSavings !== false) return reject("REJECTED_ACHIEVED_SAVINGS_CLAIM", "achieved savings claimed");
    if (
      b.liveExecutionSubstrate !== "CPU_LIVE" ||
      b.gpuTpuStatus !== "NOT_AVAILABLE" ||
      b.virtualSiliconStatus !== "SIMULATION_ONLY" ||
      b.virtualSiliconEvidenceOnly !== true ||
      b.acquisitionGateStatus !== "LOCKED_0_OF_5" ||
      b.customerSavingsStatus !== "UNMEASURED_UNTIL_CUSTOMER_RUN" ||
      b.physicalChipStatus !== "NOT_ESTABLISHED" ||
      b.physicalBoardStatus !== "needs real board"
    ) {
      return reject("REJECTED_BOUNDARY_DISHONEST", "honesty boundaries missing or altered");
    }

    if (!Array.isArray(input.tiers) || input.tiers.length !== 3) return reject("REJECTED_TIER_SET_MISMATCH", "expected three tiers");
    const tiers: FoundryTierView[] = [];
    for (let i = 0; i < 3; i += 1) {
      const t: unknown = input.tiers[i];
      if (!isRecord(t) || t.tierId !== FOUNDRY_TIER_IDS[i] || t.label !== FOUNDRY_TIER_LABELS[FOUNDRY_TIER_IDS[i]]) {
        return reject("REJECTED_TIER_SET_MISMATCH", "tier order or label mismatch");
      }
      if (t.mode !== "SIMULATION_ONLY" || t.evidenceOnly !== true) return reject("REJECTED_TIER_NOT_SIMULATION_ONLY", "tier must be SIMULATION_ONLY evidence");
      if (typeof t.role !== "string" || t.role.length === 0) return reject("REJECTED_MALFORMED_DATA", "tier role missing");
      if (!Array.isArray(t.state) || t.state.length !== 5) return reject("REJECTED_STATE_VECTOR_MISMATCH", "state must have five components");
      const state: StateComponentView[] = [];
      for (let j = 0; j < 5; j += 1) {
        const c: unknown = t.state[j];
        if (!isRecord(c) || c.componentId !== STATE_COMPONENT_IDS[j] || c.label !== STATE_COMPONENT_LABELS[STATE_COMPONENT_IDS[j]]) {
          return reject("REJECTED_STATE_VECTOR_MISMATCH", "state component mismatch");
        }
        const u = unitInterval(c.value);
        if (u === "non_finite") return reject("REJECTED_NON_FINITE_NUMBER", "state value not finite");
        if (u === "negative") return reject("REJECTED_NEGATIVE_NUMBER", "state value negative");
        if (u === "range") return reject("REJECTED_STATE_OUT_OF_RANGE", "state value above 1");
        state.push({ componentId: STATE_COMPONENT_IDS[j], label: STATE_COMPONENT_LABELS[STATE_COMPONENT_IDS[j]], value: c.value as number });
      }
      for (const key of ["couplingInFromLowerTier", "nonlinearCouplingNorm"] as const) {
        const u = unitInterval(t[key]);
        if (u === "non_finite") return reject("REJECTED_NON_FINITE_NUMBER", key + " not finite");
        if (u === "negative") return reject("REJECTED_NEGATIVE_NUMBER", key + " negative");
        if (u === "range") return reject("REJECTED_STATE_OUT_OF_RANGE", key + " above 1");
      }
      if (i === 0 && Math.abs(t.couplingInFromLowerTier as number) > COUPLING_TOLERANCE) {
        return reject("REJECTED_COUPLING_CHAIN_MISMATCH", "CELL has no lower tier to couple from");
      }
      tiers.push({
        tierId: FOUNDRY_TIER_IDS[i],
        label: FOUNDRY_TIER_LABELS[FOUNDRY_TIER_IDS[i]],
        role: t.role,
        mode: "SIMULATION_ONLY",
        evidenceOnly: true,
        state,
        couplingInFromLowerTier: t.couplingInFromLowerTier as number,
        nonlinearCouplingNorm: t.nonlinearCouplingNorm as number,
      });
    }

    const bm = input.blackMatter;
    if (
      !isRecord(bm) ||
      bm.name !== "Black Matter" ||
      bm.kind !== "VIRTUAL_MATERIAL" ||
      bm.virtualMaterialModel !== true ||
      bm.physicalSiliconRequired !== false ||
      bm.physicalMaterialClaimed !== false ||
      typeof bm.description !== "string"
    ) {
      return reject("REJECTED_VIRTUAL_MATERIAL_DISHONEST", "Black Matter must be a virtual material with no physical silicon requirement");
    }
    const density = readTierSeries(bm.densityByTier, "density");
    if (!density.ok) return density.result;

    const be = input.blackEnergy;
    if (!isRecord(be)) return reject("REJECTED_MALFORMED_DATA", "Black Energy missing");
    if (be.noExternalCeilingAssumed !== true || be.externalCeiling !== null) {
      return reject("REJECTED_EXTERNAL_CEILING_ASSUMED", "Black Energy must assume no external ceiling");
    }
    if (
      be.name !== "Black Energy" ||
      be.kind !== "ENDOGENOUS_SURFACE_MEASUREMENT_RESOURCE" ||
      be.measurementSource !== "SURFACE_MEASUREMENT" ||
      typeof be.description !== "string"
    ) {
      return reject("REJECTED_MALFORMED_DATA", "Black Energy model invalid");
    }
    const budget = readTierSeries(be.endogenousBudgetByTier, "budget");
    if (!budget.ok) return budget.result;

    return {
      ok: true,
      viewModel: {
        contract: M403_CONTRACT,
        section: M403_SECTION,
        recordLabel: "ILLUSTRATIVE_REFERENCE_STATE",
        substrate: "CPU_LIVE",
        couplingChain: FOUNDRY_COUPLING_CHAIN,
        tiers,
        blackMatter: {
          name: "Black Matter",
          kind: "VIRTUAL_MATERIAL",
          virtualMaterialModel: true,
          physicalSiliconRequired: false,
          physicalMaterialClaimed: false,
          densityByTier: density.series,
          description: bm.description,
        },
        blackEnergy: {
          name: "Black Energy",
          kind: "ENDOGENOUS_SURFACE_MEASUREMENT_RESOURCE",
          measurementSource: "SURFACE_MEASUREMENT",
          noExternalCeilingAssumed: true,
          externalCeiling: null,
          endogenousBudgetByTier: budget.series,
          description: be.description,
        },
        boundaries: {
          liveExecutionSubstrate: "CPU_LIVE",
          gpuTpuStatus: "NOT_AVAILABLE",
          virtualSiliconStatus: "SIMULATION_ONLY",
          virtualSiliconEvidenceOnly: true,
          canOverrideCpuGate: false,
          acquisitionGateStatus: "LOCKED_0_OF_5",
          customerSavingsStatus: "UNMEASURED_UNTIL_CUSTOMER_RUN",
          claimedAchievedSavings: false,
          physicalChipStatus: "NOT_ESTABLISHED",
          physicalBoardStatus: "needs real board",
        },
      },
    };
  } catch {
    return reject("REJECTED_MALFORMED_DATA", "view model could not be read");
  }
}

type TierSeries = readonly { readonly tierId: FoundryTierId; readonly density: number; readonly budget: number }[];

function readTierSeries(
  value: unknown,
  key: "density" | "budget",
): { readonly ok: true; readonly series: TierSeries } | { readonly ok: false; readonly result: FoundryCouplingValidation } {
  if (!Array.isArray(value) || value.length !== 3) return { ok: false, result: reject("REJECTED_TIER_SET_MISMATCH", key + " series must cover three tiers") };
  const series: { tierId: FoundryTierId; density: number; budget: number }[] = [];
  for (let i = 0; i < 3; i += 1) {
    const e: unknown = value[i];
    if (!isRecord(e) || e.tierId !== FOUNDRY_TIER_IDS[i]) return { ok: false, result: reject("REJECTED_TIER_SET_MISMATCH", key + " tier mismatch") };
    const u = unitInterval(e[key]);
    if (u === "non_finite") return { ok: false, result: reject("REJECTED_NON_FINITE_NUMBER", key + " not finite") };
    if (u === "negative") return { ok: false, result: reject("REJECTED_NEGATIVE_NUMBER", key + " negative") };
    if (u === "range") return { ok: false, result: reject("REJECTED_STATE_OUT_OF_RANGE", key + " above 1") };
    const n = e[key] as number;
    series.push({ tierId: FOUNDRY_TIER_IDS[i], density: key === "density" ? n : 0, budget: key === "budget" ? n : 0 });
  }
  return { ok: true, series };
}

export interface MultiscaleFoundryCouplingPanelProps {
  readonly viewModel?: unknown;
  readonly loading?: boolean;
  readonly error?: boolean;
  readonly defaultTierId?: string;
  readonly defaultDrawerExpanded?: boolean;
  readonly showHonestyFooter?: boolean;
}

function fmt(value: number): string {
  return value.toFixed(2);
}

function HonestyFooter() {
  return (
    <p data-m403-honesty-footer className="text-[11px] leading-relaxed text-slate-400 dark:text-slate-500">
      {FOUNDRY_COUPLING_HONESTY_FOOTER}
    </p>
  );
}

function UnavailableCard(props: { readonly loading: boolean }) {
  return (
    <section
      data-m403-foundry-panel
      data-m403-state={props.loading ? "loading" : "unavailable"}
      data-evidence-only="true"
      aria-label="Multiscale foundry coupling"
      className="space-y-6 rounded-3xl border border-slate-200 bg-white p-6 sm:p-8 dark:border-slate-800 dark:bg-slate-950"
    >
      <p className="text-[11px] font-medium uppercase tracking-wider text-slate-400 dark:text-slate-500">{FOUNDRY_COUPLING_EYEBROW}</p>
      <div
        data-m403-banner={props.loading ? "loading" : "unavailable"}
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

export function MultiscaleFoundryCouplingPanel(props: MultiscaleFoundryCouplingPanelProps) {
  const { viewModel, loading, error, defaultTierId, defaultDrawerExpanded, showHonestyFooter } = props;
  const titleId = useId();
  const drawerId = useId();
  const [tierId, setTierId] = useState<FoundryTierId>(
    defaultTierId !== undefined && includesString(FOUNDRY_TIER_IDS, defaultTierId) ? (defaultTierId as FoundryTierId) : "CELL",
  );
  const [drawerExpanded, setDrawerExpanded] = useState<boolean>(defaultDrawerExpanded === true);

  if (loading === true) return <UnavailableCard loading={true} />;
  if (error === true) return <UnavailableCard loading={false} />;
  const candidate = viewModel === undefined ? M403_REFERENCE_VIEW_MODEL : viewModel;
  const validation = validateMultiscaleFoundryCouplingViewModel(candidate);
  if (!validation.ok) return <UnavailableCard loading={false} />;

  const vm = validation.viewModel;
  const selected = vm.tiers.find((t) => t.tierId === tierId) ?? vm.tiers[0];
  const showFooter = showHonestyFooter !== false;
  const densityOf = (id: FoundryTierId): number => vm.blackMatter.densityByTier.find((d) => d.tierId === id)?.density ?? 0;
  const budgetOf = (id: FoundryTierId): number => vm.blackEnergy.endogenousBudgetByTier.find((d) => d.tierId === id)?.budget ?? 0;

  return (
    <section
      data-m403-foundry-panel
      data-m403-state="ready"
      data-m403-tier={selected.tierId}
      data-evidence-only="true"
      aria-labelledby={titleId}
      className="space-y-8 rounded-3xl border border-slate-200 bg-white p-6 sm:p-10 dark:border-slate-800 dark:bg-slate-950"
    >
      <header className="flex flex-wrap items-start justify-between gap-4">
        <div className="max-w-2xl space-y-2">
          <p className="text-[11px] font-medium uppercase tracking-wider text-slate-400 dark:text-slate-500">{FOUNDRY_COUPLING_EYEBROW}</p>
          <h2 id={titleId} className="text-2xl font-medium tracking-tight text-slate-900 dark:text-slate-50">
            {FOUNDRY_COUPLING_HEADLINE}
          </h2>
          <p className="text-sm leading-relaxed text-slate-500 dark:text-slate-400">{FOUNDRY_COUPLING_SUBLINE}</p>
        </div>
        <div className="flex flex-col items-start gap-2 sm:items-end">
          <span data-m403-sim-badge className="inline-flex items-center rounded-full border border-slate-300 bg-white px-3 py-1 text-[11px] font-medium tracking-wide text-slate-700 dark:border-slate-600 dark:bg-slate-950 dark:text-slate-200">
            {SIMULATION_BADGE}
          </span>
          <span data-m403-material-badge className="inline-flex items-center rounded-full border border-slate-200 bg-slate-50 px-3 py-1 text-[11px] font-medium text-slate-600 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300">
            {VIRTUAL_MATERIAL_BADGE}
          </span>
          <span data-m403-reference-label className="text-[11px] tracking-wide text-slate-400 dark:text-slate-500">
            {REFERENCE_STATE_LABEL}
          </span>
        </div>
      </header>

      <div data-m403-tiers role="tablist" aria-label="Foundry simulation scale" className="grid gap-2 sm:grid-cols-3">
        {vm.tiers.map((t, i) => (
          <button
            key={t.tierId}
            type="button"
            role="tab"
            data-m403-tier-button={t.tierId}
            aria-selected={t.tierId === selected.tierId ? "true" : "false"}
            onClick={() => setTierId(t.tierId)}
            className={
              "rounded-2xl border px-4 py-3 text-left transition-colors " +
              (t.tierId === selected.tierId
                ? "border-slate-900 bg-slate-900 text-white dark:border-slate-100 dark:bg-slate-100"
                : "border-slate-200 bg-white hover:border-slate-300 dark:border-slate-800 dark:bg-slate-950 dark:hover:border-slate-700")
            }
          >
            <span className={"block text-[11px] " + (t.tierId === selected.tierId ? "text-slate-300 dark:text-slate-600" : "text-slate-400 dark:text-slate-500")}>
              {i === 0 ? "Scale 1" : i === 1 ? "Scale 2 · coupled from Cell" : "Scale 3 · coupled from Cluster"}
            </span>
            <span className={"block text-sm font-medium " + (t.tierId === selected.tierId ? "" : "text-slate-800 dark:text-slate-100")}>{t.label}</span>
            <span className={"mt-1 block text-[11px] " + (t.tierId === selected.tierId ? "text-slate-300 dark:text-slate-600" : "text-slate-500 dark:text-slate-400")}>
              SIMULATION_ONLY
            </span>
          </button>
        ))}
      </div>

      <div className="grid gap-6 lg:grid-cols-2">
        <div data-m403-state-vector={selected.tierId} className="space-y-4 rounded-2xl border border-slate-200 p-5 sm:p-6 dark:border-slate-800">
          <div className="flex flex-wrap items-baseline justify-between gap-2">
            <p className="text-sm font-medium text-slate-800 dark:text-slate-100">{selected.label} state</p>
            <p data-m403-equation className="font-mono text-xs text-slate-500 dark:text-slate-400">{FOUNDRY_STATE_EQUATION}</p>
          </div>
          <p className="text-sm leading-relaxed text-slate-500 dark:text-slate-400">{selected.role}</p>
          <ul className="space-y-3">
            {selected.state.map((c) => (
              <li key={c.componentId} data-m403-state-component={c.componentId} className="space-y-1">
                <div className="flex items-baseline justify-between gap-3 text-xs">
                  <span className="text-slate-600 dark:text-slate-300">
                    <span className="font-mono font-medium text-slate-800 dark:text-slate-100">{c.componentId}</span> · {c.label}
                  </span>
                  <span className="font-mono text-slate-700 dark:text-slate-200">{fmt(c.value)}</span>
                </div>
                <div className="h-1.5 w-full overflow-hidden rounded-full bg-slate-100 dark:bg-slate-800" aria-hidden="true">
                  <div className="h-full rounded-full bg-slate-700 dark:bg-slate-300" style={{ width: (c.value * 100).toFixed(1) + "%" }} />
                </div>
              </li>
            ))}
          </ul>
          <dl className="grid grid-cols-2 gap-3 text-xs">
            <div className="rounded-xl bg-slate-50 p-3 dark:bg-slate-900/40">
              <dt className="text-slate-500 dark:text-slate-400">Coupling in from lower scale</dt>
              <dd data-m403-coupling-in className="mt-1 font-mono text-base text-slate-800 dark:text-slate-100">{fmt(selected.couplingInFromLowerTier)}</dd>
            </div>
            <div className="rounded-xl bg-slate-50 p-3 dark:bg-slate-900/40">
              <dt className="text-slate-500 dark:text-slate-400">Nonlinear coupling ‖K(X)‖</dt>
              <dd data-m403-coupling-norm className="mt-1 font-mono text-base text-slate-800 dark:text-slate-100">{fmt(selected.nonlinearCouplingNorm)}</dd>
            </div>
          </dl>
        </div>

        <div data-m403-virtual-material className="space-y-4 rounded-2xl border border-slate-200 p-5 sm:p-6 dark:border-slate-800">
          <div className="flex flex-wrap items-baseline justify-between gap-2">
            <p className="text-sm font-medium text-slate-800 dark:text-slate-100">Virtual material and endogenous resource</p>
            <p data-m403-chain className="font-mono text-xs text-slate-500 dark:text-slate-400">{vm.couplingChain}</p>
          </div>
          <p className="text-sm leading-relaxed text-slate-500 dark:text-slate-400">{vm.blackMatter.description}</p>
          <p className="text-sm leading-relaxed text-slate-500 dark:text-slate-400">{vm.blackEnergy.description}</p>
          <table className="w-full text-xs">
            <thead>
              <tr className="text-left text-slate-500 dark:text-slate-400">
                <th className="py-1 font-medium">Scale</th>
                <th className="py-1 font-medium">Black Matter density</th>
                <th className="py-1 font-medium">Black Energy budget</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800/80">
              {FOUNDRY_TIER_IDS.map((id) => (
                <tr key={id} data-m403-material-row={id}>
                  <td className="py-2 text-slate-700 dark:text-slate-200">{FOUNDRY_TIER_LABELS[id]}</td>
                  <td className="py-2 font-mono text-slate-700 dark:text-slate-200">{fmt(densityOf(id))}</td>
                  <td className="py-2 font-mono text-slate-700 dark:text-slate-200">{fmt(budgetOf(id))}</td>
                </tr>
              ))}
            </tbody>
          </table>
          <dl className="grid grid-cols-2 gap-3 text-xs">
            <div className="rounded-xl bg-slate-50 p-3 dark:bg-slate-900/40">
              <dt className="text-slate-500 dark:text-slate-400">External ceiling</dt>
              <dd data-m403-no-ceiling className="mt-1 text-sm text-slate-800 dark:text-slate-100">None assumed</dd>
            </div>
            <div className="rounded-xl bg-slate-50 p-3 dark:bg-slate-900/40">
              <dt className="text-slate-500 dark:text-slate-400">Physical silicon</dt>
              <dd data-m403-no-silicon className="mt-1 text-sm text-slate-800 dark:text-slate-100">Not required</dd>
            </div>
          </dl>
        </div>
      </div>

      <div className="rounded-2xl border border-slate-200 dark:border-slate-800">
        <button
          type="button"
          data-m403-drawer-toggle
          aria-expanded={drawerExpanded ? "true" : "false"}
          aria-controls={drawerId}
          onClick={() => setDrawerExpanded(!drawerExpanded)}
          className="flex w-full items-center justify-between px-5 py-4 text-left text-sm font-medium text-slate-700 dark:text-slate-200"
        >
          <span>{MATERIAL_DRAWER_LABEL}</span>
          <span className="text-xs text-slate-400">{drawerExpanded ? "Hide" : "Show"}</span>
        </button>
        {drawerExpanded ? (
          <div id={drawerId} data-m403-drawer className="border-t border-slate-200 px-5 py-4 dark:border-slate-800">
            <dl className="divide-y divide-slate-100 text-xs dark:divide-slate-800/80">
              {[
                ["Black Matter", "virtualMaterialModel: true · physicalSiliconRequired: false"],
                ["Black Energy", "Surface measurement · noExternalCeilingAssumed: true"],
                ["Foundry simulation", "SIMULATION_ONLY (evidence only, canOverrideCpuGate: false)"],
                ["Live execution substrate", "CPU_LIVE sole live substrate"],
                ["GPU/TPU", "GPU/TPU NOT_AVAILABLE"],
                ["Physical chip", "Physical chip NOT_ESTABLISHED"],
                ["Acquisition gate", "Acquisition gate LOCKED (0 of 5)"],
                ["Customer savings", vm.boundaries.customerSavingsStatus],
                ["Physical board", "Physical board: needs real board"],
              ].map(([label, value]) => (
                <div key={label} data-m403-drawer-row={label} className="flex flex-wrap items-baseline justify-between gap-3 py-2.5">
                  <dt className="text-slate-500 dark:text-slate-400">{label}</dt>
                  <dd className="break-all font-mono text-slate-700 dark:text-slate-200">{value}</dd>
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

export default MultiscaleFoundryCouplingPanel;
