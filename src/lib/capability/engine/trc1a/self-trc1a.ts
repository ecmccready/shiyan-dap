/**
 * TRC-1 Amendment A — lean .self() store (mechanism M2). Same guarantees as TRC-1's store (verify, retain, restart,
 * improve; append-only hash-chained journal; a restart recomputes every record checksum and every chain link and refuses
 * the whole file on any mismatch), at lower cost:
 *  - a record is deeply immutable: its value is a hex string of the unit's 128 value bytes and the record object is frozen;
 *  - its checksum is one sha256 over a short header plus that hex string (no number-to-text join);
 *  - a journal batch is serialized once; its hash covers the batch header and the ordered record checksums (a changed
 *    record breaks its own checksum; a dropped, added or reordered record breaks the batch hash);
 *  - admission re-verifies a record's checksum the first time this process sees that record object and remembers the
 *    verdict (sound because the record cannot change); a forged or altered record is a different object and is re-checked.
 * TRC-1's own store (trc1/self-trc1.ts) is unchanged and is not used by this amendment's E.
 */
import { hash } from "node:crypto";
import { appendFileSync, existsSync, readFileSync, writeFileSync } from "node:fs";
import type { MatTRC1 } from "../trc1/algebra-trc1";
import { contractIdTRC1, WORKLOAD_CONTRACT_TRC1, type WorkloadContractTRC1 } from "../trc1/contract-trc1";
import { envEqualTRC1, type EnvTRC1 } from "../trc1/air2a-adapter-trc1";

export type RecordTRC1A = {
  readonly provenance: string;
  readonly level: number;
  /** hex of the 16 float64 value entries (128 bytes, little-endian) */
  readonly valueHex: string;
  readonly env: EnvTRC1;
  readonly contract: string;
  readonly verified: boolean;
  readonly checksum: string;
};
const sha = (s: string) => hash("sha256", s, "hex");
export const envTextTRC1A = (e: EnvTRC1) => `${e.machineSha256}/${e.backend}/${e.cpus}/${e.cpusAllowedList}`;
export const valueHexTRC1A = (v: MatTRC1) => Buffer.from(v.buffer, v.byteOffset, v.byteLength).toString("hex");
export function valueOfHexTRC1A(h: string): MatTRC1 {
  const b = Buffer.from(h, "hex");
  const out = new Float64Array(b.length / 8);
  new Uint8Array(out.buffer).set(b);
  return out;
}
export function recordChecksumTRC1A(r: Omit<RecordTRC1A, "checksum">): string {
  return sha(`rec1a|${r.provenance}|${r.level}|${envTextTRC1A(r.env)}|${r.contract}|${r.verified ? 1 : 0}|${r.valueHex}`);
}
/** Batch hash over the batch header and its records' checksums in order (each checksum already covers its record's content). */
export const batchHashTRC1A = (seq: number, prev: string, label: string, envText: string, checksums: readonly string[]) => sha(`batch1a|${seq}|${prev}|${label}|${envText}|${checksums.join("")}`);

const CONTRACT_ID = contractIdTRC1(WORKLOAD_CONTRACT_TRC1);
/** Records whose checksum this process has recomputed and found equal (records are frozen, so the verdict cannot go stale). */
const checkedOnce = new WeakSet<RecordTRC1A>();
/** Decoded value per admitted record (decoded once; the record's hex string is the source of truth). */
const decoded = new WeakMap<RecordTRC1A, MatTRC1>();

export type AdmissionTRC1A = { action: "REUSE" | "TRANSFER" | "COMPUTE"; reasons: string[]; value: MatTRC1 | null; recomputedChecksum: boolean };
/**
 * Safe reuse admission, rules A1-A5 unchanged from TRC-1: A1 present; A2 checksum recomputes; A3 provenance equals the
 * requested unit's provenance; A4 same workload contract id; A5 verified before retention. Same environment -> REUSE,
 * other environment (AIR-2A's equality rule) -> TRANSFER; otherwise COMPUTE.
 */
export function admitTRC1A(rec: RecordTRC1A | undefined, provenance: string, running: { env: EnvTRC1; contract: WorkloadContractTRC1 }): AdmissionTRC1A {
  if (!rec) return { action: "COMPUTE", reasons: ["A1 no record"], value: null, recomputedChecksum: false };
  const reasons: string[] = [];
  let recomputed = false;
  if (!checkedOnce.has(rec)) {
    recomputed = true;
    if (!Object.isFrozen(rec) || recordChecksumTRC1A(rec) !== rec.checksum) reasons.push("A2 checksum");
    else checkedOnce.add(rec);
  }
  if (rec.provenance !== provenance) reasons.push("A3 provenance");
  const cid = running.contract === WORKLOAD_CONTRACT_TRC1 ? CONTRACT_ID : contractIdTRC1(running.contract);
  if (rec.contract !== cid) reasons.push("A4 contract");
  if (!rec.verified) reasons.push("A5 unverified");
  if (reasons.length) return { action: "COMPUTE", reasons, value: null, recomputedChecksum: recomputed };
  let v = decoded.get(rec);
  if (!v) { v = valueOfHexTRC1A(rec.valueHex); decoded.set(rec, v); }
  return { action: envEqualTRC1(rec.env, running.env) ? "REUSE" : "TRANSFER", reasons: [], value: v, recomputedChecksum: recomputed };
}

export type LoadResultTRC1A = { readonly ok: boolean; readonly reasons: string[]; readonly store: SelfStoreTRC1A; readonly batches: number; readonly head: string; readonly records: number };

export interface StoreLikeTRC1A {
  readonly env: EnvTRC1;
  get(provenance: string): RecordTRC1A | undefined;
  put(r: RecordTRC1A): boolean;
  makeRecord(provenance: string, level: number, value: MatTRC1, verified: boolean): RecordTRC1A;
  persist(path: string, label: string): { bytes: number; head: string; records: number };
}

type BatchLine = { seq: number; prev: string; label: string; env: EnvTRC1; records: [string, number, string, string, string][]; hash: string };

export class SelfStoreTRC1A implements StoreLikeTRC1A {
  readonly env: EnvTRC1;
  private readonly envText: string;
  private readonly map = new Map<string, RecordTRC1A>();
  private readonly order = new Map<string, number>();
  counter = 0;
  private pending: RecordTRC1A[] = [];
  seq = 0;
  head = "genesis";
  constructor(env: EnvTRC1) { this.env = env; this.envText = envTextTRC1A(env); }
  get size(): number { return this.map.size; }
  get(provenance: string): RecordTRC1A | undefined { return this.map.get(provenance); }
  makeRecord(provenance: string, level: number, value: MatTRC1, verified: boolean): RecordTRC1A {
    const body = { provenance, level, valueHex: valueHexTRC1A(value), env: this.env, contract: CONTRACT_ID, verified };
    const rec = Object.freeze({ ...body, checksum: sha(`rec1a|${provenance}|${level}|${this.envText}|${CONTRACT_ID}|${verified ? 1 : 0}|${body.valueHex}`) });
    if (verified) { checkedOnce.add(rec); decoded.set(rec, value); }
    return rec;
  }
  /** Retain a record (LEARN). Unverified or unfrozen records are never retained. */
  put(r: RecordTRC1A): boolean {
    if (!r.verified || !Object.isFrozen(r) || this.map.has(r.provenance)) return false;
    this.map.set(r.provenance, r);
    this.order.set(r.provenance, this.counter); this.counter += 1;
    this.pending.push(r);
    return true;
  }
  /** Append the records retained since the last persist as one chained batch (serialized once). */
  persist(path: string, label: string): { bytes: number; head: string; records: number } {
    const recs = this.pending;
    const recordsJson = JSON.stringify(recs.map((r) => [r.provenance, r.level, r.valueHex, r.contract, r.checksum]));
    const h = batchHashTRC1A(this.seq, this.head, label, this.envText, recs.map((r) => r.checksum));
    const line = `{"seq":${this.seq},"prev":${JSON.stringify(this.head)},"label":${JSON.stringify(label)},"env":${JSON.stringify(this.env)},"records":${recordsJson},"hash":"${h}"}\n`;
    if (this.seq === 0 && !existsSync(path)) writeFileSync(path, line); else appendFileSync(path, line);
    this.seq += 1; this.head = h; this.pending = [];
    return { bytes: Buffer.byteLength(line), head: h, records: recs.length };
  }
  entries(): RecordTRC1A[] { return [...this.map.values()]; }
  addedAt(provenance: string): number | undefined { return this.order.get(provenance); }
  view(): SelfViewTRC1A { return new SelfViewTRC1A(this, this.counter); }
  static load(path: string, running: EnvTRC1): LoadResultTRC1A {
    const store = new SelfStoreTRC1A(running);
    if (!existsSync(path)) return { ok: false, reasons: ["journal missing"], store, batches: 0, head: "genesis", records: 0 };
    const v = verifyJournalTRC1A(readFileSync(path, "utf8"));
    if (v.ok) for (const r of v.records) { store.map.set(r.provenance, r); store.order.set(r.provenance, store.counter); store.counter += 1; checkedOnce.add(r); }
    store.seq = v.batches; store.head = v.head;
    return { ok: v.ok, reasons: v.reasons, store: v.ok ? store : new SelfStoreTRC1A(running), batches: v.batches, head: v.head, records: v.ok ? v.records.length : 0 };
  }
}

/** Verify a journal: consecutive sequence numbers from 0, every prev link, every batch hash and every record checksum. */
export function verifyJournalTRC1A(text: string): { ok: boolean; reasons: string[]; batches: number; head: string; records: RecordTRC1A[] } {
  const reasons: string[] = [];
  const records: RecordTRC1A[] = [];
  const envs = new Map<string, EnvTRC1>();
  let prev = "genesis";
  let seq = 0;
  for (const line of text.split("\n").filter(Boolean)) {
    let b: BatchLine;
    try { b = JSON.parse(line) as BatchLine; } catch { reasons.push(`batch ${seq} is not JSON`); break; }
    const et = envTextTRC1A(b.env);
    if (!envs.has(et)) envs.set(et, b.env);
    const env = envs.get(et)!;
    if (b.seq !== seq) reasons.push(`batch ${seq}: sequence ${b.seq}`);
    if (b.prev !== prev) reasons.push(`batch ${seq}: chain link broken`);
    if (batchHashTRC1A(b.seq, b.prev, b.label, et, b.records.map((x) => x[4])) !== b.hash) reasons.push(`batch ${seq}: hash does not recompute`);
    for (const [provenance, level, valueHex, contract, checksum] of b.records) {
      const body = { provenance, level, valueHex, env, contract, verified: true };
      if (recordChecksumTRC1A(body) !== checksum) reasons.push(`batch ${seq}: record ${provenance.slice(0, 12)} checksum`);
      records.push(Object.freeze({ ...body, checksum }));
    }
    prev = b.hash; seq += 1;
    if (reasons.length) break;
  }
  return { ok: reasons.length === 0, reasons, batches: seq, head: prev, records };
}

/** Copy-on-write snapshot view (the fixed-depth sweep E@d): admits only records retained before the snapshot; writes stay local. */
export class SelfViewTRC1A implements StoreLikeTRC1A {
  readonly env: EnvTRC1;
  private readonly local: SelfStoreTRC1A;
  constructor(private readonly base: SelfStoreTRC1A, private readonly at: number) { this.env = base.env; this.local = new SelfStoreTRC1A(base.env); }
  get(provenance: string): RecordTRC1A | undefined {
    const l = this.local.get(provenance);
    if (l) return l;
    const i = this.base.addedAt(provenance);
    return i !== undefined && i < this.at ? this.base.get(provenance) : undefined;
  }
  put(r: RecordTRC1A): boolean { return this.get(r.provenance) ? false : this.local.put(r); }
  makeRecord(provenance: string, level: number, value: MatTRC1, verified: boolean): RecordTRC1A { return this.local.makeRecord(provenance, level, value, verified); }
  persist(path: string, label: string) { return this.local.persist(path, label); }
  get size(): number { return this.local.size; }
}
