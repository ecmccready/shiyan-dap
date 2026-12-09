/**
 * check:improvement-runtime-v1 — AIR-1, Aethel Node Autonomous Improvement Runtime v1.
 * Proves from the committed raw fixtures (timings are NOT re-measured): the preregistration was sealed and committed
 * before P1, P1 before P2, P2 before the page; the sealed code is unchanged since the seal; the five research modules,
 * the reused AR-5 / AR-6 files and every Level 4 / RTL / README / licence file are byte-identical to the base; every
 * changed file is listed; guard edits are additive; seeds are fresh and every held-out input is fresh by fingerprint and
 * by reference output; every output is bit-exact against references recomputed here; every cost follows from its
 * phases; every contract re-derives and validates (G1); every adaptive trial carries a complete agent trace (G2); every
 * outcome was checked (G3); the experience graph replays to the frozen knowledge, the durable files load, every P2
 * decision derives from the loaded knowledge, every reuse is inside its boundary and the probes hold (G4); J, the CI,
 * the noise rule and every gate recompute (G5); the page data regenerates; the boundaries hold.
 * Run: npm run check:improvement-runtime-v1   (add --quick to recompute references for a seeded 1-in-10 sample of held-out rounds)
 */
import { execFileSync, execSync } from "node:child_process";
import { existsSync, readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";
import { seal, sha256Text, stableJson } from "../src/lib/capability/engine/hash";
import { inputsFor, referenceOutput, sha256Bytes } from "../src/lib/capability/engine/agent-runtime/kernels-ar5";
import { contractSha256AIR1, validateContractAIR1 } from "../src/lib/capability/engine/improvement-runtime/contract-air1";
import { COMPUTE_DECLARED_BASELINE_AIR1, computeAdapterAIR1, determinantsAIR1 } from "../src/lib/capability/engine/improvement-runtime/compute-adapter-air1";
import { RuntimeExperienceGraphAIR1, RuntimeTransferEvaluatorAIR1, type CellSnapshotAIR1, type ReuseContextAIR1 } from "../src/lib/capability/engine/improvement-runtime/modules-air1";
import { loadDurableAIR1, type DurableFileAIR1 } from "../src/lib/capability/engine/improvement-runtime/durable-air1";
import { contractForAIR1, costsOfAIR1, instanceKeyAIR1, type PreparedAIR1, type RoundAIR1, type TrialAIR1 } from "../src/lib/capability/engine/improvement-runtime/runtime-air1";
import { evaluateAIR1, replayAIR1, type EvaluationAIR1 } from "../src/lib/capability/engine/improvement-runtime/evaluate-air1";
import type { ProbeAIR1 } from "../src/lib/capability/engine/improvement-runtime/probes-air1";
import { AIR1_DURABLE_FINAL_PATH, AIR1_DURABLE_P1_PATH, AIR1_FIXTURE_PATH, AIR1_P1_PATH, AIR1_PREREG_PATH, BOOTSTRAP_RESAMPLES_AIR1, BOOTSTRAP_SEED_AIR1, DEV_SPECS_AIR1, HELDOUT_SPECS_AIR1, PROBE_SEED_BASE_AIR1, TAKEN_NUMBERS_AIR1, jobsAIR1, seedSequenceAIR1, suiteAIR1 } from "../src/lib/capability/engine/improvement-runtime/protocol-air1";
import { IMMUTABLE_REFERENCES_AIR1, SEALED_FILES_AIR1, preregistrationCoreAIR1 } from "../src/lib/capability/engine/improvement-runtime/prereg-air1";
import { AIR1_BASE_COMMIT, AIR1_P1_COMMIT, AIR1_P2_COMMIT, AIR1_SEAL_COMMIT, POST_RUN_NOTES_AIR1 } from "../src/lib/capability/engine/improvement-runtime/commits-air1";
import { AIR1_VIEW_PATH, air1ViewFile } from "../src/lib/capability/engine/improvement-runtime/view-air1";
import { CALIBRATION_SEEDS_AR5, SMOKE_SEEDS_AR5, TEST_SEEDS_AR5 } from "../src/lib/capability/engine/agent-runtime/suite-ar5";
import { CALIBRATION_SEEDS_AR5A, SMOKE_SEEDS_AR5A, TEST_SEEDS_AR5A } from "../src/lib/capability/engine/agent-runtime/suite-ar5a";
import { CALIBRATION_SEEDS_AR6, SMOKE_SEEDS_AR6, TEST_SEEDS_AR6 } from "../src/lib/capability/engine/agent-runtime/suite-ar6";
import { CALIBRATION_SEEDS_AR61, SMOKE_SEEDS_AR61, TEST_SEEDS_AR61 } from "../src/lib/capability/engine/agent-runtime/suite-ar61";
import { BOOTSTRAP_SEEDS_AR61A, CALIBRATION_SEEDS_AR61A, DEV_SEEDS_AR61A, EVAL_SEEDS_AR61A, OTHER_SEEDS_AR61A, SMOKE_SEEDS_AR61A } from "../src/lib/capability/engine/agent-runtime/suite-ar61a";
import { BOOTSTRAP_SEEDS_AR61A_R1, CALIBRATION_SEEDS_AR61A_R1, DEV_SEEDS_AR61A_R1, EVAL_SEEDS_AR61A_R1, OTHER_SEEDS_AR61A_R1 } from "../src/lib/capability/engine/agent-runtime/suite-ar61a-r1";
import { AIR1_EDITED_FILES, AIR1_GUARD_EDITS, AIR1_PATHS } from "./improvement-runtime-v1-paths";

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

type P1Fix = { preregistrationHash: string; seal_commit: string; drive_id: string; trials: TrialAIR1[]; rounds: RoundAIR1[]; references: Record<string, string>; freeze: { cost: number; knowledgeSha256: string; fileSha256: string; defaultStrategy: string }; fingerprint: { sha256: string; fields: Record<string, unknown> }; durable_snapshot: { sha256: string }; launch: { childAliveAfterExit: boolean; tmpRemoved: boolean; envKeys: string[] }; running: ReuseContextAIR1 };
type P2Fix = Omit<P1Fix, "freeze" | "durable_snapshot"> & { p1_commit: string; load: { cost: number; accepted: boolean; knowledgeSha256: string | null; fileSha256: string | null; records: number }; decisionMismatches: string[]; probes: ProbeAIR1[]; probeTrial: TrialAIR1 | null; evaluation: EvaluationAIR1; durable_final: { sha256: string } };

// 1. Preregistration and sealed code
const preText = read(AIR1_PREREG_PATH);
const pre = JSON.parse(preText) as Record<string, unknown> & { preregistrationHash: string };
{
  const body = { ...pre } as Record<string, unknown>; delete body.preregistrationHash;
  check("the preregistration re-hashes (sealed sha256)", seal(body, "preregistrationHash").hash === pre.preregistrationHash);
  const core = preregistrationCoreAIR1(root, AIR1_BASE_COMMIT) as Record<string, unknown>;
  const diff = Object.keys(core).filter((k) => stableJson(core[k]) !== stableJson(pre[k]));
  check(`every preregistered field recomputes from the code (sealed files and immutable reference pins included): ${Object.keys(core).length} fields`, diff.length === 0, diff.join(", "));
}

// 2. Commit order
check("commit pins are filled", [AIR1_SEAL_COMMIT, AIR1_P1_COMMIT, AIR1_P2_COMMIT].every((c) => /^[0-9a-f]{40}$/.test(c)));
check("seal commit's parent is the base (main after PR #106)", git("rev-parse", `${AIR1_SEAL_COMMIT}^`).trim() === AIR1_BASE_COMMIT);
check("the preregistration was added in the seal commit and is unchanged since", addedIn(AIR1_PREREG_PATH) === AIR1_SEAL_COMMIT && git("show", `${AIR1_SEAL_COMMIT}:${AIR1_PREREG_PATH}`) === preText);
check("P1 fixtures were added in the P1 commit; P2 fixtures in the P2 commit", addedIn(AIR1_P1_PATH) === AIR1_P1_COMMIT && addedIn(AIR1_DURABLE_P1_PATH) === AIR1_P1_COMMIT && addedIn(AIR1_FIXTURE_PATH) === AIR1_P2_COMMIT && addedIn(AIR1_DURABLE_FINAL_PATH) === AIR1_P2_COMMIT);
check("order: seal -> P1 -> P2 -> HEAD (ancestors), each measured commit touches only its fixtures",
  isAncestor(AIR1_SEAL_COMMIT, AIR1_P1_COMMIT) && isAncestor(AIR1_P1_COMMIT, AIR1_P2_COMMIT) && isAncestor(AIR1_P2_COMMIT, "HEAD")
  && git("rev-parse", `${AIR1_P1_COMMIT}^`).trim() === AIR1_SEAL_COMMIT && git("rev-parse", `${AIR1_P2_COMMIT}^`).trim() === AIR1_P1_COMMIT
  && git("show", "--name-only", "--format=", AIR1_P1_COMMIT).trim().split("\n").sort().join(",") === [AIR1_DURABLE_P1_PATH, AIR1_P1_PATH].sort().join(",")
  && git("show", "--name-only", "--format=", AIR1_P2_COMMIT).trim().split("\n").sort().join(",") === [AIR1_DURABLE_FINAL_PATH, AIR1_FIXTURE_PATH].sort().join(","));
const sealedChanged = SEALED_FILES_AIR1.filter((rel) => git("show", `${AIR1_SEAL_COMMIT}:${rel}`) !== read(rel));
check(`the ${SEALED_FILES_AIR1.length} sealed files are byte-identical from the seal commit to HEAD`, sealedChanged.length === 0, sealedChanged.join(", "));

// 3. Immutability and boundaries
const refChanged = IMMUTABLE_REFERENCES_AIR1.filter((rel) => git("show", `${AIR1_BASE_COMMIT}:${rel}`) !== read(rel));
check(`the five research modules (immutable reference implementations), universal-interfaces and the reused AR-5 / AR-6 files (${IMMUTABLE_REFERENCES_AIR1.length}) are byte-identical to the base`, refChanged.length === 0, refChanged.join(", "));
const changed = git("diff", "--name-only", AIR1_BASE_COMMIT, "HEAD").trim().split("\n").filter(Boolean);
const working = git("status", "--porcelain").split("\n").filter(Boolean).map((l) => l.slice(3)).filter((p) => p !== "tsconfig.tsbuildinfo");
const allowed = new Set([...AIR1_PATHS, ...AIR1_EDITED_FILES, ...AIR1_GUARD_EDITS]);
const unlisted = [...new Set([...changed, ...working])].filter((p) => !allowed.has(p));
check(`every changed file (${changed.length} vs base) is a listed AIR-1 file, a listed additive edit or a listed guard edit`, unlisted.length === 0, unlisted.join(", "));
const protectedPaths = ["src/lib/level4", "hw/scp4d/rtl", "README.md", ...readdirSync(root).filter((n) => /^LICEN[CS]E/i.test(n))];
const touchedProtected = [...changed, ...working].filter((p) => protectedPaths.some((q) => p === q || p.startsWith(`${q}/`)) || /roe|misdiagnos|global-snapshot|\/global\//i.test(p) || (/^fixtures\//.test(p) && !/^fixtures\/capability\/air-1(-prereg|-p1|-durable-p1|-durable-final)?\.json$/.test(p)));
check("no change under src/lib/level4 (ROE included), hw/scp4d/rtl, Global Misdiagnosis / global snapshot paths, README, licence files or any earlier fixture", touchedProtected.length === 0, touchedProtected.join(", "));
const PIN_EDIT = "scripts/check-agent-runtime-ar61a.ts"; // the one guard edit that replaces lines: pins its range to AR61_END..AR61A_END (same pattern as AR-6.1's AR61_END pin)
const removedIn = (rel: string) => git("diff", "--unified=0", AIR1_BASE_COMMIT, "--", rel).split("\n").filter((l) => l.startsWith("-") && !l.startsWith("---"));
const addedIn2 = (rel: string) => git("diff", "--unified=0", AIR1_BASE_COMMIT, "--", rel).split("\n").filter((l) => l.startsWith("+") && !l.startsWith("+++"));
const editsAdditive = [...AIR1_EDITED_FILES, ...AIR1_GUARD_EDITS].filter((rel) => rel !== PIN_EDIT).every((rel) => removedIn(rel).length === 0)
  && removedIn(PIN_EDIT).length === 2 && addedIn2(PIN_EDIT).length === 3 && addedIn2(PIN_EDIT).every((l) => l.includes("AR61A_END")) && removedIn(PIN_EDIT).every((l) => !/AR61A_END/.test(l));
check(`edits of existing files are additive only, except the one listed range pin that replaces 2 lines of the AR-6.1a check with 3 pinned ones (${AIR1_EDITED_FILES.length} edited files, ${AIR1_GUARD_EDITS.length} guard edits)`, editsAdditive);
const workspaceBase = git("show", `${AIR1_BASE_COMMIT}:src/app/workbench/workspace/page.tsx`).split("\n");
const workspaceNow = read("src/app/workbench/workspace/page.tsx");
check("pipeline-first: every line of the existing Workspace route is still present; the control plane is an added section", workspaceBase.every((l) => workspaceNow.includes(l)) && workspaceNow.includes("<ImprovementRuntimeControlPlane />"));
// Wording: one occurrence of the word in a code comment of the sealed durable-air1.ts ("the AR-6 durable ... rules") predates the
// seal and cannot be edited without breaking it; it is tolerated here and disclosed in the post-run notes. No other occurrence anywhere.
const KNOWN_SEALED_WORDING = "src/lib/capability/engine/improvement-runtime/durable-air1.ts";
const wordingHits = AIR1_PATHS.filter((p) => !p.endsWith(".json") && p !== "scripts/check-improvement-runtime-v1.ts" && existsSync(join(root, p))).flatMap((p) => read(p).split("\n").map((line, i) => ({ p, i, line }))).filter(({ line }) => /\b[Ll]ayers?\b|patient|diagnos/i.test(line));
check("no \"Layer\" wording (except the one disclosed comment in the sealed durable-air1.ts), no patient or diagnosis terms in the AIR-1 code and page", wordingHits.every((h) => h.p === KNOWN_SEALED_WORDING && h.i === 1 && !/patient|diagnos/i.test(h.line)) && wordingHits.length <= 1, wordingHits.map((h) => `${h.p}:${h.i + 1}`).join(", "));
const comp = read("src/components/capability/ImprovementRuntimeControlPlane.tsx");
check("labels kept: 4D-SCP STUB, power needs real board, acquisition gate LOCKED (0 of 5); links back into the pipeline", comp.includes("4D-SCP STUB") && comp.includes("needs real board") && comp.includes("LOCKED (0 of 5)") && ["/workspace", "/workbench", "/workbench/proof", "/workbench/acceptance"].every((h) => comp.includes(`href="${h}"`)));

// 4. Fixtures
const p1Text = read(AIR1_P1_PATH);
const p2Text = read(AIR1_FIXTURE_PATH);
const p1 = JSON.parse(p1Text) as P1Fix;
const p2 = JSON.parse(p2Text) as P2Fix;
const H = pre.preregistrationHash;
check("both fixtures carry the sealed preregistration hash, the seal commit and one drive id; P2 names the P1 commit", p1.preregistrationHash === H && p2.preregistrationHash === H && p1.seal_commit === AIR1_SEAL_COMMIT && p2.seal_commit === AIR1_SEAL_COMMIT && p2.p1_commit === AIR1_P1_COMMIT && p1.drive_id === p2.drive_id);
check("P1 and P2 were separate OS processes with a cleared environment; both exited; temp dirs removed", p1.launch.childAliveAfterExit === false && p2.launch.childAliveAfterExit === false && p1.launch.tmpRemoved && p2.launch.tmpRemoved && p1.launch.envKeys.join(",") === "AIR1_PREREG_HASH,HOME,PATH,TMPDIR,TSX_TSCONFIG_PATH" && (p1 as unknown as { start: { pid: number } }).start.pid !== (p2 as unknown as { start: { pid: number } }).start.pid);

// 5. Seeds and freshness
const run = suiteAIR1("run");
const probeSeeds = seedSequenceAIR1(PROBE_SEED_BASE_AIR1, 2);
const ours = [...run.dev, ...run.held, run.orderSeed, BOOTSTRAP_SEED_AIR1, ...probeSeeds];
const prior = new Set<number>([...TEST_SEEDS_AR5, ...CALIBRATION_SEEDS_AR5, ...SMOKE_SEEDS_AR5, ...TEST_SEEDS_AR5A, ...CALIBRATION_SEEDS_AR5A, ...SMOKE_SEEDS_AR5A, ...TEST_SEEDS_AR6, ...CALIBRATION_SEEDS_AR6, ...SMOKE_SEEDS_AR6, ...TEST_SEEDS_AR61, ...CALIBRATION_SEEDS_AR61, ...SMOKE_SEEDS_AR61, ...EVAL_SEEDS_AR61A, ...DEV_SEEDS_AR61A, ...CALIBRATION_SEEDS_AR61A, ...OTHER_SEEDS_AR61A, ...SMOKE_SEEDS_AR61A, ...EVAL_SEEDS_AR61A_R1, ...DEV_SEEDS_AR61A_R1, ...CALIBRATION_SEEDS_AR61A_R1, ...OTHER_SEEDS_AR61A_R1, ...Object.values(BOOTSTRAP_SEEDS_AR61A), ...Object.values(BOOTSTRAP_SEEDS_AR61A_R1)]);
const taken = new Set(TAKEN_NUMBERS_AIR1);
const SEED_RE = "322[1-4][0-9]{4}";
const histHits = new Set(execSync(`git log ${AIR1_BASE_COMMIT} -p --format= -G '${SEED_RE}' | grep -oE '${SEED_RE}' | sort -u || true`, { cwd: root, encoding: "utf8", maxBuffer: 1 << 28, shell: "/bin/bash" }).split("\n").filter(Boolean).map(Number));
const baseHits = new Set(((() => { try { return git("grep", "-h", "-o", "-E", SEED_RE, AIR1_BASE_COMMIT, "--", "."); } catch { return ""; } })().match(/322[1-4]\d{4}/g) ?? []).map(Number));
const notTaken = [...histHits, ...baseHits].filter((n) => !taken.has(n));
check(`seeds: ${run.dev.length} development (3221), ${run.held.length} held-out (3222), order + bootstrap + ${probeSeeds.length} probe (3223); all unique, none used by AR-5 to AR-6.1a, none among the ${taken.size} 3221-3224 numbers already in the repository or its history (every such number is listed as taken)`,
  new Set(ours).size === ours.length && run.dev.every((s) => /^3221/.test(String(s))) && run.held.every((s) => /^3222/.test(String(s))) && [run.orderSeed, BOOTSTRAP_SEED_AIR1, ...probeSeeds].every((s) => /^3223/.test(String(s))) && ours.every((s) => !prior.has(s) && !taken.has(s)) && notTaken.length === 0, notTaken.slice(0, 20).join(","));
const priorParams = new Set<string>();
for (const f of git("ls-tree", "--name-only", AIR1_BASE_COMMIT, "src/lib/capability/engine/agent-runtime/").split("\n").filter((x) => /suite-ar/.test(x))) {
  for (const m of git("show", `${AIR1_BASE_COMMIT}:${f}`).matchAll(/params: (\{[^}]*\})/g)) priorParams.add(stableJson(Function(`return (${m[1]})`)() as unknown));
}
const reusedSizes = [...DEV_SPECS_AIR1, ...HELDOUT_SPECS_AIR1].filter((s) => priorParams.has(stableJson(s.params)));
check(`every AIR-1 workload size is new: none of the ${DEV_SPECS_AIR1.length + HELDOUT_SPECS_AIR1.length} development / held-out sizes occurs among the ${priorParams.size} earlier AR suite sizes`, reusedSizes.length === 0 && priorParams.size > 30, reusedSizes.map((s) => s.id).join(","));
const devFp = new Set<string>(); const heldFp: string[] = []; const sieveStarts = new Map<string, Set<number>>();
for (let r = 0; r <= run.devRounds; r += 1) for (const j of jobsAIR1(run, "development", r)) devFp.add(computeAdapterAIR1.fingerprintOf(j.params, determinantsAIR1(j.params, j.seeds)));
for (let r = 0; r <= run.heldRounds; r += 1) for (const j of jobsAIR1(run, "held-out", r)) {
  heldFp.push(computeAdapterAIR1.fingerprintOf(j.params, determinantsAIR1(j.params, j.seeds)));
  if (j.params.kind === "sieve") { const s = sieveStarts.get(j.id) ?? new Set<number>(); s.add(j.seeds[0] % 10000); sieveStarts.set(j.id, s); }
}
check(`fresh by input fingerprint: ${heldFp.length} held-out instances all distinct and none equal to any of the ${devFp.size} development instances; held-out sieve range starts distinct per workload (seed mod 10000)`,
  new Set(heldFp).size === heldFp.length && heldFp.every((f) => !devFp.has(f)) && [...sieveStarts.values()].every((s) => s.size === run.heldRounds + 1));

// 6. References and bit-exact outputs
const refs: Record<string, string> = {};
const sample = (r: number) => !quick || r % 10 === 1 || r === 0;
for (let r = 0; r <= run.devRounds; r += 1) for (const j of jobsAIR1(run, "development", r)) refs[instanceKeyAIR1("development", r, j.id)] = sha256Bytes(referenceOutput(j.params, j.seeds, inputsFor(j.params, j.seeds)));
for (let r = 0; r <= run.heldRounds; r += 1) if (sample(r)) for (const j of jobsAIR1(run, "held-out", r)) refs[instanceKeyAIR1("held-out", r, j.id)] = sha256Bytes(referenceOutput(j.params, j.seeds, inputsFor(j.params, j.seeds)));
const recorded = { ...p1.references, ...p2.references };
const refMismatch = Object.entries(refs).filter(([k, v]) => recorded[k] !== v).map(([k]) => k);
check(`reference output hashes recompute from the seeds for ${Object.keys(refs).length} instances${quick ? " (quick sample)" : " (all)"} and equal the recorded ones; ${Object.keys(recorded).length} recorded`, refMismatch.length === 0 && Object.keys(recorded).length === (run.devRounds + 1) * DEV_SPECS_AIR1.length + (run.heldRounds + 1) * HELDOUT_SPECS_AIR1.length, refMismatch.slice(0, 5).join(","));
const devRefSet = new Set(Object.entries(recorded).filter(([k]) => k.startsWith("development|")).map(([, v]) => v));
const heldRefs = Object.entries(recorded).filter(([k]) => k.startsWith("held-out|")).map(([, v]) => v);
const ourRefs = [...new Set([...heldRefs, ...devRefSet])];
const priorRefHits: string[] = [];
for (const n of readdirSync(join(root, "fixtures/capability")).filter((x) => /^ar-.*\.json$/.test(x))) { const text = read(`fixtures/capability/${n}`); for (const v of ourRefs) if (text.includes(v)) priorRefHits.push(`${n}:${v.slice(0, 12)}`); }
check(`fresh by output: no held-out reference output equals a development one, and none of the AIR-1 reference outputs occurs in any earlier AR fixture`, heldRefs.every((v) => !devRefSet.has(v)) && priorRefHits.length === 0, `${priorRefHits.length} prior hits`);
const trials = [...p1.trials, ...p2.trials];
const badOut = trials.filter((t) => t.verified !== (t.outputSha256 === recorded[t.instance]) || !t.ok);
check(`every one of ${trials.length} trials completed and its verified flag equals (output sha256 == the instance's reference)`, badOut.length === 0, badOut.slice(0, 5).map((t) => `${t.instance}/${t.arm}`).join(","));
check(`every one of ${trials.length} trials is verified (bit-exact)`, trials.every((t) => t.verified));
const badCost = trials.filter((t) => stableJson({ ...costsOfAIR1(t.phases, t.held) }) !== stableJson({ ...t.costs, total: t.cost }));
check("every cost recomputes exactly from its phases and cores held (C_execution, C_planning, C_verification, C_memory, total)", badCost.length === 0, badCost.slice(0, 3).map((t) => t.instance).join(","));
check("every round recorded zero live workers after each trial", trials.every((t) => t.liveWorkersAfter === 0));
const expectedTrials = (run.devRounds + 1) * DEV_SPECS_AIR1.length * 5 + (run.heldRounds + 1) * HELDOUT_SPECS_AIR1.length * 5;
check(`complete design: ${expectedTrials} trials (every workload x every arm x every round)`, trials.length === expectedTrials);

// 7. G1 contracts re-derive and validate
const devTrials = p1.trials.filter((t) => t.arm === "adaptive");
const g = new RuntimeExperienceGraphAIR1();
let contractsOk = 0; const contractBad: string[] = [];
const prepOf = (inst: string) => ({ referenceSha256: recorded[inst]! } as unknown as PreparedAIR1);
for (const t of devTrials) {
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
const finalDurable = JSON.parse(read(AIR1_DURABLE_FINAL_PATH)) as DurableFileAIR1;
const k = finalDurable.knowledge;
const frozenGraph = RuntimeExperienceGraphAIR1.fromSnapshot(k.cells);
for (const t of p2.trials.filter((x) => x.arm === "adaptive")) {
  const job = jobsAIR1(run, "held-out", t.round).find((j) => j.id === t.job)!;
  const known = frozenGraph.cells.get(t.trace!.profiler.conditionKey);
  const base = known?.candidates.find((c) => c.id === k.defaultStrategy)?.costs;
  const baseline = { strategy: k.defaultStrategy, cost: base && base.length ? base.reduce((s, x) => s + x, 0) / base.length : null, source: "declared default strategy (lowest development J); cost = its verified development mean in this cell, if any" };
  const c = contractForAIR1(job, prepOf(t.instance), "held-out", t.round, { preregistrationHash: H, adapterCodeSha256: p2.running.adapterCodeSha256, knowledgeSha256: k.sha256, baseline }, false);
  if (validateContractAIR1(c, computeAdapterAIR1.allowedPermissions).ok && contractSha256AIR1(c) === t.contractSha256) contractsOk += 1; else contractBad.push(t.instance);
}
const adaptiveAll = trials.filter((t) => t.arm === "adaptive");
check(`G1: all ${adaptiveAll.length} workload contracts (every development and held-out instance) re-derive from the protocol and the recorded state, validate through validateContractAIR1, and hash to the recorded contract sha256`, contractsOk === adaptiveAll.length && adaptiveAll.length === (run.devRounds + 1) * DEV_SPECS_AIR1.length + (run.heldRounds + 1) * HELDOUT_SPECS_AIR1.length, contractBad.slice(0, 5).join(","));
const bad1 = validateContractAIR1({ ...JSON.parse(stableJson(contractForAIR1(jobsAIR1(run, "held-out", 1)[0]!, prepOf(instanceKeyAIR1("held-out", 1, HELDOUT_SPECS_AIR1[0]!.id)), "held-out", 1, { preregistrationHash: H, adapterCodeSha256: p2.running.adapterCodeSha256, knowledgeSha256: k.sha256, baseline: { strategy: "inline", cost: null, source: "x" } }, false))), constraints: { timeBoundNs: 1, memoryBytes: 1, computeCores: 1, permissions: ["network"] } }, computeAdapterAIR1.allowedPermissions);
const bad2 = validateContractAIR1({ schema: "air1-workload-contract", version: 1, id: "x" }, computeAdapterAIR1.allowedPermissions);
check("G1 gate refuses a contract asking for a permission outside the adapter allowlist and a contract missing fields", !bad1.ok && !bad2.ok);

// 8. G4: replay, durable files, restart derivation
const replay = replayAIR1(p1.trials, p1.freeze.defaultStrategy);
check("G4: replaying every measured development observation reproduces the frozen knowledge sha256", replay.sha256 === p1.freeze.knowledgeSha256);
const p1Durable = loadDurableAIR1(join(root, AIR1_DURABLE_P1_PATH), { preregistrationHash: H, fingerprintSha256: p1.fingerprint.sha256, requireFrozen: true });
check("G4: the committed P1 durable snapshot loads (checksums, schema, preregistration, fingerprint) with no rejection and carries the frozen knowledge", p1Durable.accepted && p1Durable.rejections.length === 0 && p1Durable.knowledge?.sha256 === p1.freeze.knowledgeSha256 && sha256Text(read(AIR1_DURABLE_P1_PATH)) === p1.durable_snapshot.sha256 && p1.durable_snapshot.sha256 === p1.freeze.fileSha256);
const finalLoad = loadDurableAIR1(join(root, AIR1_DURABLE_FINAL_PATH), { preregistrationHash: H, fingerprintSha256: p2.fingerprint.sha256, requireFrozen: true });
check(`G4: the final durable file loads with no rejection; ${finalLoad.records.length} run records = one per adaptive workload run (development + held-out); knowledge unchanged through P2`, finalLoad.accepted && finalLoad.rejections.length === 0 && finalLoad.records.length === adaptiveAll.length && finalLoad.knowledge?.sha256 === p1.freeze.knowledgeSha256 && sha256Text(read(AIR1_DURABLE_FINAL_PATH)) === p2.durable_final.sha256);
const recs = finalLoad.records;
const recOk = recs.every((r) => {
  if (r.workload.segment === "held-out") return r.status !== "promoted" && r.reuseConditions === null;
  if (r.status === "promoted") return r.verification.verified && r.reuseConditions !== null && r.reuseConditions.conditionKey.length > 0;
  return r.reuseConditions === null;
});
check("G4: no held-out record is promoted or carries reuse conditions; every promoted development record is verified and carries its exact reuse conditions; no failed record is promoted", recOk && recs.filter((r) => !r.verification.verified).every((r) => r.status !== "promoted"));
check("G4: P2 loaded the durable file in a fresh process and accepted it; the loaded knowledge equals the frozen P1 knowledge", p2.load.accepted && p2.load.knowledgeSha256 === p1.freeze.knowledgeSha256 && p2.load.fileSha256 === p1.freeze.fileSha256);
const loadedGraph = RuntimeExperienceGraphAIR1.fromSnapshot((p1Durable.knowledge?.cells ?? []) as CellSnapshotAIR1[]);
const deriveBad = p2.trials.filter((t) => t.arm === "adaptive").filter((t) => {
  const job = HELDOUT_SPECS_AIR1.find((s) => s.id === t.job)!;
  const d = RuntimeTransferEvaluatorAIR1.decide(computeAdapterAIR1.conditionsOf(job.params), loadedGraph, p1Durable.knowledge!.context, p2.running);
  return d.action !== t.trace!.strategist.transfer.action || (d.action === "REUSE" ? d.strategy : p1Durable.knowledge!.defaultStrategy) !== t.allocation;
});
check("G4: every P2 adaptive decision (REUSE / RECOMPUTE / ABSTAIN and the strategy run) re-derives from the loaded durable knowledge alone", deriveBad.length === 0 && p2.decisionMismatches.length === 0, deriveBad.slice(0, 5).map((t) => t.instance).join(","));
check(`G4 probes (${p2.probes.length}): ${p2.probes.map((p) => `${p.id} ${p.pass ? "pass" : "FAIL"}`).join(", ")}`, p2.probes.length === 11 && p2.probes.every((p) => p.pass));
check("G4 F1 probe: the real execution was checked against the wrong reference and recorded as not verified", p2.probeTrial !== null && p2.probeTrial.verified === false && p2.probeTrial.outputSha256 !== null);

// 9. G2 traces
check("G2: every adaptive workload carries a complete Profiler -> Strategist -> Executor -> Verifier -> Memory Agent trace, its decision and its durable record id", adaptiveAll.every((t) => t.trace && t.trace.profiler.valid && t.trace.strategist.choice === t.allocation && t.trace.executor.allocation === t.allocation && t.trace.verifier.checked && t.trace.verifier.verified === t.verified && recs.some((r) => r.id === t.trace!.memory.recordId)));

// 10. Evaluation recomputes
const e = evaluateAIR1({
  p1Trials: p1.trials, p1Rounds: p1.rounds, p2Trials: p2.trials, p2Rounds: p2.rounds, freezeCost: p1.freeze.cost, loadCost: p2.load.cost, loadAccepted: p2.load.accepted,
  loadedKnowledgeSha256: p2.load.knowledgeSha256, frozenKnowledgeSha256: p1.freeze.knowledgeSha256, decisionsFromLoaded: p2.decisionMismatches.length === 0, probes: p2.probes, probeTrial: p2.probeTrial,
  launchedOnce: p1.drive_id === p2.drive_id, contractsValid: contractsOk === adaptiveAll.length, bootstrapSeed: BOOTSTRAP_SEED_AIR1, resamples: BOOTSTRAP_RESAMPLES_AIR1,
});
check("J per arm, the learning overhead, the strongest baseline, ΔJ, the bootstrap CI, the noise rule and all five gates recompute exactly from the raw trials", stableJson(JSON.parse(JSON.stringify(e))) === stableJson(p2.evaluation));
check("noise rule recomputed from the round records (AR-5 rule)", e.noise.pass === p2.evaluation.noise.pass);
console.log(`gates ${JSON.stringify(e.gates)}; G5: ${e.g5Reason}`);
console.log(`held-out J: ${Object.values(e.heldOut.arms).map((a) => `${a.arm} ${a.J?.toFixed(6)}`).join(", ")}; strongest ${e.heldOut.strongest}; ΔJ ${e.heldOut.deltaJ.toFixed(6)} CI [${e.heldOut.ci[0].toFixed(6)}, ${e.heldOut.ci[1].toFixed(6)}]`);

// 11. Page data and notes
check("the page data regenerates byte-identically from the fixtures", existsSync(join(root, AIR1_VIEW_PATH)) && read(AIR1_VIEW_PATH) === air1ViewFile(p2Text, p1Text, preText));
check("post-run notes are present and disclose the pre-seal smoke tests", POST_RUN_NOTES_AIR1.length > 0 && POST_RUN_NOTES_AIR1.some((n) => /smoke/i.test(n.note)));

console.log(`\n${passed} passed, ${failed} failed`);
if (failed > 0) process.exit(1);
