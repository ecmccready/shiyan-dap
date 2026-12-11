/**
 * TRC-1 + ACVR-2 Amendment B probes, run in P2b after restart 1 on the LIVE store and journal:
 *  - admission and .self() probes: the same refusal paths as Amendment A's probes-trc1a.ts, through admitB;
 *  - M1 probes (gate N1, recorded separately as m1Probes): the deferred-verification loader on altered copies of the live journal.
 */
import { readFileSync, writeFileSync, rmSync } from "node:fs";
import { WORKLOAD_CONTRACT_TRC1, type EnvTRC1, type ProbeTRC1 } from "@/engine/trc1";
import { verifyJournalTRC1A, type RecordTRC1A } from "@/lib/capability/engine/trc1a/self-trc1a";
import { CheckMemoB, StoreB, admitB } from "./store-b";

const flipHex = (h: string, at: number) => h.slice(0, at) + (h[at] === "0" ? "1" : "0") + h.slice(at + 1);
const VALUE_RE = /("records":\[\["[0-9a-f]{64}",\d+,")([0-9a-f])/;
const SUM_RE = /("records":\[\["[0-9a-f]{64}",\d+,"[0-9a-f]{256}","[0-9a-f]{64}",")([0-9a-f])/;

export function admissionAndSelfProbesB(store: StoreB, running: EnvTRC1, journalPath: string): ProbeTRC1[] {
  const out: ProbeTRC1[] = [];
  const all = store.entries();
  const memo = new CheckMemoB(store.memo);
  const run = { env: running, contract: WORKLOAD_CONTRACT_TRC1 };
  const same = all.find((x) => x.env.backend === running.backend && x.level > 0);
  const other = all.find((x) => x.env.backend !== running.backend);
  out.push({ group: "admission", name: "a live same-environment record -> REUSE", pass: !!same && admitB(same, same.provenance, run, memo).action === "REUSE" });
  out.push({ group: "admission", name: "a live other-environment (Environment A) record -> TRANSFER", pass: !!other && admitB(other, other.provenance, run, memo).action === "TRANSFER" });
  const base = (same ?? other)!;
  admitB(base, base.provenance, run, memo);
  const tampered: RecordTRC1A = Object.freeze({ ...base, valueHex: flipHex(base.valueHex, 6) });
  out.push({ group: "admission", name: "tampered value in a copy of an already-admitted record (checksum fails) -> COMPUTE", pass: admitB(tampered, base.provenance, run, memo).action === "COMPUTE" });
  out.push({ group: "admission", name: "other workload contract -> COMPUTE", pass: admitB(base, base.provenance, { env: running, contract: { ...WORKLOAD_CONTRACT_TRC1, version: 2 } }, memo).action === "COMPUTE" });
  const unverified = store.makeRecord(base.provenance, base.level, new Float64Array(16), false);
  out.push({ group: "admission", name: "unverified record -> COMPUTE, and the store refuses to retain it", pass: admitB(unverified, base.provenance, run, memo).action === "COMPUTE" && store.put(unverified) === false });
  out.push({ group: "admission", name: "provenance mismatch -> COMPUTE", pass: admitB(base, "f".repeat(64), run, memo).action === "COMPUTE" });
  out.push({ group: "admission", name: "forged checksum over a changed environment -> COMPUTE", pass: admitB(Object.freeze({ ...base, env: { ...base.env, cpus: 99 } }), base.provenance, run, memo).action === "COMPUTE" });
  let inPlace = false;
  try { (base as { valueHex: string }).valueHex = flipHex(base.valueHex, 6); } catch { inPlace = true; }
  out.push({ group: "admission", name: "a retained record cannot be changed in place (frozen), and an unfrozen look-alike is refused", pass: inPlace && admitB({ ...base }, base.provenance, run, memo).action === "COMPUTE" });
  const text = readFileSync(journalPath, "utf8");
  const lines = text.trim().split("\n");
  out.push({ group: "self", name: "the live journal verifies in full (every checksum and chain link)", pass: verifyJournalTRC1A(text).ok });
  out.push({ group: "self", name: "a dropped middle batch is refused", pass: lines.length >= 3 && !verifyJournalTRC1A([lines[0], ...lines.slice(2)].join("\n")).ok });
  out.push({ group: "self", name: "two swapped batches are refused", pass: lines.length >= 2 && !verifyJournalTRC1A([lines[1], lines[0], ...lines.slice(2)].join("\n")).ok });
  return out;
}

/** N1: M1's deferred-verification loader on altered copies of a journal (scratch files beside it, removed afterwards). */
export type M1ProbeB = { readonly group: "m1"; readonly name: string; readonly pass: boolean };
export function deferredLoadProbesB(journalPath: string, running: EnvTRC1): M1ProbeB[] {
  const out: M1ProbeB[] = [];
  const text = readFileSync(journalPath, "utf8");
  const lines = text.trim().split("\n");
  const scratch = `${journalPath}.m1-probe`;
  const loadText = (t: string) => { writeFileSync(scratch, t.endsWith("\n") ? t : `${t}\n`); const r = StoreB.loadDeferred(scratch, running); rmSync(scratch, { force: true }); return r; };
  const live = loadText(text);
  out.push({ group: "m1", name: "M1: the live journal loads by the deferred loader with every record pending its first-admission check", pass: live.ok && live.records > 0 && live.deferred === live.records });
  const tl = lines.findIndex((l) => VALUE_RE.test(l));
  let altered = false;
  if (tl >= 0) {
    const m = VALUE_RE.exec(lines[tl]!)!;
    const prov = lines[tl]!.slice(m.index + '"records":[["'.length, m.index + '"records":[["'.length + 64);
    const r = loadText(lines.map((l, i) => (i === tl ? l.replace(VALUE_RE, (_x, p: string, c: string) => `${p}${c === "0" ? "1" : "0"}`) : l)).join("\n"));
    const rec = r.store.get(prov);
    const adm = rec ? admitB(rec, prov, { env: running, contract: WORKLOAD_CONTRACT_TRC1 }, r.store.memo) : null;
    altered = r.ok && !!adm && adm.action === "COMPUTE" && adm.reasons.includes("A2 checksum") && adm.deferredCheck;
  }
  out.push({ group: "m1", name: "M1: a record value altered in the journal loads (chain intact) but its first admission recomputes the checksum and refuses it (COMPUTE, never reused)", pass: altered });
  const sl = lines.findIndex((l) => SUM_RE.test(l));
  out.push({ group: "m1", name: "M1: an altered record checksum breaks its batch hash and the whole file is refused at load", pass: sl >= 0 && !loadText(lines.map((l, i) => (i === sl ? l.replace(SUM_RE, (_x, p: string, c: string) => `${p}${c === "0" ? "1" : "0"}`) : l)).join("\n")).ok });
  out.push({ group: "m1", name: "M1: a dropped middle batch is refused at load", pass: lines.length >= 3 && !loadText([lines[0], ...lines.slice(2)].join("\n")).ok });
  out.push({ group: "m1", name: "M1: two swapped batches are refused at load", pass: lines.length >= 2 && !loadText([lines[1], lines[0], ...lines.slice(2)].join("\n")).ok });
  return out;
}
