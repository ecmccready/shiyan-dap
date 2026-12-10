/**
 * TRC-1 + ACVR-1 evaluation: a pure function of the raw process outputs (P1, P2a, P2b, P3). Recomputed by the check.
 * Cost per correct outcome per arm (ratio of sums, priced wall-clock), learning charged in full to D and E, the paired
 * bootstrap CI, the margin, unseen-family generalization, stopping-depth discovery, restart/reproduction, noise, G1-G9.
 */
import { prngTRC1 } from "./algebra-trc1";
import type { LedgerTRC1 } from "./acvr-trc1";
import {
  BOOTSTRAP_RESAMPLES_TRC1, DEPTH_REGRET_MAX_TRC1, MIN_RELATIVE_MARGIN_TRC1, NOISE_MAX_MAX_TRC1, NOISE_MEAN_MAX_TRC1, BASELINE_CANDIDATES_TRC1, PRIMARY_ARM_TRC1,
} from "./protocol-trc1";

export type RunRecordTRC1 = { readonly workload: string; readonly stream: string; readonly position: number; readonly unseen: boolean; readonly L: number; readonly arm: string; readonly order: number; readonly priced: number; readonly ledger: LedgerTRC1; readonly correct: boolean; readonly oracleSha256: string };
export type RoundTRC1 = { readonly workload: string; readonly group: string; readonly wallSeconds: number; readonly machineBusySeconds: number; readonly processCpuSeconds: number; readonly foreignCores: number };
export type ProbeTRC1 = { readonly group: "contract" | "depth" | "admission" | "self"; readonly name: string; readonly pass: boolean; readonly detail?: string };
export type LoadEvidenceTRC1 = { readonly ok: boolean; readonly reasons: string[]; readonly records: number; readonly batches: number; readonly head: string };
export type P1RawTRC1 = {
  readonly runs: RunRecordTRC1[]; readonly eRuns: RunRecordTRC1[]; readonly rounds: RoundTRC1[]; readonly price: number;
  readonly tau: { tau: number; grid: number[]; costs: number[]; depths: number[] }; readonly baseline: { arm: string; C: Record<string, number> };
  readonly learning: { sweepPriced: number; ePassPriced: number; learnNs: number; total: number }; readonly journal: { head: string; batches: number; records: number; sha256: string };
};
export type P2RawTRC1 = { readonly runs: RunRecordTRC1[]; readonly rounds: RoundTRC1[]; readonly price: number; readonly load: LoadEvidenceTRC1; readonly journalHeadEnd: string; readonly probes: ProbeTRC1[] };
export type DeterministicTRC1 = { readonly workload: string; readonly arm: string; readonly valueSha256: string; readonly depth: number; readonly actions: Record<string, number>; readonly ops: number; readonly merkleRoot: string | null; readonly ratios: number[]; readonly selfChecks: { run: number; failed: number } };
export type P3RawTRC1 = { readonly runs: DeterministicTRC1[]; readonly journalHeadEnd: string; readonly load: LoadEvidenceTRC1 };

export const deterministicOfTRC1 = (r: RunRecordTRC1): DeterministicTRC1 => ({ workload: r.workload, arm: r.arm, valueSha256: r.ledger.valueSha256, depth: r.ledger.depth, actions: r.ledger.actions, ops: r.ledger.ops.total, merkleRoot: r.ledger.merkleRoot, ratios: r.ledger.ratios, selfChecks: r.ledger.selfChecks });
const detKey = (d: DeterministicTRC1) => JSON.stringify([d.workload, d.arm, d.valueSha256, d.depth, d.actions, d.ops, d.merkleRoot, d.ratios.map((x) => x.toFixed(12)), d.selfChecks]);

type Gate = "MET" | "NOT MET" | "INSUFFICIENT_EVIDENCE";
const sum = (xs: readonly number[]) => xs.reduce((s, x) => s + x, 0);

function bootstrap(base: readonly number[], prim: readonly number[], baseOk: readonly number[], primOk: readonly number[], learn: number, seed: number, R: number) {
  const n = base.length;
  const rng = prngTRC1(seed);
  const deltas: number[] = new Array<number>(R);
  for (let r = 0; r < R; r += 1) {
    let sb = 0, sp = 0, cb = 0, cp = 0;
    for (let i = 0; i < n; i += 1) { const j = rng() % n; sb += base[j]!; sp += prim[j]!; cb += baseOk[j]!; cp += primOk[j]!; }
    deltas[r] = sb / cb - (sp + learn) / cp;
  }
  deltas.sort((a, b) => a - b);
  return { lo: deltas[Math.floor(0.025 * R)]!, hi: deltas[Math.floor(0.975 * R)]! };
}

export function evaluateTRC1(p1: P1RawTRC1, p2a: P2RawTRC1, p2b: P2RawTRC1, p3: P3RawTRC1, bootstrapSeed: number) {
  const held = [...p2a.runs, ...p2b.runs];
  const workloads = [...new Set(held.map((r) => r.workload))];
  const byW = new Map<string, Map<string, RunRecordTRC1>>();
  for (const r of held) { if (!byW.has(r.workload)) byW.set(r.workload, new Map()); byW.get(r.workload)!.set(r.arm, r); }
  const run = (w: string, arm: string) => byW.get(w)!.get(arm)!;
  const learn = p1.learning.total;
  const learnFor = (arm: string) => (arm === "D" || arm === "E" ? learn : 0);
  const armStats = (arm: string, ws = workloads, learnShare = 1) => {
    const cost = sum(ws.map((w) => run(w, arm).priced)) + learnFor(arm) * learnShare;
    const correct = ws.filter((w) => run(w, arm).correct).length;
    return { cost, correct, C: correct ? cost / correct : null, ops: sum(ws.map((w) => run(w, arm).ledger.ops.total)), ns: sum(ws.map((w) => run(w, arm).ledger.ns.total)) };
  };
  const arms = ["A", "B", "C", "D", "E"] as const;
  const perArm = Object.fromEntries(arms.map((a) => [a, armStats(a)])) as Record<(typeof arms)[number], ReturnType<typeof armStats>>;
  // F: per workload the cheapest measured fixed depth of E (E@d on a snapshot view of the store; hindsight); reference only.
  const sweepOf = (w: string) => { const L = run(w, "A").L; return Array.from({ length: L + 1 }, (_, d) => run(w, `E@${d}`).priced); };
  const bestDepth = (w: string) => { const s = sweepOf(w); let b = 0; for (let d = 1; d < s.length; d += 1) if (s[d]! < s[b]!) b = d; return b; };
  const fCost = sum(workloads.map((w) => sweepOf(w)[bestDepth(w)]!));
  const perArmF = { cost: fCost, correct: workloads.filter((w) => run(w, `E@${bestDepth(w)}`).correct).length, C: fCost / workloads.length };

  const baseArm = p1.baseline.arm;
  const prim = PRIMARY_ARM_TRC1;
  const compare = (b: string, ws: string[], share: number, seedOffset: number) => {
    const bs = armStats(b, ws, 0), ps = armStats(prim, ws, share);
    const dC = bs.C !== null && ps.C !== null ? bs.C - ps.C : null;
    const ci = bootstrap(ws.map((w) => run(w, b).priced), ws.map((w) => run(w, prim).priced), ws.map((w) => (run(w, b).correct ? 1 : 0)), ws.map((w) => (run(w, prim).correct ? 1 : 0)), learn * share, bootstrapSeed + seedOffset, BOOTSTRAP_RESAMPLES_TRC1);
    return { baseline: b, Cbaseline: bs.C, Cprimary: ps.C, dC, relative: dC !== null && bs.C ? dC / bs.C : null, ci, ciAboveZero: ci.lo > 0, marginMet: dC !== null && bs.C ? dC / bs.C >= MIN_RELATIVE_MARGIN_TRC1 : false };
  };
  const primary = compare(baseArm, workloads, 1, 0);
  const strongestHeld = BASELINE_CANDIDATES_TRC1.reduce((b, a) => ((perArm[a as "A"].C ?? Infinity) < (perArm[b as "A"].C ?? Infinity) ? a : b), BASELINE_CANDIDATES_TRC1[0]!);
  const vsStrongestHeld = compare(strongestHeld, workloads, 1, 1);
  const unseenW = workloads.filter((w) => run(w, "A").unseen);
  const unseen = compare(baseArm, unseenW, unseenW.length / workloads.length, 2);
  const seenW = workloads.filter((w) => !run(w, "A").unseen);

  // stopping depth
  const chosen = workloads.map((w) => ({ workload: w, L: run(w, "A").L, chosen: run(w, "E").ledger.depth, chosenD: run(w, "D").ledger.depth, best: bestDepth(w), sweep: sweepOf(w) }));
  const learnedSweep = sum(chosen.map((c) => c.sweep[c.chosen]!));
  const maxSweep = sum(chosen.map((c) => c.sweep[c.L]!));
  const bestSweep = sum(chosen.map((c) => c.sweep[c.best]!));
  const regret = learnedSweep / bestSweep - 1;
  const depth = {
    tau: p1.tau.tau, perWorkload: chosen.map((c) => ({ workload: c.workload, L: c.L, chosen: c.chosen, best: c.best })), exactMatches: chosen.filter((c) => c.chosen === c.best).length,
    belowMax: chosen.filter((c) => c.chosen < c.L).length, aboveZero: chosen.filter((c) => c.chosen > 0).length, learnedSweep, maxSweep, bestSweep, regret,
    dAndEAgree: chosen.every((c) => c.chosen === c.chosenD),
  };

  // successive workloads (E and baseline by stream position)
  const streams = [...new Set(held.map((r) => r.stream))];
  const successive = streams.map((s) => {
    const ws = workloads.filter((w) => run(w, "A").stream === s).sort((a, b) => run(a, "A").position - run(b, "A").position);
    return { stream: s, E: ws.map((w) => run(w, "E").priced), D: ws.map((w) => run(w, "D").priced), baseline: ws.map((w) => run(w, baseArm).priced), reusedOrTransferred: ws.map((w) => run(w, "E").ledger.actions.REUSE + run(w, "E").ledger.actions.TRANSFER) };
  });
  const famOf = (s: string) => s.replace(/^(smoke-)?(held|unseen)-/, "").split("-")[0]!;
  const families = [...new Set(streams.map(famOf))].map((f) => {
    const ws = workloads.filter((w) => famOf(run(w, "A").stream) === f);
    return { family: f, unseen: ws.some((w) => run(w, "A").unseen), n: ws.length, ...Object.fromEntries(arms.map((a) => [a, sum(ws.map((w) => run(w, a).priced))])) };
  });

  // noise
  const rounds = [...p1.rounds, ...p2a.rounds, ...p2b.rounds];
  const groups = [...new Set(rounds.map((r) => r.group))].map((g) => {
    const rs = rounds.filter((r) => r.group === g);
    const wall = sum(rs.map((r) => r.wallSeconds));
    return { group: g, workloads: rs.length, wallSeconds: wall, foreignCores: Math.max(0, sum(rs.map((r) => r.machineBusySeconds)) - sum(rs.map((r) => r.processCpuSeconds))) / wall };
  });
  const fc = groups.map((r) => r.foreignCores);
  const noise = { mean: sum(fc) / fc.length, max: Math.max(...fc), n: fc.length, groups, pass: sum(fc) / fc.length <= NOISE_MEAN_MAX_TRC1 && Math.max(...fc) <= NOISE_MAX_MAX_TRC1 };

  // reproduction
  const p2det = held.map(deterministicOfTRC1);
  const p3map = new Map(p3.runs.map((d) => [`${d.workload}|${d.arm}`, detKey(d)]));
  const mismatches = p2det.filter((d) => p3map.get(`${d.workload}|${d.arm}`) !== detKey(d)).map((d) => `${d.workload}|${d.arm}`);
  const reproduction = { compared: p2det.length, p3Runs: p3.runs.length, mismatches, journalHeadP2: p2b.journalHeadEnd, journalHeadP3: p3.journalHeadEnd, identical: mismatches.length === 0 && p3.runs.length === p2det.length && p2b.journalHeadEnd === p3.journalHeadEnd };

  const probes = [...p2a.probes, ...p2b.probes];
  const probeOk = (g: ProbeTRC1["group"]) => probes.filter((p) => p.group === g).length > 0 && probes.filter((p) => p.group === g).every((p) => p.pass);
  const allCorrect = held.every((r) => r.correct) && [...p1.runs, ...p1.eRuns].every((r) => r.correct);
  const correctCounts = Object.fromEntries(arms.map((a) => [a, perArm[a].correct]));
  const equalCorrect = arms.every((a) => perArm[a].correct === workloads.length);
  const actionsE = held.filter((r) => r.arm === "E").reduce((acc, r) => { for (const [k, v] of Object.entries(r.ledger.actions)) acc[k] = (acc[k] ?? 0) + v; return acc; }, {} as Record<string, number>);
  const selfFailed = held.filter((r) => r.arm === "E").reduce((s, r) => s + r.ledger.selfChecks.failed, 0) + p1.eRuns.reduce((s, r) => s + r.ledger.selfChecks.failed, 0);
  const recon = held.filter((r) => r.arm === "D" || r.arm === "E" || r.arm.startsWith("E@"));

  const G: Record<string, Gate> = {};
  G.G1 = probeOk("contract") && held.every((r) => r.ledger.actions.ABSTAIN === 0) ? "MET" : "NOT MET";
  G.G2 = held.filter((r) => ["C", "D", "E"].includes(r.arm) || r.arm.startsWith("E@")).every((r) => r.correct) && probeOk("depth") ? "MET" : "NOT MET";
  G.G3 = recon.every((r) => r.ledger.reconstructed === true && typeof r.ledger.merkleRoot === "string") ? "MET" : "NOT MET";
  G.G4 = p2a.load.ok && p2b.load.ok && p3.load.ok && reproduction.identical && probeOk("self") ? "MET" : "NOT MET";
  G.G5 = allCorrect && equalCorrect && selfFailed === 0 ? "MET" : "NOT MET";
  G.G6 = probeOk("admission") && reproduction.identical ? "MET" : "NOT MET";
  const g7 = primary.dC !== null && primary.dC > 0 && primary.ciAboveZero && primary.marginMet && equalCorrect;
  G.G7 = !noise.pass ? "INSUFFICIENT_EVIDENCE" : g7 ? "MET" : "NOT MET";
  const g8 = unseen.dC !== null && unseen.dC > 0 && unseen.ciAboveZero;
  G.G8 = !noise.pass ? "INSUFFICIENT_EVIDENCE" : g8 ? "MET" : "NOT MET";
  G.G9 = depth.dAndEAgree && depth.belowMax >= 1 && depth.aboveZero >= 1 && learnedSweep < maxSweep && regret <= DEPTH_REGRET_MAX_TRC1 ? "MET" : "NOT MET";
  const vals = Object.values(G);
  const verdict: Gate = vals.includes("NOT MET") ? "NOT MET" : vals.includes("INSUFFICIENT_EVIDENCE") ? "INSUFFICIENT_EVIDENCE" : "MET";

  return {
    n: { held: workloads.length, unseen: unseenW.length, seen: seenW.length, dev: new Set(p1.runs.map((r) => r.workload)).size },
    baseline: { devSelected: baseArm, devC: p1.baseline.C, strongestHeld },
    learning: p1.learning, tau: p1.tau,
    perArm, F: perArmF, correctCounts, actionsE, selfFailed,
    primary, vsStrongestHeld, unseen, depth, successive, families, noise, reproduction,
    probes: { total: probes.length, passed: probes.filter((p) => p.pass).length, failed: probes.filter((p) => !p.pass).map((p) => p.name) },
    gates: G, verdict,
  };
}
export type EvaluationTRC1 = ReturnType<typeof evaluateTRC1>;
