/**
 * TRC-1 .self(): verify, retain, restart and improve recursive structures. A retained record holds one verified unit's
 * value under its provenance digest, the environment that produced it and the workload contract id, with a sha256
 * checksum. Records are persisted as an append-only, hash-chained journal (one batch per workload); a restarted process
 * loads the journal, recomputes every record checksum and every chain link, and refuses the whole file on any mismatch.
 * "Improve" = later workloads admit earlier verified units instead of recomputing them (measured, not assumed).
 */
import { hash } from "node:crypto";
import { appendFileSync, existsSync, readFileSync, writeFileSync } from "node:fs";
import type { MatTRC1 } from "./algebra-trc1";
import { contractIdTRC1, WORKLOAD_CONTRACT_TRC1 } from "./contract-trc1";
import type { EnvTRC1 } from "./air2a-adapter-trc1";

export type RecordTRC1 = { readonly provenance: string; readonly level: number; readonly value: readonly number[]; readonly env: EnvTRC1; readonly contract: string; readonly verified: boolean; readonly checksum: string };
const sha = (s: string) => hash("sha256", s, "hex");
const envText = (e: EnvTRC1) => `${e.machineSha256}/${e.backend}/${e.cpus}/${e.cpusAllowedList}`;
export function recordChecksumTRC1(r: Omit<RecordTRC1, "checksum"> | RecordTRC1): string {
  return sha(`rec|${r.provenance}|${r.level}|${r.value.join(",")}|${envText(r.env)}|${r.contract}|${r.verified ? 1 : 0}`);
}
export const batchHashTRC1 = (seq: number, prev: string, label: string, records: readonly RecordTRC1[]) => sha(`batch|${seq}|${prev}|${label}|${JSON.stringify(records)}`);

export type LoadResultTRC1 = { readonly ok: boolean; readonly reasons: string[]; readonly store: SelfStoreTRC1; readonly batches: number; readonly head: string; readonly records: number };

/** What an arm needs from a store (the durable store, or a snapshot view of it). */
export interface StoreLikeTRC1 {
  readonly env: EnvTRC1;
  get(provenance: string): RecordTRC1 | undefined;
  put(r: RecordTRC1): boolean;
  makeRecord(provenance: string, level: number, value: MatTRC1 | readonly number[], verified: boolean): RecordTRC1;
  persist(path: string, label: string): { bytes: number; head: string; records: number };
}

export class SelfStoreTRC1 implements StoreLikeTRC1 {
  readonly env: EnvTRC1;
  private readonly map = new Map<string, RecordTRC1>();
  private readonly order = new Map<string, number>();
  /** number of records retained so far (insertion counter; a view at a counter value sees only earlier records) */
  counter = 0;
  private pending: RecordTRC1[] = [];
  seq = 0;
  head = "genesis";
  constructor(env: EnvTRC1) { this.env = env; }
  get size(): number { return this.map.size; }
  get(provenance: string): RecordTRC1 | undefined { return this.map.get(provenance); }
  has(provenance: string): boolean { return this.map.has(provenance); }
  makeRecord(provenance: string, level: number, value: MatTRC1 | readonly number[], verified: boolean): RecordTRC1 {
    const body = { provenance, level, value: Array.from(value), env: this.env, contract: contractIdTRC1(WORKLOAD_CONTRACT_TRC1), verified };
    return { ...body, checksum: recordChecksumTRC1(body) };
  }
  /** Retain a record (LEARN). Unverified records are never retained. */
  put(r: RecordTRC1): boolean {
    if (!r.verified || this.map.has(r.provenance)) return false;
    this.map.set(r.provenance, r);
    this.order.set(r.provenance, this.counter); this.counter += 1;
    this.pending.push(r);
    return true;
  }
  /** Append the records retained since the last persist as one chained batch. Returns bytes written and the new head. */
  persist(path: string, label: string): { bytes: number; head: string; records: number } {
    const records = this.pending;
    const hash = batchHashTRC1(this.seq, this.head, label, records);
    const line = `${JSON.stringify({ seq: this.seq, prev: this.head, label, records, hash })}\n`;
    if (this.seq === 0 && !existsSync(path)) writeFileSync(path, line); else appendFileSync(path, line);
    this.seq += 1; this.head = hash; this.pending = [];
    return { bytes: Buffer.byteLength(line), head: hash, records: records.length };
  }
  entries(): RecordTRC1[] { return [...this.map.values()]; }
  /** Insertion index of a record (undefined if absent). */
  addedAt(provenance: string): number | undefined { return this.order.get(provenance); }
  /** A snapshot view at the current counter: reads see only records retained before now; writes stay in the view. */
  view(): SelfViewTRC1 { return new SelfViewTRC1(this, this.counter); }
  /** Restart: load a journal into a fresh store for the running environment (records keep their source environment). */
  static load(path: string, running: EnvTRC1): LoadResultTRC1 {
    const store = new SelfStoreTRC1(running);
    const reasons: string[] = [];
    if (!existsSync(path)) return { ok: false, reasons: ["journal missing"], store, batches: 0, head: "genesis", records: 0 };
    const v = verifyJournalTRC1(readFileSync(path, "utf8"));
    reasons.push(...v.reasons);
    // intern identical environment objects (one shared object per distinct environment; values unchanged)
    const envs = new Map<string, EnvTRC1>();
    if (v.ok) for (const r of v.records) {
      const k = envText(r.env);
      if (!envs.has(k)) envs.set(k, r.env);
      store.map.set(r.provenance, { ...r, env: envs.get(k)! });
      store.order.set(r.provenance, store.counter); store.counter += 1;
    }
    store.seq = v.batches; store.head = v.head;
    return { ok: v.ok, reasons, store: v.ok ? store : new SelfStoreTRC1(running), batches: v.batches, head: v.head, records: v.ok ? v.records.length : 0 };
  }
}

/** Verify a journal: consecutive sequence numbers from 0, every prev link, every batch hash and every record checksum. */
export function verifyJournalTRC1(text: string): { ok: boolean; reasons: string[]; batches: number; head: string; records: RecordTRC1[] } {
  const reasons: string[] = [];
  const records: RecordTRC1[] = [];
  let prev = "genesis";
  let seq = 0;
  for (const line of text.split("\n").filter(Boolean)) {
    let b: { seq: number; prev: string; label: string; records: RecordTRC1[]; hash: string };
    try { b = JSON.parse(line) as typeof b; } catch { reasons.push(`batch ${seq} is not JSON`); break; }
    if (b.seq !== seq) reasons.push(`batch ${seq}: sequence ${b.seq}`);
    if (b.prev !== prev) reasons.push(`batch ${seq}: chain link broken`);
    if (batchHashTRC1(b.seq, b.prev, b.label, b.records) !== b.hash) reasons.push(`batch ${seq}: hash does not recompute`);
    for (const r of b.records) { if (recordChecksumTRC1(r) !== r.checksum) reasons.push(`batch ${seq}: record ${r.provenance.slice(0, 12)} checksum`); records.push(r); }
    prev = b.hash; seq += 1;
    if (reasons.length) break;
  }
  return { ok: reasons.length === 0, reasons, batches: seq, head: prev, records };
}

/**
 * A copy-on-write snapshot view of a store (used by the fixed-depth sweep E@d): it admits only records the base had
 * retained before the snapshot, retains new records locally, and persists them to its own scratch journal (real I/O,
 * its own chain). The base store is never modified.
 */
export class SelfViewTRC1 implements StoreLikeTRC1 {
  readonly env: EnvTRC1;
  private readonly local: SelfStoreTRC1;
  constructor(private readonly base: SelfStoreTRC1, private readonly at: number) { this.env = base.env; this.local = new SelfStoreTRC1(base.env); }
  get(provenance: string): RecordTRC1 | undefined {
    const l = this.local.get(provenance);
    if (l) return l;
    const i = this.base.addedAt(provenance);
    return i !== undefined && i < this.at ? this.base.get(provenance) : undefined;
  }
  put(r: RecordTRC1): boolean { return this.get(r.provenance) ? false : this.local.put(r); }
  makeRecord(provenance: string, level: number, value: MatTRC1 | readonly number[], verified: boolean): RecordTRC1 { return this.local.makeRecord(provenance, level, value, verified); }
  persist(path: string, label: string) { return this.local.persist(path, label); }
  get size(): number { return this.local.size; }
}
