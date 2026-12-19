/**
 * aethel.execution/1 — Evidence/Protocol Plane C (VERIFY -> MEASURE -> COMMIT).
 *
 * Produces a canonical, deeply frozen, SHA-256-sealed ExecutionReceipt for every committed run.
 * receiptSha256 covers the deterministic payload only; honest wall-clock telemetry is carried in the
 * receipt but excluded from the deterministic hash.
 */
import {
  EXECUTION_PROTOCOL_VERSION,
  EXECUTION_STAGES,
  HARDWARE_BOUNDARY,
  SUBSTRATE_DESCRIPTORS,
  deepFreeze,
  hashOf,
  round6,
  type ExecutionFamilyId,
  type ExecutionObjective,
  type HardwareBoundary,
  type ProviderClass,
  type StageTraceEntry,
} from "./contract";
import type { WorkloadProfile } from "./characterizer";
import type { AdapterExecution } from "./adapter";

export interface ExecutionReceipt {
  readonly schema: typeof EXECUTION_PROTOCOL_VERSION;
  readonly receiptId: string;
  readonly workloadId: string;
  readonly familyId: ExecutionFamilyId;
  readonly providerClass: ProviderClass;
  readonly objective: ExecutionObjective;
  readonly workloadSignature: string;
  readonly profileSha256: string;
  readonly selectedStrategyId: string;
  readonly selectionSource: string;
  readonly round: number;
  readonly stageTrace: readonly StageTraceEntry[];
  readonly verified: boolean;
  readonly oracleSha256: string;
  readonly oracleDigest: string;
  readonly outputSha256: string;
  readonly verifiedUsefulOutcomes: number;
  readonly totalComputeCost: number;
  readonly computeCostUnit: string;
  readonly verifiedUsefulOutcomesPerTotalComputeCost: number;
  readonly latencyMetric: number;
  readonly latencyUnit: string;
  readonly communicationOverhead: number;
  readonly liveCustomerEligible: boolean;
  readonly researchEvidenceOnly: boolean;
  readonly hardwareBoundary: HardwareBoundary;
  readonly executionDetail: Readonly<Record<string, string | number | boolean | null>>;
  readonly telemetry: { readonly wallClockMs: number; readonly note: string };
  readonly receiptSha256: string;
}

export function deterministicReceiptPayload(receipt: Omit<ExecutionReceipt, "receiptSha256" | "telemetry"> | ExecutionReceipt): Record<string, unknown> {
  const out: Record<string, unknown> = {};
  for (const key of Object.keys(receipt)) {
    if (key === "telemetry" || key === "receiptSha256") continue;
    out[key] = (receipt as unknown as Record<string, unknown>)[key];
  }
  return out;
}

export function computeReceiptSha256(receipt: Omit<ExecutionReceipt, "receiptSha256" | "telemetry"> | ExecutionReceipt): string {
  return hashOf(deterministicReceiptPayload(receipt));
}

export function stageTraceIsCanonical(trace: readonly StageTraceEntry[]): boolean {
  if (trace.length !== EXECUTION_STAGES.length) return false;
  return trace.every((e, i) => e.index === i && e.stage === EXECUTION_STAGES[i]);
}

export function buildExecutionReceipt(args: {
  readonly profile: WorkloadProfile;
  readonly execution: AdapterExecution;
  readonly selectionSource: string;
  readonly round: number;
  readonly stageTrace: readonly StageTraceEntry[];
}): ExecutionReceipt {
  const { profile, execution } = args;
  const descriptor = SUBSTRATE_DESCRIPTORS[profile.providerClass];
  const core = {
    schema: EXECUTION_PROTOCOL_VERSION,
    receiptId: "rcpt-" + hashOf({ w: profile.workloadId, s: execution.strategyId, r: args.round, p: profile.profileSha256 }).slice(0, 24),
    workloadId: profile.workloadId,
    familyId: profile.familyId,
    providerClass: profile.providerClass,
    objective: profile.objective,
    workloadSignature: profile.signature,
    profileSha256: profile.profileSha256,
    selectedStrategyId: execution.strategyId,
    selectionSource: args.selectionSource,
    round: args.round,
    stageTrace: args.stageTrace,
    verified: execution.verified,
    oracleSha256: execution.oracleSha256,
    oracleDigest: execution.oracleDigest,
    outputSha256: execution.outputSha256,
    verifiedUsefulOutcomes: execution.verifiedUsefulOutcomes,
    totalComputeCost: execution.totalComputeCost,
    computeCostUnit: execution.computeCostUnit,
    verifiedUsefulOutcomesPerTotalComputeCost: round6(execution.verifiedUsefulOutcomesPerTotalComputeCost),
    latencyMetric: execution.latencyMetric,
    latencyUnit: execution.latencyUnit,
    communicationOverhead: execution.communicationOverhead,
    liveCustomerEligible: descriptor.liveCustomerEligible,
    researchEvidenceOnly: descriptor.researchEvidenceOnly,
    hardwareBoundary: HARDWARE_BOUNDARY,
    executionDetail: execution.detail,
  };
  const receiptSha256 = computeReceiptSha256(core);
  return deepFreeze({
    ...core,
    telemetry: { wallClockMs: execution.wallClockMs, note: "wall-clock telemetry recorded honestly; excluded from receiptSha256" },
    receiptSha256,
  });
}

export function verifyReceiptSeal(receipt: ExecutionReceipt): boolean {
  return computeReceiptSha256(receipt) === receipt.receiptSha256 && stageTraceIsCanonical(receipt.stageTrace);
}
