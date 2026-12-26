import assert from "node:assert/strict";
import {
  M475_CONTRACT,
  buildM475EvalProofReceipt,
  buildM475EvalProofReceiptUncached,
  recomputeAndVerifyReceipt,
  verifyM475EvalProofReceipt,
} from "../src/lib/aethel-asset/m475-eval-receipt";

function main(): void {
  const r1 = buildM475EvalProofReceiptUncached();
  const r2 = buildM475EvalProofReceipt();

  assert.equal(r1.contract, M475_CONTRACT);
  assert.equal(r1.receiptSha256, r2.receiptSha256);
  assert.equal(r1.merkleRootSha256, r2.merkleRootSha256);
  assert.equal(r1.merkleLeaves.length, 8);
  assert.equal(r1.inclusionProofs.length, 8);

  const ok = verifyM475EvalProofReceipt(r1);
  assert.equal(ok.valid, true, "expected valid M475 receipt: " + ok.reasons.join(","));

  const replay = recomputeAndVerifyReceipt(JSON.parse(JSON.stringify(r1)));
  assert.equal(replay.valid, true, "expected exact replay match: " + replay.reasons.join(","));
  assert.equal(replay.exactReplayMatch, true);

  const corruptedProof = {
    ...r1,
    inclusionProofs: r1.inclusionProofs.map((p, i) =>
      i === 0
        ? {
            ...p,
            steps: p.steps.map((s, j) => (j === 0 ? { ...s, siblingHash: "f".repeat(64) } : s)),
          }
        : p,
    ),
  };
  const bad = verifyM475EvalProofReceipt(corruptedProof);
  assert.equal(bad.valid, false);
  assert.ok(bad.reasons.some((r) => r.startsWith("MERKLE_INCLUSION_PROOF_FAILED")));

  console.log(
    JSON.stringify(
      {
        milestone: r1.milestone,
        status: "PASS",
        leafCount: r1.merkleLeaves.length,
        merkleRootSha256: r1.merkleRootSha256,
        receiptSha256: r1.receiptSha256,
        exactReplayMatch: replay.exactReplayMatch,
      },
      null,
      2,
    ),
  );
}

main();
