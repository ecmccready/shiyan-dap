/**
 * M278 Verification Suite (WI1-WI10):
 * Commercial Workload Intake & 11D Auto-Profiler Engine.
 */

import fs from "node:fs";
import path from "node:path";
import { execSync } from "node:child_process";
import { hashOf } from "../src/lib/aethel-v1/sha256";
import {
  EXPECTED_M253_HARNESS_MANIFEST_SHA256,
  EXPECTED_M263_BASELINE_MANIFEST_SHA256,
  EXPECTED_M270_FINGERPRINT_MANIFEST_SHA256,
  M278_HONESTY_FOOTER,
  profileWorkloadIntake,
  runCanonicalWorkloadIntakeSuite,
  verifyProfiledIntakeRecordSeal,
  verifyWorkloadIntakeManifestSeal,
} from "../src/lib/compute-loop/workload-intake-profiler";
import {
  STRUCTURAL_DIMENSIONS,
  buildWorkloadFingerprintingManifest,
  selectWarmStartCandidate,
} from "../src/lib/self-advancement/workload-fingerprinting-kernel";

interface CheckResult {
  readonly id: string;
  readonly passed: boolean;
  readonly detail: string;
}

const results: CheckResult[] = [];

function record(id: string, passed: boolean, detail: string): void {
  results.push({ id, passed, detail });
  console.log(`[${passed ? "PASS" : "FAIL"}] ${id}: ${detail}`);
}

const NEW_FILES = [
  "src/lib/compute-loop/workload-intake-profiler.ts",
  "scripts/check-m278-workload-intake-profiler.ts",
];

const sha64 = /^[0-9a-f]{64}$/;

function main(): void {
  const repoRoot = process.cwd();
  const m1 = runCanonicalWorkloadIntakeSuite();
  const m2 = runCanonicalWorkloadIntakeSuite();
  const recs = m1.intakeRecords;

  // WI1: upstream origin/main anchoring and seal verification
  const u = m1.upstream;
  record(
    "WI1",
    u.allUpstreamSealsVerified &&
      u.m253HarnessManifestSha256 === EXPECTED_M253_HARNESS_MANIFEST_SHA256 &&
      u.m263BaselineManifestSha256 === EXPECTED_M263_BASELINE_MANIFEST_SHA256 &&
      u.m270FingerprintManifestSha256 === EXPECTED_M270_FINGERPRINT_MANIFEST_SHA256 &&
      u.m263BaselineManifestSealVerified &&
      u.m270FingerprintManifestSealVerified &&
      u.m270CorpusFingerprints.length === 4 &&
      u.m270CorpusFingerprints.every((c) => sha64.test(c.fingerprintSha256) && sha64.test(c.artifactDigestSha256)),
    `M253=${u.m253HarnessManifestSha256} M263=${u.m263BaselineManifestSha256} M270=${u.m270FingerprintManifestSha256} sealsVerified=${u.allUpstreamSealsVerified} corpus=${u.m270CorpusFingerprints.length}`,
  );

  // WI2: 4 commercial workloads -> valid [0, 1] 11D vectors, WARM_START_MATCHED via live M270 kernel
  const commercial = recs.filter((r) => r.suiteRole.startsWith("COMMERCIAL_"));
  const corpusArtifacts = new Set(u.m270CorpusFingerprints.map((c) => c.artifactDigestSha256));
  const wi2 =
    commercial.length === 4 &&
    commercial.every((r) => {
      const live = selectWarmStartCandidate(r.structuralVector11D);
      return (
        r.vector.length === 11 &&
        STRUCTURAL_DIMENSIONS.every((d) => r.structuralVector11D[d] >= 0 && r.structuralVector11D[d] <= 1 && Number.isFinite(r.structuralVector11D[d])) &&
        r.vectorInUnitInterval &&
        r.warmStart.decision === "WARM_START_MATCHED" &&
        live.decision === "WARM_START_MATCHED" &&
        live.selectedArtifactDigestSha256 === r.warmStart.nearestVerifiedArtifactDigestSha256 &&
        r.warmStart.nearestVerifiedArtifactDigestSha256 !== null &&
        corpusArtifacts.has(r.warmStart.nearestVerifiedArtifactDigestSha256) &&
        r.warmStart.nearestVerifiedArtifactSealVerified &&
        r.warmStart.claimedTransferLift === null
      );
    }) &&
    m1.suiteSummary.commercialMatchedExpectedClass === 4;
  record(
    "WI2",
    wi2,
    commercial
      .map((r) => `${r.suiteRole}=${r.warmStart.decision}->${String(r.warmStart.nearestWorkloadClass)}@${String(r.warmStart.similarity)} artifact=${String(r.warmStart.nearestVerifiedArtifactDigestSha256).slice(0, 12)}`)
      .join(" | ") + ` expectedClassMatches=${m1.suiteSummary.commercialMatchedExpectedClass}/4`,
  );

  // WI3: novel OOD -> COLD_START_FALLBACK with claimedTransferLift null
  const ood = recs.filter((r) => r.suiteRole === "NOVEL_OUT_OF_DISTRIBUTION");
  record(
    "WI3",
    ood.length === 1 &&
      ood.every(
        (r) =>
          r.warmStart.decision === "COLD_START_FALLBACK" &&
          r.warmStart.claimedTransferLift === null &&
          r.warmStart.nearestVerifiedArtifactDigestSha256 === null &&
          selectWarmStartCandidate(r.structuralVector11D).decision === "COLD_START_FALLBACK",
      ),
    ood.map((r) => `${r.intakeId}=${r.warmStart.decision}/${r.warmStart.reason} top=${String(r.warmStart.nearestWorkloadClass)}@${String(r.warmStart.similarity)} l2=${String(r.warmStart.weightedL2Distance)} lift=${String(r.warmStart.claimedTransferLift)}`).join(" "),
  );

  // WI4: GPU/TPU and physical-board requests honestly redirected
  const gpu = recs.filter((r) => r.substrateRouting.requestedSubstrate === "GPU_TPU");
  const board = recs.filter((r) => r.substrateRouting.requestedSubstrate === "PHYSICAL_4D_SCP_BOARD");
  const vs = recs.filter((r) => r.substrateRouting.requestedSubstrate === "VIRTUAL_SILICON_SIMULATION");
  const redirectedOk = (r: (typeof recs)[number], status: string) =>
    r.substrateRouting.routingDecision === "REDIRECTED_TO_CPU_LIVE_AND_VS_EVIDENCE" &&
    r.substrateRouting.requestedSubstrateStatus === status &&
    r.substrateRouting.blocksSystemProgress === false &&
    r.substrateRouting.executionSubstrate === "CPU_LIVE" &&
    r.substrateRouting.virtualSiliconRole === "SIMULATION_ONLY_EVIDENCE" &&
    r.substrateRouting.evidenceOnly === true &&
    r.substrateRouting.canOverrideCpuGate === false;
  record(
    "WI4",
    gpu.length === 1 &&
      board.length === 1 &&
      gpu.every((r) => redirectedOk(r, "NOT_AVAILABLE")) &&
      board.every((r) => redirectedOk(r, "STUB_ONLY_NEEDS_REAL_BOARD") && r.substrateRouting.physicalBoardStatus === "needs real board") &&
      vs.every((r) => r.substrateRouting.routingDecision === "EVIDENCE_ONLY_SIMULATION" && r.substrateRouting.evidenceOnly === true && r.substrateRouting.canOverrideCpuGate === false) &&
      recs.filter((r) => r.substrateRouting.requestedSubstrate === "CPU_LIVE").every((r) => r.substrateRouting.routingDecision === "EXECUTABLE_NOW_CPU_LIVE"),
    [...gpu, ...board, ...vs].map((r) => `${r.substrateRouting.requestedSubstrate}->${r.substrateRouting.routingDecision}/${r.substrateRouting.requestedSubstrateStatus} blocks=${String(r.substrateRouting.blocksSystemProgress)}`).join(" | ") +
      ` | board="${board[0]?.substrateRouting.physicalBoardStatus ?? ""}"`,
  );

  // WI5: invalid metrics and invalid precision fail closed
  const p5 = m1.faultProbes.filter((p) => p.probeId.startsWith("FP1") || p.probeId.startsWith("FP2"));
  record(
    "WI5",
    p5.length === 6 && p5.every((p) => p.failClosed),
    p5.map((p) => `${p.probeId}=${p.observedRejection}`).join(" "),
  );

  // WI6: missing identity and vertical separation fail closed
  const p6 = m1.faultProbes.filter((p) => p.probeId.startsWith("FP3") || p.probeId.startsWith("FP4"));
  record(
    "WI6",
    p6.length === 4 && p6.every((p) => p.failClosed),
    p6.map((p) => `${p.probeId}=${p.observedRejection}`).join(" "),
  );

  // WI7: customer-savings inflation fails closed
  const p7 = m1.faultProbes.filter((p) => p.probeId.startsWith("FP5"));
  const directSavings = profileWorkloadIntake({ ...commercial[0] ? { intakeId: "x", tenantId: "t", vertical: "compute-silicon", workloadName: "w", kernelFamily: "k", arithmeticIntensityFlopsPerByte: 1, workingSetMb: 1, cacheReuseFactor: 0.5, interconnectFanout: 1, syncBarrierFrequency: 0.1, branchDivergenceRatio: 0.1, tensorRegularityScore: 0.5, pipelineStages: 4, precisionBits: 32, tailLatencySloMs: 10, requestedSubstrate: "CPU_LIVE", claimedCustomerSavingsPct: 0 } : {} });
  record(
    "WI7",
    p7.length === 1 &&
      p7.every((p) => p.failClosed && p.observedRejection === "UNMEASURED_SAVINGS_CLAIM_REJECTED") &&
      !directSavings.accepted &&
      directSavings.rejectionCode === "UNMEASURED_SAVINGS_CLAIM_REJECTED" &&
      m1.allFaultProbesFailClosed &&
      m1.allValidControlsAccepted,
    p7.map((p) => `${p.probeId}=${p.observedRejection}`).join(" ") +
      ` zeroPctClaim=${directSavings.accepted ? "ACCEPTED" : directSavings.rejectionCode} allFaultProbesFailClosed=${m1.allFaultProbesFailClosed} (${m1.faultProbes.length} probes) validControlsAccepted=${m1.allValidControlsAccepted}`,
  );

  // WI8: deterministic record seals and valid fingerprints
  const m270 = buildWorkloadFingerprintingManifest();
  const corpusFp = new Map(m270.signatures.map((s) => [s.workloadClass as string, s.fingerprintSha256]));
  const wi8 = recs.every((r) => {
    const matchedFp = r.warmStart.decision === "WARM_START_MATCHED" && r.warmStart.nearestWorkloadClass !== null ? (corpusFp.get(r.warmStart.nearestWorkloadClass) ?? null) : null;
    const fp = hashOf({
      schema: "m278-intake-structural-fingerprint-11d-v1",
      m270FingerprintSchema: "m270-structural-fingerprint-11d-v1",
      dimensions: STRUCTURAL_DIMENSIONS,
      vector: STRUCTURAL_DIMENSIONS.map((d) => r.structuralVector11D[d]),
      matchedClassM270FingerprintSha256: matchedFp,
    });
    const again = profileWorkloadIntake(
      // re-profile from the canonical suite request to confirm determinism
      (m1.intakeRecords.indexOf(r) >= 0 ? suiteRequest(r.intakeId) : {}),
      r.suiteRole,
    );
    return (
      sha64.test(r.intakeRecordSha256) &&
      sha64.test(r.fingerprintSha256) &&
      verifyProfiledIntakeRecordSeal(r) &&
      fp === r.fingerprintSha256 &&
      again.accepted &&
      again.intakeRecordSha256 === r.intakeRecordSha256
    );
  });
  const suite2 = new Set(m2.intakeRecords.map((r) => r.intakeRecordSha256));
  record(
    "WI8",
    wi8 && recs.every((r) => suite2.has(r.intakeRecordSha256)) && new Set(recs.map((r) => r.intakeRecordSha256)).size === recs.length,
    recs.map((r) => `${r.intakeId}:rec=${r.intakeRecordSha256.slice(0, 12)},fp=${r.fingerprintSha256.slice(0, 12)}`).join(" "),
  );

  // WI9: honesty boundaries + banned terms
  const hp = m1.honestyPosture;
  const honestyOk =
    hp.substrateStatus === "CPU_LIVE" &&
    hp.gpuTpuStatus === "NOT_AVAILABLE" &&
    hp.virtualSiliconMode === "SIMULATION_ONLY" &&
    hp.evidenceOnly === true &&
    hp.canOverrideCpuGate === false &&
    hp.customerSavingsStatus === "UNMEASURED_UNTIL_CUSTOMER_RUN" &&
    hp.claimedAchievedSavings === false &&
    hp.physicalBoardStatus === "needs real board" &&
    m1.honestyFooter === M278_HONESTY_FOOTER &&
    recs.every(
      (r) =>
        r.substrateStatus === "CPU_LIVE" &&
        r.virtualSiliconMode === "SIMULATION_ONLY" &&
        r.evidenceOnly === true &&
        r.canOverrideCpuGate === false &&
        r.customerSavingsStatus === "UNMEASURED_UNTIL_CUSTOMER_RUN" &&
        r.warmStart.claimedTransferLift === null,
    );
  const bannedPatterns: readonly [string, RegExp][] = [
    ["banned-word-1", new RegExp("\\b" + "lay" + "er\\b", "i")],
    ["banned-word-2", new RegExp("diag" + "nos", "i")],
    ["banned-word-3", new RegExp("\\b" + "pati" + "ents?\\b", "i")],
    ["ts-any", /(?:[:<]\s*any\b|\bas\s+any\b|\bany\[\])/],
    ["protected-path", new RegExp("r" + "oe|mis" + "diag|global-" + "snapshot|/" + "glob" + "al/", "i")],
  ];
  const hits: string[] = [];
  for (const rel of NEW_FILES) {
    const content = fs.readFileSync(path.join(repoRoot, rel), "utf8");
    for (const [label, re] of bannedPatterns) {
      if (re.test(content)) hits.push(`${rel}:${label}`);
    }
  }
  record("WI9", honestyOk && hits.length === 0, `honesty boundaries and footer verified=${honestyOk}; banned-term, any and protected-path hits=${hits.length}${hits.length ? " (" + hits.join(", ") + ")" : ""}`);

  // WI10: deterministic manifest digest and additive-only status
  const statusOut = execSync("git status --porcelain -uall", { cwd: repoRoot, encoding: "utf8" });
  const allowed = new Set([...NEW_FILES, "tsconfig.tsbuildinfo"]);
  const unexpected = statusOut
    .split("\n")
    .filter((l) => l.trim().length > 0)
    .map((l) => l.slice(3).trim())
    .filter((p) => !allowed.has(p));
  const deterministic =
    sha64.test(m1.workloadIntakeManifestSha256) &&
    m1.workloadIntakeManifestSha256 === m2.workloadIntakeManifestSha256 &&
    verifyWorkloadIntakeManifestSeal(m1) &&
    verifyWorkloadIntakeManifestSeal(m2);
  record(
    "WI10",
    deterministic && unexpected.length === 0,
    `deterministic=${deterministic} workloadIntakeManifestSha256=${m1.workloadIntakeManifestSha256} unexpectedPaths=${unexpected.length}${unexpected.length ? " (" + unexpected.join(", ") + ")" : ""}`,
  );

  const passed = results.filter((r) => r.passed).length;
  console.log(`\nM278 Verification Summary: ${passed}/${results.length} PASS`);
  console.log(`workloadIntakeManifestSha256=${m1.workloadIntakeManifestSha256}`);
  if (passed !== results.length) process.exit(1);
}

import { CANONICAL_INTAKE_SUITE } from "../src/lib/compute-loop/workload-intake-profiler";

function suiteRequest(intakeId: string): unknown {
  return CANONICAL_INTAKE_SUITE.find((e) => e.request.intakeId === intakeId)?.request ?? {};
}

try {
  main();
} catch (err) {
  console.error("M278 check script failed:", err);
  process.exit(1);
}
