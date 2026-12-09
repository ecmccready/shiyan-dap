/**
 * AIR-1A — AIR-1 Amendment A: Adaptive Cost Intelligence. Launcher (each mode refuses to run out of order):
 *   --smoke   pre-seal smoke: P1 -> P2 -> P3 as fresh processes on the SMOKE suites and 3228 seeds (no fixture; summary in /workspace/air1a-notes)
 *   --seal    write and seal fixtures/capability/air-1a-prereg.json
 *   --drive   after the seal commit: spawn P1 (AIR-1's development cycle + freeze + model fit), write and COMMIT the P1
 *             fixtures, then spawn P2 (fresh process; loads only the durable file; held-out with the amended Strategist;
 *             journal; probes), then P3 (fresh process; reloads the P1 durable file twice and reproduces every decision),
 *             evaluate, write and COMMIT the P2 fixtures. One invocation, no manual step between the processes.
 * Run: npm run improvement-runtime:v1a -- --drive
 */
import { execFileSync, spawnSync } from "node:child_process";
import { copyFileSync, existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { seal, sha256Text, stableJson } from "../src/lib/capability/engine/hash";
import { LOGICAL_CORES_AR5, liveWorkersAR5, spawnedWorkersAR5, type AllocationIdAR5 } from "../src/lib/capability/engine/agent-runtime/dispatch-ar5";
import { machineInventoryAR61 } from "../src/lib/capability/engine/agent-runtime/demo-ar61";
import { computeAdapterAIR1 } from "../src/lib/capability/engine/improvement-runtime/compute-adapter-air1";
import { RuntimeExperienceGraphAIR1, type CellSnapshotAIR1, type ReuseContextAIR1 } from "../src/lib/capability/engine/improvement-runtime/modules-air1";
import { buildDurableAIR1, fingerprintAIR1, knowledgeAIR1, loadDurableAIR1, persistDurableAIR1, sealKnowledgeAIR1, type KnowledgeAIR1, type RunRecordAIR1 } from "../src/lib/capability/engine/improvement-runtime/durable-air1";
import { adapterCodeSha256AIR1, runSegmentAIR1, type CycleContextAIR1, type RoundAIR1, type TrialAIR1 } from "../src/lib/capability/engine/improvement-runtime/runtime-air1";
import { developmentAIR1 } from "../src/lib/capability/engine/improvement-runtime/evaluate-air1";
import type { SuiteAIR1 } from "../src/lib/capability/engine/improvement-runtime/protocol-air1";
import { AIR1A_DURABLE_FINAL_PATH, AIR1A_DURABLE_P1_PATH, AIR1A_FIXTURE_PATH, AIR1A_P1_PATH, AIR1A_PREREG_PATH, BOOTSTRAP_RESAMPLES_AIR1A, BOOTSTRAP_SEED_AIR1A, UNSEEN_BOOTSTRAP_SEED_AIR1A, explorationPlanAIR1A, suiteAIR1A } from "../src/lib/capability/engine/improvement-runtime/protocol-air1a";
import { cellShapesAIR1A, decisionTableAIR1A, fitCostModelAIR1A, type CellShapeAIR1A, type CostModelAIR1A, type DecisionAIR1A } from "../src/lib/capability/engine/improvement-runtime/model-air1a";
import { appendJournalAIR1A, exploreAIR1A, runHeldSegmentAIR1A, type ExplorationStepAIR1A, startJournalAIR1A, verifyJournalAIR1A, type HeldContextAIR1A, type TraceAIR1A } from "../src/lib/capability/engine/improvement-runtime/runtime-air1a";
import { amendedProbesAIR1A, runBaseProbesAIR1A, type ProbeAIR1A } from "../src/lib/capability/engine/improvement-runtime/probes-air1a";
import { evaluateAIR1A, type EvaluationAIR1A } from "../src/lib/capability/engine/improvement-runtime/evaluate-air1a";
import { codeHashesAIR1A, preregistrationCoreAIR1A } from "../src/lib/capability/engine/improvement-runtime/prereg-air1a";

const root = join(import.meta.dirname, "..");
const git = (...args: string[]) => execFileSync("git", args, { cwd: root, encoding: "utf8", maxBuffer: 1 << 28 });
const log = (line: string) => console.log(`[${new Date().toISOString()}] ${line}`);
const arg = (name: string) => process.argv.find((a) => a.startsWith(`--${name}=`))?.slice(name.length + 3) ?? null;
const flag = (name: string) => process.argv.includes(`--${name}`);
const readJson = <T,>(path: string) => JSON.parse(readFileSync(path, "utf8")) as T;
const committedAtHead = (rel: string) => { try { return git("show", `HEAD:${rel}`) === readFileSync(join(root, rel), "utf8") && git("status", "--porcelain", "--", rel).trim() === ""; } catch { return false; } };
const verifySealed = (text: string, field: string) => { const body = JSON.parse(text) as Record<string, unknown>; const h = body[field]; delete body[field]; return seal(body, field).hash === h; };
const hr = () => process.hrtime.bigint();
export const DURABLE_DIR_AIR1A = "/workspace/air1a-run-data";
const PRICE_MAIN = 1.125;

type Variant = { name: "run" | "smoke"; dir: string; durable: string; p1Copy: string; journal: string; suite: SuiteAIR1 };
const variantOf = (name: "run" | "smoke"): Variant => {
  const dir = name === "run" ? DURABLE_DIR_AIR1A : `${DURABLE_DIR_AIR1A}/smoke`;
  return { name, dir, durable: `${dir}/durable-self-air1a.json`, p1Copy: `${dir}/durable-self-air1a-p1.json`, journal: `${dir}/journal-p2.jsonl`, suite: suiteAIR1A(name) };
};

function loadPrereg(): { text: string; hash: string } {
  const text = readFileSync(join(root, AIR1A_PREREG_PATH), "utf8");
  const body = JSON.parse(text) as Record<string, unknown>;
  if (!verifySealed(text, "preregistrationHash")) throw new Error("the AIR-1A preregistration does not re-hash");
  const core = preregistrationCoreAIR1A(root) as Record<string, unknown>;
  for (const [k, v] of Object.entries(core)) if (stableJson(v) !== stableJson(body[k])) throw new Error(`the AIR-1A preregistration field ${k} differs from the code`);
  return { text, hash: body.preregistrationHash as string };
}

function startEvidence(phase: string) {
  return { phase, pid: process.pid, ppid: process.ppid, startedAt: new Date().toISOString(), uptimeSeconds: process.uptime(), envKeys: Object.keys(process.env).sort(), tmpdir: process.env.TMPDIR ?? null, liveWorkers: liveWorkersAR5(), spawnedWorkers: spawnedWorkersAR5(), argv: process.argv.slice(2) };
}

type FrozenEvidence = { rule: string; J: Record<string, number | null>; shapes: CellShapeAIR1A[]; model: CostModelAIR1A };
/** Refit the model from a loaded knowledge (cells + stored development cell shapes). */
const modelFromKnowledge = (k: KnowledgeAIR1) => { const ev = k.defaultEvidence as unknown as FrozenEvidence; return { shapes: ev.shapes, model: fitCostModelAIR1A(k.cells, ev.shapes), storedModelSha256: ev.model.sha256 }; };

// ---------------------------------------------------------------------------
// Children

async function child(phase: "p1" | "p2" | "p3") {
  const start = startEvidence(phase);
  const v = variantOf((arg("variant") ?? "run") as Variant["name"]);
  const preregistrationHash = process.env.AIR1A_PREREG_HASH;
  if (!preregistrationHash) throw new Error("AIR1A_PREREG_HASH missing");
  const inventory = machineInventoryAR61();
  if (inventory.logical_cores !== LOGICAL_CORES_AR5) throw new Error(`declared N = ${LOGICAL_CORES_AR5} logical cores; this machine has ${inventory.logical_cores}`);
  const fp = fingerprintAIR1();
  const running: ReuseContextAIR1 = { fingerprintSha256: fp.sha256, preregistrationHash, adapterId: computeAdapterAIR1.id, adapterVersion: computeAdapterAIR1.version, adapterCodeSha256: adapterCodeSha256AIR1(root) };
  const out = join(v.dir, `${phase}-raw.json`);
  const references: Record<string, string> = {};
  let generation = 0;
  const startedAt = new Date().toISOString();
  const expected = { preregistrationHash, fingerprintSha256: fp.sha256, requireFrozen: true };

  if (phase === "p1") {
    const ctx: CycleContextAIR1 = { process: 1, pid: process.pid, preregistrationHash, running, graph: null, stored: running, defaultStrategy: null, knowledgeSha256: null, records: [] };
    const persist = (round: number) => {
      const knowledge = sealKnowledgeAIR1(knowledgeAIR1(ctx.graph?.snapshot() ?? [], null, null, false, running));
      generation += 1;
      const r = persistDurableAIR1(v.durable, buildDurableAIR1({ preregistrationHash, generation, writer: { phase: "p1", pid: process.pid, round }, knowledge, records: ctx.records, fingerprint: fp }), DURABLE_DIR_AIR1A);
      return { ...r, records: ctx.records.length };
    };
    const seg = await runSegmentAIR1({ proc: 1, suite: v.suite, segment: "development", ctx, persist, log, references });
    // Targeted exploration of conditional cells within the declared budget (development only).
    const cellsBeforeExploration = ctx.graph!.snapshot();
    const plan = explorationPlanAIR1A(v.name);
    const explored = await exploreAIR1A({ ctx, devSpecs: v.suite.devSpecs, budget: plan.budget, cellCap: plan.cellCap, seeds: plan.seeds, log, references });
    log(`P1 exploration: ${explored.steps.length} executions (budget ${plan.budget}, cap ${plan.cellCap}/cell), conditional ${explored.conditionalBefore.length} -> ${explored.conditionalAfter.length} (${explored.stopped})`);
    // Freeze: default strategy, knowledge, development cell shapes and the fitted model; charged to the adaptive arm (C_memory).
    const tf = hr();
    const dev = developmentAIR1(seg.trials, seg.rounds);
    const cells = ctx.graph!.snapshot();
    const shapes = cellShapesAIR1A(v.suite.devSpecs);
    const model = fitCostModelAIR1A(cells, shapes);
    const evidence: FrozenEvidence = { rule: "lowest development J among the fixed strategies", J: Object.fromEntries(Object.entries(dev.arms).map(([a, t]) => [a, t.J])), shapes, model };
    const frozen = sealKnowledgeAIR1(knowledgeAIR1(cells, dev.defaultStrategy, evidence as unknown as Record<string, unknown>, true, running));
    generation += 1;
    const fr = persistDurableAIR1(v.durable, buildDurableAIR1({ preregistrationHash, generation, writer: { phase: "p1:freeze", pid: process.pid, round: -1 }, knowledge: frozen, records: ctx.records, fingerprint: fp }), DURABLE_DIR_AIR1A);
    const freezeNs = Number(hr() - tf);
    log(`P1 freeze: default ${dev.defaultStrategy}, ${frozen.cells.length} cells (${frozen.cells.filter((c) => c.status === "retained").length} retained, ${frozen.cells.filter((c) => c.status === "conditional").length} conditional), knowledge ${frozen.sha256.slice(0, 12)}, model ${model.sha256.slice(0, 12)}, ${(freezeNs / 1e6).toFixed(1)} ms`);
    writeFileSync(out, JSON.stringify({ start, startedAt, endedAt: new Date().toISOString(), inventory, fingerprint: fp, running, trials: seg.trials, rounds: seg.rounds, references, cellsBeforeExploration, exploration: explored, freeze: { ns: freezeNs, cost: (freezeNs * PRICE_MAIN) / 1e9, knowledgeSha256: frozen.sha256, fileSha256: fr.fileSha256, bytes: fr.bytes, generation, defaultStrategy: dev.defaultStrategy, cells: frozen.cells.length, retained: frozen.cells.filter((c) => c.status === "retained").length, modelSha256: model.sha256, model, shapes }, liveWorkersAfter: liveWorkersAR5(), spawnedWorkers: spawnedWorkersAR5() }));
    return;
  }

  if (phase === "p3") {
    // P3: no measurement. Load ONLY the P1 durable snapshot, twice, and re-derive the model and every held-out decision.
    const loads = [loadDurableAIR1(v.p1Copy, expected), loadDurableAIR1(v.p1Copy, expected)];
    const derived = loads.map((l) => {
      const k = l.knowledge;
      if (!k) return { accepted: l.accepted, knowledgeSha256: null, modelSha256: null, decisionsSha256: null, fileSha256: l.fileSha256 };
      const m = modelFromKnowledge(k);
      const table = decisionTableAIR1A(v.suite.heldSpecs, k.cells, m.model, k.context, running, k.defaultStrategy!);
      return { accepted: l.accepted, knowledgeSha256: k.sha256, modelSha256: m.model.sha256, storedModelSha256: m.storedModelSha256, decisionsSha256: table.sha256, rows: table.rows, fileSha256: l.fileSha256 };
    });
    const identical = stableJson(derived[0]) === stableJson(derived[1]);
    log(`P3 reproduce: loads ${loads.map((l) => (l.accepted ? "accepted" : "REJECTED")).join(", ")}, identical ${identical}, knowledge ${derived[0]!.knowledgeSha256?.slice(0, 12)}, model ${derived[0]!.modelSha256?.slice(0, 12)}, decisions ${derived[0]!.decisionsSha256?.slice(0, 12)}`);
    writeFileSync(out, JSON.stringify({ start, startedAt, endedAt: new Date().toISOString(), inventory, fingerprint: fp, running, loads: derived, identicalLoads: identical, liveWorkersAfter: liveWorkersAR5(), spawnedWorkers: spawnedWorkersAR5() }));
    return;
  }

  // P2: loads ONLY the durable file.
  const tl = hr();
  const loaded = loadDurableAIR1(v.durable, expected);
  const k = loaded.knowledge;
  const graph = k ? RuntimeExperienceGraphAIR1.fromSnapshot(k.cells) : null;
  const fitted = k ? modelFromKnowledge(k) : null;
  const loadNs = Number(hr() - tl);
  const defaultStrategy = ((k?.defaultStrategy as AllocationIdAR5 | null) ?? "inline") as AllocationIdAR5;
  const memo = new Map<string, DecisionAIR1A>();
  const ctx: HeldContextAIR1A = { pid: process.pid, preregistrationHash, running, stored: k?.context ?? null, graph, cells: k?.cells ?? [], model: fitted?.model ?? null, defaultStrategy, knowledgeSha256: k?.sha256 ?? null, records: [...loaded.records] as RunRecordAIR1[], memo };
  generation = loaded.file?.generation ?? 0;
  log(`P2 load: ${loaded.accepted ? "accepted" : "REJECTED"} (${loaded.rejections.map((r) => r.reason).join("; ") || "no rejection"}), knowledge ${k?.sha256.slice(0, 12) ?? "none"}, model ${fitted?.model.sha256.slice(0, 12) ?? "none"} (stored ${fitted?.storedModelSha256.slice(0, 12) ?? "none"}), default ${defaultStrategy}, ${loaded.records.length} records, ${(loadNs / 1e6).toFixed(1)} ms`);
  const knowledge = k ? sealKnowledgeAIR1(k) : sealKnowledgeAIR1(knowledgeAIR1([], null, null, true, running));
  startJournalAIR1A(v.journal);
  let head = "genesis";
  let finalWrite: { bytes: number; fileSha256: string } | null = null;
  const persist = (round: number, newRecords: readonly RunRecordAIR1[]) => {
    const j = appendJournalAIR1A(v.journal, head, round, newRecords);
    head = j.hash;
    if (round === v.suite.heldRounds) {
      generation += 1;
      finalWrite = persistDurableAIR1(v.durable, buildDurableAIR1({ preregistrationHash, generation, writer: { phase: "p2:final", pid: process.pid, round }, knowledge, records: ctx.records, fingerprint: fp }), DURABLE_DIR_AIR1A);
      return { bytes: j.bytes + finalWrite.bytes, fileSha256: finalWrite.fileSha256, records: ctx.records.length };
    }
    return { bytes: j.bytes, fileSha256: head, records: ctx.records.length };
  };
  const seg = await runHeldSegmentAIR1A({ suite: v.suite, ctx, persist, log, references });
  const journal = { ...verifyJournalAIR1A(readFileSync(v.journal, "utf8")), expectedHead: head };
  // Every P2 adaptive decision must re-derive from the loaded knowledge alone (fresh table from a fresh graph).
  const table = k && fitted ? decisionTableAIR1A(v.suite.heldSpecs, k.cells, fitted.model, k.context, running, defaultStrategy) : null;
  const rowOf = new Map((table?.rows ?? []).map((r) => [r.job, r]));
  const mismatches: string[] = [];
  for (const t of seg.trials) {
    if (t.arm !== "adaptive") continue;
    const r = rowOf.get(t.job); const a = (t.trace as TraceAIR1A | null)?.air1a;
    if (!r || !a || r.action !== a.action || r.strategy !== t.allocation) mismatches.push(t.instance);
  }
  const probeDir = mkdtempSync(join(v.dir, "probes-"));
  const base = k ? await runBaseProbesAIR1A({ cells: k.cells, stored: k.context, running, durablePath: v.durable, tmpDir: probeDir, preregistrationHash, fingerprintSha256: fp.sha256 }) : null;
  const amended = k && fitted ? amendedProbesAIR1A({ cells: k.cells, model: fitted.model, stored: k.context, running, defaultStrategy, heldSpecs: v.suite.heldSpecs, tmpDir: probeDir }) : [];
  rmSync(probeDir, { recursive: true, force: true });
  writeFileSync(out, JSON.stringify({
    start, startedAt, endedAt: new Date().toISOString(), inventory, fingerprint: fp, running,
    load: { ns: loadNs, cost: (loadNs * PRICE_MAIN) / 1e9, accepted: loaded.accepted, rejections: loaded.rejections, fileSha256: loaded.fileSha256, knowledgeSha256: k?.sha256 ?? null, records: loaded.records.length, defaultStrategy, modelSha256: fitted?.model.sha256 ?? null, storedModelSha256: fitted?.storedModelSha256 ?? null },
    decisionTable: table, trials: seg.trials, rounds: seg.rounds, references, decisionMismatches: mismatches, journal, finalWrite, memoEntries: memo.size,
    probes: [...(base?.probes ?? []), ...amended], probeTrial: base?.failedTrial ?? null, lastGeneration: generation, liveWorkersAfter: liveWorkersAR5(), spawnedWorkers: spawnedWorkersAR5(),
  }));
}

// ---------------------------------------------------------------------------
// Launcher

type Launch = { phase: string; command: readonly string[]; envKeys: readonly string[]; exitCode: number | null; signal: string | null; spawnedAt: string; exitedAt: string; launcherPid: number; childPid: number | null; childAliveAfterExit: boolean | null; tmpRemoved: boolean };
function spawnChild(v: Variant, phase: "p1" | "p2" | "p3", env: Record<string, string>): { launch: Launch; raw: Record<string, unknown> } {
  mkdirSync(v.dir, { recursive: true });
  const rawPath = join(v.dir, `${phase}-raw.json`);
  if (existsSync(rawPath)) rmSync(rawPath);
  const tmpdir = mkdtempSync(join(v.dir, `tmp-${phase}-`));
  const childEnv: Record<string, string> = { PATH: process.env.PATH ?? "/usr/bin:/bin", HOME: process.env.HOME ?? "/tmp", TMPDIR: tmpdir, TSX_TSCONFIG_PATH: "./tsconfig.json", ...env };
  const command = [process.execPath, ...process.execArgv, "scripts/improvement-runtime-v1a.ts", `--child=${phase}`, `--variant=${v.name}`];
  const spawnedAt = new Date().toISOString();
  log(`spawning ${phase}: fresh process, cleared environment (${Object.keys(childEnv).join(", ")})`);
  const res = spawnSync(command[0]!, command.slice(1), { cwd: root, env: childEnv as NodeJS.ProcessEnv, stdio: "inherit" as const });
  const exitedAt = new Date().toISOString();
  if (res.status !== 0) throw new Error(`${phase} exited with ${res.status} ${res.signal ?? ""}`);
  const raw = readJson<Record<string, unknown>>(rawPath);
  const childPid = (raw.start as { pid: number }).pid;
  let alive: boolean;
  try { process.kill(childPid, 0); alive = true; } catch { alive = false; }
  rmSync(tmpdir, { recursive: true, force: true });
  return { launch: { phase, command: command.map((c) => c.replace(/\/home\/box\/\.npm\/_npx\/[0-9a-f]+/, "<npx-cache>")), envKeys: Object.keys(childEnv).sort(), exitCode: res.status, signal: res.signal, spawnedAt, exitedAt, launcherPid: process.pid, childPid, childAliveAfterExit: alive, tmpRemoved: !existsSync(tmpdir) }, raw };
}

type P1Raw = { trials: TrialAIR1[]; rounds: RoundAIR1[]; cellsBeforeExploration: CellSnapshotAIR1[]; exploration: { steps: ExplorationStepAIR1A[] }; freeze: { cost: number; knowledgeSha256: string; fileSha256: string; modelSha256: string; model: CostModelAIR1A; defaultStrategy: string }; references: Record<string, string> };
type P2Raw = { trials: TrialAIR1[]; rounds: RoundAIR1[]; load: { cost: number; accepted: boolean; knowledgeSha256: string | null; fileSha256: string | null; modelSha256: string | null; defaultStrategy: string }; decisionTable: { sha256: string } | null; decisionMismatches: string[]; journal: { ok: boolean; lines: number; records: number; head: string; expectedHead: string }; probes: ProbeAIR1A[]; probeTrial: TrialAIR1 | null; references: Record<string, string> };
type P3Raw = { loads: { accepted: boolean; knowledgeSha256: string | null; modelSha256: string | null; decisionsSha256: string | null }[]; identicalLoads: boolean };

export function evaluateRawAIR1A(p1: P1Raw, p2: P2Raw, p3: P3Raw, frozenCells: readonly CellSnapshotAIR1[], heldSpecs: SuiteAIR1["heldSpecs"], launchedOnce: boolean): EvaluationAIR1A {
  const r0 = p3.loads[0];
  return evaluateAIR1A({
    p1Trials: p1.trials, p1Rounds: p1.rounds, p2Trials: p2.trials, p2Rounds: p2.rounds, freezeCost: p1.freeze.cost, loadCost: p2.load.cost, loadAccepted: p2.load.accepted,
    loadedKnowledgeSha256: p2.load.knowledgeSha256, frozenKnowledgeSha256: p1.freeze.knowledgeSha256, decisionsFromLoaded: p2.decisionMismatches.length === 0,
    probes: p2.probes, probeTrial: p2.probeTrial, launchedOnce, contractsValid: [...p1.trials, ...p2.trials].filter((t) => t.arm === "adaptive").every((t) => t.trace?.profiler.valid === true),
    bootstrapSeed: BOOTSTRAP_SEED_AIR1A, resamples: BOOTSTRAP_RESAMPLES_AIR1A,
    heldSpecs, exploration: p1.exploration.steps, cellsBeforeExploration: p1.cellsBeforeExploration,
    frozenCells, frozenModel: p1.freeze.model, defaultStrategy: p1.freeze.defaultStrategy, modelSha256P2: p2.load.modelSha256 ?? "", decisionsSha256P2: p2.decisionTable?.sha256 ?? "",
    reproduction: { knowledgeSha256: r0?.knowledgeSha256 ?? null, modelSha256: r0?.modelSha256 ?? null, decisionsSha256: r0?.decisionsSha256 ?? null, acceptedLoads: p3.loads.filter((l) => l.accepted).length, identicalLoads: p3.identicalLoads },
    journal: { ok: p2.journal.ok && p2.journal.head === p2.journal.expectedHead, lines: p2.journal.lines, records: p2.journal.records },
    unseenBootstrapSeed: UNSEEN_BOOTSTRAP_SEED_AIR1A,
  });
}

function summary(e: EvaluationAIR1A) {
  const f = (x: number | null) => (x === null ? "n/a" : x.toFixed(6));
  const lines = [`VERDICT ${e.verdict} (${e.reason})`, `baseline (dev-selected) ${e.baseline}; ΔJ ${f(e.deltaJ)} (${(e.relative * 100).toFixed(2)}%) CI [${f(e.ci[0])}, ${f(e.ci[1])}] entirely positive ${e.ciEntirelyPositive}; gates ${JSON.stringify(e.gates)}`];
  for (const [a, t] of Object.entries(e.arms)) lines.push(`  held-out ${a}: J ${f(t.J)} total ${t.total.toFixed(4)} (exec ${t.execution.toFixed(4)} plan ${t.planning.toFixed(4)} ver ${t.verification.toFixed(4)} mem ${t.memory.toFixed(4)} learn ${t.learning.toFixed(4)} explore ${t.exploration.toFixed(4)}) N ${t.nVerified}/${t.nOutcomes}`);
  lines.push(`disclosure: ex-post strongest ${e.disclosure.strongestHeldOut} ΔJ ${f(e.disclosure.deltaJ)} CI [${f(e.disclosure.ci[0])}, ${f(e.disclosure.ci[1])}]; fixed arms beating adaptive: ${JSON.stringify(e.disclosure.fixedArmsBeatingAdaptive)}`);
  lines.push(`dev default ${e.development.defaultStrategy}, learning ${e.development.learningOverhead.toFixed(4)}, exploration ${JSON.stringify(e.exploration)}; decisions ${JSON.stringify(e.decisions)} checks ${JSON.stringify(e.decisionChecks)}; noise ${JSON.stringify(e.noise)}; replay ${e.replay.equalsFrozen}; probes ${e.probesPass}; restart ${e.restartOk} model ${e.modelOk} reproduced ${e.reproduced}`);
  lines.push(`generalization: ${e.generalization.verdict} ΔJ_u ${f(e.generalization.deltaJ)} CI [${f(e.generalization.ci[0])}, ${f(e.generalization.ci[1])}] (adaptive ${f(e.generalization.jAdaptive)} vs ${e.generalization.fallback} ${f(e.generalization.jFallback)}); by kind ${Object.entries(e.generalizationByKind).map(([k, g]) => `${k} ${g.verdict} ${f(g.deltaJ)}`).join("; ")}`);
  lines.push(`conditional cells: ${JSON.stringify(e.conditional)}`);
  lines.push(`per job: ${Object.entries(e.perJob).map(([j, x]) => `${j} ${x.action}->${Object.keys(x.allocations).join("/")} best ${x.bestFixed}`).join("; ")}`);
  return lines.join("\n");
}

async function driveOnce(v: Variant, hash: string, commit: boolean) {
  rmSync(v.dir, { recursive: true, force: true });
  mkdirSync(v.dir, { recursive: true });
  const driveId = `${process.pid}-${Date.now()}`;
  const sealCommit = git("rev-parse", "HEAD").trim();
  const a = spawnChild(v, "p1", { AIR1A_PREREG_HASH: hash });
  copyFileSync(v.durable, v.p1Copy);
  let p1Commit = sealCommit;
  if (commit) {
    const p1Fixture = { milestone: "AIR-1A", artifact: "P1 raw run (process 1: development with AIR-1's cycle, learning, freeze, model fit) and the durable snapshot", preregistrationHash: hash, seal_commit: sealCommit, drive_id: driveId, launch: a.launch, ...a.raw, durable_snapshot: { path: AIR1A_DURABLE_P1_PATH, sha256: sha256Text(readFileSync(v.durable, "utf8")) } };
    writeFileSync(join(root, AIR1A_P1_PATH), `${JSON.stringify(p1Fixture)}\n`);
    copyFileSync(v.durable, join(root, AIR1A_DURABLE_P1_PATH));
    git("add", AIR1A_P1_PATH, AIR1A_DURABLE_P1_PATH);
    git("commit", "-m", "AIR-1A: P1 (development, learning, freeze, cost-model fit) fixture + durable snapshot (prefix 3225)");
    p1Commit = git("rev-parse", "HEAD").trim();
    log(`P1 committed ${p1Commit}`);
  }
  const b = spawnChild(v, "p2", { AIR1A_PREREG_HASH: hash });
  const c = spawnChild(v, "p3", { AIR1A_PREREG_HASH: hash });
  const frozenCells = loadDurableAIR1(v.p1Copy, { preregistrationHash: hash, requireFrozen: true }).knowledge?.cells ?? [];
  const e = evaluateRawAIR1A(a.raw as unknown as P1Raw, b.raw as unknown as P2Raw, c.raw as unknown as P3Raw, frozenCells, v.suite.heldSpecs, true);
  return { a, b, c, e, driveId, sealCommit, p1Commit };
}

async function main() {
  const phase = arg("child");
  if (phase === "p1" || phase === "p2" || phase === "p3") { await child(phase); return; }
  if (flag("seal")) {
    if (existsSync(join(root, AIR1A_PREREG_PATH))) throw new Error("already sealed");
    const body = { ...preregistrationCoreAIR1A(root), machine_at_seal: machineInventoryAR61(), sealed_at: new Date().toISOString() };
    const { text, hash } = seal(body as Record<string, unknown>, "preregistrationHash");
    writeFileSync(join(root, AIR1A_PREREG_PATH), text);
    log(`sealed ${AIR1A_PREREG_PATH}: preregistrationHash ${hash}, file sha256 ${sha256Text(text)}`);
    return;
  }
  if (flag("smoke")) {
    if (existsSync(join(root, AIR1A_PREREG_PATH))) throw new Error("smoke runs are pre-seal only");
    const v = variantOf("smoke");
    const hash = `smoke-${sha256Text(stableJson(preregistrationCoreAIR1A(root))).slice(0, 16)}`;
    const r = await driveOnce(v, hash, false);
    const n = arg("n") ?? "1";
    writeFileSync(`/workspace/air1a-notes/smoke-${n}.json`, JSON.stringify({ at: new Date().toISOString(), evaluation: r.e, probes: (r.b.raw as unknown as P2Raw).probes, mismatches: (r.b.raw as unknown as P2Raw).decisionMismatches, launches: [r.a.launch, r.b.launch, r.c.launch] }, null, 1));
    log(`SMOKE (not a result)\n${summary(r.e)}`);
    return;
  }
  if (flag("drive")) {
    const v = variantOf("run");
    const { hash, text } = loadPrereg();
    if (!committedAtHead(AIR1A_PREREG_PATH)) throw new Error("the preregistration must be committed at HEAD before P1");
    const sealedCode = (JSON.parse(text) as { sealed_files: Record<string, string> }).sealed_files;
    if (stableJson(sealedCode) !== stableJson(codeHashesAIR1A(root))) throw new Error("sealed code changed since the seal");
    if (existsSync(join(root, AIR1A_P1_PATH))) throw new Error("P1 fixture already exists; refusing to re-run a sealed measurement");
    const r = await driveOnce(v, hash, true);
    const fixture = { milestone: "AIR-1A", artifact: "P2 raw run (process 2: fresh process, loads only the durable file; held-out with the amended Strategist; journal; probes), P3 reproduction (process 3) and the evaluation", preregistrationHash: hash, seal_commit: r.sealCommit, p1_commit: r.p1Commit, drive_id: r.driveId, launch: r.b.launch, p3_launch: r.c.launch, ...r.b.raw, p3: r.c.raw, evaluation: r.e, durable_final: { path: AIR1A_DURABLE_FINAL_PATH, sha256: sha256Text(readFileSync(v.durable, "utf8")) } };
    writeFileSync(join(root, AIR1A_FIXTURE_PATH), `${JSON.stringify(fixture)}\n`);
    copyFileSync(v.durable, join(root, AIR1A_DURABLE_FINAL_PATH));
    git("add", AIR1A_FIXTURE_PATH, AIR1A_DURABLE_FINAL_PATH);
    git("commit", "-m", `AIR-1A: P2 restart + held-out evaluation + P3 reproduction (verdict ${r.e.verdict})`);
    log(`P2 committed ${git("rev-parse", "HEAD").trim()}\n${summary(r.e)}`);
    return;
  }
  throw new Error("mode: --smoke | --seal | --drive");
}

main().catch((error) => { console.error(error); process.exit(1); });
