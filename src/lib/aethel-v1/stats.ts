/** Aethel Node v1.0 — paired bootstrap, break-even and regret statistics (deterministic, seeded). */
import { makeRng } from "./rng";

export type BootstrapResult = { readonly mean: number; readonly lo: number; readonly hi: number; readonly resamples: number; readonly seed: number };

/** Percentile bootstrap of the mean of paired differences. */
export function bootstrapMean(diffs: readonly number[], seed: number, resamples = 10000, alpha = 0.05): BootstrapResult {
  const n = diffs.length;
  const m = diffs.reduce((s, x) => s + x, 0) / n;
  const rng = makeRng(seed);
  const means = new Float64Array(resamples);
  for (let b = 0; b < resamples; b += 1) {
    let s = 0;
    for (let i = 0; i < n; i += 1) s += diffs[Math.floor(rng.next() * n)];
    means[b] = s / n;
  }
  means.sort();
  const lo = means[Math.floor((alpha / 2) * resamples)];
  const hi = means[Math.min(resamples - 1, Math.ceil((1 - alpha / 2) * resamples) - 1)];
  return { mean: m, lo, hi, resamples, seed };
}

/** Bootstrap of the relative gain Σ(base−engine)/Σbase over paired objectives. */
export function bootstrapRelative(base: readonly number[], engine: readonly number[], seed: number, resamples = 10000, alpha = 0.05): BootstrapResult {
  const n = base.length;
  const rel = (idx: (i: number) => number) => { let sb = 0, se = 0; for (let i = 0; i < n; i += 1) { const k = idx(i); sb += base[k]; se += engine[k]; } return (sb - se) / sb; };
  const m = rel((i) => i);
  const rng = makeRng(seed);
  const out = new Float64Array(resamples);
  for (let b = 0; b < resamples; b += 1) { const pick = Array.from({ length: n }, () => Math.floor(rng.next() * n)); out[b] = rel((i) => pick[i]); }
  out.sort();
  return { mean: m, lo: out[Math.floor((alpha / 2) * resamples)], hi: out[Math.min(resamples - 1, Math.ceil((1 - alpha / 2) * resamples) - 1)], resamples, seed };
}

/** First 1-based index from which cumulative engine cost stays at or below cumulative baseline cost to the end; null if never. */
export function breakEven(base: readonly number[], engine: readonly number[]): number | null {
  let cb = 0, ce = 0;
  let candidate: number | null = null;
  for (let i = 0; i < base.length; i += 1) {
    cb += base[i]; ce += engine[i];
    if (ce <= cb) { if (candidate === null) candidate = i + 1; } else candidate = null;
  }
  return candidate;
}

export function median(xs: readonly number[]): number {
  const s = [...xs].sort((a, b) => a - b);
  const n = s.length;
  if (n === 0) return Number.NaN;
  return n % 2 ? s[(n - 1) >> 1] : (s[n / 2 - 1] + s[n / 2]) / 2;
}
