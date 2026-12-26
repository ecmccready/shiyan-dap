/**
 * M448 verification suite: Canonical Merkle Root Parity & Cross-Plane Lineage.
 */
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import path from "node:path";
import {
  buildM448CrossPlaneLineageManifest,
  buildM448CrossPlaneLineageManifestUncached,
  verifyM448CrossPlaneLineageManifest,
} from "../src/lib/commercial-launch/m448-cross-plane-lineage";

const ROOT = process.cwd();
const TOUCHED = [
  "src/app/api/v1/orchestrator/equivalent-linear-material/route.ts",
  "src/lib/commercial-launch/m448-cross-plane-lineage.ts",
  "scripts/check-m448-cross-plane-lineage.ts",
];

async function run(): Promise<void> {
  const m1 = await buildM448CrossPlaneLineageManifest();
  const m2 = await buildM448CrossPlaneLineageManifestUncached();

  assert.equal(m1.allChecksPassed, true, "all M448 checks must pass");
  assert.equal(m1.allCrossPlaneLinksMatched, true, "all cross-plane links must match");
  assert.equal(m1.routeParity.httpStatus, 200);
  assert.equal(m1.routeParity.routeRootMatchesM440, true, "route root must match canonical M440 root");
  assert.equal(m1.routeParity.routePayloadSha256Valid, true, "route payload SHA-256 must be valid");
  assert.ok(m1.routeParity.canonicalM440RootSha256.startsWith("24a3535d"), "canonical M440 root must start with 24a3535d");
  assert.equal(m1.routeParity.routeReportedRootSha256, m1.routeParity.canonicalM440RootSha256);
  assert.equal(m1.m448CrossPlaneLineageManifestSha256, m2.m448CrossPlaneLineageManifestSha256, "deterministic across runs");

  const ok = await verifyM448CrossPlaneLineageManifest(m1);
  assert.equal(ok.accepted, true);

  const forged = await verifyM448CrossPlaneLineageManifest({ ...m1, allChecksPassed: false });
  assert.equal(forged.accepted, false);

  const banned = [
    new RegExp("\\b" + "la" + "yer" + "\\b", "i"),
    new RegExp("diag" + "nos", "i"),
    new RegExp("\\b" + "pati" + "ents?" + "\\b", "i"),
    new RegExp(":\\s*" + "an" + "y" + "\\b"),
    new RegExp("\\bas\\s+" + "an" + "y" + "\\b"),
    new RegExp("<" + "an" + "y" + ">"),
  ];
  for (const rel of TOUCHED) {
    const text = readFileSync(path.join(ROOT, rel), "utf8");
    for (const re of banned) assert.equal(re.test(text), false, "banned pattern " + re + " in " + rel);
  }

  console.log("M448 PASS:");
  for (const p of m1.planes) {
    console.log("  " + p.milestone + " (" + p.planeName + "): " + p.merkleRootSha256);
  }
  console.log("  Route parity: " + m1.routeParity.routeReportedRootSha256 + " === M440 canonical (" + m1.routeParity.canonicalM440RootSha256.slice(0, 8) + "...)");
  console.log("  Cross-plane links: " + m1.crossPlaneLinks.filter((l) => l.matched).length + "/" + m1.crossPlaneLinks.length + " matched");
  console.log("  Manifest SHA-256: " + m1.m448CrossPlaneLineageManifestSha256);
}

run().catch((err) => {
  console.error(err);
  process.exit(1);
});
