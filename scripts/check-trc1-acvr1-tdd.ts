/**
 * check:trc1-acvr1-tdd — TRC-1 + ACVR-1 architecture guarantees, written BEFORE the implementation (test-driven).
 * TDD establishes what the architecture guarantees; the sealed experiment (check:trc1-acvr1) establishes whether those
 * guarantees create an economic advantage. Pure, deterministic, no timing. Software operation counts only; no hardware claim.
 * Run: npm run check:trc1-acvr1-tdd
 */
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import {
  MOD_TRC1, OpsTRC1, bigToMatTRC1, identityTRC1, leafMatrixBigTRC1, leafMatrixTRC1, matEqTRC1, matMulBigTRC1, matMulTRC1, oracleProductTRC1, prngTRC1,
} from "../src/lib/capability/engine/trc1/algebra-trc1";
import { EDGES_TRC1, buildTreeTRC1, closeTRC1, edgeTRC1, expandTRC1, leafTRC1, promoteTRC1, verifyUnitTRC1, type UnitTRC1 } from "../src/lib/capability/engine/trc1/tetra-trc1";
import { compressTRC1, compressionRatioTRC1, evaluateCompressedTRC1, provenanceTRC1, reconstructTRC1 } from "../src/lib/capability/engine/trc1/compress-trc1";
import { SelfStoreTRC1, recordChecksumTRC1, verifyJournalTRC1, type RecordTRC1 } from "../src/lib/capability/engine/trc1/self-trc1";
import { WORKLOAD_CONTRACT_TRC1, admitTRC1, decideDepthStepTRC1, learnTauTRC1, validateWorkloadTRC1, ledgerOutcomeTRC1, type EnvTRC1 } from "../src/lib/capability/engine/trc1/acvr-trc1";
import { generateTokensTRC1 } from "../src/lib/capability/engine/trc1/workloads-trc1";
import { scp4dVertexCodecTRC1, SCP4D_INTERFACE_FINDING_TRC1 } from "../src/lib/capability/engine/trc1/scp4d-interface-trc1";

let failed = 0;
let passed = 0;
function check(name: string, ok: boolean, detail = "") {
  if (ok) { passed += 1; console.log(`PASS ${name}`); } else { failed += 1; console.log(`FAIL ${name}${detail ? ` :: ${detail.slice(0, 400)}` : ""}`); }
}
const throws = (f: () => unknown) => { try { f(); return false; } catch { return true; } };
const eqTokens = (a: Uint8Array, b: Uint8Array) => a.length === b.length && a.every((x, i) => x === b[i]);
const flatValue = (tokens: Uint8Array) => { let acc = identityTRC1(); for (const t of tokens) acc = matMulTRC1(acc, leafMatrixTRC1(t)); return acc; };
const TEST_SEED = 32410901; // 3241 block (order/bootstrap/probe), consecutive untaken numbers from 32410901 are used by the probes

// ------------------------------------------------------------------ algebra
{
  const r = prngTRC1(TEST_SEED);
  const a = leafMatrixTRC1(3), b = leafMatrixTRC1(17);
  const big = bigToMatTRC1(matMulBigTRC1(leafMatrixBigTRC1(3), leafMatrixBigTRC1(17)));
  check("algebra: Number matmul mod p equals the independent BigInt matmul", matEqTRC1(matMulTRC1(a, b), big));
  check("algebra: leaf kernel equals the independent BigInt kernel for every library token", Array.from({ length: 64 }, (_, t) => t).every((t) => matEqTRC1(leafMatrixTRC1(t), bigToMatTRC1(leafMatrixBigTRC1(t)))));
  check("algebra: entries stay in [0, p)", Array.from(matMulTRC1(a, b)).every((x) => Number.isInteger(x) && x >= 0 && x < MOD_TRC1));
  const ops = new OpsTRC1();
  matMulTRC1(a, b, ops);
  check("algebra: one 4x4 matmul is counted as 64 multiplies, 48 adds and 80 reductions (one per product, one per entry: exact in doubles)", ops.mul === 64 && ops.add === 48 && ops.mod === 80, JSON.stringify(ops));
  check("algebra: the PRNG is deterministic per seed", r() === prngTRC1(TEST_SEED)());
}

// ------------------------------------------------------------------ tetrahedron contract and the two operators
{
  const [l0, l1, l2, l3] = [5, 9, 9, 40].map((t) => leafTRC1(t));
  const z = promoteTRC1([l0!, l1!], [l2!, l3!]);
  check("contract: a promoted unit is a tetrahedron with exactly four vertices and six edges", z.kind === "tet" && z.vertices.length === 4 && EDGES_TRC1.length === 6 && new Set(EDGES_TRC1.map(([i, j]) => `${i}${j}`)).size === 6 && EDGES_TRC1.every(([i, j]) => i < j && j < 4));
  check("contract: promotion (y,x + y,x = z) changes the type: level 0 (T0) -> level 1 (T1)", z.level === 1 && z.type === "T1" && l0!.type === "T0");
  const want = matMulTRC1(matMulTRC1(matMulTRC1(l0!.value, l1!.value), l2!.value), l3!.value);
  check("composition: the promoted value is the ordered product of the four vertex values", matEqTRC1(z.value, want));
  const edgeOk = EDGES_TRC1.every(([i, j]) => { let m = identityTRC1(); for (let k = i; k <= j; k += 1) m = matMulTRC1(m, z.vertices[k]!.value); return matEqTRC1(edgeTRC1(z, i, j), m); });
  check("contract: every one of the six edges (i,j) carries the ordered partial product of vertices i..j (three materialized, three derived)", edgeOk);
  const x1 = closeTRC1(l0!, l1!);
  check("composition: closure (x,y + x,y = x') preserves the type (T0 + T0 -> T0') and refines the span", x1.kind === "closed" && x1.level === 0 && x1.type === "T0" && x1.span === 2 && matEqTRC1(x1.value, matMulTRC1(l0!.value, l1!.value)));
  check("contract: promotion refuses vertices of different levels", throws(() => promoteTRC1([z, l1!], [l2!, l3!])));
  check("contract: closure refuses operands of different levels", throws(() => closeTRC1(z, l0!)));
  const swapped = promoteTRC1([l1!, l0!], [l2!, l3!]);
  check("composition: both operators are order-sensitive (non-commutative operands are never silently reordered)", !matEqTRC1(swapped.value, z.value) && swapped.provenance !== z.provenance);
  const z2 = promoteTRC1([z, z], [z, z]);
  check("recursion: the same promotion interface composes level-1 units into a level-2 unit (T1 -> T2)", z2.level === 2 && z2.type === "T2" && matEqTRC1(z2.value, matMulTRC1(matMulTRC1(z.value, z.value), matMulTRC1(z.value, z.value))));
  const ops = new OpsTRC1();
  const r = prngTRC1(TEST_SEED + 1);
  check("verification: an honest unit passes its independent vertex-chain check", verifyUnitTRC1(z2, r, ops) && ops.mul > 0);
  const bad: UnitTRC1 = { ...z2, value: Float64Array.from(z2.value, (v, i) => (i === 5 ? (v + 1) % MOD_TRC1 : v)) };
  check("verification: a unit whose value was corrupted in one entry fails the check", !verifyUnitTRC1(bad, prngTRC1(TEST_SEED + 1)));
}

// ------------------------------------------------------------------ arbitrary depth (no four-cell or sixteen-cell limit)
{
  const r = prngTRC1(TEST_SEED + 2);
  let allDepths = true;
  const detail: string[] = [];
  for (let L = 0; L <= 7; L += 1) {
    const tokens = Uint8Array.from({ length: 4 ** L }, () => r() % 64);
    const oracle = bigToMatTRC1(oracleProductTRC1(tokens));
    for (let d = 0; d <= L; d += 1) {
      const u = buildTreeTRC1(tokens, d);
      const ok = matEqTRC1(u.value, oracle) && eqTokens(expandTRC1(u), tokens) && (d === L ? u.level === L : true);
      if (!ok) { allDepths = false; detail.push(`L${L} d${d}`); }
    }
  }
  check("recursion: for every size 4^L (L = 0..7) and every stopping depth d = 0..L, the recursive structure equals the independent oracle and expands to its input", allDepths, detail.join(","));
  const big = generateTokensTRC1({ family: "subst", L: 12, k: 5, seed: TEST_SEED + 3 });
  const c = compressTRC1(big, 12);
  const v = evaluateCompressedTRC1(c);
  const tenFlat = flatValue(big.subarray(0, 4 ** 6));
  const c6 = compressTRC1(big.subarray(0, 4 ** 6), 6);
  check("recursion: depth 12 (16,777,216 leaves) composes through the same interface (compressed), and a depth-6 prefix equals the flat product", c.levels.length === 12 && v.length === 16 && matEqTRC1(evaluateCompressedTRC1(c6), tenFlat));
}

// ------------------------------------------------------------------ compression: lossless reconstruction, provenance, ratio
{
  const fams = [
    generateTokensTRC1({ family: "subst", L: 6, k: 6, seed: TEST_SEED + 4 }),
    generateTokensTRC1({ family: "mutsubst", L: 6, k: 6, mu: 0.02, seed: TEST_SEED + 5 }),
    generateTokensTRC1({ family: "iid", L: 6, k: 20, seed: TEST_SEED + 6 }),
    generateTokensTRC1({ family: "periodic", L: 6, k: 16, period: 37, seed: TEST_SEED + 7 }),
    generateTokensTRC1({ family: "markov", L: 6, k: 16, stay: 0.95, seed: TEST_SEED + 8 }),
  ];
  let lossless = true, valueOk = true;
  for (const t of fams) for (let d = 0; d <= 6; d += 1) {
    const c = compressTRC1(t, d);
    if (!eqTokens(reconstructTRC1(c), t)) lossless = false;
    if (!matEqTRC1(evaluateCompressedTRC1(c), bigToMatTRC1(oracleProductTRC1(t)))) valueOk = false;
  }
  check("compression: reconstruct(compress(x, d)) == x for five families and every depth 0..6 (lossless guarantee)", lossless);
  check("compression: the compressed evaluation equals the independent oracle for every family and depth", valueOk);
  const t = fams[0]!;
  const p1 = provenanceTRC1(compressTRC1(t, 6)).root, p2 = provenanceTRC1(compressTRC1(Uint8Array.from(t), 6)).root;
  const t2 = Uint8Array.from(t); t2[100] = (t2[100]! + 1) % 64;
  check("compression: provenance (Merkle) root is identical for identical input and changes when one token changes", p1 === p2 && p1 !== provenanceTRC1(compressTRC1(t2, 6)).root);
  check("compression: a recurrent sequence compresses (ratio > 10 at full depth); a non-recurrent one does not (ratio <= 1.05 at depth 6)", compressionRatioTRC1(compressTRC1(t, 6)) > 10 && compressionRatioTRC1(compressTRC1(fams[2]!, 6)) <= 1.05);
  check("compression: depth 0 is the identity representation (one top id per leaf)", compressTRC1(t, 0).top.length === t.length && compressTRC1(t, 0).levels.length === 0);
}

// ------------------------------------------------------------------ .self(): checksums, journal chain, restart
{
  const dir = mkdtempSync(join(tmpdir(), "trc1-tdd-"));
  try {
    const env: EnvTRC1 = { machineSha256: "m", backend: "env-a-cpu8-whole-machine", cpus: 8, cpusAllowedList: "0-7" };
    const s = new SelfStoreTRC1(env);
    const u = promoteTRC1([leafTRC1(1), leafTRC1(2)], [leafTRC1(3), leafTRC1(4)]);
    const rec = s.makeRecord(u.provenance, u.level, u.value, true);
    check(".self(): a record's checksum recomputes", rec.checksum === recordChecksumTRC1(rec));
    s.put(rec);
    const path = join(dir, "journal.jsonl");
    s.persist(path, "w1");
    const s2u = promoteTRC1([leafTRC1(5), leafTRC1(6)], [leafTRC1(7), leafTRC1(8)]);
    s.put(s.makeRecord(s2u.provenance, s2u.level, s2u.value, true));
    s.persist(path, "w2");
    const loaded = SelfStoreTRC1.load(path, env);
    check(".self(): restart — a fresh store loads the journal, verifies every checksum and the chain, and serves the same records", loaded.ok && loaded.store.size === 2 && matEqTRC1(Float64Array.from(loaded.store.get(u.provenance)!.value), u.value), loaded.reasons.join(";"));
    const text = readFileSync(path, "utf8");
    check(".self(): the journal chain verifies", verifyJournalTRC1(text).ok && verifyJournalTRC1(text).batches === 2);
    const lines = text.trim().split("\n");
    const view = loaded.store.view();
    const u3 = promoteTRC1([leafTRC1(9), leafTRC1(9)], [leafTRC1(9), leafTRC1(10)]);
    view.put(view.makeRecord(u3.provenance, u3.level, u3.value, true));
    const later = promoteTRC1([leafTRC1(11), leafTRC1(12)], [leafTRC1(13), leafTRC1(14)]);
    loaded.store.put(loaded.store.makeRecord(later.provenance, later.level, later.value, true));
    check(".self(): a snapshot view admits earlier records, keeps its own writes local and hides records retained after the snapshot", !!view.get(u.provenance) && !!view.get(u3.provenance) && !loaded.store.get(u3.provenance) && !view.get(later.provenance));
    writeFileSync(path, `${lines[1]}\n${lines[0]}\n`);
    check(".self(): a reordered journal is refused", !SelfStoreTRC1.load(path, env).ok);
    writeFileSync(path, text.replace(/"value":\[(\d+)/, (_m, d: string) => `"value":[${(Number(d) + 1) % MOD_TRC1}`));
    check(".self(): a tampered record value is refused (checksum)", !SelfStoreTRC1.load(path, env).ok);
  } finally { rmSync(dir, { recursive: true, force: true }); }
}

// ------------------------------------------------------------------ ACVR: workload contract, safe admission, ABSTAIN, stopping policy
{
  const envA: EnvTRC1 = { machineSha256: "m", backend: "env-a-cpu8-whole-machine", cpus: 8, cpusAllowedList: "0-7" };
  const envB: EnvTRC1 = { machineSha256: "m", backend: "env-b-cpu4-affinity-0-3", cpus: 4, cpusAllowedList: "0-3" };
  const sA = new SelfStoreTRC1(envA);
  const u = promoteTRC1([leafTRC1(1), leafTRC1(2)], [leafTRC1(3), leafTRC1(4)]);
  const rec = sA.makeRecord(u.provenance, u.level, u.value, true);
  check("ACVR: same environment, matching provenance, contract and checksum -> REUSE", admitTRC1(rec, u.provenance, { env: envA, contract: WORKLOAD_CONTRACT_TRC1 }).action === "REUSE");
  check("ACVR: other environment, every portable condition matched -> TRANSFER", admitTRC1(rec, u.provenance, { env: envB, contract: WORKLOAD_CONTRACT_TRC1 }).action === "TRANSFER");
  const tampered: RecordTRC1 = { ...rec, value: rec.value.map((x, i) => (i === 0 ? (x + 1) % MOD_TRC1 : x)) };
  check("ACVR: a record whose checksum does not recompute is refused -> COMPUTE", admitTRC1(tampered, u.provenance, { env: envB, contract: WORKLOAD_CONTRACT_TRC1 }).action === "COMPUTE");
  check("ACVR: a record from another arithmetic contract is refused -> COMPUTE", admitTRC1(rec, u.provenance, { env: envB, contract: { ...WORKLOAD_CONTRACT_TRC1, modulus: 101 } }).action === "COMPUTE");
  const unverified = sA.makeRecord(u.provenance, u.level, u.value, false);
  check("ACVR: an unverified record is never admitted -> COMPUTE", admitTRC1(unverified, u.provenance, { env: envA, contract: WORKLOAD_CONTRACT_TRC1 }).action === "COMPUTE");
  check("ACVR: a provenance mismatch is refused -> COMPUTE", admitTRC1(rec, "0".repeat(64), { env: envA, contract: WORKLOAD_CONTRACT_TRC1 }).action === "COMPUTE");
  check("ACVR: a missing record -> COMPUTE", admitTRC1(undefined, u.provenance, { env: envA, contract: WORKLOAD_CONTRACT_TRC1 }).action === "COMPUTE");
  const good = { id: "w", family: "iid", L: 2, tokens: new Uint8Array(16), contract: WORKLOAD_CONTRACT_TRC1 };
  check("ACVR: a well-formed workload passes the shared workload contract", validateWorkloadTRC1(good).ok);
  check("ACVR: a workload whose length is not 4^L, or with a token outside the library, or another contract, is refused (ABSTAIN)", !validateWorkloadTRC1({ ...good, tokens: new Uint8Array(15) }).ok && !validateWorkloadTRC1({ ...good, tokens: Uint8Array.from({ length: 16 }, () => 64) }).ok && !validateWorkloadTRC1({ ...good, contract: { ...WORKLOAD_CONTRACT_TRC1, version: 2 } }).ok);
  const ab = ledgerOutcomeTRC1("ABSTAIN", 1234, false);
  check("ACVR: ABSTAIN is never a success: it yields no correct result and its cost stays charged", ab.correct === 0 && ab.cost === 1234 && ab.unmet === 1);
  check("ACVR: the stopping step promotes iff the observed duplicate ratio reaches tau (monotone)", decideDepthStepTRC1(0.5, 0.3) === "PROMOTE" && decideDepthStepTRC1(0.2, 0.3) === "STOP" && decideDepthStepTRC1(0.3, 0.3) === "PROMOTE");
  const sweeps = [
    { id: "a", ratios: [0.9, 0.9, 0.1], cost: [10, 6, 3, 5] },
    { id: "b", ratios: [0.05, 0.0, 0.0], cost: [4, 5, 6, 7] },
  ];
  const learned = learnTauTRC1(sweeps, [0, 0.2, 0.5, 1.01]);
  check("ACVR: tau is learned as the grid value with the least summed development cost (ties -> larger tau, i.e. shallower)", learned.tau === 0.5 && learned.depths.join(",") === "2,0" && learned.costs.join(",") === "12,7,7,14", JSON.stringify(learned));
}

// ------------------------------------------------------------------ architectural rule: every level composes, compresses, verifies and reuses the level beneath
{
  const t = generateTokensTRC1({ family: "subst", L: 4, k: 4, seed: TEST_SEED + 9 });
  const env: EnvTRC1 = { machineSha256: "m", backend: "env-a-cpu8-whole-machine", cpus: 8, cpusAllowedList: "0-7" };
  const store = new SelfStoreTRC1(env);
  let ok = true;
  for (let level = 1; level <= 4; level += 1) {
    const u = buildTreeTRC1(t.subarray(0, 4 ** level), level);
    const c = compressTRC1(t.subarray(0, 4 ** level), level);
    const verified = verifyUnitTRC1(u, prngTRC1(TEST_SEED + 10 + level));
    const reusedBelow = u.kind === "tet" && u.vertices.every((v) => v.level === level - 1);
    store.put(store.makeRecord(u.provenance, u.level, u.value, verified));
    const back = admitTRC1(store.get(u.provenance), u.provenance, { env, contract: WORKLOAD_CONTRACT_TRC1 });
    if (!(verified && reusedBelow && eqTokens(reconstructTRC1(c), t.subarray(0, 4 ** level)) && back.action === "REUSE" && provenanceTRC1(c).root.length === 64)) ok = false;
  }
  check("architecture: at every level 1..4 a unit composes the level beneath, compresses losslessly, verifies and is admitted for reuse", ok);
}

// ------------------------------------------------------------------ 4D-SCP: a common interface, not the same algorithm
{
  const u = promoteTRC1([leafTRC1(1), leafTRC1(2)], [leafTRC1(3), leafTRC1(4)]);
  const rt = scp4dVertexCodecTRC1(u);
  check("4D-SCP interface: the 4D-SCP STUB round-trips a tetrahedron's four vertex integers bit-exactly through the TRC-1 vertex codec interface", rt.bitExact && rt.label.startsWith("4D-SCP STUB") && rt.isRtlHardware === false && rt.compressionBytesClaimed === false);
  check("4D-SCP interface: the finding states a common interface, not the same algorithm, and makes no hardware claim", /not the same algorithm/.test(SCP4D_INTERFACE_FINDING_TRC1) && /no hardware claim/i.test(SCP4D_INTERFACE_FINDING_TRC1));
}

console.log(`\ncheck:trc1-acvr1-tdd ${passed} passed, ${failed} failed`);
if (failed) process.exit(1);
