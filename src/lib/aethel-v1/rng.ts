/** Aethel Node v1.0 — deterministic seeded generators (mulberry32). Same seed, same stream, on every platform. */
export type Rng = { readonly nextU32: () => number; readonly next: () => number; readonly int: (lo: number, hi: number) => number };

export function makeRng(seed: number): Rng {
  let s = seed >>> 0;
  const nextU32 = (): number => {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = s;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return (t ^ (t >>> 14)) >>> 0;
  };
  const next = (): number => nextU32() / 4294967296;
  const int = (lo: number, hi: number): number => lo + Math.floor(next() * (hi - lo + 1));
  return { nextU32, next, int };
}

/** Derive an independent sub-seed from a seed and a label (FNV-1a over the label, mixed with the seed). */
export function subSeed(seed: number, label: string): number {
  let h = 0x811c9dc5 ^ (seed >>> 0);
  for (let i = 0; i < label.length; i += 1) {
    h ^= label.charCodeAt(i);
    h = Math.imul(h, 0x01000193) >>> 0;
  }
  return makeRng(h).nextU32();
}
