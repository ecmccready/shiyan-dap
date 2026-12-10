/**
 * TRC-1 workload generators: real token sequences with declared, tunable recurrence (repeated sub-structure).
 *  subst     — a substitution system (each symbol -> four symbols) iterated L times: maximal recurrence at every level.
 *  mutsubst  — subst with independent point mutations at rate mu: recurrence decays with level (an interior optimum depth).
 *  iid       — independent uniform symbols: no recurrence above the cell level for large alphabets.
 *  periodic  — a random pattern of a period that is not a power of four, at a phase (UNSEEN family: never in development).
 *  markov    — runs: each symbol repeats with probability stay (UNSEEN family: never in development).
 * The alphabet and the rule come from ruleSeed (shared by the workloads of one successive stream); axiom, mutations,
 * symbols and phase come from seed.
 */
import { LIBRARY_SIZE_TRC1, prngTRC1 } from "./algebra-trc1";

export type FamilyTRC1 = "subst" | "mutsubst" | "iid" | "periodic" | "markov";
export type GenSpecTRC1 = { readonly family: FamilyTRC1; readonly L: number; readonly k: number; readonly seed: number; readonly ruleSeed?: number; readonly mu?: number; readonly period?: number; readonly stay?: number };

const unit = (r: () => number) => r() / 4294967296;

function alphabet(k: number, r: () => number): number[] {
  const pool = Array.from({ length: LIBRARY_SIZE_TRC1 }, (_, i) => i);
  for (let i = pool.length - 1; i > 0; i -= 1) { const j = r() % (i + 1); [pool[i], pool[j]] = [pool[j]!, pool[i]!]; }
  return pool.slice(0, k);
}

export function generateTokensTRC1(spec: GenSpecTRC1): Uint8Array {
  const n = 4 ** spec.L;
  const rr = prngTRC1(spec.ruleSeed ?? spec.seed);
  const rs = prngTRC1((spec.seed ^ 0x5bd1e995) >>> 0);
  const A = alphabet(spec.k, rr);
  const pick = (r: () => number) => A[r() % A.length]!;
  if (spec.family === "subst" || spec.family === "mutsubst") {
    const sigma = new Map<number, number[]>(A.map((a) => [a, [pick(rr), pick(rr), pick(rr), pick(rr)]]));
    let cur = Uint8Array.of(pick(rs));
    for (let l = 0; l < spec.L; l += 1) {
      const next = new Uint8Array(cur.length * 4);
      for (let i = 0; i < cur.length; i += 1) next.set(sigma.get(cur[i]!)!, 4 * i);
      cur = next;
    }
    if (spec.family === "mutsubst") {
      const mu = spec.mu ?? 0;
      for (let i = 0; i < n; i += 1) if (unit(rs) < mu) cur[i] = pick(rs);
    }
    return cur;
  }
  const out = new Uint8Array(n);
  if (spec.family === "iid") { for (let i = 0; i < n; i += 1) out[i] = pick(rs); return out; }
  if (spec.family === "periodic") {
    const period = spec.period ?? 37;
    const pattern = Array.from({ length: period }, () => pick(rr));
    const phase = rs() % period;
    for (let i = 0; i < n; i += 1) out[i] = pattern[(i + phase) % period]!;
    return out;
  }
  const stay = spec.stay ?? 0.9;
  let cur = pick(rs);
  for (let i = 0; i < n; i += 1) { if (i > 0 && unit(rs) >= stay) cur = pick(rs); out[i] = cur; }
  return out;
}
