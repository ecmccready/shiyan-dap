/**
 * aethel.execution-store/1 - bounded resource limits (M173, Option A).
 *
 * Explicit ResourceBudget contract with production defaults and deterministic guards that run
 * before execution and before persistence, returning structured typed rejections so runaway or
 * oversized inputs fail safely before persisted state is mutated.
 *
 * Zero UI, zero DB, zero API routes. Physical board remains "needs real board".
 */
import { deepFreeze } from "../execution-protocol/contract";

export interface ResourceBudget {
  readonly maxProblemSize: number;
  readonly maxBatchWorkloads: number;
  readonly maxReceiptBytes: number;
  readonly maxPolicyBytes: number;
  readonly maxWallClockMs: number;
  readonly maxStoredReceiptsPerLedger: number;
}

export const DEFAULT_RESOURCE_BUDGET: ResourceBudget = Object.freeze({
  maxProblemSize: 100_000,
  maxBatchWorkloads: 64,
  maxReceiptBytes: 262_144,
  maxPolicyBytes: 4_194_304,
  maxWallClockMs: 60_000,
  maxStoredReceiptsPerLedger: 100_000,
});

export type ResourceRejectionCode =
  | "REJECTED_PROBLEM_SIZE_EXCEEDED"
  | "REJECTED_BATCH_LIMIT_EXCEEDED"
  | "REJECTED_PAYLOAD_BYTES_EXCEEDED"
  | "REJECTED_LEDGER_CAPACITY_EXCEEDED"
  | "REJECTED_WALL_CLOCK_EXCEEDED"
  | "REJECTED_INVALID_BUDGET_INPUT";

export type ResourceGuardPhase = "PRE_EXECUTION" | "PRE_PERSISTENCE";

export interface ResourceGuardOk {
  readonly ok: true;
  readonly code: "ALLOWED";
}

export interface ResourceGuardRejected {
  readonly ok: false;
  readonly code: ResourceRejectionCode;
  readonly phase: ResourceGuardPhase;
  readonly limitName: keyof ResourceBudget | "input";
  readonly limit: number;
  readonly observed: number;
  readonly reason: string;
}

export type ResourceGuardResult = ResourceGuardOk | ResourceGuardRejected;

const ALLOWED: ResourceGuardOk = Object.freeze({ ok: true, code: "ALLOWED" });

function reject(
  code: ResourceRejectionCode,
  phase: ResourceGuardPhase,
  limitName: keyof ResourceBudget | "input",
  limit: number,
  observed: number,
  reason: string
): ResourceGuardRejected {
  return deepFreeze({ ok: false as const, code, phase, limitName, limit, observed, reason });
}

export interface ResourceGuardInput {
  readonly phase: ResourceGuardPhase;
  /** Declared problem size (pre-execution). */
  readonly problemSize?: number;
  /** Number of workloads in the batch (pre-execution). */
  readonly batchSize?: number;
  /** Serialized receipt size in UTF-8 bytes (pre-persistence). */
  readonly receiptBytes?: number;
  /** Serialized policy snapshot size in UTF-8 bytes (pre-persistence). */
  readonly policyBytes?: number;
  /** Receipts already stored in the target ledger partition (pre-persistence). */
  readonly storedReceiptsInLedger?: number;
  /** Additional receipts about to be stored (pre-persistence). */
  readonly receiptsToAppend?: number;
  /** Measured wall-clock milliseconds (pre-persistence). */
  readonly wallClockMs?: number;
}

function validNumber(x: number | undefined): boolean {
  return x === undefined || (Number.isFinite(x) && x >= 0);
}

/**
 * Deterministic guard. Checks run in a fixed order so the same input always yields the same code:
 * problem size, batch size, receipt bytes, policy bytes, ledger capacity, wall clock.
 */
export function enforceResourceBudget(budget: ResourceBudget, input: ResourceGuardInput): ResourceGuardResult {
  const values = [input.problemSize, input.batchSize, input.receiptBytes, input.policyBytes, input.storedReceiptsInLedger, input.receiptsToAppend, input.wallClockMs];
  if (!values.every(validNumber)) {
    return reject("REJECTED_INVALID_BUDGET_INPUT", input.phase, "input", 0, Number.NaN, "resource guard inputs must be finite non-negative numbers");
  }
  if (input.problemSize !== undefined && input.problemSize > budget.maxProblemSize) {
    return reject("REJECTED_PROBLEM_SIZE_EXCEEDED", input.phase, "maxProblemSize", budget.maxProblemSize, input.problemSize, "declared problem size exceeds maxProblemSize");
  }
  if (input.batchSize !== undefined && input.batchSize > budget.maxBatchWorkloads) {
    return reject("REJECTED_BATCH_LIMIT_EXCEEDED", input.phase, "maxBatchWorkloads", budget.maxBatchWorkloads, input.batchSize, "batch workload count exceeds maxBatchWorkloads");
  }
  if (input.receiptBytes !== undefined && input.receiptBytes > budget.maxReceiptBytes) {
    return reject("REJECTED_PAYLOAD_BYTES_EXCEEDED", input.phase, "maxReceiptBytes", budget.maxReceiptBytes, input.receiptBytes, "serialized receipt exceeds maxReceiptBytes");
  }
  if (input.policyBytes !== undefined && input.policyBytes > budget.maxPolicyBytes) {
    return reject("REJECTED_PAYLOAD_BYTES_EXCEEDED", input.phase, "maxPolicyBytes", budget.maxPolicyBytes, input.policyBytes, "serialized policy snapshot exceeds maxPolicyBytes");
  }
  if (input.storedReceiptsInLedger !== undefined) {
    const after = input.storedReceiptsInLedger + (input.receiptsToAppend ?? 1);
    if (after > budget.maxStoredReceiptsPerLedger) {
      return reject("REJECTED_LEDGER_CAPACITY_EXCEEDED", input.phase, "maxStoredReceiptsPerLedger", budget.maxStoredReceiptsPerLedger, after, "ledger partition would exceed maxStoredReceiptsPerLedger");
    }
  }
  if (input.wallClockMs !== undefined && input.wallClockMs > budget.maxWallClockMs) {
    return reject("REJECTED_WALL_CLOCK_EXCEEDED", input.phase, "maxWallClockMs", budget.maxWallClockMs, input.wallClockMs, "measured wall clock exceeds maxWallClockMs");
  }
  return ALLOWED;
}

export function utf8Bytes(text: string): number {
  return new TextEncoder().encode(text).length;
}

export function normalizeBudget(partial?: Partial<ResourceBudget>): ResourceBudget {
  return Object.freeze({ ...DEFAULT_RESOURCE_BUDGET, ...(partial ?? {}) });
}
