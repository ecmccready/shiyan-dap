/**
 * Zero-dependency CPU_LIVE kernels, independent oracles, and deterministic
 * input generators for the standalone experience evaluator.
 * Uses only Node.js built-ins.
 */
import { createHash } from "node:crypto";
import { performance } from "node:perf_hooks";

export const MOD_P = 16777213;
export const CPU_FAMILY_IDS = Object.freeze([
  "int-matmul",
  "int-gram",
  "int-sort",
  "modp-convolution",
  "modp-poly-square",
]);

const COST_ARITH = 1;
const COST_SEQ_ACCESS = 1;
const COST_STRIDED_ACCESS = 2;
const COST_CALL = 1;

function newCounter() {
  return { arith: 0, seq: 0, strided: 0, calls: 0 };
}

function totalCost(c) {
  return c.arith * COST_ARITH + c.seq * COST_SEQ_ACCESS + c.strided * COST_STRIDED_ACCESS + c.calls * COST_CALL;
}

function finish(output, c, t0) {
  return {
    output,
    operationCost: totalCost(c),
    costBreakdown: { ...c },
    wallClockMs: Math.max(0, performance.now() - t0),
  };
}

function pair(x) {
  if (x.kind !== "matrix-pair") throw new Error("expected matrix-pair input");
  return x;
}
function matrix(x) {
  if (x.kind !== "matrix") throw new Error("expected matrix input");
  return x;
}
function vector(x) {
  if (x.kind !== "vector") throw new Error("expected vector input");
  return x.data;
}
function polys(x) {
  if (x.kind === "poly-pair") return x;
  if (x.kind === "poly") return { a: x.a, b: x.a };
  throw new Error("expected polynomial input");
}

function mmIjk(n, a, b) {
  const t0 = performance.now();
  const c = new Int32Array(n * n);
  const k0 = newCounter();
  for (let i = 0; i < n; i += 1) {
    for (let j = 0; j < n; j += 1) {
      let acc = 0;
      for (let k = 0; k < n; k += 1) {
        k0.seq += 1;
        k0.strided += 1;
        k0.arith += 2;
        acc = (acc + Math.imul(a[i * n + k], b[k * n + j])) | 0;
      }
      c[i * n + j] = acc;
      k0.seq += 1;
    }
  }
  return finish(c, k0, t0);
}

function mmIkj(n, a, b) {
  const t0 = performance.now();
  const c = new Int32Array(n * n);
  const k0 = newCounter();
  for (let i = 0; i < n; i += 1) {
    for (let k = 0; k < n; k += 1) {
      const aik = a[i * n + k];
      k0.seq += 1;
      for (let j = 0; j < n; j += 1) {
        k0.seq += 2;
        k0.arith += 2;
        c[i * n + j] = (c[i * n + j] + Math.imul(aik, b[k * n + j])) | 0;
      }
    }
  }
  return finish(c, k0, t0);
}

function transposeCounted(n, m, k0) {
  const t = new Int32Array(n * n);
  for (let i = 0; i < n; i += 1) {
    for (let j = 0; j < n; j += 1) {
      t[j * n + i] = m[i * n + j];
      k0.seq += 1;
      k0.strided += 1;
    }
  }
  return t;
}

function mmTransposed(n, a, b) {
  const t0 = performance.now();
  const k0 = newCounter();
  const bt = transposeCounted(n, b, k0);
  const c = new Int32Array(n * n);
  for (let i = 0; i < n; i += 1) {
    for (let j = 0; j < n; j += 1) {
      let acc = 0;
      for (let k = 0; k < n; k += 1) {
        k0.seq += 2;
        k0.arith += 2;
        acc = (acc + Math.imul(a[i * n + k], bt[j * n + k])) | 0;
      }
      c[i * n + j] = acc;
      k0.seq += 1;
    }
  }
  return finish(c, k0, t0);
}

function mmBlocked(n, a, b, tile) {
  const t0 = performance.now();
  const c = new Int32Array(n * n);
  const k0 = newCounter();
  for (let ii = 0; ii < n; ii += tile) {
    const iMax = Math.min(ii + tile, n);
    for (let kk = 0; kk < n; kk += tile) {
      const kMax = Math.min(kk + tile, n);
      for (let jj = 0; jj < n; jj += tile) {
        const jMax = Math.min(jj + tile, n);
        for (let i = ii; i < iMax; i += 1) {
          for (let k = kk; k < kMax; k += 1) {
            const aik = a[i * n + k];
            k0.seq += 1;
            for (let j = jj; j < jMax; j += 1) {
              k0.seq += 2;
              k0.arith += 2;
              c[i * n + j] = (c[i * n + j] + Math.imul(aik, b[k * n + j])) | 0;
            }
          }
        }
      }
    }
  }
  return finish(c, k0, t0);
}

function sortInsertion(x) {
  const t0 = performance.now();
  const data = vector(x);
  const out = Int32Array.from(data);
  const k0 = newCounter();
  k0.seq += out.length;
  for (let i = 1; i < out.length; i += 1) {
    const v = out[i];
    let j = i - 1;
    while (j >= 0) {
      k0.arith += 1;
      k0.seq += 1;
      if (out[j] <= v) break;
      out[j + 1] = out[j];
      k0.seq += 1;
      j -= 1;
    }
    out[j + 1] = v;
    k0.seq += 1;
  }
  return finish(out, k0, t0);
}

function sortComparatorKernel(x) {
  const t0 = performance.now();
  const data = vector(x);
  const k0 = newCounter();
  const arr = Array.from(data);
  k0.seq += data.length * 2;
  arr.sort((p, q) => {
    k0.arith += 1;
    return p - q;
  });
  const out = Int32Array.from(arr);
  k0.seq += out.length;
  return finish(out, k0, t0);
}

function sortTypedKernel(x) {
  const t0 = performance.now();
  const data = vector(x);
  const k0 = newCounter();
  const out = data.slice().sort();
  k0.seq += data.length * 2;
  const n = Math.max(1, data.length);
  k0.arith += data.length * Math.ceil(Math.log2(n) || 1);
  return finish(out, k0, t0);
}

function sortRadixKernel(x) {
  const t0 = performance.now();
  const data = vector(x);
  const n = data.length;
  const k0 = newCounter();
  let src = new Uint32Array(n);
  let dst = new Uint32Array(n);
  for (let i = 0; i < n; i += 1) {
    src[i] = (data[i] ^ 0x80000000) >>> 0;
    k0.seq += 2;
    k0.arith += 1;
  }
  const count = new Uint32Array(256);
  for (let shift = 0; shift < 32; shift += 8) {
    count.fill(0);
    for (let i = 0; i < n; i += 1) {
      count[(src[i] >>> shift) & 255] += 1;
      k0.seq += 2;
      k0.arith += 1;
    }
    let sum = 0;
    for (let d = 0; d < 256; d += 1) {
      const cc = count[d];
      count[d] = sum;
      sum += cc;
      k0.arith += 1;
    }
    for (let i = 0; i < n; i += 1) {
      const v = src[i];
      const d = (v >>> shift) & 255;
      dst[count[d]] = v;
      count[d] += 1;
      k0.seq += 3;
      k0.arith += 1;
    }
    const t = src;
    src = dst;
    dst = t;
  }
  const out = new Int32Array(n);
  for (let i = 0; i < n; i += 1) {
    out[i] = (src[i] ^ 0x80000000) | 0;
    k0.seq += 2;
    k0.arith += 1;
  }
  return finish(out, k0, t0);
}

function convSchoolKernel(x) {
  const t0 = performance.now();
  const { a, b } = polys(x);
  const k0 = newCounter();
  const acc = new Float64Array(a.length + b.length - 1);
  for (let i = 0; i < a.length; i += 1) {
    const ai = a[i];
    k0.seq += 1;
    if (ai === 0) continue;
    for (let j = 0; j < b.length; j += 1) {
      k0.seq += 2;
      k0.arith += 3;
      acc[i + j] = (acc[i + j] + ai * b[j]) % MOD_P;
    }
  }
  const out = Int32Array.from(acc);
  k0.seq += out.length;
  return finish(out, k0, t0);
}

function karaCounted(a, b, threshold, k0) {
  const n = a.length;
  k0.calls += 1;
  const out = new Float64Array(2 * n);
  if (n <= threshold) {
    for (let i = 0; i < n; i += 1) {
      const ai = a[i];
      k0.seq += 1;
      if (ai === 0) continue;
      for (let j = 0; j < n; j += 1) {
        k0.seq += 2;
        k0.arith += 2;
        out[i + j] = (out[i + j] + ai * b[j]) % MOD_P;
      }
    }
    for (let i = 0; i < 2 * n; i += 1) {
      out[i] %= MOD_P;
      k0.arith += 1;
    }
    return out;
  }
  const h = n >> 1;
  const a0 = a.subarray(0, h);
  const a1 = a.subarray(h);
  const b0 = b.subarray(0, h);
  const b1 = b.subarray(h);
  const sa = new Float64Array(h);
  const sb = new Float64Array(h);
  for (let i = 0; i < h; i += 1) {
    sa[i] = (a0[i] + a1[i]) % MOD_P;
    sb[i] = (b0[i] + b1[i]) % MOD_P;
    k0.seq += 4;
    k0.arith += 2;
  }
  const z0 = karaCounted(a0, b0, threshold, k0);
  const z2 = karaCounted(a1, b1, threshold, k0);
  const zm = karaCounted(sa, sb, threshold, k0);
  for (let i = 0; i < z0.length; i += 1) {
    out[i] = (out[i] + z0[i]) % MOD_P;
    out[i + h] = (out[i + h] + zm[i] - z0[i] - z2[i] + 2 * MOD_P) % MOD_P;
    out[i + 2 * h] = (out[i + 2 * h] + z2[i]) % MOD_P;
    k0.seq += 6;
    k0.arith += 8;
  }
  return out;
}

function convKaratsubaKernel(threshold) {
  return (x) => {
    const t0 = performance.now();
    const { a, b } = polys(x);
    const k0 = newCounter();
    let n = 1;
    const len = Math.max(a.length, b.length);
    while (n < len) n <<= 1;
    const fa = new Float64Array(n);
    const fb = new Float64Array(n);
    fa.set(a);
    fb.set(b);
    k0.seq += a.length + b.length;
    const full = karaCounted(fa, fb, threshold, k0);
    const outLen = a.length + b.length - 1;
    const out = new Int32Array(outLen);
    for (let i = 0; i < outLen; i += 1) {
      out[i] = full[i];
      k0.seq += 2;
    }
    return finish(out, k0, t0);
  };
}

function transposePlain(n, m) {
  const t = new Int32Array(n * n);
  for (let i = 0; i < n; i += 1) for (let j = 0; j < n; j += 1) t[j * n + i] = m[i * n + j];
  return t;
}

export const CPU_STRATEGIES = Object.freeze({
  "int-matmul": Object.freeze([
    { strategyId: "baseline_scalar", familyId: "int-matmul", kind: "baseline_scalar", run: (x) => { const p = pair(x); return mmIjk(p.n, p.a, p.b); } },
    { strategyId: "strided_reduced", familyId: "int-matmul", kind: "optimized", run: (x) => { const p = pair(x); return mmIkj(p.n, p.a, p.b); } },
    { strategyId: "transpose_contiguous", familyId: "int-matmul", kind: "optimized", run: (x) => { const p = pair(x); return mmTransposed(p.n, p.a, p.b); } },
    { strategyId: "blocked_cache_tiled", familyId: "int-matmul", kind: "optimized", run: (x) => { const p = pair(x); return mmBlocked(p.n, p.a, p.b, 32); } },
  ]),
  "int-gram": Object.freeze([
    { strategyId: "baseline_scalar", familyId: "int-gram", kind: "baseline_scalar", run: (x) => { const p = matrix(x); return mmIjk(p.n, transposePlain(p.n, p.a), p.a); } },
    { strategyId: "strided_reduced", familyId: "int-gram", kind: "optimized", run: (x) => { const p = matrix(x); return mmIkj(p.n, transposePlain(p.n, p.a), p.a); } },
    { strategyId: "transpose_contiguous", familyId: "int-gram", kind: "optimized", run: (x) => { const p = matrix(x); return mmTransposed(p.n, transposePlain(p.n, p.a), p.a); } },
    { strategyId: "blocked_cache_tiled", familyId: "int-gram", kind: "optimized", run: (x) => { const p = matrix(x); return mmBlocked(p.n, transposePlain(p.n, p.a), p.a, 32); } },
  ]),
  "int-sort": Object.freeze([
    { strategyId: "baseline_scalar", familyId: "int-sort", kind: "baseline_scalar", run: sortInsertion },
    { strategyId: "comparator_sort", familyId: "int-sort", kind: "optimized", run: sortComparatorKernel },
    { strategyId: "typed_native_sort", familyId: "int-sort", kind: "optimized", run: sortTypedKernel },
    { strategyId: "partitioned_radix", familyId: "int-sort", kind: "optimized", run: sortRadixKernel },
  ]),
  "modp-convolution": Object.freeze([
    { strategyId: "baseline_scalar", familyId: "modp-convolution", kind: "baseline_scalar", run: convSchoolKernel },
    { strategyId: "partitioned_karatsuba32", familyId: "modp-convolution", kind: "optimized", run: convKaratsubaKernel(32) },
    { strategyId: "partitioned_karatsuba64", familyId: "modp-convolution", kind: "optimized", run: convKaratsubaKernel(64) },
  ]),
  "modp-poly-square": Object.freeze([
    { strategyId: "baseline_scalar", familyId: "modp-poly-square", kind: "baseline_scalar", run: convSchoolKernel },
    { strategyId: "partitioned_karatsuba32", familyId: "modp-poly-square", kind: "optimized", run: convKaratsubaKernel(32) },
    { strategyId: "partitioned_karatsuba64", familyId: "modp-poly-square", kind: "optimized", run: convKaratsubaKernel(64) },
  ]),
});

export function cpuStrategy(familyId, strategyId) {
  const list = CPU_STRATEGIES[familyId];
  if (!list) return null;
  return list.find((s) => s.strategyId === strategyId) ?? null;
}

export function sha256Hex(text) {
  return createHash("sha256").update(text, "utf8").digest("hex");
}

export function sha256Typed(data) {
  return createHash("sha256").update(Buffer.from(data.buffer, data.byteOffset, data.byteLength)).digest("hex");
}

export function sha256Int32(data) {
  return sha256Typed(data);
}

export function canonicalJson(value) {
  if (value === null || typeof value !== "object") return JSON.stringify(value);
  if (Array.isArray(value)) return "[" + value.map((v) => canonicalJson(v)).join(",") + "]";
  const keys = Object.keys(value).sort();
  return "{" + keys.map((k) => JSON.stringify(k) + ":" + canonicalJson(value[k])).join(",") + "}";
}

export function sha256Json(value) {
  return sha256Hex(canonicalJson(value));
}

export function cpuInputSha256(input) {
  const parts = [];
  switch (input.kind) {
    case "matrix-pair":
      parts.push(sha256Typed(input.a), sha256Typed(input.b));
      break;
    case "matrix":
      parts.push(sha256Typed(input.a));
      break;
    case "vector":
      parts.push(sha256Typed(input.data));
      break;
    case "poly-pair":
      parts.push(sha256Typed(input.a), sha256Typed(input.b));
      break;
    case "poly":
      parts.push(sha256Typed(input.a));
      break;
    default:
      throw new Error("unknown input kind");
  }
  return sha256Json({ input_kind: input.kind, input_part_sha256: parts });
}

function makeRng(seed) {
  let s = seed >>> 0;
  const nextU32 = () => {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = s;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return (t ^ (t >>> 14)) >>> 0;
  };
  const next = () => nextU32() / 4294967296;
  const int = (lo, hi) => lo + Math.floor(next() * (hi - lo + 1));
  return { nextU32, next, int };
}

function subSeed(seed, label) {
  let h = 0x811c9dc5 ^ (seed >>> 0);
  for (let i = 0; i < label.length; i += 1) {
    h ^= label.charCodeAt(i);
    h = Math.imul(h, 0x01000193) >>> 0;
  }
  return makeRng(h).nextU32();
}

function randomMatrix(n, seed) {
  const rng = makeRng(seed);
  const m = new Int32Array(n * n);
  for (let i = 0; i < m.length; i += 1) m[i] = rng.int(-50000, 50000);
  return m;
}

function randomVector(n, seed) {
  const rng = makeRng(seed);
  const v = new Int32Array(n);
  for (let i = 0; i < n; i += 1) v[i] = rng.nextU32() | 0;
  return v;
}

function randomPoly(n, seed) {
  const rng = makeRng(seed);
  const v = new Int32Array(n);
  for (let i = 0; i < n; i += 1) v[i] = rng.int(0, MOD_P - 1);
  return v;
}

export function generateCpuInput(familyId, size, seed) {
  switch (familyId) {
    case "int-matmul":
      return { kind: "matrix-pair", n: size, a: randomMatrix(size, subSeed(seed, "A")), b: randomMatrix(size, subSeed(seed, "B")) };
    case "int-gram":
      return { kind: "matrix", n: size, a: randomMatrix(size, subSeed(seed, "A")) };
    case "int-sort":
      return { kind: "vector", data: randomVector(size, subSeed(seed, "V")) };
    case "modp-convolution":
      return { kind: "poly-pair", a: randomPoly(size, subSeed(seed, "P")), b: randomPoly(size, subSeed(seed, "Q")) };
    case "modp-poly-square":
      return { kind: "poly", a: randomPoly(size, subSeed(seed, "P")) };
    default:
      throw new Error("unsupported family " + familyId);
  }
}

function oracleMatmulJki(n, a, b) {
  const c = new Int32Array(n * n);
  for (let j = 0; j < n; j += 1) {
    for (let k = 0; k < n; k += 1) {
      const bkj = b[k * n + j];
      for (let i = 0; i < n; i += 1) c[i * n + j] = (c[i * n + j] + Math.imul(a[i * n + k], bkj)) | 0;
    }
  }
  return c;
}

function oracleMergeSort(data) {
  const merge = (xs) => {
    if (xs.length <= 1) return xs;
    const mid = xs.length >> 1;
    const l = merge(xs.slice(0, mid));
    const r = merge(xs.slice(mid));
    const out = [];
    let i = 0;
    let j = 0;
    while (i < l.length && j < r.length) out.push(l[i] <= r[j] ? l[i++] : r[j++]);
    while (i < l.length) out.push(l[i++]);
    while (j < r.length) out.push(r[j++]);
    return out;
  };
  return Int32Array.from(merge(Array.from(data)));
}

function oracleConvByOutputCoefficient(a, b) {
  const p = BigInt(MOD_P);
  const out = new Int32Array(a.length + b.length - 1);
  for (let k = 0; k < out.length; k += 1) {
    let acc = 0n;
    const lo = Math.max(0, k - b.length + 1);
    const hi = Math.min(k, a.length - 1);
    for (let i = lo; i <= hi; i += 1) acc += BigInt(a[i]) * BigInt(b[k - i]);
    out[k] = Number(acc % p);
  }
  return out;
}

export function independentCpuOracle(familyId, input) {
  switch (familyId) {
    case "int-matmul": {
      const p = pair(input);
      return oracleMatmulJki(p.n, p.a, p.b);
    }
    case "int-gram": {
      const p = matrix(input);
      return oracleMatmulJki(p.n, transposePlain(p.n, p.a), p.a);
    }
    case "int-sort":
      return oracleMergeSort(vector(input));
    case "modp-convolution":
    case "modp-poly-square": {
      const p = polys(input);
      return oracleConvByOutputCoefficient(p.a, p.b);
    }
    default:
      throw new Error("unsupported family " + familyId);
  }
}

export function exactInt32Equal(a, b) {
  if (a.length !== b.length) return false;
  for (let i = 0; i < a.length; i += 1) if (a[i] !== b[i]) return false;
  return true;
}

export function isCpuFamilyId(value) {
  return typeof value === "string" && CPU_FAMILY_IDS.includes(value);
}

export function payloadToInput(familyId, payload) {
  if (familyId === "int-sort") {
    return { kind: "vector", data: Int32Array.from(payload.data) };
  }
  if (familyId === "int-matmul") {
    return { kind: "matrix-pair", n: payload.n, a: Int32Array.from(payload.a), b: Int32Array.from(payload.b) };
  }
  if (familyId === "int-gram") {
    return { kind: "matrix", n: payload.n, a: Int32Array.from(payload.a) };
  }
  if (familyId === "modp-convolution") {
    return { kind: "poly-pair", a: Int32Array.from(payload.a), b: Int32Array.from(payload.b) };
  }
  if (familyId === "modp-poly-square") {
    return { kind: "poly", a: Int32Array.from(payload.a) };
  }
  throw new Error("unsupported family " + familyId);
}

export function inputSize(familyId, input) {
  if (familyId === "int-sort") return input.data.length;
  if (familyId === "int-matmul" || familyId === "int-gram") return input.n;
  if (familyId === "modp-convolution") return input.a.length;
  if (familyId === "modp-poly-square") return input.a.length;
  throw new Error("unsupported family " + familyId);
}
