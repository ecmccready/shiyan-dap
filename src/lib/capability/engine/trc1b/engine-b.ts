/**
 * TRC-1 + ACVR-2 Amendment B — primary arm E″b (recorded as arm E so Amendment A's evaluator re-computes A1-A10 with
 * identical definitions). Same front end, operators (TRC-1's matMulTRC1 through promoteValuesTRC1 / closeValuesTRC1: the
 * algebra kernel is the baselines' kernel, unchanged), interning, Merkle provenance, admission rules A1-A5, independent
 * one-level verification before retention, lean journal and per-unit ACVR-2 cost decision as Amendment A's E″
 * (engine-acvr2.ts, imported read-only for chooseACVR2). What differs:
 *  - M1: admission goes through admitB, which recomputes the checksum of a record that arrived by the deferred loader
 *    at its first admission (counted in ledger.deferredChecks, timed inside this arm's cost);
 *  - M2: the independent one-level check of a computed tetrahedral unit runs allocation-free (same random vector, same
 *    five matrix-vector products modulo p, same counted operations, same verdict) instead of allocating five vectors.
 * Software-runtime evidence on CPUs only.
 */
import { OpsTRC1, MOD_TRC1, leafMatrixTRC1, matHashTRC1, contractIdTRC1, validateWorkloadTRC1, WORKLOAD_CONTRACT_TRC1, type EnvTRC1, type LedgerTRC1, type MatTRC1, type WorkloadContractTRC1 } from "@/engine/trc1";
import { promoteValuesTRC1, compressionRatioTRC1 } from "@/engine/composition";
import { verifyLeafValueTRC1 } from "@/engine/verification";
import { Clock, backEnd, compressFront, foldIds, randomVector, zeroActions, type PlanTRC1A } from "@/lib/capability/engine/trc1a/arms-trc1a";
import { chooseACVR2, type DecisionTallyACVR2, type PredictionACVR2 } from "@/engine/acvr2/engine-acvr2";
import { DECISION_ACTIONS_ACVR2, predictedActionCostACVR2, type CostModelACVR2, type DecisionActionACVR2 } from "@/engine/acvr2/cost-model";
import { admitB, type StoreLikeB } from "./store-b";

export type RunACVR2B = {
  readonly value: MatTRC1;
  readonly ledger: LedgerTRC1 & { readonly checksumRechecks: number; readonly deferredChecks: number; readonly decisions: DecisionTallyACVR2; readonly prediction: PredictionACVR2; readonly abstained: boolean; readonly policyId: string };
};
export type EngineContextACVR2B = {
  readonly store: StoreLikeB; readonly env: EnvTRC1; readonly rng: () => number; readonly journalPath: string; readonly label: string;
  readonly policyId: string; readonly frozen: CostModelACVR2; readonly refined: CostModelACVR2; readonly contract?: WorkloadContractTRC1;
};
const zeroTally = (): DecisionTallyACVR2 => Object.fromEntries(DECISION_ACTIONS_ACVR2.map((a) => [a, { count: 0, predictedNs: 0 }])) as DecisionTallyACVR2;

/**
 * M2: allocation-free one-level check of a tetrahedral unit: v·r == k0·(k1·(k2·(k3·r))) modulo p, with exactly the
 * arithmetic of five matVecTRC1 calls (each product reduced, the sum of four reduced) and the same operation counts.
 */
export function verifyTetB(v: MatTRC1, k0: MatTRC1, k1: MatTRC1, k2: MatTRC1, k3: MatTRC1, r: Float64Array, ops: OpsTRC1): boolean {
  const p = MOD_TRC1;
  let x0 = r[0]!, x1 = r[1]!, x2 = r[2]!, x3 = r[3]!;
  const mats = [k3, k2, k1, k0];
  for (let m = 0; m < 4; m += 1) {
    const a = mats[m]!;
    const y0 = (((a[0]! * x0) % p) + ((a[1]! * x1) % p) + ((a[2]! * x2) % p) + ((a[3]! * x3) % p)) % p;
    const y1 = (((a[4]! * x0) % p) + ((a[5]! * x1) % p) + ((a[6]! * x2) % p) + ((a[7]! * x3) % p)) % p;
    const y2 = (((a[8]! * x0) % p) + ((a[9]! * x1) % p) + ((a[10]! * x2) % p) + ((a[11]! * x3) % p)) % p;
    const y3 = (((a[12]! * x0) % p) + ((a[13]! * x1) % p) + ((a[14]! * x2) % p) + ((a[15]! * x3) % p)) % p;
    x0 = y0; x1 = y1; x2 = y2; x3 = y3;
  }
  const r0 = r[0]!, r1 = r[1]!, r2 = r[2]!, r3 = r[3]!;
  const z0 = (((v[0]! * r0) % p) + ((v[1]! * r1) % p) + ((v[2]! * r2) % p) + ((v[3]! * r3) % p)) % p;
  const z1 = (((v[4]! * r0) % p) + ((v[5]! * r1) % p) + ((v[6]! * r2) % p) + ((v[7]! * r3) % p)) % p;
  const z2 = (((v[8]! * r0) % p) + ((v[9]! * r1) % p) + ((v[10]! * r2) % p) + ((v[11]! * r3) % p)) % p;
  const z3 = (((v[12]! * r0) % p) + ((v[13]! * r1) % p) + ((v[14]! * r2) % p) + ((v[15]! * r3) % p)) % p;
  ops.mul += 80; ops.add += 60; ops.mod += 100;
  return z0 === x0 && z1 === x1 && z2 === x2 && z3 === x3;
}

export function runACVR2B(tokens: Uint8Array, plan: number | PlanTRC1A, ctx: EngineContextACVR2B): RunACVR2B {
  const ops = new OpsTRC1();
  const c = new Clock();
  const actions = zeroActions();
  const tally = zeroTally();
  const contract = ctx.contract ?? WORKLOAD_CONTRACT_TRC1;
  let refinedPred = 0;
  const note = (a: DecisionActionACVR2, k = 1) => { const p = predictedActionCostACVR2(ctx.frozen, a) * k; tally[a].count += k; tally[a].predictedNs += p; refinedPred += predictedActionCostACVR2(ctx.refined, a) * k; };
  if (!validateWorkloadTRC1({ id: ctx.label, family: "contract-check", L: Math.round(Math.log(Math.max(1, tokens.length)) / Math.log(4)), tokens, contract }).ok) {
    actions.ABSTAIN += 1; note("ABSTAIN");
    c.mark("memory");
    const total = c.total();
    return { value: new Float64Array(16), ledger: { ns: { ...c.ns, total }, ops: ops.snapshot(), actions, depth: 0, ratios: [], compressionRatio: 1, bytesStored: 0, valueSha256: "abstained", merkleRoot: null, reconstructed: false, selfChecks: { run: 0, failed: 0 }, checksumRechecks: 0, deferredChecks: 0, decisions: tally, prediction: { frozenNs: 0, refinedNs: 0, actualNs: total, phases: { compose: 0, fold: 0, reconstruct: 0, memory: total }, predictedPhases: { compose: 0, fold: 0, reconstruct: 0, memory: 0 } }, abstained: true, policyId: ctx.policyId } };
  }
  const { comp, provs, ratios } = compressFront(tokens, typeof plan === "number" ? { kind: "tau", tau: plan } : plan, ops, c, actions);
  const running = { env: ctx.env, contract };
  const vals: (MatTRC1 | null)[][] = provs.map((p) => new Array<MatTRC1 | null>(p.length).fill(null));
  let checks = 0, failedChecks = 0, rechecks = 0, deferredChecks = 0;
  const memo = ctx.store.memo;
  const evalNode = (level: number, id: number): MatTRC1 => {
    const have = vals[level]![id];
    if (have) return have;
    const prov = provs[level]![id]!;
    const rec = ctx.store.get(prov);
    const adm = rec ? admitB(rec, prov, running, memo) : null;
    if (adm) { ops.hash += adm.recomputedChecksum ? 1 : 0; rechecks += adm.recomputedChecksum ? 1 : 0; deferredChecks += adm.deferredCheck ? 1 : 0; }
    const make: DecisionActionACVR2 = level === 0 ? "COMPUTE" : "PROMOTE";
    const choice = adm && adm.action !== "COMPUTE" ? chooseACVR2(ctx.frozen, [adm.action, make]) : make;
    note(choice);
    let v: MatTRC1;
    if (choice === "REUSE" || choice === "TRANSFER") {
      v = adm!.value!;
      ops.mem += 1;
      actions[choice] += 1;
    } else {
      actions.COMPUTE += 1;
      if (level === 0) {
        const token = comp.leafTokens[id]!;
        v = leafMatrixTRC1(token, ops);
        const ok = verifyLeafValueTRC1(token, v, randomVector(ctx.rng), ops);
        checks += 1;
        if (!ok) failedChecks += 1;
        else if (ctx.store.put(ctx.store.makeRecord(prov, level, v, true))) { actions.LEARN += 1; ops.hash += 1; ops.mem += 16; }
      } else {
        const ch = comp.levels[level - 1]!;
        const k0 = evalNode(level - 1, ch[4 * id]!), k1 = evalNode(level - 1, ch[4 * id + 1]!), k2 = evalNode(level - 1, ch[4 * id + 2]!), k3 = evalNode(level - 1, ch[4 * id + 3]!);
        v = promoteValuesTRC1(k0, k1, k2, k3, ops).e03;
        const ok = verifyTetB(v, k0, k1, k2, k3, randomVector(ctx.rng), ops);
        checks += 1;
        if (!ok) failedChecks += 1;
        else if (ctx.store.put(ctx.store.makeRecord(prov, level, v, true))) { actions.LEARN += 1; ops.hash += 1; ops.mem += 16; }
      }
    }
    vals[level]![id] = v;
    return v;
  };
  const top = comp.top;
  const d = comp.depth;
  const topVals: MatTRC1[] = new Array<MatTRC1>(provs[d]!.length);
  for (let i = 0; i < top.length; i += 1) { const id = top[i]!; if (!topVals[id]) topVals[id] = evalNode(d, id); }
  const composePred = { frozen: DECISION_ACTIONS_ACVR2.reduce((s, a) => s + tally[a].predictedNs, 0), refined: refinedPred };
  c.mark("compose");
  const v = foldIds(top, topVals, ops);
  note("CLOSE", Math.max(0, top.length - 1));
  c.mark("fold");
  const b = backEnd(tokens, comp, provs, ops, c);
  const p = ctx.store.persist(ctx.journalPath, ctx.label);
  ops.mem += 16 * p.records;
  c.mark("memory");
  const total = c.total();
  const closeN = Math.max(0, top.length - 1);
  const predictedPhases = { compose: composePred.refined, fold: ctx.refined.foldNs * closeN, reconstruct: ctx.refined.reconstructNsPerToken * tokens.length, memory: ctx.refined.persistNsPerRecord * p.records };
  const frozenNs = composePred.frozen + ctx.frozen.foldNs * closeN + ctx.frozen.reconstructNsPerToken * tokens.length + ctx.frozen.persistNsPerRecord * p.records;
  const phases = { compose: c.ns.compose, fold: c.ns.fold, reconstruct: c.ns.reconstruct, memory: c.ns.memory };
  return {
    value: v,
    ledger: {
      ns: { ...c.ns, total }, ops: ops.snapshot(), actions, depth: d, ratios, compressionRatio: compressionRatioTRC1(comp), bytesStored: p.bytes, valueSha256: matHashTRC1(v),
      merkleRoot: b.merkleRoot, reconstructed: b.reconstructed, selfChecks: { run: checks, failed: failedChecks }, checksumRechecks: rechecks, deferredChecks, decisions: tally,
      prediction: { frozenNs, refinedNs: predictedPhases.compose + predictedPhases.fold + predictedPhases.reconstruct + predictedPhases.memory, actualNs: phases.compose + phases.fold + phases.reconstruct + phases.memory, phases, predictedPhases },
      abstained: false, policyId: ctx.policyId,
    },
  };
}
export const contractIdOfACVR2B = (c: WorkloadContractTRC1) => contractIdTRC1(c);
