/**
 * TRC-1 + ACVR-2 — W2 decision engine (the amendment's primary arm E″). Same front end, operators, interning, Merkle
 * provenance, admission rules A1-A5, independent one-level verification before retention and lean journal (M2) as E′;
 * what is new is that every unit decision is an explicit cost comparison:
 *   for each unique unit the engine forms the feasible candidates (REUSE or TRANSFER only if admission passes; COMPUTE
 *   for a leaf / PROMOTE for a tetrahedral unit always) and selects the lowest predicted C(a) under the policy's frozen
 *   cost model, subject to correctness (a computed unit is retained only after its check passes) and provenance (reuse
 *   only of a record whose provenance equals the unit's);
 *   per level the policy's learned stopping threshold decides PROMOTE vs CLOSE (the discovered stopping depth);
 *   a workload whose contract fails is ABSTAINed: no execution, outcome unmet, never counted as a success.
 * Each decision's predicted cost is recorded under the frozen model and under the session's refined model; the measured
 * cost of the decision-governed phases (compose, fold, reconstruct, memory) is compared with the prediction per workload
 * (per-unit timers would perturb the measurement; the granularity is disclosed). Software-runtime evidence on CPUs only.
 */
import { OpsTRC1, leafMatrixTRC1, matEqTRC1, matHashTRC1, matVecTRC1, contractIdTRC1, validateWorkloadTRC1, WORKLOAD_CONTRACT_TRC1, type EnvTRC1, type LedgerTRC1, type MatTRC1, type WorkloadContractTRC1 } from "@/engine/trc1";
import { promoteValuesTRC1, compressionRatioTRC1 } from "@/engine/composition";
import { verifyLeafValueTRC1, admitTRC1A } from "@/engine/verification";
import type { StoreLikeTRC1A } from "@/lib/capability/engine/trc1a/self-trc1a";
import { Clock, backEnd, compressFront, foldIds, randomVector, zeroActions, type PlanTRC1A } from "@/lib/capability/engine/trc1a/arms-trc1a";
import { DECISION_ACTIONS_ACVR2, predictedActionCostACVR2, type CostModelACVR2, type DecisionActionACVR2 } from "./cost-model";

export type DecisionTallyACVR2 = Record<DecisionActionACVR2, { count: number; predictedNs: number }>;
export type PredictionACVR2 = { readonly frozenNs: number; readonly refinedNs: number; readonly actualNs: number; readonly phases: { compose: number; fold: number; reconstruct: number; memory: number }; readonly predictedPhases: { compose: number; fold: number; reconstruct: number; memory: number } };
export type RunACVR2 = {
  readonly value: MatTRC1;
  readonly ledger: LedgerTRC1 & { readonly checksumRechecks: number; readonly decisions: DecisionTallyACVR2; readonly prediction: PredictionACVR2; readonly abstained: boolean; readonly policyId: string };
};
export type EngineContextACVR2 = {
  readonly store: StoreLikeTRC1A; readonly env: EnvTRC1; readonly rng: () => number; readonly journalPath: string; readonly label: string;
  readonly policyId: string; readonly frozen: CostModelACVR2; readonly refined: CostModelACVR2; readonly contract?: WorkloadContractTRC1;
};
const zeroTally = (): DecisionTallyACVR2 => Object.fromEntries(DECISION_ACTIONS_ACVR2.map((a) => [a, { count: 0, predictedNs: 0 }])) as DecisionTallyACVR2;

/** Lowest predicted total cost among feasible candidates (ties: the first listed, reuse before compute). */
export function chooseACVR2(m: CostModelACVR2, feasible: readonly DecisionActionACVR2[]): DecisionActionACVR2 {
  let best = feasible[0]!;
  let bc = predictedActionCostACVR2(m, best);
  for (let i = 1; i < feasible.length; i += 1) { const c = predictedActionCostACVR2(m, feasible[i]!); if (c < bc) { best = feasible[i]!; bc = c; } }
  return best;
}

export function runACVR2(tokens: Uint8Array, plan: number | PlanTRC1A, ctx: EngineContextACVR2): RunACVR2 {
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
    const z = new Float64Array(16);
    return { value: z, ledger: { ns: { ...c.ns, total }, ops: ops.snapshot(), actions, depth: 0, ratios: [], compressionRatio: 1, bytesStored: 0, valueSha256: "abstained", merkleRoot: null, reconstructed: false, selfChecks: { run: 0, failed: 0 }, checksumRechecks: 0, decisions: tally, prediction: { frozenNs: 0, refinedNs: 0, actualNs: total, phases: { compose: 0, fold: 0, reconstruct: 0, memory: total }, predictedPhases: { compose: 0, fold: 0, reconstruct: 0, memory: 0 } }, abstained: true, policyId: ctx.policyId } };
  }
  const { comp, provs, ratios } = compressFront(tokens, typeof plan === "number" ? { kind: "tau", tau: plan } : plan, ops, c, actions);
  const running = { env: ctx.env, contract };
  const vals: (MatTRC1 | null)[][] = provs.map((p) => new Array<MatTRC1 | null>(p.length).fill(null));
  let checks = 0, failedChecks = 0, rechecks = 0;
  const evalNode = (level: number, id: number): MatTRC1 => {
    const have = vals[level]![id];
    if (have) return have;
    const prov = provs[level]![id]!;
    const rec = ctx.store.get(prov);
    const adm = rec ? admitTRC1A(rec, prov, running) : null;
    if (adm) { ops.hash += adm.recomputedChecksum ? 1 : 0; rechecks += adm.recomputedChecksum ? 1 : 0; }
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
        const r = randomVector(ctx.rng);
        const y = matVecTRC1(k0, matVecTRC1(k1, matVecTRC1(k2, matVecTRC1(k3, r, ops), ops), ops), ops);
        const ok = matEqTRC1(matVecTRC1(v, r, ops), y);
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
      merkleRoot: b.merkleRoot, reconstructed: b.reconstructed, selfChecks: { run: checks, failed: failedChecks }, checksumRechecks: rechecks, decisions: tally,
      prediction: { frozenNs, refinedNs: predictedPhases.compose + predictedPhases.fold + predictedPhases.reconstruct + predictedPhases.memory, actualNs: phases.compose + phases.fold + phases.reconstruct + phases.memory, phases, predictedPhases },
      abstained: false, policyId: ctx.policyId,
    },
  };
}
export const contractIdOfACVR2 = (c: WorkloadContractTRC1) => contractIdTRC1(c);
