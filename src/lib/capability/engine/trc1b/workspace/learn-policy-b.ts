/**
 * TRC-1 + ACVR-2 Amendment B — W1 learning procedure (Amendment A's learn-policy.ts, which stays unchanged, with
 * Amendment B's engine in the induced sweep and M3's per-arm collection). Declared change (cheaper learning, still
 * charged in full as CREATE entries): the cost-model calibration uses CALIBRATION_REPS_B = 128 repetitions per primitive
 * instead of 512 (#113's calibration was 0.032227 of the 0.072562 learning charge; its coefficients only order
 * REUSE / TRANSFER against COMPUTE / PROMOTE and feed the predicted-vs-actual record).
 * Original description: Calibrates the
 * cost model, then per development workload: A and B (baseline selection), a measured key-only pass, and the engine at
 * only the depths the tau grid induces (M1); learns tau with TRC-1's unchanged learnTauTRC1 (through M1's induced
 * wrapper); builds the policy body. Every measured cost is returned as itemized ledger lines (CREATE or REFRESH).
 */
import { join } from "node:path";
import { rmSync } from "node:fs";
import { TAU_GRID_TRC1, contractIdTRC1, WORKLOAD_CONTRACT_TRC1, validateWorkloadTRC1, type EnvTRC1, type RoundTRC1, type RunRecordTRC1, type WorkloadSpecTRC1, type WorkloadTRC1 } from "@/engine/trc1";
import { keyPassTRC1A } from "@/lib/capability/engine/trc1a/arms-trc1a";
import { inducedDepthsTRC1A, learnTauInducedTRC1A } from "@/lib/capability/engine/trc1a/learn-trc1a";
import { StoreB } from "@/lib/capability/engine/trc1b/store-b";
import { calibrateCostModelACVR2 } from "@/engine/acvr2/cost-model";
import { policyBodyACVR2 } from "@/engine/policy/policy";
import { armSpecsB, measureWorkloadB, oracleOfB, tokensOfB } from "@/workbench/execution-b/executor-b";
import type { LearnItemACVR2, LearnResultACVR2 } from "@/workspace/orchestration/learn-policy";

export const CALIBRATION_REPS_B = 128;

export function learnStoppingPolicyB(a: { dev: readonly WorkloadSpecTRC1[]; env: EnvTRC1; price: number; dir: string; verifySeed: number; orderSeed: number; calibrationSeed: number; version: number; supersedes: string | null; backend: string; log: (s: string) => void }): LearnResultACVR2 {
  const items: LearnItemACVR2[] = [];
  const cal = calibrateCostModelACVR2(a.env, a.calibrationSeed, CALIBRATION_REPS_B);
  items.push({ item: "cost-model calibration", ns: cal.ns, priced: (cal.ns * a.price) / 1e9, workload: null });
  const runs: RunRecordTRC1[] = [];
  const rounds: RoundTRC1[] = [];
  const ws = new Map<string, WorkloadTRC1>();
  const oracles = new Map<string, string>();
  const keyPasses: LearnResultACVR2["keyPasses"] = [];
  a.dev.forEach((s, i) => {
    const w = tokensOfB(s);
    if (!validateWorkloadTRC1(w).ok) throw new Error(`development workload ${s.id} violates the contract`);
    ws.set(s.id, w);
    const o = oracleOfB(w);
    oracles.set(s.id, o);
    const kp = keyPassTRC1A(w.tokens);
    const induced = inducedDepthsTRC1A(kp.ratios, TAU_GRID_TRC1);
    keyPasses.push({ workload: s.id, ratios: kp.ratios, ns: kp.ns, ops: kp.ops, priced: (kp.ns * a.price) / 1e9, induced });
    items.push({ item: "key pass", ns: kp.ns, priced: (kp.ns * a.price) / 1e9, workload: s.id });
    const scratch = join(a.dir, `scratch-learn-${process.pid}.jsonl`);
    const m = measureWorkloadB(s, o, armSpecsB(w, ["A", "B", ...induced.map((d) => `E@${d}`)], null, null, { store: new StoreB(a.env), env: a.env, verifySeed: a.verifySeed + i, scratch, label: s.id, policyId: "learning", frozen: cal.model }), a.orderSeed + i, a.price, "p1-development");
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
  const tau = learnTauInducedTRC1A(sweeps, TAU_GRID_TRC1);
  const Cof = (arm: string) => { const rs = runs.filter((r) => r.arm === arm); return rs.reduce((x, r) => x + r.priced, 0) / rs.filter((r) => r.correct).length; };
  const C = { A: Cof("A"), B: Cof("B") };
  const baseline = { arm: C.B < C.A ? "B" : "A", C };
  const body = policyBodyACVR2({ version: a.version, supersedes: a.supersedes, contractId: contractIdTRC1(WORKLOAD_CONTRACT_TRC1), tauGrid: TAU_GRID_TRC1, tau: tau.tau, devDepths: tau.depths, sweeps, costModel: cal.model, backend: a.backend, machineSha256: a.env.machineSha256 });
  const learnNs = Number(process.hrtime.bigint() - tl);
  items.push({ item: "selection (tau, baseline, policy body)", ns: learnNs, priced: (learnNs * a.price) / 1e9, workload: null });
  return { body, items, runs, rounds, baseline, tau, keyPasses, calibrationNs: cal.ns, learnNs, workloads: ws, oracles };
}
