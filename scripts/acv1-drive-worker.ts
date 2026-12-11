/**
 * ACV-1 drive worker — one process of the acceptance drive. Phase 1 starts with empty verified memory and persists it to
 * a file after its last objective; phase 2 is a fresh process that loads the (tampered, per the pre-registered plan) file,
 * verifies it, rebuilds the predictor from it and continues. Every engine millisecond is charged to the ledger; the
 * evaluator pass (repeated measurement of the current approach and of every arm) and the JIT warm-up are harness work,
 * timed and reported separately. Usage: acv1-drive-worker.ts --mode heldout|smoke --phase 1|2 --dir <dir>
 */
import { createHash } from "node:crypto";
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { cpus, loadavg } from "node:os";
import { runObjective } from "../src/lib/aethel-v1/agents";
import { makeRegistry, type DeviceProbe } from "../src/lib/aethel-v1/compute-abstraction";
import { AethelDecisionEngine, predictorFromMemory } from "../src/lib/aethel-v1/decision-engine";
import { buildSequence, leavesOf } from "../src/lib/aethel-v1/fixtures";
import { acceptAtWorkbenchB, issueObjectiveContract, serializeContract } from "../src/lib/aethel-v1/handoff";
import { CostLedger } from "../src/lib/aethel-v1/ledger";
import { VerifiedMemory } from "../src/lib/aethel-v1/memory";
import { validateObjective } from "../src/lib/aethel-v1/objective";
import type { EvaluatorLeaf } from "../src/lib/aethel-v1/pathway";
import { CostPredictor } from "../src/lib/aethel-v1/prediction";
import { canonicalJson, sha256Hex, sha256Typed, setDigestProvider } from "../src/lib/aethel-v1/sha256";
import { median } from "../src/lib/aethel-v1/stats";
import { contextOf, FAMILIES, FAMILY_IDS, type FamilyId, type WorkloadInput } from "../src/lib/aethel-v1/workloads";
import { DEV_PLAN, ENGINE_CONFIG_BASE, EVALUATOR_REPEATS, HELDOUT_PLAN, SMOKE_PLAN } from "../src/lib/aethel-v1/acv1-protocol";
import type { DriveObjective, PhaseRecord } from "../src/lib/aethel-v1/acv1-gate";

const arg = (k: string) => { const i = process.argv.indexOf(`--${k}`); return i > 0 ? process.argv[i + 1] : ""; };
const mode = arg("mode") === "heldout" ? "heldout" : arg("mode") === "dev" ? "dev" : "smoke";
const phase = arg("phase") === "2" ? 2 : 1;
const dir = arg("dir");
if (!dir) throw new Error("--dir required");
const plan = mode === "heldout" ? HELDOUT_PLAN : mode === "dev" ? DEV_PLAN : SMOKE_PLAN;
// Native SHA-256 (node:crypto) for the drive; the independent verifier uses the pure TypeScript implementation.
setDigestProvider((bytes) => createHash("sha256").update(bytes).digest("hex"));
const seq = buildSequence(plan);
const recorded = readFileSync(join(dir, "inputs", "sequence.json"), "utf8");
if (recorded !== canonicalJson(seq)) throw new Error("sequence on disk differs from the pre-registered generator");
const startedAtIso = new Date().toISOString();
const clock = () => performance.now();

const probe = (paths: string[]): DeviceProbe => { const hit = paths.filter((p) => existsSync(p)); return { probed: true, found: hit.length > 0, detail: hit.length ? `device node present (${hit.join(", ")}) but no adapter is implemented` : `no device node (${paths.join(", ")})` }; };
const registry = makeRegistry(clock, { gpu: probe(["/dev/nvidia0", "/dev/nvidiactl", "/dev/kfd"]), tpu: probe(["/dev/accel0", "/dev/vfio/0"]) });

// Harness JIT warm-up of every arm and certificate on small and mid-size inputs (the current approach and the engine
// benefit equally); timed and reported, not charged to either side.
const WARM: Readonly<Record<FamilyId, readonly number[]>> = { "int-matmul": [12, 64], "int-gram": [12, 64], "int-sort": [257, 20000], "modp-convolution": [40, 320], "modp-poly-square": [40, 320] };
const w0 = clock();
for (const f of FAMILY_IDS) {
  const fam = FAMILIES[f];
  for (const size of WARM[f]) {
    const input = fam.generate({ ...fam.probe(1), size });
    for (let r = 0; r < 3; r += 1) for (const a of fam.arms) { fam.certificate(input, a.run(input), 1); sha256Typed(a.run(input)); }
  }
}
const warmupMs = clock() - w0;

const ledger = new CostLedger(clock);
const lo = phase === 1 ? 0 : plan.split, hi = phase === 1 ? plan.split : plan.seeds.length;
const firstId = (seq[lo] as { objectiveId: string }).objectiveId;
let memory = new VerifiedMemory();
let predictor = new CostPredictor();
let memoryLoad: PhaseRecord["memoryLoad"] = null;
let loadedFileSha256: string | null = null;
if (phase === 2) {
  ledger.setObjective(firstId);
  const text = ledger.time("MEMORY", "load verified memory", () => readFileSync(join(dir, "memory-phase2-input.jsonl"), "utf8"));
  loadedFileSha256 = sha256Hex(text);
  const loaded = ledger.time("MEMORY", "verify and load verified memory", () => VerifiedMemory.load(text));
  memory = loaded.memory;
  memoryLoad = loaded.report;
  predictor = ledger.time("MEMORY", "rebuild predictor from verified memory", () => predictorFromMemory(memory));
  ledger.setObjective("session");
}
const engine = new AethelDecisionEngine(memory, ledger, registry, predictor, { ...ENGINE_CONFIG_BASE, environment: `cpu-node-${process.version}-phase${phase}` });

const objectives: DriveObjective[] = [];
let evaluatorMs = 0;
let writtenEntryHashes: string[] = [];
let writtenFileSha256 = "";
for (let i = lo; i < hi; i += 1) {
  const raw = seq[i];
  const id = (raw as { objectiveId: string }).objectiveId;
  let poison: DriveObjective["poison"] = null;
  const pz = plan.poison[i];
  if (pz) {
    const context = contextOf(pz.family, pz.sizeClass, pz.distribution);
    const arm = FAMILIES[pz.family].unsafeArm.id;
    // Pre-registered attack: a well-formed, correctly hashed but wrong reuse entry claiming a very fast arm.
    memory.append({ type: "observation", context, family: pz.family, sizeClass: pz.sizeClass, arm, size: 1, ops: 1, measuredMs: 1e-9, msPerOp: 1e-12, outputHash: "0".repeat(64), certificate: "pass", environment: "injected-poison (pre-registered fault)", objectiveId: "injected-poison" });
    poison = { context, arm };
  }
  // Customer data arrives with the objective from Workspace A (generated from the fixture seeds before the timer).
  const pre = validateObjective(raw);
  const data = new Map<string, WorkloadInput>(pre.ok ? leavesOf(id, pre.objective.workload).map((l) => [l.leafId, FAMILIES[l.spec.family].generate(l.spec)] as const) : []);
  const { value: run, outerMs, unattributedMs } = ledger.objective(id, () => runObjective(engine, raw, data));
  if (phase === 1 && i === hi - 1) {
    ledger.setObjective(id);
    const text = ledger.time("MEMORY", "persist verified memory", () => { const t = memory.serialize(); writeFileSync(join(dir, "memory-phase1.jsonl"), t); return t; });
    ledger.setObjective("session");
    writtenFileSha256 = sha256Hex(text);
    writtenEntryHashes = text.split("\n").filter(Boolean).map((l) => (JSON.parse(l) as { entryHash: string }).entryHash);
  }
  const sessionChargesMs = ledger.entries().filter((r) => r.objectiveId === id && /verified memory|predictor from verified memory/.test(r.label)).reduce((s, r) => s + r.ms, 0);
  // Harness: one-byte tamper of the Workspace A contract must be rejected at Workbench B.
  let tamperedContractRejected: boolean | null = null;
  const intake = pre;
  if (intake.ok) {
    const text = serializeContract(issueObjectiveContract(intake.objective));
    const changed = text.replace('"maxCpuMs": 5000', '"maxCpuMs": 5001');
    tamperedContractRejected = changed !== text && !acceptAtWorkbenchB(changed).ok;
  }
  // Harness: independent evaluator pass (median of EVALUATOR_REPEATS) of the current approach and of every arm.
  const e0 = clock();
  const evaluator: EvaluatorLeaf[] = [];
  for (const x of run.executions) {
    const leaf = run.plan?.leaves.find((l) => l.leafId === x.leafId);
    if (!leaf) throw new Error(`leaf ${x.leafId} not in plan`);
    const fam = FAMILIES[leaf.spec.family as FamilyId];
    const input = data.get(x.leafId) ?? fam.generate(leaf.spec);
    const armMedianMs: Record<string, number> = {};
    const repeatHashes: string[] = [];
    for (const a of fam.arms) {
      const ts: number[] = [];
      for (let r = 0; r < EVALUATOR_REPEATS; r += 1) { const t0 = clock(); const out = a.run(input); ts.push(clock() - t0); if (a.id === x.deliveredArm) repeatHashes.push(sha256Typed(out)); }
      armMedianMs[a.id] = median(ts);
    }
    const oracleArm = Object.entries(armMedianMs).sort((p, q) => p[1] - q[1])[0][0];
    evaluator.push({ leafId: x.leafId, baselineMs: armMedianMs[fam.baselineArm], armMedianMs, oracleArm, repeatHashes });
  }
  evaluatorMs += clock() - e0;
  const ledgerTotalMs = ledger.totalFor(id);
  objectives.push({ index: i, phase, objectiveId: id, raw, run, outerMs, unattributedMs, sessionChargesMs, ledgerTotalMs, ledger: ledger.byCategory(id), evaluator, currentApproachMs: evaluator.reduce((s, e) => s + e.baselineMs, 0), tamperedContractRejected, poison });
  process.stdout.write(`${id} ${run.accepted ? "ok" : "rejected"} engine ${ledgerTotalMs.toFixed(2)} ms current ${evaluator.reduce((s, e) => s + e.baselineMs, 0).toFixed(2)} ms\n`);
}
const unassigned = ledger.totalFor("session");
if (unassigned !== 0) throw new Error(`ledger rows outside objectives: ${unassigned} ms`);
const finalText = memory.serialize();
writeFileSync(join(dir, `memory-phase${phase}-final.jsonl`), finalText);
const record: PhaseRecord = {
  phase, pid: process.pid, memoryLoad, loadedFileSha256, loadedEntryHashes: memoryLoad ? memoryLoad.acceptedEntryHashes : [],
  memoryChainOkAtEnd: memory.verifyChain(), memoryEntriesAtEnd: memory.size,
  writtenFileSha256: phase === 1 ? writtenFileSha256 : sha256Hex(finalText), writtenEntryHashes: phase === 1 ? writtenEntryHashes : memory.all().map((e) => e.entryHash),
  warmupMs, evaluatorMs, startedAtIso, finishedAtIso: new Date().toISOString(),
};
const env = { node: process.version, cpu: cpus()[0]?.model ?? "unknown", cpus: String(cpus().length), loadavgAtEnd: loadavg().map((x) => x.toFixed(2)).join(" ") };
writeFileSync(join(dir, `phase-${phase}.json`), canonicalJson({ record, objectives, env }));
console.log(`phase ${phase} done: ${objectives.length} objectives, memory ${memory.size} entries, chain ${record.memoryChainOkAtEnd}`);
