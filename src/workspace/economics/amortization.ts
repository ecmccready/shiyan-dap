/**
 * TRC-1 + ACVR-2 — W1 measured amortization and break-even (Workspace economics). Only measured workloads count: the
 * sequence is the workloads actually served, in the order served, each with its measured primary and baseline cost
 * (coordination already charged into the primary). One-off charges (initial learning, loads at restarts, refreshes,
 * invalidations) are added at the workload where they were incurred. Nothing is extrapolated: if the cumulative primary
 * cost never falls below the cumulative baseline cost within the N measured workloads, break-even is "not reached
 * within N".
 */
import { prngTRC1 } from "@/engine/trc1";

export type SequenceItemACVR2 = { readonly workload: string; readonly primary: number; readonly baseline: number; readonly primaryCorrect: boolean; readonly baselineCorrect: boolean; readonly oneOff: number };
export type CurvePointACVR2 = { readonly n: number; readonly cumPrimary: number; readonly cumBaseline: number; readonly cpcPrimary: number | null; readonly cpcBaseline: number | null };

export function cumulativeCurveACVR2(seq: readonly SequenceItemACVR2[], upfront: number): CurvePointACVR2[] {
  let cp = upfront, cb = 0, okP = 0, okB = 0;
  return seq.map((s, i) => {
    cp += s.primary + s.oneOff; cb += s.baseline; okP += s.primaryCorrect ? 1 : 0; okB += s.baselineCorrect ? 1 : 0;
    return { n: i + 1, cumPrimary: cp, cumBaseline: cb, cpcPrimary: okP ? cp / okP : null, cpcBaseline: okB ? cb / okB : null };
  });
}

/** Smallest n with cumulative primary cost < cumulative baseline cost (null: not reached within the sequence); and whether it then holds to the end. */
export function breakEvenACVR2(curve: readonly CurvePointACVR2[]): { n: number | null; sustained: boolean } {
  const i = curve.findIndex((p) => p.cumPrimary < p.cumBaseline);
  if (i < 0) return { n: null, sustained: false };
  return { n: i + 1, sustained: curve.slice(i).every((p) => p.cumPrimary < p.cumBaseline) };
}

/** Bootstrap of the break-even volume: resample the measured workloads (with replacement, sequence length N), recompute. "not reached" counts as N+1. */
export function breakEvenBootstrapACVR2(seq: readonly SequenceItemACVR2[], upfront: number, seed: number, R: number) {
  const n = seq.length;
  const rng = prngTRC1(seed);
  const vals: number[] = [];
  let notReached = 0;
  for (let r = 0; r < R; r += 1) {
    let cp = upfront, cb = 0, at = -1;
    for (let i = 0; i < n; i += 1) { const s = seq[rng() % n]!; cp += s.primary + s.oneOff; cb += s.baseline; if (at < 0 && cp < cb) { at = i + 1; break; } }
    if (at < 0) { notReached += 1; vals.push(n + 1); } else vals.push(at);
  }
  vals.sort((a, b) => a - b);
  return { R, lo: vals[Math.floor(0.025 * R)]!, median: vals[Math.floor(0.5 * R)]!, hi: vals[Math.floor(0.975 * R)]!, notReachedFraction: notReached / R, hiIsCensored: vals[Math.floor(0.975 * R)]! > n };
}

/** Amortized cost per correct result over a set of measured workloads, with a paired bootstrap 95% CI of baseline − primary (upfront constant). */
export function amortizedComparisonACVR2(seq: readonly SequenceItemACVR2[], upfront: number, seed: number, R: number, margin: number) {
  const n = seq.length;
  const sum = (f: (s: SequenceItemACVR2) => number) => seq.reduce((x, s) => x + f(s), 0);
  const cP = (upfront + sum((s) => s.primary + s.oneOff)) / Math.max(1, sum((s) => (s.primaryCorrect ? 1 : 0)));
  const cB = sum((s) => s.baseline) / Math.max(1, sum((s) => (s.baselineCorrect ? 1 : 0)));
  const rng = prngTRC1(seed);
  const d: number[] = new Array<number>(R);
  for (let r = 0; r < R; r += 1) {
    let sp = upfront, sb = 0, op = 0, ob = 0;
    for (let i = 0; i < n; i += 1) { const s = seq[rng() % n]!; sp += s.primary + s.oneOff; sb += s.baseline; op += s.primaryCorrect ? 1 : 0; ob += s.baselineCorrect ? 1 : 0; }
    d[r] = sb / Math.max(1, ob) - sp / Math.max(1, op);
  }
  d.sort((a, b) => a - b);
  const ci = { lo: d[Math.floor(0.025 * R)]!, hi: d[Math.floor(0.975 * R)]! };
  const dC = cB - cP;
  return { n, Cprimary: cP, Cbaseline: cB, dC, relative: dC / cB, ci, ciAboveZero: ci.lo > 0, marginMet: dC / cB >= margin };
}
