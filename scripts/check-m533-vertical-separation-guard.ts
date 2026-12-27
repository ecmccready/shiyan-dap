/**
 * M533 verification suite: Compute/Silicon first-vertical separation guard.
 *
 * Reproduce:
 *   npx tsx scripts/check-m533-vertical-separation-guard.ts
 */
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import path from "node:path";
import {
  buildM533VerticalSeparationManifest,
  M533_CONTRACT,
  verifyM533VerticalSeparationManifest,
} from "../src/lib/bootstrap-preseed/m533-vertical-separation-guard";
import { sha256Json } from "../src/lib/equivalent-linear-material/m433-cpu-live-equivalent-linear-calibrator";

const FILES = [
  "src/lib/bootstrap-preseed/m533-vertical-separation-guard.ts",
  "scripts/check-m533-vertical-separation-guard.ts",
];

function reseal<T extends { m533VerticalSeparationManifestSha256: string }>(m: T): T {
  const { m533VerticalSeparationManifestSha256: _old, ...rest } = m;
  return { ...rest, m533VerticalSeparationManifestSha256: sha256Json(rest) } as T;
}

function main(): void {
  const t0 = Date.now();
  const m = buildM533VerticalSeparationManifest();
  assert.equal(m.contract, M533_CONTRACT);
  assert.equal(m.firstVertical.ownsFrontPage, true);
  assert.equal(m.virtualSilicon.evidenceOnly, true);
  assert.equal(m.virtualSilicon.canOverrideCpuGate, false);
  assert.equal(m.virtualSilicon.boundaryHeld, true);
  assert.equal(m.preservedVerticals.length, 3);
  assert.equal(m.preservedVerticalCount, 3);
  assert.equal(m.allOtherVerticalsPreserved, true);
  assert.equal(m.deletedVerticalCount, 0);
  assert.equal(m.verdict, "VERTICAL_SEPARATION_HELD");
  assert.equal(verifyM533VerticalSeparationManifest(m).accepted, true);
  assert.equal(
    buildM533VerticalSeparationManifest().m533VerticalSeparationManifestSha256,
    m.m533VerticalSeparationManifestSha256,
  );

  let rejected = 0;
  const bleed = reseal({
    ...m,
    preservedVerticals: m.preservedVerticals.map((r, i) => (i === 0 ? { ...r, preserved: false } : r)),
  });
  assert.equal(verifyM533VerticalSeparationManifest(bleed).accepted, false);
  rejected += 1;
  const deleted = reseal({
    ...m,
    deletedVerticalCount: 1,
    preservedVerticals: m.preservedVerticals.map((r, i) => (i === 2 ? { ...r, deleted: true, preserved: false, routePresent: false } : r)),
  });
  assert.equal(verifyM533VerticalSeparationManifest(deleted).accepted, false);
  rejected += 1;
  assert.equal(
    verifyM533VerticalSeparationManifest(reseal({ ...m, virtualSilicon: { ...m.virtualSilicon, canOverrideCpuGate: true } })).accepted,
    false,
  );
  rejected += 1;
  assert.equal(
    verifyM533VerticalSeparationManifest(reseal({ ...m, virtualSilicon: { ...m.virtualSilicon, evidenceOnly: false } })).accepted,
    false,
  );
  rejected += 1;
  assert.equal(
    verifyM533VerticalSeparationManifest(reseal({ ...m, firstVertical: { ...m.firstVertical, ownsFrontPage: false } })).accepted,
    false,
  );
  rejected += 1;
  assert.equal(verifyM533VerticalSeparationManifest({ ...m, verdict: "VERTICAL_SEPARATION_BROKEN_FAIL_CLOSED" }).accepted, false);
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

  console.log("M533 PASS: vertical separation guard");
  console.log("  frontPage owner=" + m.firstVertical.owner + " owns=" + String(m.firstVertical.ownsFrontPage));
  console.log("  virtualSilicon evidenceOnly=" + String(m.virtualSilicon.evidenceOnly) + " canOverrideCpuGate=" + String(m.virtualSilicon.canOverrideCpuGate));
  console.log("  preserved=" + m.preservedVerticals.map((r) => r.vertical + ":" + r.route + ":" + String(r.preserved)).join(" "));
  console.log("  probesRejected=" + String(rejected) + "/6");
  console.log("  manifestSha256=" + m.m533VerticalSeparationManifestSha256);
  console.log("  elapsedMs=" + String(Date.now() - t0));
}

try {
  main();
} catch (err: unknown) {
  console.error(err);
  process.exit(1);
}
