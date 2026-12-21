/**
 * M180 - bounded, hash-chained, verified-only experience ledger (Workspace A memory).
 *
 * Each committed record binds a workload signature (family x size regime) to the verified strategy that
 * Run 1 characterization measured as best on real host CPU time, plus the independent-verifier digest.
 * Records are chained: recordSha256 = SHA-256(canonical payload including prevSha256).
 * Admission is proof-bounded: only records whose characterization outputs were all bit-exact verified
 * may be committed. Capacity is bounded; when full, the least-recently-committed signature is evicted
 * deterministically and the eviction is itself chained as a ledger event.
 * Serialization is sealed; loading re-verifies every record hash, the chain, and the seal, and fails closed.
 */
import {
  EXPERIENCE_LEDGER_SCHEMA,
  GENESIS_SHA256,
  deepFreeze,
  hashOf,
  type CpuFamilyId,
} from "./contract";

export interface StrategyMeasurement {
  readonly strategyId: string;
  readonly verified: boolean;
  readonly outputSha256: string;
  readonly medianCpuMs: number;
  readonly totalCpuMs: number;
}

export interface ExperienceRecordPayload {
  readonly schema: typeof EXPERIENCE_LEDGER_SCHEMA;
  readonly sequence: number;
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
  readonly prevSha256: string;
}

export interface ExperienceRecord extends ExperienceRecordPayload {
  readonly recordSha256: string;
}

export interface LedgerEvent {
  readonly kind: "COMMIT" | "EVICT";
  readonly signature: string;
  readonly sequence: number;
  readonly prevSha256: string;
  readonly eventSha256: string;
}

export interface SerializedLedger {
  readonly schema: typeof EXPERIENCE_LEDGER_SCHEMA;
  readonly capacity: number;
  readonly records: readonly ExperienceRecord[];
  readonly history: readonly ExperienceRecord[];
  readonly events: readonly LedgerEvent[];
  readonly headSha256: string;
  readonly sealSha256: string;
}

export type AdmissionResult =
  | { readonly accepted: true; readonly record: ExperienceRecord; readonly evictedSignature: string | null }
  | { readonly accepted: false; readonly reason: string };

export function signatureOf(familyId: CpuFamilyId, size: number): string {
  return familyId + "|n=" + String(size);
}

function recordHash(p: ExperienceRecordPayload): string {
  return hashOf(p);
}

export class BoundedExperienceLedger {
  readonly capacity: number;
  private records = new Map<string, ExperienceRecord>();
  /** Every committed record ever written (including evicted/superseded), so the chain stays verifiable. */
  private history: ExperienceRecord[] = [];
  private events: LedgerEvent[] = [];
  private head = GENESIS_SHA256;
  private nextSequence = 0;

  constructor(capacity: number) {
    if (!Number.isInteger(capacity) || capacity < 1) throw new Error("experience ledger capacity must be a positive integer");
    this.capacity = capacity;
  }

  get size(): number {
    return this.records.size;
  }

  headSha256(): string {
    return this.head;
  }

  listRecords(): readonly ExperienceRecord[] {
    return deepFreeze([...this.records.values()].sort((a, b) => a.sequence - b.sequence));
  }

  listHistory(): readonly ExperienceRecord[] {
    return deepFreeze([...this.history]);
  }

  listEvents(): readonly LedgerEvent[] {
    return deepFreeze([...this.events]);
  }

  /** Lookup verified experience for a signature. Returns null when cold. */
  lookup(signature: string): ExperienceRecord | null {
    return this.records.get(signature) ?? null;
  }

  commit(input: Omit<ExperienceRecordPayload, "schema" | "sequence" | "prevSha256">): AdmissionResult {
    if (input.measurements.length === 0) return { accepted: false, reason: "REJECTED_NO_MEASUREMENTS" };
    if (!input.measurements.every((m) => m.verified)) return { accepted: false, reason: "REJECTED_UNVERIFIED_CHARACTERIZATION" };
    if (!input.measurements.some((m) => m.strategyId === input.verifiedBestStrategyId)) {
      return { accepted: false, reason: "REJECTED_BEST_STRATEGY_NOT_MEASURED" };
    }
    if (!/^[0-9a-f]{64}$/.test(input.verifiedOutputSha256)) return { accepted: false, reason: "REJECTED_BAD_DIGEST" };

    let evictedSignature: string | null = null;
    const existing = this.records.get(input.signature);
    if (!existing && this.records.size >= this.capacity) {
      const oldest = [...this.records.values()].sort((a, b) => a.sequence - b.sequence)[0];
      this.records.delete(oldest.signature);
      evictedSignature = oldest.signature;
      const evSeq = this.nextSequence;
      this.nextSequence += 1;
      const evPayload = { kind: "EVICT" as const, signature: oldest.signature, sequence: evSeq, prevSha256: this.head };
      const evSha = hashOf(evPayload);
      this.events.push({ ...evPayload, eventSha256: evSha });
      this.head = evSha;
    }
    if (existing) this.records.delete(input.signature);

    const sequence = this.nextSequence;
    this.nextSequence += 1;
    const payload: ExperienceRecordPayload = {
      schema: EXPERIENCE_LEDGER_SCHEMA,
      sequence,
      signature: input.signature,
      familyId: input.familyId,
      size: input.size,
      candidateStrategyIds: [...input.candidateStrategyIds],
      measurements: input.measurements.map((m) => ({ ...m })),
      verifiedBestStrategyId: input.verifiedBestStrategyId,
      characterizationInputSha256: input.characterizationInputSha256,
      verifiedOutputSha256: input.verifiedOutputSha256,
      characterizationTotalCpuMs: input.characterizationTotalCpuMs,
      sourceRunId: input.sourceRunId,
      prevSha256: this.head,
    };
    const record: ExperienceRecord = deepFreeze({ ...payload, recordSha256: recordHash(payload) });
    this.records.set(record.signature, record);
    this.history.push(record);
    this.events.push({ kind: "COMMIT", signature: record.signature, sequence, prevSha256: record.prevSha256, eventSha256: record.recordSha256 });
    this.head = record.recordSha256;
    return { accepted: true, record, evictedSignature };
  }

  serialize(): string {
    const body = {
      schema: EXPERIENCE_LEDGER_SCHEMA,
      capacity: this.capacity,
      records: this.listRecords(),
      history: this.listHistory(),
      events: this.listEvents(),
      headSha256: this.head,
    };
    const sealed: SerializedLedger = { ...body, sealSha256: hashOf(body) };
    return JSON.stringify(sealed);
  }

  /** Cold restart: rebuild a brand-new ledger only from serialized, fully re-verified storage. */
  static deserialize(text: string): { ok: true; ledger: BoundedExperienceLedger } | { ok: false; reason: string } {
    let parsed: SerializedLedger;
    try {
      parsed = JSON.parse(text) as SerializedLedger;
    } catch {
      return { ok: false, reason: "REJECTED_UNPARSEABLE" };
    }
    if (!parsed || parsed.schema !== EXPERIENCE_LEDGER_SCHEMA) return { ok: false, reason: "REJECTED_SCHEMA" };
    const { sealSha256, ...body } = parsed;
    if (hashOf(body) !== sealSha256) return { ok: false, reason: "REJECTED_SEAL_MISMATCH" };
    const bySeq = new Map<number, ExperienceRecord>();
    for (const r of parsed.history) bySeq.set(r.sequence, r);
    let head = GENESIS_SHA256;
    let maxSeq = -1;
    for (const ev of parsed.events) {
      if (ev.prevSha256 !== head) return { ok: false, reason: "REJECTED_CHAIN_BREAK" };
      if (ev.kind === "COMMIT") {
        const r = bySeq.get(ev.sequence);
        if (!r) return { ok: false, reason: "REJECTED_MISSING_RECORD" };
        const { recordSha256, ...payload } = r;
        if (recordHash(payload) !== recordSha256 || recordSha256 !== ev.eventSha256) return { ok: false, reason: "REJECTED_RECORD_HASH_MISMATCH" };
        if (r.prevSha256 !== ev.prevSha256) return { ok: false, reason: "REJECTED_CHAIN_BREAK" };
      } else {
        const { eventSha256, ...p } = ev;
        if (hashOf(p) !== eventSha256) return { ok: false, reason: "REJECTED_EVENT_HASH_MISMATCH" };
      }
      head = ev.eventSha256;
      maxSeq = Math.max(maxSeq, ev.sequence);
    }
    if (head !== parsed.headSha256) return { ok: false, reason: "REJECTED_HEAD_MISMATCH" };
    if (parsed.records.length > parsed.capacity) return { ok: false, reason: "REJECTED_CAPACITY_EXCEEDED" };
    const histSeqs = new Set(parsed.history.map((r) => r.sequence));
    for (const r of parsed.records) {
      const h = parsed.history.find((x) => x.sequence === r.sequence);
      if (!histSeqs.has(r.sequence) || !h || h.recordSha256 !== r.recordSha256) return { ok: false, reason: "REJECTED_RETAINED_RECORD_NOT_IN_HISTORY" };
    }
    const ledger = new BoundedExperienceLedger(parsed.capacity);
    ledger.history = parsed.history.map((r) => deepFreeze({ ...r }));
    for (const r of parsed.records) ledger.records.set(r.signature, deepFreeze({ ...r }));
    ledger.events = parsed.events.map((e) => ({ ...e }));
    ledger.head = head;
    ledger.nextSequence = maxSeq + 1;
    return { ok: true, ledger };
  }
}
