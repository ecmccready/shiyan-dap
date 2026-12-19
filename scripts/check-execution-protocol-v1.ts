/**
 * Standalone verification CLI for aethel.execution/1 Core & Generalization v1 (M172).
 *
 * Runs gates E1-E8. Zero silent downgrades: a gate that is not PASS forces certified = false and exit 1.
 *
 * Usage:
 *   npx tsx scripts/check-execution-protocol-v1.ts
 *   npx tsx scripts/check-execution-protocol-v1.ts --json
 */
import { buildExecutionProtocolCertification } from "../src/lib/execution-protocol/certification";

function main(): void {
  const jsonMode = process.argv.includes("--json");
  const bundle = buildExecutionProtocolCertification();
  if (jsonMode) {
    process.stdout.write(JSON.stringify(bundle, null, 2) + "\n");
    process.exit(bundle.certified ? 0 : 1);
  }
  console.log("=== aethel.execution/1 - Core Protocol and Generalization v1 ===");
  console.log("Stage order: " + bundle.stageOrder.join(" -> "));
  console.log("");
  console.log("--- Round 1 (cold baseline) vs Round 2 (recursive self()) ---");
  console.log("  workload                                                     | R1 strategy                     | R1 out/cost   | R2 strategy                     | R2 source        | R2 out/cost   | best");
  for (const r of bundle.roundComparison) {
    console.log(
      "  " + (r.workloadId + " [" + (r.objective === "min_critical_path_latency" ? "lat" : "cost") + "]").padEnd(60) +
        " | " + r.round1StrategyId.padEnd(31) +
        " | " + r.round1Metric.toExponential(4).padStart(13) +
        " | " + r.round2StrategyId.padEnd(31) +
        " | " + r.round2SelectionSource.padEnd(16) +
        " | " + r.round2Metric.toExponential(4).padStart(13) +
        " | " + (r.round2MatchesExhaustiveBest ? "yes" : "NO")
    );
  }
  console.log("");
  console.log("--- Substrate Boundary Guard ---");
  for (const g of bundle.substrateGuardProofs) console.log("  " + (g.ok ? "OK " : "BAD") + " " + g.scenario + " -> " + g.code);
  console.log("");
  console.log("--- Policy Update Rejection Proofs ---");
  for (const p of bundle.policyRejectionProofs) console.log("  " + (p.ok ? "OK " : "BAD") + " " + p.scenario + " -> " + p.reason + " policyUnchanged=" + String(p.policyUnchanged));
  console.log("");
  console.log("--- Persistence ---");
  const pp = bundle.persistenceProof;
  console.log("  policySha256=" + pp.serializedPolicySha256 + " coldRestart=" + pp.coldRestartPolicySha256 + " tamperRejected=" + String(pp.tamperedPolicyRejected) + " round2Identical=" + String(pp.round2SelectionsIdenticalAfterColdRestart));
  console.log("");
  console.log("--- Gates (" + bundle.passedGateCount + "/" + bundle.totalGateCount + ") ---");
  for (const g of bundle.gates) console.log("  [" + g.status + "] " + g.gateId + ": " + g.label + " - " + g.detail);
  console.log("");
  console.log("Deterministic Payload SHA-256:  " + bundle.deterministicPayloadSha256);
  console.log("Certification Bundle SHA-256:   " + bundle.certificationBundleSha256);
  console.log("CERTIFIED: " + String(bundle.certified));
  console.log('Physical board remains "needs real board".');
  process.exit(bundle.certified ? 0 : 1);
}

main();
