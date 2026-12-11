/**
 * check:trc1-acvr2d-tdd — Amendment D guarantees, written before the implementation was run on a held-out workload:
 * D1 (an untimed minor collection before every arm, every arm still correct and timed once); D3 (k = 1 for a new
 * structure class, k = exp(S / (n + 4)) from earlier workloads only, refined prediction = k x frozen, decisions keep the
 * frozen order); the evaluator (every carried gate on #115's recorded phases equals #115's recorded gate; DP1 is A4's
 * identical computation on the merged 176-workload sequence and P5's restart loads land on P5's first workload);
 * D3 replayed on #113's, #114's and #115's recorded predictions; protocol, seeds, pinned files and sealed-file wording.
 * Deterministic. Run: npm run check:trc1-acvr2d-tdd
 */
import { mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { prngTRC1, generateTokensTRC1, runCellsTRC1, type EnvTRC1, type WorkloadSpecTRC1 } from "../../src/engine/trc1";
import type { CostModelACVR2 } from "../../src/engine/memory/policy-memory";
import { StoreB } from "../../src/lib/capability/engine/trc1b/store-b";
import { runACVR2B } from "../../src/lib/capability/engine/trc1b/engine-b";
import type { PhaseRawB } from "../../src/lib/capability/engine/trc1b/workspace/gates-b";
import { refinementAccuracyC } from "../../src/lib/capability/engine/trc1c/workspace/gates-c";
import { armSpecsD, measureWorkloadD, minorCollectionCountD, oracleOfD, tokensOfD } from "../../src/workbench/execution-d/executor-d";
import { OversightD, factorD, REFINE_SHRINKAGE_D } from "../../src/lib/capability/engine/trc1d/workspace/oversight-d";
import { evaluateD, mergedP4P5D, powerExtensionD } from "../../src/lib/capability/engine/trc1d/workspace/gates-d";
import { suiteD, structureClassD, TAKEN_NUMBERS_D_CHECK, TDD_SEED_BASE_D, NEW_GATES_D, SHORTFALL_TABLE_D, DISTINCTIONS_D, VERDICT_RULE_D } from "../../src/lib/capability/engine/trc1d/protocol-d";
import { preregistrationCoreD, sealedFilesD } from "../../src/lib/capability/engine/trc1d/prereg-d";
import { PolicyMemoryACVR2 } from "../../src/engine/memory/policy-memory";
import { AuditTrailACVR2 } from "../../src/workspace/audit/audit-trail";

const root = join(import.meta.dirname, "..", "..");
let failed = 0, passed = 0;
function check(name: string, ok: boolean, detail = "") { if (ok) { passed += 1; console.log(`PASS ${name}`); } else { failed += 1; console.log(`FAIL ${name}${detail ? ` :: ${detail.slice(0, 400)}` : ""}`); } }
const tmp = mkdtempSync(join(tmpdir(), "acvr2d-tdd-"));
const envB = { machineSha256: "m", backend: "B", cpus: 4, cpusAllowedList: "0-3" } as EnvTRC1;
const S = TDD_SEED_BASE_D;
const model: CostModelACVR2 = { leafComputeNs: 2000, tetComputeNs: 2600, admitNs: 120, foldNs: 300, reconstructNsPerToken: 4, persistNsPerRecord: 400 };
const read = (rel: string) => readFileSync(join(root, rel), "utf8");
const json = (rel: string) => JSON.parse(read(rel));

// ---- D1 ----
{
  const spec: WorkloadSpecTRC1 = { id: "tdd-d1", stream: "tdd", position: 0, unseen: false, gen: { family: "subst", L: 5, k: 6, seed: S, ruleSeed: S + 1 } } as WorkloadSpecTRC1;
  const w = tokensOfD(spec);
  const o = oracleOfD(w);
  const store = new StoreB(envB);
  const primary = () => runACVR2B(w.tokens, 0.5, { store, env: envB, rng: prngTRC1(S + 2), journalPath: join(tmp, "d1.jsonl"), label: "d1", policyId: "p", frozen: model, refined: model });
  const before = minorCollectionCountD();
  const m = measureWorkloadD(spec, o, armSpecsD(w, ["A", "B", "C", "D", "E", "E@1"], 0.5, primary, { store: new StoreB(envB), env: envB, verifySeed: S + 3, scratch: join(tmp, "d1s.jsonl"), label: "d1", policyId: "p", frozen: model }), S + 4, 1, "tdd");
  check("D1: one minor collection before each of the 6 arms", minorCollectionCountD() - before === 6, `${minorCollectionCountD() - before}`);
  check("D1: every arm correct, every arm timed once, seeded order", m.runs.length === 6 && m.runs.every((r) => r.correct && r.priced > 0) && new Set(m.runs.map((r) => r.order)).size === 6);
  check("D1: B's arm is TRC-1's cell arm", m.runs.find((r) => r.arm === "B")!.ledger.valueSha256 === runCellsTRC1(w.tokens).ledger.valueSha256);
  const src = read("src/workbench/execution-d/executor-d.ts").replace(/\/\*[\s\S]*?\*\//g, "");
  check("D1: the collection is minor (never a full collection) and runs before the arm's own timed exec", /gcFn\(\{ type: "minor" \}\)/.test(src) && !/gcFn\(\)/.test(src) && /minorCollectD\(\); minorCollections \+= 1;\s*const r = a\.exec\(\);/.test(src));
}

// ---- D3 ----
{
  check("D3: structure class strips the instance and sequence suffixes", structureClassD("held-d-iid-k7-L8-s3b-w2") === "held-d-iid-k7-L8" && structureClassD("held-d-iid-k7-L8-s2-w1") === "held-d-iid-k7-L8" && structureClassD("unseen-d-periodic-p61-k13-L7-w4") === "unseen-d-periodic-p61-k13-L7");
  check("D3: k = 1 for a class with no earlier workload", factorD([], "x") === 1 && factorD([{ cls: "y", logRatio: 1 }], "x") === 1);
  check("D3: k = exp(S / (n + 4))", Math.abs(factorD([{ cls: "x", logRatio: 0.4 }, { cls: "x", logRatio: 0.2 }, { cls: "y", logRatio: 9 }], "x") - Math.exp(0.6 / 6)) < 1e-15 && REFINE_SHRINKAGE_D === 4);
  const ov = new OversightD(new PolicyMemoryACVR2(), new AuditTrailACVR2());
  const tokens = generateTokensTRC1({ family: "subst", L: 5, k: 6, seed: S + 20, ruleSeed: S + 21 });
  const store = new StoreB(envB);
  const logs: number[] = [];
  let usedOnlyEarlier = true;
  for (let i = 0; i < 8; i += 1) {
    const id = `held-d-subst-k6-L5-w${i + 1}`;
    const refined = ov.refinedForWorkload(model, id);
    const k = ov.lastFactor;
    if (Math.abs(k - Math.exp(logs.reduce((s, x) => s + x, 0) / (logs.length + 4))) > 1e-12) usedOnlyEarlier = false;
    const r = runACVR2B(tokens, 0.5, { store, env: envB, rng: prngTRC1(S + 30 + i), journalPath: join(tmp, "d3.jsonl"), label: `d3-${i}`, policyId: "p", frozen: model, refined });
    if (i === 3) check("D3: refined prediction = k x frozen prediction (prediction only)", Math.abs(r.ledger.prediction.refinedNs / r.ledger.prediction.frozenNs - k) < 1e-9 * k);
    ov.observe(id, model, r.ledger.prediction);
    logs.push(Math.log(r.ledger.prediction.actualNs / r.ledger.prediction.frozenNs));
  }
  check("D3: each workload's k uses only earlier workloads of its class", usedOnlyEarlier);
  check("D3: history carries class and log ratio for every workload; decisions keep the frozen order", ov.history.length === 8 && ov.history.every((h) => h.cls === "held-d-subst-k6-L5") && ov.decisionOrderFlips === 0 && ov.predictions.length === 8);
  for (const [tag, rel] of [["#113", "trc1-acvr2"], ["#114", "trc1-acvr2b"], ["#115", "trc1-acvr2c"]] as const) {
    const r = json(`fixtures/capability/${rel}/result.json`);
    const preds = ["p2a", "p2b", "p4"].flatMap((p) => r[p].predictions as { workload: string; frozenNs: number; actualNs: number }[]);
    const hist: { cls: string; logRatio: number }[] = [];
    const replay = preds.map((p) => { const k = factorD(hist, structureClassD(p.workload)); hist.push({ cls: structureClassD(p.workload), logRatio: Math.log(p.actualNs / p.frozenNs) }); return { frozenNs: p.frozenNs, refinedNs: k * p.frozenNs, actualNs: p.actualNs }; });
    const acc = refinementAccuracyC(replay, S + 60);
    console.log(`  D3 replay on ${tag}'s recorded predictions: median |log err| refined ${acc.medianAbsLogErrorRefined.toFixed(3)} vs frozen ${acc.medianAbsLogErrorFrozen.toFixed(3)}; mean difference ${acc.meanDifference.toFixed(4)}; CI [${acc.ci.map((x) => x.toFixed(4)).join(", ")}]`);
    check(`D3 replay on ${tag}: mean |log err| difference above zero (the recorded-data basis of the choice, disclosed)`, acc.n === 88 && acc.meanDifference > 0);
  }
}

// ---- evaluator ----
{
  const r115 = json("fixtures/capability/trc1-acvr2c/result.json");
  const p115 = json("fixtures/capability/trc1-acvr2c/p1.json");
  const seed115 = json("fixtures/capability/trc1-acvr2c/prereg.json").suite.bootstrapSeed;
  const sealMs = Number(r115.evaluation.sealCheck.sealCommitEpochMs);
  const e = evaluateD(p115, r115.p2a, r115.p2b, r115.p4, null, r115.p3, seed115, { pe: r115.pe, pe3: r115.pe3, sealedHash: r115.preregistrationHash, sealCommitEpochMs: sealMs });
  const rec = r115.evaluation.gates as Record<string, string>;
  check("carried A1-A10, N1-N2, NC1-NC5, EW1-EW3 on #115's recorded phases equal #115's recorded gates", Object.keys(rec).length === 20 && Object.keys(rec).every((g) => (e.gates as Record<string, string>)[g] === rec[g]), JSON.stringify(Object.keys(rec).filter((g) => (e.gates as Record<string, string>)[g] !== rec[g])));
  check("A4 on #115: both CIs reproduced exactly (dev-selected lower bound below zero, strongest above)", e.comparisons.vsDev.ci.lo === r115.evaluation.comparisons.vsDev.ci.lo && e.comparisons.vsStrongest.ci.lo === r115.evaluation.comparisons.vsStrongest.ci.lo && e.comparisons.vsDev.ci.lo < 0);
  check("closure table: seven rows; rows 6 (A4) and 7 (NC2) NOT CLOSED on #115's data; rows 2, 3, 5 CLOSED", e.closure.length === 7 && e.closure[5]!.status === "NOT CLOSED" && e.closure[6]!.status === "NOT CLOSED" && [1, 2, 4].every((i) => e.closure[i]!.status === "CLOSED"), JSON.stringify(e.closure.map((c) => c.status)));
  check("DP1 absent without P5 is INSUFFICIENT_EVIDENCE and the verdict is the carried verdict", e.extraGatesD.DP1 === "INSUFFICIENT_EVIDENCE" && e.verdict === r115.evaluation.verdict);
  // a stand-in P5: #115's P4 with renamed workloads (mechanics only; never evidence)
  const ren = (w: string) => `${w}-x`;
  const p4 = r115.p4 as PhaseRawB;
  const p5 = { ...p4, preregistrationHash: "h", runs: p4.runs.map((r) => ({ ...r, workload: ren(r.workload) })), rounds: p4.rounds.map((r) => ({ ...r, workload: ren(r.workload), group: r.group.replace(/^s2/, "s3") })), predictions: p4.predictions.map((p) => ({ ...p, workload: ren(p.workload) })), ledger: p4.ledger.map((l) => ({ ...l, workload: l.workload ? ren(l.workload) : null })) } as PhaseRawB;
  const merged = mergedP4P5D(p4, p5);
  const firstP5 = p5.runs.find((r) => r.arm === "E")!.workload;
  check("DP1 merge: runs and predictions concatenated; P5's unattributed loads attributed to P5's first primary workload", merged.runs.length === 2 * p4.runs.length && merged.predictions.length === 2 * p4.predictions.length && merged.ledger.slice(p4.ledger.length).every((l) => l.workload !== null) && merged.ledger.slice(p4.ledger.length).filter((l, i) => p5.ledger[i]!.workload === null).every((l) => l.workload === firstP5));
  const dp = powerExtensionD(p115, r115.p2a, r115.p2b, p4, p5, r115.p3, seed115);
  check("DP1: A4's identical computation over the merged sequence (n = 132 with the stand-in), the gate value from #113's evaluator", dp.n.sequence === 132 && ["MET", "NOT MET", "INSUFFICIENT_EVIDENCE"].includes(dp.gate) && dp.vsDev.ci.lo !== e.comparisons.vsDev.ci.lo, `${JSON.stringify(dp.n)} ${dp.gate}`);
  const e2 = evaluateD(p115, r115.p2a, r115.p2b, r115.p4, p5, r115.p3, seed115, { pe: r115.pe, pe3: r115.pe3, sealedHash: "h", sealCommitEpochMs: sealMs });
  check("DP1 never enters the verdict or the carried gates", JSON.stringify(e2.gates) === JSON.stringify(evaluateD(p115, r115.p2a, r115.p2b, r115.p4, null, r115.p3, seed115, { pe: r115.pe, pe3: r115.pe3, sealedHash: "h", sealCommitEpochMs: sealMs }).gates) && !("DP1" in e2.gates));
}

// ---- protocol, seeds, pinned, wording ----
{
  let ok = true; try { TAKEN_NUMBERS_D_CHECK(); } catch (err) { ok = false; console.log(err); }
  check("seeds: no declared run seed is taken, all inside 3267-3272, none repeated", ok);
  const s = suiteD("run");
  check("carried N = 88 (S1 44, S2 44, 42 unseen), POWER S3 = 88 (42 unseen), 6 development", s.s1.length === 44 && s.s2.length === 44 && [...s.s1, ...s.s2].filter((w) => w.unseen).length === 42 && s.s3.length === 88 && s.s3.filter((w) => w.unseen).length === 42 && s.dev.length === 6);
  check("S3 streams are new (no stream id shared with S1 / S2)", !s.s3.some((w) => [...s.s1, ...s.s2].some((v) => v.stream === w.stream)));
  check("protocol: DP1 declared as reported, five distinctions, seven closure rows, DP1 outside the verdict", NEW_GATES_D.length === 2 && /REPORTED/.test(NEW_GATES_D[1]) && DISTINCTIONS_D.length === 5 && SHORTFALL_TABLE_D.length === 7 && /DP1 is reported and does not enter the verdict/.test(VERDICT_RULE_D));
  const core = preregistrationCoreD(root) as { importedReadOnly: Record<string, { identicalToBase: boolean }> };
  const changed = Object.entries(core.importedReadOnly).filter(([, v]) => !v.identicalToBase).map(([k]) => k);
  check("pinned: every imported TRC-1 / #113 / #114 / #115 file and fixture is byte-identical to #115's merge commit", changed.length === 0 && Object.keys(core.importedReadOnly).length > 60, changed.join(", "));
  const wordRe = new RegExp(["\\ban" + "y\\b", "\\bLay" + "er\\b", "diag" + "nos"].join("|"), "i");
  const hits = sealedFilesD(root).filter((f) => wordRe.test(read(f)));
  check("wording: no forbidden word in Amendment D's sealed files", hits.length === 0, hits.join(", "));
  const launcher = read("scripts/trc1d/trc1-acvr2d.ts");
  check("launcher: the refined model is per workload (D3), P5 runs S3 after P4, history carried across restarts", /refinedForWorkload\(pol\.body\.costModel, s\.id\)/.test(launcher) && /"p4", "p5", "pe"/.test(launcher) && /ov\.history = /.test(launcher));
}

rmSync(tmp, { recursive: true, force: true });
console.log(`\ncheck:trc1-acvr2d-tdd ${passed} passed, ${failed} failed`);
process.exit(failed ? 1 : 0);
