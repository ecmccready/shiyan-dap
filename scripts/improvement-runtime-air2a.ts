/**
 * AIR-2A — Amendment A to AIR-2 (cross-environment transfer; capacity-calibrated transfer K). Launcher (each mode refuses
 * to run out of order). AIR-2's launcher, re-targeted at AIR-2A's protocol, transfer rule, fixtures and run directory:
 *   --smoke   pre-seal smoke: P1 -> P2-B -> P2-A -> P3 as fresh processes on the SMOKE suites and 3237 seeds (no fixture)
 *   --seal    write and seal fixtures/capability/air-2a-prereg.json
 *   --drive   after the seal commit: P1 (Environment B, taskset 0-3: import Environment A's knowledge, development, freeze;
 *             COMMITTED), then P2-B (Environment B, fresh process, loads only the durable file; held-out; journal; probes),
 *             P2-A (Environment A, whole machine, fresh process; AIR-1A's runtime on the same held-out instances), P3
 *             (Environment B, fresh process; reproduces), evaluation; COMMITTED. One invocation, no manual step.
 *   --resume  continue an interrupted drive: never re-runs a phase whose raw output exists; a phase interrupted before
 *             writing its raw output is re-run from its start (disclosed in the notes).
 * Run: npm run improvement-runtime:air2a -- --drive
 */
import { execFileSync, spawnSync } from "node:child_process";
import { copyFileSync, existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { seal, sha256Text, stableJson } from "../src/lib/capability/engine/hash";
import { liveWorkersAR5, spawnedWorkersAR5 } from "../src/lib/capability/engine/agent-runtime/dispatch-ar5";
import type { JobParamsAR5 } from "../src/lib/capability/engine/agent-runtime/kernels-ar5";
import { computeAdapterAIR1 } from "../src/lib/capability/engine/improvement-runtime/compute-adapter-air1";
import { RuntimeExperienceGraphAIR1, type ReuseContextAIR1 } from "../src/lib/capability/engine/improvement-runtime/modules-air1";
import { buildDurableAIR1, fingerprintAIR1, knowledgeAIR1, loadDurableAIR1, persistDurableAIR1, sealKnowledgeAIR1, type KnowledgeAIR1, type RunRecordAIR1 } from "../src/lib/capability/engine/improvement-runtime/durable-air1";
import { adapterCodeSha256AIR1 } from "../src/lib/capability/engine/improvement-runtime/runtime-air1";
import type { SuiteAIR1 } from "../src/lib/capability/engine/improvement-runtime/protocol-air1";
import { cellShapesAIR1A, decisionTableAIR1A, fitCostModelAIR1A, type CellShapeAIR1A, type CostModelAIR1A } from "../src/lib/capability/engine/improvement-runtime/model-air1a";
import { appendJournalAIR1A, startJournalAIR1A, verifyJournalAIR1A } from "../src/lib/capability/engine/improvement-runtime/runtime-air1a";
import { AIR2A_DURABLE_FINAL_PATH, AIR2A_DURABLE_P1_PATH, AIR2A_FIXTURE_PATH, AIR2A_P1_PATH, AIR2A_PREREG_PATH, ARMS_A_AIR2A, ARMS_B_AIR2A, DEV_ARMS_B_AIR2A, ENV_B_TASKSET_AIR2A, FIXED_STRATEGIES_AIR2A, SOURCE_DURABLE_PATH_AIR2A, suiteAIR2A, DEV_SPECS_AIR2A, HELDOUT_SPECS_AIR2A, BOOTSTRAP_SEEDS_AIR2A, PROBE_SEEDS_AIR2A } from "../src/lib/capability/engine/improvement-runtime/protocol-air2a";
import { BACKEND_A_AIR2A, BACKEND_B_AIR2A, assertEnvironmentAIR2A, envFingerprintAIR2A, type BackendAIR2A } from "../src/lib/capability/engine/improvement-runtime/backend-air2a";
import { expectedSourceShaAIR2A, importSourceAIR2A, runningAdapterAIR2A, sourcePreregistrationAIR2A, transferDeciderAIR2A, transferTableAIR2A, type EnvKeyAIR2A, type SourceImportAIR2A } from "../src/lib/capability/engine/improvement-runtime/transfer-air2a";
import { air1aDeciderAIR2A, coldDevCycleAIR2A, fixedTrialAIR2A, heldAdaptiveCycleAIR2A, runSegmentAIR2A, type ColdDevContextAIR2A, type HeldContextAIR2A, type TrialAIR2A } from "../src/lib/capability/engine/improvement-runtime/runtime-air2a";
import { runProbesAIR2A } from "../src/lib/capability/engine/improvement-runtime/probes-air2a";
import { evaluateAIR2A, type EvaluationAIR2A, type P1RawAIR2A, type P2ARawAIR2A, type P2BRawAIR2A, type P3RawAIR2A } from "../src/lib/capability/engine/improvement-runtime/evaluate-air2a";
import { cellMembershipAIR2A, codeHashesAIR2A, preregistrationCoreAIR2A } from "../src/lib/capability/engine/improvement-runtime/prereg-air2a";
import { machineInventoryAR61 } from "../src/lib/capability/engine/agent-runtime/demo-ar61";
import { DEV_SPECS_AIR1, HELDOUT_SPECS_AIR1 } from "../src/lib/capability/engine/improvement-runtime/protocol-air1";
import { DEV_SPECS_AIR1A, HELDOUT_SPECS_AIR1A } from "../src/lib/capability/engine/improvement-runtime/protocol-air1a";
import { DEV_SPECS_AIR2, HELDOUT_SPECS_AIR2 } from "../src/lib/capability/engine/improvement-runtime/protocol-air2";

const root = join(import.meta.dirname, "..");
const git = (...args: string[]) => execFileSync("git", args, { cwd: root, encoding: "utf8", maxBuffer: 1 << 28 });
const log = (line: string) => console.log(`[${new Date().toISOString()}] ${line}`);
const arg = (name: string) => process.argv.find((a) => a.startsWith(`--${name}=`))?.slice(name.length + 3) ?? null;
const flag = (name: string) => process.argv.includes(`--${name}`);
const readJson = <T,>(path: string) => JSON.parse(readFileSync(path, "utf8")) as T;
const committedAtHead = (rel: string) => { try { return git("show", `HEAD:${rel}`) === readFileSync(join(root, rel), "utf8") && git("status", "--porcelain", "--", rel).trim() === ""; } catch { return false; } };
const hr = () => process.hrtime.bigint();
export const DURABLE_DIR_AIR2A = "/workspace/air2a-run-data";

type Variant = { name: "run" | "smoke"; dir: string; durable: string; p1Copy: string; journalB: string; journalA: string; suite: SuiteAIR1 };
const variantOf = (name: "run" | "smoke"): Variant => {
  const dir = name === "run" ? DURABLE_DIR_AIR2A : `${DURABLE_DIR_AIR2A}/smoke`;
  return { name, dir, durable: `${dir}/durable-self-air2a.json`, p1Copy: `${dir}/durable-self-air2a-p1.json`, journalB: `${dir}/journal-p2b.jsonl`, journalA: `${dir}/journal-p2a.jsonl`, suite: suiteAIR2A(name) };
};

function loadPrereg(): { text: string; hash: string } {
  const text = readFileSync(join(root, AIR2A_PREREG_PATH), "utf8");
  const body = JSON.parse(text) as Record<string, unknown>;
  const h = body.preregistrationHash as string;
  delete body.preregistrationHash;
  if (seal(body, "preregistrationHash").hash !== h) throw new Error("the AIR-2A preregistration does not re-hash");
  const core = preregistrationCoreAIR2A(root) as Record<string, unknown>;
  for (const [k, v] of Object.entries(core)) if (stableJson(v) !== stableJson(body[k])) throw new Error(`the AIR-2A preregistration field ${k} differs from the code`);
  return { text, hash: h };
}

const startEvidence = (phase: string) => ({ phase, pid: process.pid, ppid: process.ppid, startedAt: new Date().toISOString(), envKeys: Object.keys(process.env).sort(), tmpdir: process.env.TMPDIR ?? null, liveWorkers: liveWorkersAR5(), spawnedWorkers: spawnedWorkersAR5(), argv: process.argv.slice(2) });
const envKeyOf = (b: BackendAIR2A, fp: ReturnType<typeof envFingerprintAIR2A>): EnvKeyAIR2A => ({ machineSha256: fp.fields.machineSha256 as string, backend: b.id, cpus: b.cpus, cpusAllowedList: fp.fields.cpusAllowedList as string });
type Evidence = { rule: string; J: Record<string, number | null>; shapes: CellShapeAIR1A[]; model: CostModelAIR1A; transfer: { import: SourceImportAIR2A; table: ReturnType<typeof transferTableAIR2A>; envKey: EnvKeyAIR2A; running: ReturnType<typeof runningAdapterAIR2A> }; coldTable: { rows: unknown[]; sha256: string }; envFingerprint: { sha256: string; fields: Record<string, unknown> } };
const devJ = (trials: readonly TrialAIR2A[], arm: string, extra = 0) => { const ts = trials.filter((t) => t.stage === "measured" && t.arm === arm); const n = ts.filter((t) => t.verified).length; return n ? (ts.reduce((s, t) => s + t.cost, 0) + extra) / n : null; };

async function child(phase: "p1" | "p2b" | "p2a" | "p3") {
  const start = startEvidence(phase);
  const v = variantOf((arg("variant") ?? "run") as Variant["name"]);
  const preregistrationHash = process.env.AIR2A_PREREG_HASH;
  if (!preregistrationHash) throw new Error("AIR2A_PREREG_HASH missing");
  const out = join(v.dir, `${phase}-raw.json`);
  const startedAt = new Date().toISOString();
  const codeSha = adapterCodeSha256AIR1(root);
  const runAd = runningAdapterAIR2A(codeSha);
  const references: Record<string, string> = {};
  const contracts: Record<string, string> = {};

  if (phase === "p2a") {
    const B = BACKEND_A_AIR2A;
    const envStart = assertEnvironmentAIR2A(B);
    const fpEnv = envFingerprintAIR2A(B);
    const fp = fingerprintAIR1();
    const pre1a = sourcePreregistrationAIR2A(root);
    const tl = hr();
    const loaded = loadDurableAIR1(join(root, SOURCE_DURABLE_PATH_AIR2A), { preregistrationHash: pre1a.hash ?? "", fingerprintSha256: fp.sha256, requireFrozen: true });
    const k = loaded.knowledge;
    const ev = k?.defaultEvidence as unknown as { shapes: CellShapeAIR1A[] } | undefined;
    const model = k && ev ? fitCostModelAIR1A(k.cells, ev.shapes) : null;
    const loadNs = Number(hr() - tl);
    const runningA: ReuseContextAIR1 = { fingerprintSha256: fp.sha256, preregistrationHash: pre1a.hash ?? "", adapterId: computeAdapterAIR1.id, adapterVersion: computeAdapterAIR1.version, adapterCodeSha256: codeSha };
    const decider = air1aDeciderAIR2A("air1a", k?.cells ?? [], model, k?.context ?? null, runningA, k?.defaultStrategy ?? "inline");
    const records: RunRecordAIR1[] = [];
    const hctx: HeldContextAIR2A = { pid: process.pid, proc: "p2a", preregistrationHash, adapterCodeSha256: codeSha, records };
    startJournalAIR1A(v.journalA);
    let prev = "genesis";
    const seg = await runSegmentAIR2A({
      backend: B, proc: "p2a", suite: v.suite, segment: "held-out", arms: ARMS_A_AIR2A, records, log, references, contracts, preregistrationHash, adapterCodeSha256: codeSha,
      cycle: (arm, p, r, stage) => (arm === "air1a" ? heldAdaptiveCycleAIR2A(B, hctx, decider, "held-out", r, stage, p) : fixedTrialAIR2A(B, "p2a", "held-out", r, stage, p, arm)),
      persist: (round, recs) => { const a = appendJournalAIR1A(v.journalA, prev, round, recs); prev = a.hash; return { bytes: a.bytes, hash: a.hash, records: recs.length }; },
    });
    const journal = { ...verifyJournalAIR1A(readFileSync(v.journalA, "utf8")), expectedHead: prev };
    const raw: P2ARawAIR2A & Record<string, unknown> = { start, startedAt, endedAt: new Date().toISOString(), envFingerprint: fpEnv, envStart, envEnd: assertEnvironmentAIR2A(B), trials: seg.trials, rounds: seg.rounds, contracts, references, load: { ns: loadNs, cost: (loadNs * B.price(1)) / 1e9, accepted: loaded.accepted, knowledgeSha256: k?.sha256 ?? null, modelSha256: model?.sha256 ?? null, defaultStrategy: k?.defaultStrategy ?? null, sourcePreregistrationHash: pre1a.hash }, journal, liveWorkersAfter: liveWorkersAR5(), spawnedWorkers: spawnedWorkersAR5() };
    writeFileSync(out, JSON.stringify(raw));
    log(`P2-A done: ${seg.trials.length} trials, journal ${journal.ok}`);
    return;
  }

  // Environment B phases
  const B = BACKEND_B_AIR2A;
  const envStart = assertEnvironmentAIR2A(B);
  const fpB = envFingerprintAIR2A(B);
  const envKey = envKeyOf(B, fpB);
  const running: ReuseContextAIR1 = { fingerprintSha256: fpB.sha256, preregistrationHash, adapterId: computeAdapterAIR1.id, adapterVersion: computeAdapterAIR1.version, adapterCodeSha256: codeSha };
  const expected = { preregistrationHash, fingerprintSha256: fpB.sha256, requireFrozen: true };
  let generation = 0;

  if (phase === "p1") {
    const ti = hr();
    const imp = importSourceAIR2A(root);
    const importNs = Number(hr() - ti);
    log(`P1 import: accepted ${imp.accepted} ${imp.reasons.join("; ")}, ${imp.cells.length} Environment A cells, digest ${imp.digest.slice(0, 12)}, ${(importNs / 1e6).toFixed(1)} ms`);
    const ctx: ColdDevContextAIR2A = { pid: process.pid, preregistrationHash, running, graph: new RuntimeExperienceGraphAIR1(), records: [] };
    const persist = (round: number) => {
      const knowledge = sealKnowledgeAIR1(knowledgeAIR1(ctx.graph.snapshot(), null, null, false, running));
      generation += 1;
      const r = persistDurableAIR1(v.durable, buildDurableAIR1({ preregistrationHash, generation, writer: { phase: "p1", pid: process.pid, round }, knowledge, records: ctx.records, fingerprint: fpB }), DURABLE_DIR_AIR2A);
      return { bytes: r.bytes, hash: r.fileSha256, records: ctx.records.length };
    };
    const seg = await runSegmentAIR2A({
      backend: B, proc: "p1", suite: v.suite, segment: "development", arms: DEV_ARMS_B_AIR2A, records: ctx.records, log, references, contracts, preregistrationHash, adapterCodeSha256: codeSha,
      cycle: (arm, p, r, stage) => (arm === "cold" ? coldDevCycleAIR2A(B, ctx, r, stage, p) : fixedTrialAIR2A(B, "p1", "development", r, stage, p, arm)),
      persist: (round) => persist(round),
    });
    // Freeze (charged to C_memory of both adaptive arms) and the transfer table (charged to C_transfer).
    const tf = hr();
    const J: Record<string, number | null> = {};
    for (const a of FIXED_STRATEGIES_AIR2A) J[a] = devJ(seg.trials, a);
    const persists = seg.rounds.filter((r) => r.stage === "measured").reduce((s, r) => s + (r.persist?.cost ?? 0), 0);
    J.cold = devJ(seg.trials, "cold", persists);
    let def: string = FIXED_STRATEGIES_AIR2A[0];
    for (const a of FIXED_STRATEGIES_AIR2A) if ((J[a] ?? Infinity) < (J[def] ?? Infinity)) def = a;
    const cells = ctx.graph.snapshot();
    const shapes = cellShapesAIR1A(v.suite.devSpecs);
    const model = fitCostModelAIR1A(cells, shapes);
    const coldTable = decisionTableAIR1A(v.suite.heldSpecs, cells, model, running, running, def);
    const freezePart1 = Number(hr() - tf);
    const tt = hr();
    const table = transferTableAIR2A(v.suite.heldSpecs, imp, runAd, { backend: B, env: envKey }, def);
    const tableNs = Number(hr() - tt);
    const tf2 = hr();
    const evidence: Evidence = { rule: "lowest Environment B development J among the fixed strategies", J, shapes, model, transfer: { import: imp, table, envKey, running: runAd }, coldTable, envFingerprint: fpB };
    const frozen = sealKnowledgeAIR1(knowledgeAIR1(cells, def, evidence as unknown as Record<string, unknown>, true, running));
    generation += 1;
    const fr = persistDurableAIR1(v.durable, buildDurableAIR1({ preregistrationHash, generation, writer: { phase: "p1:freeze", pid: process.pid, round: -1 }, knowledge: frozen, records: ctx.records, fingerprint: fpB }), DURABLE_DIR_AIR2A);
    const freezeNs = freezePart1 + Number(hr() - tf2);
    log(`P1 freeze: default ${def} (dev J ${JSON.stringify(J)}), ${cells.length} cells (${cells.filter((c) => c.status === "retained").length} retained), transfer table ${table.rows.filter((r) => r.action === "TRANSFER").length} TRANSFER / ${table.rows.filter((r) => r.action === "REFUSE").length} REFUSE, knowledge ${frozen.sha256.slice(0, 12)}`);
    const raw: P1RawAIR2A & Record<string, unknown> = { start, startedAt, endedAt: new Date().toISOString(), inventory: machineInventoryAR61(), envFingerprint: fpB, envKey, running, envStart, envEnd: assertEnvironmentAIR2A(B), trials: seg.trials, rounds: seg.rounds, contracts, references, import: { ns: importNs, cost: (importNs * B.price(1)) / 1e9, digest: imp.digest, accepted: imp.accepted, reasons: imp.reasons, sourceSha256: imp.sourceSha256, knowledgeSha256: imp.knowledgeSha256 }, freeze: { ns: freezeNs, cost: (freezeNs * B.price(1)) / 1e9, tableNs, tableCost: (tableNs * B.price(1)) / 1e9, knowledgeSha256: frozen.sha256, transferTableSha256: table.sha256, coldTableSha256: coldTable.sha256, modelSha256: model.sha256, defaultStrategy: def, devJ: J, fileSha256: fr.fileSha256, bytes: fr.bytes, generation, cells: cells.length, transferRows: table.rows, coldRows: coldTable.rows }, liveWorkersAfter: liveWorkersAR5(), spawnedWorkers: spawnedWorkersAR5() };
    writeFileSync(out, JSON.stringify(raw));
    return;
  }

  const fromKnowledge = (k: KnowledgeAIR1) => { const ev = k.defaultEvidence as unknown as Evidence; const model = fitCostModelAIR1A(k.cells, ev.shapes); return { ev, model }; };

  if (phase === "p3") {
    const loads = [loadDurableAIR1(v.p1Copy, expected), loadDurableAIR1(v.p1Copy, expected)];
    const derived = loads.map((l) => {
      const k = l.knowledge;
      if (!k) return { accepted: l.accepted, knowledgeSha256: null, transferSha256: null, coldSha256: null, reimportDigest: null, storedImportDigest: null };
      const { ev, model } = fromKnowledge(k);
      const table = transferTableAIR2A(v.suite.heldSpecs, ev.transfer.import, runAd, { backend: B, env: envKey }, k.defaultStrategy!);
      const cold = decisionTableAIR1A(v.suite.heldSpecs, k.cells, model, k.context, running, k.defaultStrategy!);
      return { accepted: l.accepted, knowledgeSha256: k.sha256, modelSha256: model.sha256, transferSha256: table.sha256, coldSha256: cold.sha256, reimportDigest: importSourceAIR2A(root).digest, storedImportDigest: ev.transfer.import.digest, fileSha256: l.fileSha256 };
    });
    const identicalLoads = stableJson(derived[0]) === stableJson(derived[1]);
    log(`P3 reproduce: identical ${identicalLoads}, transfer ${derived[0]!.transferSha256?.slice(0, 12)}, cold ${derived[0]!.coldSha256?.slice(0, 12)}`);
    const raw: P3RawAIR2A & Record<string, unknown> = { start, startedAt, endedAt: new Date().toISOString(), envFingerprint: fpB, envStart, loads: derived, identicalLoads };
    writeFileSync(out, JSON.stringify(raw));
    return;
  }

  // P2-B: loads ONLY the durable file.
  const tl = hr();
  const loaded = loadDurableAIR1(v.durable, expected);
  const k = loaded.knowledge;
  if (!k || !loaded.file) throw new Error(`P2-B: durable knowledge not accepted: ${loaded.rejections.map((r) => r.reason).join("; ")}`);
  const { ev, model } = fromKnowledge(k);
  const imp = ev.transfer.import;
  const def = k.defaultStrategy!;
  const loadNs = Number(hr() - tl);
  const revoked = new Set<string>();
  const revokedDuringHeld: string[] = [];
  const tDecider = transferDeciderAIR2A(imp, runAd, { backend: B, env: envKey }, def, revoked);
  const cDecider = air1aDeciderAIR2A("cold", k.cells, model, k.context, running, def);
  const records: RunRecordAIR1[] = [...loaded.records];
  const hctx: HeldContextAIR2A = { pid: process.pid, proc: "p2b", preregistrationHash, adapterCodeSha256: codeSha, records, onUnverified: (arm, cellKey) => { if (arm === "transfer" && cellKey) { revoked.add(cellKey); revokedDuringHeld.push(cellKey); } } };
  startJournalAIR1A(v.journalB);
  let prev = "genesis";
  generation = loaded.file.generation;
  const seg = await runSegmentAIR2A({
    backend: B, proc: "p2b", suite: v.suite, segment: "held-out", arms: ARMS_B_AIR2A, records, log, references, contracts, preregistrationHash, adapterCodeSha256: codeSha,
    cycle: (arm, p, r, stage) => (arm === "transfer" ? heldAdaptiveCycleAIR2A(B, hctx, tDecider, "held-out", r, stage, p) : arm === "cold" ? heldAdaptiveCycleAIR2A(B, hctx, cDecider, "held-out", r, stage, p) : fixedTrialAIR2A(B, "p2b", "held-out", r, stage, p, arm)),
    persist: (round, recs) => { const a = appendJournalAIR1A(v.journalB, prev, round, recs); prev = a.hash; return { bytes: a.bytes, hash: a.hash, records: recs.length }; },
  });
  const tw = hr();
  generation += 1;
  persistDurableAIR1(v.durable, buildDurableAIR1({ preregistrationHash, generation, writer: { phase: "p2b:final", pid: process.pid, round: -1 }, knowledge: loaded.file.knowledge, records, fingerprint: loaded.file.fingerprint }), DURABLE_DIR_AIR2A);
  const finalNs = Number(hr() - tw);
  const tTable = transferTableAIR2A(v.suite.heldSpecs, imp, runAd, { backend: B, env: envKey }, def);
  const cTable = decisionTableAIR1A(v.suite.heldSpecs, k.cells, model, k.context, running, def);
  const mismatches: string[] = [];
  for (const row of tTable.rows) { const d = tDecider.decisions.get(row.job); if (!d || d.action !== row.action || d.strategy !== row.strategy) mismatches.push(`transfer ${row.job}`); }
  for (const row of cTable.rows) { const t = seg.trials.find((x) => x.arm === "cold" && x.job === row.job); if (!t || t.strategy !== row.strategy || t.decision?.action !== row.action) mismatches.push(`cold ${row.job}`); }
  const journal = { ...verifyJournalAIR1A(readFileSync(v.journalB, "utf8")), expectedHead: prev };
  const fpA = envFingerprintAIR2A(BACKEND_A_AIR2A);
  const envAFields = { ...fpA.fields, cpusAllowedList: BACKEND_A_AIR2A.affinity, availableParallelism: BACKEND_A_AIR2A.cpus };
  const envAFingerprintSha256 = sha256Text(stableJson(envAFields));
  const probes = await runProbesAIR2A({ root, heldSpecs: v.suite.heldSpecs, imp, running: runAd, envB: envKey, defaultStrategy: def, envAFingerprintSha256, durablePath: v.p1Copy, durableDir: v.dir, preregistrationHash, journalPath: v.journalB, ctx: hctx, sourcePrereg: sourcePreregistrationAIR2A(root), expectedSourceSha256: expectedSourceShaAIR2A(root) });
  log(`P2-B probes: ${probes.probes.filter((p) => p.pass).length}/${probes.probes.length} pass${probes.probes.filter((p) => !p.pass).map((p) => ` FAIL ${p.id}: ${p.observed}`).join("")}`);
  const raw: P2BRawAIR2A & Record<string, unknown> = {
    start, startedAt, endedAt: new Date().toISOString(), envFingerprint: fpB, envStart, envEnd: assertEnvironmentAIR2A(B), envKey, running: runAd, trials: seg.trials, rounds: seg.rounds, contracts, references,
    load: { ns: loadNs, cost: (loadNs * B.price(1)) / 1e9, accepted: loaded.accepted, knowledgeSha256: k.sha256, transferTableSha256: ev.transfer.table.sha256, modelSha256: model.sha256, storedModelSha256: ev.model.sha256, defaultStrategy: def },
    finalWrite: { ns: finalNs, cost: (finalNs * B.price(1)) / 1e9 }, storedImport: imp,
    tables: { transferSha256: tTable.sha256, coldSha256: cTable.sha256, transferMatchesStored: tTable.sha256 === ev.transfer.table.sha256, coldMatchesP1: cTable.sha256 === ev.coldTable.sha256 },
    mismatches, journal, probes: probes.probes, probeTrials: probes.trials, revokedDuringHeld, liveWorkersAfter: liveWorkersAR5(), spawnedWorkers: spawnedWorkersAR5(),
  };
  writeFileSync(out, JSON.stringify(raw));
}

// ---------------------------------------------------------------------------
// Launcher

type Launch = { phase: string; command: string[]; envKeys: string[]; exitCode: number | null; signal: string | null; spawnedAt: string; exitedAt: string; launcherPid: number; childPid: number; childAliveAfterExit: boolean; tmpRemoved: boolean };
function spawnChild(v: Variant, phase: "p1" | "p2b" | "p2a" | "p3", hash: string): { launch: Launch; raw: Record<string, unknown> } {
  mkdirSync(v.dir, { recursive: true });
  const rawPath = join(v.dir, `${phase}-raw.json`);
  if (existsSync(rawPath)) rmSync(rawPath);
  const tmpdir = mkdtempSync(join(v.dir, `tmp-${phase}-`));
  const childEnv: Record<string, string> = { PATH: process.env.PATH ?? "/usr/bin:/bin", HOME: process.env.HOME ?? "/tmp", TMPDIR: tmpdir, TSX_TSCONFIG_PATH: "./tsconfig.json", AIR2A_PREREG_HASH: hash };
  const node = [process.execPath, ...process.execArgv, "scripts/improvement-runtime-air2a.ts", `--child=${phase}`, `--variant=${v.name}`];
  const command = phase === "p2a" ? node : ["taskset", "-c", ENV_B_TASKSET_AIR2A, ...node];
  const spawnedAt = new Date().toISOString();
  log(`spawning ${phase} (${phase === "p2a" ? "Environment A, whole machine" : `Environment B, taskset -c ${ENV_B_TASKSET_AIR2A}`}): fresh process, cleared environment`);
  const res = spawnSync(command[0]!, command.slice(1), { cwd: root, env: childEnv as NodeJS.ProcessEnv, stdio: "inherit" as const });
  const exitedAt = new Date().toISOString();
  if (res.status !== 0) throw new Error(`${phase} exited with ${res.status} ${res.signal ?? ""}`);
  const raw = readJson<Record<string, unknown>>(rawPath);
  const childPid = (raw.start as { pid: number }).pid;
  let alive: boolean;
  try { process.kill(childPid, 0); alive = true; } catch { alive = false; }
  rmSync(tmpdir, { recursive: true, force: true });
  const launch: Launch = { phase, command: command.map((c) => c.replace(/\/home\/box\/\.npm\/_npx\/[0-9a-f]+/, "<npx-cache>")), envKeys: Object.keys(childEnv).sort(), exitCode: res.status, signal: res.signal, spawnedAt, exitedAt, launcherPid: process.pid, childPid, childAliveAfterExit: alive, tmpRemoved: !existsSync(tmpdir) };
  writeFileSync(join(v.dir, `${phase}-launch.json`), JSON.stringify(launch));
  return { launch, raw };
}
const rawOrNull = (v: Variant, phase: string) => { const p = join(v.dir, `${phase}-raw.json`); const l = join(v.dir, `${phase}-launch.json`); return existsSync(p) && existsSync(l) ? { launch: readJson<Launch>(l), raw: readJson<Record<string, unknown>>(p) } : null; };

function air1aAcquisitionCost(): number {
  const e = readJson<{ evaluation: { development: { learningOverhead: number }; exploration: { total: number } } }>(join(root, "fixtures/capability/air-1a.json")).evaluation;
  return e.development.learningOverhead + e.exploration.total;
}

export function evaluateRawAIR2A(v: Variant, p1: Record<string, unknown>, p2b: Record<string, unknown>, p2a: Record<string, unknown>, p3: Record<string, unknown>): EvaluationAIR2A {
  const heldParams: Record<string, JobParamsAR5> = Object.fromEntries(v.suite.heldSpecs.map((s) => [s.id, s.params]));
  return evaluateAIR2A({ p1: p1 as unknown as P1RawAIR2A, p2b: p2b as unknown as P2BRawAIR2A, p2a: p2a as unknown as P2ARawAIR2A, p3: p3 as unknown as P3RawAIR2A, heldJobIds: v.suite.heldSpecs.map((s) => s.id), devJobIds: v.suite.devSpecs.map((s) => s.id), heldParams, air1aAcquisitionCost: air1aAcquisitionCost(), durableProbesPass: true });
}

const f = (x: number | null | undefined, d = 6) => (x === null || x === undefined ? "n/a" : x.toFixed(d));
function summary(e: EvaluationAIR2A): string {
  const L: string[] = [];
  L.push(`VERDICT ${e.verdict} (${e.reason}); gates ${JSON.stringify(e.gates)}`);
  L.push(`Env B: baseline (dev-selected) ${e.baseline}; J transfer ${f(e.envB.jTransfer)} vs ${f(e.envB.jBaseline)}; ΔJ ${f(e.envB.deltaJ)} (${(e.envB.relative * 100).toFixed(2)}%) CI [${f(e.envB.ci[0])}, ${f(e.envB.ci[1])}] margin ${e.envB.marginOk}`);
  for (const [a, t] of Object.entries(e.envB.arms)) L.push(`  B ${a}: J ${f(t.J)} total ${t.total.toFixed(4)} (exec ${t.execution.toFixed(4)} plan ${t.planning.toFixed(4)} ver ${t.verification.toFixed(4)} mem ${t.memory.toFixed(4)} learn ${t.learning.toFixed(4)} transfer ${t.transfer.toFixed(6)}) N ${t.nVerified}/${t.nOutcomes} thr ${f(t.throughput, 2)}/s core-s/outcome ${f(t.coreSecondsPerVerified, 4)}`);
  L.push(`  strongest held-out fixed ${e.disclosure.strongestHeldOut} ΔJ ${f(e.disclosure.deltaJ)} CI [${f(e.disclosure.ci[0])}, ${f(e.disclosure.ci[1])}]; transfer value vs cold ΔJ ${f(e.transferValue.deltaJ)} CI [${f(e.transferValue.ci[0])}, ${f(e.transferValue.ci[1])}]`);
  for (const [a, t] of Object.entries(e.envA.arms)) L.push(`  A ${a}: J ${f(t.J)} total ${t.total.toFixed(4)} N ${t.nVerified}/${t.nOutcomes}`);
  L.push(`dev: ${JSON.stringify(Object.fromEntries(Object.entries(e.development.arms).map(([a, t]) => [a, t.J])))} coldLearning ${f(e.development.coldLearning, 4)}; decisions ${JSON.stringify(e.decisions)}; noise ${JSON.stringify(e.noise)}; probes ${e.probes.pass}/${e.probes.total}; reliability ${JSON.stringify(e.reliability)}`);
  L.push(`g1 ${JSON.stringify(e.g1)} g2 ${JSON.stringify(e.g2)} g3 ${JSON.stringify(e.g3)} g4 ${JSON.stringify(e.g4)}`);
  L.push(`per job: ${Object.entries(e.perJob).map(([j, x]) => `${j} ${x.transferAction}->${x.transferStrategy}(${x.transferWorkers}w) cold ${x.coldAction}->${x.coldStrategy} bestB ${x.bestFixedB} bestA ${x.bestFixedA}`).join("; ")}`);
  return L.join("\n");
}

async function drive(v: Variant, hash: string, commit: boolean, resume: boolean) {
  if (!resume) { rmSync(v.dir, { recursive: true, force: true }); mkdirSync(v.dir, { recursive: true }); }
  const sealCommit = commit ? git("log", "-1", "--format=%H", "--", AIR2A_PREREG_PATH).trim() : git("rev-parse", "HEAD").trim();
  // P1
  let a = rawOrNull(v, "p1");
  if (!a) a = spawnChild(v, "p1", hash);
  else log("resume: P1 raw exists; not re-run");
  if (!existsSync(v.p1Copy)) copyFileSync(v.durable, v.p1Copy);
  let p1Commit = sealCommit;
  if (commit) {
    if (!committedAtHead(AIR2A_P1_PATH)) {
      const p1Fixture = { milestone: "AIR-2A", artifact: "P1 raw run (Environment B, taskset 0-3: import of Environment A's knowledge, development of the no-transfer control and the fixed arms, freeze, transfer table) and the durable snapshot", preregistrationHash: hash, seal_commit: sealCommit, launch: a.launch, ...a.raw, durable_snapshot: { path: AIR2A_DURABLE_P1_PATH, sha256: sha256Text(readFileSync(v.p1Copy, "utf8")) } };
      writeFileSync(join(root, AIR2A_P1_PATH), `${JSON.stringify(p1Fixture)}\n`);
      copyFileSync(v.p1Copy, join(root, AIR2A_DURABLE_P1_PATH));
      git("add", AIR2A_P1_PATH, AIR2A_DURABLE_P1_PATH);
      git("commit", "-m", "AIR-2A: P1 (Environment B: import, development, freeze, calibrated transfer table) fixture + durable snapshot (prefix 3234)");
      log(`P1 committed ${git("rev-parse", "HEAD").trim()}`);
    }
    p1Commit = git("log", "-1", "--format=%H", "--", AIR2A_P1_PATH).trim();
  }
  // P2-B
  let b = rawOrNull(v, "p2b");
  if (!b) { copyFileSync(v.p1Copy, v.durable); b = spawnChild(v, "p2b", hash); } else log("resume: P2-B raw exists; not re-run");
  let c = rawOrNull(v, "p2a");
  if (!c) c = spawnChild(v, "p2a", hash); else log("resume: P2-A raw exists; not re-run");
  let d = rawOrNull(v, "p3");
  if (!d) d = spawnChild(v, "p3", hash); else log("resume: P3 raw exists; not re-run");
  const e = evaluateRawAIR2A(v, a.raw, b.raw, c.raw, d.raw);
  return { a, b, c, d, e, sealCommit, p1Commit };
}

async function main() {
  const phase = arg("child");
  if (phase === "p1" || phase === "p2b" || phase === "p2a" || phase === "p3") { await child(phase); return; }
  if (flag("seal")) {
    if (existsSync(join(root, AIR2A_PREREG_PATH))) throw new Error("already sealed");
    const imp = importSourceAIR2A(root);
    if (!imp.accepted) throw new Error(`Environment A source not importable: ${imp.reasons.join("; ")}`);
    const keys = new Set(imp.cells.map((c) => c.key));
    for (const m of cellMembershipAIR2A().heldOut) if (keys.has(m.key) === m.unseen) throw new Error(`held-out ${m.id} (${m.key}) ${m.unseen ? "is declared unseen but matches" : "matches no"} Environment A cell`);
    for (const m of cellMembershipAIR2A().development) if (!keys.has(m.key)) throw new Error(`development ${m.id} (${m.key}) matches no Environment A cell`);
    const prior = new Set([...DEV_SPECS_AIR1, ...HELDOUT_SPECS_AIR1, ...DEV_SPECS_AIR1A, ...HELDOUT_SPECS_AIR1A, ...DEV_SPECS_AIR2, ...HELDOUT_SPECS_AIR2].map((x) => stableJson(x.params)));
    const reused = [...DEV_SPECS_AIR2A, ...HELDOUT_SPECS_AIR2A].filter((x) => prior.has(stableJson(x.params)));
    if (reused.length) throw new Error(`workload sizes not new: ${reused.map((x) => x.id).join(", ")}`);
    const runSuite = suiteAIR2A("run");
    const blocks = [...runSuite.dev.map((x) => [x, 3234]), ...runSuite.held.map((x) => [x, 3235]), [runSuite.orderSeed, 3236], ...BOOTSTRAP_SEEDS_AIR2A.map((x) => [x, 3236]), ...PROBE_SEEDS_AIR2A.map((x) => [x, 3236])] as [number, number][];
    if (blocks.some(([x, b]) => Math.floor(x / 10000) !== b)) throw new Error("a seed left its declared block");
    const body = { ...preregistrationCoreAIR2A(root), machine_at_seal: machineInventoryAR61(), sealed_at: new Date().toISOString() };
    const { text, hash } = seal(body as Record<string, unknown>, "preregistrationHash");
    writeFileSync(join(root, AIR2A_PREREG_PATH), text);
    log(`sealed ${AIR2A_PREREG_PATH}: preregistrationHash ${hash}, file sha256 ${sha256Text(text)}`);
    return;
  }
  if (flag("smoke")) {
    if (existsSync(join(root, AIR2A_PREREG_PATH))) throw new Error("smoke runs are pre-seal only");
    const v = variantOf("smoke");
    const hash = `smoke-${sha256Text(stableJson(preregistrationCoreAIR2A(root))).slice(0, 16)}`;
    const r = await drive(v, hash, false, false);
    const n = arg("n") ?? "1";
    writeFileSync(`/workspace/air2a-notes/smoke-${n}.json`, JSON.stringify({ at: new Date().toISOString(), evaluation: r.e, probes: (r.b.raw as unknown as P2BRawAIR2A).probes }, null, 1));
    log(`SMOKE (not a result)\n${summary(r.e)}`);
    return;
  }
  if (flag("drive") || flag("resume")) {
    const v = variantOf("run");
    const { text, hash } = loadPrereg();
    if (!committedAtHead(AIR2A_PREREG_PATH)) throw new Error("the preregistration must be committed before P1");
    const sealedCode = (JSON.parse(text) as { sealed_files: Record<string, string> }).sealed_files;
    if (stableJson(sealedCode) !== stableJson(codeHashesAIR2A(root))) throw new Error("sealed code changed since the seal");
    if (flag("drive") && (existsSync(join(root, AIR2A_P1_PATH)) || existsSync(v.dir))) throw new Error("P1 fixture or run directory already exists; refusing to re-run a sealed measurement (use --resume)");
    if (existsSync(join(root, AIR2A_FIXTURE_PATH))) throw new Error("the AIR-2A evaluation is already committed");
    const r = await drive(v, hash, true, flag("resume"));
    const fixture = { milestone: "AIR-2A", artifact: "P2-B (Environment B held-out, journal, probes), P2-A (Environment A held-out on the same instances), P3 (reproduction) and the evaluation", preregistrationHash: hash, seal_commit: r.sealCommit, p1_commit: r.p1Commit, launches: { p2b: r.b.launch, p2a: r.c.launch, p3: r.d.launch }, p2b: r.b.raw, p2a: r.c.raw, p3: r.d.raw, evaluation: r.e, durable_final: { path: AIR2A_DURABLE_FINAL_PATH, sha256: sha256Text(readFileSync(v.durable, "utf8")) } };
    writeFileSync(join(root, AIR2A_FIXTURE_PATH), `${JSON.stringify(fixture)}\n`);
    copyFileSync(v.durable, join(root, AIR2A_DURABLE_FINAL_PATH));
    git("add", AIR2A_FIXTURE_PATH, AIR2A_DURABLE_FINAL_PATH);
    git("commit", "-m", `AIR-2A: P2-B + P2-A held-out, P3 reproduction, evaluation (verdict ${r.e.verdict})`);
    log(`P2 committed ${git("rev-parse", "HEAD").trim()}\n${summary(r.e)}`);
    return;
  }
  throw new Error("mode: --smoke | --seal | --drive | --resume");
}

main().catch((error) => { console.error(error); process.exit(1); });
