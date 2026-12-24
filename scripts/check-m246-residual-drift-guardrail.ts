/**
 * M246 verification suite (D1-D10): multi-workload drift and fail-closed calibration guardrail.
 *
 *   D1:  Contract, milestone, six canonical presets, three drift stress levels, fail-closed inputs
 *   D2:  Deterministic replay: identical driftGuardrailSha256 across repeated invocations
 *   D3:  Nominal (stress 0): NOMINAL_CALIBRATED, no fallback, calibrated route, finite, coverage >= 0.85
 *   D4:  Moderate OOD shift (stress 1): degraded RMSE, coverage drop, z-score rise, rule-based verdict
 *   D5:  Severe OOD drift (stress 2): fail-closed fallback with explicit reason codes on every preset
 *   D6:  Monotonic stress sensitivity: RMSE and drift z-score non-decreasing over 0 -> 1 -> 2
 *   D7:  Live grounding: M233 held-out gate, M234 connected warped graphs, M237 disjoint validation
 *   D8:  Dual-lane non-mixing and CPU_LIVE gate non-override invariant with negative proof
 *   D9:  Canonical anchor digest pinning (archive root, portable model ref)
 *   D10: Honesty boundary manifest + banned-term / any scan of the new files
 */
import { readFileSync } from "node:fs";
import { join } from "node:path";
import {
  CANONICAL_ARCHIVE_ROOT_DIGEST,
  CANONICAL_PORTABLE_MODEL_REF_DIGEST,
  DEFAULT_DRIFT_GUARDRAIL_THRESHOLDS,
  DRIFT_STRESS_LEVELS,
  RESIDUAL_DRIFT_GUARDRAIL_CONTRACT,
  ResidualDriftGuardrailError,
  evaluateResidualDriftGuardrail,
  type DriftStressEvaluation,
  type ResidualDriftGuardrailReport,
} from "../src/lib/multiscale-virtual-chip/residual-drift-guardrail";
import { WORKLOAD_PRESET_IDS } from "../src/lib/multiscale-virtual-chip/residual-virtual-chip-manifest";

const ROOT = join(__dirname, "..");
const NEW_FILES = [
  "src/lib/multiscale-virtual-chip/residual-drift-guardrail.ts",
  "scripts/check-m246-residual-drift-guardrail.ts",
];

let passed = 0;
let failed = 0;
function check(id: string, ok: boolean, detail: string): void {
  if (ok) passed += 1;
  else failed += 1;
  console.log((ok ? "PASS " : "FAIL ") + id + " " + detail);
}

function rejects(options: { workload?: string; driftStress?: number }, code: string): boolean {
  try {
    evaluateResidualDriftGuardrail(options);
    return false;
  } catch (err) {
    return err instanceof ResidualDriftGuardrailError && err.code === code;
  }
}

function at(report: ResidualDriftGuardrailReport, workload: string, stress: number): DriftStressEvaluation {
  const curve = report.multiWorkloadCurves.find((c) => c.workloadId === workload);
  const e = curve?.evaluations[stress];
  if (!e) throw new Error("MISSING_EVALUATION:" + workload + ":" + String(stress));
  return e;
}

function fmt(e: DriftStressEvaluation): string {
  return (
    e.workloadId +
    "@" +
    String(e.stress) +
    " rmse=" +
    e.stressedHeldOutRmseCalibrated.toFixed(4) +
    " cov=" +
    e.epistemicBandCoverage.toFixed(3) +
    " z=" +
    e.driftZScore.toFixed(3) +
    " " +
    e.verdict +
    (e.reasonCodes.length > 0 ? "[" + e.reasonCodes.join("+") + "]" : "")
  );
}

function main(): void {
  const first = evaluateResidualDriftGuardrail();
  const second = evaluateResidualDriftGuardrail();
  const presets = [...WORKLOAD_PRESET_IDS];
  const t = DEFAULT_DRIFT_GUARDRAIL_THRESHOLDS;

  // D1
  {
    const unknownRejected = ["nope", "", "Default", "gpu-dense"].every((w) =>
      rejects({ workload: w }, "UNKNOWN_WORKLOAD_PRESET"),
    );
    const stressRejected = [3, -1, 0.5, 1.5, Number.NaN, Number.POSITIVE_INFINITY].every((s) =>
      rejects({ driftStress: s }, "INVALID_DRIFT_STRESS"),
    );
    const everySelectionResolves = presets.every((w) =>
      DRIFT_STRESS_LEVELS.every((s) => {
        const r = evaluateResidualDriftGuardrail({ workload: w, driftStress: s });
        return r.workload === w && r.driftStress === s && r.selected.workloadId === w && r.selected.stress === s;
      }),
    );
    check(
      "D1",
      first.contract === RESIDUAL_DRIFT_GUARDRAIL_CONTRACT &&
        first.milestone === "M246" &&
        first.firstVertical === "COMPUTE_SILICON" &&
        presets.length === 6 &&
        first.allowedWorkloads.length === 6 &&
        first.allowedDriftStress.join(",") === "0,1,2" &&
        first.workload === "default" &&
        first.driftStress === 0 &&
        unknownRejected &&
        stressRejected &&
        everySelectionResolves,
      "contract=" +
        first.contract +
        " presets=" +
        presets.join(",") +
        " unknownPresetRejected=" +
        String(unknownRejected) +
        " invalidStressRejected=" +
        String(stressRejected) +
        " allSelectionsResolve=" +
        String(everySelectionResolves),
    );
  }

  // D2
  {
    const curvesIdentical =
      JSON.stringify(first.multiWorkloadCurves) === JSON.stringify(second.multiWorkloadCurves);
    check(
      "D2",
      /^[0-9a-f]{64}$/.test(first.driftGuardrailSha256) &&
        first.driftGuardrailSha256 === second.driftGuardrailSha256 &&
        curvesIdentical,
      "driftGuardrailSha256=" + first.driftGuardrailSha256 + " replayMatch=" + String(first.driftGuardrailSha256 === second.driftGuardrailSha256),
    );
  }

  // D3
  {
    const nominal = presets.map((w) => at(first, w, 0));
    const ok = nominal.every(
      (e) =>
        e.verdict === "NOMINAL_CALIBRATED" &&
        e.fallbackTriggered === false &&
        e.activeRoute === "CALIBRATED_RESIDUAL_VIRTUAL_CHIP" &&
        e.finite &&
        Number.isFinite(e.stressedHeldOutRmseCalibrated) &&
        Number.isFinite(e.driftZScore) &&
        e.epistemicBandCoverage >= t.nominalMinCoverage &&
        e.reasonCodes.length === 0,
    );
    check(
      "D3",
      ok && first.verdict === "NOMINAL_CALIBRATED" && first.fallbackTriggered === false,
      "minCoverageThreshold=" + String(t.nominalMinCoverage) + " | " + nominal.map(fmt).join(" ; "),
    );
  }

  // D4
  {
    const moderate = presets.map((w) => at(first, w, 1));
    const ok = moderate.every((e, i) => {
      const n = at(first, presets[i], 0);
      const degraded = e.stressedHeldOutRmseCalibrated > n.stressedHeldOutRmseCalibrated;
      const coverageDropped = e.epistemicBandCoverage < n.epistemicBandCoverage;
      const zRose = e.driftZScore > n.driftZScore;
      const widened = e.epistemicIntervalWidth > n.epistemicIntervalWidth;
      const verdictOk =
        (e.verdict === "CAUTION_MONITORING" && e.fallbackTriggered === false) ||
        (e.verdict === "FALLBACK_TO_UNWARPED_BASELINE" && e.fallbackTriggered === true);
      const ruleConsistent =
        e.verdict === "FALLBACK_TO_UNWARPED_BASELINE"
          ? e.reasonCodes.some((c) =>
              ["RMSE_THRESHOLD_EXCEEDED", "EPISTEMIC_COVERAGE_DROP", "DRIFT_ZSCORE_EXCEEDED"].includes(c),
            )
          : e.reasonCodes.length > 0;
      return degraded && coverageDropped && zRose && widened && verdictOk && ruleConsistent && e.sensitivityDeltaRmse > 0;
    });
    const verdicts = new Set(moderate.map((e) => e.verdict));
    check(
      "D4",
      ok,
      "moderateVerdicts=" +
        [...verdicts].join(",") +
        " | " +
        moderate.map(fmt).join(" ; "),
    );
  }

  // D5
  {
    const severe = presets.map((w) => at(first, w, 2));
    const ok = severe.every(
      (e) =>
        e.verdict === "FALLBACK_TO_UNWARPED_BASELINE" &&
        e.fallbackTriggered === true &&
        e.activeRoute === "UNWARPED_BASELINE_SIMULATION" &&
        e.reasonCodes.includes("RMSE_THRESHOLD_EXCEEDED") &&
        e.reasonCodes.includes("EPISTEMIC_COVERAGE_DROP") &&
        e.reasonCodes.includes("DRIFT_ZSCORE_EXCEEDED"),
    );
    const explicit = evaluateResidualDriftGuardrail({ workload: "serial-small", driftStress: 2 });
    check(
      "D5",
      ok &&
        explicit.verdict === "FALLBACK_TO_UNWARPED_BASELINE" &&
        explicit.fallbackTriggered === true &&
        explicit.activeRoute === "UNWARPED_BASELINE_SIMULATION",
      severe.map(fmt).join(" ; "),
    );
  }

  // D6
  {
    const m = first.monotonicity;
    const curvesOk = first.multiWorkloadCurves.every((c) => {
      const [a, b, d] = c.evaluations;
      return (
        a.stressedHeldOutRmseCalibrated <= b.stressedHeldOutRmseCalibrated &&
        b.stressedHeldOutRmseCalibrated <= d.stressedHeldOutRmseCalibrated &&
        a.driftZScore <= b.driftZScore &&
        b.driftZScore <= d.driftZScore
      );
    });
    check(
      "D6",
      curvesOk && m.allPresetsRmseMonotonic && m.allPresetsZScoreMonotonic && first.multiWorkloadCurves.length === 6,
      "rmse/z curves " +
        first.multiWorkloadCurves
          .map(
            (c) =>
              c.workloadId +
              " rmse[" +
              c.evaluations.map((e) => e.stressedHeldOutRmseCalibrated.toFixed(4)).join("<=") +
              "] z[" +
              c.evaluations.map((e) => e.driftZScore.toFixed(2)).join("<=") +
              "]",
          )
          .join(" ; "),
    );
  }

  // D7
  {
    const b = first.liveBaseline;
    check(
      "D7",
      b.m233.heldOutGateVerdict === "PASS" &&
        b.m233.disjoint &&
        b.m234.allGraphsConnected &&
        b.m234.graphsChecked === 12 &&
        b.m237.verdict === "PASS" &&
        b.m237.disjoint &&
        b.heldOutView.disjointFromTraining &&
        b.calibrationBand.halfWidth > 0,
      "m233=" +
        b.m233.heldOutGateVerdict +
        " m233A=" +
        b.m233.riskAdjustedRelativeAdvantageA.toFixed(4) +
        " m234 connected=" +
        String(b.m234.graphsConnected) +
        "/" +
        String(b.m234.graphsChecked) +
        " m237=" +
        b.m237.verdict +
        " m237A=" +
        b.m237.riskAdjustedRelativeAdvantageA.toFixed(4) +
        " heldOutViewDisjoint=" +
        String(b.heldOutView.disjointFromTraining) +
        " bandHalfWidth=" +
        b.calibrationBand.halfWidth.toFixed(4),
    );
  }

  // D8
  {
    const d = first.dualLane;
    check(
      "D8",
      d.ok &&
        first.mode === "SIMULATION_ONLY" &&
        first.evidenceOnly === true &&
        first.mixedIntoCpuLiveMetrics === false &&
        first.gateNonOverrideInvariant === true &&
        d.lane1SubstrateMode === "CPU_LIVE" &&
        d.lane2SubstrateMode === "SIMULATION_ONLY" &&
        d.mixedIntoCpuLiveMetrics === false &&
        d.gateNonOverrideInvariant === true &&
        d.nonMixingGuardPassed &&
        d.negativeProof.failingGateRemainsFail &&
        d.negativeProof.tamperedOverrideRejected,
      "mode=" +
        first.mode +
        " evidenceOnly=" +
        String(first.evidenceOnly) +
        " mixed=" +
        String(first.mixedIntoCpuLiveMetrics) +
        " gateNonOverride=" +
        String(first.gateNonOverrideInvariant) +
        " lane1=" +
        d.lane1SubstrateMode +
        " lane2=" +
        d.lane2SubstrateMode +
        " negativeProof failingLane1=" +
        d.negativeProof.failingLane1Gate +
        " combined=" +
        d.negativeProof.combinedVerdict +
        " tamperOverrideRejected=" +
        String(d.negativeProof.tamperedOverrideRejected),
    );
  }

  // D9
  {
    const a = first.anchors;
    check(
      "D9",
      a.ok &&
        a.archiveRootDigest === CANONICAL_ARCHIVE_ROOT_DIGEST &&
        a.portableModelRefDigest === CANONICAL_PORTABLE_MODEL_REF_DIGEST,
      "archiveRootDigest=" + a.archiveRootDigest + " portableModelRefDigest=" + a.portableModelRefDigest,
    );
  }

  // D10
  {
    const h = first.honesty;
    const banned = [
      new RegExp("\\b" + "la" + "yer" + "\\b", "i"),
      new RegExp("diag" + "nos", "i"),
      new RegExp("\\b" + "pati" + "ents?" + "\\b", "i"),
      new RegExp(":\\s*" + "an" + "y" + "\\b"),
      new RegExp("\\bas " + "an" + "y" + "\\b"),
      new RegExp("<" + "an" + "y" + ">"),
    ];
    let hits = 0;
    for (const f of NEW_FILES) {
      const text = readFileSync(join(ROOT, f), "utf8");
      for (const re of banned) if (re.test(text)) hits += 1;
    }
    const honestyOk =
      h.mode === "SIMULATION_ONLY" &&
      h.evidenceOnly === true &&
      h.liveCustomerExecutionSubstrate === "CPU_LIVE" &&
      h.cpuSoleLiveCustomerSubstrate === true &&
      h.gpuTpu === "NOT_AVAILABLE" &&
      h.virtualSilicon === "SIMULATION_ONLY" &&
      h.scp4d === "STUB_ONLY" &&
      h.physicalChip === "NOT_ESTABLISHED" &&
      h.acquisitionGate === "LOCKED (0 of 5)" &&
      h.physicalBoard === "needs real board" &&
      h.measuredHardwareAdvantageClaimed === false &&
      h.mixedIntoCpuLiveMetrics === false &&
      h.gateNonOverrideInvariant === true;
    check("D10", honestyOk && hits === 0, "honesty manifest intact, banned-term/any hits " + String(hits));
  }

  console.log("M246 driftGuardrailSha256=" + first.driftGuardrailSha256);
  console.log("M246 RESULT: " + String(passed) + "/" + String(passed + failed) + " PASS");
  if (failed > 0) process.exit(1);
}

main();
