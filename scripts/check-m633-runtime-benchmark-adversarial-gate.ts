/**
 * Check script for M633 - Runtime & Benchmark Adversarial Gate.
 */
import { buildM633Manifest, verifyM633Manifest } from "../src/lib/enterprise-runtime/m633-runtime-benchmark-adversarial-gate";

const t0 = Date.now();
const m = buildM633Manifest();
const check = verifyM633Manifest(m);

console.log("M633 runtime & benchmark adversarial gate");
console.log("  honestControlsAccepted=" + String(m.honestControlsAccepted));
for (const p of m.probes) console.log("  " + p.probeId + " [" + p.category + "] rejected=" + String(p.rejected) + " " + p.rejectionCodes.join(",") + " :: " + p.description);
console.log("  rejected=" + String(m.rejectedCount) + "/" + String(m.probeTotal));
console.log("  enterpriseMerkleRoot=" + m.upstream.enterpriseMerkleRoot);
console.log("  VERDICT: " + m.verdict);
console.log("  runtimeBenchmarkGateSha256=" + m.runtimeBenchmarkGateSha256);
console.log("  m633ManifestSha256=" + m.m633ManifestSha256);
console.log("  elapsedMs=" + String(Date.now() - t0));

if (!check.accepted || m.verdict !== "RUNTIME_BENCHMARK_SEALED") {
  console.error("M633 FAIL:", check.rejectionCodes);
  process.exit(1);
}
if (Date.now() - t0 >= 5000) {
  console.error("M633 FAIL: exceeded 5s budget");
  process.exit(1);
}
console.log("M633 PASS: runtime & benchmark adversarial gate sealed");
