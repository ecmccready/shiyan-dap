/**
 * M524 verification suite: anti-overclaim and hardware-honesty falsification gate.
 */
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import path from "node:path";
import {
  buildM524AntiOverclaimGateManifest,
  verifyM524AntiOverclaimGateManifest,
} from "../src/lib/virtual-silicon-foundry/m524-anti-overclaim-gate";

const FILES = [
  "src/lib/virtual-silicon-foundry/m524-anti-overclaim-gate.ts",
  "scripts/check-m524-anti-overclaim-gate.ts",
];

async function main(): Promise<void> {
  const m = await buildM524AntiOverclaimGateManifest();
  const v = await verifyM524AntiOverclaimGateManifest(m);
  assert.equal(v.accepted, true, "verification: " + v.rejectionCodes.join(","));
  assert.equal(m.honestClaimAccepted, true, "honest claim accepted");
  assert.ok(m.totalProbeCount >= 16, "at least 16 probes");
  assert.equal(m.rejectedProbeCount, m.totalProbeCount, "100% rejection");
  assert.equal(m.allProbesRejected, true);
  assert.equal(m.gateVerdict, "PASS_FAIL_CLOSED");
  for (const p of m.probes) {
    assert.equal(p.rejected, true, p.probeId + " must be rejected");
    assert.ok(p.rejectionCodes.length > 0, p.probeId + " must carry a rejection code");
  }
  const m2 = await buildM524AntiOverclaimGateManifest();
  assert.equal(m.m524AntiOverclaimGateManifestSha256, m2.m524AntiOverclaimGateManifestSha256, "deterministic");
  assert.equal((await verifyM524AntiOverclaimGateManifest({ ...m, rejectedProbeCount: 0 })).accepted, false);

  const banned = [
    new RegExp("\\b" + "la" + "yer" + "\\b", "i"),
    new RegExp("diag" + "nos", "i"),
    new RegExp("\\b" + "pati" + "ents?" + "\\b", "i"),
    new RegExp(":\\s*" + "an" + "y\\b"),
    new RegExp("\\bas\\s+" + "an" + "y\\b"),
    new RegExp("<" + "an" + "y>"),
  ];
  for (const rel of FILES) {
    const t = readFileSync(path.join(process.cwd(), rel), "utf8");
    for (const re of banned) assert.equal(re.test(t), false, "banned pattern " + re + " in " + rel);
  }

  console.log("M524 PASS: anti-overclaim gate");
  console.log("  rejected=" + m.rejectedProbeCount + "/" + m.totalProbeCount + " verdict=" + m.gateVerdict);
  console.log("  foundryMerkleRootSha256=" + m.foundryMerkleRootSha256);
  console.log("  manifestSha256=" + m.m524AntiOverclaimGateManifestSha256);
  for (const p of m.probes) console.log("  " + p.probeId + " rejected=" + p.rejected + " " + p.rejectionCodes.join(","));
}

main().catch((err: unknown) => {
  console.error(err);
  process.exit(1);
});
