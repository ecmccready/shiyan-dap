/**
 * AR-6.1a Addendum 1 launcher: redo P0 -> P1 -> P2 on the current machine with fresh 3220 seeds. A copy of the sealed
 * scripts/agent-runtime-ar61a.ts that differs ONLY in: the seeds (suite-ar61a-r1.ts), the artifact paths and run-data
 * directory (addendum-ar61a-r1.ts), the preregistration hash handed to the children (the sealed addendum's hash, which binds
 * the original Amendment A hash) and the --seal-addendum mode. Every measured step calls the sealed demo-ar61a.ts /
 * depth-chooser-ar61a.ts code unchanged. Modes (each refuses to run out of order):
 *   --smoke          pre-addendum smoke of this launcher on the sealed AR-6.1a smoke suite (3219 smoke seeds; prints; no fixture)
 *   --seal-addendum  seal fixtures/capability/ar-6.1a-addendum-1.json
 *   --calibrate      after the addendum commit: spawn P0; write ar-6.1a-r1-calibration.json
 *   --p1             after the r1 calibration commit: spawn P1; write ar-6.1a-r1-p1.json + three ar-6.1a-r1-durable-*.json
 *   --p2             after the r1 P1 commit: spawn P2; probes; evaluate; write ar-6.1a.json
 */
import { spawnSync, execFileSync } from "node:child_process";
import { copyFileSync, existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { seal, sha256Text, stableJson } from "../src/lib/capability/engine/hash";
import { LOGICAL_CORES_AR5, liveWorkersAR5, priceAR5, spawnedWorkersAR5, timerCostNsAR5 } from "../src/lib/capability/engine/agent-runtime/dispatch-ar5";
import { runCalibrationAR5 } from "../src/lib/capability/engine/agent-runtime/demo-ar5";
import { InstanceOutcomeMemoryAR5A } from "../src/lib/capability/engine/agent-runtime/memory-ar5a";
import { startEvidenceAR6, writePrivateStateAR6, type StartEvidenceAR6 } from "../src/lib/capability/engine/agent-runtime/demo-ar6";
import { calibrationRecordAR6, persistDurableAR6 } from "../src/lib/capability/engine/agent-runtime/durable-ar6";
import { STRATEGIC_FIELDS_AR61, deriveAR61, machineInventoryAR61 } from "../src/lib/capability/engine/agent-runtime/demo-ar61";
import { DepthChooserAR61A, persistAdaptiveAR61A } from "../src/lib/capability/engine/agent-runtime/depth-chooser-ar61a";
import { AR61A_PREREG_PATH, DURABLE_ARMS_AR61A, evaluateAR61A, preregistrationCoreAR61A, runProbesAR61A, runProcessAR61A, type DurableArmAR61A, type EvaluationAR61A, type ProcessDataAR61A, type RoundAR61A, type TrialAR61A } from "../src/lib/capability/engine/agent-runtime/demo-ar61a";
import { BOOTSTRAP_RESAMPLES_AR61A, CALIBRATION_JOBS_AR61A, CALIBRATION_TRIALS_AR61A, CALIBRATION_WARMUPS_AR61A, SMOKE_CALIBRATION_JOBS_AR61A, SMOKE_CALIBRATION_TRIALS_AR61A, SMOKE_ORDER_SEED_AR61A, SMOKE_SUITE_AR61A, type SuiteAR61A } from "../src/lib/capability/engine/agent-runtime/suite-ar61a";
import { BOOTSTRAP_SEEDS_AR61A_R1, CALIBRATION_JOBS_AR61A_R1, ORDER_SEED_AR61A_R1, RUN_SUITE_AR61A_R1 } from "../src/lib/capability/engine/agent-runtime/suite-ar61a-r1";
import { AR61A_ORIGINAL_PREREG_HASH, AR61A_R1_ADDENDUM_PATH as AR61A_ADDENDUM_PATH, AR61A_R1_CALIBRATION_PATH as AR61A_CALIBRATION_PATH, AR61A_R1_DIR, AR61A_R1_DURABLE_SNAPSHOT_PATHS as AR61A_DURABLE_SNAPSHOT_PATHS, AR61A_R1_FIXTURE_PATH as AR61A_FIXTURE_PATH, AR61A_R1_P1_PATH as AR61A_P1_PATH, addendumCoreAR61A_R1 } from "../src/lib/capability/engine/agent-runtime/addendum-ar61a-r1";

export const DURABLE_DIR_AR61A_R1 = AR61A_R1_DIR;
const root = join(import.meta.dirname, "..");
const git = (...args: string[]) => execFileSync("git", args, { cwd: root, encoding: "utf8", maxBuffer: 1 << 28 });
const log = (line: string) => console.log(`[${new Date().toISOString()}] ${line}`);
const arg = (name: string) => process.argv.find((a) => a.startsWith(`--${name}=`))?.slice(name.length + 3) ?? null;
const flag = (name: string) => process.argv.includes(`--${name}`);
const committedAtHead = (rel: string) => { try { return git("show", `HEAD:${rel}`) === readFileSync(join(root, rel), "utf8") && git("status", "--porcelain", "--", rel).trim() === ""; } catch { return false; } };
const readJson = <T,>(path: string) => JSON.parse(readFileSync(path, "utf8")) as T;
const verifySealed = (text: string, field: string) => { const body = JSON.parse(text) as Record<string, unknown>; const h = body[field]; delete body[field]; return seal(body, field).hash === h; };
const ARMS = DURABLE_ARMS_AR61A;
type Arm = DurableArmAR61A;

type Variant = { name: "run" | "smoke"; dir: string; durablePaths: Record<Arm, string>; suite: SuiteAR61A; calibrationJobs: typeof CALIBRATION_JOBS_AR61A; calibrationTrials: number; orderSeed: number };
function variantOf(name: Variant["name"]): Variant {
  const dir = name === "run" ? DURABLE_DIR_AR61A_R1 : `${DURABLE_DIR_AR61A_R1}/smoke`;
  const durablePaths = { "memory-only": `${dir}/durable-self-memory-only.json`, current: `${dir}/durable-self-current.json`, adaptive: `${dir}/durable-self-adaptive.json` };
  if (name === "run") return { name, dir, durablePaths, suite: RUN_SUITE_AR61A_R1, calibrationJobs: CALIBRATION_JOBS_AR61A_R1, calibrationTrials: CALIBRATION_TRIALS_AR61A, orderSeed: ORDER_SEED_AR61A_R1 };
  return { name, dir, durablePaths, suite: SMOKE_SUITE_AR61A, calibrationJobs: SMOKE_CALIBRATION_JOBS_AR61A, calibrationTrials: SMOKE_CALIBRATION_TRIALS_AR61A, orderSeed: SMOKE_ORDER_SEED_AR61A };
}

function loadPrereg() {
  const originalText = readFileSync(join(root, AR61A_PREREG_PATH), "utf8");
  const original = JSON.parse(originalText) as Record<string, unknown>;
  if (!verifySealed(originalText, "preregistrationHash") || original.preregistrationHash !== AR61A_ORIGINAL_PREREG_HASH) throw new Error("the original AR-6.1a preregistration does not re-hash");
  const core = preregistrationCoreAR61A(root) as Record<string, unknown>;
  for (const [k, v] of Object.entries(core)) if (stableJson(v) !== stableJson(original[k])) throw new Error(`the AR-6.1a preregistration field ${k} differs from the code`);
  return original;
}
function loadAddendum() {
  loadPrereg();
  const text = readFileSync(join(root, AR61A_ADDENDUM_PATH), "utf8");
  const body = JSON.parse(text) as Record<string, unknown>;
  if (!verifySealed(text, "addendumHash")) throw new Error("the addendum does not re-hash");
  const core = addendumCoreAR61A_R1(root) as Record<string, unknown>;
  for (const [k, v] of Object.entries(core)) if (stableJson(v) !== stableJson(body[k])) throw new Error(`the addendum field ${k} differs from the code / machine`);
  return { text, hash: body.addendumHash as string };
}

// ---------------------------------------------------------------------------
// Child processes

async function child(phase: string) {
  const start: StartEvidenceAR6 = startEvidenceAR6(phase);
  const privateFile = writePrivateStateAR6(phase);
  const v = variantOf((arg("variant") ?? "run") as Variant["name"]);
  const preregistrationHash = process.env.AR61A_PREREG_HASH;
  if (!preregistrationHash) throw new Error("AR61A_PREREG_HASH missing");
  const inventory = machineInventoryAR61();
  if (inventory.logical_cores !== LOGICAL_CORES_AR5) throw new Error(`declared N = ${LOGICAL_CORES_AR5} logical cores; this machine has ${inventory.logical_cores}`);
  const out = join(v.dir, `${phase}-raw.json`);
  const anchors = deriveAR61(root).anchors;
  if (phase === "p0") {
    const startedAt = new Date().toISOString();
    const cal = await runCalibrationAR5(v.calibrationJobs, v.calibrationTrials, CALIBRATION_WARMUPS_AR61A, log);
    const calibrationBody = { trials: cal.trials, medians: cal.medians, constants: cal.constants, fit_ns: cal.fitNs, learning_cost: cal.learningCost, learning_wall_seconds: cal.learningWall, learning_core_seconds: cal.learningCoreSeconds, references: cal.references, all_verified: cal.allVerified };
    const calibrationSha = sha256Text(stableJson(calibrationBody));
    const record = calibrationRecordAR6("P0", calibrationSha, cal.medians, cal.constants, cal.allVerified);
    const durable_initial = {} as Record<Arm, unknown>;
    for (const arm of ARMS) {
      const t0 = process.hrtime.bigint();
      const persist = arm === "adaptive"
        ? persistAdaptiveAR61A(v.durablePaths[arm], v.dir, new DepthChooserAR61A(), { calibration: record, preregistrationHash, generation: 1, writer: { phase: `${phase}:${arm}`, pid: process.pid, round: -1 } })
        : persistDurableAR6(v.durablePaths[arm], { memory: new InstanceOutcomeMemoryAR5A(), roeById: new Map(), calibration: record, preregistrationHash, generation: 1, writer: { phase: `${phase}:${arm}`, pid: process.pid, round: -1 } }, v.dir);
      const ns = Number(process.hrtime.bigint() - t0);
      if (!persist.ok) throw new Error(persist.reason ?? "persist failed");
      durable_initial[arm] = { ...persist, ns, cost: (ns * priceAR5(1)) / 1e9, path: v.durablePaths[arm] };
    }
    const raw = { phase, start, privateFile, inventory, started_at: startedAt, ended_at: new Date().toISOString(), calibration: calibrationBody, calibration_body_sha256: calibrationSha, durable_initial, live_workers_after: liveWorkersAR5(), spawned_workers: spawnedWorkersAR5() };
    writeFileSync(out, stableJson(raw));
    log(`P0 calibration cost ${cal.learningCost.toFixed(4)} verified ${cal.allVerified}; three durable files written`);
    return;
  }
  const processIndex = phase === "p1" ? 1 : 2;
  const startedAt = new Date().toISOString();
  const timerCostNs = timerCostNsAR5();
  const run = await runProcessAR61A({ process: processIndex, phase, suite: v.suite, orderSeed: v.orderSeed, calibrationJobs: v.calibrationJobs, calibrationTrials: v.calibrationTrials, calibrationWarmups: CALIBRATION_WARMUPS_AR61A, durablePaths: v.durablePaths, durableDir: v.dir, preregistrationHash, anchors, log });
  const probes = processIndex === 2 ? await runProbesAR61A(run, { root, durablePaths: v.durablePaths, durableDir: v.dir, preregistrationHash, peerTmp: process.env.AR61A_PEER_TMP ?? null, start, anchors }) : null;
  if (probes) { for (const group of [probes.durable, probes.ar5a, probes.routing, probes.adaptive]) for (const [id, p] of Object.entries(group)) log(`probe ${id} ${(p as { refused: boolean }).refused}`); }
  const raw = {
    phase, start, privateFile, inventory, started_at: startedAt, ended_at: new Date().toISOString(), timer_cost_ns: timerCostNs, memory_budget_bytes: run.budget, anchors,
    load: run.load, fallback: run.fallback, freeze: run.freeze, trials: run.trials, rounds: run.rounds, references: run.references,
    memory_events: run.memoryEvents, chooser_events: run.chooserEvents, policy: run.chooser.policy, policy_sha256: run.chooser.policySha256, eval_observations: run.chooser.evalObservations,
    last_persist: run.lastPersist, namespace_gate_charges: run.meterEntries, probes, live_workers_after: liveWorkersAR5(), spawned_workers: spawnedWorkersAR5(),
  };
  writeFileSync(out, stableJson(raw));
  log(`${phase} done; raw written (${(Buffer.byteLength(readFileSync(out)) / 1e6).toFixed(2)} MB)`);
}

// ---------------------------------------------------------------------------
// Launcher

type Launch = { phase: string; command: readonly string[]; envKeys: readonly string[]; tmpdir: string; exitCode: number | null; signal: string | null; spawnedAt: string; exitedAt: string; launcherPid: number; childPid: number | null; childAliveAfterExit: boolean | null; tmpRemoved: boolean };

function spawnChild(v: Variant, phase: string, env: Record<string, string>): { launch: Launch; raw: Record<string, unknown> } {
  mkdirSync(v.dir, { recursive: true });
  const rawPath = join(v.dir, `${phase}-raw.json`);
  if (existsSync(rawPath)) rmSync(rawPath);
  const tmpdir = mkdtempSync(join(v.dir, `tmp-${phase}-`));
  const childEnv: Record<string, string> = { PATH: process.env.PATH ?? "/usr/bin:/bin", HOME: process.env.HOME ?? "/tmp", TMPDIR: tmpdir, TSX_TSCONFIG_PATH: "./tsconfig.json", ...env };
  const command = [process.execPath, ...process.execArgv, "scripts/agent-runtime-ar61a-r1.ts", `--child=${phase}`, `--variant=${v.name}`];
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
  return { launch: { phase, command: command.map((c) => c.replace(/\/home\/box\/\.npm\/_npx\/[0-9a-f]+/, "<npx-cache>")), envKeys: Object.keys(childEnv).sort(), tmpdir, exitCode: res.status, signal: res.signal, spawnedAt, exitedAt, launcherPid: process.pid, childPid, childAliveAfterExit: alive, tmpRemoved: !existsSync(tmpdir) }, raw };
}

type LoadRaw = { cost: number; fileSha256: string | null; fileAccepted: boolean; calibrationAccepted: boolean; policySha256?: string | null };
export type RawProcessAR61A = { trials: TrialAR61A[]; rounds: RoundAR61A[]; references: Record<string, string>; load: Record<Arm, LoadRaw>; fallback: Record<Arm, { cost: number; verified: boolean } | null>; freeze: { cost: number; policySha256: string; persist: { cost: number } } | null; last_persist: Record<Arm, { fileSha256: string; policySha256?: string | null } | null>; probes: { allRefused: boolean } | null; policy_sha256: string | null };
export type RawP0AR61A = { calibration: { learning_cost: number; all_verified: boolean }; durable_initial: Record<Arm, { cost: number; fileSha256: string }> };

export function processDataAR61A(raw: RawProcessAR61A, p0: RawP0AR61A | null): ProcessDataAR61A {
  const fixed = (arm: Arm) => (p0 ? p0.calibration.learning_cost + p0.durable_initial[arm].cost : 0) + raw.load[arm].cost + (raw.fallback[arm]?.cost ?? 0) + (arm === "adaptive" && raw.freeze ? raw.freeze.cost : 0);
  return { trials: raw.trials, rounds: raw.rounds, references: raw.references, fixed: { "memory-only": fixed("memory-only"), current: fixed("current"), adaptive: fixed("adaptive") } };
}

export function evaluateRawAR61A(smoke: boolean, suite: SuiteAR61A, p0: RawP0AR61A, p1: RawProcessAR61A, p2: RawProcessAR61A) {
  const s = smoke ? SMOKE_ORDER_SEED_AR61A : 0;
  return evaluateAR61A({
    p1: processDataAR61A(p1, p0), p2: processDataAR61A(p2, null), jobs: suite.specs.map((x) => x.id), devRounds: suite.devRounds, evalRounds: suite.evalRounds,
    calibrationsVerified: p0.calibration.all_verified && ARMS.every((a) => (p1.fallback[a]?.verified ?? true) && (p2.fallback[a]?.verified ?? true)),
    probesRefused: p2.probes?.allRefused === true,
    restart: {
      ...(Object.fromEntries(ARMS.map((a) => [a, { fileAccepted: p2.load[a].fileAccepted, calibrationAccepted: p2.load[a].calibrationAccepted, loadedSha256: p2.load[a].fileSha256, p1LastPersistSha256: p1.last_persist[a]?.fileSha256 ?? null }])) as Record<Arm, { fileAccepted: boolean; calibrationAccepted: boolean; loadedSha256: string | null; p1LastPersistSha256: string | null }>),
      adaptivePolicy: { frozenSha256: p1.freeze?.policySha256 ?? null, loadedSha256: p2.load.adaptive.policySha256 ?? null, p1LastPersistPolicySha256: p1.last_persist.adaptive?.policySha256 ?? null },
    },
    seeds: smoke ? { overallVsMemoryOnly: s + 4, overallVsCurrent: s + 8, e2VsMemoryOnly: s + 14, e2VsCurrent: s + 18 } : BOOTSTRAP_SEEDS_AR61A_R1,
    resamples: BOOTSTRAP_RESAMPLES_AR61A,
  });
}

function summarize(ev: EvaluationAR61A) {
  const f4 = (x: number) => x.toFixed(4);
  log(`overall ${JSON.stringify(Object.fromEntries(Object.entries(ev.overall).map(([k, x]) => [k, Number(f4(x))])))}; E2 window ${JSON.stringify(Object.fromEntries(Object.entries(ev.e2Window).map(([k, x]) => [k, Number(f4(x))])))}`);
  log(`segments ${JSON.stringify(ev.segments)}`);
  for (const [x, a] of Object.entries(ev.against)) log(`vs ${x}: overall gap ${f4(a.overall.gap)} CI [${f4(a.overall.ci[0])}, ${f4(a.overall.ci[1])}]; E2 gap ${f4(a.e2.gap)} CI [${f4(a.e2.ci[0])}, ${f4(a.e2.ci[1])}]`);
  log(`accuracy ${JSON.stringify(Object.fromEntries(Object.entries(ev.accuracy).map(([k, x]) => [k, x.all.accuracy])))}; shallow/deep ${JSON.stringify(ev.shallowDeep)}`);
  log(`calibration brier ${f4(ev.calibration.brier)} ece ${f4(ev.calibration.ece)} hcw ${ev.calibration.highConfidenceWrong} met ${ev.calibration.met}; frozen ${JSON.stringify(ev.frozen)}`);
  log(`routing ${JSON.stringify(ev.routing)}; modes ${JSON.stringify(ev.adaptiveModes)}; dev learning ${JSON.stringify(ev.devLearning)}`);
  log(`restart derived ${ev.restart.restartDerived} survival ${ev.restart.restartSurvival}; noise ${JSON.stringify(ev.noise)}; probes ${ev.probesRefused}; complete ${ev.complete}; verified ${ev.allVerified}`);
  log(`verdict ${ev.verdict}: ${ev.reason}`);
}

async function chain(v: Variant, preregistrationHash: string) {
  rmSync(v.dir, { recursive: true, force: true });
  const env = { AR61A_PREREG_HASH: preregistrationHash };
  const p0 = spawnChild(v, "p0", env);
  const p1 = spawnChild(v, "p1", env);
  const p2 = spawnChild(v, "p2", { ...env, AR61A_PEER_TMP: p1.launch.tmpdir });
  const ev = evaluateRawAR61A(true, v.suite, p0.raw as unknown as RawP0AR61A, p1.raw as unknown as RawProcessAR61A, p2.raw as unknown as RawProcessAR61A);
  summarize(ev);
  log(`launches ${JSON.stringify([p0.launch, p1.launch, p2.launch].map((l) => ({ phase: l.phase, exit: l.exitCode, pid: l.childPid, alive: l.childAliveAfterExit, tmpRemoved: l.tmpRemoved, seconds: (Date.parse(l.exitedAt) - Date.parse(l.spawnedAt)) / 1000 })))}`);
}

async function main() {
  const childPhase = arg("child");
  if (childPhase) { await child(childPhase); return; }
  if (flag("smoke")) { loadPrereg(); log("SMOKE of the Addendum 1 launcher (sealed smoke suite, 3219 smoke seeds only; not a result)"); await chain(variantOf("smoke"), "smoke-not-sealed"); return; }
  if (flag("seal-addendum")) {
    const file = join(root, AR61A_ADDENDUM_PATH);
    if (existsSync(file)) { const a = loadAddendum(); log(`addendum already sealed ${a.hash}`); return; }
    loadPrereg();
    const sealed = seal(addendumCoreAR61A_R1(root), "addendumHash");
    writeFileSync(file, sealed.text);
    log(`AR-6.1a addendum 1 sealed ${sealed.hash}`);
    return;
  }
  const prereg = loadAddendum();
  if (!committedAtHead(AR61A_ADDENDUM_PATH)) throw new Error("the addendum must be committed (addendum commit) before any run");
  const v = variantOf("run");
  if (flag("calibrate")) {
    const file = join(root, AR61A_CALIBRATION_PATH);
    if (existsSync(file)) throw new Error("the AR-6.1a calibration artifact already exists; P0 runs once");
    for (const arm of ARMS) if (existsSync(v.durablePaths[arm])) throw new Error(`a durable file already exists at ${v.durablePaths[arm]}; refusing to overwrite`);
    const { launch, raw } = spawnChild(v, "p0", { AR61A_PREREG_HASH: prereg.hash });
    const sealed = seal({ milestone: "AR-6.1a", artifact: "Addendum 1 redo P0: calibration (AR-5 protocol, fresh 3220 seeds) and the three initial durable files (memory-only, current, adaptive)", redo: "Addendum 1", original_preregistration_hash: AR61A_ORIGINAL_PREREG_HASH, preregistrationHash: prereg.hash, preregistration_file_sha256: sha256Text(prereg.text), launch, ...raw }, "calibration_sha256");
    writeFileSync(file, sealed.text);
    log(`P0 calibration sealed ${sealed.hash}`);
    return;
  }
  if (!committedAtHead(AR61A_CALIBRATION_PATH)) throw new Error("the AR-6.1a calibration artifact must be committed (calibration commit) before P1");
  const calText = readFileSync(join(root, AR61A_CALIBRATION_PATH), "utf8");
  if (!verifySealed(calText, "calibration_sha256")) throw new Error("the calibration artifact does not verify");
  const cal = JSON.parse(calText) as RawP0AR61A & { calibration_sha256: string; preregistrationHash: string; launch: Launch };
  if (cal.preregistrationHash !== prereg.hash) throw new Error("calibration artifact belongs to another preregistration");
  if (flag("p1")) {
    if (existsSync(join(root, AR61A_P1_PATH))) throw new Error("the AR-6.1a P1 fixture already exists; P1 runs once");
    for (const arm of ARMS) if (sha256Text(readFileSync(v.durablePaths[arm], "utf8")) !== cal.durable_initial[arm].fileSha256) throw new Error(`the ${arm} durable file is not the one P0 wrote`);
    const { launch, raw } = spawnChild(v, "p1", { AR61A_PREREG_HASH: prereg.hash });
    const durable_after_p1 = {} as Record<Arm, { path: string; sha256: string; bytes: number; snapshot: string }>;
    for (const arm of ARMS) {
      const text = readFileSync(v.durablePaths[arm], "utf8");
      const sha = sha256Text(text);
      if (sha !== (raw.last_persist as Record<Arm, { fileSha256: string }>)[arm].fileSha256) throw new Error(`the ${arm} durable file differs from P1's last persist`);
      copyFileSync(v.durablePaths[arm], join(root, AR61A_DURABLE_SNAPSHOT_PATHS[arm]));
      durable_after_p1[arm] = { path: v.durablePaths[arm], sha256: sha, bytes: Buffer.byteLength(text), snapshot: AR61A_DURABLE_SNAPSHOT_PATHS[arm] };
    }
    const sealed = seal({ milestone: "AR-6.1a", artifact: "Addendum 1 redo P1 raw run (process 1: development + freeze + E1) and the three durable snapshot hashes", redo: "Addendum 1", original_preregistration_hash: AR61A_ORIGINAL_PREREG_HASH, preregistrationHash: prereg.hash, calibration_sha256: cal.calibration_sha256, launch, durable_after_p1, ...raw }, "fixture_sha256");
    writeFileSync(join(root, AR61A_P1_PATH), sealed.text);
    log(`P1 fixture sealed ${sealed.hash}; durable snapshots ${JSON.stringify(Object.fromEntries(ARMS.map((a) => [a, durable_after_p1[a].sha256])))}`);
    return;
  }
  if (![AR61A_P1_PATH, ...Object.values(AR61A_DURABLE_SNAPSHOT_PATHS)].every(committedAtHead)) throw new Error("the P1 fixture and the durable snapshots must be committed (P1 commit) before P2");
  const p1Text = readFileSync(join(root, AR61A_P1_PATH), "utf8");
  if (!verifySealed(p1Text, "fixture_sha256")) throw new Error("the P1 fixture does not verify");
  const p1 = JSON.parse(p1Text) as RawProcessAR61A & { fixture_sha256: string; launch: Launch; durable_after_p1: Record<Arm, { sha256: string }> };
  if (flag("p2")) {
    if (existsSync(join(root, AR61A_FIXTURE_PATH))) throw new Error("the AR-6.1a fixture already exists; the redo P2 runs once");
    for (const arm of ARMS) if (sha256Text(readFileSync(v.durablePaths[arm], "utf8")) !== p1.durable_after_p1[arm].sha256 || sha256Text(readFileSync(join(root, AR61A_DURABLE_SNAPSHOT_PATHS[arm]), "utf8")) !== p1.durable_after_p1[arm].sha256) throw new Error(`the ${arm} durable file is not P1's committed snapshot`);
    if (p1.launch.childAliveAfterExit !== false || !p1.launch.tmpRemoved) throw new Error("P1 did not exit cleanly");
    const { launch, raw } = spawnChild(v, "p2", { AR61A_PREREG_HASH: prereg.hash, AR61A_PEER_TMP: p1.launch.tmpdir });
    const p2 = raw as unknown as RawProcessAR61A;
    const ev = evaluateRawAR61A(false, v.suite, cal, p1, p2);
    summarize(ev);
    const sealed = seal({
      milestone: "AR-6.1a", amendment_of: "AR-6.1", name: "AR-6.1 Amendment A — Controlled depth-selection experiment", redo: "Addendum 1 (redo on the current machine, fresh 3220 seeds)", original_preregistration_hash: AR61A_ORIGINAL_PREREG_HASH, addendum_path: AR61A_ADDENDUM_PATH, preregistrationHash: prereg.hash, preregistration_file_sha256: sha256Text(prereg.text),
      calibration_sha256: cal.calibration_sha256, calibration_file_sha256: sha256Text(calText), p1_fixture_sha256: p1.fixture_sha256, p1_file_sha256: sha256Text(p1Text), durable_snapshot_sha256: Object.fromEntries(ARMS.map((a) => [a, p1.durable_after_p1[a].sha256])),
      launches: { p0: cal.launch, p1: p1.launch, p2: launch }, p2: raw, evaluation: ev, verdict: ev.verdict,
      gpu: "none usable on the execution machine (declared before any run; no GPU number produced)", ...STRATEGIC_FIELDS_AR61,
    }, "fixture_sha256");
    writeFileSync(join(root, AR61A_FIXTURE_PATH), sealed.text);
    log(`AR-6.1a fixture sealed ${sealed.hash}; verdict ${ev.verdict}`);
    return;
  }
  throw new Error("unknown mode");
}

main().then(() => process.exit(0), (error) => { console.error(error); process.exit(1); });
