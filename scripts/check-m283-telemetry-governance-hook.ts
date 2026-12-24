/**
 * M283 verification suite (TG1-TG10): Telemetry & Governance Horizontal Evidence Hook.
 */
import assert from "node:assert/strict";
import { execSync } from "node:child_process";
import { readFileSync } from "node:fs";
import {
  ADJACENT_VERTICALS,
  GOVERNANCE_POLICY_RULES,
  HORIZONTAL_SEPARATION,
  M283_HONESTY_FOOTER,
  buildTelemetryGovernanceSnapshot,
  evaluateGovernanceEvent,
  loadTelemetryGovernanceUpstreamContext,
  verifyGovernanceEventSeal,
  verifyTelemetryGovernanceSnapshotSeal,
  type GovernanceFaultProbeRecord,
} from "../src/lib/compute-loop/telemetry-governance-hook";
import { runProductionExecutionHarness } from "../src/lib/production-execution/recursive-cost-harness";
import { buildVerifiedCostLedger, verifyCostLedgerChain } from "../src/lib/production-execution/verified-cost-ledger";
import {
  buildProductionObservabilitySnapshot,
  verifyObservabilitySnapshot,
} from "../src/lib/production-execution/observability-telemetry";
import {
  runRecursiveSelfAdvancementEvaluation,
  verifySelfAdvancementManifestSeal,
} from "../src/lib/self-advancement/recursive-self-advancement";
import {
  runAdversarialDriftTamperHarness,
  verifyAdversarialHarnessManifestSeal,
} from "../src/lib/self-advancement/adversarial-drift-tamper-harness";

const ROOT = process.cwd();

const EXPECTED_HONESTY_FOOTER =
  'CPU is the sole live customer execution substrate · GPU/TPU NOT_AVAILABLE · Virtual Silicon SIMULATION_ONLY · 4D-SCP STUB_ONLY · Physical chip NOT_ESTABLISHED · Acquisition gate LOCKED (0 of 5) · Physical board remains "needs real board".';

const FROZEN_PREFIXES = [
  "src/lib/level4/",
  "hw/scp4d/",
  "src/scp/",
  "src/app/api/v1/runs",
  "src/app/api/v1/exec/",
  "src/lib/aethel-v1/",
  "src/lib/aethel-exec/",
  "src/core/",
  "reports/",
  "src/acv/",
  "fixtures/",
  "README.md",
  "package.json",
  "package-lock.json",
  "db/migrations",
  "next.config.ts",
  "src/lib/customer-execution/",
  "src/lib/unified-proof-evidence/",
  "src/components/UnifiedProofEvidenceCard.tsx",
];

const NEW_FILES = [
  "src/lib/compute-loop/telemetry-governance-hook.ts",
  "scripts/check-m283-telemetry-governance-hook.ts",
];

const HEX64 = /^[0-9a-f]{64}$/;

function probesOf(list: readonly GovernanceFaultProbeRecord[], n: number): readonly GovernanceFaultProbeRecord[] {
  const p = list.filter((x) => x.probeNumber === n);
  assert.ok(p.length > 0, "missing probes for number " + n);
  return p;
}

function assertRejected(list: readonly GovernanceFaultProbeRecord[], label: string): void {
  for (const p of list) {
    assert.equal(p.rejected, true, label + ": " + p.probeId + " rejected");
    assert.equal(p.observedDecision, p.expectedDecision, label + ": " + p.probeId + " decision");
    assert.equal(p.statePreservedOnRejection, true, label + ": " + p.probeId + " state preserved");
    assert.equal(p.behavedAsExpected, true, label + ": " + p.probeId + " behaved");
    assert.ok(HEX64.test(p.probeSha256), label + ": " + p.probeId + " probe seal");
  }
}

function run(): void {
  const ctx = loadTelemetryGovernanceUpstreamContext();
  const m1 = buildTelemetryGovernanceSnapshot(ctx);
  const m2 = buildTelemetryGovernanceSnapshot();

  // TG1: upstream origin/main manifest anchoring & seal integrity
  const harness = runProductionExecutionHarness();
  const ledger = buildVerifiedCostLedger();
  const observability = buildProductionObservabilitySnapshot();
  const advancement = runRecursiveSelfAdvancementEvaluation();
  const adversarial = runAdversarialDriftTamperHarness().manifest;
  const a = m1.upstreamAnchors;
  assert.equal(a.m253HarnessManifestSha256, harness.harnessManifestSha256, "TG1: m253 anchor");
  assert.equal(a.m253HarnessSealRecomputed, true, "TG1: m253 seal recomputed");
  assert.equal(a.m256LedgerManifestSha256, ledger.ledgerManifestSha256, "TG1: m256 anchor");
  assert.equal(a.m256LedgerChainValid, true, "TG1: m256 chain flag");
  assert.equal(verifyCostLedgerChain(ledger).valid, true, "TG1: m256 chain verify");
  assert.equal(a.m261ObservabilityManifestSha256, observability.observabilityManifestSha256, "TG1: m261 anchor");
  assert.equal(a.m261SnapshotSealVerified, true, "TG1: m261 seal flag");
  assert.equal(verifyObservabilitySnapshot(observability), true, "TG1: m261 seal");
  assert.equal(a.m268AdvancementManifestSha256, advancement.advancementManifestSha256, "TG1: m268 anchor");
  assert.equal(a.m268ManifestSealVerified, true, "TG1: m268 seal flag");
  assert.equal(verifySelfAdvancementManifestSeal(advancement), true, "TG1: m268 seal");
  assert.equal(a.m275AdversarialHarnessManifestSha256, adversarial.adversarialHarnessManifestSha256, "TG1: m275 anchor");
  assert.equal(a.m275ManifestSealVerified, true, "TG1: m275 seal flag");
  assert.equal(verifyAdversarialHarnessManifestSeal(adversarial), true, "TG1: m275 seal");
  assert.equal(a.upstreamAnchorsConsistent, true, "TG1: upstream consistency");
  for (const h of [
    a.m253HarnessManifestSha256,
    a.m256LedgerManifestSha256,
    a.m261ObservabilityManifestSha256,
    a.m268AdvancementManifestSha256,
    a.m275AdversarialHarnessManifestSha256,
  ]) {
    assert.ok(HEX64.test(h), "TG1: hex anchor");
  }
  console.log(
    "TG1 PASS: upstream origin/main anchors verified M253 (" + a.m253HarnessManifestSha256.slice(0, 8) + "), M256 (" +
      a.m256LedgerManifestSha256.slice(0, 8) + "), M261 (" + a.m261ObservabilityManifestSha256.slice(0, 8) + "), M268 (" +
      a.m268AdvancementManifestSha256.slice(0, 8) + "), M275 (" + a.m275AdversarialHarnessManifestSha256.slice(0, 8) + ")",
  );

  // TG2: all 8 horizontal governance policies evaluate PASS
  assert.equal(GOVERNANCE_POLICY_RULES.length, 8, "TG2: 8 rules");
  assert.deepEqual(
    m1.policyRegistry.map((r) => r.policyId),
    [
      "GOV_CPU_LIVE_EXACTNESS_REQUIRED",
      "GOV_LEDGER_CHAIN_CONTINUITY",
      "GOV_OBSERVABILITY_SLO_AND_DRIFT_BOUND",
      "GOV_EXTERNAL_CONSTRAINT_NON_BLOCKING",
      "GOV_ADVERSARIAL_RESILIENCE_100_PCT",
      "GOV_VIRTUAL_SILICON_EVIDENCE_ONLY",
      "GOV_VERTICAL_SEPARATION_ENFORCED",
      "GOV_HONEST_COMMERCIAL_CLAIMS",
    ],
    "TG2: registry order",
  );
  assert.equal(m1.policyEvaluations.length, 8, "TG2: 8 evaluations");
  for (const p of m1.policyEvaluations) {
    assert.equal(p.verdict, "PASS", "TG2: " + p.policyId + " PASS");
    assert.ok(HEX64.test(p.evaluationSha256), "TG2: " + p.policyId + " seal");
  }
  assert.equal(m1.aggregateVerdict, "GOVERNANCE_COMPLIANT", "TG2: aggregate verdict");
  assert.equal(adversarial.detectionRate, 1.0, "TG2: m275 detectionRate");
  assert.equal(adversarial.falsePositiveRate, 0.0, "TG2: m275 falsePositiveRate");
  console.log(
    "TG2 PASS: 8/8 horizontal governance policies PASS; aggregateVerdict=" + m1.aggregateVerdict,
  );

  // TG3: per-class telemetry & governance event records
  assert.equal(m1.classGovernanceRecords.length, 4, "TG3: 4 class records");
  assert.deepEqual(
    m1.classGovernanceRecords.map((r) => r.classId),
    ["matrix-mult", "memory-hierarchy", "interconnect-network", "llm-inference-runtime"],
    "TG3: class order",
  );
  for (const r of m1.classGovernanceRecords) {
    assert.ok(HEX64.test(r.event.eventSealSha256), "TG3: " + r.classId + " event seal hex");
    assert.equal(verifyGovernanceEventSeal(r.event), true, "TG3: " + r.classId + " event seal");
    assert.equal(r.eventSealVerified, true, "TG3: " + r.classId + " event seal flag");
    assert.equal(r.eventDecision, "EVENT_ACCEPTED_COMPLIANT", "TG3: " + r.classId + " decision");
    assert.equal(evaluateGovernanceEvent(r.event).decision, "EVENT_ACCEPTED_COMPLIANT", "TG3: " + r.classId + " re-eval");
    assert.equal(r.classGovernanceVerdict, "GOVERNANCE_COMPLIANT", "TG3: " + r.classId + " verdict");
    assert.ok(HEX64.test(r.recordSha256), "TG3: " + r.classId + " record seal");
    assert.equal(r.substrate, "CPU_LIVE", "TG3: " + r.classId + " substrate");
    assert.ok(r.deltaJ > 0, "TG3: " + r.classId + " positive deltaJ");
  }
  assert.equal(m1.cleanControlEvents.length, 4, "TG3: clean controls");
  assert.ok(m1.cleanControlEvents.every((c) => c.decision === "EVENT_ACCEPTED_COMPLIANT"), "TG3: clean controls accepted");
  console.log(
    "TG3 PASS: 4/4 class governance records sealed with EVENT_ACCEPTED_COMPLIANT (" +
      m1.classGovernanceRecords.map((r) => r.classId + ":" + r.event.eventSealSha256.slice(0, 8)).join(", ") + ")",
  );

  // TG4: horizontal separation metadata
  assert.equal(m1.horizontalSeparation.stage, "STAGE_2_HORIZONTAL_GOVERNANCE", "TG4: stage");
  assert.equal(m1.horizontalSeparation.primaryVertical, "compute-silicon", "TG4: primary vertical");
  assert.equal(m1.horizontalSeparation.frontPageOwner, "compute-silicon", "TG4: front page owner");
  assert.equal(HORIZONTAL_SEPARATION.allAdjacentVerticalsSeparatedAndRetained, true, "TG4: retained");
  assert.equal(ADJACENT_VERTICALS.length, 3, "TG4: adjacent verticals");
  for (const v of m1.horizontalSeparation.adjacentVerticals) {
    assert.equal(v.keptSeparate, true, "TG4: " + v.verticalId + " separated");
    assert.equal(v.deleted, false, "TG4: " + v.verticalId + " not deleted");
    assert.equal(v.routedThroughComputeSiliconFrontDoor, false, "TG4: " + v.verticalId + " not routed");
  }
  assert.ok(ADJACENT_VERTICALS.some((v) => v.verticalId === "physical-ai-robotics"), "TG4: robotics retained");
  assert.ok(ADJACENT_VERTICALS.some((v) => v.verticalId === "medicare-telematics"), "TG4: medicare retained");
  console.log(
    "TG4 PASS: stage=STAGE_2_HORIZONTAL_GOVERNANCE, primaryVertical=compute-silicon, " +
      ADJACENT_VERTICALS.length + " adjacent verticals separated and never deleted",
  );

  // TG5: ledger-break & adversarial-resilience-breach probes
  const p1 = probesOf(m1.faultProbes, 1);
  const p2 = probesOf(m1.faultProbes, 2);
  assertRejected(p1, "TG5");
  assertRejected(p2, "TG5");
  assert.ok(p1.every((p) => p.observedDecision === "GOVERNANCE_LEDGER_BREAK_REJECTED"), "TG5: ledger code");
  assert.ok(p2.every((p) => p.observedDecision === "GOVERNANCE_RESILIENCE_BREACH_REJECTED"), "TG5: resilience code");
  console.log(
    "TG5 PASS: " + (p1.length + p2.length) + "/" + (p1.length + p2.length) +
      " ledger-break and adversarial-resilience-breach probes rejected fail closed",
  );

  // TG6: VS-boundary-breach & vertical-mixing probes
  const p3 = probesOf(m1.faultProbes, 3);
  const p4 = probesOf(m1.faultProbes, 4);
  assertRejected(p3, "TG6");
  assertRejected(p4, "TG6");
  assert.ok(p3.every((p) => p.observedDecision === "GOVERNANCE_VS_BOUNDARY_BREACH_REJECTED"), "TG6: vs code");
  assert.ok(p4.every((p) => p.observedDecision === "GOVERNANCE_VERTICAL_MIXING_REJECTED"), "TG6: vertical code");
  console.log(
    "TG6 PASS: " + (p3.length + p4.length) + "/" + (p3.length + p4.length) +
      " Virtual Silicon boundary-breach and vertical-mixing probes rejected fail closed",
  );

  // TG7: honesty-breach & malformed-event probes
  const p5 = probesOf(m1.faultProbes, 5);
  const p6 = probesOf(m1.faultProbes, 6);
  assertRejected(p5, "TG7");
  assertRejected(p6, "TG7");
  assert.ok(p5.every((p) => p.observedDecision === "GOVERNANCE_HONESTY_BREACH_REJECTED"), "TG7: honesty code");
  assert.ok(p6.every((p) => p.observedDecision === "GOVERNANCE_MALFORMED_EVENT_REJECTED"), "TG7: malformed code");
  assert.equal(m1.summary.allFaultProbesBehavedAsExpected, true, "TG7: all probes behaved");
  console.log(
    "TG7 PASS: " + (p5.length + p6.length) + "/" + (p5.length + p6.length) +
      " honesty-breach and malformed-event probes rejected fail closed; total probes " +
      m1.summary.faultProbesRejected + "/" + m1.summary.faultProbesTotal,
  );

  // TG8: manifest seal re-verification
  assert.equal(verifyTelemetryGovernanceSnapshotSeal(m1), true, "TG8: seal m1");
  assert.equal(verifyTelemetryGovernanceSnapshotSeal(m2), true, "TG8: seal m2");
  const tampered = { ...m1, aggregateVerdict: "GOVERNANCE_NON_COMPLIANT" as const };
  assert.equal(verifyTelemetryGovernanceSnapshotSeal(tampered), false, "TG8: tampered seal rejected");
  console.log("TG8 PASS: verifyTelemetryGovernanceSnapshotSeal passes; tampered manifest rejected");

  // TG9: honesty boundary assertions
  const hp = m1.honestyPosture;
  assert.equal(hp.substrateStatus, "CPU_LIVE", "TG9: substrate");
  assert.equal(hp.virtualSiliconMode, "SIMULATION_ONLY", "TG9: vs mode");
  assert.equal(hp.evidenceOnly, true, "TG9: evidenceOnly");
  assert.equal(hp.canOverrideCpuGate, false, "TG9: canOverrideCpuGate");
  assert.equal(hp.customerSavingsStatus, "UNMEASURED_UNTIL_CUSTOMER_RUN", "TG9: savings");
  assert.equal(hp.physicalBoardStatus, "needs real board", "TG9: board");
  assert.equal(hp.acquisitionGate, "LOCKED (0 of 5)", "TG9: acquisition gate");
  assert.equal(m1.honestyFooter, EXPECTED_HONESTY_FOOTER, "TG9: footer");
  assert.equal(M283_HONESTY_FOOTER, EXPECTED_HONESTY_FOOTER, "TG9: footer constant");
  for (const r of m1.classGovernanceRecords) {
    assert.equal(r.virtualSiliconEvidence.mode, "SIMULATION_ONLY", "TG9: record vs mode");
    assert.equal(r.virtualSiliconEvidence.evidenceOnly, true, "TG9: record evidenceOnly");
    assert.equal(r.virtualSiliconEvidence.canOverrideCpuGate, false, "TG9: record override");
  }
  const bannedPatterns = [
    { label: "banned-l", re: new RegExp("\\b" + "la" + "yer" + "\\b", "i") },
    { label: "banned-d", re: new RegExp("diag" + "nos", "i") },
    { label: "banned-p", re: new RegExp("\\b" + "pati" + "ents?" + "\\b", "i") },
    { label: "ts-loose", re: new RegExp(":\\s*" + "an" + "y\\b|\\bas\\s+" + "an" + "y\\b|<" + "an" + "y>") },
    { label: "protected", re: new RegExp("/r" + "oe|misdiag" + "nos|global-" + "snapshot|\\/global\\/", "i") },
  ];
  for (const rel of NEW_FILES) {
    const content = readFileSync(rel, "utf8");
    for (const pat of bannedPatterns) assert.equal(pat.re.test(content), false, "TG9: pattern " + pat.label + " in " + rel);
  }
  const statusOut = execSync("git status --porcelain --untracked-files=all", { cwd: ROOT, encoding: "utf8" });
  const changedPaths = statusOut
    .split("\n")
    .filter((l) => l.trim().length > 0)
    .map((l) => l.slice(3).trim())
    .filter((p) => p !== "tsconfig.tsbuildinfo");
  for (const p of changedPaths) {
    for (const frozen of FROZEN_PREFIXES) assert.equal(p === frozen || p.startsWith(frozen), false, "TG9: frozen path " + p);
    assert.ok(NEW_FILES.includes(p), "TG9: unexpected change: " + p);
  }
  console.log(
    'TG9 PASS: honesty boundaries verified (CPU_LIVE, SIMULATION_ONLY, evidenceOnly: true, canOverrideCpuGate: false, UNMEASURED_UNTIL_CUSTOMER_RUN, "needs real board"); 0 banned terms; zero existing-file modifications',
  );

  // TG10: determinism
  assert.equal(m1.telemetryGovernanceManifestSha256, m2.telemetryGovernanceManifestSha256, "TG10: two runs identical");
  const m3 = buildTelemetryGovernanceSnapshot();
  assert.equal(m1.telemetryGovernanceManifestSha256, m3.telemetryGovernanceManifestSha256, "TG10: third run identical");
  assert.ok(HEX64.test(m1.telemetryGovernanceManifestSha256), "TG10: hex");
  assert.equal(verifyTelemetryGovernanceSnapshotSeal(m3), true, "TG10: seal");
  console.log("TG10 PASS: deterministic telemetryGovernanceManifestSha256=" + m1.telemetryGovernanceManifestSha256);

  for (const r of m1.classGovernanceRecords) {
    console.log(
      "  " + r.classId + " J " + r.baselineJ + " -> " + r.finalJ + " deltaJ=" + r.deltaJ + " event=" +
        r.event.eventSealSha256.slice(0, 12) + " " + r.eventDecision,
    );
  }
  for (const p of m1.faultProbes) console.log("  " + p.probeId + " -> " + p.observedDecision);
  console.log("  summary " + JSON.stringify(m1.summary));
  console.log("M283 CHECK SUITE: TG1-TG10 10/10 PASS");
  console.log("telemetryGovernanceManifestSha256=" + m1.telemetryGovernanceManifestSha256);
}

try {
  run();
} catch (err) {
  console.error("M283 CHECK SUITE FAILED:", err);
  process.exit(1);
}
