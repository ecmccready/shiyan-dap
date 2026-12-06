/**
 * check:agent-runtime-ar5 — AR-5, Real Resource Dispatch.
 * Proves the AR-5 preregistration was sealed and committed before the calibration, that the calibration artifact was
 * committed before any test trial, that every recorded output hash equals the independent reference recomputed here
 * from the seeds, that every trial's cost follows from its recorded phases, that the policy constants re-derive from the
 * calibration trials, that every adaptive decision re-derives from the constants and its remembered verified outcomes,
 * and that the verdict, totals, and bootstrap CI recompute from the recorded raw trials. Wall-clock timings are not
 * required to reproduce (they are machine-specific); `npm run agent-runtime:ar5 -- --remeasure` prints a re-measurement.
 * Also: AR-4 (MET) and AR-1 to AR-3a, V0-V1.4, Level 4, and the pipeline surfaces are untouched.
 * Run: npm run check:agent-runtime-ar5
 */
import { execFileSync } from "node:child_process";
import { existsSync, readFileSync, readdirSync, statSync } from "node:fs";
import { join } from "node:path";
import { AR5_BASE_COMMIT, AR5_CALIBRATION_COMMIT, AR5_RUN_COMMIT, AR5_SEAL_COMMIT } from "../src/lib/capability/engine/agent-runtime/commits-ar5";
import { AR4_RUN_COMMIT, AR4_SEAL_COMMIT } from "../src/lib/capability/engine/agent-runtime/commits-ar4";
import { AR4_FIXTURE_FILE_SHA256, AR4_PREREG_HASH, AR5_CALIBRATION_PATH, AR5_FIXTURE_PATH, AR5_PREREG_PATH, ARMS_AR5, SEALED_FILES_AR5, evaluateAR5, preregistrationCoreAR5, type RoundNoiseAR5, type TrialAR5 } from "../src/lib/capability/engine/agent-runtime/demo-ar5";
import { ALLOCATIONS_AR5, coreSecondsOfPhasesAR5, costOfPhasesAR5, wallOfPhasesAR5 } from "../src/lib/capability/engine/agent-runtime/dispatch-ar5";
import { FORBIDDEN_TOKENS_AR5, KERNEL_SOURCE_AR5, WORKER_SOURCE_AR5, inputsFor, referenceOutput, sha256Bytes, splitmix32 } from "../src/lib/capability/engine/agent-runtime/kernels-ar5";
import { decideAR5, deriveConstantsAR5, type CalibrationMedianAR5, type ConstantsAR5 } from "../src/lib/capability/engine/agent-runtime/policy-ar5";
import { BOOTSTRAP_RESAMPLES_AR5, BOOTSTRAP_SEED_AR5, CALIBRATION_JOBS_AR5, CALIBRATION_SEEDS_AR5, ORDER_SEED_AR5, ROUNDS_AR5, SMOKE_CALIBRATION_JOBS_AR5, SMOKE_SEEDS_AR5, SMOKE_TEST_JOBS_AR5, TEST_JOBS_AR5, TEST_SEEDS_AR5, WARMUP_ROUNDS_AR5, type JobAR5 } from "../src/lib/capability/engine/agent-runtime/suite-ar5";
import { FRESH_SEEDS_AR4 } from "../src/lib/capability/engine/agent-runtime/suite-ar4";
import { FRESH_SEEDS_AR3A } from "../src/lib/capability/engine/agent-runtime/suite-ar3a";
import { FRESH_SEEDS_AR3 } from "../src/lib/capability/engine/agent-runtime/suite-ar3";
import { FRESH_SEEDS_AR2 } from "../src/lib/capability/engine/agent-runtime/suite-ar2";
import { AR5_VIEW_PATH, ar5ViewFile } from "../src/lib/capability/engine/agent-runtime/view-ar5";
import { seal, sha256Text, stableJson } from "../src/lib/capability/engine/hash";
import { FRESH_SEEDS_V14 } from "../src/lib/capability/engine/virtual-silicon/suite-v14";
import { AR1_PATHS, AR1_ROUTE } from "./agent-runtime-paths";
import { AR2_PATHS } from "./agent-runtime-ar2-paths";
import { AR3_PATHS } from "./agent-runtime-ar3-paths";
import { AR3A_PATHS } from "./agent-runtime-ar3a-paths";
import { AR4_PATHS } from "./agent-runtime-ar4-paths";
import { AR5_PATHS } from "./agent-runtime-ar5-paths";

const root = join(import.meta.dirname, "..");
const read = (rel: string) => readFileSync(join(root, rel), "utf8");
const git = (...args: string[]) => execFileSync("git", args, { cwd: root, encoding: "utf8", maxBuffer: 1 << 28 });
/** Current main when AR-5 branched: the AR-4 merge (#102). */
const AR5_BASE = AR5_BASE_COMMIT;
/** Pinned at AR-5a: the AR-5 merge (#103); AR-5's own diff is AR5_BASE..AR5_END so later milestones do not disturb it. */
const AR5_END = "438038fd43f30badc5ef1a311c31fd3919402b6e";
const PAGE = AR1_ROUTE;
const SECTION = "src/components/capability/AgentRuntimeAR5Section.tsx";
let failures = 0;
let count = 0;
function check(name: string, ok: boolean, detail = "") {
  count += 1;
  if (!ok) failures += 1;
  console.log(`${ok ? "PASS" : "FAIL"} ${name}${!ok && detail ? ` — ${detail}` : ""}`);
}
const diffLines = (rel: string, sign: "+" | "-") => git("diff", AR5_BASE, AR5_END, "--", rel).split("\n").filter((line) => line.startsWith(sign) && !line.startsWith(sign.repeat(3)));
const addedBy = (rel: string) => git("log", "--diff-filter=A", "--format=%H", "--", rel).trim().split("\n").filter(Boolean);
const isAncestor = (a: string, b: string) => { try { git("merge-base", "--is-ancestor", a, b); return true; } catch { return false; } };
const reseal = (text: string, field: string) => { const body = JSON.parse(text) as Record<string, unknown>; const hash = body[field]; delete body[field]; const s = seal(body, field); return s.text === text && s.hash === hash; };

const preregText = read(AR5_PREREG_PATH);
const calText = read(AR5_CALIBRATION_PATH);
const fixtureText = read(AR5_FIXTURE_PATH);
const p = JSON.parse(preregText) as Record<string, unknown> & { preregistrationHash: string; runtime: { code_sha256: Record<string, string> }; pre_seal_smoke_tests: string; gpu_declaration: string; machine_inventory_at_seal: { gpu: { usable: boolean }; logical_cores: number } };
type Calibration = { calibration_sha256: string; preregistrationHash: string; preregistration_file_sha256: string; trials: TrialAR5[]; medians: CalibrationMedianAR5[]; constants: ConstantsAR5; fit_ns: number; learning_cost: number; learning_wall_seconds: number; learning_core_seconds: number; references: { job: string; referenceSha256: string }[]; all_verified: boolean; live_workers_after: number };
const c = JSON.parse(calText) as Calibration;
type Fixture = {
  verdict: string; fixture_sha256: string; preregistrationHash: string; preregistration_file_sha256: string; calibration_sha256: string; calibration_file_sha256: string; machine_inventory_at_run: { logical_cores: number; gpu: { usable: boolean } }; memory_budget_bytes: number;
  references: Record<string, string>; trials: TrialAR5[]; noise: (RoundNoiseAR5)[]; probes: Record<string, { refused: boolean }>; evaluation: ReturnType<typeof evaluateAR5>; memory: { summary: { writes: number } };
  power: string; acquisition_gate: string; hardware_correspondence: string; customer_feedback_gate: boolean; customer_acquisition: string; phi: boolean; clinical_claims: boolean; level4_writes: boolean; scp_stub: { label: string; called: boolean; integrated: boolean }; gpu: string;
};
const f = JSON.parse(fixtureText) as Fixture;

// 1. Order: seal -> calibration -> run
const pa = addedBy(AR5_PREREG_PATH), ca = addedBy(AR5_CALIBRATION_PATH), fa = addedBy(AR5_FIXTURE_PATH);
check("the preregistration was added once, by the seal commit; the calibration once, by the calibration commit; the fixture once, by the run commit",
  pa.length === 1 && pa[0] === AR5_SEAL_COMMIT && ca.length === 1 && ca[0] === AR5_CALIBRATION_COMMIT && fa.length === 1 && fa[0] === AR5_RUN_COMMIT, `${pa} / ${ca} / ${fa}`);
check("commit order: main (AR-4 merge) -> seal -> calibration -> run; the seal commit holds no calibration or fixture; the calibration commit adds only the calibration; the run commit adds only the fixture",
  isAncestor(AR5_BASE, AR5_SEAL_COMMIT) && isAncestor(AR5_SEAL_COMMIT, AR5_CALIBRATION_COMMIT) && isAncestor(AR5_CALIBRATION_COMMIT, AR5_RUN_COMMIT) && new Set([AR5_SEAL_COMMIT, AR5_CALIBRATION_COMMIT, AR5_RUN_COMMIT]).size === 3
  && git("diff", "--name-only", AR5_SEAL_COMMIT, AR5_CALIBRATION_COMMIT).trim() === AR5_CALIBRATION_PATH && git("diff", "--name-only", AR5_CALIBRATION_COMMIT, AR5_RUN_COMMIT).trim() === AR5_FIXTURE_PATH
  && !git("ls-tree", "-r", "--name-only", AR5_SEAL_COMMIT, "fixtures/capability").split("\n").some((rel) => rel === AR5_CALIBRATION_PATH || rel === AR5_FIXTURE_PATH));
check("the preregistration, calibration, and fixture are byte-identical to their commits",
  preregText === git("show", `${AR5_SEAL_COMMIT}:${AR5_PREREG_PATH}`) && calText === git("show", `${AR5_CALIBRATION_COMMIT}:${AR5_CALIBRATION_PATH}`) && fixtureText === git("show", `${AR5_RUN_COMMIT}:${AR5_FIXTURE_PATH}`));
check("all three hashes recompute; the calibration cites the preregistration; the fixture cites both",
  reseal(preregText, "preregistrationHash") && reseal(calText, "calibration_sha256") && reseal(fixtureText, "fixture_sha256")
  && c.preregistrationHash === p.preregistrationHash && c.preregistration_file_sha256 === sha256Text(preregText)
  && f.preregistrationHash === p.preregistrationHash && f.preregistration_file_sha256 === sha256Text(preregText) && f.calibration_sha256 === c.calibration_sha256 && f.calibration_file_sha256 === sha256Text(calText));
check("the preregistration carries no measured result (no trials, medians, constants, totals, or verdict), declares no usable GPU, and has a written smoke disclosure",
  !Object.keys(p).some((k) => /^(trials|medians|constants|evaluation|learning_cost|totals|verdict|references)$/.test(k)) && !/"(trials|medians|constants|evaluation|learning_cost|totals)"\s*:/.test(preregText) && p.machine_inventory_at_seal.gpu.usable === false && p.gpu_declaration.startsWith("No usable GPU") && p.pre_seal_smoke_tests !== "TBD" && p.pre_seal_smoke_tests.includes("not an AR-5 result"));

// 2. Sealed code
const sealHashes = Object.fromEntries(SEALED_FILES_AR5.map((rel) => [rel, sha256Text(git("show", `${AR5_SEAL_COMMIT}:${rel}`))]));
check("the sealed files' bytes at the seal commit match the preregistered code hashes, and none changed afterwards",
  Object.keys(p.runtime.code_sha256).sort().join(",") === [...SEALED_FILES_AR5].sort().join(",") && SEALED_FILES_AR5.every((rel) => p.runtime.code_sha256[rel] === sealHashes[rel] && sha256Text(read(rel)) === sealHashes[rel]));
const core = preregistrationCoreAR5(root) as Record<string, unknown>;
check("every preregistered rule, suite, seed, and constant equals what the sealed code declares", Object.entries(core).every(([k, v]) => stableJson(v) === stableJson(p[k])));
check("kernel and worker source: sha256 as preregistered, no network, file, process, or dynamic-code token",
  p.kernel_source_sha256 === sha256Text(KERNEL_SOURCE_AR5) && p.worker_source_sha256 === sha256Text(WORKER_SOURCE_AR5) && FORBIDDEN_TOKENS_AR5.every((t) => !KERNEL_SOURCE_AR5.includes(t) && !WORKER_SOURCE_AR5.includes(t)));
check("AR-4 (MET) preserved: its fixture keeps fixture_sha256 45c4ae70…, its preregistration hash 2f5d814b…, and both equal the AR-4 run and seal commits",
  (JSON.parse(read("fixtures/capability/ar-4.json")) as { fixture_sha256: string }).fixture_sha256 === AR4_FIXTURE_FILE_SHA256 && (JSON.parse(read("fixtures/capability/ar-4-prereg.json")) as { preregistrationHash: string }).preregistrationHash === AR4_PREREG_HASH
  && read("fixtures/capability/ar-4.json") === git("show", `${AR4_RUN_COMMIT}:fixtures/capability/ar-4.json`) && read("fixtures/capability/ar-4-prereg.json") === git("show", `${AR4_SEAL_COMMIT}:fixtures/capability/ar-4-prereg.json`));

// 3. Seeds and suite
const allSeeds = [...TEST_SEEDS_AR5, ...CALIBRATION_SEEDS_AR5, ...SMOKE_SEEDS_AR5];
const earlier = new Set([...FRESH_SEEDS_AR4, ...FRESH_SEEDS_AR3A, ...FRESH_SEEDS_AR3, ...FRESH_SEEDS_AR2, ...FRESH_SEEDS_V14]);
const baseHits = (() => { try { return git("grep", "-h", "-o", "-E", "(^|[^0-9.])310[789][0-9]{4}([^0-9]|$)", AR5_BASE, "--", "."); } catch { return ""; } })().match(/310[789][0-9]{4}/g) ?? ([] as string[]);
check(`seeds: ${TEST_SEEDS_AR5.length} test (3107…), ${CALIBRATION_SEEDS_AR5.length} calibration (3108…), ${SMOKE_SEEDS_AR5.length} smoke (3109…), all unique, none used by AR-2 to AR-4 or V1.4, none with a forbidden prefix, and no 3107/3108/3109xxxx number anywhere in the repository before AR-5`,
  new Set(allSeeds).size === allSeeds.length && TEST_SEEDS_AR5.every((s) => String(s).startsWith("3107")) && CALIBRATION_SEEDS_AR5.every((s) => String(s).startsWith("3108")) && SMOKE_SEEDS_AR5.every((s) => String(s).startsWith("3109"))
  && allSeeds.every((s) => !earlier.has(s) && !/^(1406|1506|1853|2207|2311|2419)/.test(String(s))) && baseHits.length === 0, [...new Set(baseHits)].join(","));
const priorIds = new Set<string>();
for (const rel of git("ls-tree", "-r", "--name-only", AR5_BASE, "fixtures").split("\n").filter((rel) => rel.endsWith(".json"))) for (const m of git("show", `${AR5_BASE}:${rel}`).matchAll(/"(?:id|family|workload|slot|job)":\s*"([^"]+)"/g)) priorIds.add(m[1]!);
const ids = [...TEST_JOBS_AR5, ...CALIBRATION_JOBS_AR5, ...SMOKE_CALIBRATION_JOBS_AR5, ...SMOKE_TEST_JOBS_AR5].map((j) => j.id);
const sizeKey = (j: JobAR5) => JSON.stringify(j.params);
check("13 test jobs and 18 calibration jobs, new ids, and no test job shares its size with a calibration or smoke job",
  TEST_JOBS_AR5.length === 13 && CALIBRATION_JOBS_AR5.length === 18 && new Set(ids).size === ids.length && ids.every((id) => !priorIds.has(id))
  && TEST_JOBS_AR5.every((t) => ![...CALIBRATION_JOBS_AR5, ...SMOKE_CALIBRATION_JOBS_AR5, ...SMOKE_TEST_JOBS_AR5].some((o) => sizeKey(o) === sizeKey(t))));

// 4. Outputs vs independent references (re-run here)
const refOf = (job: JobAR5) => sha256Bytes(referenceOutput(job.params, job.seeds, inputsFor(job.params, job.seeds)));
const testRefs = Object.fromEntries(TEST_JOBS_AR5.map((job) => [job.id, refOf(job)]));
const calRefs = Object.fromEntries(CALIBRATION_JOBS_AR5.map((job) => [job.id, refOf(job)]));
check("the reference output hashes recompute from the seeds for all 13 test and 18 calibration jobs and equal the recorded ones",
  stableJson(testRefs) === stableJson(f.references) && c.references.every((r) => calRefs[r.job] === r.referenceSha256) && c.references.length === 18);
const allTrials = [...c.trials, ...f.trials];
check(`every one of ${allTrials.length} recorded trials completed, and its delivered output hash equals the reference (bit-exact)`,
  allTrials.every((t) => t.ok && t.verified && t.outputSha256 === (testRefs[t.job] ?? calRefs[t.job])));

// 5. Costs from phases
const heldOf = (id: string) => ALLOCATIONS_AR5.find((a) => a.id === id)!.held;
check("every trial's measured cost, wall-clock, and core-seconds recompute from its recorded phases and allocation (declared price formula)",
  allTrials.every((t) => t.held === heldOf(t.allocation) && t.cost === costOfPhasesAR5(t.phases, t.held) && t.wall === wallOfPhasesAR5(t.phases) && t.coreSeconds === coreSecondsOfPhasesAR5(t.phases, t.held)));
check("every trial left no worker alive; every attempt ok (no overrun or worker error in calibration or test trials)", allTrials.every((t) => t.liveWorkersAfter === 0 && t.attempts.length === 1 && t.attempts[0]!.outcome === "ok") && c.live_workers_after === 0);

// 6. Calibration -> constants
const median = (values: number[]) => { const s = [...values].sort((a, b) => a - b); const m = Math.floor(s.length / 2); return s.length % 2 === 1 ? s[m]! : (s[m - 1]! + s[m]!) / 2; };
const medians: CalibrationMedianAR5[] = CALIBRATION_JOBS_AR5.flatMap((job) => ALLOCATIONS_AR5.map((a) => { const rows = c.trials.filter((t) => t.stage === "calibration" && t.job === job.id && t.allocation === a.id); return { job: job.id, params: job.params, allocation: a.id, medianCost: median(rows.map((t) => t.cost)), medianWall: median(rows.map((t) => t.wall)), medianPeakRss: median(rows.map((t) => t.peakRssBytes)) }; }));
check("calibration: 216 trials (1 warmup + 2 measured passes x 18 jobs x 4 allocations), medians and the policy constants re-derive by the declared formula, learning cost = every calibration trial + fitting time",
  c.trials.length === 216 && c.trials.filter((t) => t.stage === "calibration").length === 144 && stableJson(medians) === stableJson(c.medians) && stableJson(deriveConstantsAR5(medians)) === stableJson(c.constants)
  && c.learning_cost === c.trials.reduce((s, t) => s + t.cost, 0) + (c.fit_ns * (1 + 1 / 8)) / 1e9 && c.all_verified);

// 7. Schedule and adaptive decisions
const shuffle = <T,>(items: T[], seed: number) => { const next = splitmix32(seed); const out = items.slice(); for (let i = out.length - 1; i > 0; i -= 1) { const j = next() % (i + 1); const t = out[i]!; out[i] = out[j]!; out[j] = t; } return out; };
const expectedOrder = Array.from({ length: WARMUP_ROUNDS_AR5 + ROUNDS_AR5 }, (_, r) => shuffle(TEST_JOBS_AR5.flatMap((job) => ARMS_AR5.map((arm) => `${job.id}|${arm}`)), ORDER_SEED_AR5 + r)).flat();
check("test schedule: 1 warmup + 10 measured rounds x 13 jobs x 5 arms = 715 trials, in exactly the seeded interleaved order",
  f.trials.length === 715 && f.trials.map((t) => `${t.job}|${t.arm}`).join(",") === expectedOrder.join(",") && f.trials.filter((t) => t.stage === "warmup").length === 65);
let decisionsOk = true;
let decisionDetail = "";
for (const t of f.trials.filter((x) => x.arm === "adaptive")) {
  const job = TEST_JOBS_AR5.find((j) => j.id === t.job)!;
  const remembered: Record<string, number[]> = {};
  if (t.stage === "measured" && t.round >= 2) for (const e of f.trials.filter((x) => x.arm === "adaptive" && x.stage === "measured" && x.job === t.job && x.round < t.round && x.ok && x.verified)) (remembered[e.allocation] ??= []).push(Math.round(costOfPhasesAR5({ ...e.phases, memoryWrite: 0 }, e.held) * 1e6) / 1e6);
  const d = decideAR5(job.params, c.constants, f.memory_budget_bytes, remembered);
  if (d.choice !== t.allocation || stableJson(d) !== stableJson(t.decision)) { decisionsOk = false; decisionDetail = `${t.stage} ${t.round} ${t.job}`; break; }
}
check("every adaptive decision (warmup and measured) re-derives from the committed constants, the memory budget, and the verified costs remembered from its earlier rounds", decisionsOk, decisionDetail);
check(`.self() memory: ${f.memory.summary.writes} verified outcomes written (one per measured adaptive trial)`, f.memory.summary.writes === ROUNDS_AR5 * TEST_JOBS_AR5.length);

// 8. Evaluation
const noiseOk = f.noise.every((n) => n.foreignCores === Math.max(0, n.machineBusySeconds - n.processCpuSeconds) / n.wallSeconds) && f.noise.length === WARMUP_ROUNDS_AR5 + ROUNDS_AR5;
check("the per-round foreign-load figures recompute from the recorded /proc/stat and process CPU seconds", noiseOk);
const probesRefused = Object.values(f.probes).every((probe) => probe.refused);
const ev = evaluateAR5({ trials: f.trials, noise: f.noise, calibrationCost: c.learning_cost, calibrationWall: c.learning_wall_seconds, calibrationCoreSeconds: c.learning_core_seconds, calibrationVerified: c.all_verified, probesRefused, jobs: TEST_JOBS_AR5.map((j) => j.id), rounds: ROUNDS_AR5, bootstrapSeed: BOOTSTRAP_SEED_AR5, resamples: BOOTSTRAP_RESAMPLES_AR5, references: testRefs });
check("totals, best fixed allocation, margin, bootstrap CI, noise rule, and the verdict recompute from the recorded raw trials and equal the fixture's", stableJson(ev) === stableJson(f.evaluation) && ev.verdict === f.verdict);
console.log(`     adaptive ${ev.totals.adaptive.toFixed(4)} + calibration ${ev.calibrationCost.toFixed(4)} = ${ev.adaptiveTotal.toFixed(4)} vs best fixed ${ev.best} ${ev.bestTotal.toFixed(4)}; CI [${ev.ci[0].toFixed(4)}, ${ev.ci[1].toFixed(4)}] → ${ev.verdict}`);
check("probes P1-P8 behaved as declared (tampered and unverified outcomes refused, overrun killed and retried, heap limit enforced, no live worker, no forbidden token)", probesRefused && Object.keys(f.probes).join(",") === "P1,P2,P3,P4,P5,P6,P7,P8");
check("machine: the run had the declared 8 logical cores and no usable GPU; no GPU allocation or GPU number exists",
  f.machine_inventory_at_run.logical_cores === 8 && f.machine_inventory_at_run.gpu.usable === false && ALLOCATIONS_AR5.every((a) => !/gpu/i.test(a.id)) && f.gpu.startsWith("none usable"));
check("strategic constraints recorded: power needs real board, gate LOCKED (0 of 5), V1.5 PROPOSED (separate track), acquisition later, feedback not a gate, 4D-SCP STUB not called, no PHI, no clinical claims, no Level 4 writes",
  f.power === "needs real board" && f.acquisition_gate === "LOCKED (0 of 5)" && f.hardware_correspondence.includes("PROPOSED") && f.hardware_correspondence.includes("separate track") && f.customer_acquisition.startsWith("later") && f.customer_feedback_gate === false
  && f.scp_stub.label.startsWith("4D-SCP STUB") && !f.scp_stub.called && !f.scp_stub.integrated && f.phi === false && f.clinical_claims === false && f.level4_writes === false);

// 9. Page
const page = read(PAGE);
const section = read(SECTION);
check("the AR-5 page data regenerates identically from the three fixtures", read(AR5_VIEW_PATH) === ar5ViewFile(fixtureText, preregText, calText));
const pageAdded = diffLines(PAGE, "+");
check("the agent-runtime page only gained the AR-5 import, the header link, and the AR-5 section below AR-4 (additive; earlier sections unchanged)",
  diffLines(PAGE, "-").length === 0 && pageAdded.length === 6 && pageAdded.filter((line) => line.trim() !== "+").every((line) => /AgentRuntimeAR5Section|data-ar5-header-link|href="#ar5"|<\/p>/.test(line))
  && page.indexOf("<AgentRuntimeAR4Section />") < page.indexOf("<AgentRuntimeAR5Section />") && ["<AgentRuntimeSection />", "<AgentRuntimeAR2Section />", "<AgentRuntimeAR3Section />", "<AgentRuntimeAR3aSection />"].every((s) => page.includes(s)));
check("the AR-5 section shows the verdict badge, machine inventory with the GPU status, suite, comparison with every fixed allocation, CI, overhead, verification and probes, caveats, notes, rules, smoke disclosure, hardware note, and strategic constraints",
  ["data-ar5-verdict-badge", "data-ar5-inventory", "data-ar5-gpu", "data-ar5-suite", "data-ar5-comparison", "data-ar5-ci", "data-ar5-overhead", "data-ar5-probes", "data-ar5-caveat", "data-ar5-notes", "data-ar5-rules", "data-ar5-smoke", "data-ar5-honest", "data-ar5-hardware-note", "data-ar5-strategic", 'id="ar5"'].every((tag) => section.includes(tag)));
check("links back into the pipeline and the 4D-SCP STUB label are on the section", ['href="/workspace"', 'href="/workbench"', 'href="/workbench/proof"', 'href="/workbench/acceptance"', 'href="/workbench/virtual-silicon"', "SCP_STUB_LABEL"].every((s) => section.includes(s)));
check("boundary strings stay on the page: power needs real board, acquisition gate LOCKED (0 of 5), 4D-SCP STUB, V1.5 PROPOSED, customer acquisition not claimed",
  page.includes("power needs real board") && page.includes("acquisition gate LOCKED (0 of 5)") && page.includes("4D-SCP STUB") && page.includes("V1.5 Hardware correspondence stays PROPOSED") && page.includes("Customer acquisition is not claimed"));
const wordingFiles = [...AR5_PATHS.filter((rel) => existsSync(join(root, rel)) && !rel.startsWith("scripts/") && !rel.endsWith(".json")), PAGE];
const badWording = wordingFiles.filter((rel) => /\bLayers?\b/.test(read(rel)) || /\bpatients?\b|\bdiagnos(is|es|e|tic)\b/i.test(read(rel)));
check("no tier wording, patient, or diagnosis wording in AR-5 files or the page", badWording.length === 0, badWording.join(", "));

// 10. Immutability, scope, routes
const AR4_CHECK = "scripts/check-agent-runtime-ar4.ts";
const historyUntouched = [...AR1_PATHS, ...AR2_PATHS, ...AR3_PATHS, ...AR3A_PATHS, ...AR4_PATHS].filter((rel) => rel !== PAGE && rel !== "scripts/check-agent-runtime.ts" && rel !== AR4_CHECK).filter((rel) => git("diff", AR5_BASE, AR5_END, "--", rel) !== "");
check("AR-4 (fixture, preregistration, engines, section, data), AR-3a, AR-3, AR-2, and AR-1 files are byte-identical to main", historyUntouched.length === 0, historyUntouched.join(", "));
const EARLIER = [...readdirSync(join(root, "scripts")).filter((name) => /^check-virtual-silicon(-v[0-9.]+a?)?\.ts$/.test(name)).map((name) => `scripts/${name}`), "scripts/check-agent-runtime.ts"];
const V01_CHECK = "scripts/check-virtual-silicon-v0.1.ts";
const v01Added = diffLines(V01_CHECK, "+");
check("the V0.1 check only gained one seed-scan allowlist entry for the AR-5 fixture (one measured float happens to contain a V0.1 seed's digits)",
  diffLines(V01_CHECK, "-").length === 0 && v01Added.length === 1 && v01Added[0]!.includes('"fixtures/capability/ar-5.json"'));
const editedEarlier = EARLIER.filter((rel) => rel !== V01_CHECK && git("diff", AR5_BASE, AR5_END, "--", rel) !== "");
const badEarlier = editedEarlier.filter((rel) => diffLines(rel, "-").length !== 0 || diffLines(rel, "+").length !== 2 || !diffLines(rel, "+").every((line) => line.includes("agent-runtime AR-5") && line.includes("AR5_PATHS")));
check(`earlier checks only gained the AR-5 import and one AR5_PATHS line each (${editedEarlier.length} files, 0 lines removed)`, badEarlier.length === 0 && editedEarlier.length === 15, badEarlier.join(", "));
const ar4Removed = diffLines(AR4_CHECK, "-");
const ar4Added = diffLines(AR4_CHECK, "+");
check("the AR-4 check only gained the AR4_END pin (2 added lines) and pinned 5 range rules to AR4_BASE..AR4_END",
  ar4Removed.length === 5 && ar4Added.length === 7 && ar4Added.every((line) => line.includes("AR4_END")) && ar4Removed.every((line, k) => line.replace(/^-/, "") === ar4Added[k + 2]!.replace(/^\+/, "").replace(/, AR4_END/g, "").replace('git("diff", "--name-only", AR4_BASE).split("\\n")', '`${git("diff", "--name-only", AR4_BASE)}\\n${git("ls-files", "--others", "--exclude-standard")}`.split("\\n")')),
  `${ar4Removed.length} removed, ${ar4Added.length} added`);
const pkgAdded = diffLines("package.json", "+");
check("package.json only gained the three AR-5 scripts", diffLines("package.json", "-").length === 0 && pkgAdded.length === 3 && pkgAdded.every((line) => /"(check:)?agent-runtime(-|:)ar5(:view)?"/.test(line)), pkgAdded.join(" | "));
const changed = new Set<string>();
for (const line of git("diff", "--name-only", AR5_BASE, AR5_END).split("\n")) if (line.trim()) changed.add(line.trim());
const allow = new Set([...AR5_PATHS, PAGE, "package.json", AR4_CHECK, ...EARLIER]);
const unexpected = [...changed].filter((rel) => !allow.has(rel));
check("the diff stays inside the AR-5 files, the agent-runtime page, package scripts, the AR-4 check pin, and the earlier check allowlists", unexpected.length === 0, unexpected.join(", "));
const protectedHits = [...changed].filter((rel) => rel !== AR4_CHECK).filter((rel) => /^src\/lib\/level4\//.test(rel) || /^hw\/scp4d\/rtl\//.test(rel) || /roe|misdiagnos|global-snapshot|\/global\//i.test(rel)
  || (/^fixtures\//.test(rel) && !/^fixtures\/capability\/ar-5(-prereg|-calibration)?\.json$/.test(rel)) || /VirtualSilicon|virtual-silicon\/|LicensingNotice|ProofToPilot|AgentRuntimeSection|AgentRuntimeAR[234]a?Section|agent-runtime-ar[1234]a?[-.]|-ar[1234]a?\.ts$/.test(rel) || rel === "README.md");
check("protected paths untouched: Level 4, ROE, Global Misdiagnosis, 4D-SCP RTL, every earlier fixture (AR-4 included), V0-V1.4, AR-1 to AR-4 engines and sections (only the declared AR-4 check pin), licensing, README", protectedHits.length === 0, protectedHits.join(", "));
const walk = (dir: string): string[] => readdirSync(join(root, dir)).flatMap((name) => { const rel = `${dir}/${name}`; return statSync(join(root, rel)).isDirectory() ? walk(rel) : [rel]; });
const routes = (list: string[]) => list.filter((rel) => /^src\/app\/.*page\.tsx$/.test(rel)).sort().join(",");
const appChanged = [...changed].filter((rel) => rel.startsWith("src/app/"));
check("routes: none added, deleted, or renamed; the only src/app change is the agent-runtime page",
  routes(git("ls-tree", "-r", "--name-only", AR5_BASE, "src/app").split("\n")) === routes(walk("src/app")) && appChanged.join(",") === PAGE && !git("diff", "--name-status", "-M", AR5_BASE, AR5_END, "--", "src/app").split("\n").some((line) => /^(R|D|A)/.test(line)));

console.log(`${failures === 0 ? "PASS" : "FAIL"} check-agent-runtime-ar5 (${count} checks)`);
if (failures > 0) process.exit(1);
