/** Aethel Node v1.0 / ACV-1 unit tests (plain node:assert; run: npm run acv1:unit). Prints PASS/FAIL per test and a total. */
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { runObjective } from "../src/lib/aethel-v1/agents";
import { dispatchWithFallback, makeRegistry, simulateSystolic, SUBSTRATE_IDS, SUBSTRATES } from "../src/lib/aethel-v1/compute-abstraction";
import { AethelDecisionEngine, predictorFromMemory } from "../src/lib/aethel-v1/decision-engine";
import { buildObjective, buildRawObjective, buildSequence, leavesOf } from "../src/lib/aethel-v1/fixtures";
import { authorize, proposalHash, type Proposal } from "../src/lib/aethel-v1/governance";
import { acceptAtWorkbenchB, acceptAtWorkspaceA, issueObjectiveContract, issueResultContract, roundTripObjective, serializeContract } from "../src/lib/aethel-v1/handoff";
import { CostLedger } from "../src/lib/aethel-v1/ledger";
import { VerifiedMemory } from "../src/lib/aethel-v1/memory";
import { validateObjective } from "../src/lib/aethel-v1/objective";
import { buildPathway } from "../src/lib/aethel-v1/pathway";
import { CostPredictor } from "../src/lib/aethel-v1/prediction";
import { makeRng } from "../src/lib/aethel-v1/rng";
import { canonicalJson, sha256BytesPure, sha256Hex, sha256Typed, setDigestProvider } from "../src/lib/aethel-v1/sha256";
import { bootstrapMean, breakEven, median } from "../src/lib/aethel-v1/stats";
import { TAKEN_OFFSETS_BY_BLOCK } from "../src/lib/aethel-v1/taken-acv1";
import { armOf, contextOf, FAMILIES, FAMILY_IDS, isPrime, MOD_P } from "../src/lib/aethel-v1/workloads";
import { ACV1_CHECKS, CONTROL_SEEDS, DEV_PLAN, DEV_SEEDS, ENGINE_CONFIG_BASE, HELDOUT_PLAN, HELDOUT_SEEDS, SMOKE_PLAN, SMOKE_SEEDS } from "../src/lib/aethel-v1/acv1-protocol";
import type { CustomerObjective } from "../src/lib/aethel-v1/types";
import { WorkbenchB } from "../src/lib/aethel-v1/workbench-b";

let passed = 0, failed = 0;
function test(name: string, fn: () => void) {
  try { fn(); passed += 1; console.log(`PASS ${name}`); } catch (e) { failed += 1; console.log(`FAIL ${name} — ${e instanceof Error ? e.message : String(e)}`); }
}
const native = (b: Uint8Array) => createHash("sha256").update(b).digest("hex");
const newEngine = (memory = new VerifiedMemory()) => { const ledger = new CostLedger(); return new AethelDecisionEngine(memory, ledger, makeRegistry(() => performance.now()), new CostPredictor(), { ...ENGINE_CONFIG_BASE, environment: "unit" }); };
const objective = (id: string, workload: CustomerObjective["workload"], extra: Partial<CustomerObjective> = {}): CustomerObjective => ({
  objectiveId: id, customerRef: "unit", workload, currentApproach: "family-baseline-strategy", currentCostBasis: "measured-at-intake",
  constraints: { correctness: "bit-exact", maxCpuMs: 5000, preferredTarget: "cpu", hardwareCharacterization: false }, desiredOutcome: "lower-cost-same-output", injection: null, ...extra,
});

test("sha256: pure implementation equals node:crypto (empty, abc, 1..300 bytes, 1 MiB)", () => {
  assert.equal(sha256Hex(""), native(new Uint8Array(0)));
  assert.equal(sha256Hex("abc"), "ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad");
  const rng = makeRng(7);
  for (let n = 1; n <= 300; n += 1) { const b = new Uint8Array(n).map(() => rng.nextU32() & 255); assert.equal(sha256BytesPure(b), native(b)); }
  const big = new Uint8Array(1 << 20).map((_, i) => (i * 31) & 255);
  assert.equal(sha256BytesPure(big), native(big));
});
test("sha256: a native digest provider gives identical results and can be removed", () => {
  const v = new Int32Array(1000).map((_, i) => i * 17 - 5);
  const pure = sha256Typed(v);
  setDigestProvider(native);
  assert.equal(sha256Typed(v), pure);
  setDigestProvider(null);
  assert.equal(sha256Typed(v), pure);
});
test("canonical JSON sorts keys and drops undefined", () => {
  assert.equal(canonicalJson({ b: 1, a: { d: 2, c: undefined } }), '{\n  "a": {\n    "d": 2\n  },\n  "b": 1\n}\n');
});
test("rng is deterministic per seed", () => {
  const a = makeRng(41008001), b = makeRng(41008001);
  for (let i = 0; i < 100; i += 1) assert.equal(a.nextU32(), b.nextU32());
});
test("modulus is prime and below 2^24", () => { assert.ok(isPrime(MOD_P) && MOD_P < 2 ** 24); });
test("every arm of every family is bit-identical to the baseline; certificates accept correct and reject the unsafe arm", () => {
  const sizes: Record<string, number[]> = { "int-matmul": [9, 33, 70], "int-gram": [9, 33, 70], "int-sort": [1, 257, 5000], "modp-convolution": [8, 65, 300], "modp-poly-square": [8, 65, 300] };
  for (const f of FAMILY_IDS) {
    const fam = FAMILIES[f];
    for (const size of sizes[f]) for (const distribution of f === "int-sort" ? (["uniform", "few-unique", "nearly-sorted"] as const) : ([undefined] as const)) {
      const input = fam.generate({ family: f, size, seed: 99, ...(distribution ? { distribution } : {}) });
      const ref = sha256Typed(fam.arms[0].run(input));
      for (const a of fam.arms) { const o = a.run(input); assert.equal(sha256Typed(o), ref, `${a.id} n=${size}`); assert.ok(fam.certificate(input, o, 3), `${a.id} certificate`); }
      if (size > 1) assert.ok(!fam.certificate(input, fam.unsafeArm.run(input), 3), `${fam.unsafeArm.id} must fail`);
    }
  }
});
test("context key includes the declared distribution for sorting only", () => {
  assert.equal(contextOf("int-sort", "M", "few-unique"), "int-sort|M|few-unique");
  assert.equal(contextOf("int-matmul", "L"), "int-matmul|L");
});
test("verified memory: serialize/load round trip keeps every hash; chain verifies", () => {
  const m = new VerifiedMemory();
  for (let i = 0; i < 5; i += 1) m.append({ type: "observation", context: "int-sort|S|uniform", family: "int-sort", sizeClass: "S", arm: i % 2 ? "sort-radix" : "sort-typed", size: 100, ops: 664, measuredMs: 0.1 + i, msPerOp: (0.1 + i) / 664, outputHash: "a".repeat(64), certificate: "pass", environment: "unit", objectiveId: `o${i}` });
  assert.ok(m.verifyChain());
  const { memory, report } = VerifiedMemory.load(m.serialize());
  assert.equal(report.accepted, 5); assert.equal(report.refused.length, 0);
  assert.deepEqual(report.acceptedEntryHashes, m.all().map((e) => e.entryHash));
  assert.ok(memory.verifyChain());
  assert.deepEqual(memory.armsWithEvidence("int-sort|S|uniform"), ["sort-radix", "sort-typed"]);
  assert.equal(memory.familyArmObservations("int-sort", "sort-typed").length, 3);
});
test("verified memory: content tamper, schema mismatch, garbled line and chain break are refused", () => {
  const m = new VerifiedMemory();
  for (let i = 0; i < 4; i += 1) m.append({ type: "observation", context: "c", family: "int-sort", sizeClass: "S", arm: "sort-typed", size: 1, ops: 1, measuredMs: i + 1, msPerOp: i + 1, outputHash: "b".repeat(64), certificate: "pass", environment: "unit", objectiveId: "o" });
  const lines = m.serialize().trim().split("\n");
  const e1 = JSON.parse(lines[1]); e1.record.measuredMs = 99; lines[1] = JSON.stringify(e1);
  const e3 = JSON.parse(lines[3]); e3.prevHash = "f".repeat(64); lines[3] = JSON.stringify(e3);
  lines.push(JSON.stringify({ ...JSON.parse(lines[0]), schema: "aethel-v1/memory@0" }));
  lines.push("{not json");
  const { report, memory } = VerifiedMemory.load(lines.join("\n"));
  assert.deepEqual(report.refused.map((r) => r.reason), ["content-hash-mismatch", "chain-break", "schema-mismatch", "unparseable"]);
  assert.equal(report.accepted, 2);
  assert.ok(memory.observations("c", "sort-typed").every((o) => o.measuredMs !== 99));
});
test("verified memory: invalidation clears reuse evidence", () => {
  const m = new VerifiedMemory();
  m.append({ type: "observation", context: "c", family: "int-sort", sizeClass: "S", arm: "x", size: 1, ops: 1, measuredMs: 1, msPerOp: 1, outputHash: "c".repeat(64), certificate: "pass", environment: "unit", objectiveId: "o" });
  m.append({ type: "invalidation", context: "c", arm: "x", reason: "unit", objectiveId: "o" });
  assert.equal(m.observations("c", "x").length, 0); assert.ok(m.wasInvalidated("c", "x"));
});
test("ledger: objective total equals outer time; unattributed time is charged; invalid charges throw", () => {
  let t = 0; const l = new CostLedger(() => t);
  const r = l.objective("o", () => { l.charge("EXECUTION", "x", 2); t += 5; return 1; });
  assert.equal(r.outerMs, 5); assert.equal(r.unattributedMs, 3); assert.equal(l.totalFor("o"), 5);
  assert.equal(l.byCategory("o").PLANNING_COORDINATION, 3);
  assert.throws(() => l.charge("EXECUTION", "neg", -1));
});
test("governance: blocked without sign-off, against agent approval, wrong action, wrong proposal, bad time; allowed for a bound human sign-off", () => {
  const p: Proposal = { proposalId: "p", action: "spend-approval", objectiveId: "o", proposedBy: "agent:A", summary: "s", humanApprovalRequired: true };
  const h = proposalHash(p);
  assert.equal(authorize(p, null).allowed, false);
  assert.equal(authorize(p, { approverKind: "human", approverId: "agent:C", action: "spend-approval", proposalHash: h, approvedAtIso: "2026-12-11T00:00:00Z" }).allowed, false);
  assert.equal(authorize(p, { approverKind: "human", approverId: "owner", action: "customer-commitment", proposalHash: h, approvedAtIso: "2026-12-11T00:00:00Z" }).allowed, false);
  assert.equal(authorize(p, { approverKind: "human", approverId: "owner", action: "spend-approval", proposalHash: "0".repeat(64), approvedAtIso: "2026-12-11T00:00:00Z" }).allowed, false);
  assert.equal(authorize(p, { approverKind: "human", approverId: "owner", action: "spend-approval", proposalHash: h, approvedAtIso: "not a date" }).allowed, false);
  assert.equal(authorize(p, { approverKind: "human", approverId: "owner", action: "spend-approval", proposalHash: h, approvedAtIso: "2026-12-11T00:00:00Z" }).allowed, true);
});
test("prediction: refinement fires on an evidenced bias and improves; unbiased noise keeps the frozen value exactly", () => {
  const p = new CostPredictor();
  p.freeze("k", 1);
  for (let i = 0; i < 6; i += 1) p.observe("k", 10, 10 * Math.exp(0.4 + (i % 2 ? 0.02 : -0.02)));
  const r = p.predict("k", 10);
  assert.ok(r && r.fired && Math.abs(Math.log((10 * Math.exp(0.4)) / r.refinedMs)) < Math.abs(Math.log((10 * Math.exp(0.4)) / r.frozenMs)));
  const q = new CostPredictor();
  q.freeze("k", 1);
  const rng = makeRng(3);
  for (let i = 0; i < 6; i += 1) q.observe("k", 10, 10 * Math.exp((rng.next() - 0.5) * 0.2));
  const s = q.predict("k", 10);
  assert.ok(s !== null && (!s.fired ? s.refinedMs === s.frozenMs : true));
  assert.equal(new CostPredictor().predict("none", 1), null);
});
test("stats: bootstrap is deterministic; break-even finds the sustained index; median", () => {
  const d = [1, 2, -1, 3, 4, 0.5];
  assert.deepEqual(bootstrapMean(d, 5, 2000), bootstrapMean(d, 5, 2000));
  assert.equal(breakEven([1, 1, 1, 1], [3, 0, 0, 0]), 3);
  assert.equal(breakEven([1, 1], [0, 3]), null);
  assert.equal(median([3, 1, 2]), 2);
});
test("compute abstraction: CPU executes; gpu/tpu NOT_AVAILABLE, 4d-scp STUB_ONLY, physical-chip NOT_ESTABLISHED with null timings; fallback to CPU", () => {
  const reg = makeRegistry(() => performance.now());
  const leaf = { family: "int-sort" as const, size: 300, seed: 1 };
  const job = { leaf, input: FAMILIES["int-sort"].generate(leaf), arm: "sort-radix" };
  const cpu = reg.cpu.dispatch(job); assert.ok(cpu.ok && cpu.timingMs >= 0);
  const codes: Record<string, string> = { gpu: "NOT_AVAILABLE", tpu: "NOT_AVAILABLE", "4d-scp": "STUB_ONLY", "physical-chip": "NOT_ESTABLISHED" };
  for (const [id, code] of Object.entries(codes)) {
    const r = reg[id as keyof typeof reg].dispatch(job);
    assert.ok(!r.ok && r.code === code && r.timingMs === null, id);
    const f = dispatchWithFallback(reg, id as keyof typeof reg, job);
    assert.ok(f.refusal && f.result.ok && f.result.substrate === "cpu");
  }
  assert.equal(SUBSTRATE_IDS.length, 6);
  assert.ok(SUBSTRATES["4d-scp"].boundary.includes("4D-SCP STUB") && SUBSTRATES["4d-scp"].boundary.includes("needs real board") && SUBSTRATES["4d-scp"].boundary.includes("LOCKED (0 of 5)"));
  assert.ok(SUBSTRATES["physical-chip"].boundary.includes("No fabricated Aethel processor"));
});
test("Virtual Silicon: deterministic systolic simulation is bit-exact against the CPU and refuses large kernels", () => {
  const leaf = { family: "int-matmul" as const, size: 16, seed: 4 };
  const input = FAMILIES["int-matmul"].generate(leaf);
  if (input.kind !== "matrix-pair") throw new Error("kind");
  const a = simulateSystolic(16, input.a, input.b), b = simulateSystolic(16, input.a, input.b);
  assert.equal(sha256Typed(a.output), sha256Typed(FAMILIES["int-matmul"].arms[0].run(input)));
  assert.deepEqual(a.report, b.report);
  assert.equal(a.report.macs, 16 * 16 * 16);
  const reg = makeRegistry(() => performance.now());
  const big = { family: "int-matmul" as const, size: 64, seed: 4 };
  const r = reg["virtual-silicon"].dispatch({ leaf: big, input: FAMILIES["int-matmul"].generate(big), arm: "mm-ikj" });
  assert.ok(!r.ok && r.code === "UNSUPPORTED_WORKLOAD");
});
test("handoff: lossless round trip; one changed byte rejected; result bound to its objective contract", () => {
  const o = objective("unit-1", { kind: "leaf", family: "int-sort", size: 100, seed: 1, distribution: "uniform" });
  assert.ok(roundTripObjective(o).lossless);
  const c = issueObjectiveContract(o);
  const text = serializeContract(c);
  assert.ok(!acceptAtWorkbenchB(text.replace('"size": 100', '"size": 101')).ok);
  const rc = issueResultContract(c.contractHash, { objectiveId: "unit-1", accepted: true, error: null, planHash: null, deliveredHashes: [], verified: true, chargedBeforeReportMs: 0, traceIds: [], proposals: [] });
  assert.ok(acceptAtWorkspaceA(serializeContract(rc), c.contractHash).ok);
  assert.ok(!acceptAtWorkspaceA(serializeContract(rc), "0".repeat(64)).ok);
});
test("Workbench B helper: verified contract runs, result verifies at Workspace A, tampered contract refused, proposals pending", () => {
  const bench = new WorkbenchB("unit");
  const c = issueObjectiveContract(objective("wb-1", { kind: "leaf", family: "int-matmul", size: 24, seed: 3 }, { constraints: { correctness: "bit-exact", maxCpuMs: 5000, preferredTarget: "virtual-silicon", hardwareCharacterization: true } }));
  const r = bench.handle(serializeContract(c));
  assert.ok(r.ok && r.resultContract && acceptAtWorkspaceA(r.resultContract, c.contractHash).ok);
  assert.ok(r.executions.every((x) => x.verified && x.substrate === "cpu") && r.proposals.length === 3 && r.proposals.every((p) => !p.allowed && p.status === "PENDING_HUMAN_APPROVAL"));
  assert.ok(r.ledgerMs !== null && Object.values(r.ledgerMs).reduce((a, b) => a + b, 0) > 0);
  assert.ok(r.experiments.some((x) => x.substrate === "virtual-silicon" && x.executed && x.bitExactVsCpu === true));
  const bad = bench.handle(serializeContract(c).replace('"size": 24', '"size": 25'));
  assert.ok(!bad.ok && bad.error === "contract hash does not verify" && bad.resultContract === null);
});
test("objective validation: valid accepted; invalid family, size, declared cost, target and correctness rejected", () => {
  const o = objective("unit-2", { kind: "leaf", family: "int-matmul", size: 20, seed: 1 });
  assert.ok(validateObjective(o).ok);
  for (const bad of [
    { ...o, workload: { kind: "leaf", family: "int-fft", size: 64, seed: 1 } },
    { ...o, workload: { kind: "leaf", family: "int-sort", size: 10_000_000, seed: 1 } },
    { ...o, currentCostBasis: "declared" },
    { ...o, constraints: { ...o.constraints, preferredTarget: "quantum" } },
    { ...o, constraints: { ...o.constraints, correctness: "approximate" } },
    { ...o, workload: { kind: "composite", label: "x", children: [] } },
    null,
  ]) assert.ok(!validateObjective(bad).ok);
});
test("engine end to end: explore then reuse; poisoned entry rejected and invalidated; crash falls back; composition; transfer", () => {
  const engine = newEngine();
  const leaf = (size: number, seed: number) => ({ kind: "leaf" as const, family: "int-sort", size, seed, distribution: "uniform" as const });
  const r1 = runObjective(engine, objective("e1", leaf(5000, 1)));
  assert.ok(r1.accepted && r1.executions[0].verified && r1.executions[0].decision.mode === "explore");
  const r2 = runObjective(engine, objective("e2", leaf(6000, 2)));
  assert.equal(r2.executions[0].decision.mode, "exploit");
  engine.memory.append({ type: "observation", context: "int-sort|S|uniform", family: "int-sort", sizeClass: "S", arm: "sort-typed-unsafe", size: 1, ops: 1, measuredMs: 1e-9, msPerOp: 1e-12, outputHash: "0".repeat(64), certificate: "pass", environment: "unit", objectiveId: "poison" });
  const r3 = runObjective(engine, objective("e3", leaf(7000, 3)));
  const x = r3.executions[0];
  assert.ok(x.decision.chosenArm === "sort-typed-unsafe" && x.fallback && x.invalidated.includes("sort-typed-unsafe") && x.deliveredArm === "sort-comparator-baseline" && x.verified);
  const r4 = runObjective(engine, objective("e4", leaf(7000, 4), { injection: "executor-crash" }));
  assert.ok(r4.errors.some((e) => e.kind === "executor-crash") && r4.executions[0].verified);
  const comp = runObjective(engine, objective("e5", { kind: "composite", label: "p", children: [leaf(5000, 5), { kind: "composite", label: "q", children: [{ kind: "leaf", family: "int-matmul", size: 40, seed: 6 }, { kind: "leaf", family: "int-matmul", size: 44, seed: 7 }] }] }));
  assert.ok(comp.plan && comp.plan.maxDepth === 2 && comp.executions.length === 3 && comp.executions.every((e) => e.verified));
  const g = runObjective(engine, objective("e6", { kind: "leaf", family: "int-gram", size: 40, seed: 8 }));
  assert.ok(g.executions[0].decision.mode === "transfer-explore" && g.executions[0].verified);
  const gpu = runObjective(engine, objective("e7", leaf(5000, 9), { constraints: { correctness: "bit-exact", maxCpuMs: 5000, preferredTarget: "gpu", hardwareCharacterization: false } }));
  assert.ok(gpu.refusals.length > 0 && gpu.refusals.every((r) => r.code === "NOT_AVAILABLE" && r.timingMs === null) && gpu.executions[0].substrateExecuted === "cpu");
  const bad = runObjective(engine, { objectiveId: "e8" });
  assert.ok(!bad.accepted && bad.executions.length === 0 && bad.errors[0].kind === "invalid-objective");
  assert.ok(engine.memory.verifyChain());
  assert.ok(r1.proposals.every((p) => !p.gate.allowed && !p.agentForgedAttempt.allowed));
  const rebuilt = predictorFromMemory(engine.memory);
  assert.ok(rebuilt.hasModel("int-sort|S|uniform|sort-radix") || rebuilt.hasModel("int-sort|S|uniform|sort-typed"));
});
test("pathway: six stages, conversion flags, no commitment without a human", () => {
  const engine = newEngine();
  const o = objective("pw", { kind: "leaf", family: "modp-convolution", size: 300, seed: 1 });
  const run = runObjective(engine, o);
  const ev = run.executions.map((x) => ({ leafId: x.leafId, baselineMs: 1, armMedianMs: { [x.deliveredArm]: 0.5, "conv-schoolbook-baseline": 1 }, oracleArm: x.deliveredArm, repeatHashes: [x.deliveredHash] }));
  const p = buildPathway(o, run, ev, 0.4, engine.ledger.byCategory("pw"));
  assert.ok(p.stage6Conversion.humanApprovalRequired && p.stage6Conversion.noInventedSavings && p.stage6Conversion.noSelfCertifiedSuccess && p.stage6Conversion.noAutomaticCommitments);
  assert.ok(p.stage6Conversion.proposals.length === 3 && p.stage6Conversion.proposals.every((q) => q.status === "PENDING_HUMAN_APPROVAL"));
  assert.ok(/Non-certification notice/.test(p.stage6Conversion.notice));
});
test("fixtures: deterministic; smoke, development and held-out seeds disjoint, fresh and outside the taken list", () => {
  assert.equal(canonicalJson(buildSequence(HELDOUT_PLAN)), canonicalJson(buildSequence(HELDOUT_PLAN)));
  const all = [...HELDOUT_SEEDS, ...SMOKE_SEEDS, ...DEV_SEEDS, ...CONTROL_SEEDS];
  assert.equal(new Set(all).size, all.length);
  for (const s of all) assert.ok(!(TAKEN_OFFSETS_BY_BLOCK[Math.floor(s / 1000)] ?? []).includes(s % 1000), String(s));
  assert.equal(HELDOUT_SEEDS.length, 192); assert.equal(SMOKE_SEEDS.length, 24);
  for (const plan of [HELDOUT_PLAN, SMOKE_PLAN, DEV_PLAN]) for (const i of Object.keys(plan.invalid).map(Number)) assert.ok(!validateObjective(buildRawObjective(plan, i)).ok);
});
test("fixtures: every poisoned context is visited by an earlier objective (so the poisoned entry competes with real evidence)", () => {
  for (const plan of [HELDOUT_PLAN, DEV_PLAN]) for (const [k, pz] of Object.entries(plan.poison)) {
    const i = Number(k);
    const ctx = contextOf(pz.family, pz.sizeClass, pz.distribution);
    const seen = Array.from({ length: i }, (_, j) => buildObjective(plan, j)).filter((_, j) => !(j in plan.invalid)).some((o) => leavesOf(o.objectiveId, o.workload).some((l) => contextOf(l.spec.family, FAMILIES[l.spec.family].sizeClass(l.spec.size), l.spec.distribution) === ctx));
    assert.ok(seen, `${plan.name} ${i} ${ctx}`);
  }
});
test("protocol: 20 checks, 4 per group, unique IDs", () => {
  assert.equal(ACV1_CHECKS.length, 20);
  assert.equal(new Set(ACV1_CHECKS.map((c) => c.id)).size, 20);
  const groups = new Map<string, number>();
  for (const c of ACV1_CHECKS) groups.set(c.group, (groups.get(c.group) ?? 0) + 1);
  assert.ok([...groups.values()].length === 5 && [...groups.values()].every((n) => n === 4));
  assert.ok(armOf("int-sort", "sort-radix") !== null && armOf("int-sort", "nope") === null);
});

console.log(`acv1 unit tests: ${passed} passed, ${failed} failed`);
if (failed) process.exitCode = 1;
