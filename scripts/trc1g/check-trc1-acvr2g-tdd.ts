/**
 * check:trc1-acvr2g-tdd — Amendment G guarantees, written before the implementation was run on a held-out workload:
 * G1 (memoized residual close: the same value as #114's engine on every family and depth, never more products, no family
 * switch); the execution plane (every sweep arm on the G engine, #117's reference-sweep repeat and E1 measurement
 * unchanged, F2's re-measurement semantics); G3 (value-of-information test: a candidate is re-measured only if a 0.8 x
 * lower price changes tau; on #117's and #118's recorded P1 data it keeps 3 and 0 points); G4 (E3's own factor, accepted
 * only when |log factor| >= 0.05, frozen kept otherwise); G2 (enterprise outputs identical to #115's runner, collection
 * before every arm); the evaluator (every carried gate on #118's recorded phases equals #118's recorded values; closure
 * rows 14-17; EW4 reported, never in the verdict); protocol, seeds, pinned files, launcher strings and sealed-file
 * wording. Deterministic. Run: npm run check:trc1-acvr2g-tdd
 */
import { mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { TAU_GRID_TRC1, generateTokensTRC1, prngTRC1, matHashTRC1, type EnvTRC1, type WorkloadSpecTRC1 } from "../../src/engine/trc1";
import type { CostModelACVR2 } from "../../src/engine/memory/policy-memory";
import { StoreB } from "../../src/lib/capability/engine/trc1b/store-b";
import { runACVR2B } from "../../src/lib/capability/engine/trc1b/engine-b";
import { runACVR2G, G1_MIN_RESIDUAL } from "../../src/lib/capability/engine/trc1g/engine-g";
import { OversightE, factorE } from "../../src/lib/capability/engine/trc1e/workspace/oversight-e";
import { measureWorkloadE, collectE } from "../../src/workbench/execution-e/executor-e";
import { OversightG, OversightRefineControlG, acceptedFactorG, G4_MIN_ABS_LOG_FACTOR, factorG } from "../../src/lib/capability/engine/trc1g/workspace/oversight-g";
import { collectionCountsG, heldArmSpecsG, measureWorkloadG, oracleOfG, remeasureG, singleArmSpecsG, tokensOfG, REPEAT_TAG_G } from "../../src/workbench/execution-g/executor-g";
import { G3_RHO, REMEASURE_BOUNDARY_REGRET_G, REMEASURE_SPIKE_FACTOR_G, remeasurePointsG, voiPointsG } from "../../src/lib/capability/engine/trc1g/workspace/learn-policy-g";
import { learnTauBaggedC } from "../../src/lib/capability/engine/trc1c/workspace/learn-policy-c";
import { runEnterpriseC, packetScheduleC } from "../../src/lib/capability/engine/trc1c/enterprise-c";
import { ENTERPRISE_JOURNALS_C } from "../../src/lib/capability/engine/trc1c/protocol-c";
import { runEnterpriseG } from "../../src/lib/capability/engine/trc1g/enterprise-g";
import { evaluateG, enterpriseUnseenG } from "../../src/lib/capability/engine/trc1g/workspace/gates-g";
import { DISTINCTIONS_G, ENTERPRISE_UNSEEN_JOURNALS_G, EXPECTED_PASS_G, NEW_GATES_G, SHORTFALL_ROWS_G, TAKEN_NUMBERS_G_CHECK, TDD_SEED_BASE_G, THRESHOLDS_G, VERDICT_RULE_G, REPLICATION_RULE_G, suiteG } from "../../src/lib/capability/engine/trc1g/protocol-g";
import { preregistrationCoreG, sealedFilesG } from "../../src/lib/capability/engine/trc1g/prereg-g";

const root = join(import.meta.dirname, "..", "..");
let failed = 0, passed = 0;
function check(name: string, ok: boolean, detail = "") { if (ok) { passed += 1; console.log(`PASS ${name}`); } else { failed += 1; console.log(`FAIL ${name}${detail ? ` :: ${detail.slice(0, 400)}` : ""}`); } }
const tmp = mkdtempSync(join(tmpdir(), "acvr2g-tdd-"));
const envB = { machineSha256: "m", backend: "B", cpus: 4, cpusAllowedList: "0-3" } as EnvTRC1;
const S = TDD_SEED_BASE_G;
const model: CostModelACVR2 = { leafComputeNs: 2000, tetComputeNs: 2600, admitNs: 120, foldNs: 300, reconstructNsPerToken: 4, persistNsPerRecord: 400 };
const read = (rel: string) => readFileSync(join(root, rel), "utf8");
const json = (rel: string) => JSON.parse(read(rel));

// ---- G1: memoized residual close ----
{
  const gens = [{ family: "subst" as const, L: 5, k: 6 }, { family: "iid" as const, L: 5, k: 9 }, { family: "mutsubst" as const, L: 5, k: 7, mu: 0.02 }, { family: "periodic" as const, L: 5, k: 10, period: 37 }, { family: "markov" as const, L: 5, k: 8, stay: 0.88 }];
  let same = true, fewer = true, used = 0, total = 0;
  const bad: string[] = [];
  gens.forEach((g, gi) => {
    const tokens = generateTokensTRC1({ ...g, seed: S + gi, ruleSeed: S + 10 + gi });
    for (let d = 0; d <= g.L; d += 1) {
      const ctx = (p: string) => ({ store: new StoreB(envB).view(), env: envB, rng: prngTRC1(S + 100 + d), journalPath: join(tmp, `${p}-${gi}-${d}.jsonl`), label: `${p}-${gi}-${d}`, policyId: "tdd", frozen: model, refined: model });
      const b = runACVR2B(tokens, { kind: "fixed", depth: d }, ctx("b"));
      const gg = runACVR2G(tokens, { kind: "fixed", depth: d }, ctx("g"));
      total += 1;
      if (gg.ledger.valueSha256 !== b.ledger.valueSha256 || matHashTRC1(gg.value) !== matHashTRC1(b.value)) { same = false; bad.push(`${g.family}@${d}`); }
      const rc = gg.ledger.residualClose;
      if (rc) { used += 1; if (rc.products > rc.flatProducts || rc.unique > rc.cells || rc.m !== 4 * rc.cells) fewer = false; }
    }
  });
  check("G1: the same value (hash) as #114's engine on every family and every fixed depth", same, bad.join(", "));
  check("G1: memoized close used where the residual is a multiple of 4 (>= 4), never more products than the left fold", fewer && used > 0 && G1_MIN_RESIDUAL === 4, `${used}/${total}`);
  const src = read("src/lib/capability/engine/trc1g/engine-g.ts");
  check("G1: no family name or stream label in the engine (applies to all families alike; the contract-check label is #114's)", !/subst|iid|periodic|markov|family(?!: "contract-check")/.test(src.replace(/\/\*\*[\s\S]*?\*\//g, "").replace(/\/\/.*$/gm, "")));
  check("G1: the predicted fold counts G1's products (closeN) and the ledger records residualClose", /foldNs \* closeN/.test(src) && /residualClose/.test(src));
}

// ---- execution plane ----
{
  const spec: WorkloadSpecTRC1 = { id: "tdd-g", stream: "tdd", position: 0, unseen: false, gen: { family: "subst", L: 5, k: 6, seed: S + 20, ruleSeed: S + 21 } } as WorkloadSpecTRC1;
  const w = tokensOfG(spec);
  const o = oracleOfG(w);
  const base = () => ({ store: new StoreB(envB), env: envB, verifySeed: S + 3, scratch: join(tmp, "gs.jsonl"), label: "g", policyId: "learning", frozen: model });
  check("execution: #117's measurement (E1 + D1, repeat merge) is re-exported unchanged", measureWorkloadG === measureWorkloadE && typeof collectE === "function" && REPEAT_TAG_G === "#2");
  const specs = singleArmSpecsG(w, ["A", "B", "E@0", "E@2", "E@5"], null, null, base());
  const before = collectionCountsG().minor;
  const m = measureWorkloadG(spec, o, specs, S + 4, 1, "tdd");
  check("execution: single specs, one record per arm, all correct, collection before each run, sweep arms on the G engine", m.runs.length === 5 && m.runs.every((r) => r.correct) && collectionCountsG().minor - before === 5 && m.runs.filter((r) => r.arm.startsWith("E@")).every((r) => "residualClose" in r.ledger));
  const held = heldArmSpecsG(w, ["A", "E@1", "E@3"], null, null, base());
  const mh = measureWorkloadG(spec, o, held, S + 7, 1, "tdd-held");
  check("execution: held-out reference sweeps measured twice (E@d#2), merged with the lower price kept", held.length === 5 && mh.runs.length === 3 && mh.runs.filter((r) => r.arm.startsWith("E@")).every((r) => "sweepRepeat" in r && r.priced === Math.min(...(r as { sweepRepeat: { pricedRuns: number[] } }).sweepRepeat.pricedRuns)));
  const r = remeasureG(spec, o, w, m.runs, new Map([["E@2", "boundary" as const]]), base(), S + 5, 1, "tdd-re");
  const re = r.runs.find((x) => x.arm === "E@2")!;
  check("re-measurement: lower price and both timings kept, correct only if both runs are; others untouched", re.remeasure !== undefined && re.priced === Math.min(...re.remeasure.pricedRuns) && r.second.length === 1 && r.runs.filter((x) => x.arm !== "E@2").every((x) => m.runs.some((y) => y === x)));
  check("re-measurement: nothing selected -> no second measurement", remeasureG(spec, o, w, m.runs, new Map(), base(), S + 6, 1, "tdd").second.length === 0);
}

// ---- G3: value of information ----
{
  check("G3: F2's candidate rule unchanged (1.5, 0.05); rho 0.80", REMEASURE_SPIKE_FACTOR_G === 1.5 && REMEASURE_BOUNDARY_REGRET_G === 0.05 && G3_RHO === 0.8);
  const replay = (dir: string) => {
    const p1 = json(`fixtures/capability/${dir}/p1.json`);
    const seed = json(`fixtures/capability/${dir}/prereg.json`).suite.baggingSeed as number;
    type R = { workload: string; arm: string; priced: number; remeasure?: { pricedRuns: number[] }; sweepRepeat?: { pricedRuns: number[] } };
    const first = (r: R) => (r.remeasure ? r.remeasure.pricedRuns[0]! : r.sweepRepeat ? r.sweepRepeat.pricedRuns[0]! : r.priced);
    const sweeps = (p1.keyPasses as { workload: string; ratios: number[]; induced: number[] }[]).map((k) => ({ id: k.workload, L: Number(/-L(\d+)/.exec(k.workload)![1]), ratios: k.ratios, measured: Object.fromEntries(k.induced.map((d) => [d, first((p1.runs as R[]).find((r) => r.workload === k.workload && r.arm === `E@${d}`)!)])) }));
    const sel = learnTauBaggedC(sweeps, TAU_GRID_TRC1, seed);
    const cand = remeasurePointsG(sweeps, sel.meanRegret, TAU_GRID_TRC1);
    const v = voiPointsG(sweeps, cand, TAU_GRID_TRC1, seed, sel.tau);
    return { candidates: v.tests.length, kept: v.tests.filter((t) => t.changes).length };
  };
  const a = replay("trc1-acvr2e"), b = replay("trc1-acvr2f");
  check("G3: on #117's recorded P1 data 3 of 18 candidates could change tau; on #118's 0 of 11", a.candidates === 18 && a.kept === 3 && b.candidates === 11 && b.kept === 0, JSON.stringify({ a, b }));
  const learn = read("src/lib/capability/engine/trc1g/workspace/learn-policy-g.ts");
  check("G3: every first measurement, every re-measurement and the flip tests' selection time are CREATE items", /\(first measurement\)/.test(learn) && /G3 value-of-information re-measurement: /.test(learn) && /G3 value-of-information flip tests/.test(learn));
}

// ---- G4: confidence-gated refinement ----
{
  check("G4: threshold 0.05; small corrections keep frozen exactly, larger ones are E3's own factor", G4_MIN_ABS_LOG_FACTOR === 0.05 && acceptedFactorG(1.03).factor === 1 && !acceptedFactorG(1.03).accepted && acceptedFactorG(1.06).factor === 1.06 && acceptedFactorG(0.9).factor === 0.9 && OversightG === OversightE && factorG === factorE);
  const hist = [0.2, 0.25, 0.18, 0.22, 0.3].map((x, i) => ({ workload: `w${i}`, L: 6, logRatio: x }));
  const o = new OversightRefineControlG(undefined as never, undefined as never);
  o.history = [...hist];
  const m = o.refinedForWorkload(model, 6);
  const raw = factorE(hist, 6);
  check("G4: the refined model scales the frozen model by E3's factor when accepted; frozen object unchanged", Math.abs(m.foldNs / model.foldNs - raw) < 1e-12 && model.foldNs === 300 && o.lastAccepted);
  o.history = [{ workload: "x", L: 6, logRatio: 0.01 }];
  const m2 = o.refinedForWorkload(model, 6);
  check("G4: an uncertain (small) correction keeps the frozen prediction", m2.foldNs === model.foldNs && !o.lastAccepted);
}

// ---- G2: enterprise ----
{
  const js = ENTERPRISE_JOURNALS_C.smoke;
  const texts = new Map<string, string>(js.map((j) => [j.id, read(j.path)]));
  const totals = js.map((j) => ({ id: j.id, total: texts.get(j.id)!.split("\n").filter(Boolean).length }));
  const packets = packetScheduleC(totals, S + 30, 3, 2);
  const before = collectionCountsG().minor;
  const g = runEnterpriseG(texts, packets, S + 30, 1);
  const c = runEnterpriseC(texts, packets, S + 30, 1);
  check("G2: outputs, arm order and reuse identical to #115's runner; one collection before every enterprise arm", g.runs.length === c.runs.length && g.runs.every((r, i) => r.output === c.runs[i]!.output && r.arm === c.runs[i]!.arm && r.order === c.runs[i]!.order && r.reusedBatches === c.runs[i]!.reusedBatches) && collectionCountsG().minor - before === g.runs.length);
  check("EW4: four previously unseen journals (#115-#118), 12 packets each = 48", ENTERPRISE_UNSEEN_JOURNALS_G.run.length === 4 && THRESHOLDS_G.enterpriseUnseenN === 48 && THRESHOLDS_G.enterpriseUnseenPacketsPerJournal === 12 && ENTERPRISE_UNSEEN_JOURNALS_G.run.every((j) => /trc1-acvr2[c-f]\/unit-journal-final/.test(j.path)));
}

// ---- evaluator ----
{
  const r = json("fixtures/capability/trc1-acvr2f/result.json");
  const p1 = json("fixtures/capability/trc1-acvr2f/p1.json");
  const seed = json("fixtures/capability/trc1-acvr2f/prereg.json").suite.bootstrapSeed;
  const x = { pe: r.pe, pe3: r.pe3, pe4: null, sealedHash: r.preregistrationHash, sealCommitEpochMs: Number(r.evaluation.sealCheck.sealCommitEpochMs) };
  const e = evaluateG(p1, r.p2a, r.p2b, r.p4, r.p5, r.p6, r.p3, seed, x);
  const rec = r.evaluation.gates as Record<string, string>;
  check("carried A1-A10, N1-N2, NC1-NC5, EW1-EW3 on #118's recorded phases equal #118's recorded gates", Object.keys(rec).length === 20 && Object.keys(rec).every((g) => (e.gates as Record<string, string>)[g] === rec[g]) && e.verdict === r.evaluation.verdict);
  check("replication and DP1 / EP1 / EP2 on #118's recorded phases equal #118's recorded values", JSON.stringify(e.replicationGates) === JSON.stringify(r.evaluation.replicationGates) && JSON.stringify(e.extraGatesE) === JSON.stringify(r.evaluation.extraGatesE));
  check("closure table: 17 rows; rows 1-13 equal #118's; rows 14 (A4), 15 (A5), 16 (NC2), 17 (EW2) NOT CLOSED on #118's data", e.closure.length === 17 && JSON.stringify(e.closure.slice(0, 13).map((c) => c.status)) === JSON.stringify(r.evaluation.closure.map((c: { status: string }) => c.status)) && e.closure.slice(13).every((c) => c.status === "NOT CLOSED"));
  check("EW4: INSUFFICIENT_EVIDENCE without PE4; never in the carried gates or the verdict", e.ew4 === "INSUFFICIENT_EVIDENCE" && !("EW4" in e.gates));
  const u = enterpriseUnseenG(r.pe, seed + 11, 24);
  check("EW4 mechanics: EW2's formula + identical outputs + tamper (on #118's PE as a stand-in: NOT MET, as #118's EW2)", u.gate === "NOT MET" && u.perJournal.length === 2 && u.summary !== null && u.summary.gates.EW2 === rec.EW2);
}

// ---- protocol, seeds, pinned, wording, launcher ----
{
  let ok = true; try { TAKEN_NUMBERS_G_CHECK(); } catch (err) { ok = false; console.log(err); }
  check("seeds: no declared run seed is taken, all inside 3290-3297, none repeated", ok);
  const s = suiteG("run");
  check("carried N = 88 (S1 44, S2 44, 42 unseen), S3 = 88, R1-R3 = 264, pooled 440, 6 development", s.s1.length === 44 && s.s2.length === 44 && [...s.s1, ...s.s2].filter((w) => w.unseen).length === 42 && s.s3.length === 88 && s.r.length === 264 && s.s1.length + s.s2.length + s.s3.length + s.r.length === THRESHOLDS_G.replicationN && s.dev.length === 6);
  const fam = (ws: readonly WorkloadSpecTRC1[]) => JSON.stringify(Object.entries(ws.reduce((a: Record<string, number>, w) => ({ ...a, [w.gen.family]: (a[w.gen.family] ?? 0) + 1 }), {})).sort());
  check("families at their declared weights (identical mix to #118 in every sequence; none dropped or reweighted)", fam([...s.s1, ...s.s2]) === JSON.stringify([["iid", 17], ["markov", 19], ["mutsubst", 17], ["periodic", 23], ["subst", 12]]) && fam(s.s3) === fam([...s.s1, ...s.s2]), fam([...s.s1, ...s.s2]));
  check("protocol: EW4 and replication reported, never in the verdict; four new closure rows; five distinctions; 7th attempt stated", NEW_GATES_G.length === 2 && /REPORTED/.test(NEW_GATES_G[1]) && /never replaced by the replication verdict/.test(REPLICATION_RULE_G) && /do not enter the verdict/.test(VERDICT_RULE_G) && SHORTFALL_ROWS_G.length === 4 && DISTINCTIONS_G.length === 5 && /7th sealed attempt/.test(EXPECTED_PASS_G.attempt));
  const core = preregistrationCoreG(root) as { importedReadOnly: Record<string, { identicalToBase: boolean }> };
  const changed = Object.entries(core.importedReadOnly).filter(([, v]) => !v.identicalToBase).map(([k]) => k);
  check("pinned: every imported TRC-1 / #113-#118 file and fixture is byte-identical to #118's merge commit", changed.length === 0 && Object.keys(core.importedReadOnly).length > 90, changed.join(", "));
  const wordRe = new RegExp(["\\ban" + "y\\b", "\\bLay" + "er\\b", "diag" + "nos"].join("|"), "i");
  const hits = sealedFilesG(root).filter((f) => wordRe.test(read(f)));
  check("wording: no forbidden word in Amendment G's sealed files", hits.length === 0, hits.join(", "));
  const launcher = read("scripts/trc1g/trc1-acvr2g.ts");
  const msgs = [...launcher.matchAll(/git\("commit", "-q", "-m", (["`])([\s\S]*?)\1\)/g)].map((m) => m[2]!);
  check("launcher strings: both commit messages name Amendment G, none names an earlier amendment or seed block, the P1 message names 3290", msgs.length === 2 && msgs.every((m) => /^TRC-1 \+ ACVR-2 Amendment G: /.test(m) && !/Amendment [A-F]\b|E″f|E″e|32[0-8]\dxxxx|328\d/.test(m)) && /3290xxxx from 32900101/.test(msgs[0]!), JSON.stringify(msgs));
  check("launcher: runACVR2G only (no #114 engine call), PE4 after PE3, G4 acceptance recorded, E3 history carried across restarts", !/runACVR2B/.test(launcher) && /"pe3", "pe4"\] as const/.test(launcher) && /ov\.noteAcceptance\(s\.id\)/.test(launcher) && /ov\.history = /.test(launcher) && /phase === "p6" \? suite\.r/.test(launcher));
}

rmSync(tmp, { recursive: true, force: true });
console.log(`\ncheck:trc1-acvr2g-tdd ${passed} passed, ${failed} failed`);
process.exit(failed ? 1 : 0);
