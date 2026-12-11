/**
 * ACV-2.7 unit tests (npm run acv27:unit). Correctness only, no economics: every family's strategies agree with the reference
 * on generated instances; certificates accept reference outputs and reject the unsafe strategies; the transfer decoys are
 * detectable at probe scale; iterative solvers stop on the verified residual and refuse to report non-convergence as a
 * result; the ledger, verified memory, contracts, governance, substrate refusals and seed plans behave as declared.
 * Disclosed: these tests exercise the 4 unseen families' correctness (never their cost or the engine's choices on them).
 */
import { performance } from "node:perf_hooks";
import { sha256Typed } from "../src/lib/aethel-v1/sha256";
import { ACV2_FAMILIES, ACV2_FAMILY_IDS, armOf, type ArmSpec, relResidual, SOLVE_MAX_ITER, SOLVE_TOL, type Input, type LeafSpec } from "../src/lib/acv2/families";
import { CostLedger } from "../src/lib/acv2/ledger";
import { VerifiedMemory } from "../src/lib/acv2/memory";
import { Acv27Engine } from "../src/lib/acv27/engine";
import { CostPredictor } from "../src/lib/aethel-v1/prediction";
import { ACV2_SUBSTRATE_STATEMENTS, refuseUnavailable, SUBSTRATE_IDS } from "../src/lib/acv2/substrates";
import { authorize as aethelAuthorize, proposalHash as aethelProposalHash, type HumanApproval, type Proposal } from "../src/lib/aethel-v1/governance";
import { authorizeWithDigest, proposalDigest, acceptAtWorkbench, acceptAtWorkspace, issueObjectiveContractText, issueResultContract, compactCanonical, governObjective, issueObjectiveContract, serialize, validateObjective } from "../src/lib/acv27/workspace";
import { canonicalLine } from "../src/lib/aethel-v1/sha256";
import { buildSequence, familiesOf } from "../src/lib/acv27/fixtures";
import { CONTROL_SEEDS, DEV_PLAN, DEV_SEEDS, ENGINE_CONFIG_BASE, HELDOUT_PLAN, HELDOUT_SEEDS, SEEN_FAMILIES, SMOKE_PLAN, SMOKE_SEEDS, UNSEEN_FAMILIES } from "../src/lib/acv27/protocol";

let passed = 0, failed = 0;
function t(name: string, fn: () => boolean): void {
  let ok = false;
  try { ok = fn(); } catch (e) { console.log(`  error: ${(e as Error).message}`); ok = false; }
  if (ok) passed += 1; else failed += 1;
  console.log(`${ok ? "ok  " : "FAIL"} ${name}`);
}
const clock = () => performance.now();
const ctl = { clock, earlyStop: true };
const engine = new Acv27Engine(new VerifiedMemory(), new CostLedger(clock), new CostPredictor(), { ...ENGINE_CONFIG_BASE, environment: "unit" });

for (const id of ACV2_FAMILY_IDS) {
  const f = ACV2_FAMILIES[id];
  const sizes = [f.snap(f.minSize), f.snap(Math.round((f.minSize + f.maxSize) / 4))];
  for (const distribution of f.distributions) for (const size of sizes) {
    const spec: LeafSpec = { family: id, size, seed: 9100 + size, distribution };
    const input = f.generate(spec);
    const ref = (armOf(id, f.referenceArm) as NonNullable<ReturnType<typeof armOf>>).run(input, ctl).output;
    t(`${id}/${distribution}/${size}: reference certified`, () => f.certificate(input, ref, CONTROL_SEEDS[0]));
    for (const a of f.arms) {
      if (a.reference) continue;
      const info = a.run(input, ctl);
      const accepted = !a.iterative || info.status === "converged";
      if (!accepted) { t(`${id}/${distribution}/${size}: ${a.id} reports ${info.status} (not delivered)`, () => info.status !== "complete"); continue; }
      t(`${id}/${distribution}/${size}: ${a.id} ${f.exact ? "bit-exact" : "within tolerance"}`, () => (f.exact ? sha256Typed(info.output) === sha256Typed(ref) : f.equivalent(info.output, ref)) && f.certificate(input, info.output, CONTROL_SEEDS[0]));
    }
    const bad = f.unsafeArm.run(input, ctl).output;
    t(`${id}/${distribution}/${size}: unsafe strategy rejected by certificate and equivalence`, () => !f.equivalent(bad, ref) && !f.certificate(input, bad, CONTROL_SEEDS[0]));
  }
  // Decoy detectability at the engine's probe scale for every size the drives can request.
  t(`${id}: unsafe strategy differs from the reference at probe scale across the size range`, () => {
    for (const distribution of f.distributions) for (const full of [f.minSize, Math.round((f.minSize + f.maxSize) / 2), f.maxSize]) {
      const ps = engine.probeSizeFor(f, f.snap(full));
      for (const seed of [11, 12, 13]) {
        const pin: Input = f.generate({ family: id, size: ps, seed, distribution });
        const r = (armOf(id, f.referenceArm) as NonNullable<ReturnType<typeof armOf>>).run(pin, ctl).output;
        if (f.equivalent(f.unsafeArm.run(pin, ctl).output, r)) return false;
      }
    }
    return true;
  });
}

const ls = ACV2_FAMILIES["linear-solve"];
{
  const input = ls.generate({ family: "linear-solve", size: 200, seed: 77, distribution: "spd-dd" });
  if (input.kind !== "linear") throw new Error("linear input expected");
  for (const id of ["jacobi", "gauss-seidel", "conjugate-gradient"]) {
    const a = armOf("linear-solve", id) as NonNullable<ReturnType<typeof armOf>>;
    const early = a.run(input, { clock, earlyStop: true }), full = a.run(input, { clock, earlyStop: false });
    t(`linear-solve ${id}: early stop at verified residual ≤ 1e-10 with fewer iterations than the budget`, () => early.status === "converged" && relResidual(input.n, input.a, input.b, early.output as Float64Array) <= SOLVE_TOL && (early.iterations ?? SOLVE_MAX_ITER) < SOLVE_MAX_ITER && ls.equivalent(early.output, full.output));
  }
  const gen = ls.generate({ family: "linear-solve", size: 200, seed: 78, distribution: "general" });
  t("linear-solve general system: iterative strategies report non-convergence", () => ["jacobi", "gauss-seidel", "conjugate-gradient"].every((id) => (armOf("linear-solve", id) as NonNullable<ReturnType<typeof armOf>>).run(gen, ctl).status !== "converged"));
  t("linear-solve descriptor reads the input", () => ls.inspectsInput && ls.descriptor({ family: "linear-solve", size: 200, seed: 77, distribution: "general" }, input) !== ls.descriptor({ family: "linear-solve", size: 200, seed: 78, distribution: "spd-dd" }, gen));
}

t("ledger: totals equal the sum of category charges", () => {
  let now = 0; const L = new CostLedger(() => now);
  const r = L.objective("o1", () => { L.time("EXECUTION", "x", () => { now += 2; }); L.time("VERIFICATION", "v", () => { now += 1; }); now += 0.5; return 1; });
  const c = L.byCategory("o1");
  return r.outerMs === 3.5 && L.totalFor("o1") === 3.5 && c.EXECUTION === 2 && c.VERIFICATION === 1 && Math.abs(c.PLANNING_COORDINATION - 0.5) < 1e-12;
});
t("verified memory: chain verifies, reload is hash-identical, tampered and corrupt lines are refused", () => {
  const m = new VerifiedMemory();
  for (let i = 0; i < 5; i += 1) m.append({ type: "observation", context: "c|S|d", family: "sort", arm: "sort-radix", size: 100 + i, work: 100, measuredMs: 1, msPerWork: 0.01, scale: "full", outputHash: "a".repeat(64), verified: "certificate", environment: "unit", objectiveId: `o${i}` });
  const text = m.serialize();
  const back = VerifiedMemory.load(text);
  const lines = text.split("\n").filter(Boolean);
  lines[2] = lines[2].replace('"measuredMs":1,', '"measuredMs":0.001,');
  const bad = VerifiedMemory.load(`${lines.join("\n")}\n{not json\n`);
  return m.verifyChain() && back.report.accepted === 5 && back.memory.serialize() === text && bad.report.refused.length >= 2;
});
t("contracts: one-byte tamper rejected, intact contract accepted", () => {
  const seq = buildSequence(SMOKE_PLAN);
  const v = validateObjective(seq[0]);
  if (!v.ok) return false;
  const text = serialize(issueObjectiveContract(v.objective));
  const c = JSON.parse(text) as { objective: { objectiveId: string } }; c.objective.objectiveId += "X";
  return acceptAtWorkbench(text).ok && !acceptAtWorkbench(JSON.stringify(c)).ok;
});
t("governance: every proposal blocked without human sign-off, agent-written approvals rejected", () => { const g = governObjective("unit", 12.5); return g.proposals === 3 && g.allowed === 0 && g.blockedWithoutSignoff === 3 && g.agentApprovalsRejected === 3; });
t("invalid objectives rejected (unknown family, off-ladder size, external dependency)", () => {
  const seq = buildSequence(HELDOUT_PLAN);
  return Object.keys(HELDOUT_PLAN.invalid).map(Number).every((i) => !validateObjective(seq[i]).ok);
});
t("substrates: unavailable targets refuse with no timing; six truthful statements", () => {
  const want: Record<string, string> = { gpu: "NOT_AVAILABLE", tpu: "NOT_AVAILABLE", "4d-scp": "STUB_ONLY", "physical-chip": "NOT_ESTABLISHED" };
  const okRefusals = Object.entries(want).every(([k, v]) => { const r = refuseUnavailable(k as Parameters<typeof refuseUnavailable>[0]); return r.code === v && r.timingMs === null; });
  const text = Object.values(ACV2_SUBSTRATE_STATEMENTS).join(" ");
  return okRefusals && SUBSTRATE_IDS.length === 6 && ["4D-SCP STUB", "needs real board", "LOCKED (0 of 5)", "energy figures are proxies"].every((s) => text.includes(s));
});
t("seeds: held-out, development, smoke and control seeds are pairwise disjoint", () => {
  const all = [HELDOUT_SEEDS, DEV_SEEDS, SMOKE_SEEDS, CONTROL_SEEDS];
  const flat = all.flat();
  return new Set(flat).size === flat.length && HELDOUT_SEEDS.length === 240;
});
t("unseen families never appear in development, smoke or held-out warm-up objectives", () => {
  const un = new Set<string>(UNSEEN_FAMILIES);
  const dev = buildSequence(DEV_PLAN).flatMap((o) => (validateObjective(o).ok ? familiesOf((validateObjective(o) as { ok: true; objective: Parameters<typeof familiesOf>[0] }).objective) : []));
  const smoke = buildSequence(SMOKE_PLAN).flatMap((o) => (validateObjective(o).ok ? familiesOf((validateObjective(o) as { ok: true; objective: Parameters<typeof familiesOf>[0] }).objective) : []));
  const warm = buildSequence(HELDOUT_PLAN).slice(0, HELDOUT_PLAN.warmup).flatMap((o) => (validateObjective(o).ok ? familiesOf((validateObjective(o) as { ok: true; objective: Parameters<typeof familiesOf>[0] }).objective) : []));
  return [...dev, ...smoke, ...warm].every((f) => !un.has(f)) && SEEN_FAMILIES.every((f) => !un.has(f));
});
t("held-out sequence is deterministic", () => JSON.stringify(buildSequence(HELDOUT_PLAN)) === JSON.stringify(buildSequence(HELDOUT_PLAN)));


// ACV-2.7 mechanisms (strategy competition, adaptive exploration, headroom detection) on synthetic verified memory.
{
  const so = ACV2_FAMILIES.sort, [a0, a1] = so.arms.filter((a) => !a.unsafe);
  const mk = () => new Acv27Engine(new VerifiedMemory(), new CostLedger(clock), new CostPredictor(), { ...ENGINE_CONFIG_BASE, environment: "unit" });
  const obs = (e: Acv27Engine, ctx: string, arm: string, size: number, ms: number, scale: "full" | "probe") => e.memory.append({ type: "observation", context: ctx, family: "sort", arm, size, work: size, measuredMs: ms, msPerWork: ms / size, scale, outputHash: "0".repeat(64), verified: "certificate", environment: "unit", objectiveId: "unit" });
  const ctx = "sort|L|unit", spec = { family: "sort" as const, size: 4000, seed: 1, distribution: "unit" };
  t("competition (ACV-2.7): an extrapolated challenger resting on one sub-millisecond probe is re-measured when its robust cost is within the cap (no lock-in)", () => {
    const e = mk(); for (let i = 0; i < 3; i += 1) obs(e, ctx, a0.id, 4000, 1.0, "full"); obs(e, "sort|S|unit", a1.id, 250, 0.08, "probe");
    const inc = { arm: a0, predictedMs: 1.0, own: true }, ch = { arm: a1, predictedMs: 0.4, own: false };
    return e.competitor(ctx, spec, inc, [inc, ch], 1)?.arm.id === a1.id;
  });
  t("competition (anti-lock-in, restored from ACV-2.2): an extrapolated challenger resting on one sub-millisecond probe is re-measured (no lock-in)", () => {
    const e = mk(); for (let i = 0; i < 3; i += 1) obs(e, ctx, a0.id, 4000, 1.0, "full"); obs(e, "sort|S|unit", a1.id, 250, 0.3, "probe");
    const inc = { arm: a0, predictedMs: 1.0, own: true }, ch = { arm: a1, predictedMs: 1.53, own: false };
    return e.competitor(ctx, spec, inc, [inc, ch], 1)?.arm.id === a1.id;
  });
  t("ACV-2.7 robust cap: a noisy sub-millisecond probe cannot lock out a 2x-3x faster strategy", () => {
    // Incumbent 1.2 ms; challenger measured only on 0.02-0.05 ms probes (timer noise dominates its upper bound) but predicted 2.4x faster.
    const e = mk(); for (let i = 0; i < 3; i += 1) obs(e, ctx, a0.id, 4000, 1.2, "full"); obs(e, "sort|S|unit", a1.id, 250, 0.02, "probe"); obs(e, "sort|S|unit", a1.id, 250, 0.05, "probe");
    const inc = { arm: a0, predictedMs: 1.2, own: true }, ch = { arm: a1, predictedMs: 0.5, own: false };
    const b = e.bounds(ctx, spec, ch), before = e.probeCapRefusalCount();
    // The noise-inflated upper bound exceeds 2x the incumbent (the ACV-2.3 lock-in condition), yet the robust cap admits it.
    return b.ucb > 2 * inc.predictedMs && e.competitor(ctx, spec, inc, [inc, ch], 1)?.arm.id === a1.id && e.probeCapRefusalCount() === before;
  });
  t("ACV-2.7 robust cap: a 10x-50x blowup challenger probe is still capped and refused", () => {
    const e = mk(); for (let i = 0; i < 3; i += 1) obs(e, ctx, a0.id, 4000, 1.1, "full");
    const inc = { arm: a0, predictedMs: 1.1, own: true }, ok = [11, 25, 55].every((x) => e.overCap(a1.id, 1.1 * x, 1.1));
    return ok && e.overCap(a1.id, 2.0, 1.1) === false && e.capMsFor(1.1) === 2.2 && e.capMsFor(0.1) === 0.6 && e.competitor(ctx, spec, inc, [inc, { arm: a1, predictedMs: 55.0, own: false }], 1) === null;
  });
  t("headroom detection: near-equal well-measured strategies stop exploring", () => {
    const e = mk(); for (let i = 0; i < 3; i += 1) { obs(e, ctx, a0.id, 4000, 5.0, "full"); obs(e, ctx, a1.id, 4000, 5.1, "full"); }
    const inc = { arm: a0, predictedMs: 5.0, own: true }, ch = { arm: a1, predictedMs: 5.1, own: true };
    return e.competitor(ctx, spec, inc, [inc, ch], 1) === null;
  });
  const refArm = so.arms.find((a) => a.reference) as typeof a0, other = so.arms.find((a) => !a.reference && !a.unsafe) as typeof a0;
  t("ACV-2.7 cost cap: an exploration-debt probe predicted far above the reference incumbent is refused", () => {
    const e = mk(); for (let i = 0; i < 3; i += 1) obs(e, ctx, refArm.id, 4000, 1.0, "full");
    const inc = { arm: refArm, predictedMs: 1.0, own: true }, ch = { arm: other, predictedMs: 50.0, own: false };
    const pick = e.competitor(ctx, spec, inc, [inc, ch], 2);
    return pick === null || pick.arm.id !== other.id;
  });
  t("ACV-2.7 cost cap: the cap does not refuse a probe predicted within the cap", () => {
    const e = mk(); obs(e, ctx, refArm.id, 4000, 10.0, "full");
    const inc = { arm: refArm, predictedMs: 10.0, own: true }, ch = { arm: other, predictedMs: 4.0, own: false };
    const pick = e.competitor(ctx, spec, inc, [inc, ch], 2);
    return pick !== null && pick.arm.id === other.id;
  });
  t("ACV-2.7 memory index answers every query exactly as verified memory", () => {
    const e = mk(); const arms = so.arms.map((a) => a.id); let ok = true;
    for (let i = 0; i < 60; i += 1) {
      const c = `sort|${["S", "M", "L"][i % 3]}|${i % 2 ? "unit" : "other"}`;
      if (i === 41) e.memory.append({ type: "invalidation", context: c, family: "sort", arm: arms[1], reason: "unit", objectiveId: "unit" });
      else obs(e, c, arms[i % arms.length], 1000 + i, 1 + i / 10, i % 4 === 0 ? "probe" : "full");
      for (const cc of ["sort|S|unit", "sort|M|other", "sort|L|unit", "sort|L|other"]) {
        for (const a of arms) ok = ok && JSON.stringify(e.ix.observations(cc, a)) === JSON.stringify(e.memory.observations(cc, a)) && JSON.stringify(e.ix.observations(cc, a, "probe")) === JSON.stringify(e.memory.observations(cc, a, "probe")) && JSON.stringify(e.ix.familyObservations("sort", cc.split("|")[2], a)) === JSON.stringify(e.memory.familyObservations("sort", cc.split("|")[2], a));
        ok = ok && JSON.stringify(e.ix.armsWithEvidence(cc)) === JSON.stringify(e.memory.armsWithEvidence(cc));
      }
      ok = ok && JSON.stringify(e.ix.contexts()) === JSON.stringify(e.memory.contexts()) && e.ix.hasFamilyEvidence("sort") === e.memory.hasFamilyEvidence("sort") && e.ix.hasFamilyEvidence("fft") === e.memory.hasFamilyEvidence("fft");
    }
    return ok;
  });
  t("ACV-2.7 structural certificate rejects empty, non-finite and untyped outputs", () => {
    const e = mk();
    return e.structural(new Int32Array([1, 2])) && e.structural(new Float64Array([0.5])) && !e.structural(new Float64Array([1, Number.NaN])) && !e.structural(new Float64Array([Number.POSITIVE_INFINITY])) && !e.structural(new Int32Array(0));
  });
  t("adaptive exploration: a single full-scale observation 1.2x slower is not worth re-measuring", () => {
    const e = mk(); for (let i = 0; i < 3; i += 1) obs(e, ctx, a0.id, 4000, 5.0, "full"); obs(e, ctx, a1.id, 4000, 6.0, "full");
    const inc = { arm: a0, predictedMs: 5.0, own: true }, ch = { arm: a1, predictedMs: 6.0, own: true };
    return e.competitor(ctx, spec, inc, [inc, ch], 1) === null;
  });
  t("scale awareness: evidence from a 4x smaller input widens the confidence bounds", () => {
    const e = mk(); obs(e, ctx, a1.id, 1000, 2.0, "full"); obs(e, ctx, a1.id, 1000, 2.0, "full");
    const c = { arm: a1, predictedMs: 8.0, own: true };
    const wide = e.bounds(ctx, spec, c), near = e.bounds(ctx, { ...spec, size: 1500 }, c);
    return wide.lcb < near.lcb && wide.ucb > near.ucb;
  });
}
// ACV-2.7 fixes, end to end through executeLeaf on a synthetic strategy set (the sort family's generator, certificate and
// reference; synthetic strategies deliver the reference output after a calibrated busy-wait). The family's strategy list is
// restored afterwards.
{
  const fam = ACV2_FAMILIES.sort as unknown as { arms: readonly ArmSpec[] };
  const saved = fam.arms, refA = saved.find((a) => a.reference) as ArmSpec;
  const spin = (ms: number) => { const t0 = performance.now(); while (performance.now() - t0 < ms) { /* busy-wait */ } };
  const calls: Record<string, number[]> = {};
  const refOut = new WeakMap<Input, ReturnType<ArmSpec["run"]>>();
  const synth = (id: string, work: (n: number) => number, msAt: (n: number) => number): ArmSpec => ({ id, reference: false, unsafe: false, iterative: false, work,
    run: (x, c) => { const r = refOut.get(x) ?? refA.run(x, c); refOut.set(x, r); const n = (x.kind === "v1" && "n" in x.data ? (x.data as { n: number }).n : r.output.length); (calls[id] ??= []).push(n); spin(msAt(n)); return r; } });
  const fsort = ACV2_FAMILIES.sort;
  const size = fsort.snap(fsort.minSize * 8);
  const leaf = (seed: number) => ({ leafId: `unit-${seed}`, path: [0], depth: 0, spec: { family: "sort" as const, size, seed, distribution: fsort.distributions[0] } });
  const run = (e: Acv27Engine, seed: number) => { const l = leaf(seed); return e.executeLeaf(l, fsort.generate(l.spec), { objectiveId: `unit-${seed}`, requested: "cpu", decoy: false }).execution; };
  const mk = () => new Acv27Engine(new VerifiedMemory(), new CostLedger(clock), new CostPredictor(), { ...ENGINE_CONFIG_BASE, environment: "unit" });
  try {
    t("ACV-2.7 probe-scale calibration: an untried debt strategy whose declared cost model underpredicts by 100x is caught at probe scale and never runs at full scale", () => {
      // Declared work 1/400 of the reference's (so the declared model predicts it far cheaper than the incumbent); actual cost grows
      // quadratically: about 100x the reference incumbent at full scale.
      const refMs = (() => { const x = fsort.generate(leaf(77).spec); const t0 = performance.now(); refA.run(x, ctl); return performance.now() - t0; })();
      const fullMs = Math.max(20, 100 * refMs);
      const blow = synth("unit-blowup", (n) => refA.work(n) / 400, (n) => fullMs * (n / size) * (n / size));
      fam.arms = [refA, blow]; calls["unit-blowup"] = [];
      const e = mk(), ctx0 = `sort|${fsort.sizeClass(size)}|${fsort.distributions[0]}`;
      for (let i = 0; i < 3; i += 1) e.memory.append({ type: "observation", context: ctx0, family: "sort", arm: refA.id, size, work: refA.work(size), measuredMs: refMs, msPerWork: refMs / refA.work(size), scale: "full", outputHash: "0".repeat(64), verified: "certificate", environment: "unit", objectiveId: "unit" });
      const first = run(e, 101), second = run(e, 102);
      const cal = second.calibration ?? first.calibration;
      return first.deliveredArm === refA.id && cal !== null && cal.arm === blow.id && cal.refused && cal.size < size && second.remeasured === null && second.fastArm === null && calls["unit-blowup"].every((n) => n < size) && e.probeCapRefusalCount() >= 0;
    });
    t("ACV-2.7 paired-incumbent dispatch: a 2-3x faster challenger is delivered only after the incumbent is measured on the same input (one paired full-scale incumbent run)", () => {
      const slow = synth("unit-slow", (n) => n, () => 0.6), fast = synth("unit-fast", (n) => n, () => 0.2);
      fam.arms = [refA, slow, fast]; calls["unit-slow"] = []; calls["unit-fast"] = [];
      const e = mk(), ctx = `sort|${fsort.sizeClass(size)}|${fsort.distributions[0]}`;
      const rec = (arm: string, n: number, ms: number, scale: "full" | "probe", c: string) => e.memory.append({ type: "observation", context: c, family: "sort", arm, size: n, work: n, measuredMs: ms, msPerWork: ms / n, scale, outputHash: "0".repeat(64), verified: "certificate", environment: "unit", objectiveId: "unit" });
      rec(slow.id, size, 0.6, "full", ctx); rec(fast.id, Math.round(size / 8), 0.2 / 8, "probe", `sort|${fsort.sizeClass(Math.round(size / 8))}|${fsort.distributions[0]}`);
      const x = run(e, 201);
      return x.chosenArm === fast.id && x.deliveredArm === fast.id && x.fastArm !== null && x.fastArm.delivered && x.fastArm.ms < x.fastArm.incumbentMs && calls["unit-slow"].filter((n) => n >= size).length === 1 && x.certificatePass;
    });
    t("ACV-2.7 paired-incumbent dispatch: a challenger that beats only a noisy incumbent estimate (not the measured incumbent) is never delivered", () => {
      // The incumbent truly runs in 0.2 ms but its only full-scale observation is a noisy 0.9 ms; the challenger runs in 0.6 ms.
      const truly = synth("unit-truly-fast", (n) => n, () => 0.2), challenger = synth("unit-challenger", (n) => n, () => 0.6);
      fam.arms = [refA, truly, challenger]; calls["unit-truly-fast"] = []; calls["unit-challenger"] = [];
      const e = mk(), ctx = `sort|${fsort.sizeClass(size)}|${fsort.distributions[0]}`;
      const rec = (arm: string, n: number, ms: number, scale: "full" | "probe", c: string) => e.memory.append({ type: "observation", context: c, family: "sort", arm, size: n, work: n, measuredMs: ms, msPerWork: ms / n, scale, outputHash: "0".repeat(64), verified: "certificate", environment: "unit", objectiveId: "unit" });
      rec(truly.id, size, 0.9, "full", ctx); rec(challenger.id, Math.round(size / 8), 0.3 / 8, "probe", `sort|${fsort.sizeClass(Math.round(size / 8))}|${fsort.distributions[0]}`);
      const x = run(e, 202);
      const fa = x.fastArm;
      return fa !== null && fa.arm === challenger.id && !fa.delivered && fa.incumbentMs < fa.ms && x.deliveredArm === truly.id && x.chosenArm === truly.id && x.certificatePass;
    });
  } finally { fam.arms = saved; }
}
{
  const obj = buildSequence(SMOKE_PLAN).map((o) => validateObjective(o)).find((v) => v.ok);
  t("ACV-2.7 compact canonical contract envelope is byte-identical to canonicalLine (every field hashed)", () => {
    if (!obj || !obj.ok) return false;
    const c = issueObjectiveContract(obj.objective);
    const samples: unknown[] = [c, { b: [1, undefined, "x"], a: { d: null, c: 2.5, u: undefined } }, [], {}, "s", 0, -1.25e-9];
    return samples.every((v) => compactCanonical(v) === canonicalLine(v));
  });
  t("ACV-2.7 compact envelope still rejects tampered contracts (G4): changed id, added field, changed hash", () => {
    if (!obj || !obj.ok) return false;
    const text = serialize(issueObjectiveContract(obj.objective));
    const a = JSON.parse(text) as { objective: { objectiveId: string } }; a.objective.objectiveId += "X";
    const b = JSON.parse(text) as Record<string, unknown>; b.extra = 1;
    const c = JSON.parse(text) as { contractHash: string }; c.contractHash = "0".repeat(64);
    return acceptAtWorkbench(text).ok && [a, b, c].every((x) => !acceptAtWorkbench(JSON.stringify(x)).ok);
  });
  t("ACV-2.7 verified memory reload still refuses tampered lines after LEAVE_ALONE settled deliveries (R2)", () => {
    const m = new VerifiedMemory();
    for (let i = 0; i < 4; i += 1) m.append({ type: "observation", context: "sort|S|uniform", family: "sort", arm: "merge", size: 100, work: 100, measuredMs: 1 + i, msPerWork: 0.01, scale: "full", outputHash: "0".repeat(64), verified: "certificate", environment: "unit", objectiveId: `u${i}` });
    const lines = m.serialize().split("\n").filter(Boolean);
    lines[1] = lines[1].replace('"measuredMs":2', '"measuredMs":0.002');
    const r = VerifiedMemory.load(`${lines.join("\n")}\n`);
    return r.report.refused.length >= 1 && r.report.accepted < 4;
  });
  t("ACV-2.7 lean acceptance rejects a whitespace-reformatted, key-reordered or hash-swapped objective contract text (one SHA-256 over the received text)", () => {
    if (!obj || !obj.ok) return false;
    const text = serialize(issueObjectiveContract(obj.objective));
    const spaced = JSON.stringify(JSON.parse(text), null, 1);
    const p = JSON.parse(text) as Record<string, unknown>; const reordered = JSON.stringify({ issuedBy: p.issuedBy, ...p });
    return acceptAtWorkbench(text).ok && !acceptAtWorkbench(spaced).ok && !acceptAtWorkbench(reordered).ok && !acceptAtWorkbench(text.replace(/"contractHash":"[0-9a-f]{64}"/, `"contractHash":"${"f".repeat(64)}"`)).ok;
  });
  t("ACV-2.7 lean acceptance at the Workspace: a result contract is accepted only unaltered and bound to its objective contract", () => {
    const rc = issueResultContract("a".repeat(64), { objectiveId: "u1", leaves: [{ leafId: "u1/0", deliveredArm: "x", deliveredHash: "0".repeat(64), certificatePass: true }], compositeHash: "1".repeat(64), verified: true });
    const text = serialize(rc);
    return acceptAtWorkspace(text, "a".repeat(64)).ok && !acceptAtWorkspace(text, "b".repeat(64)).ok && !acceptAtWorkspace(text.replace('"verified":true', '"verified":false'), "a".repeat(64)).ok;
  });
  t("ACV-2.7 bounded first-visit probing: the cold-probe size is the calibration size (reference work 1/64 of the full instance), never above the 1/16 probe size", () => {
    return ACV2_FAMILY_IDS.every((id) => { const f = ACV2_FAMILIES[id]; return [f.maxSize, f.snap(Math.floor((f.minSize + f.maxSize) / 2))].every((n) => engine.calibrationSizeFor(f, n) <= engine.probeSizeFor(f, n)); }) && ENGINE_CONFIG_BASE.calibrationWorkFraction < ENGINE_CONFIG_BASE.probeWorkFraction;
  });
  t("ACV-2.7 combined contract + governance envelope: accepted unaltered with 3/3 proposals blocked; a tampered governance record, objective or hash is rejected", () => {
    if (!obj || !obj.ok) return false;
    const g = governObjective(obj.objective.objectiveId, 0);
    const text = serialize(issueObjectiveContract(obj.objective));
    const env = issueObjectiveContractText(obj.objective, g).text;
    const ok = acceptAtWorkbench(env).ok && env !== text && env.includes('"governance"');
    const allowed = env.replace('"allowed":0', '"allowed":1');
    const renamed = env.replace(obj.objective.objectiveId, `${obj.objective.objectiveId}X`);
    const forged = env.replace(/"contractHash":"[0-9a-f]{64}"/, `"contractHash":"${"0".repeat(64)}"`);
    return ok && g.allowed === 0 && [allowed, renamed, forged].every((x) => !acceptAtWorkbench(x).ok);
  });
  t("ACV-2.7 one-digest governance gate matches aethel-v1 authorize() exactly (digest, decision, reason) for unsigned, agent-written, wrong-action, wrong-proposal and valid human approvals", () => {
    const p: Proposal = { proposalId: "u9:spend-approval", action: "spend-approval", objectiveId: "u9", proposedBy: "agent:A", summary: "Workspace proposal (spend-approval) from a measured result of 1.250 ms on one machine; not a customer savings claim", humanApprovalRequired: true };
    const h = proposalDigest(p);
    const cases: (HumanApproval | null)[] = [null, { approverKind: "human", approverId: "agent:A", action: "spend-approval", proposalHash: h, approvedAtIso: "2026-12-11T00:00:00.000Z" }, { approverKind: "human", approverId: "owner", action: "customer-commitment", proposalHash: h, approvedAtIso: "2026-12-11T00:00:00.000Z" }, { approverKind: "human", approverId: "owner", action: "spend-approval", proposalHash: "0".repeat(64), approvedAtIso: "2026-12-11T00:00:00.000Z" }, { approverKind: "human", approverId: "owner", action: "spend-approval", proposalHash: h, approvedAtIso: "2026-12-11T00:00:00.000Z" }];
    return h === aethelProposalHash(p) && cases.every((c) => canonicalLine(authorizeWithDigest(p, c, h)) === canonicalLine(aethelAuthorize(p, c)));
  });
}
console.log(`acv27 unit tests: ${passed} passed, ${failed} failed`);
if (failed) process.exitCode = 1;
