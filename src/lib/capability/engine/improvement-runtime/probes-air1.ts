/**
 * AIR-1 G4 probes, run in P2 after the held-out segment on copies of the loaded knowledge and durable file (the real
 * knowledge and file are never modified). Probe costs are instrumentation, charged to no arm, and disclosed.
 */
import { copyFileSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { prepareJobsAR5 } from "../agent-runtime/demo-ar5";
import { conditionKeyAIR1 } from "./contract-air1";
import { computeAdapterAIR1 } from "./compute-adapter-air1";
import { RuntimeExperienceGraphAIR1, RuntimeTransferEvaluatorAIR1, type CellSnapshotAIR1, type ReuseContextAIR1 } from "./modules-air1";
import { loadDurableAIR1, resealOuterAIR1, sealRecordAIR1, type DurableFileAIR1 } from "./durable-air1";
import { fixedTrialAIR1, type TrialAIR1 } from "./runtime-air1";
import { PROBE_SEED_BASE_AIR1, PROBE_SPEC_AIR1, seedSequenceAIR1 } from "./protocol-air1";

export type ProbeAIR1 = { readonly id: string; readonly claim: string; readonly expected: string; readonly observed: string; readonly pass: boolean };
const WRONG_REFERENCE = "0".repeat(64);

export async function runProbesAIR1(o: { cells: readonly CellSnapshotAIR1[]; stored: ReuseContextAIR1; running: ReuseContextAIR1; durablePath: string; tmpDir: string; preregistrationHash: string; fingerprintSha256: string }): Promise<{ probes: ProbeAIR1[]; failedTrial: TrialAIR1 }> {
  const probes: ProbeAIR1[] = [];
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
  const seeds = seedSequenceAIR1(PROBE_SEED_BASE_AIR1, 2);
  const [prepared] = prepareJobsAR5([{ ...PROBE_SPEC_AIR1, index: 0, seeds: [seeds[0]!, seeds[1]!] as const }]);
  const failedTrial = await fixedTrialAIR1(2, "probe", 0, "probe", prepared!, "inline", WRONG_REFERENCE);
  const g3 = new RuntimeExperienceGraphAIR1();
  const cond = computeAdapterAIR1.conditionsOf(PROBE_SPEC_AIR1.params);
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
