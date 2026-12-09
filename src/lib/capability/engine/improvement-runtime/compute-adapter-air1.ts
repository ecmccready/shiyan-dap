/**
 * AIR-1 first domain adapter: computational optimization. It reuses the repository's real CPU dispatch (AR-5
 * executeAR5 and the six AR-5 kernel families, imported read-only and unchanged) and keeps every compute-specific
 * rule here: the condition key, the features, the candidate allocations, the input fingerprint and the correctness
 * oracle (SHA-256 of the delivered bytes against the independent single-threaded reference). The core runtime never
 * imports kernels or dispatch directly.
 */
import { sha256Text, stableJson } from "../hash";
import { ALLOCATIONS_AR5, type AllocationIdAR5 } from "../agent-runtime/dispatch-ar5";
import { inputBytesOf, outputBytesOf, scratchBytesOf, unitsOf, type JobParamsAR5 } from "../agent-runtime/kernels-ar5";
import type { ConditionValueAIR1, ConditionsAIR1, DomainAdapterAIR1, PermissionAIR1 } from "./contract-air1";

export const COMPUTE_ADAPTER_ID_AIR1 = "computational-optimization";
export const COMPUTE_ADAPTER_VERSION_AIR1 = "1";
export const COMPUTE_PERMISSIONS_AIR1: readonly PermissionAIR1[] = ["cpu-threads", "read-input", "write-scratch"];
/** Declared memory budget per workload (inputs + outputs + scratch at the widest allocation). */
export const COMPUTE_MEMORY_BUDGET_BYTES_AIR1 = 1024 * 1024 * 1024;
/** Declared wall-clock bound for every trial (the AR-5 calibration bound; AR-5's overrun handling applies). */
export const COMPUTE_BOUND_NS_AIR1 = 60e9;
/** The repository's existing default execution: the main thread inline (the AR-6.1 current chooser picked inline every time). */
export const COMPUTE_DECLARED_BASELINE_AIR1: AllocationIdAR5 = "inline";

/** Declared work measure per family (the unit of the work band). */
export function workOfAIR1(p: JobParamsAR5): number {
  switch (p.kind) {
    case "matmul": return p.n * p.n * p.n;
    case "chain": return p.chains * p.length;
    case "sort": return p.n;
    case "sieve": return p.n;
    case "cell": return p.vectors;
    case "gather": return p.accesses;
  }
}
/** Parallel width band over the partitioned units: single (1), narrow (2-7), wide (>= 8 = N logical cores). */
export function widthBandAIR1(p: JobParamsAR5): string {
  const u = unitsOf(p);
  return u <= 1 ? "single" : u < 8 ? "narrow" : "wide";
}

export const CONDITION_RULE_AIR1 =
  "Condition key (declared, computational adapter): family (the AR-5 kernel family); workBand = floor(log2(work) / 2) (factor-4 bands; work = n^3 for matmul, chains x length for chain, n for sort and sieve, vectors for cell, accesses for gather); widthBand = single (1 partitioned unit), narrow (2-7) or wide (>= 8); and for gather only, table = log2Words (the table size). Global conditions carried by the reuse context: machine fingerprint, preregistration hash, adapter id, version and code hash.";

export const FINGERPRINT_RULE_AIR1 =
  "Input fingerprint (declared): sha256 of canonical JSON {family, params, determinants}, where determinants are exactly what the sealed AR-5 kernels read from the seeds: matmul, chain, sort, cell: seed0 (the splitmix32 input stream); gather: seed0 (table) and seed1 (access salt); sieve: rangeStart = (seed0 mod 10000) x 1000 (the sealed sieve kernel reads only seed0 mod 10000, AR-6.1a note N7). Freshness is checked on this fingerprint and on the reference output hash, not on the seed.";

export function determinantsAIR1(p: JobParamsAR5, seeds: readonly [number, number]): Record<string, ConditionValueAIR1> {
  if (p.kind === "sieve") return { rangeStart: (seeds[0] % 10000) * 1000 };
  if (p.kind === "gather") return { seed0: seeds[0], seed1: seeds[1] };
  return { seed0: seeds[0] };
}

export const computeAdapterAIR1: DomainAdapterAIR1<JobParamsAR5> = {
  id: COMPUTE_ADAPTER_ID_AIR1,
  version: COMPUTE_ADAPTER_VERSION_AIR1,
  allowedPermissions: COMPUTE_PERMISSIONS_AIR1,
  conditionsOf(p): ConditionsAIR1 {
    const base: Record<string, ConditionValueAIR1> = { family: p.kind, workBand: Math.floor(Math.log2(workOfAIR1(p)) / 2), widthBand: widthBandAIR1(p) };
    if (p.kind === "gather") base.table = p.log2Words;
    return base;
  },
  featuresOf(p) {
    return { units: unitsOf(p), work: workOfAIR1(p), log2Work: Math.log2(workOfAIR1(p)), inputBytes: inputBytesOf(p), outputBytes: outputBytesOf(p), scratchBytesWide: scratchBytesOf(p, 8) };
  },
  candidatesOf(p) {
    const need = inputBytesOf(p) + outputBytesOf(p) + scratchBytesOf(p, 8);
    if (need > COMPUTE_MEMORY_BUDGET_BYTES_AIR1) throw new Error(`workload needs ${need} bytes, over the declared budget`);
    return ALLOCATIONS_AR5.map((a) => ({ id: a.id, label: a.label }));
  },
  fingerprintOf(p, determinants) {
    return sha256Text(stableJson({ family: p.kind, params: p, determinants }));
  },
};

export const memoryNeedAIR1 = (p: JobParamsAR5) => inputBytesOf(p) + outputBytesOf(p) + scratchBytesOf(p, 8);
