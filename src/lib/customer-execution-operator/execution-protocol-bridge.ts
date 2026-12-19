/**
 * M173 - additive operator protocol bridge (aethel.execution-store/1).
 *
 * Zero-UI, zero-sealed-edit operational entry point tying together the M172 WorkspaceASelfEngine,
 * an ExecutionProtocolRepository, and a ResourceBudget:
 *   executeCustomerWorkload        strictly CPU_LIVE, resource-bounded, full 9-stage aethel.execution/1
 *                                  loop, atomic persistence of the sealed receipt and updated policy.
 *   executeVirtualResearchWorkload strictly VIRTUAL_RESEARCH_SIMULATION_ONLY (liveCustomerEligible=false),
 *                                  persisted in the separate research ledger, never customer accounting.
 *   coldRestartFromRepository      hydrates a brand-new bridge + engine only from persisted storage.
 *   getOperationalSnapshot         two separate sealed ledger certifications + policySha256 + boundary.
 *
 * CPU is the sole live customer execution substrate; virtual research is SIMULATION_ONLY;
 * physical board remains "needs real board".
 */
import {
  HARDWARE_BOUNDARY,
  deepFreeze,
  isCpuFamilyId,
  isVirtualFamilyId,
  type DeclaredWorkload,
  type HardwareBoundary,
  type ProviderClass,
} from "../execution-protocol/contract";
import { characterizeWorkload } from "../execution-protocol/characterizer";
import { listStrategies } from "../execution-protocol/adapter";
import { runExecutionProtocol, type SelectionMode } from "../execution-protocol/protocol";
import { stageTraceIsCanonical, verifyReceiptSeal, type ExecutionReceipt } from "../execution-protocol/receipt";
import { WorkspaceASelfEngine } from "../execution-protocol/workspace-a-self";
import {
  verifyLedgerSeal,
  type CpuLiveLedgerCertification,
  type LedgerCertification,
  type VirtualResearchLedgerCertification,
} from "../execution-protocol-store/accounting";
import {
  ExecutionStoreError,
  type AppendReceiptResult,
  type ExecutionProtocolRepository,
} from "../execution-protocol-store/repository";
import {
  enforceResourceBudget,
  normalizeBudget,
  utf8Bytes,
  type ResourceBudget,
  type ResourceGuardRejected,
} from "../execution-protocol-store/limits";

export interface OperatorWorkloadInput {
  readonly declared: DeclaredWorkload;
  readonly round: number;
  /** Defaults to POLICY (Workspace A self() selection, falling back to cold baseline). */
  readonly mode?: SelectionMode;
  readonly explicitStrategyId?: string;
  /** When false the receipt is persisted but the policy is not updated (exploration receipts). */
  readonly updatePolicy?: boolean;
  readonly requestedProviderClass?: ProviderClass;
  /** Number of workloads in the caller's batch (for maxBatchWorkloads enforcement). */
  readonly batchSize?: number;
}

export type OperatorRejectionCode =
  | "REJECTED_PROVIDER_CLASS_NOT_CPU_LIVE"
  | "REJECTED_PROVIDER_CLASS_NOT_VIRTUAL_RESEARCH"
  | "REJECTED_PROTOCOL_RUN"
  | "REJECTED_RECEIPT_SEAL_MISMATCH"
  | "REJECTED_PERSISTENCE"
  | "REJECTED_STORAGE_TAMPER_DETECTED";

export interface OperatorExecutionAccepted {
  readonly ok: true;
  readonly receipt: ExecutionReceipt;
  readonly stageTraceCanonical: boolean;
  readonly persistence: AppendReceiptResult;
  readonly policySha256: string;
  readonly policySequence: number | null;
  readonly ledger: LedgerCertification;
}

export interface OperatorExecutionRejected {
  readonly ok: false;
  readonly code: string;
  readonly reason: string;
  readonly resourceRejection: ResourceGuardRejected | null;
  readonly persistedStateMutated: false;
}

export type OperatorExecutionResult = OperatorExecutionAccepted | OperatorExecutionRejected;

export interface OperatorExplorationResult {
  readonly ok: boolean;
  readonly baseline: OperatorExecutionResult | null;
  readonly explored: readonly OperatorExecutionResult[];
  readonly committedToPolicy: number;
  readonly policySha256: string;
  readonly code: string | null;
}

export interface OperationalSnapshot {
  readonly cpuLiveCert: CpuLiveLedgerCertification;
  readonly virtualResearchCert: VirtualResearchLedgerCertification;
  readonly policySha256: string;
  readonly policySequence: number | null;
  readonly ledgerSealsValid: boolean;
  readonly hardwareBoundary: HardwareBoundary;
  readonly soleLiveSubstrate: "CPU";
  readonly virtualSiliconMode: "SIMULATION_ONLY";
  readonly physicalBoardStatus: "needs real board";
}

function rejected(code: string, reason: string, resourceRejection: ResourceGuardRejected | null = null): OperatorExecutionRejected {
  return deepFreeze({ ok: false as const, code, reason, resourceRejection, persistedStateMutated: false as const });
}

export class OperatorExecutionBridge {
  readonly repository: ExecutionProtocolRepository;
  readonly budget: ResourceBudget;
  private engine: WorkspaceASelfEngine;

  private constructor(repository: ExecutionProtocolRepository, budget: ResourceBudget, engine: WorkspaceASelfEngine) {
    this.repository = repository;
    this.budget = budget;
    this.engine = engine;
  }

  /** Fresh bridge with an empty Workspace A policy. */
  static create(repository: ExecutionProtocolRepository, budget?: Partial<ResourceBudget>): OperatorExecutionBridge {
    return new OperatorExecutionBridge(repository, normalizeBudget(budget), new WorkspaceASelfEngine());
  }

  /**
   * Cold restart: a brand-new bridge and Workspace A engine hydrated exclusively from persisted
   * storage. Tampered storage raises ExecutionStoreError and the restart is refused.
   */
  static async coldRestartFromRepository(repository: ExecutionProtocolRepository, budget?: Partial<ResourceBudget>): Promise<OperatorExecutionBridge> {
    // Reading both ledgers re-verifies every stored receipt seal.
    await repository.listReceipts({ providerClass: "CPU_LIVE" });
    await repository.listReceipts({ providerClass: "VIRTUAL_RESEARCH_SIMULATION_ONLY" });
    const latest = await repository.loadLatestPolicySnapshot();
    const engine = latest ? WorkspaceASelfEngine.coldRestart(latest.serializedPolicy) : new WorkspaceASelfEngine();
    return new OperatorExecutionBridge(repository, normalizeBudget(budget), engine);
  }

  policySha256(): string {
    return this.engine.policySha256();
  }

  engineRef(): WorkspaceASelfEngine {
    return this.engine;
  }

  async executeCustomerWorkload(input: OperatorWorkloadInput): Promise<OperatorExecutionResult> {
    if (input.declared.providerClass !== "CPU_LIVE" || !isCpuFamilyId(input.declared.familyId)) {
      return rejected("REJECTED_PROVIDER_CLASS_NOT_CPU_LIVE", "executeCustomerWorkload accepts only CPU_LIVE customer workloads");
    }
    return this.execute(input, "CPU_LIVE");
  }

  async executeVirtualResearchWorkload(input: OperatorWorkloadInput): Promise<OperatorExecutionResult> {
    if (input.declared.providerClass !== "VIRTUAL_RESEARCH_SIMULATION_ONLY" || !isVirtualFamilyId(input.declared.familyId)) {
      return rejected("REJECTED_PROVIDER_CLASS_NOT_VIRTUAL_RESEARCH", "executeVirtualResearchWorkload accepts only VIRTUAL_RESEARCH_SIMULATION_ONLY research workloads");
    }
    if (input.declared.claimedAsLiveCustomerExecution === true) {
      return rejected("REJECTED_VIRTUAL_RESEARCH_CLAIMED_AS_LIVE_CUSTOMER_EXECUTION", "virtual research output is evidence-only and cannot be claimed as live customer execution");
    }
    return this.execute(input, "VIRTUAL_RESEARCH_SIMULATION_ONLY");
  }

  /**
   * Round-style exploration for one workload: cold baseline plus every candidate strategy persisted
   * without policy update, then COMMIT -> GENERALIZE -> RECURSE of the verified exploration receipts
   * and an atomic persisted policy snapshot.
   */
  async exploreAndCommit(input: OperatorWorkloadInput, partition: ProviderClass): Promise<OperatorExplorationResult> {
    const run = partition === "CPU_LIVE" ? this.executeCustomerWorkload.bind(this) : this.executeVirtualResearchWorkload.bind(this);
    const baseline = await run({ ...input, mode: "COLD_BASELINE", updatePolicy: false });
    if (!baseline.ok) return deepFreeze({ ok: false, baseline, explored: [], committedToPolicy: 0, policySha256: this.engine.policySha256(), code: baseline.code });
    let profile;
    try {
      profile = characterizeWorkload(input.declared);
    } catch (err) {
      return deepFreeze({ ok: false, baseline, explored: [], committedToPolicy: 0, policySha256: this.engine.policySha256(), code: err instanceof Error ? "REJECTED_CHARACTERIZATION" : "REJECTED" });
    }
    const explored: OperatorExecutionResult[] = [];
    for (const c of listStrategies(profile)) {
      // The cold-baseline strategy already has a persisted receipt for this workload and round; reuse it
      // instead of re-running it, which would collide on the deterministic receiptId.
      if (c.strategyId === baseline.receipt.selectedStrategyId) {
        explored.push(baseline);
        continue;
      }
      const r = await run({ ...input, mode: "EXPLICIT", explicitStrategyId: c.strategyId, updatePolicy: false });
      explored.push(r);
      if (!r.ok) return deepFreeze({ ok: false, baseline, explored, committedToPolicy: 0, policySha256: this.engine.policySha256(), code: r.code });
    }
    const verified = explored.filter((r): r is OperatorExecutionAccepted => r.ok).map((r) => r.receipt).filter((r) => r.verified);
    this.engine.commitGeneralizeRecurse(verified);
    const saved = await this.repository.savePolicySnapshot(this.engine.serializePolicyState());
    if (!saved.ok) return deepFreeze({ ok: false, baseline, explored, committedToPolicy: 0, policySha256: this.engine.policySha256(), code: saved.code });
    return deepFreeze({ ok: true, baseline, explored, committedToPolicy: verified.length, policySha256: this.engine.policySha256(), code: null });
  }

  private async execute(input: OperatorWorkloadInput, partition: ProviderClass): Promise<OperatorExecutionResult> {
    // Pre-execution guards.
    const pre = enforceResourceBudget(this.budget, {
      phase: "PRE_EXECUTION",
      problemSize: input.declared.problemSize,
      batchSize: input.batchSize ?? 1,
    });
    if (!pre.ok) return rejected(pre.code, pre.reason, pre);

    let stored: number;
    try {
      stored = await this.repository.countReceipts(partition);
    } catch (err) {
      return rejected(err instanceof ExecutionStoreError ? err.code : "REJECTED_STORAGE_TAMPER_DETECTED", err instanceof Error ? err.message : "storage read failed");
    }
    const cap = enforceResourceBudget(this.budget, { phase: "PRE_PERSISTENCE", storedReceiptsInLedger: stored, receiptsToAppend: 1 });
    if (!cap.ok) return rejected(cap.code, cap.reason, cap);

    const mode: SelectionMode = input.mode ?? "POLICY";
    const updatesPolicy = input.updatePolicy !== false;
    // Run on a scratch engine so the live engine only changes after persistence succeeds.
    const scratch = new WorkspaceASelfEngine(this.engine.getState());
    let res;
    try {
      res = runExecutionProtocol({
        declared: input.declared,
        round: input.round,
        mode,
        engine: scratch,
        updatePolicy: updatesPolicy,
        ...(input.explicitStrategyId ? { explicitStrategyId: input.explicitStrategyId } : {}),
        ...(input.requestedProviderClass ? { requestedProviderClass: input.requestedProviderClass } : {}),
      });
    } catch (err) {
      return rejected("REJECTED_PROTOCOL_RUN", err instanceof Error ? err.message : "protocol run failed");
    }
    if (!res.ok || !res.receipt) return rejected(res.rejectionCode ?? "REJECTED_PROTOCOL_RUN", "aethel.execution/1 run rejected: " + (res.rejectionCode ?? "unknown"));
    const receipt = res.receipt;
    if (receipt.providerClass !== partition) return rejected("REJECTED_LEDGER_PARTITION_MISMATCH", "receipt provider class does not match the target ledger");
    if (!verifyReceiptSeal(receipt) || !stageTraceIsCanonical(receipt.stageTrace)) return rejected("REJECTED_RECEIPT_SEAL_MISMATCH", "receipt seal or stage trace invalid");

    // Pre-persistence guards.
    const serializedPolicy = updatesPolicy ? scratch.serializePolicyState() : null;
    const post = enforceResourceBudget(this.budget, {
      phase: "PRE_PERSISTENCE",
      receiptBytes: utf8Bytes(JSON.stringify(receipt)),
      ...(serializedPolicy !== null ? { policyBytes: utf8Bytes(serializedPolicy) } : {}),
      storedReceiptsInLedger: stored,
      receiptsToAppend: 1,
      wallClockMs: receipt.telemetry.wallClockMs,
    });
    if (!post.ok) return rejected(post.code, post.reason, post);

    let persistence: AppendReceiptResult;
    try {
      persistence = await this.repository.commitReceiptAndPolicy(receipt, serializedPolicy, { expectedPartition: partition });
    } catch (err) {
      return rejected(err instanceof ExecutionStoreError ? err.code : "REJECTED_PERSISTENCE", err instanceof Error ? err.message : "persistence failed");
    }
    if (!persistence.ok) return rejected(persistence.code, persistence.reason);
    if (updatesPolicy) this.engine = scratch;

    const ledger = await this.repository.getLedgerSummary(partition);
    const latest = await this.repository.loadLatestPolicySnapshot();
    return deepFreeze({
      ok: true as const,
      receipt,
      stageTraceCanonical: stageTraceIsCanonical(receipt.stageTrace),
      persistence,
      policySha256: this.engine.policySha256(),
      policySequence: latest ? latest.sequence : null,
      ledger,
    });
  }

  async getOperationalSnapshot(): Promise<OperationalSnapshot> {
    const cpu = (await this.repository.getLedgerSummary("CPU_LIVE")) as CpuLiveLedgerCertification;
    const virt = (await this.repository.getLedgerSummary("VIRTUAL_RESEARCH_SIMULATION_ONLY")) as VirtualResearchLedgerCertification;
    const latest = await this.repository.loadLatestPolicySnapshot();
    return deepFreeze({
      cpuLiveCert: cpu,
      virtualResearchCert: virt,
      policySha256: this.engine.policySha256(),
      policySequence: latest ? latest.sequence : null,
      ledgerSealsValid: verifyLedgerSeal(cpu) && verifyLedgerSeal(virt),
      hardwareBoundary: HARDWARE_BOUNDARY,
      soleLiveSubstrate: "CPU" as const,
      virtualSiliconMode: "SIMULATION_ONLY" as const,
      physicalBoardStatus: "needs real board" as const,
    });
  }
}

export async function coldRestartFromRepository(repository: ExecutionProtocolRepository, budget?: Partial<ResourceBudget>): Promise<OperatorExecutionBridge> {
  return OperatorExecutionBridge.coldRestartFromRepository(repository, budget);
}
