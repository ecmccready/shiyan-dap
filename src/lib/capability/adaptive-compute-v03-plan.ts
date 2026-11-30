/**
 * Declared v0.3 activity plan. Held-out seeds are named here so the selector
 * can be frozen before those workloads are measured. This file does not
 * contain cycle counts.
 */
export const TRAIN_SEEDS = [17, 23] as const;
export const HELD_OUT_SEEDS = [53, 59] as const;
/** v0.1.30 training and evaluation seeds. Never inputs to this selector. */
export const PROTECTED_SEEDS = [9, 13, 31, 35] as const;

export type WorkloadPlan = {
  id: "sparse" | "modest" | "burst" | "sustained";
  label: string;
  fraction: number;
  frames: number;
  addr: readonly number[];
};

export const WORKLOADS: readonly WorkloadPlan[] = [
  { id: "sparse", label: "Sparse (fraction 0.004, 8 frames)", fraction: 0.004, frames: 8, addr: [8, 10, 12] },
  { id: "modest", label: "Modest (fraction 0.05, 8 frames)", fraction: 0.05, frames: 8, addr: [8, 10, 12] },
  { id: "burst", label: "Full replacement (fraction 1, 2 frames)", fraction: 1, frames: 2, addr: [8, 10] },
  { id: "sustained", label: "Full replacement (fraction 1, 8 frames)", fraction: 1, frames: 8, addr: [8, 10] },
];

export const PLAN_NOTE =
  "Each workload is a constant activity. k = max(1, round(fraction * D)) cells are replaced on every frame. ADDR_W 12 is omitted from fraction 1 because a full-replacement frame has 2048 tokens and the hybrid closed loop was not bit-exact on that cell in training. Sparse and modest include ADDR_W 12, where all three strategies were bit-exact.";

export const GENERATOR =
  "buildActivity in scripts/scp-v03-activity-measure.ts. The seed is mulberry32((Math.imul(seed, 10007) + Math.imul(addrW, 97) + Math.round(fraction * 10000)) >>> 0). Each frame draws k = max(1, round(fraction * D)) cells without replacement and writes a new nonzero code with the same signed magnitudes as scripts/scp-v0130-train.ts. D is 256, 1024, or 2048 for ADDR_W 8, 10, or 12. The RTL address width stays 11, matching the placed loops. Host cycles are the closed-loop TOTAL counter. Bit-exact means the change set matches scripts/scp-v0120-ede-model.ts.";

export function preregDocument(): Record<string, unknown> {
  return {
    format: "adaptive-compute-v03-prereg",
    milestone: "4D-SCP v0.3",
    acceptance: "Retain only when the held-out suite wall time of the frozen selector is strictly less than the best fixed strategy, every held-out cell is bit-exact for all three strategies, the prediction hash matches the freeze file, the prediction commit does not contain the held-out file, and the replay is byte-identical. A tie is not an improvement. Do not change the workload grid after the held-out measurements exist.",
    train_seeds: [...TRAIN_SEEDS],
    held_out_seeds: [...HELD_OUT_SEEDS],
    protected_seeds: [...PROTECTED_SEEDS],
    workloads: WORKLOADS.map((item) => ({
      id: item.id,
      label: item.label,
      fraction: item.fraction,
      frames: item.frames,
      addr: [...item.addr],
    })),
    plan_note: PLAN_NOTE,
    hybrid_percent: 8,
    hybrid_hold: 1,
    v0130_prereg: "fixtures/scp/v0130-prereg.json",
    v0130_note: "Not overwritten. Percent 8 and hold 1 stay the frozen v0.1.30 pair.",
    wall_time: "Closed-loop host cycles divided by that design's five-seed 45F median Fmax from fixtures/scp/v0119-industry-benchmark.json.",
    evidence_label: "simulation / place-and-route evidence only",
    power: "needs real board",
    physical_validation: "not yet physically validated",
    generator: GENERATOR,
  };
}
