/**
 * M270 Verification Suite (WF1-WF10):
 * Proprietary 11D Workload Fingerprinting & Structural Similarity Kernel.
 */

import fs from "node:fs";
import path from "node:path";
import { execSync } from "node:child_process";
import {
  DEFAULT_SIMILARITY_THRESHOLD,
  EXPECTED_M253_HARNESS_MANIFEST_SHA256,
  EXPECTED_M258_REUSE_MANIFEST_SHA256,
  EXPECTED_M266_TRANSFER_MANIFEST_SHA256,
  M270_HONESTY_FOOTER,
  STRUCTURAL_DIMENSIONS,
  buildWorkloadFingerprintingManifest,
  computeStructuralSimilarity,
  selectWarmStartCandidate,
  validateStructuralVector,
  verifyWorkloadFingerprintingManifestSeal,
  type StructuralVector11D,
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
  "src/lib/self-advancement/workload-fingerprinting-kernel.ts",
  "scripts/check-m270-workload-fingerprinting-kernel.ts",
];

const sha64 = /^[0-9a-f]{64}$/;

function main(): void {
  const repoRoot = process.cwd();
  const m1 = buildWorkloadFingerprintingManifest();
  const m2 = buildWorkloadFingerprintingManifest();

  // WF1: upstream anchoring and seal integrity
  const u = m1.upstream;
  record(
    "WF1",
    u.allUpstreamSealsVerified &&
      u.m253HarnessManifestSha256 === EXPECTED_M253_HARNESS_MANIFEST_SHA256 &&
      u.m258ReuseManifestSha256 === EXPECTED_M258_REUSE_MANIFEST_SHA256 &&
      u.m266TransferManifestSha256 === EXPECTED_M266_TRANSFER_MANIFEST_SHA256 &&
      u.m253ArtifactSealsVerified === 4 &&
      u.m266TransferRecordSealsVerified === 4 &&
      m1.signatures.every((s) => sha64.test(s.m253ArtifactDigestSha256) && sha64.test(s.m258PublicationSealSha256) && sha64.test(s.m266TransferRecordSha256)),
    `M253=${u.m253HarnessManifestSha256} M254=${u.m254SuiteManifestSha256} M258=${u.m258ReuseManifestSha256} M266=${u.m266TransferManifestSha256} sealsVerified=${u.allUpstreamSealsVerified} m253ArtifactSeals=${u.m253ArtifactSealsVerified}/4 m266RecordSeals=${u.m266TransferRecordSealsVerified}/4`,
  );

  // WF2: dimensionality, bounds, distinct fingerprints
  const dimsOk =
    STRUCTURAL_DIMENSIONS.length === 11 &&
    m1.descriptorSchema.length === 11 &&
    m1.descriptorSchema.every((d, i) => d.dimension === STRUCTURAL_DIMENSIONS[i] && d.meaning.length > 0 && d.extraction.length > 0);
  const vectorsOk = m1.signatures.every(
    (s) =>
      s.vector.length === 11 &&
      STRUCTURAL_DIMENSIONS.every((d) => {
        const v = s.structuralVector11D[d];
        return Number.isFinite(v) && v >= 0 && v <= 1;
      }) &&
      validateStructuralVector(s.structuralVector11D).valid &&
      sha64.test(s.fingerprintSha256),
  );
  record(
    "WF2",
    dimsOk && vectorsOk && m1.signatures.length === 4 && m1.distinctFingerprintCount === 4 && Math.abs(m1.similarityKernel.weightsSum - 1) < 1e-12,
    `dims=${STRUCTURAL_DIMENSIONS.length} classes=${m1.signatures.length} distinctFingerprints=${m1.distinctFingerprintCount} weightsSum=${m1.similarityKernel.weightsSum} ${m1.signatures.map((s) => s.workloadClass + "=" + s.fingerprintSha256.slice(0, 12)).join(" ")}`,
  );

  // WF3: pairwise matrix symmetry, unit diagonal, bounds (recomputed independently)
  const sigs = m1.signatures;
  const n = sigs.length;
  let sym = true;
  let diag = true;
  let bounded = true;
  for (let i = 0; i < n; i++) {
    for (let j = 0; j < n; j++) {
      const a = computeStructuralSimilarity(sigs[i].structuralVector11D, sigs[j].structuralVector11D);
      const b = computeStructuralSimilarity(sigs[j].structuralVector11D, sigs[i].structuralVector11D);
      if (a.combined !== b.combined || a.weightedCosine !== b.weightedCosine || a.weightedL2Similarity !== b.weightedL2Similarity) sym = false;
      if (a.combined !== m1.pairwiseSimilarity.combined[i][j]) sym = false;
      if (i === j && (a.combined !== 1 || a.weightedCosine !== 1 || a.weightedL2Similarity !== 1)) diag = false;
      for (const v of [a.combined, a.weightedCosine, a.weightedL2Similarity]) if (!(v >= 0 && v <= 1)) bounded = false;
    }
  }
  const pm = m1.pairwiseSimilarity;
  record(
    "WF3",
    sym && diag && bounded && pm.symmetric && pm.unitDiagonal && pm.boundedZeroToOne,
    `symmetric=${sym} unitDiagonal=${diag} bounded=${bounded} offDiagonalCombined=[${pm.minOffDiagonalCombined}, ${pm.maxOffDiagonalCombined}] matrix=${JSON.stringify(pm.combined)}`,
  );

  // WF4: self-retrieval exactness
  record(
    "WF4",
    m1.allSelfRetrieved && m1.selfRetrieval.length === 4 && m1.selfRetrieval.every((r) => r.retrievedSelf && r.selfSimilarity === 1),
    m1.selfRetrieval.map((r) => `${r.workloadClass}->${String(r.retrievedWorkloadClass)}@${String(r.selfSimilarity)} (${r.decision})`).join(" "),
  );

  // WF5: perturbed near-neighbor warm-start matching with verified artifact digest
  record(
    "WF5",
    m1.allNearNeighborProbesMatched &&
      m1.nearNeighborProbes.length === 4 &&
      m1.nearNeighborProbes.every(
        (p) =>
          p.decision === "WARM_START_MATCHED" &&
          p.matchedWorkloadClass === p.sourceWorkloadClass &&
          p.selectedArtifactVerified &&
          p.selectedArtifactDigestSha256 !== null &&
          (p.topSimilarity ?? 0) >= DEFAULT_SIMILARITY_THRESHOLD,
      ),
    `threshold=${DEFAULT_SIMILARITY_THRESHOLD} ` +
      m1.nearNeighborProbes
        .map((p) => `${p.probeId}=${p.decision}->${String(p.matchedWorkloadClass)}@${String(p.topSimilarity)} artifact=${String(p.selectedArtifactDigestSha256).slice(0, 12)} verified=${p.selectedArtifactVerified}`)
        .join(" | "),
  );

  // WF6: out-of-distribution fail-closed
  const ood = m1.faultProbes.filter((p) => p.faultKind === "OUT_OF_DISTRIBUTION_NOVEL_VECTOR");
  record(
    "WF6",
    ood.length === 1 && ood.every((p) => p.decision === "COLD_START_FALLBACK" && p.selectedArtifactDigestSha256 === null && p.claimedTransferLift === null && p.failClosed),
    ood.map((p) => `${p.probeId}=${p.decision}/${p.reason} lift=${String(p.claimedTransferLift)}`).join(" "),
  );

  // WF7: invalid / NaN / out-of-range / missing / zero-vector rejection
  const invalidKinds = ["NAN_DIMENSION", "OUT_OF_RANGE_DIMENSION", "MISSING_DIMENSION", "ZERO_VECTOR_DEGENERACY"];
  const invalid = m1.faultProbes.filter((p) => invalidKinds.includes(p.faultKind));
  const directInvalid = [
    selectWarmStartCandidate(null),
    selectWarmStartCandidate([0.5]),
    selectWarmStartCandidate({ ...(sigs[0].structuralVector11D as StructuralVector11D), tailLatencySensitivity: Number.POSITIVE_INFINITY }),
  ];
  record(
    "WF7",
    invalid.length === 5 &&
      invalid.every((p) => p.decision === "REJECTED_INVALID_VECTOR" && p.failClosed) &&
      directInvalid.every((d) => d.decision === "REJECTED_INVALID_VECTOR"),
    invalid.map((p) => `${p.probeId}=${p.decision}/${String(p.vectorFailure)}`).join(" ") +
      " direct=" +
      directInvalid.map((d) => d.decision).join(","),
  );

  // WF8: unverified / tampered artifact digest rejection
  const tampered = m1.faultProbes.filter((p) => p.faultKind === "TAMPERED_ARTIFACT_DIGEST" || p.faultKind === "UNVERIFIED_ARTIFACT_DIGEST");
  record(
    "WF8",
    tampered.length === 2 && tampered.every((p) => p.decision === "COLD_START_FALLBACK" && p.selectedArtifactDigestSha256 === null && p.failClosed) && m1.allFaultProbesFailClosed,
    tampered.map((p) => `${p.probeId}=${p.decision}/${p.reason}`).join(" ") + ` allFaultProbesFailClosed=${m1.allFaultProbesFailClosed}`,
  );

  // WF9: honesty boundaries + banned terms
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
    m1.honestyFooter === M270_HONESTY_FOOTER;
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
  record("WF9", honestyOk && hits.length === 0, `honesty boundaries and footer verified=${honestyOk}; banned-term, any and protected-path hits=${hits.length}${hits.length ? " (" + hits.join(", ") + ")" : ""}`);

  // WF10: deterministic manifest digest and additive-only status
  const statusOut = execSync("git status --porcelain -uall", { cwd: repoRoot, encoding: "utf8" });
  const allowed = new Set([...NEW_FILES, "tsconfig.tsbuildinfo"]);
  const unexpected = statusOut
    .split("\n")
    .filter((l) => l.trim().length > 0)
    .map((l) => l.slice(3).trim())
    .filter((p) => !allowed.has(p));
  const deterministic =
    sha64.test(m1.fingerprintManifestSha256) &&
    m1.fingerprintManifestSha256 === m2.fingerprintManifestSha256 &&
    verifyWorkloadFingerprintingManifestSeal(m1) &&
    verifyWorkloadFingerprintingManifestSeal(m2);
  record(
    "WF10",
    deterministic && unexpected.length === 0,
    `deterministic=${deterministic} fingerprintManifestSha256=${m1.fingerprintManifestSha256} unexpectedPaths=${unexpected.length}${unexpected.length ? " (" + unexpected.join(", ") + ")" : ""}`,
  );

  const passed = results.filter((r) => r.passed).length;
  console.log(`\nM270 Verification Summary: ${passed}/${results.length} PASS`);
  console.log(`fingerprintManifestSha256=${m1.fingerprintManifestSha256}`);
  if (passed !== results.length) process.exit(1);
}

try {
  main();
} catch (err) {
  console.error("M270 check script failed:", err);
  process.exit(1);
}
