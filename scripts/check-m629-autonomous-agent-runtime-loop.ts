/**
 * Check script for M629 - Bounded Autonomous Agent Runtime Loop.
 */
import { buildM629Manifest, verifyM629Manifest } from "../src/lib/enterprise-runtime/m629-autonomous-agent-runtime-loop";

const t0 = Date.now();
const m = buildM629Manifest();
const check = verifyM629Manifest(m);

console.log("M629 autonomous agent runtime loop");
console.log("  stages=" + m.loopStages.join(" -> "));
console.log("  authUnset=" + m.authUnset.status + " executedOps=" + String(m.authUnsetExecutedOps));
console.log("  opBudget=" + String(m.opBudget) + " totalMeteredOps=" + String(m.totalMeteredOps) + " respected=" + String(m.budgetRespected));
console.log("  tinyBudgetHalt=" + m.tinyBudgetHalt.status);
for (const e of m.episodes) {
  console.log(
    "  EPISODE " + e.workloadId + " incumbent=" + String(e.incumbentExecOps) + " active=" + e.activeStrategy + ":" + String(e.activeExecOps) +
      " C_construct=" + String(e.constructionOps) + " N=1 " + e.singleRunVerdict + " N=10 " + e.atN10Verdict + " N*=" + String(e.breakEvenN) +
      " decisions=" + e.candidates.map((c) => c.strategy + ":" + c.decision).join(","),
  );
}
console.log("  oracleExact=" + String(m.oracleChecksExact) + "/" + String(m.oracleChecksTotal));
console.log("  rollbacks oracleMismatch=" + String(m.oracleMismatchRollbackCount) + " regression=" + String(m.regressionRollbackCount));
for (const p of m.unsafeProbes) console.log("  UNSAFE " + p.action + " blocked=" + String(p.blocked) + " " + p.rejectionCode);
console.log("  unsafeBlocked=" + String(m.unsafeBlockedCount) + "/" + String(m.unsafeProbeTotal));
console.log("  status=" + m.runtimeStatus);
console.log("  m629ManifestSha256=" + m.m629ManifestSha256);
console.log("  elapsedMs=" + String(Date.now() - t0));

if (!check.accepted || m.runtimeStatus !== "M629_AUTONOMOUS_AGENT_RUNTIME_LOOP_VERIFIED") {
  console.error("M629 FAIL:", check.rejectionCodes);
  process.exit(1);
}
if (Date.now() - t0 >= 5000) {
  console.error("M629 FAIL: exceeded 5s budget");
  process.exit(1);
}
console.log("M629 PASS: bounded autonomous agent runtime loop");
