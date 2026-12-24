/**
 * M269 Verification Suite (RE1-RE10):
 * Unified Reference-Envelope Calibration Fix (Dual-Envelope Comparative Metric).
 */

import fs from "node:fs";
import path from "node:path";
import { execSync } from "node:child_process";
import {
  EXPECTED_M263_BASELINE_MANIFEST_SHA256,
  EXPECTED_M267_EVIDENCE_PACK_SHA256,
  M269_HONESTY_FOOTER,
  NATIVE_ENVELOPE_ID,
  SCALED_ENVELOPE_ID,
  buildReferenceEnvelopeCalibration,
  verifyReferenceEnvelopeCalibrationSeal,
} from "../src/lib/self-advancement/reference-envelope-calibration";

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
  "src/lib/self-advancement/reference-envelope-calibration.ts",
  "scripts/check-m269-reference-envelope-calibration.ts",
];

function main(): void {
  const repoRoot = process.cwd();
  const m1 = buildReferenceEnvelopeCalibration();
  const m2 = buildReferenceEnvelopeCalibration();
  const sha64 = /^[0-9a-f]{64}$/;

  record(
    "RE1",
    m1.upstream.m263BaselineManifestSha256 === EXPECTED_M263_BASELINE_MANIFEST_SHA256 &&
      m1.upstream.m263BaselineManifestSealVerified,
    `M263 baselineManifestSha256=${m1.upstream.m263BaselineManifestSha256} sealVerified=${m1.upstream.m263BaselineManifestSealVerified}`,
  );

  record(
    "RE2",
    m1.upstream.m267EvidencePackSha256 === EXPECTED_M267_EVIDENCE_PACK_SHA256 &&
      m1.upstream.m267EvidencePackVerified,
    `M267 evidencePackSha256=${m1.upstream.m267EvidencePackSha256} verified=${m1.upstream.m267EvidencePackVerified}`,
  );

  record(
    "RE3",
    m1.classCount === 4 &&
      m1.aggregate.allSameUnderlyingCpuLiveRun &&
      m1.upstream.upstreamAnchorsConsistent &&
      m1.classes.every((c) => c.exactnessVerified),
    `classes=${m1.classCount} sameUnderlyingCpuLiveRun=${m1.aggregate.allSameUnderlyingCpuLiveRun} anchorsConsistent=${m1.upstream.upstreamAnchorsConsistent}`,
  );

  const envOk =
    m1.envelopes.length === 2 &&
    m1.envelopes[0].envelopeId === SCALED_ENVELOPE_ID &&
    m1.envelopes[1].envelopeId === NATIVE_ENVELOPE_ID &&
    m1.classes.every(
      (c) => c.scaledEnvelope.envelopeId === SCALED_ENVELOPE_ID && c.nativeEnvelope.envelopeId === NATIVE_ENVELOPE_ID,
    );
  record(
    "RE4",
    envOk &&
      m1.aggregate.meanScaledEnvelopeRelativeVC === 0.370225 &&
      m1.aggregate.meanNativeEnvelopeRelativeVC === 10.165441,
    `envelopes named=${envOk} meanScaled=${m1.aggregate.meanScaledEnvelopeRelativeVC} meanNative=${m1.aggregate.meanNativeEnvelopeRelativeVC}`,
  );

  const bridgeDetail = m1.classes
    .map((c) => `${c.classId}:factor=${c.envelopeConversionFactor}/bridge=${c.algebraicBridgeFactor}`)
    .join(" ");
  record("RE5", m1.aggregate.allBridgeConsistent, `algebraic bridge ${bridgeDetail}`);

  const reconDetail = m1.classes
    .map(
      (c) =>
        `${c.classId}:scaled=${c.scaledEnvelope.publishedRelativeVC}(dev ${c.scaledEnvelope.publishedRoundingDeviation}) native=${c.nativeEnvelope.publishedRelativeVC}(dev ${c.nativeEnvelope.publishedRoundingDeviation}) ratio=${c.publishedRelativeVcRatio}`,
    )
    .join(" | ");
  record(
    "RE6",
    m1.aggregate.allPublishedValuesReplayedExactly && m1.aggregate.allImpliedRatiosConsistent,
    `replayedExactly=${m1.aggregate.allPublishedValuesReplayedExactly} impliedRatiosConsistent=${m1.aggregate.allImpliedRatiosConsistent} ${reconDetail}`,
  );

  const probes = m1.denominatorMisuseProbes;
  const rejected = probes.cases.filter((c) => !c.verdict.accepted).length;
  record(
    "RE7",
    probes.allBehavedAsExpected && probes.cases.length === 9 && rejected === 7,
    `probes=${probes.cases.length} rejected=${rejected} ${probes.cases.map((c) => `${c.label}=${c.verdict.accepted ? "ACCEPTED" : "REJECTED:" + c.verdict.rejectionReasons.join("+")}`).join(" ; ")}`,
  );

  const hp = m1.honestyPosture;
  const honestyOk =
    hp.executionSubstrate === "CPU_LIVE" &&
    hp.gpuTpuStatus === "NOT_AVAILABLE" &&
    hp.virtualSiliconMode === "SIMULATION_ONLY" &&
    m1.virtualSiliconEvidence.evidenceOnly === true &&
    m1.virtualSiliconEvidence.canOverrideCpuGate === false &&
    hp.customerSavingsStatus === "UNMEASURED_UNTIL_CUSTOMER_RUN" &&
    hp.claimedAchievedSavings === false &&
    hp.physicalBoardStatus === "needs real board" &&
    m1.honestyFooter === M269_HONESTY_FOOTER &&
    m1.canonicalConvention.crossEnvelopeComparisonAllowed === false;
  record("RE8", honestyOk, "honesty boundaries, dual-envelope convention and footer verified");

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
  record("RE9", hits.length === 0, `banned-term, any and protected-path hits=${hits.length}${hits.length ? " (" + hits.join(", ") + ")" : ""}`);

  const statusOut = execSync("git status --porcelain -uall", { cwd: repoRoot, encoding: "utf8" });
  const allowed = new Set([...NEW_FILES, "tsconfig.tsbuildinfo"]);
  const unexpected = statusOut
    .split("\n")
    .filter((l) => l.trim().length > 0)
    .map((l) => l.slice(3).trim())
    .filter((p) => !allowed.has(p));
  const deterministic =
    sha64.test(m1.calibrationEnvelopeManifestSha256) &&
    m1.calibrationEnvelopeManifestSha256 === m2.calibrationEnvelopeManifestSha256 &&
    verifyReferenceEnvelopeCalibrationSeal(m1) &&
    verifyReferenceEnvelopeCalibrationSeal(m2);
  record(
    "RE10",
    deterministic && unexpected.length === 0,
    `deterministic=${deterministic} calibrationEnvelopeManifestSha256=${m1.calibrationEnvelopeManifestSha256} unexpectedPaths=${unexpected.length}${unexpected.length ? " (" + unexpected.join(", ") + ")" : ""}`,
  );

  const passed = results.filter((r) => r.passed).length;
  console.log(`\nM269 Verification Summary: ${passed}/${results.length} PASS`);
  console.log(`calibrationEnvelopeManifestSha256=${m1.calibrationEnvelopeManifestSha256}`);
  console.log(
    `aggregate meanScaled=${m1.aggregate.meanScaledEnvelopeRelativeVC} meanNative=${m1.aggregate.meanNativeEnvelopeRelativeVC} meanFactor=${m1.aggregate.meanEnvelopeConversionFactor} ratioOfMeans=${m1.aggregate.ratioOfMeans}`,
  );
  if (passed !== results.length) process.exit(1);
}

try {
  main();
} catch (err) {
  console.error("M269 check script failed:", err);
  process.exit(1);
}
