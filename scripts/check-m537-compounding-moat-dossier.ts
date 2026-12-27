/**
 * M537 verification suite: compounding moat dossier.
 */
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import path from "node:path";
import {
  buildM537MoatDossierManifest,
  verifyM537MoatDossierManifest,
} from "../src/lib/bootstrap-preseed/m537-compounding-moat-dossier";

const FILES = [
  "src/lib/bootstrap-preseed/m537-compounding-moat-dossier.ts",
  "scripts/check-m537-compounding-moat-dossier.ts",
];

const banned = [
  new RegExp("\\b" + "la" + "yer" + "\\b", "i"),
  new RegExp("diag" + "nos", "i"),
  new RegExp("\\b" + "pati" + "ents?" + "\\b", "i"),
  new RegExp(":\\s*" + "an" + "y\\b"),
  new RegExp("\\bas\\s+" + "an" + "y\\b"),
  new RegExp("<" + "an" + "y>"),
  new RegExp("/" + "roe|mis" + "diag" + "nos|global-" + "snapshot|" + "\\/" + "glob" + "al" + "\\/", "i"),
];
function scanBanned(files: readonly string[]): void {
  for (const rel of files) {
    const t = readFileSync(path.join(process.cwd(), rel), "utf8");
    for (const re of banned) assert.equal(re.test(t), false, "banned pattern " + re + " in " + rel);
  }
}

function main(): void {
  const m = buildM537MoatDossierManifest();
  const v = verifyM537MoatDossierManifest(m);
  assert.equal(v.accepted, true, "dossier verification: " + v.rejectionCodes.join(","));
  assert.equal(m.allItemsVerified, true);
  assert.equal(m.profileSeparationHeld, true);
  assert.deepEqual([...m.profileAItemIds], ["MOAT-M478", "MOAT-M488", "MOAT-M489", "MOAT-M490"]);
  assert.deepEqual([...m.profileBItemIds], ["MOAT-M519", "MOAT-M521"]);
  assert.equal(m.profileC.status, "NOT_ESTABLISHED");
  assert.equal(m.profileC.citedAsEvidence, false);
  const m519 = m.items.find((i) => i.milestone === "M519");
  assert.ok(m519);
  assert.equal(m519.evidenceMode, "SIMULATION_ONLY");
  const m2 = buildM537MoatDossierManifest();
  assert.equal(m2.m537MoatDossierManifestSha256, m.m537MoatDossierManifestSha256, "sealed digest stable");

  const relabeled = {
    ...m,
    items: m.items.map((i) => (i.milestone === "M519" ? { ...i, evidenceMode: "CPU_LIVE" } : i)),
  };
  assert.equal(verifyM537MoatDossierManifest(relabeled).accepted, false, "SIMULATION_ONLY relabel rejected");
  assert.equal(verifyM537MoatDossierManifest(null).accepted, false);

  scanBanned(FILES);
  console.log("M537 PASS: compounding moat dossier");
  for (const i of m.items) {
    console.log("  " + i.itemId + " verified=" + i.verified + " mode=" + i.evidenceMode + " digest=" + String(i.sealedDigestSha256) + " observed=" + JSON.stringify(i.observedThisRun));
  }
  console.log("  m490SourceTreeSha256=" + m.m490Package.sourceTreeSha256 + " files=" + m.m490Package.fileCount);
  console.log("  manifestSha256=" + m.m537MoatDossierManifestSha256);
}

try {
  main();
} catch (err) {
  console.error(err);
  process.exit(1);
}
