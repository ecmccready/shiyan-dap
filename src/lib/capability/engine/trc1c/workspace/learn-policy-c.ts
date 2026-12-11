/**
 * TRC-1 + ACVR-2 Amendment C — learning procedure. Amendment B's learnStoppingPolicyB structure (calibration with
 * CALIBRATION_REPS_B, development A / B, key pass, the engine at only the tau-induced depths), with two declared changes:
 *  - C1: arms are measured by measureWorkloadC (no forced collection);
 *  - C2: tau is chosen by bootstrap-averaged selection (learnTauBaggedC) from the same single induced sweep; TRC-1's
 *    learnTauTRC1 argmin is recorded alongside. Every measured cost is returned as an itemized CREATE ledger line.
 */
import { join } from "node:path";
import { rmSync } from "node:fs";
import { TAU_GRID_TRC1, contractIdTRC1, WORKLOAD_CONTRACT_TRC1, validateWorkloadTRC1, prngTRC1, type EnvTRC1, type RoundTRC1, type RunRecordTRC1, type WorkloadSpecTRC1, type WorkloadTRC1 } from "@/engine/trc1";
import { keyPassTRC1A } from "@/lib/capability/engine/trc1a/arms-trc1a";
import { inducedDepthsTRC1A, learnTauInducedTRC1A, type InducedSweepTRC1A } from "@/lib/capability/engine/trc1a/learn-trc1a";
import { depthForTRC1 } from "@/lib/capability/engine/trc1/acvr-trc1";
import { StoreB } from "@/lib/capability/engine/trc1b/store-b";
import { CALIBRATION_REPS_B } from "@/lib/capability/engine/trc1b/workspace/learn-policy-b";
import { calibrateCostModelACVR2 } from "@/engine/acvr2/cost-model";
import { policyBodyACVR2 } from "@/engine/policy/policy";
import { armSpecsC, measureWorkloadC, oracleOfC, tokensOfC } from "@/workbench/execution-c/executor-c";
import type { LearnItemACVR2, LearnResultACVR2 } from "@/workspace/orchestration/learn-policy";

export const TAU_BAGGING_RESAMPLES_C = 1000;

/** C2: for each grid tau, the mean over seeded bootstrap resamples of the development workloads of (summed measured cost at the
 * tau's induced depths) / (that resample's minimum over the grid) - 1; the least mean wins, exact ties go to the larger tau. */
export function learnTauBaggedC(sweeps: readonly InducedSweepTRC1A[], grid: readonly number[], seed: number, resamples = TAU_BAGGING_RESAMPLES_C) {
  const argmin = learnTauInducedTRC1A(sweeps, grid); // asserts no unmeasured point is read; TRC-1's rule, recorded alongside
  const cost = sweeps.map((s) => grid.map((tau) => { const c = s.measured[depthForTRC1(s.ratios, tau)]; if (c === undefined || Number.isNaN(c)) throw new Error("an unmeasured sweep point was read"); return c; }));
  const rng = prngTRC1(seed);
  const meanRegret = grid.map(() => 0);
  for (let b = 0; b < resamples; b += 1) {
    const tot = grid.map(() => 0);
    for (let i = 0; i < sweeps.length; i += 1) { const w = rng() % sweeps.length; for (let g = 0; g < grid.length; g += 1) tot[g]! += cost[w]![g]!; }
    const m = Math.min(...tot);
    for (let g = 0; g < grid.length; g += 1) meanRegret[g]! += (tot[g]! / m - 1) / resamples;
  }
  let best = 0;
  for (let g = 1; g < grid.length; g += 1) if (meanRegret[g]! < meanRegret[best]! || (meanRegret[g] === meanRegret[best] && grid[g]! > grid[best]!)) best = g;
  const tau = grid[best]!;
  return { tau, depths: sweeps.map((s) => depthForTRC1(s.ratios, tau)), costs: argmin.costs, grid: [...grid], meanRegret, resamples, argminTau: argmin.tau, argminDepths: argmin.depths };
}

export function learnStoppingPolicyC(a: { dev: readonly WorkloadSpecTRC1[]; env: EnvTRC1; price: number; dir: string; verifySeed: number; orderSeed: number; calibrationSeed: number; baggingSeed: number; version: number; supersedes: string | null; backend: string; log: (s: string) => void }): LearnResultACVR2 & { tauSelection: ReturnType<typeof learnTauBaggedC> } {
  const items: LearnItemACVR2[] = [];
  const cal = calibrateCostModelACVR2(a.env, a.calibrationSeed, CALIBRATION_REPS_B);
  items.push({ item: "cost-model calibration", ns: cal.ns, priced: (cal.ns * a.price) / 1e9, workload: null });
  const runs: RunRecordTRC1[] = [];
  const rounds: RoundTRC1[] = [];
  const ws = new Map<string, WorkloadTRC1>();
  const oracles = new Map<string, string>();
  const keyPasses: LearnResultACVR2["keyPasses"] = [];
  a.dev.forEach((s, i) => {
    const w = tokensOfC(s);
    if (!validateWorkloadTRC1(w).ok) throw new Error(`development workload ${s.id} violates the contract`);
    ws.set(s.id, w);
    const o = oracleOfC(w);
    oracles.set(s.id, o);
    const kp = keyPassTRC1A(w.tokens);
    const induced = inducedDepthsTRC1A(kp.ratios, TAU_GRID_TRC1);
    keyPasses.push({ workload: s.id, ratios: kp.ratios, ns: kp.ns, ops: kp.ops, priced: (kp.ns * a.price) / 1e9, induced });
    items.push({ item: "key pass", ns: kp.ns, priced: (kp.ns * a.price) / 1e9, workload: s.id });
    const scratch = join(a.dir, `scratch-learn-${process.pid}.jsonl`);
    const m = measureWorkloadC(s, o, armSpecsC(w, ["A", "B", ...induced.map((d) => `E@${d}`)], null, null, { store: new StoreB(a.env), env: a.env, verifySeed: a.verifySeed + i, scratch, label: s.id, policyId: "learning", frozen: cal.model }), a.orderSeed + i, a.price, "p1-development");
    rmSync(scratch, { force: true });
    runs.push(...m.runs); rounds.push(m.round);
    for (const r of m.runs.filter((x) => x.arm.startsWith("E@"))) items.push({ item: `induced sweep ${r.arm}`, ns: r.ledger.ns.total, priced: r.priced, workload: s.id });
    a.log(`learn ${s.id}: A ${m.runs.find((r) => r.arm === "A")!.priced.toExponential(3)} B ${m.runs.find((r) => r.arm === "B")!.priced.toExponential(3)} induced ${induced.join(",")} foreign ${m.round.foreignCores.toFixed(2)}`);
  });
  const tl = process.hrtime.bigint();
  const sweeps = a.dev.map((s) => {
    const rs = runs.filter((r) => r.workload === s.id);
    const kp = keyPasses.find((k) => k.workload === s.id)!;
    return { id: s.id, L: s.gen.L, ratios: kp.ratios, measured: Object.fromEntries(kp.induced.map((d) => [d, rs.find((r) => r.arm === `E@${d}`)!.priced])) };
  });
  const tauSelection = learnTauBaggedC(sweeps, TAU_GRID_TRC1, a.baggingSeed);
  const tau = { tau: tauSelection.tau, depths: tauSelection.depths, costs: tauSelection.costs, grid: tauSelection.grid };
  const Cof = (arm: string) => { const rs = runs.filter((r) => r.arm === arm); return rs.reduce((x, r) => x + r.priced, 0) / rs.filter((r) => r.correct).length; };
  const C = { A: Cof("A"), B: Cof("B") };
  const baseline = { arm: C.B < C.A ? "B" : "A", C };
  const body = policyBodyACVR2({ version: a.version, supersedes: a.supersedes, contractId: contractIdTRC1(WORKLOAD_CONTRACT_TRC1), tauGrid: TAU_GRID_TRC1, tau: tau.tau, devDepths: tau.depths, sweeps, costModel: cal.model, backend: a.backend, machineSha256: a.env.machineSha256 });
  const learnNs = Number(process.hrtime.bigint() - tl);
  items.push({ item: "selection (bagged tau, baseline, policy body)", ns: learnNs, priced: (learnNs * a.price) / 1e9, workload: null });
  return { body, items, runs, rounds, baseline, tau, keyPasses, calibrationNs: cal.ns, learnNs, workloads: ws, oracles, tauSelection };
}
