/**
 * ACVR-1 — Aethel Cost-Aware Verified Reuse runtime: decides, per unit and per workload, whether to COMPUTE, REUSE (a
 * verified retained unit from the same environment), TRANSFER (a verified retained unit from another environment, under
 * AIR-2A's environment rule), LEARN (retain a newly verified unit), STOP (not spend: do not promote another level) or
 * ABSTAIN (refuse a workload that violates the shared contract: no spend, no outcome, never a success). It optimizes the
 * lifecycle cost of correct outcomes across successive workloads: every cost (compute, compression, provenance,
 * reconstruction, verification, memory, learning) lands in one ledger and is charged in full.
 */
import { contractIdTRC1, validateWorkloadTRC1, WORKLOAD_CONTRACT_TRC1, type WorkloadContractTRC1, type WorkloadTRC1 } from "./contract-trc1";
import { recordChecksumTRC1, type RecordTRC1 } from "./self-trc1";
import { envEqualTRC1, type EnvTRC1 } from "./air2a-adapter-trc1";

export { WORKLOAD_CONTRACT_TRC1, validateWorkloadTRC1, contractIdTRC1 };
export type { EnvTRC1, WorkloadTRC1, WorkloadContractTRC1 };

export type ActionTRC1 = "COMPUTE" | "REUSE" | "TRANSFER" | "LEARN" | "STOP" | "ABSTAIN";
export const ACTIONS_TRC1: readonly ActionTRC1[] = ["COMPUTE", "REUSE", "TRANSFER", "LEARN", "STOP", "ABSTAIN"];

/**
 * Safe reuse admission. A retained record is admitted only when ALL hold: A1 present; A2 its checksum recomputes;
 * A3 its provenance equals the requested unit's provenance (same structure, Merkle); A4 same workload contract id;
 * A5 it was verified before it was retained. Then same environment -> REUSE, other environment -> TRANSFER (the value is a
 * pure function of contract and provenance; costs never transfer: the target measures its own). Otherwise COMPUTE.
 */
export function admitTRC1(rec: RecordTRC1 | undefined, provenance: string, running: { env: EnvTRC1; contract: WorkloadContractTRC1 }): { action: "REUSE" | "TRANSFER" | "COMPUTE"; reasons: string[] } {
  if (!rec) return { action: "COMPUTE", reasons: ["A1 no record"] };
  const reasons: string[] = [];
  if (recordChecksumTRC1(rec) !== rec.checksum) reasons.push("A2 checksum");
  if (rec.provenance !== provenance) reasons.push("A3 provenance");
  if (rec.contract !== contractIdTRC1(running.contract)) reasons.push("A4 contract");
  if (!rec.verified) reasons.push("A5 unverified");
  if (reasons.length) return { action: "COMPUTE", reasons };
  return { action: envEqualTRC1(rec.env, running.env) ? "REUSE" : "TRANSFER", reasons: [] };
}

/** One stopping step (V1.4 shape generalized to arbitrary depth): promote level l+1 iff its observed duplicate ratio reaches tau. */
export const decideDepthStepTRC1 = (ratio: number, tau: number): "PROMOTE" | "STOP" => (ratio >= tau ? "PROMOTE" : "STOP");
/** The stopping depth a tau induces on a workload's per-level duplicate ratios (ratios[l-1] = ratio of level l). */
export function depthForTRC1(ratios: readonly number[], tau: number): number {
  let d = 0;
  while (d < ratios.length && decideDepthStepTRC1(ratios[d]!, tau) === "PROMOTE") d += 1;
  return d;
}

/** Learn tau on development sweeps: the grid value with the least summed measured cost; exact ties -> the larger tau (shallower, simpler). */
export function learnTauTRC1(sweeps: readonly { id: string; ratios: readonly number[]; cost: readonly number[] }[], grid: readonly number[]): { tau: number; depths: number[]; costs: number[]; grid: number[] } {
  const costs = grid.map((tau) => sweeps.reduce((s, w) => s + w.cost[depthForTRC1(w.ratios, tau)]!, 0));
  let best = 0;
  for (let i = 1; i < grid.length; i += 1) if (costs[i]! < costs[best]! || (costs[i] === costs[best] && grid[i]! > grid[best]!)) best = i;
  const tau = grid[best]!;
  return { tau, depths: sweeps.map((w) => depthForTRC1(w.ratios, tau)), costs, grid: [...grid] };
}

/** A workload's ledger outcome: ABSTAIN (or any incorrect outcome) yields no correct result; its cost stays charged. */
export function ledgerOutcomeTRC1(action: "ANSWER" | "ABSTAIN", cost: number, correct: boolean): { action: string; cost: number; correct: number; unmet: number } {
  const ok = action !== "ABSTAIN" && correct ? 1 : 0;
  return { action, cost, correct: ok, unmet: 1 - ok };
}

/** Lifecycle cost ledger of one arm on one workload (ns of wall-clock per phase; counted operations). */
export type LedgerTRC1 = {
  readonly ns: { leaf: number; keys: number; compose: number; provenance: number; verify: number; reconstruct: number; memory: number; fold: number; total: number };
  readonly ops: { mul: number; add: number; mod: number; coord: number; mem: number; hash: number; cmp: number; total: number };
  readonly actions: Record<ActionTRC1, number>;
  readonly depth: number;
  readonly ratios: number[];
  readonly compressionRatio: number | null;
  readonly bytesStored: number;
  readonly valueSha256: string;
  readonly merkleRoot: string | null;
  readonly reconstructed: boolean | null;
  readonly selfChecks: { run: number; failed: number };
};

/** Proof output for one workload: what was decided, what it cost, and how correctness was established. */
export function proofTRC1(w: WorkloadTRC1, arm: string, l: LedgerTRC1, oracleSha256: string) {
  const valid = validateWorkloadTRC1(w);
  return {
    workload: w.id, family: w.family, L: w.L, arm, contract: contractIdTRC1(w.contract), admitted: valid.ok,
    depth: l.depth, actions: l.actions, merkleRoot: l.merkleRoot, reconstructed: l.reconstructed,
    valueSha256: l.valueSha256, oracleSha256, correct: valid.ok && l.valueSha256 === oracleSha256,
  };
}
