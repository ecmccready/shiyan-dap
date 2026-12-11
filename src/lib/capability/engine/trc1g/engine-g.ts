/**
 * TRC-1 + ACVR-2 Amendment G — primary arm E″g (recorded as arm E so Amendment A's evaluator re-computes A1-A10 with
 * identical definitions). #114's engine (engine-b.ts, unchanged in every other respect: front end, operators, admission
 * A1-A5 with M1's deferred checksum, M2's allocation-free one-level check, retention, journal, ACVR-2 per-unit decision)
 * with ONE declared engine change, G1, applied to every workload and every family alike (it depends on nothing but the
 * stopping level the policy reached):
 *  - G1 memoized residual close: where #114's engine closes the residual top sequence (the units above the stopping
 *    level) with a strict left-to-right fold of m units (m - 1 products), G1 groups that sequence into consecutive cells
 *    of four with the same one-level interning TRC-1's cell arm B uses (internLevelTRC1, run again here and timed in
 *    this arm's keys phase), computes each UNIQUE cell once by the same promotion operator (three products; not
 *    retained and not journaled, so no admission or retention check applies), and folds the m / 4 cell values.
 *    Products: 3 x unique + m / 4 - 1 instead of m - 1, never more because unique <= m / 4.
 *    The value is the same ordered product (associativity of the kernel's matrix product modulo p), so every outcome is
 *    still compared with the oracle; the cost is timed inside this arm (keys and fold phases).
 * Software-runtime evidence on CPUs only.
 */
import { OpsTRC1, leafMatrixTRC1, matHashTRC1, contractIdTRC1, validateWorkloadTRC1, WORKLOAD_CONTRACT_TRC1, type EnvTRC1, type LedgerTRC1, type MatTRC1, type WorkloadContractTRC1 } from "@/engine/trc1";
import { promoteValuesTRC1, compressionRatioTRC1, internLevelTRC1 } from "@/engine/composition";
import { verifyLeafValueTRC1 } from "@/engine/verification";
import { Clock, backEnd, compressFront, foldIds, randomVector, zeroActions, type PlanTRC1A } from "@/lib/capability/engine/trc1a/arms-trc1a";
import { chooseACVR2, type DecisionTallyACVR2, type PredictionACVR2 } from "@/engine/acvr2/engine-acvr2";
import { DECISION_ACTIONS_ACVR2, predictedActionCostACVR2, type CostModelACVR2, type DecisionActionACVR2 } from "@/engine/acvr2/cost-model";
import { admitB, type StoreLikeB } from "@/lib/capability/engine/trc1b/store-b";
import { verifyTetB } from "@/lib/capability/engine/trc1b/engine-b";

export type RunACVR2G = {
  readonly value: MatTRC1;
  readonly ledger: LedgerTRC1 & { readonly checksumRechecks: number; readonly deferredChecks: number; readonly decisions: DecisionTallyACVR2; readonly prediction: PredictionACVR2; readonly abstained: boolean; readonly policyId: string; readonly residualClose: ResidualCloseG | null };
};
export type EngineContextACVR2G = {
  readonly store: StoreLikeB; readonly env: EnvTRC1; readonly rng: () => number; readonly journalPath: string; readonly label: string;
  readonly policyId: string; readonly frozen: CostModelACVR2; readonly refined: CostModelACVR2; readonly contract?: WorkloadContractTRC1;
};
const zeroTally = (): DecisionTallyACVR2 => Object.fromEntries(DECISION_ACTIONS_ACVR2.map((a) => [a, { count: 0, predictedNs: 0 }])) as DecisionTallyACVR2;

/** G1: minimum residual length for the memoized close (a cell needs four units). */
export const G1_MIN_RESIDUAL = 4;
export type ResidualCloseG = { readonly m: number; readonly cells: number; readonly unique: number; readonly products: number; readonly flatProducts: number };
export function runACVR2G(tokens: Uint8Array, plan: number | PlanTRC1A, ctx: EngineContextACVR2G): RunACVR2G {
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
    return { value: new Float64Array(16), ledger: { ns: { ...c.ns, total }, ops: ops.snapshot(), actions, depth: 0, ratios: [], compressionRatio: 1, bytesStored: 0, valueSha256: "abstained", merkleRoot: null, reconstructed: false, selfChecks: { run: 0, failed: 0 }, checksumRechecks: 0, deferredChecks: 0, decisions: tally, prediction: { frozenNs: 0, refinedNs: 0, actualNs: total, phases: { compose: 0, fold: 0, reconstruct: 0, memory: total }, predictedPhases: { compose: 0, fold: 0, reconstruct: 0, memory: 0 } }, abstained: true, policyId: ctx.policyId, residualClose: null } };
  }
  const p0 = typeof plan === "number" ? ({ kind: "tau", tau: plan } as const) : plan;
  const { comp, provs, ratios } = compressFront(tokens, p0, ops, c, actions);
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
  // G1: memoized residual close (interning timed in keys, cell promotions and the fold timed in fold).
  let closeN = Math.max(0, top.length - 1);
  let residualClose: ResidualCloseG | null = null;
  let v: MatTRC1;
  if (top.length >= G1_MIN_RESIDUAL && top.length % 4 === 0) {
    c.mark("fold");
    const s = internLevelTRC1(top, ops);
    c.mark("keys");
    const cells: MatTRC1[] = new Array<MatTRC1>(s.unique);
    const ch = s.children;
    for (let i = 0; i < s.unique; i += 1) cells[i] = promoteValuesTRC1(topVals[ch[4 * i]!]!, topVals[ch[4 * i + 1]!]!, topVals[ch[4 * i + 2]!]!, topVals[ch[4 * i + 3]!]!, ops).e03;
    v = foldIds(s.next, cells, ops);
    closeN = 3 * s.unique + Math.max(0, s.next.length - 1);
    residualClose = { m: top.length, cells: s.next.length, unique: s.unique, products: closeN, flatProducts: top.length - 1 };
  } else {
    v = foldIds(top, topVals, ops);
  }
  note("CLOSE", closeN);
  c.mark("fold");
  const b = backEnd(tokens, comp, provs, ops, c);
  const p = ctx.store.persist(ctx.journalPath, ctx.label);
  ops.mem += 16 * p.records;
  c.mark("memory");
  const total = c.total();
  const predictedPhases = { compose: composePred.refined, fold: ctx.refined.foldNs * closeN, reconstruct: ctx.refined.reconstructNsPerToken * tokens.length, memory: ctx.refined.persistNsPerRecord * p.records };
  const frozenNs = composePred.frozen + ctx.frozen.foldNs * closeN + ctx.frozen.reconstructNsPerToken * tokens.length + ctx.frozen.persistNsPerRecord * p.records;
  const phases = { compose: c.ns.compose, fold: c.ns.fold, reconstruct: c.ns.reconstruct, memory: c.ns.memory };
  return {
    value: v,
    ledger: {
      ns: { ...c.ns, total }, ops: ops.snapshot(), actions, depth: d, ratios, compressionRatio: compressionRatioTRC1(comp), bytesStored: p.bytes, valueSha256: matHashTRC1(v),
      merkleRoot: b.merkleRoot, reconstructed: b.reconstructed, selfChecks: { run: checks, failed: failedChecks }, checksumRechecks: rechecks, deferredChecks, decisions: tally,
      prediction: { frozenNs, refinedNs: predictedPhases.compose + predictedPhases.fold + predictedPhases.reconstruct + predictedPhases.memory, actualNs: phases.compose + phases.fold + phases.reconstruct + phases.memory, phases, predictedPhases },
      abstained: false, policyId: ctx.policyId, residualClose,
    },
  };
}
export const contractIdOfACVR2G = (c: WorkloadContractTRC1) => contractIdTRC1(c);
