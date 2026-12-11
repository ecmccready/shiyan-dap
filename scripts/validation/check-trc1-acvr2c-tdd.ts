/**
 * check:trc1-acvr2c-tdd — Amendment C guarantees: C1 measurement path forces no collection and stays correct; C2
 * bootstrap-averaged selection (deterministic, never reads an unmeasured point, ties to the larger tau); C3 refinement
 * (k = 1 before the first workload, median of the last 16 actual / frozen ratios, refined prediction = k x frozen);
 * the enterprise track (resumable verifier equals verifyJournalTRC1A on every committed input journal and on every
 * resumed prefix, tamper probes refused by both arms, packet schedule); the evaluator (carried gates on #114's recorded
 * phases equal #114's recorded gates; refined vs frozen accuracy on #114's recorded predictions); protocol, seeds,
 * pinned files and sealed-file wording. Deterministic.
 * Run: npm run check:trc1-acvr2c-tdd
 */
import { mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { prngTRC1, generateTokensTRC1, runCellsTRC1, type EnvTRC1, type WorkloadSpecTRC1 } from "../../src/engine/trc1";
import { verifyJournalTRC1A } from "../../src/lib/capability/engine/trc1a/self-trc1a";
import type { CostModelACVR2 } from "../../src/engine/memory/policy-memory";
import { StoreB } from "../../src/lib/capability/engine/trc1b/store-b";
import { runACVR2B } from "../../src/lib/capability/engine/trc1b/engine-b";
import { armSpecsC, measureWorkloadC, oracleOfC, tokensOfC } from "../../src/workbench/execution-c/executor-c";
import { learnTauBaggedC } from "../../src/lib/capability/engine/trc1c/workspace/learn-policy-c";
import { OversightC, scaledModelC, medianC, REFINE_WINDOW_C } from "../../src/lib/capability/engine/trc1c/workspace/oversight-c";
import { verifyJournalFromC, plainC, outputOfC, tamperProbesC, packetScheduleC, prefixTextC, runEnterpriseC, VerifiedPrefixStoreC } from "../../src/lib/capability/engine/trc1c/enterprise-c";
import { evaluateC, refinementAccuracyC, enterpriseSummaryC, pairedCIC, type EnterpriseRawC } from "../../src/lib/capability/engine/trc1c/workspace/gates-c";
import { suiteC, TAKEN_NUMBERS_C_CHECK, TDD_SEED_BASE_C, ENTERPRISE_JOURNALS_C, NEW_GATES_C, SHORTFALL_TABLE_C, DISTINCTIONS_C, VERDICT_RULE_C, CREATE_114 } from "../../src/lib/capability/engine/trc1c/protocol-c";
import { preregistrationCoreC, sealedFilesC } from "../../src/lib/capability/engine/trc1c/prereg-c";
import { PolicyMemoryACVR2 } from "../../src/engine/memory/policy-memory";
import { AuditTrailACVR2 } from "../../src/workspace/audit/audit-trail";
import { TAU_GRID_TRC1 } from "../../src/engine/trc1";

const root = join(import.meta.dirname, "..", "..");
let failed = 0, passed = 0;
function check(name: string, ok: boolean, detail = "") { if (ok) { passed += 1; console.log(`PASS ${name}`); } else { failed += 1; console.log(`FAIL ${name}${detail ? ` :: ${detail.slice(0, 400)}` : ""}`); } }
const tmp = mkdtempSync(join(tmpdir(), "acvr2c-tdd-"));
const envB = { machineSha256: "m", backend: "B", cpus: 4, cpusAllowedList: "0-3" } as EnvTRC1;
const S = TDD_SEED_BASE_C;
const model: CostModelACVR2 = { leafComputeNs: 2000, tetComputeNs: 2600, admitNs: 120, foldNs: 300, reconstructNsPerToken: 4, persistNsPerRecord: 400 };
const read = (rel: string) => readFileSync(join(root, rel), "utf8");

// ---- C1 ----
{
  const src = read("src/workbench/execution-c/executor-c.ts");
  check("C1: the measurement path forces no collection", !/fullGc\(|\bgc\(\)|expose-gc/.test(src.replace(/\/\*[\s\S]*?\*\//g, "")));
  const spec: WorkloadSpecTRC1 = { id: "tdd-c1", stream: "tdd", position: 0, unseen: false, gen: { family: "subst", L: 5, k: 6, seed: S, ruleSeed: S + 1 } } as WorkloadSpecTRC1;
  const w = tokensOfC(spec);
  const o = oracleOfC(w);
  const store = new StoreB(envB);
  const primary = () => runACVR2B(w.tokens, 0.5, { store, env: envB, rng: prngTRC1(S + 2), journalPath: join(tmp, "c1.jsonl"), label: "c1", policyId: "p", frozen: model, refined: model });
  const m = measureWorkloadC(spec, o, armSpecsC(w, ["A", "B", "C", "D", "E", "E@1"], 0.5, primary, { store: new StoreB(envB), env: envB, verifySeed: S + 3, scratch: join(tmp, "c1s.jsonl"), label: "c1", policyId: "p", frozen: model }), S + 4, 1, "tdd");
  check("C1: every arm correct, every arm timed once, seeded order", m.runs.length === 6 && m.runs.every((r) => r.correct && r.priced > 0) && new Set(m.runs.map((r) => r.order)).size === 6);
  check("C1: B's arm is TRC-1's cell arm", m.runs.find((r) => r.arm === "B")!.ledger.valueSha256 === runCellsTRC1(w.tokens).ledger.valueSha256);
}

// ---- C2 ----
{
  const mk = (id: string, ratios: number[], costs: number[]) => ({ id, L: costs.length - 1, ratios, measured: Object.fromEntries(costs.map((c, d) => [d, c])) });
  const sweeps = [mk("a", [0.9, 0.6, 0.3, 0.1], [10, 6, 5, 7, 9]), mk("b", [0.8, 0.5, 0.2, 0.05], [12, 7, 6, 8, 11]), mk("c", [0.95, 0.7, 0.4, 0.2], [9, 5, 4, 6, 8])];
  const r1 = learnTauBaggedC(sweeps, TAU_GRID_TRC1, S + 10, 300), r2 = learnTauBaggedC(sweeps, TAU_GRID_TRC1, S + 10, 300);
  check("C2: deterministic for a seed", r1.tau === r2.tau && r1.meanRegret.every((x, i) => x === r2.meanRegret[i]));
  check("C2: picks a depth-2 tau where depth 2 is cheapest everywhere", r1.depths.every((d) => d === 2), JSON.stringify(r1.depths));
  check("C2: mean regret of the choice is the minimum and zero when one tau is best in every resample", Math.min(...r1.meanRegret) === r1.meanRegret[TAU_GRID_TRC1.indexOf(r1.tau)] && r1.meanRegret[TAU_GRID_TRC1.indexOf(r1.tau)]! < 1e-12);
  const tieIdx = TAU_GRID_TRC1.map((t, i) => [t, i] as const).filter(([, i]) => r1.meanRegret[i]! === r1.meanRegret[TAU_GRID_TRC1.indexOf(r1.tau)]).map(([t]) => t);
  check("C2: exact ties go to the larger tau", r1.tau === Math.max(...tieIdx));
  let threw = false; try { learnTauBaggedC([{ id: "x", L: 3, ratios: [0.9, 0.6, 0.3], measured: { 0: 1 } }], TAU_GRID_TRC1, S, 10); } catch { threw = true; }
  check("C2: never reads an unmeasured sweep point", threw);
  check("C2: TRC-1's argmin is recorded alongside", typeof r1.argminTau === "number" && r1.argminDepths.length === 3);
}

// ---- C3 ----
{
  const ov = new OversightC(new PolicyMemoryACVR2(), new AuditTrailACVR2());
  check("C3: k = 1 before the first workload", ov.factor() === 1 && JSON.stringify(ov.refinedFor(model)) === JSON.stringify(model));
  const tokens = generateTokensTRC1({ family: "subst", L: 5, k: 6, seed: S + 20, ruleSeed: S + 21 });
  const store = new StoreB(envB);
  const ratios: number[] = [];
  for (let i = 0; i < 20; i += 1) {
    const refined = ov.refined ?? model;
    const r = runACVR2B(tokens, 0.5, { store, env: envB, rng: prngTRC1(S + 30 + i), journalPath: join(tmp, "c3.jsonl"), label: `c3-${i}`, policyId: "p", frozen: model, refined });
    const k = ov.factor();
    if (i === 3) check("C3: refined prediction = k x frozen prediction (prediction only)", Math.abs(r.ledger.prediction.refinedNs / r.ledger.prediction.frozenNs - k) < 1e-9 * k, `${r.ledger.prediction.refinedNs / r.ledger.prediction.frozenNs} vs ${k}`);
    ov.observe(`c3-${i}`, model, r.ledger.prediction);
    ratios.push(r.ledger.prediction.actualNs / r.ledger.prediction.frozenNs);
  }
  check("C3: k is the median of the last 16 actual / frozen ratios", Math.abs(ov.factor() - medianC(ratios.slice(-REFINE_WINDOW_C))) < 1e-15 && REFINE_WINDOW_C === 16);
  check("C3: decisions keep the frozen order (scaling never flips it)", ov.decisionOrderFlips === 0);
  check("C3: every prediction recorded", ov.predictions.length === 20);
  check("C3: scaledModelC scales every coefficient", Object.entries(scaledModelC(model, 2)).every(([k, v]) => v === 2 * (model as Record<string, number>)[k]!));
}

// ---- enterprise ----
{
  for (const j of [...ENTERPRISE_JOURNALS_C.smoke, ...ENTERPRISE_JOURNALS_C.run]) {
    const t = read(j.path);
    const lines = t.split("\n").filter(Boolean);
    const plain = outputOfC(plainC(t));
    check(`enterprise ${j.id}: resumable verifier from genesis equals verifyJournalTRC1A`, plain === outputOfC(verifyJournalFromC(t, null)) && plain.startsWith("ok"), plain.slice(0, 40));
    const v = verifyJournalTRC1A(t);
    check(`enterprise ${j.id}: record count equals verifyJournalTRC1A's records`, plainC(t).records === v.records.length);
    const cut = Math.floor(lines.length / 2);
    const st = verifyJournalFromC(prefixTextC(lines, cut), null);
    const resumed = verifyJournalFromC(lines.slice(cut).join("\n") + "\n", { batches: st.batches, head: st.head, records: st.records });
    check(`enterprise ${j.id}: resuming from a verified prefix state equals full verification`, outputOfC(resumed) === plain);
    const probes = tamperProbesC(j.id, t);
    check(`enterprise ${j.id}: tamper probes refused by both arms with identical outputs`, probes.length === 3 && probes.every((p) => p.pass), JSON.stringify(probes.map((p) => [p.name, p.plain.slice(0, 20), p.reuse.slice(0, 20)])));
  }
  const store = new VerifiedPrefixStoreC();
  const t = read(ENTERPRISE_JOURNALS_C.smoke[0].path); const lines = t.split("\n").filter(Boolean);
  const a = store.run("x", prefixTextC(lines, 3)), b = store.run("x", prefixTextC(lines, 6));
  check("enterprise: the store reuses a verified prefix and verifies only the rest", a.reused === 0 && b.reused === 3 && store.reuseHits === 1 && store.cold === 1 && outputOfC(b) === outputOfC(plainC(prefixTextC(lines, 6))));
  const sched = packetScheduleC([{ id: "a", total: 94 }, { id: "b", total: 94 }], S + 40, 12, 8);
  const per = (id: string) => sched.filter((p) => p.journal === id).map((p) => p.batches);
  check("enterprise: schedule has 12 ascending distinct packets per journal ending with the full journal, all prefixes >= 8", ["a", "b"].every((id) => { const x = per(id); return x.length === 12 && x.every((n, i) => i === 0 || n > x[i - 1]!) && x[11] === 94 && x[0]! >= 8; }));
  check("enterprise: schedule deterministic", JSON.stringify(sched) === JSON.stringify(packetScheduleC([{ id: "a", total: 94 }, { id: "b", total: 94 }], S + 40, 12, 8)));
  const texts = new Map(ENTERPRISE_JOURNALS_C.smoke.map((j) => [j.id, read(j.path)]));
  const er = runEnterpriseC(texts, packetScheduleC(ENTERPRISE_JOURNALS_C.smoke.map((j) => ({ id: j.id, total: read(j.path).split("\n").filter(Boolean).length })), S + 41, 4, 2), S + 41, 1);
  const raw: EnterpriseRawC = { phase: "pe", preregistrationHash: "h", runs: er.runs, tamper: tamperProbesC("j", t), reuseHits: er.reuseHits, fallbacks: er.fallbacks, cold: er.cold, startedAt: "" };
  const sum = enterpriseSummaryC(raw, { ...raw, phase: "pe3" }, S + 42);
  check("enterprise: both arms identical on every packet; reproduction detected; EW1 and EW3 MET on a self-copy", sum.identical && sum.reproduced && sum.gates.EW1 === "MET" && sum.gates.EW3 === "MET");
  const bad = enterpriseSummaryC(raw, { ...raw, runs: raw.runs.map((r, i) => (i === 0 ? { ...r, output: "x" } : r)) }, S + 42);
  check("enterprise: a changed reproduced output fails EW3", bad.gates.EW3 === "NOT MET");
}

// ---- evaluator ----
{
  const ci = pairedCIC([1, 1, 1, 1], S + 50);
  check("pairedCIC: degenerate sample gives a point CI", ci[0] === 1 && ci[1] === 1);
  const r114 = JSON.parse(read("fixtures/capability/trc1-acvr2b/result.json"));
  const p114 = JSON.parse(read("fixtures/capability/trc1-acvr2b/p1.json"));
  const acc = refinementAccuracyC(["p2a", "p2b", "p4"].flatMap((p) => r114[p].predictions), S + 51);
  check("NC2 metric on #114's recorded predictions: refined was worse than frozen (the truth the gate stands on)", acc.n === 88 && acc.medianAbsLogErrorRefined > acc.medianAbsLogErrorFrozen && acc.ci[1] < 0, JSON.stringify(acc));
  console.log(`  #114 refined vs frozen: median |log err| ${acc.medianAbsLogErrorRefined.toFixed(3)} vs ${acc.medianAbsLogErrorFrozen.toFixed(3)}; median |ratio-1| ${acc.medianAbsRatioErrorRefined.toFixed(3)} vs ${acc.medianAbsRatioErrorFrozen.toFixed(3)}; paired CI [${acc.ci.map((x) => x.toFixed(3)).join(", ")}]`);
  const fakePe: EnterpriseRawC = { phase: "pe", preregistrationHash: r114.preregistrationHash, runs: [], tamper: [], reuseHits: 0, fallbacks: 0, cold: 0, startedAt: "" };
  const e = evaluateC(p114, r114.p2a, r114.p2b, r114.p4, r114.p3, JSON.parse(read("fixtures/capability/trc1-acvr2b/prereg.json")).suite.bootstrapSeed, { pe: fakePe, pe3: null, sealedHash: r114.preregistrationHash, sealCommitEpochMs: 0 });
  const rec = r114.evaluation.gates as Record<string, string>;
  check("carried A1-A10, N1-N2 on #114's recorded phases equal #114's recorded gates", Object.keys(rec).every((g) => e.gates[g] === rec[g]), JSON.stringify(Object.keys(rec).filter((g) => e.gates[g] !== rec[g])));
  check("NC1 on #114's own CREATE is NOT MET (strictly below required)", Math.abs(e.learning.create - CREATE_114) < 1e-12 && e.newGatesC.NC1 === "NOT MET");
  check("closure table: five rows, each NOT CLOSED on #114's data", e.closure.length === 5 && e.closure.every((c) => c.status === "NOT CLOSED"));
  check("verdict NOT MET when an enterprise gate is NOT MET", e.verdict === "NOT MET" && e.gates.EW2 === "NOT MET");
}

// ---- protocol, seeds, pinned, wording ----
{
  let ok = true; try { TAKEN_NUMBERS_C_CHECK(); } catch (err) { ok = false; console.log(err); }
  check("seeds: no declared run seed is taken, all inside 3260-3265, none repeated", ok);
  const s = suiteC("run");
  check("power: N = 88 (S1 44, S2 44), 42 unseen, 6 development", s.s1.length === 44 && s.s2.length === 44 && [...s.s1, ...s.s2].filter((w) => w.unseen).length === 42 && s.dev.length === 6, `${s.s1.length} ${s.s2.length} ${s.dev.length}`);
  check("protocol: NC1-NC5 and EW1-EW3 declared, five distinctions, five closure rows, enterprise required by the verdict", NEW_GATES_C.length === 9 && DISTINCTIONS_C.length === 5 && SHORTFALL_TABLE_C.length === 5 && /enterprise gates ARE required/.test(VERDICT_RULE_C));
  const core = preregistrationCoreC(root) as { importedReadOnly: Record<string, { identicalToBase: boolean }> };
  const changed = Object.entries(core.importedReadOnly).filter(([, v]) => !v.identicalToBase).map(([k]) => k);
  check("pinned: every imported TRC-1 / #113 / #114 file and fixture is byte-identical to #114's head", changed.length === 0 && Object.keys(core.importedReadOnly).length > 50, changed.join(", "));
  const wordRe = new RegExp(["\\ban" + "y\\b", "\\bLay" + "er\\b", "diag" + "nos"].join("|"), "i");
  const hits = sealedFilesC(root).filter((f) => wordRe.test(read(f)));
  check("wording: no forbidden word in Amendment C's sealed files", hits.length === 0, hits.join(", "));
}

rmSync(tmp, { recursive: true, force: true });
console.log(`\ncheck:trc1-acvr2c-tdd ${passed} passed, ${failed} failed`);
process.exit(failed ? 1 : 0);
