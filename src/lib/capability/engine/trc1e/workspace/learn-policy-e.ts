/**
 * TRC-1 + ACVR-2 Amendment E — learning procedure: #116's learnStoppingPolicyD, unchanged (calibration with
 * CALIBRATION_REPS_B, development A / B, key pass, the induced sweep, C2's bootstrap-averaged tau via learnTauBaggedC,
 * imported read-only, its tie rule unchanged), with the declared changes E1 and E2: arms are measured by measureWorkloadE
 * (E1 conditional full collection, D1 minor collection) and every induced sweep arm is measured twice (E2), the lower
 * priced run feeding the tau selection. Every measured cost, BOTH sweep runs included, is an itemized CREATE ledger line.
 */
import { join } from "node:path";
import { rmSync } from "node:fs";
import { TAU_GRID_TRC1, contractIdTRC1, WORKLOAD_CONTRACT_TRC1, validateWorkloadTRC1, type EnvTRC1, type RoundTRC1, type RunRecordTRC1, type WorkloadSpecTRC1, type WorkloadTRC1 } from "@/engine/trc1";
import { keyPassTRC1A } from "@/lib/capability/engine/trc1a/arms-trc1a";
import { inducedDepthsTRC1A } from "@/lib/capability/engine/trc1a/learn-trc1a";
import { StoreB } from "@/lib/capability/engine/trc1b/store-b";
import { CALIBRATION_REPS_B } from "@/lib/capability/engine/trc1b/workspace/learn-policy-b";
import { calibrateCostModelACVR2 } from "@/engine/acvr2/cost-model";
import { policyBodyACVR2 } from "@/engine/policy/policy";
import { armSpecsE, measureWorkloadE, oracleOfE, tokensOfE } from "@/workbench/execution-e/executor-e";
import { learnTauBaggedC } from "@/lib/capability/engine/trc1c/workspace/learn-policy-c";
import type { LearnItemACVR2, LearnResultACVR2 } from "@/workspace/orchestration/learn-policy";

export function learnStoppingPolicyE(a: { dev: readonly WorkloadSpecTRC1[]; env: EnvTRC1; price: number; dir: string; verifySeed: number; orderSeed: number; calibrationSeed: number; baggingSeed: number; version: number; supersedes: string | null; backend: string; log: (s: string) => void }): LearnResultACVR2 & { tauSelection: ReturnType<typeof learnTauBaggedC> } {
  const items: LearnItemACVR2[] = [];
  const cal = calibrateCostModelACVR2(a.env, a.calibrationSeed, CALIBRATION_REPS_B);
  items.push({ item: "cost-model calibration", ns: cal.ns, priced: (cal.ns * a.price) / 1e9, workload: null });
  const runs: RunRecordTRC1[] = [];
  const rounds: RoundTRC1[] = [];
  const ws = new Map<string, WorkloadTRC1>();
  const oracles = new Map<string, string>();
  const keyPasses: LearnResultACVR2["keyPasses"] = [];
  a.dev.forEach((s, i) => {
    const w = tokensOfE(s);
    if (!validateWorkloadTRC1(w).ok) throw new Error(`development workload ${s.id} violates the contract`);
    ws.set(s.id, w);
    const o = oracleOfE(w);
    oracles.set(s.id, o);
    const kp = keyPassTRC1A(w.tokens);
    const induced = inducedDepthsTRC1A(kp.ratios, TAU_GRID_TRC1);
    keyPasses.push({ workload: s.id, ratios: kp.ratios, ns: kp.ns, ops: kp.ops, priced: (kp.ns * a.price) / 1e9, induced });
    items.push({ item: "key pass", ns: kp.ns, priced: (kp.ns * a.price) / 1e9, workload: s.id });
    const scratch = join(a.dir, `scratch-learn-${process.pid}.jsonl`);
    const m = measureWorkloadE(s, o, armSpecsE(w, ["A", "B", ...induced.map((d) => `E@${d}`)], null, null, { store: new StoreB(a.env), env: a.env, verifySeed: a.verifySeed + i, scratch, label: s.id, policyId: "learning", frozen: cal.model }), a.orderSeed + i, a.price, "p1-development");
    rmSync(scratch, { force: true });
    runs.push(...m.runs); rounds.push(m.round);
    for (const r of m.runs.filter((x) => x.arm.startsWith("E@"))) { const rep = r.sweepRepeat; if (!rep) throw new Error("E2: an induced sweep arm ran once"); rep.nsRuns.forEach((ns, k) => items.push({ item: `induced sweep ${r.arm} (E2 run ${k + 1} of 2)`, ns, priced: rep.pricedRuns[k]!, workload: s.id })); }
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
