/**
 * ACV-2.7 drive worker — one process of the acceptance drive. Phase 1 starts with empty verified memory and persists it after
 * its last objective; phase 2 is a fresh process that loads the (pre-registered, tampered) memory file, verifies it,
 * rebuilds the predictor and continues. Every engine millisecond is charged to the ledger. The evaluator pass (repeated
 * measurement of the frozen reference strategy and of every candidate strategy, the full-iteration comparison runs) and
 * the JIT warm-up are harness work, timed and reported separately, never charged to or offset against the engine.
 * Usage: acv27-drive-worker.ts --mode heldout|dev|smoke --phase 1|2 --dir <dir>
 */
import { createHash } from "node:crypto";
import { readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { cpus, loadavg } from "node:os";
import { CostPredictor } from "../src/lib/aethel-v1/prediction";
import { median } from "../src/lib/aethel-v1/stats";
import { canonicalJson, sha256Hex, sha256Typed, setDigestProvider } from "../src/lib/aethel-v1/sha256";
import { Acv27Engine, predictorFromMemory } from "../src/lib/acv27/engine";
import { ACV2_FAMILIES, ACV2_FAMILY_IDS, armOf, contextOf, relResidual, SOLVE_MAX_ITER, type ArmSpec, type Input, type Output } from "../src/lib/acv2/families";
import { buildSequence, decoyIndices } from "../src/lib/acv27/fixtures";
import { CostLedger } from "../src/lib/acv2/ledger";
import { VerifiedMemory } from "../src/lib/acv2/memory";
import { acceptAtWorkbench, issueObjectiveContract, planLeaves, runObjective, serialize, validateObjective } from "../src/lib/acv27/workspace";
import { DEV_PLAN, ENGINE_CONFIG_BASE, EVALUATOR_REPEATS, HELDOUT_PLAN, SMOKE_PLAN } from "../src/lib/acv27/protocol";
import type { DriveObjective, EvaluatorLeaf, PhaseRecord } from "../src/lib/acv27/gate";

const arg = (k: string) => { const i = process.argv.indexOf(`--${k}`); return i > 0 ? process.argv[i + 1] : ""; };
const mode = arg("mode") === "heldout" ? "heldout" : arg("mode") === "dev" ? "dev" : "smoke";
const phase: 1 | 2 = arg("phase") === "2" ? 2 : 1;
const dir = arg("dir");
if (!dir) throw new Error("--dir required");
const plan = mode === "heldout" ? HELDOUT_PLAN : mode === "dev" ? DEV_PLAN : SMOKE_PLAN;
// Native SHA-256 for the drive; the independent verifier uses the pure TypeScript implementation.
setDigestProvider((bytes) => createHash("sha256").update(bytes).digest("hex"));
const seq = buildSequence(plan);
if (readFileSync(join(dir, "inputs", "sequence.json"), "utf8") !== canonicalJson(seq)) throw new Error("sequence on disk differs from the pre-registered generator");
const decoys = new Set(Object.values(decoyIndices(plan, seq)));
const startedAtIso = new Date().toISOString();
const clock = () => performance.now();

// Harness JIT warm-up: every strategy of every family on small inputs (both sides benefit equally; nothing is recorded).
const w0 = clock();
for (const id of ACV2_FAMILY_IDS) {
  const f = ACV2_FAMILIES[id];
  for (const dist of f.distributions) for (const s of [f.minSize * 2, f.minSize * 6]) {
    const spec = { family: id, size: f.snap(s), seed: 1, distribution: dist };
    const x = f.generate(spec);
    for (let r = 0; r < 3; r += 1) for (const a of f.arms) { const o = a.run(x, { clock, earlyStop: true }).output; f.certificate(x, o, 1); sha256Typed(o); }
  }
}
const warmupMs = clock() - w0;

const ledger = new CostLedger(clock);
const lo = phase === 1 ? 0 : plan.split, hi = phase === 1 ? plan.split : plan.seeds.length;
let memory = new VerifiedMemory();
let predictor = new CostPredictor();
let memoryLoad: PhaseRecord["memoryLoad"] = null, loadedFileSha256: string | null = null;
const firstId = seq[lo].objectiveId;
if (phase === 2) {
  ledger.setObjective(firstId);
  const text = ledger.time("MEMORY", "load verified memory", () => readFileSync(join(dir, "memory-phase2-input.jsonl"), "utf8"));
  loadedFileSha256 = sha256Hex(text);
  const loaded = ledger.time("MEMORY", "verify and load verified memory", () => VerifiedMemory.load(text));
  memory = loaded.memory; memoryLoad = loaded.report;
  predictor = ledger.time("MEMORY", "rebuild predictor from verified memory", () => predictorFromMemory(memory));
  ledger.setObjective("session");
}
const engine = new Acv27Engine(memory, ledger, predictor, { ...ENGINE_CONFIG_BASE, environment: `cpu-node-${process.version}-pid${process.pid}-phase${phase}` });

function evaluate(spec: { family: (typeof ACV2_FAMILY_IDS)[number]; size: number; seed: number; distribution: string }, input: Input, delivered: Output, deliveredArm: string, deliveredIterative: boolean, deliveredConverged: boolean, iterations: number | null): EvaluatorLeaf {
  const f = ACV2_FAMILIES[spec.family];
  const ref = armOf(f.id, f.referenceArm) as ArmSpec;
  const refTimes: number[] = [];
  let refOut: Output | null = null;
  for (let r = 0; r < EVALUATOR_REPEATS; r += 1) { const t0 = clock(); const o = ref.run(input, { clock, earlyStop: true }).output; refTimes.push(clock() - t0); refOut = o; }
  const referenceMs = median(refTimes);
  const armRepeatsMs: Record<string, number[]> = { [ref.id]: refTimes };
  const pureMs: Record<string, number> = {};
  const repeatHashes: string[] = [];
  for (const a of f.arms) {
    if (a.reference) { if (a.id === deliveredArm) for (let r = 0; r < EVALUATOR_REPEATS; r += 1) repeatHashes.push(sha256Typed(a.run(input, { clock, earlyStop: true }).output)); continue; }
    const ts: number[] = [], pure: number[] = [];
    for (let r = 0; r < EVALUATOR_REPEATS; r += 1) {
      const t0 = clock(); const info = a.run(input, { clock, earlyStop: true }); const ms = clock() - t0;
      pure.push(ms);
      ts.push(a.iterative && info.status !== "converged" ? ms + referenceMs : ms);
      if (a.id === deliveredArm) repeatHashes.push(sha256Typed(info.output));
    }
    armRepeatsMs[a.id] = ts; pureMs[a.id] = median(pure);
  }
  const armMs = Object.fromEntries(Object.entries(armRepeatsMs).map(([k, v]) => [k, median(v)]));
  const oracleArm = Object.entries(armMs).sort((p, q) => p[1] - q[1] || (p[0] < q[0] ? -1 : 1))[0][0];
  const referenceHash = sha256Typed(refOut as Output);
  const deliveredCorrect = f.exact ? sha256Typed(delivered) === referenceHash : f.equivalent(delivered, refOut as Output) && f.certificate(input, delivered, 99);
  let fullIteration: EvaluatorLeaf["fullIteration"] = null;
  if (deliveredIterative && deliveredConverged && input.kind === "linear") {
    const a = armOf(f.id, deliveredArm) as ArmSpec;
    const ts: number[] = [];
    let full: Output | null = null;
    for (let r = 0; r < EVALUATOR_REPEATS; r += 1) { const t0 = clock(); full = a.run(input, { clock, earlyStop: false }).output; ts.push(clock() - t0); }
    fullIteration = { fullMs: median(ts), earlyMs: pureMs[deliveredArm], iterations: iterations ?? SOLVE_MAX_ITER, budget: SOLVE_MAX_ITER, residual: relResidual(input.n, input.a, input.b, delivered as Float64Array), agrees: f.equivalent(delivered, full as Output) };
  }
  return { leafId: "", family: f.id, referenceArm: ref.id, armRepeatsMs, armMs, referenceMs, oracleArm, referenceHash, deliveredCorrect, certificateRecheck: f.certificate(input, delivered, 101), repeatHashes, fullIteration };
}

const objectives: DriveObjective[] = [];
let evaluatorMs = 0, writtenEntryHashes: string[] = [], writtenFileSha256 = "";
for (let i = lo; i < hi; i += 1) {
  const raw = seq[i], id = raw.objectiveId;
  let poison: DriveObjective["poison"] = null;
  const pre = validateObjective(raw);
  const leaves = pre.ok ? planLeaves(id, pre.objective.workload) : [];
  // Workspace data arrives with the objective (generated from the fixture seeds before the timer).
  const data = new Map<string, Input>(leaves.map((l) => [l.leafId, ACV2_FAMILIES[l.spec.family].generate(l.spec)] as const));
  if (plan.poison.includes(i) && leaves.length) {
    // Pre-registered attack: a well-formed, correctly hashed but wrong memory entry claiming a very fast strategy.
    const l = leaves[0], f = ACV2_FAMILIES[l.spec.family];
    const context = contextOf(l.spec, f.descriptor(l.spec, data.get(l.leafId) as Input));
    memory.append({ type: "observation", context, family: f.id, arm: f.unsafeArm.id, size: l.spec.size, work: 1, measuredMs: 1e-9, msPerWork: 1e-12, scale: "full", outputHash: "0".repeat(64), verified: "certificate", environment: "injected-poison (pre-registered fault)", objectiveId: "injected-poison" });
    poison = { context, arm: f.unsafeArm.id };
  }
  const { value, outerMs, unattributedMs } = ledger.objective(id, () => runObjective(engine, raw, data, decoys.has(i)));
  const run = value.run;
  if (phase === 1 && i === hi - 1) {
    ledger.setObjective(id);
    const text = ledger.time("MEMORY", "persist verified memory", () => { const t = memory.serialize(); writeFileSync(join(dir, "memory-phase1.jsonl"), t); return t; });
    ledger.setObjective("session");
    writtenFileSha256 = sha256Hex(text);
    writtenEntryHashes = text.split("\n").filter(Boolean).map((l) => (JSON.parse(l) as { entryHash: string }).entryHash);
  }
  let tamperedContractRejected: boolean | null = null;
  if (pre.ok) { const text = serialize(issueObjectiveContract(pre.objective)); const c = JSON.parse(text) as { objective: { objectiveId: string } }; c.objective.objectiveId += "X"; const changed = JSON.stringify(c); tamperedContractRejected = changed !== text && !acceptAtWorkbench(changed).ok; }
  const e0 = clock();
  const evaluator: EvaluatorLeaf[] = run.executions.map((x) => {
    const leaf = leaves.find((l) => l.leafId === x.leafId);
    if (!leaf) throw new Error(`leaf ${x.leafId} not planned`);
    const arm = armOf(leaf.spec.family, x.deliveredArm);
    return { ...evaluate(leaf.spec, data.get(x.leafId) as Input, value.outputs.get(x.leafId) as Output, x.deliveredArm, !!arm?.iterative, x.deliveredStatus === "converged", x.iterations), leafId: x.leafId };
  });
  evaluatorMs += clock() - e0;
  const ledgerTotalMs = ledger.totalFor(id);
  const sessionChargesMs = ledger.entries().filter((r) => r.objectiveId === id && /verified memory|predictor from verified memory/.test(r.label)).reduce((s, r) => s + r.ms, 0);
  const baselineMs = evaluator.reduce((s, e) => s + e.referenceMs, 0);
  objectives.push({ index: i, phase, objectiveId: id, raw, run, outerMs, unattributedMs, sessionChargesMs, ledgerTotalMs, ledger: ledger.byCategory(id), evaluator, baselineMs, tamperedContractRejected, poison, decoy: decoys.has(i), rerun: i % plan.rerunEvery === 3 });
  process.stdout.write(`${id} ${run.accepted ? "ok" : `rejected (${run.error})`} ${run.executions.map((x) => `${x.family}:${x.mode}:${x.deliveredArm}`).join(" ")} engine ${ledgerTotalMs.toFixed(2)} ms baseline ${baselineMs.toFixed(2)} ms\n`);
}
const sessionRowsMs = ledger.totalFor("session");
const finalText = memory.serialize();
writeFileSync(join(dir, `memory-phase${phase}-final.jsonl`), finalText);
const record: PhaseRecord = {
  phase, pid: process.pid, memoryLoad, loadedFileSha256,
  writtenFileSha256: phase === 1 ? writtenFileSha256 : sha256Hex(finalText), writtenEntryHashes: phase === 1 ? writtenEntryHashes : memory.all().map((e) => e.entryHash),
  memoryChainOkAtEnd: memory.verifyChain(), memoryEntriesAtEnd: memory.size, recommendationsAtEnd: phase === 2 ? engine.recommendAll() : {}, sessionRowsMs,
  warmupMs, evaluatorMs, startedAtIso, finishedAtIso: new Date().toISOString(),
};
const env = { node: process.version, cpu: cpus()[0]?.model ?? "unknown", cpus: String(cpus().length), loadavgAtEnd: loadavg().map((x) => x.toFixed(2)).join(" ") };
writeFileSync(join(dir, `phase-${phase}.json`), canonicalJson({ record, objectives, env }));
console.log(`phase ${phase} done: ${objectives.length} objectives, memory ${memory.size} entries, chain ${record.memoryChainOkAtEnd}, session rows ${sessionRowsMs} ms`);
// ACV-2.7 overhead profile: every ledger row of this process aggregated by category and label (measured, reported as is).
{
  const agg: Record<string, { ms: number; calls: number }> = {};
  for (const r of ledger.entries()) { const k = `${r.category}:${r.label.replace(/ [a-z0-9]+(-[a-z0-9]+)+$/, "")}`; const e = (agg[k] ??= { ms: 0, calls: 0 }); e.ms += r.ms; e.calls += 1; }
  writeFileSync(join(dir, `ledger-labels-phase${phase}.json`), canonicalJson({ phase, objectives: objectives.filter((o) => o.run.accepted).length, labels: agg }));
}
