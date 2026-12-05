/**
 * Virtual Silicon V1.3 scale-selection policy: a calibration table (verification-gated measured costs) plus a
 * workload signature X (event counts derived from the declared family rule) give an expected cost for each action,
 * and the policy freezes the argmin per family before any held-out run.
 * Actions: L0 recompute (flat + V1.0 formulas), L0 recompute without formulas (plain flat), hierarchical recompute
 * (Level 1 and Level 2 delegation with no memory), Level 1 reuse, Level 2 reuse (Level 1 reuse plus composites).
 * Software operation counts only. No new level. Does not write Level 4.
 */
import type { ArmId, ArmRecord } from "./driver-v13";
import type { SignatureV13 } from "./suite-v13";
import type { ResidueProfile } from "./suite-v08";

export const ACTIONS_V13 = [
  { id: "L0-recompute", level: "L0", arm: "flat-closed-form", meaning: "execute at Level 0: flat + V1.0 closed-form formulas (the optimized L0 baseline)" },
  { id: "L0-recompute-loops", level: "L0", arm: "flat", meaning: "execute at Level 0 with the original vertex and face loops (plain flat)" },
  { id: "L2-delegate-recompute", level: "L1+L2", arm: "hierarchical-v1.3-no-memory", meaning: "delegate through Level 2 and Level 1 and recompute every cell (no memory), with R1 and R2" },
  { id: "L1-reuse", level: "L1", arm: "hierarchical-v1.3-l1", meaning: "reuse verified Level 1 records (persistent memory, no composites), with R1 and R2" },
  { id: "L2-reuse", level: "L2", arm: "hierarchical-v1.3", meaning: "reuse verified Level 1 records and Level 2 composites (persistent memory, recursion), with R1 and R2" },
] as const satisfies readonly { id: string; level: string; arm: ArmId; meaning: string }[];

export type ActionIdV13 = (typeof ACTIONS_V13)[number]["id"];

export const MEMORYLESS: readonly ActionIdV13[] = ["L0-recompute", "L0-recompute-loops", "L2-delegate-recompute"];

/** Consult: per admitted entry, read 4 bucket words (memory) and 1 verification tag (gate). Freeze: 1 memory write per family. */
export const CONSULT_READ_MEMORY_OPS = 4;
export const CONSULT_GATE_OPS = 1;
export const FREEZE_MEMORY_OPS = 1;

export const ESTIMATOR_RULE_V13 =
  "Calibration table: for each residue profile p and action a, the four epoch-bucket proxy numerators B00, B01, B10, B11 (run 0 epoch 0, run 0 epoch 1, run 1 epoch 0, run 1 epoch 1) of the calibration instance (4 distinct tasks, 2 runs x 2 epochs). B00 is first sight, B01 is a within-run repeat plus the one-time memory probe harness, B10 is the first cross-run proposal (load and admission), B11 is a within-run repeat. An entry is admitted only if its calibration run is bit-exact, fully verified, and passes every probe. Estimates are kept as integers times 16. Memoryless actions: 16E = T * (B00 + B01 + B10 + B11). L1-reuse: 16E = m_first * B00 + m_cross * B10 + m_within * B11 + 16 * (B01 - B11), with Level 1 child-event counts m from the signature (each child lookup costs one sixteenth of a bucket of 4 tasks x 4 children). L2-reuse: 16E = the L1-reuse formula with the L1-reuse buckets, plus 4 * (n_first * dB00 + n_cross * dB10 + n_within * dB11) + 16 * (dB01 - dB11), where dBxy = Bxy(L2-reuse) - Bxy(L1-reuse) and n are composite-event counts. Each formula reproduces the calibration instance exactly when given its own counts. Each multiply and each add is 1 estimator operation.";
export const DECISION_RULE_V13 =
  "Per family, before any held-out run: consult the admitted entries for the family's profile, compute 16E for every action, choose the minimum, and break ties by the fixed action order L0-recompute, L0-recompute-loops, L2-delegate-recompute, L1-reuse, L2-reuse (simplest first, so a tie never selects the hierarchy). The choice is frozen and hashed before the first held-out run. The rule is proposed, not a performance theorem.";

export type CalibrationEntry = {
  readonly profile: ResidueProfile;
  readonly action: ActionIdV13;
  readonly arm: ArmId;
  readonly buckets: readonly [number, number, number, number];
  readonly admitted: boolean;
};

export function bucketsOf(record: ArmRecord): [number, number, number, number] {
  if (record.epochs.length !== 4) throw new Error("a calibration record has 4 epoch buckets");
  const values = record.epochs.map((bucket) => bucket.ops + 2 * bucket.memoryOps);
  return [values[0]!, values[1]!, values[2]!, values[3]!];
}

export function estimate16(action: ActionIdV13, sig: SignatureV13, table: readonly CalibrationEntry[]): { readonly value: number | null; readonly ops: number } {
  const entry = (id: ActionIdV13) => table.find((item) => item.profile === sig.profile && item.action === id && item.admitted);
  let ops = 0;
  const mul = (a: number, b: number) => {
    ops += 1;
    return a * b;
  };
  const add = (...values: number[]) => {
    ops += values.length - 1;
    return values.reduce((sum, value) => sum + value, 0);
  };
  const own = entry(action);
  if (!own) return { value: null, ops };
  const [b00, b01, b10, b11] = own.buckets;
  if (MEMORYLESS.includes(action)) return { value: mul(sig.tasks, add(b00, b01, b10, b11)), ops };
  const l1 = entry("L1-reuse");
  if (!l1) return { value: null, ops };
  const [l00, l01, l10, l11] = l1.buckets;
  const childPart = add(mul(sig.childFirst, l00), mul(sig.childCross, l10), mul(sig.childWithin, l11), mul(16, add(l01, -l11)));
  if (action === "L1-reuse") return { value: childPart, ops };
  const d00 = add(b00, -l00);
  const d01 = add(b01, -l01);
  const d10 = add(b10, -l10);
  const d11 = add(b11, -l11);
  const compositePart = add(mul(4, add(mul(sig.compositeFirst, d00), mul(sig.compositeCross, d10), mul(sig.compositeWithin, d11))), mul(16, add(d01, -d11)));
  return { value: add(childPart, compositePart), ops };
}

export function chooseFrozen(sig: SignatureV13, table: readonly CalibrationEntry[]) {
  const estimates = ACTIONS_V13.map((item) => ({ action: item.id as ActionIdV13, level: item.level, arm: item.arm as ArmId, ...estimate16(item.id, sig, table) }));
  let best: (typeof estimates)[number] | null = null;
  let compareOps = 0;
  for (const item of estimates) {
    if (item.value === null) continue;
    compareOps += 1;
    if (best === null || item.value < best.value!) best = item;
  }
  if (best === null) throw new Error("no admitted action for this family");
  const consulted = estimates.filter((item) => item.value !== null).length;
  return {
    estimates,
    chosen: best,
    charges: {
      estimatorOps: estimates.reduce((sum, item) => sum + item.ops, 0) + compareOps,
      consultMemoryOps: consulted * CONSULT_READ_MEMORY_OPS,
      consultGateOps: consulted * CONSULT_GATE_OPS,
      freezeMemoryOps: FREEZE_MEMORY_OPS,
    },
  };
}
