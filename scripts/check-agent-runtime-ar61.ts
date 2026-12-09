/**
 * check:agent-runtime-ar6.1 — AR-6.1 Autonomous Reasoning and Decision Evaluation.
 * Proves the AR-6.1 preregistration was sealed and committed before P0 (calibration), P0 before P1, and P1 (with both
 * durable snapshots) before P2; that the sealed code is unchanged since the seal; that the tetrahedral chooser, the AR-6
 * platform files and every Level 4 file are byte-identical to the base commit; that the test sizes are unseen (parameter
 * hashes vs every earlier AR-5 / AR-5a / AR-6 suite and fixture) and every input is fresh (reference hashes: P1 vs P2 vs
 * earlier fixtures); that every recorded output hash equals the independent reference recomputed here from the seeds; that
 * every cost follows from its recorded phases and every fixed cost is counted; that the constants re-derive from every
 * calibration; that every decision re-derives from its recorded inputs (the complete arm's route through the unchanged
 * chooser; decideAR5 for memory-only and adaptation-only), memory-only's recall is frozen, and every ROE decision
 * re-derives through roe.ts; that the durable snapshots re-load to exactly the ids P2 admitted; that the work-unit flows
 * recompute; and that totals, CIs, restart survival and the verdict recompute from the recorded raw trials.
 * Timings are NOT re-measured. Run: npm run check:agent-runtime-ar6.1
 */
import { execFileSync } from "node:child_process";
import { existsSync, readFileSync, readdirSync, statSync } from "node:fs";
import { join } from "node:path";
import { AR61_CALIBRATION_COMMIT, AR61_P1_COMMIT, AR61_RUN_COMMIT, AR61_SEAL_COMMIT } from "../src/lib/capability/engine/agent-runtime/commits-ar61";
import { AR61_BASE_COMMIT, AR61_CALIBRATION_PATH, AR61_DURABLE_COMPLETE_SNAPSHOT_PATH, AR61_DURABLE_MEMORY_SNAPSHOT_PATH, AR61_FIXTURE_PATH, AR61_P1_PATH, AR61_PREREG_PATH, PRIOR_FIXTURES_AR61, REUSED_FILES_AR61, SEALED_FILES_AR61, SYSTEMS_AR61, evaluateAR61, level4TreeAR61, preregistrationCoreAR61, type ProcessDataAR61, type RoundAR61, type TrialAR61 } from "../src/lib/capability/engine/agent-runtime/demo-ar61";
import { LEVEL4_IMPORTED_AR6 } from "../src/lib/capability/engine/agent-runtime/demo-ar6";
import { routeAR61 } from "../src/lib/capability/engine/agent-runtime/routing-ar61";
import { loadDurableAR6, type DurableFileAR6 } from "../src/lib/capability/engine/agent-runtime/durable-ar6";
import { recordIdAR6 } from "../src/lib/capability/engine/agent-runtime/agents-ar6";
import { roeCompareAR6, roeRecheckAR6 } from "../src/lib/capability/engine/agent-runtime/roe-adapter-ar6";
import { ALLOCATIONS_AR5, coreSecondsOfPhasesAR5, costOfPhasesAR5, wallOfPhasesAR5, type AllocationIdAR5 } from "../src/lib/capability/engine/agent-runtime/dispatch-ar5";
import { inputsFor, referenceOutput, sha256Bytes, splitmix32, unitsOf } from "../src/lib/capability/engine/agent-runtime/kernels-ar5";
import { decideAR5, deriveConstantsAR5, encodeOutcomeAR5, type CalibrationMedianAR5, type ConstantsAR5 } from "../src/lib/capability/engine/agent-runtime/policy-ar5";
import { CALIBRATION_SEEDS_AR5, SMOKE_SEEDS_AR5, TEST_SEEDS_AR5, type JobAR5 } from "../src/lib/capability/engine/agent-runtime/suite-ar5";
import { CALIBRATION_SEEDS_AR5A, SMOKE_SEEDS_AR5A, TEST_SEEDS_AR5A } from "../src/lib/capability/engine/agent-runtime/suite-ar5a";
import { CALIBRATION_SEEDS_AR6, SMOKE_SEEDS_AR6, TEST_SEEDS_AR6 } from "../src/lib/capability/engine/agent-runtime/suite-ar6";
import { BOOTSTRAP_RESAMPLES_AR61, BOOTSTRAP_SEED_P2_ADAPT_AR61, BOOTSTRAP_SEED_P2_MEMORY_AR61, BOOTSTRAP_SEED_TOTAL_ADAPT_AR61, BOOTSTRAP_SEED_TOTAL_MEMORY_AR61, CALIBRATION_JOBS_AR61, CALIBRATION_SEEDS_AR61, ORDER_SEED_AR61, ROUNDS_PER_PROCESS_AR61, SMOKE_SEEDS_AR61, TAKEN_NUMBERS_AR61, TEST_SEEDS_AR61, TEST_SPECS_AR61, WARMUP_ROUNDS_AR61, globalRoundAR61, testJobsForGlobalRoundAR61 } from "../src/lib/capability/engine/agent-runtime/suite-ar61";
import { FRESH_SEEDS_AR4 } from "../src/lib/capability/engine/agent-runtime/suite-ar4";
import { FRESH_SEEDS_AR3A } from "../src/lib/capability/engine/agent-runtime/suite-ar3a";
import { FRESH_SEEDS_AR3 } from "../src/lib/capability/engine/agent-runtime/suite-ar3";
import { FRESH_SEEDS_AR2 } from "../src/lib/capability/engine/agent-runtime/suite-ar2";
import { FRESH_SEEDS_V14 } from "../src/lib/capability/engine/virtual-silicon/suite-v14";
import { AR61_VIEW_PATH, ar61ViewFile } from "../src/lib/capability/engine/agent-runtime/view-ar61";
import { seal, sha256Text, stableJson } from "../src/lib/capability/engine/hash";
import { AR1_PATHS, AR1_ROUTE } from "./agent-runtime-paths";
import { AR2_PATHS } from "./agent-runtime-ar2-paths";
import { AR3_PATHS } from "./agent-runtime-ar3-paths";
import { AR3A_PATHS } from "./agent-runtime-ar3a-paths";
import { AR4_PATHS } from "./agent-runtime-ar4-paths";
import { AR5_PATHS } from "./agent-runtime-ar5-paths";
import { AR5A_PATHS } from "./agent-runtime-ar5a-paths";
import { AR6_PATHS } from "./agent-runtime-ar6-paths";
import { AR6_1_PATHS, AR6_1_GUARD_EDITS } from "./agent-runtime-ar61-paths";

const root = join(import.meta.dirname, "..");
const read = (rel: string) => readFileSync(join(root, rel), "utf8");
const git = (...args: string[]) => execFileSync("git", args, { cwd: root, encoding: "utf8", maxBuffer: 1 << 30 });
const BASE = AR61_BASE_COMMIT;
const AR61_END = "bf933022fc4d33ed30804b39229d0d197a5273c3"; // AR-6.1 range end (its head): later AR-6.1a amendment commits are checked by check:agent-runtime-ar6.1a
const PAGE = AR1_ROUTE;
const SECTION = "src/components/capability/AgentRuntimeAR61Section.tsx";
let failures = 0;
let count = 0;
function check(name: string, ok: boolean, detail = "") {
  count += 1;
  if (!ok) failures += 1;
  console.log(`${ok ? "PASS" : "FAIL"} ${name}${!ok && detail ? ` — ${detail}` : ""}`);
}
const addedBy = (rel: string) => git("log", "--diff-filter=A", "--format=%H", "--", rel).trim().split("\n").filter(Boolean);
const isAncestor = (a: string, b: string) => { try { git("merge-base", "--is-ancestor", a, b); return true; } catch { return false; } };
const reseal = (text: string, field: string) => { const body = JSON.parse(text) as Record<string, unknown>; const hash = body[field]; delete body[field]; const s = seal(body, field); return s.text === text && s.hash === hash; };
const median = (values: number[]) => { const s = [...values].sort((a, b) => a - b); const m = Math.floor(s.length / 2); return s.length % 2 === 1 ? s[m]! : (s[m - 1]! + s[m]!) / 2; };
const sum = (xs: readonly number[]) => xs.reduce((a, b) => a + b, 0);
const ARMS = ["complete", "memory-only"] as const;
type Arm = (typeof ARMS)[number];

type Launch = { phase: string; envKeys: string[]; tmpdir: string; exitCode: number | null; childPid: number; childAliveAfterExit: boolean; tmpRemoved: boolean };
type Start = { phase: string; pid: number; envKeys: string[]; sentinelPresent: boolean; liveWorkers: number };
type Cal = { trials: TrialAR61[]; medians: CalibrationMedianAR5[]; constants: ConstantsAR5; fitNs: number; learningCost: number; references: { job: string; referenceSha256: string }[]; allVerified: boolean };
type LoadRaw = { cost: number; ns: number; fileSha256: string | null; fileAccepted: boolean; calibrationAccepted: boolean; admittedIds: string[]; rejected: unknown[] };
type RawProcess = {
  start: Start; trials: TrialAR61[]; rounds: RoundAR61[]; references: Record<string, string>; memory_budget_bytes: number; anchors: { tLo: number; tHi: number };
  load: Record<Arm, LoadRaw>; fallback: Record<Arm, unknown>; adaptive_calibration: Cal; last_persist: Record<Arm, { fileSha256: string } | null>;
  probes: { allRefused: boolean; durable: Record<string, { refused: boolean }>; ar5a: Record<string, { refused: boolean }>; routing: Record<string, { refused: boolean }> } | null; live_workers_after: number;
};
type P0 = { calibration_sha256: string; preregistrationHash: string; preregistration_file_sha256: string; calibration_body_sha256: string; launch: Launch; start: Start; live_workers_after: number; calibration: { trials: TrialAR61[]; medians: CalibrationMedianAR5[]; constants: ConstantsAR5; fit_ns: number; learning_cost: number; references: { job: string; referenceSha256: string }[]; all_verified: boolean } & Record<string, unknown>; durable_initial: Record<Arm, { cost: number; ns: number; fileSha256: string }> };
type P1File = RawProcess & { fixture_sha256: string; preregistrationHash: string; calibration_sha256: string; launch: Launch; durable_after_p1: Record<Arm, { sha256: string; bytes: number }> };
type Fixture = Record<string, unknown> & { fixture_sha256: string; preregistrationHash: string; preregistration_file_sha256: string; calibration_sha256: string; calibration_file_sha256: string; p1_fixture_sha256: string; p1_file_sha256: string; durable_snapshot_sha256: Record<Arm, string>; launches: { p0: Launch; p1: Launch; p2: Launch }; p2: RawProcess; evaluation: ReturnType<typeof evaluateAR61>; verdict: string; power: string; acquisition_gate: string; scp_stub: { label: string; called: boolean; integrated: boolean }; level4_writes: boolean; phi: boolean; clinical_claims: boolean };

const SNAP: Record<Arm, string> = { complete: AR61_DURABLE_COMPLETE_SNAPSHOT_PATH, "memory-only": AR61_DURABLE_MEMORY_SNAPSHOT_PATH };
const preregText = read(AR61_PREREG_PATH), calText = read(AR61_CALIBRATION_PATH), p1Text = read(AR61_P1_PATH), fixtureText = read(AR61_FIXTURE_PATH);
const snapText: Record<Arm, string> = { complete: read(SNAP.complete), "memory-only": read(SNAP["memory-only"]) };
const p = JSON.parse(preregText) as Record<string, unknown> & { preregistrationHash: string; runtime: { code_sha256: Record<string, string> }; pre_seal_smoke_tests: string; level4_guard: { tree_at_seal: { files: number; sha256: string } }; routing_option: { anchors: { tLo: number; tHi: number } } };
const c = JSON.parse(calText) as P0;
const p1 = JSON.parse(p1Text) as P1File;
const f = JSON.parse(fixtureText) as Fixture;
const p2 = f.p2;

// 1. Order: seal -> P0 -> P1 (+ two durable snapshots) -> P2
const pa = addedBy(AR61_PREREG_PATH), ca = addedBy(AR61_CALIBRATION_PATH), p1a = addedBy(AR61_P1_PATH), fa = addedBy(AR61_FIXTURE_PATH);
check("added once each: the preregistration by the seal commit, the P0 calibration by the calibration commit, the P1 fixture and both durable snapshots by the P1 commit, the fixture by the P2 commit",
  pa.join() === AR61_SEAL_COMMIT && ca.join() === AR61_CALIBRATION_COMMIT && p1a.join() === AR61_P1_COMMIT && ARMS.every((a) => addedBy(SNAP[a]).join() === AR61_P1_COMMIT) && fa.join() === AR61_RUN_COMMIT, `${pa} / ${ca} / ${p1a} / ${fa}`);
const namesBetween = (a: string, b: string) => git("diff", "--name-only", a, b).trim().split("\n").filter(Boolean).sort().join(",");
check("commit order: base -> seal -> calibration -> P1 -> P2; each run commit adds only its own artifacts",
  isAncestor(BASE, AR61_SEAL_COMMIT) && isAncestor(AR61_SEAL_COMMIT, AR61_CALIBRATION_COMMIT) && isAncestor(AR61_CALIBRATION_COMMIT, AR61_P1_COMMIT) && isAncestor(AR61_P1_COMMIT, AR61_RUN_COMMIT)
  && namesBetween(AR61_SEAL_COMMIT, AR61_CALIBRATION_COMMIT) === AR61_CALIBRATION_PATH && namesBetween(AR61_CALIBRATION_COMMIT, AR61_P1_COMMIT) === [SNAP.complete, SNAP["memory-only"], AR61_P1_PATH].sort().join(",") && namesBetween(AR61_P1_COMMIT, AR61_RUN_COMMIT) === AR61_FIXTURE_PATH);
check("every AR-6.1 artifact is byte-identical to its commit",
  preregText === git("show", `${AR61_SEAL_COMMIT}:${AR61_PREREG_PATH}`) && calText === git("show", `${AR61_CALIBRATION_COMMIT}:${AR61_CALIBRATION_PATH}`) && p1Text === git("show", `${AR61_P1_COMMIT}:${AR61_P1_PATH}`)
  && ARMS.every((a) => snapText[a] === git("show", `${AR61_P1_COMMIT}:${SNAP[a]}`)) && fixtureText === git("show", `${AR61_RUN_COMMIT}:${AR61_FIXTURE_PATH}`));
check("all hashes recompute and chain (calibration cites the preregistration; P1 cites both; the fixture cites all three and both durable snapshots)",
  reseal(preregText, "preregistrationHash") && reseal(calText, "calibration_sha256") && reseal(p1Text, "fixture_sha256") && reseal(fixtureText, "fixture_sha256")
  && c.preregistrationHash === p.preregistrationHash && c.preregistration_file_sha256 === sha256Text(preregText) && p1.preregistrationHash === p.preregistrationHash && p1.calibration_sha256 === c.calibration_sha256
  && f.preregistrationHash === p.preregistrationHash && f.preregistration_file_sha256 === sha256Text(preregText) && f.calibration_sha256 === c.calibration_sha256 && f.calibration_file_sha256 === sha256Text(calText)
  && f.p1_fixture_sha256 === p1.fixture_sha256 && f.p1_file_sha256 === sha256Text(p1Text) && ARMS.every((a) => f.durable_snapshot_sha256[a] === sha256Text(snapText[a]) && p1.durable_after_p1[a].sha256 === sha256Text(snapText[a]))
  && c.calibration_body_sha256 === sha256Text(stableJson(c.calibration)));
check("the preregistration carries no AR-6.1 result and has a written smoke disclosure (with the disclosed pre-seal adapter changes)",
  !/"(trials|medians|evaluation|learning_cost|totals)"\s*:/.test(preregText) && p.pre_seal_smoke_tests !== "TBD" && /ADAPTER CHANGE \(before -> after\)/.test(p.pre_seal_smoke_tests));

// 2. Sealed code unchanged; preregistered fields equal the code
const sealedNow = Object.fromEntries([...SEALED_FILES_AR61, ...REUSED_FILES_AR61, ...LEVEL4_IMPORTED_AR6].map((rel) => [rel, sha256Text(read(rel))]));
check(`the ${SEALED_FILES_AR61.length} sealed AR-6.1 files, the ${REUSED_FILES_AR61.length} reused files (tetrahedral chooser, AR-6, AR-5a, AR-5) and the ${LEVEL4_IMPORTED_AR6.length} Level 4 files ROE loads hash as at the seal, and are unchanged at every AR-6.1 commit`,
  stableJson(sealedNow) === stableJson(p.runtime.code_sha256) && [AR61_CALIBRATION_COMMIT, AR61_P1_COMMIT, AR61_RUN_COMMIT].every((commit) => SEALED_FILES_AR61.every((rel) => git("show", `${commit}:${rel}`) === read(rel))));
const core = preregistrationCoreAR61(root) as Record<string, unknown>;
check("every preregistered rule, condition, suite, seed, derivation, anchor and round count equals what the sealed code declares (and recomputes from the pinned AR-6 fixtures)", Object.entries(core).every(([k, v]) => stableJson(v) === stableJson(p[k])), Object.entries(core).filter(([k, v]) => stableJson(v) !== stableJson(p[k])).map(([k]) => k).join(","));
check("the tetrahedral depth chooser (selectInitialDepth / adjustDepth) is byte-identical to the base commit and is imported, not copied",
  read("src/lib/capability/engine/tetrahedral/adaptive.ts") === git("show", `${BASE}:src/lib/capability/engine/tetrahedral/adaptive.ts`)
  && /import \{ adjustDepth, selectInitialDepth[^}]*\} from "\.\.\/tetrahedral\/adaptive"/.test(read("src/lib/capability/engine/agent-runtime/routing-ar61.ts")) && !/function (selectInitialDepth|adjustDepth)\b/.test(read("src/lib/capability/engine/agent-runtime/routing-ar61.ts")));

// 3. Level 4 guard and ROE
const L4 = "src/lib/level4";
const level4Changed = `${git("diff", "--name-only", BASE, "--", L4)}${git("ls-files", "--others", "--exclude-standard", "--", L4)}`.trim();
const tree = level4TreeAR61(root);
const baseTree = git("ls-tree", "-r", BASE, "--", L4).trim().split("\n").filter(Boolean);
const workTree = baseTree.every((line) => { const [, , sha, rel] = line.split(/\s+/); return git("hash-object", join(root, rel!)).trim() === sha; });
check(`Level 4 guard: every one of the ${baseTree.length} ${L4} files is byte-identical to the base commit ${BASE.slice(0, 8)} (no change, no new file, at every AR-6.1 commit); tree hash equals the seal's`,
  level4Changed === "" && workTree && tree.files === baseTree.length && tree.sha256 === p.level4_guard.tree_at_seal.sha256
  && [AR61_SEAL_COMMIT, AR61_CALIBRATION_COMMIT, AR61_P1_COMMIT, AR61_RUN_COMMIT, "HEAD"].every((commit) => git("diff", "--name-only", BASE, commit, "--", L4).trim() === ""), level4Changed);
check("ROE is imported read-only through the unchanged AR-6 adapter", LEVEL4_IMPORTED_AR6.every((rel) => read(rel) === git("show", `${BASE}:${rel}`)) && read("src/lib/capability/engine/agent-runtime/roe-adapter-ar6.ts") === git("show", `${BASE}:src/lib/capability/engine/agent-runtime/roe-adapter-ar6.ts`));

// 4. Seeds
const allSeeds = [...TEST_SEEDS_AR61, ...CALIBRATION_SEEDS_AR61, ...SMOKE_SEEDS_AR61];
const earlier = new Set([...TEST_SEEDS_AR6, ...CALIBRATION_SEEDS_AR6, ...SMOKE_SEEDS_AR6, ...TEST_SEEDS_AR5A, ...CALIBRATION_SEEDS_AR5A, ...SMOKE_SEEDS_AR5A, ...TEST_SEEDS_AR5, ...CALIBRATION_SEEDS_AR5, ...SMOKE_SEEDS_AR5, ...FRESH_SEEDS_AR4, ...FRESH_SEEDS_AR3A, ...FRESH_SEEDS_AR3, ...FRESH_SEEDS_AR2, ...FRESH_SEEDS_V14]);
const SEED_RE = "(^|[^0-9.])32(12|13|14|15)[0-9]{4}([^0-9]|$)";
const baseHits = new Set(((() => { try { return git("grep", "-h", "-o", "-E", SEED_RE, BASE, "--", "."); } catch { return ""; } })().match(/32(12|13|14|15)[0-9]{4}/g) ?? []).map(Number));
const histHits = new Set((git("log", BASE, "-p", "--format=", "-G", SEED_RE).match(/(?<![0-9.])32(?:12|13|14|15)[0-9]{4}(?![0-9])/g) ?? []).map(Number));
const taken = new Set(TAKEN_NUMBERS_AR61);
check(`seeds: ${TEST_SEEDS_AR61.length} test (3212…, 3215…), ${CALIBRATION_SEEDS_AR61.length} calibration (3213…), ${SMOKE_SEEDS_AR61.length} smoke (3214…); all unique, none used by AR-2 to AR-6 or V1.4, none equal to any of the ${taken.size} 3212-3215xxxx numbers already in the repository or its history at the base (all listed as taken)`,
  new Set(allSeeds).size === allSeeds.length && allSeeds.every((s) => !earlier.has(s) && !taken.has(s) && /^321[2-5]/.test(String(s))) && [...baseHits, ...histHits].every((n) => taken.has(n)), [...baseHits, ...histHits].filter((n) => !taken.has(n)).join(","));

// 5. Unseen, outputs vs independent references
const unseen = (p.unseen as { verification_at_seal: { allUnseen: boolean; distinct: boolean; tests: unknown[] } }).verification_at_seal;
check(`unseen sizes: all ${TEST_SPECS_AR61.length} test sizes (six families) have parameter hashes absent from every AR-5 / AR-5a / AR-6 suite and from the ${PRIOR_FIXTURES_AR61.length} earlier fixtures (recomputed via the preregistration core), none equals a calibration size`, unseen.allUnseen && unseen.distinct && unseen.tests.length === 13);
const refOf = (job: JobAR5) => sha256Bytes(referenceOutput(job.params, job.seeds, inputsFor(job.params, job.seeds)));
const testRefs: Record<string, string> = {};
for (const proc of [1, 2] as const) for (let r = 0; r < WARMUP_ROUNDS_AR61 + ROUNDS_PER_PROCESS_AR61; r += 1) { const g = globalRoundAR61(proc, r); for (const job of testJobsForGlobalRoundAR61(g)) testRefs[`${g}|${job.id}`] = refOf(job); }
const calRefs = Object.fromEntries(CALIBRATION_JOBS_AR61.map((job) => [job.id, refOf(job)]));
const cals = [{ name: "P0", trials: c.calibration.trials, refs: c.calibration.references }, { name: "P1 adaptation-only", trials: p1.adaptive_calibration.trials, refs: p1.adaptive_calibration.references }, { name: "P2 adaptation-only", trials: p2.adaptive_calibration.trials, refs: p2.adaptive_calibration.references }];
check(`the reference output hashes recompute from the seeds for all ${Object.keys(testRefs).length} test instances and the ${CALIBRATION_JOBS_AR61.length} calibration jobs, and equal the recorded ones`,
  stableJson(testRefs) === stableJson({ ...p1.references, ...p2.references }) && cals.every((x) => x.refs.length === CALIBRATION_JOBS_AR61.length && x.refs.every((r) => calRefs[r.job] === r.referenceSha256)));
const p1Refs = new Set(Object.values(p1.references)), p2Refs = Object.values(p2.references);
const priorText = PRIOR_FIXTURES_AR61.map((rel) => read(rel)).join("\n");
const allRefs = [...new Set(Object.values(testRefs))];
check(`fresh inputs: all ${allRefs.length} test instances distinct; no P2 instance equals a P1 instance; none of them occurs in any earlier AR-5 / AR-5a / AR-6 fixture`,
  allRefs.length === Object.keys(testRefs).length && p2Refs.every((r) => !p1Refs.has(r)) && allRefs.every((r) => !priorText.includes(r)));
const testTrials = [...p1.trials, ...p2.trials];
check(`every one of ${testTrials.length + sum(cals.map((x) => x.trials.length))} recorded trials completed and its delivered output hash equals its instance's reference (bit-exact)`,
  cals.every((x) => x.trials.every((t) => t.ok && t.verified && t.outputSha256 === calRefs[t.job])) && testTrials.every((t) => t.ok && t.verified && t.outputSha256 === testRefs[`${t.globalRound}|${t.job}`]));

// 6. Costs
const heldOf = (id: string) => ALLOCATIONS_AR5.find((a) => a.id === id)!.held;
const allTrials = [...testTrials, ...cals.flatMap((x) => x.trials)];
check("every trial's cost, wall-clock and core-seconds recompute from its recorded phases and allocation (AR-5 price formula)",
  allTrials.every((t) => t.held === heldOf(t.allocation) && t.cost === costOfPhasesAR5(t.phases, t.held) && t.wall === wallOfPhasesAR5(t.phases) && t.coreSeconds === coreSecondsOfPhasesAR5(t.phases, t.held)));
check("every trial left no worker alive; every killed worker attempt was retried and charged (an inline run that exceeds its bound cannot be killed or retried: it finishes, is verified, and is charged as run)", allTrials.every((t) => t.liveWorkersAfter === 0 && (t.attempts[t.attempts.length - 1]!.outcome === "ok" || (t.allocation === "inline" && t.attempts.length === 1 && t.attempts[0]!.outcome === "inline-overrun")) && (t.attempts.length === 1) === (t.phases.failedAttempts === 0)) && c.live_workers_after === 0 && p1.live_workers_after === 0 && p2.live_workers_after === 0);
const persists = [...p1.rounds, ...p2.rounds].filter((r) => r.stage === "measured");
const durableMeasured = testTrials.filter((t) => (t.system === "complete" || t.system === "memory-only") && t.stage === "measured");
check(`every cost is counted: P0 calibration ${c.calibration.learning_cost.toFixed(4)} charged to both durable arms, each arm's initial persist, loads (both processes) and per-round persists (${persists.length} rounds x 2 files), every decision, recall, audit, delegation, ROE and write phase; adaptation-only's calibration in each process; no fallback recalibration occurred`,
  ARMS.every((a) => c.durable_initial[a].cost === (c.durable_initial[a].ns * 1.125) / 1e9 && [p1, p2].every((x) => x.load[a].cost === (x.load[a].ns * 1.125) / 1e9 && x.fallback[a] === null) && persists.every((r) => r.persist[a] !== null && r.persist[a]!.cost === (r.persist[a]!.ns * 1.125) / 1e9))
  && durableMeasured.every((t) => t.phases.memoryWrite > 0 && t.phases.decision > 0 && t.phases.memoryRead > 0)
  && stableJson(f.evaluation.fixed) === stableJson({ p1: { complete: c.calibration.learning_cost + c.durable_initial.complete.cost + p1.load.complete.cost, "memory-only": c.calibration.learning_cost + c.durable_initial["memory-only"].cost + p1.load["memory-only"].cost, "adaptation-only": p1.adaptive_calibration.learningCost }, p2: { complete: p2.load.complete.cost, "memory-only": p2.load["memory-only"].cost, "adaptation-only": p2.adaptive_calibration.learningCost } }));

// 7. Calibrations -> constants
const mediansOf = (trials: TrialAR61[]): CalibrationMedianAR5[] => CALIBRATION_JOBS_AR61.flatMap((job) => ALLOCATIONS_AR5.map((a) => { const rows = trials.filter((t) => t.stage === "calibration" && t.job === job.id && t.allocation === a.id); return { job: job.id, params: job.params, allocation: a.id, medianCost: median(rows.map((t) => t.cost)), medianWall: median(rows.map((t) => t.wall)), medianPeakRss: median(rows.map((t) => t.peakRssBytes)) }; }));
const calOk = (trials: TrialAR61[], medians: CalibrationMedianAR5[], constants: ConstantsAR5, cost: number, fitNs: number) => stableJson(mediansOf(trials)) === stableJson(medians) && stableJson(deriveConstantsAR5(medians)) === stableJson(constants) && cost === trials.reduce((s, t) => s + t.cost, 0) + (fitNs * (1 + 1 / 8)) / 1e9;
check("three calibrations (P0 for both durable arms; P1 and P2 for adaptation-only): medians, constants and learning cost re-derive by the AR-5 formula",
  calOk(c.calibration.trials, c.calibration.medians, c.calibration.constants, c.calibration.learning_cost, c.calibration.fit_ns) && c.calibration.all_verified
  && [p1, p2].every((x) => calOk(x.adaptive_calibration.trials, x.adaptive_calibration.medians, x.adaptive_calibration.constants, x.adaptive_calibration.learningCost, x.adaptive_calibration.fitNs) && x.adaptive_calibration.allVerified));

// 8. Durable snapshots
const snapLoads = Object.fromEntries(ARMS.map((a) => { const file = JSON.parse(snapText[a]) as DurableFileAR6; return [a, { file, load: loadDurableAR6(join(root, SNAP[a]), { preregistrationHash: p.preregistrationHash, fingerprintSha256: file.machineFingerprint.sha256 }) }]; })) as Record<Arm, { file: DurableFileAR6; load: ReturnType<typeof loadDurableAR6> }>;
check(`both committed durable snapshots re-load (fingerprint from the file): accepted, calibration = P0's, none rejected, exactly the ids P2 admitted (complete ${snapLoads.complete.load.admittedIds.length}, memory-only ${snapLoads["memory-only"].load.admittedIds.length}); their sha equal P1's last persists and P2's loads`,
  ARMS.every((a) => { const s = snapLoads[a]; return s.load.fileAccepted && s.load.rejected.length === 0 && stableJson(s.load.constants) === stableJson(c.calibration.constants) && s.file.calibration.body.calibrationSha256 === c.calibration_body_sha256 && stableJson(s.load.admittedIds) === stableJson(p2.load[a].admittedIds) && p2.load[a].fileSha256 === sha256Text(snapText[a]) && p1.last_persist[a]?.fileSha256 === sha256Text(snapText[a]); }));

// 9. Schedule and decisions
const shuffle = <T,>(items: T[], seed: number) => { const next = splitmix32(seed); const out = items.slice(); for (let i = out.length - 1; i > 0; i -= 1) { const j = next() % (i + 1); const t = out[i]!; out[i] = out[j]!; out[j] = t; } return out; };
const expected = ([1, 2] as const).flatMap((proc) => Array.from({ length: WARMUP_ROUNDS_AR61 + ROUNDS_PER_PROCESS_AR61 }, (_, r) => { const g = globalRoundAR61(proc, r); return shuffle(TEST_SPECS_AR61.flatMap((s) => SYSTEMS_AR61.map((sys) => `${proc}|${g}|${r - WARMUP_ROUNDS_AR61 + 1}|${s.id}|${sys}`)), ORDER_SEED_AR61 + g); }).flat());
check(`schedule: 2 processes x (${WARMUP_ROUNDS_AR61} + ${ROUNDS_PER_PROCESS_AR61}) rounds x 13 jobs x ${SYSTEMS_AR61.length} arms = ${expected.length} trials in exactly the seeded interleaved order`, testTrials.map((t) => `${t.process}|${t.globalRound}|${t.round}|${t.job}|${t.system}`).join(",") === expected.join(","));
const specOf = new Map(TEST_SPECS_AR61.map((s) => [s.id, s]));
const anchors = p.routing_option.anchors;
const routeOk = testTrials.filter((t) => t.system === "complete").every((t) => {
  const pr = t.process === 1 ? p1 : p2;
  const r = routeAR61(specOf.get(t.job)!.params, c.calibration.constants, pr.memory_budget_bytes, t.remembered ?? {}, t.durable!.recallRefused, anchors);
  const { decision: _unusedDecision, ...rest } = r;
  void _unusedDecision;
  return r.choice === t.allocation && stableJson(rest) === stableJson(t.durable!.route) && stableJson(r.decision) === stableJson(t.decision);
});
check("every complete-arm decision re-derives: the unchanged chooser on the adapter inputs recomputed from the recorded remembered costs and integrity refusals (P0 constants, recorded budget) gives the recorded scale, depths, adjust action and allocation", routeOk && stableJson(anchors) === stableJson(p1.anchors) && stableJson(anchors) === stableJson(p2.anchors));
const decideOk = testTrials.filter((t) => t.system === "memory-only" || t.system === "adaptation-only").every((t) => { const pr = t.process === 1 ? p1 : p2; const k = t.system === "memory-only" ? c.calibration.constants : pr.adaptive_calibration.constants; return stableJson(decideAR5(specOf.get(t.job)!.params, k, pr.memory_budget_bytes, t.remembered ?? {})) === stableJson(t.decision) && t.decision!.choice === t.allocation; });
check("every memory-only and adaptation-only decision re-derives with decideAR5 from its recorded remembered costs (P0 constants / the process's own calibration)", decideOk);
const indexOf = new Map(TEST_SPECS_AR61.map((s, i) => [s.id, i]));
const snapCosts = (a: Arm, job: string) => { const m = snapLoads[a].load.memory; const out: Partial<Record<AllocationIdAR5, number[]>> = m.recallInstances(indexOf.get(job)!, 999); return out; };
const mo = testTrials.filter((t) => t.system === "memory-only" && t.stage === "measured");
const isSubsequence = (sub: readonly number[], full: readonly number[]) => { let i = 0; for (const x of full) if (i < sub.length && sub[i] === x) i += 1; return i === sub.length; };
const frozenOk = (t: { remembered: Partial<Record<AllocationIdAR5, number[]>> | null; job: string; round: number }) => { const snap = snapCosts("memory-only", t.job); return Object.entries(t.remembered ?? {}).every(([a, costs]) => isSubsequence(costs!, snap[a as AllocationIdAR5] ?? [])); };
check("memory-only's recall is frozen: empty in every P1 decision (nothing loaded but the calibration); in every P2 decision only costs the committed P1 snapshot admits for that job, in order (the 32-per-job store can evict the oldest loaded receipt as P2 writes, which only removes costs; outcomes written in P2 are never used in P2), and exactly the snapshot's costs in P2 round 1",
  mo.filter((t) => t.process === 1).every((t) => Object.keys(t.remembered ?? {}).length === 0) && mo.filter((t) => t.process === 2).every((t) => frozenOk(t)) && mo.filter((t) => t.process === 2 && t.round === 1).every((t) => stableJson(t.remembered) === stableJson(snapCosts("memory-only", t.job))));
const cp2first = testTrials.filter((t) => t.system === "complete" && t.process === 2 && t.stage === "measured" && t.round === 1);
check("complete's first P2 decision for every job recalls exactly what the committed P1 snapshot admits (restart: only the durable file carries over)", cp2first.length === 13 && cp2first.every((t) => stableJson(t.remembered) === stableJson(snapCosts("complete", t.job))));
const outCost = (t: { phases: object; held: number }) => costOfPhasesAR5({ ...(t.phases as Parameters<typeof costOfPhasesAR5>[0]), memoryWrite: 0 }, t.held);
const roeOk = durableMeasured.every((t) => { const d = t.durable!; const ref = (t.process === 1 ? p1 : p2).references[`${t.globalRound}|${t.job}`]!; const recomputed = roeCompareAR6({ prior: t.decision!.predicted[t.allocation].cost, remembered: (t.remembered ?? {})[t.allocation] ?? [], measured: outCost(t), verified: t.verified && t.outputSha256 === ref, firstAttemptWithinBound: t.ok && t.attempts.length === 1, duplicate: false }); return d.roe !== null && roeRecheckAR6(d.roe) && d.roe.retain === recomputed.retain && d.roe.delta_e === recomputed.delta_e && d.recordId === recordIdAR6(indexOf.get(t.job)!, encodeOutcomeAR5({ job: indexOf.get(t.job)!, allocation: t.allocation, round: t.globalRound, verified: t.verified, cost: outCost(t), outputSha256: t.outputSha256! }), ref.slice(0, 16)) && d.written === (d.roe.retain && d.writeGate === null); });
check(`every one of ${durableMeasured.length} ROE decisions (complete and memory-only) re-derives through roe.ts gatedImprovement; record ids recompute; written iff retained and the write gate passed`, roeOk);

// 10. Flows (div X = 0 measured property) and probes
const flowOk = [...p1.rounds, ...p2.rounds].filter((r) => r.stage === "measured").every((r) => SYSTEMS_AR61.every((s) => { const rows = testTrials.filter((t) => t.process === r.process && t.globalRound === r.globalRound && t.system === s); const exp: Record<string, { inflow: number; outflow: number }> = {}; for (const t of rows) { const e = (exp[t.allocation] ??= { inflow: 0, outflow: 0 }); const u = unitsOf(specOf.get(t.job)!.params); e.inflow += u; if (t.ok && t.verified && t.outputSha256 === testRefs[`${t.globalRound}|${t.job}`]) e.outflow += u; } return stableJson(exp) === stableJson(r.flow[s]); }));
check(`work-unit flows (inflow = dispatched, outflow = verified, per round, arm and allocation) recompute from the trials; divergence max |inflow - outflow| = ${f.evaluation.divergence.maxAbs} (a logged property, not a success criterion)`, flowOk);
const probes = p2.probes!;
check(`probes: AR-6 D1-D9 (${Object.keys(probes.durable).length}), AR-5a P1-P8 (${Object.keys(probes.ar5a).length}) and routing R1-R4 (${Object.keys(probes.routing).length}) all refused`, probes.allRefused && [probes.durable, probes.ar5a, probes.routing].every((g) => Object.values(g).every((x) => x.refused)) && Object.keys(probes.routing).join() === "R1,R2,R3,R4");
check("restart: P0, P1, P2 were separate OS processes with cleared environments; each exited and its TMPDIR was removed; P2 started without P1's sentinel",
  [f.launches.p0, f.launches.p1, f.launches.p2].every((l) => l.exitCode === 0 && l.childAliveAfterExit === false && l.tmpRemoved && l.envKeys.every((k) => ["AR61_PEER_TMP", "AR61_PREREG_HASH", "HOME", "PATH", "TMPDIR", "TSX_TSCONFIG_PATH"].includes(k)))
  && new Set([c.start.pid, p1.start.pid, p2.start.pid]).size === 3 && p2.start.sentinelPresent === false && p2.start.liveWorkers === 0);

// 11. Evaluation recomputes
const pd = (raw: RawProcess, fixed: ProcessDataAR61["fixed"]): ProcessDataAR61 => ({ trials: raw.trials, rounds: raw.rounds, references: raw.references, fixed });
const ev = evaluateAR61({
  p1: pd(p1, f.evaluation.fixed.p1), p2: pd(p2, f.evaluation.fixed.p2), jobs: TEST_SPECS_AR61.map((s) => s.id), rounds: ROUNDS_PER_PROCESS_AR61,
  calibrationsVerified: c.calibration.all_verified && p1.adaptive_calibration.allVerified && p2.adaptive_calibration.allVerified, probesRefused: probes.allRefused,
  restart: Object.fromEntries(ARMS.map((a) => [a, { fileAccepted: p2.load[a].fileAccepted, calibrationAccepted: p2.load[a].calibrationAccepted, loadedSha256: p2.load[a].fileSha256, p1LastPersistSha256: p1.last_persist[a]?.fileSha256 ?? null }])) as Record<Arm, { fileAccepted: boolean; calibrationAccepted: boolean; loadedSha256: string | null; p1LastPersistSha256: string | null }>,
  seeds: { totalMemory: BOOTSTRAP_SEED_TOTAL_MEMORY_AR61, p2Memory: BOOTSTRAP_SEED_P2_MEMORY_AR61, totalAdapt: BOOTSTRAP_SEED_TOTAL_ADAPT_AR61, p2Adapt: BOOTSTRAP_SEED_P2_ADAPT_AR61 }, resamples: BOOTSTRAP_RESAMPLES_AR61,
});
check(`totals, gaps, the four CIs, baseline, restart, routing breakdown, divergence and the verdict (${ev.verdict}) recompute exactly from the recorded raw trials`, stableJson(ev) === stableJson(f.evaluation) && f.verdict === ev.verdict);

// 12. Page, view, boundaries
check("the page data file regenerates byte-identically from the fixtures", read(AR61_VIEW_PATH) === ar61ViewFile(fixtureText, preregText, calText, p1Text));
const section = read(SECTION), page = read(PAGE);
check("the agent-runtime page renders the AR-6.1 section beneath AR-6 with the verdict badge (MET / NOT MET / INSUFFICIENT_EVIDENCE) and the required labels",
  /import \{ AgentRuntimeAR61Section \}/.test(page) && page.indexOf("<AgentRuntimeAR6Section />") < page.indexOf("<AgentRuntimeAR61Section />") && page.indexOf("<AgentRuntimeAR61Section />") > 0
  && /data-ar61-verdict/.test(section) && section.includes("4D-SCP STUB") && section.includes("power needs real board") && section.includes("acquisition gate LOCKED 0 of 5") && section.includes("design hypothesis"));
const tier = String.fromCharCode(76, 97, 121, 101, 114);
const newText = AR6_1_PATHS.filter((rel) => !rel.endsWith(".json") && !AR6_1_GUARD_EDITS.includes(rel)).map((rel) => `${rel}\n${read(rel)}`).join("\n") + preregText;
check(`no '${tier}' wording (any case) in any new AR-6.1 file, the page section, or the preregistration`, !new RegExp(tier, "i").test(newText));
check("fixture boundaries: verdict field, power needs real board, acquisition gate LOCKED (0 of 5), 4D-SCP stub neither called nor integrated, no Level 4 writes, no PHI, no clinical claims",
  f.power === "needs real board" && f.acquisition_gate === "LOCKED (0 of 5)" && f.scp_stub.called === false && f.scp_stub.integrated === false && f.level4_writes === false && f.phi === false && f.clinical_claims === false);

// 13. Immutability and diff scope
const changed = new Set([...git("diff", "--name-only", BASE, AR61_END).split("\n")].filter(Boolean)); // pinned to BASE..AR61_END
const earlierPaths = [...AR1_PATHS, ...AR2_PATHS, ...AR3_PATHS, ...AR3A_PATHS, ...AR4_PATHS, ...AR5_PATHS, ...AR5A_PATHS, ...AR6_PATHS].filter((rel) => rel !== PAGE && !AR6_1_GUARD_EDITS.includes(rel));
check(`AR-1 to AR-6 files are byte-identical to the base (${earlierPaths.length} files; the shared page and the listed guard edits excepted)`, earlierPaths.every((rel) => !changed.has(rel)), earlierPaths.filter((rel) => changed.has(rel)).join(", "));
const vsChanged = [...changed].filter((rel) => /virtual-silicon/.test(rel) && !AR6_1_GUARD_EDITS.includes(rel));
check("V0 to V1.4 (engine, fixtures, components, scripts) untouched except the listed guard edits", vsChanged.length === 0, vsChanged.join(", "));
const allow = new Set([...AR6_1_PATHS, PAGE, "package.json"]);
const unexpected = [...changed].filter((rel) => !allow.has(rel));
check("the diff stays inside the AR-6.1 files, the agent-runtime page, package scripts and the listed guard edits", unexpected.length === 0, unexpected.join(", "));
const protectedHits = [...changed].filter((rel) => /^src\/lib\/level4\//.test(rel) || /^hw\/scp4d\/rtl\//.test(rel) || (/^fixtures\//.test(rel) && !/^fixtures\/capability\/ar-6\.1(-prereg|-calibration|-p1|-durable-complete|-durable-memory-only)?\.json$/.test(rel)) || rel === "README.md" || /LicensingNotice|ProofToPilot/.test(rel));
check("protected paths untouched: Level 4, 4D-SCP RTL, every earlier fixture, licensing, README", protectedHits.length === 0, protectedHits.join(", "));
const walk = (dir: string): string[] => readdirSync(join(root, dir)).flatMap((name) => { const rel = `${dir}/${name}`; return statSync(join(root, rel)).isDirectory() ? walk(rel) : [rel]; });
const routes = (list: string[]) => list.filter((rel) => /^src\/app\/.*page\.tsx$/.test(rel)).sort().join(",");
check("routes: none added, deleted, or renamed; the only src/app change is the agent-runtime page", routes(git("ls-tree", "-r", "--name-only", BASE, "src/app").split("\n")) === routes(walk("src/app")) && [...changed].filter((rel) => rel.startsWith("src/app/")).join(",") === PAGE);
const AR6_CHECK = "scripts/check-agent-runtime-ar6.ts";
const guardLines = (rel: string, sign: "+" | "-") => git("diff", BASE, AR61_END, "--", rel).split("\n").filter((l) => l.startsWith(sign) && !l.startsWith(sign.repeat(3)));
check("the guard edits are additive lines naming only AR-6.1", AR6_1_GUARD_EDITS.filter((rel) => rel !== AR6_CHECK).every((rel) => existsSync(join(root, rel)) && guardLines(rel, "-").length === 0 && guardLines(rel, "+").length >= 1 && guardLines(rel, "+").every((l) => (/AR6_1_PATHS/.test(l) && /AR-6\.1/.test(l)) || /^[+]?seedAllow\.add\("fixtures\/capability\/ar-6\.1[-a-z0-9]*\.json"\); \/\/ agent-runtime AR-6\.1/.test(l))));
check("the AR-6 check only gained the AR6_END pin and pinned its range rules to BASE..AR6_END", guardLines(AR6_CHECK, "+").length === guardLines(AR6_CHECK, "-").length + 2 && guardLines(AR6_CHECK, "+").every((l) => l.includes("AR6_END")) && guardLines(AR6_CHECK, "-").length >= 1);

console.log(`${failures === 0 ? "PASS" : "FAIL"} check-agent-runtime-ar6.1 (${count} checks)`);
if (failures > 0) process.exit(1);
