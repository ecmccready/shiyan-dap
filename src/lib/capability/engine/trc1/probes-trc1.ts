/**
 * TRC-1 + ACVR-1 probes, run inside the measured processes (P2a: contract and depth; P2b, after the restart: admission
 * and .self() on the LIVE store and journal). Adversarial by design: every refusal path must refuse.
 */
import { readFileSync } from "node:fs";
import { MOD_TRC1, bigToMatTRC1, matEqTRC1, oracleProductTRC1, prngTRC1 } from "./algebra-trc1";
import { buildTreeTRC1 } from "./tetra-trc1";
import { compressTRC1, evaluateCompressedTRC1, reconstructTRC1 } from "./compress-trc1";
import { generateTokensTRC1 } from "./workloads-trc1";
import { admitTRC1, ledgerOutcomeTRC1, validateWorkloadTRC1, WORKLOAD_CONTRACT_TRC1, type EnvTRC1 } from "./acvr-trc1";
import { verifyJournalTRC1, type RecordTRC1, type SelfStoreTRC1 } from "./self-trc1";
import type { ProbeTRC1 } from "./evaluate-trc1";

export function contractAndDepthProbesTRC1(seeds: readonly number[]): ProbeTRC1[] {
  const out: ProbeTRC1[] = [];
  const good = { id: "probe", family: "iid", L: 3, tokens: new Uint8Array(64), contract: WORKLOAD_CONTRACT_TRC1 };
  out.push({ group: "contract", name: "a well-formed workload is admitted", pass: validateWorkloadTRC1(good).ok });
  for (const [name, w] of [
    ["length 63 (not 4^L) -> ABSTAIN", { ...good, tokens: new Uint8Array(63) }],
    ["token 64 (outside the library) -> ABSTAIN", { ...good, tokens: Uint8Array.from({ length: 64 }, (_, i) => (i === 7 ? 64 : 0)) }],
    ["another contract version -> ABSTAIN", { ...good, contract: { ...WORKLOAD_CONTRACT_TRC1, version: 2 } }],
    ["another modulus -> ABSTAIN", { ...good, contract: { ...WORKLOAD_CONTRACT_TRC1, modulus: 101 } }],
  ] as const) {
    const v = validateWorkloadTRC1(w);
    const o = ledgerOutcomeTRC1(v.ok ? "ANSWER" : "ABSTAIN", 1, true);
    out.push({ group: "contract", name, pass: !v.ok && o.correct === 0 && o.unmet === 1 && o.cost === 1, detail: v.reasons.join(";") });
  }
  const r = prngTRC1(seeds[0]!);
  const t6 = Uint8Array.from({ length: 4 ** 6 }, () => r() % 64);
  const o6 = bigToMatTRC1(oracleProductTRC1(t6));
  for (let d = 0; d <= 6; d += 1) { const u = buildTreeTRC1(t6, d); out.push({ group: "depth", name: `depth ${d} of 6 equals the oracle (type T${d === 0 ? 0 : d})`, pass: matEqTRC1(u.value, o6) && (d === 0 || u.level === 6 || u.type === `T${d}`) }); }
  const t9 = generateTokensTRC1({ family: "subst", L: 9, k: 6, seed: seeds[1]! });
  const c9 = compressTRC1(t9, 9);
  const back = reconstructTRC1(c9);
  out.push({ group: "depth", name: "depth 9 (262,144 leaves) compressed equals the oracle and reconstructs losslessly", pass: matEqTRC1(evaluateCompressedTRC1(c9), bigToMatTRC1(oracleProductTRC1(t9))) && back.every((x, i) => x === t9[i]) });
  const t10 = generateTokensTRC1({ family: "subst", L: 10, k: 5, seed: seeds[2]! });
  const c10 = compressTRC1(t10, 10);
  const c10b = compressTRC1(t10, 7);
  out.push({ group: "depth", name: "depth 10 (1,048,576 leaves) composes through the same interface; depth 10 and depth 7 agree", pass: c10.levels.length === 10 && matEqTRC1(evaluateCompressedTRC1(c10), evaluateCompressedTRC1(c10b)) });
  return out;
}

export function admissionAndSelfProbesTRC1(store: SelfStoreTRC1, running: EnvTRC1, journalPath: string): ProbeTRC1[] {
  const out: ProbeTRC1[] = [];
  const all = store.entries();
  const same = all.find((x) => x.env.backend === running.backend && x.level > 0);
  const other = all.find((x) => x.env.backend !== running.backend);
  const run = { env: running, contract: WORKLOAD_CONTRACT_TRC1 };
  out.push({ group: "admission", name: "a live same-environment record -> REUSE", pass: !!same && admitTRC1(same, same.provenance, run).action === "REUSE" });
  out.push({ group: "admission", name: "a live other-environment (Environment A) record -> TRANSFER", pass: !!other && admitTRC1(other, other.provenance, run).action === "TRANSFER" });
  const base = (same ?? other)!;
  const tampered: RecordTRC1 = { ...base, value: base.value.map((x, i) => (i === 3 ? (x + 1) % MOD_TRC1 : x)) };
  out.push({ group: "admission", name: "tampered value (checksum fails) -> COMPUTE", pass: admitTRC1(tampered, base.provenance, run).action === "COMPUTE" });
  out.push({ group: "admission", name: "other workload contract -> COMPUTE", pass: admitTRC1(base, base.provenance, { env: running, contract: { ...WORKLOAD_CONTRACT_TRC1, version: 2 } }).action === "COMPUTE" });
  const unverified = store.makeRecord(base.provenance, base.level, base.value, false);
  out.push({ group: "admission", name: "unverified record -> COMPUTE, and the store refuses to retain it", pass: admitTRC1(unverified, base.provenance, run).action === "COMPUTE" && store.put(unverified) === false });
  out.push({ group: "admission", name: "provenance mismatch -> COMPUTE", pass: admitTRC1(base, "f".repeat(64), run).action === "COMPUTE" });
  out.push({ group: "admission", name: "forged checksum over a changed environment -> COMPUTE", pass: admitTRC1({ ...base, env: { ...base.env, cpus: 99 } }, base.provenance, run).action === "COMPUTE" });
  const text = readFileSync(journalPath, "utf8");
  const lines = text.trim().split("\n");
  out.push({ group: "self", name: "the live journal verifies (every checksum and chain link)", pass: verifyJournalTRC1(text).ok });
  out.push({ group: "self", name: "a dropped middle batch is refused", pass: lines.length >= 3 && !verifyJournalTRC1([lines[0], ...lines.slice(2)].join("\n")).ok });
  out.push({ group: "self", name: "two swapped batches are refused", pass: lines.length >= 2 && !verifyJournalTRC1([lines[1], lines[0], ...lines.slice(2)].join("\n")).ok });
  const tl = lines.findIndex((l) => l.includes('"value":['));
  out.push({ group: "self", name: "a tampered record inside the journal is refused", pass: tl >= 0 && !verifyJournalTRC1(lines.map((l, i) => (i === tl ? l.replace(/"value":\[(\d+)/, (_m, d: string) => `"value":[${(Number(d) + 1) % MOD_TRC1}`) : l)).join("\n")).ok });
  return out;
}
