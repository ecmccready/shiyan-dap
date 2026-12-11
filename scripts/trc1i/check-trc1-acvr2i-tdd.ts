/**
 * check:trc1-acvr2i-tdd — Amendment I guarantees, written before the implementation was run on a held-out workload:
 * I1 (two causal candidates, H1's g + p + b and the plain global g + b; a candidate is applied only when its recorded
 * prequential gain over the frozen prediction has t > 1 with at least 5 gains, otherwise the frozen prediction exactly;
 * only earlier workloads; the history and the gains carried across restarts; the frozen model never changed); the exact
 * offline replay of I1 on #120's and #119's recorded phases (only the prediction changes, so every other carried gate is
 * unchanged and NC2 / RNC2 are recomputed by the carried code; the replay matches FINDINGS.md); the evaluator (the
 * entire carried verdict on #120's recorded phases equals #120's recorded values; closure rows 1-18 equal #120's and
 * row 19 is added); protocol, seeds, pinned files, the carried preregistration core, launcher strings and sealed-file
 * wording. Deterministic. Run: npm run check:trc1-acvr2i-tdd
 */
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { stableJson } from "../../src/lib/capability/engine/hash";
import type { WorkloadSpecTRC1 } from "../../src/engine/trc1";
import type { CostModelACVR2, PolicyMemoryACVR2 } from "../../src/engine/memory/policy-memory";
import type { AuditTrailACVR2 } from "../../src/workspace/audit/audit-trail";
import type { PredictionACVR2 } from "../../src/engine/acvr2/engine-acvr2";
import { logFactorE } from "../../src/lib/capability/engine/trc1e/workspace/oversight-e";
import { logFactorH } from "../../src/lib/capability/engine/trc1h/workspace/oversight-h";
import { I1_GAIN_T, I1_GLOBAL_SHRINKAGE, I1_MIN_GAINS, OversightGatedI, candidatesI, decideI, tStatI, type RefineEntryI } from "../../src/lib/capability/engine/trc1i/workspace/oversight-i";
import { evaluateI } from "../../src/lib/capability/engine/trc1i/workspace/gates-i";
import { ASSESSMENT_T158U, ATTEMPT_I, BASE_COMMIT_I, EXPECTED_PASS_I, PRIOR_RESULTS_I, SHORTFALL_ROWS_I, TAKEN_NUMBERS_I_CHECK, THRESHOLDS_I, suiteI } from "../../src/lib/capability/engine/trc1i/protocol-i";
import { NOT_CARRIED_KEYS_I, preregistrationCoreI, sealedFilesI } from "../../src/lib/capability/engine/trc1i/prereg-i";

const root = join(import.meta.dirname, "..", "..");
let failed = 0, passed = 0;
function check(name: string, ok: boolean, detail = "") { if (ok) { passed += 1; console.log(`PASS ${name}`); } else { failed += 1; console.log(`FAIL ${name}${detail ? ` :: ${detail.slice(0, 400)}` : ""}`); } }
const read = (rel: string) => readFileSync(join(root, rel), "utf8");
const json = (rel: string) => JSON.parse(read(rel));
const model: CostModelACVR2 = { leafComputeNs: 2000, tetComputeNs: 2600, admitNs: 120, foldNs: 300, reconstructNsPerToken: 4, persistNsPerRecord: 400 };
const median = (x: readonly number[]) => { const s = [...x].sort((a, b) => a - b); const n = s.length; return n % 2 ? s[(n - 1) / 2]! : (s[n / 2 - 1]! + s[n / 2]!) / 2; };
const near = (a: number, b: number, tol = 1e-12) => Math.abs(a - b) <= tol * Math.max(1, Math.abs(b));

// ---- I1: the candidates and the gate ----
{
  check("I1: gate t > 1, at least 5 gains, global shrinkage 64 (declared in the thresholds)", I1_GAIN_T === 1 && I1_MIN_GAINS === 5 && I1_GLOBAL_SHRINKAGE === 64 && THRESHOLDS_I.i1GainT === 1 && THRESHOLDS_I.i1MinGains === 5 && THRESHOLDS_I.i1GlobalShrinkage === 64);
  check("I1: t-statistic of the mean (sample sd); 0 below 3 values or without spread", near(tStatI([1, 2, 3]), 2 / Math.sqrt(1 / 3)) && tStatI([1, 2]) === 0 && tStatI([0.5, 0.5, 0.5]) === 0);
  const d0 = decideI([], 8, "p2a");
  check("I1: no history -> no candidate, the frozen prediction exactly", d0.chosen === null && d0.c === 0);
  const hist: RefineEntryI[] = [
    { workload: "a", L: 6, logRatio: 0.10, process: "p2a", gainH: 0, gainG: 0 }, { workload: "b", L: 8, logRatio: -0.05, process: "p2a", gainH: 0.01, gainG: 0.02 }, { workload: "c", L: 10, logRatio: 0.30, process: "p2b", gainH: 0.03, gainG: 0.01 },
    { workload: "d", L: 7, logRatio: 0.25, process: "p2b", gainH: 0.02, gainG: 0.01 }, { workload: "e", L: 9, logRatio: 0.20, process: "p2b", gainH: 0.04, gainG: -0.01 },
  ];
  const c = candidatesI(hist, 9, "p2b"), h = logFactorH(hist, 9, "p2b");
  check("I1: c_H = H1's g + p + b (#120's logFactorH, unchanged); c_G = median x n / (n + 64) + #117's length slope", near(c.H, h.g + h.p + h.b) && near(c.G, (median(hist.map((x) => x.logRatio)) * 5) / 69 + logFactorE(hist, 9).b));
  const d1 = decideI(hist.slice(0, 4), 9, "p2b");
  check("I1: fewer than 5 recorded gains -> the frozen prediction exactly", d1.chosen === null && d1.c === 0);
  const d2 = decideI(hist, 9, "p2b");
  check("I1: with 5 gains the candidate with the largest t above 1 is applied (here H: t_H > t_G > 1)", d2.chosen === "H" && near(d2.c, c.H) && d2.tH > d2.tG && d2.tG > 1 && near(d2.tH, tStatI(hist.map((x) => x.gainH!))));
  const neg = hist.map((x) => ({ ...x, gainH: -(x.gainH ?? 0) - 0.01, gainG: -(x.gainG ?? 0) - 0.01 }));
  check("I1: when no candidate's measured gain exceeds its standard error, the frozen prediction is kept exactly", decideI(neg, 9, "p2b").chosen === null);
  const tie = hist.map((x) => ({ ...x, gainG: x.gainH }));
  check("I1: a tie goes to c_H", decideI(tie, 9, "p2b").chosen === "H");
  const gWins = hist.map((x) => ({ ...x, gainG: (x.gainH ?? 0) * 2 + 0.01 }));
  check("I1: c_G is applied when its t is larger", decideI(gWins, 9, "p2b").chosen === "G");
}

// ---- I1: the oversight (causal, carried across restarts, frozen unchanged) ----
{
  const memory = { servable: () => null } as unknown as PolicyMemoryACVR2;
  const audit = { record: () => undefined, entries: [] } as unknown as AuditTrailACVR2;
  const ov = new OversightGatedI(memory, audit);
  ov.process = "p2a";
  const frozenCopy = JSON.stringify(model);
  const pred = (frozenNs: number, actualNs: number): PredictionACVR2 => ({ frozenNs, refinedNs: frozenNs, actualNs, phases: { compose: actualNs / 4, fold: actualNs / 4, reconstruct: actualNs / 4, memory: actualNs / 4 }, predictedPhases: { compose: frozenNs / 4, fold: frozenNs / 4, reconstruct: frozenNs / 4, memory: frozenNs / 4 } });
  const r0 = ov.refinedForWorkload(model, 8); ov.noteRefinement("w0");
  check("oversight: the first workload is predicted with the frozen model exactly", JSON.stringify(r0) === frozenCopy && ov.lastFactor === 1 && ov.records[0]!.chosen === null);
  ov.observeE("w0", 8, model, pred(1000, 1200));
  check("oversight: the first entry records zero gains (both candidates were 0) and its process", ov.history.length === 1 && ov.history[0]!.process === "p2a" && ov.history[0]!.gainH === 0 && ov.history[0]!.gainG === 0);
  const lfs = [0.25, 0.18, 0.22, 0.3, 0.2, 0.26, 0.21];
  for (let i = 0; i < lfs.length; i += 1) {
    const r = ov.refinedForWorkload(model, 8); ov.noteRefinement(`w${i + 1}`);
    const rec = ov.records[ov.records.length - 1]!;
    if (rec.chosen === null && JSON.stringify(r) !== frozenCopy) check("oversight: not chosen -> frozen exactly", false);
    ov.observeE(`w${i + 1}`, 8, model, pred(1000, 1000 * Math.exp(lfs[i]!)));
    const e = ov.history[ov.history.length - 1]!;
    if (!near(e.gainH!, Math.abs(e.logRatio) - Math.abs(e.logRatio - rec.cH)) || !near(e.gainG!, Math.abs(e.logRatio) - Math.abs(e.logRatio - rec.cG))) check("oversight: gains are |lf| - |lf - c| with the c used before the workload", false);
  }
  const fired = ov.records.filter((r) => r.chosen !== null);
  check("oversight: on a biased sequence I1 fires (after 5 gains) and the factor is exp(c) of the chosen candidate", fired.length > 0 && ov.records.slice(0, 5).every((r) => r.chosen === null) && fired.every((r) => near(r.factor, Math.exp(r.c))), JSON.stringify(ov.records.map((r) => [r.chosen, r.tH.toFixed(2), r.tG.toFixed(2)])));
  const next = new OversightGatedI(memory, audit);
  next.process = "p2b"; next.history = [...ov.history];
  next.refinedForWorkload(model, 8); next.noteRefinement("w9");
  check("oversight: after a restart the history and the gains are carried (the gate keeps its evidence)", next.history.length === ov.history.length && next.records[0]!.n === ov.history.length && near(next.records[0]!.tH, tStatI(ov.history.map((x) => x.gainH!))));
  check("oversight: the frozen model object is never changed", JSON.stringify(model) === frozenCopy);
  const ex = new OversightGatedI(memory, audit);
  ex.process = "p2a";
  ex.refinedForWorkload(model, 8); ex.noteRefinement("x0");
  ex.observeE("x0", 8, model, { ...pred(1000, 1100), refinedNs: 1000 * (1 + 2.2e-16) });
  check("oversight: when I1 keeps the frozen prediction, the recorded refined prediction equals frozen exactly (no summation-order noise)", ex.predictions[0]!.refinedNs === ex.predictions[0]!.frozenNs && ex.records[0]!.chosen === null);
}

// ---- exact replay of I1 on #120's and #119's recorded phases, and the evaluator ----
type Pred = { workload: string; frozenNs: number; refinedNs: number; actualNs: number; ratioRefined: number; ratioFrozen: number };
function replay(fx: string) {
  const r = json(`fixtures/capability/${fx}/result.json`);
  let hist: RefineEntryI[] = [];
  const replayed: Record<string, unknown> = {};
  let fired = 0, total = 0;
  for (const ph of ["p2a", "p2b", "p4", "p5", "p6"]) {
    const raw = r[ph];
    const Ls = new Map<string, number>((raw.runs as { workload: string; arm: string; L: number }[]).filter((u) => u.arm === "E").map((u) => [u.workload, u.L]));
    const preds = (raw.predictions as Pred[]).map((p) => {
      const L = Ls.get(p.workload)!;
      const d = decideI(hist, L, ph);
      const lf = Math.log(p.actualNs / p.frozenNs);
      hist = [...hist, { workload: p.workload, L, logRatio: lf, process: ph, gainH: Math.abs(lf) - Math.abs(lf - d.cH), gainG: Math.abs(lf) - Math.abs(lf - d.cG) }];
      total += 1; if (d.chosen !== null) fired += 1;
      const refinedNs = d.chosen === null ? p.frozenNs : p.frozenNs * Math.exp(d.c);
      return { ...p, refinedNs, ratioRefined: p.actualNs / refinedNs };
    });
    replayed[ph] = { ...raw, predictions: preds };
  }
  return { r, replayed, fired, total };
}
for (const [fx, pr, expF, expR, expNC2, expF440, expR440, expFired] of [["trc1-acvr2h", "#120", 0.1353, 0.1434, "NOT MET", 0.1476, 0.1451, 334], ["trc1-acvr2g", "#119", 0.1310, 0.1219, "NOT MET", 0.1585, 0.1520, 410]] as const) {
  const { r, replayed, fired, total } = replay(fx);
  const p1 = json(`fixtures/capability/${fx}/p1.json`);
  const seed = json(`fixtures/capability/${fx}/prereg.json`).suite.bootstrapSeed;
  const x = { pe: r.pe, pe3: r.pe3, pe4: r.pe4, sealedHash: r.preregistrationHash, sealCommitEpochMs: Number(r.evaluation.sealCheck.sealCommitEpochMs), pooledN: 440, unseenPackets: 48 };
  const rec = r.evaluation.gates as Record<string, string>;
  if (pr === "#120") {
    const e = evaluateI(p1, r.p2a, r.p2b, r.p4, r.p5, r.p6, r.p3, seed, x);
    check("evaluator: the entire carried verdict on #120's recorded phases equals #120's (20 gates, NOT MET on NC2 only)", Object.keys(rec).length === 20 && Object.keys(rec).every((g) => (e.gates as Record<string, string>)[g] === rec[g]) && e.verdict === r.evaluation.verdict && e.gates.NC2 === "NOT MET");
    check("evaluator: replication, EW4 and DP1 / EP1 / EP2 equal #120's recorded values", JSON.stringify(e.replicationGates) === JSON.stringify(r.evaluation.replicationGates) && e.ew4 === r.evaluation.ew4 && JSON.stringify(e.extraGatesE) === JSON.stringify(r.evaluation.extraGatesE));
    check("evaluator: 19 closure rows; rows 1-18 equal #120's; row 19 (NC2) NOT CLOSED on #120's data", e.closure.length === 19 && JSON.stringify(e.closure.slice(0, 18).map((c) => c.status)) === JSON.stringify(r.evaluation.closure.map((c: { status: string }) => c.status)) && e.closure[18]!.row === 19 && e.closure[18]!.status === "NOT CLOSED");
  }
  const er = evaluateI(p1, replayed.p2a as typeof r.p2a, replayed.p2b as typeof r.p2b, replayed.p4 as typeof r.p4, replayed.p5 as typeof r.p5, replayed.p6 as typeof r.p6, r.p3, seed, x);
  const a = er.accuracyC as { n: number; medianAbsLogErrorFrozen: number; medianAbsLogErrorRefined: number; ci: [number, number] };
  console.log(`  replay ${pr}: frozen ${a.medianAbsLogErrorFrozen.toFixed(4)} refined ${a.medianAbsLogErrorRefined.toFixed(4)} CI [${a.ci[0].toFixed(4)}, ${a.ci[1].toFixed(4)}] NC2 ${er.gates.NC2} RNC2 ${er.replicationGates.RNC2} fired ${fired}/${total}`);
  check(`replay: I1 on ${pr}'s recorded phases reproduces FINDINGS (N = 88 frozen ${expF}, refined ${expR}, NC2 ${expNC2}; RNC2 MET; fired ${expFired} of 440 — in sample, not evidence)`, a.n === 88 && Math.abs(a.medianAbsLogErrorFrozen - expF) < 5e-5 && Math.abs(a.medianAbsLogErrorRefined - expR) < 5e-5 && er.gates.NC2 === expNC2 && er.replicationGates.RNC2 === "MET" && fired === expFired && total === 440 && expF440 > expR440);
  const others = Object.keys(rec).filter((g) => g !== "NC2");
  check(`replay: only the prediction changes — every other carried gate keeps ${pr}'s value`, others.every((g) => (er.gates as Record<string, string>)[g] === rec[g]), others.filter((g) => (er.gates as Record<string, string>)[g] !== rec[g]).join(","));
}

// ---- protocol, seeds, pinned, carried preregistration core, wording, launcher ----
{
  let ok = true; try { TAKEN_NUMBERS_I_CHECK(); } catch (err) { ok = false; console.log(err); }
  check("seeds: no declared run seed is taken, all inside 3310-3317, none repeated", ok);
  const s = suiteI("run");
  check("carried N = 88 (S1 44, S2 44, 42 unseen), S3 = 88, R1-R3 = 264, pooled 440, 6 development", s.s1.length === 44 && s.s2.length === 44 && [...s.s1, ...s.s2].filter((w) => w.unseen).length === 42 && s.s3.length === 88 && s.r.length === 264 && s.s1.length + s.s2.length + s.s3.length + s.r.length === THRESHOLDS_I.replicationN && s.dev.length === 6);
  const fam = (ws: readonly WorkloadSpecTRC1[]) => JSON.stringify(Object.entries(ws.reduce((acc: Record<string, number>, w) => ({ ...acc, [w.gen.family]: (acc[w.gen.family] ?? 0) + 1 }), {})).sort());
  check("families at their declared weights (identical mix to #119 / #120 in every sequence)", fam([...s.s1, ...s.s2]) === JSON.stringify([["iid", 17], ["markov", 19], ["mutsubst", 17], ["periodic", 23], ["subst", 12]]) && fam(s.s3) === fam([...s.s1, ...s.s2]));
  check("stream ids renamed to Amendment I (i-) and seeds fresh (none at or below block 3309)", [...s.dev, ...s.s1, ...s.s2, ...s.s3, ...s.r].every((w) => /(^|-)i-/.test(w.stream) && w.gen.seed >= 33100000 && w.gen.ruleSeed! >= 33100000));
  const g = suiteI("smoke");
  check("smoke seeds inside block 3318 only", [...g.dev, ...g.s1, ...g.s2, ...g.s3, ...g.r].every((w) => /^3318/.test(String(w.gen.seed))) && /^3318/.test(String(g.bootstrapSeed)));
  check("protocol: one new closure row (19, NC2); 9th attempt stated; t158u assessment verbatim; #120's NC2 and the NC2 history in the prior results", SHORTFALL_ROWS_I.length === 1 && SHORTFALL_ROWS_I[0].row === 19 && /9th sealed attempt/.test(ATTEMPT_I) && EXPECTED_PASS_I.attempt === ATTEMPT_I && ASSESSMENT_T158U === "Close to a complete acceptance result, but 20/21 is not 21/21. Amendment H is an NC2 closure effort, not another broad expansion; the objective is to get the overall MET legitimately and reproducibly." && /Amendment H \(#120[\s\S]*NC2/.test(PRIOR_RESULTS_I) && /#115, #116, #118, #119 and #120/.test(PRIOR_RESULTS_I));
  check("thresholds: every #120 threshold unchanged (the 5% margin, regret bound and resamples included)", Object.entries(json("fixtures/capability/trc1-acvr2h/prereg.json").thresholds as Record<string, unknown>).every(([k, v]) => stableJson((THRESHOLDS_I as Record<string, unknown>)[k]) === stableJson(v)));
  const core = preregistrationCoreI(root) as { importedReadOnly: Record<string, { identicalToBase: boolean }>; carriedFromH: Record<string, unknown>; baseCommit: string };
  const changed = Object.entries(core.importedReadOnly).filter(([, v]) => !v.identicalToBase).map(([k]) => k);
  check("pinned: every imported TRC-1 / #113-#120 file and fixture is byte-identical to #120's head commit", changed.length === 0 && Object.keys(core.importedReadOnly).length > 100 && core.baseCommit === BASE_COMMIT_I, changed.join(", "));
  const h120 = json("fixtures/capability/trc1-acvr2h/prereg.json") as Record<string, unknown>;
  const differ = Object.entries(core.carriedFromH).filter(([k, v]) => stableJson(v) !== stableJson(h120[k])).map(([k]) => k);
  check("carried preregistration: every #120 rule text and parameter (with #119's carriedFromG) equals #120's sealed preregistration", differ.length === 0 && Object.keys(core.carriedFromH).length + NOT_CARRIED_KEYS_I.length + 3 === Object.keys(h120).length, `${differ.join(", ")} | ${Object.keys(core.carriedFromH).length} ${Object.keys(h120).length}`);
  const wordRe = new RegExp(["\\ban" + "y\\b", "\\bLay" + "er\\b", "diag" + "nos"].join("|"), "i");
  const hits = sealedFilesI(root).filter((f) => wordRe.test(read(f)));
  check("wording: no forbidden word in Amendment I's sealed files", hits.length === 0, hits.join(", "));
  const famRe = /\b(subst|mutsubst|iid|periodic|markov)\b/;
  check("I1 uses no family name or workload class", !famRe.test(read("src/lib/capability/engine/trc1i/workspace/oversight-i.ts")));
  const launcher = read("scripts/trc1i/trc1-acvr2i.ts");
  const msgs = [...launcher.matchAll(/git\("commit", "-q", "-m", (["`])([\s\S]*?)\1\)/g)].map((m) => m[2]!);
  check("launcher strings: both commit messages name Amendment I, none names another amendment as its own or an earlier seed block, the P1 message names 3310", msgs.length === 2 && msgs.every((m) => /^TRC-1 \+ ACVR-2 Amendment I: /.test(m) && !/Amendment [A-H]\b|E″f|E″e|32\d\dxxxx|3[23]0\dxxxx|329\d/.test(m)) && /3310xxxx from 33100101/.test(msgs[0]!), msgs.join(" || "));
  check("launcher: I1 oversight with the phase as process, refinement recorded, history carried, frozen model passed unchanged, I_PREREG_HASH, own run dir", /new OversightGatedI\(/.test(launcher) && !/OversightProcessH|OversightRefineControlG|noteAcceptance/.test(launcher) && /ov\.process = phase;/.test(launcher) && /ov\.noteRefinement\(s\.id\)/.test(launcher) && /ov\.history = /.test(launcher) && /frozen: pol\.body\.costModel, refined: ov\.refinedForWorkload\(pol\.body\.costModel, s\.gen\.L\)/.test(launcher) && /I_PREREG_HASH/.test(launcher) && !/H_PREREG_HASH|RUN_DIR_H|H_PATHS|G_PREREG_HASH/.test(launcher) && /"scripts\/trc1i\/trc1-acvr2i\.ts"/.test(launcher) && /evaluateI\(/.test(launcher));
  const head = launcher.split("\n").slice(0, 16).join("\n");
  check("launcher header names Amendment I and #120's launcher, no stale amendment copy", /Amendment I launcher \(#120's launcher scripts\/trc1h\/trc1-acvr2h\.ts/.test(head) && !/Amendment [A-F]\b|\(after Amendment I\)/.test(head));
}

console.log(`\ncheck:trc1-acvr2i-tdd ${passed} passed, ${failed} failed`);
process.exit(failed ? 1 : 0);
