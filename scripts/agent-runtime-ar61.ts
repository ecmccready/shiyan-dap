/**
 * AR-6.1 Autonomous Reasoning and Decision Evaluation. Launcher modes (each refuses to run out of order):
 *   --derive      print the round-count and adapter-anchor derivation from the sealed AR-6 fixtures (no run)
 *   --unseen      print the unseen-suite verification (no run)
 *   --inventory   print the fresh machine inventory and fingerprint
 *   --smoke       pre-seal smoke test: P0 -> P1 -> P2 as fresh processes on the SMOKE suites only (prints; no fixture)
 *   --seal-only   seal the preregistration (fresh machine inventory recorded at seal time)
 *   --calibrate   after the seal commit: spawn P0 (P0 calibration + the two initial durable files)
 *   --p1          after the calibration commit: spawn P1; write ar-6.1-p1.json and the two durable snapshots
 *   --p2          after the P1 commit: spawn P2 (loads only the durable files); probes; evaluate; write ar-6.1.json
 * Each process is a fresh OS process (spawnSync of node with the tsx loader, cleared environment, fresh TMPDIR); the
 * launcher waits for it to exit, checks its pid is gone and deletes its TMPDIR.
 * Run: npm run agent-runtime:ar6.1 -- --calibrate
 */
import { spawnSync, execFileSync } from "node:child_process";
import { copyFileSync, existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { seal, sha256Text, stableJson } from "../src/lib/capability/engine/hash";
import { LOGICAL_CORES_AR5, liveWorkersAR5, priceAR5, spawnedWorkersAR5, timerCostNsAR5 } from "../src/lib/capability/engine/agent-runtime/dispatch-ar5";
import { runCalibrationAR5 } from "../src/lib/capability/engine/agent-runtime/demo-ar5";
import { InstanceOutcomeMemoryAR5A } from "../src/lib/capability/engine/agent-runtime/memory-ar5a";
import { SMOKE_TEST_SPECS_AR5 } from "../src/lib/capability/engine/agent-runtime/suite-ar5";
import { startEvidenceAR6, writePrivateStateAR6, type StartEvidenceAR6 } from "../src/lib/capability/engine/agent-runtime/demo-ar6";
import { AR61_CALIBRATION_PATH, AR61_DURABLE_COMPLETE_SNAPSHOT_PATH, AR61_DURABLE_MEMORY_SNAPSHOT_PATH, AR61_FIXTURE_PATH, AR61_P1_PATH, AR61_PREREG_PATH, STRATEGIC_FIELDS_AR61, deriveAR61, evaluateAR61, machineInventoryAR61, preregistrationCoreAR61, runProbesAR61, runProcessAR61, sealAR61, unseenVerificationAR61, type ProcessDataAR61, type RoundAR61, type TrialAR61 } from "../src/lib/capability/engine/agent-runtime/demo-ar61";
import { calibrationRecordAR6, persistDurableAR6 } from "../src/lib/capability/engine/agent-runtime/durable-ar6";
import { BOOTSTRAP_RESAMPLES_AR61, BOOTSTRAP_SEED_P2_ADAPT_AR61, BOOTSTRAP_SEED_P2_MEMORY_AR61, BOOTSTRAP_SEED_TOTAL_ADAPT_AR61, BOOTSTRAP_SEED_TOTAL_MEMORY_AR61, CALIBRATION_JOBS_AR61, CALIBRATION_TRIALS_AR61, CALIBRATION_WARMUPS_AR61, ORDER_SEED_AR61, ROUNDS_PER_PROCESS_AR61, SMOKE_CALIBRATION_JOBS_AR61, SMOKE_CALIBRATION_TRIALS_AR61, SMOKE_ORDER_SEED_AR61, SMOKE_ROUNDS_PER_PROCESS_AR61, TEST_SPECS_AR61, WARMUP_ROUNDS_AR61, smokeJobsForGlobalRoundAR61, testJobsForGlobalRoundAR61 } from "../src/lib/capability/engine/agent-runtime/suite-ar61";

export const DURABLE_DIR_AR61 = "/workspace/ar61-run-data";
const root = join(import.meta.dirname, "..");
const git = (...args: string[]) => execFileSync("git", args, { cwd: root, encoding: "utf8", maxBuffer: 1 << 28 });
const log = (line: string) => console.log(`[${new Date().toISOString()}] ${line}`);
const arg = (name: string) => process.argv.find((a) => a.startsWith(`--${name}=`))?.slice(name.length + 3) ?? null;
const flag = (name: string) => process.argv.includes(`--${name}`);
const committedAtHead = (rel: string) => { try { return git("show", `HEAD:${rel}`) === readFileSync(join(root, rel), "utf8") && git("status", "--porcelain", "--", rel).trim() === ""; } catch { return false; } };
const readJson = <T,>(path: string) => JSON.parse(readFileSync(path, "utf8")) as T;
const verifySealed = (text: string, field: string) => { const body = JSON.parse(text) as Record<string, unknown>; const h = body[field]; delete body[field]; return seal(body, field).hash === h; };
const ARMS = ["complete", "memory-only"] as const;
type Arm = (typeof ARMS)[number];

type Variant = { name: "run" | "smoke"; dir: string; durablePaths: Record<Arm, string>; rounds: number; calibrationJobs: typeof CALIBRATION_JOBS_AR61; calibrationTrials: number; jobsFor: (g: number) => ReturnType<typeof testJobsForGlobalRoundAR61>; orderSeed: number; jobs: readonly string[] };
function variantOf(name: Variant["name"]): Variant {
  const dir = name === "run" ? DURABLE_DIR_AR61 : `${DURABLE_DIR_AR61}/smoke`;
  const durablePaths = { complete: `${dir}/durable-self-complete.json`, "memory-only": `${dir}/durable-self-memory-only.json` };
  if (name === "run") return { name, dir, durablePaths, rounds: ROUNDS_PER_PROCESS_AR61, calibrationJobs: CALIBRATION_JOBS_AR61, calibrationTrials: CALIBRATION_TRIALS_AR61, jobsFor: (g) => testJobsForGlobalRoundAR61(g), orderSeed: ORDER_SEED_AR61, jobs: TEST_SPECS_AR61.map((s) => s.id) };
  return { name, dir, durablePaths, rounds: SMOKE_ROUNDS_PER_PROCESS_AR61, calibrationJobs: SMOKE_CALIBRATION_JOBS_AR61, calibrationTrials: SMOKE_CALIBRATION_TRIALS_AR61, jobsFor: (g) => smokeJobsForGlobalRoundAR61(g), orderSeed: SMOKE_ORDER_SEED_AR61, jobs: SMOKE_TEST_SPECS_AR5.map((s) => s.id) };
}

function loadPrereg() {
  const text = readFileSync(join(root, AR61_PREREG_PATH), "utf8");
  const body = JSON.parse(text) as Record<string, unknown>;
  const hash = body.preregistrationHash as string;
  if (!verifySealed(text, "preregistrationHash")) throw new Error("the AR-6.1 preregistration does not re-hash");
  const core = preregistrationCoreAR61(root) as Record<string, unknown>;
  for (const [k, v] of Object.entries(core)) if (stableJson(v) !== stableJson(body[k])) throw new Error(`the AR-6.1 preregistration field ${k} differs from the code`);
  return { text, hash };
}

// ---------------------------------------------------------------------------
// Child processes

async function child(phase: string) {
  const start: StartEvidenceAR6 = startEvidenceAR6(phase);
  const privateFile = writePrivateStateAR6(phase);
  const v = variantOf((arg("variant") ?? "run") as Variant["name"]);
  const preregistrationHash = process.env.AR61_PREREG_HASH;
  if (!preregistrationHash) throw new Error("AR61_PREREG_HASH missing");
  const inventory = machineInventoryAR61();
  if (inventory.logical_cores !== LOGICAL_CORES_AR5) throw new Error(`declared N = ${LOGICAL_CORES_AR5} logical cores; this machine has ${inventory.logical_cores}`);
  const out = join(v.dir, `${phase}-raw.json`);
  const anchors = deriveAR61(root).anchors;
  if (phase === "p0") {
    const startedAt = new Date().toISOString();
    const cal = await runCalibrationAR5(v.calibrationJobs, v.calibrationTrials, CALIBRATION_WARMUPS_AR61, log);
    const calibrationBody = { trials: cal.trials, medians: cal.medians, constants: cal.constants, fit_ns: cal.fitNs, learning_cost: cal.learningCost, learning_wall_seconds: cal.learningWall, learning_core_seconds: cal.learningCoreSeconds, references: cal.references, all_verified: cal.allVerified };
    const calibrationSha = sha256Text(stableJson(calibrationBody));
    const record = calibrationRecordAR6("P0", calibrationSha, cal.medians, cal.constants, cal.allVerified);
    const durable_initial = {} as Record<Arm, unknown>;
    for (const arm of ARMS) {
      const t0 = process.hrtime.bigint();
      const persist = persistDurableAR6(v.durablePaths[arm], { memory: new InstanceOutcomeMemoryAR5A(), roeById: new Map(), calibration: record, preregistrationHash, generation: 1, writer: { phase: `${phase}:${arm}`, pid: process.pid, round: -1 } }, v.dir);
      const ns = Number(process.hrtime.bigint() - t0);
      if (!persist.ok) throw new Error(persist.reason ?? "persist failed");
      durable_initial[arm] = { ...persist, ns, cost: (ns * priceAR5(1)) / 1e9, path: v.durablePaths[arm] };
    }
    const raw = { phase, start, privateFile, inventory, started_at: startedAt, ended_at: new Date().toISOString(), calibration: calibrationBody, calibration_body_sha256: calibrationSha, durable_initial, live_workers_after: liveWorkersAR5(), spawned_workers: spawnedWorkersAR5() };
    writeFileSync(out, stableJson(raw));
    log(`P0 calibration cost ${cal.learningCost.toFixed(4)} verified ${cal.allVerified}; two durable files written`);
    return;
  }
  const processIndex = phase === "p1" ? 1 : 2;
  const startedAt = new Date().toISOString();
  const timerCostNs = timerCostNsAR5();
  const run = await runProcessAR61({ process: processIndex, phase, rounds: v.rounds, warmups: WARMUP_ROUNDS_AR61, jobsForGlobalRound: v.jobsFor, orderSeed: v.orderSeed, calibrationJobs: v.calibrationJobs, calibrationTrials: v.calibrationTrials, calibrationWarmups: CALIBRATION_WARMUPS_AR61, durablePaths: v.durablePaths, durableDir: v.dir, preregistrationHash, anchors, log });
  const probes = processIndex === 2 ? await runProbesAR61(run, { root, durablePath: v.durablePaths.complete, durableDir: v.dir, preregistrationHash, peerTmp: process.env.AR61_PEER_TMP ?? null, start, anchors }) : null;
  if (probes) { for (const group of [probes.durable, probes.ar5a, probes.routing]) for (const [id, p] of Object.entries(group)) log(`probe ${id} ${(p as { refused: boolean }).refused}`); }
  const raw = {
    phase, start, privateFile, inventory, started_at: startedAt, ended_at: new Date().toISOString(), timer_cost_ns: timerCostNs, memory_budget_bytes: run.budget, anchors,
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
  const command = [process.execPath, ...process.execArgv, "scripts/agent-runtime-ar61.ts", `--child=${phase}`, `--variant=${v.name}`];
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

type LoadRaw = { cost: number; ns: number; fileSha256: string | null; fileAccepted: boolean; calibrationAccepted: boolean };
type RawProcess = { trials: TrialAR61[]; rounds: RoundAR61[]; references: Record<string, string>; load: Record<Arm, LoadRaw>; fallback: Record<Arm, { cost: number; wall: number; coreSeconds: number; verified: boolean } | null>; adaptive_calibration: { learningCost: number; allVerified: boolean }; last_persist: Record<Arm, { fileSha256: string } | null>; probes: { allRefused: boolean } | null };
type RawP0 = { calibration: { learning_cost: number; all_verified: boolean }; durable_initial: Record<Arm, { cost: number; ns: number; fileSha256: string }> };

function processData(raw: RawProcess, p0: RawP0 | null): ProcessDataAR61 {
  const armFixed = (arm: Arm) => (p0 ? p0.calibration.learning_cost + p0.durable_initial[arm].cost : 0) + raw.load[arm].cost + (raw.fallback[arm]?.cost ?? 0);
  return { trials: raw.trials, rounds: raw.rounds, references: raw.references, fixed: { complete: armFixed("complete"), "memory-only": armFixed("memory-only"), "adaptation-only": raw.adaptive_calibration.learningCost } };
}

function evaluate(v: Variant, p0: RawP0, p1: RawProcess, p2: RawProcess) {
  const smoke = v.name === "smoke";
  return evaluateAR61({
    p1: processData(p1, p0), p2: processData(p2, null), jobs: v.jobs, rounds: v.rounds,
    calibrationsVerified: p0.calibration.all_verified && p1.adaptive_calibration.allVerified && p2.adaptive_calibration.allVerified && ARMS.every((a) => (p1.fallback[a]?.verified ?? true) && (p2.fallback[a]?.verified ?? true)),
    probesRefused: p2.probes?.allRefused === true,
    restart: Object.fromEntries(ARMS.map((a) => [a, { fileAccepted: p2.load[a].fileAccepted, calibrationAccepted: p2.load[a].calibrationAccepted, loadedSha256: p2.load[a].fileSha256, p1LastPersistSha256: p1.last_persist[a]?.fileSha256 ?? null }])) as Record<Arm, { fileAccepted: boolean; calibrationAccepted: boolean; loadedSha256: string | null; p1LastPersistSha256: string | null }>,
    seeds: smoke ? { totalMemory: SMOKE_ORDER_SEED_AR61 + 4, p2Memory: SMOKE_ORDER_SEED_AR61 + 8, totalAdapt: SMOKE_ORDER_SEED_AR61 + 14, p2Adapt: SMOKE_ORDER_SEED_AR61 + 18 } : { totalMemory: BOOTSTRAP_SEED_TOTAL_MEMORY_AR61, p2Memory: BOOTSTRAP_SEED_P2_MEMORY_AR61, totalAdapt: BOOTSTRAP_SEED_TOTAL_ADAPT_AR61, p2Adapt: BOOTSTRAP_SEED_P2_ADAPT_AR61 },
    resamples: BOOTSTRAP_RESAMPLES_AR61,
  });
}

function summarize(ev: ReturnType<typeof evaluateAR61>) {
  const r4 = (o: Record<string, number>) => JSON.stringify(Object.fromEntries(Object.entries(o).map(([k, x]) => [k, Number(x.toFixed(4))])));
  log(`totals ${r4(ev.totals)}`);
  log(`P2 totals ${r4(ev.p2Totals)}`);
  for (const [x, a] of Object.entries(ev.against)) log(`vs ${x}: total gap ${a.gapTotal.toFixed(4)} CI [${a.ciTotal[0].toFixed(4)}, ${a.ciTotal[1].toFixed(4)}]; P2 gap ${a.gapP2.toFixed(4)} CI [${a.ciP2[0].toFixed(4)}, ${a.ciP2[1].toFixed(4)}]; in-round P1 ${a.inRound.p1.toFixed(4)} P2 ${a.inRound.p2.toFixed(4)}; fixed P1 ${a.fixed.p1.toFixed(4)} P2 ${a.fixed.p2.toFixed(4)}`);
  log(`baseline best ${ev.baseline.best} gap ${ev.baseline.gapTotal.toFixed(4)}; routing ${JSON.stringify(ev.routing)}; divergence ${JSON.stringify(ev.divergence)}`);
  log(`restart ${JSON.stringify(ev.restart)} noise ${JSON.stringify(ev.noise)}`);
  log(`verdict ${ev.verdict}: ${ev.reason}`);
}

async function chain(v: Variant, preregistrationHash: string) {
  rmSync(v.dir, { recursive: true, force: true });
  const env = { AR61_PREREG_HASH: preregistrationHash };
  const p0 = spawnChild(v, "p0", env);
  const p1 = spawnChild(v, "p1", env);
  const p2 = spawnChild(v, "p2", { ...env, AR61_PEER_TMP: p1.launch.tmpdir });
  const ev = evaluate(v, p0.raw as unknown as RawP0, p1.raw as unknown as RawProcess, p2.raw as unknown as RawProcess);
  summarize(ev);
  log(`launches ${JSON.stringify([p0.launch, p1.launch, p2.launch].map((l) => ({ phase: l.phase, exit: l.exitCode, pid: l.childPid, alive: l.childAliveAfterExit, tmpRemoved: l.tmpRemoved })))}`);
  return ev;
}

async function main() {
  const childPhase = arg("child");
  if (childPhase) { await child(childPhase); return; }
  if (flag("derive")) { console.log(JSON.stringify(deriveAR61(root), null, 2)); return; }
  if (flag("unseen")) { console.log(JSON.stringify(unseenVerificationAR61(root), null, 2)); return; }
  if (flag("inventory")) { console.log(JSON.stringify(machineInventoryAR61(), null, 2)); return; }
  if (flag("smoke")) { log("SMOKE (pre-seal; smoke suites and seeds only; not an AR-6.1 result)"); await chain(variantOf("smoke"), "smoke-not-sealed"); return; }
  if (flag("seal-only")) {
    const file = join(root, AR61_PREREG_PATH);
    if (existsSync(file)) { const p = loadPrereg(); log(`AR-6.1 preregistration already sealed ${p.hash}`); return; }
    const sealed = sealAR61(root, machineInventoryAR61());
    writeFileSync(file, sealed.text);
    log(`AR-6.1 preregistration sealed ${sealed.hash}`);
    return;
  }
  const prereg = loadPrereg();
  if (!committedAtHead(AR61_PREREG_PATH)) throw new Error("the AR-6.1 preregistration must be committed (seal commit) before any run");
  const v = variantOf("run");
  if (flag("calibrate")) {
    const file = join(root, AR61_CALIBRATION_PATH);
    if (existsSync(file)) throw new Error("the AR-6.1 calibration artifact already exists; P0 runs once");
    for (const arm of ARMS) if (existsSync(v.durablePaths[arm])) throw new Error(`a durable file already exists at ${v.durablePaths[arm]}; refusing to overwrite`);
    const { launch, raw } = spawnChild(v, "p0", { AR61_PREREG_HASH: prereg.hash });
    const sealed = seal({ milestone: "AR-6.1", artifact: "P0: calibration (AR-5 protocol, fresh seeds) and the two initial durable files (complete, memory-only)", preregistrationHash: prereg.hash, preregistration_file_sha256: sha256Text(prereg.text), launch, ...raw }, "calibration_sha256");
    writeFileSync(file, sealed.text);
    log(`P0 calibration sealed ${sealed.hash}`);
    return;
  }
  if (!committedAtHead(AR61_CALIBRATION_PATH)) throw new Error("the AR-6.1 calibration artifact must be committed (calibration commit) before P1");
  const calText = readFileSync(join(root, AR61_CALIBRATION_PATH), "utf8");
  if (!verifySealed(calText, "calibration_sha256")) throw new Error("the calibration artifact does not verify");
  const cal = JSON.parse(calText) as RawP0 & { calibration_sha256: string; preregistrationHash: string; launch: Launch };
  if (cal.preregistrationHash !== prereg.hash) throw new Error("calibration artifact belongs to another preregistration");
  const snapshots: Record<Arm, string> = { complete: AR61_DURABLE_COMPLETE_SNAPSHOT_PATH, "memory-only": AR61_DURABLE_MEMORY_SNAPSHOT_PATH };
  if (flag("p1")) {
    if (existsSync(join(root, AR61_P1_PATH))) throw new Error("the AR-6.1 P1 fixture already exists; P1 runs once");
    for (const arm of ARMS) if (sha256Text(readFileSync(v.durablePaths[arm], "utf8")) !== cal.durable_initial[arm].fileSha256) throw new Error(`the ${arm} durable file is not the one P0 wrote`);
    const { launch, raw } = spawnChild(v, "p1", { AR61_PREREG_HASH: prereg.hash });
    const durable_after_p1 = {} as Record<Arm, { path: string; sha256: string; bytes: number; snapshot: string }>;
    for (const arm of ARMS) {
      const text = readFileSync(v.durablePaths[arm], "utf8");
      const sha = sha256Text(text);
      if (sha !== (raw.last_persist as Record<Arm, { fileSha256: string }>)[arm].fileSha256) throw new Error(`the ${arm} durable file differs from P1's last persist`);
      copyFileSync(v.durablePaths[arm], join(root, snapshots[arm]));
      durable_after_p1[arm] = { path: v.durablePaths[arm], sha256: sha, bytes: Buffer.byteLength(text), snapshot: snapshots[arm] };
    }
    const sealed = seal({ milestone: "AR-6.1", artifact: "P1 raw run (process 1) and the two durable snapshot hashes", preregistrationHash: prereg.hash, calibration_sha256: cal.calibration_sha256, launch, durable_after_p1, ...raw }, "fixture_sha256");
    writeFileSync(join(root, AR61_P1_PATH), sealed.text);
    log(`P1 fixture sealed ${sealed.hash}; durable snapshots ${JSON.stringify(Object.fromEntries(ARMS.map((a) => [a, durable_after_p1[a].sha256])))}`);
    return;
  }
  if (![AR61_P1_PATH, ...Object.values(snapshots)].every(committedAtHead)) throw new Error("the P1 fixture and the durable snapshots must be committed (P1 commit) before P2");
  const p1Text = readFileSync(join(root, AR61_P1_PATH), "utf8");
  if (!verifySealed(p1Text, "fixture_sha256")) throw new Error("the P1 fixture does not verify");
  const p1 = JSON.parse(p1Text) as RawProcess & { fixture_sha256: string; launch: Launch; durable_after_p1: Record<Arm, { sha256: string }> };
  if (flag("p2")) {
    if (existsSync(join(root, AR61_FIXTURE_PATH))) throw new Error("the AR-6.1 fixture already exists; P2 runs once");
    for (const arm of ARMS) if (sha256Text(readFileSync(v.durablePaths[arm], "utf8")) !== p1.durable_after_p1[arm].sha256 || sha256Text(readFileSync(join(root, snapshots[arm]), "utf8")) !== p1.durable_after_p1[arm].sha256) throw new Error(`the ${arm} durable file is not P1's committed snapshot`);
    if (p1.launch.childAliveAfterExit !== false || !p1.launch.tmpRemoved) throw new Error("P1 did not exit cleanly");
    const { launch, raw } = spawnChild(v, "p2", { AR61_PREREG_HASH: prereg.hash, AR61_PEER_TMP: p1.launch.tmpdir });
    const p2 = raw as unknown as RawProcess;
    const ev = evaluate(v, cal, p1, p2);
    summarize(ev);
    const sealed = seal({
      milestone: "AR-6.1", name: "AR-6.1 Autonomous Reasoning and Decision Evaluation", preregistrationHash: prereg.hash, preregistration_file_sha256: sha256Text(prereg.text),
      calibration_sha256: cal.calibration_sha256, calibration_file_sha256: sha256Text(calText), p1_fixture_sha256: p1.fixture_sha256, p1_file_sha256: sha256Text(p1Text), durable_snapshot_sha256: Object.fromEntries(ARMS.map((a) => [a, p1.durable_after_p1[a].sha256])),
      launches: { p0: cal.launch, p1: p1.launch, p2: launch }, p2: raw, evaluation: ev, verdict: ev.verdict,
      gpu: "none usable on the execution machine (declared before any run; no GPU number produced)", ...STRATEGIC_FIELDS_AR61,
    }, "fixture_sha256");
    writeFileSync(join(root, AR61_FIXTURE_PATH), sealed.text);
    log(`AR-6.1 fixture sealed ${sealed.hash}; verdict ${ev.verdict}`);
    return;
  }
  throw new Error("unknown mode");
}

main().then(() => process.exit(0), (error) => { console.error(error); process.exit(1); });
