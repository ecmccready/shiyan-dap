/**
 * M553 verification suite: independent replay verifier.
 */
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import path from "node:path";
import {
  buildM553IndependentReplayVerifierManifest,
  verifyM553IndependentReplayVerifierManifest,
  replaySealedSuccessorLedger,
} from "../src/lib/successor-machine-proof/m553-independent-replay-verifier";
import { buildM552SealedSuccessorLedgerManifest } from "../src/lib/successor-machine-proof/m552-sealed-successor-ledger";

const FILES = [
  "src/lib/successor-machine-proof/m553-independent-replay-verifier.ts",
  "scripts/check-m553-independent-replay-verifier.ts",
];

function main(): void {
  const started = Date.now();
  const m = buildM553IndependentReplayVerifierManifest();
  const v = verifyM553IndependentReplayVerifierManifest(m);
  assert.equal(v.accepted, true, "verification: " + v.rejectionCodes.join(","));
  assert.equal(m.verdict, "REPLAY_VERIFIED");
  assert.equal(m.replayVerified, true);
  assert.equal(m.passedCheckCount, m.checkCount);
  assert.ok(m.checkCount >= 10, "replay checks present");
  assert.equal(m.allTamperProbesRejected, true, "tamper probes");
  assert.equal(m.tamperRejectedCount, m.tamperProbeCount);
  assert.ok(m.tamperProbeCount >= 6);
  const source = buildM552SealedSuccessorLedgerManifest();
  assert.equal(replaySealedSuccessorLedger(source).accepted, true);
  assert.equal(m.sourceManifestSha256, source.m552SealedSuccessorLedgerManifestSha256);
  assert.equal(m.honesty.canOverrideCpuGate, false);
  assert.equal(m.honesty.liveExecutionSubstrate, "CPU_LIVE");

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
  assert.ok(elapsed < 10000, "check exceeded 10s: " + elapsed);
  console.log("M553 PASS: independent replay verifier");
  console.log("  verdict=" + m.verdict);
  console.log("  checks=" + m.passedCheckCount + "/" + m.checkCount);
  console.log("  tamperRejected=" + m.tamperRejectedCount + "/" + m.tamperProbeCount);
  console.log("  manifestSha256=" + m.m553IndependentReplayVerifierManifestSha256);
  for (const c of m.checks) console.log("  " + c.checkId + " passed=" + c.passed);
  for (const p of m.tamperProbes) console.log("  " + p.probeId + " rejected=" + p.rejected + " " + p.rejectionCodes.join(","));
  console.log("  elapsedMs=" + elapsed);
}

main();
