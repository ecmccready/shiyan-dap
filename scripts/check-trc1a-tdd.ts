/**
 * check:trc1a-tdd — TRC-1 Amendment A architecture guarantees (lean .self() store, admission, restart, induced-depth
 * learning, E′ correctness at every depth). TDD establishes what the amended architecture guarantees; the sealed
 * experiment (check:trc1a) establishes whether it creates an economic advantage. Pure, deterministic, no timing.
 * Run: npm run check:trc1a-tdd
 */
import { mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { bigToMatTRC1, matEqTRC1, matHashTRC1, oracleProductTRC1, prngTRC1 } from "../src/lib/capability/engine/trc1/algebra-trc1";
import { WORKLOAD_CONTRACT_TRC1, learnTauTRC1, depthForTRC1, type EnvTRC1 } from "../src/lib/capability/engine/trc1/acvr-trc1";
import { generateTokensTRC1 } from "../src/lib/capability/engine/trc1/workloads-trc1";
import { runCompressedTRC1, runSelfTRC1 } from "../src/lib/capability/engine/trc1/arms-trc1";
import { SelfStoreTRC1 } from "../src/lib/capability/engine/trc1/self-trc1";
import {
  BOOTSTRAP_RESAMPLES_TRC1, DEPTH_REGRET_MAX_TRC1, DEV_STREAMS_TRC1, HELD_STREAMS_TRC1, MIN_RELATIVE_MARGIN_TRC1, SMOKE_DEV_STREAMS_TRC1, SMOKE_HELD_STREAMS_TRC1, SMOKE_UNSEEN_STREAMS_TRC1, TAU_GRID_TRC1, UNSEEN_STREAMS_TRC1,
  type StreamDeclTRC1,
} from "../src/lib/capability/engine/trc1/protocol-trc1";
import { SelfStoreTRC1A, admitTRC1A, recordChecksumTRC1A, valueOfHexTRC1A, verifyJournalTRC1A } from "../src/lib/capability/engine/trc1a/self-trc1a";
import { keyPassTRC1A, runSelfTRC1A } from "../src/lib/capability/engine/trc1a/arms-trc1a";
import { inducedDepthsTRC1A, learnTauInducedTRC1A } from "../src/lib/capability/engine/trc1a/learn-trc1a";
import {
  DEV_STREAMS_TRC1A, HELD_STREAMS_TRC1A, SMOKE_DEV_STREAMS_TRC1A, SMOKE_HELD_STREAMS_TRC1A, SMOKE_UNSEEN_STREAMS_TRC1A, TAKEN_NUMBERS_TRC1A_CHECK, TDD_SEED_BASE_TRC1A, UNCHANGED_FROM_TRC1, UNSEEN_STREAMS_TRC1A,
} from "../src/lib/capability/engine/trc1a/protocol-trc1a";

let failed = 0;
let passed = 0;
function check(name: string, ok: boolean, detail = "") {
  if (ok) { passed += 1; console.log(`PASS ${name}`); } else { failed += 1; console.log(`FAIL ${name}${detail ? ` :: ${detail.slice(0, 400)}` : ""}`); }
}
const throws = (f: () => unknown) => { try { f(); return false; } catch { return true; } };
const S = TDD_SEED_BASE_TRC1A; // 3249 block, consecutive untaken numbers (checked below)
const envA = { machineSha256: "a".repeat(64), backend: "A", cpus: 8, cpusAllowedList: "0-7" } as EnvTRC1;
const envB = { machineSha256: "a".repeat(64), backend: "B", cpus: 4, cpusAllowedList: "0-3" } as EnvTRC1;
const run = (env: EnvTRC1) => ({ env, contract: WORKLOAD_CONTRACT_TRC1 });
const dir = mkdtempSync(join(tmpdir(), "trc1a-tdd-"));
const oracle = (t: Uint8Array) => matHashTRC1(bigToMatTRC1(oracleProductTRC1(t)));

// ------------------------------------------------------------------ lean records
{
  const st = new SelfStoreTRC1A(envB);
  const v = Float64Array.from({ length: 16 }, (_, i) => (i * 7919 + 3) % 67108859);
  const rec = st.makeRecord("p".repeat(64), 2, v, true);
  check("record: frozen, value hex round-trips bit-exactly, checksum recomputes", Object.isFrozen(rec) && matEqTRC1(valueOfHexTRC1A(rec.valueHex), v) && recordChecksumTRC1A(rec) === rec.checksum);
  check("record: changing it in place throws (immutable)", throws(() => { (rec as { level: number }).level = 3; }));
  check("store: retains a verified record once; refuses a duplicate and an unverified record", st.put(rec) && !st.put(rec) && !st.put(st.makeRecord("q".repeat(64), 1, v, false)));
  check("store: refuses an unfrozen look-alike", !st.put({ ...rec, provenance: "r".repeat(64) }));
  check("admission: same environment -> REUSE with the exact value", (() => { const a = admitTRC1A(rec, rec.provenance, run(envB)); return a.action === "REUSE" && !!a.value && matEqTRC1(a.value, v); })());
  check("admission: other environment -> TRANSFER (AIR-2A rule)", admitTRC1A(rec, rec.provenance, run(envA)).action === "TRANSFER");
  const forged = Object.freeze({ ...rec, valueHex: rec.valueHex.replace(/^./, (c) => (c === "0" ? "1" : "0")) });
  const fa = admitTRC1A(forged, rec.provenance, run(envB));
  check("admission: an altered copy of an already-admitted record is re-checked and refused (A2)", fa.action === "COMPUTE" && fa.recomputedChecksum && fa.reasons.includes("A2 checksum"));
  check("admission: unfrozen look-alike refused (A2)", admitTRC1A({ ...rec }, rec.provenance, run(envB)).action === "COMPUTE");
  check("admission: provenance mismatch (A3), other contract (A4), unverified (A5), missing (A1) -> COMPUTE", [
    admitTRC1A(rec, "f".repeat(64), run(envB)), admitTRC1A(rec, rec.provenance, { env: envB, contract: { ...WORKLOAD_CONTRACT_TRC1, version: 2 } }),
    admitTRC1A(st.makeRecord(rec.provenance, 2, v, false), rec.provenance, run(envB)), admitTRC1A(undefined, rec.provenance, run(envB)),
  ].every((a) => a.action === "COMPUTE"));
  check("admission: a record whose environment was changed under its checksum is refused", admitTRC1A(Object.freeze({ ...rec, env: { ...envB, cpus: 99 } }), rec.provenance, run(envB)).action === "COMPUTE");
}

// ------------------------------------------------------------------ journal, restart, views
{
  const path = join(dir, "j.jsonl");
  const st = new SelfStoreTRC1A(envA);
  const r = prngTRC1(S);
  for (let b = 0; b < 4; b += 1) { for (let i = 0; i < 3; i += 1) st.put(st.makeRecord(`${b}${i}`.padEnd(64, "0"), 1, Float64Array.from({ length: 16 }, () => r() % 67108859), true)); st.persist(path, `b${b}`); }
  const text = readFileSync(path, "utf8");
  const lines = text.trim().split("\n");
  const v = verifyJournalTRC1A(text);
  check("journal: verifies; 4 batches, 12 records, head = live head", v.ok && v.batches === 4 && v.records.length === 12 && v.head === st.head);
  check("journal: a dropped batch, swapped batches, a tampered value and a record dropped from a batch are all refused", [
    [lines[0], ...lines.slice(2)], [lines[1], lines[0], ...lines.slice(2)],
    lines.map((l, i) => (i === 2 ? l.replace(/("records":\[\["[0-9a-f]{64}",\d+,")([0-9a-f])/, (_m, p: string, c: string) => `${p}${c === "0" ? "1" : "0"}`) : l)),
    lines.map((l, i) => (i === 1 ? l.replace(/"records":\[\[[^\]]+\],/, '"records":[') : l)),
  ].every((ls) => !verifyJournalTRC1A(ls.join("\n")).ok));
  const lo = SelfStoreTRC1A.load(path, envB);
  check("restart: load keeps every record with its source environment (-> TRANSFER in Environment B)", lo.ok && lo.records === 12 && lo.store.entries().every((x) => admitTRC1A(x, x.provenance, run(envB)).action === "TRANSFER"));
  const vw = lo.store.view();
  lo.store.put(lo.store.makeRecord("z".repeat(64), 1, new Float64Array(16).fill(1), true));
  check("view: sees only records retained before the snapshot; writes stay in the view", vw.get("z".repeat(64)) === undefined && vw.put(vw.makeRecord("y".repeat(64), 1, new Float64Array(16).fill(2), true)) && lo.store.get("y".repeat(64)) === undefined);
}

// ------------------------------------------------------------------ E′ correctness and structure
{
  const t = generateTokensTRC1({ family: "mutsubst", L: 5, k: 6, mu: 0.02, seed: S + 1, ruleSeed: S + 2 });
  const o = oracle(t);
  const st = new SelfStoreTRC1A(envB);
  const okAll = Array.from({ length: 6 }, (_, d) => {
    const a = runSelfTRC1A(t, { kind: "fixed", depth: d }, { store: st.view(), env: envB, rng: prngTRC1(S + 3), journalPath: join(dir, `e${d}.jsonl`), label: `d${d}` });
    const b = runSelfTRC1(t, { kind: "fixed", depth: d }, { store: new SelfStoreTRC1(envB).view(), env: envB, rng: prngTRC1(S + 3), journalPath: join(dir, `o${d}.jsonl`), label: `d${d}` });
    return a.ledger.valueSha256 === o && a.ledger.reconstructed === true && a.ledger.merkleRoot === b.ledger.merkleRoot && a.ledger.depth === d && a.ledger.selfChecks.run === a.ledger.actions.COMPUTE && a.ledger.selfChecks.failed === 0;
  });
  check("E′@d: equals the oracle at every depth 0..L, reconstructs, same Merkle root as TRC-1's E@d, every computed unit verified", okAll.every(Boolean), JSON.stringify(okAll));
  const ws = [0, 1, 2, 3].map((i) => generateTokensTRC1({ family: (["subst", "iid", "periodic", "markov"] as const)[i]!, L: 5, k: 8, period: 23, stay: 0.9, seed: S + 4 + i, ruleSeed: S + 9 }));
  check("E′(tau) and D(tau) pick the same online depth (same front end and rule)", TAU_GRID_TRC1.slice(1, -1).every((tau) => ws.every((w) => runSelfTRC1A(w, tau, { store: new SelfStoreTRC1A(envB), env: envB, rng: prngTRC1(1), journalPath: join(dir, "x.jsonl"), label: "x" }).ledger.depth === runCompressedTRC1(w, { kind: "tau", tau }).ledger.depth)));
  const path = join(dir, "e.jsonl");
  const live = new SelfStoreTRC1A(envA);
  const first = runSelfTRC1A(t, 0.5, { store: live, env: envA, rng: prngTRC1(S + 5), journalPath: path, label: "w1" });
  const again = runSelfTRC1A(t, 0.5, { store: live, env: envA, rng: prngTRC1(S + 5), journalPath: path, label: "w2" });
  check("E′: a repeated workload is answered from retained verified units (no COMPUTE), same value", again.ledger.actions.COMPUTE === 0 && again.ledger.actions.REUSE > 0 && again.ledger.valueSha256 === first.ledger.valueSha256 && first.ledger.valueSha256 === o);
  const re = SelfStoreTRC1A.load(path, envB);
  const moved = runSelfTRC1A(t, 0.5, { store: re.store, env: envB, rng: prngTRC1(S + 5), journalPath: path, label: "w3" });
  check("E′: after a restart in another environment the units TRANSFER and the value is unchanged", re.ok && moved.ledger.actions.TRANSFER > 0 && moved.ledger.actions.COMPUTE === 0 && moved.ledger.valueSha256 === o);
  const kp = keyPassTRC1A(t);
  const full = runSelfTRC1A(t, { kind: "fixed", depth: 5 }, { store: new SelfStoreTRC1A(envB), env: envB, rng: prngTRC1(1), journalPath: join(dir, "k.jsonl"), label: "k" });
  check("key pass: per-level duplicate ratios equal the full-depth front end's ratios", kp.ratios.length === 5 && kp.ratios.every((x, i) => Math.abs(x - full.ledger.ratios[i]!) < 1e-15));
}

// ------------------------------------------------------------------ M1 induced-depth learning
{
  const r = prngTRC1(S + 6);
  let same = 0;
  const N = 300;
  for (let c = 0; c < N; c += 1) {
    const sweeps = Array.from({ length: 1 + (r() % 6) }, (_, i) => {
      const L = 3 + (r() % 5);
      let x = 1;
      const ratios = Array.from({ length: L }, () => { x *= (r() % 1000) / 1000; return x; });
      const cost = Array.from({ length: L + 1 }, () => 1 + (r() % 1000) / 100);
      return { id: `w${i}`, L, ratios, cost };
    });
    const a = learnTauTRC1(sweeps.map((s) => ({ id: s.id, ratios: s.ratios, cost: s.cost })), TAU_GRID_TRC1);
    const b = learnTauInducedTRC1A(sweeps.map((s) => ({ id: s.id, L: s.L, ratios: s.ratios, measured: Object.fromEntries(inducedDepthsTRC1A(s.ratios, TAU_GRID_TRC1).map((d) => [d, s.cost[d]!])) })), TAU_GRID_TRC1);
    if (a.tau === b.tau && JSON.stringify(a.depths) === JSON.stringify(b.depths) && JSON.stringify(a.costs) === JSON.stringify(b.costs)) same += 1;
  }
  check(`M1: the induced-depth sweep selects exactly the full sweep's tau, depths and grid costs (${N} random cases)`, same === N, `${same}/${N}`);
  check("M1: an iid-like ratio sequence induces only depths 0 and L", JSON.stringify(inducedDepthsTRC1A([0.01, 0, 0, 0, 0], TAU_GRID_TRC1)) === JSON.stringify([0, 5]));
  check("M1: every induced depth is depthForTRC1 of some grid value", inducedDepthsTRC1A([0.99, 0.9, 0.5, 0.1], TAU_GRID_TRC1).every((d) => TAU_GRID_TRC1.some((tau) => depthForTRC1([0.99, 0.9, 0.5, 0.1], tau) === d)));
  check("M1: learning refuses if a needed sweep point was not measured", throws(() => learnTauInducedTRC1A([{ id: "w", L: 3, ratios: [0.9, 0.5, 0.1], measured: { 0: 1 } }], TAU_GRID_TRC1)));
}

// ------------------------------------------------------------------ protocol: unchanged thresholds, fresh seeds and parameters
{
  check("thresholds unchanged: margin 5%, 10,000 resamples, depth regret 10%, same tau grid, arms A-E, primary E, baseline candidates A and B", UNCHANGED_FROM_TRC1.minRelativeMargin === MIN_RELATIVE_MARGIN_TRC1 && MIN_RELATIVE_MARGIN_TRC1 === 0.05 && UNCHANGED_FROM_TRC1.bootstrapResamples === BOOTSTRAP_RESAMPLES_TRC1 && BOOTSTRAP_RESAMPLES_TRC1 === 10000 && UNCHANGED_FROM_TRC1.depthRegretMax === DEPTH_REGRET_MAX_TRC1 && DEPTH_REGRET_MAX_TRC1 === 0.1 && UNCHANGED_FROM_TRC1.tauGrid === TAU_GRID_TRC1 && UNCHANGED_FROM_TRC1.primaryArm === "E" && JSON.stringify(UNCHANGED_FROM_TRC1.baselineCandidates) === '["A","B"]');
  check("seeds: every declared seed is fresh and in its block", !throws(() => TAKEN_NUMBERS_TRC1A_CHECK()));
  const tuple = (s: StreamDeclTRC1) => JSON.stringify([s.family, s.L, s.k, s.mu ?? null, s.period ?? null, s.stay ?? null]);
  const old = new Set([...DEV_STREAMS_TRC1, ...HELD_STREAMS_TRC1, ...UNSEEN_STREAMS_TRC1, ...SMOKE_DEV_STREAMS_TRC1, ...SMOKE_HELD_STREAMS_TRC1, ...SMOKE_UNSEEN_STREAMS_TRC1].map(tuple));
  const mine = [...DEV_STREAMS_TRC1A, ...HELD_STREAMS_TRC1A, ...UNSEEN_STREAMS_TRC1A, ...SMOKE_DEV_STREAMS_TRC1A, ...SMOKE_HELD_STREAMS_TRC1A, ...SMOKE_UNSEEN_STREAMS_TRC1A];
  check("workload sizes: no amendment stream repeats a TRC-1 (family, L, k, parameter) tuple", mine.every((s) => !old.has(tuple(s))));
  const fam = (xs: readonly StreamDeclTRC1[]) => JSON.stringify(xs.map((s) => [s.family, s.L, s.count, s.unseen]));
  check("held-out and unseen streams keep TRC-1's families, sizes L and counts (44 workloads, 14 unseen)", fam(HELD_STREAMS_TRC1A) === fam(HELD_STREAMS_TRC1) && fam(UNSEEN_STREAMS_TRC1A) === fam(UNSEEN_STREAMS_TRC1));
}

rmSync(dir, { recursive: true, force: true });
console.log(`check:trc1a-tdd ${passed} passed, ${failed} failed`);
if (failed > 0) process.exit(1);
