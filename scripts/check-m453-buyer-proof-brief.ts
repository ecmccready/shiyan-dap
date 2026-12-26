import assert from "node:assert/strict";
import {
  M453_CONTRACT,
  buildM453BuyerProofBriefManifest,
  buildM453BuyerProofBriefManifestUncached,
  verifyM453BuyerProofBriefManifest,
} from "../src/lib/commercial-launch/m453-buyer-proof-brief";

function main(): void {
  const m1 = buildM453BuyerProofBriefManifestUncached();
  const m2 = buildM453BuyerProofBriefManifest();

  assert.equal(m1.contract, M453_CONTRACT);
  assert.equal(m1.m453BuyerProofBriefManifestSha256, m2.m453BuyerProofBriefManifestSha256);
  assert.equal(m1.brief.vertical, "COMPUTE_SILICON_FIRST_VERTICAL");
  assert.deepEqual(m1.brief.commercialPathStages, [
    "Assessment",
    "Proof",
    "Acceptance",
    "Pilot/License",
  ]);
  assert.equal(m1.brief.verifiedHighlights.length, 5);
  assert.equal(m1.brief.positioningMatrix.length, 5);

  assert.equal(m1.honesty.liveExecutionSubstrate, "CPU_LIVE");
  assert.equal(m1.honesty.canOverrideCpuGate, false);
  assert.equal(m1.honesty.hardwarePerformanceClaimed, false);
  assert.equal(m1.honesty.customerSavingsStatus, "UNMEASURED_UNTIL_CUSTOMER_RUN");
  assert.equal(m1.honesty.acquisitionGateMetCount, 0);
  assert.equal(m1.honesty.acquisitionGateTotalCount, 5);

  const ok = verifyM453BuyerProofBriefManifest(m1);
  assert.equal(ok.valid, true, `expected valid M453 manifest: ${ok.reasons.join(",")}`);

  // Fail-closed tamper check
  const tampered = {
    ...m1,
    honesty: { ...m1.honesty, hardwarePerformanceClaimed: true },
  };
  const bad = verifyM453BuyerProofBriefManifest(tampered);
  assert.equal(bad.valid, false);
  assert.ok(bad.reasons.includes("HARDWARE_PERFORMANCE_CLAIM_FORBIDDEN"));

  console.log(
    JSON.stringify(
      {
        milestone: m1.milestone,
        status: "PASS",
        manifestSha256: m1.m453BuyerProofBriefManifestSha256,
        highlights: m1.brief.verifiedHighlights.length,
        matrixRows: m1.brief.positioningMatrix.length,
      },
      null,
      2,
    ),
  );
}

main();
