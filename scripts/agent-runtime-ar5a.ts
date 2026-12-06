/**
 * AR-5 Amendment A (AR-5a). Modes (each refuses to run out of order):
 *   --derive      print the round-count derivation from the committed AR-5 fixture (no run)
 *   --inventory   print the fresh Step 0 machine inventory
 *   --smoke       pre-seal smoke test on the SMOKE suites only (prints; writes no fixture)
 *   --seal-only   seal the preregistration (fresh machine inventory recorded at seal time)
 *   --calibrate   after the seal commit: run the fresh calibration (AR-5 protocol, fresh seeds) and write the sealed artifact
 *   --run         after the calibration commit: warmup + R measured rounds, probes, evaluation; write the fixture
 *   --remeasure   re-run the test suite with the committed constants and print new timings (a RE-MEASUREMENT; writes
 *                 nothing; optional --rounds=N to shorten it, still a re-measurement)
 * Run: npm run agent-runtime:ar5a -- --run
 */
import { execFileSync } from "node:child_process";
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { seal, sha256Text, stableJson } from "../src/lib/capability/engine/hash";
import { LOGICAL_CORES_AR5, liveWorkersAR5, timerCostNsAR5 } from "../src/lib/capability/engine/agent-runtime/dispatch-ar5";
import type { ConstantsAR5 } from "../src/lib/capability/engine/agent-runtime/policy-ar5";
import { memoryEventsSummaryAR5, runCalibrationAR5, type TrialAR5 } from "../src/lib/capability/engine/agent-runtime/demo-ar5";
import { AR5A_CALIBRATION_PATH, AR5A_FIXTURE_PATH, AR5A_PREREG_PATH, AR5_CALIBRATION_SHA256_PIN, AR5_FIXTURE_PATH_FOR_AR5A, AR5_FIXTURE_SHA256_PIN, AR5_PREREG_HASH_PIN, STRATEGIC_FIELDS_AR5A, deriveRoundsAR5A, evaluateAR5A, machineInventoryAR5A, preregistrationCoreAR5A, runProbesAR5A, runTestAR5A, sealAR5A } from "../src/lib/capability/engine/agent-runtime/demo-ar5a";
import { TEST_SPECS_AR5 } from "../src/lib/capability/engine/agent-runtime/suite-ar5";
import { BOOTSTRAP_RESAMPLES_AR5A, BOOTSTRAP_SEED_AR5A, CALIBRATION_JOBS_AR5A, CALIBRATION_TRIALS_AR5A, CALIBRATION_WARMUPS_AR5A, ORDER_SEED_AR5A, ROUNDS_AR5A, SMOKE_CALIBRATION_JOBS_AR5A, SMOKE_CALIBRATION_TRIALS_AR5A, SMOKE_ORDER_SEED_AR5A, SMOKE_ROUNDS_AR5A, WARMUP_ROUNDS_AR5A, smokeJobsForRoundAR5A, testJobsForRoundAR5A } from "../src/lib/capability/engine/agent-runtime/suite-ar5a";
import { SMOKE_TEST_SPECS_AR5 } from "../src/lib/capability/engine/agent-runtime/suite-ar5";

const root = join(import.meta.dirname, "..");
const git = (...args: string[]) => execFileSync("git", args, { cwd: root, encoding: "utf8", maxBuffer: 1 << 28 });
const log = (line: string) => console.log(`[${new Date().toISOString()}] ${line}`);
const mode = process.argv.find((a) => a.startsWith("--") && !a.startsWith("--rounds=")) ?? "--help";
const committedAtHead = (rel: string) => { try { return git("show", `HEAD:${rel}`) === readFileSync(join(root, rel), "utf8") && git("status", "--porcelain", "--", rel).trim() === ""; } catch { return false; } };

function verifyAR5History() {
  const fixture = JSON.parse(readFileSync(join(root, AR5_FIXTURE_PATH_FOR_AR5A), "utf8")) as { fixture_sha256: string; preregistrationHash: string; calibration_sha256: string };
  if (fixture.fixture_sha256 !== AR5_FIXTURE_SHA256_PIN || fixture.preregistrationHash !== AR5_PREREG_HASH_PIN || fixture.calibration_sha256 !== AR5_CALIBRATION_SHA256_PIN) throw new Error("the AR-5 fixture does not carry the pinned hashes");
}

function loadPrereg() {
  const text = readFileSync(join(root, AR5A_PREREG_PATH), "utf8");
  const body = JSON.parse(text) as Record<string, unknown>;
  const hash = body.preregistrationHash as string;
  delete body.preregistrationHash;
  if (seal(body, "preregistrationHash").hash !== hash) throw new Error("the AR-5a preregistration does not re-hash");
  const core = preregistrationCoreAR5A(root) as Record<string, unknown>;
  for (const [k, v] of Object.entries(core)) if (stableJson(v) !== stableJson(body[k])) throw new Error(`the AR-5a preregistration field ${k} differs from the code`);
  return { text, hash, body };
}

function summarize(ev: ReturnType<typeof evaluateAR5A>) {
  log(`totals ${JSON.stringify(ev.totals)} calibration ${ev.calibrationCost.toFixed(4)} adaptive+cal ${ev.adaptiveTotal.toFixed(4)}`);
  log(`best fixed ${ev.best} ${ev.bestTotal.toFixed(4)} margin ${ev.margin.toFixed(4)} timed saving ${ev.timedSaving.toFixed(4)} repaid ${ev.calibrationRepaid} break-even round ${ev.breakEvenRound} (holds ${ev.breakEvenHolds}) CI [${ev.ci[0].toFixed(4)}, ${ev.ci[1].toFixed(4)}] noise ${JSON.stringify(ev.noise)}`);
  log(`wall ${JSON.stringify(ev.wallTotals)} core-s ${JSON.stringify(ev.coreSecondTotals)}`);
  for (const row of ev.perJob) log(`  ${row.job} ${Object.entries(row.totals).map(([a, v]) => `${a} ${(v as number).toFixed(4)}`).join(" ")} choices ${JSON.stringify(row.adaptiveChoiceCounts)}`);
  log(`verdict ${ev.verdict}: ${ev.reason}`);
}

async function main() {
  if (mode === "--derive") { const d = deriveRoundsAR5A(readFileSync(join(root, AR5_FIXTURE_PATH_FOR_AR5A), "utf8")); console.log(JSON.stringify(d, null, 2)); return; }
  if (mode === "--inventory") { console.log(JSON.stringify(machineInventoryAR5A(), null, 2)); return; }
  verifyAR5History();
  const inventory = machineInventoryAR5A();
  if (inventory.logical_cores !== LOGICAL_CORES_AR5) throw new Error(`declared N = ${LOGICAL_CORES_AR5} logical cores; this machine has ${inventory.logical_cores}`);
  if (mode === "--smoke") {
    log("SMOKE (pre-seal; smoke suites only; not an AR-5a result)");
    const cal = await runCalibrationAR5(SMOKE_CALIBRATION_JOBS_AR5A, SMOKE_CALIBRATION_TRIALS_AR5A, 1, log);
    log(`smoke calibration cost ${cal.learningCost.toFixed(4)} wall ${cal.learningWall.toFixed(2)} verified ${cal.allVerified}`);
    const test = await runTestAR5A(cal.constants, SMOKE_ROUNDS_AR5A, 1, SMOKE_ORDER_SEED_AR5A, smokeJobsForRoundAR5A, log);
    const probes = await runProbesAR5A(test, cal.constants);
    for (const [id, p] of Object.entries(probes)) log(`probe ${id} ${p.refused} ${p.detail}`);
    const ev = evaluateAR5A({ trials: test.trials, noise: test.noise, calibrationCost: cal.learningCost, calibrationWall: cal.learningWall, calibrationCoreSeconds: cal.learningCoreSeconds, calibrationVerified: cal.allVerified, probesRefused: Object.values(probes).every((p) => p.refused), jobs: SMOKE_TEST_SPECS_AR5.map((s) => s.id), rounds: SMOKE_ROUNDS_AR5A, bootstrapSeed: SMOKE_ORDER_SEED_AR5A + 4, resamples: BOOTSTRAP_RESAMPLES_AR5A, references: test.references });
    summarize(ev);
    log(`memory ${JSON.stringify(memoryEventsSummaryAR5(test.memory.events))} live workers ${liveWorkersAR5()}`);
    return;
  }
  if (mode === "--seal-only") {
    const file = join(root, AR5A_PREREG_PATH);
    if (existsSync(file)) { const p = loadPrereg(); log(`AR-5a preregistration already sealed ${p.hash}`); return; }
    const sealed = sealAR5A(root, inventory);
    writeFileSync(file, sealed.text);
    log(`AR-5a preregistration sealed ${sealed.hash}`);
    return;
  }
  const prereg = loadPrereg();
  if (!committedAtHead(AR5A_PREREG_PATH)) throw new Error("the AR-5a preregistration must be committed (seal commit) before calibration or test runs");
  if (mode === "--calibrate") {
    const file = join(root, AR5A_CALIBRATION_PATH);
    if (existsSync(file)) throw new Error("the AR-5a calibration artifact already exists; calibration runs once");
    log(`fresh calibration start (prereg ${prereg.hash})`);
    const startedAt = new Date().toISOString();
    const cal = await runCalibrationAR5(CALIBRATION_JOBS_AR5A, CALIBRATION_TRIALS_AR5A, CALIBRATION_WARMUPS_AR5A, log);
    const sealed = seal({
      milestone: "AR-5a", artifact: "calibration (fresh; AR-5 protocol; fresh seeds)", preregistrationHash: prereg.hash, preregistration_file_sha256: sha256Text(prereg.text),
      started_at: startedAt, ended_at: new Date().toISOString(), machine_inventory_at_calibration: inventory,
      trials: cal.trials, medians: cal.medians, constants: cal.constants, fit_ns: cal.fitNs,
      learning_cost: cal.learningCost, learning_wall_seconds: cal.learningWall, learning_core_seconds: cal.learningCoreSeconds,
      references: cal.references, all_verified: cal.allVerified, live_workers_after: liveWorkersAR5(),
    }, "calibration_sha256");
    writeFileSync(file, sealed.text);
    log(`calibration sealed ${sealed.hash}; learning cost ${cal.learningCost.toFixed(4)}; verified ${cal.allVerified}`);
    return;
  }
  if (!committedAtHead(AR5A_CALIBRATION_PATH)) throw new Error("the AR-5a calibration artifact must be committed (calibration commit) before any test trial");
  const calText = readFileSync(join(root, AR5A_CALIBRATION_PATH), "utf8");
  const cal = JSON.parse(calText) as { calibration_sha256: string; preregistrationHash: string; constants: ConstantsAR5; learning_cost: number; learning_wall_seconds: number; learning_core_seconds: number; all_verified: boolean };
  { const body = JSON.parse(calText) as Record<string, unknown>; delete body.calibration_sha256; if (seal(body, "calibration_sha256").hash !== cal.calibration_sha256 || cal.preregistrationHash !== prereg.hash) throw new Error("calibration artifact does not verify"); }
  if (mode === "--run" || mode === "--remeasure") {
    const file = join(root, AR5A_FIXTURE_PATH);
    if (mode === "--run" && existsSync(file)) throw new Error("the AR-5a fixture already exists; the test runs once (use --remeasure for a re-measurement)");
    const roundsArg = process.argv.find((a) => a.startsWith("--rounds="));
    const rounds = mode === "--remeasure" && roundsArg ? Number(roundsArg.slice(9)) : ROUNDS_AR5A;
    const timerCostNs = timerCostNsAR5();
    const startedAt = new Date().toISOString();
    log(`${mode === "--run" ? "TEST RUN" : "RE-MEASUREMENT (not the sealed result)"} start; ${rounds} measured rounds; calibration ${cal.calibration_sha256}`);
    const test = await runTestAR5A(cal.constants, rounds, WARMUP_ROUNDS_AR5A, ORDER_SEED_AR5A, testJobsForRoundAR5A, log);
    const probes = await runProbesAR5A(test, cal.constants);
    for (const [id, p] of Object.entries(probes)) log(`probe ${id} ${p.refused} ${p.detail}`);
    const ev = evaluateAR5A({ trials: test.trials, noise: test.noise, calibrationCost: cal.learning_cost, calibrationWall: cal.learning_wall_seconds, calibrationCoreSeconds: cal.learning_core_seconds, calibrationVerified: cal.all_verified, probesRefused: Object.values(probes).every((p) => p.refused), jobs: TEST_SPECS_AR5.map((s) => s.id), rounds, bootstrapSeed: BOOTSTRAP_SEED_AR5A, resamples: BOOTSTRAP_RESAMPLES_AR5A, references: test.references });
    summarize(ev);
    if (mode === "--remeasure") { log("RE-MEASUREMENT only: timings are machine-specific and not byte-reproducible; nothing written"); return; }
    const sealed = seal({
      milestone: "AR-5a", name: "AR-5 Amendment A", preregistrationHash: prereg.hash, preregistration_file_sha256: sha256Text(prereg.text),
      calibration_sha256: cal.calibration_sha256, calibration_file_sha256: sha256Text(calText),
      started_at: startedAt, ended_at: new Date().toISOString(), machine_inventory_at_run: inventory, timer_cost_ns: timerCostNs, memory_budget_bytes: test.budget,
      rounds, references: test.references, preparation_seconds: test.preparationSeconds, trials: test.trials as readonly TrialAR5[], noise: test.noise,
      memory: { events_summary: memoryEventsSummaryAR5(test.memory.events), recall_refused_details: [...new Set(test.memory.events.filter((e) => e.kind === "recall-refused").map((e) => e.detail))] },
      probes, evaluation: ev, verdict: ev.verdict, gpu: "none usable on the execution machine (declared before any run; no GPU number produced)",
      ...STRATEGIC_FIELDS_AR5A,
    }, "fixture_sha256");
    writeFileSync(file, sealed.text);
    log(`fixture sealed ${sealed.hash}; verdict ${ev.verdict}`);
    return;
  }
  throw new Error(`unknown mode ${mode}`);
}

main().then(() => process.exit(0), (error) => { console.error(error); process.exit(1); });
