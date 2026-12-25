/**
 * M328 System-Level Fabric Value Ledger (PR 1 of 20, M328-M347 Distributed Compute Fabric rollout).
 *
 * Formalizes the system-level objective
 *   Value = Verified useful computation / (Compute + Memory + Network + Coordination + Overhead)
 * with exact 5-term cost conservation, explicit CPU_LIVE vs SIMULATION_ONLY attribution,
 * strict fail-closed validation, and zero fabricated GPU/TPU/RDMA/silicon claims.
 *
 * Honesty: CPU is the sole live customer execution substrate. CLUSTER and GLOBAL scale tiers
 * are SIMULATION_ONLY evidence and can never override or promote a CPU_LIVE gate. Reference
 * entries are EXAMPLE_REFERENCE_LEDGER values, not customer measurements
 * (UNMEASURED_UNTIL_CUSTOMER_RUN). Pure and deterministic: no clock, no randomness, no I/O.
 */
import { createHash } from "node:crypto";

export const M328_CONTRACT = "aethel.distributed-fabric.m328-system-value-ledger/1" as const;
export const M328_FORMULA =
  "Value = Verified useful computation / (Compute + Memory + Network + Coordination + Overhead)" as const;
export const M328_REFERENCE_LEDGER_LABEL = "EXAMPLE_REFERENCE_LEDGER" as const;
export const M328_CONSERVATION_TOLERANCE = 1e-12 as const;
export const M328_SHARE_SUM_TOLERANCE = 1e-12 as const;

export type FabricSubstrateProvenance = "CPU_LIVE" | "SIMULATION_ONLY";
export type FabricScaleTier = "CELL" | "CLUSTER" | "GLOBAL";
export type FabricCostComponent = "compute" | "memory" | "network" | "coordination" | "overhead";

export const M328_COST_COMPONENTS: readonly FabricCostComponent[] = [
  "compute",
  "memory",
  "network",
  "coordination",
  "overhead",
];

export const M328_ALLOWED_PROVENANCE: readonly FabricSubstrateProvenance[] = ["CPU_LIVE", "SIMULATION_ONLY"];
export const M328_SCALE_TIERS: readonly FabricScaleTier[] = ["CELL", "CLUSTER", "GLOBAL"];

/** Substrate labels that are never accepted: no GPU/TPU/FPGA/ASIC/RDMA/physical-silicon live claims exist. */
export const M328_FABRICATED_SUBSTRATE_LABELS: readonly string[] = [
  "GPU_LIVE",
  "TPU_LIVE",
  "FPGA_LIVE",
  "ASIC_LIVE",
  "RDMA_LIVE",
  "PHYSICAL_CHIP_LIVE",
  "PHYSICAL_SILICON_LIVE",
  "SILICON_LIVE",
];

export type FabricRejectionCode =
  | "REJECTED_MALFORMED_INPUT"
  | "REJECTED_MISSING_IDENTIFIER"
  | "REJECTED_UNKNOWN_SCALE_TIER"
  | "REJECTED_FABRICATED_SUBSTRATE"
  | "REJECTED_UNKNOWN_PROVENANCE"
  | "REJECTED_SCALE_TIER_REQUIRES_SIMULATION_ONLY"
  | "REJECTED_MALFORMED_COST_BREAKDOWN"
  | "REJECTED_NON_FINITE_COST"
  | "REJECTED_NEGATIVE_COST"
  | "REJECTED_ZERO_TOTAL_COST"
  | "REJECTED_NON_FINITE_DECLARED_TOTAL"
  | "REJECTED_CONSERVATION_MISMATCH"
  | "REJECTED_NON_FINITE_COMPUTATION"
  | "REJECTED_UNVERIFIED_COMPUTATION"
  | "REJECTED_SIMULATION_OVERRIDE_FORBIDDEN"
  | "REJECTED_SIMULATION_MUST_BE_EVIDENCE_ONLY"
  | "REJECTED_INVALID_FLAG_TYPE"
  | "REJECTED_INVALID_LEDGER_ENTRY";

export interface FabricCostBreakdown {
  computeCostUnits: number;
  memoryCostUnits: number;
  networkCostUnits: number;
  coordinationCostUnits: number;
  overheadCostUnits: number;
}

export type FabricCostShares = Record<FabricCostComponent, number>;

export interface FabricValueEntry {
  entryId: string;
  workloadId: string;
  scaleTier: FabricScaleTier;
  provenance: FabricSubstrateProvenance;
  verifiedUsefulComputation: number;
  costBreakdown: FabricCostBreakdown;
  totalCostUnits: number;
  conservationResidual: number;
  systemValue: number;
  dominantCostComponent: FabricCostComponent;
  costShares: FabricCostShares;
  evidenceOnly: boolean;
  canOverrideCpuGate: false;
  ledgerLabel: typeof M328_REFERENCE_LEDGER_LABEL | "CALLER_SUPPLIED_LEDGER_ENTRY";
  measurementStatus: "UNMEASURED_UNTIL_CUSTOMER_RUN";
}

export type FabricValueEvaluation =
  | { ok: true; entry: FabricValueEntry }
  | { ok: false; rejectionCodes: FabricRejectionCode[] };

export type FabricPromotionDecision =
  | "COMPARISON_ONLY_NO_GATE_PROMOTION"
  | "REJECTED_SIMULATION_CANNOT_PROMOTE_CPU_LIVE"
  | "REJECTED_SUBSTRATE_OR_SCALE_MISMATCH";

export interface FabricValueComparison {
  baselineEntryId: string;
  candidateEntryId: string;
  baselineProvenance: FabricSubstrateProvenance;
  candidateProvenance: FabricSubstrateProvenance;
  baselineScaleTier: FabricScaleTier;
  candidateScaleTier: FabricScaleTier;
  sameSubstrateAndScale: boolean;
  comparable: boolean;
  valueRatio: number | null;
  relativeValueGainPct: number | null;
  costReductionPct: number | null;
  usefulComputationDelta: number;
  totalCostDelta: number;
  componentDeltas: FabricCostBreakdown;
  candidateImprovesValue: boolean;
  promotionAllowed: false;
  canOverrideCpuGate: false;
  promotionDecision: FabricPromotionDecision;
}

export type FabricComparisonResult =
  | { ok: true; comparison: FabricValueComparison }
  | { ok: false; rejectionCodes: FabricRejectionCode[] };

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

export function canonicalJson(value: unknown): string {
  if (value === null || typeof value !== "object") {
    if (typeof value === "number" && !Number.isFinite(value)) return JSON.stringify(String(value));
    return JSON.stringify(value) ?? "null";
  }
  if (Array.isArray(value)) return "[" + value.map((v) => canonicalJson(v)).join(",") + "]";
  const rec = value as Record<string, unknown>;
  const keys = Object.keys(rec)
    .filter((k) => rec[k] !== undefined)
    .sort();
  return "{" + keys.map((k) => JSON.stringify(k) + ":" + canonicalJson(rec[k])).join(",") + "}";
}

export function sha256Hex(text: string): string {
  return createHash("sha256").update(text, "utf8").digest("hex");
}

function isRecord(v: unknown): v is Record<string, unknown> {
  return typeof v === "object" && v !== null && !Array.isArray(v);
}

function isNonEmptyString(v: unknown): v is string {
  return typeof v === "string" && v.trim().length > 0;
}

function addCode(codes: FabricRejectionCode[], code: FabricRejectionCode): void {
  if (!codes.includes(code)) codes.push(code);
}

function componentValue(b: FabricCostBreakdown, c: FabricCostComponent): number {
  switch (c) {
    case "compute":
      return b.computeCostUnits;
    case "memory":
      return b.memoryCostUnits;
    case "network":
      return b.networkCostUnits;
    case "coordination":
      return b.coordinationCostUnits;
    case "overhead":
      return b.overheadCostUnits;
  }
}

/** Exact 5-term sum in canonical component order. */
export function sumFabricCostBreakdown(b: FabricCostBreakdown): number {
  let total = 0;
  for (const c of M328_COST_COMPONENTS) total += componentValue(b, c);
  return total;
}

function isScaleTier(v: unknown): v is FabricScaleTier {
  return typeof v === "string" && (M328_SCALE_TIERS as readonly string[]).includes(v);
}

function isProvenance(v: unknown): v is FabricSubstrateProvenance {
  return typeof v === "string" && (M328_ALLOWED_PROVENANCE as readonly string[]).includes(v);
}

// ---------------------------------------------------------------------------
// Fail-closed entry evaluation
// ---------------------------------------------------------------------------

export function evaluateFabricValueEntry(input: unknown): FabricValueEvaluation {
  const codes: FabricRejectionCode[] = [];
  if (!isRecord(input)) return { ok: false, rejectionCodes: ["REJECTED_MALFORMED_INPUT"] };

  const entryId = input.entryId;
  const workloadId = input.workloadId;
  if (!isNonEmptyString(entryId) || !isNonEmptyString(workloadId)) addCode(codes, "REJECTED_MISSING_IDENTIFIER");

  const scaleTier = input.scaleTier;
  const scaleOk = isScaleTier(scaleTier);
  if (!scaleOk) addCode(codes, "REJECTED_UNKNOWN_SCALE_TIER");

  const provenance = input.provenance;
  const provOk = isProvenance(provenance);
  if (!provOk) {
    if (typeof provenance === "string" && M328_FABRICATED_SUBSTRATE_LABELS.includes(provenance)) {
      addCode(codes, "REJECTED_FABRICATED_SUBSTRATE");
    } else if (typeof provenance === "string" && /(GPU|TPU|FPGA|ASIC|RDMA|CHIP|SILICON|BOARD)/i.test(provenance)) {
      addCode(codes, "REJECTED_FABRICATED_SUBSTRATE");
    } else {
      addCode(codes, "REJECTED_UNKNOWN_PROVENANCE");
    }
  }

  if (scaleOk && provOk && (scaleTier === "CLUSTER" || scaleTier === "GLOBAL") && provenance !== "SIMULATION_ONLY") {
    addCode(codes, "REJECTED_SCALE_TIER_REQUIRES_SIMULATION_ONLY");
  }

  // Cost breakdown
  let breakdown: FabricCostBreakdown | null = null;
  const rawBreakdown = input.costBreakdown;
  if (!isRecord(rawBreakdown)) {
    addCode(codes, "REJECTED_MALFORMED_COST_BREAKDOWN");
  } else {
    const vals: number[] = [];
    let malformed = false;
    for (const key of [
      "computeCostUnits",
      "memoryCostUnits",
      "networkCostUnits",
      "coordinationCostUnits",
      "overheadCostUnits",
    ]) {
      const v = rawBreakdown[key];
      if (typeof v !== "number") {
        malformed = true;
        continue;
      }
      if (!Number.isFinite(v)) addCode(codes, "REJECTED_NON_FINITE_COST");
      else if (v < 0) addCode(codes, "REJECTED_NEGATIVE_COST");
      vals.push(v);
    }
    if (malformed) addCode(codes, "REJECTED_MALFORMED_COST_BREAKDOWN");
    if (!malformed && vals.length === 5 && codes.indexOf("REJECTED_NON_FINITE_COST") < 0 && codes.indexOf("REJECTED_NEGATIVE_COST") < 0) {
      breakdown = {
        computeCostUnits: vals[0],
        memoryCostUnits: vals[1],
        networkCostUnits: vals[2],
        coordinationCostUnits: vals[3],
        overheadCostUnits: vals[4],
      };
    }
  }

  let totalCostUnits = 0;
  let conservationResidual = 0;
  if (breakdown) {
    const sum = sumFabricCostBreakdown(breakdown);
    if (!(sum > 0)) addCode(codes, "REJECTED_ZERO_TOTAL_COST");
    if (input.totalCostUnits !== undefined) {
      const declared = input.totalCostUnits;
      if (typeof declared !== "number" || !Number.isFinite(declared)) {
        addCode(codes, "REJECTED_NON_FINITE_DECLARED_TOTAL");
      } else {
        conservationResidual = Math.abs(sum - declared);
        if (!(conservationResidual <= M328_CONSERVATION_TOLERANCE)) addCode(codes, "REJECTED_CONSERVATION_MISMATCH");
        if (!(declared > 0)) addCode(codes, "REJECTED_ZERO_TOTAL_COST");
      }
    }
    totalCostUnits = sum;
  }

  const useful = input.verifiedUsefulComputation;
  if (typeof useful !== "number" || !Number.isFinite(useful)) {
    addCode(codes, "REJECTED_NON_FINITE_COMPUTATION");
  } else if (!(useful > 0)) {
    addCode(codes, "REJECTED_UNVERIFIED_COMPUTATION");
  }

  const overrideFlag = input.canOverrideCpuGate;
  if (overrideFlag !== undefined && typeof overrideFlag !== "boolean") addCode(codes, "REJECTED_INVALID_FLAG_TYPE");
  if (overrideFlag === true) addCode(codes, "REJECTED_SIMULATION_OVERRIDE_FORBIDDEN");

  const evidenceFlag = input.evidenceOnly;
  if (evidenceFlag !== undefined && typeof evidenceFlag !== "boolean") addCode(codes, "REJECTED_INVALID_FLAG_TYPE");
  if (provOk && provenance === "SIMULATION_ONLY" && evidenceFlag === false) {
    addCode(codes, "REJECTED_SIMULATION_MUST_BE_EVIDENCE_ONLY");
  }

  if (codes.length > 0 || !breakdown || !scaleOk || !provOk || typeof useful !== "number") {
    if (codes.length === 0) codes.push("REJECTED_MALFORMED_INPUT");
    return { ok: false, rejectionCodes: codes };
  }

  const costShares: FabricCostShares = {
    compute: breakdown.computeCostUnits / totalCostUnits,
    memory: breakdown.memoryCostUnits / totalCostUnits,
    network: breakdown.networkCostUnits / totalCostUnits,
    coordination: breakdown.coordinationCostUnits / totalCostUnits,
    overhead: breakdown.overheadCostUnits / totalCostUnits,
  };
  let dominant: FabricCostComponent = "compute";
  for (const c of M328_COST_COMPONENTS) {
    if (componentValue(breakdown, c) > componentValue(breakdown, dominant)) dominant = c;
  }
  const systemValue = useful / totalCostUnits;
  if (!Number.isFinite(systemValue)) return { ok: false, rejectionCodes: ["REJECTED_NON_FINITE_COMPUTATION"] };

  const isSimulation = provenance === "SIMULATION_ONLY";
  const entry: FabricValueEntry = {
    entryId: entryId as string,
    workloadId: workloadId as string,
    scaleTier,
    provenance,
    verifiedUsefulComputation: useful,
    costBreakdown: { ...breakdown },
    totalCostUnits,
    conservationResidual,
    systemValue,
    dominantCostComponent: dominant,
    costShares,
    evidenceOnly: isSimulation ? true : evidenceFlag === true,
    canOverrideCpuGate: false,
    ledgerLabel: input.ledgerLabel === M328_REFERENCE_LEDGER_LABEL ? M328_REFERENCE_LEDGER_LABEL : "CALLER_SUPPLIED_LEDGER_ENTRY",
    measurementStatus: "UNMEASURED_UNTIL_CUSTOMER_RUN",
  };
  return { ok: true, entry };
}

/** Re-derives an entry from its own fields and confirms every derived field is consistent. */
export function verifyFabricValueEntryIntegrity(candidate: unknown): FabricValueEvaluation {
  if (!isRecord(candidate)) return { ok: false, rejectionCodes: ["REJECTED_INVALID_LEDGER_ENTRY"] };
  const re = evaluateFabricValueEntry({
    entryId: candidate.entryId,
    workloadId: candidate.workloadId,
    scaleTier: candidate.scaleTier,
    provenance: candidate.provenance,
    verifiedUsefulComputation: candidate.verifiedUsefulComputation,
    costBreakdown: candidate.costBreakdown,
    totalCostUnits: candidate.totalCostUnits,
    evidenceOnly: candidate.evidenceOnly,
    canOverrideCpuGate: candidate.canOverrideCpuGate,
    ledgerLabel: candidate.ledgerLabel,
  });
  if (!re.ok) {
    const codes: FabricRejectionCode[] = ["REJECTED_INVALID_LEDGER_ENTRY"];
    for (const c of re.rejectionCodes) addCode(codes, c);
    return { ok: false, rejectionCodes: codes };
  }
  const e = re.entry;
  const consistent =
    candidate.systemValue === e.systemValue &&
    candidate.dominantCostComponent === e.dominantCostComponent &&
    candidate.conservationResidual === e.conservationResidual &&
    candidate.evidenceOnly === e.evidenceOnly &&
    candidate.canOverrideCpuGate === false &&
    canonicalJson(candidate.costShares) === canonicalJson(e.costShares) &&
    candidate.measurementStatus === "UNMEASURED_UNTIL_CUSTOMER_RUN";
  if (!consistent) return { ok: false, rejectionCodes: ["REJECTED_INVALID_LEDGER_ENTRY"] };
  return { ok: true, entry: e };
}

// ---------------------------------------------------------------------------
// Comparison
// ---------------------------------------------------------------------------

export function compareFabricValueEntries(baseline: unknown, candidate: unknown): FabricComparisonResult {
  const b = verifyFabricValueEntryIntegrity(baseline);
  const c = verifyFabricValueEntryIntegrity(candidate);
  if (!b.ok || !c.ok) {
    const codes: FabricRejectionCode[] = [];
    if (!b.ok) for (const x of b.rejectionCodes) addCode(codes, x);
    if (!c.ok) for (const x of c.rejectionCodes) addCode(codes, x);
    return { ok: false, rejectionCodes: codes };
  }
  const be = b.entry;
  const ce = c.entry;
  const sameSubstrateAndScale = be.provenance === ce.provenance && be.scaleTier === ce.scaleTier;
  const simulationAgainstCpu = ce.provenance === "SIMULATION_ONLY" && be.provenance === "CPU_LIVE";
  let promotionDecision: FabricPromotionDecision = "COMPARISON_ONLY_NO_GATE_PROMOTION";
  if (simulationAgainstCpu) promotionDecision = "REJECTED_SIMULATION_CANNOT_PROMOTE_CPU_LIVE";
  else if (!sameSubstrateAndScale) promotionDecision = "REJECTED_SUBSTRATE_OR_SCALE_MISMATCH";

  const valueRatio = sameSubstrateAndScale ? ce.systemValue / be.systemValue : null;
  const comparison: FabricValueComparison = {
    baselineEntryId: be.entryId,
    candidateEntryId: ce.entryId,
    baselineProvenance: be.provenance,
    candidateProvenance: ce.provenance,
    baselineScaleTier: be.scaleTier,
    candidateScaleTier: ce.scaleTier,
    sameSubstrateAndScale,
    comparable: sameSubstrateAndScale,
    valueRatio,
    relativeValueGainPct: valueRatio === null ? null : (valueRatio - 1) * 100,
    costReductionPct: sameSubstrateAndScale
      ? ((be.totalCostUnits - ce.totalCostUnits) / be.totalCostUnits) * 100
      : null,
    usefulComputationDelta: ce.verifiedUsefulComputation - be.verifiedUsefulComputation,
    totalCostDelta: ce.totalCostUnits - be.totalCostUnits,
    componentDeltas: {
      computeCostUnits: ce.costBreakdown.computeCostUnits - be.costBreakdown.computeCostUnits,
      memoryCostUnits: ce.costBreakdown.memoryCostUnits - be.costBreakdown.memoryCostUnits,
      networkCostUnits: ce.costBreakdown.networkCostUnits - be.costBreakdown.networkCostUnits,
      coordinationCostUnits: ce.costBreakdown.coordinationCostUnits - be.costBreakdown.coordinationCostUnits,
      overheadCostUnits: ce.costBreakdown.overheadCostUnits - be.costBreakdown.overheadCostUnits,
    },
    candidateImprovesValue: valueRatio !== null && valueRatio > 1,
    promotionAllowed: false,
    canOverrideCpuGate: false,
    promotionDecision,
  };
  return { ok: true, comparison };
}

// ---------------------------------------------------------------------------
// Reference ledger and adversarial probes
// ---------------------------------------------------------------------------

export interface FabricReferenceInput {
  entryId: string;
  workloadId: string;
  scaleTier: FabricScaleTier;
  provenance: FabricSubstrateProvenance;
  verifiedUsefulComputation: number;
  costBreakdown: FabricCostBreakdown;
  totalCostUnits: number;
  ledgerLabel: typeof M328_REFERENCE_LEDGER_LABEL;
}

export const M328_REFERENCE_INPUTS: readonly FabricReferenceInput[] = [
  {
    entryId: "m328-ref-cell-cpu-live-baseline",
    workloadId: "example-reference-workload-cell",
    scaleTier: "CELL",
    provenance: "CPU_LIVE",
    verifiedUsefulComputation: 160,
    costBreakdown: { computeCostUnits: 40, memoryCostUnits: 20, networkCostUnits: 10, coordinationCostUnits: 8, overheadCostUnits: 2 },
    totalCostUnits: 80,
    ledgerLabel: M328_REFERENCE_LEDGER_LABEL,
  },
  {
    entryId: "m328-ref-cell-cpu-live-optimized",
    workloadId: "example-reference-workload-cell",
    scaleTier: "CELL",
    provenance: "CPU_LIVE",
    verifiedUsefulComputation: 174,
    costBreakdown: { computeCostUnits: 30, memoryCostUnits: 16, networkCostUnits: 6, coordinationCostUnits: 4, overheadCostUnits: 2 },
    totalCostUnits: 58,
    ledgerLabel: M328_REFERENCE_LEDGER_LABEL,
  },
  {
    entryId: "m328-ref-cluster-simulation-only",
    workloadId: "example-reference-workload-cluster",
    scaleTier: "CLUSTER",
    provenance: "SIMULATION_ONLY",
    verifiedUsefulComputation: 450,
    costBreakdown: { computeCostUnits: 120, memoryCostUnits: 80, networkCostUnits: 60, coordinationCostUnits: 30, overheadCostUnits: 10 },
    totalCostUnits: 300,
    ledgerLabel: M328_REFERENCE_LEDGER_LABEL,
  },
  {
    entryId: "m328-ref-global-simulation-only",
    workloadId: "example-reference-workload-global-tier",
    scaleTier: "GLOBAL",
    provenance: "SIMULATION_ONLY",
    verifiedUsefulComputation: 1200,
    costBreakdown: { computeCostUnits: 400, memoryCostUnits: 250, networkCostUnits: 220, coordinationCostUnits: 90, overheadCostUnits: 40 },
    totalCostUnits: 1000,
    ledgerLabel: M328_REFERENCE_LEDGER_LABEL,
  },
];

export interface FabricAdversarialProbeResult {
  probeId: string;
  description: string;
  expectedRejectionCode: FabricRejectionCode;
  observedRejectionCodes: FabricRejectionCode[];
  rejected: boolean;
  passed: boolean;
}

interface ProbeSpec {
  probeId: string;
  description: string;
  expected: FabricRejectionCode;
  mutate: (base: Record<string, unknown>) => unknown;
}

function baseProbeInput(): Record<string, unknown> {
  const r = M328_REFERENCE_INPUTS[0];
  return {
    entryId: "m328-probe-entry",
    workloadId: r.workloadId,
    scaleTier: "CELL",
    provenance: "CPU_LIVE",
    verifiedUsefulComputation: r.verifiedUsefulComputation,
    costBreakdown: { ...r.costBreakdown },
    totalCostUnits: r.totalCostUnits,
  };
}

function withCost(base: Record<string, unknown>, key: string, value: unknown): Record<string, unknown> {
  return { ...base, costBreakdown: { ...(base.costBreakdown as Record<string, unknown>), [key]: value } };
}

const PROBE_SPECS: readonly ProbeSpec[] = [
  {
    probeId: "P01_NEGATIVE_COST",
    description: "network cost is negative",
    expected: "REJECTED_NEGATIVE_COST",
    mutate: (b) => withCost(b, "networkCostUnits", -1),
  },
  {
    probeId: "P02_NAN_COST",
    description: "memory cost is NaN",
    expected: "REJECTED_NON_FINITE_COST",
    mutate: (b) => withCost(b, "memoryCostUnits", Number.NaN),
  },
  {
    probeId: "P03_ZERO_TOTAL_COST",
    description: "all five cost terms are zero",
    expected: "REJECTED_ZERO_TOTAL_COST",
    mutate: (b) => ({
      ...b,
      costBreakdown: { computeCostUnits: 0, memoryCostUnits: 0, networkCostUnits: 0, coordinationCostUnits: 0, overheadCostUnits: 0 },
      totalCostUnits: 0,
    }),
  },
  {
    probeId: "P04_CONSERVATION_MISMATCH",
    description: "declared total differs from the 5-term sum",
    expected: "REJECTED_CONSERVATION_MISMATCH",
    mutate: (b) => ({ ...b, totalCostUnits: 81 }),
  },
  {
    probeId: "P05_FABRICATED_GPU_SUBSTRATE",
    description: "provenance claims GPU_LIVE",
    expected: "REJECTED_FABRICATED_SUBSTRATE",
    mutate: (b) => ({ ...b, provenance: "GPU_LIVE" }),
  },
  {
    probeId: "P06_SIMULATION_OVERRIDE_CPU_GATE",
    description: "SIMULATION_ONLY entry requests canOverrideCpuGate true",
    expected: "REJECTED_SIMULATION_OVERRIDE_FORBIDDEN",
    mutate: (b) => ({ ...b, provenance: "SIMULATION_ONLY", canOverrideCpuGate: true }),
  },
  {
    probeId: "P07_CLUSTER_CLAIMS_CPU_LIVE",
    description: "CLUSTER tier claims CPU_LIVE",
    expected: "REJECTED_SCALE_TIER_REQUIRES_SIMULATION_ONLY",
    mutate: (b) => ({ ...b, scaleTier: "CLUSTER", provenance: "CPU_LIVE" }),
  },
  {
    probeId: "P08_UNVERIFIED_COMPUTATION_ZERO",
    description: "verified useful computation is zero",
    expected: "REJECTED_UNVERIFIED_COMPUTATION",
    mutate: (b) => ({ ...b, verifiedUsefulComputation: 0 }),
  },
  {
    probeId: "P09_GLOBAL_CLAIMS_CPU_LIVE",
    description: "GLOBAL tier claims CPU_LIVE",
    expected: "REJECTED_SCALE_TIER_REQUIRES_SIMULATION_ONLY",
    mutate: (b) => ({ ...b, scaleTier: "GLOBAL", provenance: "CPU_LIVE" }),
  },
  {
    probeId: "P10_FABRICATED_TPU_SUBSTRATE",
    description: "provenance claims TPU_LIVE",
    expected: "REJECTED_FABRICATED_SUBSTRATE",
    mutate: (b) => ({ ...b, provenance: "TPU_LIVE" }),
  },
  {
    probeId: "P11_FABRICATED_PHYSICAL_CHIP_SUBSTRATE",
    description: "provenance claims PHYSICAL_CHIP_LIVE",
    expected: "REJECTED_FABRICATED_SUBSTRATE",
    mutate: (b) => ({ ...b, provenance: "PHYSICAL_CHIP_LIVE" }),
  },
  {
    probeId: "P12_INFINITY_COST",
    description: "compute cost is Infinity",
    expected: "REJECTED_NON_FINITE_COST",
    mutate: (b) => withCost(b, "computeCostUnits", Number.POSITIVE_INFINITY),
  },
  {
    probeId: "P13_NEGATIVE_COMPUTATION",
    description: "verified useful computation is negative",
    expected: "REJECTED_UNVERIFIED_COMPUTATION",
    mutate: (b) => ({ ...b, verifiedUsefulComputation: -5 }),
  },
  {
    probeId: "P14_SIMULATION_NOT_EVIDENCE_ONLY",
    description: "SIMULATION_ONLY entry claims evidenceOnly false",
    expected: "REJECTED_SIMULATION_MUST_BE_EVIDENCE_ONLY",
    mutate: (b) => ({ ...b, provenance: "SIMULATION_ONLY", evidenceOnly: false }),
  },
  {
    probeId: "P15_FABRICATED_RDMA_SUBSTRATE",
    description: "provenance claims RDMA_LIVE",
    expected: "REJECTED_FABRICATED_SUBSTRATE",
    mutate: (b) => ({ ...b, provenance: "RDMA_LIVE" }),
  },
  {
    probeId: "P16_MALFORMED_INPUT",
    description: "input is not an object",
    expected: "REJECTED_MALFORMED_INPUT",
    mutate: () => "not-an-object",
  },
];

export function runM328AdversarialProbes(): FabricAdversarialProbeResult[] {
  return PROBE_SPECS.map((spec) => {
    const result = evaluateFabricValueEntry(spec.mutate(baseProbeInput()));
    const observed = result.ok ? [] : result.rejectionCodes;
    const rejected = !result.ok;
    return {
      probeId: spec.probeId,
      description: spec.description,
      expectedRejectionCode: spec.expected,
      observedRejectionCodes: observed,
      rejected,
      passed: rejected && observed.includes(spec.expected),
    };
  });
}

export const M328_HONESTY = {
  liveExecutionSubstrate: "CPU_LIVE",
  gpuTpuStatus: "NOT_AVAILABLE",
  rdmaStatus: "NOT_AVAILABLE",
  virtualSiliconStatus: "SIMULATION_ONLY",
  virtualSiliconEvidenceOnly: true,
  virtualSiliconCanOverrideCpuGate: false,
  clusterTierStatus: "SIMULATION_ONLY",
  globalTierStatus: "SIMULATION_ONLY",
  scp4dStatus: "STUB_ONLY",
  physicalChipStatus: "NOT_ESTABLISHED",
  acquisitionGateStatus: "LOCKED (0 of 5)",
  customerSavingsStatus: "UNMEASURED_UNTIL_CUSTOMER_RUN",
  realCustomerRunCount: 0,
  paidConversionCount: 0,
  physicalBoardStatus: "needs real board",
} as const;

export const M328_HONESTY_FOOTER =
  'CPU is the sole live customer execution substrate. GPU/TPU NOT_AVAILABLE. Virtual Silicon SIMULATION_ONLY. 4D-SCP STUB_ONLY. Physical chip NOT_ESTABLISHED. Acquisition gate LOCKED (0 of 5). Customer savings UNMEASURED_UNTIL_CUSTOMER_RUN. Physical board remains "needs real board".';

export interface M328SystemValueLedgerReport {
  contract: typeof M328_CONTRACT;
  milestone: "M328";
  rolloutPosition: "PR 1 of 20 (M328-M347 Distributed Compute Fabric)";
  formula: typeof M328_FORMULA;
  costComponents: readonly FabricCostComponent[];
  conservationTolerance: number;
  shareSumTolerance: number;
  referenceLedgerLabel: typeof M328_REFERENCE_LEDGER_LABEL;
  referenceLedgerMeasurementStatus: "UNMEASURED_UNTIL_CUSTOMER_RUN";
  referenceEntries: FabricValueEntry[];
  referenceEntryCount: number;
  cpuLiveCellEntryCount: number;
  simulationOnlyEntryCount: number;
  cpuLiveCellComparison: FabricValueComparison;
  simulationVsCpuLiveComparisons: FabricValueComparison[];
  adversarialProbes: FabricAdversarialProbeResult[];
  adversarialProbeCount: number;
  adversarialAllRejected: boolean;
  honesty: typeof M328_HONESTY;
  honestyFooter: string;
  m328SystemValueLedgerManifestSha256: string;
}

function mustEntry(input: FabricReferenceInput): FabricValueEntry {
  const r = evaluateFabricValueEntry(input);
  if (!r.ok) throw new Error("M328 reference entry rejected: " + input.entryId + " " + r.rejectionCodes.join(","));
  return r.entry;
}

function mustComparison(baseline: FabricValueEntry, candidate: FabricValueEntry): FabricValueComparison {
  const r = compareFabricValueEntries(baseline, candidate);
  if (!r.ok) throw new Error("M328 comparison rejected: " + r.rejectionCodes.join(","));
  return r.comparison;
}

export function buildM328SystemValueLedgerReport(): M328SystemValueLedgerReport {
  const entries = M328_REFERENCE_INPUTS.map(mustEntry);
  const [cellBaseline, cellOptimized, cluster, globalTier] = entries;
  const cpuLiveCellComparison = mustComparison(cellBaseline, cellOptimized);
  const simulationVsCpuLiveComparisons = [mustComparison(cellBaseline, cluster), mustComparison(cellBaseline, globalTier)];
  const adversarialProbes = runM328AdversarialProbes();
  const body = {
    contract: M328_CONTRACT,
    milestone: "M328" as const,
    rolloutPosition: "PR 1 of 20 (M328-M347 Distributed Compute Fabric)" as const,
    formula: M328_FORMULA,
    costComponents: M328_COST_COMPONENTS,
    conservationTolerance: M328_CONSERVATION_TOLERANCE,
    shareSumTolerance: M328_SHARE_SUM_TOLERANCE,
    referenceLedgerLabel: M328_REFERENCE_LEDGER_LABEL,
    referenceLedgerMeasurementStatus: "UNMEASURED_UNTIL_CUSTOMER_RUN" as const,
    referenceEntries: entries,
    referenceEntryCount: entries.length,
    cpuLiveCellEntryCount: entries.filter((e) => e.provenance === "CPU_LIVE" && e.scaleTier === "CELL").length,
    simulationOnlyEntryCount: entries.filter((e) => e.provenance === "SIMULATION_ONLY").length,
    cpuLiveCellComparison,
    simulationVsCpuLiveComparisons,
    adversarialProbes,
    adversarialProbeCount: adversarialProbes.length,
    adversarialAllRejected: adversarialProbes.every((p) => p.passed),
    honesty: M328_HONESTY,
    honestyFooter: M328_HONESTY_FOOTER,
  };
  return { ...body, m328SystemValueLedgerManifestSha256: sha256Hex(canonicalJson(body)) };
}
