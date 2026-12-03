/**
 * Causal verified memory for the Virtual Silicon V0 cell.
 * On task t the store holds only records written after tasks 0 through t-1.
 * An unverified probe is refused and is never written.
 * A future signature that was never stored is not visible.
 */
import type { VertexFeatures, VertexState } from "./cell";

export const SIGNATURE_WIDTH = 4;
export const RETRIEVE_OPS = SIGNATURE_WIDTH + 1;
export const PROBE_VERIFY_OPS = 2;
export const HIT_VERIFY_OPS = 7;
/** Four signature words, four state words, the outcome, the source task index, and the index insert. */
export const STORE_OPS = SIGNATURE_WIDTH + SIGNATURE_WIDTH + 3;
/** Four state-word comparisons plus the outcome comparison. No early exit. */
export const BITEXACT_VERIFY_OPS = 5;

export function countBitExact(
  produced: { readonly state: VertexState; readonly outcome: number },
  reference: { readonly state: VertexState; readonly outcome: number },
): { readonly match: boolean; readonly operations: number } {
  let operations = 0;
  let match = true;
  for (let index = 0; index < SIGNATURE_WIDTH; index += 1) {
    operations += 1;
    if (produced.state[index] !== reference.state[index]) match = false;
  }
  operations += 1;
  if (produced.outcome !== reference.outcome) match = false;
  if (operations !== BITEXACT_VERIFY_OPS) throw new Error("bit-exact verification cost drifted");
  return { match, operations };
}

export type MemoryRecord = {
  readonly key: string;
  readonly taskIndex: number;
  readonly state: VertexState;
  readonly outcome: number;
};

export function signatureKey(features: readonly number[]): string {
  if (features.length !== SIGNATURE_WIDTH || features.some((value) => !Number.isInteger(value))) {
    throw new Error("a signature is four integers");
  }
  return features.join(",");
}

export function rejectUnverifiedProbe(input: {
  readonly verifiedSuccess: boolean;
  readonly probeRejected: boolean;
}): { readonly rejected: boolean; readonly operations: number } {
  let operations = 0;
  operations += 1;
  const unverified = input.verifiedSuccess !== true;
  operations += 1;
  const probeOpen = input.probeRejected !== true;
  if (operations !== PROBE_VERIFY_OPS) throw new Error("probe verification cost drifted");
  return { rejected: unverified || probeOpen, operations };
}

export class CausalVerifiedMemory {
  private readonly records = new Map<string, MemoryRecord>();
  private newest = -1;

  get size(): number {
    return this.records.size;
  }

  newestTaskIndex(): number {
    return this.newest;
  }

  retrieve(features: readonly number[]): { readonly record: MemoryRecord | null; readonly operations: number } {
    const key = signatureKey(features);
    let operations = 0;
    for (const part of features) {
      if (!Number.isInteger(part)) throw new Error("signature component must be an integer");
      operations += 1;
    }
    operations += 1;
    if (operations !== RETRIEVE_OPS) throw new Error("retrieve cost drifted");
    return { record: this.records.get(key) ?? null, operations };
  }

  /**
   * Accept a stored record without recomputing the cell.
   * Compares the key, checks the source task is strictly earlier, and reads the four state words and the outcome.
   */
  verifyHit(
    record: MemoryRecord,
    features: VertexFeatures,
    taskIndex: number,
  ): { readonly match: boolean; readonly operations: number } {
    let operations = 0;
    operations += 1;
    const keyOk = record.key === signatureKey(features);
    operations += 1;
    const causal = record.taskIndex < taskIndex;
    let payloadOk = true;
    for (let index = 0; index < SIGNATURE_WIDTH; index += 1) {
      operations += 1;
      const word = record.state[index];
      if (!Number.isInteger(word)) payloadOk = false;
    }
    operations += 1;
    if (!Number.isInteger(record.outcome)) payloadOk = false;
    if (operations !== HIT_VERIFY_OPS) throw new Error("hit verification cost drifted");
    return { match: keyOk && causal && payloadOk, operations };
  }

  store(input: {
    readonly features: VertexFeatures;
    readonly state: VertexState;
    readonly outcome: number;
    readonly taskIndex: number;
    readonly verifiedSuccess: boolean;
    readonly probeRejected: boolean;
  }): { readonly stored: boolean; readonly reason: "stored" | "unverified" | "probe" | "duplicate"; readonly operations: number } {
    if (input.verifiedSuccess !== true) return { stored: false, reason: "unverified", operations: 0 };
    if (input.probeRejected !== true) return { stored: false, reason: "probe", operations: 0 };
    if (!Number.isInteger(input.taskIndex) || input.taskIndex < 0) throw new Error("task index must be a non-negative integer");
    const key = signatureKey(input.features);
    if (this.records.has(key)) return { stored: false, reason: "duplicate", operations: 1 };
    let operations = 0;
    for (const part of input.features) {
      if (!Number.isInteger(part)) throw new Error("stored feature must be an integer");
      operations += 1;
    }
    for (const word of input.state) {
      if (!Number.isInteger(word)) throw new Error("stored state must be integers");
      operations += 1;
    }
    operations += 1;
    if (!Number.isInteger(input.outcome)) throw new Error("stored outcome must be an integer");
    operations += 1;
    operations += 1;
    if (operations !== STORE_OPS) throw new Error("store cost drifted");
    if (input.taskIndex <= this.newest) throw new Error("a record must come from a later task than every record already stored");
    this.records.set(key, {
      key,
      taskIndex: input.taskIndex,
      state: [input.state[0], input.state[1], input.state[2], input.state[3]],
      outcome: input.outcome,
    });
    this.newest = input.taskIndex;
    return { stored: true, reason: "stored", operations };
  }
}
