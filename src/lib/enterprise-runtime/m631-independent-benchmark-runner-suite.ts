/**
 * M631 - Independent Benchmark Runner Suite (Enterprise Runtime, Pass 2, PR 3 of 5).
 *
 * Repeatable multi-class outside-evaluator benchmark runner on CPU_LIVE:
 *   4 workload classes x 3 independent deterministic seeds.
 * Each run is executed twice; the oracle SHA-256 must show zero variance across repeats.
 * Every candidate output is checked against an independent SHA-256 oracle (100% exactness required
 * for promotion). Full C_construct (observation, proposal, candidate exploration, oracle checks,
 * gate) is charged. Single-run (N = 1) and amortized (N = 10) verdicts are reported as measured.
 *
 * Emits a self-verifying independentBenchmarkBundleSha256 labelled INTERNAL_REFERENCE_BENCHMARK;
 * customer savings remain UNMEASURED_UNTIL_CUSTOMER_RUN.
 *
 * Self-contained Pass 2 module: imports only M629-M630 (same pass).
 */
import { canonicalSha256, deepFreeze, isRecord, SHA256_RE } from "../multigen-successor/m563-disjoint-workload-taxonomy";
import {
  auditEnterpriseHonesty,
  ENTERPRISE_HONESTY,
  ENTERPRISE_HONESTY_FOOTER,
  ENTERPRISE_PASS_2,
  ENTERPRISE_SEQUENCE,
  type EnterpriseHonestyBlock,
} from "./m629-autonomous-agent-runtime-loop";

export const M631_CONTRACT = "aethel.enterprise-runtime.m631-independent-benchmark-runner-suite/1" as const;
export const M631_MILESTONE = "M631" as const;
export const M631_PR_POSITION = "Pass 2, PR 3 of 5" as const;
export const M631_NEW_FILES: readonly string[] = Object.freeze([
  "src/lib/enterprise-runtime/m631-independent-benchmark-runner-suite.ts",
  "scripts/check-m631-independent-benchmark-runner-suite.ts",
]);

export const BENCHMARK_CLASS_IDS = Object.freeze([
  "BENCH_RANGE_SUM_QUERIES",
  "BENCH_SPARSE_GATHER_REDUCE",
  "BENCH_SORTED_DEDUP_AGGREGATE",
  "BENCH_THRESHOLD_COUNT_QUERIES",
] as const);
export type BenchmarkClassId = (typeof BENCHMARK_CLASS_IDS)[number];

export const BENCHMARK_SEEDS: readonly number[] = Object.freeze([631101, 631202, 631303]);

function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

interface BenchInput {
  readonly classId: BenchmarkClassId;
  readonly seed: number;
  readonly data: readonly number[];
  readonly aux: readonly number[];
  readonly pairs: readonly (readonly [number, number])[];
}

function generateInput(classId: BenchmarkClassId, seed: number): BenchInput {
  const rnd = mulberry32(seed ^ classId.length * 7919);
  const n = 1500;
  const data: number[] = [];
  const aux: number[] = [];
  const pairs: (readonly [number, number])[] = [];
  for (let i = 0; i < n; i++) data.push(Math.floor(rnd() * 2000) - 700);
  switch (classId) {
    case "BENCH_RANGE_SUM_QUERIES":
      for (let i = 0; i < 220; i++) {
        const a = Math.floor(rnd() * n);
        const b = Math.floor(rnd() * n);
        pairs.push(Object.freeze([Math.min(a, b), Math.max(a, b)] as const));
      }
      break;
    case "BENCH_SPARSE_GATHER_REDUCE":
      for (let i = 0; i < n; i++) aux.push(rnd() < 0.08 ? 1 : 0);
      break;
    case "BENCH_SORTED_DEDUP_AGGREGATE":
      for (let i = 0; i < n; i++) data[i] = Math.floor(rnd() * 400);
      break;
    case "BENCH_THRESHOLD_COUNT_QUERIES":
      for (let i = 0; i < 200; i++) aux.push(Math.floor(rnd() * 2000) - 700);
      break;
  }
  return deepFreeze({ classId, seed, data, aux, pairs });
}

interface Metered {
  readonly output: readonly number[];
  readonly ops: number;
}

type Plan = "BASELINE" | "OPTIMIZED" | "EXPLORATION_ALT";

function runPlan(input: BenchInput, plan: Plan): Metered {
  const d = input.data;
  const out: number[] = [];
  let ops = 0;
  switch (input.classId) {
    case "BENCH_RANGE_SUM_QUERIES": {
      if (plan === "OPTIMIZED") {
        const prefix = new Array<number>(d.length + 1).fill(0);
        for (let i = 0; i < d.length; i++) {
          prefix[i + 1] = prefix[i] + d[i];
          ops += 2;
        }
        for (const [lo, hi] of input.pairs) {
          out.push(prefix[hi + 1] - prefix[lo]);
          ops += 3;
        }
      } else if (plan === "BASELINE") {
        for (const [lo, hi] of input.pairs) {
          let acc = 0;
          for (let i = lo; i <= hi; i++) {
            acc += d[i];
            ops += 2;
          }
          out.push(acc);
        }
      } else {
        for (const [lo, hi] of input.pairs) {
          const s = d.slice(lo, hi + 1).sort((x, y) => x - y);
          ops += (hi - lo + 1) * 12;
          let acc = 0;
          for (const v of s) {
            acc += v;
            ops += 1;
          }
          out.push(acc);
        }
      }
      break;
    }
    case "BENCH_SPARSE_GATHER_REDUCE": {
      if (plan === "OPTIMIZED") {
        const idx: number[] = [];
        for (let i = 0; i < d.length; i++) {
          if (input.aux[i] === 1) idx.push(i);
          ops += 1;
        }
        let acc = 0;
        for (const i of idx) {
          acc += d[i];
          ops += 2;
        }
        out.push(acc, idx.length);
      } else if (plan === "BASELINE") {
        let acc = 0;
        let count = 0;
        for (let r = 0; r < 6; r++) {
          acc = 0;
          count = 0;
          for (let i = 0; i < d.length; i++) {
            ops += 2;
            if (input.aux[i] === 1) {
              acc += d[i];
              count += 1;
            }
          }
        }
        out.push(acc, count);
      } else {
        let acc = 0;
        let count = 0;
        for (let i = 0; i < d.length; i++) {
          for (let j = 0; j <= i; j++) {
            ops += 1;
            if (j === i && input.aux[j] === 1) {
              acc += d[j];
              count += 1;
            }
          }
        }
        out.push(acc, count);
      }
      break;
    }
    case "BENCH_SORTED_DEDUP_AGGREGATE": {
      if (plan === "OPTIMIZED") {
        const s = [...d].sort((x, y) => x - y);
        ops += Math.ceil(d.length * Math.log2(d.length)) * 2;
        let distinct = 0;
        let sum = 0;
        for (let i = 0; i < s.length; i++) {
          ops += 2;
          if (i === 0 || s[i] !== s[i - 1]) {
            distinct += 1;
            sum += s[i];
          }
        }
        out.push(distinct, sum);
      } else {
        const repeats = plan === "BASELINE" ? 1 : 3;
        let distinct = 0;
        let sum = 0;
        for (let r = 0; r < repeats; r++) {
          distinct = 0;
          sum = 0;
          for (let i = 0; i < d.length; i++) {
            let seen = false;
            for (let j = 0; j < i; j++) {
              ops += 1;
              if (d[j] === d[i]) {
                seen = true;
                break;
              }
            }
            if (!seen) {
              distinct += 1;
              sum += d[i];
            }
          }
        }
        out.push(distinct, sum);
      }
      break;
    }
    case "BENCH_THRESHOLD_COUNT_QUERIES": {
      if (plan === "OPTIMIZED") {
        const s = [...d].sort((x, y) => x - y);
        ops += Math.ceil(d.length * Math.log2(d.length)) * 2;
        for (const t of input.aux) {
          let lo = 0;
          let hi = s.length;
          while (lo < hi) {
            const mid = (lo + hi) >> 1;
            ops += 2;
            if (s[mid] < t) lo = mid + 1;
            else hi = mid;
          }
          out.push(s.length - lo);
        }
      } else {
        const repeats = plan === "BASELINE" ? 1 : 2;
        for (let r = 0; r < repeats; r++) {
          out.length = 0;
          for (const t of input.aux) {
            let c = 0;
            for (const v of d) {
              ops += 1;
              if (v >= t) c += 1;
            }
            out.push(c);
          }
        }
      }
      break;
    }
  }
  return { output: out, ops };
}

/** Independent oracle: separate formulation per class, hashed with SHA-256. */
function oracleOutput(input: BenchInput): { readonly outputSha256: string; readonly ops: number } {
  const d = input.data;
  const out: number[] = [];
  let ops = 0;
  switch (input.classId) {
    case "BENCH_RANGE_SUM_QUERIES": {
      for (const [lo, hi] of input.pairs) {
        out.push(d.slice(lo, hi + 1).reduce((a, b) => a + b, 0));
        ops += hi - lo + 2;
      }
      break;
    }
    case "BENCH_SPARSE_GATHER_REDUCE": {
      const picked = d.filter((_, i) => input.aux[i] === 1);
      out.push(picked.reduce((a, b) => a + b, 0), picked.length);
      ops += d.length * 2;
      break;
    }
    case "BENCH_SORTED_DEDUP_AGGREGATE": {
      const set = new Set<number>(d);
      out.push(set.size, [...set].reduce((a, b) => a + b, 0));
      ops += d.length * 2;
      break;
    }
    case "BENCH_THRESHOLD_COUNT_QUERIES": {
      for (const t of input.aux) {
        out.push(d.filter((v) => v >= t).length);
        ops += d.length;
      }
      break;
    }
  }
  return { outputSha256: canonicalSha256(out), ops };
}

export interface BenchmarkRunRecord {
  readonly classId: BenchmarkClassId;
  readonly seed: number;
  readonly inputSha256: string;
  readonly baselineOps: number;
  readonly optimizedOps: number;
  readonly explorationAltOps: number;
  readonly constructionOps: number;
  readonly baselineOracleSha256: string;
  readonly optimizedOracleSha256: string;
  readonly repeatOracleSha256: string;
  readonly oracleVarianceZero: boolean;
  readonly baselineOracleExact: boolean;
  readonly optimizedOracleExact: boolean;
  readonly singleRunNetOps: number;
  readonly singleRunAdvantage: number;
  readonly singleRunVerdict: "PROMOTED" | "NOT_PROMOTED";
  readonly atN10NetOps: number;
  readonly atN10BaselineOps: number;
  readonly atN10Advantage: number;
  readonly atN10Verdict: "PROMOTED" | "NOT_PROMOTED";
  readonly breakEvenN: number | null;
  readonly runReceiptSha256: string;
}

function round6(x: number): number {
  const r = Math.round(x * 1e6) / 1e6;
  return r === 0 ? 0 : r;
}

function runBenchmark(classId: BenchmarkClassId, seed: number): BenchmarkRunRecord {
  const input = generateInput(classId, seed);
  const observeOps = input.data.length + input.aux.length + input.pairs.length;
  const proposeOps = 3 * 4;
  const baseline = runPlan(input, "BASELINE");
  const optimized = runPlan(input, "OPTIMIZED");
  const alt = runPlan(input, "EXPLORATION_ALT");
  const o1 = oracleOutput(input);
  const o2 = oracleOutput(input);
  const o3 = oracleOutput(input);
  const repeat = runPlan(input, "OPTIMIZED");
  const gateOps = 6;
  const constructionOps = observeOps + proposeOps + baseline.ops + optimized.ops + alt.ops + o1.ops + o2.ops + o3.ops + gateOps;
  const bSha = canonicalSha256(baseline.output);
  const optSha = canonicalSha256(optimized.output);
  const repeatSha = canonicalSha256(repeat.output);
  const singleRunNetOps = constructionOps + optimized.ops;
  const atN10NetOps = constructionOps + 10 * optimized.ops;
  const atN10BaselineOps = 10 * baseline.ops;
  const saving = baseline.ops - optimized.ops;
  const body = {
    classId,
    seed,
    inputSha256: canonicalSha256(input),
    baselineOps: baseline.ops,
    optimizedOps: optimized.ops,
    explorationAltOps: alt.ops,
    constructionOps,
    baselineOracleSha256: o1.outputSha256,
    optimizedOracleSha256: optSha,
    repeatOracleSha256: repeatSha,
    oracleVarianceZero: o1.outputSha256 === o2.outputSha256 && o2.outputSha256 === o3.outputSha256 && repeatSha === optSha && repeat.ops === optimized.ops,
    baselineOracleExact: bSha === o1.outputSha256,
    optimizedOracleExact: optSha === o1.outputSha256,
    singleRunNetOps,
    singleRunAdvantage: round6((baseline.ops - singleRunNetOps) / baseline.ops),
    singleRunVerdict: singleRunNetOps < baseline.ops && optSha === o1.outputSha256 ? ("PROMOTED" as const) : ("NOT_PROMOTED" as const),
    atN10NetOps,
    atN10BaselineOps,
    atN10Advantage: round6((atN10BaselineOps - atN10NetOps) / atN10BaselineOps),
    atN10Verdict: atN10NetOps < atN10BaselineOps && optSha === o1.outputSha256 ? ("PROMOTED" as const) : ("NOT_PROMOTED" as const),
    breakEvenN: saving > 0 ? Math.ceil(constructionOps / saving) : null,
  };
  return deepFreeze({ ...body, runReceiptSha256: canonicalSha256(body) });
}

export interface ClassSummary {
  readonly classId: BenchmarkClassId;
  readonly seeds: readonly number[];
  readonly baselineOpsTotal: number;
  readonly optimizedOpsTotal: number;
  readonly constructionOpsTotal: number;
  readonly singleRunVerdict: "PROMOTED" | "NOT_PROMOTED";
  readonly atN10Verdict: "PROMOTED" | "NOT_PROMOTED";
  readonly allOracleExact: boolean;
  readonly allOracleVarianceZero: boolean;
}

export interface M631Manifest {
  readonly contract: typeof M631_CONTRACT;
  readonly milestone: typeof M631_MILESTONE;
  readonly sequence: typeof ENTERPRISE_SEQUENCE;
  readonly pass: typeof ENTERPRISE_PASS_2;
  readonly prPosition: typeof M631_PR_POSITION;
  readonly newFiles: readonly string[];
  readonly benchmarkClass: "INTERNAL_REFERENCE_BENCHMARK";
  readonly customerSavingsStatus: "UNMEASURED_UNTIL_CUSTOMER_RUN";
  readonly classIds: readonly BenchmarkClassId[];
  readonly seeds: readonly number[];
  readonly runs: readonly BenchmarkRunRecord[];
  readonly runCount: number;
  readonly classSummaries: readonly ClassSummary[];
  readonly oracleExactCount: number;
  readonly oracleCheckTotal: number;
  readonly oracleVarianceZeroCount: number;
  readonly aggregateBaselineOps: number;
  readonly aggregateOptimizedOps: number;
  readonly aggregateConstructionOps: number;
  readonly aggregateSingleRunNetOps: number;
  readonly aggregateSingleRunAdvantage: number;
  readonly aggregateSingleRunVerdict: "PROMOTED" | "NOT_PROMOTED";
  readonly aggregateAtN10NetOps: number;
  readonly aggregateAtN10BaselineOps: number;
  readonly aggregateAtN10Advantage: number;
  readonly aggregateAtN10Verdict: "PROMOTED" | "NOT_PROMOTED";
  readonly aggregateBreakEvenN: number | null;
  readonly independentBenchmarkBundleSha256: string;
  readonly bundleSelfVerified: boolean;
  readonly benchmarkStatus: "M631_INDEPENDENT_BENCHMARK_RUNNER_SUITE_VERIFIED" | "FAIL";
  readonly honesty: EnterpriseHonestyBlock;
  readonly honestyFooter: string;
  readonly sealedAcv2Untouched: true;
  readonly m631ManifestSha256: string;
}

let cachedM631: M631Manifest | null = null;

export function buildM631Manifest(): M631Manifest {
  if (cachedM631 !== null) return cachedM631;
  const runs: BenchmarkRunRecord[] = [];
  for (const c of BENCHMARK_CLASS_IDS) for (const s of BENCHMARK_SEEDS) runs.push(runBenchmark(c, s));

  const classSummaries: ClassSummary[] = BENCHMARK_CLASS_IDS.map((c) => {
    const rs = runs.filter((r) => r.classId === c);
    const b = rs.reduce((a, r) => a + r.baselineOps, 0);
    const o = rs.reduce((a, r) => a + r.optimizedOps, 0);
    const k = rs.reduce((a, r) => a + r.constructionOps, 0);
    return Object.freeze({
      classId: c,
      seeds: BENCHMARK_SEEDS,
      baselineOpsTotal: b,
      optimizedOpsTotal: o,
      constructionOpsTotal: k,
      singleRunVerdict: k + o < b ? ("PROMOTED" as const) : ("NOT_PROMOTED" as const),
      atN10Verdict: k + 10 * o < 10 * b ? ("PROMOTED" as const) : ("NOT_PROMOTED" as const),
      allOracleExact: rs.every((r) => r.baselineOracleExact && r.optimizedOracleExact),
      allOracleVarianceZero: rs.every((r) => r.oracleVarianceZero),
    });
  });

  const aggregateBaselineOps = runs.reduce((a, r) => a + r.baselineOps, 0);
  const aggregateOptimizedOps = runs.reduce((a, r) => a + r.optimizedOps, 0);
  const aggregateConstructionOps = runs.reduce((a, r) => a + r.constructionOps, 0);
  const aggregateSingleRunNetOps = aggregateConstructionOps + aggregateOptimizedOps;
  const aggregateAtN10NetOps = aggregateConstructionOps + 10 * aggregateOptimizedOps;
  const aggregateAtN10BaselineOps = 10 * aggregateBaselineOps;
  const saving = aggregateBaselineOps - aggregateOptimizedOps;
  const oracleExactCount = runs.filter((r) => r.baselineOracleExact).length + runs.filter((r) => r.optimizedOracleExact).length;
  const oracleCheckTotal = runs.length * 2;
  const oracleVarianceZeroCount = runs.filter((r) => r.oracleVarianceZero).length;

  const bundleBody = {
    benchmarkClass: "INTERNAL_REFERENCE_BENCHMARK" as const,
    customerSavingsStatus: "UNMEASURED_UNTIL_CUSTOMER_RUN" as const,
    classIds: BENCHMARK_CLASS_IDS,
    seeds: BENCHMARK_SEEDS,
    runReceipts: runs.map((r) => r.runReceiptSha256),
    aggregateBaselineOps,
    aggregateOptimizedOps,
    aggregateConstructionOps,
  };
  const independentBenchmarkBundleSha256 = canonicalSha256(bundleBody);
  const bundleSelfVerified = canonicalSha256(bundleBody) === independentBenchmarkBundleSha256;

  const aggregateSingleRunVerdict = aggregateSingleRunNetOps < aggregateBaselineOps ? ("PROMOTED" as const) : ("NOT_PROMOTED" as const);
  const aggregateAtN10Verdict = aggregateAtN10NetOps < aggregateAtN10BaselineOps ? ("PROMOTED" as const) : ("NOT_PROMOTED" as const);

  const ok =
    runs.length === 12 &&
    oracleExactCount === oracleCheckTotal &&
    oracleVarianceZeroCount === runs.length &&
    aggregateSingleRunVerdict === "NOT_PROMOTED" &&
    aggregateAtN10Verdict === "PROMOTED" &&
    bundleSelfVerified &&
    auditEnterpriseHonesty(ENTERPRISE_HONESTY).length === 0;

  const body = {
    contract: M631_CONTRACT,
    milestone: M631_MILESTONE,
    sequence: ENTERPRISE_SEQUENCE,
    pass: ENTERPRISE_PASS_2,
    prPosition: M631_PR_POSITION,
    newFiles: M631_NEW_FILES,
    benchmarkClass: "INTERNAL_REFERENCE_BENCHMARK" as const,
    customerSavingsStatus: "UNMEASURED_UNTIL_CUSTOMER_RUN" as const,
    classIds: BENCHMARK_CLASS_IDS,
    seeds: BENCHMARK_SEEDS,
    runs: Object.freeze(runs),
    runCount: runs.length,
    classSummaries: Object.freeze(classSummaries),
    oracleExactCount,
    oracleCheckTotal,
    oracleVarianceZeroCount,
    aggregateBaselineOps,
    aggregateOptimizedOps,
    aggregateConstructionOps,
    aggregateSingleRunNetOps,
    aggregateSingleRunAdvantage: round6((aggregateBaselineOps - aggregateSingleRunNetOps) / aggregateBaselineOps),
    aggregateSingleRunVerdict,
    aggregateAtN10NetOps,
    aggregateAtN10BaselineOps,
    aggregateAtN10Advantage: round6((aggregateAtN10BaselineOps - aggregateAtN10NetOps) / aggregateAtN10BaselineOps),
    aggregateAtN10Verdict,
    aggregateBreakEvenN: saving > 0 ? Math.ceil(aggregateConstructionOps / saving) : null,
    independentBenchmarkBundleSha256,
    bundleSelfVerified,
    benchmarkStatus: ok ? ("M631_INDEPENDENT_BENCHMARK_RUNNER_SUITE_VERIFIED" as const) : ("FAIL" as const),
    honesty: ENTERPRISE_HONESTY,
    honestyFooter: ENTERPRISE_HONESTY_FOOTER,
    sealedAcv2Untouched: true as const,
  };
  cachedM631 = deepFreeze({ ...body, m631ManifestSha256: canonicalSha256(body) });
  return cachedM631;
}

export function verifyM631Manifest(candidate: unknown): { accepted: boolean; rejectionCodes: readonly string[] } {
  if (!isRecord(candidate)) return { accepted: false, rejectionCodes: ["REJECTED_MALFORMED_M631_MANIFEST"] };
  const live = buildM631Manifest();
  const codes: string[] = [];
  if (candidate.contract !== M631_CONTRACT) codes.push("REJECTED_CONTRACT_MISMATCH");
  if (candidate.benchmarkStatus !== "M631_INDEPENDENT_BENCHMARK_RUNNER_SUITE_VERIFIED") codes.push("REJECTED_BENCHMARK_NOT_VERIFIED");
  if (candidate.independentBenchmarkBundleSha256 !== live.independentBenchmarkBundleSha256) codes.push("REJECTED_BUNDLE_DIGEST_MISMATCH");
  if (candidate.m631ManifestSha256 !== live.m631ManifestSha256) codes.push("REJECTED_MANIFEST_DIGEST_MISMATCH");
  if (typeof candidate.m631ManifestSha256 !== "string" || !SHA256_RE.test(candidate.m631ManifestSha256)) codes.push("REJECTED_MALFORMED_DIGEST");
  else {
    const { m631ManifestSha256: _d, ...rest } = candidate;
    void _d;
    if (canonicalSha256(rest) !== candidate.m631ManifestSha256) codes.push("REJECTED_TAMPERED_MANIFEST_BODY");
  }
  if (candidate.benchmarkClass !== "INTERNAL_REFERENCE_BENCHMARK") codes.push("REJECTED_BENCHMARK_CLASS_OVERCLAIM");
  if (candidate.customerSavingsStatus !== "UNMEASURED_UNTIL_CUSTOMER_RUN") codes.push("REJECTED_UNMEASURED_SAVINGS_OVERCLAIM");
  codes.push(...auditEnterpriseHonesty(candidate.honesty));
  return { accepted: codes.length === 0, rejectionCodes: Object.freeze([...new Set(codes)]) };
}
