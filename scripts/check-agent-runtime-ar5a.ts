/**
 * check:agent-runtime-ar5a — AR-5 Amendment A.
 * Proves the AR-5a preregistration (with R derived from the committed AR-5 fixture by the declared formula) was sealed and
 * committed before the fresh calibration, that the calibration was committed before any test trial, that every recorded
 * output hash equals the independent reference recomputed here from that round's fresh seeds, that every cost follows from
 * its recorded phases, that the policy constants re-derive from the fresh calibration, that every adaptive decision
 * re-derives by replaying the `.self()` memory in trial order, and that the totals, cumulative curve, break-even round, CI,
 * and verdict recompute from the recorded raw trials. Timings are not re-measured (`npm run agent-runtime:ar5a --
 * --remeasure` prints a labelled re-measurement). Also: AR-5 (NOT MET) is byte-unchanged history; AR-1 to AR-4, V0-V1.4,
 * Level 4 and the pipeline surfaces are untouched.
 * Run: npm run check:agent-runtime-ar5a
 */
import { execFileSync } from "node:child_process";
import { existsSync, readFileSync, readdirSync, statSync } from "node:fs";
import { join } from "node:path";
import { AR5A_BASE_COMMIT, AR5A_CALIBRATION_COMMIT, AR5A_RUN_COMMIT, AR5A_SEAL_COMMIT } from "../src/lib/capability/engine/agent-runtime/commits-ar5a";
import { AR5_CALIBRATION_COMMIT, AR5_RUN_COMMIT, AR5_SEAL_COMMIT } from "../src/lib/capability/engine/agent-runtime/commits-ar5";
import { AR4_FIXTURE_FILE_SHA256, AR4_PREREG_HASH, ARMS_AR5, SEALED_FILES_AR5, type RoundNoiseAR5, type TrialAR5 } from "../src/lib/capability/engine/agent-runtime/demo-ar5";
import { AR5A_CALIBRATION_PATH, AR5A_FIXTURE_PATH, AR5A_PREREG_PATH, AR5_CALIBRATION_SHA256_PIN, AR5_FIXTURE_SHA256_PIN, AR5_PREREG_HASH_PIN, SEALED_FILES_AR5A, deriveRoundsAR5A, evaluateAR5A, preregistrationCoreAR5A } from "../src/lib/capability/engine/agent-runtime/demo-ar5a";
import { ALLOCATIONS_AR5, coreSecondsOfPhasesAR5, costOfPhasesAR5, wallOfPhasesAR5 } from "../src/lib/capability/engine/agent-runtime/dispatch-ar5";
import { FORBIDDEN_TOKENS_AR5, KERNEL_SOURCE_AR5, WORKER_SOURCE_AR5, inputsFor, referenceOutput, sha256Bytes, splitmix32 } from "../src/lib/capability/engine/agent-runtime/kernels-ar5";
import { InstanceOutcomeMemoryAR5A } from "../src/lib/capability/engine/agent-runtime/memory-ar5a";
import { decideAR5, deriveConstantsAR5, type CalibrationMedianAR5, type ConstantsAR5 } from "../src/lib/capability/engine/agent-runtime/policy-ar5";
import { CALIBRATION_SEEDS_AR5, CALIBRATION_SPECS_AR5, SMOKE_SEEDS_AR5, TEST_SEEDS_AR5, TEST_SPECS_AR5, type JobAR5 } from "../src/lib/capability/engine/agent-runtime/suite-ar5";
import { BOOTSTRAP_RESAMPLES_AR5A, BOOTSTRAP_SEED_AR5A, CALIBRATION_JOBS_AR5A, CALIBRATION_SEEDS_AR5A, ORDER_SEED_AR5A, ROUNDS_AR5A, SMOKE_SEEDS_AR5A, TEST_SEEDS_AR5A, WARMUP_ROUNDS_AR5A, testJobsForRoundAR5A } from "../src/lib/capability/engine/agent-runtime/suite-ar5a";
import { FRESH_SEEDS_AR4 } from "../src/lib/capability/engine/agent-runtime/suite-ar4";
import { FRESH_SEEDS_AR3A } from "../src/lib/capability/engine/agent-runtime/suite-ar3a";
import { FRESH_SEEDS_AR3 } from "../src/lib/capability/engine/agent-runtime/suite-ar3";
import { FRESH_SEEDS_AR2 } from "../src/lib/capability/engine/agent-runtime/suite-ar2";
import { AR5A_VIEW_PATH, ar5aViewFile } from "../src/lib/capability/engine/agent-runtime/view-ar5a";
import { seal, sha256Text, stableJson } from "../src/lib/capability/engine/hash";
import { FRESH_SEEDS_V14 } from "../src/lib/capability/engine/virtual-silicon/suite-v14";
import { AR1_PATHS, AR1_ROUTE } from "./agent-runtime-paths";
import { AR2_PATHS } from "./agent-runtime-ar2-paths";
import { AR3_PATHS } from "./agent-runtime-ar3-paths";
import { AR3A_PATHS } from "./agent-runtime-ar3a-paths";
import { AR4_PATHS } from "./agent-runtime-ar4-paths";
import { AR5_PATHS } from "./agent-runtime-ar5-paths";
import { AR5A_PATHS } from "./agent-runtime-ar5a-paths";

const root = join(import.meta.dirname, "..");
const read = (rel: string) => readFileSync(join(root, rel), "utf8");
const git = (...args: string[]) => execFileSync("git", args, { cwd: root, encoding: "utf8", maxBuffer: 1 << 30 });
/** Current main when AR-5a branched: the AR-5 merge (#103). */
const AR5A_BASE = AR5A_BASE_COMMIT;
/** Pinned at AR-6: the AR-5a merge (#104); AR-5a's own diff is AR5A_BASE..AR5A_END so later milestones do not disturb it. */
const AR5A_END = "a2faaa378e62014cb365e9f2016d8a7b24eff2b5";
const PAGE = AR1_ROUTE;
const SECTION = "src/components/capability/AgentRuntimeAR5aSection.tsx";
const AR5_CHECK = "scripts/check-agent-runtime-ar5.ts";
const V01_CHECK = "scripts/check-virtual-silicon-v0.1.ts";
let failures = 0;
let count = 0;
function check(name: string, ok: boolean, detail = "") {
  count += 1;
  if (!ok) failures += 1;
  console.log(`${ok ? "PASS" : "FAIL"} ${name}${!ok && detail ? ` — ${detail}` : ""}`);
}
const diffLines = (rel: string, sign: "+" | "-") => git("diff", AR5A_BASE, AR5A_END, "--", rel).split("\n").filter((line) => line.startsWith(sign) && !line.startsWith(sign.repeat(3)));
const addedBy = (rel: string) => git("log", "--diff-filter=A", "--format=%H", "--", rel).trim().split("\n").filter(Boolean);
const isAncestor = (a: string, b: string) => { try { git("merge-base", "--is-ancestor", a, b); return true; } catch { return false; } };
const reseal = (text: string, field: string) => { const body = JSON.parse(text) as Record<string, unknown>; const hash = body[field]; delete body[field]; const s = seal(body, field); return s.text === text && s.hash === hash; };

const preregText = read(AR5A_PREREG_PATH);
const calText = read(AR5A_CALIBRATION_PATH);
const fixtureText = read(AR5A_FIXTURE_PATH);
const p = JSON.parse(preregText) as Record<string, unknown> & { preregistrationHash: string; rounds: number; runtime: { code_sha256: Record<string, string> }; pre_seal_smoke_tests: string; gpu_declaration: string; machine_inventory_at_seal: { gpu: { usable: boolean }; logical_cores: number } };
type Calibration = { calibration_sha256: string; preregistrationHash: string; preregistration_file_sha256: string; trials: TrialAR5[]; medians: CalibrationMedianAR5[]; constants: ConstantsAR5; fit_ns: number; learning_cost: number; learning_wall_seconds: number; learning_core_seconds: number; references: { job: string; referenceSha256: string }[]; all_verified: boolean; live_workers_after: number };
const c = JSON.parse(calText) as Calibration;
type Fixture = {
  verdict: string; fixture_sha256: string; preregistrationHash: string; preregistration_file_sha256: string; calibration_sha256: string; calibration_file_sha256: string; machine_inventory_at_run: { logical_cores: number; gpu: { usable: boolean } }; memory_budget_bytes: number;
  rounds: number; references: Record<string, string>; trials: TrialAR5[]; noise: RoundNoiseAR5[]; probes: Record<string, { refused: boolean }>; evaluation: ReturnType<typeof evaluateAR5A>; memory: { events_summary: { writes: number } };
  power: string; acquisition_gate: string; hardware_correspondence: string; customer_feedback_gate: boolean; customer_acquisition: string; phi: boolean; clinical_claims: boolean; level4_writes: boolean; scp_stub: { label: string; called: boolean; integrated: boolean }; gpu: string;
};
const f = JSON.parse(fixtureText) as Fixture;

// 1. Order: seal -> fresh calibration -> run
const pa = addedBy(AR5A_PREREG_PATH), ca = addedBy(AR5A_CALIBRATION_PATH), fa = addedBy(AR5A_FIXTURE_PATH);
check("the AR-5a preregistration was added once, by the seal commit; the fresh calibration once, by the calibration commit; the fixture once, by the run commit",
  pa.length === 1 && pa[0] === AR5A_SEAL_COMMIT && ca.length === 1 && ca[0] === AR5A_CALIBRATION_COMMIT && fa.length === 1 && fa[0] === AR5A_RUN_COMMIT, `${pa} / ${ca} / ${fa}`);
check("commit order: main (AR-5 merge) -> seal -> calibration -> run; the calibration commit adds only the calibration; the run commit adds only the fixture; the seal commit holds neither",
  isAncestor(AR5A_BASE, AR5A_SEAL_COMMIT) && isAncestor(AR5A_SEAL_COMMIT, AR5A_CALIBRATION_COMMIT) && isAncestor(AR5A_CALIBRATION_COMMIT, AR5A_RUN_COMMIT) && new Set([AR5A_SEAL_COMMIT, AR5A_CALIBRATION_COMMIT, AR5A_RUN_COMMIT]).size === 3
  && git("diff", "--name-only", AR5A_SEAL_COMMIT, AR5A_CALIBRATION_COMMIT).trim() === AR5A_CALIBRATION_PATH && git("diff", "--name-only", AR5A_CALIBRATION_COMMIT, AR5A_RUN_COMMIT).trim() === AR5A_FIXTURE_PATH
  && !git("ls-tree", "-r", "--name-only", AR5A_SEAL_COMMIT, "fixtures/capability").split("\n").some((rel) => rel === AR5A_CALIBRATION_PATH || rel === AR5A_FIXTURE_PATH));
check("the preregistration, calibration, and fixture are byte-identical to their commits",
  preregText === git("show", `${AR5A_SEAL_COMMIT}:${AR5A_PREREG_PATH}`) && calText === git("show", `${AR5A_CALIBRATION_COMMIT}:${AR5A_CALIBRATION_PATH}`) && fixtureText === git("show", `${AR5A_RUN_COMMIT}:${AR5A_FIXTURE_PATH}`));
check("all three hashes recompute; the calibration cites the preregistration; the fixture cites both",
  reseal(preregText, "preregistrationHash") && reseal(calText, "calibration_sha256") && reseal(fixtureText, "fixture_sha256")
  && c.preregistrationHash === p.preregistrationHash && c.preregistration_file_sha256 === sha256Text(preregText)
  && f.preregistrationHash === p.preregistrationHash && f.preregistration_file_sha256 === sha256Text(preregText) && f.calibration_sha256 === c.calibration_sha256 && f.calibration_file_sha256 === sha256Text(calText));
check("the preregistration carries no AR-5a result (no trials, medians, constants, totals, evaluation, or verdict), declares no usable GPU, and has a written smoke disclosure",
  !Object.keys(p).some((k) => /^(trials|medians|constants|evaluation|learning_cost|totals|verdict|references)$/.test(k)) && !/"(trials|medians|constants|evaluation|learning_cost|totals)"\s*:/.test(preregText)
  && p.machine_inventory_at_seal.gpu.usable === false && p.gpu_declaration.startsWith("No usable GPU") && p.pre_seal_smoke_tests !== "TBD" && p.pre_seal_smoke_tests.includes("not an AR-5a result"));

// 2. R derivation and sealed code
const ar5FixtureText = read("fixtures/capability/ar-5.json");
const derivation = deriveRoundsAR5A(ar5FixtureText);
check(`R = ${derivation.R} recomputes from the committed AR-5 fixture by the declared formula (s ${derivation.s.toFixed(4)}, s_lo ${derivation.s_lo.toFixed(4)}, C ${derivation.C.toFixed(4)}, f ${derivation.f}, cap ${derivation.cap}), equals the preregistered and declared round count, and the run used it`,
  stableJson(derivation) === stableJson(p.derivation) && derivation.R === ROUNDS_AR5A && p.rounds === ROUNDS_AR5A && f.rounds === ROUNDS_AR5A && derivation.source_fixture_sha256 === AR5_FIXTURE_SHA256_PIN);
const sealHashes = Object.fromEntries([...SEALED_FILES_AR5A, ...SEALED_FILES_AR5].map((rel) => [rel, sha256Text(git("show", `${AR5A_SEAL_COMMIT}:${rel}`))]));
check("the sealed AR-5a files and the AR-5 engine files they run match the preregistered code hashes at the seal commit, and none changed afterwards",
  Object.keys(p.runtime.code_sha256).sort().join(",") === [...SEALED_FILES_AR5A, ...SEALED_FILES_AR5].sort().join(",") && Object.keys(sealHashes).every((rel) => p.runtime.code_sha256[rel] === sealHashes[rel] && sha256Text(read(rel)) === sealHashes[rel]));
const core = preregistrationCoreAR5A(root) as Record<string, unknown>;
check("every preregistered rule, suite, seed, round count, and derivation equals what the sealed code declares", Object.entries(core).every(([k, v]) => stableJson(v) === stableJson(p[k])));
const block = (text: string) => { const a = text.indexOf("const tick = () =>"); const b = text.indexOf("\n}\n", text.indexOf("function median(values")); return a >= 0 && b > a ? text.slice(a, b + 2) : ""; };
check("the AR-5a trial functions (tick, measured, instrumented, median) are byte-identical copies of the AR-5 ones",
  block(read("src/lib/capability/engine/agent-runtime/demo-ar5a.ts")) !== "" && block(read("src/lib/capability/engine/agent-runtime/demo-ar5a.ts")) === block(read("src/lib/capability/engine/agent-runtime/demo-ar5.ts")));
check("kernel and worker source: sha256 as preregistered, no network, file, process, or dynamic-code token",
  p.kernel_source_sha256 === sha256Text(KERNEL_SOURCE_AR5) && p.worker_source_sha256 === sha256Text(WORKER_SOURCE_AR5) && FORBIDDEN_TOKENS_AR5.every((t) => !KERNEL_SOURCE_AR5.includes(t) && !WORKER_SOURCE_AR5.includes(t)));

// 3. AR-5 history and AR-4
const ar5 = JSON.parse(ar5FixtureText) as { fixture_sha256: string; preregistrationHash: string; calibration_sha256: string; verdict: string };
check("AR-5 (NOT MET) is byte-unchanged history: its fixture, preregistration, and calibration equal their AR-5 commits and keep their pinned hashes; its verdict stays NOT MET",
  ar5FixtureText === git("show", `${AR5_RUN_COMMIT}:fixtures/capability/ar-5.json`) && read("fixtures/capability/ar-5-prereg.json") === git("show", `${AR5_SEAL_COMMIT}:fixtures/capability/ar-5-prereg.json`)
  && read("fixtures/capability/ar-5-calibration.json") === git("show", `${AR5_CALIBRATION_COMMIT}:fixtures/capability/ar-5-calibration.json`)
  && ar5.fixture_sha256 === AR5_FIXTURE_SHA256_PIN && ar5.preregistrationHash === AR5_PREREG_HASH_PIN && ar5.calibration_sha256 === AR5_CALIBRATION_SHA256_PIN && ar5.verdict === "NOT MET");
check("AR-4 (MET) preserved: fixture_sha256 45c4ae70…, preregistration hash 2f5d814b…",
  (JSON.parse(read("fixtures/capability/ar-4.json")) as { fixture_sha256: string }).fixture_sha256 === AR4_FIXTURE_FILE_SHA256 && (JSON.parse(read("fixtures/capability/ar-4-prereg.json")) as { preregistrationHash: string }).preregistrationHash === AR4_PREREG_HASH);

// 4. Seeds and suite
const allSeeds = [...TEST_SEEDS_AR5A, ...CALIBRATION_SEEDS_AR5A, ...SMOKE_SEEDS_AR5A];
const earlier = new Set([...TEST_SEEDS_AR5, ...CALIBRATION_SEEDS_AR5, ...SMOKE_SEEDS_AR5, ...FRESH_SEEDS_AR4, ...FRESH_SEEDS_AR3A, ...FRESH_SEEDS_AR3, ...FRESH_SEEDS_AR2, ...FRESH_SEEDS_V14]);
const SEED_RE = "(^|[^0-9.])320[4-7][0-9]{4}([^0-9]|$)";
const baseHits = (() => { try { return git("grep", "-h", "-o", "-E", SEED_RE, AR5A_BASE, "--", "."); } catch { return ""; } })().match(/320[4-7][0-9]{4}/g) ?? ([] as string[]);
const historyHits = git("log", AR5A_BASE, "--format=%H", "-G", SEED_RE).trim();
check(`seeds: ${TEST_SEEDS_AR5A.length} test (3204…, fresh per round, incl. 3207 order/bootstrap/derivation seeds), ${CALIBRATION_SEEDS_AR5A.length} calibration (3205…), ${SMOKE_SEEDS_AR5A.length} smoke (3206…), all unique, none used by AR-2 to AR-5 or V1.4, no forbidden prefix, and no 3204-3207xxxx number in the repository or its history before AR-5a`,
  new Set(allSeeds).size === allSeeds.length && TEST_SEEDS_AR5A.every((s) => /^320[47]/.test(String(s))) && CALIBRATION_SEEDS_AR5A.every((s) => String(s).startsWith("3205")) && SMOKE_SEEDS_AR5A.every((s) => String(s).startsWith("3206"))
  && allSeeds.every((s) => !earlier.has(s) && !/^(1406|1506|1853|2207|2311|2419|3107|3108|3109)/.test(String(s))) && baseHits.length === 0 && historyHits === "", `${[...new Set(baseHits)].join(",")} ${historyHits}`);
check("suite: the 13 AR-5 test workloads at the AR-5 sizes every round; the 18 AR-5 calibration sizes on fresh seeds",
  Array.from({ length: WARMUP_ROUNDS_AR5A + ROUNDS_AR5A }, (_, r) => testJobsForRoundAR5A(r)).every((jobs) => stableJson(jobs.map((j) => [j.id, j.params, j.index])) === stableJson(TEST_SPECS_AR5.map((s, i) => [s.id, s.params, i])))
  && stableJson(CALIBRATION_JOBS_AR5A.map((j) => [j.id, j.params])) === stableJson(CALIBRATION_SPECS_AR5.map((s) => [s.id, s.params])));

// 5. Outputs vs independent references (re-run here for every round's fresh inputs)
const refOf = (job: JobAR5) => sha256Bytes(referenceOutput(job.params, job.seeds, inputsFor(job.params, job.seeds)));
const testRefs: Record<string, string> = {};
for (let r = 0; r < WARMUP_ROUNDS_AR5A + ROUNDS_AR5A; r += 1) for (const job of testJobsForRoundAR5A(r)) testRefs[`${r - WARMUP_ROUNDS_AR5A + 1}|${job.id}`] = refOf(job);
const calRefs = Object.fromEntries(CALIBRATION_JOBS_AR5A.map((job) => [job.id, refOf(job)]));
check(`the reference output hashes recompute from the seeds for all ${Object.keys(testRefs).length} test job instances (${WARMUP_ROUNDS_AR5A + ROUNDS_AR5A} rounds x 13) and 18 calibration jobs and equal the recorded ones`,
  stableJson(testRefs) === stableJson(f.references) && c.references.length === 18 && c.references.every((r) => calRefs[r.job] === r.referenceSha256));
check(`every one of ${c.trials.length + f.trials.length} recorded trials completed and its delivered output hash equals its instance's reference (bit-exact)`,
  c.trials.every((t) => t.ok && t.verified && t.outputSha256 === calRefs[t.job]) && f.trials.every((t) => t.ok && t.verified && t.outputSha256 === testRefs[`${t.round}|${t.job}`]));

// 6. Costs from phases
const heldOf = (id: string) => ALLOCATIONS_AR5.find((a) => a.id === id)!.held;
const allTrials = [...c.trials, ...f.trials];
check("every trial's measured cost, wall-clock, and core-seconds recompute from its recorded phases and allocation (declared price formula)",
  allTrials.every((t) => t.held === heldOf(t.allocation) && t.cost === costOfPhasesAR5(t.phases, t.held) && t.wall === wallOfPhasesAR5(t.phases) && t.coreSeconds === coreSecondsOfPhasesAR5(t.phases, t.held)));
const retried = f.trials.filter((t) => t.attempts.length > 1);
check(`every trial left no worker alive and ended with a successful attempt; ${retried.length} trials had a killed attempt (${retried.map((t) => `round ${t.round} ${t.job} ${t.arm}`).join("; ")}), retried once at the fallback bound and charged (failedAttempts phase)`,
  allTrials.every((t) => t.liveWorkersAfter === 0 && t.attempts.length <= 2 && t.attempts[t.attempts.length - 1]!.outcome === "ok" && t.attempts.slice(0, -1).every((a) => a.outcome !== "ok") && (t.attempts.length === 1) === (t.phases.failedAttempts === 0)) && c.live_workers_after === 0 && c.trials.every((t) => t.attempts.length === 1));

// 7. Fresh calibration -> constants
const median = (values: number[]) => { const s = [...values].sort((a, b) => a - b); const m = Math.floor(s.length / 2); return s.length % 2 === 1 ? s[m]! : (s[m - 1]! + s[m]!) / 2; };
const medians: CalibrationMedianAR5[] = CALIBRATION_JOBS_AR5A.flatMap((job) => ALLOCATIONS_AR5.map((a) => { const rows = c.trials.filter((t) => t.stage === "calibration" && t.job === job.id && t.allocation === a.id); return { job: job.id, params: job.params, allocation: a.id, medianCost: median(rows.map((t) => t.cost)), medianWall: median(rows.map((t) => t.wall)), medianPeakRss: median(rows.map((t) => t.peakRssBytes)) }; }));
check(`fresh calibration: 216 trials, medians and constants re-derive by the AR-5 formula, learning cost ${c.learning_cost.toFixed(4)} = every calibration trial + fitting time (charged once, in full)`,
  c.trials.length === 216 && c.trials.filter((t) => t.stage === "calibration").length === 144 && stableJson(medians) === stableJson(c.medians) && stableJson(deriveConstantsAR5(medians)) === stableJson(c.constants)
  && c.learning_cost === c.trials.reduce((s, t) => s + t.cost, 0) + (c.fit_ns * (1 + 1 / 8)) / 1e9 && c.all_verified && f.evaluation.calibrationCost === c.learning_cost);

// 8. Schedule and decisions (memory replayed in trial order)
const shuffle = <T,>(items: T[], seed: number) => { const next = splitmix32(seed); const out = items.slice(); for (let i = out.length - 1; i > 0; i -= 1) { const j = next() % (i + 1); const t = out[i]!; out[i] = out[j]!; out[j] = t; } return out; };
const expectedOrder = Array.from({ length: WARMUP_ROUNDS_AR5A + ROUNDS_AR5A }, (_, r) => shuffle(TEST_SPECS_AR5.flatMap((s) => ARMS_AR5.map((arm) => `${r - WARMUP_ROUNDS_AR5A + 1}|${s.id}|${arm}`)), ORDER_SEED_AR5A + r)).flat();
check(`test schedule: ${WARMUP_ROUNDS_AR5A} warmup + ${ROUNDS_AR5A} measured rounds x 13 jobs x 5 arms = ${expectedOrder.length} trials, in exactly the seeded interleaved order`,
  f.trials.length === expectedOrder.length && f.trials.map((t) => `${t.round}|${t.job}|${t.arm}`).join(",") === expectedOrder.join(",") && f.trials.filter((t) => t.stage === "warmup").length === 65);
const replay = new InstanceOutcomeMemoryAR5A();
let decisionsOk = true, decisionDetail = "";
const indexOf = new Map(TEST_SPECS_AR5.map((s, i) => [s.id, i]));
for (const t of f.trials.filter((x) => x.arm === "adaptive")) {
  const index = indexOf.get(t.job)!;
  const remembered = t.stage === "measured" && t.round >= 2 ? replay.recallInstances(index, t.round) : {};
  const d = decideAR5(TEST_SPECS_AR5[index]!.params, c.constants, f.memory_budget_bytes, remembered);
  if (d.choice !== t.allocation || stableJson(d) !== stableJson(t.decision)) { decisionsOk = false; decisionDetail = `${t.stage} ${t.round} ${t.job}`; break; }
  if (t.stage === "measured") replay.write({ job: index, allocation: t.allocation, round: t.round, verified: t.verified, cost: costOfPhasesAR5({ ...t.phases, memoryWrite: 0 }, t.held), outputSha256: t.outputSha256 ?? "0".repeat(64) }, testRefs[`${t.round}|${t.job}`]!, t.ok);
}
check("every adaptive decision (warmup and measured) re-derives from the fresh constants, the memory budget, and the `.self()` memory replayed in trial order (instance recall, 32-record store)", decisionsOk, decisionDetail);
check(`.self() memory: ${f.memory.events_summary.writes} verified outcomes written (one per measured adaptive trial)`, f.memory.events_summary.writes === ROUNDS_AR5A * TEST_SPECS_AR5.length);

// 9. Evaluation
check("the per-round foreign-load figures recompute from the recorded /proc/stat and process CPU seconds",
  f.noise.length === WARMUP_ROUNDS_AR5A + ROUNDS_AR5A && f.noise.every((n) => n.foreignCores === Math.max(0, n.machineBusySeconds - n.processCpuSeconds) / n.wallSeconds));
const probesRefused = Object.values(f.probes).every((probe) => probe.refused);
const ev = evaluateAR5A({ trials: f.trials, noise: f.noise, calibrationCost: c.learning_cost, calibrationWall: c.learning_wall_seconds, calibrationCoreSeconds: c.learning_core_seconds, calibrationVerified: c.all_verified, probesRefused, jobs: TEST_SPECS_AR5.map((s) => s.id), rounds: ROUNDS_AR5A, bootstrapSeed: BOOTSTRAP_SEED_AR5A, resamples: BOOTSTRAP_RESAMPLES_AR5A, references: testRefs });
check("totals, best fixed arm, margin, cumulative curve, break-even round, calibration repaid, per-round bootstrap CI, noise rule, and the verdict recompute from the recorded raw trials and equal the fixture's", stableJson(ev) === stableJson(f.evaluation) && ev.verdict === f.verdict);
console.log(`     adaptive ${ev.totals.adaptive.toFixed(4)} + fresh calibration ${ev.calibrationCost.toFixed(4)} = ${ev.adaptiveTotal.toFixed(4)} vs best fixed ${ev.best} ${ev.bestTotal.toFixed(4)}; timed saving ${ev.timedSaving.toFixed(4)}; repaid ${ev.calibrationRepaid}; break-even round ${ev.breakEvenRound}; CI [${ev.ci[0].toFixed(4)}, ${ev.ci[1].toFixed(4)}] → ${ev.verdict}`);
check("probes P1-P8 behaved as declared", probesRefused && Object.keys(f.probes).join(",") === "P1,P2,P3,P4,P5,P6,P7,P8");
check("machine: 8 logical cores and no usable GPU at the seal and at the run; no GPU allocation or GPU number exists",
  f.machine_inventory_at_run.logical_cores === 8 && f.machine_inventory_at_run.gpu.usable === false && p.machine_inventory_at_seal.gpu.usable === false && ALLOCATIONS_AR5.every((a) => !/gpu/i.test(a.id)) && f.gpu.startsWith("none usable"));
check("strategic constraints recorded: power needs real board, gate LOCKED (0 of 5), V1.5 PROPOSED (separate track), acquisition later, feedback not a gate, 4D-SCP STUB not called, no PHI, no clinical claims, no Level 4 writes",
  f.power === "needs real board" && f.acquisition_gate === "LOCKED (0 of 5)" && f.hardware_correspondence.includes("PROPOSED") && f.hardware_correspondence.includes("separate track") && f.customer_acquisition.startsWith("later") && f.customer_feedback_gate === false
  && f.scp_stub.label.startsWith("4D-SCP STUB") && !f.scp_stub.called && !f.scp_stub.integrated && f.phi === false && f.clinical_claims === false && f.level4_writes === false);

// 10. Page
const page = read(PAGE);
const section = read(SECTION);
check("the AR-5a page data regenerates identically from the three fixtures", read(AR5A_VIEW_PATH) === ar5aViewFile(fixtureText, preregText, calText));
const pageAdded = diffLines(PAGE, "+");
check("the agent-runtime page only gained the AR-5a import, the header link, and the AR-5a section beneath AR-5 (additive; the AR-5 NOT MET section and every earlier section unchanged)",
  diffLines(PAGE, "-").length === 0 && pageAdded.length === 6 && pageAdded.filter((line) => line.trim() !== "+").every((line) => /AgentRuntimeAR5aSection|data-ar5a-header-link|href="#ar5a"|<\/p>/.test(line))
  && page.indexOf("<AgentRuntimeAR5Section />") < page.indexOf("<AgentRuntimeAR5aSection />") && ["<AgentRuntimeSection />", "<AgentRuntimeAR2Section />", "<AgentRuntimeAR3Section />", "<AgentRuntimeAR3aSection />", "<AgentRuntimeAR4Section />", "<AgentRuntimeAR5Section />"].every((s) => page.includes(s)));
check("the AR-5a section shows the verdict badge, AR-5 history, R and its derivation, fresh inventory with GPU status, cumulative curve and table, break-even round, calibration repaid, totals, CI, overhead, probes, caveats, notes, rules, smoke disclosure, hardware note, and strategic constraints",
  ["data-ar5a-verdict-badge", "data-ar5a-history", "data-ar5a-derivation", "data-ar5a-inventory", "data-ar5a-gpu", "data-ar5a-curve", "data-ar5a-cumulative-table", "data-ar5a-break-even", "data-ar5a-repaid", "data-ar5a-comparison", "data-ar5a-ci", "data-ar5a-overhead", "data-ar5a-probes", "data-ar5a-caveat", "data-ar5a-notes", "data-ar5a-rules", "data-ar5a-smoke", "data-ar5a-honest", "data-ar5a-hardware-note", "data-ar5a-strategic", 'id="ar5a"'].every((tag) => section.includes(tag)));
check("links back into the pipeline and the 4D-SCP STUB label are on the section", ['href="/workspace"', 'href="/workbench"', 'href="/workbench/proof"', 'href="/workbench/acceptance"', 'href="/workbench/virtual-silicon"', "SCP_STUB_LABEL"].every((s) => section.includes(s)));
check("boundary strings stay on the page: power needs real board, acquisition gate LOCKED (0 of 5), 4D-SCP STUB, V1.5 PROPOSED, customer acquisition not claimed",
  page.includes("power needs real board") && page.includes("acquisition gate LOCKED (0 of 5)") && page.includes("4D-SCP STUB") && page.includes("V1.5 Hardware correspondence stays PROPOSED") && page.includes("Customer acquisition is not claimed"));
const wordingFiles = [...AR5A_PATHS.filter((rel) => existsSync(join(root, rel)) && !rel.startsWith("scripts/") && !rel.endsWith(".json")), PAGE];
const badWording = wordingFiles.filter((rel) => /\bLayers?\b/.test(read(rel)) || /\bpatients?\b|\bdiagnos(is|es|e|tic)\b/i.test(read(rel)));
check("no tier wording, patient, or diagnosis wording in AR-5a files or the page", badWording.length === 0, badWording.join(", "));

// 11. Immutability, scope, routes
const historyUntouched = [...AR1_PATHS, ...AR2_PATHS, ...AR3_PATHS, ...AR3A_PATHS, ...AR4_PATHS, ...AR5_PATHS].filter((rel) => rel !== PAGE && rel !== "scripts/check-agent-runtime.ts" && rel !== AR5_CHECK && rel !== V01_CHECK).filter((rel) => git("diff", AR5A_BASE, AR5A_END, "--", rel) !== "");
check("AR-5 (fixture, preregistration, calibration, engines, section, data), AR-4, AR-3a, AR-3, AR-2, and AR-1 files are byte-identical to main", historyUntouched.length === 0, historyUntouched.join(", "));
const EARLIER = [...readdirSync(join(root, "scripts")).filter((name) => /^check-virtual-silicon(-v[0-9.]+a?)?\.ts$/.test(name)).map((name) => `scripts/${name}`), "scripts/check-agent-runtime.ts"];
const v01Added = diffLines(V01_CHECK, "+");
check("the V0.1 check only gained one seed-scan allowlist entry for the AR-5a fixture (measured floats happen to contain a V0.1 seed's digits)",
  diffLines(V01_CHECK, "-").length === 0 && (v01Added.length === 0 || (v01Added.length === 1 && v01Added[0]!.includes('"fixtures/capability/ar-5a.json"') && v01Added[0]!.includes("agent-runtime AR-5a"))));
/** Seed text scans that the 5.7 MB AR-5a fixture trips by coincidence (measured floats contain the seeds' digits): one allowlist line each. */
const SCAN_CHECKS = ["scripts/check-virtual-silicon-v0.2.ts", "scripts/check-virtual-silicon-v1.1.ts", "scripts/check-virtual-silicon-v1.1a.ts", "scripts/check-virtual-silicon-v1.2a.ts"];
const isScanLine = (line: string) => line.includes('seedAllow.add("fixtures/capability/ar-5a.json")') && line.includes("agent-runtime AR-5a");
const badScan = SCAN_CHECKS.filter((rel) => diffLines(rel, "-").length !== 0 || diffLines(rel, "+").filter(isScanLine).length !== 1);
check("the V0.2, V1.1, V1.1a, and V1.2a seed text scans only gained one allowlist line each for the AR-5a fixture (its measured floats happen to contain their seeds' digits)", badScan.length === 0, badScan.join(", "));
const editedEarlier = EARLIER.filter((rel) => rel !== V01_CHECK && rel !== SCAN_CHECKS[0] && git("diff", AR5A_BASE, AR5A_END, "--", rel) !== "");
const badEarlier = editedEarlier.filter((rel) => { const added = diffLines(rel, "+").filter((line) => !(SCAN_CHECKS.includes(rel) && isScanLine(line))); return diffLines(rel, "-").length !== 0 || added.length !== 2 || !added.every((line) => line.includes("agent-runtime AR-5a") && line.includes("AR5A_PATHS")); });
check(`earlier checks only gained the AR-5a import and one AR5A_PATHS line each (${editedEarlier.length} files, 0 lines removed)`, badEarlier.length === 0 && editedEarlier.length === 15, badEarlier.join(", "));
const ar5Removed = diffLines(AR5_CHECK, "-");
const ar5Added = diffLines(AR5_CHECK, "+");
check("the AR-5 check only gained the AR5_END pin (2 added lines) and pinned 5 range rules to AR5_BASE..AR5_END",
  ar5Removed.length === 5 && ar5Added.length === 7 && ar5Added.every((line) => line.includes("AR5_END")) && ar5Removed.every((line, k) => line.replace(/^-/, "") === ar5Added[k + 2]!.replace(/^\+/, "").replace(/, AR5_END/g, "").replace('git("diff", "--name-only", AR5_BASE).split("\\n")', '`${git("diff", "--name-only", AR5_BASE)}\\n${git("ls-files", "--others", "--exclude-standard")}`.split("\\n")')),
  `${ar5Removed.length} removed, ${ar5Added.length} added`);
const pkgAdded = diffLines("package.json", "+");
check("package.json only gained the three AR-5a scripts", diffLines("package.json", "-").length === 0 && pkgAdded.length === 3 && pkgAdded.every((line) => /"(check:)?agent-runtime(-|:)ar5a(:view)?"/.test(line)), pkgAdded.join(" | "));
const changed = new Set<string>();
for (const line of git("diff", "--name-only", AR5A_BASE, AR5A_END).split("\n")) if (line.trim()) changed.add(line.trim());
const allow = new Set([...AR5A_PATHS, PAGE, "package.json", AR5_CHECK, ...EARLIER]);
const unexpected = [...changed].filter((rel) => !allow.has(rel));
check("the diff stays inside the AR-5a files, the agent-runtime page, package scripts, the AR-5 check pin, and the earlier check allowlists", unexpected.length === 0, unexpected.join(", "));
const protectedHits = [...changed].filter((rel) => rel !== AR5_CHECK).filter((rel) => /^src\/lib\/level4\//.test(rel) || /^hw\/scp4d\/rtl\//.test(rel) || /roe|misdiagnos|global-snapshot|\/global\//i.test(rel)
  || (/^fixtures\//.test(rel) && !/^fixtures\/capability\/ar-5a(-prereg|-calibration)?\.json$/.test(rel)) || /VirtualSilicon|virtual-silicon\/|LicensingNotice|ProofToPilot|AgentRuntimeSection|AgentRuntimeAR[2345]a?Section\.tsx$|agent-runtime-ar[12345]a?-data|-ar[12345]\.ts$|-ar3a\.ts$/.test(rel) && !/ar5a/i.test(rel) || rel === "README.md");
check("protected paths untouched: Level 4, ROE, Global Misdiagnosis, 4D-SCP RTL, every earlier fixture (AR-5 included), V0-V1.4, AR-1 to AR-5 engines and sections (only the declared AR-5 check pin), licensing, README", protectedHits.length === 0, protectedHits.join(", "));
const walk = (dir: string): string[] => readdirSync(join(root, dir)).flatMap((name) => { const rel = `${dir}/${name}`; return statSync(join(root, rel)).isDirectory() ? walk(rel) : [rel]; });
const routes = (list: string[]) => list.filter((rel) => /^src\/app\/.*page\.tsx$/.test(rel)).sort().join(",");
const appChanged = [...changed].filter((rel) => rel.startsWith("src/app/"));
check("routes: none added, deleted, or renamed; the only src/app change is the agent-runtime page",
  routes(git("ls-tree", "-r", "--name-only", AR5A_BASE, "src/app").split("\n")) === routes(walk("src/app")) && appChanged.join(",") === PAGE && !git("diff", "--name-status", "-M", AR5A_BASE, AR5A_END, "--", "src/app").split("\n").some((line) => /^(R|D|A)/.test(line)));

console.log(`${failures === 0 ? "PASS" : "FAIL"} check-agent-runtime-ar5a (${count} checks)`);
if (failures > 0) process.exit(1);
