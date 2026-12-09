/**
 * check:agent-runtime-ar6 — AR-6 Recursive Autonomous Platform.
 * Proves the AR-6 preregistration was sealed and committed before process P0 (calibration), P0 before process P1, and P1
 * (with its durable snapshot) before process P2; that the sealed code is unchanged; that every recorded output hash equals the
 * independent reference recomputed here from the fresh seeds; that every cost follows from its recorded phases; that the
 * constants re-derive from every calibration; that every decision re-derives (the integrated system's by replaying its
 * memory from empty through P1, then from the committed durable snapshot through P2; the adaptive baseline's from empty in
 * each process); that every ROE decision re-derives through src/lib/level4/roe.ts; that the durable snapshot re-loads to the
 * record ids P2 admitted; and that totals, CIs, restart survival and the verdict recompute from the recorded raw trials.
 * Timings are NOT re-measured (`npm run agent-runtime:ar6 -- --remeasure` prints a labelled re-measurement).
 * Also: every src/lib/level4 file is byte-identical to the AR-6 base (a2faaa37); AR-1 to AR-5a and V0-V1.4 are untouched.
 * Run: npm run check:agent-runtime-ar6
 */
import { execFileSync } from "node:child_process";
import { existsSync, readFileSync, readdirSync, statSync } from "node:fs";
import { join } from "node:path";
import { AR6_CALIBRATION_COMMIT, AR6_P1_COMMIT, AR6_RUN_COMMIT, AR6_SEAL_COMMIT } from "../src/lib/capability/engine/agent-runtime/commits-ar6";
import { AR5A_RUN_COMMIT } from "../src/lib/capability/engine/agent-runtime/commits-ar5a";
import { AR5A_FIXTURE_PATH_FOR_AR6, AR5A_FIXTURE_FILE_SHA256_AR6, AR5A_FIXTURE_SHA256_PIN_AR6, AR5A_PREREG_HASH_PIN_AR6, AR6_BASE_COMMIT, AR6_CALIBRATION_PATH, AR6_DURABLE_SNAPSHOT_PATH, AR6_FIXTURE_PATH, AR6_P1_PATH, AR6_PREREG_PATH, LEVEL4_IMPORTED_AR6, NON_RECURSIVE_AR6, SEALED_FILES_AR6, SYSTEMS_AR6, deriveRoundsAR6, evaluateAR6, level4TreeAR6, preregistrationCoreAR6, type ProcessDataAR6, type RoundAR6, type TrialAR6 } from "../src/lib/capability/engine/agent-runtime/demo-ar6";
import { SEALED_FILES_AR5A } from "../src/lib/capability/engine/agent-runtime/demo-ar5a";
import { SEALED_FILES_AR5 } from "../src/lib/capability/engine/agent-runtime/demo-ar5";
import { DURABLE_FILE_AR6, loadDurableAR6, type DurableFileAR6 } from "../src/lib/capability/engine/agent-runtime/durable-ar6";
import { admittedRecordIdsAR6, experienceWriteGateAR6, recordIdAR6, MAPPING_AR6 } from "../src/lib/capability/engine/agent-runtime/agents-ar6";
import { roeCompareAR6, roeRecheckAR6, type RoeDecisionAR6 } from "../src/lib/capability/engine/agent-runtime/roe-adapter-ar6";
import { ALLOCATIONS_AR5, coreSecondsOfPhasesAR5, costOfPhasesAR5, wallOfPhasesAR5, type AllocationIdAR5 } from "../src/lib/capability/engine/agent-runtime/dispatch-ar5";
import { inputsFor, referenceOutput, sha256Bytes, splitmix32 } from "../src/lib/capability/engine/agent-runtime/kernels-ar5";
import { InstanceOutcomeMemoryAR5A } from "../src/lib/capability/engine/agent-runtime/memory-ar5a";
import { decideAR5, deriveConstantsAR5, encodeOutcomeAR5, type CalibrationMedianAR5, type ConstantsAR5 } from "../src/lib/capability/engine/agent-runtime/policy-ar5";
import { CALIBRATION_SEEDS_AR5, SMOKE_SEEDS_AR5, TEST_SEEDS_AR5, TEST_SPECS_AR5, type JobAR5 } from "../src/lib/capability/engine/agent-runtime/suite-ar5";
import { CALIBRATION_SEEDS_AR5A, SMOKE_SEEDS_AR5A, TEST_SEEDS_AR5A } from "../src/lib/capability/engine/agent-runtime/suite-ar5a";
import { BOOTSTRAP_RESAMPLES_AR6, BOOTSTRAP_SEED_P2_AR6, BOOTSTRAP_SEED_TOTAL_AR6, CALIBRATION_JOBS_AR6, CALIBRATION_SEEDS_AR6, ORDER_SEED_AR6, PROCESSES_AR6, ROUNDS_PER_PROCESS_AR6, SMOKE_SEEDS_AR6, TAKEN_NUMBERS_AR6, TEST_SEEDS_AR6, WARMUP_ROUNDS_AR6, globalRoundAR6, testJobsForGlobalRoundAR6 } from "../src/lib/capability/engine/agent-runtime/suite-ar6";
import { FRESH_SEEDS_AR4 } from "../src/lib/capability/engine/agent-runtime/suite-ar4";
import { FRESH_SEEDS_AR3A } from "../src/lib/capability/engine/agent-runtime/suite-ar3a";
import { FRESH_SEEDS_AR3 } from "../src/lib/capability/engine/agent-runtime/suite-ar3";
import { FRESH_SEEDS_AR2 } from "../src/lib/capability/engine/agent-runtime/suite-ar2";
import { AR6_VIEW_PATH, ar6ViewFile } from "../src/lib/capability/engine/agent-runtime/view-ar6";
import { MeterAR3 } from "../src/lib/capability/engine/agent-runtime/ledger-ar3";
import { seal, sha256Text, stableJson } from "../src/lib/capability/engine/hash";
import { FRESH_SEEDS_V14 } from "../src/lib/capability/engine/virtual-silicon/suite-v14";
import { AR1_PATHS, AR1_ROUTE } from "./agent-runtime-paths";
import { AR2_PATHS } from "./agent-runtime-ar2-paths";
import { AR3_PATHS } from "./agent-runtime-ar3-paths";
import { AR3A_PATHS } from "./agent-runtime-ar3a-paths";
import { AR4_PATHS } from "./agent-runtime-ar4-paths";
import { AR5_PATHS } from "./agent-runtime-ar5-paths";
import { AR5A_PATHS } from "./agent-runtime-ar5a-paths";
import { AR6_PATHS } from "./agent-runtime-ar6-paths";

const root = join(import.meta.dirname, "..");
const read = (rel: string) => readFileSync(join(root, rel), "utf8");
const git = (...args: string[]) => execFileSync("git", args, { cwd: root, encoding: "utf8", maxBuffer: 1 << 30 });
const BASE = AR6_BASE_COMMIT;
/** Pinned at AR-6.1: the AR-6 merge (#105); AR-6's own diff is BASE..AR6_END so later milestones do not disturb it. */
const AR6_END = "681d9cefa1419fa5f3f27fbcb8d45b94720a9aef";
const PAGE = AR1_ROUTE;
const SECTION = "src/components/capability/AgentRuntimeAR6Section.tsx";
const AR5A_CHECK = "scripts/check-agent-runtime-ar5a.ts";
let failures = 0;
let count = 0;
function check(name: string, ok: boolean, detail = "") {
  count += 1;
  if (!ok) failures += 1;
  console.log(`${ok ? "PASS" : "FAIL"} ${name}${!ok && detail ? ` — ${detail}` : ""}`);
}
const diffLines = (rel: string, sign: "+" | "-") => git("diff", BASE, AR6_END, "--", rel).split("\n").filter((line) => line.startsWith(sign) && !line.startsWith(sign.repeat(3)));
const addedBy = (rel: string) => git("log", "--diff-filter=A", "--format=%H", "--", rel).trim().split("\n").filter(Boolean);
const isAncestor = (a: string, b: string) => { try { git("merge-base", "--is-ancestor", a, b); return true; } catch { return false; } };
const reseal = (text: string, field: string) => { const body = JSON.parse(text) as Record<string, unknown>; const hash = body[field]; delete body[field]; const s = seal(body, field); return s.text === text && s.hash === hash; };
const median = (values: number[]) => { const s = [...values].sort((a, b) => a - b); const m = Math.floor(s.length / 2); return s.length % 2 === 1 ? s[m]! : (s[m - 1]! + s[m]!) / 2; };

type Launch = { phase: string; envKeys: string[]; tmpdir: string; exitCode: number | null; spawnedAt: string; exitedAt: string; launcherPid: number; childPid: number; childAliveAfterExit: boolean; tmpRemoved: boolean };
type Start = { phase: string; pid: number; envKeys: string[]; tmpdir: string; tmpdirEntries: string[]; sentinelPresent: boolean; liveWorkers: number; spawnedWorkers: number };
type CalBody = { trials: TrialAR6[]; medians: CalibrationMedianAR5[]; constants: ConstantsAR5; fitNs?: number; fit_ns?: number; learningCost?: number; learning_cost?: number; references: { job: string; referenceSha256: string }[]; allVerified?: boolean; all_verified?: boolean; learningWall: number; learningCoreSeconds: number };
type RawProcess = {
  phase: string; start: Start; trials: TrialAR6[]; rounds: RoundAR6[]; references: Record<string, string>; memory_budget_bytes: number;
  load: { cost: number; ns: number; fileSha256: string | null; fileAccepted: boolean; calibrationAccepted: boolean; admittedIds: string[]; rejected: unknown[] };
  fallback: { cost: number; wall: number; coreSeconds: number; verified: boolean } | null; adaptive_calibration: CalBody; last_persist: { fileSha256: string; records: number } | null;
  probes: { allRefused: boolean; durable: Record<string, { refused: boolean; detail: string }>; ar5a: Record<string, { refused: boolean; detail: string }> } | null; live_workers_after: number;
};
type P0 = { calibration_sha256: string; preregistrationHash: string; preregistration_file_sha256: string; launch: Launch; start: Start; calibration: { trials: TrialAR6[]; medians: CalibrationMedianAR5[]; constants: ConstantsAR5; fit_ns: number; learning_cost: number; learning_wall_seconds: number; learning_core_seconds: number; references: { job: string; referenceSha256: string }[]; all_verified: boolean }; calibration_body_sha256: string; durable_initial: { cost: number; ns: number; fileSha256: string; records: number }; live_workers_after: number };
type P1File = RawProcess & { fixture_sha256: string; preregistrationHash: string; calibration_sha256: string; launch: Launch; durable_after_p1: { path: string; sha256: string; bytes: number; snapshot: string } };
type Fixture = Record<string, unknown> & {
  fixture_sha256: string; preregistrationHash: string; preregistration_file_sha256: string; calibration_sha256: string; calibration_file_sha256: string; p1_fixture_sha256: string; p1_file_sha256: string; durable_snapshot_sha256: string;
  launches: { p0: Launch; p1: Launch; p2: Launch }; p2: RawProcess; evaluation: ReturnType<typeof evaluateAR6>; verdict: string; gpu: string;
  power: string; acquisition_gate: string; hardware_correspondence: string; customer_feedback_gate: boolean; customer_acquisition: string; phi: boolean; clinical_claims: boolean; level4_writes: boolean; scp_stub: { label: string; called: boolean; integrated: boolean };
};

const preregText = read(AR6_PREREG_PATH), calText = read(AR6_CALIBRATION_PATH), p1Text = read(AR6_P1_PATH), durableText = read(AR6_DURABLE_SNAPSHOT_PATH), fixtureText = read(AR6_FIXTURE_PATH);
const p = JSON.parse(preregText) as Record<string, unknown> & { preregistrationHash: string; runtime: { code_sha256: Record<string, string> }; pre_seal_smoke_tests: string; gpu_declaration: string; machine_inventory_at_seal: { gpu: { usable: boolean }; logical_cores: number }; level4_guard: { tree_at_seal: { files: number; sha256: string } }; rounds_per_process: number };
const c = JSON.parse(calText) as P0;
const p1 = JSON.parse(p1Text) as P1File;
const f = JSON.parse(fixtureText) as Fixture;
const p2 = f.p2;

// 1. Order: seal -> P0 (calibration) -> P1 (+ durable snapshot) -> P2
const pa = addedBy(AR6_PREREG_PATH), ca = addedBy(AR6_CALIBRATION_PATH), p1a = addedBy(AR6_P1_PATH), da = addedBy(AR6_DURABLE_SNAPSHOT_PATH), fa = addedBy(AR6_FIXTURE_PATH);
check("the preregistration was added once, by the seal commit; the P0 calibration once, by the calibration commit; the P1 fixture and the durable snapshot once, by the P1 commit; the fixture once, by the P2 commit",
  pa.join() === AR6_SEAL_COMMIT && ca.join() === AR6_CALIBRATION_COMMIT && p1a.join() === AR6_P1_COMMIT && da.join() === AR6_P1_COMMIT && fa.join() === AR6_RUN_COMMIT, `${pa} / ${ca} / ${p1a} / ${da} / ${fa}`);
const namesBetween = (a: string, b: string) => git("diff", "--name-only", a, b).trim().split("\n").filter(Boolean).sort().join(",");
check("commit order: base (#104 merge) -> seal -> calibration -> P1 -> P2; each run commit adds only its own artifacts; the seal commit holds none of them",
  isAncestor(BASE, AR6_SEAL_COMMIT) && isAncestor(AR6_SEAL_COMMIT, AR6_CALIBRATION_COMMIT) && isAncestor(AR6_CALIBRATION_COMMIT, AR6_P1_COMMIT) && isAncestor(AR6_P1_COMMIT, AR6_RUN_COMMIT) && new Set([AR6_SEAL_COMMIT, AR6_CALIBRATION_COMMIT, AR6_P1_COMMIT, AR6_RUN_COMMIT]).size === 4
  && namesBetween(AR6_SEAL_COMMIT, AR6_CALIBRATION_COMMIT) === AR6_CALIBRATION_PATH && namesBetween(AR6_CALIBRATION_COMMIT, AR6_P1_COMMIT) === [AR6_DURABLE_SNAPSHOT_PATH, AR6_P1_PATH].sort().join(",") && namesBetween(AR6_P1_COMMIT, AR6_RUN_COMMIT) === AR6_FIXTURE_PATH
  && !git("ls-tree", "-r", "--name-only", AR6_SEAL_COMMIT, "fixtures/capability").split("\n").some((rel) => [AR6_CALIBRATION_PATH, AR6_P1_PATH, AR6_DURABLE_SNAPSHOT_PATH, AR6_FIXTURE_PATH].includes(rel)));
check("every AR-6 artifact is byte-identical to its commit",
  preregText === git("show", `${AR6_SEAL_COMMIT}:${AR6_PREREG_PATH}`) && calText === git("show", `${AR6_CALIBRATION_COMMIT}:${AR6_CALIBRATION_PATH}`) && p1Text === git("show", `${AR6_P1_COMMIT}:${AR6_P1_PATH}`)
  && durableText === git("show", `${AR6_P1_COMMIT}:${AR6_DURABLE_SNAPSHOT_PATH}`) && fixtureText === git("show", `${AR6_RUN_COMMIT}:${AR6_FIXTURE_PATH}`));
check("all hashes recompute and chain: calibration cites the preregistration; P1 cites both; the fixture cites all three and the durable snapshot",
  reseal(preregText, "preregistrationHash") && reseal(calText, "calibration_sha256") && reseal(p1Text, "fixture_sha256") && reseal(fixtureText, "fixture_sha256")
  && c.preregistrationHash === p.preregistrationHash && c.preregistration_file_sha256 === sha256Text(preregText) && p1.preregistrationHash === p.preregistrationHash && p1.calibration_sha256 === c.calibration_sha256
  && f.preregistrationHash === p.preregistrationHash && f.preregistration_file_sha256 === sha256Text(preregText) && f.calibration_sha256 === c.calibration_sha256 && f.calibration_file_sha256 === sha256Text(calText)
  && f.p1_fixture_sha256 === p1.fixture_sha256 && f.p1_file_sha256 === sha256Text(p1Text) && f.durable_snapshot_sha256 === sha256Text(durableText) && p1.durable_after_p1.sha256 === sha256Text(durableText) && p1.durable_after_p1.bytes === Buffer.byteLength(durableText)
  && c.calibration_body_sha256 === sha256Text(stableJson(c.calibration)));
check("the preregistration carries no AR-6 result, declares no usable GPU, and has a written smoke disclosure",
  !Object.keys(p).some((k) => /^(trials|medians|constants|evaluation|learning_cost|totals|verdict|references)$/.test(k)) && !/"(trials|medians|evaluation|learning_cost|totals)"\s*:/.test(preregText)
  && p.machine_inventory_at_seal.gpu.usable === false && /^No usable GPU/.test(p.gpu_declaration) && p.pre_seal_smoke_tests !== "TBD" && p.pre_seal_smoke_tests.includes("not AR-6 results"));

// 2. Derivation, sealed code, trial functions
const ar5aText = read(AR5A_FIXTURE_PATH_FOR_AR6);
const derivation = deriveRoundsAR6(ar5aText);
check(`R = ${derivation.R_total} total (${ROUNDS_PER_PROCESS_AR6} per process x ${PROCESSES_AR6}) recomputes from the committed AR-5a fixture by the declared formula and equals the preregistered, declared and run round counts`,
  stableJson(derivation) === stableJson(p.derivation) && p.rounds_per_process === ROUNDS_PER_PROCESS_AR6 && f.evaluation.rounds === ROUNDS_PER_PROCESS_AR6 && derivation.R_total === ROUNDS_PER_PROCESS_AR6 * PROCESSES_AR6 + (derivation.R_total % 2)
  && sha256Text(ar5aText) === AR5A_FIXTURE_FILE_SHA256_AR6 && ar5aText === git("show", `${AR5A_RUN_COMMIT}:${AR5A_FIXTURE_PATH_FOR_AR6}`) && (JSON.parse(ar5aText) as { fixture_sha256: string; preregistrationHash: string }).fixture_sha256 === AR5A_FIXTURE_SHA256_PIN_AR6
  && (JSON.parse(ar5aText) as { preregistrationHash: string }).preregistrationHash === AR5A_PREREG_HASH_PIN_AR6);
const sealedList = Object.keys(p.runtime.code_sha256).sort();
const sealHashes = Object.fromEntries(sealedList.map((rel) => [rel, sha256Text(git("show", `${AR6_SEAL_COMMIT}:${rel}`))]));
check(`the ${sealedList.length} sealed files (the AR-6 files and the AR-5/AR-5a engine files they run) match the preregistered hashes at the seal commit and are unchanged since`,
  SEALED_FILES_AR6.every((rel) => sealedList.includes(rel)) && [...SEALED_FILES_AR5, ...SEALED_FILES_AR5A].every((rel) => sealedList.includes(rel)) && sealedList.every((rel) => p.runtime.code_sha256[rel] === sealHashes[rel] && sha256Text(read(rel)) === sealHashes[rel]));
const core = preregistrationCoreAR6(root) as Record<string, unknown>;
check("every preregistered rule, suite, seed, mapping, round count and derivation equals what the sealed code declares", Object.entries(core).every(([k, v]) => stableJson(v) === stableJson(p[k])), Object.entries(core).filter(([k, v]) => stableJson(v) !== stableJson(p[k])).map(([k]) => k).join(","));
const block = (text: string) => { const a = text.indexOf("const tick = () =>"); const b = text.indexOf("\n}\n", text.indexOf("function median(values")); return a >= 0 && b > a ? text.slice(a, b + 2) : ""; };
const shuffleBlock = (text: string) => { const a = text.indexOf("function shuffle<T>"); const b = text.indexOf("\n}\n", a); return a >= 0 && b > a ? text.slice(a, b + 2) : ""; };
const demo6 = read("src/lib/capability/engine/agent-runtime/demo-ar6.ts"), demo5a = read("src/lib/capability/engine/agent-runtime/demo-ar5a.ts");
check("the AR-6 trial functions (shuffle, tick, measured, instrumented, median) are byte-identical copies of the AR-5a ones",
  block(demo6) !== "" && block(demo6) === block(demo5a) && shuffleBlock(demo6) !== "" && shuffleBlock(demo6) === shuffleBlock(demo5a));

// 3. Level 4 and ROE
const level4Changed = `${git("diff", "--name-only", BASE, "--", "src/lib/level4")}${git("ls-files", "--others", "--exclude-standard", "--", "src/lib/level4")}`.trim();
const tree = level4TreeAR6(root);
const baseTree = git("ls-tree", "-r", BASE, "--", "src/lib/level4").trim().split("\n").filter(Boolean);
const workTree = baseTree.every((line) => { const [, , sha, rel] = line.split(/\s+/); return git("hash-object", join(root, rel!)).trim() === sha; });
check(`Level 4 guard: every one of the ${baseTree.length} src/lib/level4 files is byte-identical to the base commit ${BASE.slice(0, 8)} (no change, no new file, at every AR-6 commit); the tree hash equals the one recorded at the seal`,
  level4Changed === "" && workTree && tree.files === baseTree.length && tree.sha256 === p.level4_guard.tree_at_seal.sha256 && tree.files === p.level4_guard.tree_at_seal.files
  && [AR6_SEAL_COMMIT, AR6_CALIBRATION_COMMIT, AR6_P1_COMMIT, AR6_RUN_COMMIT, "HEAD"].every((commit) => git("diff", "--name-only", BASE, commit, "--", "src/lib/level4").trim() === ""), level4Changed);
check("ROE is imported read-only: the ROE files the adapter loads are byte-identical to the base commit and listed in the preregistration",
  LEVEL4_IMPORTED_AR6.every((rel) => read(rel) === git("show", `${BASE}:${rel}`)) && stableJson((p.roe as { imported_read_only: string[] }).imported_read_only) === stableJson([...LEVEL4_IMPORTED_AR6])
  && /from "\.\.\/\.\.\/\.\.\/level4\/roe"/.test(read("src/lib/capability/engine/agent-runtime/roe-adapter-ar6.ts")));
const mappingFiles = (path: string) => { const parts = path.replace(/ \(read-only\)/g, "").split(/, | via /); const dir = parts[0]!.slice(0, parts[0]!.lastIndexOf("/") + 1); return parts.map((x) => (x.includes("/") ? x : `${dir}${x}`)); };
const mappingTokens = (fn: string) => (fn.match(/\b[A-Za-z][A-Za-z0-9_]*(?:\.[a-zA-Z]+)?\b/g) ?? []).filter((x) => /AR\d|V\d|Store|Improvement/.test(x)).map((x) => x.split(".").pop()!);
const mappingOk = MAPPING_AR6.every((row) => { const files = mappingFiles(row.path); const tokens = mappingTokens(row.fn); return files.every((rel) => existsSync(join(root, rel))) && tokens.length > 0 && tokens.every((name) => files.some((rel) => new RegExp(`(function|const|class)\\s+${name}\\b|\\b${name}\\s*[(<]|export \\{[^}]*\\b${name}\\b`).test(read(rel)))); });
check(`A1/A2/A3 declared mapping: ${MAPPING_AR6.length} rows, every mapped function exists at its cited path (no new A1/A2/A3 logic)`, mappingOk && read("src/app/agents/page.tsx") === git("show", `${BASE}:src/app/agents/page.tsx`));

// 4. Seeds
const allSeeds = [...TEST_SEEDS_AR6, ...CALIBRATION_SEEDS_AR6, ...SMOKE_SEEDS_AR6];
const earlier = new Set([...TEST_SEEDS_AR5A, ...CALIBRATION_SEEDS_AR5A, ...SMOKE_SEEDS_AR5A, ...TEST_SEEDS_AR5, ...CALIBRATION_SEEDS_AR5, ...SMOKE_SEEDS_AR5, ...FRESH_SEEDS_AR4, ...FRESH_SEEDS_AR3A, ...FRESH_SEEDS_AR3, ...FRESH_SEEDS_AR2, ...FRESH_SEEDS_V14]);
const SEED_RE = "(^|[^0-9.])32(08|09|10|11)[0-9]{4}([^0-9]|$)";
const baseHits = new Set(((() => { try { return git("grep", "-h", "-o", "-E", SEED_RE, BASE, "--", "."); } catch { return ""; } })().match(/32(08|09|10|11)[0-9]{4}/g) ?? []).map(Number));
const histHits = new Set((git("log", BASE, "-p", "--format=", "-G", SEED_RE).match(/(?<![0-9.])32(?:08|09|10|11)[0-9]{4}(?![0-9])/g) ?? []).map(Number));
const taken = new Set(TAKEN_NUMBERS_AR6);
check(`seeds: ${TEST_SEEDS_AR6.length} test (3208…), ${CALIBRATION_SEEDS_AR6.length} calibration (3209…), ${SMOKE_SEEDS_AR6.length} smoke (3210…), 3211 order/bootstrap/derivation seeds; all unique, none used by AR-2 to AR-5a or V1.4, and none equal to any of the ${taken.size} 3208-3211xxxx numbers already in the repository or its history (all of them listed as taken)`,
  new Set(allSeeds).size === allSeeds.length && allSeeds.every((s) => !earlier.has(s) && !taken.has(s)) && [ORDER_SEED_AR6, BOOTSTRAP_SEED_TOTAL_AR6, BOOTSTRAP_SEED_P2_AR6].every((s) => !taken.has(s) && String(s).startsWith("3211"))
  && [...baseHits, ...histHits].every((n) => taken.has(n)), `${[...baseHits, ...histHits].filter((n) => !taken.has(n)).join(",")}`);

// 5. Outputs vs independent references
const refOf = (job: JobAR5) => sha256Bytes(referenceOutput(job.params, job.seeds, inputsFor(job.params, job.seeds)));
const testRefs: Record<string, string> = {};
for (const proc of [1, 2] as const) for (let r = 0; r < WARMUP_ROUNDS_AR6 + ROUNDS_PER_PROCESS_AR6; r += 1) { const g = globalRoundAR6(proc, r); for (const job of testJobsForGlobalRoundAR6(g)) testRefs[`${g}|${job.id}`] = refOf(job); }
const calRefs = Object.fromEntries(CALIBRATION_JOBS_AR6.map((job) => [job.id, refOf(job)]));
const recordedRefs = { ...p1.references, ...p2.references };
const cals = [{ name: "P0", trials: c.calibration.trials, refs: c.calibration.references }, { name: "P1 adaptive-nm", trials: p1.adaptive_calibration.trials, refs: p1.adaptive_calibration.references }, { name: "P2 adaptive-nm", trials: p2.adaptive_calibration.trials, refs: p2.adaptive_calibration.references }];
check(`the reference output hashes recompute from the seeds for all ${Object.keys(testRefs).length} test job instances (2 processes x ${WARMUP_ROUNDS_AR6 + ROUNDS_PER_PROCESS_AR6} rounds x 13) and the ${CALIBRATION_JOBS_AR6.length} calibration jobs, and equal the recorded ones`,
  stableJson(testRefs) === stableJson(recordedRefs) && cals.every((x) => x.refs.length === CALIBRATION_JOBS_AR6.length && x.refs.every((r) => calRefs[r.job] === r.referenceSha256)));
const testTrials = [...p1.trials, ...p2.trials];
check(`every one of ${testTrials.length + cals.reduce((s, x) => s + x.trials.length, 0)} recorded trials completed and its delivered output hash equals its instance's reference (bit-exact)`,
  cals.every((x) => x.trials.every((t) => t.ok && t.verified && t.outputSha256 === calRefs[t.job])) && testTrials.every((t) => t.ok && t.verified && t.outputSha256 === testRefs[`${t.globalRound}|${t.job}`]));

// 6. Costs, attempts, workers
const heldOf = (id: string) => ALLOCATIONS_AR5.find((a) => a.id === id)!.held;
const allTrials = [...testTrials, ...cals.flatMap((x) => x.trials)];
check("every trial's measured cost, wall-clock and core-seconds recompute from its recorded phases and allocation (declared price formula, AR-5 unchanged)",
  allTrials.every((t) => t.held === heldOf(t.allocation) && t.cost === costOfPhasesAR5(t.phases, t.held) && t.wall === wallOfPhasesAR5(t.phases) && t.coreSeconds === coreSecondsOfPhasesAR5(t.phases, t.held)));
const retried = testTrials.filter((t) => t.attempts.length > 1);
check(`every trial left no worker alive and ended with a successful attempt; ${retried.length} trial(s) had a killed attempt (${retried.map((t) => `g${t.globalRound} ${t.job} ${t.system}`).join("; ")}), retried and charged`,
  allTrials.every((t) => t.liveWorkersAfter === 0 && t.attempts.length <= 2 && t.attempts[t.attempts.length - 1]!.outcome === "ok" && (t.attempts.length === 1) === (t.phases.failedAttempts === 0)) && c.live_workers_after === 0 && p1.live_workers_after === 0 && p2.live_workers_after === 0);
const fixedCosts = { p0Cal: c.calibration.learning_cost, p0Persist: c.durable_initial.cost, p1Load: p1.load.cost, p2Load: p2.load.cost, p1Fallback: p1.fallback?.cost ?? 0, p2Fallback: p2.fallback?.cost ?? 0 };
const persists = [...p1.rounds, ...p2.rounds].filter((r) => r.stage === "measured");
check(`every cost is counted: P0 calibration ${fixedCosts.p0Cal.toFixed(4)} + initial persist ${fixedCosts.p0Persist.toFixed(6)} + loads ${fixedCosts.p1Load.toFixed(6)} / ${fixedCosts.p2Load.toFixed(6)} + every per-round persist (${persists.length}) + every integrated decision, audit, delegation, ROE and write phase; each adaptive-nm recalibration charged in its process`,
  c.durable_initial.cost === (c.durable_initial.ns * 1.125) / 1e9 && [p1, p2].every((x) => x.load.cost === (x.load.ns * 1.125) / 1e9) && persists.every((r) => r.persist !== null && r.persist.cost === (r.persist.ns * 1.125) / 1e9)
  && testTrials.filter((t) => t.system === "integrated" && t.stage === "measured").every((t) => t.phases.memoryWrite > 0 && t.phases.decision > 0 && t.phases.memoryRead > 0) && p1.fallback === null && p2.fallback === null);

// 7. Calibrations -> constants
const mediansOf = (trials: TrialAR6[]): CalibrationMedianAR5[] => CALIBRATION_JOBS_AR6.flatMap((job) => ALLOCATIONS_AR5.map((a) => { const rows = trials.filter((t) => t.stage === "calibration" && t.job === job.id && t.allocation === a.id); return { job: job.id, params: job.params, allocation: a.id, medianCost: median(rows.map((t) => t.cost)), medianWall: median(rows.map((t) => t.wall)), medianPeakRss: median(rows.map((t) => t.peakRssBytes)) }; }));
const calOk = (trials: TrialAR6[], medians: CalibrationMedianAR5[], constants: ConstantsAR5, cost: number, fitNs: number) => stableJson(mediansOf(trials)) === stableJson(medians) && stableJson(deriveConstantsAR5(medians)) === stableJson(constants) && cost === trials.reduce((s, t) => s + t.cost, 0) + (fitNs * (1 + 1 / 8)) / 1e9;
check(`three calibrations (P0 for the integrated system; P1 and P2 for adaptive-nm, each charged in its own process): medians, constants and learning cost re-derive by the AR-5 formula`,
  calOk(c.calibration.trials, c.calibration.medians, c.calibration.constants, c.calibration.learning_cost, c.calibration.fit_ns) && c.calibration.all_verified
  && [p1, p2].every((x) => calOk(x.adaptive_calibration.trials, x.adaptive_calibration.medians, x.adaptive_calibration.constants, x.adaptive_calibration.learningCost!, x.adaptive_calibration.fitNs!) && x.adaptive_calibration.allVerified === true));

// 8. Durable snapshot
const snapshot = JSON.parse(durableText) as DurableFileAR6;
const snapLoad = loadDurableAR6(join(root, AR6_DURABLE_SNAPSHOT_PATH), { preregistrationHash: p.preregistrationHash, fingerprintSha256: snapshot.machineFingerprint.sha256 });
check(`the committed durable snapshot (${Buffer.byteLength(durableText)} bytes, generation ${snapshot.generation}) re-loads (fingerprint taken from the file itself, so this check also runs on another machine): file and calibration accepted, ${snapLoad.admittedIds.length} records admitted, none rejected, exactly the ids P2 admitted, and its calibration is P0's`,
  snapLoad.fileAccepted && snapLoad.constants !== null && snapLoad.rejected.length === 0 && stableJson(snapLoad.admittedIds) === stableJson(p2.load.admittedIds) && p2.load.rejected.length === 0
  && stableJson(snapLoad.constants) === stableJson(c.calibration.constants) && snapshot.calibration.body.calibrationSha256 === c.calibration_body_sha256 && p2.load.fileSha256 === sha256Text(durableText) && p1.last_persist?.fileSha256 === sha256Text(durableText));

// 9. Schedule and decisions
const shuffle = <T,>(items: T[], seed: number) => { const next = splitmix32(seed); const out = items.slice(); for (let i = out.length - 1; i > 0; i -= 1) { const j = next() % (i + 1); const t = out[i]!; out[i] = out[j]!; out[j] = t; } return out; };
const expected = ([1, 2] as const).flatMap((proc) => Array.from({ length: WARMUP_ROUNDS_AR6 + ROUNDS_PER_PROCESS_AR6 }, (_, r) => { const g = globalRoundAR6(proc, r); return shuffle(TEST_SPECS_AR5.flatMap((s) => SYSTEMS_AR6.map((sys) => `${proc}|${g}|${r - WARMUP_ROUNDS_AR6 + 1}|${s.id}|${sys}`)), ORDER_SEED_AR6 + g); }).flat());
check(`test schedule: 2 processes x (${WARMUP_ROUNDS_AR6} warmup + ${ROUNDS_PER_PROCESS_AR6} measured) rounds x 13 jobs x ${SYSTEMS_AR6.length} systems = ${expected.length} trials, in exactly the seeded interleaved order`,
  testTrials.map((t) => `${t.process}|${t.globalRound}|${t.round}|${t.job}|${t.system}`).join(",") === expected.join(","));
const indexOf = new Map(TEST_SPECS_AR5.map((s, i) => [s.id, i]));
const meter = new MeterAR3();
let decOk = true, decDetail = "";
const fail = (d: string) => { if (decOk) { decOk = false; decDetail = d; } };
const outcomeCost = (t: TrialAR6) => costOfPhasesAR5({ ...t.phases, memoryWrite: 0 }, t.held);
let roeCount = 0, retainCount = 0;
let memI = new InstanceOutcomeMemoryAR5A();
let roeIds = new Set<string>();
for (const proc of [p1, p2]) {
  const procIndex = proc === p1 ? 1 : 2;
  const constI = c.calibration.constants;
  const constA = proc.adaptive_calibration.constants;
  if (procIndex === 2) { memI = snapLoad.memory; roeIds = new Set(snapLoad.roeById.keys()); }
  const loaded = new Set(proc.load.admittedIds);
  const memA = new InstanceOutcomeMemoryAR5A();
  for (const t of proc.trials) {
    const index = indexOf.get(t.job)!;
    const params = TEST_SPECS_AR5[index]!.params;
    const ref = testRefs[`${t.globalRound}|${t.job}`]!;
    if (t.system === "adaptive-nm") {
      const remembered = t.stage === "measured" && t.round >= 2 ? memA.recallInstances(index, t.globalRound) : {};
      const d = decideAR5(params, constA, proc.memory_budget_bytes, remembered);
      if (d.choice !== t.allocation || stableJson(d) !== stableJson(t.decision) || stableJson(remembered) !== stableJson(t.remembered)) fail(`adaptive-nm P${procIndex} g${t.globalRound} ${t.job}`);
      if (t.stage === "measured") memA.write({ job: index, allocation: t.allocation, round: t.globalRound, verified: t.verified, cost: outcomeCost(t), outputSha256: t.outputSha256 ?? "0".repeat(64) }, ref, t.ok);
      continue;
    }
    if (t.system !== "integrated") { if (t.allocation !== t.system || t.decision !== null) fail(`fixed P${procIndex} g${t.globalRound} ${t.job} ${t.system}`); continue; }
    const info = t.integrated!;
    const remembered = t.stage === "measured" ? memI.recallInstances(index, t.globalRound) : {};
    const audit = t.stage === "measured" ? admittedRecordIdsAR6(memI, index) : { ids: [], costs: {} };
    const d = decideAR5(params, constI, proc.memory_budget_bytes, remembered);
    if (d.choice !== t.allocation || stableJson(d) !== stableJson(t.decision) || stableJson(remembered) !== stableJson(info.remembered) || stableJson(audit.ids) !== stableJson(info.admittedIds)
      || info.loadedIdsUsed !== audit.ids.filter((id) => loaded.has(id)).length || info.delegation !== null) { fail(`integrated P${procIndex} g${t.globalRound} ${t.job}: decision/recall/audit`); continue; }
    if (t.stage !== "measured") { if (info.roe !== null || info.written) fail(`integrated warmup wrote P${procIndex} g${t.globalRound} ${t.job}`); continue; }
    const outcome = { job: index, allocation: t.allocation, round: t.globalRound, verified: t.verified, cost: outcomeCost(t), outputSha256: t.outputSha256 ?? "0".repeat(64) };
    const id = recordIdAR6(index, encodeOutcomeAR5(outcome), ref.slice(0, 16));
    const roe: RoeDecisionAR6 = roeCompareAR6({ prior: d.predicted[t.allocation].cost, remembered: remembered[t.allocation as AllocationIdAR5] ?? [], measured: outcome.cost, verified: t.verified && t.outputSha256 === ref, firstAttemptWithinBound: t.ok && t.attempts.length === 1, duplicate: roeIds.has(id) });
    roeCount += 1;
    if (id !== info.recordId || stableJson(roe) !== stableJson(info.roe) || !roeRecheckAR6(roe) || roe.retain !== info.retained) { fail(`integrated P${procIndex} g${t.globalRound} ${t.job}: ROE`); continue; }
    const gate = roe.retain ? experienceWriteGateAR6(meter, "workspace-A", "check replay") : null;
    if (gate !== info.writeGate) fail(`integrated P${procIndex} g${t.globalRound} ${t.job}: write gate`);
    const written = roe.retain && gate === null ? memI.write(outcome, ref, t.ok) : false;
    if (written !== info.written) fail(`integrated P${procIndex} g${t.globalRound} ${t.job}: write`);
    if (written) { roeIds.add(id); retainCount += 1; }
  }
}
check(`every decision re-derives: adaptive-nm from its own process's constants and a memory that starts empty in each process; the integrated system from P0's constants and its memory replayed from empty through P1, then from the committed durable snapshot through P2 (recall, A3 record-id audit, plan, delegation gate, ${roeCount} ROE decisions through src/lib/level4/roe.ts with ${retainCount} retained, write gate, write); fixed arms never decide`, decOk, decDetail);

// 10. Evaluation
const processData = (raw: RawProcess, p0: P0 | null): ProcessDataAR6 => {
  const fb = raw.fallback;
  return {
    trials: raw.trials, rounds: raw.rounds, references: raw.references,
    fixed: { integrated: (p0 ? p0.calibration.learning_cost + p0.durable_initial.cost : 0) + raw.load.cost + (fb?.cost ?? 0), adaptiveNm: raw.adaptive_calibration.learningCost! },
    fixedWall: { integrated: (p0 ? p0.calibration.learning_wall_seconds + p0.durable_initial.ns / 1e9 : 0) + raw.load.ns / 1e9 + (fb?.wall ?? 0), adaptiveNm: raw.adaptive_calibration.learningWall },
    fixedCoreSeconds: { integrated: (p0 ? p0.calibration.learning_core_seconds + p0.durable_initial.ns / 1e9 : 0) + raw.load.ns / 1e9 + (fb?.coreSeconds ?? 0), adaptiveNm: raw.adaptive_calibration.learningCoreSeconds },
  };
};
check("the per-round foreign-load figures recompute from the recorded /proc/stat and process CPU seconds",
  [p1, p2].every((x) => x.rounds.length === WARMUP_ROUNDS_AR6 + ROUNDS_PER_PROCESS_AR6 && x.rounds.every((n) => n.foreignCores === Math.max(0, n.machineBusySeconds - n.processCpuSeconds) / n.wallSeconds)));
const probesRefused = p2.probes?.allRefused === true && Object.values(p2.probes.durable).every((x) => x.refused) && Object.values(p2.probes.ar5a).every((x) => x.refused);
const ev = evaluateAR6({
  p1: processData(p1, c), p2: processData(p2, null), jobs: TEST_SPECS_AR5.map((s) => s.id), rounds: ROUNDS_PER_PROCESS_AR6,
  calibrationsVerified: c.calibration.all_verified && p1.adaptive_calibration.allVerified === true && p2.adaptive_calibration.allVerified === true && (p1.fallback?.verified ?? true) && (p2.fallback?.verified ?? true),
  probesRefused, restart: { p2FileAccepted: p2.load.fileAccepted, p2CalibrationAccepted: p2.load.calibrationAccepted, loadedSha256: p2.load.fileSha256, p1LastPersistSha256: p1.last_persist?.fileSha256 ?? null },
  bootstrapSeedTotal: BOOTSTRAP_SEED_TOTAL_AR6, bootstrapSeedP2: BOOTSTRAP_SEED_P2_AR6, resamples: BOOTSTRAP_RESAMPLES_AR6,
});
check("totals per system and process, best non-recursive systems, gaps, both paired bootstrap CIs, restart derivation, noise rule, overhead, ROE summary and the verdict recompute from the recorded raw trials and equal the fixture's", stableJson(ev) === stableJson(f.evaluation) && ev.verdict === f.verdict);
console.log(`     integrated ${ev.totals.integrated.toFixed(4)} vs best non-recursive ${ev.best} ${ev.bestTotal.toFixed(4)}: gap ${ev.gapTotal.toFixed(4)} CI [${ev.ciTotal[0].toFixed(4)}, ${ev.ciTotal[1].toFixed(4)}]; P2 ${ev.p2Totals.integrated.toFixed(4)} vs ${ev.best2} ${ev.bestP2Total.toFixed(4)}: gap ${ev.gapP2.toFixed(4)} CI [${ev.ciP2[0].toFixed(4)}, ${ev.ciP2[1].toFixed(4)}]; restart survival ${ev.restart.restartSurvival} → ${ev.verdict}`);
check(`P2 decisions derived from loaded records: ${p2.load.admittedIds.length} ids loaded; all 13 jobs in P2's first measured round used at least one loaded id; the A3 audit mirrors every recall`, ev.restart.derivedFromLoaded === true);
check("probes D1-D9 (durable layer, ROE bypass, namespace, private state, stale preregistration) and AR-5a P1-P8 behaved as declared",
  probesRefused && Object.keys(p2.probes!.durable).sort().join(",") === "D1,D2,D3,D4,D5,D6a,D6b,D7,D8,D9" && Object.keys(p2.probes!.ar5a).join(",") === "P1,P2,P3,P4,P5,P6,P7,P8");

// 11. Process boundaries
const L = f.launches;
const allowedEnv = ["AR6_PREREG_HASH", "HOME", "PATH", "TMPDIR", "TSX_TSCONFIG_PATH"];
const starts = { p0: c.start, p1: p1.start, p2: p2.start };
check("restart procedure: P0, P1 and P2 were three separate OS processes (distinct pids, none the launcher), each exited 0 and was gone before the next spawned, each had a cleared environment (only PATH, HOME, a fresh TMPDIR, TSX_TSCONFIG_PATH, AR6_PREREG_HASH, and for P2 AR6_PEER_TMP), started with an empty TMPDIR, no private sentinel and no workers, and had its TMPDIR deleted afterwards",
  stableJson(L.p0) === stableJson(c.launch) && stableJson(L.p1) === stableJson(p1.launch) && new Set([L.p0.childPid, L.p1.childPid, L.p2.childPid]).size === 3
  && (["p0", "p1", "p2"] as const).every((k) => L[k].exitCode === 0 && L[k].childAliveAfterExit === false && L[k].tmpRemoved && L[k].childPid === starts[k].pid && L[k].childPid !== L[k].launcherPid && starts[k].tmpdir === L[k].tmpdir
    && stableJson(starts[k].envKeys) === stableJson(k === "p2" ? [...allowedEnv, "AR6_PEER_TMP"].sort() : allowedEnv) && stableJson(L[k].envKeys) === stableJson(starts[k].envKeys) && starts[k].tmpdirEntries.length === 0 && !starts[k].sentinelPresent && starts[k].liveWorkers === 0 && starts[k].spawnedWorkers === 0)
  && L.p0.exitedAt <= L.p1.spawnedAt && L.p1.exitedAt <= L.p2.spawnedAt && new Set([L.p0.tmpdir, L.p1.tmpdir, L.p2.tmpdir]).size === 3 && p1.load.admittedIds.length === 0 && p1.durable_after_p1.path === DURABLE_FILE_AR6);
check("machine: 8 logical cores and no usable GPU at the seal; no GPU allocation or GPU number exists",
  p.machine_inventory_at_seal.logical_cores === 8 && p.machine_inventory_at_seal.gpu.usable === false && ALLOCATIONS_AR5.every((a) => !/gpu/i.test(a.id)) && f.gpu.startsWith("none usable"));
check("strategic constraints recorded: power needs real board, gate LOCKED (0 of 5), V1.5 PROPOSED (separate track), acquisition later, feedback not a gate, 4D-SCP STUB not called, no PHI, no clinical claims, no Level 4 writes",
  f.power === "needs real board" && f.acquisition_gate === "LOCKED (0 of 5)" && f.hardware_correspondence.includes("PROPOSED") && f.hardware_correspondence.includes("separate track") && f.customer_acquisition.startsWith("later") && f.customer_feedback_gate === false
  && f.scp_stub.label.startsWith("4D-SCP STUB") && !f.scp_stub.called && !f.scp_stub.integrated && f.phi === false && f.clinical_claims === false && f.level4_writes === false);
void NON_RECURSIVE_AR6;

// 12. Page
const page = read(PAGE);
const section = read(SECTION);
check("the AR-6 page data regenerates identically from the fixtures", read(AR6_VIEW_PATH) === ar6ViewFile(fixtureText, preregText, calText, p1Text));
const pageAdded = diffLines(PAGE, "+");
check("the agent-runtime page only gained the AR-6 import, a header link, and the AR-6 section beneath AR-5a (additive; every earlier section unchanged)",
  diffLines(PAGE, "-").length === 0 && pageAdded.length === 6 && pageAdded.filter((line) => line.trim() !== "+").every((line) => /AgentRuntimeAR6Section|data-ar6-header-link|href="#ar6"|<\/p>/.test(line))
  && page.indexOf("<AgentRuntimeAR5aSection />") < page.indexOf("<AgentRuntimeAR6Section />"), pageAdded.join(" | "));
check("the AR-6 section shows the loop diagram, verdict badge, P1/P2 per-system numbers, totals, CIs, restart survival, loaded record ids, ROE decisions, overhead, mapping table, ROE disclosure, level4 guard, probes, caveats, notes, rules and smoke disclosure",
  ["data-ar6-loop", "data-ar6-verdict-badge", "data-ar6-processes", "data-ar6-totals", "data-ar6-ci", "data-ar6-restart", "data-ar6-loaded-ids", "data-ar6-roe", "data-ar6-overhead", "data-ar6-mapping", "data-ar6-roe-disclosure", "data-ar6-level4", "data-ar6-probes", "data-ar6-caveat", "data-ar6-notes", "data-ar6-rules", "data-ar6-smoke", "data-ar6-structural", 'id="ar6"'].every((tag) => section.includes(tag)));
check("links back into the pipeline and the 4D-SCP STUB label are on the section", ['href="/workspace"', 'href="/workbench"', 'href="/workbench/virtual-silicon"', "SCP_STUB_LABEL"].every((s) => section.includes(s)));
check("boundary strings stay on the page: power needs real board, acquisition gate LOCKED (0 of 5), 4D-SCP STUB, V1.5 PROPOSED, customer acquisition not claimed",
  page.includes("power needs real board") && page.includes("acquisition gate LOCKED (0 of 5)") && page.includes("4D-SCP STUB") && page.includes("V1.5 Hardware correspondence stays PROPOSED") && page.includes("Customer acquisition is not claimed"));
const wordingFiles = [...AR6_PATHS.filter((rel) => existsSync(join(root, rel)) && !rel.startsWith("scripts/") && !rel.endsWith(".json")), PAGE];
const badWording = wordingFiles.filter((rel) => /\bLayers?\b/.test(read(rel)) || /\bpatients?\b|\bdiagnos(is|es|e|tic)\b/i.test(read(rel)));
check("no tier wording, patient, or diagnosis wording in AR-6 files or the page", badWording.length === 0, badWording.join(", "));

// 13. Immutability, scope, routes
const history = [...AR1_PATHS, ...AR2_PATHS, ...AR3_PATHS, ...AR3A_PATHS, ...AR4_PATHS, ...AR5_PATHS, ...AR5A_PATHS];
const EARLIER = [...readdirSync(join(root, "scripts")).filter((name) => /^check-virtual-silicon(-v[0-9.]+a?)?\.ts$/.test(name)).map((name) => `scripts/${name}`), "scripts/check-agent-runtime.ts"];
const SCAN_LINE = /seedAllow\.add\("fixtures\/capability\/ar-6(-p1|-calibration|-durable)?\.json"\).*agent-runtime AR-6/;
const historyUntouched = history.filter((rel) => rel !== PAGE && !EARLIER.includes(rel) && rel !== AR5A_CHECK).filter((rel) => git("diff", BASE, AR6_END, "--", rel) !== "");
check("AR-1 to AR-5a files (fixtures, preregistrations, calibrations, engines, sections, data) and V0-V1.4 are byte-identical to main", historyUntouched.length === 0, historyUntouched.join(", "));
const editedEarlier = EARLIER.filter((rel) => git("diff", BASE, AR6_END, "--", rel) !== "");
const badEarlier = editedEarlier.filter((rel) => { const added = diffLines(rel, "+").filter((line) => !SCAN_LINE.test(line)); const scan = diffLines(rel, "+").filter((line) => SCAN_LINE.test(line)); return diffLines(rel, "-").length !== 0 || !((added.length === 2 && added.every((line) => line.includes("agent-runtime AR-6") && line.includes("AR6_PATHS"))) || (added.length === 0 && scan.length >= 1)); });
check(`earlier checks only gained the AR-6 import and one AR6_PATHS line each, plus declared seed-scan allowlist lines for the large AR-6 fixtures (V0, V0.1, V0.2, V0.3, V1.1, V1.2a); ${editedEarlier.length} files, 0 lines removed`, badEarlier.length === 0, badEarlier.join(", "));
const ar5aRemoved = diffLines(AR5A_CHECK, "-"), ar5aAdded = diffLines(AR5A_CHECK, "+");
check(`the AR-5a check only gained the AR5A_END pin and pinned its range rules to AR5A_BASE..AR5A_END (${ar5aRemoved.length} removed, ${ar5aAdded.length} added)`,
  ar5aAdded.length === ar5aRemoved.length + 2 && ar5aAdded.every((line) => line.includes("AR5A_END")) && ar5aRemoved.length >= 1);
const IE_CHECK = "scripts/check-improvement-engine.ts";
const ieAdded = diffLines(IE_CHECK, "+");
check("the improvement-engine check only gained four additive lines exempting the sealed AR-6 files from its Level 4 path-string scan and its tier-word scan (named files and lines only)",
  diffLines(IE_CHECK, "-").length === 0 && ieAdded.length === 4 && ieAdded.every((line) => line.includes("agent-runtime AR-6")));
const pkgAdded = diffLines("package.json", "+");
check("package.json only gained the three AR-6 scripts", diffLines("package.json", "-").length === 0 && pkgAdded.length === 3 && pkgAdded.every((line) => /"(check:)?agent-runtime(-|:)ar6(:view)?"/.test(line)), pkgAdded.join(" | "));
const changed = new Set<string>();
for (const line of git("diff", "--name-only", BASE, AR6_END).split("\n")) if (line.trim()) changed.add(line.trim()); // AR6_END pin
const allow = new Set([...AR6_PATHS, PAGE, "package.json", AR5A_CHECK, ...EARLIER, IE_CHECK]);
const unexpected = [...changed].filter((rel) => !allow.has(rel));
check("the diff stays inside the AR-6 files, the agent-runtime page, package scripts, the AR-5a check pin, and the earlier check allowlists", unexpected.length === 0, unexpected.join(", "));
const protectedHits = [...changed].filter((rel) => /^src\/lib\/level4\//.test(rel) || /^hw\/scp4d\/rtl\//.test(rel) || /misdiagnos|global-snapshot|\/global\//i.test(rel) || (/roe/i.test(rel) && rel !== "src/lib/capability/engine/agent-runtime/roe-adapter-ar6.ts")
  || (/^fixtures\//.test(rel) && !/^fixtures\/capability\/ar-6(-prereg|-calibration|-p1|-durable)?\.json$/.test(rel)) || rel === "README.md" || /LicensingNotice|ProofToPilot/.test(rel));
check("protected paths untouched: Level 4, ROE (imported only), Global Misdiagnosis, 4D-SCP RTL, every earlier fixture, licensing, README", protectedHits.length === 0, protectedHits.join(", "));
const walk = (dir: string): string[] => readdirSync(join(root, dir)).flatMap((name) => { const rel = `${dir}/${name}`; return statSync(join(root, rel)).isDirectory() ? walk(rel) : [rel]; });
const routes = (list: string[]) => list.filter((rel) => /^src\/app\/.*page\.tsx$/.test(rel)).sort().join(",");
const appChanged = [...changed].filter((rel) => rel.startsWith("src/app/"));
check("routes: none added, deleted, or renamed; the only src/app change is the agent-runtime page",
  routes(git("ls-tree", "-r", "--name-only", BASE, "src/app").split("\n")) === routes(walk("src/app")) && appChanged.join(",") === PAGE && !git("diff", "--name-status", "-M", BASE, "--", "src/app").split("\n").some((line) => /^(R|D|A)/.test(line)));

console.log(`${failures === 0 ? "PASS" : "FAIL"} check-agent-runtime-ar6 (${count} checks)`);
if (failures > 0) process.exit(1);
