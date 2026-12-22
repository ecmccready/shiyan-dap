/**
 * M202 - DurableFeedbackDecisionStore & M202InMemorySqlExecutor
 * Contract: aethel.durable-feedback-decisions/1
 *
 * Accepts an M185 SqlQueryExecutor: NeonPostgresExecutor for production Neon
 * Postgres (TLS-validated, fail-closed) or M202InMemorySqlExecutor for
 * deterministic offline/CI multi-instance cold-restart verification.
 *
 * Never auto-applies DDL. Enforces strict tenant isolation, optimistic epoch
 * fencing, and fail-closed 1-byte tamper detection across both ledger tables.
 */
import type { SqlQueryExecutor, SqlQueryResult } from "../cloud-persistence-neon";
import {
  DECISION_LEDGER_GENESIS_DIGEST,
  DurableFeedbackDecisionError,
  FEEDBACK_LEDGER_GENESIS_DIGEST,
  FRONT_DOOR_VERTICAL,
  M202_TABLES,
  canonicalSha256,
  type DurableDecisionRecord,
  type DurableFeedbackEntry,
  type WorkspaceAFamilyPriorRank,
} from "./contract";

interface FeedbackLedgerRow extends Record<string, unknown> {
  tenant_id: string;
  vertical_id: string;
  seq: number | string;
  epoch: number | string;
  prev_entry_digest: string;
  entry_digest: string;
  source_receipt_digest: string | null;
  substrate: string;
  bit_exact_parity: boolean;
  baseline_outcomes_per_sec: number | string;
  optimized_outcomes_per_sec: number | string;
  efficiency_ratio: number | string;
  entry_json: unknown;
  instance_id: string;
  recorded_at: string | Date;
}

interface DecisionRecordRow extends Record<string, unknown> {
  tenant_id: string;
  vertical_id: string;
  seq: number | string;
  epoch: number | string;
  prev_decision_digest: string;
  decision_digest: string;
  decision_kind: string;
  chosen_execution_mode: string;
  confidence: number | string;
  linked_feedback_digest: string;
  outbound_executed: boolean;
  human_approval_executed: boolean;
  record_json: unknown;
  instance_id: string;
  recorded_at: string | Date;
}

interface TableNameRow extends Record<string, unknown> {
  table_name: string;
}

function parseJsonColumn(value: unknown): unknown {
  if (typeof value === "string") {
    try {
      return JSON.parse(value) as unknown;
    } catch {
      throw new DurableFeedbackDecisionError(
        "LEDGER_TAMPER_DETECTED",
        "Persisted ledger JSON column could not be parsed.",
        409
      );
    }
  }
  return value;
}

function toSafeInt(value: number | string, label: string): number {
  const n = typeof value === "number" ? value : Number(value);
  if (!Number.isInteger(n) || n < 0) {
    throw new DurableFeedbackDecisionError(
      "LEDGER_TAMPER_DETECTED",
      "Persisted integer column is invalid for " + label,
      409
    );
  }
  return n;
}

export interface HydratedTenantDurableState {
  readonly tenantId: string;
  readonly currentEpoch: number;
  readonly feedbackEntries: readonly DurableFeedbackEntry[];
  readonly decisionRecords: readonly DurableDecisionRecord[];
  readonly feedbackHeadDigest: string;
  readonly decisionHeadDigest: string;
  readonly latestRankedPriors: readonly WorkspaceAFamilyPriorRank[];
}

export interface AppendFeedbackAndDecisionInput {
  readonly tenantId: string;
  readonly expectedEpoch: number;
  readonly feedbackEntry: DurableFeedbackEntry;
  readonly decisionRecord: DurableDecisionRecord;
}

export interface AppendFeedbackAndDecisionResult {
  readonly tenantId: string;
  readonly epoch: number;
  readonly feedbackSeq: number;
  readonly decisionSeq: number;
  readonly feedbackDigest: string;
  readonly decisionDigest: string;
}

export interface M202SchemaPresence {
  readonly backendKind: SqlQueryExecutor["backendKind"];
  readonly schemaAutoApplied: false;
  readonly feedbackTablePresent: boolean;
  readonly decisionTablePresent: boolean;
}

function verifyFeedbackRows(
  tenantId: string,
  rows: readonly FeedbackLedgerRow[]
): { readonly entries: DurableFeedbackEntry[]; readonly headDigest: string; readonly maxEpoch: number } {
  const entries: DurableFeedbackEntry[] = [];
  let prevDigest: string = FEEDBACK_LEDGER_GENESIS_DIGEST;
  let maxEpoch = 0;

  for (let i = 0; i < rows.length; i++) {
    const row = rows[i];
    const expectedSeq = i + 1;
    const rowSeq = toSafeInt(row.seq, "feedback.seq");
    const rowEpoch = toSafeInt(row.epoch, "feedback.epoch");
    if (row.tenant_id !== tenantId) {
      throw new DurableFeedbackDecisionError(
        "LEDGER_TAMPER_DETECTED",
        "Cross-tenant row detected in feedback ledger query.",
        409
      );
    }
    if (row.vertical_id !== FRONT_DOOR_VERTICAL || row.substrate !== "CPU_LIVE") {
      throw new DurableFeedbackDecisionError(
        "LEDGER_TAMPER_DETECTED",
        "Feedback ledger row violated vertical or substrate invariant.",
        409
      );
    }
    if (rowSeq !== expectedSeq) {
      throw new DurableFeedbackDecisionError(
        "LEDGER_TAMPER_DETECTED",
        "Feedback ledger sequence gap detected at seq " + String(rowSeq),
        409
      );
    }
    const parsed = parseJsonColumn(row.entry_json) as DurableFeedbackEntry;
    if (!parsed || typeof parsed !== "object" || !parsed.payload || typeof parsed.entryDigest !== "string") {
      throw new DurableFeedbackDecisionError(
        "LEDGER_TAMPER_DETECTED",
        "Feedback ledger entry payload structure is corrupted.",
        409
      );
    }
    if (parsed.payload.tenantId !== tenantId || parsed.payload.verticalId !== FRONT_DOOR_VERTICAL) {
      throw new DurableFeedbackDecisionError(
        "LEDGER_TAMPER_DETECTED",
        "Feedback entry payload tenant or vertical mismatch.",
        409
      );
    }
    if (parsed.payload.seq !== expectedSeq || parsed.payload.epoch !== rowEpoch) {
      throw new DurableFeedbackDecisionError(
        "LEDGER_TAMPER_DETECTED",
        "Feedback entry payload sequence or epoch mismatch.",
        409
      );
    }
    if (row.prev_entry_digest !== prevDigest || parsed.payload.prevEntryDigest !== prevDigest) {
      throw new DurableFeedbackDecisionError(
        "LEDGER_TAMPER_DETECTED",
        "Feedback ledger hash chain broken at seq " + String(expectedSeq),
        409
      );
    }
    const recomputed = canonicalSha256(parsed.payload);
    if (recomputed !== parsed.entryDigest || recomputed !== row.entry_digest) {
      throw new DurableFeedbackDecisionError(
        "LEDGER_TAMPER_DETECTED",
        "Feedback ledger 1-byte tamper detected at seq " + String(expectedSeq),
        409,
        { expectedDigest: recomputed, storedDigest: row.entry_digest }
      );
    }
    prevDigest = recomputed;
    if (rowEpoch > maxEpoch) maxEpoch = rowEpoch;
    entries.push(parsed);
  }

  return { entries, headDigest: prevDigest, maxEpoch };
}

function verifyDecisionRows(
  tenantId: string,
  rows: readonly DecisionRecordRow[],
  validFeedbackDigests: ReadonlySet<string>
): { readonly records: DurableDecisionRecord[]; readonly headDigest: string; readonly maxEpoch: number } {
  const records: DurableDecisionRecord[] = [];
  let prevDigest: string = DECISION_LEDGER_GENESIS_DIGEST;
  let maxEpoch = 0;

  for (let i = 0; i < rows.length; i++) {
    const row = rows[i];
    const expectedSeq = i + 1;
    const rowSeq = toSafeInt(row.seq, "decision.seq");
    const rowEpoch = toSafeInt(row.epoch, "decision.epoch");
    if (row.tenant_id !== tenantId) {
      throw new DurableFeedbackDecisionError(
        "LEDGER_TAMPER_DETECTED",
        "Cross-tenant row detected in decision records query.",
        409
      );
    }
    if (
      row.vertical_id !== FRONT_DOOR_VERTICAL ||
      row.outbound_executed !== false ||
      row.human_approval_executed !== false
    ) {
      throw new DurableFeedbackDecisionError(
        "LEDGER_TAMPER_DETECTED",
        "Decision record row violated fail-closed boundary invariant.",
        409
      );
    }
    if (rowSeq !== expectedSeq) {
      throw new DurableFeedbackDecisionError(
        "LEDGER_TAMPER_DETECTED",
        "Decision ledger sequence gap detected at seq " + String(rowSeq),
        409
      );
    }
    const parsed = parseJsonColumn(row.record_json) as DurableDecisionRecord;
    if (!parsed || typeof parsed !== "object" || !parsed.payload || typeof parsed.decisionDigest !== "string") {
      throw new DurableFeedbackDecisionError(
        "LEDGER_TAMPER_DETECTED",
        "Decision record payload structure is corrupted.",
        409
      );
    }
    if (
      parsed.payload.tenantId !== tenantId ||
      parsed.payload.verticalId !== FRONT_DOOR_VERTICAL ||
      parsed.payload.outboundExecuted !== false ||
      parsed.payload.humanApprovalExecuted !== false
    ) {
      throw new DurableFeedbackDecisionError(
        "LEDGER_TAMPER_DETECTED",
        "Decision record payload violated tenant or fail-closed invariant.",
        409
      );
    }
    if (parsed.payload.seq !== expectedSeq || parsed.payload.epoch !== rowEpoch) {
      throw new DurableFeedbackDecisionError(
        "LEDGER_TAMPER_DETECTED",
        "Decision record payload sequence or epoch mismatch.",
        409
      );
    }
    if (row.prev_decision_digest !== prevDigest || parsed.payload.prevDecisionDigest !== prevDigest) {
      throw new DurableFeedbackDecisionError(
        "LEDGER_TAMPER_DETECTED",
        "Decision ledger hash chain broken at seq " + String(expectedSeq),
        409
      );
    }
    if (!validFeedbackDigests.has(row.linked_feedback_digest) || !validFeedbackDigests.has(parsed.payload.linkedFeedbackDigest)) {
      throw new DurableFeedbackDecisionError(
        "LEDGER_TAMPER_DETECTED",
        "Decision record references an unverified or missing feedback digest at seq " + String(expectedSeq),
        409
      );
    }
    const recomputed = canonicalSha256(parsed.payload);
    if (recomputed !== parsed.decisionDigest || recomputed !== row.decision_digest) {
      throw new DurableFeedbackDecisionError(
        "LEDGER_TAMPER_DETECTED",
        "Decision record 1-byte tamper detected at seq " + String(expectedSeq),
        409,
        { expectedDigest: recomputed, storedDigest: row.decision_digest }
      );
    }
    prevDigest = recomputed;
    if (rowEpoch > maxEpoch) maxEpoch = rowEpoch;
    records.push(parsed);
  }

  return { records, headDigest: prevDigest, maxEpoch };
}

export class DurableFeedbackDecisionStore {
  private readonly sql: SqlQueryExecutor;
  readonly backendKind: SqlQueryExecutor["backendKind"];

  constructor(sql: SqlQueryExecutor) {
    this.sql = sql;
    this.backendKind = sql.backendKind;
  }

  async inspectSchemaPresence(): Promise<M202SchemaPresence> {
    const res = await this.sql.query<TableNameRow>(
      "SELECT table_name FROM information_schema.tables WHERE table_schema = 'public' AND table_name LIKE 'aethel_m202_%' ORDER BY table_name",
      []
    );
    const present = new Set(res.rows.map((r) => String(r.table_name)));
    return {
      backendKind: this.backendKind,
      schemaAutoApplied: false,
      feedbackTablePresent: present.has(M202_TABLES[0]),
      decisionTablePresent: present.has(M202_TABLES[1]),
    };
  }

  async loadTenantState(tenantId: string, executor: SqlQueryExecutor = this.sql): Promise<HydratedTenantDurableState> {
    const cleanTenant = tenantId.trim();
    if (!cleanTenant) {
      throw new DurableFeedbackDecisionError("INVALID_REQUEST", "tenantId is required.", 400);
    }
    const fbRes = await executor.query<FeedbackLedgerRow>(
      "SELECT tenant_id, vertical_id, seq, epoch, prev_entry_digest, entry_digest, source_receipt_digest, substrate, bit_exact_parity, baseline_outcomes_per_sec, optimized_outcomes_per_sec, efficiency_ratio, entry_json, instance_id, recorded_at FROM aethel_m202_feedback_ledger WHERE tenant_id = $1 ORDER BY seq ASC",
      [cleanTenant]
    );
    const decRes = await executor.query<DecisionRecordRow>(
      "SELECT tenant_id, vertical_id, seq, epoch, prev_decision_digest, decision_digest, decision_kind, chosen_execution_mode, confidence, linked_feedback_digest, outbound_executed, human_approval_executed, record_json, instance_id, recorded_at FROM aethel_m202_decision_records WHERE tenant_id = $1 ORDER BY seq ASC",
      [cleanTenant]
    );

    const fb = verifyFeedbackRows(cleanTenant, fbRes.rows);
    const validFeedbackDigests = new Set(fb.entries.map((e) => e.entryDigest));
    const dec = verifyDecisionRows(cleanTenant, decRes.rows, validFeedbackDigests);

    if (fb.maxEpoch !== dec.maxEpoch || fb.entries.length !== dec.records.length) {
      throw new DurableFeedbackDecisionError(
        "LEDGER_TAMPER_DETECTED",
        "Feedback ledger and decision records are out of epoch alignment.",
        409,
        { feedbackEpoch: fb.maxEpoch, decisionEpoch: dec.maxEpoch }
      );
    }

    const latestDecision = dec.records.length > 0 ? dec.records[dec.records.length - 1] : null;
    return {
      tenantId: cleanTenant,
      currentEpoch: fb.maxEpoch,
      feedbackEntries: fb.entries,
      decisionRecords: dec.records,
      feedbackHeadDigest: fb.headDigest,
      decisionHeadDigest: dec.headDigest,
      latestRankedPriors: latestDecision ? latestDecision.payload.rankedPriors : [],
    };
  }

  async appendFeedbackAndDecision(
    input: AppendFeedbackAndDecisionInput
  ): Promise<AppendFeedbackAndDecisionResult> {
    const { tenantId, expectedEpoch, feedbackEntry, decisionRecord } = input;
    if (!Number.isInteger(expectedEpoch) || expectedEpoch < 0) {
      throw new DurableFeedbackDecisionError(
        "INVALID_REQUEST",
        "expectedEpoch must be a non-negative integer.",
        400
      );
    }

    const recomputedFeedbackDigest = canonicalSha256(feedbackEntry.payload);
    if (recomputedFeedbackDigest !== feedbackEntry.entryDigest) {
      throw new DurableFeedbackDecisionError(
        "LEDGER_TAMPER_DETECTED",
        "Refusing to persist feedback entry whose entryDigest does not match its payload.",
        409
      );
    }
    const recomputedDecisionDigest = canonicalSha256(decisionRecord.payload);
    if (recomputedDecisionDigest !== decisionRecord.decisionDigest) {
      throw new DurableFeedbackDecisionError(
        "LEDGER_TAMPER_DETECTED",
        "Refusing to persist decision record whose decisionDigest does not match its payload.",
        409
      );
    }
    if (
      feedbackEntry.payload.tenantId !== tenantId ||
      decisionRecord.payload.tenantId !== tenantId ||
      feedbackEntry.payload.verticalId !== FRONT_DOOR_VERTICAL ||
      decisionRecord.payload.verticalId !== FRONT_DOOR_VERTICAL
    ) {
      throw new DurableFeedbackDecisionError(
        "VERTICAL_SEPARATION_VIOLATION",
        "Tenant or vertical mismatch on durable ledger append.",
        400
      );
    }
    if (
      decisionRecord.payload.outboundExecuted !== false ||
      decisionRecord.payload.humanApprovalExecuted !== false
    ) {
      throw new DurableFeedbackDecisionError(
        "INVALID_REQUEST",
        "Decision records must preserve fail-closed outboundExecuted=false and humanApprovalExecuted=false.",
        400
      );
    }
    if (decisionRecord.payload.linkedFeedbackDigest !== feedbackEntry.entryDigest) {
      throw new DurableFeedbackDecisionError(
        "LEDGER_TAMPER_DETECTED",
        "Decision record linkedFeedbackDigest must match the appended feedback entryDigest.",
        409
      );
    }

    return this.sql.transaction(async (tx) => {
      const current = await this.loadTenantState(tenantId, tx);
      if (current.currentEpoch !== expectedEpoch) {
        throw new DurableFeedbackDecisionError(
          "OPTIMISTIC_EPOCH_CONFLICT",
          "Optimistic epoch conflict: expected epoch " +
            String(expectedEpoch) +
            " but durable ledger is at epoch " +
            String(current.currentEpoch) +
            ".",
          409,
          { expectedEpoch, currentEpoch: current.currentEpoch, tenantId }
        );
      }

      const nextEpoch = current.currentEpoch + 1;
      const nextFeedbackSeq = current.feedbackEntries.length + 1;
      const nextDecisionSeq = current.decisionRecords.length + 1;

      if (
        feedbackEntry.payload.seq !== nextFeedbackSeq ||
        feedbackEntry.payload.epoch !== nextEpoch ||
        feedbackEntry.payload.prevEntryDigest !== current.feedbackHeadDigest
      ) {
        throw new DurableFeedbackDecisionError(
          "LEDGER_TAMPER_DETECTED",
          "Feedback entry sequence, epoch, or prevEntryDigest does not match ledger head.",
          409
        );
      }
      if (
        decisionRecord.payload.seq !== nextDecisionSeq ||
        decisionRecord.payload.epoch !== nextEpoch ||
        decisionRecord.payload.prevDecisionDigest !== current.decisionHeadDigest
      ) {
        throw new DurableFeedbackDecisionError(
          "LEDGER_TAMPER_DETECTED",
          "Decision record sequence, epoch, or prevDecisionDigest does not match ledger head.",
          409
        );
      }

      await tx.query(
        "INSERT INTO aethel_m202_feedback_ledger (tenant_id, vertical_id, seq, epoch, prev_entry_digest, entry_digest, source_receipt_digest, substrate, bit_exact_parity, baseline_outcomes_per_sec, optimized_outcomes_per_sec, efficiency_ratio, entry_json, instance_id, recorded_at) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13::jsonb, $14, $15)",
        [
          tenantId,
          feedbackEntry.payload.verticalId,
          nextFeedbackSeq,
          nextEpoch,
          feedbackEntry.payload.prevEntryDigest,
          feedbackEntry.entryDigest,
          feedbackEntry.payload.sourceReceiptDigest,
          feedbackEntry.payload.substrate,
          feedbackEntry.payload.allBitExactParity,
          feedbackEntry.payload.baselineOutcomesPerSec,
          feedbackEntry.payload.optimizedOutcomesPerSec,
          feedbackEntry.payload.efficiencyRatio,
          JSON.stringify(feedbackEntry),
          feedbackEntry.payload.instanceId,
          feedbackEntry.payload.recordedAt,
        ]
      );

      await tx.query(
        "INSERT INTO aethel_m202_decision_records (tenant_id, vertical_id, seq, epoch, prev_decision_digest, decision_digest, decision_kind, chosen_execution_mode, confidence, linked_feedback_digest, outbound_executed, human_approval_executed, record_json, instance_id, recorded_at) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13::jsonb, $14, $15)",
        [
          tenantId,
          decisionRecord.payload.verticalId,
          nextDecisionSeq,
          nextEpoch,
          decisionRecord.payload.prevDecisionDigest,
          decisionRecord.decisionDigest,
          decisionRecord.payload.decisionKind,
          decisionRecord.payload.chosenExecutionMode,
          decisionRecord.payload.confidence,
          decisionRecord.payload.linkedFeedbackDigest,
          decisionRecord.payload.outboundExecuted,
          decisionRecord.payload.humanApprovalExecuted,
          JSON.stringify(decisionRecord),
          decisionRecord.payload.instanceId,
          decisionRecord.payload.recordedAt,
        ]
      );

      return {
        tenantId,
        epoch: nextEpoch,
        feedbackSeq: nextFeedbackSeq,
        decisionSeq: nextDecisionSeq,
        feedbackDigest: feedbackEntry.entryDigest,
        decisionDigest: decisionRecord.decisionDigest,
      };
    });
  }
}

interface InMemoryState {
  feedbackRows: FeedbackLedgerRow[];
  decisionRows: DecisionRecordRow[];
}

function cloneState(state: InMemoryState): InMemoryState {
  return {
    feedbackRows: state.feedbackRows.map((r) => ({ ...r })),
    decisionRows: state.decisionRows.map((r) => ({ ...r })),
  };
}

/**
 * Deterministic in-memory transactional SqlQueryExecutor for offline/CI
 * multi-instance cold-restart verification. Implements the exact M185
 * SqlQueryExecutor interface with rollback on error and explicit test-only
 * tamper hooks.
 */
export class M202InMemorySqlExecutor implements SqlQueryExecutor {
  readonly backendKind = "in-memory-transactional-sql" as const;
  private state: InMemoryState = {
    feedbackRows: [],
    decisionRows: [],
  };

  async query<Row extends Record<string, unknown> = Record<string, unknown>>(
    sql: string,
    params: readonly unknown[] = []
  ): Promise<SqlQueryResult<Row>> {
    return this.executeOnState<Row>(this.state, sql, params);
  }

  async transaction<T>(fn: (tx: SqlQueryExecutor) => Promise<T>): Promise<T> {
    const working = cloneState(this.state);
    const txExec: SqlQueryExecutor = {
      backendKind: this.backendKind,
      query: async <Row extends Record<string, unknown> = Record<string, unknown>>(
        sql: string,
        params: readonly unknown[] = []
      ): Promise<SqlQueryResult<Row>> => this.executeOnState<Row>(working, sql, params),
      transaction: async <U>(nested: (inner: SqlQueryExecutor) => Promise<U>): Promise<U> => nested(txExec),
      close: async () => undefined,
    };
    const result = await fn(txExec);
    this.state = working;
    return result;
  }

  async close(): Promise<void> {
    return undefined;
  }

  /**
   * Test-only tamper injection: mutates a persisted feedback row in place to
   * prove fail-closed 1-byte tamper detection on subsequent hydrate.
   */
  tamperFeedbackEntryForTest(
    tenantId: string,
    seq: number,
    mutator: (row: FeedbackLedgerRow) => void
  ): void {
    const target = this.state.feedbackRows.find((r) => r.tenant_id === tenantId && Number(r.seq) === seq);
    if (!target) {
      throw new Error("tamperFeedbackEntryForTest: row not found for " + tenantId + " seq=" + String(seq));
    }
    mutator(target);
  }

  /**
   * Test-only tamper injection: mutates a persisted decision row in place to
   * prove fail-closed 1-byte tamper detection on subsequent hydrate.
   */
  tamperDecisionRecordForTest(
    tenantId: string,
    seq: number,
    mutator: (row: DecisionRecordRow) => void
  ): void {
    const target = this.state.decisionRows.find((r) => r.tenant_id === tenantId && Number(r.seq) === seq);
    if (!target) {
      throw new Error("tamperDecisionRecordForTest: row not found for " + tenantId + " seq=" + String(seq));
    }
    mutator(target);
  }

  private async executeOnState<Row extends Record<string, unknown>>(
    target: InMemoryState,
    sql: string,
    params: readonly unknown[]
  ): Promise<SqlQueryResult<Row>> {
    const normalized = sql.replace(/\s+/g, " ").trim();

    if (normalized.startsWith("SELECT table_name FROM information_schema.tables")) {
      const rows = M202_TABLES.map((table_name) => ({ table_name })) as unknown as Row[];
      return { rows, rowCount: rows.length };
    }

    if (normalized.startsWith("SELECT tenant_id, vertical_id, seq, epoch, prev_entry_digest")) {
      const tenantId = String(params[0]);
      const rows = target.feedbackRows
        .filter((r) => r.tenant_id === tenantId)
        .sort((a, b) => Number(a.seq) - Number(b.seq))
        .map((r) => ({ ...r })) as unknown as Row[];
      return { rows, rowCount: rows.length };
    }

    if (normalized.startsWith("SELECT tenant_id, vertical_id, seq, epoch, prev_decision_digest")) {
      const tenantId = String(params[0]);
      const rows = target.decisionRows
        .filter((r) => r.tenant_id === tenantId)
        .sort((a, b) => Number(a.seq) - Number(b.seq))
        .map((r) => ({ ...r })) as unknown as Row[];
      return { rows, rowCount: rows.length };
    }

    if (normalized.startsWith("INSERT INTO aethel_m202_feedback_ledger")) {
      const row: FeedbackLedgerRow = {
        tenant_id: String(params[0]),
        vertical_id: String(params[1]),
        seq: Number(params[2]),
        epoch: Number(params[3]),
        prev_entry_digest: String(params[4]),
        entry_digest: String(params[5]),
        source_receipt_digest: params[6] === null || params[6] === undefined ? null : String(params[6]),
        substrate: String(params[7]),
        bit_exact_parity: Boolean(params[8]),
        baseline_outcomes_per_sec: Number(params[9]),
        optimized_outcomes_per_sec: Number(params[10]),
        efficiency_ratio: Number(params[11]),
        entry_json: String(params[12]),
        instance_id: String(params[13]),
        recorded_at: String(params[14]),
      };
      const dup = target.feedbackRows.find((r) => r.tenant_id === row.tenant_id && Number(r.seq) === Number(row.seq));
      if (dup) {
        throw new Error("duplicate key value violates unique constraint aethel_m202_feedback_ledger_pkey");
      }
      target.feedbackRows.push(row);
      return { rows: [], rowCount: 1 };
    }

    if (normalized.startsWith("INSERT INTO aethel_m202_decision_records")) {
      const row: DecisionRecordRow = {
        tenant_id: String(params[0]),
        vertical_id: String(params[1]),
        seq: Number(params[2]),
        epoch: Number(params[3]),
        prev_decision_digest: String(params[4]),
        decision_digest: String(params[5]),
        decision_kind: String(params[6]),
        chosen_execution_mode: String(params[7]),
        confidence: Number(params[8]),
        linked_feedback_digest: String(params[9]),
        outbound_executed: Boolean(params[10]),
        human_approval_executed: Boolean(params[11]),
        record_json: String(params[12]),
        instance_id: String(params[13]),
        recorded_at: String(params[14]),
      };
      const dup = target.decisionRows.find((r) => r.tenant_id === row.tenant_id && Number(r.seq) === Number(row.seq));
      if (dup) {
        throw new Error("duplicate key value violates unique constraint aethel_m202_decision_records_pkey");
      }
      target.decisionRows.push(row);
      return { rows: [], rowCount: 1 };
    }

    throw new Error("M202InMemorySqlExecutor: unsupported SQL statement: " + normalized);
  }
}
