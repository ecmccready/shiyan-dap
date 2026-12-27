/**
 * M555 verification suite: successor anti-overclaim gate.
 */
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import path from "node:path";
import {
  buildM555SuccessorAntiOverclaimGateManifest,
  verifyM555SuccessorAntiOverclaimGateManifest,
} from "../src/lib/successor-machine-proof/m555-successor-anti-overclaim-gate";

const FILES = [
  "src/lib/successor-machine-proof/m555-successor-anti-overclaim-gate.ts",
  "scripts/check-m555-successor-anti-overclaim-gate.ts",
];

function main(): void {
  const started = Date.now();
  const m = buildM555SuccessorAntiOverclaimGateManifest();
  const v = verifyM555SuccessorAntiOverclaimGateManifest(m);
  assert.equal(v.accepted, true, v.rejectionCodes.join(","));
  assert.equal(m.totalProbeCount, 18);
  assert.equal(m.rejectedProbeCount, 18);
  assert.equal(m.allProbesRejected, true);
  assert.equal(m.honestClaimAccepted, true);
  assert.equal(m.gateVerdict, "PASS_FAIL_CLOSED");
  for (const p of m.probes) assert.equal(p.rejected, true, p.probeId);
  assert.equal(m.honesty.physicalBoardStatus, "needs real board");
  assert.equal(m.honesty.canOverrideCpuGate, false);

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
  const elapsed = Date.now() - started;
  assert.ok(elapsed < 10000, "slow " + elapsed);
  console.log("M555 PASS: successor anti-overclaim gate");
  console.log("  gateVerdict=" + m.gateVerdict);
  console.log("  rejected=" + m.rejectedProbeCount + "/" + m.totalProbeCount);
  console.log("  honestClaimAccepted=" + m.honestClaimAccepted);
  console.log("  manifestSha256=" + m.m555SuccessorAntiOverclaimGateManifestSha256);
  for (const p of m.probes) console.log("  " + p.probeId + " rejected=" + p.rejected + " " + p.rejectionCodes.join(","));
  console.log("  elapsedMs=" + elapsed);
}
main();
