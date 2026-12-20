/**
 * aethel.postgres-adapters/1 — Injectable SQL Executor Contract & Offline Test Harness.
 *
 * Compatible with @neondatabase/serverless and node-postgres (pg) Pool/Client.
 * Zero live database calls, zero secrets, and zero db/migrations edits.
 *
 * POSTGRES_PRODUCTION_DDL_REFERENCE is a read-only SQL specification for future
 * user-approved production deployment; it is NEVER auto-executed.
 */
import { deepFreeze, hashOf } from "../execution-protocol/contract";

export const POSTGRES_ADAPTERS_SCHEMA = "aethel.postgres-adapters/1" as const;

export interface SqlQueryResult<Row> {
  readonly rows: readonly Row[];
  readonly rowCount: number;
}

export interface SqlQueryExecutor {
  query<Row extends Record<string, unknown> = Record<string, unknown>>(
    sql: string,
    params?: readonly unknown[],
  ): Promise<SqlQueryResult<Row>>;
  transaction?<T>(fn: (tx: SqlQueryExecutor) => Promise<T>): Promise<T>;
}

export const POSTGRES_PRODUCTION_DDL_REFERENCE = [
  "-- Read-only production DDL specification (aethel.postgres-adapters/1).",
  "-- NEVER auto-executed; requires explicit user-approved migration.",
  "",
  "CREATE TABLE IF NOT EXISTS execution_receipts (",
  "  receipt_id TEXT PRIMARY KEY,",
  "  provider_class TEXT NOT NULL CHECK (provider_class IN ('CPU_LIVE', 'VIRTUAL_RESEARCH_SIMULATION_ONLY')),",
  "  family_id TEXT NOT NULL,",
  "  verified BOOLEAN NOT NULL,",
  "  receipt_sha256 TEXT NOT NULL,",
  "  payload_json TEXT NOT NULL,",
  "  seq BIGSERIAL NOT NULL",
  ");",
  "CREATE INDEX IF NOT EXISTS idx_execution_receipts_partition ON execution_receipts (provider_class, seq);",
  "",
  "CREATE TABLE IF NOT EXISTS execution_policy_snapshots (",
  "  sequence INTEGER PRIMARY KEY,",
  "  policy_sha256 TEXT NOT NULL,",
  "  snapshot_sha256 TEXT NOT NULL,",
  "  serialized_policy TEXT NOT NULL,",
  "  record_json TEXT NOT NULL",
  ");",
  "",
  "CREATE TABLE IF NOT EXISTS foundry_design_assets (",
  "  asset_id TEXT PRIMARY KEY,",
  "  published_at_seq INTEGER NOT NULL UNIQUE,",
  "  vertical TEXT NOT NULL,",
  "  workload_kernel TEXT NOT NULL,",
  "  parent_asset_id TEXT NULL REFERENCES foundry_design_assets (asset_id),",
  "  asset_sha256 TEXT NOT NULL,",
  "  substrate_class TEXT NOT NULL CHECK (substrate_class = 'VIRTUAL_SILICON_SIMULATION_ONLY'),",
  "  payload_json TEXT NOT NULL",
  ");",
  "CREATE INDEX IF NOT EXISTS idx_foundry_design_assets_vertical ON foundry_design_assets (vertical, published_at_seq);",
].join("\n");

interface ReceiptRow {
  receipt_id: string;
  provider_class: string;
  family_id: string;
  verified: boolean;
  receipt_sha256: string;
  payload_json: string;
  seq: number;
}

interface PolicySnapshotRow {
  sequence: number;
  policy_sha256: string;
  snapshot_sha256: string;
  serialized_policy: string;
  record_json: string;
}

interface FoundryAssetRow {
  asset_id: string;
  published_at_seq: number;
  vertical: string;
  workload_kernel: string;
  parent_asset_id: string | null;
  asset_sha256: string;
  substrate_class: string;
  payload_json: string;
}

export interface HarnessDatabaseSnapshot {
  readonly receipts: readonly ReceiptRow[];
  readonly policySnapshots: readonly PolicySnapshotRow[];
  readonly foundryAssets: readonly FoundryAssetRow[];
  readonly nextReceiptSeq: number;
  readonly snapshotSha256: string;
}

/**
 * Deterministic in-process SQL test harness for offline verification of
 * PostgresExecutionRepository and PostgresDesignNetworkRegistry.
 * Validates parameterized bindings, primary-key uniqueness, transactions with rollback,
 * cold-restart snapshot reload, and controlled row-tamper injection for negative tests.
 */
export class InProcessSqlTestHarness implements SqlQueryExecutor {
  private receipts = new Map<string, ReceiptRow>();
  private policySnapshots = new Map<number, PolicySnapshotRow>();
  private foundryAssets = new Map<string, FoundryAssetRow>();
  private nextReceiptSeq = 0;

  static fromSnapshot(snapshot: HarnessDatabaseSnapshot): InProcessSqlTestHarness {
    const h = new InProcessSqlTestHarness();
    for (const r of snapshot.receipts) h.receipts.set(r.receipt_id, { ...r });
    for (const p of snapshot.policySnapshots) h.policySnapshots.set(p.sequence, { ...p });
    for (const a of snapshot.foundryAssets) h.foundryAssets.set(a.asset_id, { ...a });
    h.nextReceiptSeq = snapshot.nextReceiptSeq;
    return h;
  }

  exportSnapshot(): HarnessDatabaseSnapshot {
    const receipts = [...this.receipts.values()].sort((a, b) => a.seq - b.seq);
    const policySnapshots = [...this.policySnapshots.values()].sort((a, b) => a.sequence - b.sequence);
    const foundryAssets = [...this.foundryAssets.values()].sort(
      (a, b) => a.published_at_seq - b.published_at_seq,
    );
    const unsigned = {
      receipts,
      policySnapshots,
      foundryAssets,
      nextReceiptSeq: this.nextReceiptSeq,
    };
    return deepFreeze({
      ...unsigned,
      snapshotSha256: hashOf(unsigned),
    });
  }

  /** Test-only hook to simulate storage-level tampering on a persisted receipt row. */
  tamperReceiptPayloadForTest(receiptId: string, mutatedPayloadJson: string): boolean {
    const row = this.receipts.get(receiptId);
    if (!row) return false;
    this.receipts.set(receiptId, { ...row, payload_json: mutatedPayloadJson });
    return true;
  }

  /** Test-only hook to simulate storage-level tampering on a persisted policy row. */
  tamperPolicyRecordForTest(sequence: number, mutatedRecordJson: string): boolean {
    const row = this.policySnapshots.get(sequence);
    if (!row) return false;
    this.policySnapshots.set(sequence, { ...row, record_json: mutatedRecordJson });
    return true;
  }

  /** Test-only hook to simulate storage-level tampering on a persisted Foundry asset row. */
  tamperFoundryAssetPayloadForTest(assetId: string, mutatedPayloadJson: string): boolean {
    const row = this.foundryAssets.get(assetId);
    if (!row) return false;
    this.foundryAssets.set(assetId, { ...row, payload_json: mutatedPayloadJson });
    return true;
  }

  async transaction<T>(fn: (tx: SqlQueryExecutor) => Promise<T>): Promise<T> {
    const backup = this.exportSnapshot();
    try {
      return await fn(this);
    } catch (err) {
      this.receipts = new Map(backup.receipts.map((r) => [r.receipt_id, { ...r }]));
      this.policySnapshots = new Map(backup.policySnapshots.map((p) => [p.sequence, { ...p }]));
      this.foundryAssets = new Map(backup.foundryAssets.map((a) => [a.asset_id, { ...a }]));
      this.nextReceiptSeq = backup.nextReceiptSeq;
      throw err;
    }
  }

  async query<Row extends Record<string, unknown> = Record<string, unknown>>(
    sql: string,
    params: readonly unknown[] = [],
  ): Promise<SqlQueryResult<Row>> {
    const normalized = sql.replace(/\s+/g, " ").trim().toUpperCase();

    // ---- execution_receipts ----
    if (normalized.startsWith("SELECT RECEIPT_ID, PROVIDER_CLASS, RECEIPT_SHA256, PAYLOAD_JSON FROM EXECUTION_RECEIPTS WHERE RECEIPT_ID = $1")) {
      const id = String(params[0]);
      const row = this.receipts.get(id);
      const rows = row ? [row as unknown as Row] : [];
      return { rows, rowCount: rows.length };
    }

    if (normalized.startsWith("INSERT INTO EXECUTION_RECEIPTS")) {
      const receiptId = String(params[0]);
      const providerClass = String(params[1]);
      const familyId = String(params[2]);
      const verified = Boolean(params[3]);
      const receiptSha256 = String(params[4]);
      const payloadJson = String(params[5]);
      if (providerClass !== "CPU_LIVE" && providerClass !== "VIRTUAL_RESEARCH_SIMULATION_ONLY") {
        throw new Error("CHECK constraint violation on execution_receipts.provider_class");
      }
      if (this.receipts.has(receiptId)) {
        throw new Error("UNIQUE constraint violation on execution_receipts.receipt_id");
      }
      this.nextReceiptSeq += 1;
      const row: ReceiptRow = {
        receipt_id: receiptId,
        provider_class: providerClass,
        family_id: familyId,
        verified,
        receipt_sha256: receiptSha256,
        payload_json: payloadJson,
        seq: this.nextReceiptSeq,
      };
      this.receipts.set(receiptId, row);
      return { rows: [], rowCount: 1 };
    }

    if (normalized.startsWith("SELECT COUNT(*) AS CNT FROM EXECUTION_RECEIPTS WHERE PROVIDER_CLASS = $1")) {
      const providerClass = String(params[0]);
      let cnt = 0;
      for (const r of this.receipts.values()) {
        if (r.provider_class === providerClass) cnt += 1;
      }
      return { rows: [{ cnt } as unknown as Row], rowCount: 1 };
    }

    if (normalized.startsWith("SELECT PAYLOAD_JSON, PROVIDER_CLASS FROM EXECUTION_RECEIPTS")) {
      let list = [...this.receipts.values()].sort((a, b) => a.seq - b.seq);
      if (normalized.includes("WHERE PROVIDER_CLASS = $1")) {
        const providerClass = String(params[0]);
        list = list.filter((r) => r.provider_class === providerClass);
      }
      const rows = list.map((r) => ({
        payload_json: r.payload_json,
        provider_class: r.provider_class,
      })) as unknown as Row[];
      return { rows, rowCount: rows.length };
    }

    // ---- execution_policy_snapshots ----
    if (normalized.startsWith("SELECT COALESCE(MAX(SEQUENCE), 0) AS MAX_SEQ FROM EXECUTION_POLICY_SNAPSHOTS")) {
      let maxSeq = 0;
      for (const seq of this.policySnapshots.keys()) {
        if (seq > maxSeq) maxSeq = seq;
      }
      return { rows: [{ max_seq: maxSeq } as unknown as Row], rowCount: 1 };
    }

    if (normalized.startsWith("INSERT INTO EXECUTION_POLICY_SNAPSHOTS")) {
      const sequence = Number(params[0]);
      const policySha256 = String(params[1]);
      const snapshotSha256 = String(params[2]);
      const serializedPolicy = String(params[3]);
      const recordJson = String(params[4]);
      if (this.policySnapshots.has(sequence)) {
        throw new Error("UNIQUE constraint violation on execution_policy_snapshots.sequence");
      }
      this.policySnapshots.set(sequence, {
        sequence,
        policy_sha256: policySha256,
        snapshot_sha256: snapshotSha256,
        serialized_policy: serializedPolicy,
        record_json: recordJson,
      });
      return { rows: [], rowCount: 1 };
    }

    if (normalized.startsWith("SELECT RECORD_JSON FROM EXECUTION_POLICY_SNAPSHOTS ORDER BY SEQUENCE DESC LIMIT 1")) {
      const seqs = [...this.policySnapshots.keys()].sort((a, b) => b - a);
      if (seqs.length === 0) return { rows: [], rowCount: 0 };
      const latest = this.policySnapshots.get(seqs[0]);
      const rows = latest ? ([{ record_json: latest.record_json }] as unknown as Row[]) : [];
      return { rows, rowCount: rows.length };
    }

    if (normalized.startsWith("SELECT SEQUENCE FROM EXECUTION_POLICY_SNAPSHOTS ORDER BY SEQUENCE ASC")) {
      const seqs = [...this.policySnapshots.keys()].sort((a, b) => a - b);
      const rows = seqs.map((sequence) => ({ sequence })) as unknown as Row[];
      return { rows, rowCount: rows.length };
    }

    // ---- foundry_design_assets ----
    if (normalized.startsWith("SELECT COALESCE(MAX(PUBLISHED_AT_SEQ), 0) AS MAX_SEQ FROM FOUNDRY_DESIGN_ASSETS")) {
      let maxSeq = 0;
      for (const a of this.foundryAssets.values()) {
        if (a.published_at_seq > maxSeq) maxSeq = a.published_at_seq;
      }
      return { rows: [{ max_seq: maxSeq } as unknown as Row], rowCount: 1 };
    }

    if (normalized.startsWith("INSERT INTO FOUNDRY_DESIGN_ASSETS")) {
      const assetId = String(params[0]);
      const publishedAtSeq = Number(params[1]);
      const vertical = String(params[2]);
      const workloadKernel = String(params[3]);
      const parentAssetId = params[4] === null || params[4] === undefined ? null : String(params[4]);
      const assetSha256 = String(params[5]);
      const substrateClass = String(params[6]);
      const payloadJson = String(params[7]);
      if (substrateClass !== "VIRTUAL_SILICON_SIMULATION_ONLY") {
        throw new Error("CHECK constraint violation on foundry_design_assets.substrate_class");
      }
      if (this.foundryAssets.has(assetId)) {
        throw new Error("UNIQUE constraint violation on foundry_design_assets.asset_id");
      }
      if (parentAssetId !== null && !this.foundryAssets.has(parentAssetId)) {
        throw new Error("FOREIGN KEY violation on foundry_design_assets.parent_asset_id");
      }
      this.foundryAssets.set(assetId, {
        asset_id: assetId,
        published_at_seq: publishedAtSeq,
        vertical,
        workload_kernel: workloadKernel,
        parent_asset_id: parentAssetId,
        asset_sha256: assetSha256,
        substrate_class: substrateClass,
        payload_json: payloadJson,
      });
      return { rows: [], rowCount: 1 };
    }

    if (normalized.startsWith("SELECT PAYLOAD_JSON FROM FOUNDRY_DESIGN_ASSETS WHERE ASSET_ID = $1")) {
      const assetId = String(params[0]);
      const row = this.foundryAssets.get(assetId);
      const rows = row ? ([{ payload_json: row.payload_json }] as unknown as Row[]) : [];
      return { rows, rowCount: rows.length };
    }

    if (normalized.startsWith("SELECT PAYLOAD_JSON FROM FOUNDRY_DESIGN_ASSETS WHERE VERTICAL = $1 ORDER BY PUBLISHED_AT_SEQ ASC")) {
      const vertical = String(params[0]);
      const list = [...this.foundryAssets.values()]
        .filter((a) => a.vertical === vertical)
        .sort((a, b) => a.published_at_seq - b.published_at_seq);
      const rows = list.map((a) => ({ payload_json: a.payload_json })) as unknown as Row[];
      return { rows, rowCount: rows.length };
    }

    if (normalized.startsWith("SELECT PAYLOAD_JSON FROM FOUNDRY_DESIGN_ASSETS WHERE WORKLOAD_KERNEL = $1 ORDER BY PUBLISHED_AT_SEQ ASC")) {
      const kernel = String(params[0]);
      const list = [...this.foundryAssets.values()]
        .filter((a) => a.workload_kernel === kernel)
        .sort((a, b) => a.published_at_seq - b.published_at_seq);
      const rows = list.map((a) => ({ payload_json: a.payload_json })) as unknown as Row[];
      return { rows, rowCount: rows.length };
    }

    if (normalized.startsWith("SELECT PAYLOAD_JSON FROM FOUNDRY_DESIGN_ASSETS ORDER BY PUBLISHED_AT_SEQ ASC")) {
      const list = [...this.foundryAssets.values()].sort(
        (a, b) => a.published_at_seq - b.published_at_seq,
      );
      const rows = list.map((a) => ({ payload_json: a.payload_json })) as unknown as Row[];
      return { rows, rowCount: rows.length };
    }

    throw new Error("InProcessSqlTestHarness: unsupported SQL statement: " + sql);
  }
}
