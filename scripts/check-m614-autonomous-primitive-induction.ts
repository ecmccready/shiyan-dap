/**
 * Check script for M614 - Autonomous Primitive Induction (CPU_LIVE).
 */
import { buildM614Manifest, verifyM614Manifest } from "../src/lib/material-z-frontiers/m614-autonomous-primitive-induction";

const t0 = Date.now();
const manifest = buildM614Manifest();
const check = verifyM614Manifest(manifest);

console.log("M614 induction report");
for (const row of manifest.inductions) {
  console.log(
    "  ",
    row.envId,
    "verdict=" + row.verdict,
    "promoted=" + String(row.promotedCount),
    "spuriousRejected=" + String(row.rejectedSpuriousCount),
    "oracleExact=" + String(row.oracleExact),
    "cInduction=" + String(row.cInduction),
    "baselineOps=" + String(row.baselineOps),
    "inducedOps=" + String(row.inducedOps),
  );
  for (const h of row.hypotheses) {
    console.log("      hyp", h.family, "support=" + String(h.support), "threshold=" + String(h.threshold), "clears=" + String(h.supportClearsThreshold));
  }
  for (const p of row.primitives) {
    console.log("      prim", p.family, p.status, p.signatureSha256.slice(0, 12));
  }
}
console.log("  sourcePromoted=" + manifest.sourcePromotedFamilies.join(","));
console.log("  oodVerdict=" + manifest.oodVerdict);
console.log("  m614ManifestSha256=" + manifest.m614ManifestSha256);
console.log("  status=" + manifest.inductionStatus);
console.log("  elapsedMs=" + String(Date.now() - t0));

if (!check.accepted || manifest.inductionStatus !== "M614_AUTONOMOUS_PRIMITIVE_INDUCTION_VERIFIED") {
  console.error("M614 FAIL:", check.rejectionCodes);
  process.exit(1);
}
console.log("M614 PASS: autonomous primitive induction (CPU_LIVE)");
