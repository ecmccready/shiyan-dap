/**
 * check:agent-runtime-ar6.1a — AR-6.1 Amendment A (controlled depth-selection experiment), stacked on AR-6.1.
 * Proves the Amendment A preregistration (with the investigation of the sealed data) was sealed and committed before P0,
 * P0 before P1 (development + freeze + E1, three durable snapshots) and P1 before P2 (E2); that the sealed code is
 * unchanged since the seal; that every AR-6.1 file, the tetrahedral chooser, routing-ar61.ts and every Level 4 file are
 * byte-identical; that the investigation and the round derivation recompute from the pinned sealed fixtures; that
 * development and evaluation seeds are disjoint and fresh; that every output is bit-exact against references recomputed
 * here from the seeds; that every cost follows from its phases and every fixed cost is counted; that every decision
 * re-derives (memory-only via decideAR5, current via the unchanged routeAR61, adaptive by REPLAYING the new chooser over
 * the recorded development outcomes, which must reproduce the frozen policy and its sha256); that the policy stayed
 * frozen through every evaluation persist and P2's picks are the loaded policy; that totals, accuracy, calibration,
 * recall, CIs and the verdict recompute from the recorded raw trials. Timings are NOT re-measured.
 * Run: npm run check:agent-runtime-ar6.1a
 */
import { execFileSync } from "node:child_process";
import { existsSync, readFileSync, readdirSync, statSync } from "node:fs";
import { join } from "node:path";
import { AR61A_ADDENDUM_COMMIT, AR61A_CALIBRATION_COMMIT, AR61A_P1_COMMIT, AR61A_R1_CALIBRATION_COMMIT, AR61A_R1_P1_COMMIT, AR61A_RUN_COMMIT, AR61A_SEAL_COMMIT, POST_RUN_NOTES_AR61A } from "../src/lib/capability/engine/agent-runtime/commits-ar61a";
import { AR61A_BASE_COMMIT, AR61A_CALIBRATION_PATH as AR61A_FIRST_CALIBRATION_PATH, AR61A_DURABLE_SNAPSHOT_PATHS as AR61A_FIRST_SNAPSHOT_PATHS, AR61A_P1_PATH as AR61A_FIRST_P1_PATH, AR61A_PREREG_PATH, SMOKE_DISCLOSURE_AR61A, AR61_HEAD_AR61A, DEV_SYSTEMS_AR61A, DURABLE_ARMS_AR61A, REUSED_FILES_AR61A, SEALED_FILES_AR61A, SYSTEMS_AR61A, evaluateAR61A, preregistrationCoreAR61A, scheduleAR61A, type DurableArmAR61A, type ProcessDataAR61A, type RoundAR61A, type TrialAR61A } from "../src/lib/capability/engine/agent-runtime/demo-ar61a";
import { AR61_CALIBRATION_PATH, AR61_DURABLE_COMPLETE_SNAPSHOT_PATH, AR61_DURABLE_MEMORY_SNAPSHOT_PATH, AR61_FIXTURE_PATH, AR61_P1_PATH, AR61_PREREG_PATH, PRIOR_FIXTURES_AR61, SEALED_FILES_AR61 } from "../src/lib/capability/engine/agent-runtime/demo-ar61";
import { LEVEL4_IMPORTED_AR6 } from "../src/lib/capability/engine/agent-runtime/demo-ar6";
import { DepthChooserAR61A, policyFromEvidenceAR61A, policySha256AR61A, type AdaptiveFileAR61A } from "../src/lib/capability/engine/agent-runtime/depth-chooser-ar61a";
import { routeAR61 } from "../src/lib/capability/engine/agent-runtime/routing-ar61";
import { loadDurableAR6, type DurableFileAR6 } from "../src/lib/capability/engine/agent-runtime/durable-ar6";
import { recordIdAR6 } from "../src/lib/capability/engine/agent-runtime/agents-ar6";
import { roeCompareAR6, roeRecheckAR6 } from "../src/lib/capability/engine/agent-runtime/roe-adapter-ar6";
import { ALLOCATIONS_AR5, coreSecondsOfPhasesAR5, costOfPhasesAR5, priceAR5, wallOfPhasesAR5, type AllocationIdAR5 } from "../src/lib/capability/engine/agent-runtime/dispatch-ar5";
import { inputsFor, referenceOutput, sha256Bytes, splitmix32, unitsOf } from "../src/lib/capability/engine/agent-runtime/kernels-ar5";
import { decideAR5, deriveConstantsAR5, encodeOutcomeAR5, type CalibrationMedianAR5, type ConstantsAR5 } from "../src/lib/capability/engine/agent-runtime/policy-ar5";
import { CALIBRATION_SEEDS_AR5, SMOKE_SEEDS_AR5, TEST_SEEDS_AR5, type JobAR5 } from "../src/lib/capability/engine/agent-runtime/suite-ar5";
import { CALIBRATION_SEEDS_AR5A, SMOKE_SEEDS_AR5A, TEST_SEEDS_AR5A } from "../src/lib/capability/engine/agent-runtime/suite-ar5a";
import { CALIBRATION_SEEDS_AR6, SMOKE_SEEDS_AR6, TEST_SEEDS_AR6 } from "../src/lib/capability/engine/agent-runtime/suite-ar6";
import { CALIBRATION_SEEDS_AR61, SMOKE_SEEDS_AR61, TEST_SEEDS_AR61 } from "../src/lib/capability/engine/agent-runtime/suite-ar61";
import { BOOTSTRAP_SEEDS_AR61A_R1 as BOOTSTRAP_SEEDS_AR61A, CALIBRATION_JOBS_AR61A_R1 as CALIBRATION_JOBS_AR61A, CALIBRATION_SEEDS_AR61A_R1 as CALIBRATION_SEEDS_AR61A, DEV_SEEDS_AR61A_R1 as DEV_SEEDS_AR61A, EVAL_SEEDS_AR61A_R1 as EVAL_SEEDS_AR61A, ORDER_SEED_AR61A_R1 as ORDER_SEED_AR61A, OTHER_SEEDS_AR61A_R1 as OTHER_SEEDS_AR61A, RUN_SUITE_AR61A_R1 as RUN_SUITE_AR61A, TAKEN_NUMBERS_AR61A_R1 as TAKEN_NUMBERS_AR61A } from "../src/lib/capability/engine/agent-runtime/suite-ar61a-r1";
import { AR61A_ORIGINAL_PREREG_HASH, AR61A_R1_ADDENDUM_PATH, AR61A_R1_CALIBRATION_PATH as AR61A_CALIBRATION_PATH, AR61A_R1_DURABLE_SNAPSHOT_PATHS as AR61A_DURABLE_SNAPSHOT_PATHS, AR61A_R1_FIXTURE_PATH as AR61A_FIXTURE_PATH, AR61A_R1_P1_PATH as AR61A_P1_PATH, NEW_FILES_AR61A_R1, addendumCoreAR61A_R1, codeHashesAR61A_R1 } from "../src/lib/capability/engine/agent-runtime/addendum-ar61a-r1";
import { BOOTSTRAP_RESAMPLES_AR61A, CALIBRATION_SEEDS_AR61A as FIRST_CALIBRATION_SEEDS, DEV_SEEDS_AR61A as FIRST_DEV_SEEDS, EVAL_SEEDS_AR61A as FIRST_EVAL_SEEDS, OTHER_SEEDS_AR61A as FIRST_OTHER_SEEDS, SMOKE_SEEDS_AR61A, TAKEN_NUMBERS_AR61A as FIRST_TAKEN, TASK_SPECS_AR61A, jobsForAR61A } from "../src/lib/capability/engine/agent-runtime/suite-ar61a";
import { FRESH_SEEDS_AR4 } from "../src/lib/capability/engine/agent-runtime/suite-ar4";
import { FRESH_SEEDS_AR3A } from "../src/lib/capability/engine/agent-runtime/suite-ar3a";
import { FRESH_SEEDS_AR3 } from "../src/lib/capability/engine/agent-runtime/suite-ar3";
import { FRESH_SEEDS_AR2 } from "../src/lib/capability/engine/agent-runtime/suite-ar2";
import { FRESH_SEEDS_V14 } from "../src/lib/capability/engine/virtual-silicon/suite-v14";
import { AR61A_VIEW_PATH, ar61aViewFile } from "../src/lib/capability/engine/agent-runtime/view-ar61a";
import { seal, sha256Text, sortKeys, stableJson } from "../src/lib/capability/engine/hash";
import { AR1_PATHS, AR1_ROUTE } from "./agent-runtime-paths";
import { AR2_PATHS } from "./agent-runtime-ar2-paths";
import { AR3_PATHS } from "./agent-runtime-ar3-paths";
import { AR3A_PATHS } from "./agent-runtime-ar3a-paths";
import { AR4_PATHS } from "./agent-runtime-ar4-paths";
import { AR5_PATHS } from "./agent-runtime-ar5-paths";
import { AR5A_PATHS } from "./agent-runtime-ar5a-paths";
import { AR6_PATHS } from "./agent-runtime-ar6-paths";
import { AR6_1_PATHS, AR6_1_GUARD_EDITS } from "./agent-runtime-ar61-paths";
import { AR6_1A_PATHS, AR6_1A_GUARD_EDITS, AR6_1A_EDITED_AR61_FILES } from "./agent-runtime-ar61a-paths";

const root = join(import.meta.dirname, "..");
const read = (rel: string) => readFileSync(join(root, rel), "utf8");
const git = (...args: string[]) => execFileSync("git", args, { cwd: root, encoding: "utf8", maxBuffer: 1 << 30 });
const BASE = AR61A_BASE_COMMIT;
const AR61_END = AR61_HEAD_AR61A;
const PAGE = AR1_ROUTE;
const AR61_SECTION = "src/components/capability/AgentRuntimeAR61Section.tsx";
const SECTION = "src/components/capability/AgentRuntimeAR61ASection.tsx";
const AR61_CHECK = "scripts/check-agent-runtime-ar61.ts";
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
const ARMS = DURABLE_ARMS_AR61A;
type Arm = DurableArmAR61A;
const AR6_ARMS = ["memory-only", "current"] as const;

type Launch = { phase: string; envKeys: string[]; tmpdir: string; exitCode: number | null; childPid: number; childAliveAfterExit: boolean; tmpRemoved: boolean };
type Start = { phase: string; pid: number; envKeys: string[]; sentinelPresent: boolean; liveWorkers: number };
type LoadRaw = { cost: number; ns: number; fileSha256: string | null; fileAccepted: boolean; calibrationAccepted: boolean; policySha256?: string | null; frozen?: boolean };
type RawProcess = {
  start: Start; trials: TrialAR61A[]; rounds: RoundAR61A[]; references: Record<string, string>; memory_budget_bytes: number; anchors: { tLo: number; tHi: number };
  load: Record<Arm, LoadRaw>; fallback: Record<Arm, { cost: number; verified: boolean } | null>; freeze: { ns: number; cost: number; policySha256: string; persist: { ns: number; cost: number; fileSha256: string; policySha256: string; frozen: boolean } } | null;
  last_persist: Record<Arm, { fileSha256: string; policySha256?: string | null } | null>; policy: ReturnType<typeof policyFromEvidenceAR61A> | null; policy_sha256: string | null; eval_observations: number;
  probes: { allRefused: boolean; durable: Record<string, { refused: boolean }>; ar5a: Record<string, { refused: boolean }>; routing: Record<string, { refused: boolean }>; adaptive: Record<string, { refused: boolean }> } | null; live_workers_after: number;
};
type P0 = { calibration_sha256: string; preregistrationHash: string; preregistration_file_sha256: string; calibration_body_sha256: string; launch: Launch; start: Start; live_workers_after: number; calibration: { trials: TrialAR61A[]; medians: CalibrationMedianAR5[]; constants: ConstantsAR5; fit_ns: number; learning_cost: number; references: { job: string; referenceSha256: string }[]; all_verified: boolean } & Record<string, unknown>; durable_initial: Record<Arm, { cost: number; ns: number; fileSha256: string }> };
type P1File = RawProcess & { fixture_sha256: string; preregistrationHash: string; calibration_sha256: string; launch: Launch; durable_after_p1: Record<Arm, { sha256: string; bytes: number }> };
type Fixture = Record<string, unknown> & { fixture_sha256: string; preregistrationHash: string; preregistration_file_sha256: string; calibration_sha256: string; calibration_file_sha256: string; p1_fixture_sha256: string; p1_file_sha256: string; durable_snapshot_sha256: Record<Arm, string>; launches: { p0: Launch; p1: Launch; p2: Launch }; p2: RawProcess; evaluation: ReturnType<typeof evaluateAR61A>; verdict: string; power: string; acquisition_gate: string; scp_stub: { called: boolean; integrated: boolean }; level4_writes: boolean; phi: boolean; clinical_claims: boolean };

const SNAP = AR61A_DURABLE_SNAPSHOT_PATHS;
const FIRST_SNAP = AR61A_FIRST_SNAPSHOT_PATHS;
const preregText = read(AR61A_PREREG_PATH), addText = read(AR61A_R1_ADDENDUM_PATH), calText = read(AR61A_CALIBRATION_PATH), p1Text = read(AR61A_P1_PATH), fixtureText = read(AR61A_FIXTURE_PATH);
const snapText = Object.fromEntries(ARMS.map((a) => [a, read(SNAP[a])])) as Record<Arm, string>;
const p = JSON.parse(preregText) as Record<string, unknown> & { preregistrationHash: string; runtime: { code_sha256: Record<string, string> }; pre_seal_smoke_tests: string; level4_guard: { tree_at_seal: { files: number; sha256: string } } };
const add = JSON.parse(addText) as Record<string, unknown> & { addendumHash: string; runtime: { code_sha256: Record<string, string> }; machine: { first_run_fingerprint: { sha256: string }; current_fingerprint: { sha256: string } }; original_preregistration: { preregistrationHash: string; file_sha256: string } };
const H = add.addendumHash;
const c = JSON.parse(calText) as P0;
const p1 = JSON.parse(p1Text) as P1File;
const f = JSON.parse(fixtureText) as Fixture & { original_preregistration_hash: string; addendum_path: string };
const p2 = f.p2;

// 1. Order: AR-6.1 head -> seal -> (superseded first-run P0, P1) -> addendum -> r1 P0 -> r1 P1 (+ three snapshots) -> P2
const FIRST = [AR61A_FIRST_CALIBRATION_PATH, AR61A_FIRST_P1_PATH, ...Object.values(FIRST_SNAP)];
const pa = addedBy(AR61A_PREREG_PATH), aa = addedBy(AR61A_R1_ADDENDUM_PATH), ca = addedBy(AR61A_CALIBRATION_PATH), p1a = addedBy(AR61A_P1_PATH), fa = addedBy(AR61A_FIXTURE_PATH);
check("added once each: the preregistration by the seal commit, the addendum by the addendum commit, the redo P0 calibration by the r1 calibration commit, the redo P1 fixture and its three durable snapshots by the r1 P1 commit, the fixture by the run commit; the superseded first-run P0 / P1 artifacts by 7bfb453b / 1aa7b14f",
  pa.join() === AR61A_SEAL_COMMIT && aa.join() === AR61A_ADDENDUM_COMMIT && ca.join() === AR61A_R1_CALIBRATION_COMMIT && p1a.join() === AR61A_R1_P1_COMMIT && ARMS.every((a) => addedBy(SNAP[a]).join() === AR61A_R1_P1_COMMIT) && fa.join() === AR61A_RUN_COMMIT
  && addedBy(AR61A_FIRST_CALIBRATION_PATH).join() === AR61A_CALIBRATION_COMMIT && addedBy(AR61A_FIRST_P1_PATH).join() === AR61A_P1_COMMIT && ARMS.every((a) => addedBy(FIRST_SNAP[a]).join() === AR61A_P1_COMMIT), `${pa} / ${aa} / ${ca} / ${p1a} / ${fa}`);
const namesBetween = (a: string, b: string) => git("diff", "--name-only", a, b).trim().split("\n").filter(Boolean).sort().join(",");
check("commit order: AR-6.1 head -> seal -> superseded calibration -> superseded P1 -> addendum -> r1 calibration -> r1 P1 -> run (stacked on the same branch, no rewrite); each run commit adds only its own artifacts; the addendum commit adds only the addendum, the r1 seed module, the addendum module and the r1 launcher",
  isAncestor(AR61_END, AR61A_SEAL_COMMIT) && isAncestor(AR61A_SEAL_COMMIT, AR61A_CALIBRATION_COMMIT) && isAncestor(AR61A_CALIBRATION_COMMIT, AR61A_P1_COMMIT) && isAncestor(AR61A_P1_COMMIT, AR61A_ADDENDUM_COMMIT) && isAncestor(AR61A_ADDENDUM_COMMIT, AR61A_R1_CALIBRATION_COMMIT) && isAncestor(AR61A_R1_CALIBRATION_COMMIT, AR61A_R1_P1_COMMIT) && isAncestor(AR61A_R1_P1_COMMIT, AR61A_RUN_COMMIT)
  && namesBetween(AR61_END, AR61A_SEAL_COMMIT) === [AR61A_PREREG_PATH, ...SEALED_FILES_AR61A, "package.json"].sort().join(",")
  && namesBetween(AR61A_P1_COMMIT, AR61A_ADDENDUM_COMMIT) === [AR61A_R1_ADDENDUM_PATH, ...NEW_FILES_AR61A_R1].sort().join(",")
  && namesBetween(AR61A_ADDENDUM_COMMIT, AR61A_R1_CALIBRATION_COMMIT) === AR61A_CALIBRATION_PATH && namesBetween(AR61A_R1_CALIBRATION_COMMIT, AR61A_R1_P1_COMMIT) === [...Object.values(SNAP), AR61A_P1_PATH].sort().join(",") && namesBetween(AR61A_R1_P1_COMMIT, AR61A_RUN_COMMIT) === AR61A_FIXTURE_PATH);
check("every AR-6.1a artifact is byte-identical to its commit, and the superseded first-run P0 / P1 artifacts stay byte-identical in the tree (history, not used for the verdict)",
  preregText === git("show", `${AR61A_SEAL_COMMIT}:${AR61A_PREREG_PATH}`) && addText === git("show", `${AR61A_ADDENDUM_COMMIT}:${AR61A_R1_ADDENDUM_PATH}`) && calText === git("show", `${AR61A_R1_CALIBRATION_COMMIT}:${AR61A_CALIBRATION_PATH}`) && p1Text === git("show", `${AR61A_R1_P1_COMMIT}:${AR61A_P1_PATH}`)
  && ARMS.every((a) => snapText[a] === git("show", `${AR61A_R1_P1_COMMIT}:${SNAP[a]}`)) && fixtureText === git("show", `${AR61A_RUN_COMMIT}:${AR61A_FIXTURE_PATH}`)
  && FIRST.every((rel) => read(rel) === git("show", `${AR61A_P1_COMMIT}:${rel}`)));
check("all hashes recompute and chain: the addendum binds the original preregistration 33b781b1… (unchanged); the redo calibration, P1 and fixture carry the addendum hash; the fixture cites the calibration, P1 and the three snapshots",
  reseal(preregText, "preregistrationHash") && reseal(addText, "addendumHash") && reseal(calText, "calibration_sha256") && reseal(p1Text, "fixture_sha256") && reseal(fixtureText, "fixture_sha256")
  && p.preregistrationHash === AR61A_ORIGINAL_PREREG_HASH && add.original_preregistration.preregistrationHash === p.preregistrationHash && add.original_preregistration.file_sha256 === sha256Text(preregText)
  && c.preregistrationHash === H && c.preregistration_file_sha256 === sha256Text(addText) && p1.preregistrationHash === H && p1.calibration_sha256 === c.calibration_sha256
  && f.preregistrationHash === H && f.original_preregistration_hash === p.preregistrationHash && f.preregistration_file_sha256 === sha256Text(addText) && f.calibration_sha256 === c.calibration_sha256 && f.calibration_file_sha256 === sha256Text(calText)
  && f.p1_fixture_sha256 === p1.fixture_sha256 && f.p1_file_sha256 === sha256Text(p1Text) && ARMS.every((a) => f.durable_snapshot_sha256[a] === sha256Text(snapText[a]) && p1.durable_after_p1[a].sha256 === sha256Text(snapText[a]))
  && c.calibration_body_sha256 === sha256Text(stableJson(c.calibration)));
check("neither the preregistration nor the addendum carries a result; smoke disclosures are written (original: 3219 smoke seeds, SMOKE_DEV_ROUNDS 12 -> 16; addendum: one launcher smoke on the sealed smoke suite before the addendum seal)",
  ![preregText, addText].some((t) => /"(trials|medians|evaluation|learning_cost|totals|segments)"\s*:/.test(t)) && p.pre_seal_smoke_tests === SMOKE_DISCLOSURE_AR61A && /SMOKE_DEV_ROUNDS 12 -> 16/.test(p.pre_seal_smoke_tests) && /3219/.test(String(add.pre_seal_smoke)));

// 2. Sealed code unchanged; preregistered fields equal the code
const sealedNow = Object.fromEntries([...SEALED_FILES_AR61A, ...REUSED_FILES_AR61A, ...LEVEL4_IMPORTED_AR6].map((rel) => [rel, sha256Text(read(rel))]));
check(`the ${SEALED_FILES_AR61A.length} sealed AR-6.1a files, the ${REUSED_FILES_AR61A.length} reused files and the ${LEVEL4_IMPORTED_AR6.length} Level 4 files ROE loads hash as at the seal (no sealed code changed for the redo), the sealed files are unchanged at every AR-6.1a commit, and the three addendum files hash as at the addendum seal`,
  stableJson(sealedNow) === stableJson(p.runtime.code_sha256) && [AR61A_CALIBRATION_COMMIT, AR61A_P1_COMMIT, AR61A_ADDENDUM_COMMIT, AR61A_R1_CALIBRATION_COMMIT, AR61A_R1_P1_COMMIT, AR61A_RUN_COMMIT].every((commit) => SEALED_FILES_AR61A.every((rel) => git("show", `${commit}:${rel}`) === read(rel)))
  && stableJson(codeHashesAR61A_R1(root)) === stableJson(add.runtime.code_sha256));
const core = preregistrationCoreAR61A(root) as Record<string, unknown>;
const coreDiff = Object.keys(core).filter((k) => stableJson(core[k]) !== stableJson(p[k]));
check("every preregistered rule, condition, threshold, seed, constant, the investigation and the round derivation equal what the sealed code recomputes from the pinned sealed AR-6.1 / AR-6 / AR-5a fixtures", coreDiff.length === 0, coreDiff.join(", "));
const addCore = addendumCoreAR61A_R1(root) as Record<string, unknown>;
const addDiff = Object.keys(addCore).filter((k) => k !== "machine" && stableJson(addCore[k]) !== stableJson(add[k]));
check(`every addendum field (reason, unchanged rules, superseded commits, retry rule, attempts, seeds, paths, commit order) equals what the code recomputes; the first-run fingerprint recorded in it equals the superseded calibration's (${add.machine.first_run_fingerprint.sha256.slice(0, 12)}…) and differs from the redo machine's (${add.machine.current_fingerprint.sha256.slice(0, 12)}…)`,
  addDiff.length === 0 && stableJson((addCore.machine as { first_run_fingerprint: unknown }).first_run_fingerprint) === stableJson(add.machine.first_run_fingerprint) && add.machine.first_run_fingerprint.sha256 !== add.machine.current_fingerprint.sha256, addDiff.join(", "));
const L4 = ["src", "lib", "level4"].join("/");
const level4Changed = `${git("diff", "--name-only", BASE, "--", L4)}${git("ls-files", "--others", "--exclude-standard", "--", L4)}`.trim();
check("Level 4 untouched: every Level 4 file byte-identical to the base at every AR-6.1a commit and in the working tree", level4Changed === "" && [AR61A_SEAL_COMMIT, AR61A_CALIBRATION_COMMIT, AR61A_P1_COMMIT, AR61A_ADDENDUM_COMMIT, AR61A_R1_CALIBRATION_COMMIT, AR61A_R1_P1_COMMIT, AR61A_RUN_COMMIT, "HEAD"].every((commit) => git("diff", "--name-only", BASE, commit, "--", L4).trim() === ""), level4Changed);
const chooser = "src/lib/capability/engine/tetrahedral/adaptive.ts", routing = "src/lib/capability/engine/agent-runtime/routing-ar61.ts";
check("the existing chooser (tetrahedral/adaptive.ts) is byte-identical to the base and routing-ar61.ts to the AR-6.1 head (frozen reference; the adaptive chooser is a separate new module)", read(chooser) === git("show", `${BASE}:${chooser}`) && read(routing) === git("show", `${AR61_END}:${routing}`) && !/export function (selectInitialDepth|adjustDepth)/.test(read("src/lib/capability/engine/agent-runtime/depth-chooser-ar61a.ts")));
check("ROE is imported read-only through the unchanged AR-6 adapter", LEVEL4_IMPORTED_AR6.every((rel) => read(rel) === git("show", `${BASE}:${rel}`)));
const ar61Files = [...AR6_1_PATHS.filter((rel) => !AR6_1_GUARD_EDITS.includes(rel) && !AR6_1A_EDITED_AR61_FILES.includes(rel)), AR61_PREREG_PATH, AR61_CALIBRATION_PATH, AR61_P1_PATH, AR61_DURABLE_COMPLETE_SNAPSHOT_PATH, AR61_DURABLE_MEMORY_SNAPSHOT_PATH, AR61_FIXTURE_PATH, ...SEALED_FILES_AR61];
const ar61Changed = [...new Set(ar61Files)].filter((rel) => !existsSync(join(root, rel)) || read(rel) !== git("show", `${AR61_END}:${rel}`));
check(`every original AR-6.1 file (${new Set(ar61Files).size}: ar-6.1*.json, the sealed AR-6.1 scripts, routing-ar61.ts, view, commits, data, paths) is byte-identical to the AR-6.1 head; the original NOT MET stays as history`, ar61Changed.length === 0, ar61Changed.join(", "));

// 3. Seeds (redo: one new prefix, 3220)
const allSeeds = [...EVAL_SEEDS_AR61A, ...DEV_SEEDS_AR61A, ...CALIBRATION_SEEDS_AR61A, ...OTHER_SEEDS_AR61A];
const earlier = new Set([...FIRST_EVAL_SEEDS, ...FIRST_DEV_SEEDS, ...FIRST_CALIBRATION_SEEDS, ...FIRST_OTHER_SEEDS, ...SMOKE_SEEDS_AR61A, ...FIRST_TAKEN, ...TEST_SEEDS_AR61, ...CALIBRATION_SEEDS_AR61, ...SMOKE_SEEDS_AR61, ...TEST_SEEDS_AR6, ...CALIBRATION_SEEDS_AR6, ...SMOKE_SEEDS_AR6, ...TEST_SEEDS_AR5A, ...CALIBRATION_SEEDS_AR5A, ...SMOKE_SEEDS_AR5A, ...TEST_SEEDS_AR5, ...CALIBRATION_SEEDS_AR5, ...SMOKE_SEEDS_AR5, ...FRESH_SEEDS_AR4, ...FRESH_SEEDS_AR3A, ...FRESH_SEEDS_AR3, ...FRESH_SEEDS_AR2, ...FRESH_SEEDS_V14]);
const SEED_RE = "(^|[^0-9.])3220[0-9]{4}([^0-9]|$)";
const baseHits = new Set(((() => { try { return git("grep", "-h", "-o", "-E", SEED_RE, AR61A_P1_COMMIT, "--", "."); } catch { return ""; } })().match(/3220[0-9]{4}/g) ?? []).map(Number));
const histHits = new Set((git("log", AR61A_P1_COMMIT, "-p", "--format=", "-G", SEED_RE).match(/(?<![0-9.])3220[0-9]{4}(?![0-9])/g) ?? []).map(Number));
const taken = new Set(TAKEN_NUMBERS_AR61A);
const devSet = new Set(DEV_SEEDS_AR61A);
check(`redo seeds, one new prefix 3220: ${EVAL_SEEDS_AR61A.length} evaluation (odd), ${DEV_SEEDS_AR61A.length} development (even), ${CALIBRATION_SEEDS_AR61A.length} calibration, order + 4 bootstrap; all unique, development and evaluation disjoint, none used by the first run (3216-3219) or by AR-2 to AR-6.1 or V1.4, none equal to any of the ${taken.size} 3220xxxx numbers already in the repository or its history before the addendum (all listed as taken)`,
  new Set(allSeeds).size === allSeeds.length && EVAL_SEEDS_AR61A.every((s) => !devSet.has(s) && s % 2 === 1) && DEV_SEEDS_AR61A.every((s) => s % 2 === 0) && allSeeds.every((s) => !earlier.has(s) && !taken.has(s) && /^3220/.test(String(s))) && [...baseHits, ...histHits].every((n) => taken.has(n)), [...baseHits, ...histHits].filter((n) => !taken.has(n)).join(","));

// 4. Outputs vs independent references
const refOf = (job: JobAR5) => sha256Bytes(referenceOutput(job.params, job.seeds, inputsFor(job.params, job.seeds)));
const refs: Record<string, string> = {};
for (const proc of [1, 2] as const) for (const st of scheduleAR61A(proc, RUN_SUITE_AR61A)) { const seg = st.segment === "dev" ? "dev" : "eval"; for (const job of jobsForAR61A(RUN_SUITE_AR61A, seg, st.index)) refs[`${seg}|${st.index}|${job.id}`] = refOf(job); }
const calRefs = Object.fromEntries(CALIBRATION_JOBS_AR61A.map((job) => [job.id, refOf(job)]));
check(`the reference output hashes recompute from the seeds for all ${Object.keys(refs).length} development and evaluation instances and the ${CALIBRATION_JOBS_AR61A.length} calibration jobs, and equal the recorded ones`,
  stableJson(refs) === stableJson({ ...p1.references, ...p2.references }) && c.calibration.references.length === CALIBRATION_JOBS_AR61A.length && c.calibration.references.every((r) => calRefs[r.job] === r.referenceSha256));
const devRefs = new Set(Object.entries(refs).filter(([k]) => k.startsWith("dev|")).map(([, v]) => v));
const evalRefs = Object.entries(refs).filter(([k]) => k.startsWith("eval|")).map(([, v]) => v);
const priorText = [...PRIOR_FIXTURES_AR61, AR61_P1_PATH, AR61_FIXTURE_PATH, AR61A_FIRST_P1_PATH].map((rel) => read(rel)).join("\n");
const allRefs = [...new Set(Object.values(refs))];
// N7: the sealed AR-5 sieve kernel reads only seeds[0] % 10000, so a fresh seed whose last four digits match an earlier run's seed
// reproduces that run's sieve range. Every non-sieve instance must be new; the sieve repeats are counted and disclosed (N7).
const priorHits = Object.entries(refs).filter(([, v]) => priorText.includes(v)).map(([k]) => k);
const SIEVE_REPEATS_N7 = 52;
check(`fresh inputs: all ${allRefs.length} instances distinct; no evaluation instance equals a development instance; no non-sieve instance occurs in the superseded first-run P1, AR-6.1 or any earlier AR-5 / AR-5a / AR-6 fixture; ${priorHits.length} evaluation sieve instances repeat an earlier sieve range (seed mod 10000 in the sealed kernel; disclosed as N7)`,
  allRefs.length === Object.keys(refs).length && evalRefs.every((r) => !devRefs.has(r)) && priorHits.every((k) => k.startsWith("eval|") && /\|u-sieve-/.test(k)) && priorHits.length === SIEVE_REPEATS_N7
  && POST_RUN_NOTES_AR61A.some((n) => n.id === "N7" && n.note.includes(`${SIEVE_REPEATS_N7} of`)), String(priorHits.length));
const testTrials = [...p1.trials, ...p2.trials];
const refKey = (t: TrialAR61A) => `${t.segment === "dev" ? "dev" : "eval"}|${t.index}|${t.job}`;
check(`every one of ${testTrials.length + c.calibration.trials.length} recorded trials completed and its delivered output equals its instance's reference (bit-exact)`,
  c.calibration.trials.every((t) => t.ok && t.verified && t.outputSha256 === calRefs[t.job]) && testTrials.every((t) => t.ok && t.verified && t.outputSha256 === refs[refKey(t)]));

// 5. Costs
const heldOf = (id: string) => ALLOCATIONS_AR5.find((a) => a.id === id)!.held;
const allTrials = [...testTrials, ...c.calibration.trials];
check("every trial's cost, wall-clock and core-seconds recompute from its recorded phases and allocation (AR-5 price formula)",
  allTrials.every((t) => t.held === heldOf(t.allocation) && t.cost === costOfPhasesAR5(t.phases, t.held) && t.wall === wallOfPhasesAR5(t.phases) && t.coreSeconds === coreSecondsOfPhasesAR5(t.phases, t.held)));
check("every trial left no worker alive; every killed worker attempt was retried and charged (an inline overrun is the single legal attempt)", allTrials.every((t) => t.liveWorkersAfter === 0 && (t.attempts[t.attempts.length - 1]!.outcome === "ok" || (t.allocation === "inline" && t.attempts.length === 1 && t.attempts[0]!.outcome === "inline-overrun")) && (t.attempts.length === 1) === (t.phases.failedAttempts === 0)) && c.live_workers_after === 0 && p1.live_workers_after === 0 && p2.live_workers_after === 0);
const measuredRounds = [...p1.rounds, ...p2.rounds].filter((r) => r.stage === "measured");
const price1 = (ns: number) => (ns * priceAR5(1)) / 1e9;
const fixedOf = (raw: RawProcess, withP0: boolean, a: Arm) => (withP0 ? c.calibration.learning_cost + c.durable_initial[a].cost : 0) + raw.load[a].cost + (raw.fallback[a]?.cost ?? 0) + (a === "adaptive" && raw.freeze ? raw.freeze.cost : 0);
const fixed1 = Object.fromEntries(ARMS.map((a) => [a, fixedOf(p1, true, a)])) as Record<Arm, number>, fixed2 = Object.fromEntries(ARMS.map((a) => [a, fixedOf(p2, false, a)])) as Record<Arm, number>;
const decisionArms = testTrials.filter((t) => t.stage === "measured" && (t.system === "memory-only" || t.system === "current" || t.system === "adaptive"));
check(`every cost is counted: P0 calibration ${c.calibration.learning_cost.toFixed(4)} charged in full to each of the three durable arms, each arm's initial persist, its loads in both processes, adaptive's freeze and freeze-time persist, every per-round persist (${measuredRounds.length} rounds x 3 files), every decision, recall, delegation, ROE / learn and write phase; no fallback recalibration`,
  ARMS.every((a) => c.durable_initial[a].cost === price1(c.durable_initial[a].ns) && [p1, p2].every((x) => x.load[a].cost === price1(x.load[a].ns) && x.fallback[a] === null) && measuredRounds.every((r) => r.persist[a] !== null && r.persist[a]!.cost === price1(r.persist[a]!.ns)))
  && p1.freeze !== null && p1.freeze.cost === price1(p1.freeze.ns) && p1.freeze.persist.cost === price1(p1.freeze.persist.ns) && p1.freeze.persist.ns <= p1.freeze.ns && p2.freeze === null
  && decisionArms.every((t) => t.phases.decision > 0 && t.phases.memoryWrite >= 0 && (t.system === "adaptive" || t.phases.memoryRead > 0))
  && stableJson(f.evaluation.fixed) === stableJson({ p1: fixed1, p2: fixed2 }));
const mediansOf = (trials: TrialAR61A[]): CalibrationMedianAR5[] => CALIBRATION_JOBS_AR61A.flatMap((job) => ALLOCATIONS_AR5.map((a) => { const rows = trials.filter((t) => t.stage === "calibration" && t.job === job.id && t.allocation === a.id); return { job: job.id, params: job.params, allocation: a.id, medianCost: median(rows.map((t) => t.cost)), medianWall: median(rows.map((t) => t.wall)), medianPeakRss: median(rows.map((t) => t.peakRssBytes)) }; }));
check("the P0 calibration (shared by the three durable arms): medians, constants and learning cost re-derive by the AR-5 formula",
  stableJson(mediansOf(c.calibration.trials)) === stableJson(c.calibration.medians) && stableJson(deriveConstantsAR5(c.calibration.medians)) === stableJson(c.calibration.constants) && c.calibration.learning_cost === c.calibration.trials.reduce((s, t) => s + t.cost, 0) + (c.calibration.fit_ns * (1 + 1 / 8)) / 1e9 && c.calibration.all_verified);

// 6. Durable snapshots
const snapLoads = Object.fromEntries(AR6_ARMS.map((a) => { const file = JSON.parse(snapText[a]) as DurableFileAR6; return [a, { file, load: loadDurableAR6(join(root, SNAP[a]), { preregistrationHash: H, fingerprintSha256: file.machineFingerprint.sha256 }) }]; })) as Record<"memory-only" | "current", { file: DurableFileAR6; load: ReturnType<typeof loadDurableAR6> }>;
check(`the memory-only and current durable snapshots re-load (fingerprint from the file): accepted, calibration = P0's, none rejected; their sha equal P1's last persists and P2's loads`,
  AR6_ARMS.every((a) => { const s = snapLoads[a]; return s.load.fileAccepted && s.load.rejected.length === 0 && stableJson(s.load.constants) === stableJson(c.calibration.constants) && s.file.calibration.body.calibrationSha256 === c.calibration_body_sha256 && p2.load[a].fileSha256 === sha256Text(snapText[a]) && p1.last_persist[a]?.fileSha256 === sha256Text(snapText[a]); }));
const canonA = (v: unknown) => JSON.stringify(sortKeys(v));
const adaFile = JSON.parse(snapText.adaptive) as AdaptiveFileAR61A;
const { fileChecksum: adaChecksum, ...adaBody } = adaFile;
check("the adaptive durable snapshot verifies independently of the machine: file checksum, preregistration hash, P0 calibration record, frozen = true, policy sha256 = sha256(policy) = the sha frozen in P1 = P2's loaded sha, and the policy re-derives from the stored development evidence",
  sha256Text(canonA(adaBody)) === adaChecksum && adaFile.preregistrationHash === H && adaFile.calibration.body.calibrationSha256 === c.calibration_body_sha256 && adaFile.frozen && adaFile.policy !== null
  && adaFile.policySha256 === policySha256AR61A(adaFile.policy) && adaFile.policySha256 === p1.freeze?.policySha256 && p2.load.adaptive.policySha256 === adaFile.policySha256 && p2.load.adaptive.fileSha256 === sha256Text(snapText.adaptive) && p1.last_persist.adaptive?.fileSha256 === sha256Text(snapText.adaptive)
  && canonA(policyFromEvidenceAR61A(adaFile.evidence)) === canonA(adaFile.policy) && adaFile.evalObservations === p1.eval_observations);

// 7. Schedule and decisions
const shuffle = <T,>(items: T[], seed: number) => { const next = splitmix32(seed); const out = items.slice(); for (let i = out.length - 1; i > 0; i -= 1) { const j = next() % (i + 1); const t = out[i]!; out[i] = out[j]!; out[j] = t; } return out; };
const expected = ([1, 2] as const).flatMap((proc) => scheduleAR61A(proc, RUN_SUITE_AR61A).flatMap((st, r) => { const systems = st.segment === "dev" ? DEV_SYSTEMS_AR61A : SYSTEMS_AR61A; return shuffle(TASK_SPECS_AR61A.flatMap((s) => systems.map((sys) => `${proc}|${st.segment}|${st.index}|${st.stage}|${r}|${s.id}|${sys}`)), ORDER_SEED_AR61A + 1000 * proc + r); }));
check(`schedule: P1 = 1 warmup + ${RUN_SUITE_AR61A.devRounds} development rounds (3 decision arms) + ${RUN_SUITE_AR61A.evalRounds} E1 rounds (6 systems); P2 = 1 warmup + ${RUN_SUITE_AR61A.evalRounds} E2 rounds; ${expected.length} trials in exactly the seeded interleaved order`, testTrials.map((t) => `${t.process}|${t.segment}|${t.index}|${t.stage}|${t.round}|${t.job}|${t.system}`).join(",") === expected.join(","));
const specOf = new Map(TASK_SPECS_AR61A.map((s) => [s.id, s]));
const K0 = c.calibration.constants;
const anchors = p1.anchors;
const routeOk = testTrials.filter((t) => t.system === "current").every((t) => {
  const pr = t.process === 1 ? p1 : p2;
  const r = routeAR61(specOf.get(t.job)!.params, K0, pr.memory_budget_bytes, t.remembered ?? {}, t.durable!.recallRefused, anchors);
  const rest = Object.fromEntries(Object.entries(r).filter(([k]) => k !== "decision"));
  return r.choice === t.allocation && stableJson(rest) === stableJson(t.durable!.route) && stableJson(r.decision) === stableJson(t.decision);
});
const sealedAnchors = (JSON.parse(read(AR61_PREREG_PATH)) as { routing_option: { anchors: unknown } }).routing_option.anchors;
check("every current-chooser decision re-derives: the unchanged routeAR61 (AR-6.1 adapter + unchanged tetrahedral chooser, AR-6.1's sealed anchors) on the recorded remembered costs gives the recorded scale, depths, adjust action and allocation", routeOk && stableJson(anchors) === stableJson(sealedAnchors) && stableJson(p2.anchors) === stableJson(sealedAnchors));
const decideOk = testTrials.filter((t) => t.system === "memory-only").every((t) => { const pr = t.process === 1 ? p1 : p2; return stableJson(decideAR5(specOf.get(t.job)!.params, K0, pr.memory_budget_bytes, t.remembered ?? {})) === stableJson(t.decision) && t.decision!.choice === t.allocation; });
check("every memory-only decision re-derives with decideAR5 from its recorded remembered costs (P0 constants)", decideOk);
const indexOf = new Map(TASK_SPECS_AR61A.map((s, i) => [s.id, i]));
const snapCosts = (job: string) => snapLoads["memory-only"].load.memory.recallInstances(indexOf.get(job)!, 999) as Partial<Record<AllocationIdAR5, number[]>>;
const isSubsequence = (sub: readonly number[], full: readonly number[]) => { let i = 0; for (const x of full) if (i < sub.length && sub[i] === x) i += 1; return i === sub.length; };
const mo = testTrials.filter((t) => t.system === "memory-only" && t.stage === "measured");
check("memory-only's recall is frozen (AR-6.1 definition, N5 eviction disclosed): empty in every P1 decision; in every P2 decision only costs the committed P1 snapshot admits for that job, in order; exactly the snapshot's costs in P2 round 1",
  mo.filter((t) => t.process === 1).every((t) => Object.keys(t.remembered ?? {}).length === 0) && mo.filter((t) => t.process === 2).every((t) => Object.entries(t.remembered ?? {}).every(([a, costs]) => isSubsequence(costs!, snapCosts(t.job)[a as AllocationIdAR5] ?? []))) && mo.filter((t) => t.process === 2 && t.round === 1).every((t) => stableJson(t.remembered) === stableJson(snapCosts(t.job))));
const outCost = (t: { phases: object; held: number }) => costOfPhasesAR5({ ...(t.phases as Parameters<typeof costOfPhasesAR5>[0]), memoryWrite: 0 }, t.held);
const durableMeasured = testTrials.filter((t) => (t.system === "current" || t.system === "memory-only") && t.stage === "measured");
const roeOk = durableMeasured.every((t) => { const d = t.durable!; const ref = refs[refKey(t)]!; const g = t.process * 100000 + t.round; const recomputed = roeCompareAR6({ prior: t.decision!.predicted[t.allocation].cost, remembered: (t.remembered ?? {})[t.allocation] ?? [], measured: outCost(t), verified: t.verified && t.outputSha256 === ref, firstAttemptWithinBound: t.ok && t.attempts.length === 1, duplicate: false }); return d.roe !== null && roeRecheckAR6(d.roe) && d.roe.retain === recomputed.retain && d.roe.delta_e === recomputed.delta_e && d.recordId === recordIdAR6(indexOf.get(t.job)!, encodeOutcomeAR5({ job: indexOf.get(t.job)!, allocation: t.allocation, round: g, verified: t.verified, cost: outCost(t), outputSha256: t.outputSha256! }), ref.slice(0, 16)) && d.written === (d.roe.retain && d.writeGate === null); });
check(`every one of ${durableMeasured.length} ROE decisions (current and memory-only) re-derives through roe.ts gatedImprovement; record ids recompute; written iff retained and the write gate passed`, roeOk);
// Adaptive: replay the new chooser over the recorded P1 sequence.
const replay = new DepthChooserAR61A();
let replayOk = true;
let frozenAt: string | null = null;
for (const t of p1.trials.filter((x) => x.system === "adaptive")) {
  if (t.segment === "E1" && frozenAt === null) frozenAt = replay.freeze().sha256;
  const pk = replay.pick(specOf.get(t.job)!.params, K0, p1.memory_budget_bytes, anchors, t.stage === "measured" && t.segment === "dev");
  if (stableJson(pk) !== stableJson(t.adaptive!.pick) || pk.choice !== t.allocation) { replayOk = false; break; }
  if (t.stage === "measured" && t.segment === "dev") { const lr = replay.learn(pk, { cost: outCost(t), verified: t.verified && t.outputSha256 === refs[refKey(t)], firstAttemptWithinBound: t.ok && t.attempts.length === 1 }); if (stableJson(lr) !== stableJson(t.adaptive!.learn)) { replayOk = false; break; } }
  else if (t.adaptive!.learn !== null) { replayOk = false; break; }
}
check("every adaptive decision re-derives by replaying the new chooser over the recorded development outcomes (cost without the write phase, verified, first attempt): identical picks, modes and confidences, identical learn() results; the replayed freeze gives the recorded policy and sha256",
  replayOk && frozenAt !== null && frozenAt === p1.freeze?.policySha256 && canonA(replay.policy) === canonA(p1.policy) && p1.policy_sha256 === frozenAt);
const p2Ada = p2.trials.filter((t) => t.system === "adaptive");
check("P2 (fresh process): every adaptive pick is the frozen policy entry of its cell loaded from the durable file (mode frozen, same confidence); no learn() in E1 or E2",
  p2Ada.length > 0 && p2Ada.every((t) => { const e = adaFile.policy!.cells[t.adaptive!.pick.cell]; return e !== undefined && t.adaptive!.pick.mode === "frozen" && t.allocation === e.pick && t.adaptive!.pick.confidence === e.confidence && t.adaptive!.learn === null; })
  && p1.trials.filter((t) => t.system === "adaptive" && t.segment === "E1").every((t) => t.adaptive!.learn === null && t.adaptive!.pick.mode === "frozen"));
const evalPersists = measuredRounds.filter((r) => r.segment !== "dev").map((r) => r.persist.adaptive!);
check(`the policy stayed frozen: all ${evalPersists.length} evaluation-time persists carry frozen = true and the frozen sha256; all development persists carry frozen = false; the freeze happened after the last development round and before the first evaluation task was prepared`,
  evalPersists.every((x) => x.frozen && x.policySha256 === p1.freeze!.policySha256) && measuredRounds.filter((r) => r.segment === "dev").every((r) => r.persist.adaptive !== null && !r.persist.adaptive.frozen && r.persist.adaptive.policySha256 === null) && p1.freeze!.persist.frozen);

// 8. Flows and probes
const flowOk = measuredRounds.every((r) => { const systems = r.segment === "dev" ? DEV_SYSTEMS_AR61A : SYSTEMS_AR61A; return systems.every((s) => { const rows = testTrials.filter((t) => t.process === r.process && t.round === r.round && t.system === s); const exp: Record<string, { inflow: number; outflow: number }> = {}; for (const t of rows) { const e = (exp[t.allocation] ??= { inflow: 0, outflow: 0 }); const u = unitsOf(specOf.get(t.job)!.params); e.inflow += u; if (t.ok && t.verified && t.outputSha256 === refs[refKey(t)]) e.outflow += u; } return stableJson(exp) === stableJson(r.flow[s]); }); });
check(`work-unit flows recompute from the trials; div X = 0 logged only (max |inflow - outflow| = ${f.evaluation.divergence.maxAbs}; a design hypothesis, not a success criterion)`, flowOk);
const probes = p2.probes!;
check(`probes: AR-6 D1-D9, AR-5a P1-P8, routing R1-R4 and adaptive A1-A5 (${Object.keys(probes.adaptive).length}) all refused`, probes.allRefused && [probes.durable, probes.ar5a, probes.routing, probes.adaptive].every((g) => Object.values(g).every((x) => x.refused)) && Object.keys(probes.adaptive).join() === "A1,A2,A3,A4,A5");
check("restart: P0, P1, P2 were separate OS processes with cleared environments; each exited and its TMPDIR was removed; P2 started without P1's sentinel",
  [f.launches.p0, f.launches.p1, f.launches.p2].every((l) => l.exitCode === 0 && l.childAliveAfterExit === false && l.tmpRemoved && l.envKeys.every((k) => ["AR61A_PEER_TMP", "AR61A_PREREG_HASH", "HOME", "PATH", "TMPDIR", "TSX_TSCONFIG_PATH"].includes(k)))
  && new Set([c.start.pid, p1.start.pid, p2.start.pid]).size === 3 && p2.start.sentinelPresent === false && p2.start.liveWorkers === 0);

// 9. Evaluation recomputes
const pd = (raw: RawProcess, fixed: Record<Arm, number>): ProcessDataAR61A => ({ trials: raw.trials, rounds: raw.rounds, references: raw.references, fixed });
const ev = evaluateAR61A({
  p1: pd(p1, fixed1), p2: pd(p2, fixed2), jobs: TASK_SPECS_AR61A.map((s) => s.id), devRounds: RUN_SUITE_AR61A.devRounds, evalRounds: RUN_SUITE_AR61A.evalRounds,
  calibrationsVerified: c.calibration.all_verified, probesRefused: probes.allRefused,
  restart: { ...(Object.fromEntries(ARMS.map((a) => [a, { fileAccepted: p2.load[a].fileAccepted, calibrationAccepted: p2.load[a].calibrationAccepted, loadedSha256: p2.load[a].fileSha256, p1LastPersistSha256: p1.last_persist[a]?.fileSha256 ?? null }])) as Record<Arm, { fileAccepted: boolean; calibrationAccepted: boolean; loadedSha256: string | null; p1LastPersistSha256: string | null }>), adaptivePolicy: { frozenSha256: p1.freeze?.policySha256 ?? null, loadedSha256: p2.load.adaptive.policySha256 ?? null, p1LastPersistPolicySha256: p1.last_persist.adaptive?.policySha256 ?? null } },
  seeds: BOOTSTRAP_SEEDS_AR61A, resamples: BOOTSTRAP_RESAMPLES_AR61A,
});
check(`segment and window totals, the four gaps and paired bootstrap CIs, accuracy vs the forced-depth oracle, calibration (Brier, ECE, high-confidence wrong), stay-shallow / go-deeper recall, routing, restart survival and the verdict (${ev.verdict}) recompute exactly from the recorded raw trials`, stableJson(ev) === stableJson(f.evaluation) && f.verdict === ev.verdict);
check(`overall = fixed + development + E1 + E2 per arm and after-restart = P2 fixed + E2 (sums recomputed independently): adaptive ${ev.overall.adaptive.toFixed(4)} / ${ev.e2Window.adaptive.toFixed(4)}`, ARMS.every((a) => Math.abs(ev.overall[a] - (fixed1[a] + fixed2[a] + sum(decisionArms.filter((t) => t.system === a).map((t) => t.cost)) + sum(measuredRounds.map((r) => r.persist[a]!.cost)))) < 1e-9 && Math.abs(ev.e2Window[a] - (fixed2[a] + sum(decisionArms.filter((t) => t.system === a && t.segment === "E2").map((t) => t.cost)) + sum(measuredRounds.filter((r) => r.segment === "E2").map((r) => r.persist[a]!.cost)))) < 1e-9));

// 10. Page, view, boundaries
check("the Amendment A page data file regenerates byte-identically from the fixtures", read(AR61A_VIEW_PATH) === ar61aViewFile(fixtureText, preregText, calText, p1Text, addText));
const section = read(SECTION), ar61Section = read(AR61_SECTION), page = read(PAGE);
check("inside the AR-6.1 section the page shows the original AR-6.1 verdict and the Amendment A verdict side by side with badges, plus the investigation, costs, CIs, accuracy, calibration, shallow / deep recall, routing, forced depth and restart survival",
  /import \{ AgentRuntimeAR61ASection \} from "\.\/AgentRuntimeAR61ASection";/.test(ar61Section) && ar61Section.includes("<AgentRuntimeAR61ASection />") && page.includes("<AgentRuntimeAR61Section />") && !page.includes("AgentRuntimeAR61ASection")
  && ["data-ar61a-side-by-side", "data-ar61a-original-verdict", "data-ar61a-verdict", "data-ar61a-investigation", "data-ar61a-costs", "data-ar61a-ci", "data-ar61a-accuracy", "data-ar61a-calibration", "data-ar61a-shallow-deep", "data-ar61a-routing", "data-ar61a-forced", "data-ar61a-restart", "data-ar61a-probes", "data-ar61a-addendum", "4D-SCP STUB", "Power needs real board", "acquisition gate LOCKED 0 of 5", "design hypothesis"].every((s) => section.includes(s)));
const tier = String.fromCharCode(76, 97, 121, 101, 114);
const newText = AR6_1A_PATHS.filter((rel) => !rel.endsWith(".json") && !AR6_1A_GUARD_EDITS.includes(rel)).map((rel) => `${rel}\n${read(rel)}`).join("\n") + preregText + ar61Section;
check(`no '${tier}' wording (any case) in any new AR-6.1a file, the sections, or the preregistration`, !new RegExp(tier, "i").test(newText));
check("fixture boundaries: verdict field, power needs real board, acquisition gate LOCKED (0 of 5), 4D-SCP stub neither called nor integrated, no Level 4 writes, no PHI, no clinical claims",
  f.power === "needs real board" && f.acquisition_gate === "LOCKED (0 of 5)" && f.scp_stub.called === false && f.scp_stub.integrated === false && f.level4_writes === false && f.phi === false && f.clinical_claims === false);

// 11. Immutability and diff scope (working tree vs the AR-6.1 head; AR-6.1's own range is checked by check:agent-runtime-ar6.1)
const AR61A_END = "5582222ee826c2ed411555de8c7f7acc1b8d3d40"; // AR-6.1a range end (main after PR #106): later milestones (AIR-1) are checked by their own checks
const changed = new Set([...git("diff", "--name-only", AR61_END, AR61A_END).split("\n")].filter(Boolean)); // pinned to AR61_END..AR61A_END
const earlierPaths = [...AR1_PATHS, ...AR2_PATHS, ...AR3_PATHS, ...AR3A_PATHS, ...AR4_PATHS, ...AR5_PATHS, ...AR5A_PATHS, ...AR6_PATHS].filter((rel) => !AR6_1A_GUARD_EDITS.includes(rel));
check(`AR-1 to AR-6 files are byte-identical to the AR-6.1 head (${earlierPaths.length} files; the listed guard edits excepted); the agent-runtime page is unchanged`, earlierPaths.every((rel) => !changed.has(rel)) && !changed.has(PAGE), earlierPaths.filter((rel) => changed.has(rel)).join(", "));
const vsChanged = [...changed].filter((rel) => /virtual-silicon/.test(rel) && !AR6_1A_GUARD_EDITS.includes(rel));
check("V0 to V1.4 (engine, fixtures, components, scripts) untouched except the listed guard edits", vsChanged.length === 0, vsChanged.join(", "));
const allow = new Set([...AR6_1A_PATHS, "package.json"]);
const unexpected = [...changed].filter((rel) => !allow.has(rel));
check("the diff stays inside the AR-6.1a files, the two listed AR-6.1 edits (section render line, check pin), package scripts and the listed guard edits", unexpected.length === 0, unexpected.join(", "));
const protectedHits = [...changed].filter((rel) => /^src\/lib\/level4\//.test(rel) || /^hw\/scp4d\/rtl\//.test(rel) || (/^fixtures\//.test(rel) && !/^fixtures\/capability\/ar-6\.1a(-prereg|-calibration|-p1|-durable-current|-durable-memory-only|-durable-adaptive|-addendum-1|-r1-calibration|-r1-p1|-r1-durable-current|-r1-durable-memory-only|-r1-durable-adaptive)?\.json$/.test(rel)) || rel === "README.md" || /LicensingNotice|ProofToPilot/.test(rel));
check("protected paths untouched: Level 4, 4D-SCP RTL, every earlier fixture (incl. ar-6.1*.json), licensing, README", protectedHits.length === 0, protectedHits.join(", "));
const walk = (dir: string): string[] => readdirSync(join(root, dir)).flatMap((name) => { const rel = `${dir}/${name}`; return statSync(join(root, rel)).isDirectory() ? walk(rel) : [rel]; });
const routes = (list: string[]) => list.filter((rel) => /^src\/app\/.*page\.tsx$/.test(rel)).sort().join(",");
check("routes: none added, deleted, or renamed; no src/app change", routes(git("ls-tree", "-r", "--name-only", AR61_END, "src/app").split("\n")) === routes(walk("src/app")) && [...changed].filter((rel) => rel.startsWith("src/app/")).length === 0);
const guardLines = (rel: string, sign: "+" | "-") => git("diff", AR61_END, AR61A_END, "--", rel).split("\n").filter((l) => l.startsWith(sign) && !l.startsWith(sign.repeat(3)));
const IMPROVEMENT_ENGINE = "scripts/check-improvement-engine.ts";
const seedLoop = /^[+]for \(const rel of \[("fixtures\/capability\/ar-6\.1a[-a-z0-9]*\.json"(, )?)+\]\) seedAllow\.add\(rel\); \/\/ agent-runtime AR-6\.1a: /;
const ieMinus = guardLines(IMPROVEMENT_ENGINE, "-"), iePlus = guardLines(IMPROVEMENT_ENGINE, "+");
check("the guard edits are additive lines naming only AR-6.1a; the Level-4-write scan allowlist of check:improvement-engine gains only demo-ar61a.ts (one line replaced by itself plus that path)",
  AR6_1A_GUARD_EDITS.filter((rel) => rel !== AR61_CHECK && rel !== IMPROVEMENT_ENGINE).every((rel) => existsSync(join(root, rel)) && guardLines(rel, "-").length === 0 && guardLines(rel, "+").length >= 1 && guardLines(rel, "+").every((l) => (/AR6_1A_PATHS/.test(l) && /AR-6\.1a/.test(l)) || seedLoop.test(l) || /^[+]?seedAllow\.add\("fixtures\/capability\/ar-6\.1a[-a-z0-9]*\.json"\); \/\/ agent-runtime AR-6\.1a/.test(l)))
  && ieMinus.length === 1 && iePlus.length === 1 && iePlus[0]!.slice(1).startsWith(ieMinus[0]!.slice(1).split(" // agent-runtime AR-6")[0]!.replace('agents-ar6.ts"]', 'agents-ar6.ts", "src/lib/capability/engine/agent-runtime/demo-ar61a.ts"]')));
check("the AR-6.1 check only gained the AR61_END pin and pinned its range rules to BASE..AR61_END", guardLines(AR61_CHECK, "+").length === guardLines(AR61_CHECK, "-").length + 1 && guardLines(AR61_CHECK, "+").every((l) => l.includes("AR61_END")) && guardLines(AR61_CHECK, "-").length >= 1);
check("the AR-6.1 section only gained the Amendment A import and render lines", guardLines(AR61_SECTION, "-").length === 0 && guardLines(AR61_SECTION, "+").length === 2 && guardLines(AR61_SECTION, "+").every((l) => l.includes("AgentRuntimeAR61ASection")));

console.log(`${failures === 0 ? "PASS" : "FAIL"} check-agent-runtime-ar6.1a (${count} checks)`);
if (failures > 0) process.exit(1);
