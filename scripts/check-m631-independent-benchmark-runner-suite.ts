/**
 * Check script for M631 - Independent Benchmark Runner Suite.
 */
import { buildM631Manifest, verifyM631Manifest } from "../src/lib/enterprise-runtime/m631-independent-benchmark-runner-suite";

const t0 = Date.now();
const m = buildM631Manifest();
const check = verifyM631Manifest(m);

console.log("M631 independent benchmark runner suite (" + m.benchmarkClass + ")");
for (const r of m.runs) {
  console.log(
    "  RUN " + r.classId + " seed=" + String(r.seed) + " baseline=" + String(r.baselineOps) + " optimized=" + String(r.optimizedOps) +
      " C_construct=" + String(r.constructionOps) + " exact=" + String(r.baselineOracleExact && r.optimizedOracleExact) +
      " varianceZero=" + String(r.oracleVarianceZero) + " N=1 " + r.singleRunVerdict + " N=10 " + r.atN10Verdict + " N*=" + String(r.breakEvenN),
  );
}
for (const c of m.classSummaries) console.log("  CLASS " + c.classId + " N=1 " + c.singleRunVerdict + " N=10 " + c.atN10Verdict);
console.log("  runs=" + String(m.runCount) + " oracleExact=" + String(m.oracleExactCount) + "/" + String(m.oracleCheckTotal) + " varianceZero=" + String(m.oracleVarianceZeroCount) + "/" + String(m.runCount));
console.log("  aggregate baseline=" + String(m.aggregateBaselineOps) + " optimized=" + String(m.aggregateOptimizedOps) + " C_construct=" + String(m.aggregateConstructionOps));
console.log("  aggregate N=1 advantage=" + String(m.aggregateSingleRunAdvantage) + " " + m.aggregateSingleRunVerdict);
console.log("  aggregate N=10 advantage=" + String(m.aggregateAtN10Advantage) + " " + m.aggregateAtN10Verdict + " N*=" + String(m.aggregateBreakEvenN));
console.log("  independentBenchmarkBundleSha256=" + m.independentBenchmarkBundleSha256);
console.log("  status=" + m.benchmarkStatus);
console.log("  m631ManifestSha256=" + m.m631ManifestSha256);
console.log("  elapsedMs=" + String(Date.now() - t0));

if (!check.accepted || m.benchmarkStatus !== "M631_INDEPENDENT_BENCHMARK_RUNNER_SUITE_VERIFIED") {
  console.error("M631 FAIL:", check.rejectionCodes);
  process.exit(1);
}
if (Date.now() - t0 >= 5000) {
  console.error("M631 FAIL: exceeded 5s budget");
  process.exit(1);
}
console.log("M631 PASS: independent benchmark runner suite");
