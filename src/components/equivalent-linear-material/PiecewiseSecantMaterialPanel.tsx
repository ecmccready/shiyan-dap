"use client";

/**
 * M443 - Piecewise-Linear & Secant-Modulus Virtual Material Panel.
 * PR 16 of 20 in the M428-M447 Equivalent-Linear & Tangent-Modulus Virtual Material Engine
 * sequential additive rollout (Pass 4: Calm Equivalent-Linear Studio & Convergence Gate).
 *
 * A calm, premium "use client" view of three equivalent-linear ideas applied to the recorded
 * CPU_LIVE cost curves of the four M254 Blackwell-reference benchmark classes:
 *   - piecewise-linear regimes separated by measured yield knees,
 *   - the secant effective modulus E_eff(X) from the first measured interior probe to the operating point,
 *   - the local tangent slope and the tangent (linearization) radius around the operating point.
 *
 * The reference figures are derived from the 44 recorded CPU_LIVE probes of the M393 interior
 * estimator on origin/main (zero-coordinate baseline endpoint excluded). They describe the measured
 * curves; they are not an equivalent-linear prediction benchmark. The equivalent-linear model itself
 * is SIMULATION_ONLY and is promoted only where a held-out CPU_LIVE benchmark shows it beats both
 * pure linear and global nonlinear. scripts/check-m443-piecewise-secant-material-panel.ts recomputes
 * every reference figure from the live M393 module.
 *
 * Derivation rule (fixed, declared):
 *   - segment slope = change in CPU_LIVE cost ratio / change in surface coordinate between adjacent probes.
 *   - a yield knee is an interior probe where the next/previous slope ratio is below 0.4, above 2.5,
 *     or the slope changes sign.
 *   - E_eff(X) = (cost(first) - cost(X)) / (coordinate(X) - coordinate(first)), reported as a positive
 *     cost-reduction magnitude.
 *   - local tangent slope = central difference across the two probes neighbouring the operating point.
 *   - tangent radius = distance from the operating point to the nearer of the neighbouring knees
 *     (or the domain edge when there is no knee on that side).
 *
 * Browser safety: imports only React.
 *
 * Fail-closed: invalid, tampered, dishonest, override, fabricated-substrate, or inconsistent data
 * renders only a calm unavailable card with no figures, plus the honesty footer.
 */

import { useId, useState } from "react";

export const M443_MILESTONE = "M443" as const;
export const M443_CONTRACT = "aethel.equivalent-linear-material.m443-piecewise-secant-material-panel/1" as const;
export const M443_PR_POSITION = "PR 16 of 20 (M428-M447 Equivalent-Linear & Tangent-Modulus Virtual Material Engine)" as const;
export const M443_SECTION = "piecewiseSecantMaterial" as const;

export const MATERIAL_HONESTY_FOOTER =
  "CPU_LIVE sole live substrate · Virtual Silicon SIMULATION_ONLY · canOverrideCpuGate: false · Acquisition gate LOCKED (0 of 5) · Customer savings UNMEASURED_UNTIL_CUSTOMER_RUN · Physical board: needs real board" as const;

export const MATERIAL_EYEBROW = "Compute / Silicon · Equivalent-Linear Virtual Material" as const;
export const MATERIAL_HEADLINE = "Where the measured cost curve bends, and where it stays linear." as const;
export const MATERIAL_SUBLINE =
  "Piecewise-linear regimes, the secant effective modulus, and the local tangent radius for each benchmark class, derived from recorded CPU_LIVE probes. The equivalent-linear model is simulation evidence until a held-out benchmark promotes it." as const;
export const MATERIAL_BADGE = "Derived from recorded CPU_LIVE probes · model SIMULATION_ONLY" as const;
export const DRAWER_LABEL = "Inspect derivation rule and evidence boundaries" as const;
export const UNAVAILABLE_TITLE = "Virtual material view unavailable" as const;
export const UNAVAILABLE_BODY =
  "The piecewise-linear material record could not be confirmed, so no knees, moduli, or tangent radii are shown. Refresh the studio view, or return once a confirmed record is available." as const;
export const LOADING_TITLE = "Loading virtual material view" as const;
export const LOADING_BODY = "The material record is being retrieved. Figures appear only after it is confirmed." as const;
export const NO_KNEE_LABEL = "No knee · single regime" as const;

export const MATERIAL_TOLERANCE = 1e-9 as const;
export const KNEE_RATIO_LOW = 0.4 as const;
export const KNEE_RATIO_HIGH = 2.5 as const;

export const MATERIAL_CLASSES = ["matrix-mult", "memory-hierarchy", "interconnect-network", "llm-inference-runtime"] as const;
export type MaterialClassId = (typeof MATERIAL_CLASSES)[number];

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

export interface RegimeView {
  readonly from: number;
  readonly to: number;
  readonly slope: number;
}

export interface ClassMaterialView {
  readonly classId: MaterialClassId;
  readonly source: "M393_CPU_LIVE_PROBES";
  readonly probeCount: number;
  readonly domainFrom: number;
  readonly domainTo: number;
  readonly knees: readonly number[];
  readonly regimes: readonly RegimeView[];
  readonly operatingCoordinate: number;
  readonly operatingCostRatio: number;
  readonly secantEffectiveModulus: number;
  readonly localTangentSlope: number;
  readonly tangentRadiusFrom: number;
  readonly tangentRadiusTo: number;
  readonly localTangentRadius: number;
}

export interface MaterialBoundariesView {
  readonly liveExecutionSubstrate: "CPU_LIVE";
  readonly gpuTpuStatus: "NOT_AVAILABLE";
  readonly virtualSiliconStatus: "SIMULATION_ONLY";
  readonly virtualSiliconEvidenceOnly: true;
  readonly equivalentLinearModelStatus: "SIMULATION_ONLY";
  readonly canOverrideCpuGate: false;
  readonly noExternalCeilingAssumed: true;
  readonly promotionRule: "PROMOTE_ONLY_IF_BEATS_PURE_LINEAR_AND_GLOBAL_NONLINEAR";
  readonly acquisitionGateStatus: "LOCKED_0_OF_5";
  readonly customerSavingsStatus: "UNMEASURED_UNTIL_CUSTOMER_RUN";
  readonly claimedAchievedSavings: false;
  readonly physicalBoardStatus: "needs real board";
}

export interface PiecewiseSecantMaterialViewModel {
  readonly contract: typeof M443_CONTRACT;
  readonly section: typeof M443_SECTION;
  readonly substrate: "CPU_LIVE";
  readonly classes: readonly ClassMaterialView[];
  readonly boundaries: MaterialBoundariesView;
}

export type MaterialRejectionCode =
  | "REJECTED_MISSING_DATA"
  | "REJECTED_MALFORMED_DATA"
  | "REJECTED_UNKNOWN_CONTRACT"
  | "REJECTED_FABRICATED_SUBSTRATE"
  | "REJECTED_NON_CPU_LIVE_SUBSTRATE"
  | "REJECTED_SIMULATION_OVERRIDE_FORBIDDEN"
  | "REJECTED_BOUNDARY_DISHONEST"
  | "REJECTED_ACHIEVED_SAVINGS_CLAIM"
  | "REJECTED_CLASS_SET_ALTERED"
  | "REJECTED_NON_FINITE_NUMBER"
  | "REJECTED_FIGURE_ALTERED"
  | "REJECTED_REGIME_INCONSISTENT";

export type MaterialValidation =
  | { readonly ok: true; readonly viewModel: PiecewiseSecantMaterialViewModel }
  | { readonly ok: false; readonly code: MaterialRejectionCode; readonly detail: string };

export const M443_REFERENCE_VIEW_MODEL: PiecewiseSecantMaterialViewModel = Object.freeze({
  contract: M443_CONTRACT,
  section: M443_SECTION,
  substrate: "CPU_LIVE",
  classes: Object.freeze([
    Object.freeze({
      classId: "matrix-mult",
      source: "M393_CPU_LIVE_PROBES",
      probeCount: 12,
      domainFrom: 0.125,
      domainTo: 3,
      knees: Object.freeze([0.1875, 0.25, 0.5, 0.625, 0.75]),
      regimes: Object.freeze([
        Object.freeze({ from: 0.125, to: 0.1875, slope: -0.577777777776 }),
        Object.freeze({ from: 0.1875, to: 0.25, slope: -0.222222222224 }),
        Object.freeze({ from: 0.25, to: 0.5, slope: -0.05 }),
        Object.freeze({ from: 0.5, to: 0.625, slope: -0.005746527776 }),
        Object.freeze({ from: 0.625, to: 0.75, slope: -0.027586805552 }),
        Object.freeze({ from: 0.75, to: 3, slope: -0.002777777778 }),
      ]),
      operatingCoordinate: 1,
      operatingCostRatio: 0.006770833333,
      secantEffectiveModulus: 0.078571428571,
      localTangentSlope: -0.00601526331,
      tangentRadiusFrom: 0.75,
      tangentRadiusTo: 3,
      localTangentRadius: 0.25,
    }),
    Object.freeze({
      classId: "memory-hierarchy",
      source: "M393_CPU_LIVE_PROBES",
      probeCount: 8,
      domainFrom: 0.125,
      domainTo: 1,
      knees: Object.freeze([]),
      regimes: Object.freeze([Object.freeze({ from: 0.125, to: 1, slope: -0.777777777778 })]),
      operatingCoordinate: 0.625,
      operatingCostRatio: 0.513888888889,
      secantEffectiveModulus: 0.777777777778,
      localTangentSlope: -0.777777777776,
      tangentRadiusFrom: 0.125,
      tangentRadiusTo: 1,
      localTangentRadius: 0.375,
    }),
    Object.freeze({
      classId: "interconnect-network",
      source: "M393_CPU_LIVE_PROBES",
      probeCount: 8,
      domainFrom: 0.25,
      domainTo: 3,
      knees: Object.freeze([]),
      regimes: Object.freeze([Object.freeze({ from: 0.25, to: 3, slope: -0.333309290648 })]),
      operatingCoordinate: 1,
      operatingCostRatio: 0.250106805005,
      secantEffectiveModulus: 0.999938968568,
      localTangentSlope: -0.222195097143,
      tangentRadiusFrom: 0.25,
      tangentRadiusTo: 3,
      localTangentRadius: 0.75,
    }),
    Object.freeze({
      classId: "llm-inference-runtime",
      source: "M393_CPU_LIVE_PROBES",
      probeCount: 12,
      domainFrom: 0.020833333333,
      domainTo: 1,
      knees: Object.freeze([0.5, 0.666666666667]),
      regimes: Object.freeze([
        Object.freeze({ from: 0.020833333333, to: 0.5, slope: -0.965047943087 }),
        Object.freeze({ from: 0.5, to: 0.666666666667, slope: 0.020105165484 }),
        Object.freeze({ from: 0.666666666667, to: 1, slope: -0.040210330962 }),
      ]),
      operatingCoordinate: 0.166666666667,
      operatingCostRatio: 0.095267553356,
      secantEffectiveModulus: 2.895143829251,
      localTangentSlope: -0.321682647696,
      tangentRadiusFrom: 0.020833333333,
      tangentRadiusTo: 0.5,
      localTangentRadius: 0.145833333334,
    }),
  ]),
  boundaries: Object.freeze({
    liveExecutionSubstrate: "CPU_LIVE",
    gpuTpuStatus: "NOT_AVAILABLE",
    virtualSiliconStatus: "SIMULATION_ONLY",
    virtualSiliconEvidenceOnly: true,
    equivalentLinearModelStatus: "SIMULATION_ONLY",
    canOverrideCpuGate: false,
    noExternalCeilingAssumed: true,
    promotionRule: "PROMOTE_ONLY_IF_BEATS_PURE_LINEAR_AND_GLOBAL_NONLINEAR",
    acquisitionGateStatus: "LOCKED_0_OF_5",
    customerSavingsStatus: "UNMEASURED_UNTIL_CUSTOMER_RUN",
    claimedAchievedSavings: false,
    physicalBoardStatus: "needs real board",
  }),
});

function isRecord(value: unknown): value is Record<string, unknown> {
  return value !== null && typeof value === "object" && !Array.isArray(value);
}

function reject(code: MaterialRejectionCode, detail: string): MaterialValidation {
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

function near(a: number, b: number): boolean {
  return Math.abs(a - b) <= MATERIAL_TOLERANCE;
}

function isClassId(value: unknown): value is MaterialClassId {
  return typeof value === "string" && (MATERIAL_CLASSES as readonly string[]).includes(value);
}

function validateClass(input: unknown, ref: ClassMaterialView): MaterialValidation | ClassMaterialView {
  if (!isRecord(input)) return reject("REJECTED_MALFORMED_DATA", "class record malformed");
  if (input.classId !== ref.classId || input.source !== "M393_CPU_LIVE_PROBES") return reject("REJECTED_CLASS_SET_ALTERED", "class id or source altered");
  const numericKeys = [
    "domainFrom",
    "domainTo",
    "operatingCoordinate",
    "operatingCostRatio",
    "secantEffectiveModulus",
    "localTangentSlope",
    "tangentRadiusFrom",
    "tangentRadiusTo",
    "localTangentRadius",
  ] as const;
  for (const k of numericKeys) if (!finite(input[k])) return reject("REJECTED_NON_FINITE_NUMBER", ref.classId + " " + k + " not finite");
  if (!Number.isInteger(input.probeCount)) return reject("REJECTED_NON_FINITE_NUMBER", ref.classId + " probe count invalid");
  if (!Array.isArray(input.knees) || !Array.isArray(input.regimes)) return reject("REJECTED_MALFORMED_DATA", ref.classId + " knees or regimes missing");
  if (!input.knees.every((k) => finite(k))) return reject("REJECTED_NON_FINITE_NUMBER", ref.classId + " knee not finite");

  const knees = input.knees as number[];
  if (knees.length !== ref.knees.length || knees.some((k, i) => !near(k, ref.knees[i]))) return reject("REJECTED_FIGURE_ALTERED", ref.classId + " knees differ from recorded derivation");
  if (input.regimes.length !== ref.regimes.length) return reject("REJECTED_REGIME_INCONSISTENT", ref.classId + " regime count differs");
  const regimes: RegimeView[] = [];
  for (let i = 0; i < ref.regimes.length; i += 1) {
    const g: unknown = input.regimes[i];
    if (!isRecord(g) || !finite(g.from) || !finite(g.to) || !finite(g.slope)) return reject("REJECTED_NON_FINITE_NUMBER", ref.classId + " regime invalid");
    const rg = ref.regimes[i];
    if (!near(g.from, rg.from) || !near(g.to, rg.to) || !near(g.slope, rg.slope)) return reject("REJECTED_FIGURE_ALTERED", ref.classId + " regime differs from recorded derivation");
    regimes.push({ from: rg.from, to: rg.to, slope: rg.slope });
  }
  if (regimes.length !== knees.length + 1) return reject("REJECTED_REGIME_INCONSISTENT", ref.classId + " regimes must be knees + 1");

  if (input.probeCount !== ref.probeCount) return reject("REJECTED_FIGURE_ALTERED", ref.classId + " probe count differs");
  for (const k of numericKeys) {
    const v = input[k];
    if (!finite(v) || !near(v, ref[k])) return reject("REJECTED_FIGURE_ALTERED", ref.classId + " " + k + " differs from recorded derivation");
  }
  const radius = Math.min(ref.operatingCoordinate - ref.tangentRadiusFrom, ref.tangentRadiusTo - ref.operatingCoordinate);
  if (!near(radius, ref.localTangentRadius)) return reject("REJECTED_REGIME_INCONSISTENT", ref.classId + " tangent radius inconsistent");

  return {
    classId: ref.classId,
    source: "M393_CPU_LIVE_PROBES",
    probeCount: ref.probeCount,
    domainFrom: ref.domainFrom,
    domainTo: ref.domainTo,
    knees: ref.knees,
    regimes,
    operatingCoordinate: ref.operatingCoordinate,
    operatingCostRatio: ref.operatingCostRatio,
    secantEffectiveModulus: ref.secantEffectiveModulus,
    localTangentSlope: ref.localTangentSlope,
    tangentRadiusFrom: ref.tangentRadiusFrom,
    tangentRadiusTo: ref.tangentRadiusTo,
    localTangentRadius: ref.localTangentRadius,
  };
}

function isRejection(v: MaterialValidation | ClassMaterialView): v is MaterialValidation {
  return "ok" in v;
}

export function validatePiecewiseSecantMaterialViewModel(input: unknown): MaterialValidation {
  try {
    if (input === undefined || input === null) return reject("REJECTED_MISSING_DATA", "view model missing");
    if (!isRecord(input)) return reject("REJECTED_MALFORMED_DATA", "view model is not an object");
    if (containsFabricatedLabel(input)) return reject("REJECTED_FABRICATED_SUBSTRATE", "fabricated substrate label present");
    if (input.contract !== M443_CONTRACT || input.section !== M443_SECTION) return reject("REJECTED_UNKNOWN_CONTRACT", "contract mismatch");
    if (input.substrate !== "CPU_LIVE") return reject("REJECTED_NON_CPU_LIVE_SUBSTRATE", "substrate is not CPU_LIVE");

    const b = input.boundaries;
    if (!isRecord(b)) return reject("REJECTED_BOUNDARY_DISHONEST", "boundaries missing");
    if (b.canOverrideCpuGate !== false) return reject("REJECTED_SIMULATION_OVERRIDE_FORBIDDEN", "canOverrideCpuGate must be false");
    if (b.claimedAchievedSavings !== false) return reject("REJECTED_ACHIEVED_SAVINGS_CLAIM", "achieved savings claimed");
    if (
      b.liveExecutionSubstrate !== "CPU_LIVE" ||
      b.gpuTpuStatus !== "NOT_AVAILABLE" ||
      b.virtualSiliconStatus !== "SIMULATION_ONLY" ||
      b.virtualSiliconEvidenceOnly !== true ||
      b.equivalentLinearModelStatus !== "SIMULATION_ONLY" ||
      b.noExternalCeilingAssumed !== true ||
      b.promotionRule !== "PROMOTE_ONLY_IF_BEATS_PURE_LINEAR_AND_GLOBAL_NONLINEAR" ||
      b.acquisitionGateStatus !== "LOCKED_0_OF_5" ||
      b.customerSavingsStatus !== "UNMEASURED_UNTIL_CUSTOMER_RUN" ||
      b.physicalBoardStatus !== "needs real board"
    ) {
      return reject("REJECTED_BOUNDARY_DISHONEST", "honesty boundaries missing or altered");
    }

    if (!Array.isArray(input.classes) || input.classes.length !== MATERIAL_CLASSES.length) return reject("REJECTED_CLASS_SET_ALTERED", "class list invalid");
    const classes: ClassMaterialView[] = [];
    for (let i = 0; i < MATERIAL_CLASSES.length; i += 1) {
      const ref = M443_REFERENCE_VIEW_MODEL.classes[i];
      const candidate: unknown = input.classes[i];
      if (isRecord(candidate) && !isClassId(candidate.classId)) return reject("REJECTED_CLASS_SET_ALTERED", "unknown class id");
      const res = validateClass(candidate, ref);
      if (isRejection(res)) return res;
      classes.push(res);
    }
    return {
      ok: true,
      viewModel: { contract: M443_CONTRACT, section: M443_SECTION, substrate: "CPU_LIVE", classes, boundaries: M443_REFERENCE_VIEW_MODEL.boundaries },
    };
  } catch {
    return reject("REJECTED_MALFORMED_DATA", "view model could not be read");
  }
}

export function fmt(value: number, digits = 4): string {
  return value.toFixed(digits);
}

export interface PiecewiseSecantMaterialPanelProps {
  readonly viewModel?: unknown;
  readonly loading?: boolean;
  readonly error?: boolean;
  readonly defaultDrawerExpanded?: boolean;
  readonly showHonestyFooter?: boolean;
}

function HonestyFooter() {
  return (
    <p data-m443-footer className="text-xs leading-relaxed text-slate-400 dark:text-slate-500">
      {MATERIAL_HONESTY_FOOTER}
    </p>
  );
}

function UnavailableCard(props: { readonly loading: boolean }) {
  return (
    <section
      data-m443-material-panel
      data-m443-state={props.loading ? "loading" : "unavailable"}
      className="space-y-6 rounded-3xl border border-slate-200 bg-white p-6 sm:p-8 dark:border-slate-800 dark:bg-slate-950"
    >
      <p className="text-[11px] font-medium uppercase tracking-wider text-slate-400 dark:text-slate-500">{MATERIAL_EYEBROW}</p>
      <div
        data-m443-banner={props.loading ? "loading" : "unavailable"}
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

function kneeText(knees: readonly number[]): string {
  return knees.length === 0 ? NO_KNEE_LABEL : knees.map((k) => fmt(k)).join(" · ");
}

export function PiecewiseSecantMaterialPanel(props: PiecewiseSecantMaterialPanelProps) {
  const { viewModel, loading, error, defaultDrawerExpanded, showHonestyFooter } = props;
  const titleId = useId();
  const drawerId = useId();
  const [drawerExpanded, setDrawerExpanded] = useState<boolean>(defaultDrawerExpanded === true);

  if (loading === true) return <UnavailableCard loading={true} />;
  if (error === true) return <UnavailableCard loading={false} />;
  const candidate = viewModel === undefined ? M443_REFERENCE_VIEW_MODEL : viewModel;
  const validation = validatePiecewiseSecantMaterialViewModel(candidate);
  if (!validation.ok) return <UnavailableCard loading={false} />;

  const vm = validation.viewModel;
  const showFooter = showHonestyFooter !== false;
  const kneeTotal = vm.classes.reduce((acc, c) => acc + c.knees.length, 0);
  const singleRegime = vm.classes.filter((c) => c.knees.length === 0).length;
  const probeTotal = vm.classes.reduce((acc, c) => acc + c.probeCount, 0);

  return (
    <section
      data-m443-material-panel
      data-m443-state="ready"
      data-evidence-only="true"
      aria-labelledby={titleId}
      className="space-y-8 rounded-3xl border border-slate-200 bg-white p-6 sm:p-10 dark:border-slate-800 dark:bg-slate-950"
    >
      <header className="flex flex-wrap items-start justify-between gap-4">
        <div className="max-w-2xl space-y-2">
          <p className="text-[11px] font-medium uppercase tracking-wider text-slate-400 dark:text-slate-500">{MATERIAL_EYEBROW}</p>
          <h2 id={titleId} className="text-2xl font-medium tracking-tight text-slate-900 dark:text-slate-50">
            {MATERIAL_HEADLINE}
          </h2>
          <p className="text-sm leading-relaxed text-slate-500 dark:text-slate-400">{MATERIAL_SUBLINE}</p>
        </div>
        <span data-m443-badge className="inline-flex items-center rounded-full border border-slate-300 bg-white px-3 py-1 text-[11px] font-medium tracking-wide text-slate-700 dark:border-slate-600 dark:bg-slate-950 dark:text-slate-200">
          {MATERIAL_BADGE}
        </span>
      </header>

      <div className="grid gap-4 sm:grid-cols-3">
        <div className="rounded-2xl bg-slate-50 p-4 dark:bg-slate-900/40">
          <p className="text-xs text-slate-500 dark:text-slate-400">CPU_LIVE interior probes described</p>
          <p data-m443-probe-total className="mt-1 font-mono text-2xl text-slate-900 dark:text-slate-50">{String(probeTotal)}</p>
        </div>
        <div className="rounded-2xl bg-slate-50 p-4 dark:bg-slate-900/40">
          <p className="text-xs text-slate-500 dark:text-slate-400">Measured yield knees</p>
          <p data-m443-knee-total className="mt-1 font-mono text-2xl text-slate-900 dark:text-slate-50">{String(kneeTotal)}</p>
        </div>
        <div className="rounded-2xl bg-slate-50 p-4 dark:bg-slate-900/40">
          <p className="text-xs text-slate-500 dark:text-slate-400">Classes with one linear regime</p>
          <p data-m443-single-regime className="mt-1 font-mono text-2xl text-slate-900 dark:text-slate-50">{String(singleRegime)}</p>
        </div>
      </div>

      <div data-m443-class-table className="overflow-x-auto rounded-2xl border border-slate-200 dark:border-slate-800">
        <table className="w-full text-sm">
          <thead>
            <tr className="border-b border-slate-200 text-left text-xs text-slate-500 dark:border-slate-800 dark:text-slate-400">
              <th className="px-5 py-3 font-medium">Benchmark class</th>
              <th className="px-5 py-3 font-medium">Yield knees</th>
              <th className="px-5 py-3 text-right font-medium">Regimes</th>
              <th className="px-5 py-3 text-right font-medium">Operating point</th>
              <th className="px-5 py-3 text-right font-medium">Secant E_eff(X)</th>
              <th className="px-5 py-3 text-right font-medium">Local tangent</th>
              <th className="px-5 py-3 text-right font-medium">Tangent radius</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100 dark:divide-slate-800/80">
            {vm.classes.map((c) => (
              <tr key={c.classId} data-m443-class={c.classId} data-m443-knee-count={String(c.knees.length)}>
                <td className="px-5 py-3 text-slate-800 dark:text-slate-100">
                  {c.classId}
                  <span className="block text-[11px] text-slate-500 dark:text-slate-400">
                    {String(c.probeCount)} probes · coordinate {fmt(c.domainFrom)} to {fmt(c.domainTo)}
                  </span>
                </td>
                <td data-m443-knees={c.classId} className={"px-5 py-3 font-mono text-xs " + (c.knees.length === 0 ? "text-emerald-700 dark:text-emerald-300" : "text-slate-700 dark:text-slate-200")}>
                  {kneeText(c.knees)}
                </td>
                <td data-m443-regimes={c.classId} className="px-5 py-3 text-right font-mono text-slate-700 dark:text-slate-200">{String(c.regimes.length)}</td>
                <td data-m443-operating={c.classId} className="px-5 py-3 text-right font-mono text-slate-700 dark:text-slate-200">{fmt(c.operatingCoordinate)}</td>
                <td data-m443-secant={c.classId} className="px-5 py-3 text-right font-mono text-slate-700 dark:text-slate-200">{fmt(c.secantEffectiveModulus)}</td>
                <td data-m443-tangent={c.classId} className="px-5 py-3 text-right font-mono text-slate-700 dark:text-slate-200">{fmt(c.localTangentSlope)}</td>
                <td data-m443-radius={c.classId} className="px-5 py-3 text-right font-mono text-slate-700 dark:text-slate-200">{fmt(c.localTangentRadius)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <div className="grid gap-3 sm:grid-cols-2">
        {vm.classes.map((c) => (
          <div key={c.classId} data-m443-regime-card={c.classId} className="rounded-2xl border border-slate-200 p-5 dark:border-slate-800">
            <div className="flex flex-wrap items-baseline justify-between gap-2">
              <p className="text-sm font-medium text-slate-800 dark:text-slate-100">{c.classId}</p>
              <p className="text-[11px] tracking-wide text-slate-400 dark:text-slate-500">
                Tangent valid {fmt(c.tangentRadiusFrom)} to {fmt(c.tangentRadiusTo)}
              </p>
            </div>
            <ul className="mt-3 divide-y divide-slate-100 text-xs dark:divide-slate-800/80">
              {c.regimes.map((g) => (
                <li key={c.classId + "-" + String(g.from)} data-m443-regime={c.classId} className="flex items-baseline justify-between gap-3 py-2">
                  <span className="text-slate-500 dark:text-slate-400">
                    Regime {fmt(g.from)} to {fmt(g.to)}
                  </span>
                  <span className="font-mono text-slate-700 dark:text-slate-200">slope {fmt(g.slope)}</span>
                </li>
              ))}
            </ul>
          </div>
        ))}
      </div>

      <div className="rounded-2xl border border-slate-200 dark:border-slate-800">
        <button
          type="button"
          aria-expanded={drawerExpanded}
          aria-controls={drawerId}
          onClick={() => setDrawerExpanded((v) => !v)}
          className="flex w-full items-center justify-between px-5 py-4 text-left text-sm font-medium text-slate-700 dark:text-slate-200"
        >
          <span>{DRAWER_LABEL}</span>
          <span className="text-xs text-slate-400">{drawerExpanded ? "Hide" : "Show"}</span>
        </button>
        {drawerExpanded ? (
          <div id={drawerId} data-m443-drawer className="border-t border-slate-200 px-5 py-4 dark:border-slate-800">
            <dl className="divide-y divide-slate-100 text-xs dark:divide-slate-800/80">
              {[
                ["Source", "M393 recorded CPU_LIVE probes, zero-coordinate baseline endpoint excluded"],
                ["Yield knee rule", "Next/previous slope ratio below 0.4, above 2.5, or a slope sign change"],
                ["Secant effective modulus", "E_eff(X) = (cost at first probe - cost at X) / (coordinate of X - coordinate of first probe)"],
                ["Local tangent", "Central difference across the probes neighbouring the operating point"],
                ["Tangent radius", "Distance to the nearer neighbouring knee, or the domain edge"],
                ["Equivalent-linear model", "SIMULATION_ONLY · promoted only if it beats pure linear and global nonlinear on held-out CPU_LIVE"],
                ["Benchmark ceiling", "noExternalCeilingAssumed: true"],
                ["Live execution substrate", "CPU_LIVE sole live substrate"],
                ["Virtual Silicon", "SIMULATION_ONLY · canOverrideCpuGate: false"],
                ["Acquisition gate", "Acquisition gate LOCKED (0 of 5)"],
                ["Customer savings", vm.boundaries.customerSavingsStatus],
                ["Physical board", "Physical board: needs real board"],
              ].map(([label, value]) => (
                <div key={label} data-m443-drawer-row={label} className="flex flex-wrap items-baseline justify-between gap-3 py-2.5">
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

export default PiecewiseSecantMaterialPanel;
