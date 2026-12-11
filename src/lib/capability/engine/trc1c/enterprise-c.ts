/**
 * TRC-1 + ACVR-2 Amendment C — enterprise track: a repo Workbench task (NOT a customer or production workload).
 * Acceptance re-verification of committed hash-chained evidence journals. PLAIN = verifyJournalTRC1A (imported
 * unchanged) on the whole packet. REUSE = the Workspace looks up the longest stored verified prefix of the same journal,
 * confirms it byte-identical by SHA-256, and the Workbench verifies only the remaining batches from the stored chain state
 * with verifyJournalFromC, which performs the same per-batch work as verifyJournalTRC1A (asserted by the TDD on every
 * committed journal). A mismatch falls back to full verification. Every REUSE cost (hash, lookup, update) is timed.
 */
import { createHash } from "node:crypto";
import { prngTRC1, type EnvTRC1 } from "@/engine/trc1";
import { batchHashTRC1A, envTextTRC1A, recordChecksumTRC1A, verifyJournalTRC1A, type RecordTRC1A } from "@/lib/capability/engine/trc1a/self-trc1a";
import { shuffledACVR2 } from "@/workbench/execution/executor";

type BatchLineC = { seq: number; prev: string; label: string; env: EnvTRC1; hash: string; records: [string, number, string, string, string][] };
export type ChainStateC = { readonly batches: number; readonly head: string; readonly records: number };
export type VerifyOutC = { ok: boolean; reasons: string[]; batches: number; head: string; records: number };

/** Verify batches of `text` continuing from `from` (genesis when null). Same per-batch work as verifyJournalTRC1A. */
export function verifyJournalFromC(text: string, from: ChainStateC | null): VerifyOutC {
  const reasons: string[] = [];
  const records: RecordTRC1A[] = [];
  const envs = new Map<string, EnvTRC1>();
  let prev = from?.head ?? "genesis";
  let seq = from?.batches ?? 0;
  for (const line of text.split("\n").filter(Boolean)) {
    let b: BatchLineC;
    try { b = JSON.parse(line) as BatchLineC; } catch { reasons.push(`batch ${seq} is not JSON`); break; }
    const et = envTextTRC1A(b.env);
    if (!envs.has(et)) envs.set(et, b.env);
    const env = envs.get(et)!;
    if (b.seq !== seq) reasons.push(`batch ${seq}: sequence ${b.seq}`);
    if (b.prev !== prev) reasons.push(`batch ${seq}: chain link broken`);
    if (batchHashTRC1A(b.seq, b.prev, b.label, et, b.records.map((x) => x[4])) !== b.hash) reasons.push(`batch ${seq}: hash does not recompute`);
    for (const [provenance, level, valueHex, contract, checksum] of b.records) {
      const body = { provenance, level, valueHex, env, contract, verified: true };
      if (recordChecksumTRC1A(body) !== checksum) reasons.push(`batch ${seq}: record ${provenance.slice(0, 12)} checksum`);
      records.push(Object.freeze({ ...body, checksum }) as RecordTRC1A);
    }
    prev = b.hash; seq += 1;
    if (reasons.length) break;
  }
  return { ok: reasons.length === 0, reasons, batches: seq, head: prev, records: (from?.records ?? 0) + records.length };
}

export const outputOfC = (v: { ok: boolean; batches: number; head: string; records: number }) => `${v.ok ? "ok" : "refused"}|${v.batches}|${v.records}|${v.head}`;
export function plainC(text: string): VerifyOutC { const v = verifyJournalTRC1A(text); return { ok: v.ok, reasons: v.reasons, batches: v.batches, head: v.head, records: v.records.length }; }

type Stored = { bytes: number; sha256: string; state: ChainStateC };
/** Workspace memory of verified prefixes, per journal. */
export class VerifiedPrefixStoreC {
  private readonly m = new Map<string, Stored[]>();
  reuseHits = 0; fallbacks = 0; cold = 0;
  run(journal: string, text: string): VerifyOutC & { reused: number } {
    const cands = (this.m.get(journal) ?? []).filter((s) => s.bytes <= text.length).sort((a, b) => b.bytes - a.bytes);
    let out: VerifyOutC | null = null;
    let reused = 0;
    for (const c of cands.slice(0, 1)) {
      const sha = createHash("sha256").update(text.slice(0, c.bytes)).digest("hex");
      if (sha === c.sha256) { out = verifyJournalFromC(text.slice(c.bytes), c.state); reused = c.state.batches; this.reuseHits += 1; } else this.fallbacks += 1;
    }
    if (!out) { if (!cands.length) this.cold += 1; out = verifyJournalFromC(text, null); }
    if (out.ok) {
      const list = this.m.get(journal) ?? [];
      if (!list.some((s) => s.bytes === text.length)) list.push({ bytes: text.length, sha256: createHash("sha256").update(text).digest("hex"), state: { batches: out.batches, head: out.head, records: out.records } });
      this.m.set(journal, list);
    }
    return { ...out, reused };
  }
}

export type PacketC = { readonly id: string; readonly journal: string; readonly batches: number };
/** Per journal: `perJournal - 1` distinct prefix lengths from [minPrefix, total - 1] plus the full journal, ascending; journals interleaved by the seed. */
export function packetScheduleC(journals: readonly { id: string; total: number }[], seed: number, perJournal: number, minPrefix: number): PacketC[] {
  const rng = prngTRC1(seed);
  const queues = journals.map((j) => {
    const pool = Array.from({ length: j.total - minPrefix }, (_, i) => minPrefix + i);
    const pick: number[] = [];
    while (pick.length < perJournal - 1) { const x = pool.splice(rng() % pool.length, 1)[0]!; pick.push(x); }
    return [...pick.sort((a, b) => a - b), j.total].map((n, i) => ({ id: `${j.id}#${i + 1}`, journal: j.id, batches: n }));
  });
  const slots = shuffledACVR2(queues.flatMap((q, qi) => q.map(() => qi)), seed + 1);
  const pos = queues.map(() => 0);
  return slots.map((qi) => queues[qi]![pos[qi]!++]!);
}
export const prefixTextC = (lines: readonly string[], n: number) => lines.slice(0, n).join("\n") + "\n";

export type EnterpriseRunC = { packet: string; journal: string; batches: number; arm: "PLAIN" | "REUSE"; order: number; ns: number; priced: number; output: string; reusedBatches: number };
/** Run the packet sequence through both arms (seeded random arm order per packet), timing each arm with hrtime. */
export function runEnterpriseC(texts: ReadonlyMap<string, string>, packets: readonly PacketC[], seed: number, price: number) {
  const lines = new Map([...texts].map(([k, v]) => [k, v.split("\n").filter(Boolean)]));
  const store = new VerifiedPrefixStoreC();
  const runs: EnterpriseRunC[] = [];
  packets.forEach((p, i) => {
    const text = prefixTextC(lines.get(p.journal)!, p.batches);
    const arms = shuffledACVR2(["PLAIN", "REUSE"] as const, seed + 100 + i);
    arms.forEach((arm, order) => {
      const t0 = process.hrtime.bigint();
      const v = arm === "PLAIN" ? { ...plainC(text), reused: 0 } : store.run(p.journal, text);
      const ns = Number(process.hrtime.bigint() - t0);
      runs.push({ packet: p.id, journal: p.journal, batches: p.batches, arm, order, ns, priced: (ns * price) / 1e9, output: outputOfC(v), reusedBatches: v.reused });
    });
  });
  return { runs, reuseHits: store.reuseHits, fallbacks: store.fallbacks, cold: store.cold };
}

export type TamperProbeC = { name: string; plain: string; reuse: string; pass: boolean };
/** Tamper probes on a fresh store warmed with a clean prefix: a changed byte inside the stored prefix, a truncated batch, a broken link. */
export function tamperProbesC(journal: string, text: string): TamperProbeC[] {
  const lines = text.split("\n").filter(Boolean);
  const half = Math.max(2, Math.floor(lines.length / 2));
  const cases: { name: string; t: string }[] = [];
  const flip = [...lines]; const l1 = flip[1]!; const at = l1.lastIndexOf("\"hash\":\"") + 10; flip[1] = l1.slice(0, at) + (l1[at] === "0" ? "1" : "0") + l1.slice(at + 1); cases.push({ name: "changed byte inside the stored prefix", t: flip.join("\n") + "\n" });
  const trunc = [...lines]; trunc[lines.length - 1] = trunc[lines.length - 1]!.slice(0, Math.floor(trunc[lines.length - 1]!.length / 2)); cases.push({ name: "truncated last batch", t: trunc.join("\n") + "\n" });
  const swap = [...lines]; [swap[half], swap[half + 1]] = [swap[half + 1]!, swap[half]!]; cases.push({ name: "broken link (two batches swapped after the stored prefix)", t: swap.join("\n") + "\n" });
  return cases.map(({ name, t }) => {
    const store = new VerifiedPrefixStoreC();
    store.run(journal, prefixTextC(lines, half));
    const plain = outputOfC(plainC(t));
    const reuse = outputOfC(store.run(journal, t));
    return { name, plain, reuse, pass: plain === reuse && plain.startsWith("refused") };
  });
}
