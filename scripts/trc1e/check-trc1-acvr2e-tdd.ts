/**
 * check:trc1-acvr2e-tdd — Amendment E guarantees, written before the implementation was run on a held-out workload:
 * E1 (the conditional full collection is decided from the heap alone and runs untimed before the arm, D1's minor
 * collection still before every arm); E2 (every sweep arm measured twice on separate views, the record keeps the lower
 * priced run, both kept, correct only if both are; arms A-D and E measured once); E3 (g = shrunk running median, b = ridge
 * length slope, earlier workloads only, refined prediction = k x frozen, decisions keep the frozen order); the evaluator
 * (every carried gate and DP1 on #116's recorded phases equal #116's recorded values; EP1 and EP2 are A6's and A9's
 * identical computations on the merged 176-workload sequence and never enter the verdict; closure rows 8-10); E3 replayed
 * on #114's, #115's and #116's recorded predictions; protocol, seeds, pinned files and sealed-file wording.
 * Deterministic. Run: npm run check:trc1-acvr2e-tdd
 */
import { mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { prngTRC1, generateTokensTRC1, runCellsTRC1, type EnvTRC1, type WorkloadSpecTRC1 } from "../../src/engine/trc1";
import type { CostModelACVR2 } from "../../src/engine/memory/policy-memory";
import { StoreB } from "../../src/lib/capability/engine/trc1b/store-b";
import { runACVR2B } from "../../src/lib/capability/engine/trc1b/engine-b";
import { refinementAccuracyC } from "../../src/lib/capability/engine/trc1c/workspace/gates-c";
import { armSpecsE, collectionCountsE, measureWorkloadE, oracleOfE, tokensOfE } from "../../src/workbench/execution-e/executor-e";
import { OversightE, factorE, logFactorE, REFINE_LENGTH_RIDGE_E, REFINE_MEDIAN_SHRINKAGE_E, type RefineEntryE } from "../../src/lib/capability/engine/trc1e/workspace/oversight-e";
import { evaluateE } from "../../src/lib/capability/engine/trc1e/workspace/gates-e";
import { suiteE, TAKEN_NUMBERS_E_CHECK, TDD_SEED_BASE_E, NEW_GATES_E, SHORTFALL_ROWS_E, DISTINCTIONS_E, VERDICT_RULE_E, EXPECTED_PASS_E } from "../../src/lib/capability/engine/trc1e/protocol-e";
import { preregistrationCoreE, sealedFilesE } from "../../src/lib/capability/engine/trc1e/prereg-e";
import { PolicyMemoryACVR2 } from "../../src/engine/memory/policy-memory";
import { AuditTrailACVR2 } from "../../src/workspace/audit/audit-trail";

const root = join(import.meta.dirname, "..", "..");
let failed = 0, passed = 0;
function check(name: string, ok: boolean, detail = "") { if (ok) { passed += 1; console.log(`PASS ${name}`); } else { failed += 1; console.log(`FAIL ${name}${detail ? ` :: ${detail.slice(0, 400)}` : ""}`); } }
const tmp = mkdtempSync(join(tmpdir(), "acvr2e-tdd-"));
const envB = { machineSha256: "m", backend: "B", cpus: 4, cpusAllowedList: "0-3" } as EnvTRC1;
const S = TDD_SEED_BASE_E;
const model: CostModelACVR2 = { leafComputeNs: 2000, tetComputeNs: 2600, admitNs: 120, foldNs: 300, reconstructNsPerToken: 4, persistNsPerRecord: 400 };
const read = (rel: string) => readFileSync(join(root, rel), "utf8");
const json = (rel: string) => JSON.parse(read(rel));

// ---- E1 + E2 ----
{
  const spec: WorkloadSpecTRC1 = { id: "tdd-e1", stream: "tdd", position: 0, unseen: false, gen: { family: "subst", L: 5, k: 6, seed: S, ruleSeed: S + 1 } } as WorkloadSpecTRC1;
  const w = tokensOfE(spec);
  const o = oracleOfE(w);
  const store = new StoreB(envB);
  const primary = () => runACVR2B(w.tokens, 0.5, { store, env: envB, rng: prngTRC1(S + 2), journalPath: join(tmp, "e1.jsonl"), label: "e1", policyId: "p", frozen: model, refined: model });
  const before = collectionCountsE().minor;
  const specs = armSpecsE(w, ["A", "B", "C", "D", "E", "E@1", "E@3"], 0.5, primary, { store: new StoreB(envB), env: envB, verifySeed: S + 3, scratch: join(tmp, "e1s.jsonl"), label: "e1", policyId: "p", frozen: model });
  check("E2: two extra specs (one per sweep arm), 9 in all", specs.length === 9 && specs.filter((x) => x.arm.endsWith("#2")).length === 2);
  const m = measureWorkloadE(spec, o, specs, S + 4, 1, "tdd");
  check("E1/D1: one minor collection before each of the 9 timed runs", collectionCountsE().minor - before === 9, `${collectionCountsE().minor - before}`);
  check("E2: 7 records (one per arm), every record correct, priced > 0", m.runs.length === 7 && m.runs.every((r) => r.correct && r.priced > 0) && !m.runs.some((r) => r.arm.includes("#")));
  const sw = m.runs.filter((r) => r.arm.startsWith("E@"));
  check("E2: each sweep record keeps the lower priced of its two runs and both timings", sw.length === 2 && sw.every((r) => r.sweepRepeat !== undefined && r.priced === Math.min(...r.sweepRepeat.pricedRuns) && r.sweepRepeat.orders[0] !== r.sweepRepeat.orders[1] && r.sweepRepeat.nsRuns.length === 2));
  check("E2: arms A-D and E are measured once (no repeat)", m.runs.filter((r) => !r.arm.startsWith("E@")).every((r) => r.sweepRepeat === undefined));
  check("E2: B's arm is TRC-1's cell arm", m.runs.find((r) => r.arm === "B")!.ledger.valueSha256 === runCellsTRC1(w.tokens).ledger.valueSha256);
  const src = read("src/workbench/execution-e/executor-e.ts").replace(/\/\*[\s\S]*?\*\//g, "");
  check("E1: the full collection depends on the used heap only and runs before the arm's own timed exec", /getHeapStatistics\(\)\.used_heap_size > heapAfterFull \* FULL_COLLECTION_HEAP_FACTOR_E \+ FULL_COLLECTION_HEAP_SLACK_E/.test(src) && /collectE\(\);\s*const r = a\.exec\(\);/.test(src) && /minorCollectD\(\); minorCollections \+= 1;/.test(src));
  check("E2: a record is correct only if both runs are", /correct: r\.correct && b\.correct/.test(src));
  const learn = read("src/lib/capability/engine/trc1e/workspace/learn-policy-e.ts");
  check("E2: learning charges both sweep runs in CREATE", /rep\.nsRuns\.forEach\(\(ns, k\) => items\.push/.test(learn));
}

// ---- E3 ----
{
  check("E3: k = 1 with no earlier workload", factorE([], 7) === 1);
  const h: RefineEntryE[] = [{ workload: "a", L: 7, logRatio: 0.3 }, { workload: "b", L: 8, logRatio: 0.1 }];
  check("E3: g = median x n / (n + 8), no slope below 3 workloads", Math.abs(factorE(h, 7) - Math.exp((0.2 * 2) / 10)) < 1e-15 && REFINE_MEDIAN_SHRINKAGE_E === 8);
  const h3: RefineEntryE[] = [...h, { workload: "c", L: 7, logRatio: 0.5 }];
  const g = (0.3 * 3) / 11, Lm = 22 / 3;
  const beta = ((7 - Lm) * (0.3 - g) + (8 - Lm) * (0.1 - g) + (7 - Lm) * (0.5 - g)) / ((7 - Lm) ** 2 + (8 - Lm) ** 2 + (7 - Lm) ** 2 + 20);
  const f = logFactorE(h3, 8);
  check("E3: ridge length slope beta = sum((L - Lm)(x - g)) / (sum((L - Lm)^2) + 20)", Math.abs(f.g - g) < 1e-15 && Math.abs(f.b - beta * (8 - Lm)) < 1e-15 && REFINE_LENGTH_RIDGE_E === 20);
  const ov = new OversightE(new PolicyMemoryACVR2(), new AuditTrailACVR2());
  const tokens = generateTokensTRC1({ family: "subst", L: 5, k: 6, seed: S + 20, ruleSeed: S + 21 });
  const store = new StoreB(envB);
  let usedOnlyEarlier = true;
  for (let i = 0; i < 8; i += 1) {
    const id = `held-e-subst-k6-L5-w${i + 1}`;
    const earlier = [...ov.history];
    const refined = ov.refinedForWorkload(model, 5);
    const k = ov.lastFactor;
    if (Math.abs(k - factorE(earlier, 5)) > 1e-12 || earlier.length !== i) usedOnlyEarlier = false;
    const r = runACVR2B(tokens, 0.5, { store, env: envB, rng: prngTRC1(S + 30 + i), journalPath: join(tmp, "e3.jsonl"), label: `e3-${i}`, policyId: "p", frozen: model, refined });
    if (i === 3) check("E3: refined prediction = k x frozen prediction (prediction only)", Math.abs(r.ledger.prediction.refinedNs / r.ledger.prediction.frozenNs - k) < 1e-9 * k);
    ov.observeE(id, 5, model, r.ledger.prediction);
  }
  check("E3: each workload's k uses only earlier workloads", usedOnlyEarlier);
  check("E3: history carries length and log ratio for every workload; decisions keep the frozen order", ov.history.length === 8 && ov.history.every((x) => x.L === 5) && ov.decisionOrderFlips === 0 && ov.predictions.length === 8);
  for (const [tag, rel] of [["#114", "trc1-acvr2b"], ["#115", "trc1-acvr2c"], ["#116", "trc1-acvr2d"]] as const) {
    const r = json(`fixtures/capability/${rel}/result.json`);
    const Ls = new Map<string, number>((["p2a", "p2b", "p4"] as const).flatMap((p) => (r[p].runs as { workload: string; L: number }[]).map((x) => [x.workload, x.L] as [string, number])));
    const preds = ["p2a", "p2b", "p4"].flatMap((p) => r[p].predictions as { workload: string; frozenNs: number; actualNs: number }[]);
    const hist: RefineEntryE[] = [];
    const replay = preds.map((p) => { const L = Ls.get(p.workload)!; const k = factorE(hist, L); hist.push({ workload: p.workload, L, logRatio: Math.log(p.actualNs / p.frozenNs) }); return { frozenNs: p.frozenNs, refinedNs: k * p.frozenNs, actualNs: p.actualNs }; });
    const acc = refinementAccuracyC(replay, S + 60);
    console.log(`  E3 replay on ${tag}'s recorded predictions: median |log err| refined ${acc.medianAbsLogErrorRefined.toFixed(4)} vs frozen ${acc.medianAbsLogErrorFrozen.toFixed(4)}; mean difference ${acc.meanDifference.toFixed(4)}; CI [${acc.ci.map((x) => x.toFixed(4)).join(", ")}]`);
    check(`E3 replay on ${tag}: 88 predictions replayed causally (the recorded-data basis of the choice, disclosed)`, acc.n === 88 && Number.isFinite(acc.meanDifference));
  }
}

// ---- evaluator ----
{
  const r116 = json("fixtures/capability/trc1-acvr2d/result.json");
  const p116 = json("fixtures/capability/trc1-acvr2d/p1.json");
  const seed116 = json("fixtures/capability/trc1-acvr2d/prereg.json").suite.bootstrapSeed;
  const sealMs = Number(r116.evaluation.sealCheck.sealCommitEpochMs);
  const x = { pe: r116.pe, pe3: r116.pe3, sealedHash: r116.preregistrationHash, sealCommitEpochMs: sealMs };
  const e = evaluateE(p116, r116.p2a, r116.p2b, r116.p4, r116.p5, r116.p3, seed116, x);
  const rec = r116.evaluation.gates as Record<string, string>;
  check("carried A1-A10, N1-N2, NC1-NC5, EW1-EW3 on #116's recorded phases equal #116's recorded gates", Object.keys(rec).length === 20 && Object.keys(rec).every((g) => (e.gates as Record<string, string>)[g] === rec[g]), JSON.stringify(Object.keys(rec).filter((g) => (e.gates as Record<string, string>)[g] !== rec[g])));
  check("DP1 on #116's recorded phases equals #116's recorded DP1 (MET)", e.extraGatesE.DP1 === r116.evaluation.extraGatesD.DP1 && e.extraGatesE.DP1 === "MET");
  check("A6, A9 and NC2 on #116: NOT MET as recorded; A9 regret 13.2%", e.gates.A6 === "NOT MET" && e.gates.A9 === "NOT MET" && e.gates.NC2 === "NOT MET" && Math.abs(e.depth.regret - r116.evaluation.depth.regret) < 1e-12);
  check("closure table: ten rows; rows 8 (NC2), 9 (A6), 10 (A9) NOT CLOSED on #116's data; rows 1-7 equal #116's", e.closure.length === 10 && e.closure.slice(7).every((c) => c.status === "NOT CLOSED") && JSON.stringify(e.closure.slice(0, 7).map((c) => c.status)) === JSON.stringify(r116.evaluation.closure.map((c: { status: string }) => c.status)), JSON.stringify(e.closure.map((c) => c.status)));
  check("EP1 / EP2: A6's and A9's identical computations over the 176-workload sequence (84 unseen)", e.power !== null && e.power.n.sequence === 176 && e.power.n.unseen === 84 && e.power.unseen.n === 84 && ["MET", "NOT MET", "INSUFFICIENT_EVIDENCE"].includes(e.extraGatesE.EP1!) && ["MET", "NOT MET", "INSUFFICIENT_EVIDENCE"].includes(e.extraGatesE.EP2!), JSON.stringify(e.power?.n));
  console.log(`  EP1 on #116's recorded S1 + S2 + S3: ${e.extraGatesE.EP1} (unseen dC ${e.power?.unseen.dC.toFixed(6)}, CI [${e.power?.unseen.ci.lo.toFixed(6)}, ${e.power?.unseen.ci.hi.toFixed(6)}]); EP2: ${e.extraGatesE.EP2} (regret ${e.power?.depth.regret.toFixed(4)})`);
  const e0 = evaluateE(p116, r116.p2a, r116.p2b, r116.p4, null, r116.p3, seed116, x);
  check("EP1 / EP2 never enter the verdict or the carried gates; absent without P5 they are INSUFFICIENT_EVIDENCE", JSON.stringify(e.gates) === JSON.stringify(e0.gates) && e.verdict === e0.verdict && e.verdict === r116.evaluation.verdict && !("EP1" in e.gates) && e0.extraGatesE.EP1 === "INSUFFICIENT_EVIDENCE");
}

// ---- protocol, seeds, pinned, wording ----
{
  let ok = true; try { TAKEN_NUMBERS_E_CHECK(); } catch (err) { ok = false; console.log(err); }
  check("seeds: no declared run seed is taken, all inside 3274-3279, none repeated", ok);
  const s = suiteE("run");
  check("carried N = 88 (S1 44, S2 44, 42 unseen), POWER S3 = 88 (42 unseen), 6 development", s.s1.length === 44 && s.s2.length === 44 && [...s.s1, ...s.s2].filter((w) => w.unseen).length === 42 && s.s3.length === 88 && s.s3.filter((w) => w.unseen).length === 42 && s.dev.length === 6);
  check("S3 streams are new (no stream id shared with S1 / S2)", !s.s3.some((w) => [...s.s1, ...s.s2].some((v) => v.stream === w.stream)));
  check("protocol: EP1 and EP2 declared as reported, five distinctions, three new closure rows, extra gates outside the verdict, expected pass probabilities declared", NEW_GATES_E.length === 3 && /REPORTED/.test(NEW_GATES_E[1]) && /REPORTED/.test(NEW_GATES_E[2]) && DISTINCTIONS_E.length === 5 && SHORTFALL_ROWS_E.length === 3 && /DP1, EP1 and EP2 are reported and do not enter the verdict/.test(VERDICT_RULE_E) && EXPECTED_PASS_E.NC2 === 0.3);
  const core = preregistrationCoreE(root) as { importedReadOnly: Record<string, { identicalToBase: boolean }> };
  const changed = Object.entries(core.importedReadOnly).filter(([, v]) => !v.identicalToBase).map(([k]) => k);
  check("pinned: every imported TRC-1 / #113 / #114 / #115 / #116 file and fixture is byte-identical to #116's merge commit", changed.length === 0 && Object.keys(core.importedReadOnly).length > 70, changed.join(", "));
  const wordRe = new RegExp(["\\ban" + "y\\b", "\\bLay" + "er\\b", "diag" + "nos"].join("|"), "i");
  const hits = sealedFilesE(root).filter((f) => wordRe.test(read(f)));
  check("wording: no forbidden word in Amendment E's sealed files", hits.length === 0, hits.join(", "));
  const launcher = read("scripts/trc1e/trc1-acvr2e.ts");
  check("launcher: the refined model is per workload length (E3), P5 runs S3 after P4, history carried across restarts", /refinedForWorkload\(pol\.body\.costModel, s\.gen\.L\)/.test(launcher) && /ov\.observeE\(s\.id, s\.gen\.L,/.test(launcher) && /"p4", "p5", "pe"/.test(launcher) && /ov\.history = /.test(launcher));
}

rmSync(tmp, { recursive: true, force: true });
console.log(`\ncheck:trc1-acvr2e-tdd ${passed} passed, ${failed} failed`);
process.exit(failed ? 1 : 0);
