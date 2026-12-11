/**
 * TRC-1 + ACVR-2 Amendment I launcher (#120's launcher scripts/trc1h/trc1-acvr2h.ts, adapted to Amendment I: the ONLY
 * change in what runs is the Workspace oversight (I1 evidence-gated refinement of the prediction in place of H1;
 * prediction only). #119's engine (G1), learning procedure (G3), Workbench executor (E1 / D1), enterprise
 * measurement (G2, PE4 for EW4) and #120's evaluator are imported read-only; Amendment I's evaluator adds closure row 19 only.
 * Each mode refuses to run out of order.
 *   --smoke   pre-seal smoke: P1 -> P2a -> P2b -> P4 -> P5 -> P6 -> PE -> P3 -> PE3 -> PE4 as fresh processes on the smoke streams (3318 seeds; no fixture)
 *   --seal    write fixtures/capability/trc1-acvr2i/prereg.json (refuses if a declared seed is taken or a pinned file changed)
 *   --drive   after the seal commit: P1 (Environment A; COMMITTED), P2a, P2b (restart 1), P4 (restart 2: sequence S2),
 *             P5 (restart 3: POWER sequence S3), P6 (restart 4: REPLICATION blocks R1-R3), PE (enterprise track), P3
 *             (fresh process: reproduction of S1 + S2), PE3, PE4 (unseen enterprise workloads), evaluation (the entire
 *             carried verdict A1-A10, N1-N2, NC1-NC5, EW1-EW3 recomputed; reported DP1, EP1, EP2, R3, R4, R6, R9, RNC2 and EW4; G1-G9 re-evaluated on S1); COMMITTED.
 *   --resume  continue an interrupted drive: never re-runs a phase whose raw output exists.
 * Run: npm run trc1-acvr2i -- --drive
 */
import { execFileSync, spawnSync } from "node:child_process";
import { copyFileSync, existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { seal, sha256Text, stableJson } from "../../src/lib/capability/engine/hash";
import {
  BACKEND_A_TRC1, BACKEND_B_TRC1, ENV_B_TASKSET_TRC1, P2A_POSITIONS_TRC1, TAU_GRID_TRC1, WORKLOAD_CONTRACT_TRC1, contractAndDepthProbesTRC1, contractIdTRC1, deterministicOfTRC1, envOfProcessTRC1, priceTRC1, prngTRC1,
  validateWorkloadTRC1, type ProbeTRC1, type RoundTRC1, type RunRecordTRC1, type RunTRC1, type WorkloadSpecTRC1,
} from "../../src/engine/trc1";
import { StoreB } from "../../src/lib/capability/engine/trc1b/store-b";
import { admissionAndSelfProbesB, deferredLoadProbesB } from "../../src/lib/capability/engine/trc1b/probes-b";
import { runACVR2G, type RunACVR2G } from "../../src/lib/capability/engine/trc1g/engine-g";
import type { DecisionTallyACVR2 } from "../../src/engine/acvr2/engine-acvr2";
import { DECISION_ACTIONS_ACVR2, type CostModelACVR2 } from "../../src/engine/acvr2/cost-model";
import { ENTERPRISE_UNSEEN_JOURNALS_I, I_PATHS, RUN_DIR_I, TAKEN_NUMBERS_I_CHECK, THRESHOLDS_I, suiteI, type SuiteI } from "../../src/lib/capability/engine/trc1i/protocol-i";
import { ENTERPRISE_JOURNALS_C } from "../../src/lib/capability/engine/trc1c/protocol-c";
import { preregistrationCoreI } from "../../src/lib/capability/engine/trc1i/prereg-i";
import { SMOKE_DISCLOSURE_I } from "../../src/lib/capability/engine/trc1i/smoke-i";
import { PolicyMemoryACVR2, policyIdACVR2 } from "../../src/engine/memory/policy-memory";
import { LearningLedgerACVR2 } from "../../src/workspace/economics/ledger";
import { AuditTrailACVR2 } from "../../src/workspace/audit/audit-trail";
import { OversightGatedI, type RefineEntryI } from "../../src/lib/capability/engine/trc1i/workspace/oversight-i";
import { decisionCountsACVR2, type P1RawACVR2, type P3RawACVR2 } from "../../src/workspace/oversight/gates-acvr2";
import type { PhaseRawB } from "../../src/lib/capability/engine/trc1b/workspace/gates-b";
import type { EnterpriseRawC } from "../../src/lib/capability/engine/trc1c/workspace/gates-c";
import { evaluateI } from "../../src/lib/capability/engine/trc1i/workspace/gates-i";
import { packetScheduleC, plainC, tamperProbesC, verifyJournalFromC } from "../../src/lib/capability/engine/trc1c/enterprise-c";
import { runEnterpriseG } from "../../src/lib/capability/engine/trc1g/enterprise-g";
import { policyMemoryProbesACVR2 } from "../../src/workspace/oversight/probes-acvr2";
import { learnStoppingPolicyG } from "../../src/lib/capability/engine/trc1g/workspace/learn-policy-g";
import { sweepArmsACVR2 } from "../../src/workbench/execution/executor";
import { heldArmSpecsG, measureWorkloadG, collectionCountsG, oracleOfG, tokensOfG, warmupG } from "../../src/workbench/execution-g/executor-g";
import type { PhaseRawACVR2 } from "../../src/workbench/results/records";

const root = join(import.meta.dirname, "..", "..");
const git = (...args: string[]) => execFileSync("git", args, { cwd: root, encoding: "utf8", maxBuffer: 1 << 28 });
const log = (line: string) => console.log(`[${new Date().toISOString()}] ${line}`);
const arg = (name: string) => process.argv.find((a) => a.startsWith(`--${name}=`))?.slice(name.length + 3) ?? null;
const flag = (name: string) => process.argv.includes(`--${name}`);
const readJson = <T,>(path: string) => JSON.parse(readFileSync(path, "utf8")) as T;
const committedAtHead = (rel: string) => { try { return git("show", `HEAD:${rel}`) === readFileSync(join(root, rel), "utf8") && git("status", "--porcelain", "--", rel).trim() === ""; } catch { return false; } };
type Variant = "run" | "smoke";
type Phase = "p1" | "p2a" | "p2b" | "p4" | "p5" | "p6" | "p3" | "pe" | "pe3" | "pe4";
const dirOf = (v: Variant) => (v === "run" ? RUN_DIR_I : `${RUN_DIR_I}-smoke`);
const CONTRACT_ID = contractIdTRC1(WORKLOAD_CONTRACT_TRC1);
/** Decision-only stand-in model for the discarded JIT warm-up (never used on a measured workload). */
const WARMUP_MODEL: CostModelACVR2 = { leafComputeNs: 2000, tetComputeNs: 2500, admitNs: 100, foldNs: 300, reconstructNsPerToken: 5, persistNsPerRecord: 500 };

function loadPrereg(): { text: string; hash: string } {
  const text = readFileSync(join(root, I_PATHS.prereg), "utf8");
  const body = JSON.parse(text) as Record<string, unknown>;
  const h = body.preregistrationHash as string;
  delete body.preregistrationHash;
  if (seal(body, "preregistrationHash").hash !== h) throw new Error("the preregistration does not re-hash");
  const core = preregistrationCoreI(root) as Record<string, unknown>;
  for (const [k, v] of Object.entries(core)) if (stableJson(v) !== stableJson(body[k])) throw new Error(`the preregistration field ${k} differs from the code`);
  return { text, hash: h };
}
const startEvidence = (phase: string) => ({ phase, pid: process.pid, ppid: process.ppid, startedAt: new Date().toISOString(), argv: process.argv.slice(2), node: process.version });
const sumTally = (runs: RunRecordTRC1[]): DecisionTallyACVR2 => {
  const t = Object.fromEntries(DECISION_ACTIONS_ACVR2.map((a) => [a, { count: 0, predictedNs: 0 }])) as DecisionTallyACVR2;
  for (const r of runs) { const d = (r.ledger as RunACVR2G["ledger"]).decisions; if (d) for (const a of DECISION_ACTIONS_ACVR2) { t[a].count += d[a].count; t[a].predictedNs += d[a].predictedNs; } }
  return t;
};

async function child(phase: Phase, variant: Variant) {
  const start = startEvidence(phase);
  const suite: SuiteI = suiteI(variant);
  const dir = dirOf(variant);
  const preregistrationHash = process.env.I_PREREG_HASH;
  if (!preregistrationHash) throw new Error("I_PREREG_HASH missing");
  const out = join(dir, `${phase}-raw.json`);
  if (existsSync(out)) throw new Error(`${out} exists; refusing to overwrite`);
  const unitP1 = variant === "run" ? join(root, I_PATHS.unitJournalP1) : join(dir, "unit-journal-p1.jsonl");
  const policyP1 = variant === "run" ? join(root, I_PATHS.policyJournalP1) : join(dir, "policy-journal-p1.jsonl");
  const p1RawPath = variant === "run" ? join(root, I_PATHS.p1) : join(dir, "p1-raw.json");
  const audit = new AuditTrailACVR2();

  if (phase === "pe" || phase === "pe3" || phase === "pe4") {
    // Enterprise track: a repo Workbench task (acceptance re-verification of committed evidence journals), Environment B.
    // PE / PE3: #113's and #114's journals (EW1-EW3); PE4: #119's unseen-enterprise journals of #115-#118, reused (EW4, reported). G2: E1 collection before every arm.
    const B = BACKEND_B_TRC1;
    const price = priceTRC1(B);
    const unseen = phase === "pe4";
    const js = unseen ? (variant === "run" ? ENTERPRISE_UNSEEN_JOURNALS_I.run : ENTERPRISE_UNSEEN_JOURNALS_I.smoke) : variant === "run" ? ENTERPRISE_JOURNALS_C.run : ENTERPRISE_JOURNALS_C.smoke;
    const texts = new Map<string, string>(js.map((j) => [j.id, readFileSync(join(root, j.path), "utf8")]));
    const totals = js.map((j) => ({ id: j.id, total: texts.get(j.id)!.split("\n").filter(Boolean).length }));
    const perJournal = variant === "run" ? (unseen ? THRESHOLDS_I.enterpriseUnseenPacketsPerJournal : THRESHOLDS_I.enterprisePacketsPerJournal) : 4;
    const minPrefix = variant === "run" ? THRESHOLDS_I.enterpriseMinPrefix : 2;
    const seed = unseen ? suite.enterpriseUnseenSeed : suite.enterpriseSeed;
    const packets = packetScheduleC(totals, seed, perJournal, minPrefix);
    const tamper = js.flatMap((j) => tamperProbesC(j.id, texts.get(j.id)!));
    for (const j of ENTERPRISE_JOURNALS_C.smoke) { const t = readFileSync(join(root, j.path), "utf8"); for (let k = 0; k < 3; k += 1) { plainC(t); verifyJournalFromC(t, null); } } // discarded JIT warm-up on the smoke journals
    const r = runEnterpriseG(texts, packets, seed, price);
    const raw: Omit<EnterpriseRawC, "phase"> & { phase: "pe" | "pe3" | "pe4" } & Record<string, unknown> = { phase, preregistrationHash, startedAt: start.startedAt, start, endedAt: new Date().toISOString(), price, packets, runs: r.runs, tamper, reuseHits: r.reuseHits, fallbacks: r.fallbacks, cold: r.cold, collections: collectionCountsG(), journals: js.map((j) => ({ ...j, sha256: sha256Text(texts.get(j.id)!) })) };
    writeFileSync(out, JSON.stringify(raw));
    log(`${phase} done: ${packets.length} packets, reuse hits ${r.reuseHits}, fallbacks ${r.fallbacks}, cold ${r.cold}, tamper ${tamper.filter((t) => t.pass).length}/${tamper.length}`);
    return;
  }

  if (phase === "p1") {
    const B = BACKEND_A_TRC1;
    const { env, fingerprint, asserted } = envOfProcessTRC1(B);
    const price = priceTRC1(B);
    if (existsSync(unitP1) || existsSync(policyP1)) throw new Error("a P1 journal exists (an interrupted P1 must be moved aside and disclosed)");
    audit.record("workspace", "ALLOCATE", "p1", `Environment A ${B.id ?? "A"}`);
    const wu = warmupG(suite.warmupSeed, env, dir, WARMUP_MODEL);
    const ledger = new LearningLedgerACVR2();
    const learn = learnStoppingPolicyG({ baggingSeed: suite.baggingSeed, dev: suite.dev, env, price, dir, verifySeed: suite.verifySeed + 3000, orderSeed: suite.orderSeed + 1000, calibrationSeed: suite.calibrationSeed, version: 1, supersedes: null, backend: "A", log });
    for (const it of learn.items) ledger.addPriced("CREATE", "p1", it.item, it.ns, it.priced, it.workload);
    log(`P1 G3: first-pass tau ${learn.firstTauSelection.tau}; ${learn.voiTests.length} F2 candidates, ${learn.voiTests.filter((t) => t.changes).length} could change tau; re-measured ${learn.remeasured.length} points; final tau ${learn.tauSelection.tau}`);
    const memory = new PolicyMemoryACVR2();
    const pid = policyIdACVR2(learn.body);
    memory.append("CREATE", pid, "learned in P1 (Environment A)", learn.body);
    const ov = new OversightGatedI(memory, audit);
    ov.approve(learn.body);
    log(`P1 policy ${pid.slice(0, 12)} tau ${learn.body.tau} (dev depths ${learn.body.devDepths.join(",")}); baseline ${learn.baseline.arm}; cost model ${JSON.stringify(learn.body.costModel)}`);
    const store = new StoreB(env);
    const eRuns: RunRecordTRC1[] = [];
    const rounds: RoundTRC1[] = [...learn.rounds];
    suite.dev.forEach((s, i) => {
      const w = learn.workloads.get(s.id)!;
      const primary = () => runACVR2G(w.tokens, learn.body.tau, { store, env, rng: prngTRC1(suite.verifySeed + 5000 + i), journalPath: unitP1, label: `p1|${s.id}`, policyId: pid, frozen: learn.body.costModel, refined: learn.body.costModel });
      const m = measureWorkloadG(s, learn.oracles.get(s.id)!, heldArmSpecsG(w, ["E"], learn.body.tau, primary, null), suite.orderSeed + 2000 + i, price, "p1-e-retention");
      eRuns.push(...m.runs); rounds.push(m.round);
      ledger.addPriced("CREATE", "p1", "development retention pass E″", m.runs[0]!.ledger.ns.total, m.runs[0]!.priced, s.id);
    });
    memory.persist(policyP1);
    const sweepPriced = learn.items.filter((x) => x.item.startsWith("induced sweep")).reduce((s, x) => s + x.priced, 0);
    const keyPassPriced = learn.items.filter((x) => x.item === "key pass").reduce((s, x) => s + x.priced, 0);
    const calibrationPriced = learn.items.filter((x) => x.item === "cost-model calibration").reduce((s, x) => s + x.priced, 0);
    const ePassPriced = eRuns.reduce((s, r) => s + r.priced, 0);
    const total = ledger.total("CREATE");
    const learning = { sweepPriced, ePassPriced, learnNs: learn.learnNs, keyPassPriced, calibrationPriced, selectionPriced: (learn.learnNs * price) / 1e9, total };
    const raw: P1RawACVR2 & Record<string, unknown> = {
      start, endedAt: new Date().toISOString(), preregistrationHash, env, fingerprint, asserted, warmup: wu, price, runs: learn.runs, eRuns, rounds, tau: learn.tau, tauSelection: learn.tauSelection, firstTauSelection: learn.firstTauSelection, remeasured: learn.remeasured, voiTests: learn.voiTests, baseline: learn.baseline, learning, keyPasses: learn.keyPasses,
      journal: { head: store.head, batches: store.seq, records: store.size, sha256: sha256Text(readFileSync(unitP1, "utf8")) },
      policyId: pid, policyBody: learn.body, policyJournal: { head: memory.head, merkle: memory.merkleRoot(), events: memory.size, sha256: sha256Text(readFileSync(policyP1, "utf8")) },
      ledger: ledger.entries, audit: audit.entries,
    };
    writeFileSync(out, JSON.stringify(raw));
    log(`P1 done: learning ${total.toExponential(4)} (${ledger.entries.length} CREATE entries), store ${store.size} records, policy journal ${memory.size} events`);
    return;
  }

  const B = BACKEND_B_TRC1;
  const { env, fingerprint, asserted } = envOfProcessTRC1(B);
  const price = priceTRC1(B);
  const p1 = readJson<P1RawACVR2 & { preregistrationHash: string; journal: { sha256: string }; policyJournal: { sha256: string } }>(p1RawPath);
  if (variant === "run" && !(committedAtHead(I_PATHS.p1) && committedAtHead(I_PATHS.unitJournalP1) && committedAtHead(I_PATHS.policyJournalP1))) throw new Error("P1 fixture and journals must be committed before P2");
  if (sha256Text(readFileSync(unitP1, "utf8")) !== p1.journal.sha256 || sha256Text(readFileSync(policyP1, "utf8")) !== p1.policyJournal.sha256) throw new Error("a P1 journal differs from the one P1 recorded");
  audit.record("workspace", "ALLOCATE", phase, "Environment B taskset 0-3");
  const ledger = new LearningLedgerACVR2();
  const unitJ = join(dir, phase === "p3" ? "unit-journal-p3.jsonl" : "unit-journal-p2.jsonl");
  const polJ = join(dir, phase === "p3" ? "policy-journal-p3.jsonl" : "policy-journal-p2.jsonl");
  const tl = process.hrtime.bigint();
  if (phase === "p2a" || phase === "p3") { if (existsSync(unitJ) || existsSync(polJ)) throw new Error(`${unitJ} or ${polJ} exists`); copyFileSync(unitP1, unitJ); copyFileSync(policyP1, polJ); }
  const loaded = StoreB.loadDeferred(unitJ, env);
  const tu = process.hrtime.bigint();
  const pl = PolicyMemoryACVR2.load(polJ);
  const tp = process.hrtime.bigint();
  if (!loaded.ok) throw new Error(`unit journal refused: ${loaded.reasons.join("; ")}`);
  if (!pl.ok) throw new Error(`policy journal refused: ${pl.reasons.join("; ")}`);
  if (phase !== "p3") {
    ledger.add("LOAD", phase, "unit journal load + verification (restart / recovery; M1: sequence, links and batch hashes now, record checksums at first admission)", Number(tu - tl), price);
    ledger.add("LOAD", phase, "policy memory load + verification (restart / recovery)", Number(tp - tu), price);
  }
  const store = loaded.store;
  const memory = pl.memory;
  const load = { ok: loaded.ok, reasons: loaded.reasons, records: loaded.records, batches: loaded.batches, head: loaded.head, deferred: loaded.deferred };
  const policyLoad = { ok: pl.ok, reasons: pl.reasons, events: pl.events, head: pl.head };
  audit.record("workspace", "LOAD", phase, `units ${load.records}, policy events ${pl.events}`);
  const ov = new OversightGatedI(memory, audit);
  ov.process = phase; // I1 (and its H1 candidate): the fresh-process phase this oversight runs in
  if (phase === "p2b" || phase === "p4" || phase === "p5" || phase === "p6") {
    const prev = readJson<PhaseRawACVR2>(join(dir, `${phase === "p2b" ? "p2a" : phase === "p4" ? "p2b" : phase === "p5" ? "p4" : "p5"}-raw.json`));
    ov.refined = prev.refinedModelEnd; // learning from previous execution costs, carried across the restart
    ov.history = [...((prev as PhaseRawACVR2 & { refineHistoryEnd?: RefineEntryI[] }).refineHistoryEnd ?? [])]; // I1's history (with each entry's process and both candidates' prequential gains), carried across the restart
  }
  log(`${phase} loaded: ${load.records} unit records, policy events ${pl.events}, head ${pl.head.slice(0, 12)}`);
  const all = [...suite.s1, ...suite.s2];
  const idx = new Map([...all, ...suite.s3, ...suite.r].map((s, i) => [s.id, i])); // S3 then R1-R3 appended: S1 + S2 indices (seeds) as in #115
  const s3Set = new Set(suite.s3.map((s) => s.id));
  const rSet = new Set(suite.r.map((s) => s.id));
  const mine: WorkloadSpecTRC1[] = phase === "p2a" ? suite.s1.filter((s) => s.position < P2A_POSITIONS_TRC1) : phase === "p2b" ? suite.s1.filter((s) => s.position >= P2A_POSITIONS_TRC1) : phase === "p4" ? suite.s2 : phase === "p5" ? suite.s3 : phase === "p6" ? suite.r : all;
  const wu = phase === "p3" ? null : warmupG(suite.warmupSeed, env, dir, WARMUP_MODEL);
  const runs: RunRecordTRC1[] = [];
  const rounds: RoundTRC1[] = [];
  const s1Set = new Set(suite.s1.map((s) => s.id));
  let journalHeadAfterS1 = store.head;
  for (const s of mine) {
    const i = idx.get(s.id)!;
    const w = tokensOfG(s);
    if (!validateWorkloadTRC1(w).ok) throw new Error(`held-out workload ${s.id} violates the contract`);
    const o = phase === "p3" ? "not-recomputed-in-p3" : oracleOfG(w);
    let coordNs = 0;
    let servedId = "none";
    const policyNow = memory.servable(CONTRACT_ID, TAU_GRID_TRC1);
    if (!policyNow) throw new Error("no servable policy");
    const primary = (): RunTRC1 => {
      const t0 = process.hrtime.bigint();
      const pol = ov.serve(s.id, CONTRACT_ID, TAU_GRID_TRC1)!;
      servedId = pol.id;
      const t1 = process.hrtime.bigint();
      const r = runACVR2G(w.tokens, pol.body.tau, { store, env, rng: prngTRC1(suite.verifySeed + i), journalPath: unitJ, label: s.id, policyId: pol.id, frozen: pol.body.costModel, refined: ov.refinedForWorkload(pol.body.costModel, s.gen.L) });
      const t2 = process.hrtime.bigint();
      ov.noteRefinement(s.id);
      ov.observeE(s.id, s.gen.L, pol.body.costModel, r.ledger.prediction);
      memory.persist(polJ);
      const t3 = process.hrtime.bigint();
      coordNs = Number(t1 - t0) + Number(t3 - t2);
      return { value: r.value, ledger: { ...r.ledger, ns: { ...r.ledger.ns, total: r.ledger.ns.total + coordNs } } };
    };
    const scratch = join(dir, `scratch-${phase}.jsonl`);
    const m = measureWorkloadG(s, o, heldArmSpecsG(w, ["A", "B", "C", "D", "E", ...sweepArmsACVR2(s.gen.L)], policyNow.body.tau, primary, { store, env, verifySeed: suite.verifySeed + 7000 + i, scratch, label: s.id, policyId: policyNow.id, frozen: policyNow.body.costModel }), suite.orderSeed + i, price, `${s1Set.has(s.id) ? "s1" : s3Set.has(s.id) ? "s3" : rSet.has(s.id) ? "r" : "s2"}-round-${s.position + 1}`);
    rmSync(scratch, { force: true });
    if (phase !== "p3") ledger.add("COORDINATION", phase, "policy serving + oversight (included in E's measured cost)", coordNs, price, s.id);
    runs.push(...m.runs); rounds.push(m.round);
    if (s1Set.has(s.id)) journalHeadAfterS1 = store.head;
    const e = m.runs.find((r) => r.arm === "E")!, bb = m.runs.find((r) => r.arm === p1.baseline.arm)!;
    log(`${phase} ${s.id}: base ${bb.priced.toExponential(3)} E ${e.priced.toExponential(3)} depth ${e.ledger.depth} reuse ${e.ledger.actions.REUSE} transfer ${e.ledger.actions.TRANSFER} policy ${servedId.slice(0, 8)} correct ${m.runs.every((r) => r.correct) || phase === "p3"} foreign ${m.round.foreignCores.toFixed(2)}`);
  }
  if (phase === "p3") {
    const raw: P3RawACVR2 & Record<string, unknown> = { start, endedAt: new Date().toISOString(), env, fingerprint, asserted, runs: runs.map((r) => ({ ...deterministicOfTRC1(r), decisions: decisionCountsACVR2(r) })), journalHeadAfterS1, journalHeadEnd: store.head, policyHeadEnd: memory.head, load, policyLoadOk: pl.ok };
    writeFileSync(out, JSON.stringify(raw));
    log(`P3 done: ${runs.length} runs, unit head ${store.head.slice(0, 12)}, policy head ${memory.head.slice(0, 12)}`);
    return;
  }
  const probes: ProbeTRC1[] = phase === "p2a" ? contractAndDepthProbesTRC1(suite.probeSeeds) : phase === "p2b" ? admissionAndSelfProbesB(store, env, unitJ) : [];
  const live = memory.servable(CONTRACT_ID, TAU_GRID_TRC1)!;
  const policyProbes = phase === "p4" ? policyMemoryProbesACVR2({
    journal: polJ, scratchBase: join(dir, "probe-policy"), contractId: CONTRACT_ID, grid: TAU_GRID_TRC1, liveHead: memory.head, liveId: live.id,
    relearn: (supersedes) => { const t0 = process.hrtime.bigint(); const r = learnStoppingPolicyG({ baggingSeed: suite.baggingSeed, dev: suite.dev.slice(0, 1), env, price, dir, verifySeed: suite.verifySeed + 9000, orderSeed: suite.orderSeed + 9000, calibrationSeed: suite.calibrationSeed + 1, version: 2, supersedes, backend: "B", log }); return { body: r.body, ns: Number(process.hrtime.bigint() - t0) }; },
  }) : [];
  audit.record("workbench", "EVIDENCE", phase, `${runs.length} runs`);
  const m1Probes = phase === "p2b" ? deferredLoadProbesB(unitJ, env) : [];
  const raw: PhaseRawB & Record<string, unknown> = {
    m1Probes,
    phase, start, endedAt: new Date().toISOString(), preregistrationHash, env, fingerprint, asserted, warmup: wu, price, runs, rounds, load, journalHeadEnd: store.head, probes,
    policyLoad, policyHeadEnd: memory.head, policyMerkleEnd: memory.merkleRoot(), policyKindsEnd: memory.eventKinds(), policyId: live.id,
    ledger: ledger.entries, audit: audit.entries, predictions: ov.predictions, refinedModelEnd: ov.refined, refineHistoryEnd: ov.history, refineFactorLast: ov.lastFactor, refineRecords: ov.records, collections: collectionCountsG(), relearnAvoided: ov.relearnAvoided, relearns: ov.relearns, driftFlags: ov.driftFlags, decisionOrderFlips: ov.decisionOrderFlips,
    policyProbes, decisions: sumTally(runs.filter((r) => r.arm === "E")),
  };
  writeFileSync(out, JSON.stringify(raw));
  log(`${phase} done: ${runs.length} runs, probes ${probes.filter((p) => p.pass).length}/${probes.length}, policy probes ${policyProbes.filter((p) => p.pass).length}/${policyProbes.length}, relearn avoided ${ov.relearnAvoided}, relearns ${ov.relearns}`);
}

function launch(phase: Phase, variant: Variant, hash: string, pinB: boolean) {
  const cmd = [...(pinB ? ["taskset", "-c", ENV_B_TASKSET_TRC1] : []), "npx", "--yes", "tsx@4", "--tsconfig", "./tsconfig.json", "scripts/trc1i/trc1-acvr2i.ts", `--phase=${phase}`, `--variant=${variant}`];
  log(`launch ${cmd.join(" ")}`);
  const r = spawnSync(cmd[0]!, cmd.slice(1), { cwd: root, stdio: "inherit", env: { ...process.env, I_PREREG_HASH: hash } });
  if (r.status !== 0) throw new Error(`${phase} exited ${r.status}`);
  return { command: cmd, exitCode: r.status };
}

function evaluateDir(variant: Variant, seedB: number, sealedHash: string, sealCommitEpochMs: number) {
  const dir = dirOf(variant);
  const p1 = readJson<P1RawACVR2>(variant === "run" ? join(root, I_PATHS.p1) : join(dir, "p1-raw.json"));
  const r = (ph: string) => readJson<PhaseRawB>(join(dir, `${ph}-raw.json`));
  const pe = readJson<EnterpriseRawC>(join(dir, "pe-raw.json"));
  const pe3 = existsSync(join(dir, "pe3-raw.json")) ? readJson<EnterpriseRawC>(join(dir, "pe3-raw.json")) : null;
  const p5 = existsSync(join(dir, "p5-raw.json")) ? r("p5") : null;
  const p6 = existsSync(join(dir, "p6-raw.json")) ? r("p6") : null;
  const pe4 = existsSync(join(dir, "pe4-raw.json")) ? readJson<EnterpriseRawC>(join(dir, "pe4-raw.json")) : null;
  const pooledN = variant === "run" ? THRESHOLDS_I.replicationN : suiteI("smoke").s1.length + suiteI("smoke").s2.length + suiteI("smoke").s3.length + suiteI("smoke").r.length;
  const unseenPackets = variant === "run" ? THRESHOLDS_I.enterpriseUnseenN : ENTERPRISE_UNSEEN_JOURNALS_I.smoke.length * 4;
  return evaluateI(p1, r("p2a"), r("p2b"), r("p4"), p5, p6, readJson<P3RawACVR2>(join(dir, "p3-raw.json")), seedB, { pe, pe3, pe4, sealedHash, sealCommitEpochMs, pooledN, unseenPackets });
}
const summary = (e: ReturnType<typeof evaluateI>) => ({ verdict: e.verdict, gates: e.gates, ew4: e.ew4, enterpriseUnseen: e.enterpriseUnseen.summary ? { ...e.enterpriseUnseen.summary, tamper: e.enterpriseUnseen.summary.tamper.length, perJournal: e.enterpriseUnseen.perJournal } : null, g1: e.g1Summary, g3: e.g3Summary, i1: e.i1Summary, replicationVerdict: e.replicationVerdict, replicationGates: e.replicationGates, replication: e.replication, p6: e.p6Summary, extraGatesE: e.extraGatesE, dp1: e.dp1, power: e.power, p5: e.p5Summary, carriedVerdict: e.carriedVerdict, carriedVerdictB: e.carriedVerdictB, newGates: e.newGates, newGatesC: e.newGatesC, accuracyC: e.accuracyC, enterprise: { ...e.enterprise, tamper: e.enterprise.tamper.map((t) => `${t.name}: ${t.pass}`) }, closure: e.closure.map((c) => `${c.row} ${c.status} (${c.gates.join(",")})`), sealCheck: e.sealCheck, unitLoads: e.unitLoads, deferredChecks: e.deferredChecks, m1Probes: e.m1Probes.filter((p) => !p.pass).map((p) => p.name), n: e.n, baseline: e.baseline, learning: e.learning, breakEven: e.breakEven, curve: e.curveSummary, comparisons: e.comparisons, depth: e.depth, noise: { mean: e.noise.mean, max: e.noise.max, pass: e.noise.pass }, reproduction: e.reproduction, correctness: e.correctness, accuracy: e.accuracy, decisions: e.decisions, policy: e.policy, originalStyle: { verdict: e.originalStyle.verdict, gates: e.originalStyle.gates, primary: e.originalStyle.primary, unseen: e.originalStyle.unseen } });

async function main() {
  const phase = arg("phase");
  const variant = (arg("variant") ?? "run") as Variant;
  if (phase) return child(phase as Phase, variant);
  if (flag("smoke")) {
    const dir = dirOf("smoke");
    if (existsSync(dir)) throw new Error(`${dir} exists (move it aside first)`);
    mkdirSync(dir, { recursive: true });
    const s = suiteI("smoke");
    launch("p1", "smoke", "smoke", false); launch("p2a", "smoke", "smoke", true); launch("p2b", "smoke", "smoke", true); launch("p4", "smoke", "smoke", true); launch("p5", "smoke", "smoke", true); launch("p6", "smoke", "smoke", true); launch("pe", "smoke", "smoke", true); launch("p3", "smoke", "smoke", true); launch("pe3", "smoke", "smoke", true); launch("pe4", "smoke", "smoke", true);
    const e = evaluateDir("smoke", s.bootstrapSeed, "smoke", 0);
    writeFileSync(join(dir, "evaluation.json"), JSON.stringify(e, null, 1));
    console.log(JSON.stringify(summary(e), null, 1));
    return;
  }
  if (flag("seal")) {
    if (existsSync(join(root, I_PATHS.prereg))) throw new Error("already sealed");
    if (SMOKE_DISCLOSURE_I === "PENDING") throw new Error("smoke disclosure not written");
    TAKEN_NUMBERS_I_CHECK();
    const core = preregistrationCoreI(root) as Record<string, unknown>;
    const bad = Object.entries(core.importedReadOnly as Record<string, { identicalToBase: boolean }>).filter(([, v]) => !v.identicalToBase);
    if (bad.length) throw new Error(`imported files differ from base: ${bad.map(([k]) => k).join(", ")}`);
    const s = seal({ ...core, smokeDisclosure: SMOKE_DISCLOSURE_I, sealedAt: new Date().toISOString() }, "preregistrationHash");
    writeFileSync(join(root, I_PATHS.prereg), s.text);
    log(`sealed ${s.hash}`);
    return;
  }
  if (flag("drive") || flag("resume")) {
    const pre = loadPrereg();
    if (!committedAtHead(I_PATHS.prereg)) throw new Error("the preregistration must be committed (seal commit) before the drive");
    const sealCommit = git("log", "--diff-filter=A", "--format=%H", "--", I_PATHS.prereg).trim().split("\n").pop()!;
    const dir = dirOf("run");
    if (flag("drive") && existsSync(dir)) throw new Error(`${dir} exists; use --resume`);
    mkdirSync(dir, { recursive: true });
    const s = suiteI("run");
    const launches: Record<string, unknown> = existsSync(join(dir, "launches.json")) ? readJson<Record<string, unknown>>(join(dir, "launches.json")) : {};
    const saveL = () => writeFileSync(join(dir, "launches.json"), JSON.stringify(launches));
    if (!existsSync(join(root, I_PATHS.p1))) {
      if (!existsSync(join(dir, "p1-raw.json"))) { launches.p1 = launch("p1", "run", pre.hash, false); saveL(); }
      const raw = readJson<Record<string, unknown>>(join(dir, "p1-raw.json"));
      writeFileSync(join(root, I_PATHS.p1), JSON.stringify({ ...raw, seal_commit: sealCommit, launch: launches.p1 ?? null }));
      git("add", I_PATHS.p1, I_PATHS.unitJournalP1, I_PATHS.policyJournalP1);
      git("commit", "-q", "-m", "TRC-1 + ACVR-2 Amendment I: P1 (Environment A: cost-model calibration, development, key passes, induced sweep on the G1 engine with G3 value-of-information re-measurement, bootstrap-averaged stopping selection, policy CREATE + APPROVE, E″g retention; E1 conditional full and D1 minor collection before every arm) fixture and journals (development seeds 3310xxxx from 33100101; #119's P1 procedure, as in #120, imported unchanged)");
      log(`P1 committed ${git("rev-parse", "HEAD").trim()}`);
    }
    const p1Commit = git("log", "--diff-filter=A", "--format=%H", "--", I_PATHS.p1).trim().split("\n").pop()!;
    for (const ph of ["p2a", "p2b", "p4", "p5", "p6", "pe", "p3", "pe3", "pe4"] as const) if (!existsSync(join(dir, `${ph}-raw.json`))) { launches[ph] = launch(ph, "run", pre.hash, true); saveL(); }
    const sealCommitEpochMs = Number(git("show", "-s", "--format=%ct", sealCommit).trim()) * 1000;
    const e = evaluateDir("run", s.bootstrapSeed, pre.hash, sealCommitEpochMs);
    const fx = { preregistrationHash: pre.hash, seal_commit: sealCommit, p1_commit: p1Commit, launches, p2a: readJson(join(dir, "p2a-raw.json")), p2b: readJson(join(dir, "p2b-raw.json")), p4: readJson(join(dir, "p4-raw.json")), p5: readJson(join(dir, "p5-raw.json")), p6: readJson(join(dir, "p6-raw.json")), p3: readJson(join(dir, "p3-raw.json")), pe: readJson(join(dir, "pe-raw.json")), pe3: readJson(join(dir, "pe3-raw.json")), pe4: readJson(join(dir, "pe4-raw.json")), evaluation: e };
    writeFileSync(join(root, I_PATHS.result), JSON.stringify(fx));
    copyFileSync(join(dir, "unit-journal-p2.jsonl"), join(root, I_PATHS.unitJournalFinal));
    copyFileSync(join(dir, "policy-journal-p2.jsonl"), join(root, I_PATHS.policyJournalFinal));
    git("add", I_PATHS.result, I_PATHS.unitJournalFinal, I_PATHS.policyJournalFinal);
    git("commit", "-q", "-m", `TRC-1 + ACVR-2 Amendment I: S1 (P2a + P2b restart), S2 (P4 restart), POWER S3 (P5 restart) and REPLICATION R1-R3 (P6 restart) in Environment B, enterprise track (PE, PE3) and unseen enterprise workloads (PE4), P3 reproduction, evaluation (Amendment I carried verdict ${e.verdict}; NC2 ${e.gates.NC2}; replication verdict ${e.replicationVerdict} (R3 ${e.replicationGates.R3}, R4 ${e.replicationGates.R4}, R6 ${e.replicationGates.R6}, R9 ${e.replicationGates.R9}, RNC2 ${e.replicationGates.RNC2}); EW4 ${e.ew4}; DP1 ${e.extraGatesE.DP1}; EP1 ${e.extraGatesE.EP1}; EP2 ${e.extraGatesE.EP2}; enterprise ${Object.values(e.enterprise.gates).join("/")}; carried A1-A10 ${e.carriedVerdict}; original-style G1-G9 on S1 ${e.originalStyle.verdict})`);
    log(`result committed ${git("rev-parse", "HEAD").trim()}`);
    console.log(JSON.stringify(summary(e), null, 1));
    return;
  }
  throw new Error("usage: --smoke | --seal | --drive | --resume");
}

main().catch((err: unknown) => { console.error(err); process.exit(1); });
