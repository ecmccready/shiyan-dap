/**
 * M181 - isolated SpecializedWorkbench runtime with atomic transaction semantics.
 *
 * Each Workbench owns:
 *   - its tenant/workbench identity and the exact set of CPU_LIVE families it is specialized for,
 *   - its own bounded, hash-chained experience partition (M180 BoundedExperienceLedger),
 *   - its own compute-cost budget and committed/incurred cost accounting,
 *   - its own idempotency receipt cache,
 *   - its own failure domain: a failed transaction restores the pre-transaction experience partition.
 *
 * Lifecycle: PREPARE -> AUTHORIZE -> EXECUTE -> VERIFY -> ACCOUNT -> COMMIT | ROLLBACK.
 * Selection and experience admission follow the M180 rule (read-only reuse of M180 primitives):
 *   cold  -> execute every candidate on the real CPU, verify each independently, deliver verified best,
 *            stage the verified knowledge; it is admitted to the partition only at COMMIT.
 *   warm  -> execute only the verified best strategy recorded by earlier verified, committed runs.
 */
import { deepFreeze, hashOf, round3, round6 } from "../autonomous-optimization-proof/contract";
import {
  BoundedExperienceLedger,
  baselineStrategyId,
  candidateStrategyIds,
  executeMeasured,
  makeWorkload,
  signatureOf,
  verifyIndependently,
  type ProofWorkload,
  type StrategyMeasurement,
  type VerificationResult,
} from "../autonomous-optimization-proof";
import {
  CONFIGURED_CPU_RATE,
  type CpuFamilyId,
  type FaultInjection,
  type RejectionReason,
  type RollbackReason,
  type SelectionSourceLabel,
  type StageTrace,
  type TransactionMode,
  type TransactionRequest,
  type TransactionStage,
  type TransactionStatus,
  type WorkbenchSpec,
} from "./contract";

function nowMs(): number {
  return Number(process.hrtime.bigint()) / 1e6;
}

function costAtRate(cpuMs: number): number {
  return round6((cpuMs / 1000) * CONFIGURED_CPU_RATE.costUnitsPerCpuSecond);
}

export interface TransactionReceipt {
  readonly contract: "aethel.multi-workbench-transaction/1";
  readonly transactionId: string;
  readonly idempotencyKey: string;
  readonly requestSha256: string;
  readonly tenantId: string;
  readonly workbenchId: string;
  readonly principalId: string;
  readonly mode: TransactionMode;
  readonly phaseLabel: string;
  readonly substrate: "CPU_LIVE";
  readonly status: TransactionStatus;
  readonly reason: RejectionReason | RollbackReason | null;
  readonly stagesCompleted: readonly TransactionStage[];
  readonly familyId: CpuFamilyId;
  readonly size: number;
  readonly seed: number;
  readonly signature: string | null;
  readonly inputSha256: string | null;
  readonly selectionSource: SelectionSourceLabel | null;
  readonly experienceRecordSha256: string | null;
  readonly strategiesExecuted: readonly string[];
  readonly deliveredStrategyId: string | null;
  readonly deliveredOutputSha256: string | null;
  readonly referenceSha256: string | null;
  readonly oracleBitExact: boolean | null;
  readonly transactionVerified: boolean;
  readonly faultInjection: FaultInjection;
  readonly executionCpuMs: number;
  readonly verificationCpuMs: number;
  readonly totalComputeCostCpuMs: number;
  readonly totalComputeCostAtConfiguredRate: number;
  readonly chargedCostAtConfiguredRate: number;
  readonly verifiedUsefulOutcomes: number;
  readonly verifiedUsefulOutcomesPerTotalComputeCost: number;
  readonly experienceAdmission: string;
  readonly committedExperienceRecordSha256: string | null;
  readonly experienceHeadBefore: string;
  readonly experienceHeadAfter: string;
  readonly committedCostBefore: number;
  readonly committedCostAfter: number;
  readonly replayOfReceiptSha256: string | null;
  readonly receiptSha256: string;
}

export interface StagedExperience {
  readonly signature: string;
  readonly familyId: CpuFamilyId;
  readonly size: number;
  readonly candidateStrategyIds: readonly string[];
  readonly measurements: readonly StrategyMeasurement[];
  readonly verifiedBestStrategyId: string;
  readonly characterizationInputSha256: string;
  readonly verifiedOutputSha256: string;
  readonly characterizationTotalCpuMs: number;
  readonly sourceRunId: string;
}

export interface WorkbenchStateSnapshot {
  readonly spec: WorkbenchSpec;
  readonly experienceLedger: string;
  readonly experienceEpoch: number;
  readonly committedCost: number;
  readonly incurredCost: number;
  readonly committedOutcomes: number;
  readonly committedTransactions: number;
  readonly rolledBackTransactions: number;
  readonly rejectedTransactions: number;
  readonly idempotentReplays: number;
  readonly nextTransactionSequence: number;
  readonly receipts: readonly TransactionReceipt[];
}

export function requestFingerprint(req: TransactionRequest): string {
  return hashOf({
    workbenchId: req.workbenchId,
    principalId: req.principalId,
    familyId: req.familyId,
    size: req.size,
    seed: req.seed,
    mode: req.mode ?? "NORMAL",
    experienceEnabled: req.experienceEnabled ?? true,
    faultInjection: req.faultInjection ?? "NONE",
  });
}

export function sealReceipt(body: Omit<TransactionReceipt, "receiptSha256">): TransactionReceipt {
  return deepFreeze({ ...body, receiptSha256: hashOf(body) });
}

export function verifyReceiptSeal(r: TransactionReceipt): boolean {
  const { receiptSha256, ...body } = r;
  return hashOf(body) === receiptSha256;
}

export class SpecializedWorkbench {
  readonly spec: WorkbenchSpec;
  private ledger: BoundedExperienceLedger;
  private experienceEpoch = 0;
  private committedCost = 0;
  private incurredCost = 0;
  private committedOutcomes = 0;
  private committedTransactions = 0;
  private rolledBackTransactions = 0;
  private rejectedTransactions = 0;
  private idempotentReplays = 0;
  private nextTransactionSequence = 0;
  private receipts = new Map<string, TransactionReceipt>();

  constructor(spec: WorkbenchSpec) {
    this.spec = deepFreeze({ ...spec, families: spec.families.map((f) => ({ ...f })) });
    this.ledger = new BoundedExperienceLedger(spec.experienceCapacity);
  }

  get workbenchId(): string {
    return this.spec.workbenchId;
  }

  ownsFamily(familyId: CpuFamilyId, size: number): boolean {
    return this.spec.families.some((f) => f.familyId === familyId && f.size === size);
  }

  experienceHead(): string {
    return this.ledger.headSha256();
  }

  experienceSignatures(): readonly string[] {
    return this.ledger.listRecords().map((r) => r.signature);
  }

  experienceRecordCount(): number {
    return this.ledger.size;
  }

  lookupExperience(signature: string): string | null {
    return this.ledger.lookup(signature)?.recordSha256 ?? null;
  }

  verifyExperienceIntegrity(): boolean {
    return BoundedExperienceLedger.deserialize(this.ledger.serialize()).ok;
  }

  accounting(): {
    readonly budgetCostUnits: number;
    readonly committedCost: number;
    readonly incurredCost: number;
    readonly committedOutcomes: number;
    readonly committedTransactions: number;
    readonly rolledBackTransactions: number;
    readonly rejectedTransactions: number;
    readonly idempotentReplays: number;
  } {
    return {
      budgetCostUnits: this.spec.budgetCostUnits,
      committedCost: round6(this.committedCost),
      incurredCost: round6(this.incurredCost),
      committedOutcomes: this.committedOutcomes,
      committedTransactions: this.committedTransactions,
      rolledBackTransactions: this.rolledBackTransactions,
      rejectedTransactions: this.rejectedTransactions,
      idempotentReplays: this.idempotentReplays,
    };
  }

  committedReceipt(idempotencyKey: string): TransactionReceipt | null {
    return this.receipts.get(idempotencyKey) ?? null;
  }

  listCommittedReceipts(): readonly TransactionReceipt[] {
    return deepFreeze([...this.receipts.values()]);
  }

  nextTransactionId(): string {
    const id = this.spec.workbenchId + "-tx-" + String(this.nextTransactionSequence).padStart(4, "0");
    this.nextTransactionSequence += 1;
    return id;
  }

  countRejected(): void {
    this.rejectedTransactions += 1;
  }

  countReplay(): void {
    this.idempotentReplays += 1;
  }

  /** Causal ablation / operator reset: drop this Workbench's persisted experience only. */
  clearExperience(): void {
    this.ledger = new BoundedExperienceLedger(this.spec.experienceCapacity);
    this.experienceEpoch += 1;
  }

  snapshot(): WorkbenchStateSnapshot {
    return {
      spec: this.spec,
      experienceLedger: this.ledger.serialize(),
      experienceEpoch: this.experienceEpoch,
      committedCost: this.committedCost,
      incurredCost: this.incurredCost,
      committedOutcomes: this.committedOutcomes,
      committedTransactions: this.committedTransactions,
      rolledBackTransactions: this.rolledBackTransactions,
      rejectedTransactions: this.rejectedTransactions,
      idempotentReplays: this.idempotentReplays,
      nextTransactionSequence: this.nextTransactionSequence,
      receipts: [...this.receipts.values()],
    };
  }

  static restore(s: WorkbenchStateSnapshot): { ok: true; workbench: SpecializedWorkbench } | { ok: false; reason: string } {
    const restored = BoundedExperienceLedger.deserialize(s.experienceLedger);
    if (!restored.ok) return { ok: false, reason: "REJECTED_EXPERIENCE_PARTITION:" + restored.reason };
    for (const r of s.receipts) {
      if (!verifyReceiptSeal(r)) return { ok: false, reason: "REJECTED_RECEIPT_SEAL" };
    }
    const wb = new SpecializedWorkbench(s.spec);
    wb.ledger = restored.ledger;
    wb.experienceEpoch = s.experienceEpoch;
    wb.committedCost = s.committedCost;
    wb.incurredCost = s.incurredCost;
    wb.committedOutcomes = s.committedOutcomes;
    wb.committedTransactions = s.committedTransactions;
    wb.rolledBackTransactions = s.rolledBackTransactions;
    wb.rejectedTransactions = s.rejectedTransactions;
    wb.idempotentReplays = s.idempotentReplays;
    wb.nextTransactionSequence = s.nextTransactionSequence;
    for (const r of s.receipts) wb.receipts.set(r.idempotencyKey, deepFreeze({ ...r }));
    return { ok: true, workbench: wb };
  }

  /**
   * Execute the atomic lifecycle for an admitted request. Admission (identity, RBAC, scope, family
   * ownership, idempotency replay) is enforced by Workspace A before this is called.
   */
  executeTransaction(
    transactionId: string,
    req: TransactionRequest,
    repeats: number
  ): { readonly receipt: TransactionReceipt; readonly stages: readonly StageTrace[] } {
    const mode: TransactionMode = req.mode ?? "NORMAL";
    const fault: FaultInjection = req.faultInjection ?? "NONE";
    const experienceEnabled = req.experienceEnabled ?? true;
    const stages: StageTrace[] = [];
    const completed: TransactionStage[] = [];
    const mark = (stage: TransactionStage, t0: number, outcome: string): void => {
      stages.push({ stage, durationMs: round3(nowMs() - t0), outcome });
      completed.push(stage);
    };

    const headBefore = this.ledger.headSha256();
    const committedBefore = this.committedCost;
    const preTxLedgerText = this.ledger.serialize();

    // PREPARE
    let t = nowMs();
    const signature = signatureOf(req.familyId, req.size);
    const workload: ProofWorkload = makeWorkload(req.familyId, req.size, req.seed, transactionId);
    mark("PREPARE", t, "PREPARED");

    // AUTHORIZE (Workbench-local budget admission; identity/RBAC already enforced by Workspace A)
    t = nowMs();
    const remaining = round6(this.spec.budgetCostUnits - this.committedCost);
    mark("AUTHORIZE", t, remaining > 0 ? "AUTHORIZED" : "BUDGET_EXHAUSTED_AT_ADMISSION");

    let selectionSource: SelectionSourceLabel | null = null;
    let experienceRecordSha256: string | null = null;
    let strategies: string[] = [];
    let deliveredStrategyId: string | null = null;
    let deliveredOutputSha256: string | null = null;
    let referenceSha256: string | null = null;
    let oracleBitExact: boolean | null = null;
    let transactionVerified = false;
    let executionCpuMs = 0;
    let verificationCpuMs = 0;
    let staged: StagedExperience | null = null;
    let rollback: RollbackReason | null = null;

    if (remaining <= 0) {
      rollback = "ROLLBACK_BUDGET_EXHAUSTED";
    } else {
      // EXECUTE
      t = nowMs();
      const candidates = candidateStrategyIds(req.familyId);
      const hit = experienceEnabled ? this.ledger.lookup(signature) : null;
      const warm = hit !== null && candidates.includes(hit.verifiedBestStrategyId) && hit.familyId === req.familyId && hit.size === req.size;
      const runs: { strategyId: string; totalCpuMs: number; medianCpuMs: number; outputSha256: string; output: Int32Array; verification: VerificationResult | null }[] = [];
      try {
        const toRun = warm && hit ? [hit.verifiedBestStrategyId] : candidates;
        for (const s of toRun) {
          const ex = executeMeasured(workload, s, repeats);
          runs.push({ strategyId: s, totalCpuMs: ex.totalCpuMs, medianCpuMs: ex.medianCpuMs, outputSha256: ex.outputSha256, output: ex.output, verification: null });
        }
        selectionSource = warm ? "PERSISTED_BOUNDED_EXPERIENCE" : "COLD_CHARACTERIZATION";
        experienceRecordSha256 = warm && hit ? hit.recordSha256 : null;
        mark("EXECUTE", t, "EXECUTED_" + String(runs.length) + "_STRATEGIES");
      } catch (err) {
        void err;
        rollback = "ROLLBACK_EXECUTION_ERROR";
        mark("EXECUTE", t, "EXECUTION_ERROR");
      }

      if (rollback === null) {
        // VERIFY - independent reference oracle, bit-exact.
        t = nowMs();
        for (let i = 0; i < runs.length; i += 1) {
          let candidateOutput = runs[i].output;
          // Controlled fault injection: corrupt a copy of the delivered output before verification.
          if (fault === "OUTPUT_CORRUPTION") {
            candidateOutput = new Int32Array(candidateOutput);
            if (candidateOutput.length > 0) candidateOutput[0] = (candidateOutput[0] + 1) | 0;
          }
          const v = verifyIndependently(workload, candidateOutput);
          runs[i] = { ...runs[i], verification: v };
        }
        strategies = runs.map((r) => r.strategyId);
        executionCpuMs = round3(runs.reduce((a, r) => a + r.totalCpuMs, 0));
        if (runs.some((r) => r.verification === null)) throw new Error("unverified candidate run");
        verificationCpuMs = round3(runs.reduce((a, r) => a + (r.verification?.verifierCpuMs ?? 0), 0));

        let best = runs[0];
        if (selectionSource === "COLD_CHARACTERIZATION") {
          const verifiedRuns = runs.filter((r) => r.verification !== null && r.verification.verified);
          const pool = verifiedRuns.length > 0 ? verifiedRuns : runs;
          best = pool[0];
          for (const r of pool) if (r.medianCpuMs < best.medianCpuMs) best = r;
          if (verifiedRuns.length === 0) {
            best = runs.find((r) => r.strategyId === baselineStrategyId(req.familyId)) ?? runs[0];
          }
        }
        if (best.verification === null) throw new Error("unverified delivered run");
        deliveredStrategyId = best.strategyId;
        deliveredOutputSha256 = best.verification.actualSha256;
        referenceSha256 = best.verification.expectedSha256;
        oracleBitExact = best.verification.verified;
        const allVerified = runs.every((r) => r.verification !== null && r.verification.verified);
        transactionVerified = allVerified && best.verification.verified;
        mark("VERIFY", t, transactionVerified ? "VERIFIED_BIT_EXACT" : "VERIFICATION_MISMATCH");
        if (!transactionVerified) rollback = "ROLLBACK_VERIFICATION_MISMATCH";

        if (rollback === null && selectionSource === "COLD_CHARACTERIZATION" && experienceEnabled) {
          staged = {
            signature,
            familyId: req.familyId,
            size: req.size,
            candidateStrategyIds: candidates,
            measurements: runs.map((r) => ({ strategyId: r.strategyId, verified: r.verification !== null && r.verification.verified, outputSha256: r.outputSha256, medianCpuMs: r.medianCpuMs, totalCpuMs: r.totalCpuMs })),
            verifiedBestStrategyId: best.strategyId,
            characterizationInputSha256: workload.inputSha256,
            verifiedOutputSha256: best.outputSha256,
            characterizationTotalCpuMs: executionCpuMs,
            sourceRunId: transactionId,
          };
        }

        // ACCOUNT
        t = nowMs();
        const cost = costAtRate(round3(executionCpuMs + verificationCpuMs));
        const projected = round6(this.committedCost + cost);
        if (fault === "BUDGET_EXHAUSTION" || projected > this.spec.budgetCostUnits) {
          rollback = "ROLLBACK_BUDGET_EXHAUSTED";
          mark("ACCOUNT", t, "BUDGET_EXHAUSTED");
        } else {
          mark("ACCOUNT", t, "ACCOUNTED");
        }
      }
    }

    const totalCpuMs = round3(executionCpuMs + verificationCpuMs);
    const cost = costAtRate(totalCpuMs);
    // Incurred cost counts real CPU work whether or not the transaction commits.
    this.incurredCost = round6(this.incurredCost + cost);

    let status: TransactionStatus;
    let admission = "NOT_ATTEMPTED";
    let committedRecord: string | null = null;
    let charged = 0;
    let outcomes = 0;

    t = nowMs();
    if (rollback === null) {
      if (staged) {
        const res = this.ledger.commit(staged);
        admission = res.accepted ? "ACCEPTED" : res.reason;
        committedRecord = res.accepted ? res.record.recordSha256 : null;
      } else {
        admission = experienceEnabled ? "NO_NEW_KNOWLEDGE_WARM_REUSE" : "EXPERIENCE_DISABLED";
      }
      this.committedCost = round6(this.committedCost + cost);
      charged = cost;
      outcomes = transactionVerified ? 1 : 0;
      this.committedOutcomes += outcomes;
      this.committedTransactions += 1;
      status = "COMMITTED";
      mark("COMMIT", t, "COMMITTED");
    } else {
      // ROLLBACK: restore the exact pre-transaction experience partition; nothing unverified is admitted.
      const restored = BoundedExperienceLedger.deserialize(preTxLedgerText);
      if (!restored.ok) throw new Error("rollback restore failed: " + restored.reason);
      this.ledger = restored.ledger;
      staged = null;
      admission = "NOT_ADMITTED_ROLLED_BACK";
      this.rolledBackTransactions += 1;
      status = "ROLLED_BACK";
      mark("ROLLBACK", t, rollback);
    }

    const receipt = sealReceipt({
      contract: "aethel.multi-workbench-transaction/1",
      transactionId,
      idempotencyKey: req.idempotencyKey,
      requestSha256: requestFingerprint(req),
      tenantId: this.spec.tenantId,
      workbenchId: this.spec.workbenchId,
      principalId: req.principalId,
      mode,
      phaseLabel: req.phaseLabel ?? "",
      substrate: "CPU_LIVE",
      status,
      reason: rollback,
      stagesCompleted: completed,
      familyId: req.familyId,
      size: req.size,
      seed: req.seed,
      signature,
      inputSha256: workload.inputSha256,
      selectionSource,
      experienceRecordSha256,
      strategiesExecuted: strategies,
      deliveredStrategyId,
      deliveredOutputSha256,
      referenceSha256,
      oracleBitExact,
      transactionVerified: status === "COMMITTED" ? transactionVerified : false,
      faultInjection: fault,
      executionCpuMs,
      verificationCpuMs,
      totalComputeCostCpuMs: totalCpuMs,
      totalComputeCostAtConfiguredRate: cost,
      chargedCostAtConfiguredRate: charged,
      verifiedUsefulOutcomes: outcomes,
      verifiedUsefulOutcomesPerTotalComputeCost: cost > 0 ? round6(outcomes / cost) : 0,
      experienceAdmission: admission,
      committedExperienceRecordSha256: committedRecord,
      experienceHeadBefore: headBefore,
      experienceHeadAfter: this.ledger.headSha256(),
      committedCostBefore: round6(committedBefore),
      committedCostAfter: round6(this.committedCost),
      replayOfReceiptSha256: null,
    });
    if (status === "COMMITTED") this.receipts.set(req.idempotencyKey, receipt);
    return { receipt, stages };
  }
}
