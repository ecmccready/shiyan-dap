/**
 * check:trc1-acvr2b-tdd — Amendment B guarantees: M1 deferred-verification loader (format-compatible journal, chain and
 * batch-hash refusal at load, first-admission checksum, altered records never reused, sweep views never pre-pay the
 * primary's checks), M2 allocation-free unit check (same verdict and operation counts as five matVecTRC1 calls), E″b
 * equals #113's E″ on every deterministic output, reproducible across a restart, M3 collection available, probes,
 * protocol, seeds, pinned files and sealed-file wording. Deterministic.
 * Run: npm run check:trc1-acvr2b-tdd
 */
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { execFileSync } from "node:child_process";
import { OpsTRC1, MOD_TRC1, matVecTRC1, matEqTRC1, prngTRC1, generateTokensTRC1, type EnvTRC1, type MatTRC1 } from "../../src/engine/trc1";
import { promoteValuesTRC1 } from "../../src/engine/composition";
import { SelfStoreTRC1A, verifyJournalTRC1A } from "../../src/lib/capability/engine/trc1a/self-trc1a";
import { runACVR2 } from "../../src/engine/acvr2/engine-acvr2";
import { AMENDMENT_GATES_ACVR2 } from "../../src/engine/acvr2/protocol-acvr2";
import type { CostModelACVR2 } from "../../src/engine/memory/policy-memory";
import { StoreB, CheckMemoB, admitB, verifyChainDeferredB } from "../../src/lib/capability/engine/trc1b/store-b";
import { runACVR2B, verifyTetB } from "../../src/lib/capability/engine/trc1b/engine-b";
import { admissionAndSelfProbesB, deferredLoadProbesB } from "../../src/lib/capability/engine/trc1b/probes-b";
import { suiteB, TAKEN_NUMBERS_B_CHECK, THRESHOLDS_B, NEW_GATES_B, TDD_SEED_BASE_B, BASE_COMMIT_B } from "../../src/lib/capability/engine/trc1b/protocol-b";
import { pinnedFilesB, sealedFilesB } from "../../src/lib/capability/engine/trc1b/prereg-b";
import { CALIBRATION_REPS_B } from "../../src/lib/capability/engine/trc1b/workspace/learn-policy-b";
import { collectGarbageB } from "../../src/workbench/execution-b/executor-b";
import { sealedFilesACVR2 } from "../../src/engine/acvr2/prereg-acvr2";
import { WORKLOAD_CONTRACT_TRC1 } from "../../src/engine/trc1";

const root = join(import.meta.dirname, "..", "..");
let failed = 0, passed = 0;
function check(name: string, ok: boolean, detail = "") { if (ok) { passed += 1; console.log(`PASS ${name}`); } else { failed += 1; console.log(`FAIL ${name}${detail ? ` :: ${detail.slice(0, 400)}` : ""}`); } }
const tmp = mkdtempSync(join(tmpdir(), "acvr2b-tdd-"));
const envA = { machineSha256: "m", backend: "A", cpus: 8, cpusAllowedList: "0-7" } as EnvTRC1;
const envB = { machineSha256: "m", backend: "B", cpus: 4, cpusAllowedList: "0-3" } as EnvTRC1;
const S = TDD_SEED_BASE_B;
const model: CostModelACVR2 = { leafComputeNs: 2000, tetComputeNs: 2600, admitNs: 120, foldNs: 300, reconstructNsPerToken: 4, persistNsPerRecord: 400 };
const run = { env: envB, contract: WORKLOAD_CONTRACT_TRC1 };

// ---- M2: allocation-free unit check ----
{
  const rng = prngTRC1(S);
  const rm = (): MatTRC1 => Float64Array.from({ length: 16 }, () => rng() % MOD_TRC1);
  let same = true, opsSame = true, detects = true;
  for (let t = 0; t < 300; t += 1) {
    const k = [rm(), rm(), rm(), rm()] as const;
    const v = promoteValuesTRC1(k[0], k[1], k[2], k[3]).e03;
    const r = Float64Array.from({ length: 4 }, () => (rng() % (MOD_TRC1 - 1)) + 1);
    const o1 = new OpsTRC1(), o2 = new OpsTRC1();
    const ref = matEqTRC1(matVecTRC1(v, r, o1), matVecTRC1(k[0], matVecTRC1(k[1], matVecTRC1(k[2], matVecTRC1(k[3], r, o1), o1), o1), o1));
    const got = verifyTetB(v, k[0], k[1], k[2], k[3], r, o2);
    if (ref !== got || !got) same = false;
    if (JSON.stringify(o1.snapshot()) !== JSON.stringify(o2.snapshot())) opsSame = false;
    const bad = Float64Array.from(v); bad[(t % 16)] = (bad[t % 16]! + 1) % MOD_TRC1;
    if (verifyTetB(bad, k[0], k[1], k[2], k[3], r, new OpsTRC1())) detects = false;
  }
  check("M2: the allocation-free check gives the same verdict as five matVecTRC1 calls on 300 random units", same);
  check("M2: the allocation-free check counts exactly the same operations", opsSame);
  check("M2: the allocation-free check refuses a corrupted unit value", detects);
}

// ---- E″b equals #113's E″ on every deterministic output (fresh stores) ----
const gens = [{ family: "subst" as const, L: 6, k: 6 }, { family: "mutsubst" as const, L: 6, k: 7, mu: 0.03 }, { family: "iid" as const, L: 5, k: 9 }, { family: "periodic" as const, L: 6, k: 9, period: 23 }, { family: "markov" as const, L: 6, k: 8, stay: 0.9 }];
const toks = gens.map((g, i) => generateTokensTRC1({ ...g, seed: S + 1 + i, ruleSeed: S + 10 + i }));
{
  const sa = new SelfStoreTRC1A(envB), sb = new StoreB(envB);
  let eq = true; const diffs: string[] = [];
  toks.forEach((t, i) => {
    for (const plan of [0.5, { kind: "fixed" as const, depth: 2 }]) {
      const a = runACVR2(t, plan, { store: sa, env: envB, rng: prngTRC1(S + 100 + i), journalPath: join(tmp, "a.jsonl"), label: `w${i}`, policyId: "p", frozen: model, refined: model });
      const b = runACVR2B(t, plan, { store: sb, env: envB, rng: prngTRC1(S + 100 + i), journalPath: join(tmp, "b.jsonl"), label: `w${i}`, policyId: "p", frozen: model, refined: model });
      const ka = JSON.stringify([a.ledger.valueSha256, a.ledger.depth, a.ledger.actions, a.ledger.ops, a.ledger.merkleRoot, a.ledger.selfChecks, Object.values(a.ledger.decisions).map((x) => x.count)]);
      const kb = JSON.stringify([b.ledger.valueSha256, b.ledger.depth, b.ledger.actions, b.ledger.ops, b.ledger.merkleRoot, b.ledger.selfChecks, Object.values(b.ledger.decisions).map((x) => x.count)]);
      if (ka !== kb) { eq = false; diffs.push(`w${i}`); }
    }
  });
  check("E″b reproduces #113's E″ exactly (value, depth, actions, operation counts, Merkle root, checks, decisions) on 5 families x 2 plans", eq, diffs.join(","));
  check("the E″b journal is byte-identical to E″'s (same format, same records, same chain)", readFileSync(join(tmp, "a.jsonl"), "utf8") === readFileSync(join(tmp, "b.jsonl"), "utf8"));
  check("the E″b journal verifies in full with Amendment A's unchanged verifier", verifyJournalTRC1A(readFileSync(join(tmp, "b.jsonl"), "utf8")).ok);
}

// ---- M1: deferred loader ----
const jp = join(tmp, "b.jsonl");
{
  const l = StoreB.loadDeferred(jp, envB);
  const full = verifyJournalTRC1A(readFileSync(jp, "utf8"));
  check("M1: the deferred loader accepts the journal with the same records, batches and head as the full verifier", l.ok && l.records === new Set(full.records.map((r) => r.provenance)).size && l.batches === full.batches && l.head === full.head && l.deferred === l.records);
  {
    const lz = StoreB.loadDeferred(jp, envB);
    const order = verifyChainDeferredB(readFileSync(jp, "utf8")).records;
    const p0 = order.find((r) => r.level > 0)!.provenance;
    const vw = lz.store.view();
    const viaView = vw.get(p0)!;
    const viaBase = lz.store.get(p0)!;
    check("M1 lazy: loaded records stay journal tuples until requested; a view's request builds a view-private record and leaves the base store unchanged", lz.store.size === lz.records && viaView !== viaBase && viaView.checksum === viaBase.checksum && lz.store.get(p0) === viaBase && vw.get(p0) === viaView);
    const ent = lz.store.entries();
    check("M1 lazy: entries() materializes every record in journal order with the loader's insertion order", ent.length === lz.records && ent.every((r, i) => lz.store.addedAt(r.provenance) === i));
  }
  const rec = l.store.entries().find((r) => r.level > 0)!;
  const a1 = admitB(rec, rec.provenance, run, l.store.memo), a2 = admitB(rec, rec.provenance, run, l.store.memo);
  check("M1: a loaded record's first admission recomputes its checksum (deferred check) and later ones do not", a1.action === "REUSE" && a1.deferredCheck && !a1.recomputedChecksum && a2.action === "REUSE" && !a2.deferredCheck);
  const view = l.store.view();
  const r2 = l.store.entries().filter((r) => r.level > 0)[1]!;
  const av = admitB(r2, r2.provenance, run, view.memo);
  const ab = admitB(r2, r2.provenance, run, l.store.memo);
  check("M1: a sweep view's deferred check stays in the view (the primary still pays its own first check)", av.deferredCheck && ab.deferredCheck);
  const fresh = new StoreB(envB);
  const made = fresh.makeRecord("x".repeat(64), 1, new Float64Array(16).fill(3), true);
  const am = admitB(made, made.provenance, run, fresh.memo);
  check("M1: a record created in this process is admitted without a recheck", am.action === "REUSE" && !am.deferredCheck && !am.recomputedChecksum);
  const forged = Object.freeze({ ...made });
  const af = admitB(forged, made.provenance, run, fresh.memo);
  check("M1: a look-alike record object that is not from the loader or this process is rechecked as before (counted in ops)", af.recomputedChecksum && !af.deferredCheck && af.action === "REUSE");
  check("M1: an empty memo chain refuses nothing valid", new CheckMemoB().has(made) === false);
  const lines = readFileSync(jp, "utf8").trim().split("\n");
  check("M1: a dropped middle batch is refused at load", !verifyChainDeferredB([lines[0], ...lines.slice(2)].join("\n")).ok);
  check("M1: swapped batches are refused at load", !verifyChainDeferredB([lines[1], lines[0], ...lines.slice(2)].join("\n")).ok);
  const m1 = deferredLoadProbesB(jp, envB);
  check("M1 probes (N1) all pass on a real journal", m1.length === 5 && m1.every((p) => p.pass), m1.filter((p) => !p.pass).map((p) => p.name).join("; "));
}

// ---- restart reproduction: E″b after a deferred load equals E″b in one process ----
{
  const one = new StoreB(envB);
  const j1 = join(tmp, "one.jsonl"), j2 = join(tmp, "two.jsonl");
  const det = (t: Uint8Array, i: number, s: StoreB, j: string) => runACVR2B(t, 0.5, { store: s, env: envB, rng: prngTRC1(S + 300 + i), journalPath: j, label: `r${i}`, policyId: "p", frozen: model, refined: model });
  const k = (r: ReturnType<typeof det>) => JSON.stringify([r.ledger.valueSha256, r.ledger.actions, r.ledger.ops, r.ledger.merkleRoot, Object.values(r.ledger.decisions).map((x) => x.count)]);
  const a = toks.map((t, i) => k(det(t, i, one, j1)));
  let two = new StoreB(envB);
  const b: string[] = []; let deferredSeen = 0;
  toks.forEach((t, i) => { if (i === 2) two = StoreB.loadDeferred(j2, envB).store; const r = det(t, i, two, j2); deferredSeen += r.ledger.deferredChecks; b.push(k(r)); });
  check("a restart with the deferred loader reproduces every deterministic output (operation counts included) of a single process", a.join("|") === b.join("|"));
  check("records reused after the restart were checked at first admission (deferredChecks > 0)", deferredSeen > 0);
  check("the journal after the restart equals the single-process journal", readFileSync(j1, "utf8") === readFileSync(j2, "utf8"));
}

// ---- admission / self probes ----
{
  const st = StoreB.loadDeferred(jp, envB).store;
  const extra = new StoreB(envA);
  extra.put(extra.makeRecord("e".repeat(64), 1, new Float64Array(16).fill(5), true));
  const jx = join(tmp, "x.jsonl");
  writeFileSync(jx, readFileSync(jp, "utf8"));
  const probes = admissionAndSelfProbesB(st, envB, jx);
  const ok = probes.filter((p) => p.name !== "a live other-environment (Environment A) record -> TRANSFER").every((p) => p.pass);
  check("admission and .self() probes pass through admitB (TRANSFER probe needs an Environment A record; checked separately)", ok, probes.filter((p) => !p.pass).map((p) => p.name).join("; "));
  const a = admitB(extra.entries()[0]!, "e".repeat(64), run, extra.memo);
  check("an Environment A record admitted in Environment B is a TRANSFER", a.action === "TRANSFER");
}

// ---- M3 ----
{ let ok = true; try { collectGarbageB(); } catch { ok = false; } check("M3: the untimed full collection is available to the Workbench", ok); }

// ---- protocol, seeds, gates, pins ----
{
  const s = suiteB("run");
  const unseen = [...s.s1, ...s.s2].filter((w) => w.unseen).length;
  check("sequence sizes: dev 6, S1 44, S2 44, N 88, unseen 42 (power; #113 had 28)", s.dev.length === 6 && s.s1.length === 44 && s.s2.length === 44 && s.s1.length + s.s2.length === THRESHOLDS_B.sequenceN && unseen === THRESHOLDS_B.unseenN && THRESHOLDS_B.unseenN113 === 28, `${s.s1.length} ${s.s2.length} ${unseen}`);
  let ok = true, why = ""; try { TAKEN_NUMBERS_B_CHECK(); } catch (e) { ok = false; why = String(e); }
  check("every declared seed is fresh (not in the 1568 taken numbers), in its 3253-3258 block and unrepeated", ok, why);
  check("S2 streams are new (no ruleSeed shared with S1)", s.s2.every((w) => !s.s1.some((x) => x.gen.ruleSeed === w.gen.ruleSeed)));
  check("smoke suite uses 3259 seeds only", [...suiteB("smoke").dev, ...suiteB("smoke").s1, ...suiteB("smoke").s2].every((w) => String(w.gen.seed).startsWith("3259") && String(w.gen.ruleSeed).startsWith("3259")));
  check("carried gates are #113's ten A1-A10 texts; two new gates N1-N2; margin 5%, depth regret 10%", AMENDMENT_GATES_ACVR2.filter((g) => /^A\d+ /.test(g)).length === 10 && NEW_GATES_B.length === 2 && THRESHOLDS_B.minRelativeMargin === 0.05 && THRESHOLDS_B.depthRegretMax === 0.1);
  check("calibration repetitions declared at 128", CALIBRATION_REPS_B === 128);
  const pins = pinnedFilesB(root);
  const changed = pins.filter((rel) => readFileSync(join(root, rel), "utf8") !== execFileSync("git", ["show", `${BASE_COMMIT_B}:${rel}`], { cwd: root, encoding: "utf8", maxBuffer: 1 << 28 }));
  check(`every pinned #113 / TRC-1 file (${pins.length}) is byte-identical to #113's head`, changed.length === 0, changed.join(", "));
  const base113 = execFileSync("git", ["ls-tree", "-r", "--name-only", BASE_COMMIT_B], { cwd: root, encoding: "utf8", maxBuffer: 1 << 28 }).split("\n");
  const added = sealedFilesACVR2(root).filter((rel) => !base113.includes(rel));
  check("no file was added inside #113's sealed directories", added.length === 0, added.join(", "));
  const sealed = sealedFilesB(root);
  const wordRe = new RegExp(["\\ban" + "y\\b", "\\bLay" + "er\\b", "diag" + "nos"].join("|"), "i");
  const bad = sealed.filter((rel) => wordRe.test(readFileSync(join(root, rel), "utf8")));
  check("sealed Amendment B files contain none of the three forbidden words (pattern built from parts so this file does not contain them)", bad.length === 0, bad.join(", "));
  check("sealed files cover the store, engine, protocol, probes, Workspace modules, executor and launcher", ["src/lib/capability/engine/trc1b/store-b.ts", "src/lib/capability/engine/trc1b/engine-b.ts", "src/lib/capability/engine/trc1b/workspace/gates-b.ts", "src/workbench/execution-b/executor-b.ts", "scripts/trc1b/trc1-acvr2b.ts"].every((f) => sealed.includes(f)));
}

rmSync(tmp, { recursive: true, force: true });
console.log(`\ncheck:trc1-acvr2b-tdd ${passed} passed, ${failed} failed`);
if (failed) process.exit(1);
