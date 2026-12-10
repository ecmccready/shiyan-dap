/**
 * TRC-1 Amendment A probes. Contract and depth probes are TRC-1's, unchanged (contractAndDepthProbesTRC1, run in P2a).
 * Admission and .self() probes run in P2b after the restart on the LIVE lean store and journal: every refusal path of
 * TRC-1's probes, plus the two new ones the lean store needs (an altered copy of an already-admitted record is
 * re-checked and refused; a record cannot be changed in place).
 */
import { readFileSync } from "node:fs";
import { WORKLOAD_CONTRACT_TRC1, type EnvTRC1 } from "../trc1/acvr-trc1";
import type { ProbeTRC1 } from "../trc1/evaluate-trc1";
import { admitTRC1A, verifyJournalTRC1A, type RecordTRC1A, type SelfStoreTRC1A } from "./self-trc1a";

const flipHex = (h: string, at: number) => h.slice(0, at) + (h[at] === "0" ? "1" : "0") + h.slice(at + 1);

export function admissionAndSelfProbesTRC1A(store: SelfStoreTRC1A, running: EnvTRC1, journalPath: string): ProbeTRC1[] {
  const out: ProbeTRC1[] = [];
  const all = store.entries();
  const same = all.find((x) => x.env.backend === running.backend && x.level > 0);
  const other = all.find((x) => x.env.backend !== running.backend);
  const run = { env: running, contract: WORKLOAD_CONTRACT_TRC1 };
  out.push({ group: "admission", name: "a live same-environment record -> REUSE", pass: !!same && admitTRC1A(same, same.provenance, run).action === "REUSE" });
  out.push({ group: "admission", name: "a live other-environment (Environment A) record -> TRANSFER", pass: !!other && admitTRC1A(other, other.provenance, run).action === "TRANSFER" });
  const base = (same ?? other)!;
  admitTRC1A(base, base.provenance, run); // make sure the original is in the verified-once memo
  const tampered: RecordTRC1A = Object.freeze({ ...base, valueHex: flipHex(base.valueHex, 6) });
  out.push({ group: "admission", name: "tampered value in a copy of an already-admitted record (checksum fails) -> COMPUTE", pass: admitTRC1A(tampered, base.provenance, run).action === "COMPUTE" });
  out.push({ group: "admission", name: "other workload contract -> COMPUTE", pass: admitTRC1A(base, base.provenance, { env: running, contract: { ...WORKLOAD_CONTRACT_TRC1, version: 2 } }).action === "COMPUTE" });
  const unverified = store.makeRecord(base.provenance, base.level, new Float64Array(16), false);
  out.push({ group: "admission", name: "unverified record -> COMPUTE, and the store refuses to retain it", pass: admitTRC1A(unverified, base.provenance, run).action === "COMPUTE" && store.put(unverified) === false });
  out.push({ group: "admission", name: "provenance mismatch -> COMPUTE", pass: admitTRC1A(base, "f".repeat(64), run).action === "COMPUTE" });
  out.push({ group: "admission", name: "forged checksum over a changed environment -> COMPUTE", pass: admitTRC1A(Object.freeze({ ...base, env: { ...base.env, cpus: 99 } }), base.provenance, run).action === "COMPUTE" });
  let inPlace = false;
  try { (base as { valueHex: string }).valueHex = flipHex(base.valueHex, 6); } catch { inPlace = true; }
  out.push({ group: "admission", name: "a retained record cannot be changed in place (frozen), and an unfrozen look-alike is refused", pass: inPlace && admitTRC1A({ ...base }, base.provenance, run).action === "COMPUTE" });
  const text = readFileSync(journalPath, "utf8");
  const lines = text.trim().split("\n");
  out.push({ group: "self", name: "the live journal verifies (every checksum and chain link)", pass: verifyJournalTRC1A(text).ok });
  out.push({ group: "self", name: "a dropped middle batch is refused", pass: lines.length >= 3 && !verifyJournalTRC1A([lines[0], ...lines.slice(2)].join("\n")).ok });
  out.push({ group: "self", name: "two swapped batches are refused", pass: lines.length >= 2 && !verifyJournalTRC1A([lines[1], lines[0], ...lines.slice(2)].join("\n")).ok });
  const tl = lines.findIndex((l) => /"records":\[\["[0-9a-f]{64}",\d+,"[0-9a-f]{256}"/.test(l));
  out.push({ group: "self", name: "a tampered record value inside the journal is refused", pass: tl >= 0 && !verifyJournalTRC1A(lines.map((l, i) => (i === tl ? l.replace(/("records":\[\["[0-9a-f]{64}",\d+,")([0-9a-f])/, (_m, p: string, c: string) => `${p}${c === "0" ? "1" : "0"}`) : l)).join("\n")).ok });
  const dl = lines.findIndex((l) => /"records":\[\[[^\]]+\],\[/.test(l));
  out.push({ group: "self", name: "a record dropped from inside a batch is refused", pass: dl >= 0 && !verifyJournalTRC1A(lines.map((l, i) => (i === dl ? l.replace(/"records":\[\[[^\]]+\],/, '"records":[') : l)).join("\n")).ok });
  return out;
}
