/**
 * AIR-1A G4 probes, run in P2 after the held-out segment on copies of the frozen knowledge and durable file (the real
 * knowledge and file are never modified). The AIR-1 probe set (M1-M3, A1, F1, T0-T5) is repeated with AIR-1A's own probe
 * seeds, and the amended Strategist gets its own probes (R1-R4, X1-X3, K1, D1, J1). Probe costs are instrumentation,
 * charged to no arm, and disclosed.
 */
import { copyFileSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { prepareJobsAR5 } from "../agent-runtime/demo-ar5";
import type { JobSpecAR5 } from "../agent-runtime/suite-ar5";
import { conditionKeyAIR1 } from "./contract-air1";
import { computeAdapterAIR1 } from "./compute-adapter-air1";
import { RuntimeExperienceGraphAIR1, RuntimeTransferEvaluatorAIR1, type CellSnapshotAIR1, type ReuseContextAIR1 } from "./modules-air1";
import { loadDurableAIR1, resealOuterAIR1, sealRecordAIR1, type DurableFileAIR1 } from "./durable-air1";
import { fixedTrialAIR1, type TrialAIR1 } from "./runtime-air1";
import { PROBE_SEEDS_AIR1A, PROBE_SPEC_AIR1A } from "./protocol-air1a";
import { decideAIR1A, decisionTableAIR1A, predictAIR1A, resolveCellAIR1A, type CostModelAIR1A } from "./model-air1a";
import { appendJournalAIR1A, startJournalAIR1A, verifyJournalAIR1A } from "./runtime-air1a";

export type ProbeAIR1A = { readonly id: string; readonly claim: string; readonly expected: string; readonly observed: string; readonly pass: boolean };
const WRONG_REFERENCE = "0".repeat(64);

export async function runBaseProbesAIR1A(o: { cells: readonly CellSnapshotAIR1[]; stored: ReuseContextAIR1; running: ReuseContextAIR1; durablePath: string; tmpDir: string; preregistrationHash: string; fingerprintSha256: string }): Promise<{ probes: ProbeAIR1A[]; failedTrial: TrialAIR1 }> {
  const probes: ProbeAIR1A[] = [];
  const add = (id: string, claim: string, expected: string, observed: string) => probes.push({ id, claim, expected, observed, pass: expected === observed });
  const graph = RuntimeExperienceGraphAIR1.fromSnapshot(o.cells);
  const retained = o.cells.find((c) => c.status === "retained") ?? null;
  const anyCell = retained ?? o.cells[0]!;
  // M1: a workload whose condition key matches no cell
  const shifted = { ...anyCell.conditions, workBand: Number(anyCell.conditions.workBand) + 5 };
  add("M1", "condition key with no matching cell -> RECOMPUTE", "RECOMPUTE", RuntimeTransferEvaluatorAIR1.decide(shifted, graph, o.stored, o.running).action);
  // M2: stored machine fingerprint differs
  add("M2", "another machine fingerprint in the stored context -> RECOMPUTE", "RECOMPUTE", RuntimeTransferEvaluatorAIR1.decide(anyCell.conditions, graph, { ...o.stored, fingerprintSha256: "f".repeat(64) }, o.running).action);
  // M3: adapter code changed
  add("M3", "adapter code hash differs -> RECOMPUTE", "RECOMPUTE", RuntimeTransferEvaluatorAIR1.decide(anyCell.conditions, graph, o.stored, { ...o.running, adapterCodeSha256: "e".repeat(64) }).action);
  // A1: matching cell with insufficient evidence (the retained cell truncated to one observation per candidate)
  if (retained) {
    const truncated: CellSnapshotAIR1 = { ...retained, candidates: retained.candidates.map((c) => ({ ...c, costs: c.costs.slice(0, 1), state: c.state === "rejected" ? "rejected" : "active" })) };
    const g2 = RuntimeExperienceGraphAIR1.fromSnapshot([truncated]);
    g2.reevaluate(g2.cells.get(truncated.key)!, () => true);
    add("A1", "matching cell, evidence truncated to n = 1 -> ABSTAIN (INSUFFICIENT_EVIDENCE)", "ABSTAIN", RuntimeTransferEvaluatorAIR1.decide(truncated.conditions, g2, o.stored, o.running).action);
  } else add("A1", "matching cell, evidence truncated to n = 1 -> ABSTAIN", "ABSTAIN", "no retained cell to truncate");
  // F1: a real execution verified against a deliberately wrong reference -> failed -> never promoted
  const seeds = PROBE_SEEDS_AIR1A;
  const [prepared] = prepareJobsAR5([{ ...PROBE_SPEC_AIR1A, index: 0, seeds: [seeds[0]!, seeds[1]!] as const }]);
  const failedTrial = await fixedTrialAIR1(2, "probe", 0, "probe", prepared!, "inline", WRONG_REFERENCE);
  const g3 = new RuntimeExperienceGraphAIR1();
  const cond = computeAdapterAIR1.conditionsOf(PROBE_SPEC_AIR1A.params);
  const cell = g3.cell(cond, ["inline", "w1", "w4", "w8"]);
  g3.observe(cell, "inline", failedTrial.costs.execution + failedTrial.costs.verification, failedTrial.verified, () => true);
  for (let i = 0; i < 6; i += 1) for (const id of ["w1", "w4", "w8"]) g3.observe(cell, id, 1 + i * 1e-3 + (id === "w1" ? 0 : id === "w4" ? 1 : 2), true, () => true);
  for (let i = 0; i < 6; i += 1) g3.observe(cell, "inline", 0.001, true, () => true);
  const inl = cell.candidates.find((c) => c.id === "inline")!;
  add("F1", "real execution checked against a wrong reference: not verified; the candidate is rejected and never promoted even after 6 later verified cheaper observations", "verified=false;state=rejected;retained!=inline", `verified=${failedTrial.verified};state=${inl.state};retained${cell.retained === "inline" ? "=" : "!="}inline`);
  // Durable tamper probes on copies
  const copy = (name: string) => { const p = join(o.tmpDir, name); copyFileSync(o.durablePath, p); return p; };
  const readFile = (p: string) => JSON.parse(readFileSync(p, "utf8")) as DurableFileAIR1;
  const expected = { preregistrationHash: o.preregistrationHash, fingerprintSha256: o.fingerprintSha256, requireFrozen: true };
  const baseLoad = loadDurableAIR1(copy("base.json"), expected);
  add("T0", "an untouched copy loads with no rejection", "accepted;0", `${baseLoad.accepted ? "accepted" : "rejected"};${baseLoad.rejections.length}`);
  {
    const p = copy("t1.json"); const f = readFile(p);
    const recs = f.records.slice(); const r0 = recs[0]!; recs[0] = { ...r0, actual: { ...r0.actual, cost: r0.actual.cost / 2 } };
    writeFileSync(p, JSON.stringify(resealOuterAIR1({ ...f, records: recs })));
    const l = loadDurableAIR1(p, expected);
    add("T1", "one record's measured cost edited (record checksum kept) -> that record rejected", "accepted;record:1", `${l.accepted ? "accepted" : "rejected"};record:${l.rejections.filter((x) => x.scope === "record").length}`);
  }
  {
    const p = copy("t2.json"); const f = readFile(p);
    writeFileSync(p, JSON.stringify({ ...f, generation: f.generation + 1 }));
    const l = loadDurableAIR1(p, expected);
    add("T2", "file header edited without its checksum -> whole file rejected", "rejected", l.accepted ? "accepted" : "rejected");
  }
  {
    const p = copy("t3.json");
    const l = loadDurableAIR1(p, { ...expected, fingerprintSha256: "a".repeat(64) });
    add("T3", "another machine fingerprint expected -> whole file rejected (stale)", "rejected", l.accepted ? "accepted" : "rejected");
  }
  {
    const p = copy("t4.json"); const f = readFile(p);
    const k = f.knowledge; const cells = k.cells.map((c, i) => (i === 0 ? { ...c, retained: c.retained === "w8" ? "w1" : "w8", status: "retained" as const } : c));
    writeFileSync(p, JSON.stringify(resealOuterAIR1({ ...f, knowledge: { ...k, cells } })));
    const l = loadDurableAIR1(p, expected);
    add("T4", "a knowledge cell edited to claim retention of another strategy (outer checksum resealed) -> knowledge rejected, nothing reusable", "knowledge:null", `knowledge:${l.knowledge === null ? "null" : "present"}`);
  }
  {
    const p = copy("t5.json"); const f = readFile(p);
    const r0 = f.records[0]!; const { checksum: _c, ...body } = r0; void _c;
    const forged = sealRecordAIR1({ ...body, status: "promoted", verification: { ...body.verification, verified: false } });
    writeFileSync(p, JSON.stringify(resealOuterAIR1({ ...f, records: [forged, ...f.records.slice(1)] })));
    const l = loadDurableAIR1(p, expected);
    add("T5", "a record claiming promoted without a verified outcome (checksums recomputed) -> rejected", "record:1", `record:${l.rejections.filter((x) => x.scope === "record").length}`);
  }
  void conditionKeyAIR1;
  return { probes, failedTrial };
}

const cand = (id: string, costs: number[], state: "active" | "eliminated" | "rejected" | "retained", failed = 0) => ({ id, costs, verified: costs.length, failed, state });

/** Probes of the amended Strategist on synthetic cells (no measurement) plus the journal chain on a temporary file. */
export function amendedProbesAIR1A(o: { cells: readonly CellSnapshotAIR1[]; model: CostModelAIR1A; stored: ReuseContextAIR1; running: ReuseContextAIR1; defaultStrategy: string; heldSpecs: readonly JobSpecAR5[]; tmpDir: string }): ProbeAIR1A[] {
  const probes: ProbeAIR1A[] = [];
  const add = (id: string, claim: string, expected: string, observed: string) => probes.push({ id, claim, expected, observed, pass: expected === observed });
  const base = o.cells.find((c) => c.status === "conditional") ?? o.cells[0]!;
  const mk = (candidates: ReturnType<typeof cand>[]): CellSnapshotAIR1 => ({ ...base, status: "conditional", retained: null, candidates } as unknown as CellSnapshotAIR1);
  const dec = (cell: CellSnapshotAIR1) => { const g = RuntimeExperienceGraphAIR1.fromSnapshot([cell]); return decideAIR1A({ kind: "sort", n: 1 } as never, cell.conditions, g, [cell], o.model, o.stored, o.running, o.defaultStrategy); };
  { const c = mk([cand("inline", [5, 5, 5], "active"), cand("w1", [1, 1, 1], "eliminated"), cand("w4", [3, 3, 3], "active"), cand("w8", [4, 4, 4], "active")]); const d = dec(c);
    add("R1", "RESOLVE never picks an eliminated candidate even when its mean is lowest", "RESOLVE:w4", `${d.action}:${d.strategy}`); }
  { const c = mk([cand("inline", [5, 5], "active"), cand("w1", [1, 1], "active"), cand("w4", [3, 3], "eliminated"), cand("w8", [4], "active")]); const d = dec(c);
    add("R2", "no active candidate reaches n >= N_MIN and the workload (sort n = 1) is outside the feature model range -> ABSTAIN to the declared default", `ABSTAIN:${o.defaultStrategy}`, `${d.action}:${d.strategy}`); }
  { const c = mk([cand("inline", [5, 5, 5], "active"), cand("w1", [1, 1, 1], "rejected", 1), cand("w4", [3, 3, 3], "active"), cand("w8", [9, 9, 9], "active")]); const d = dec(c);
    add("R3", "a candidate that ever failed verification is never resolved to", "RESOLVE:w4", `${d.action}:${d.strategy}`); }
  { const c = mk([cand("inline", [5, 5, 5], "active"), cand("w1", [1, 1, 1], "active", 1), cand("w4", [3, 3, 3], "active"), cand("w8", [9, 9, 9], "active")]);
    add("R4", "an active candidate with any failed run is excluded from RESOLVE", "w4", resolveCellAIR1A(c)?.strategy ?? "none"); }
  const graph = RuntimeExperienceGraphAIR1.fromSnapshot(o.cells);
  const keys = new Set(o.cells.map((c) => c.key));
  const unseenAll = o.heldSpecs.filter((s) => !keys.has(conditionKeyAIR1(computeAdapterAIR1.conditionsOf(s.params))));
  const unseen = unseenAll.find((s) => predictAIR1A(o.model, s.params)?.admitted) ?? unseenAll[0]!;
  { const cond = computeAdapterAIR1.conditionsOf(unseen.params); const d = decideAIR1A(unseen.params, cond, graph, o.cells, o.model, o.stored, o.running, o.defaultStrategy);
    add("X1", `unseen condition admitted by the similarity rule (${unseen.id}) -> TRANSFER to the feature model's lowest prediction`, `TRANSFER:${predictAIR1A(o.model, unseen.params)?.choice}`, `${d.action}:${d.strategy}`); }
  { const cond = computeAdapterAIR1.conditionsOf(unseen.params); const d = decideAIR1A(unseen.params, cond, graph, o.cells, { groups: [], sha256: "" }, o.stored, o.running, o.defaultStrategy);
    add("X2", "unseen condition with no family evidence (empty model) -> ABSTAIN to the declared default", `ABSTAIN:${o.defaultStrategy}`, `${d.action}:${d.strategy}`); }
  { const cond = computeAdapterAIR1.conditionsOf(unseen.params); const d = decideAIR1A(unseen.params, cond, graph, o.cells, o.model, { ...o.stored, fingerprintSha256: "f".repeat(64) }, o.running, o.defaultStrategy);
    add("X3", "context mismatch (machine fingerprint) -> RECOMPUTE with the default, never the model", `RECOMPUTE:${o.defaultStrategy}`, `${d.action}:${d.strategy}`); }
  { const p = { kind: "sort" as const, n: 1 }; const d = decideAIR1A(p, computeAdapterAIR1.conditionsOf(p), graph, o.cells, o.model, o.stored, o.running, o.defaultStrategy);
    add("X4", "a workload far outside the development work range (sort n = 1) is not admitted by the similarity rule -> ABSTAIN to the default", `ABSTAIN:${o.defaultStrategy}`, `${d.action}:${d.strategy}`); }
  { const seen = o.heldSpecs.find((s) => keys.has(conditionKeyAIR1(computeAdapterAIR1.conditionsOf(s.params))))!;
    const k = conditionKeyAIR1(computeAdapterAIR1.conditionsOf(seen.params));
    const orig = o.cells.find((c) => c.key === k)!;
    const weak = { ...orig, status: "conditional", retained: null, candidates: orig.candidates.map((c) => ({ ...c, costs: c.costs.slice(0, 2), state: "active" })) } as unknown as CellSnapshotAIR1;
    const cells2 = o.cells.map((c) => (c.key === k ? weak : c));
    const d = decideAIR1A(seen.params, computeAdapterAIR1.conditionsOf(seen.params), RuntimeExperienceGraphAIR1.fromSnapshot(cells2), cells2, o.model, o.stored, o.running, o.defaultStrategy);
    const pr = predictAIR1A(o.model, seen.params);
    add("X5", `a conditional cell with no candidate at n >= N_MIN (${seen.id}) is decided by the feature model (or ABSTAIN if not admitted), not by the global fallback`, pr?.admitted ? `TRANSFER:${pr.choice}` : `ABSTAIN:${o.defaultStrategy}`, `${d.action}:${d.strategy}`); }
  { const r = o.cells.find((c) => c.status === "retained");
    if (r) { const d = decideAIR1A({ kind: "sort", n: 1 } as never, r.conditions, graph, o.cells, o.model, o.stored, o.running, o.defaultStrategy); add("K1", "a retained cell is REUSEd exactly as in AIR-1", `REUSE:${r.retained}`, `${d.action}:${d.strategy}`); }
    else add("K1", "a retained cell is REUSEd exactly as in AIR-1", "REUSE", "no retained cell"); }
  { const a = decisionTableAIR1A(o.heldSpecs, o.cells, o.model, o.stored, o.running, o.defaultStrategy); const b = decisionTableAIR1A(o.heldSpecs, JSON.parse(JSON.stringify(o.cells)), JSON.parse(JSON.stringify(o.model)), o.stored, o.running, o.defaultStrategy);
    add("D1", "the held-out decision table is a pure function of the frozen knowledge (recomputed from a deep copy)", a.sha256, b.sha256); }
  { const p = join(o.tmpDir, "journal-probe.jsonl"); startJournalAIR1A(p);
    const recs = [{ id: "a" }, { id: "b" }] as never[]; const h1 = appendJournalAIR1A(p, "genesis", 0, recs.slice(0, 1)).hash; appendJournalAIR1A(p, h1, 1, recs.slice(1));
    const ok = verifyJournalAIR1A(readFileSync(p, "utf8")).ok;
    const lines = readFileSync(p, "utf8").split("\n").filter(Boolean); const l0 = JSON.parse(lines[0]!); l0.records = [{ id: "x" }]; writeFileSync(p, `${JSON.stringify(l0)}\n${lines[1]}\n`);
    add("J1", "the append-only journal verifies, and an edited line breaks the hash chain", "true;false", `${ok};${verifyJournalAIR1A(readFileSync(p, "utf8")).ok}`); }
  void RuntimeTransferEvaluatorAIR1;
  return probes;
}
