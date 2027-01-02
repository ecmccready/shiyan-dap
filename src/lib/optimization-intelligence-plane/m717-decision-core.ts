/**
 * M717 Billed Prebuilt Specialist Artifacts + Decide-Before-Compile Unified Decision Core
 * (ONE CODE PATH for dev AND held-out).
 *  - Prebuilt specialist binaries are compiled ONCE per class during training (717001xx) for this host CPU profile.
 *  - Every workload load-verifies the prebuilt binary live (host CPU profile check + ELF SHA-256) and bills
 *    amortizedBuildMs + loadVerifyMs honestly (pre-registered denominator = 100 workloads/class).
 *  - Zero runtime compilation on dev or held-out workloads.
 *  - Decide before compile: for GEMM, after the symmetric paired search probe, if probe advantage minus uncertainty
 *    (meanDiff - z * se) is below the guard-implied threshold (effNoiseFloorPct * projFree), fall back immediately
 *    to bestFreeCandidate with 0ms compile cost and 0ms confirm cost.
 *  - Fused decision path uses the proven M714 payback-aware controller with prebuilt artifact billing.
 *  - m711-engine.ts remains 100% byte-identical (M711 A/A calibration reused).
 */
import path from "node:path";
import type { BaselineArmId, CandidateSpec, MatrixWorkload } from "./m686-protocol";
import { readM711HostProfile, type M711HostProfile } from "./m711-levers";
import {
  exactWilcoxonHodgesLehmannCiV21,
  honestTotalCostBootstrapCi,
  measureM711InterleavedPairs,
  type M711PairedSearchSample,
} from "./m711-engine";
import {
  M714_SYMMETRIC_PROBE_OPTIONS,
  runM714SymmetricPairedSearchProbe,
  runM714UnifiedDecision,
  verifyM714ReusedCalibration,
  type M714CheapConfirmResult,
  type M714PaybackDecision,
  type M714UnifiedDecisionResult,
} from "./m714-decision-core";
import {
  evaluateM716BestFreeSkipPrior,
  type M716PreProbeDecision,
} from "./m716-decision-core";
import type {
  M717BestFreeSkipPrior,
  M717PrebuiltArtifactManifest,
  M717Regime,
  M717SpecialistClass,
} from "./m717-experience-store";
import {
  loadAndVerifyM717PrebuiltArtifact,
  m717CandidateSpec,
  m717SpecialistClassFor,
  type M717LoadedPrebuiltArtifact,
} from "./m717-levers";
import { M717_GEMM_PROBE_GATE, M717_PRE_PROBE_SKIP } from "./m717-protocol";

export {
  exactWilcoxonHodgesLehmannCiV21,
  honestTotalCostBootstrapCi,
  measureM711InterleavedPairs,
  M714_SYMMETRIC_PROBE_OPTIONS as M717_SYMMETRIC_PROBE_OPTIONS,
  runM714SymmetricPairedSearchProbe as runM717SymmetricPairedSearchProbe,
  verifyM714ReusedCalibration as verifyM717ReusedCalibration,
};

const r3 = (v: number) => Math.round(v * 1000) / 1000;
const r2 = (v: number) => Math.round(v * 100) / 100;

export interface M717GemmProbeGateResult {
  readonly applied: boolean;
  readonly passed: boolean;
  readonly probeMeanDiffMs: number;
  readonly probeStdErrMs: number;
  readonly advantageMinusUncertaintyMs: number;
  readonly guardPerJobMs: number;
  readonly effNoiseFloorPct: number;
  readonly reason: string;
}

export interface M717UnifiedDecisionResult {
  readonly action: "PRE_PROBE_SKIP" | M714UnifiedDecisionResult["action"];
  readonly preProbe: M716PreProbeDecision;
  readonly specialistClass: M717SpecialistClass;
  readonly artifact: M717LoadedPrebuiltArtifact | null;
  readonly billedAmortizedBuildMs: number;
  readonly billedLoadVerifyMs: number;
  readonly billedArtifactCoreMs: number;
  readonly fullUnamortizedBuildMs: number;
  readonly gemmProbeGate: M717GemmProbeGateResult;
  readonly paybackGate: M714PaybackDecision | null;
  readonly confirmation: M714CheapConfirmResult | null;
  readonly deployedCandidate: CandidateSpec;
  readonly deployedCandidateId: string;
  readonly searchedCandidateId: string;
  readonly keptFallback: boolean;
  readonly probeSearchSamplesMs: readonly number[];
  readonly probeSearchMedianMs: number;
  readonly verificationCoreMs: number;
  readonly totalOneTimeCoreMs: number;
  readonly candidateOnlyMedianCoreMs: number | null;
}

function medianOf(xs: readonly number[]): number {
  if (xs.length === 0) return 0;
  const s = [...xs].sort((a, b) => a - b);
  const mid = Math.floor(s.length / 2);
  return s.length % 2 === 1 ? s[mid]! : (s[mid - 1]! + s[mid]!) / 2;
}

export async function runM717UnifiedDecision(input: {
  readonly workload: MatrixWorkload;
  readonly bestFreeArm: BaselineArmId;
  readonly measuredBestFreeCoreMs: number;
  readonly bestFreeCandidate: CandidateSpec;
  readonly prebuiltManifest: M717PrebuiltArtifactManifest;
  readonly priors: Record<M717Regime, M717BestFreeSkipPrior>;
  readonly preProbeRoutingCoreMs: number;
  readonly host?: M711HostProfile;
  readonly noiseFloorPct: number;
  readonly workDir: string;
  readonly searchSeeds: readonly number[];
  readonly confirmSeed: number;
  readonly contextLabel: string;
  readonly rootDir?: string;
}): Promise<M717UnifiedDecisionResult> {
  const specialistClass = m717SpecialistClassFor(input.workload);
  const manifestEntry = input.prebuiltManifest.byClass[specialistClass];

  const preProbe = evaluateM716BestFreeSkipPrior({
    workload: input.workload,
    bestFreeArm: input.bestFreeArm,
    measuredBestFreeCoreMs: input.measuredBestFreeCoreMs,
    priors: input.priors,
    preProbeRoutingCoreMs: input.preProbeRoutingCoreMs,
    aaNoiseFloorPct: input.noiseFloorPct,
  });

  if (preProbe.shouldSkipPreProbe) {
    const billed = r3(Math.min(M717_PRE_PROBE_SKIP.maxSkipOverheadCoreMs, preProbe.routingOverheadCoreMs));
    return {
      action: "PRE_PROBE_SKIP",
      preProbe,
      specialistClass,
      artifact: null,
      billedAmortizedBuildMs: 0,
      billedLoadVerifyMs: 0,
      billedArtifactCoreMs: 0,
      fullUnamortizedBuildMs: 0,
      gemmProbeGate: {
        applied: false,
        passed: false,
        probeMeanDiffMs: 0,
        probeStdErrMs: 0,
        advantageMinusUncertaintyMs: 0,
        guardPerJobMs: 0,
        effNoiseFloorPct: r2(Math.max(M717_GEMM_PROBE_GATE.minGuardPct, input.noiseFloorPct)),
        reason: "Skipped prior to probe via pre-probe prior",
      },
      paybackGate: null,
      confirmation: null,
      deployedCandidate: input.bestFreeCandidate,
      deployedCandidateId: input.bestFreeCandidate.candidateId,
      searchedCandidateId: manifestEntry.variantId,
      keptFallback: true,
      probeSearchSamplesMs: [billed],
      probeSearchMedianMs: billed,
      verificationCoreMs: 0,
      totalOneTimeCoreMs: billed,
      candidateOnlyMedianCoreMs: null,
    };
  }

  // Load & live-verify prebuilt specialist binary (host CPU profile + ELF SHA-256)
  const artifact = loadAndVerifyM717PrebuiltArtifact({
    specialistClass,
    manifest: input.prebuiltManifest,
    host: input.host ?? readM711HostProfile(),
    rootDir: input.rootDir,
  });
  const candidate = m717CandidateSpec(artifact.variantId, artifact.binaryPath);

  // Symmetric paired search probe (5 pairs, waitForQuiet=false on both halves)
  const armRecs: {
    readonly searchCostMs: number;
    readonly candidate: CandidateSpec;
    readonly pairedSearchSample: M711PairedSearchSample;
  }[] = [];
  for (let i = 0; i < input.searchSeeds.length; i++) {
    const p = await runM714SymmetricPairedSearchProbe({
      workload: input.workload,
      candidate,
      bestFreeCandidate: input.bestFreeCandidate,
      workDir: path.join(input.workDir, "probe-" + i),
      pairSeed: input.searchSeeds[i]!,
    });
    armRecs.push({
      searchCostMs: p.searchCostMs,
      candidate: p.candidate,
      pairedSearchSample: p.pairedSearchSample,
    });
  }

  const probeSearchSamplesMs = armRecs.map((r) => r.searchCostMs);
  const probeSearchMedianMs = r3(medianOf(probeSearchSamplesMs));
  const validPaired = armRecs
    .map((r) => r.pairedSearchSample)
    .filter((s) => s.answerPassed && !s.excluded);
  const allBitExact = armRecs.length > 0 && armRecs.every((r) => r.pairedSearchSample.answerPassed);
  const liveFallbackProbeCoreMs = r3(medianOf(armRecs.map((r) => r.pairedSearchSample.baseCoreMs)));
  const candidateOnlyMedianCoreMs = r3(medianOf(armRecs.map((r) => r.pairedSearchSample.candCoreMs)));

  const effNoiseFloorPct = Math.max(M717_GEMM_PROBE_GATE.minGuardPct, input.noiseFloorPct);
  const diffs = validPaired.map((s) => s.baseCoreMs - s.candCoreMs);
  const meanDiff = diffs.length > 0 ? diffs.reduce((a, x) => a + x, 0) / diffs.length : 0;
  const variance =
    diffs.length > 1
      ? diffs.reduce((a, x) => a + (x - meanDiff) * (x - meanDiff), 0) / (diffs.length - 1)
      : Math.pow(Math.max(0.5, liveFallbackProbeCoreMs * (effNoiseFloorPct / 100)), 2);
  const se = Math.max(0.25, Math.sqrt(variance / Math.max(1, diffs.length)));
  const advantageMinusUncertaintyMs = meanDiff - M717_GEMM_PROBE_GATE.uncertaintyZ * se;
  const guardPerJobMs = (effNoiseFloorPct / 100) * liveFallbackProbeCoreMs;

  const isGemm = specialistClass !== "fused";
  const gemmGatePassed = !isGemm || (allBitExact && validPaired.length >= 3 && advantageMinusUncertaintyMs >= guardPerJobMs);
  const gemmProbeGate: M717GemmProbeGateResult = {
    applied: isGemm,
    passed: gemmGatePassed,
    probeMeanDiffMs: r3(meanDiff),
    probeStdErrMs: r3(se),
    advantageMinusUncertaintyMs: r3(advantageMinusUncertaintyMs),
    guardPerJobMs: r3(guardPerJobMs),
    effNoiseFloorPct: r2(effNoiseFloorPct),
    reason: !isGemm
      ? "Fused path uses proven M714 payback controller"
      : !allBitExact
        ? "Gemm probe fallback (0ms compile/confirm): bit-exact check failed"
        : gemmGatePassed
          ? "Gemm probe cleared guard threshold: adv-z*se=" +
            advantageMinusUncertaintyMs.toFixed(3) + "ms >= guard " + guardPerJobMs.toFixed(3) + "ms"
          : "Gemm probe fallback (0ms compile/confirm): adv-z*se=" +
            advantageMinusUncertaintyMs.toFixed(3) + "ms < guard " + guardPerJobMs.toFixed(3) + "ms",
  };

  if (isGemm && !gemmGatePassed) {
    return {
      action: "SKIP_TO_BEST_FREE",
      preProbe,
      specialistClass,
      artifact,
      billedAmortizedBuildMs: artifact.amortizedBuildMs,
      billedLoadVerifyMs: artifact.loadVerifyMs,
      billedArtifactCoreMs: artifact.billedArtifactCoreMs,
      fullUnamortizedBuildMs: artifact.fullBuildMs,
      gemmProbeGate,
      paybackGate: null,
      confirmation: null,
      deployedCandidate: input.bestFreeCandidate,
      deployedCandidateId: input.bestFreeCandidate.candidateId,
      searchedCandidateId: artifact.variantId,
      keptFallback: true,
      probeSearchSamplesMs,
      probeSearchMedianMs,
      verificationCoreMs: 0,
      totalOneTimeCoreMs: r2(probeSearchMedianMs + artifact.billedArtifactCoreMs),
      candidateOnlyMedianCoreMs,
    };
  }

  // Proven M714 payback-aware unified decision with billed prebuilt artifact cost
  const m714Res = await runM714UnifiedDecision({
    workload: input.workload,
    armRecs,
    bestFreeCandidate: input.bestFreeCandidate,
    amortizedExperienceCoreMs: artifact.billedArtifactCoreMs,
    noiseFloorPct: input.noiseFloorPct,
    confirmWorkDir: path.join(input.workDir, "conf-M717"),
    confirmSeed: input.confirmSeed,
    contextLabel: input.contextLabel,
  });

  const vMs = m714Res.confirmation ? m714Res.confirmation.verificationCoreMs : 0;
  const totalOneTimeCoreMs = r2(m714Res.extracted.searchCostMedianCoreMs + artifact.billedArtifactCoreMs + vMs);

  return {
    action: m714Res.action,
    preProbe,
    specialistClass,
    artifact,
    billedAmortizedBuildMs: artifact.amortizedBuildMs,
    billedLoadVerifyMs: artifact.loadVerifyMs,
    billedArtifactCoreMs: artifact.billedArtifactCoreMs,
    fullUnamortizedBuildMs: artifact.fullBuildMs,
    gemmProbeGate,
    paybackGate: m714Res.paybackGate,
    confirmation: m714Res.confirmation,
    deployedCandidate: m714Res.deployedCandidate,
    deployedCandidateId: m714Res.deployedCandidateId,
    searchedCandidateId: artifact.variantId,
    keptFallback: m714Res.keptFallback,
    probeSearchSamplesMs,
    probeSearchMedianMs: m714Res.extracted.searchCostMedianCoreMs,
    verificationCoreMs: vMs,
    totalOneTimeCoreMs,
    candidateOnlyMedianCoreMs: m714Res.extracted.candidateOnlyMedianCoreMs,
  };
}
