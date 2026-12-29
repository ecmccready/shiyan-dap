/**
 * Extra same-language kernels used only by the M488 best-baseline rerun.
 * Original M488 kernels stay in cpu-kernels.ts and are not modified.
 */
import { performance } from "node:perf_hooks";
import { MOD_P, type WorkloadInput } from "../aethel-v1/workloads";
import type { CpuStrategyResult } from "../execution-protocol/cpu-kernels";
import { cpuStrategy } from "../execution-protocol/cpu-kernels";
import type { CpuFamilyId } from "../execution-protocol/contract";

const P1 = 998244353;
const P2 = 167772161;
const P3 = 469762049;
const G = 3;

function modPow(base: number, exp: number, mod: number): number {
  let b = BigInt(base);
  let e = BigInt(exp);
  const m = BigInt(mod);
  let r = BigInt(1);
  const zero = BigInt(0);
  const one = BigInt(1);
  while (e > zero) {
    if (e & one) r = (r * b) % m;
    b = (b * b) % m;
    e >>= one;
  }
  return Number(r);
}

function mulMod(a: number, b: number, mod: number): number {
  return Number((BigInt(a) * BigInt(b)) % BigInt(mod));
}

function ntt(a: number[], invert: boolean, mod: number): void {
  const n = a.length;
  for (let i = 1, j = 0; i < n; i += 1) {
    let bit = n >> 1;
    for (; j & bit; bit >>= 1) j ^= bit;
    j ^= bit;
    if (i < j) {
      const tmp = a[i]!;
      a[i] = a[j]!;
      a[j] = tmp;
    }
  }
  for (let len = 2; len <= n; len <<= 1) {
    const wlen = modPow(G, Math.floor((mod - 1) / len), mod);
    const wstep = invert ? modPow(wlen, mod - 2, mod) : wlen;
    for (let i = 0; i < n; i += len) {
      let w = 1;
      for (let j = 0; j < len / 2; j += 1) {
        const u = a[i + j]!;
        const v = mulMod(a[i + j + len / 2]!, w, mod);
        a[i + j] = u + v < mod ? u + v : u + v - mod;
        a[i + j + len / 2] = u - v >= 0 ? u - v : u - v + mod;
        w = mulMod(w, wstep, mod);
      }
    }
  }
  if (invert) {
    const nInv = modPow(n, mod - 2, mod);
    for (let i = 0; i < n; i += 1) a[i] = mulMod(a[i]!, nInv, mod);
  }
}

function convOnePrime(a: Int32Array, b: Int32Array, mod: number): number[] {
  let n = 1;
  const need = a.length + b.length - 1;
  while (n < need) n <<= 1;
  const fa = new Array<number>(n).fill(0);
  const fb = new Array<number>(n).fill(0);
  for (let i = 0; i < a.length; i += 1) fa[i] = ((a[i]! % mod) + mod) % mod;
  for (let i = 0; i < b.length; i += 1) fb[i] = ((b[i]! % mod) + mod) % mod;
  ntt(fa, false, mod);
  ntt(fb, false, mod);
  for (let i = 0; i < n; i += 1) fa[i] = mulMod(fa[i]!, fb[i]!, mod);
  ntt(fa, true, mod);
  return fa.slice(0, need);
}

function crt3(r1: number, r2: number, r3: number): bigint {
  const m1 = BigInt(P1);
  const m2 = BigInt(P2);
  const m3 = BigInt(P3);
  const m12 = m1 * m2;
  const invM1ModM2 = modPow(P1, P2 - 2, P2);
  const invM12ModM3 = modPow(Number(m12 % m3), P3 - 2, P3);
  const t1 = BigInt(r1);
  const t2 = (BigInt((r2 - Number(t1 % m2) + P2) % P2) * BigInt(invM1ModM2)) % m2;
  const x12 = t1 + t2 * m1;
  const t3 = (BigInt((r3 - Number(x12 % m3) + P3) % P3) * BigInt(invM12ModM3)) % m3;
  return x12 + t3 * m12;
}

function polys(x: WorkloadInput): { a: Int32Array; b: Int32Array } {
  if (x.kind === "poly-pair") return x;
  if (x.kind === "poly") return { a: x.a, b: x.a };
  throw new Error("expected polynomial input");
}

export function jsNttThreePrime(input: WorkloadInput): CpuStrategyResult {
  const t0 = performance.now();
  const { a, b } = polys(input);
  const c1 = convOnePrime(a, b, P1);
  const c2 = convOnePrime(a, b, P2);
  const c3 = convOnePrime(a, b, P3);
  const out = new Int32Array(c1.length);
  const p = BigInt(MOD_P);
  for (let i = 0; i < out.length; i += 1) {
    out[i] = Number(crt3(c1[i]!, c2[i]!, c3[i]!) % p);
  }
  return {
    output: out,
    operationCost: out.length,
    costBreakdown: { arith: out.length, seq: out.length, strided: 0, calls: 3 },
    wallClockMs: Math.max(0, performance.now() - t0),
  };
}

export function runJsStrategy(familyId: CpuFamilyId, strategyId: string, input: WorkloadInput): CpuStrategyResult {
  if (strategyId === "js_ntt_three_prime") return jsNttThreePrime(input);
  const spec = cpuStrategy(familyId, strategyId);
  if (!spec) throw new Error("unknown JS strategy " + familyId + " " + strategyId);
  return spec.run(input);
}
