/**
 * TRC-1 + ACVR-2 Amendment B — mechanism M1: deferred per-record verification at restart (the lean store of Amendment A,
 * same record and journal format, same admission rules A1-A5, same append-only hash-chained journal).
 *
 * #113 measured the restart LOAD of the unit journal at about 3 us per record (P2b: 6201 records, 0.023006), because the
 * loader recomputed every record checksum. The restart-1 load landed at n = 25 and pushed the cumulative curve back
 * above the baseline for n = 24..27 (A3 NOT MET). Amendment B's loader verifies, at load, the consecutive sequence
 * numbers, every chain link and every batch hash (each batch hash covers the batch header and the ordered record
 * checksums, so a changed, dropped, added or reordered checksum or batch refuses the whole file, as before). The one
 * check it defers is "a record's content recomputes to its checksum": a loaded record is admitted only after its
 * checksum is recomputed at its FIRST admission in this process (inside the primary's measured cost; counted in a
 * separate deferredChecks counter, not in ops.hash, because whether a record arrives by load or by computation depends
 * on where the restarts fall). A record whose content was altered in the journal is therefore never reused: admission
 * refuses it (A2) and the unit is recomputed. The full verifier (verifyJournalTRC1A, unchanged) still runs in the probes.
 * Loaded records stay journal tuples until first requested (materialized then; a snapshot view builds its own copy so
 * the base store is never changed by another arm).
 * Software-runtime evidence on CPUs only.
 */
import { hash } from "node:crypto";
import { appendFileSync, existsSync, readFileSync, writeFileSync } from "node:fs";
import { contractIdTRC1, WORKLOAD_CONTRACT_TRC1, type EnvTRC1, type MatTRC1, type WorkloadContractTRC1 } from "@/engine/trc1";
import { batchHashTRC1A, envTextTRC1A, recordChecksumTRC1A, valueHexTRC1A, valueOfHexTRC1A, type RecordTRC1A, type StoreLikeTRC1A } from "@/lib/capability/engine/trc1a/self-trc1a";
import { envEqualTRC1 } from "@/lib/capability/engine/trc1/air2a-adapter-trc1";

const sha = (s: string) => hash("sha256", s, "hex");
const CONTRACT_ID = contractIdTRC1(WORKLOAD_CONTRACT_TRC1);

/** Records whose checksum this process recomputed and found equal, or created itself (records are frozen). */
export class CheckMemoB {
  private readonly ok = new WeakSet<RecordTRC1A>();
  constructor(private readonly parent: CheckMemoB | null = null) {}
  has(r: RecordTRC1A): boolean { return this.ok.has(r) || (this.parent?.has(r) ?? false); }
  add(r: RecordTRC1A): void { this.ok.add(r); }
}
/** Records that arrived by the deferred loader (their first admission is a deferred check). */
const arrivedByLoad = new WeakSet<RecordTRC1A>();
const decodedB = new WeakMap<RecordTRC1A, MatTRC1>();

export type AdmissionB = { action: "REUSE" | "TRANSFER" | "COMPUTE"; reasons: string[]; value: MatTRC1 | null; recomputedChecksum: boolean; deferredCheck: boolean };

/** Admission A1-A5, the same rules as Amendment A's admitTRC1A; the memo decides whether the checksum must be recomputed. */
export function admitB(rec: RecordTRC1A | undefined, provenance: string, running: { env: EnvTRC1; contract: WorkloadContractTRC1 }, memo: CheckMemoB): AdmissionB {
  if (!rec) return { action: "COMPUTE", reasons: ["A1 no record"], value: null, recomputedChecksum: false, deferredCheck: false };
  const reasons: string[] = [];
  let recomputed = false;
  let deferred = false;
  if (!memo.has(rec)) {
    if (arrivedByLoad.has(rec)) deferred = true; else recomputed = true;
    if (!Object.isFrozen(rec) || recordChecksumTRC1A(rec) !== rec.checksum) reasons.push("A2 checksum");
    else memo.add(rec);
  }
  if (rec.provenance !== provenance) reasons.push("A3 provenance");
  const cid = running.contract === WORKLOAD_CONTRACT_TRC1 ? CONTRACT_ID : contractIdTRC1(running.contract);
  if (rec.contract !== cid) reasons.push("A4 contract");
  if (!rec.verified) reasons.push("A5 unverified");
  if (reasons.length) return { action: "COMPUTE", reasons, value: null, recomputedChecksum: recomputed, deferredCheck: deferred };
  let v = decodedB.get(rec);
  if (!v) { v = valueOfHexTRC1A(rec.valueHex); decodedB.set(rec, v); }
  return { action: envEqualTRC1(rec.env, running.env) ? "REUSE" : "TRANSFER", reasons: [], value: v, recomputedChecksum: recomputed, deferredCheck: deferred };
}

export interface StoreLikeB extends StoreLikeTRC1A { readonly memo: CheckMemoB }
export type LoadResultB = { readonly ok: boolean; readonly reasons: string[]; readonly store: StoreB; readonly batches: number; readonly head: string; readonly records: number; readonly deferred: number };
type RecordTupleB = [string, number, string, string, string];
type BatchLine = { seq: number; prev: string; label: string; env: EnvTRC1; records: RecordTupleB[]; hash: string };

export class StoreB implements StoreLikeB {
  readonly env: EnvTRC1;
  readonly memo = new CheckMemoB();
  private readonly envText: string;
  private readonly map = new Map<string, RecordTRC1A>();
  private readonly order = new Map<string, number>();
  /** M1: loaded records not yet requested in this process stay as their journal tuples (materialized on first get). */
  private readonly lazy = new Map<string, number>();
  private lazyTuples: RecordTupleB[] = [];
  private lazyEnvs: EnvTRC1[] = [];
  private lazyOrder: number[] = [];
  counter = 0;
  private pending: RecordTRC1A[] = [];
  seq = 0;
  head = "genesis";
  constructor(env: EnvTRC1) { this.env = env; this.envText = envTextTRC1A(env); }
  get size(): number { return this.map.size + this.lazy.size; }
  get(provenance: string): RecordTRC1A | undefined {
    const r = this.map.get(provenance);
    if (r !== undefined) return r;
    const i = this.lazy.get(provenance);
    return i === undefined ? undefined : this.materialize(provenance, i);
  }
  private build(provenance: string, i: number): RecordTRC1A {
    const t = this.lazyTuples[i]!;
    const r: RecordTRC1A = Object.freeze({ provenance, level: t[1], valueHex: t[2], env: this.lazyEnvs[i]!, contract: t[3], verified: true, checksum: t[4] });
    arrivedByLoad.add(r);
    return r;
  }
  private materialize(provenance: string, i: number): RecordTRC1A {
    const r = this.build(provenance, i);
    this.map.set(provenance, r); this.order.set(provenance, this.lazyOrder[i]!); this.lazy.delete(provenance);
    return r;
  }
  /** For snapshot views: the base record if materialized, else a view-private copy built from the tuple (the base store is not changed, so one arm never does work for another). */
  peek(provenance: string): RecordTRC1A | undefined {
    const r = this.map.get(provenance);
    if (r !== undefined) return r;
    const i = this.lazy.get(provenance);
    return i === undefined ? undefined : this.build(provenance, i);
  }
  makeRecord(provenance: string, level: number, value: MatTRC1, verified: boolean): RecordTRC1A {
    const valueHex = valueHexTRC1A(value);
    const rec: RecordTRC1A = Object.freeze({ provenance, level, valueHex, env: this.env, contract: CONTRACT_ID, verified, checksum: sha(`rec1a|${provenance}|${level}|${this.envText}|${CONTRACT_ID}|${verified ? 1 : 0}|${valueHex}`) });
    if (verified) { this.memo.add(rec); decodedB.set(rec, value); }
    return rec;
  }
  put(r: RecordTRC1A): boolean {
    if (!r.verified || !Object.isFrozen(r) || this.map.has(r.provenance) || this.lazy.has(r.provenance)) return false;
    this.map.set(r.provenance, r);
    this.order.set(r.provenance, this.counter); this.counter += 1;
    this.pending.push(r);
    return true;
  }
  persist(path: string, label: string): { bytes: number; head: string; records: number } {
    const recs = this.pending;
    const recordsJson = JSON.stringify(recs.map((r) => [r.provenance, r.level, r.valueHex, r.contract, r.checksum]));
    const h = batchHashTRC1A(this.seq, this.head, label, this.envText, recs.map((r) => r.checksum));
    const line = `{"seq":${this.seq},"prev":${JSON.stringify(this.head)},"label":${JSON.stringify(label)},"env":${JSON.stringify(this.env)},"records":${recordsJson},"hash":"${h}"}\n`;
    if (this.seq === 0 && !existsSync(path)) writeFileSync(path, line); else appendFileSync(path, line);
    this.seq += 1; this.head = h; this.pending = [];
    return { bytes: Buffer.byteLength(line), head: h, records: recs.length };
  }
  entries(): RecordTRC1A[] { for (const [p, i] of [...this.lazy]) this.materialize(p, i); return [...this.map.values()].sort((a, b) => this.order.get(a.provenance)! - this.order.get(b.provenance)!); }
  addedAt(provenance: string): number | undefined { const o = this.order.get(provenance); if (o !== undefined) return o; const i = this.lazy.get(provenance); return i === undefined ? undefined : this.lazyOrder[i]; }
  view(): ViewB { return new ViewB(this, this.counter); }
  /** Deferred-verification load (M1): sequence, chain links and batch hashes now; each record's checksum at its first admission. */
  static loadDeferred(path: string, running: EnvTRC1): LoadResultB {
    const empty = new StoreB(running);
    if (!existsSync(path)) return { ok: false, reasons: ["journal missing"], store: empty, batches: 0, head: "genesis", records: 0, deferred: 0 };
    const v = verifyChainTuplesB(readFileSync(path, "utf8"));
    if (!v.ok) return { ok: false, reasons: v.reasons, store: empty, batches: v.batches, head: v.head, records: 0, deferred: 0 };
    const store = new StoreB(running);
    store.lazyTuples = v.tuples; store.lazyEnvs = v.envs; store.lazyOrder = new Array<number>(v.tuples.length);
    for (let i = 0; i < v.tuples.length; i += 1) { const p = v.tuples[i]![0]; if (store.lazy.has(p)) continue; store.lazy.set(p, i); store.lazyOrder[i] = store.counter; store.counter += 1; }
    store.seq = v.batches; store.head = v.head;
    return { ok: true, reasons: [], store, batches: v.batches, head: v.head, records: store.size, deferred: store.size };
  }
}

/** Load-time verification of M1: consecutive sequence from 0, every prev link, every batch hash over the ordered record checksums. Record content checks are deferred to first admission; records stay journal tuples. */
export function verifyChainTuplesB(text: string): { ok: boolean; reasons: string[]; batches: number; head: string; tuples: RecordTupleB[]; envs: EnvTRC1[] } {
  const reasons: string[] = [];
  const tuples: RecordTupleB[] = [];
  const envs: EnvTRC1[] = [];
  const envByText = new Map<string, EnvTRC1>();
  let prev = "genesis";
  let seq = 0;
  for (const line of text.split("\n")) {
    if (!line) continue;
    let b: BatchLine;
    try { b = JSON.parse(line) as BatchLine; } catch { reasons.push(`batch ${seq} is not JSON`); break; }
    const et = envTextTRC1A(b.env);
    if (!envByText.has(et)) envByText.set(et, b.env);
    const env = envByText.get(et)!;
    if (b.seq !== seq) reasons.push(`batch ${seq}: sequence ${b.seq}`);
    if (b.prev !== prev) reasons.push(`batch ${seq}: chain link broken`);
    const sums = new Array<string>(b.records.length);
    for (let i = 0; i < b.records.length; i += 1) sums[i] = b.records[i]![4];
    if (batchHashTRC1A(b.seq, b.prev, b.label, et, sums) !== b.hash) reasons.push(`batch ${seq}: hash does not recompute`);
    if (reasons.length) break;
    for (const t of b.records) { tuples.push(t); envs.push(env); }
    prev = b.hash; seq += 1;
  }
  return { ok: reasons.length === 0, reasons, batches: seq, head: prev, tuples, envs };
}
/** The same verification, materializing every record (used by the probes and the TDD). */
export function verifyChainDeferredB(text: string): { ok: boolean; reasons: string[]; batches: number; head: string; records: RecordTRC1A[] } {
  const v = verifyChainTuplesB(text);
  const records = v.tuples.map(([provenance, level, valueHex, contract, checksum], i) => {
    const r: RecordTRC1A = Object.freeze({ provenance, level, valueHex, env: v.envs[i]!, contract, verified: true, checksum });
    arrivedByLoad.add(r);
    return r;
  });
  return { ok: v.ok, reasons: v.reasons, batches: v.batches, head: v.head, records };
}

/** Copy-on-write snapshot view (the fixed-depth sweep E″b@d): admits only records retained before the snapshot; writes and checksum verdicts stay local (a sweep arm never pre-pays a deferred check for the primary). */
export class ViewB implements StoreLikeB {
  readonly env: EnvTRC1;
  readonly memo: CheckMemoB;
  private readonly local: StoreB;
  private readonly cache = new Map<string, RecordTRC1A>();
  constructor(private readonly base: StoreB, private readonly at: number) { this.env = base.env; this.local = new StoreB(base.env); this.memo = new CheckMemoB(base.memo); }
  get(provenance: string): RecordTRC1A | undefined {
    const l = this.local.get(provenance);
    if (l) return l;
    const i = this.base.addedAt(provenance);
    if (i === undefined || i >= this.at) return undefined;
    let c = this.cache.get(provenance);
    if (c === undefined) { c = this.base.peek(provenance)!; this.cache.set(provenance, c); }
    return c;
  }
  put(r: RecordTRC1A): boolean { return this.get(r.provenance) ? false : this.local.put(r); }
  makeRecord(provenance: string, level: number, value: MatTRC1, verified: boolean): RecordTRC1A { const r = this.local.makeRecord(provenance, level, value, verified); if (verified) this.memo.add(r); return r; }
  persist(path: string, label: string) { return this.local.persist(path, label); }
  get size(): number { return this.local.size; }
}
