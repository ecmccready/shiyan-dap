/**
 * AIR-1 — Aethel Node Autonomous Improvement Runtime v1. Launcher (each mode refuses to run out of order):
 *   --smoke   pre-seal smoke: P1 -> P2 as fresh processes on the SMOKE suites and 3224 seeds (no fixture; summary in /workspace/air1-notes)
 *   --seal    write and seal fixtures/capability/air-1-prereg.json
 *   --drive   after the seal commit: spawn P1 (development + freeze), write and COMMIT the P1 fixtures, then spawn P2
 *             (fresh process; loads only the durable file; held-out; probes), evaluate, write and COMMIT the P2 fixtures.
 *             One invocation, no manual step between the processes.
 * Each process is a fresh OS process (spawnSync of node with the tsx loader, cleared environment, fresh TMPDIR).
 * Run: npm run improvement-runtime:v1 -- --drive
 */
import { execFileSync, spawnSync } from "node:child_process";
import { copyFileSync, existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { seal, sha256Text, stableJson } from "../src/lib/capability/engine/hash";
import { LOGICAL_CORES_AR5, liveWorkersAR5, spawnedWorkersAR5 } from "../src/lib/capability/engine/agent-runtime/dispatch-ar5";
import { machineInventoryAR61 } from "../src/lib/capability/engine/agent-runtime/demo-ar61";
import { computeAdapterAIR1 } from "../src/lib/capability/engine/improvement-runtime/compute-adapter-air1";
import { RuntimeExperienceGraphAIR1, RuntimeTransferEvaluatorAIR1, type ReuseContextAIR1 } from "../src/lib/capability/engine/improvement-runtime/modules-air1";
import { DURABLE_DIR_AIR1, buildDurableAIR1, fingerprintAIR1, knowledgeAIR1, loadDurableAIR1, persistDurableAIR1, sealKnowledgeAIR1, type KnowledgeAIR1, type RunRecordAIR1 } from "../src/lib/capability/engine/improvement-runtime/durable-air1";
import { adapterCodeSha256AIR1, runSegmentAIR1, type CycleContextAIR1, type RoundAIR1, type TrialAIR1 } from "../src/lib/capability/engine/improvement-runtime/runtime-air1";
import { developmentAIR1, evaluateAIR1, type EvaluationAIR1 } from "../src/lib/capability/engine/improvement-runtime/evaluate-air1";
import { runProbesAIR1, type ProbeAIR1 } from "../src/lib/capability/engine/improvement-runtime/probes-air1";
import { AIR1_DURABLE_FINAL_PATH, AIR1_DURABLE_P1_PATH, AIR1_FIXTURE_PATH, AIR1_P1_PATH, AIR1_PREREG_PATH, BOOTSTRAP_RESAMPLES_AIR1, BOOTSTRAP_SEED_AIR1, suiteAIR1, type SuiteAIR1 } from "../src/lib/capability/engine/improvement-runtime/protocol-air1";
import { codeHashesAIR1, preregistrationCoreAIR1 } from "../src/lib/capability/engine/improvement-runtime/prereg-air1";
import type { AllocationIdAR5 } from "../src/lib/capability/engine/agent-runtime/dispatch-ar5";

const root = join(import.meta.dirname, "..");
const git = (...args: string[]) => execFileSync("git", args, { cwd: root, encoding: "utf8", maxBuffer: 1 << 28 });
const log = (line: string) => console.log(`[${new Date().toISOString()}] ${line}`);
const arg = (name: string) => process.argv.find((a) => a.startsWith(`--${name}=`))?.slice(name.length + 3) ?? null;
const flag = (name: string) => process.argv.includes(`--${name}`);
const readJson = <T,>(path: string) => JSON.parse(readFileSync(path, "utf8")) as T;
const committedAtHead = (rel: string) => { try { return git("show", `HEAD:${rel}`) === readFileSync(join(root, rel), "utf8") && git("status", "--porcelain", "--", rel).trim() === ""; } catch { return false; } };
const verifySealed = (text: string, field: string) => { const body = JSON.parse(text) as Record<string, unknown>; const h = body[field]; delete body[field]; return seal(body, field).hash === h; };
const BASE_COMMIT = "5582222ee826c2ed411555de8c7f7acc1b8d3d40";
const hr = () => process.hrtime.bigint();

type Variant = { name: "run" | "smoke"; dir: string; durable: string; suite: SuiteAIR1 };
const variantOf = (name: "run" | "smoke"): Variant => {
  const dir = name === "run" ? DURABLE_DIR_AIR1 : `${DURABLE_DIR_AIR1}/smoke`;
  return { name, dir, durable: `${dir}/durable-self-air1.json`, suite: suiteAIR1(name) };
};

function loadPrereg(): { text: string; hash: string } {
  const text = readFileSync(join(root, AIR1_PREREG_PATH), "utf8");
  const body = JSON.parse(text) as Record<string, unknown>;
  if (!verifySealed(text, "preregistrationHash")) throw new Error("the AIR-1 preregistration does not re-hash");
  const core = preregistrationCoreAIR1(root, BASE_COMMIT) as Record<string, unknown>;
  for (const [k, v] of Object.entries(core)) if (stableJson(v) !== stableJson(body[k])) throw new Error(`the AIR-1 preregistration field ${k} differs from the code`);
  return { text, hash: body.preregistrationHash as string };
}

function startEvidence(phase: string) {
  const tmpdir = process.env.TMPDIR ?? null;
  return { phase, pid: process.pid, ppid: process.ppid, startedAt: new Date().toISOString(), uptimeSeconds: process.uptime(), envKeys: Object.keys(process.env).sort(), tmpdir, liveWorkers: liveWorkersAR5(), spawnedWorkers: spawnedWorkersAR5(), argv: process.argv.slice(2) };
}

// ---------------------------------------------------------------------------
// Children

async function child(phase: "p1" | "p2") {
  const start = startEvidence(phase);
  const v = variantOf((arg("variant") ?? "run") as Variant["name"]);
  const preregistrationHash = process.env.AIR1_PREREG_HASH;
  if (!preregistrationHash) throw new Error("AIR1_PREREG_HASH missing");
  const inventory = machineInventoryAR61();
  if (inventory.logical_cores !== LOGICAL_CORES_AR5) throw new Error(`declared N = ${LOGICAL_CORES_AR5} logical cores; this machine has ${inventory.logical_cores}`);
  const fp = fingerprintAIR1();
  const running: ReuseContextAIR1 = { fingerprintSha256: fp.sha256, preregistrationHash, adapterId: computeAdapterAIR1.id, adapterVersion: computeAdapterAIR1.version, adapterCodeSha256: adapterCodeSha256AIR1(root) };
  const out = join(v.dir, `${phase}-raw.json`);
  const references: Record<string, string> = {};
  let generation = 0;
  const startedAt = new Date().toISOString();
  if (phase === "p1") {
    const ctx: CycleContextAIR1 = { process: 1, pid: process.pid, preregistrationHash, running, graph: null, stored: running, defaultStrategy: null, knowledgeSha256: null, records: [] };
    let knowledge: KnowledgeAIR1 & { checksum: string } = sealKnowledgeAIR1(knowledgeAIR1([], null, null, false, running));
    const persist = (round: number) => {
      knowledge = sealKnowledgeAIR1(knowledgeAIR1(ctx.graph?.snapshot() ?? [], null, null, false, running));
      generation += 1;
      const r = persistDurableAIR1(v.durable, buildDurableAIR1({ preregistrationHash, generation, writer: { phase: "p1", pid: process.pid, round }, knowledge, records: ctx.records, fingerprint: fp }), DURABLE_DIR_AIR1);
      return { ...r, records: ctx.records.length };
    };
    const seg = await runSegmentAIR1({ proc: 1, suite: v.suite, segment: "development", ctx, persist, log, references });
    // Freeze: the declared default strategy (lowest development J) and the knowledge; charged to the adaptive arm (C_memory).
    const tf = hr();
    const dev = developmentAIR1(seg.trials, seg.rounds);
    const frozen = sealKnowledgeAIR1(knowledgeAIR1(ctx.graph!.snapshot(), dev.defaultStrategy, { rule: "lowest development J among the fixed strategies", J: Object.fromEntries(Object.entries(dev.arms).map(([a, t]) => [a, t.J])) }, true, running));
    generation += 1;
    const fr = persistDurableAIR1(v.durable, buildDurableAIR1({ preregistrationHash, generation, writer: { phase: "p1:freeze", pid: process.pid, round: -1 }, knowledge: frozen, records: ctx.records, fingerprint: fp }), DURABLE_DIR_AIR1);
    const freezeNs = Number(hr() - tf);
    log(`P1 freeze: default ${dev.defaultStrategy}, ${frozen.cells.length} cells (${frozen.cells.filter((c) => c.status === "retained").length} retained), knowledge ${frozen.sha256.slice(0, 12)}, file ${fr.fileSha256.slice(0, 12)}, ${(freezeNs / 1e6).toFixed(1)} ms`);
    writeFileSync(out, JSON.stringify({ start, startedAt, endedAt: new Date().toISOString(), inventory, fingerprint: fp, running, trials: seg.trials, rounds: seg.rounds, references, freeze: { ns: freezeNs, cost: (freezeNs * 1.125) / 1e9, knowledgeSha256: frozen.sha256, fileSha256: fr.fileSha256, bytes: fr.bytes, generation, defaultStrategy: dev.defaultStrategy, cells: frozen.cells.length, retained: frozen.cells.filter((c) => c.status === "retained").length }, liveWorkersAfter: liveWorkersAR5(), spawnedWorkers: spawnedWorkersAR5() }));
    return;
  }
  // P2: loads ONLY the durable file.
  const tl = hr();
  const loaded = loadDurableAIR1(v.durable, { preregistrationHash, fingerprintSha256: fp.sha256, requireFrozen: true });
  const k = loaded.knowledge;
  const graph = k ? RuntimeExperienceGraphAIR1.fromSnapshot(k.cells) : null;
  const loadNs = Number(hr() - tl);
  const ctx: CycleContextAIR1 = { process: 2, pid: process.pid, preregistrationHash, running, graph, stored: k?.context ?? null, defaultStrategy: (k?.defaultStrategy as AllocationIdAR5 | null) ?? null, knowledgeSha256: k?.sha256 ?? null, records: [...loaded.records] as RunRecordAIR1[] };
  generation = loaded.file?.generation ?? 0;
  log(`P2 load: ${loaded.accepted ? "accepted" : "REJECTED"} (${loaded.rejections.map((r) => r.reason).join("; ") || "no rejection"}), knowledge ${k?.sha256.slice(0, 12) ?? "none"}, default ${ctx.defaultStrategy}, ${loaded.records.length} records, ${(loadNs / 1e6).toFixed(1)} ms`);
  const knowledge = k ? sealKnowledgeAIR1(k) : sealKnowledgeAIR1(knowledgeAIR1([], null, null, true, running));
  const persist = (round: number) => {
    generation += 1;
    const r = persistDurableAIR1(v.durable, buildDurableAIR1({ preregistrationHash, generation, writer: { phase: "p2", pid: process.pid, round }, knowledge, records: ctx.records, fingerprint: fp }), DURABLE_DIR_AIR1);
    return { ...r, records: ctx.records.length };
  };
  const seg = await runSegmentAIR1({ proc: 2, suite: v.suite, segment: "held-out", ctx, persist, log, references });
  // Every P2 adaptive decision must re-derive from the loaded knowledge alone.
  const fresh = k ? RuntimeExperienceGraphAIR1.fromSnapshot(k.cells) : null;
  const mismatches: string[] = [];
  for (const t of seg.trials) {
    if (t.arm !== "adaptive") continue;
    const job = v.suite.heldSpecs.find((s) => s.id === t.job)!;
    const d = RuntimeTransferEvaluatorAIR1.decide(computeAdapterAIR1.conditionsOf(job.params), fresh, k?.context ?? null, running);
    const expectedChoice = d.action === "REUSE" ? d.strategy : (k?.defaultStrategy ?? "inline");
    if (d.action !== t.trace!.strategist.transfer.action || expectedChoice !== t.allocation) mismatches.push(t.instance);
  }
  const probeDir = mkdtempSync(join(v.dir, "probes-"));
  const probes = k ? await runProbesAIR1({ cells: k.cells, stored: k.context, running, durablePath: v.durable, tmpDir: probeDir, preregistrationHash, fingerprintSha256: fp.sha256 }) : null;
  rmSync(probeDir, { recursive: true, force: true });
  writeFileSync(out, JSON.stringify({ start, startedAt, endedAt: new Date().toISOString(), inventory, fingerprint: fp, running, load: { ns: loadNs, cost: (loadNs * 1.125) / 1e9, accepted: loaded.accepted, rejections: loaded.rejections, fileSha256: loaded.fileSha256, knowledgeSha256: k?.sha256 ?? null, records: loaded.records.length, defaultStrategy: ctx.defaultStrategy }, trials: seg.trials, rounds: seg.rounds, references, decisionMismatches: mismatches, probes: probes?.probes ?? [], probeTrial: probes?.failedTrial ?? null, lastGeneration: generation, liveWorkersAfter: liveWorkersAR5(), spawnedWorkers: spawnedWorkersAR5() }));
}

// ---------------------------------------------------------------------------
// Launcher

type Launch = { phase: string; command: readonly string[]; envKeys: readonly string[]; exitCode: number | null; signal: string | null; spawnedAt: string; exitedAt: string; launcherPid: number; childPid: number | null; childAliveAfterExit: boolean | null; tmpRemoved: boolean };
function spawnChild(v: Variant, phase: "p1" | "p2", env: Record<string, string>): { launch: Launch; raw: Record<string, unknown> } {
  mkdirSync(v.dir, { recursive: true });
  const rawPath = join(v.dir, `${phase}-raw.json`);
  if (existsSync(rawPath)) rmSync(rawPath);
  const tmpdir = mkdtempSync(join(v.dir, `tmp-${phase}-`));
  const childEnv: Record<string, string> = { PATH: process.env.PATH ?? "/usr/bin:/bin", HOME: process.env.HOME ?? "/tmp", TMPDIR: tmpdir, TSX_TSCONFIG_PATH: "./tsconfig.json", ...env };
  const command = [process.execPath, ...process.execArgv, "scripts/improvement-runtime-v1.ts", `--child=${phase}`, `--variant=${v.name}`];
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

type P1Raw = { trials: TrialAIR1[]; rounds: RoundAIR1[]; freeze: { cost: number; knowledgeSha256: string; fileSha256: string }; references: Record<string, string> };
type P2Raw = { trials: TrialAIR1[]; rounds: RoundAIR1[]; load: { cost: number; accepted: boolean; knowledgeSha256: string | null; fileSha256: string | null }; decisionMismatches: string[]; probes: ProbeAIR1[]; probeTrial: TrialAIR1 | null; references: Record<string, string> };

function evaluate(p1: P1Raw, p2: P2Raw, launchedOnce: boolean): EvaluationAIR1 {
  return evaluateAIR1({
    p1Trials: p1.trials, p1Rounds: p1.rounds, p2Trials: p2.trials, p2Rounds: p2.rounds, freezeCost: p1.freeze.cost, loadCost: p2.load.cost, loadAccepted: p2.load.accepted,
    loadedKnowledgeSha256: p2.load.knowledgeSha256, frozenKnowledgeSha256: p1.freeze.knowledgeSha256, decisionsFromLoaded: p2.decisionMismatches.length === 0,
    probes: p2.probes, probeTrial: p2.probeTrial, launchedOnce, contractsValid: [...p1.trials, ...p2.trials].filter((t) => t.arm === "adaptive").every((t) => t.trace?.profiler.valid === true),
    bootstrapSeed: BOOTSTRAP_SEED_AIR1, resamples: BOOTSTRAP_RESAMPLES_AIR1,
  });
}

function summary(e: EvaluationAIR1) {
  const f = (x: number | null) => (x === null ? "n/a" : x.toFixed(6));
  const lines = [`gates ${JSON.stringify(e.gates)} (${e.g5Reason})`, `strongest ${e.heldOut.strongest}; ΔJ ${f(e.heldOut.deltaJ)} CI [${f(e.heldOut.ci[0])}, ${f(e.heldOut.ci[1])}]`];
  for (const [a, t] of Object.entries(e.heldOut.arms)) lines.push(`  held-out ${a}: J ${f(t.J)} total ${t.total.toFixed(4)} (exec ${t.execution.toFixed(4)} plan ${t.planning.toFixed(4)} ver ${t.verification.toFixed(4)} mem ${t.memory.toFixed(4)} learn ${t.learning.toFixed(4)}) N ${t.nVerified}/${t.nOutcomes}`);
  lines.push(`dev default ${e.development.defaultStrategy}, learning overhead ${e.development.learningOverhead.toFixed(4)}; decisions ${JSON.stringify(e.decisions)}; noise ${JSON.stringify(e.noise)}; replay ${e.replay.equalsFrozen}; probes ${e.probesPass}`);
  return lines.join("\n");
}

async function main() {
  const phase = arg("child");
  if (phase === "p1" || phase === "p2") { await child(phase); return; }
  if (flag("seal")) {
    const inventory = machineInventoryAR61();
    const body = { ...preregistrationCoreAIR1(root, BASE_COMMIT), machine_at_seal: inventory, sealed_at: new Date().toISOString() };
    const { text, hash } = seal(body as Record<string, unknown>, "preregistrationHash");
    writeFileSync(join(root, AIR1_PREREG_PATH), text);
    log(`sealed ${AIR1_PREREG_PATH}: preregistrationHash ${hash}, file sha256 ${sha256Text(text)}`);
    return;
  }
  if (flag("smoke")) {
    const v = variantOf("smoke");
    rmSync(v.dir, { recursive: true, force: true });
    mkdirSync(v.dir, { recursive: true });
    const hash = `smoke-${sha256Text(stableJson(preregistrationCoreAIR1(root, BASE_COMMIT))).slice(0, 16)}`;
    const a = spawnChild(v, "p1", { AIR1_PREREG_HASH: hash });
    const b = spawnChild(v, "p2", { AIR1_PREREG_HASH: hash });
    const e = evaluate(a.raw as unknown as P1Raw, b.raw as unknown as P2Raw, true);
    const n = arg("n") ?? "1";
    writeFileSync(`/workspace/air1-notes/smoke-${n}.json`, JSON.stringify({ at: new Date().toISOString(), evaluation: e, probes: (b.raw as unknown as P2Raw).probes, mismatches: (b.raw as unknown as P2Raw).decisionMismatches, launches: [a.launch, b.launch] }, null, 1));
    log(`SMOKE (not a result)\n${summary(e)}`);
    return;
  }
  if (flag("drive")) {
    const v = variantOf("run");
    const { hash, text } = loadPrereg();
    if (!committedAtHead(AIR1_PREREG_PATH)) throw new Error("the preregistration must be committed at HEAD before P1");
    const sealedCode = (JSON.parse(text) as { sealed_files: Record<string, string> }).sealed_files;
    if (stableJson(sealedCode) !== stableJson(codeHashesAIR1(root))) throw new Error("sealed code changed since the seal");
    if (existsSync(join(root, AIR1_P1_PATH))) throw new Error("P1 fixture already exists; refusing to re-run a sealed measurement");
    rmSync(v.dir, { recursive: true, force: true });
    mkdirSync(v.dir, { recursive: true });
    const driveId = `${process.pid}-${Date.now()}`;
    const sealCommit = git("rev-parse", "HEAD").trim();
    const a = spawnChild(v, "p1", { AIR1_PREREG_HASH: hash });
    const p1Fixture = { milestone: "AIR-1", artifact: "P1 raw run (process 1: development, learning, freeze) and the durable snapshot", preregistrationHash: hash, seal_commit: sealCommit, drive_id: driveId, launch: a.launch, ...a.raw, durable_snapshot: { path: AIR1_DURABLE_P1_PATH, sha256: sha256Text(readFileSync(v.durable, "utf8")) } };
    writeFileSync(join(root, AIR1_P1_PATH), `${JSON.stringify(p1Fixture)}\n`);
    copyFileSync(v.durable, join(root, AIR1_DURABLE_P1_PATH));
    git("add", AIR1_P1_PATH, AIR1_DURABLE_P1_PATH);
    git("commit", "-m", "AIR-1: P1 (development, learning, freeze) fixture + durable snapshot (prefix 3221)");
    const p1Commit = git("rev-parse", "HEAD").trim();
    log(`P1 committed ${p1Commit}`);
    const b = spawnChild(v, "p2", { AIR1_PREREG_HASH: hash });
    const e = evaluate(a.raw as unknown as P1Raw, b.raw as unknown as P2Raw, true);
    const fixture = { milestone: "AIR-1", artifact: "P2 raw run (process 2: fresh process, loads only the durable file; held-out evaluation; probes) and the evaluation", preregistrationHash: hash, seal_commit: sealCommit, p1_commit: p1Commit, drive_id: driveId, launch: b.launch, ...b.raw, evaluation: e, durable_final: { path: AIR1_DURABLE_FINAL_PATH, sha256: sha256Text(readFileSync(v.durable, "utf8")) } };
    writeFileSync(join(root, AIR1_FIXTURE_PATH), `${JSON.stringify(fixture)}\n`);
    copyFileSync(v.durable, join(root, AIR1_DURABLE_FINAL_PATH));
    git("add", AIR1_FIXTURE_PATH, AIR1_DURABLE_FINAL_PATH);
    git("commit", "-m", `AIR-1: P2 restart + held-out evaluation (G5 ${e.gates.G5})`);
    log(`P2 committed ${git("rev-parse", "HEAD").trim()}\n${summary(e)}`);
    return;
  }
  throw new Error("mode: --smoke | --seal | --drive");
}

main().catch((error) => { console.error(error); process.exit(1); });
