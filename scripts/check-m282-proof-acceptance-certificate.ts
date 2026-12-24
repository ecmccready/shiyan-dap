/**
 * M282 verification suite (PA1-PA10): Proof-to-Acceptance Cryptographic Certificate Generator & Offline Verifier.
 */
import assert from "node:assert/strict";
import { execSync } from "node:child_process";
import { readFileSync } from "node:fs";
import path from "node:path";
import {
  M282_ACCEPTANCE_CRITERION,
  M282_HONESTY_FOOTER,
  buildCanonicalAcceptanceCertificatePack,
  generateProofAcceptanceCertificate,
  loadCertificateUpstreamContext,
  verifyAcceptanceCertificatePackSeal,
  verifyProofAcceptanceCertificate,
  type CertificateProbeRecord,
} from "../src/lib/compute-loop/proof-acceptance-certificate";
import { WORKLOAD_CLASSES, runProductionExecutionHarness } from "../src/lib/production-execution/recursive-cost-harness";
import { buildVerifiedCostLedger, verifyCostLedgerChain } from "../src/lib/production-execution/verified-cost-ledger";
import {
  buildIndependentEvidencePack,
  verifyIndependentEvidencePack,
} from "../src/lib/virtual-competitiveness/independent-evidence-pack";
import {
  NATIVE_ENVELOPE_ID,
  SCALED_ENVELOPE_ID,
  buildReferenceEnvelopeCalibration,
  verifyReferenceEnvelopeCalibrationSeal,
} from "../src/lib/self-advancement/reference-envelope-calibration";
import {
  runArtifactProvenanceDagEvaluation,
  verifyProvenanceDagManifestSeal,
} from "../src/lib/self-advancement/artifact-provenance-dag";
import {
  verifyAuditBundle,
  verifySelfAdvancementAuditBundleSeal,
} from "../src/lib/self-advancement/self-advancement-audit-verifier";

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
  "src/lib/compute-loop/proof-acceptance-certificate.ts",
  "scripts/check-m282-proof-acceptance-certificate.ts",
];

const HEX64 = /^[0-9a-f]{64}$/;

function probesOf(list: readonly CertificateProbeRecord[], n: number): readonly CertificateProbeRecord[] {
  const p = list.filter((x) => x.probeNumber === n);
  assert.ok(p.length > 0, "missing probes for number " + n);
  return p;
}

function assertRejected(list: readonly CertificateProbeRecord[], verdict: string, label: string): void {
  for (const p of list) {
    assert.equal(p.kind, "FAULT", label + ": " + p.probeId + " is a fault probe");
    assert.notEqual(p.observedVerdict, "CERTIFICATE_VERIFIED", label + ": " + p.probeId + " rejected");
    assert.equal(p.observedVerdict, verdict, label + ": " + p.probeId + " verdict");
    assert.equal(p.behavedAsExpected, true, label + ": " + p.probeId + " behaved");
  }
}

function run(): void {
  const ctx = loadCertificateUpstreamContext();
  const m1 = buildCanonicalAcceptanceCertificatePack(ctx);
  const m2 = buildCanonicalAcceptanceCertificatePack(ctx);
  const probes = m1.probes.records;

  // PA1: upstream origin/main manifest anchoring & seal integrity
  const harness = runProductionExecutionHarness();
  const ledger = buildVerifiedCostLedger();
  const pack = buildIndependentEvidencePack();
  const calibration = buildReferenceEnvelopeCalibration();
  const provenance = runArtifactProvenanceDagEvaluation();
  // M277 re-executes ten upstream modules four times per call (~45 s); reuse the cached
  // deterministic snapshot and independently recompute its bundle seal and audit verdict.
  const audit = ctx.snapshot.audit;
  const u = m1.upstream;
  const a = u.anchors;
  assert.equal(a.m253HarnessManifestSha256, harness.harnessManifestSha256, "PA1: m253 anchor");
  assert.equal(u.m253HarnessSealRecomputed, true, "PA1: m253 seal");
  assert.equal(a.m256LedgerManifestSha256, ledger.ledgerManifestSha256, "PA1: m256 anchor");
  assert.equal(a.m256LedgerChainTipSha256, ledger.chainTipSha256, "PA1: m256 chain tip");
  assert.equal(u.m256LedgerChainValid, true, "PA1: m256 chain flag");
  assert.equal(verifyCostLedgerChain(ledger).valid, true, "PA1: m256 chain");
  assert.equal(a.m267EvidencePackSha256, pack.evidencePackSha256, "PA1: m267 anchor");
  assert.equal(u.m267IndependentVerificationPassed, true, "PA1: m267 flag");
  assert.equal(verifyIndependentEvidencePack(pack).verified, true, "PA1: m267 verification");
  assert.equal(a.m269CalibrationEnvelopeManifestSha256, calibration.calibrationEnvelopeManifestSha256, "PA1: m269 anchor");
  assert.equal(u.m269CalibrationSealVerified, true, "PA1: m269 flag");
  assert.equal(verifyReferenceEnvelopeCalibrationSeal(calibration), true, "PA1: m269 seal");
  assert.equal(a.m274ProvenanceDagManifestSha256, provenance.manifest.provenanceDagManifestSha256, "PA1: m274 anchor");
  assert.equal(a.m274CompactedProvenanceDagSealSha256, provenance.manifest.compactedDag.dagRootSealSha256, "PA1: m274 compacted seal");
  assert.equal(a.m274CompactionProofSha256, provenance.manifest.compaction.compactionProofSha256, "PA1: m274 proof");
  assert.equal(u.m274ManifestSealVerified, true, "PA1: m274 flag");
  assert.equal(verifyProvenanceDagManifestSeal(provenance.manifest), true, "PA1: m274 seal");
  assert.equal(u.m274CompactedLineageVerified, true, "PA1: m274 compacted lineage");
  assert.equal(a.m277SovereignAuditManifestSha256, audit.sovereignAuditManifestSha256, "PA1: m277 anchor");
  assert.equal(u.m277BundleSealVerified, true, "PA1: m277 flag");
  assert.equal(verifySelfAdvancementAuditBundleSeal(audit), true, "PA1: m277 seal");
  assert.equal(u.m277IndependentAuditVerdict, "AUDIT_VERIFIED", "PA1: m277 verdict");
  assert.equal(verifyAuditBundle(audit).verdict, "AUDIT_VERIFIED", "PA1: m277 independent audit");
  assert.equal(u.upstreamAnchorsConsistent, true, "PA1: upstream consistency");
  assert.equal(u.allSealsVerified, true, "PA1: all seals");
  for (const h of Object.values(a)) assert.ok(HEX64.test(h), "PA1: hex anchor " + h);
  assert.equal(verifyAcceptanceCertificatePackSeal(m1), true, "PA1: m282 pack seal");
  console.log(
    "PA1 PASS: upstream origin/main anchors verified M253 (" + a.m253HarnessManifestSha256.slice(0, 8) + "), M256 (" +
      a.m256LedgerManifestSha256.slice(0, 8) + "), M267 (" + a.m267EvidencePackSha256.slice(0, 8) + "), M269 (" +
      a.m269CalibrationEnvelopeManifestSha256.slice(0, 8) + "), M274 (" + a.m274ProvenanceDagManifestSha256.slice(0, 8) +
      ", compacted seal " + a.m274CompactedProvenanceDagSealSha256.slice(0, 8) + "), M277 (" +
      a.m277SovereignAuditManifestSha256.slice(0, 8) + ", AUDIT_VERIFIED); M282 pack seal verified",
  );

  // PA2: all 4 certificates generated, sealed and verified offline
  assert.equal(m1.certificateCount, 4, "PA2: count");
  assert.deepEqual(m1.certificates.map((r) => r.certificate.classId), [...WORKLOAD_CLASSES], "PA2: classes");
  for (const r of m1.certificates) {
    const c = r.certificate;
    assert.equal(c.schemaVersion, "m282-proof-acceptance-certificate-v1", "PA2: schema");
    assert.equal(c.vertical, "compute-silicon", "PA2: vertical");
    assert.equal(c.acceptanceCriterion, M282_ACCEPTANCE_CRITERION, "PA2: criterion");
    assert.equal(c.certificateId, "m282-proof-acceptance-certificate:" + c.classId, "PA2: id");
    assert.ok(HEX64.test(c.certificateSealSha256), "PA2: seal hex");
    assert.equal(r.verification.verdict, "CERTIFICATE_VERIFIED", "PA2: verified " + c.classId);
    const offline = verifyProofAcceptanceCertificate(JSON.parse(JSON.stringify(c)) as unknown, ctx);
    assert.equal(offline.verdict, "CERTIFICATE_VERIFIED", "PA2: standalone offline verification " + c.classId);
    assert.equal(offline.recomputedCertificateSealSha256, c.certificateSealSha256, "PA2: recomputed seal");
    assert.deepEqual(generateProofAcceptanceCertificate(c.classId), c, "PA2: deterministic regeneration");
  }
  assert.equal(new Set(m1.certificates.map((r) => r.certificate.certificateSealSha256)).size, 4, "PA2: distinct seals");
  assert.equal(m1.summary.allCertificatesVerified, true, "PA2: summary");
  const controls = probesOf(probes, 0);
  for (const p of controls) {
    assert.equal(p.kind, "CONTROL", "PA2: control");
    assert.equal(p.observedVerdict, "CERTIFICATE_VERIFIED", "PA2: control accepted " + p.probeId);
  }
  console.log(
    "PA2 PASS: 4/4 certificates generated with valid certificateSealSha256 and CERTIFICATE_VERIFIED from standalone offline verifier; " +
      controls.length + "/" + controls.length + " valid controls accepted; seals " +
      m1.certificates.map((r) => r.certificate.classId + "=" + r.certificate.certificateSealSha256.slice(0, 12)).join(", "),
  );

  // PA3: exact M253 CPU_LIVE proof metrics & M269 dual-envelope labels
  for (const r of m1.certificates) {
    const c = r.certificate;
    const art = harness.artifacts.find((x) => x.workloadClass === c.classId);
    const rec = pack.classes.find((x) => x.classId === c.classId);
    const dual = calibration.classes.find((x) => x.classId === c.classId);
    assert.ok(art && rec && dual, "PA3: upstream " + c.classId);
    const p = c.cpuLiveProof;
    assert.equal(p.substrate, "CPU_LIVE", "PA3: substrate");
    assert.equal(p.baselineJ, art.baselineJ, "PA3: baselineJ");
    assert.equal(p.optimizedJ, art.finalJ, "PA3: optimizedJ");
    assert.equal(p.deltaJ, art.baselineJ - art.finalJ, "PA3: deltaJ");
    assert.ok(p.deltaJ > 0, "PA3: positive delta");
    assert.equal(p.vcGainRatio, rec.vcGainRatio, "PA3: vcGainRatio");
    assert.ok(p.vcGainRatio > 1, "PA3: vcGainRatio > 1");
    assert.equal(p.exactnessVerified, true, "PA3: exactness");
    assert.equal(p.m253ArtifactDigestSha256, art.artifactDigestSha256, "PA3: artifact digest");
    const d = c.dualEnvelopeReference;
    assert.equal(d.scaledEnvelopeId, SCALED_ENVELOPE_ID, "PA3: scaled id");
    assert.equal(d.nativeEnvelopeId, NATIVE_ENVELOPE_ID, "PA3: native id");
    assert.equal(d.scaledEnvelopeRelativeVC, dual.scaledEnvelope.publishedRelativeVC, "PA3: scaled VC");
    assert.equal(d.nativeEnvelopeRelativeVC, dual.nativeEnvelope.publishedRelativeVC, "PA3: native VC");
    assert.equal(d.crossEnvelopeComparisonAllowed, false, "PA3: cross envelope");
  }
  assert.equal(m1.summary.cumulativeVerifiedDeltaJ, 376663, "PA3: cumulative deltaJ");
  console.log(
    "PA3 PASS: exact M253 CPU_LIVE metrics and M269 dual-envelope labels embedded (crossEnvelopeComparisonAllowed === false): " +
      m1.certificates
        .map((r) => r.certificate.classId + " J " + r.certificate.cpuLiveProof.baselineJ + "->" + r.certificate.cpuLiveProof.optimizedJ +
          " deltaJ=" + r.certificate.cpuLiveProof.deltaJ + " vcGain=" + r.certificate.cpuLiveProof.vcGainRatio +
          " scaled=" + r.certificate.dualEnvelopeReference.scaledEnvelopeRelativeVC + " native=" + r.certificate.dualEnvelopeReference.nativeEnvelopeRelativeVC)
        .join("; "),
  );

  // PA4: Virtual Silicon addendum fenced
  for (const r of m1.certificates) {
    const v = r.certificate.virtualSiliconAddendum;
    assert.equal(v.mode, "SIMULATION_ONLY", "PA4: mode");
    assert.equal(v.evidenceOnly, true, "PA4: evidenceOnly");
    assert.equal(v.canOverrideCpuGate, false, "PA4: override");
    assert.equal(v.physicalHardwareMeasurement, false, "PA4: hardware");
    assert.equal(v.placement, "ADDED_EVIDENCE_IN_PROOF_AND_ACCEPTANCE_ONLY", "PA4: placement");
    assert.equal(v.optional, true, "PA4: optional");
  }
  assert.equal(m1.summary.allVirtualSiliconFenced, true, "PA4: summary");
  console.log("PA4 PASS: Virtual Silicon addendum strictly SIMULATION_ONLY, evidenceOnly: true, canOverrideCpuGate: false, physicalHardwareMeasurement: false (added evidence in Proof/Acceptance only)");

  // PA5: seal mismatch
  const p1 = probesOf(probes, 1);
  assertRejected(p1, "CERTIFICATE_SEAL_MISMATCH_REJECTED", "PA5");
  assert.equal(p1.length, 12, "PA5: count");
  console.log("PA5 PASS: " + p1.length + "/" + p1.length + " unsealed mutation probes rejected CERTIFICATE_SEAL_MISMATCH_REJECTED");

  // PA6: resealed exactness false & VS override
  const p2 = probesOf(probes, 2);
  const p3 = probesOf(probes, 3);
  assertRejected(p2, "EXACTNESS_NOT_VERIFIED_REJECTED", "PA6");
  assertRejected(p3, "VIRTUAL_SILICON_OVERRIDE_FORBIDDEN", "PA6");
  console.log("PA6 PASS: " + p2.length + "/" + p2.length + " resealed exactness-false probes EXACTNESS_NOT_VERIFIED_REJECTED; " + p3.length + "/" + p3.length + " resealed Virtual Silicon boundary probes VIRTUAL_SILICON_OVERRIDE_FORBIDDEN");

  // PA7: commercial honesty
  const p4 = probesOf(probes, 4);
  assertRejected(p4, "COMMERCIAL_HONESTY_VIOLATION_REJECTED", "PA7");
  console.log("PA7 PASS: " + p4.length + "/" + p4.length + " resealed commercial-honesty probes (measured savings, forged sign-off, board claim) COMMERCIAL_HONESTY_VIOLATION_REJECTED");

  // PA8: missing anchors & malformed (+ extra metric/envelope/monotone probes)
  const p5 = probesOf(probes, 5);
  const p8 = probesOf(probes, 8);
  assertRejected(p5, "MISSING_UPSTREAM_ANCHOR_REJECTED", "PA8");
  assertRejected(p8, "MALFORMED_CERTIFICATE_REJECTED", "PA8");
  const p6 = probesOf(probes, 6);
  const p7 = probesOf(probes, 7);
  for (const p of p6) {
    assert.equal(p.behavedAsExpected, true, "PA8: " + p.probeId);
    assert.notEqual(p.observedVerdict, "CERTIFICATE_VERIFIED", "PA8: " + p.probeId);
  }
  assertRejected(p7, "DUAL_ENVELOPE_VIOLATION_REJECTED", "PA8");
  assert.equal(verifyProofAcceptanceCertificate(null, ctx).verdict, "MALFORMED_CERTIFICATE_REJECTED", "PA8: null");
  assert.equal(verifyProofAcceptanceCertificate([], ctx).verdict, "MALFORMED_CERTIFICATE_REJECTED", "PA8: array");
  const faults = probes.filter((p) => p.kind === "FAULT");
  assert.equal(m1.probes.faultProbeCount, faults.length, "PA8: fault count");
  assert.equal(m1.probes.faultProbesRejected, faults.length, "PA8: all faults rejected");
  assert.equal(m1.probes.allBehavedAsExpected, true, "PA8: all behaved");
  console.log(
    "PA8 PASS: " + p5.length + "/" + p5.length + " missing/broken upstream anchor probes MISSING_UPSTREAM_ANCHOR_REJECTED, " +
      p8.length + "/" + p8.length + " malformed probes (+null, array) MALFORMED_CERTIFICATE_REJECTED, " + p6.length + "/" + p6.length +
      " resealed metric/monotone probes and " + p7.length + "/" + p7.length + " dual-envelope probes rejected; total " +
      m1.probes.faultProbesRejected + "/" + m1.probes.faultProbeCount + " fault probes rejected fail-closed",
  );

  // PA9: honesty boundaries, banned terms, frozen paths
  const h = m1.honestyPosture;
  assert.equal(h.substrateStatus, "CPU_LIVE", "PA9: substrate");
  assert.equal(h.gpuTpuStatus, "NOT_AVAILABLE", "PA9: gpu");
  assert.equal(h.virtualSiliconMode, "SIMULATION_ONLY", "PA9: vs");
  assert.equal(h.evidenceOnly, true, "PA9: evidenceOnly");
  assert.equal(h.canOverrideCpuGate, false, "PA9: override");
  assert.equal(h.customerSavingsStatus, "UNMEASURED_UNTIL_CUSTOMER_RUN", "PA9: savings");
  assert.equal(h.customerAcceptanceStatus, "PENDING_CUSTOMER_SIGN_OFF", "PA9: acceptance");
  assert.equal(h.claimedAchievedSavings, false, "PA9: claimed savings");
  assert.equal(h.physicalBoardStatus, "needs real board", "PA9: board");
  assert.equal(h.acquisitionGate, "LOCKED (0 of 5)", "PA9: acquisition");
  assert.equal(m1.honestyFooter, EXPECTED_HONESTY_FOOTER, "PA9: footer");
  assert.equal(M282_HONESTY_FOOTER, EXPECTED_HONESTY_FOOTER, "PA9: footer constant");
  for (const r of m1.certificates) {
    const cb = r.certificate.commercialBoundary;
    assert.equal(cb.customerAcceptanceStatus, "PENDING_CUSTOMER_SIGN_OFF", "PA9: cert acceptance");
    assert.equal(cb.customerSavingsStatus, "UNMEASURED_UNTIL_CUSTOMER_RUN", "PA9: cert savings");
    assert.equal(cb.physicalBoardStatus, "needs real board", "PA9: cert board");
    assert.equal(r.certificate.honestyFooter, EXPECTED_HONESTY_FOOTER, "PA9: cert footer");
  }
  assert.equal(m1.summary.allPendingCustomerSignOff, true, "PA9: summary");
  const bannedPatterns = [
    { label: "banned-l", re: new RegExp("\\b" + "la" + "yer" + "\\b", "i") },
    { label: "banned-d", re: new RegExp("diag" + "nos", "i") },
    { label: "banned-p", re: new RegExp("\\b" + "pati" + "ents?" + "\\b", "i") },
    { label: "ts-any-colon", re: new RegExp(":\\s*" + "an" + "y" + "\\b") },
    { label: "ts-any-as", re: new RegExp("\\bas\\s+" + "an" + "y" + "\\b") },
    { label: "ts-any-generic", re: new RegExp("<" + "an" + "y" + ">") },
    { label: "protected", re: new RegExp("/r" + "oe|misdiag" + "nos|global-" + "snapshot|\\/global\\/", "i") },
  ];
  for (const rel of NEW_FILES) {
    const content = readFileSync(path.join(ROOT, rel), "utf8");
    for (const pat of bannedPatterns) assert.equal(pat.re.test(content), false, "PA9: pattern " + pat.label + " in " + rel);
  }
  const statusOut = execSync("git status --porcelain --untracked-files=all", { cwd: ROOT, encoding: "utf8" });
  const changedPaths = statusOut
    .split("\n")
    .filter((l) => l.trim().length > 0)
    .map((l) => l.slice(3).trim())
    .filter((p) => p !== "tsconfig.tsbuildinfo");
  for (const p of changedPaths) {
    for (const frozen of FROZEN_PREFIXES) assert.equal(p === frozen || p.startsWith(frozen), false, "PA9: frozen path " + p);
    assert.ok(NEW_FILES.includes(p), "PA9: unexpected change: " + p);
  }
  console.log(
    "PA9 PASS: honesty boundaries verified (CPU_LIVE, SIMULATION_ONLY, evidenceOnly: true, canOverrideCpuGate: false, PENDING_CUSTOMER_SIGN_OFF, UNMEASURED_UNTIL_CUSTOMER_RUN, \"needs real board\"); 0 banned terms; zero existing-file modifications",
  );

  // PA10: determinism
  assert.equal(m1.acceptanceCertificatePackSha256, m2.acceptanceCertificatePackSha256, "PA10: two runs identical");
  const m3 = buildCanonicalAcceptanceCertificatePack(ctx);
  assert.equal(m1.acceptanceCertificatePackSha256, m3.acceptanceCertificatePackSha256, "PA10: third run identical");
  assert.ok(HEX64.test(m1.acceptanceCertificatePackSha256), "PA10: hex");
  assert.equal(verifyAcceptanceCertificatePackSeal(m3), true, "PA10: seal");
  console.log("PA10 PASS: deterministic acceptanceCertificatePackSha256=" + m1.acceptanceCertificatePackSha256);
  console.log("M282 CHECK SUITE: PA1-PA10 10/10 PASS");
}

try {
  run();
} catch (err) {
  console.error("M282 CHECK SUITE FAILED:", err);
  process.exit(1);
}
