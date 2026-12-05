/**
 * Virtual Silicon V1.1 closed loop: verified experience records written back after each held-out workload
 * and consulted by the next workload's policy. Gated by identity, conditions, generation, an admission tag set
 * only by the write-back path, and verification that is re-derived from the record's measured counts.
 * A record never carries a "verified" flag of its own, so memory cannot certify itself, and a consulted
 * record can only change which strategy is tried: the held-out outcome is always audited against the pure
 * V0 reference, and a failed audit invalidates the record. Software operation counts only.
 */
import { CANDIDATE_ARMS, type CandidateArm } from "./driver-v11";

export const EXPERIENCE_GENERATION = 1;
/** Ledger version 11, three candidate arms, proxy weights 1 and 2. */
export const EXPERIENCE_CONDITION = [11, 3, 1, 2] as const;
export const EXPERIENCE_CAPACITY = 8;
export const SIGNATURE_WIDTH = 8;
export const CONDITION_WIDTH = EXPERIENCE_CONDITION.length;

/** signature 8 + condition 4 + generation 1 + arm 1 + basis 1 + held-out totalOps, memoryOps, numerator 3 + verified, tasks 2 + bit-exact cells, cells 2 + probes rejected, adversarial 2 + calibration numerators 3. */
export const RECORD_WORDS = SIGNATURE_WIDTH + CONDITION_WIDTH + 1 + 1 + 1 + 3 + 2 + 2 + 2 + CANDIDATE_ARMS.length;
/** Write-back: every record word, the index entry, and the admission tag. */
export const WRITE_BACK_OPS = RECORD_WORDS + 1 + 1;
/** Consult lookup: signature compare plus index read. Charged on every consult, hit or miss. */
export const CONSULT_LOOKUP_OPS = SIGNATURE_WIDTH + 1;
/** Consult gate: condition compare, generation compare, admission-tag read. */
export const CONSULT_GATE_OPS = CONDITION_WIDTH + 1 + 1;
/**
 * Consult verification, re-derived from the record's counts:
 * verified == tasks (1), bit-exact cells == cells (1), cells == 16 x tasks (2), probes rejected == adversarial (1),
 * numerator == totalOps + 2 x memoryOps (3), recorded arm is the tie-break minimum of the recorded calibration numerators (2).
 */
export const CONSULT_VERIFY_OPS = 1 + 1 + 2 + 1 + 3 + 2;
export const TOMBSTONE_OPS = 1;
export const EVICT_OPS = 1;

/** Decision after calibration: 3 eligibility reads, 3 probe-status reads, 2 cross-multiplied comparisons (3 each), 2 tie-break rank compares, 1 choice-register write. */
export const DECISION_OPS = 3 + 3 + 2 * 3 + 2 + 1;
/** Decision after a passing consult: read the recorded arm, write the choice register. */
export const CONSULT_DECISION_OPS = 1 + 1;
/** Dispatch: the parent reads the frozen choice register once at the start of each held-out run. */
export const DISPATCH_OPS_PER_RUN = 1;

export type Basis = "calibrated" | "consulted";

export type ExperienceRecord = {
  readonly signature: readonly number[];
  readonly condition: readonly number[];
  readonly generation: number;
  readonly arm: CandidateArm;
  readonly basis: Basis;
  readonly heldOutTotalOps: number;
  readonly heldOutMemoryOps: number;
  readonly heldOutNumerator: number;
  readonly verifiedOutcomes: number;
  readonly tasks: number;
  readonly bitExactCells: number;
  readonly cells: number;
  readonly probesRejected: number;
  readonly probesAdversarial: number;
  /** Calibration proxy numerators in CANDIDATE_ARMS order, each over the same verified count. */
  readonly calibrationNumerators: readonly number[];
  readonly calibrationTotalOps: readonly number[];
};

type Slot = { readonly record: ExperienceRecord; readonly tagged: boolean; readonly version: number; lastUse: number };

export type ConsultResult = {
  readonly record: ExperienceRecord | null;
  readonly reasons: readonly string[];
  readonly ops: number;
  readonly memoryOps: number;
};

function deepFreeze<T>(value: T): T {
  if (value && typeof value === "object") {
    for (const child of Object.values(value as Record<string, unknown>)) deepFreeze(child);
    Object.freeze(value);
  }
  return value;
}

const key = (signature: readonly number[]) => signature.join(",");

/** The tie-break minimum among candidate numerators (same verified count): lowest numerator, then lowest totalOps, then CANDIDATE_ARMS order. */
export function tieBreakMinimum(numerators: readonly number[], totalOps: readonly number[]): number {
  let best = 0;
  for (let index = 1; index < numerators.length; index += 1) {
    if (numerators[index]! < numerators[best]! || (numerators[index] === numerators[best] && totalOps[index]! < totalOps[best]!)) best = index;
  }
  return best;
}

export class ExperienceStore {
  private readonly slots = new Map<string, Slot>();
  private clock = 0;
  readonly counters = { consults: 0, hits: 0, misses: 0, rejections: 0, writes: 0, evictions: 0, tombstones: 0, ops: 0 };

  /** The only admitted write path: the write-back after a held-out workload. Sets the admission tag. */
  writeBack(record: ExperienceRecord): number {
    let ops = WRITE_BACK_OPS;
    const id = key(record.signature);
    const prior = this.slots.get(id);
    if (!prior && this.slots.size >= EXPERIENCE_CAPACITY) {
      const victim = [...this.slots.entries()].sort((a, b) => a[1].lastUse - b[1].lastUse)[0]!;
      this.slots.delete(victim[0]);
      this.counters.evictions += 1;
      ops += EVICT_OPS;
    }
    this.clock += 1;
    this.slots.set(id, { record: deepFreeze(structuredClone(record)), tagged: true, version: (prior?.version ?? 0) + 1, lastUse: this.clock });
    this.counters.writes += 1;
    this.counters.ops += ops;
    return ops;
  }

  /** Test harness only: plant an untagged or tampered record image under a signature key, as a tampered store would hold it. */
  plantForProbe(signature: readonly number[], record: ExperienceRecord, tagged: boolean): void {
    this.slots.set(key(signature), { record: deepFreeze(structuredClone(record)), tagged, version: 1, lastUse: 0 });
  }

  /** Test harness only: try to change an admitted record in place. Returns true when the write was refused. */
  tryMutate(signature: readonly number[]): boolean {
    const slot = this.slots.get(key(signature));
    if (!slot) return false;
    try {
      (slot.record as { heldOutNumerator: number }).heldOutNumerator = 0;
      return false;
    } catch {
      return true;
    }
  }

  consult(signature: readonly number[]): ConsultResult {
    this.counters.consults += 1;
    let ops = CONSULT_LOOKUP_OPS;
    const slot = this.slots.get(key(signature));
    if (!slot) {
      this.counters.misses += 1;
      this.counters.ops += ops;
      return { record: null, reasons: ["miss"], ops, memoryOps: ops };
    }
    const reasons: string[] = [];
    const r = slot.record;
    if (r.signature.length !== SIGNATURE_WIDTH || r.signature.some((word, index) => word !== signature[index])) reasons.push("identity");
    if (reasons.length === 0) {
      ops += CONSULT_GATE_OPS;
      if (r.condition.length !== CONDITION_WIDTH || r.condition.some((word, index) => word !== EXPERIENCE_CONDITION[index])) reasons.push("condition");
      if (r.generation !== EXPERIENCE_GENERATION) reasons.push("generation");
      if (!slot.tagged) reasons.push("admission");
    }
    if (reasons.length === 0) {
      ops += CONSULT_VERIFY_OPS;
      if (r.verifiedOutcomes !== r.tasks || r.tasks <= 0) reasons.push("verification:outcomes");
      if (r.bitExactCells !== r.cells || r.cells !== 16 * r.tasks) reasons.push("verification:bit-exact");
      if (r.probesRejected !== r.probesAdversarial) reasons.push("verification:probes");
      if (r.heldOutNumerator !== r.heldOutTotalOps + 2 * r.heldOutMemoryOps) reasons.push("verification:proxy");
      const armIndex = CANDIDATE_ARMS.indexOf(r.arm);
      if (armIndex < 0 || r.calibrationNumerators.length !== CANDIDATE_ARMS.length || tieBreakMinimum(r.calibrationNumerators, r.calibrationTotalOps) !== armIndex) reasons.push("verification:choice");
    }
    this.counters.ops += ops;
    if (reasons.length > 0) {
      this.counters.rejections += 1;
      return { record: null, reasons, ops, memoryOps: ops };
    }
    this.clock += 1;
    slot.lastUse = this.clock;
    this.counters.hits += 1;
    return { record: r, reasons: [], ops, memoryOps: ops };
  }

  /** Invalidate a record whose consulted choice failed its held-out audit. */
  invalidate(signature: readonly number[]): number {
    if (!this.slots.delete(key(signature))) return 0;
    this.counters.tombstones += 1;
    this.counters.ops += TOMBSTONE_OPS;
    return TOMBSTONE_OPS;
  }

  liveRecords(): number {
    return this.slots.size;
  }
}

export const EXPERIENCE_RULE =
  `Closed loop: after each held-out workload the policy writes one experience record (${RECORD_WORDS} words: workload signature, condition key, generation, chosen arm, basis, held-out totalOps, memory ops and proxy numerator, verified and task counts, bit-exact and cell counts, probe counts, and the calibration numerators and totals of all three candidates). Write-back costs ${WRITE_BACK_OPS} memory operations (every word, the index entry, the admission tag); capacity ${EXPERIENCE_CAPACITY}, least recently used eviction (${EVICT_OPS}). Before calibrating, the next workload's policy consults the store with its workload signature (family shape only, never seeds): ${CONSULT_LOOKUP_OPS} operations on every consult, plus ${CONSULT_GATE_OPS} for condition, generation, and admission tag, plus ${CONSULT_VERIFY_OPS} for verification re-derived from the record's counts. A passing consult replaces calibration: the policy adopts the recorded arm (${CONSULT_DECISION_OPS} decision operations) and runs no calibration.`;

export const SELF_CERTIFY_RULE =
  "Memory cannot certify itself. A record holds no verified flag. Verification is re-derived at consult from its measured counts. Only the write-back path sets the admission tag. A record is deep-frozen at write. A consulted record can only change which strategy runs. The held-out outcome under that strategy is audited cell by cell against the pure V0 reference, like every fixed arm. A failed audit invalidates the record (1 operation). Threat model, stated plainly: the gates detect mismatched, stale, untagged, inconsistent, or unverified records. A record forged to be fully consistent could steer the choice of strategy. It could not make an unverified outcome pass.";
