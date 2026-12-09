/**
 * check:improvement-runtime-v1a — AIR-1A, AIR-1 Amendment A (Adaptive Cost Intelligence).
 * Proves from the committed raw fixtures (timings are NOT re-measured): seal -> P1 -> P2 commit order and sealed code
 * unchanged; every AIR-1 file and fixture byte-identical to the base (AIR-1 is history); immutable references and
 * protected paths untouched; every changed file listed; edits additive; seeds fresh; every held-out input fresh by
 * fingerprint and by reference output; outputs bit-exact against references recomputed here; costs follow from phases;
 * contracts re-derive (G1); traces complete (G2); outcomes checked (G3); replay (development + exploration) reproduces the
 * frozen knowledge, the durable files load, the model refits to the frozen sha, every P2 decision re-derives, the
 * journal chain recomputes from the final durable file, P3 reproduced everything (G4); J, both CIs, the verdict
 * recompute; the page data regenerates; the boundaries hold.
 * Run: npm run check:improvement-runtime-v1a   (add --quick to recompute references for a 1-in-10 sample of held-out rounds)
 */
import { execFileSync, execSync } from "node:child_process";
import { existsSync, readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";
import { seal, stableJson } from "../src/lib/capability/engine/hash";
import { inputsFor, referenceOutput, sha256Bytes } from "../src/lib/capability/engine/agent-runtime/kernels-ar5";
import { contractSha256AIR1, validateContractAIR1 } from "../src/lib/capability/engine/improvement-runtime/contract-air1";
import { COMPUTE_DECLARED_BASELINE_AIR1, computeAdapterAIR1, determinantsAIR1 } from "../src/lib/capability/engine/improvement-runtime/compute-adapter-air1";
import { RuntimeExperienceGraphAIR1, type CellSnapshotAIR1, type ReuseContextAIR1 } from "../src/lib/capability/engine/improvement-runtime/modules-air1";
import { loadDurableAIR1, type KnowledgeAIR1, type RunRecordAIR1 } from "../src/lib/capability/engine/improvement-runtime/durable-air1";
import { contractForAIR1, costsOfAIR1, instanceKeyAIR1, type PreparedAIR1, type RoundAIR1, type TrialAIR1 } from "../src/lib/capability/engine/improvement-runtime/runtime-air1";
import { jobsAIR1, suiteAIR1, DEV_SPECS_AIR1, HELDOUT_SPECS_AIR1, PROBE_SEED_BASE_AIR1, seedSequenceAIR1, BOOTSTRAP_SEED_AIR1 } from "../src/lib/capability/engine/improvement-runtime/protocol-air1";
import { AIR1_PATHS } from "./improvement-runtime-v1-paths";
import {
  AIR1A_DURABLE_FINAL_PATH, AIR1A_DURABLE_P1_PATH, AIR1A_FIXTURE_PATH, AIR1A_P1_PATH, AIR1A_PREREG_PATH, BOOTSTRAP_RESAMPLES_AIR1A, BOOTSTRAP_SEED_AIR1A, DEV_SPECS_AIR1A, HELDOUT_SPECS_AIR1A,
  PROBE_SEEDS_AIR1A, TAKEN_NUMBERS_AIR1A, UNSEEN_BOOTSTRAP_SEED_AIR1A, explorationPlanAIR1A, suiteAIR1A,
} from "../src/lib/capability/engine/improvement-runtime/protocol-air1a";
import { BASE_COMMIT_AIR1A, IMMUTABLE_REFERENCES_AIR1A, SEALED_FILES_AIR1A, preregistrationCoreAIR1A } from "../src/lib/capability/engine/improvement-runtime/prereg-air1a";
import { cellShapesAIR1A, conditionalCountsAIR1A, decisionTableAIR1A, fitCostModelAIR1A, type CellShapeAIR1A, type CostModelAIR1A } from "../src/lib/capability/engine/improvement-runtime/model-air1a";
import { EXPLORATION_ROUND_OFFSET_AIR1A, journalHashAIR1A, type ExplorationStepAIR1A, type TraceAIR1A } from "../src/lib/capability/engine/improvement-runtime/runtime-air1a";
import { evaluateAIR1A, type EvaluationAIR1A } from "../src/lib/capability/engine/improvement-runtime/evaluate-air1a";
import type { ProbeAIR1A } from "../src/lib/capability/engine/improvement-runtime/probes-air1a";
import { AIR1A_P1_COMMIT, AIR1A_P2_COMMIT, AIR1A_SEAL_COMMIT, POST_RUN_NOTES_AIR1A } from "../src/lib/capability/engine/improvement-runtime/commits-air1a";
import { AIR1A_VIEW_PATH, air1aViewFile } from "../src/lib/capability/engine/improvement-runtime/view-air1a";
import { CALIBRATION_SEEDS_AR5, SMOKE_SEEDS_AR5, TEST_SEEDS_AR5 } from "../src/lib/capability/engine/agent-runtime/suite-ar5";
import { CALIBRATION_SEEDS_AR5A, SMOKE_SEEDS_AR5A, TEST_SEEDS_AR5A } from "../src/lib/capability/engine/agent-runtime/suite-ar5a";
import { CALIBRATION_SEEDS_AR6, SMOKE_SEEDS_AR6, TEST_SEEDS_AR6 } from "../src/lib/capability/engine/agent-runtime/suite-ar6";
import { CALIBRATION_SEEDS_AR61, SMOKE_SEEDS_AR61, TEST_SEEDS_AR61 } from "../src/lib/capability/engine/agent-runtime/suite-ar61";
import { BOOTSTRAP_SEEDS_AR61A, CALIBRATION_SEEDS_AR61A, DEV_SEEDS_AR61A, EVAL_SEEDS_AR61A, OTHER_SEEDS_AR61A, SMOKE_SEEDS_AR61A } from "../src/lib/capability/engine/agent-runtime/suite-ar61a";
import { BOOTSTRAP_SEEDS_AR61A_R1, CALIBRATION_SEEDS_AR61A_R1, DEV_SEEDS_AR61A_R1, EVAL_SEEDS_AR61A_R1, OTHER_SEEDS_AR61A_R1 } from "../src/lib/capability/engine/agent-runtime/suite-ar61a-r1";
import { AIR1A_EDITED_FILES, AIR1A_GUARD_EDITS, AIR1A_PATHS } from "./improvement-runtime-v1a-paths";

const root = join(import.meta.dirname, "..");
const read = (rel: string) => readFileSync(join(root, rel), "utf8");
const git = (...args: string[]) => execFileSync("git", args, { cwd: root, encoding: "utf8", maxBuffer: 1 << 30 });
const quick = process.argv.includes("--quick");
let failed = 0;
let passed = 0;
function check(name: string, ok: boolean, detail = "") {
  if (ok) { passed += 1; console.log(`PASS ${name}`); } else { failed += 1; console.log(`FAIL ${name}${detail ? ` :: ${detail.slice(0, 600)}` : ""}`); }
}
const isAncestor = (a: string, b: string) => { try { git("merge-base", "--is-ancestor", a, b); return true; } catch { return false; } };
const addedIn = (rel: string) => git("log", "--diff-filter=A", "--format=%H", "--", rel).trim().split("\n").filter(Boolean).pop() ?? "";
const PRICE_MAIN = 1.125;

type Launch = { childAliveAfterExit: boolean | null; tmpRemoved: boolean; envKeys: readonly string[] };
type P1Fix = { preregistrationHash: string; seal_commit: string; drive_id: string; launch: Launch; trials: TrialAIR1[]; rounds: RoundAIR1[]; references: Record<string, string>; fingerprint: { sha256: string }; running: ReuseContextAIR1; cellsBeforeExploration: CellSnapshotAIR1[]; exploration: { steps: ExplorationStepAIR1A[]; conditionalBefore: string[]; conditionalAfter: string[]; stopped: string }; freeze: { cost: number; knowledgeSha256: string; fileSha256: string; defaultStrategy: string; modelSha256: string; model: CostModelAIR1A; shapes: CellShapeAIR1A[] } };
type P2Fix = { preregistrationHash: string; seal_commit: string; p1_commit: string; drive_id: string; launch: Launch; p3_launch: Launch; trials: TrialAIR1[]; rounds: RoundAIR1[]; references: Record<string, string>; fingerprint: { sha256: string }; running: ReuseContextAIR1; load: { cost: number; accepted: boolean; knowledgeSha256: string | null; fileSha256: string | null; modelSha256: string | null; records: number }; decisionTable: { sha256: string; rows: { job: string; action: string; strategy: string }[] }; decisionMismatches: string[]; journal: { ok: boolean; lines: number; records: number; head: string; expectedHead: string }; probes: ProbeAIR1A[]; probeTrial: TrialAIR1 | null; p3: { loads: { accepted: boolean; knowledgeSha256: string | null; modelSha256: string | null; decisionsSha256: string | null }[]; identicalLoads: boolean }; evaluation: EvaluationAIR1A };

// 1. Preregistration and sealed code
const preText = read(AIR1A_PREREG_PATH);
const pre = JSON.parse(preText) as Record<string, unknown> & { preregistrationHash: string };
{
  const body = { ...pre } as Record<string, unknown>; delete body.preregistrationHash;
  check("the preregistration re-hashes (sealed sha256)", seal(body, "preregistrationHash").hash === pre.preregistrationHash);
  const core = preregistrationCoreAIR1A(root) as Record<string, unknown>;
  const diff = Object.keys(core).filter((k) => stableJson(core[k]) !== stableJson(pre[k]));
  check(`every preregistered field recomputes from the code (sealed files, AIR-1 history pins and reference pins included): ${Object.keys(core).length} fields`, diff.length === 0, diff.join(", "));
  check("the preregistration records that the user's steering update was folded in before the seal (no addendum)", JSON.stringify(pre).includes("folded into the original seal; there is no addendum"));
}

// 2. Commit order
check("commit pins are filled", [AIR1A_SEAL_COMMIT, AIR1A_P1_COMMIT, AIR1A_P2_COMMIT].every((c) => /^[0-9a-f]{40}$/.test(c)));
check("seal commit's parent is the base (main after the AIR-1 merge, PR #107)", git("rev-parse", `${AIR1A_SEAL_COMMIT}^`).trim() === BASE_COMMIT_AIR1A);
check("the preregistration was added in the seal commit and is unchanged since", addedIn(AIR1A_PREREG_PATH) === AIR1A_SEAL_COMMIT && git("show", `${AIR1A_SEAL_COMMIT}:${AIR1A_PREREG_PATH}`) === preText);
check("order: seal -> P1 -> P2 -> HEAD; each measured commit touches only its fixtures",
  isAncestor(AIR1A_SEAL_COMMIT, AIR1A_P1_COMMIT) && isAncestor(AIR1A_P1_COMMIT, AIR1A_P2_COMMIT) && isAncestor(AIR1A_P2_COMMIT, "HEAD")
  && git("rev-parse", `${AIR1A_P1_COMMIT}^`).trim() === AIR1A_SEAL_COMMIT && git("rev-parse", `${AIR1A_P2_COMMIT}^`).trim() === AIR1A_P1_COMMIT
  && git("show", "--name-only", "--format=", AIR1A_P1_COMMIT).trim().split("\n").sort().join(",") === [AIR1A_DURABLE_P1_PATH, AIR1A_P1_PATH].sort().join(",")
  && git("show", "--name-only", "--format=", AIR1A_P2_COMMIT).trim().split("\n").sort().join(",") === [AIR1A_DURABLE_FINAL_PATH, AIR1A_FIXTURE_PATH].sort().join(","));
const sealedChanged = SEALED_FILES_AIR1A.filter((rel) => git("show", `${AIR1A_SEAL_COMMIT}:${rel}`) !== read(rel));
check(`the ${SEALED_FILES_AIR1A.length} sealed files are byte-identical from the seal commit to HEAD`, sealedChanged.length === 0, sealedChanged.join(", "));

// 3. AIR-1 history, immutability and boundaries
const air1Changed = [...AIR1_PATHS].filter((rel) => git("show", `${BASE_COMMIT_AIR1A}:${rel}`) !== read(rel));
check(`AIR-1 is unchanged history: all ${AIR1_PATHS.length} AIR-1 files and fixtures are byte-identical to the base`, air1Changed.length === 0, air1Changed.join(", "));
const refChanged = IMMUTABLE_REFERENCES_AIR1A.filter((rel) => git("show", `${BASE_COMMIT_AIR1A}:${rel}`) !== read(rel));
check(`the ${IMMUTABLE_REFERENCES_AIR1A.length} pinned files (AIR-1 history, research modules, reused AR-5 / AR-6 files) are byte-identical to the base`, refChanged.length === 0, refChanged.join(", "));
const changed = git("diff", "--name-only", BASE_COMMIT_AIR1A, "HEAD").trim().split("\n").filter(Boolean);
const working = git("status", "--porcelain").split("\n").filter(Boolean).map((l) => l.slice(3)).filter((p) => p !== "tsconfig.tsbuildinfo");
const allowed = new Set([...AIR1A_PATHS, ...AIR1A_EDITED_FILES, ...AIR1A_GUARD_EDITS]);
const unlisted = [...new Set([...changed, ...working])].filter((p) => !allowed.has(p));
check(`every changed file (${changed.length} vs base) is a listed AIR-1A file, a listed additive edit or a listed guard edit`, unlisted.length === 0, unlisted.join(", "));
const protectedPaths = ["src/lib/level4", "hw/scp4d/rtl", "README.md", ...readdirSync(root).filter((n) => /^LICEN[CS]E/i.test(n))];
const touchedProtected = [...changed, ...working].filter((p) => protectedPaths.some((q) => p === q || p.startsWith(`${q}/`)) || /roe|misdiagnos|global-snapshot|\/global\//i.test(p) || (/^fixtures\//.test(p) && !/^fixtures\/capability\/air-1a(-prereg|-p1|-durable-p1|-durable-final)?\.json$/.test(p)));
check("no change under src/lib/level4 (ROE included), hw/scp4d/rtl, Global Misdiagnosis / global snapshot paths, README, licence files or any earlier fixture", touchedProtected.length === 0, touchedProtected.join(", "));
const removedLines = (rel: string) => git("diff", "--unified=0", BASE_COMMIT_AIR1A, "--", rel).split("\n").filter((l) => l.startsWith("-") && !l.startsWith("---"));
check(`edits of existing files are additive only (${AIR1A_EDITED_FILES.length} edited files, ${AIR1A_GUARD_EDITS.length} guard edits)`, [...AIR1A_EDITED_FILES, ...AIR1A_GUARD_EDITS].every((rel) => removedLines(rel).length === 0));
const workspaceBase = git("show", `${BASE_COMMIT_AIR1A}:src/app/workbench/workspace/page.tsx`).split("\n");
const workspaceNow = read("src/app/workbench/workspace/page.tsx");
check("pipeline-first: every line of the existing Workspace route is still present (AIR-1's section included); AIR-1A is an added section after it", workspaceBase.every((l) => workspaceNow.includes(l)) && workspaceNow.includes("<ImprovementRuntimeAmendmentA />") && workspaceNow.indexOf("<ImprovementRuntimeControlPlane />") < workspaceNow.indexOf("<ImprovementRuntimeAmendmentA />"));
const wordingHits = AIR1A_PATHS.filter((p) => !p.endsWith(".json") && p !== "scripts/check-improvement-runtime-v1a.ts" && existsSync(join(root, p))).flatMap((p) => read(p).split("\n").map((line, i) => ({ p, i, line }))).filter(({ line }) => /\b[Ll]ayers?\b|patient|diagnos/i.test(line));
check("no \"Layer\" wording, no patient or diagnosis terms in the AIR-1A code and page", wordingHits.length === 0, wordingHits.slice(0, 3).map((h) => `${h.p}:${h.i + 1}`).join(", "));
const comp = read("src/components/capability/ImprovementRuntimeAmendmentA.tsx");
check("labels kept: 4D-SCP STUB, power needs real board, acquisition gate LOCKED (0 of 5); links back into the pipeline (Commercial Entry, Workspace A, Workbench B, proof, acceptance, paid conversion)", comp.includes("4D-SCP STUB") && comp.includes("needs real board") && comp.includes("LOCKED (0 of 5)") && ['href="/"', '"/workspace"', '"/workbench"', '"/workbench/proof"', '"/workbench/acceptance"', '"/workbench/convert"'].every((h) => comp.includes(h)));

// 4. Fixtures
const p1Text = read(AIR1A_P1_PATH);
const p2Text = read(AIR1A_FIXTURE_PATH);
const p1 = JSON.parse(p1Text) as P1Fix;
const p2 = JSON.parse(p2Text) as P2Fix;
const H = pre.preregistrationHash;
check("both fixtures carry the sealed preregistration hash, the seal commit and one drive id; P2 names the P1 commit", p1.preregistrationHash === H && p2.preregistrationHash === H && p1.seal_commit === AIR1A_SEAL_COMMIT && p2.seal_commit === AIR1A_SEAL_COMMIT && p1.drive_id === p2.drive_id && p2.p1_commit === AIR1A_P1_COMMIT);
const envOk = (l: Launch) => l.childAliveAfterExit === false && l.tmpRemoved && l.envKeys.join(",") === "AIR1A_PREREG_HASH,HOME,PATH,TMPDIR,TSX_TSCONFIG_PATH";
check("P1, P2 and P3 were separate OS processes with a cleared environment; all exited; temp dirs removed", envOk(p1.launch) && envOk(p2.launch) && envOk(p2.p3_launch));

// 5. Seeds and freshness
const run = suiteAIR1A("run");
const exp = explorationPlanAIR1A("run");
const ours = [...run.dev, ...exp.seeds, ...run.held, run.orderSeed, BOOTSTRAP_SEED_AIR1A, UNSEEN_BOOTSTRAP_SEED_AIR1A, ...PROBE_SEEDS_AIR1A];
const air1Run = suiteAIR1("run");
const prior = new Set<number>([...TEST_SEEDS_AR5, ...CALIBRATION_SEEDS_AR5, ...SMOKE_SEEDS_AR5, ...TEST_SEEDS_AR5A, ...CALIBRATION_SEEDS_AR5A, ...SMOKE_SEEDS_AR5A, ...TEST_SEEDS_AR6, ...CALIBRATION_SEEDS_AR6, ...SMOKE_SEEDS_AR6, ...TEST_SEEDS_AR61, ...CALIBRATION_SEEDS_AR61, ...SMOKE_SEEDS_AR61, ...EVAL_SEEDS_AR61A, ...DEV_SEEDS_AR61A, ...CALIBRATION_SEEDS_AR61A, ...OTHER_SEEDS_AR61A, ...SMOKE_SEEDS_AR61A, ...EVAL_SEEDS_AR61A_R1, ...DEV_SEEDS_AR61A_R1, ...CALIBRATION_SEEDS_AR61A_R1, ...OTHER_SEEDS_AR61A_R1, ...Object.values(BOOTSTRAP_SEEDS_AR61A), ...Object.values(BOOTSTRAP_SEEDS_AR61A_R1), ...air1Run.dev, ...air1Run.held, air1Run.orderSeed, BOOTSTRAP_SEED_AIR1, ...seedSequenceAIR1(PROBE_SEED_BASE_AIR1, 2)]);
const taken = new Set(TAKEN_NUMBERS_AIR1A);
const SEED_RE = "322[5-8][0-9]{4}";
const histHits = new Set(execSync(`git log ${BASE_COMMIT_AIR1A} -p --format= -G '${SEED_RE}' | grep -oE '${SEED_RE}' | sort -u || true`, { cwd: root, encoding: "utf8", maxBuffer: 1 << 28, shell: "/bin/bash" }).split("\n").filter(Boolean).map(Number));
const baseHits = new Set(((() => { try { return git("grep", "-h", "-o", "-E", SEED_RE, BASE_COMMIT_AIR1A, "--", "."); } catch { return ""; } })().match(/322[5-8]\d{4}/g) ?? []).map(Number));
const notTaken = [...histHits, ...baseHits].filter((n) => !taken.has(n));
check(`seeds: ${run.dev.length} development + ${exp.seeds.length} exploration (3225), ${run.held.length} held-out (3226), order + 2 bootstrap + ${PROBE_SEEDS_AIR1A.length} probe (3227); all unique, none used by AR-5 to AR-6.1a or AIR-1, none among the ${taken.size} 3225-3228 numbers already in the repository or its history`,
  new Set(ours).size === ours.length && [...run.dev, ...exp.seeds].every((s) => /^3225/.test(String(s))) && run.held.every((s) => /^3226/.test(String(s))) && [run.orderSeed, BOOTSTRAP_SEED_AIR1A, UNSEEN_BOOTSTRAP_SEED_AIR1A, ...PROBE_SEEDS_AIR1A].every((s) => /^3227/.test(String(s))) && ours.every((s) => !prior.has(s) && !taken.has(s)) && notTaken.length === 0, notTaken.slice(0, 5).join(","));
const priorParams = new Set<string>();
for (const f of git("ls-tree", "--name-only", BASE_COMMIT_AIR1A, "src/lib/capability/engine/agent-runtime/").split("\n").filter((x) => /suite-ar/.test(x))) {
  for (const m of git("show", `${BASE_COMMIT_AIR1A}:${f}`).matchAll(/params: (\{[^}]*\})/g)) priorParams.add(stableJson(Function(`return (${m[1]})`)() as unknown));
}
for (const s of [...DEV_SPECS_AIR1, ...HELDOUT_SPECS_AIR1]) priorParams.add(stableJson(s.params));
const reusedSizes = [...DEV_SPECS_AIR1A, ...HELDOUT_SPECS_AIR1A].filter((s) => priorParams.has(stableJson(s.params)));
check(`every AIR-1A workload size is new: none of the ${DEV_SPECS_AIR1A.length + HELDOUT_SPECS_AIR1A.length} sizes occurs among the ${priorParams.size} earlier AR suite and AIR-1 sizes`, reusedSizes.length === 0 && priorParams.size > 30, reusedSizes.map((s) => s.id).join(","));
const fp = (j: { params: never; seeds: readonly [number, number] } | { params: unknown; seeds: readonly [number, number] }) => computeAdapterAIR1.fingerprintOf(j.params as never, determinantsAIR1(j.params as never, j.seeds));
const devFp = new Set<string>(); const heldFp: string[] = []; const sieveStarts = new Map<string, Set<number>>();
for (let r = 0; r <= run.devRounds; r += 1) for (const j of jobsAIR1(run, "development", r)) devFp.add(fp(j));
for (const s of p1.exploration.steps) devFp.add(s.fingerprint);
for (let r = 0; r <= air1Run.devRounds; r += 1) for (const j of jobsAIR1(air1Run, "development", r)) devFp.add(fp(j));
for (let r = 0; r <= air1Run.heldRounds; r += 1) for (const j of jobsAIR1(air1Run, "held-out", r)) devFp.add(fp(j));
for (let r = 0; r <= run.heldRounds; r += 1) for (const j of jobsAIR1(run, "held-out", r)) {
  heldFp.push(fp(j));
  if (j.params.kind === "sieve") { const s = sieveStarts.get(j.id) ?? new Set<number>(); s.add(j.seeds[0] % 10000); sieveStarts.set(j.id, s); }
}
check(`fresh by input fingerprint: ${heldFp.length} held-out instances all distinct, none equal to any development, exploration or AIR-1 instance (${devFp.size}); held-out sieve range starts distinct per workload (seed mod 10000)`,
  new Set(heldFp).size === heldFp.length && heldFp.every((f) => !devFp.has(f)) && [...sieveStarts.values()].every((s) => s.size === run.heldRounds + 1));

// 6. References and bit-exact outputs
const refs: Record<string, string> = {};
const sample = (r: number) => !quick || r % 10 === 1 || r === 0;
for (let r = 0; r <= run.devRounds; r += 1) for (const j of jobsAIR1(run, "development", r)) refs[instanceKeyAIR1("development", r, j.id)] = sha256Bytes(referenceOutput(j.params, j.seeds, inputsFor(j.params, j.seeds)));
for (const s of p1.exploration.steps) { const spec = DEV_SPECS_AIR1A.find((x) => x.id === s.job)!; refs[s.instance] = sha256Bytes(referenceOutput(spec.params, s.seeds, inputsFor(spec.params, s.seeds))); }
for (let r = 0; r <= run.heldRounds; r += 1) if (sample(r)) for (const j of jobsAIR1(run, "held-out", r)) refs[instanceKeyAIR1("held-out", r, j.id)] = sha256Bytes(referenceOutput(j.params, j.seeds, inputsFor(j.params, j.seeds)));
const recorded = { ...p1.references, ...p2.references };
const refMismatch = Object.entries(refs).filter(([k, v]) => recorded[k] !== v).map(([k]) => k);
check(`reference output hashes recompute from the seeds for ${Object.keys(refs).length} instances${quick ? " (quick sample)" : " (all)"} and equal the recorded ones`, refMismatch.length === 0, refMismatch.slice(0, 5).join(","));
const devRefSet = new Set(Object.entries(recorded).filter(([k]) => !k.startsWith("held-out|")).map(([, v]) => v));
const heldRefs = Object.entries(recorded).filter(([k]) => k.startsWith("held-out|")).map(([, v]) => v);
const ourRefs = [...new Set([...heldRefs, ...devRefSet])];
const priorRefHits: string[] = [];
for (const n of readdirSync(join(root, "fixtures/capability")).filter((x) => /^(ar-.*|air-1(-p1)?)\.json$/.test(x))) { const text = read(`fixtures/capability/${n}`); for (const v of ourRefs) if (text.includes(v)) priorRefHits.push(`${n}:${v.slice(0, 12)}`); }
check("fresh by output: no held-out reference output equals a development or exploration one, and none occurs in any earlier AR or AIR-1 fixture", heldRefs.every((v) => !devRefSet.has(v)) && priorRefHits.length === 0, priorRefHits.slice(0, 5).join(","));
const trials = [...p1.trials, ...p2.trials];
const badOut = trials.filter((t) => t.verified !== (t.outputSha256 === recorded[t.instance]) || !t.ok);
check(`every one of ${trials.length} trials completed and its verified flag equals (output sha256 == the instance's reference)`, badOut.length === 0, badOut.slice(0, 5).map((t) => `${t.instance}/${t.arm}`).join(","));
check(`every one of ${trials.length} trials is verified (bit-exact)`, trials.every((t) => t.verified));
const badExp = p1.exploration.steps.filter((s) => s.verified !== (s.outputSha256 === recorded[s.instance]) || s.reference !== recorded[s.instance]);
check(`every one of ${p1.exploration.steps.length} exploration executions was checked against its independent reference (G3)`, badExp.length === 0);
const badCost = trials.filter((t) => stableJson({ ...costsOfAIR1(t.phases, t.held) }) !== stableJson({ ...t.costs, total: t.cost }));
check("every trial cost recomputes exactly from its phases and cores held", badCost.length === 0, badCost.slice(0, 3).map((t) => t.instance).join(","));
check("zero live workers after every trial and exploration step", trials.every((t) => t.liveWorkersAfter === 0) && p1.exploration.steps.every((s) => s.liveWorkersAfter === 0));
const expectedTrials = (run.devRounds + 1) * DEV_SPECS_AIR1A.length * 5 + (run.heldRounds + 1) * HELDOUT_SPECS_AIR1A.length * 5;
check(`complete design: ${expectedTrials} trials (every workload x every arm x every round)`, trials.length === expectedTrials);
check(`exploration stayed within the declared budget (${p1.exploration.steps.length} <= ${exp.budget}; <= ${exp.budget > 0 ? "cap" : ""} per cell) and used the declared seeds in order`, p1.exploration.steps.length <= exp.budget && p1.exploration.steps.every((s, i) => s.seeds[0] === exp.seeds[2 * i] && s.seeds[1] === exp.seeds[2 * i + 1]));

// 7. G1 contracts re-derive and validate
const prepOf = (inst: string) => ({ referenceSha256: recorded[inst]! } as unknown as PreparedAIR1);
let contractsOk = 0; const contractBad: string[] = [];
{
  const g = new RuntimeExperienceGraphAIR1();
  for (const t of p1.trials.filter((x) => x.arm === "adaptive")) {
    const job = jobsAIR1(run, "development", t.round).find((j) => j.id === t.job)!;
    const cond = computeAdapterAIR1.conditionsOf(job.params);
    const known = g.cells.get(t.trace!.profiler.conditionKey);
    const base = known?.candidates.find((c) => c.id === COMPUTE_DECLARED_BASELINE_AIR1)?.costs;
    const baseline = { strategy: COMPUTE_DECLARED_BASELINE_AIR1, cost: base && base.length ? base.reduce((s, x) => s + x, 0) / base.length : null, source: "repository default execution (inline); no development evidence yet" };
    const c = contractForAIR1(job, prepOf(t.instance), "development", t.round, { preregistrationHash: H, adapterCodeSha256: p1.running.adapterCodeSha256, knowledgeSha256: null, baseline }, true);
    if (validateContractAIR1(c, computeAdapterAIR1.allowedPermissions).ok && contractSha256AIR1(c) === t.contractSha256) contractsOk += 1; else contractBad.push(t.instance);
    const cell = g.cell(cond, computeAdapterAIR1.candidatesOf(job.params).map((x) => x.id));
    if (t.stage === "measured") g.observe(cell, t.allocation, t.trace!.memory.learnedCost!, t.verified, () => true);
  }
  for (const s of p1.exploration.steps) {
    const spec = DEV_SPECS_AIR1A.find((x) => x.id === s.job)!;
    const job = { ...spec, index: 0, seeds: s.seeds };
    const c = contractForAIR1(job as never, prepOf(s.instance), "development", EXPLORATION_ROUND_OFFSET_AIR1A + s.step, { preregistrationHash: H, adapterCodeSha256: p1.running.adapterCodeSha256, knowledgeSha256: null, baseline: { strategy: null, cost: null, source: "exploration: no baseline" } }, true);
    if (validateContractAIR1(c, computeAdapterAIR1.allowedPermissions).ok && contractSha256AIR1(c) === s.contractSha256) contractsOk += 1; else contractBad.push(s.instance);
  }
}
const p1DurableLoad = loadDurableAIR1(join(root, AIR1A_DURABLE_P1_PATH), { preregistrationHash: H, fingerprintSha256: p1.fingerprint.sha256, requireFrozen: true });
const kP1 = p1DurableLoad.knowledge as KnowledgeAIR1;
{
  const frozenGraph = RuntimeExperienceGraphAIR1.fromSnapshot(kP1.cells);
  for (const t of p2.trials.filter((x) => x.arm === "adaptive")) {
    const job = jobsAIR1(run, "held-out", t.round).find((j) => j.id === t.job)!;
    const known = frozenGraph.cells.get(t.trace!.profiler.conditionKey);
    const base = known?.candidates.find((c) => c.id === kP1.defaultStrategy)?.costs;
    const baseline = { strategy: kP1.defaultStrategy, cost: base && base.length ? base.reduce((s, x) => s + x, 0) / base.length : null, source: "declared default strategy (lowest development J); cost = its verified development mean in this cell, if any" };
    const c = contractForAIR1(job, prepOf(t.instance), "held-out", t.round, { preregistrationHash: H, adapterCodeSha256: p2.running.adapterCodeSha256, knowledgeSha256: kP1.sha256, baseline }, false);
    if (validateContractAIR1(c, computeAdapterAIR1.allowedPermissions).ok && contractSha256AIR1(c) === t.contractSha256) contractsOk += 1; else contractBad.push(t.instance);
  }
}
const adaptiveAll = trials.filter((t) => t.arm === "adaptive");
check(`G1: all ${adaptiveAll.length + p1.exploration.steps.length} contracts (development, exploration, held-out) re-derive, validate through validateContractAIR1 and hash to the recorded sha256`, contractsOk === adaptiveAll.length + p1.exploration.steps.length, contractBad.slice(0, 5).join(","));

// 8. G4: replay, durable files, model, decisions, journal, P3
check("G4: the committed P1 durable snapshot loads with no rejection and carries the frozen knowledge", p1DurableLoad.accepted && p1DurableLoad.rejections.length === 0 && kP1?.sha256 === p1.freeze.knowledgeSha256);
const ev = kP1.defaultEvidence as unknown as { shapes: CellShapeAIR1A[]; model: CostModelAIR1A };
const shapesFromCode = cellShapesAIR1A(DEV_SPECS_AIR1A);
const refit = fitCostModelAIR1A(kP1.cells, ev.shapes);
check("G4: the stored development cell shapes equal those derived from the declared development specs; the model refits from the durable knowledge to the frozen sha256", stableJson(shapesFromCode) === stableJson(ev.shapes) && refit.sha256 === p1.freeze.modelSha256 && ev.model.sha256 === p1.freeze.modelSha256 && p2.load.modelSha256 === p1.freeze.modelSha256);
const table = decisionTableAIR1A(HELDOUT_SPECS_AIR1A, kP1.cells, refit, kP1.context, p2.running, kP1.defaultStrategy!);
const tRow = new Map(table.rows.map((r) => [r.job, r]));
const deriveBad = p2.trials.filter((t) => t.arm === "adaptive").filter((t) => { const r = tRow.get(t.job)!; const a = (t.trace as unknown as TraceAIR1A).air1a; return r.action !== a.action || r.strategy !== t.allocation; });
check("G4: every P2 adaptive decision (action and strategy) re-derives here from the committed P1 durable file alone", table.sha256 === p2.decisionTable.sha256 && deriveBad.length === 0 && p2.decisionMismatches.length === 0, deriveBad.slice(0, 5).map((t) => t.instance).join(","));
check("G4: P2 accepted the durable file in a fresh process; the loaded knowledge equals the frozen knowledge", p2.load.accepted && p2.load.knowledgeSha256 === p1.freeze.knowledgeSha256 && p2.load.fileSha256 === p1.freeze.fileSha256);
check("G4 (P3): a third fresh process loaded the P1 durable file twice, identically, and reproduced the knowledge, the model and every decision", p2.p3.identicalLoads && p2.p3.loads.length === 2 && p2.p3.loads.every((l) => l.accepted && l.knowledgeSha256 === p1.freeze.knowledgeSha256 && l.modelSha256 === p1.freeze.modelSha256 && l.decisionsSha256 === table.sha256));
const finalLoad = loadDurableAIR1(join(root, AIR1A_DURABLE_FINAL_PATH), { preregistrationHash: H, fingerprintSha256: p2.fingerprint.sha256, requireFrozen: true });
const p2Records = finalLoad.records.filter((r) => r.provenance.process === 2);
let head = "genesis";
for (let r = 0; r <= run.heldRounds; r += 1) head = journalHashAIR1A(head, p2Records.filter((x) => x.workload.round === r) as RunRecordAIR1[]);
check(`G4: the final durable file loads with no rejection (${finalLoad.records.length} records), knowledge unchanged; the held-out journal hash chain recomputes from its ${p2Records.length} held-out records to the recorded head`, finalLoad.accepted && finalLoad.rejections.length === 0 && finalLoad.knowledge?.sha256 === p1.freeze.knowledgeSha256 && p2Records.length === (run.heldRounds + 1) * HELDOUT_SPECS_AIR1A.length && head === p2.journal.head && p2.journal.ok && p2.journal.head === p2.journal.expectedHead);
check(`G4 probes (${p2.probes.length}): ${p2.probes.map((p) => `${p.id} ${p.pass ? "pass" : "FAIL"}`).join(", ")}`, p2.probes.length === 23 && p2.probes.every((p) => p.pass));
check("G4 F1 probe: the real execution was checked against the wrong reference and recorded as not verified", p2.probeTrial !== null && p2.probeTrial.verified === false && p2.probeTrial.outputSha256 !== null);

// 9. G2 traces
check("G2: every adaptive held-out workload carries a complete trace including the amended Strategist's action and reason", p2.trials.filter((t) => t.arm === "adaptive").every((t) => { const tr = t.trace as unknown as TraceAIR1A | null; return !!tr && tr.profiler.valid && tr.strategist.choice === t.allocation && tr.executor.allocation === t.allocation && tr.verifier.checked && !!tr.memory.recordId && !!tr.air1a && tr.air1a.strategy === t.allocation && tr.air1a.reason.length > 0; }));

// 10. Evaluation recomputes
const e = evaluateAIR1A({
  p1Trials: p1.trials, p1Rounds: p1.rounds, p2Trials: p2.trials, p2Rounds: p2.rounds, freezeCost: p1.freeze.cost, loadCost: p2.load.cost, loadAccepted: p2.load.accepted,
  loadedKnowledgeSha256: p2.load.knowledgeSha256, frozenKnowledgeSha256: p1.freeze.knowledgeSha256, decisionsFromLoaded: p2.decisionMismatches.length === 0, probes: p2.probes, probeTrial: p2.probeTrial,
  launchedOnce: p1.drive_id === p2.drive_id, contractsValid: [...p1.trials, ...p2.trials].filter((t) => t.arm === "adaptive").every((t) => t.trace?.profiler.valid === true), bootstrapSeed: BOOTSTRAP_SEED_AIR1A, resamples: BOOTSTRAP_RESAMPLES_AIR1A,
  heldSpecs: HELDOUT_SPECS_AIR1A, exploration: p1.exploration.steps, cellsBeforeExploration: p1.cellsBeforeExploration, frozenCells: kP1.cells, frozenModel: p1.freeze.model, defaultStrategy: p1.freeze.defaultStrategy,
  modelSha256P2: p2.load.modelSha256 ?? "", decisionsSha256P2: p2.decisionTable.sha256,
  reproduction: { knowledgeSha256: p2.p3.loads[0]?.knowledgeSha256 ?? null, modelSha256: p2.p3.loads[0]?.modelSha256 ?? null, decisionsSha256: p2.p3.loads[0]?.decisionsSha256 ?? null, acceptedLoads: p2.p3.loads.filter((l) => l.accepted).length, identicalLoads: p2.p3.identicalLoads },
  journal: { ok: p2.journal.ok && p2.journal.head === p2.journal.expectedHead, lines: p2.journal.lines, records: p2.journal.records }, unseenBootstrapSeed: UNSEEN_BOOTSTRAP_SEED_AIR1A,
});
check("J per arm (with C_exploration), the dev-selected baseline, ΔJ, both bootstrap CIs, generalization, the gates and the verdict recompute exactly from the raw records", stableJson(JSON.parse(JSON.stringify(e))) === stableJson(JSON.parse(JSON.stringify(p2.evaluation))));
check("the fixed baseline is the lowest development J (development data only)", e.baseline === e.development.defaultStrategy);
console.log(`verdict ${e.verdict}: ${e.reason}`);
console.log(`held-out J: ${Object.values(e.arms).map((a) => `${a.arm} ${a.J?.toFixed(6)}`).join(", ")}; baseline ${e.baseline}; ΔJ ${e.deltaJ.toFixed(6)} (${(e.relative * 100).toFixed(2)}%) CI [${e.ci[0].toFixed(6)}, ${e.ci[1].toFixed(6)}]`);
console.log(`generalization ${e.generalization.verdict}: ΔJ_u ${e.generalization.deltaJ.toFixed(6)} CI [${e.generalization.ci[0].toFixed(6)}, ${e.generalization.ci[1].toFixed(6)}]`);
// Retrospective conditional-cell counts on AIR-1's committed frozen knowledge (decision counts only; no cost claim)
{
  const air1Final = JSON.parse(git("show", `${BASE_COMMIT_AIR1A}:fixtures/capability/air-1-durable-p1.json`)) as { knowledge: { cells: CellSnapshotAIR1[] } };
  const c = conditionalCountsAIR1A(air1Final.knowledge.cells);
  console.log(`retrospective on AIR-1's frozen knowledge: ${c.cells} cells, ${c.retained} retained, ${c.conditional} conditional, ${c.rejected} rejected; resolvable by RESOLVE ${c.after.resolved} (${c.resolvedCells.map((x) => `${x.key} -> ${x.strategy}`).join("; ")})`);
}

// 11. Page data and notes
check("the page data regenerates byte-identically from the fixtures", existsSync(join(root, AIR1A_VIEW_PATH)) && read(AIR1A_VIEW_PATH) === air1aViewFile(p2Text, p1Text, preText));
check("post-run notes are present and disclose the pre-seal smoke tests and the steering update", POST_RUN_NOTES_AIR1A.some((n) => /smoke/i.test(n.note)) && POST_RUN_NOTES_AIR1A.some((n) => /steering/i.test(n.note)));

console.log(`\n${passed} passed, ${failed} failed`);
if (failed > 0) process.exit(1);
