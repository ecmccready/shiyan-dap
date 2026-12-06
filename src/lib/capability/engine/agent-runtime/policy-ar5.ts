/**
 * AR-5 — Real Resource Dispatch: Workspace A's resource-selection policy and its verified-outcome memory.
 * The policy predicts, for every CPU allocation, a job's measured cost and wall-clock time from the job's size (its
 * critical-path work under that allocation's partition), and its peak memory from the declared byte formulas; it admits the
 * allocations whose predicted memory fits the budget and chooses the least predicted cost. Its constants are DERIVED by a
 * declared formula (ordinary least squares) from the calibration run only, which is sealed and committed before any test
 * trial. Verified outcomes are written to the existing `.self()` store (the V1.0 PersistentSelfStore and its image format)
 * and, from the second measured round on, a remembered verified cost replaces the calibrated prediction for that
 * (job, allocation). Unverified, killed, or tampered outcomes are refused.
 */
import { step } from "../virtual-silicon/cell";
import { CONDITION_KEY, deriveEntry } from "../virtual-silicon/self-memory-v09";
import { GENERATION, PersistentSelfStore, type L1Image } from "../virtual-silicon/persistent-memory-v10";
import { ALLOCATIONS_AR5, type AllocationAR5, type AllocationIdAR5 } from "./dispatch-ar5";
import { JOB_KINDS_AR5, inputBytesOf, outputBytesOf, partition, scratchBytesOf, unitsOf, type JobKindAR5, type JobParamsAR5 } from "./kernels-ar5";

/** Critical-path work units of a job under k parts (k = 1 for inline): the largest part's work plus declared combine work. */
export function workAR5(p: JobParamsAR5, parts: number): number {
  const largest = Math.max(...partition(unitsOf(p), parts).map(([lo, hi]) => hi - lo));
  switch (p.kind) {
    case "matmul": return p.n * p.n * largest;
    case "chain": return p.length * largest;
    case "sort": return largest * Math.log2(largest + 1) + (parts > 1 ? p.n * Math.ceil(Math.log2(parts)) : 0);
    case "sieve": return largest + Math.sqrt(1e7 + p.n);
    case "cell": return largest;
    case "gather": return largest;
  }
}

export const WORK_RULE_AR5 =
  "Critical-path work under k parts (inline: k = 1; contiguous equal partition): matmul n^2 x (largest row count); chain length x (largest chain count); sort m log2(m + 1) + n ceil(log2 k) for the merge when k > 1 (m = largest part); sieve (largest range) + sqrt(1e7 + n) base primes; cell largest vector count; gather largest access count.";

export type FitAR5 = { readonly alpha: number; readonly beta: number; readonly floor: number; readonly points: number };
export type ConstantsAR5 = {
  readonly cost: Record<JobKindAR5, Record<AllocationIdAR5, FitAR5>>;
  readonly time: Record<JobKindAR5, Record<AllocationIdAR5, FitAR5>>;
  readonly workerOverheadBytes: number;
};

/** Ordinary least squares y = alpha + beta x over the points; floor = the smallest y observed (declared). */
export function olsAR5(points: readonly (readonly [number, number])[]): FitAR5 {
  const n = points.length;
  const mx = points.reduce((s, [x]) => s + x, 0) / n;
  const my = points.reduce((s, [, y]) => s + y, 0) / n;
  let sxx = 0, sxy = 0;
  for (const [x, y] of points) { sxx += (x - mx) * (x - mx); sxy += (x - mx) * (y - my); }
  const beta = sxx === 0 ? 0 : sxy / sxx;
  return { alpha: my - beta * mx, beta, floor: Math.min(...points.map(([, y]) => y)), points: n };
}
export function predictAR5(fit: FitAR5, work: number): number {
  return Math.max(fit.alpha + fit.beta * work, fit.floor);
}

export type CalibrationMedianAR5 = { readonly job: string; readonly params: JobParamsAR5; readonly allocation: AllocationIdAR5; readonly medianCost: number; readonly medianWall: number; readonly medianPeakRss: number };

/** Derive the policy constants from the calibration medians (the declared formula; recomputed by the check). */
export function deriveConstantsAR5(medians: readonly CalibrationMedianAR5[]): ConstantsAR5 {
  const cost = {} as Record<JobKindAR5, Record<AllocationIdAR5, FitAR5>>;
  const time = {} as Record<JobKindAR5, Record<AllocationIdAR5, FitAR5>>;
  for (const kind of JOB_KINDS_AR5) {
    cost[kind] = {} as Record<AllocationIdAR5, FitAR5>;
    time[kind] = {} as Record<AllocationIdAR5, FitAR5>;
    for (const allocation of ALLOCATIONS_AR5) {
      const rows = medians.filter((m) => m.params.kind === kind && m.allocation === allocation.id);
      const parts = Math.max(1, allocation.workers);
      cost[kind][allocation.id] = olsAR5(rows.map((m) => [workAR5(m.params, parts), m.medianCost] as const));
      time[kind][allocation.id] = olsAR5(rows.map((m) => [workAR5(m.params, parts), m.medianWall] as const));
    }
  }
  const perWorker: number[] = [];
  for (const m of medians) {
    const allocation = ALLOCATIONS_AR5.find((a) => a.id === m.allocation)!;
    if (allocation.workers === 0) continue;
    const inline = medians.find((x) => x.job === m.job && x.allocation === "inline")!;
    perWorker.push(Math.max(0, (m.medianPeakRss - inline.medianPeakRss) / allocation.workers));
  }
  perWorker.sort((a, b) => a - b);
  const mid = Math.floor(perWorker.length / 2);
  const workerOverheadBytes = perWorker.length % 2 === 1 ? perWorker[mid]! : (perWorker[mid - 1]! + perWorker[mid]!) / 2;
  return { cost, time, workerOverheadBytes };
}

/** Predicted peak bytes of a job on an allocation: inputs + outputs + declared scratch + k x the calibrated per-worker overhead. */
export function memoryDemandAR5(p: JobParamsAR5, allocation: AllocationAR5, constants: ConstantsAR5): number {
  return inputBytesOf(p) + outputBytesOf(p) + scratchBytesOf(p, Math.max(1, allocation.workers)) + allocation.workers * constants.workerOverheadBytes;
}

export const MEMORY_BUDGET_CAP_AR5 = 1024 * 1024 * 1024;
export const MEMORY_BUDGET_RULE_AR5 = "Memory budget = min(1 GiB, 0.5 x MemAvailable from /proc/meminfo read once at the start of the test run). An allocation is admissible for a job only if its predicted peak bytes (inputs + outputs + scratch + k x the calibrated per-worker overhead) fit the budget; if none fits, inline is used.";

export const POLICY_RULE_AR5 =
  "Workspace A selection (declared before any test trial): for each job and each allocation a in {inline, w1, w4, w8}, the predicted measured cost is max(alpha_c + beta_c x W_a, floor_c) and the predicted wall-clock max(alpha_t + beta_t x W_a, floor_t), where W_a is the job's critical-path work under a's partition (WORK_RULE) and (alpha, beta) are the ordinary-least-squares fit, per job kind and allocation, of the calibration medians (median measured cost, median wall-clock of the measured calibration trials of each calibration job) against W_a; floor = the smallest calibration median of that kind and allocation. Memory: only allocations whose predicted peak fits the budget are admissible. Memory of verified outcomes: from the second measured round on, if the job's `.self()` store holds admitted verified records for (job, a), the median of their measured costs replaces a's predicted cost. Choice: the admissible allocation with the least predicted cost (ties: fewer cores held). The fixed arms use no prediction for their choice; every arm's bound uses the calibrated wall-time prediction (BOUND_RULE). Expected latency enters through the predicted wall-clock (the bound) and the predicted cost (wall-clock x price).";

export type DecisionAR5 = {
  readonly choice: AllocationIdAR5;
  readonly predicted: Record<AllocationIdAR5, { cost: number; wall: number; memory: number; admissible: boolean; source: "calibration" | "memory"; remembered: number }>;
};

export function decideAR5(p: JobParamsAR5, constants: ConstantsAR5, budget: number, remembered: Partial<Record<AllocationIdAR5, readonly number[]>>): DecisionAR5 {
  const predicted = {} as DecisionAR5["predicted"];
  for (const allocation of ALLOCATIONS_AR5) {
    const work = workAR5(p, Math.max(1, allocation.workers));
    const memory = memoryDemandAR5(p, allocation, constants);
    const seen = remembered[allocation.id] ?? [];
    const sorted = [...seen].sort((a, b) => a - b);
    const median = sorted.length === 0 ? 0 : sorted.length % 2 === 1 ? sorted[(sorted.length - 1) / 2]! : (sorted[sorted.length / 2 - 1]! + sorted[sorted.length / 2]!) / 2;
    predicted[allocation.id] = {
      cost: sorted.length > 0 ? median : predictAR5(constants.cost[p.kind][allocation.id], work),
      wall: predictAR5(constants.time[p.kind][allocation.id], work),
      memory,
      admissible: memory <= budget,
      source: sorted.length > 0 ? "memory" : "calibration",
      remembered: sorted.length,
    };
  }
  let choice: AllocationIdAR5 = "inline";
  let best = Infinity;
  for (const allocation of ALLOCATIONS_AR5) {
    const entry = predicted[allocation.id];
    if (!entry.admissible) continue;
    if (entry.cost < best) { best = entry.cost; choice = allocation.id; }
  }
  return { choice, predicted };
}

export function boundNsAR5(p: JobParamsAR5, allocation: AllocationAR5, constants: ConstantsAR5): number {
  const wall = predictAR5(constants.time[p.kind][allocation.id], workAR5(p, Math.max(1, allocation.workers)));
  return Math.round((4 * wall + 0.25) * 1e9);
}

// ---------------------------------------------------------------------------
// Verified-outcome memory in the existing `.self()` store

export const OUTCOME_ENCODING_AR5 =
  "One `.self()` record per verified outcome: a 16-word identity (each word 1 + 7 bits, inside the V0 feature range 1..250) packing 112 bits: job index (6), allocation (2), measured round (4), verified flag (1), measured cost in micro-units (35), and the first 64 bits of the delivered output's SHA-256. The record's four cell states are the V0 cell `step()` of the identity's four 4-word groups, derived with the V1.0 generation, so the store's own witness chain re-derives them at every admission. One PersistentSelfStore per job (capacity 32), persisted to its L1Image after every write; Workspace A keeps the identity words as receipts and recalls a record only through the store's lookup and admission gates.";

const ALLOC_CODE: Record<AllocationIdAR5, number> = { inline: 0, w1: 1, w4: 2, w8: 3 };
const ALLOC_OF = ["inline", "w1", "w4", "w8"] as const;

export type OutcomeAR5 = { readonly job: number; readonly allocation: AllocationIdAR5; readonly round: number; readonly verified: boolean; readonly cost: number; readonly outputSha256: string };

export function encodeOutcomeAR5(o: OutcomeAR5): number[] {
  const micro = BigInt(Math.round(o.cost * 1e6));
  if (micro >= BigInt(1) << BigInt(35)) throw new Error("cost out of range");
  let bits = BigInt(o.job) & BigInt(63);
  bits = (bits << BigInt(2)) | BigInt(ALLOC_CODE[o.allocation]);
  bits = (bits << BigInt(4)) | (BigInt(o.round) & BigInt(15));
  bits = (bits << BigInt(1)) | (o.verified ? BigInt(1) : BigInt(0));
  bits = (bits << BigInt(35)) | micro;
  bits = (bits << BigInt(64)) | BigInt(`0x${o.outputSha256.slice(0, 16)}`);
  const words: number[] = [];
  for (let i = 15; i >= 0; i -= 1) words.push(1 + Number((bits >> BigInt(7 * i)) & BigInt(127)));
  return words;
}

export function decodeOutcomeAR5(words: readonly number[]): { job: number; allocation: AllocationIdAR5; round: number; verified: boolean; cost: number; hashPrefix: string } {
  let bits = BigInt(0);
  for (const word of words) bits = (bits << BigInt(7)) | BigInt(word - 1);
  const hashPrefix = (bits & ((BigInt(1) << BigInt(64)) - BigInt(1))).toString(16).padStart(16, "0");
  bits >>= BigInt(64);
  const micro = bits & ((BigInt(1) << BigInt(35)) - BigInt(1));
  bits >>= BigInt(35);
  const verified = (bits & BigInt(1)) === BigInt(1);
  bits >>= BigInt(1);
  const round = Number(bits & BigInt(15));
  bits >>= BigInt(4);
  const allocation = ALLOC_OF[Number(bits & BigInt(3))]!;
  bits >>= BigInt(2);
  return { job: Number(bits & BigInt(63)), allocation, round, verified, cost: Number(micro) / 1e6, hashPrefix };
}

function entryOf(words: readonly number[]) {
  const states = [0, 1, 2, 3].map((cell) => step(words.slice(cell * 4, cell * 4 + 4) as unknown as Parameters<typeof step>[0]).state);
  return deriveEntry(words, states, CONDITION_KEY, GENERATION);
}

export type MemoryEventAR5 = { readonly kind: "write" | "write-refused" | "recall" | "recall-refused"; readonly job: number; readonly allocation: AllocationIdAR5; readonly round: number; readonly detail: string };

/** Workspace A's verified-outcome memory: one `.self()` store image per job, plus the identity receipts it keeps. */
export class OutcomeMemoryAR5 {
  readonly images = new Map<number, L1Image>();
  readonly receipts = new Map<number, number[][]>();
  readonly events: MemoryEventAR5[] = [];

  /** Write gate: only a verified outcome whose output hash equals the reference and whose attempt completed is written. */
  write(o: OutcomeAR5, referenceSha256: string, completed: boolean): boolean {
    if (!completed || !o.verified || o.outputSha256 !== referenceSha256) {
      this.events.push({ kind: "write-refused", job: o.job, allocation: o.allocation, round: o.round, detail: !completed ? "attempt did not complete" : !o.verified ? "outcome not verified" : "output hash differs from the reference" });
      return false;
    }
    const words = encodeOutcomeAR5(o);
    const store = new PersistentSelfStore({ cheapVerify: true }, this.images.get(o.job) ?? null);
    for (const receipt of this.receipts.get(o.job) ?? []) store.lookup(receipt);
    store.write(entryOf(words));
    this.images.set(o.job, store.persist(this.images.get(o.job) ?? null));
    this.receipts.set(o.job, [...(this.receipts.get(o.job) ?? []), words]);
    this.events.push({ kind: "write", job: o.job, allocation: o.allocation, round: o.round, detail: `record written and persisted (${words.length} words)` });
    return true;
  }

  /** Recall every admitted verified cost for a job, by allocation, through the store's lookup and admission gates. */
  recall(job: number, round: number, referencePrefix: string): Partial<Record<AllocationIdAR5, number[]>> {
    const image = this.images.get(job);
    const out: Partial<Record<AllocationIdAR5, number[]>> = {};
    if (!image) return out;
    const store = new PersistentSelfStore({ cheapVerify: true }, image);
    for (const receipt of this.receipts.get(job) ?? []) {
      const found = store.lookup(receipt);
      const decoded = decodeOutcomeAR5(receipt);
      if (found.kind !== "hit" || !decoded.verified || decoded.hashPrefix !== referencePrefix || decoded.job !== job) {
        this.events.push({ kind: "recall-refused", job, allocation: decoded.allocation, round, detail: found.kind !== "hit" ? `store ${found.kind}${found.kind === "rejected" ? ` (${found.reasons.join(", ")})` : ""}` : "record does not match the job's reference output" });
        continue;
      }
      (out[decoded.allocation] ??= []).push(decoded.cost);
    }
    if (Object.keys(out).length > 0) this.events.push({ kind: "recall", job, allocation: "inline", round, detail: Object.entries(out).map(([a, costs]) => `${a}: ${costs!.length}`).join(", ") });
    return out;
  }
}
