/**
 * M470 verification suite: Consolidated Verified Playbook & Regime Catalog.
 */
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import path from "node:path";
import {
  AETHEL_ASSET_NEW_FILES_M470,
  buildM470ConsolidatedPlaybookManifest,
  buildM470ConsolidatedPlaybookManifestUncached,
  verifyM470ConsolidatedPlaybookManifest,
} from "../src/lib/aethel-asset/m470-consolidated-playbook";

const ROOT = process.cwd();

async function run(): Promise<void> {
  const m1 = await buildM470ConsolidatedPlaybookManifest();
  const m2 = await buildM470ConsolidatedPlaybookManifestUncached();

  assert.equal(m1.regimeEntryCount, m1.deduplicatedUniqueKeyCount, "catalog keys must be unique");
  assert.ok(m1.regimeEntryCount >= m1.m419EntryCount + m1.m439EntryCount, "all M419 and M439 entries consolidated");
  assert.equal(m1.warmStartTotalCount, 16, "all 16 warm-start pairs (4 self + 12 cross-class) preserved");
  assert.equal(m1.crossClassTransferCount, 12, "all 12 cross-class warm-start transfers preserved");
  assert.equal(m1.warmStartPromotedCount + m1.warmStartNotPromotedCount, 12);
  assert.ok(m1.nonWinDisclosureCount >= 6, "all M454 non-win & rollback disclosures preserved");
  assert.equal(m1.consolidatedPlaybookRootSha256, m2.consolidatedPlaybookRootSha256, "root deterministic across runs");
  assert.equal(m1.m470ConsolidatedPlaybookManifestSha256, m2.m470ConsolidatedPlaybookManifestSha256);

  const ok = await verifyM470ConsolidatedPlaybookManifest(m1);
  assert.equal(ok.accepted, true, "valid manifest must be accepted");

  const droppedDisclosures = await verifyM470ConsolidatedPlaybookManifest({
    ...m1,
    nonWinDisclosures: [],
    nonWinDisclosureCount: 0,
  });
  assert.equal(droppedDisclosures.accepted, false, "dropping non-win disclosures must be rejected");

  const forgedRoot = await verifyM470ConsolidatedPlaybookManifest({
    ...m1,
    consolidatedPlaybookRootSha256: "f".repeat(64),
  });
  assert.equal(forgedRoot.accepted, false, "forged playbook root must be rejected");

  const banned = [
    new RegExp("\\b" + "la" + "yer" + "\\b", "i"),
    new RegExp("diag" + "nos", "i"),
    new RegExp("\\b" + "pati" + "ents?" + "\\b", "i"),
    new RegExp(":\\s*" + "an" + "y" + "\\b"),
    new RegExp("\\bas\\s+" + "an" + "y" + "\\b"),
    new RegExp("<" + "an" + "y" + ">"),
  ];
  for (const rel of AETHEL_ASSET_NEW_FILES_M470) {
    const text = readFileSync(path.join(ROOT, rel), "utf8");
    for (const re of banned) {
      assert.equal(re.test(text), false, "banned pattern " + re + " in " + rel);
    }
  }

  console.log("M470 PASS:");
  console.log("  Consolidated entries: " + m1.regimeEntryCount + " (M419=" + m1.m419EntryCount + ", M439=" + m1.m439EntryCount + ")");
  console.log("  Warm-start transfers: " + m1.warmStartPromotedCount + "/" + m1.crossClassTransferCount + " cross-class promoted (" + m1.warmStartNotPromotedCount + " not promoted, " + m1.warmStartTotalCount + " total pairs)");
  console.log("  Preserved non-win disclosures: " + m1.nonWinDisclosureCount);
  console.log("  Consolidated Playbook Root SHA-256: " + m1.consolidatedPlaybookRootSha256);
  console.log("  Manifest SHA-256: " + m1.m470ConsolidatedPlaybookManifestSha256);
}

run().catch((err) => {
  console.error(err);
  process.exit(1);
});
