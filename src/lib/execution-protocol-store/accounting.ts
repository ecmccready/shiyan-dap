/**
 * aethel.execution-store/1 - strict accounting with separate certification summaries (M173).
 *
 * Two strictly separated ledgers:
 *   CPU_LIVE                          customer execution ledger (live customer execution on CPU).
 *   VIRTUAL_RESEARCH_SIMULATION_ONLY  research ledger, evidence only, liveCustomerEligible = false.
 *
 * A VIRTUAL_RESEARCH_SIMULATION_ONLY receipt can never enter the CPU_LIVE ledger and vice versa.
 * Cost totals use the deterministic cost recorded in each receipt; wall-clock telemetry is summarized
 * separately and excluded from every ledger seal.
 */
import {
  CPU_FAMILY_IDS,
  HARDWARE_BOUNDARY,
  VIRTUAL_FAMILY_IDS,
  deepFreeze,
  hashOf,
  round6,
  type CpuFamilyId,
  type HardwareBoundary,
  type ProviderClass,
  type VirtualFamilyId,
} from "../execution-protocol/contract";
import { verifyReceiptSeal, type ExecutionReceipt } from "../execution-protocol/receipt";

export const EXECUTION_STORE_VERSION = "aethel.execution-store/1" as const;
export const CPU_LIVE_LEDGER_SCHEMA = "aethel.execution-store-cpu-live-ledger/1" as const;
export const VIRTUAL_RESEARCH_LEDGER_SCHEMA = "aethel.execution-store-virtual-research-ledger/1" as const;

export class LedgerSeparationError extends Error {
  readonly code: string;
  constructor(code: string, message: string) {
    super(message);
    this.code = code;
    this.name = "LedgerSeparationError";
  }
}

export interface WallClockTelemetrySummary {
  readonly receiptCount: number;
  readonly totalWallClockMs: number;
  readonly maxWallClockMs: number;
  readonly note: string;
}

export interface CpuFamilyLedgerRow {
  readonly familyId: CpuFamilyId;
  readonly verifiedRuns: number;
  readonly unverifiedRuns: number;
  readonly verifiedUsefulOutcomes: number;
  readonly totalComputeCost: number;
  readonly verifiedUsefulOutcomesPerTotalComputeCost: number;
  readonly strategiesUsed: readonly string[];
}

export interface CpuLiveLedgerCertification {
  readonly schema: typeof CPU_LIVE_LEDGER_SCHEMA;
  readonly storeVersion: typeof EXECUTION_STORE_VERSION;
  readonly providerClass: "CPU_LIVE";
  readonly liveCustomerEligible: true;
  readonly totalReceipts: number;
  readonly verifiedRuns: number;
  readonly rejectedOrUnverifiedRuns: number;
  readonly totalVerifiedUsefulOutcomes: number;
  readonly totalComputeCost: number;
  readonly computeCostUnit: "deterministic_operation_cost";
  readonly verifiedUsefulOutcomesPerTotalComputeCost: number;
  readonly perFamily: readonly CpuFamilyLedgerRow[];
  readonly receiptSha256s: readonly string[];
  readonly hardwareBoundary: HardwareBoundary;
  readonly wallClockTelemetry: WallClockTelemetrySummary;
  readonly ledgerSha256: string;
}

export interface VirtualFamilyLedgerRow {
  readonly familyId: VirtualFamilyId;
  readonly verifiedRuns: number;
  readonly unverifiedRuns: number;
  readonly verifiedUsefulOutcomes: number;
  readonly totalCycleCost: number;
  readonly verifiedUsefulOutcomesPerTotalComputeCost: number;
}

export interface VirtualResearchLedgerCertification {
  readonly schema: typeof VIRTUAL_RESEARCH_LEDGER_SCHEMA;
  readonly storeVersion: typeof EXECUTION_STORE_VERSION;
  readonly providerClass: "VIRTUAL_RESEARCH_SIMULATION_ONLY";
  readonly liveCustomerEligible: false;
  readonly researchEvidenceOnly: true;
  readonly physicalHardwareExcludedFromAcceptance: true;
  readonly physicalBoardStatus: "needs real board";
  readonly totalReceipts: number;
  readonly verifiedRuns: number;
  readonly rejectedOrUnverifiedRuns: number;
  readonly totalVerifiedUsefulOutcomes: number;
  readonly totalCycleCost: number;
  readonly computeCostUnit: "deterministic_cycle_cost";
  readonly verifiedUsefulOutcomesPerTotalComputeCost: number;
  readonly perFamily: readonly VirtualFamilyLedgerRow[];
  readonly receiptSha256s: readonly string[];
  readonly hardwareBoundary: HardwareBoundary;
  readonly wallClockTelemetry: WallClockTelemetrySummary;
  readonly ledgerSha256: string;
}

export type LedgerCertification = CpuLiveLedgerCertification | VirtualResearchLedgerCertification;

const TELEMETRY_NOTE = "wall-clock telemetry summarized honestly; excluded from ledgerSha256";

function ratio(outcomes: number, cost: number): number {
  return cost <= 0 ? 0 : round6(outcomes / cost);
}

function round3(x: number): number {
  return Math.round(x * 1e3) / 1e3;
}

function telemetryOf(receipts: readonly ExecutionReceipt[]): WallClockTelemetrySummary {
  let total = 0;
  let max = 0;
  for (const r of receipts) {
    const ms = Number.isFinite(r.telemetry.wallClockMs) ? r.telemetry.wallClockMs : 0;
    total += ms;
    if (ms > max) max = ms;
  }
  return { receiptCount: receipts.length, totalWallClockMs: round3(total), maxWallClockMs: round3(max), note: TELEMETRY_NOTE };
}

/** Assert every receipt belongs to the requested partition, is sealed, and carries consistent substrate tags. */
export function assertLedgerPartition(providerClass: ProviderClass, receipts: readonly ExecutionReceipt[]): void {
  for (const r of receipts) {
    if (r.providerClass !== providerClass) {
      throw new LedgerSeparationError(
        "REJECTED_CROSS_LEDGER_CONTAMINATION",
        "receipt " + r.receiptId + " (" + r.providerClass + ") cannot enter the " + providerClass + " ledger"
      );
    }
    if (!verifyReceiptSeal(r)) {
      throw new LedgerSeparationError("REJECTED_RECEIPT_SEAL_MISMATCH", "receipt " + r.receiptId + " failed SHA-256 seal verification");
    }
    if (providerClass === "VIRTUAL_RESEARCH_SIMULATION_ONLY" && (r.liveCustomerEligible !== false || r.researchEvidenceOnly !== true)) {
      throw new LedgerSeparationError("REJECTED_VIRTUAL_RESEARCH_CLAIMED_AS_LIVE_CUSTOMER_EXECUTION", "virtual research receipt " + r.receiptId + " carries live-customer tags");
    }
    if (providerClass === "CPU_LIVE" && r.liveCustomerEligible !== true) {
      throw new LedgerSeparationError("REJECTED_CPU_RECEIPT_NOT_LIVE_ELIGIBLE", "CPU receipt " + r.receiptId + " is not tagged live-customer eligible");
    }
  }
}

function sealLedger<T extends Record<string, unknown>>(core: T): string {
  const payload: Record<string, unknown> = {};
  for (const k of Object.keys(core)) {
    if (k === "wallClockTelemetry" || k === "ledgerSha256") continue;
    payload[k] = core[k];
  }
  return hashOf(payload);
}

export function buildCpuLiveLedger(receipts: readonly ExecutionReceipt[]): CpuLiveLedgerCertification {
  assertLedgerPartition("CPU_LIVE", receipts);
  const perFamily: CpuFamilyLedgerRow[] = CPU_FAMILY_IDS.map((familyId) => {
    const rows = receipts.filter((r) => r.familyId === familyId);
    const verified = rows.filter((r) => r.verified);
    const outcomes = verified.reduce((a, r) => a + r.verifiedUsefulOutcomes, 0);
    const cost = verified.reduce((a, r) => a + r.totalComputeCost, 0);
    return {
      familyId,
      verifiedRuns: verified.length,
      unverifiedRuns: rows.length - verified.length,
      verifiedUsefulOutcomes: outcomes,
      totalComputeCost: cost,
      verifiedUsefulOutcomesPerTotalComputeCost: ratio(outcomes, cost),
      strategiesUsed: [...new Set(rows.map((r) => r.selectedStrategyId))].sort(),
    };
  });
  const verifiedRuns = receipts.filter((r) => r.verified).length;
  const totalVerifiedUsefulOutcomes = receipts.filter((r) => r.verified).reduce((a, r) => a + r.verifiedUsefulOutcomes, 0);
  const totalComputeCost = receipts.filter((r) => r.verified).reduce((a, r) => a + r.totalComputeCost, 0);
  const core = {
    schema: CPU_LIVE_LEDGER_SCHEMA,
    storeVersion: EXECUTION_STORE_VERSION,
    providerClass: "CPU_LIVE" as const,
    liveCustomerEligible: true as const,
    totalReceipts: receipts.length,
    verifiedRuns,
    rejectedOrUnverifiedRuns: receipts.length - verifiedRuns,
    totalVerifiedUsefulOutcomes,
    totalComputeCost,
    computeCostUnit: "deterministic_operation_cost" as const,
    verifiedUsefulOutcomesPerTotalComputeCost: ratio(totalVerifiedUsefulOutcomes, totalComputeCost),
    perFamily,
    receiptSha256s: receipts.map((r) => r.receiptSha256),
    hardwareBoundary: HARDWARE_BOUNDARY,
  };
  return deepFreeze({ ...core, wallClockTelemetry: telemetryOf(receipts), ledgerSha256: sealLedger(core) });
}

export function buildVirtualResearchLedger(receipts: readonly ExecutionReceipt[]): VirtualResearchLedgerCertification {
  assertLedgerPartition("VIRTUAL_RESEARCH_SIMULATION_ONLY", receipts);
  const perFamily: VirtualFamilyLedgerRow[] = VIRTUAL_FAMILY_IDS.map((familyId) => {
    const rows = receipts.filter((r) => r.familyId === familyId);
    const verified = rows.filter((r) => r.verified);
    const outcomes = verified.reduce((a, r) => a + r.verifiedUsefulOutcomes, 0);
    const cost = verified.reduce((a, r) => a + r.totalComputeCost, 0);
    return {
      familyId,
      verifiedRuns: verified.length,
      unverifiedRuns: rows.length - verified.length,
      verifiedUsefulOutcomes: outcomes,
      totalCycleCost: cost,
      verifiedUsefulOutcomesPerTotalComputeCost: ratio(outcomes, cost),
    };
  });
  const verified = receipts.filter((r) => r.verified);
  const verifiedRuns = verified.length;
  const totalVerifiedUsefulOutcomes = verified.reduce((a, r) => a + r.verifiedUsefulOutcomes, 0);
  const totalCycleCost = verified.reduce((a, r) => a + r.totalComputeCost, 0);
  const core = {
    schema: VIRTUAL_RESEARCH_LEDGER_SCHEMA,
    storeVersion: EXECUTION_STORE_VERSION,
    providerClass: "VIRTUAL_RESEARCH_SIMULATION_ONLY" as const,
    liveCustomerEligible: false as const,
    researchEvidenceOnly: true as const,
    physicalHardwareExcludedFromAcceptance: true as const,
    physicalBoardStatus: "needs real board" as const,
    totalReceipts: receipts.length,
    verifiedRuns,
    rejectedOrUnverifiedRuns: receipts.length - verifiedRuns,
    totalVerifiedUsefulOutcomes,
    totalCycleCost,
    computeCostUnit: "deterministic_cycle_cost" as const,
    verifiedUsefulOutcomesPerTotalComputeCost: ratio(totalVerifiedUsefulOutcomes, totalCycleCost),
    perFamily,
    receiptSha256s: receipts.map((r) => r.receiptSha256),
    hardwareBoundary: HARDWARE_BOUNDARY,
  };
  return deepFreeze({ ...core, wallClockTelemetry: telemetryOf(receipts), ledgerSha256: sealLedger(core) });
}

export function verifyLedgerSeal(ledger: LedgerCertification): boolean {
  return sealLedger(ledger as unknown as Record<string, unknown>) === ledger.ledgerSha256;
}

/** Partition a mixed receipt list into the two ledgers (used only for verification reporting). */
export function partitionReceipts(receipts: readonly ExecutionReceipt[]): {
  readonly cpu: readonly ExecutionReceipt[];
  readonly virtual: readonly ExecutionReceipt[];
} {
  return {
    cpu: receipts.filter((r) => r.providerClass === "CPU_LIVE"),
    virtual: receipts.filter((r) => r.providerClass === "VIRTUAL_RESEARCH_SIMULATION_ONLY"),
  };
}
