/**
 * AR-6 Recursive Autonomous Platform. Launcher modes (each refuses to run out of order):
 *   --derive      print the round-count derivation from the committed AR-5a fixture (no run)
 *   --inventory   print the fresh machine inventory and fingerprint
 *   --smoke       pre-seal smoke test: P0 -> P1 -> P2 as fresh processes on the SMOKE suites only (prints; no fixture)
 *   --seal-only   seal the preregistration (fresh machine inventory recorded at seal time)
 *   --calibrate   after the seal commit: spawn process P0 (integrated calibration + initial durable file)
 *   --p1          after the calibration commit: spawn process P1; write ar-6-p1.json and the durable snapshot
 *   --p2          after the P1 commit: spawn process P2 (loads only the durable file); evaluate; write ar-6.json
 *   --remeasure   P0 -> P1 -> P2 again in a scratch directory with --rounds=N per process (a RE-MEASUREMENT; writes no
 *                 fixture; prints)
 * Each process is a fresh OS process (spawnSync of node with the tsx loader, cleared environment, fresh TMPDIR); the
 * launcher waits for it to exit, checks its pid is gone and deletes its TMPDIR.
 * Run: npm run agent-runtime:ar6 -- --calibrate
 */
import { spawnSync, execFileSync } from "node:child_process";
import { copyFileSync, existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { seal, sha256Text, stableJson } from "../src/lib/capability/engine/hash";
import { LOGICAL_CORES_AR5, liveWorkersAR5, priceAR5, spawnedWorkersAR5, timerCostNsAR5 } from "../src/lib/capability/engine/agent-runtime/dispatch-ar5";
import { runCalibrationAR5 } from "../src/lib/capability/engine/agent-runtime/demo-ar5";
import { InstanceOutcomeMemoryAR5A } from "../src/lib/capability/engine/agent-runtime/memory-ar5a";
import { TEST_SPECS_AR5, SMOKE_TEST_SPECS_AR5 } from "../src/lib/capability/engine/agent-runtime/suite-ar5";
import { AR5A_FIXTURE_PATH_FOR_AR6, AR6_CALIBRATION_PATH, AR6_DURABLE_SNAPSHOT_PATH, AR6_FIXTURE_PATH, AR6_P1_PATH, AR6_PREREG_PATH, STRATEGIC_FIELDS_AR6, deriveRoundsAR6, evaluateAR6, machineInventoryAR6, preregistrationCoreAR6, runProbesAR6, runProcessAR6, sealAR6, startEvidenceAR6, writePrivateStateAR6, type ProcessDataAR6, type TrialAR6, type RoundAR6, type StartEvidenceAR6 } from "../src/lib/capability/engine/agent-runtime/demo-ar6";
import { DURABLE_DIR_AR6, DURABLE_FILE_AR6, calibrationRecordAR6, persistDurableAR6 } from "../src/lib/capability/engine/agent-runtime/durable-ar6";
import { BOOTSTRAP_RESAMPLES_AR6, BOOTSTRAP_SEED_P2_AR6, BOOTSTRAP_SEED_TOTAL_AR6, CALIBRATION_JOBS_AR6, CALIBRATION_TRIALS_AR6, CALIBRATION_WARMUPS_AR6, ORDER_SEED_AR6, ROUNDS_PER_PROCESS_AR6, SMOKE_CALIBRATION_JOBS_AR6, SMOKE_CALIBRATION_TRIALS_AR6, SMOKE_ORDER_SEED_AR6, SMOKE_ROUNDS_PER_PROCESS_AR6, WARMUP_ROUNDS_AR6, smokeJobsForGlobalRoundAR6, testJobsForGlobalRoundAR6 } from "../src/lib/capability/engine/agent-runtime/suite-ar6";

const root = join(import.meta.dirname, "..");
const git = (...args: string[]) => execFileSync("git", args, { cwd: root, encoding: "utf8", maxBuffer: 1 << 28 });
const log = (line: string) => console.log(`[${new Date().toISOString()}] ${line}`);
const arg = (name: string) => process.argv.find((a) => a.startsWith(`--${name}=`))?.slice(name.length + 3) ?? null;
const flag = (name: string) => process.argv.includes(`--${name}`);
const committedAtHead = (rel: string) => { try { return git("show", `HEAD:${rel}`) === readFileSync(join(root, rel), "utf8") && git("status", "--porcelain", "--", rel).trim() === ""; } catch { return false; } };
const readJson = <T,>(path: string) => JSON.parse(readFileSync(path, "utf8")) as T;
const verifySealed = (text: string, field: string) => { const body = JSON.parse(text) as Record<string, unknown>; const h = body[field]; delete body[field]; return seal(body, field).hash === h; };

type Variant = { name: "run" | "smoke" | "remeasure"; dir: string; durablePath: string; rounds: number; calibrationJobs: typeof CALIBRATION_JOBS_AR6; calibrationTrials: number; jobsFor: (g: number) => ReturnType<typeof testJobsForGlobalRoundAR6>; orderSeed: number; jobs: readonly string[] };
function variantOf(name: Variant["name"], rounds: number | null): Variant {
  if (name === "run") return { name, dir: DURABLE_DIR_AR6, durablePath: DURABLE_FILE_AR6, rounds: ROUNDS_PER_PROCESS_AR6, calibrationJobs: CALIBRATION_JOBS_AR6, calibrationTrials: CALIBRATION_TRIALS_AR6, jobsFor: (g) => testJobsForGlobalRoundAR6(g), orderSeed: ORDER_SEED_AR6, jobs: TEST_SPECS_AR5.map((s) => s.id) };
  if (name === "smoke") { const dir = `${DURABLE_DIR_AR6}/smoke`; return { name, dir, durablePath: `${dir}/durable-self-ar6.json`, rounds: SMOKE_ROUNDS_PER_PROCESS_AR6, calibrationJobs: SMOKE_CALIBRATION_JOBS_AR6, calibrationTrials: SMOKE_CALIBRATION_TRIALS_AR6, jobsFor: (g) => smokeJobsForGlobalRoundAR6(g), orderSeed: SMOKE_ORDER_SEED_AR6, jobs: SMOKE_TEST_SPECS_AR5.map((s) => s.id) }; }
  const dir = `${DURABLE_DIR_AR6}/remeasure`;
  return { name, dir, durablePath: `${dir}/durable-self-ar6.json`, rounds: rounds ?? ROUNDS_PER_PROCESS_AR6, calibrationJobs: CALIBRATION_JOBS_AR6, calibrationTrials: CALIBRATION_TRIALS_AR6, jobsFor: (g) => testJobsForGlobalRoundAR6(g), orderSeed: ORDER_SEED_AR6, jobs: TEST_SPECS_AR5.map((s) => s.id) };
}

function loadPrereg() {
  const text = readFileSync(join(root, AR6_PREREG_PATH), "utf8");
  const body = JSON.parse(text) as Record<string, unknown>;
  const hash = body.preregistrationHash as string;
  if (!verifySealed(text, "preregistrationHash")) throw new Error("the AR-6 preregistration does not re-hash");
  const core = preregistrationCoreAR6(root) as Record<string, unknown>;
  for (const [k, v] of Object.entries(core)) if (stableJson(v) !== stableJson(body[k])) throw new Error(`the AR-6 preregistration field ${k} differs from the code`);
  return { text, hash };
}

// ---------------------------------------------------------------------------
// Child processes

async function child(phase: string) {
  const start: StartEvidenceAR6 = startEvidenceAR6(phase);
  const privateFile = writePrivateStateAR6(phase);
  const v = variantOf((arg("variant") ?? "run") as Variant["name"], arg("rounds") ? Number(arg("rounds")) : null);
  const preregistrationHash = process.env.AR6_PREREG_HASH;
  if (!preregistrationHash) throw new Error("AR6_PREREG_HASH missing");
  const inventory = machineInventoryAR6();
  if (inventory.logical_cores !== LOGICAL_CORES_AR5) throw new Error(`declared N = ${LOGICAL_CORES_AR5} logical cores; this machine has ${inventory.logical_cores}`);
  const out = join(v.dir, `${phase}-raw.json`);
  if (phase === "p0") {
    const startedAt = new Date().toISOString();
    const cal = await runCalibrationAR5(v.calibrationJobs, v.calibrationTrials, CALIBRATION_WARMUPS_AR6, log);
    const calibrationBody = { trials: cal.trials, medians: cal.medians, constants: cal.constants, fit_ns: cal.fitNs, learning_cost: cal.learningCost, learning_wall_seconds: cal.learningWall, learning_core_seconds: cal.learningCoreSeconds, references: cal.references, all_verified: cal.allVerified };
    const calibrationSha = sha256Text(stableJson(calibrationBody));
    const record = calibrationRecordAR6("P0", calibrationSha, cal.medians, cal.constants, cal.allVerified);
    const t0 = process.hrtime.bigint();
    const persist = persistDurableAR6(v.durablePath, { memory: new InstanceOutcomeMemoryAR5A(), roeById: new Map(), calibration: record, preregistrationHash, generation: 1, writer: { phase, pid: process.pid, round: -1 } }, v.dir);
    const ns = Number(process.hrtime.bigint() - t0);
    if (!persist.ok) throw new Error(persist.reason ?? "persist failed");
    const raw = { phase, start, privateFile, inventory, started_at: startedAt, ended_at: new Date().toISOString(), calibration: calibrationBody, calibration_body_sha256: calibrationSha, durable_initial: { ...persist, ns, cost: (ns * priceAR5(1)) / 1e9, path: v.durablePath }, live_workers_after: liveWorkersAR5(), spawned_workers: spawnedWorkersAR5() };
    writeFileSync(out, stableJson(raw));
    log(`P0 calibration cost ${cal.learningCost.toFixed(4)} verified ${cal.allVerified}; durable file written (${persist.bytes} bytes)`);
    return;
  }
  const processIndex = phase === "p1" ? 1 : 2;
  const startedAt = new Date().toISOString();
  const timerCostNs = timerCostNsAR5();
  const run = await runProcessAR6({ process: processIndex, phase, rounds: v.rounds, warmups: WARMUP_ROUNDS_AR6, jobsForGlobalRound: v.jobsFor, orderSeed: v.orderSeed, calibrationJobs: v.calibrationJobs, calibrationTrials: v.calibrationTrials, calibrationWarmups: CALIBRATION_WARMUPS_AR6, durablePath: v.durablePath, durableDir: v.dir, preregistrationHash, log });
  const probes = processIndex === 2 ? await runProbesAR6(run, { root, durablePath: v.durablePath, durableDir: v.dir, preregistrationHash, peerTmp: process.env.AR6_PEER_TMP ?? null, start }) : null;
  if (probes) { for (const [id, p] of Object.entries(probes.durable)) log(`probe ${id} ${p.refused} ${p.detail}`); for (const [id, p] of Object.entries(probes.ar5a)) log(`probe AR-5a ${id} ${p.refused}`); }
  const raw = {
    phase, start, privateFile, inventory, started_at: startedAt, ended_at: new Date().toISOString(), timer_cost_ns: timerCostNs, memory_budget_bytes: run.budget,
    load: run.load, fallback: run.fallback, adaptive_calibration: run.adaptiveCalibration, trials: run.trials, rounds: run.rounds, references: run.references,
    memory_events: run.memoryEvents, last_persist: run.lastPersist, namespace_gate_charges: run.meterEntries, probes, live_workers_after: liveWorkersAR5(), spawned_workers: spawnedWorkersAR5(),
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
  const command = [process.execPath, ...process.execArgv, "scripts/agent-runtime-ar6.ts", `--child=${phase}`, `--variant=${v.name}`, ...(v.name === "remeasure" ? [`--rounds=${v.rounds}`] : [])];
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

type RawProcess = { trials: TrialAR6[]; rounds: RoundAR6[]; references: Record<string, string>; load: { cost: number; ns: number; fileSha256: string | null; fileAccepted: boolean; calibrationAccepted: boolean }; fallback: { cost: number; wall: number; coreSeconds: number; verified: boolean } | null; adaptive_calibration: { learningCost: number; learningWall: number; learningCoreSeconds: number; allVerified: boolean }; last_persist: { fileSha256: string } | null; probes: { allRefused: boolean } | null };
type RawP0 = { calibration: { learning_cost: number; learning_wall_seconds: number; learning_core_seconds: number; all_verified: boolean }; durable_initial: { cost: number; ns: number; fileSha256: string } };

function processData(raw: RawProcess, p0: RawP0 | null): ProcessDataAR6 {
  const fb = raw.fallback;
  const integrated = (p0 ? p0.calibration.learning_cost + p0.durable_initial.cost : 0) + raw.load.cost + (fb?.cost ?? 0);
  const integratedWall = (p0 ? p0.calibration.learning_wall_seconds + p0.durable_initial.ns / 1e9 : 0) + raw.load.ns / 1e9 + (fb?.wall ?? 0);
  const integratedCore = (p0 ? p0.calibration.learning_core_seconds + p0.durable_initial.ns / 1e9 : 0) + raw.load.ns / 1e9 + (fb?.coreSeconds ?? 0);
  return { trials: raw.trials, rounds: raw.rounds, references: raw.references, fixed: { integrated, adaptiveNm: raw.adaptive_calibration.learningCost }, fixedWall: { integrated: integratedWall, adaptiveNm: raw.adaptive_calibration.learningWall }, fixedCoreSeconds: { integrated: integratedCore, adaptiveNm: raw.adaptive_calibration.learningCoreSeconds } };
}

function evaluate(v: Variant, p0: RawP0, p1: RawProcess, p2: RawProcess) {
  return evaluateAR6({
    p1: processData(p1, p0), p2: processData(p2, null), jobs: v.jobs, rounds: v.rounds,
    calibrationsVerified: p0.calibration.all_verified && p1.adaptive_calibration.allVerified && p2.adaptive_calibration.allVerified && (p1.fallback?.verified ?? true) && (p2.fallback?.verified ?? true),
    probesRefused: p2.probes?.allRefused === true,
    restart: { p2FileAccepted: p2.load.fileAccepted, p2CalibrationAccepted: p2.load.calibrationAccepted, loadedSha256: p2.load.fileSha256, p1LastPersistSha256: p1.last_persist?.fileSha256 ?? null },
    bootstrapSeedTotal: v.name === "smoke" ? SMOKE_ORDER_SEED_AR6 + 4 : BOOTSTRAP_SEED_TOTAL_AR6, bootstrapSeedP2: v.name === "smoke" ? SMOKE_ORDER_SEED_AR6 + 14 : BOOTSTRAP_SEED_P2_AR6, resamples: BOOTSTRAP_RESAMPLES_AR6,
  });
}

function summarize(ev: ReturnType<typeof evaluateAR6>) {
  log(`totals ${JSON.stringify(Object.fromEntries(Object.entries(ev.totals).map(([k, x]) => [k, Number(x.toFixed(4))])))}`);
  log(`P2 totals ${JSON.stringify(Object.fromEntries(Object.entries(ev.p2Totals).map(([k, x]) => [k, Number(x.toFixed(4))])))}`);
  log(`best ${ev.best} gap ${ev.gapTotal.toFixed(4)} CI [${ev.ciTotal[0].toFixed(4)}, ${ev.ciTotal[1].toFixed(4)}]; best P2 ${ev.best2} gap ${ev.gapP2.toFixed(4)} CI [${ev.ciP2[0].toFixed(4)}, ${ev.ciP2[1].toFixed(4)}]`);
  log(`restart ${JSON.stringify(ev.restart)} noise ${JSON.stringify(ev.noise)} roe ${JSON.stringify(ev.roe)}`);
  log(`verdict ${ev.verdict}: ${ev.reason}`);
}

async function chain(v: Variant, preregistrationHash: string) {
  rmSync(v.dir, { recursive: true, force: true });
  const env = { AR6_PREREG_HASH: preregistrationHash };
  const p0 = spawnChild(v, "p0", env);
  const p1 = spawnChild(v, "p1", env);
  const p2 = spawnChild(v, "p2", { ...env, AR6_PEER_TMP: p1.launch.tmpdir });
  const ev = evaluate(v, p0.raw as unknown as RawP0, p1.raw as unknown as RawProcess, p2.raw as unknown as RawProcess);
  summarize(ev);
  log(`launches ${JSON.stringify([p0.launch, p1.launch, p2.launch].map((l) => ({ phase: l.phase, exit: l.exitCode, pid: l.childPid, alive: l.childAliveAfterExit, tmpRemoved: l.tmpRemoved })))}`);
  return ev;
}

async function main() {
  const childPhase = arg("child");
  if (childPhase) { await child(childPhase); return; }
  if (flag("derive")) { const d = deriveRoundsAR6(readFileSync(join(root, AR5A_FIXTURE_PATH_FOR_AR6), "utf8")); console.log(JSON.stringify(d, null, 2)); return; }
  if (flag("inventory")) { console.log(JSON.stringify(machineInventoryAR6(), null, 2)); return; }
  if (flag("smoke")) { log("SMOKE (pre-seal; smoke suites and seeds only; not an AR-6 result)"); await chain(variantOf("smoke", null), "smoke-not-sealed"); return; }
  if (flag("seal-only")) {
    const file = join(root, AR6_PREREG_PATH);
    if (existsSync(file)) { const p = loadPrereg(); log(`AR-6 preregistration already sealed ${p.hash}`); return; }
    const sealed = sealAR6(root, machineInventoryAR6());
    writeFileSync(file, sealed.text);
    log(`AR-6 preregistration sealed ${sealed.hash}`);
    return;
  }
  const prereg = loadPrereg();
  if (!committedAtHead(AR6_PREREG_PATH)) throw new Error("the AR-6 preregistration must be committed (seal commit) before any run");
  if (flag("remeasure")) { log("RE-MEASUREMENT (not the sealed result)"); await chain(variantOf("remeasure", arg("rounds") ? Number(arg("rounds")) : null), prereg.hash); log("RE-MEASUREMENT only: nothing written to fixtures"); return; }
  const v = variantOf("run", null);
  if (flag("calibrate")) {
    const file = join(root, AR6_CALIBRATION_PATH);
    if (existsSync(file)) throw new Error("the AR-6 calibration artifact already exists; P0 runs once");
    if (existsSync(v.durablePath)) throw new Error(`a durable file already exists at ${v.durablePath}; refusing to overwrite`);
    const { launch, raw } = spawnChild(v, "p0", { AR6_PREREG_HASH: prereg.hash });
    const sealed = seal({ milestone: "AR-6", artifact: "P0: integrated calibration (AR-5 protocol, fresh seeds) and the initial durable file", preregistrationHash: prereg.hash, preregistration_file_sha256: sha256Text(prereg.text), launch, ...raw }, "calibration_sha256");
    writeFileSync(file, sealed.text);
    log(`P0 calibration sealed ${sealed.hash}`);
    return;
  }
  if (!committedAtHead(AR6_CALIBRATION_PATH)) throw new Error("the AR-6 calibration artifact must be committed (calibration commit) before P1");
  const calText = readFileSync(join(root, AR6_CALIBRATION_PATH), "utf8");
  if (!verifySealed(calText, "calibration_sha256")) throw new Error("the calibration artifact does not verify");
  const cal = JSON.parse(calText) as RawP0 & { calibration_sha256: string; preregistrationHash: string; launch: Launch };
  if (cal.preregistrationHash !== prereg.hash) throw new Error("calibration artifact belongs to another preregistration");
  if (flag("p1")) {
    if (existsSync(join(root, AR6_P1_PATH))) throw new Error("the AR-6 P1 fixture already exists; P1 runs once");
    if (sha256Text(readFileSync(v.durablePath, "utf8")) !== cal.durable_initial.fileSha256) throw new Error("the durable file is not the one P0 wrote");
    const { launch, raw } = spawnChild(v, "p1", { AR6_PREREG_HASH: prereg.hash });
    const durableText = readFileSync(v.durablePath, "utf8");
    const durableSha = sha256Text(durableText);
    if (durableSha !== (raw.last_persist as { fileSha256: string }).fileSha256) throw new Error("the durable file differs from P1's last persist");
    copyFileSync(v.durablePath, join(root, AR6_DURABLE_SNAPSHOT_PATH));
    const sealed = seal({ milestone: "AR-6", artifact: "P1 raw run (process 1) and the durable snapshot hash", preregistrationHash: prereg.hash, calibration_sha256: cal.calibration_sha256, launch, durable_after_p1: { path: v.durablePath, sha256: durableSha, bytes: Buffer.byteLength(durableText), snapshot: AR6_DURABLE_SNAPSHOT_PATH }, ...raw }, "fixture_sha256");
    writeFileSync(join(root, AR6_P1_PATH), sealed.text);
    log(`P1 fixture sealed ${sealed.hash}; durable snapshot ${durableSha}`);
    return;
  }
  if (!committedAtHead(AR6_P1_PATH) || !committedAtHead(AR6_DURABLE_SNAPSHOT_PATH)) throw new Error("the P1 fixture and the durable snapshot must be committed (P1 commit) before P2");
  const p1Text = readFileSync(join(root, AR6_P1_PATH), "utf8");
  if (!verifySealed(p1Text, "fixture_sha256")) throw new Error("the P1 fixture does not verify");
  const p1 = JSON.parse(p1Text) as RawProcess & { fixture_sha256: string; launch: Launch; durable_after_p1: { sha256: string } };
  if (flag("p2")) {
    if (existsSync(join(root, AR6_FIXTURE_PATH))) throw new Error("the AR-6 fixture already exists; P2 runs once");
    if (sha256Text(readFileSync(v.durablePath, "utf8")) !== p1.durable_after_p1.sha256 || sha256Text(readFileSync(join(root, AR6_DURABLE_SNAPSHOT_PATH), "utf8")) !== p1.durable_after_p1.sha256) throw new Error("the durable file is not P1's committed snapshot");
    if (p1.launch.childAliveAfterExit !== false || !p1.launch.tmpRemoved) throw new Error("P1 did not exit cleanly");
    const { launch, raw } = spawnChild(v, "p2", { AR6_PREREG_HASH: prereg.hash, AR6_PEER_TMP: p1.launch.tmpdir });
    const p2 = raw as unknown as RawProcess;
    const ev = evaluate(v, cal, p1, p2);
    summarize(ev);
    const sealed = seal({
      milestone: "AR-6", name: "AR-6 Recursive Autonomous Platform", preregistrationHash: prereg.hash, preregistration_file_sha256: sha256Text(prereg.text),
      calibration_sha256: cal.calibration_sha256, calibration_file_sha256: sha256Text(calText), p1_fixture_sha256: p1.fixture_sha256, p1_file_sha256: sha256Text(p1Text), durable_snapshot_sha256: p1.durable_after_p1.sha256,
      launches: { p0: cal.launch, p1: p1.launch, p2: launch }, p2: raw, evaluation: ev, verdict: ev.verdict,
      gpu: "none usable on the execution machine (declared before any run; no GPU number produced)", ...STRATEGIC_FIELDS_AR6,
    }, "fixture_sha256");
    writeFileSync(join(root, AR6_FIXTURE_PATH), sealed.text);
    log(`AR-6 fixture sealed ${sealed.hash}; verdict ${ev.verdict}`);
    return;
  }
  throw new Error("unknown mode");
}

main().then(() => process.exit(0), (error) => { console.error(error); process.exit(1); });
