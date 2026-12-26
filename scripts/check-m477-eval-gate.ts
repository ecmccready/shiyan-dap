import assert from "node:assert/strict";
import {
  M477_CONTRACT,
  buildM477EvalGateManifest,
  buildM477EvalGateManifestUncached,
  verifyM477EvalGateManifest,
} from "../src/lib/aethel-asset/m477-eval-gate";

function main(): void {
  const g1 = buildM477EvalGateManifestUncached();
  const g2 = buildM477EvalGateManifest();

  assert.equal(g1.contract, M477_CONTRACT);
  assert.equal(g1.evalGateManifestSha256, g2.evalGateManifestSha256);
  assert.equal(g1.controlAccepted, true);
  assert.equal(g1.adversarialProbeCount, 14);
  assert.equal(g1.adversarialRejectedCount, 14);
  assert.equal(g1.allAdversarialProbesRejectedFailClosed, true);
  assert.equal(g1.allPass2ArtifactsValid, true);
  assert.equal(g1.gateVerdict, "PASS_2_EVAL_GATE_PASSED_FAIL_CLOSED");

  const ok = verifyM477EvalGateManifest(g1);
  assert.equal(ok.valid, true, "expected valid M477 gate: " + ok.reasons.join(","));

  const bad = verifyM477EvalGateManifest({ ...g1, evalGateManifestSha256: "0".repeat(64) });
  assert.equal(bad.valid, false);
  assert.ok(bad.reasons.includes("GATE_DIGEST_MISMATCH"));

  console.log(
    JSON.stringify(
      {
        milestone: g1.milestone,
        status: "PASS",
        gateVerdict: g1.gateVerdict,
        adversarialRejected: g1.adversarialRejectedCount + "/" + g1.adversarialProbeCount,
        controlAccepted: g1.controlAccepted,
        m475ReceiptSha256: g1.lineage.m475ReceiptSha256,
        m475MerkleRootSha256: g1.lineage.m475MerkleRootSha256,
        evalGateManifestSha256: g1.evalGateManifestSha256,
      },
      null,
      2,
    ),
  );
}

main();
