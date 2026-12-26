import assert from "node:assert/strict";
import {
  M454_CONTRACT,
  buildM454HonestDisclosureLedgerManifest,
  buildM454HonestDisclosureLedgerManifestUncached,
  verifyM454HonestDisclosureLedgerManifest,
} from "../src/lib/commercial-launch/m454-honest-disclosure-ledger";

function main(): void {
  const m1 = buildM454HonestDisclosureLedgerManifestUncached();
  const m2 = buildM454HonestDisclosureLedgerManifest();

  assert.equal(m1.contract, M454_CONTRACT);
  assert.equal(
    m1.m454HonestDisclosureLedgerManifestSha256,
    m2.m454HonestDisclosureLedgerManifestSha256,
  );
  assert.equal(m1.entryCount, 6);
  assert.equal(m1.nonWinEntryCount, 3);
  assert.equal(m1.boundaryEntryCount, 3);
  assert.ok(m1.m431OvershootClassIds.includes("interconnect-network"));
  assert.ok(m1.m431OvershootClassIds.includes("llm-inference-runtime"));
  assert.equal(m1.m436RolledBackStepIds.length, 1);
  assert.equal(m1.m438RolledBackEpochCount, 3);

  const ok = verifyM454HonestDisclosureLedgerManifest(m1);
  assert.equal(ok.valid, true, `expected valid M454 manifest: ${ok.reasons.join(",")}`);

  // Tamper check: dropping M431 overshoot must fail closed
  const tampered = { ...m1, m431OvershootClassIds: [] };
  const bad = verifyM454HonestDisclosureLedgerManifest(tampered);
  assert.equal(bad.valid, false);
  assert.ok(bad.reasons.includes("M431_OVERSHOOT_MISSING"));

  console.log(
    JSON.stringify(
      {
        milestone: m1.milestone,
        status: "PASS",
        manifestSha256: m1.m454HonestDisclosureLedgerManifestSha256,
        entryCount: m1.entryCount,
        m431OvershootClassIds: m1.m431OvershootClassIds,
        m436RolledBackStepIds: m1.m436RolledBackStepIds,
        m438RolledBackEpochCount: m1.m438RolledBackEpochCount,
      },
      null,
      2,
    ),
  );
}

main();
