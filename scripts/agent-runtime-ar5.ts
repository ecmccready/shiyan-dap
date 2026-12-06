/**
 * AR-5 — Real Resource Dispatch. Modes (each refuses to run out of order):
 *   --inventory   print the Step 0 machine inventory
 *   --smoke       pre-seal smoke test on the SMOKE suites only (prints; writes no fixture)
 *   --seal-only   seal the preregistration (machine inventory recorded at seal time)
 *   --calibrate   after the seal commit: run the pre-registered calibration and write the sealed calibration artifact
 *   --run         after the calibration commit: run the test suite (warmup + measured rounds), probes, evaluation; write the fixture
 *   --remeasure   re-run the test suite with the committed constants and print new timings (a RE-MEASUREMENT; writes nothing)
 * Run: npm run agent-runtime:ar5 -- --run
 */
import { execFileSync } from "node:child_process";
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { seal, sha256Text, stableJson } from "../src/lib/capability/engine/hash";
import { LOGICAL_CORES_AR5, liveWorkersAR5, timerCostNsAR5 } from "../src/lib/capability/engine/agent-runtime/dispatch-ar5";
import type { ConstantsAR5 } from "../src/lib/capability/engine/agent-runtime/policy-ar5";
import { AR5_CALIBRATION_PATH, AR5_FIXTURE_PATH, AR5_PREREG_PATH, STRATEGIC_FIELDS_AR5, evaluateAR5, machineInventoryAR5, memoryEventsSummaryAR5, preregistrationCoreAR5, runCalibrationAR5, runProbesAR5, runTestAR5, sealAR5, type TrialAR5 } from "../src/lib/capability/engine/agent-runtime/demo-ar5";
import { BOOTSTRAP_RESAMPLES_AR5, BOOTSTRAP_SEED_AR5, CALIBRATION_JOBS_AR5, CALIBRATION_TRIALS_AR5, CALIBRATION_WARMUPS_AR5, ORDER_SEED_AR5, ROUNDS_AR5, SMOKE_CALIBRATION_JOBS_AR5, SMOKE_CALIBRATION_TRIALS_AR5, SMOKE_ROUNDS_AR5, SMOKE_TEST_JOBS_AR5, TEST_JOBS_AR5, WARMUP_ROUNDS_AR5 } from "../src/lib/capability/engine/agent-runtime/suite-ar5";

const root = join(import.meta.dirname, "..");
const git = (...args: string[]) => execFileSync("git", args, { cwd: root, encoding: "utf8", maxBuffer: 1 << 28 });
const log = (line: string) => console.log(`[${new Date().toISOString()}] ${line}`);
const mode = process.argv.find((a) => a.startsWith("--")) ?? "--help";
const committedAtHead = (rel: string) => { try { return git("show", `HEAD:${rel}`) === readFileSync(join(root, rel), "utf8") && git("status", "--porcelain", "--", rel).trim() === ""; } catch { return false; } };

function loadPrereg() {
  const text = readFileSync(join(root, AR5_PREREG_PATH), "utf8");
  const body = JSON.parse(text) as Record<string, unknown>;
  const hash = body.preregistrationHash as string;
  delete body.preregistrationHash;
  if (seal(body, "preregistrationHash").hash !== hash) throw new Error("the AR-5 preregistration does not re-hash");
  const core = preregistrationCoreAR5(root) as Record<string, unknown>;
  for (const [k, v] of Object.entries(core)) if (stableJson(v) !== stableJson(body[k])) throw new Error(`the AR-5 preregistration field ${k} differs from the code`);
  return { text, hash, body };
}

function summarize(ev: ReturnType<typeof evaluateAR5>) {
  log(`totals ${JSON.stringify(ev.totals)} calibration ${ev.calibrationCost.toFixed(4)} adaptive+cal ${ev.adaptiveTotal.toFixed(4)}`);
  log(`best fixed ${ev.best} ${ev.bestTotal.toFixed(4)} margin ${ev.margin.toFixed(4)} CI [${ev.ci[0].toFixed(4)}, ${ev.ci[1].toFixed(4)}] noise ${JSON.stringify(ev.noise)}`);
  log(`wall ${JSON.stringify(ev.wallTotals)} core-s ${JSON.stringify(ev.coreSecondTotals)}`);
  for (const row of ev.perJob) log(`  ${row.job} ${Object.entries(row.totals).map(([a, v]) => `${a} ${(v as number).toFixed(4)}`).join(" ")} choices ${row.adaptiveChoices.join(",")}`);
  log(`verdict ${ev.verdict}: ${ev.reason}`);
}

async function main() {
  if (mode === "--inventory") { console.log(JSON.stringify(machineInventoryAR5(), null, 2)); return; }
  const inventory = machineInventoryAR5();
  if (inventory.logical_cores !== LOGICAL_CORES_AR5) throw new Error(`declared N = ${LOGICAL_CORES_AR5} logical cores; this machine has ${inventory.logical_cores}`);
  if (mode === "--smoke") {
    log("SMOKE (pre-seal; smoke suites only; not an AR-5 result)");
    const cal = await runCalibrationAR5(SMOKE_CALIBRATION_JOBS_AR5, SMOKE_CALIBRATION_TRIALS_AR5, 1, log);
    log(`smoke calibration cost ${cal.learningCost.toFixed(4)} wall ${cal.learningWall.toFixed(2)} verified ${cal.allVerified} worker overhead ${cal.constants.workerOverheadBytes}`);
    const test = await runTestAR5(SMOKE_TEST_JOBS_AR5, cal.constants, SMOKE_ROUNDS_AR5, 1, 31099903, log);
    const probes = await runProbesAR5(test, cal.constants);
    for (const [id, p] of Object.entries(probes)) log(`probe ${id} ${p.refused} ${p.detail}`);
    const ev = evaluateAR5({ trials: test.trials, noise: test.noise, calibrationCost: cal.learningCost, calibrationWall: cal.learningWall, calibrationCoreSeconds: cal.learningCoreSeconds, calibrationVerified: cal.allVerified, probesRefused: Object.values(probes).every((p) => p.refused), jobs: SMOKE_TEST_JOBS_AR5.map((j) => j.id), rounds: SMOKE_ROUNDS_AR5, bootstrapSeed: 31099907, resamples: BOOTSTRAP_RESAMPLES_AR5, references: Object.fromEntries(test.prepared.map((p) => [p.job.id, p.referenceSha256])) });
    summarize(ev);
    log(`memory ${JSON.stringify(memoryEventsSummaryAR5(test.memory.events))} live workers ${liveWorkersAR5()}`);
    return;
  }
  if (mode === "--seal-only") {
    const file = join(root, AR5_PREREG_PATH);
    if (existsSync(file)) { const p = loadPrereg(); log(`AR-5 preregistration already sealed ${p.hash}`); return; }
    const sealed = sealAR5(root, inventory);
    writeFileSync(file, sealed.text);
    log(`AR-5 preregistration sealed ${sealed.hash}`);
    return;
  }
  const prereg = loadPrereg();
  if (!committedAtHead(AR5_PREREG_PATH)) throw new Error("the AR-5 preregistration must be committed (seal commit) before calibration or test runs");
  if (mode === "--calibrate") {
    const file = join(root, AR5_CALIBRATION_PATH);
    if (existsSync(file)) throw new Error("the AR-5 calibration artifact already exists; calibration runs once");
    log(`calibration start (prereg ${prereg.hash})`);
    const startedAt = new Date().toISOString();
    const cal = await runCalibrationAR5(CALIBRATION_JOBS_AR5, CALIBRATION_TRIALS_AR5, CALIBRATION_WARMUPS_AR5, log);
    const sealed = seal({
      milestone: "AR-5", artifact: "calibration", preregistrationHash: prereg.hash, preregistration_file_sha256: sha256Text(prereg.text),
      started_at: startedAt, ended_at: new Date().toISOString(), machine_inventory_at_calibration: inventory,
      trials: cal.trials, medians: cal.medians, constants: cal.constants, fit_ns: cal.fitNs,
      learning_cost: cal.learningCost, learning_wall_seconds: cal.learningWall, learning_core_seconds: cal.learningCoreSeconds,
      references: cal.references, all_verified: cal.allVerified, live_workers_after: liveWorkersAR5(),
    }, "calibration_sha256");
    writeFileSync(file, sealed.text);
    log(`calibration sealed ${sealed.hash}; learning cost ${cal.learningCost.toFixed(4)}; verified ${cal.allVerified}`);
    return;
  }
  if (!committedAtHead(AR5_CALIBRATION_PATH)) throw new Error("the AR-5 calibration artifact must be committed (calibration commit) before any test trial");
  const calText = readFileSync(join(root, AR5_CALIBRATION_PATH), "utf8");
  const cal = JSON.parse(calText) as { calibration_sha256: string; preregistrationHash: string; constants: ConstantsAR5; learning_cost: number; learning_wall_seconds: number; learning_core_seconds: number; all_verified: boolean };
  { const body = JSON.parse(calText) as Record<string, unknown>; delete body.calibration_sha256; if (seal(body, "calibration_sha256").hash !== cal.calibration_sha256 || cal.preregistrationHash !== prereg.hash) throw new Error("calibration artifact does not verify"); }
  if (mode === "--run" || mode === "--remeasure") {
    const file = join(root, AR5_FIXTURE_PATH);
    if (mode === "--run" && existsSync(file)) throw new Error("the AR-5 fixture already exists; the test runs once (use --remeasure for a re-measurement)");
    const timerCostNs = timerCostNsAR5();
    const startedAt = new Date().toISOString();
    log(`${mode === "--run" ? "TEST RUN" : "RE-MEASUREMENT (not the sealed result)"} start; calibration ${cal.calibration_sha256}`);
    const test = await runTestAR5(TEST_JOBS_AR5, cal.constants, ROUNDS_AR5, WARMUP_ROUNDS_AR5, ORDER_SEED_AR5, log);
    const probes = await runProbesAR5(test, cal.constants);
    for (const [id, p] of Object.entries(probes)) log(`probe ${id} ${p.refused} ${p.detail}`);
    const references = Object.fromEntries(test.prepared.map((p) => [p.job.id, p.referenceSha256]));
    const ev = evaluateAR5({ trials: test.trials, noise: test.noise, calibrationCost: cal.learning_cost, calibrationWall: cal.learning_wall_seconds, calibrationCoreSeconds: cal.learning_core_seconds, calibrationVerified: cal.all_verified, probesRefused: Object.values(probes).every((p) => p.refused), jobs: TEST_JOBS_AR5.map((j) => j.id), rounds: ROUNDS_AR5, bootstrapSeed: BOOTSTRAP_SEED_AR5, resamples: BOOTSTRAP_RESAMPLES_AR5, references });
    summarize(ev);
    if (mode === "--remeasure") { log("RE-MEASUREMENT only: timings are machine-specific and not byte-reproducible; nothing written"); return; }
    const sealed = seal({
      milestone: "AR-5", name: "AR-5 — Real Resource Dispatch", preregistrationHash: prereg.hash, preregistration_file_sha256: sha256Text(prereg.text),
      calibration_sha256: cal.calibration_sha256, calibration_file_sha256: sha256Text(calText),
      started_at: startedAt, ended_at: new Date().toISOString(), machine_inventory_at_run: inventory, timer_cost_ns: timerCostNs, memory_budget_bytes: test.budget,
      references, trials: test.trials as readonly TrialAR5[], noise: test.noise,
      memory: { events: test.memory.events, summary: memoryEventsSummaryAR5(test.memory.events) },
      probes, evaluation: ev, verdict: ev.verdict, gpu: "none usable on the execution machine (declared before any run; no GPU number produced)",
      ...STRATEGIC_FIELDS_AR5,
    }, "fixture_sha256");
    writeFileSync(file, sealed.text);
    log(`fixture sealed ${sealed.hash}; verdict ${ev.verdict}`);
    return;
  }
  throw new Error(`unknown mode ${mode}`);
}

main().then(() => process.exit(0), (error) => { console.error(error); process.exit(1); });
