/**
 * M279 verification suite (DR1-DR10): Interactive Dry-Run Optimizer & Before/After VC Estimator.
 */
import { execSync } from "node:child_process";
import {
  CANONICAL_BUDGET_TIERS,
  EXPECTED_M269_CALIBRATION_ENVELOPE_MANIFEST_SHA256,
  EXPECTED_M270_FINGERPRINT_MANIFEST_SHA256,
  EXPECTED_M271_CONTROLLER_MANIFEST_SHA256,
  M279_HONESTY_FOOTER,
  runCanonicalDryRunEstimatorSuite,
  runDryRunVcEstimator,
  verifyDryRunEstimatorManifestSeal,
  verifyDryRunRecordSeal,
  type DryRunRecord,
} from "../src/lib/compute-loop/dry-run-vc-estimator";
import {
  EXPECTED_M253_HARNESS_MANIFEST_SHA256,
  EXPECTED_M263_BASELINE_MANIFEST_SHA256,
} from "../src/lib/self-advancement/monotone-search-self-controller";
import {
  NATIVE_ENVELOPE_ID,
  SCALED_ENVELOPE_ID,
  buildReferenceEnvelopeCalibration,
} from "../src/lib/self-advancement/reference-envelope-calibration";
import { WORKLOAD_CLASSES } from "../src/lib/production-execution/recursive-cost-harness";

interface CheckResult {
  readonly id: string;
  readonly passed: boolean;
  readonly detail: string;
}

const results: CheckResult[] = [];

function record(id: string, passed: boolean, detail: string): void {
  results.push({ id, passed, detail });
  console.log("[" + (passed ? "PASS" : "FAIL") + "] " + id + ": " + detail);
}

const NEW_FILES = ["src/lib/compute-loop/dry-run-vc-estimator.ts", "scripts/check-m279-dry-run-vc-estimator.ts"];
const sha64 = /^[0-9a-f]{64}$/;

function gitLines(cmd: string): string[] {
  try {
    return execSync(cmd, { encoding: "utf8" }).split("\n").map((l) => l.trim()).filter((l) => l.length > 0);
  } catch {
    return [];
  }
}

function main(): void {
  const m1 = runCanonicalDryRunEstimatorSuite().manifest;
  const m2 = runCanonicalDryRunEstimatorSuite().manifest;
  const allRecords: readonly DryRunRecord[] = [...m1.records, ...m1.envelopeViewVariants];

  // DR1: upstream anchoring and seal integrity
  const u = m1.upstream;
  const changed = [
    ...gitLines("git diff --name-only origin/main"),
    ...gitLines("git diff --name-only --cached origin/main"),
    ...gitLines("git ls-files --others --exclude-standard"),
  ];
  const unexpected = [...new Set(changed)].filter((p) => !NEW_FILES.includes(p) && p !== "tsconfig.tsbuildinfo");
  record(
    "DR1",
    u.allUpstreamSealsVerified &&
      u.m253HarnessManifestSha256 === EXPECTED_M253_HARNESS_MANIFEST_SHA256 &&
      u.m263BaselineManifestSha256 === EXPECTED_M263_BASELINE_MANIFEST_SHA256 &&
      u.m269CalibrationEnvelopeManifestSha256 === EXPECTED_M269_CALIBRATION_ENVELOPE_MANIFEST_SHA256 &&
      u.m270FingerprintManifestSha256 === EXPECTED_M270_FINGERPRINT_MANIFEST_SHA256 &&
      u.m271ControllerManifestSha256 === EXPECTED_M271_CONTROLLER_MANIFEST_SHA256 &&
      u.m263BaselineRecordSealsVerified === 4 &&
      verifyDryRunEstimatorManifestSeal(m1) &&
      unexpected.length === 0,
    "m253=" + u.m253HarnessManifestSha256.slice(0, 12) +
      " m263=" + u.m263BaselineManifestSha256.slice(0, 12) +
      " m269=" + u.m269CalibrationEnvelopeManifestSha256.slice(0, 12) +
      " m270=" + u.m270FingerprintManifestSha256.slice(0, 12) +
      " m271=" + u.m271ControllerManifestSha256.slice(0, 12) +
      " seals=" + u.allUpstreamSealsVerified +
      " manifestSeal=" + verifyDryRunEstimatorManifestSeal(m1) +
      " unexpectedPaths=" + unexpected.length + (unexpected.length ? " (" + unexpected.join(", ") + ")" : ""),
  );

  // DR2: 4 classes x 3 tiers clean, exact, vcGainRatio >= 1
  const dr2 =
    m1.recordCount === WORKLOAD_CLASSES.length * CANONICAL_BUDGET_TIERS.length &&
    WORKLOAD_CLASSES.every((c) => CANONICAL_BUDGET_TIERS.every((b) => m1.records.some((r) => r.workloadClass === c && r.budgetUnits === b))) &&
    allRecords.every(
      (r) =>
        r.exactnessVerified === true &&
        r.vcGainRatio >= 1.0 &&
        r.budgetRespected &&
        r.monotoneNonRegression &&
        r.cpuGateVerdict.passed &&
        r.substrate === "CPU_LIVE" &&
        r.m263Anchor.beforeMatchesM263BaselineJ,
    ) &&
    m1.budget4ReproducesM253Optimized;
  record(
    "DR2",
    dr2,
    "records=" + m1.recordCount + " allExact=" + m1.allRecordsExact + " cpuGatePassed=" + m1.allRecordsCpuGatePassed +
      " beforeMatchesM263=" + m1.allBeforeMatchM263Baseline + " budget4ReproducesM253Optimized=" + m1.budget4ReproducesM253Optimized,
  );

  // DR3: budget monotonicity
  record(
    "DR3",
    m1.budgetMonotonicityHeld && m1.budgetMonotonicity.length === 4,
    m1.budgetMonotonicity
      .map((p) => p.workloadClass + " before=" + p.beforeJ + " " + p.tiers.map((t) => "b" + t.budgetUnits + "->" + t.afterJ + "/g" + t.vcGainRatio).join(" ") + " held=" + p.held)
      .join(" | "),
  );

  // DR4: dual-envelope labels match M269, no cross-envelope comparison
  const m269 = buildReferenceEnvelopeCalibration();
  const dr4 = allRecords.every((r) => {
    const c = m269.classes.find((x) => x.classId === r.workloadClass);
    if (!c) return false;
    const d = r.dualEnvelopeContext;
    if (d.crossEnvelopeComparisonAllowed !== false || d.m269RecordSha256 !== c.recordSha256) return false;
    const view = r.request.envelopeView;
    const wantScaled = view === "BOTH_LABELED" || view === SCALED_ENVELOPE_ID;
    const wantNative = view === "BOTH_LABELED" || view === NATIVE_ENVELOPE_ID;
    if (wantScaled !== (d.scaledEnvelope !== null) || wantNative !== (d.nativeEnvelope !== null)) return false;
    if (d.scaledEnvelope) {
      const s = d.scaledEnvelope;
      if (
        s.envelopeId !== SCALED_ENVELOPE_ID ||
        s.publishedBy !== "M263" ||
        s.envelopeCostUnits !== c.scaledEnvelope.envelopeCostUnits ||
        s.m269PublishedRelativeVC !== c.scaledEnvelope.publishedRelativeVC ||
        s.m269ImpliedRelativeVC !== c.scaledEnvelope.impliedRelativeVC
      ) return false;
    }
    if (d.nativeEnvelope) {
      const n = d.nativeEnvelope;
      if (
        n.envelopeId !== NATIVE_ENVELOPE_ID ||
        n.publishedBy !== "M267" ||
        n.envelopeCostUnits !== c.nativeEnvelope.envelopeCostUnits ||
        n.m269PublishedRelativeVC !== c.nativeEnvelope.publishedRelativeVC ||
        n.m269ImpliedRelativeVC !== c.nativeEnvelope.impliedRelativeVC
      ) return false;
    }
    return d.envelopeConversionFactor === c.envelopeConversionFactor;
  });
  const viewsSeen = new Set(allRecords.map((r) => r.request.envelopeView));
  record(
    "DR4",
    dr4 && viewsSeen.size === 3 && m269.canonicalConvention.crossEnvelopeComparisonAllowed === false,
    "envelopeViews=" + [...viewsSeen].join(",") + " labelsMatchM269=" + dr4 + " crossEnvelopeComparisonAllowed=false",
  );

  // DR5: Virtual Silicon evidence flags
  const withVs = allRecords.filter((r) => r.virtualSiliconEvidence !== null);
  const dr5 =
    withVs.length > 0 &&
    withVs.every((r) => {
      const v = r.virtualSiliconEvidence;
      return (
        v !== null &&
        v.mode === "SIMULATION_ONLY" &&
        v.evidenceOnly === true &&
        v.canOverrideCpuGate === false &&
        v.physicalHardwareMeasurement === false &&
        v.includedInCpuGateVerdict === false &&
        r.cpuGateVerdict.virtualSiliconConsulted === false
      );
    }) &&
    m1.virtualSiliconOptionalEvidence.cpuGateVerdictIndependentOfVirtualSilicon &&
    m1.virtualSiliconOptionalEvidence.omittedRecordCount >= 1;
  record("DR5", dr5, JSON.stringify(m1.virtualSiliconOptionalEvidence));

  // DR6: exactness disabled and invalid budget probes
  const p6 = m1.faultProbes.filter((p) => p.probeId.startsWith("P1") || p.probeId.startsWith("P2"));
  record(
    "DR6",
    p6.length === 8 && p6.every((p) => p.passed),
    p6.map((p) => p.probeId + "=" + p.actualCode).join(" "),
  );

  // DR7: unknown class, CPU-gate override, measured savings probes
  const p7 = m1.faultProbes.filter((p) => p.probeId.startsWith("P3") || p.probeId.startsWith("P4") || p.probeId.startsWith("P5"));
  const controls = [
    runDryRunVcEstimator({ workloadClass: "llm-inference-runtime", budgetUnits: 1, includeVirtualSiliconEvidence: false, envelopeView: NATIVE_ENVELOPE_ID, requireExactnessGate: true }),
    runDryRunVcEstimator({ workloadClass: "matrix-mult", budgetUnits: 40, includeVirtualSiliconEvidence: true, envelopeView: "BOTH_LABELED", requireExactnessGate: true, canOverrideCpuGate: false, claimMeasuredCustomerSavings: false }),
  ];
  record(
    "DR7",
    p7.length === 6 && p7.every((p) => p.passed) && m1.allFaultProbesFailClosed && controls.every((c) => c.ok),
    p7.map((p) => p.probeId + "=" + p.actualCode).join(" ") + " allProbes=" + m1.faultProbes.length + " validControlsAccepted=" + controls.filter((c) => c.ok).length + "/2",
  );

  // DR8: record seals
  const sealsOk = allRecords.every((r) => sha64.test(r.dryRunRecordSha256) && verifyDryRunRecordSeal(r));
  const sealsRepeat = [...m2.records, ...m2.envelopeViewVariants].every(
    (r, i) => r.dryRunRecordSha256 === allRecords[i].dryRunRecordSha256,
  );
  const tampered = { ...allRecords[0], afterJ: allRecords[0].afterJ - 1 };
  record(
    "DR8",
    sealsOk && sealsRepeat && !verifyDryRunRecordSeal(tampered) && new Set(allRecords.map((r) => r.dryRunRecordSha256)).size === allRecords.length,
    "records=" + allRecords.length + " sealsValid=" + sealsOk + " repeatIdentical=" + sealsRepeat + " tamperDetected=" + !verifyDryRunRecordSeal(tampered),
  );

  // DR9: honesty boundaries
  const h = m1.honestyPosture;
  const expectedFooter =
    'CPU is the sole live customer execution substrate · GPU/TPU NOT_AVAILABLE · Virtual Silicon SIMULATION_ONLY · 4D-SCP STUB_ONLY · Physical chip NOT_ESTABLISHED · Acquisition gate LOCKED (0 of 5) · Physical board remains "needs real board".';
  const dr9 =
    h.substrateStatus === "CPU_LIVE" &&
    h.gpuTpuStatus === "NOT_AVAILABLE" &&
    h.virtualSiliconMode === "SIMULATION_ONLY" &&
    h.evidenceOnly === true &&
    h.canOverrideCpuGate === false &&
    h.customerSavingsStatus === "UNMEASURED_UNTIL_CUSTOMER_RUN" &&
    h.claimedAchievedSavings === false &&
    h.physicalBoardStatus === "needs real board" &&
    h.acquisitionGate === "LOCKED (0 of 5)" &&
    M279_HONESTY_FOOTER === expectedFooter &&
    m1.honestyFooter === expectedFooter &&
    allRecords.every(
      (r) =>
        r.customerSavingsStatus === "UNMEASURED_UNTIL_CUSTOMER_RUN" &&
        r.claimedAchievedSavings === false &&
        r.estimateKind === "LOCAL_CPU_LIVE_DRY_RUN_ESTIMATE_NOT_CUSTOMER_MEASUREMENT" &&
        r.fingerprintRouting.claimedTransferLift === null,
    );
  record("DR9", dr9, "honesty=" + JSON.stringify(h));

  // DR10: determinism
  const tamperedManifest = { ...m1, recordCount: m1.recordCount + 1 };
  record(
    "DR10",
    sha64.test(m1.dryRunEstimatorManifestSha256) &&
      m1.dryRunEstimatorManifestSha256 === m2.dryRunEstimatorManifestSha256 &&
      verifyDryRunEstimatorManifestSeal(m2) &&
      !verifyDryRunEstimatorManifestSeal(tamperedManifest),
    "run1=" + m1.dryRunEstimatorManifestSha256 + " run2=" + m2.dryRunEstimatorManifestSha256,
  );

  const passed = results.filter((r) => r.passed).length;
  console.log("DR checks passed: " + passed + "/" + results.length);
  console.log("dryRunEstimatorManifestSha256=" + m1.dryRunEstimatorManifestSha256);
  if (passed !== results.length) process.exit(1);
}

main();
