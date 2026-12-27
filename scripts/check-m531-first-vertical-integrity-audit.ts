/**
 * M531 verification suite: Compute/Silicon First-Vertical Integrity Audit.
 *
 * Reproduce:
 *   npx tsx scripts/check-m531-first-vertical-integrity-audit.ts
 */
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import path from "node:path";
import {
  buildM531IntegrityAuditManifest,
  flipRootHexDigit,
  M501_PUBLISHED_CONTINUITY_ROOT,
  M523_PUBLISHED_FOUNDRY_MERKLE_ROOT,
  M531_CHAIN_ORDER,
  M531_CONTRACT,
  M531_EXPECTED_CLASS_IDS,
  verifyM531IntegrityAuditManifest,
} from "../src/lib/bootstrap-preseed/m531-first-vertical-integrity-audit";
import { sha256Json } from "../src/lib/equivalent-linear-material/m433-cpu-live-equivalent-linear-calibrator";

const FILES = [
  "src/lib/bootstrap-preseed/m531-first-vertical-integrity-audit.ts",
  "scripts/check-m531-first-vertical-integrity-audit.ts",
];

function reseal<T extends { m531IntegrityAuditManifestSha256: string }>(m: T): T {
  const { m531IntegrityAuditManifestSha256: _old, ...rest } = m;
  return { ...rest, m531IntegrityAuditManifestSha256: sha256Json(rest) } as T;
}

function main(): void {
  const t0 = Date.now();
  const m = buildM531IntegrityAuditManifest();
  assert.equal(m.contract, M531_CONTRACT);
  assert.equal(m.chainLinkCount, 8);
  assert.equal(m.chain.map((l) => l.milestone).join(" -> "), M531_CHAIN_ORDER.join(" -> "));
  for (const link of m.chain) assert.equal(link.matched, true, "chain link " + link.milestone + " must match");
  assert.deepEqual(
    m.chain.map((l) => l.rootSha256.slice(0, 8)),
    ["ea7dab4b", "ea520c3f", "231a053e", "24a3535d", "499bae63", "1db78939", "fb33c665", "ddf4a79d"],
  );
  assert.equal(m.allChainLinksMatched, true);
  assert.equal(m.foundryLineage.recomputedMerkleRootSha256, M523_PUBLISHED_FOUNDRY_MERKLE_ROOT);
  assert.equal(m.foundryLineage.leafCount, 8);
  assert.equal(m.foundryLineage.verifiedInclusionProofCount, 8);
  assert.equal(m.continuity.recomputedContinuityRootSha256, M501_PUBLISHED_CONTINUITY_ROOT);
  assert.equal(m.continuity.m490PackageDigestMatched, true);
  assert.equal(m.classCount, 4);
  assert.deepEqual([...m.classIds], [...M531_EXPECTED_CLASS_IDS]);
  assert.equal(m.allFourClassIdsPresent, true);
  assert.equal(m.honestyFlagsZeroDrift, true);
  assert.equal(m.honesty.canOverrideCpuGate, false);
  assert.equal(m.honesty.evidenceOnly, true);
  assert.equal(m.verdict, "FIRST_VERTICAL_INTEGRITY_HELD");

  const m2 = buildM531IntegrityAuditManifest();
  assert.equal(m2.m531IntegrityAuditManifestSha256, m.m531IntegrityAuditManifestSha256, "deterministic");
  assert.equal(verifyM531IntegrityAuditManifest(m).accepted, true);

  let rejected = 0;
  for (let i = 0; i < m.chain.length; i += 1) {
    const tampered = {
      ...m,
      chain: m.chain.map((l, j) => (j === i ? { ...l, rootSha256: flipRootHexDigit(l.rootSha256) } : l)),
    };
    assert.equal(verifyM531IntegrityAuditManifest(tampered).accepted, false, "tampered " + m.chain[i].milestone);
    assert.equal(verifyM531IntegrityAuditManifest(reseal(tampered)).accepted, false, "resealed tamper " + m.chain[i].milestone);
    rejected += 1;
  }
  const reordered = { ...m, chain: [m.chain[1], m.chain[0], ...m.chain.slice(2)] };
  assert.equal(verifyM531IntegrityAuditManifest(reordered).accepted, false, "reordered chain rejected");
  rejected += 1;
  assert.equal(
    verifyM531IntegrityAuditManifest({ ...m, honesty: { ...m.honesty, liveHardwareMeasured: true } }).accepted,
    false,
  );
  rejected += 1;
  assert.equal(
    verifyM531IntegrityAuditManifest({ ...m, honesty: { ...m.honesty, canOverrideCpuGate: true } }).accepted,
    false,
  );
  rejected += 1;

  const banned = [
    new RegExp("\\b" + "la" + "yer" + "\\b", "i"),
    new RegExp("diag" + "nos", "i"),
    new RegExp("\\b" + "pati" + "ents?" + "\\b", "i"),
    new RegExp(":\\s*" + "an" + "y" + "\\b"),
    new RegExp("\\bas\\s+" + "an" + "y" + "\\b"),
    new RegExp("<" + "an" + "y" + ">"),
    new RegExp("/" + "roe|mis" + "dia" + "gnos|global" + "-snapshot|" + "/" + "global" + "/", "i"),
  ];
  for (const rel of FILES) {
    const text = readFileSync(path.join(process.cwd(), rel), "utf8");
    for (const re of banned) assert.equal(re.test(text), false, "banned pattern " + re + " in " + rel);
  }

  console.log("M531 PASS: first-vertical integrity audit");
  console.log("  chain=" + m.chain.map((l) => l.milestone + ":" + l.rootSha256.slice(0, 8) + ":" + l.source).join(" "));
  console.log(
    "  foundryRoot=" + m.foundryLineage.recomputedMerkleRootSha256 + " proofs=" + m.foundryLineage.verifiedInclusionProofCount + "/8",
  );
  console.log("  continuityRoot=" + m.continuity.recomputedContinuityRootSha256 + " m490=" + m.continuity.m490PackageDigestSha256);
  console.log("  classIds=" + m.classIds.join(","));
  console.log("  tamperProbesRejected=" + String(rejected) + "/11");
  console.log("  manifestSha256=" + m.m531IntegrityAuditManifestSha256);
  console.log("  elapsedMs=" + String(Date.now() - t0));
}

try {
  main();
} catch (err: unknown) {
  console.error(err);
  process.exit(1);
}
