/**
 * Check script for M630 - Multiscale Virtual Silicon Blackwell Challenge Envelope (SIMULATION_ONLY).
 */
import { buildM630Manifest, verifyM630Manifest } from "../src/lib/enterprise-runtime/m630-blackwell-challenge-multiscale-envelope";

const t0 = Date.now();
const m = buildM630Manifest();
const check = verifyM630Manifest(m);

console.log("M630 Blackwell challenge multiscale envelope (" + m.mode + ")");
for (const p of m.projections) {
  const f = p.fiveTerm;
  console.log(
    "  " + p.envelopeId + " " + p.tier + " n=" + String(p.acceleratorCount) + " compute=" + String(f.compute) + " memory=" + String(f.memory) +
      " network=" + String(f.network) + " coordination=" + String(f.coordination) + " overhead=" + String(f.overhead) +
      " nonComputeShare=" + String(f.nonComputeShare) + " nonComputeDominates=" + String(f.nonComputeDominates),
  );
}
for (const d of m.dominanceFindings) {
  console.log("  DOMINANCE " + d.envelopeId + " cell=" + String(d.cellNonComputeShare) + " cluster=" + String(d.clusterNonComputeShare) + " global=" + String(d.globalNonComputeShare) + " monotone=" + String(d.monotoneNonComputeGrowth));
}
console.log("  conservationHeld=" + String(m.conservationHeld));
for (const p of m.overclaimProbes) console.log("  " + p.probeId + " rejected=" + String(p.rejected) + " " + p.rejectionCodes.join(","));
console.log("  overclaimsRejected=" + String(m.overclaimRejectedCount) + "/" + String(m.overclaimProbeTotal));
console.log("  status=" + m.envelopeStatus);
console.log("  m630ManifestSha256=" + m.m630ManifestSha256);
console.log("  elapsedMs=" + String(Date.now() - t0));

if (!check.accepted || m.envelopeStatus !== "M630_BLACKWELL_CHALLENGE_MULTISCALE_ENVELOPE_SIMULATION_ONLY_VERIFIED") {
  console.error("M630 FAIL:", check.rejectionCodes);
  process.exit(1);
}
if (Date.now() - t0 >= 5000) {
  console.error("M630 FAIL: exceeded 5s budget");
  process.exit(1);
}
console.log("M630 PASS: multiscale Blackwell challenge envelope (SIMULATION_ONLY)");
