/**
 * aethel.execution/1 — 9-stage protocol runner.
 *
 * Every run traverses DECLARE -> CHARACTERIZE -> SELECT -> EXECUTE -> VERIFY -> MEASURE -> COMMIT ->
 * GENERALIZE -> RECURSE in exact order; the stage trace records a hash of each stage envelope.
 */
import {
  EXECUTION_STAGES,
  STAGE_PLANES,
  deepFreeze,
  hashOf,
  type DeclaredWorkload,
  type ProviderClass,
  type StageTraceEntry,
} from "./contract";
import { characterizeWorkload, type WorkloadProfile } from "./characterizer";
import {
  coldBaselineStrategy,
  evaluateSubstrateGuard,
  executeStrategy,
  listStrategies,
  SubstrateBoundaryError,
  type AdapterExecution,
  type SubstrateGuardDecision,
} from "./adapter";
import { buildExecutionReceipt, type ExecutionReceipt } from "./receipt";
import type { WorkspaceASelfEngine } from "./workspace-a-self";

export type SelectionMode = "COLD_BASELINE" | "POLICY" | "EXPLICIT";

export interface ProtocolRunRequest {
  readonly declared: DeclaredWorkload;
  readonly round: number;
  readonly mode: SelectionMode;
  readonly explicitStrategyId?: string;
  /** Provider the caller asks to execute on (defaults to the declared provider class). */
  readonly requestedProviderClass?: ProviderClass;
  readonly engine: WorkspaceASelfEngine;
  /** When false, GENERALIZE/RECURSE record the stage but do not update the policy (exploration receipts are committed later in batch). */
  readonly updatePolicy?: boolean;
}

export interface ProtocolRunResult {
  readonly ok: boolean;
  readonly profile: WorkloadProfile | null;
  readonly receipt: ExecutionReceipt | null;
  readonly stageTrace: readonly StageTraceEntry[];
  readonly guard: SubstrateGuardDecision;
  readonly rejectionCode: string | null;
}

class StageLog {
  readonly entries: StageTraceEntry[] = [];
  record(stage: (typeof EXECUTION_STAGES)[number], envelope: unknown): void {
    const expected = EXECUTION_STAGES[this.entries.length];
    if (expected !== stage) throw new Error("stage order violation: expected " + expected + ", got " + stage);
    this.entries.push({ index: this.entries.length, stage, plane: STAGE_PLANES[stage], envelopeSha256: hashOf(envelope) });
  }
}

export function runExecutionProtocol(req: ProtocolRunRequest): ProtocolRunResult {
  const log = new StageLog();
  const declared = req.declared;
  const requested = req.requestedProviderClass ?? declared.providerClass;
  const claimed = declared.claimedAsLiveCustomerExecution === true;

  // 1 DECLARE
  log.record("DECLARE", { declared, round: req.round, mode: req.mode });

  // 2 CHARACTERIZE
  const profile = characterizeWorkload(declared);
  log.record("CHARACTERIZE", profile);

  // Substrate guard before SELECT/EXECUTE.
  const guard = evaluateSubstrateGuard(profile.providerClass, requested, claimed);
  if (declared.providerClass !== profile.providerClass) {
    return deepFreeze({ ok: false, profile, receipt: null, stageTrace: log.entries, guard, rejectionCode: "REJECTED_DECLARED_PROVIDER_CLASS_MISMATCH" });
  }
  if (!guard.allowed) {
    return deepFreeze({ ok: false, profile, receipt: null, stageTrace: log.entries, guard, rejectionCode: guard.code });
  }

  // 3 SELECT
  const candidates = listStrategies(profile).map((c) => c.strategyId);
  let strategyId: string;
  let selectionSource: string;
  if (req.mode === "EXPLICIT") {
    if (!req.explicitStrategyId || !candidates.includes(req.explicitStrategyId)) {
      throw new Error("explicit strategy not available: " + String(req.explicitStrategyId));
    }
    strategyId = req.explicitStrategyId;
    selectionSource = "EXPLICIT_EXPLORATION";
  } else if (req.mode === "COLD_BASELINE") {
    strategyId = coldBaselineStrategy(profile);
    selectionSource = "COLD_BASELINE";
  } else {
    const d = req.engine.select(profile.signature, profile.familyId, profile.objective, candidates, coldBaselineStrategy(profile));
    strategyId = d.strategyId;
    selectionSource = d.source;
  }
  log.record("SELECT", { strategyId, selectionSource, candidates });

  // 4 EXECUTE
  let execution: AdapterExecution;
  try {
    execution = executeStrategy(profile, strategyId, requested, claimed);
  } catch (err) {
    if (err instanceof SubstrateBoundaryError) {
      return deepFreeze({ ok: false, profile, receipt: null, stageTrace: log.entries, guard, rejectionCode: err.code });
    }
    throw err;
  }
  log.record("EXECUTE", { strategyId, outputSha256: execution.outputSha256, executedProviderClass: execution.executedProviderClass });

  // 5 VERIFY
  log.record("VERIFY", { verified: execution.verified, oracleSha256: execution.oracleSha256, outputSha256: execution.outputSha256, oracleDigest: execution.oracleDigest });

  // 6 MEASURE
  log.record("MEASURE", {
    verifiedUsefulOutcomes: execution.verifiedUsefulOutcomes,
    totalComputeCost: execution.totalComputeCost,
    verifiedUsefulOutcomesPerTotalComputeCost: execution.verifiedUsefulOutcomesPerTotalComputeCost,
    latencyMetric: execution.latencyMetric,
    communicationOverhead: execution.communicationOverhead,
  });

  // 7 COMMIT: the trace entries for COMMIT, GENERALIZE and RECURSE hash their stage envelopes
  // (which never include the trace itself), so the full 9-stage trace is known before sealing.
  log.record("COMMIT", { workloadId: profile.workloadId, strategyId, verified: execution.verified, outputSha256: execution.outputSha256 });
  const policyBefore = req.engine.policySha256();
  const updatesPolicy = req.updatePolicy !== false;
  log.record("GENERALIZE", { policyBefore, updatesPolicy });
  log.record("RECURSE", { policyBefore, updatesPolicy, rule: "only verified sealed committed receipts update the policy" });

  const receipt = buildExecutionReceipt({ profile, execution, selectionSource, round: req.round, stageTrace: log.entries });
  if (updatesPolicy) req.engine.commitGeneralizeRecurse([receipt]);

  return deepFreeze({ ok: true, profile, receipt, stageTrace: log.entries, guard, rejectionCode: null });
}
