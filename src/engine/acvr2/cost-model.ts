/**
 * TRC-1 + ACVR-2 — W2 cost model. C(a) = C_execution + C_verification + C_storage (+ coordination / transfer / learning
 * share as applicable), in measured nanoseconds per action on the running environment:
 *   COMPUTE (leaf)  = leaf kernel + independent leaf check + record creation and retention
 *   PROMOTE (unit)  = three products + independent one-level check + record creation and retention
 *   REUSE           = admission (checksum on first sight, provenance, contract, verified flag) + decode on first sight
 *   TRANSFER        = REUSE across environments (same admission; no extra transfer cost on one host, disclosed)
 *   CLOSE           = one product per fold step at the stopping depth
 *   ABSTAIN         = 0 execution, but the outcome is unmet (never a success; charged as an unmet outcome)
 * calibrateCostModelACVR2 measures these with the real primitives (charged to whoever calls it). The policy freezes one
 * model for decisions (so decisions are reproducible); a session refines a copy from its own measured phases for
 * predictions (learning from previous execution costs).
 */
import { OpsTRC1, leafMatrixTRC1, matEqTRC1, matVecTRC1, prngTRC1, WORKLOAD_CONTRACT_TRC1, type EnvTRC1, type MatTRC1 } from "@/engine/trc1";
import { closeValuesTRC1, promoteValuesTRC1, reconstructTRC1, internLeavesTRC1, internLevelTRC1 } from "@/engine/composition";
import { verifyLeafValueTRC1, admitTRC1A } from "@/engine/verification";
import { SelfStoreTRC1A } from "@/lib/capability/engine/trc1a/self-trc1a";
import { randomVector } from "@/lib/capability/engine/trc1a/arms-trc1a";
import type { CostModelACVR2 } from "@/engine/memory/policy-memory";

export type { CostModelACVR2 };
export type DecisionActionACVR2 = "COMPUTE" | "REUSE" | "PROMOTE" | "CLOSE" | "TRANSFER" | "ABSTAIN";
export const DECISION_ACTIONS_ACVR2: readonly DecisionActionACVR2[] = ["COMPUTE", "REUSE", "PROMOTE", "CLOSE", "TRANSFER", "ABSTAIN"];

export function predictedActionCostACVR2(m: CostModelACVR2, a: DecisionActionACVR2): number {
  if (a === "COMPUTE") return m.leafComputeNs;
  if (a === "PROMOTE") return m.tetComputeNs;
  if (a === "REUSE" || a === "TRANSFER") return m.admitNs;
  if (a === "CLOSE") return m.foldNs;
  return 0;
}

const now = () => process.hrtime.bigint();
const r3 = (x: number) => Math.round(x * 1000) / 1000;

/** Measure the per-action costs with the real primitives on this environment (deterministic inputs, measured time). */
export function calibrateCostModelACVR2(env: EnvTRC1, seed: number, reps = 512): { model: CostModelACVR2; ns: number } {
  const t0 = now();
  const ops = new OpsTRC1();
  const rng = prngTRC1(seed);
  const store = new SelfStoreTRC1A(env);
  const tokens = Uint8Array.from({ length: reps }, () => rng() % 64);
  let t = now();
  const leaves: MatTRC1[] = [];
  for (let i = 0; i < reps; i += 1) {
    const v = leafMatrixTRC1(tokens[i]!, ops);
    verifyLeafValueTRC1(tokens[i]!, v, randomVector(rng), ops);
    store.put(store.makeRecord(`cal-leaf-${seed}-${i}`, 0, v, true));
    leaves.push(v);
  }
  const leafComputeNs = Number(now() - t) / reps;
  t = now();
  for (let i = 0; i + 3 < reps; i += 1) {
    const k0 = leaves[i]!, k1 = leaves[i + 1]!, k2 = leaves[i + 2]!, k3 = leaves[i + 3]!;
    const v = promoteValuesTRC1(k0, k1, k2, k3, ops).e03;
    const r = randomVector(rng);
    matEqTRC1(matVecTRC1(v, r, ops), matVecTRC1(k0, matVecTRC1(k1, matVecTRC1(k2, matVecTRC1(k3, r, ops), ops), ops), ops));
    store.put(store.makeRecord(`cal-tet-${seed}-${i}`, 1, v, true));
  }
  const tetComputeNs = Number(now() - t) / (reps - 3);
  // admission of verified records (the steady-state path: load and retention both mark a record verified-once)
  const fresh = new SelfStoreTRC1A(env);
  const recs = leaves.map((v, i) => fresh.makeRecord(`cal-adm-${seed}-${i}`, 0, v, true));
  for (const r of recs) fresh.put(r);
  t = now();
  for (let i = 0; i < reps; i += 1) { const r = fresh.get(recs[i]!.provenance); admitTRC1A(r, recs[i]!.provenance, { env, contract: WORKLOAD_CONTRACT_TRC1 }); }
  const admitNs = Number(now() - t) / reps;
  t = now();
  let acc = leaves[0]!;
  for (let i = 1; i < reps; i += 1) acc = closeValuesTRC1(acc, leaves[i]!, ops);
  const foldNs = Number(now() - t) / (reps - 1);
  const n = 4096;
  const toks = Uint8Array.from({ length: n }, () => rng() % 8);
  const { ids, leafTokens } = internLeavesTRC1(toks, ops);
  const s1 = internLevelTRC1(ids, ops);
  t = now();
  reconstructTRC1({ n, L: 6, depth: 1, leafTokens, levels: [s1.children], top: s1.next, ratios: [s1.ratio] }, ops);
  const reconstructNsPerToken = Number(now() - t) / n;
  t = now();
  const p = store.persist("/dev/null", `cal-${seed}`);
  const persistNsPerRecord = Number(now() - t) / Math.max(1, p.records);
  const model = { leafComputeNs: r3(leafComputeNs), tetComputeNs: r3(tetComputeNs), admitNs: r3(admitNs), foldNs: r3(foldNs), reconstructNsPerToken: r3(reconstructNsPerToken), persistNsPerRecord: r3(persistNsPerRecord) };
  return { model, ns: Number(now() - t0) };
}

/** Online refinement from measured phases: each coefficient moves halfway toward the measured/predicted ratio of its phase. */
export function refineCostModelACVR2(m: CostModelACVR2, ratio: { compose: number; fold: number; reconstruct: number; memory: number }): CostModelACVR2 {
  const f = (x: number, q: number) => r3(Number.isFinite(q) && q > 0 ? x * (0.5 + 0.5 * q) : x);
  return { leafComputeNs: f(m.leafComputeNs, ratio.compose), tetComputeNs: f(m.tetComputeNs, ratio.compose), admitNs: f(m.admitNs, ratio.compose), foldNs: f(m.foldNs, ratio.fold), reconstructNsPerToken: f(m.reconstructNsPerToken, ratio.reconstruct), persistNsPerRecord: f(m.persistNsPerRecord, ratio.memory) };
}

/** Do two models order the per-unit candidates the same way (REUSE vs COMPUTE, REUSE vs PROMOTE)? If not, decisions under the refined model could differ. */
export const sameDecisionOrderACVR2 = (a: CostModelACVR2, b: CostModelACVR2) => (a.admitNs < a.leafComputeNs) === (b.admitNs < b.leafComputeNs) && (a.admitNs < a.tetComputeNs) === (b.admitNs < b.tetComputeNs);
