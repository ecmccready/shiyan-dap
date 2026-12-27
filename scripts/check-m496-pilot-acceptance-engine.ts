/**
 * M496 verification suite: Production Customer Pilot Onboarding & Acceptance Decision Engine.
 */
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import path from "node:path";
import {
  M496_ACCEPTANCE_CRITERION,
  PRODUCTION_LAUNCH_NEW_FILES_M496,
  buildM496PilotAcceptanceEngineManifest,
  buildM496PilotAcceptanceEngineManifestUncached,
  decidePilotAcceptance,
  verifyM496PilotAcceptanceEngineManifest,
} from "../src/lib/production-launch/m496-pilot-acceptance-engine";

const ROOT = process.cwd();

function run(): void {
  const m1 = buildM496PilotAcceptanceEngineManifest();
  const m2 = buildM496PilotAcceptanceEngineManifestUncached();

  assert.equal(m1.m496PilotAcceptanceEngineManifestSha256, m2.m496PilotAcceptanceEngineManifestSha256, "deterministic");
  assert.equal(m1.stageGateCount, 4);
  assert.deepEqual(
    m1.stageGates.map((s) => s.displayName),
    ["Assessment", "Proof Pilot", "Acceptance Gate", "Commercial License"],
  );
  assert.equal(m1.stageGates[2].status, "GATED_ON_VERIFIED_CUSTOMER_RUN");
  assert.equal(m1.stageGates[3].status, "GATED_ON_VERIFIED_CUSTOMER_RUN");
  assert.equal(m1.stageScope, "STAGE_1_COMPUTE_SILICON_ONLY");
  assert.equal(m1.allUpstreamEvidenceVerified, true, "upstream M471/M473-M476/M489/M490 evidence verified");
  assert.equal(m1.verifiableAcceptanceCriterion, M496_ACCEPTANCE_CRITERION);
  assert.equal(m1.customerSavingsStatus, "UNMEASURED_UNTIL_CUSTOMER_RUN");
  assert.equal(m1.claimedAchievedSavings, false);
  assert.equal(m1.acceptanceGranted, false);
  assert.equal(m1.acquisitionGateLocked, true);
  assert.equal(m1.acquisitionGateMetCount, 0);
  assert.equal(m1.acquisitionGateRequiredCount, 5);
  assert.equal(m1.governanceLocks.billingWritesEnabled, false);
  assert.equal(m1.honesty.physicalBoardStatus, "needs real board");
  assert.equal(verifyM496PilotAcceptanceEngineManifest(m1).accepted, true);

  const mutations: ReadonlyArray<readonly [string, Record<string, unknown>]> = [
    ["savings overclaim", { ...m1, claimedAchievedSavings: true }],
    ["acceptance granted", { ...m1, acceptanceGranted: true }],
    ["gate unlocked", { ...m1, acquisitionGateLocked: false, acquisitionGateMetCount: 5 }],
    ["billing", { ...m1, governanceLocks: { ...m1.governanceLocks, billingWritesEnabled: true } }],
    ["criterion", { ...m1, verifiableAcceptanceCriterion: "anything" }],
    [
      "stage opened",
      { ...m1, stageGates: m1.stageGates.map((s, i) => (i === 2 ? { ...s, status: "READY_FOR_STAGE_1_INTAKE" } : s)) },
    ],
    ["seal", { ...m1, m496PilotAcceptanceEngineManifestSha256: "0".repeat(64) }],
  ];
  for (const [label, mutated] of mutations) {
    assert.equal(verifyM496PilotAcceptanceEngineManifest(mutated).accepted, false, label + " must be rejected");
  }
  assert.equal(verifyM496PilotAcceptanceEngineManifest(null).accepted, false);

  assert.equal(decidePilotAcceptance(null).outcome, "HELD_PENDING_VERIFIED_CUSTOMER_RUN");
  assert.equal(decidePilotAcceptance("bad").outcome, "REJECTED_FAIL_CLOSED");
  const good = {
    customerRunId: "customer-run-probe",
    repeatCount: 5,
    independentlyVerified: true,
    netComputeImprovementVerified: true,
    receiptSha256: "a".repeat(64),
  };
  const eligible = decidePilotAcceptance(good);
  assert.equal(eligible.outcome, "ELIGIBLE_FOR_HUMAN_ACCEPTANCE_REVIEW");
  assert.equal(eligible.acceptanceGranted, false);
  assert.equal(decidePilotAcceptance({ ...good, repeatCount: 1 }).outcome, "HELD_PENDING_VERIFIED_CUSTOMER_RUN");
  assert.equal(decidePilotAcceptance({ ...good, claimedAchievedSavings: true }).outcome, "REJECTED_FAIL_CLOSED");
  assert.equal(decidePilotAcceptance({ ...good, billingWritesEnabled: true }).outcome, "REJECTED_FAIL_CLOSED");
  assert.equal(decidePilotAcceptance({ ...good, canOverrideCpuGate: true }).outcome, "REJECTED_FAIL_CLOSED");
  assert.equal(decidePilotAcceptance({ ...good, receiptSha256: "xyz" }).outcome, "REJECTED_FAIL_CLOSED");
  assert.equal(decidePilotAcceptance(good).decisionSha256, eligible.decisionSha256);

  const banned = [
    new RegExp("\\b" + "la" + "yer" + "\\b", "i"),
    new RegExp("diag" + "nos", "i"),
    new RegExp("\\b" + "pati" + "ents?" + "\\b", "i"),
    new RegExp(":\\s*" + "an" + "y" + "\\b"),
    new RegExp("\\bas\\s+" + "an" + "y" + "\\b"),
    new RegExp("<" + "an" + "y" + ">"),
  ];
  for (const rel of PRODUCTION_LAUNCH_NEW_FILES_M496) {
    const text = readFileSync(path.join(ROOT, rel), "utf8");
    for (const re of banned) assert.equal(re.test(text), false, "banned pattern " + re + " in " + rel);
  }

  console.log("M496 PASS: pilot acceptance engine");
  for (const s of m1.stageGates) console.log("  [" + s.stageOrder + "] " + s.displayName + " (" + s.status + ")");
  console.log("  m496PilotAcceptanceEngineManifestSha256=" + m1.m496PilotAcceptanceEngineManifestSha256);
  console.log("  m490StandalonePackageSha256=" + m1.evidenceAnchors.m490StandalonePackageSha256);
}

run();
