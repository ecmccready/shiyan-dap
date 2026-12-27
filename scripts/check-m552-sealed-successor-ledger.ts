/**
 * M552 verification suite: hash-chained sealed successor ledger.
 */
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import path from "node:path";
import {
  buildM552SealedSuccessorLedgerManifest,
  verifyM552SealedSuccessorLedgerManifest,
  verifyHashChain,
  verifyInclusionProof,
  merkleLeafHash,
  SMP_CLASS_IDS,
} from "../src/lib/successor-machine-proof/m552-sealed-successor-ledger";

const FILES = [
  "src/lib/successor-machine-proof/m552-sealed-successor-ledger.ts",
  "scripts/check-m552-sealed-successor-ledger.ts",
];

function flip(hex: string): string {
  return (hex.startsWith("0") ? "1" : "0") + hex.slice(1);
}

function main(): void {
  const started = Date.now();
  const m = buildM552SealedSuccessorLedgerManifest();
  const v = verifyM552SealedSuccessorLedgerManifest(m);
  assert.equal(v.accepted, true, "verification: " + v.rejectionCodes.join(","));
  assert.deepEqual(m.classes.map((c) => c.classId), [...SMP_CLASS_IDS]);
  assert.equal(m.aggregate.allOutputsOracleExact, true, "oracle exact");
  assert.equal(verifyHashChain(m.ledger), true, "hash chain");
  assert.equal(m.ledger.entries.length, 8);
  assert.equal(m.lineage.allInclusionProofsVerified, true);
  assert.equal(m.lineage.allCanonicalPrefixesMatched, true);
  assert.equal(m.lineage.leafCount, 15);
  assert.equal(m.lineage.verifiedInclusionProofCount, 15);
  for (const p of m.lineage.inclusionProofs) {
    assert.equal(verifyInclusionProof(p, m.lineage.merkleRootSha256, m.lineage.leafCount), true, p.leafId);
  }
  for (const c of m.classes) {
    assert.equal(c.conservationHolds, true, "conservation " + c.classId);
    assert.equal(c.m0OracleExact, true);
    assert.equal(c.m1OracleExact, true);
    assert.ok(c.constructionCost.total > 0, "construction metered " + c.classId);
    const parts = c.constructionBreakdown;
    const sum = parts.synthesis.total + parts.exploration.total + parts.incumbentBaseline.total + parts.oracle.total;
    assert.equal(sum, c.constructionCost.total, "construction breakdown " + c.classId);
    const expected = Math.round(((c.valueNetM1SingleRun - c.valueM0) / c.valueM0) * 1e12) / 1e12;
    assert.equal(expected, c.successorAdvantageSingleRun, "advantage formula " + c.classId);
    const net = c.m1ExecutionCost.total + c.constructionCost.total;
    assert.ok(Math.abs(c.valueNetM1SingleRun - c.verifiedUsefulComputationM1 / net) < 1e-9, "net value " + c.classId);
    assert.equal(c.singleRunVerdict, c.m0OracleExact && c.m1OracleExact && c.successorAdvantageSingleRun > 0 ? "PROMOTED" : "NOT_PROMOTED");
  }
  const replay = buildM552SealedSuccessorLedgerManifest();
  assert.equal(replay.m552SealedSuccessorLedgerManifestSha256, m.m552SealedSuccessorLedgerManifestSha256);
  assert.equal(replay.lineage.merkleRootSha256, m.lineage.merkleRootSha256);

  const tamperedEntry = {
    ...m,
    ledger: {
      ...m.ledger,
      entries: m.ledger.entries.map((e, i) => (i === 2 ? { ...e, entrySha256: flip(e.entrySha256) } : e)),
    },
  };
  assert.equal(verifyM552SealedSuccessorLedgerManifest(tamperedEntry).accepted, false, "tampered ledger entry rejected");

  const leaf0 = m.lineage.leaves[0];
  const tamperedLeaf = {
    ...m,
    lineage: {
      ...m.lineage,
      leaves: m.lineage.leaves.map((l, i) => (i === 0 ? { ...l, anchorSha256: flip(l.anchorSha256) } : l)),
    },
  };
  assert.equal(verifyM552SealedSuccessorLedgerManifest(tamperedLeaf).accepted, false, "tampered merkle leaf rejected");
  assert.equal(leaf0.leafHashSha256, merkleLeafHash(leaf0.leafId, leaf0.anchorSha256));

  assert.equal(
    verifyM552SealedSuccessorLedgerManifest({ ...m, honesty: { ...m.honesty, canOverrideCpuGate: true } }).accepted,
    false,
  );
  assert.equal(m.honesty.liveExecutionSubstrate, "CPU_LIVE");
  assert.equal(m.honesty.physicalBoardStatus, "needs real board");
  assert.equal(m.honesty.customerSavingsStatus, "UNMEASURED_UNTIL_CUSTOMER_RUN");

  const banned = [
    new RegExp("\\b" + "la" + "yer" + "\\b", "i"),
    new RegExp("diag" + "nos", "i"),
    new RegExp("\\b" + "pati" + "ents?" + "\\b", "i"),
    new RegExp(":\\s*" + "an" + "y\\b"),
    new RegExp("\\bas\\s+" + "an" + "y\\b"),
    new RegExp("<" + "an" + "y>"),
    new RegExp("misdiag" + "nos", "i"),
    new RegExp("global" + "-snapshot", "i"),
  ];
  for (const rel of FILES) {
    const t = readFileSync(path.join(process.cwd(), rel), "utf8");
    for (const re of banned) assert.equal(re.test(t), false, "banned pattern " + re + " in " + rel);
  }

  const elapsed = Date.now() - started;
  assert.ok(elapsed < 10000, "check exceeded 10s: " + elapsed);
  console.log("M552 PASS: sealed successor ledger");
  console.log("  merkleRootSha256=" + m.lineage.merkleRootSha256);
  console.log("  manifestSha256=" + m.m552SealedSuccessorLedgerManifestSha256);
  console.log("  ledgerHeadSha256=" + m.ledger.headSha256);
  console.log("  aggregate singleRunAdvantage=" + m.aggregate.successorAdvantageSingleRun + " verdict=" + m.aggregate.singleRunVerdict);
  console.log("  executionOnlyAdvantage=" + m.aggregate.successorAdvantageExecutionOnly);
  for (const c of m.classes) {
    console.log(
      "  " + c.classId + " M0=" + c.m0Strategy + " M1=" + c.m1Strategy +
      " exec0=" + c.m0ExecutionCost.total + " exec1=" + c.m1ExecutionCost.total +
      " construct=" + c.constructionCost.total +
      " advNet=" + c.successorAdvantageSingleRun + " advExec=" + c.successorAdvantageExecutionOnly +
      " verdict=" + c.singleRunVerdict,
    );
    for (const d of c.candidates) console.log("    " + d.strategyId + " " + d.status + " cost=" + d.executionCost.total + " exact=" + d.oracleExact);
  }
  console.log("  elapsedMs=" + elapsed);
}

main();
