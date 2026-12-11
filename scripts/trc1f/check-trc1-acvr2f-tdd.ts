/**
 * check:trc1-acvr2f-tdd — Amendment F guarantees, written before the implementation was run on a held-out workload:
 * F2 (first development measurement once; re-measurement only of spike and tau-boundary points, the lower price kept,
 * both timings kept, correct only if both runs are, every measurement charged); E1 and #117's reference-sweep measurement
 * imported unchanged; E3 frozen (the very objects of #117's sealed oversight-e.ts); the evaluator (every carried gate on
 * #117's recorded phases equals #117's recorded values; the replication block is the identical computation on the pooled
 * sequence and never enters the verdict; closure rows 11-13); protocol, seeds, pinned files, launcher strings and
 * sealed-file wording. Deterministic. Run: npm run check:trc1-acvr2f-tdd
 */
import { mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { TAU_GRID_TRC1, depthForTRC1, type EnvTRC1, type WorkloadSpecTRC1 } from "../../src/engine/trc1";
import type { CostModelACVR2 } from "../../src/engine/memory/policy-memory";
import { StoreB } from "../../src/lib/capability/engine/trc1b/store-b";
import type { PhaseRawB } from "../../src/lib/capability/engine/trc1b/workspace/gates-b";
import { OversightE, factorE, REFINE_LENGTH_RIDGE_E, REFINE_MEDIAN_SHRINKAGE_E } from "../../src/lib/capability/engine/trc1e/workspace/oversight-e";
import { armSpecsE, collectE, measureWorkloadE } from "../../src/workbench/execution-e/executor-e";
import { OversightF, factorF, REFINE_LENGTH_RIDGE_F, REFINE_MEDIAN_SHRINKAGE_F } from "../../src/lib/capability/engine/trc1f/workspace/oversight-f";
import { collectionCountsF, heldArmSpecsF, measureWorkloadF, oracleOfF, remeasureF, singleArmSpecsF, tokensOfF } from "../../src/workbench/execution-f/executor-f";
import { REMEASURE_BOUNDARY_REGRET_F, REMEASURE_SPIKE_FACTOR_F, remeasurePointsF } from "../../src/lib/capability/engine/trc1f/workspace/learn-policy-f";
import { evaluateF, replicationF } from "../../src/lib/capability/engine/trc1f/workspace/gates-f";
import { DISTINCTIONS_F, EXPECTED_PASS_F, NEW_GATES_F, REPLICATION_RULE_F, SHORTFALL_ROWS_F, TAKEN_NUMBERS_F_CHECK, TDD_SEED_BASE_F, THRESHOLDS_F, VERDICT_RULE_F, suiteF } from "../../src/lib/capability/engine/trc1f/protocol-f";
import { preregistrationCoreF, sealedFilesF } from "../../src/lib/capability/engine/trc1f/prereg-f";

const root = join(import.meta.dirname, "..", "..");
let failed = 0, passed = 0;
function check(name: string, ok: boolean, detail = "") { if (ok) { passed += 1; console.log(`PASS ${name}`); } else { failed += 1; console.log(`FAIL ${name}${detail ? ` :: ${detail.slice(0, 400)}` : ""}`); } }
const tmp = mkdtempSync(join(tmpdir(), "acvr2f-tdd-"));
const envB = { machineSha256: "m", backend: "B", cpus: 4, cpusAllowedList: "0-3" } as EnvTRC1;
const S = TDD_SEED_BASE_F;
const model: CostModelACVR2 = { leafComputeNs: 2000, tetComputeNs: 2600, admitNs: 120, foldNs: 300, reconstructNsPerToken: 4, persistNsPerRecord: 400 };
const read = (rel: string) => readFileSync(join(root, rel), "utf8");
const json = (rel: string) => JSON.parse(read(rel));

// ---- #117's executor and E3 imported unchanged ----
check("E1 / reference sweeps: #117's executor functions are re-exported unchanged", heldArmSpecsF === armSpecsE && measureWorkloadF === measureWorkloadE && typeof collectE === "function");
check("E3 frozen: the oversight class, factor and hyperparameters are #117's own objects (8, 20)", OversightF === OversightE && factorF === factorE && REFINE_MEDIAN_SHRINKAGE_F === REFINE_MEDIAN_SHRINKAGE_E && REFINE_LENGTH_RIDGE_F === REFINE_LENGTH_RIDGE_E && REFINE_MEDIAN_SHRINKAGE_F === 8 && REFINE_LENGTH_RIDGE_F === 20);

// ---- F2 ----
{
  const spec: WorkloadSpecTRC1 = { id: "tdd-f2", stream: "tdd", position: 0, unseen: false, gen: { family: "subst", L: 5, k: 6, seed: S, ruleSeed: S + 1 } } as WorkloadSpecTRC1;
  const w = tokensOfF(spec);
  const o = oracleOfF(w);
  const base = () => ({ store: new StoreB(envB), env: envB, verifySeed: S + 3, scratch: join(tmp, "f2s.jsonl"), label: "f2", policyId: "learning", frozen: model });
  const specs = singleArmSpecsF(w, ["A", "B", "E@0", "E@2", "E@5"], base());
  check("F2: single-measurement specs (no repeat copies)", specs.length === 5 && !specs.some((x) => x.arm.includes("#")));
  const before = collectionCountsF().minor;
  const m = measureWorkloadF(spec, o, specs, S + 4, 1, "tdd");
  check("F2: first pass one record per arm, all correct, E1/D1 collection before each of the 5 runs", m.runs.length === 5 && m.runs.every((r) => r.correct) && collectionCountsF().minor - before === 5);
  const pts = new Map([["E@2", "boundary" as const]]);
  const r = remeasureF(spec, o, w, m.runs, pts, base(), S + 5, 1, "tdd-re");
  const re = r.runs.find((x) => x.arm === "E@2")!;
  check("F2: a re-measured point keeps the lower price and both timings; correct only if both runs are", re.remeasure !== undefined && re.priced === Math.min(...re.remeasure.pricedRuns) && re.remeasure.nsRuns.length === 2 && re.correct === (re.remeasure.correctRuns[0] && re.remeasure.correctRuns[1]) && r.second.length === 1);
  check("F2: points not selected are measured once and untouched", r.runs.filter((x) => x.arm !== "E@2").every((x) => !("remeasure" in x) && m.runs.some((y) => y === x)));
  check("F2: nothing selected -> no second measurement", remeasureF(spec, o, w, m.runs, new Map(), base(), S + 6, 1, "tdd").second.length === 0);
  // selection rule
  const sweeps = [{ id: "a", L: 5, ratios: [0.9, 0.7, 0.4, 0.2, 0], measured: { 0: 1.6, 1: 1, 2: 1.1, 3: 1.05, 5: 3.4 } }, { id: "b", L: 5, ratios: [0, 0, 0, 0, 0], measured: { 0: 2, 5: 4 } as Record<number, number> }];
  const mr = TAU_GRID_TRC1.map((t) => (t === 0.5 ? 0.01 : t === 0.6 ? 0.04 : 0.2));
  const sel = remeasurePointsF(sweeps, mr, TAU_GRID_TRC1);
  const nearA = new Set([0.5, 0.6].map((t) => `E@${depthForTRC1(sweeps[0]!.ratios, t)}`));
  check("F2: boundary = depths induced by every tau within 0.05 of the minimum bagged regret; spike = first price > 1.5 x the workload median", REMEASURE_SPIKE_FACTOR_F === 1.5 && REMEASURE_BOUNDARY_REGRET_F === 0.05 && [...nearA].every((a) => sel.get("a")!.has(a)) && sel.get("a")!.get("E@5") === "spike" && !sel.get("a")!.has("E@0") && sel.get("b")!.has("E@0"), JSON.stringify([...sel.entries()].map(([k, v]) => [k, [...v.entries()]])));
  const learn = read("src/lib/capability/engine/trc1f/workspace/learn-policy-f.ts");
  check("F2: learning charges every first measurement and every re-measurement in CREATE", /F2 first measurement/.test(learn) && /F2 re-measurement: /.test(learn) && /for \(const x of r\.second\) \{ items\.push/.test(learn));
}

// ---- evaluator ----
{
  const r117 = json("fixtures/capability/trc1-acvr2e/result.json");
  const p117 = json("fixtures/capability/trc1-acvr2e/p1.json");
  const seed117 = json("fixtures/capability/trc1-acvr2e/prereg.json").suite.bootstrapSeed;
  const sealMs = Number(r117.evaluation.sealCheck.sealCommitEpochMs);
  const x = { pe: r117.pe, pe3: r117.pe3, sealedHash: r117.preregistrationHash, sealCommitEpochMs: sealMs };
  const e = evaluateF(p117, r117.p2a, r117.p2b, r117.p4, r117.p5, null, r117.p3, seed117, x);
  const rec = r117.evaluation.gates as Record<string, string>;
  check("carried A1-A10, N1-N2, NC1-NC5, EW1-EW3 on #117's recorded phases equal #117's recorded gates", Object.keys(rec).length === 20 && Object.keys(rec).every((g) => (e.gates as Record<string, string>)[g] === rec[g]), JSON.stringify(Object.keys(rec).filter((g) => (e.gates as Record<string, string>)[g] !== rec[g])));
  check("DP1, EP1, EP2 on #117's recorded phases equal #117's recorded values", JSON.stringify(e.extraGatesE) === JSON.stringify(r117.evaluation.extraGatesE));
  check("closure table: 13 rows; rows 1-10 equal #117's; rows 11 (A3), 12 (A4), 13 (A6) NOT CLOSED on #117's data", e.closure.length === 13 && JSON.stringify(e.closure.slice(0, 10).map((c) => c.status)) === JSON.stringify(r117.evaluation.closure.map((c: { status: string }) => c.status)) && e.closure.slice(10).every((c) => c.status === "NOT CLOSED"));
  check("replication absent without P6: INSUFFICIENT_EVIDENCE", e.replication === null && e.replicationVerdict === "INSUFFICIENT_EVIDENCE");
  const empty = { ...r117.p5, runs: [], rounds: [], predictions: [], ledger: [] } as PhaseRawB;
  const rp = replicationF(p117, r117.p2a, r117.p2b, r117.p4, r117.p5, empty, r117.p3, seed117, 176);
  check("replication = identical computation: on #117's 176 recorded workloads R4 = DP1, R6 = EP1, R9 = EP2", rp.n.sequence === 176 && rp.gates.R4 === r117.evaluation.extraGatesE.DP1 && rp.gates.R6 === r117.evaluation.extraGatesE.EP1 && rp.gates.R9 === r117.evaluation.extraGatesE.EP2 && Math.abs(rp.comparisons.unseen.dC - r117.evaluation.power.unseen.dC) < 1e-12, JSON.stringify(rp.gates));
  check("RNC2: NC2's metric over the pooled predictions with n equal to the pooled N", rp.accuracy.n === 176 && replicationF(p117, r117.p2a, r117.p2b, r117.p4, r117.p5, empty, r117.p3, seed117, 440).gates.RNC2 === "NOT MET");
  console.log(`  replication mechanics on #117's recorded 176: ${JSON.stringify(rp.gates)}; ΔC ${rp.comparisons.vsDev.dC.toFixed(6)} CI [${rp.comparisons.vsDev.ci.lo.toFixed(6)}, ${rp.comparisons.vsDev.ci.hi.toFixed(6)}]`);
  const p6 = { ...empty, preregistrationHash: r117.preregistrationHash } as PhaseRawB;
  const e6 = evaluateF(p117, r117.p2a, r117.p2b, r117.p4, r117.p5, p6, r117.p3, seed117, { ...x, pooledN: 176 });
  check("the replication block never enters the carried verdict or the carried gates", JSON.stringify(e6.gates) === JSON.stringify(e.gates) && e6.verdict === e.verdict && e.verdict === r117.evaluation.verdict && !("R4" in e.gates) && e6.replication !== null);
}

// ---- protocol, seeds, pinned, wording, launcher ----
{
  let ok = true; try { TAKEN_NUMBERS_F_CHECK(); } catch (err) { ok = false; console.log(err); }
  check("seeds: no declared run seed is taken, all inside 3281-3288, none repeated", ok);
  const s = suiteF("run");
  check("carried N = 88 (S1 44, S2 44, 42 unseen), S3 = 88 (42 unseen), R1-R3 = 264 (126 unseen), pooled 440 (210 unseen), 6 development", s.s1.length === 44 && s.s2.length === 44 && [...s.s1, ...s.s2].filter((w) => w.unseen).length === 42 && s.s3.length === 88 && s.s3.filter((w) => w.unseen).length === 42 && s.r.length === 264 && s.r.filter((w) => w.unseen).length === 126 && s.s1.length + s.s2.length + s.s3.length + s.r.length === THRESHOLDS_F.replicationN && s.dev.length === 6);
  const streams = (ws: readonly WorkloadSpecTRC1[]) => new Set(ws.map((w) => w.stream));
  const a = streams([...s.s1, ...s.s2]), b = streams(s.s3), c = streams(s.r);
  check("S3 and R1-R3 streams are new (no stream id shared across S1 / S2, S3 and R)", ![...b].some((x) => a.has(x)) && ![...c].some((x) => a.has(x) || b.has(x)));
  const blocks = s.r.map((w) => /-(r\d)b?$/.exec(w.stream)![1]);
  check("R1-R3 served block by block (r1, r2, r3; 88 each)", blocks.slice(0, 88).every((x) => x === "r1") && blocks.slice(88, 176).every((x) => x === "r2") && blocks.slice(176).every((x) => x === "r3"));
  check("protocol: replication reported, never in the verdict; three new closure rows; five distinctions; expected pass probabilities declared", NEW_GATES_F.length === 2 && /REPORTED/.test(NEW_GATES_F[1]) && /never replaced by the replication verdict/.test(REPLICATION_RULE_F) && /do not enter the verdict/.test(VERDICT_RULE_F) && SHORTFALL_ROWS_F.length === 3 && DISTINCTIONS_F.length === 5 && EXPECTED_PASS_F.R4 === 0.95);
  const core = preregistrationCoreF(root) as { importedReadOnly: Record<string, { identicalToBase: boolean }> };
  const changed = Object.entries(core.importedReadOnly).filter(([, v]) => !v.identicalToBase).map(([k]) => k);
  check("pinned: every imported TRC-1 / #113-#117 file and fixture is byte-identical to #117's merge commit", changed.length === 0 && Object.keys(core.importedReadOnly).length > 80, changed.join(", "));
  const wordRe = new RegExp(["\\ban" + "y\\b", "\\bLay" + "er\\b", "diag" + "nos"].join("|"), "i");
  const hits = sealedFilesF(root).filter((f) => wordRe.test(read(f)));
  check("wording: no forbidden word in Amendment F's sealed files", hits.length === 0, hits.join(", "));
  const launcher = read("scripts/trc1f/trc1-acvr2f.ts");
  const msgs = [...launcher.matchAll(/git\("commit", "-q", "-m", (["`])([\s\S]*?)\1\)/g)].map((m) => m[2]!);
  check("launcher strings: both commit messages name Amendment F, none names an earlier amendment or seed block, the P1 message names 3281", msgs.length === 2 && msgs.every((m) => /^TRC-1 \+ ACVR-2 Amendment F: /.test(m) && !/Amendment [A-E]\b|E″e|326\d|327\d|3280/.test(m)) && /3281xxxx from 32810101/.test(msgs[0]!), JSON.stringify(msgs));
  check("launcher: P6 serves R1-R3 after P5, E3's history carried across every restart", /phase === "p6" \? suite\.r/.test(launcher) && /"p5", "p6", "pe"/.test(launcher) && /phase === "p5" \? "p4" : "p5"/.test(launcher) && /ov\.history = /.test(launcher));
}

rmSync(tmp, { recursive: true, force: true });
console.log(`\ncheck:trc1-acvr2f-tdd ${passed} passed, ${failed} failed`);
process.exit(failed ? 1 : 0);
