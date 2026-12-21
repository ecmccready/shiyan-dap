/**
 * M181 - tamper-evident hash-chained audit ledger and structured observability recorder.
 *
 * Audit entries are chained: entrySha256 = SHA-256(canonical payload including prevSha256).
 * The ledger is sealed on serialization; loading re-verifies every entry hash, the chain, the head,
 * and the seal, and fails closed with an explicit rejection reason.
 *
 * Observability spans record every transaction with its stage trace, stage durations, status,
 * workbenchId, and principalId.
 */
import { canonicalJson, deepFreeze, hashOf } from "../autonomous-optimization-proof/contract";
import { AUDIT_LEDGER_SCHEMA, type StageTrace, type TransactionStatus } from "./contract";

const GENESIS = "0".repeat(64);

export interface AuditEntryPayload {
  readonly schema: typeof AUDIT_LEDGER_SCHEMA;
  readonly sequence: number;
  readonly eventType: string;
  readonly tenantId: string;
  readonly workbenchId: string | null;
  readonly principalId: string | null;
  readonly transactionId: string | null;
  readonly outcome: string;
  readonly detail: Readonly<Record<string, string | number | boolean | null>>;
  readonly prevSha256: string;
}

export interface AuditEntry extends AuditEntryPayload {
  readonly entrySha256: string;
}

export interface SerializedAuditLedger {
  readonly schema: typeof AUDIT_LEDGER_SCHEMA;
  readonly entries: readonly AuditEntry[];
  readonly headSha256: string;
  readonly sealSha256: string;
}

export interface AuditAppendInput {
  readonly eventType: string;
  readonly tenantId: string;
  readonly workbenchId?: string | null;
  readonly principalId?: string | null;
  readonly transactionId?: string | null;
  readonly outcome: string;
  readonly detail?: Readonly<Record<string, string | number | boolean | null>>;
}

export type AuditIntegrity = { readonly ok: true } | { readonly ok: false; readonly reason: string };

export class AuditLedger {
  private entries: AuditEntry[] = [];
  private head = GENESIS;

  get length(): number {
    return this.entries.length;
  }

  headSha256(): string {
    return this.head;
  }

  list(): readonly AuditEntry[] {
    return deepFreeze(this.entries.map((e) => ({ ...e })));
  }

  append(input: AuditAppendInput): AuditEntry {
    const payload: AuditEntryPayload = {
      schema: AUDIT_LEDGER_SCHEMA,
      sequence: this.entries.length,
      eventType: input.eventType,
      tenantId: input.tenantId,
      workbenchId: input.workbenchId ?? null,
      principalId: input.principalId ?? null,
      transactionId: input.transactionId ?? null,
      outcome: input.outcome,
      detail: { ...(input.detail ?? {}) },
      prevSha256: this.head,
    };
    const entry: AuditEntry = deepFreeze({ ...payload, entrySha256: hashOf(payload) });
    this.entries.push(entry);
    this.head = entry.entrySha256;
    return entry;
  }

  verifyIntegrity(): AuditIntegrity {
    return AuditLedger.verifyEntries(this.entries, this.head);
  }

  static verifyEntries(entries: readonly AuditEntry[], expectedHead: string): AuditIntegrity {
    let head = GENESIS;
    for (let i = 0; i < entries.length; i += 1) {
      const e = entries[i];
      if (e.sequence !== i) return { ok: false, reason: "REJECTED_AUDIT_SEQUENCE" };
      if (e.prevSha256 !== head) return { ok: false, reason: "REJECTED_AUDIT_CHAIN_BREAK" };
      const { entrySha256, ...payload } = e;
      if (hashOf(payload) !== entrySha256) return { ok: false, reason: "REJECTED_AUDIT_TAMPER" };
      head = entrySha256;
    }
    if (head !== expectedHead) return { ok: false, reason: "REJECTED_AUDIT_HEAD_MISMATCH" };
    return { ok: true };
  }

  serialize(): string {
    const body = { schema: AUDIT_LEDGER_SCHEMA, entries: this.list(), headSha256: this.head };
    const sealed: SerializedAuditLedger = { ...body, sealSha256: hashOf(body) };
    return canonicalJson(sealed);
  }

  static deserialize(text: string): { ok: true; ledger: AuditLedger } | { ok: false; reason: string } {
    let parsed: SerializedAuditLedger;
    try {
      parsed = JSON.parse(text) as SerializedAuditLedger;
    } catch {
      return { ok: false, reason: "REJECTED_AUDIT_UNPARSEABLE" };
    }
    if (!parsed || parsed.schema !== AUDIT_LEDGER_SCHEMA || !Array.isArray(parsed.entries)) {
      return { ok: false, reason: "REJECTED_AUDIT_SCHEMA" };
    }
    const { sealSha256, ...body } = parsed;
    if (hashOf(body) !== sealSha256) return { ok: false, reason: "REJECTED_AUDIT_SEAL_MISMATCH" };
    const integrity = AuditLedger.verifyEntries(parsed.entries, parsed.headSha256);
    if (!integrity.ok) return integrity;
    const ledger = new AuditLedger();
    ledger.entries = parsed.entries.map((e) => deepFreeze({ ...e }));
    ledger.head = parsed.headSha256;
    return { ok: true, ledger };
  }
}

export interface TransactionSpan {
  readonly spanId: string;
  readonly transactionId: string;
  readonly workbenchId: string;
  readonly principalId: string;
  readonly idempotencyKey: string;
  readonly status: TransactionStatus;
  readonly stages: readonly StageTrace[];
  readonly totalDurationMs: number;
  readonly substrate: "CPU_LIVE";
}

export class ObservabilityRecorder {
  private spans: TransactionSpan[] = [];

  record(span: TransactionSpan): void {
    this.spans.push(deepFreeze({ ...span, stages: span.stages.map((s) => ({ ...s })) }));
  }

  list(): readonly TransactionSpan[] {
    return deepFreeze(this.spans.map((s) => ({ ...s })));
  }

  restore(spans: readonly TransactionSpan[]): void {
    this.spans = spans.map((s) => deepFreeze({ ...s, stages: s.stages.map((t) => ({ ...t })) }));
  }

  spansFor(transactionId: string): readonly TransactionSpan[] {
    return this.spans.filter((s) => s.transactionId === transactionId);
  }
}
