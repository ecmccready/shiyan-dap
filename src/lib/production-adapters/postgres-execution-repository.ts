/**
 * aethel.postgres-adapters/1 — PostgresExecutionRepository (implements M173 ExecutionProtocolRepository).
 *
 * Injectable over any SqlQueryExecutor (Neon Postgres / pg / InProcessSqlTestHarness).
 * Zero edits to M173; strictly enforces:
 *   - Receipt SHA-256 seal verification on write AND on read (fail-closed on storage tamper)
 *   - Strict CPU_LIVE vs VIRTUAL_RESEARCH_SIMULATION_ONLY ledger isolation
 *   - Idempotent duplicate handling & conflicting duplicate rejection
 *   - Monotonic policy snapshot sequences with cryptographic seal verification
 *   - Atomic commitReceiptAndPolicy inside SQL transaction when supported by the executor
 */
import { canonicalLine } from "../aethel-v1/sha256";
import { deepFreeze, type ProviderClass } from "../execution-protocol/contract";
import { type ExecutionReceipt } from "../execution-protocol/receipt";
import {
  buildCpuLiveLedger,
  buildVirtualResearchLedger,
  type LedgerCertification,
} from "../execution-protocol-store/accounting";
import {
  ExecutionStoreError,
  buildPolicySnapshotRecord,
  receiptPartitionError,
  verifyPolicySnapshotRecord,
  type AppendReceiptOptions,
  type AppendReceiptResult,
  type ExecutionProtocolRepository,
  type LoadedPolicySnapshot,
  type ReceiptListFilter,
  type SavePolicyResult,
} from "../execution-protocol-store/repository";
import { type SqlQueryExecutor } from "./sql-executor";

export class PostgresExecutionRepository implements ExecutionProtocolRepository {
  /** Durable storage class matching sealed M173 ExecutionProtocolRepository without editing M173. */
  readonly kind = "filesystem" as const;
  readonly persistenceEngine = "postgres" as const;

  constructor(private readonly db: SqlQueryExecutor) {}

  private async appendReceiptWithExecutor(
    exec: SqlQueryExecutor,
    receipt: ExecutionReceipt,
    options?: AppendReceiptOptions,
  ): Promise<AppendReceiptResult> {
    const err = receiptPartitionError(receipt);
    if (err !== null) {
      return {
        ok: false,
        code: err,
        receiptId: receipt.receiptId,
        reason: "Receipt failed seal or substrate tag validation: " + err,
      };
    }

    if (options?.expectedPartition !== undefined && receipt.providerClass !== options.expectedPartition) {
      return {
        ok: false,
        code: "REJECTED_LEDGER_PARTITION_MISMATCH",
        receiptId: receipt.receiptId,
        reason:
          "Expected partition " +
          options.expectedPartition +
          " but receipt is " +
          receipt.providerClass,
      };
    }

    const existing = await exec.query<{
      receipt_id: string;
      provider_class: string;
      receipt_sha256: string;
      payload_json: string;
    }>(
      "SELECT receipt_id, provider_class, receipt_sha256, payload_json FROM execution_receipts WHERE receipt_id = $1",
      [receipt.receiptId],
    );

    if (existing.rows.length > 0) {
      const row = existing.rows[0];
      if (row.receipt_sha256 === receipt.receiptSha256 && row.provider_class === receipt.providerClass) {
        const cntRes = await exec.query<{ cnt: number | string }>(
          "SELECT COUNT(*) AS cnt FROM execution_receipts WHERE provider_class = $1",
          [receipt.providerClass],
        );
        return {
          ok: true,
          status: "IDEMPOTENT_DUPLICATE",
          receiptId: receipt.receiptId,
          receiptSha256: receipt.receiptSha256,
          partition: receipt.providerClass,
          partitionCount: Number(cntRes.rows[0]?.cnt ?? 0),
        };
      }
      return {
        ok: false,
        code: "REJECTED_DUPLICATE_CONFLICTING_RECEIPT",
        receiptId: receipt.receiptId,
        reason: "Conflicting receiptId already persisted with different seal or partition",
      };
    }

    const payloadJson = canonicalLine(receipt);
    await exec.query(
      "INSERT INTO execution_receipts (receipt_id, provider_class, family_id, verified, receipt_sha256, payload_json) VALUES ($1, $2, $3, $4, $5, $6)",
      [
        receipt.receiptId,
        receipt.providerClass,
        receipt.familyId,
        receipt.verified,
        receipt.receiptSha256,
        payloadJson,
      ],
    );

    const cntRes = await exec.query<{ cnt: number | string }>(
      "SELECT COUNT(*) AS cnt FROM execution_receipts WHERE provider_class = $1",
      [receipt.providerClass],
    );

    return {
      ok: true,
      status: "APPENDED",
      receiptId: receipt.receiptId,
      receiptSha256: receipt.receiptSha256,
      partition: receipt.providerClass,
      partitionCount: Number(cntRes.rows[0]?.cnt ?? 0),
    };
  }

  async appendReceipt(
    receipt: ExecutionReceipt,
    options?: AppendReceiptOptions,
  ): Promise<AppendReceiptResult> {
    return this.appendReceiptWithExecutor(this.db, receipt, options);
  }

  private async loadVerifiedReceipts(providerClass?: ProviderClass): Promise<readonly ExecutionReceipt[]> {
    const res =
      providerClass !== undefined
        ? await this.db.query<{ payload_json: string; provider_class: string }>(
            "SELECT payload_json, provider_class FROM execution_receipts WHERE provider_class = $1 ORDER BY seq ASC",
            [providerClass],
          )
        : await this.db.query<{ payload_json: string; provider_class: string }>(
            "SELECT payload_json, provider_class FROM execution_receipts ORDER BY seq ASC",
          );

    const verified: ExecutionReceipt[] = [];
    for (const row of res.rows) {
      let parsed: ExecutionReceipt;
      try {
        parsed = JSON.parse(row.payload_json) as ExecutionReceipt;
      } catch {
        throw new ExecutionStoreError(
          "REJECTED_STORAGE_TAMPER_DETECTED",
          "Corrupted JSON in execution_receipts row",
        );
      }
      const err = receiptPartitionError(parsed);
      if (err !== null) {
        throw new ExecutionStoreError(
          "REJECTED_STORAGE_TAMPER_DETECTED",
          "Persisted receipt failed seal verification on read: " + err,
        );
      }
      if (parsed.providerClass !== row.provider_class) {
        throw new ExecutionStoreError(
          "REJECTED_STORAGE_TAMPER_DETECTED",
          "Persisted receipt providerClass does not match row partition column",
        );
      }
      verified.push(deepFreeze(parsed));
    }
    return deepFreeze(verified);
  }

  async listReceipts(filter?: ReceiptListFilter): Promise<readonly ExecutionReceipt[]> {
    let out = [...(await this.loadVerifiedReceipts(filter?.providerClass))];
    if (filter?.familyId !== undefined) out = out.filter((r) => r.familyId === filter.familyId);
    if (filter?.verified !== undefined) out = out.filter((r) => r.verified === filter.verified);
    if (filter?.limit !== undefined) out = out.slice(0, Math.max(0, filter.limit));
    return deepFreeze(out);
  }

  async countReceipts(providerClass: ProviderClass): Promise<number> {
    const res = await this.db.query<{ cnt: number | string }>(
      "SELECT COUNT(*) AS cnt FROM execution_receipts WHERE provider_class = $1",
      [providerClass],
    );
    return Number(res.rows[0]?.cnt ?? 0);
  }

  private async savePolicySnapshotWithExecutor(
    exec: SqlQueryExecutor,
    serializedPolicy: string,
  ): Promise<SavePolicyResult> {
    const seqRes = await exec.query<{ max_seq: number | string }>(
      "SELECT COALESCE(MAX(sequence), 0) AS max_seq FROM execution_policy_snapshots",
    );
    const nextSequence = Number(seqRes.rows[0]?.max_seq ?? 0) + 1;
    const built = buildPolicySnapshotRecord(nextSequence, serializedPolicy);
    if (!built.ok || !built.record) {
      return built.ok
        ? { ok: false, code: "REJECTED_POLICY_SEAL_MISMATCH_TAMPER_DETECTED", reason: "Missing policy record" }
        : built;
    }

    const recordJson = canonicalLine(built.record);
    await exec.query(
      "INSERT INTO execution_policy_snapshots (sequence, policy_sha256, snapshot_sha256, serialized_policy, record_json) VALUES ($1, $2, $3, $4, $5)",
      [
        built.record.sequence,
        built.record.policySha256,
        built.record.snapshotSha256,
        built.record.serializedPolicy,
        recordJson,
      ],
    );

    return {
      ok: true,
      sequence: built.record.sequence,
      policySha256: built.record.policySha256,
      snapshotSha256: built.record.snapshotSha256,
    };
  }

  async savePolicySnapshot(serializedPolicy: string): Promise<SavePolicyResult> {
    return this.savePolicySnapshotWithExecutor(this.db, serializedPolicy);
  }

  async loadLatestPolicySnapshot(): Promise<LoadedPolicySnapshot | null> {
    const res = await this.db.query<{ record_json: string }>(
      "SELECT record_json FROM execution_policy_snapshots ORDER BY sequence DESC LIMIT 1",
    );
    if (res.rows.length === 0) return null;
    let parsed: unknown;
    try {
      parsed = JSON.parse(res.rows[0].record_json);
    } catch {
      throw new ExecutionStoreError(
        "REJECTED_STORAGE_TAMPER_DETECTED",
        "Corrupted JSON in execution_policy_snapshots row",
      );
    }
    return verifyPolicySnapshotRecord(parsed);
  }

  async listPolicySnapshotSequences(): Promise<readonly number[]> {
    const res = await this.db.query<{ sequence: number | string }>(
      "SELECT sequence FROM execution_policy_snapshots ORDER BY sequence ASC",
    );
    return deepFreeze(res.rows.map((r) => Number(r.sequence)));
  }

  async getLedgerSummary(providerClass: ProviderClass): Promise<LedgerCertification> {
    const receipts = await this.loadVerifiedReceipts(providerClass);
    return providerClass === "CPU_LIVE"
      ? buildCpuLiveLedger(receipts)
      : buildVirtualResearchLedger(receipts);
  }

  async commitReceiptAndPolicy(
    receipt: ExecutionReceipt,
    serializedPolicy: string | null,
    options?: AppendReceiptOptions,
  ): Promise<AppendReceiptResult> {
    const runAtomic = async (exec: SqlQueryExecutor): Promise<AppendReceiptResult> => {
      const appendRes = await this.appendReceiptWithExecutor(exec, receipt, options);
      if (!appendRes.ok) return appendRes;
      if (serializedPolicy !== null) {
        const policyRes = await this.savePolicySnapshotWithExecutor(exec, serializedPolicy);
        if (!policyRes.ok) {
          throw new ExecutionStoreError(policyRes.code, policyRes.reason);
        }
      }
      return appendRes;
    };

    if (this.db.transaction) {
      return this.db.transaction(runAtomic);
    }
    return runAtomic(this.db);
  }
}
