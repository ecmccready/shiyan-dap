/**
 * aethel.convergence/1 — Unified software-native CPU execution loop.
 *
 * Pipeline: select arm -> execute on real CPU -> BarrierNode verify -> update cross-workload memory -> emit immutable trace.
 * Supports both hosted CPU and customer-hosted BYOB CPU provenance tags while keeping zero DB or API coupling.
 */
import { hashOf, sha256Typed } from "../aethel-v1/sha256";
import {
  FAMILIES,
  armOf,
  type FamilyId,
  type LeafSpec,
  type SortDistribution,
  type WorkloadInput,
} from "../aethel-v1/workloads";
import { verifyWithBarrierNode, type BarrierVerificationResult } from "./barrier-node";
import { selectExecutionArm, type ArmDecision, type DecisionPolicy } from "./decision-engine";
import { CrossWorkloadMemory } from "./memory";

const round3 = (x: number): number => Math.round(x * 1000) / 1000;
const round6 = (x: number): number => Math.round(x * 1e6) / 1e6;

function nowMs(): number {
  if (typeof globalThis.performance !== "undefined" && typeof globalThis.performance.now === "function") {
    return globalThis.performance.now();
  }
  return Date.now();
}

function hashWorkloadInput(input: WorkloadInput): string {
  switch (input.kind) {
    case "matrix-pair":
      return hashOf({ kind: input.kind, n: input.n, a: sha256Typed(input.a), b: sha256Typed(input.b) });
    case "matrix":
      return hashOf({ kind: input.kind, n: input.n, a: sha256Typed(input.a) });
    case "vector":
      return hashOf({ kind: input.kind, data: sha256Typed(input.data) });
    case "poly-pair":
      return hashOf({ kind: input.kind, a: sha256Typed(input.a), b: sha256Typed(input.b) });
    case "poly":
      return hashOf({ kind: input.kind, a: sha256Typed(input.a) });
  }
}

export type ExecutionSubstrate = "cpu-hosted" | "cpu-byob";

export type ConvergenceStepRequest = {
  readonly stepIndex: number;
  readonly tenantId: string;
  readonly substrate: ExecutionSubstrate;
  readonly leaf: LeafSpec;
  readonly memory: CrossWorkloadMemory;
  readonly policy?: Partial<DecisionPolicy>;
  readonly explicitArmId?: string;
  readonly prevTraceHash: string;
  /** Optional deterministic timing override for offline replay / determinism checks only. */
  readonly deterministicCpuMsOverride?: number;
};

export type ConvergenceTraceEntry = {
  readonly stepIndex: number;
  readonly tenantId: string;
  readonly substrate: ExecutionSubstrate;
  readonly family: FamilyId;
  readonly size: number;
  readonly seed: number;
  readonly distribution: SortDistribution | null;
  readonly inputSha256: string;
  readonly outputSha256: string;
  readonly decision: ArmDecision;
  readonly barrier: BarrierVerificationResult;
  readonly executionCpuMs: number;
  readonly totalStepCpuMs: number;
  readonly verifiedOutcome: 0 | 1;
  readonly prevTraceHash: string;
  readonly traceEntryHash: string;
};

export type ConvergenceBatchSummary = {
  readonly totalRuns: number;
  readonly verifiedRuns: number;
  readonly rejectedRuns: number;
  readonly verifiedRate: number;
  readonly totalExecutionCpuMs: number;
  readonly totalVerificationCpuMs: number;
  readonly totalComputeCostMs: number;
  readonly verifiedOutcomesPerCpuMs: number;
  readonly verifiedOutcomesPerCpuSec: number;
  readonly armSelectionCounts: Readonly<Record<string, number>>;
  readonly finalTraceHash: string;
};

export const GENESIS_TRACE_HASH = "0".repeat(64);

export function runConvergenceStep(req: ConvergenceStepRequest): ConvergenceTraceEntry {
  const spec = FAMILIES[req.leaf.family];
  const input = spec.generate(req.leaf);
  const inputSha256 = hashWorkloadInput(input);

  const decision = selectExecutionArm({
    tenantId: req.tenantId,
    family: req.leaf.family,
    size: req.leaf.size,
    distribution: req.leaf.distribution,
    memory: req.memory,
    policy: req.policy,
    explicitArmId: req.explicitArmId,
  });

  const arm = armOf(req.leaf.family, decision.selectedArmId);
  if (!arm) {
    throw new Error(`Selected arm "${decision.selectedArmId}" missing for family "${req.leaf.family}"`);
  }

  const tExec0 = nowMs();
  const output = arm.run(input);
  const measuredExecMs = round3(Math.max(0.001, nowMs() - tExec0));
  const executionCpuMs = req.deterministicCpuMsOverride ?? measuredExecMs;

  const barrier = verifyWithBarrierNode({
    family: req.leaf.family,
    size: req.leaf.size,
    input,
    candidateOutput: output,
    certificateSeed: req.leaf.seed + req.stepIndex * 13 + 5,
  });

  const verificationMs = req.deterministicCpuMsOverride !== undefined ? 0 : barrier.verificationCpuMs;
  const totalStepCpuMs = round3(executionCpuMs + verificationMs);
  const verifiedOutcome: 0 | 1 = barrier.verified ? 1 : 0;

  req.memory.recordObservation({
    tenantId: req.tenantId,
    family: req.leaf.family,
    size: req.leaf.size,
    distribution: req.leaf.distribution,
    armId: decision.selectedArmId,
    verified: barrier.verified,
    cpuMs: executionCpuMs,
    outputSha256: barrier.outputSha256,
  });

  const canonicalEntry = {
    stepIndex: req.stepIndex,
    tenantId: req.tenantId,
    substrate: req.substrate,
    family: req.leaf.family,
    size: req.leaf.size,
    seed: req.leaf.seed,
    distribution: req.leaf.distribution ?? null,
    inputSha256,
    outputSha256: barrier.outputSha256,
    decisionHash: decision.decisionHash,
    selectedArmId: decision.selectedArmId,
    decisionReason: decision.reason,
    verifiedOutcome,
    failureReason: barrier.failureReason,
    prevTraceHash: req.prevTraceHash,
  };

  const traceEntryHash = hashOf(canonicalEntry);

  return {
    stepIndex: req.stepIndex,
    tenantId: req.tenantId,
    substrate: req.substrate,
    family: req.leaf.family,
    size: req.leaf.size,
    seed: req.leaf.seed,
    distribution: req.leaf.distribution ?? null,
    inputSha256,
    outputSha256: barrier.outputSha256,
    decision,
    barrier,
    executionCpuMs,
    totalStepCpuMs,
    verifiedOutcome,
    prevTraceHash: req.prevTraceHash,
    traceEntryHash,
  };
}

export function runConvergenceBatch(params: {
  readonly tenantId: string;
  readonly substrate: ExecutionSubstrate;
  readonly leaves: readonly LeafSpec[];
  readonly memory: CrossWorkloadMemory;
  readonly policy?: Partial<DecisionPolicy>;
  readonly explicitArmByFamily?: Readonly<Partial<Record<FamilyId, string>>>;
  readonly deterministicCpuMsByArm?: Readonly<Record<string, number>>;
}): { readonly entries: readonly ConvergenceTraceEntry[]; readonly summary: ConvergenceBatchSummary } {
  const entries: ConvergenceTraceEntry[] = [];
  let prevHash = GENESIS_TRACE_HASH;

  for (let i = 0; i < params.leaves.length; i += 1) {
    const leaf = params.leaves[i];
    const explicitArmId = params.explicitArmByFamily?.[leaf.family];

    let deterministicOverride: number | undefined;
    if (params.deterministicCpuMsByArm) {
      const previewDecision = selectExecutionArm({
        tenantId: params.tenantId,
        family: leaf.family,
        size: leaf.size,
        distribution: leaf.distribution,
        memory: params.memory,
        policy: params.policy,
        explicitArmId,
      });
      deterministicOverride = params.deterministicCpuMsByArm[previewDecision.selectedArmId];
    }

    const entry = runConvergenceStep({
      stepIndex: i,
      tenantId: params.tenantId,
      substrate: params.substrate,
      leaf,
      memory: params.memory,
      policy: params.policy,
      explicitArmId,
      prevTraceHash: prevHash,
      deterministicCpuMsOverride: deterministicOverride,
    });
    entries.push(entry);
    prevHash = entry.traceEntryHash;
  }

  return {
    entries,
    summary: summarizeConvergenceBatch(entries),
  };
}

export function summarizeConvergenceBatch(entries: readonly ConvergenceTraceEntry[]): ConvergenceBatchSummary {
  let verifiedRuns = 0;
  let rejectedRuns = 0;
  let totalExecutionCpuMs = 0;
  let totalVerificationCpuMs = 0;
  const armSelectionCounts: Record<string, number> = {};

  for (const e of entries) {
    if (e.verifiedOutcome === 1) verifiedRuns += 1;
    else rejectedRuns += 1;
    totalExecutionCpuMs += e.executionCpuMs;
    totalVerificationCpuMs += e.barrier.verificationCpuMs;
    armSelectionCounts[e.decision.selectedArmId] = (armSelectionCounts[e.decision.selectedArmId] ?? 0) + 1;
  }

  const totalRuns = entries.length;
  const totalComputeCostMs = round3(totalExecutionCpuMs);
  const safeCostMs = Math.max(totalComputeCostMs, 0.001);
  const finalTraceHash = entries.length > 0 ? entries[entries.length - 1].traceEntryHash : GENESIS_TRACE_HASH;

  return {
    totalRuns,
    verifiedRuns,
    rejectedRuns,
    verifiedRate: totalRuns > 0 ? round6(verifiedRuns / totalRuns) : 0,
    totalExecutionCpuMs: round3(totalExecutionCpuMs),
    totalVerificationCpuMs: round3(totalVerificationCpuMs),
    totalComputeCostMs,
    verifiedOutcomesPerCpuMs: round6(verifiedRuns / safeCostMs),
    verifiedOutcomesPerCpuSec: round3((verifiedRuns * 1000) / safeCostMs),
    armSelectionCounts,
    finalTraceHash,
  };
}
