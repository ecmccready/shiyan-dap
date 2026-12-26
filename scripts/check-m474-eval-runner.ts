import assert from "node:assert/strict";
import {
  M474_CONTRACT,
  runM474SelfContainedEval,
  runM474SelfContainedEvalUncached,
  verifyM474EvalRun,
} from "../src/lib/aethel-asset/m474-eval-runner";

function main(): void {
  const r1 = runM474SelfContainedEvalUncached();
  const r2 = runM474SelfContainedEval();

  assert.equal(r1.contract, M474_CONTRACT);
  assert.equal(r1.evalOutputSha256, r2.evalOutputSha256);
  assert.equal(r1.specInputSha256, r2.specInputSha256);
  assert.equal(r1.classResults.length, 4);
  assert.equal(r1.allExactnessVerified, true);
  assert.equal(r1.allThresholdsMet, true);
  assert.equal(r1.overallPromotion, "PROMOTED");
  assert.equal(r1.rankSummary.promotion, "PROMOTED");
  assert.equal(r1.rankSummary.secantHeldOutKendallTau, 1);
  assert.equal(r1.rankSummary.heldOutInversionCount, 0);
  assert.ok(r1.aggregateFiveTermValueScore > 0);
  assert.equal(r1.honesty.canOverrideCpuGate, false);

  const ok = verifyM474EvalRun(r1);
  assert.equal(ok.valid, true, "expected valid M474 run: " + ok.reasons.join(","));

  const tampered = verifyM474EvalRun({ ...r1, overallEquivalentLinearRmse: 0.0001 });
  assert.equal(tampered.valid, false);
  assert.ok(tampered.reasons.includes("OUTPUT_DIGEST_MISMATCH"));

  console.log(
    JSON.stringify(
      {
        milestone: r1.milestone,
        status: "PASS",
        overallEquivalentLinearRmse: r1.overallEquivalentLinearRmse,
        secantHeldOutKendallTau: r1.rankSummary.secantHeldOutKendallTau,
        secantFullCatalogKendallTau: r1.rankSummary.secantFullCatalogKendallTau,
        aggregateFiveTermValueScore: r1.aggregateFiveTermValueScore,
        specInputSha256: r1.specInputSha256,
        evalOutputSha256: r1.evalOutputSha256,
      },
      null,
      2,
    ),
  );
}

main();
