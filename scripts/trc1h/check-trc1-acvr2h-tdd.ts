/**
 * check:trc1-acvr2h-tdd — Amendment H guarantees, written before the implementation was run on a held-out workload:
 * H1 (refined = frozen x exp(g + p + b): g shrunk by n / (n + 64), the same-process deviation p shrunk by m / (m + 16),
 * b = #117's length slope unchanged; only earlier workloads; p = 0 in a fresh process; the history and its processes
 * carried across restarts; the frozen model never changed); the exact offline replay of H1 on #119's recorded phases
 * (only the prediction changes, so every other carried gate is unchanged and NC2 is recomputed by the carried code);
 * the evaluator (the entire carried verdict on #119's recorded phases equals #119's recorded values; closure rows
 * 1-17 equal #119's and row 18 is added); protocol, seeds, pinned files, the carried preregistration core, launcher
 * strings and sealed-file wording. Deterministic. Run: npm run check:trc1-acvr2h-tdd
 */
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { stableJson } from "../../src/lib/capability/engine/hash";
import type { WorkloadSpecTRC1 } from "../../src/engine/trc1";
import type { CostModelACVR2, PolicyMemoryACVR2 } from "../../src/engine/memory/policy-memory";
import type { AuditTrailACVR2 } from "../../src/workspace/audit/audit-trail";
import type { PredictionACVR2 } from "../../src/engine/acvr2/engine-acvr2";
import { logFactorE } from "../../src/lib/capability/engine/trc1e/workspace/oversight-e";
import { OversightProcessH, H1_GLOBAL_SHRINKAGE, H1_PROCESS_SHRINKAGE, factorH, logFactorH, type RefineEntryH } from "../../src/lib/capability/engine/trc1h/workspace/oversight-h";
import { evaluateH } from "../../src/lib/capability/engine/trc1h/workspace/gates-h";
import { ASSESSMENT_T158U, BASE_COMMIT_H, EXPECTED_PASS_H, PRIOR_RESULTS_H, SHORTFALL_ROWS_H, TAKEN_NUMBERS_H_CHECK, THRESHOLDS_H, suiteH } from "../../src/lib/capability/engine/trc1h/protocol-h";
import { NOT_CARRIED_KEYS, preregistrationCoreH, sealedFilesH } from "../../src/lib/capability/engine/trc1h/prereg-h";

const root = join(import.meta.dirname, "..", "..");
let failed = 0, passed = 0;
function check(name: string, ok: boolean, detail = "") { if (ok) { passed += 1; console.log(`PASS ${name}`); } else { failed += 1; console.log(`FAIL ${name}${detail ? ` :: ${detail.slice(0, 400)}` : ""}`); } }
const read = (rel: string) => readFileSync(join(root, rel), "utf8");
const json = (rel: string) => JSON.parse(read(rel));
const model: CostModelACVR2 = { leafComputeNs: 2000, tetComputeNs: 2600, admitNs: 120, foldNs: 300, reconstructNsPerToken: 4, persistNsPerRecord: 400 };
const median = (x: readonly number[]) => { const s = [...x].sort((a, b) => a - b); const n = s.length; return n % 2 ? s[(n - 1) / 2]! : (s[n / 2 - 1]! + s[n / 2]!) / 2; };
const near = (a: number, b: number, tol = 1e-12) => Math.abs(a - b) <= tol * Math.max(1, Math.abs(b));

// ---- H1: the factor ----
{
  check("H1: shrinkages 64 and 16 (declared in the thresholds)", H1_GLOBAL_SHRINKAGE === 64 && H1_PROCESS_SHRINKAGE === 16 && THRESHOLDS_H.h1GlobalShrinkage === 64 && THRESHOLDS_H.h1ProcessShrinkage === 16);
  check("H1: no history -> factor exactly 1 (the frozen prediction)", factorH([], 8, "p2a") === 1);
  const hist: RefineEntryH[] = [
    { workload: "a", L: 6, logRatio: 0.10, process: "p2a" }, { workload: "b", L: 8, logRatio: -0.05, process: "p2a" }, { workload: "c", L: 10, logRatio: 0.30, process: "p2b" },
    { workload: "d", L: 7, logRatio: 0.25, process: "p2b" }, { workload: "e", L: 9, logRatio: 0.20, process: "p2b" },
  ];
  const f = logFactorH(hist, 9, "p2b");
  const all = median(hist.map((h) => h.logRatio)), same = median([0.30, 0.25, 0.20]);
  check("H1: g = median x n / (n + 64); p = (same-process median - median) x m / (m + 16); b = #117's slope, unchanged", near(f.g, (all * 5) / 69) && near(f.p, ((same - all) * 3) / 19) && f.m === 3 && near(f.b, logFactorE(hist, 9).b) && near(factorH(hist, 9, "p2b"), Math.exp(f.g + f.p + f.b)));
  const fresh = logFactorH(hist, 9, "p4");
  check("H1: a fresh process has no same-process history, so p = 0 (global and length terms only)", fresh.p === 0 && fresh.m === 0 && near(fresh.g, f.g) && near(fresh.b, f.b));
  const noProc = logFactorH(hist.map(({ workload, L, logRatio }) => ({ workload, L, logRatio })), 9, "p2b");
  check("H1: entries without a process never enter p", noProc.p === 0 && noProc.m === 0);
}

// ---- H1: the oversight (causal, carried across restarts, frozen unchanged) ----
{
  const memory = { servable: () => null } as unknown as PolicyMemoryACVR2;
  const audit = { record: () => undefined, entries: [] } as unknown as AuditTrailACVR2;
  const ov = new OversightProcessH(memory, audit);
  ov.process = "p2a";
  const frozenCopy = JSON.stringify(model);
  const pred = (frozenNs: number, actualNs: number): PredictionACVR2 => ({ frozenNs, refinedNs: frozenNs, actualNs, phases: { compose: actualNs / 4, fold: actualNs / 4, reconstruct: actualNs / 4, memory: actualNs / 4 }, predictedPhases: { compose: frozenNs / 4, fold: frozenNs / 4, reconstruct: frozenNs / 4, memory: frozenNs / 4 } });
  const r0 = ov.refinedForWorkload(model, 8); ov.noteRefinement("w0");
  check("oversight: the first workload is predicted with the frozen model exactly", JSON.stringify(r0) === frozenCopy && ov.lastFactor === 1);
  ov.observeE("w0", 8, model, pred(1000, 1200));
  ov.refinedForWorkload(model, 8); ov.noteRefinement("w1");
  const expect1 = factorH([{ workload: "w0", L: 8, logRatio: Math.log(1.2), process: "p2a" }], 8, "p2a");
  check("oversight: history entries carry their process; the next factor uses only earlier workloads", ov.history.length === 1 && ov.history[0]!.process === "p2a" && near(ov.lastFactor, expect1) && ov.records.length === 2 && ov.records[1]!.m === 1);
  ov.observeE("w1", 8, model, pred(1000, 1300));
  const next = new OversightProcessH(memory, audit);
  next.process = "p2b"; next.history = [...ov.history];
  next.refinedForWorkload(model, 8); next.noteRefinement("w2");
  check("oversight: after a restart the history is carried and the new process starts with p = 0", next.records[0]!.m === 0 && next.records[0]!.p === 0 && next.history.length === 2);
  check("oversight: the frozen model object is never changed", JSON.stringify(model) === frozenCopy);
}

// ---- exact replay of H1 on #119's recorded phases, and the evaluator ----
{
  const r = json("fixtures/capability/trc1-acvr2g/result.json");
  const p1 = json("fixtures/capability/trc1-acvr2g/p1.json");
  const seed = json("fixtures/capability/trc1-acvr2g/prereg.json").suite.bootstrapSeed;
  const x = { pe: r.pe, pe3: r.pe3, pe4: r.pe4, sealedHash: r.preregistrationHash, sealCommitEpochMs: Number(r.evaluation.sealCheck.sealCommitEpochMs), pooledN: 440, unseenPackets: 48 };
  const e = evaluateH(p1, r.p2a, r.p2b, r.p4, r.p5, r.p6, r.p3, seed, x);
  const rec = r.evaluation.gates as Record<string, string>;
  check("evaluator: the entire carried verdict on #119's recorded phases equals #119's (20 gates, NOT MET on NC2 only)", Object.keys(rec).length === 20 && Object.keys(rec).every((g) => (e.gates as Record<string, string>)[g] === rec[g]) && e.verdict === r.evaluation.verdict && e.gates.NC2 === "NOT MET");
  check("evaluator: replication, EW4 and DP1 / EP1 / EP2 equal #119's recorded values", JSON.stringify(e.replicationGates) === JSON.stringify(r.evaluation.replicationGates) && e.ew4 === r.evaluation.ew4 && JSON.stringify(e.extraGatesE) === JSON.stringify(r.evaluation.extraGatesE));
  check("evaluator: 18 closure rows; rows 1-17 equal #119's; row 18 (NC2) NOT CLOSED on #119's data", e.closure.length === 18 && JSON.stringify(e.closure.slice(0, 17).map((c) => c.status)) === JSON.stringify(r.evaluation.closure.map((c: { status: string }) => c.status)) && e.closure[17]!.row === 18 && e.closure[17]!.status === "NOT CLOSED");
  // Replay: decisions and costs use only the frozen model, so log(actual / frozen) is independent of the refinement rule.
  type Pred = { workload: string; frozenNs: number; refinedNs: number; actualNs: number; ratioRefined: number; ratioFrozen: number };
  let hist: RefineEntryH[] = [];
  const replayed: Record<string, unknown> = {};
  for (const ph of ["p2a", "p2b", "p4", "p5", "p6"]) {
    const raw = r[ph];
    const Ls = new Map<string, number>((raw.runs as { workload: string; arm: string; L: number }[]).filter((u) => u.arm === "E").map((u) => [u.workload, u.L]));
    const preds = (raw.predictions as Pred[]).map((p) => {
      const L = Ls.get(p.workload)!;
      const k = factorH(hist, L, ph);
      hist = [...hist, { workload: p.workload, L, logRatio: Math.log(p.actualNs / p.frozenNs), process: ph }];
      const refinedNs = p.frozenNs * k;
      return { ...p, refinedNs, ratioRefined: p.actualNs / refinedNs };
    });
    replayed[ph] = { ...raw, predictions: preds };
  }
  const er = evaluateH(p1, replayed.p2a as typeof r.p2a, replayed.p2b as typeof r.p2b, replayed.p4 as typeof r.p4, replayed.p5 as typeof r.p5, replayed.p6 as typeof r.p6, r.p3, seed, x);
  const a = er.accuracyC as { n: number; medianAbsLogErrorFrozen: number; medianAbsLogErrorRefined: number; ci: [number, number] };
  console.log(`  replay #119: frozen ${a.medianAbsLogErrorFrozen.toFixed(4)} refined ${a.medianAbsLogErrorRefined.toFixed(4)} CI [${a.ci[0].toFixed(4)}, ${a.ci[1].toFixed(4)}] NC2 ${er.gates.NC2} RNC2 ${er.replicationGates.RNC2}`);
  check("replay: H1 on #119's recorded S1 + S2 reproduces FINDINGS (frozen 0.1310, refined 0.1206, NC2 MET — in sample, not evidence)", a.n === 88 && Math.abs(a.medianAbsLogErrorFrozen - 0.1310) < 5e-5 && Math.abs(a.medianAbsLogErrorRefined - 0.1206) < 5e-5 && er.gates.NC2 === "MET" && er.replicationGates.RNC2 === "MET");
  const others = Object.keys(rec).filter((g) => g !== "NC2");
  check("replay: only the prediction changes — every other carried gate keeps #119's value", others.every((g) => (er.gates as Record<string, string>)[g] === rec[g]), others.filter((g) => (er.gates as Record<string, string>)[g] !== rec[g]).join(","));
}

// ---- protocol, seeds, pinned, carried preregistration core, wording, launcher ----
{
  let ok = true; try { TAKEN_NUMBERS_H_CHECK(); } catch (err) { ok = false; console.log(err); }
  check("seeds: no declared run seed is taken, all inside 3299-3306, none repeated", ok);
  const s = suiteH("run");
  check("carried N = 88 (S1 44, S2 44, 42 unseen), S3 = 88, R1-R3 = 264, pooled 440, 6 development", s.s1.length === 44 && s.s2.length === 44 && [...s.s1, ...s.s2].filter((w) => w.unseen).length === 42 && s.s3.length === 88 && s.r.length === 264 && s.s1.length + s.s2.length + s.s3.length + s.r.length === THRESHOLDS_H.replicationN && s.dev.length === 6);
  const fam = (ws: readonly WorkloadSpecTRC1[]) => JSON.stringify(Object.entries(ws.reduce((acc: Record<string, number>, w) => ({ ...acc, [w.gen.family]: (acc[w.gen.family] ?? 0) + 1 }), {})).sort());
  check("families at their declared weights (identical mix to #119 in every sequence)", fam([...s.s1, ...s.s2]) === JSON.stringify([["iid", 17], ["markov", 19], ["mutsubst", 17], ["periodic", 23], ["subst", 12]]) && fam(s.s3) === fam([...s.s1, ...s.s2]));
  const g = suiteH("smoke");
  check("smoke seeds inside block 3307 only", [...g.dev, ...g.s1, ...g.s2, ...g.s3, ...g.r].every((w) => /^3307/.test(String(w.gen.seed))) && /^3307/.test(String(g.bootstrapSeed)));
  check("protocol: one new closure row (18, NC2); 8th attempt stated; t158u assessment verbatim; #119's NC2 in the prior results", SHORTFALL_ROWS_H.length === 1 && SHORTFALL_ROWS_H[0].row === 18 && /8th sealed attempt/.test(EXPECTED_PASS_H.attempt) && ASSESSMENT_T158U === "Close to a complete acceptance result, but 20/21 is not 21/21. Amendment H is an NC2 closure effort, not another broad expansion; the objective is to get the overall MET legitimately and reproducibly." && /Amendment G \(#119[\s\S]*NC2/.test(PRIOR_RESULTS_H));
  check("thresholds: every #119 threshold unchanged (the 5% margin, regret bound and resamples included)", Object.entries(json("fixtures/capability/trc1-acvr2g/prereg.json").thresholds as Record<string, unknown>).every(([k, v]) => stableJson((THRESHOLDS_H as Record<string, unknown>)[k]) === stableJson(v)));
  const core = preregistrationCoreH(root) as { importedReadOnly: Record<string, { identicalToBase: boolean }>; carriedFromG: Record<string, unknown>; baseCommit: string };
  const changed = Object.entries(core.importedReadOnly).filter(([, v]) => !v.identicalToBase).map(([k]) => k);
  check("pinned: every imported TRC-1 / #113-#119 file and fixture is byte-identical to #119's head commit", changed.length === 0 && Object.keys(core.importedReadOnly).length > 100 && core.baseCommit === BASE_COMMIT_H, changed.join(", "));
  const g119 = json("fixtures/capability/trc1-acvr2g/prereg.json") as Record<string, unknown>;
  const differ = Object.entries(core.carriedFromG).filter(([k, v]) => stableJson(v) !== stableJson(g119[k])).map(([k]) => k);
  check("carried preregistration: every #119 rule text and parameter equals #119's sealed preregistration", differ.length === 0 && Object.keys(core.carriedFromG).length + NOT_CARRIED_KEYS.length + 3 === Object.keys(g119).length, differ.join(", "));
  const wordRe = new RegExp(["\\ban" + "y\\b", "\\bLay" + "er\\b", "diag" + "nos"].join("|"), "i");
  const hits = sealedFilesH(root).filter((f) => wordRe.test(read(f)));
  check("wording: no forbidden word in Amendment H's sealed files", hits.length === 0, hits.join(", "));
  const famRe = /\b(subst|mutsubst|iid|periodic|markov)\b/;
  check("H1 uses no family name or workload class", !famRe.test(read("src/lib/capability/engine/trc1h/workspace/oversight-h.ts")));
  const launcher = read("scripts/trc1h/trc1-acvr2h.ts");
  const msgs = [...launcher.matchAll(/git\("commit", "-q", "-m", (["`])([\s\S]*?)\1\)/g)].map((m) => m[2]!);
  check("launcher strings: both commit messages name Amendment H, none names an earlier amendment or seed block, the P1 message names 3299", msgs.length === 2 && msgs.every((m) => /^TRC-1 \+ ACVR-2 Amendment H: /.test(m) && !/Amendment [A-G]\b|E″f|E″e|32[0-8]\dxxxx|329[0-8]/.test(m)) && /3299xxxx from 32990101/.test(msgs[0]!), msgs.join(" || "));
  check("launcher: H1 oversight with the phase as process, refinement recorded, history carried, frozen model passed unchanged, H_PREREG_HASH, own run dir", /new OversightProcessH\(/.test(launcher) && !/OversightRefineControlG|noteAcceptance/.test(launcher) && /ov\.process = phase;/.test(launcher) && /ov\.noteRefinement\(s\.id\)/.test(launcher) && /ov\.history = /.test(launcher) && /frozen: pol\.body\.costModel, refined: ov\.refinedForWorkload\(pol\.body\.costModel, s\.gen\.L\)/.test(launcher) && /H_PREREG_HASH/.test(launcher) && !/G_PREREG_HASH|RUN_DIR_G|G_PATHS/.test(launcher) && /"scripts\/trc1h\/trc1-acvr2h\.ts"/.test(launcher));
  const head = read("scripts/trc1h/trc1-acvr2h.ts").split("\n").slice(0, 16).join("\n");
  check("launcher header names Amendment H and #119's launcher, no stale amendment copy", /Amendment H launcher \(#119's launcher scripts\/trc1g\/trc1-acvr2g\.ts/.test(head) && !/Amendment [A-F]\b|\(after Amendment H\)/.test(head));
}

console.log(`\ncheck:trc1-acvr2h-tdd ${passed} passed, ${failed} failed`);
process.exit(failed ? 1 : 0);
