/**
 * M569 verification suite: standalone deterministic replay verifier for the multi-generation ledger.
 */
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import path from "node:path";
import {
  buildM569MultigenReplayVerifierManifest,
  verifyM569MultigenReplayVerifierManifest,
  replaySealedMultigenLedger,
} from "../src/lib/multigen-successor/m569-multigen-replay-verifier";
import { buildM568MultigenSealedLedgerManifest } from "../src/lib/multigen-successor/m568-multigen-sealed-ledger";

const FILES = [
  "src/lib/multigen-successor/m569-multigen-replay-verifier.ts",
  "scripts/check-m569-multigen-replay-verifier.ts",
];

function main(): void {
  const started = Date.now();
  const m = buildM569MultigenReplayVerifierManifest();
  const v = verifyM569MultigenReplayVerifierManifest(m);
  assert.equal(v.accepted, true, "verification: " + v.rejectionCodes.join(","));
  assert.equal(m.verdict, "REPLAY_VERIFIED");
  assert.equal(m.passedCheckCount, m.checkCount);
  assert.ok(m.checkCount >= 14, "at least 14 replay checks");
  assert.equal(m.replayedArmCount, 8);
  assert.equal(m.tamperProbeCount, 6);
  assert.equal(m.tamperRejectedCount, 6);
  assert.equal(m.allTamperProbesRejected, true);
  for (const id of [
    "HASH_CHAIN_LINKS",
    "FIVE_TERM_COST_CONSERVATION",
    "INDEPENDENT_ORACLE_EXACTNESS",
    "CONSTRUCTION_AND_LOOKUP_COST_INCLUDED",
    "OOD_NON_WIN_PRESERVED",
    "MERKLE_INCLUSION_PROOFS",
    "CPU_LIVE_STRATEGY_REEXECUTION",
  ]) {
    const c = m.checks.find((x) => x.checkId === id);
    assert.ok(c !== undefined && c.passed, "check " + id);
  }
  const source = buildM568MultigenSealedLedgerManifest();
  assert.equal(m.sourceManifestSha256, source.m568MultigenSealedLedgerManifestSha256);
  assert.equal(replaySealedMultigenLedger(source).accepted, true);
  assert.equal(replaySealedMultigenLedger(null).accepted, false);
  assert.equal(replaySealedMultigenLedger({ ...source, honesty: { ...source.honesty, gpuTpuStatus: "AVAILABLE" } }).accepted, false);
  const again = buildM569MultigenReplayVerifierManifest();
  assert.equal(again.m569MultigenReplayVerifierManifestSha256, m.m569MultigenReplayVerifierManifestSha256);
  assert.equal(m.honesty.liveExecutionSubstrate, "CPU_LIVE");
  assert.equal(m.honesty.physicalBoardStatus, "needs real board");

  const banned = [
    new RegExp("\\b" + "la" + "yer" + "\\b", "i"),
    new RegExp("diag" + "nos", "i"),
    new RegExp("\\b" + "pati" + "ents?" + "\\b", "i"),
    new RegExp(":\\s*" + "an" + "y\\b"),
    new RegExp("\\bas\\s+" + "an" + "y\\b"),
    new RegExp("<" + "an" + "y>"),
    new RegExp("r" + "oe|misdiag" + "nos|global" + "-snapshot|/" + "global/", "i"),
  ];
  for (const rel of FILES) {
    const t = readFileSync(path.join(process.cwd(), rel), "utf8");
    for (const re of banned) assert.equal(re.test(t), false, "banned pattern " + re + " in " + rel);
    for (const other of ["m56" + "3", "m56" + "4", "m56" + "5", "m56" + "6", "m56" + "7"]) {
      assert.equal(new RegExp("from\\s+[\"'][^\"']*" + other).test(t), false, "parallel pass import " + other);
    }
  }

  const elapsed = Date.now() - started;
  assert.ok(elapsed < 10000, "check exceeded 10s: " + elapsed);
  console.log("M569 PASS: multi-generation replay verifier");
  console.log("  manifestSha256=" + m.m569MultigenReplayVerifierManifestSha256);
  console.log("  checks=" + m.passedCheckCount + "/" + m.checkCount + " tamperRejected=" + m.tamperRejectedCount + "/" + m.tamperProbeCount + " verdict=" + m.verdict);
  console.log("  replayedArms=" + m.replayedArmCount + " replayedExecutions=" + m.replayedComponentExecutionCount);
  for (const p of m.tamperProbes) console.log("  " + p.probeId + " rejected=" + p.rejected + " codes=" + p.rejectionCodes.join(","));
  console.log("  elapsedMs=" + elapsed);
}

main();
