import {
  SEARCH_BUDGET_K,
  sha256Canonical,
  type WorkloadFamily,
} from "@/lib/autonomous-heterogeneous-compute/m655-measured-protocol";

/**
 * Measured Material Z structural memory for the three-way ablation.
 *
 * Existing M583 / M595 stores seal motif priors for their own construction catalogs
 * (multigen families and E3 domain primitives). Those catalogs do not contain the
 * measured GEMM, loopback, or scan strategy identifiers used here, and their costs
 * are not the five-term hardware measurements of this protocol. Mapping those
 * stores onto these strategies would be an unfounded link, so this module does not
 * read M583 or M595 snapshots.
 *
 * The memory used here follows the same Material Z contract: sealed motif / negative
 * priors, hash freeze, charged lookup, and population only from earlier measured
 * runs on workloads disjoint from the held-out set. Costs are measured, never
 * multiplier-derived.
 */

export const M656_MILESTONE = "M656" as const;

export const M583_M595_LINK_DECISION = Object.freeze({
  linked: false,
  reason:
    "M583 and M595 structural memory stores motif and negative priors for their own construction catalogs. Those identifiers and cost units are not the measured strategy executions in this protocol, so the existing snapshots cannot meaningfully rank blocked_t16, loopback_2, or sequential_scan. The ablation therefore uses a newly sealed measured memory that follows the same Material Z rules, and reports the unlink plainly.",
  materialZScope: "COMPUTATIONAL_MATERIAL_ABSTRACTION_ONLY",
});

export interface MeasuredPrior {
  readonly family: WorkloadFamily;
  readonly strategyId: string;
  readonly wins: number;
  readonly losses: number;
  readonly medianCompositeCost: number;
}

export interface SealedMeasuredMemory {
  readonly memoryId: "MZ_MEASURED_CPU_TUNING_MEMORY";
  readonly source: "MEASURED_CPU_TUNING_RUNS";
  readonly deviceClass: "CPU";
  readonly populatedFromHeldOut: false;
  readonly m583M595Linked: false;
  readonly searchBudgetK: typeof SEARCH_BUDGET_K;
  readonly catalogOrder: Readonly<Record<WorkloadFamily, readonly string[]>>;
  readonly priors: readonly MeasuredPrior[];
  readonly tuningWorkloadIds: readonly string[];
  readonly tuningInputSha256: readonly string[];
  readonly buildCostMs: number;
  readonly storeBytes: number;
  readonly memorySha256: string;
}

export function sealMeasuredMemory(
  body: Omit<SealedMeasuredMemory, "memorySha256">
): SealedMeasuredMemory {
  return { ...body, memorySha256: sha256Canonical(body) };
}

export function verifyMeasuredMemory(memory: SealedMeasuredMemory): boolean {
  const { memorySha256, ...body } = memory;
  return sha256Canonical(body) === memorySha256;
}

export function rankCatalog(
  family: WorkloadFamily,
  catalog: readonly string[],
  memory: SealedMeasuredMemory | null
): readonly string[] {
  if (memory === null) return catalog;
  const scored = catalog.map((strategyId, catalogIndex) => {
    const prior = memory.priors.find((p) => p.family === family && p.strategyId === strategyId);
    const score = prior ? prior.wins * 100 - prior.losses * 50 - prior.medianCompositeCost : -catalogIndex;
    return { strategyId, score, catalogIndex };
  });
  scored.sort((a, b) => b.score - a.score || a.catalogIndex - b.catalogIndex);
  return scored.map((s) => s.strategyId);
}

export function selectExploreSet(
  ranked: readonly string[],
  budgetK: number
): readonly string[] {
  return ranked.slice(0, budgetK);
}

export interface MemoryLookupCharge {
  readonly verified: boolean;
  readonly lookupMs: number;
  readonly recordsRead: number;
}

export function chargeMemoryLookup(memory: SealedMeasuredMemory): MemoryLookupCharge {
  const t0 = process.hrtime.bigint();
  const verified = verifyMeasuredMemory(memory);
  const serialized = JSON.stringify(memory);
  const recordsRead = memory.priors.length;
  const parsed = JSON.parse(serialized) as SealedMeasuredMemory;
  void parsed.priors.length;
  const lookupMs = Number(process.hrtime.bigint() - t0) / 1e6;
  return { verified, lookupMs, recordsRead };
}
