/**
 * TRC-1 Amendment A — M1, the induced-depth learning sweep. tau is chosen by TRC-1's learnTauTRC1, unchanged; the
 * amendment only avoids measuring sweep points that no grid value can select: on a workload with per-level duplicate
 * ratios r_1..r_L, a grid value tau induces depth depthForTRC1(r, tau), so only those depths are ever read by the argmin.
 * The selected tau is therefore identical to the one a full sweep with the same measured costs would select.
 */
import { depthForTRC1, learnTauTRC1 } from "../trc1/acvr-trc1";

/** The distinct depths the grid induces on one workload (ascending). */
export function inducedDepthsTRC1A(ratios: readonly number[], grid: readonly number[]): number[] {
  return [...new Set(grid.map((tau) => depthForTRC1(ratios, tau)))].sort((a, b) => a - b);
}

export type InducedSweepTRC1A = { readonly id: string; readonly L: number; readonly ratios: readonly number[]; readonly measured: Readonly<Record<number, number>> };

/** Learn tau from induced sweeps: unmeasured depths are NaN and must never be read (asserted). */
export function learnTauInducedTRC1A(sweeps: readonly InducedSweepTRC1A[], grid: readonly number[]) {
  const full = sweeps.map((s) => ({ id: s.id, ratios: s.ratios, cost: Array.from({ length: s.L + 1 }, (_, d) => s.measured[d] ?? Number.NaN) }));
  const r = learnTauTRC1(full, grid);
  if (r.costs.some((c) => Number.isNaN(c))) throw new Error("an unmeasured sweep point was read");
  return r;
}
