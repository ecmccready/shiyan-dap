/**
 * TRC-1 + ACVR-2 Amendment F — learning procedure: #117's learnStoppingPolicyE with E2's blanket double development sweep
 * replaced by F2 (protocol-f.ts F2_RULE): every induced sweep point measured once (E1 + D1), then one charged
 * re-measurement of each spike point and each point on the tau decision boundary, the lower price kept, tau reselected by
 * C2's bootstrap-averaged rule (learnTauBaggedC, imported read-only, tie rule unchanged). Calibration, development A / B
 * and the key pass are #117's. Every measurement, first and second, is an itemized CREATE ledger line.
 */
import { join } from "node:path";
import { rmSync } from "node:fs";
import { TAU_GRID_TRC1, contractIdTRC1, depthForTRC1, WORKLOAD_CONTRACT_TRC1, validateWorkloadTRC1, type EnvTRC1, type RoundTRC1, type RunRecordTRC1, type WorkloadSpecTRC1, type WorkloadTRC1 } from "@/engine/trc1";
import { keyPassTRC1A } from "@/lib/capability/engine/trc1a/arms-trc1a";
import { inducedDepthsTRC1A } from "@/lib/capability/engine/trc1a/learn-trc1a";
import { StoreB } from "@/lib/capability/engine/trc1b/store-b";
import { CALIBRATION_REPS_B } from "@/lib/capability/engine/trc1b/workspace/learn-policy-b";
import { calibrateCostModelACVR2 } from "@/engine/acvr2/cost-model";
import { policyBodyACVR2 } from "@/engine/policy/policy";
import { measureWorkloadF, oracleOfF, remeasureF, singleArmSpecsF, tokensOfF, type RemeasureF } from "@/workbench/execution-f/executor-f";
import { learnTauBaggedC } from "@/lib/capability/engine/trc1c/workspace/learn-policy-c";
import type { LearnItemACVR2, LearnResultACVR2 } from "@/workspace/orchestration/learn-policy";

export const REMEASURE_SPIKE_FACTOR_F = 1.5;
export const REMEASURE_BOUNDARY_REGRET_F = 0.05;

const median = (x: readonly number[]) => { const s = [...x].sort((a, b) => a - b); const n = s.length; return n % 2 ? s[(n - 1) / 2]! : (s[n / 2 - 1]! + s[n / 2]!) / 2; };
type SweepF = { id: string; L: number; ratios: number[]; measured: Record<number, number> };
/** F2's selection of points to re-measure, from the first measurements only. */
export function remeasurePointsF(sweeps: readonly SweepF[], meanRegret: readonly number[], grid: readonly number[]): Map<string, Map<string, RemeasureF["reason"]>> {
  const mn = Math.min(...meanRegret);
  const near = grid.filter((_, i) => meanRegret[i]! <= mn + REMEASURE_BOUNDARY_REGRET_F);
  const out = new Map<string, Map<string, RemeasureF["reason"]>>();
  for (const s of sweeps) {
    const pts = new Map<string, RemeasureF["reason"]>();
    const vals = Object.values(s.measured);
    const med = median(vals);
    for (const [d, v] of Object.entries(s.measured)) if (v > REMEASURE_SPIKE_FACTOR_F * med) pts.set(`E@${d}`, "spike");
    for (const t of near) { const a = `E@${depthForTRC1(s.ratios, t)}`; pts.set(a, pts.get(a) === "spike" ? "spike+boundary" : pts.get(a) ?? "boundary"); }
    out.set(s.id, pts);
  }
  return out;
}

export function learnStoppingPolicyF(a: { dev: readonly WorkloadSpecTRC1[]; env: EnvTRC1; price: number; dir: string; verifySeed: number; orderSeed: number; calibrationSeed: number; baggingSeed: number; version: number; supersedes: string | null; backend: string; log: (s: string) => void }): LearnResultACVR2 & { tauSelection: ReturnType<typeof learnTauBaggedC>; firstTauSelection: ReturnType<typeof learnTauBaggedC>; remeasured: { workload: string; arm: string; reason: string }[] } {
  const items: LearnItemACVR2[] = [];
  const cal = calibrateCostModelACVR2(a.env, a.calibrationSeed, CALIBRATION_REPS_B);
  items.push({ item: "cost-model calibration", ns: cal.ns, priced: (cal.ns * a.price) / 1e9, workload: null });
  let runs: RunRecordTRC1[] = [];
  const rounds: RoundTRC1[] = [];
  const ws = new Map<string, WorkloadTRC1>();
  const oracles = new Map<string, string>();
  const keyPasses: LearnResultACVR2["keyPasses"] = [];
  const base = (s: WorkloadSpecTRC1, i: number) => ({ store: new StoreB(a.env), env: a.env, verifySeed: a.verifySeed + i, scratch: join(a.dir, `scratch-learn-${process.pid}.jsonl`), label: s.id, policyId: "learning", frozen: cal.model });
  a.dev.forEach((s, i) => {
    const w = tokensOfF(s);
    if (!validateWorkloadTRC1(w).ok) throw new Error(`development workload ${s.id} violates the contract`);
    ws.set(s.id, w);
    const o = oracleOfF(w);
    oracles.set(s.id, o);
    const kp = keyPassTRC1A(w.tokens);
    const induced = inducedDepthsTRC1A(kp.ratios, TAU_GRID_TRC1);
    keyPasses.push({ workload: s.id, ratios: kp.ratios, ns: kp.ns, ops: kp.ops, priced: (kp.ns * a.price) / 1e9, induced });
    items.push({ item: "key pass", ns: kp.ns, priced: (kp.ns * a.price) / 1e9, workload: s.id });
    const b = base(s, i);
    const m = measureWorkloadF(s, o, singleArmSpecsF(w, ["A", "B", ...induced.map((d) => `E@${d}`)], b), a.orderSeed + i, a.price, "p1-development");
    rmSync(b.scratch, { force: true });
    runs.push(...m.runs); rounds.push(m.round);
    for (const r of m.runs.filter((x) => x.arm.startsWith("E@"))) items.push({ item: `induced sweep ${r.arm} (F2 first measurement)`, ns: r.ledger.ns.total, priced: r.priced, workload: s.id });
    a.log(`learn ${s.id}: A ${m.runs.find((r) => r.arm === "A")!.priced.toExponential(3)} B ${m.runs.find((r) => r.arm === "B")!.priced.toExponential(3)} induced ${induced.join(",")} foreign ${m.round.foreignCores.toFixed(2)}`);
  });
  const sweepsOf = () => a.dev.map((s): SweepF => {
    const rs = runs.filter((r) => r.workload === s.id);
    const kp = keyPasses.find((k) => k.workload === s.id)!;
    return { id: s.id, L: s.gen.L, ratios: kp.ratios, measured: Object.fromEntries(kp.induced.map((d) => [d, rs.find((r) => r.arm === `E@${d}`)!.priced])) };
  });
  // F2 stage 2: re-measure spike and decision-boundary points (selection time charged with the final selection below)
  const tl0 = process.hrtime.bigint();
  const first = learnTauBaggedC(sweepsOf(), TAU_GRID_TRC1, a.baggingSeed);
  const points = remeasurePointsF(sweepsOf(), first.meanRegret, TAU_GRID_TRC1);
  const firstSelectNs = Number(process.hrtime.bigint() - tl0);
  const remeasured: { workload: string; arm: string; reason: string }[] = [];
  a.dev.forEach((s, i) => {
    const pts = points.get(s.id)!;
    if (pts.size === 0) return;
    const b = base(s, i);
    const r = remeasureF(s, oracles.get(s.id)!, ws.get(s.id)!, runs.filter((x) => x.workload === s.id), pts, b, a.orderSeed + 500 + i, a.price, "p1-development-remeasure");
    rmSync(b.scratch, { force: true });
    runs = [...runs.filter((x) => x.workload !== s.id), ...r.runs];
    if (r.round) rounds.push(r.round);
    for (const x of r.second) { items.push({ item: `induced sweep ${x.arm} (F2 re-measurement: ${pts.get(x.arm)})`, ns: x.ledger.ns.total, priced: x.priced, workload: s.id }); remeasured.push({ workload: s.id, arm: x.arm, reason: pts.get(x.arm)! }); }
    a.log(`F2 re-measured ${s.id}: ${[...pts.entries()].map(([k, v]) => `${k} (${v})`).join(", ")}`);
  });
  const tl = process.hrtime.bigint();
  const sweeps = sweepsOf();
  const tauSelection = learnTauBaggedC(sweeps, TAU_GRID_TRC1, a.baggingSeed);
  const tau = { tau: tauSelection.tau, depths: tauSelection.depths, costs: tauSelection.costs, grid: tauSelection.grid };
  const Cof = (arm: string) => { const rs = runs.filter((r) => r.arm === arm); return rs.reduce((x, r) => x + r.priced, 0) / rs.filter((r) => r.correct).length; };
  const C = { A: Cof("A"), B: Cof("B") };
  const baseline = { arm: C.B < C.A ? "B" : "A", C };
  const body = policyBodyACVR2({ version: a.version, supersedes: a.supersedes, contractId: contractIdTRC1(WORKLOAD_CONTRACT_TRC1), tauGrid: TAU_GRID_TRC1, tau: tau.tau, devDepths: tau.depths, sweeps, costModel: cal.model, backend: a.backend, machineSha256: a.env.machineSha256 });
  const learnNs = Number(process.hrtime.bigint() - tl) + firstSelectNs;
  items.push({ item: "selection (F2 first-pass bagged tau, re-measurement choice, final bagged tau, baseline, policy body)", ns: learnNs, priced: (learnNs * a.price) / 1e9, workload: null });
  a.log(`F2: first-pass tau ${first.tau}, ${remeasured.length} re-measured points, final tau ${tauSelection.tau}`);
  return { body, items, runs, rounds, baseline, tau, keyPasses, calibrationNs: cal.ns, learnNs, workloads: ws, oracles, tauSelection, firstTauSelection: first, remeasured };
}
