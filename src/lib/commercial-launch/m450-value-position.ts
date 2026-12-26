/**
 * M450: Canonical Compute/Silicon Commercial Value-Position Synthesizer.
 *
 * Commercial Launch Readiness (Compute/Silicon First Vertical), Pass 1, PR 3 of 5 (M448-M452).
 *
 * Synthesizes verified CPU_LIVE interpolation wins, Virtual GPU trajectory evidence,
 * tangent-step verification, and M449 OOD generalization stress results into a single
 * deterministic, cryptographically sealed commercial value position for the Compute/Silicon
 * first vertical.
 *
 * Strict honesty invariants:
 *   - Explicit CPU_LIVE vs SIMULATION_ONLY scope tags on every metric
 *   - Explicit non-win & rollback disclosures preserved verbatim
 *   - customerSavingsStatus: "UNMEASURED_UNTIL_CUSTOMER_RUN"
 *   - acquisitionGate: "LOCKED (0 of 5)"
 *   - Zero physical GPU / accelerator / hardware-parity performance claims
 */
import { runM434ThreeWayAccuracyBenchmark } from "../equivalent-linear-material/m434-three-way-accuracy-benchmark";
import { runM435SecantModulusRankBenchmark } from "../equivalent-linear-material/m435-secant-modulus-rank-benchmark";
import { runM436TangentStepVerifier } from "../equivalent-linear-material/m436-tangent-step-cpu-live-verifier";
import { buildM418CompoundingVgpuRecursiveSelfManifest } from "../virtual-gpu-trajectory/m418-compounding-vgpu-recursive-self";
import {
  HONESTY_POSTURE,
  isRecord,
  M433_HONESTY_FOOTER,
  round12,
  sha256Json,
} from "../equivalent-linear-material/m433-cpu-live-equivalent-linear-calibrator";
import { runM449OodGeneralizationStressSuite } from "./m449-ood-generalization";

export const M450_CONTRACT = "aethel.commercial-launch.m450-commercial-value-position/1" as const;
export const M450_MILESTONE = "M450" as const;
export const M450_SEQUENCE = "M448-M467 Commercial Launch Readiness (Compute/Silicon First Vertical)" as const;
export const M450_PASS = "PASS_1_CONSISTENCY_OOD_VALUE_PIPELINE_GATE" as const;
export const M450_HONESTY_FOOTER = M433_HONESTY_FOOTER;

export type EvidenceScopeTag = "CPU_LIVE_VERIFIED" | "SIMULATION_ONLY_EVIDENCE";

export interface ValuePositionPillar {
  readonly pillarId: string;
  readonly title: string;
  readonly scopeTag: EvidenceScopeTag;
  readonly evidenceOnly: boolean;
  readonly canOverrideCpuGate: false;
  readonly headlineMetric: string;
  readonly sourceMilestone: string;
  readonly sourceManifestSha256: string;
  readonly caveat: string;
}

export interface NonWinDisclosure {
  readonly disclosureId: string;
  readonly sourceMilestone: string;
  readonly summary: string;
  readonly preservedAsLearningEvidence: true;
}

export interface M450CommercialValuePositionManifest {
  readonly contract: typeof M450_CONTRACT;
  readonly milestone: typeof M450_MILESTONE;
  readonly sequence: typeof M450_SEQUENCE;
  readonly pass: typeof M450_PASS;
  readonly vertical: "COMPUTE_SILICON_FIRST_VERTICAL";
  readonly valueFormula: "Value = Verified useful computation / (Compute + Memory + Network + Coordination + Overhead)";
  readonly verifiedBenchmarks: Readonly<{
    m434OverallHeldOutRmse: Readonly<{
      equivalentLinear: number;
      pureLinear: number;
      globalNonlinear: number;
      reductionVsLinearPct: number;
      reductionVsGlobalNonlinearPct: number;
      promotedScopeCount: number;
      totalScopeCount: number;
      scopeTag: "CPU_LIVE_VERIFIED";
    }>;
    m434MemoryHierarchyRmse: Readonly<{
      equivalentLinear: number;
      pureLinear: number;
      globalNonlinear: number;
      scopeTag: "CPU_LIVE_VERIFIED";
    }>;
    m435HeldOutRanking: Readonly<{
      secantKendallTau: number;
      pureLinearKendallTau: number;
      globalNonlinearKendallTau: number;
      promotion: string;
      scopeTag: "CPU_LIVE_VERIFIED";
    }>;
    m436TangentStepVerification: Readonly<{
      proposedSteps: number;
      acceptedSteps: number;
      rolledBackSteps: number;
      allExactnessVerified: boolean;
      scopeTag: "CPU_LIVE_VERIFIED";
    }>;
    m418VirtualGpuTrajectory: Readonly<{
      initialCpuLiveVerifiedValue: number;
      finalCpuLiveVerifiedValue: number;
      initialVirtualGpuHeadroom: number;
      finalVirtualGpuHeadroom: number;
      evidenceOnly: true;
      scopeTag: "SIMULATION_ONLY_EVIDENCE";
    }>;
    m449OodGeneralizationStress: Readonly<{
      totalProbes: number;
      promotedRegimes: readonly string[];
      notPromotedRegimes: readonly string[];
      overallPromotion: string;
      scopeTag: "SIMULATION_ONLY_EVIDENCE";
    }>;
  }>;
  readonly pillars: readonly ValuePositionPillar[];
  readonly nonWinDisclosures: readonly NonWinDisclosure[];
  readonly boundaryPosture: Readonly<{
    liveExecutionSubstrate: "CPU_LIVE";
    gpuTpuStatus: "NOT_AVAILABLE";
    virtualSiliconMode: "SIMULATION_ONLY";
    evidenceOnlyForVirtualModels: true;
    canOverrideCpuGate: false;
    customerSavingsStatus: "UNMEASURED_UNTIL_CUSTOMER_RUN";
    claimedAchievedSavings: false;
    zeroHardwareParityOrSpeedupClaims: true;
    acquisitionGate: "LOCKED (0 of 5)";
    physicalBoardStatus: "needs real board";
  }>;
  readonly honestyFooter: typeof M450_HONESTY_FOOTER;
  readonly wallClockExcludedFromDigest: true;
  readonly m450CommercialValuePositionManifestSha256: string;
}

export interface M450Verification {
  readonly accepted: boolean;
  readonly rejectionCodes: readonly string[];
}

export function buildM450CommercialValuePositionManifest(): M450CommercialValuePositionManifest {
  const m434 = runM434ThreeWayAccuracyBenchmark();
  const m435 = runM435SecantModulusRankBenchmark();
  const m436 = runM436TangentStepVerifier();
  const m418 = buildM418CompoundingVgpuRecursiveSelfManifest();
  const m449 = runM449OodGeneralizationStressSuite();

  const memClass = m434.perClass.find((c) => c.scope === "memory-hierarchy");
  if (!memClass) throw new Error("M450: missing memory-hierarchy scope from M434");

  const redLin = round12(((m434.overall.pureLinearRmse - m434.overall.equivalentLinearRmse) / m434.overall.pureLinearRmse) * 100);
  const redNl = round12(((m434.overall.globalNonlinearRmse - m434.overall.equivalentLinearRmse) / m434.overall.globalNonlinearRmse) * 100);

  const pillars: readonly ValuePositionPillar[] = Object.freeze([
    Object.freeze({
      pillarId: "PILLAR_1_VERIFIED_CPU_LIVE_COST_ACCURACY",
      title: "Verified Equivalent-Linear Cost Accuracy on CPU_LIVE",
      scopeTag: "CPU_LIVE_VERIFIED" as const,
      evidenceOnly: false,
      canOverrideCpuGate: false as const,
      headlineMetric:
        "Held-out RMSE " +
        m434.overall.equivalentLinearRmse.toFixed(4) +
        " vs " +
        m434.overall.pureLinearRmse.toFixed(4) +
        " linear (-" +
        redLin.toFixed(1) +
        "%) and " +
        m434.overall.globalNonlinearRmse.toFixed(4) +
        " global nonlinear (-" +
        redNl.toFixed(1) +
        "%)",
      sourceMilestone: "M434",
      sourceManifestSha256: m434.m434BenchmarkManifestSha256,
      caveat: "Proven on held-out interpolation points of deterministic M254 CPU_LIVE curves; unseen customer workloads remain unmeasured until customer run.",
    }),
    Object.freeze({
      pillarId: "PILLAR_2_HELD_OUT_STRATEGY_RANKING",
      title: "Zero-Inversion Held-Out Strategy Ranking",
      scopeTag: "CPU_LIVE_VERIFIED" as const,
      evidenceOnly: false,
      canOverrideCpuGate: false as const,
      headlineMetric:
        "Held-out Kendall tau-b " +
        m435.comparison.secantKendallTau.toFixed(4) +
        " vs " +
        m435.comparison.pureLinearKendallTau.toFixed(4) +
        " linear and " +
        m435.comparison.globalNonlinearKendallTau.toFixed(4) +
        " global nonlinear",
      sourceMilestone: "M435",
      sourceManifestSha256: m435.m435RankManifestSha256,
      caveat: "Evaluated on the 8 held-out strategies of the deterministic M395/M397 catalog; real customer ranking requires customer-workload replay.",
    }),
    Object.freeze({
      pillarId: "PILLAR_3_TANGENT_VERIFIED_SELF_OPTIMIZATION",
      title: "Fail-Closed Tangent-Step Optimization on CPU_LIVE",
      scopeTag: "CPU_LIVE_VERIFIED" as const,
      evidenceOnly: false,
      canOverrideCpuGate: false as const,
      headlineMetric:
        m436.acceptedStepCount +
        "/" +
        m436.proposedStepCount +
        " tangent steps accepted on CPU_LIVE (" +
        m436.rolledBackStepCount +
        " rolled back cleanly)",
      sourceMilestone: "M436",
      sourceManifestSha256: m436.m436VerifierManifestSha256,
      caveat: "Every regression is automatically rolled back and preserved as learning evidence; no unverified step is promoted.",
    }),
    Object.freeze({
      pillarId: "PILLAR_4_VIRTUAL_GPU_BOTTLENECK_EVIDENCE",
      title: "Vendor-Neutral Virtual GPU Bottleneck & Trajectory Evidence",
      scopeTag: "SIMULATION_ONLY_EVIDENCE" as const,
      evidenceOnly: true,
      canOverrideCpuGate: false as const,
      headlineMetric:
        "V_0 -> V_5 top-3 Value " +
        m418.trajectory.initialCpuLiveVerifiedValue.toFixed(4) +
        " -> " +
        m418.trajectory.finalCpuLiveVerifiedValue.toFixed(4) +
        " (simulated headroom " +
        m418.trajectory.initialVirtualGpuHeadroom.toFixed(4) +
        " -> " +
        m418.trajectory.finalVirtualGpuHeadroom.toFixed(4) +
        ")",
      sourceMilestone: "M418",
      sourceManifestSha256: m418.m418CompoundingVgpuRecursiveSelfManifestSha256,
      caveat: "Strictly SIMULATION_ONLY evidence calibrated from CPU_LIVE baselines; no live GPU kernels or hardware measurements are claimed.",
    }),
    Object.freeze({
      pillarId: "PILLAR_5_HONEST_OOD_STRESS_DISCLOSURE",
      title: "Transparent Out-of-Distribution Generalization Stress Posture",
      scopeTag: "SIMULATION_ONLY_EVIDENCE" as const,
      evidenceOnly: true,
      canOverrideCpuGate: false as const,
      headlineMetric:
        m449.promotedRegimes.length +
        "/" +
        m449.regimes.length +
        " OOD regimes promoted (" +
        m449.promotedRegimes.join(", ") +
        "); " +
        m449.notPromotedRegimes.length +
        " non-win preserved (" +
        m449.notPromotedRegimes.join(", ") +
        ")",
      sourceMilestone: "M449",
      sourceManifestSha256: m449.m449OodGeneralizationManifestSha256,
      caveat: "Out-of-range extrapolation degrades outside the training knot window and is explicitly disclosed as NOT_PROMOTED.",
    }),
  ]);

  const nonWinDisclosures: NonWinDisclosure[] = [
    Object.freeze({
      disclosureId: "NON_WIN_INTERPOLATION_SCOPE",
      sourceMilestone: "M434/M435",
      summary: "M434/M435 held-out probes lie between training knots on deterministic M254 curves; they establish interpolation accuracy, not unseen customer-workload transfer.",
      preservedAsLearningEvidence: true as const,
    }),
  ];

  for (const rb of m436.rolledBackLearningEvidence) {
    nonWinDisclosures.push(
      Object.freeze({
        disclosureId: "NON_WIN_M436_" + rb.stepId,
        sourceMilestone: "M436",
        summary:
          "Tangent step " +
          rb.stepId +
          " rolled back on CPU_LIVE (predicted gain " +
          rb.predictedMarginalValueGain.toFixed(4) +
          " vs live gain " +
          rb.liveMarginalValueGain.toFixed(4) +
          ").",
        preservedAsLearningEvidence: true as const,
      }),
    );
  }

  for (const le of m449.learningEvidence) {
    nonWinDisclosures.push(
      Object.freeze({
        disclosureId: "NON_WIN_" + le.entryId,
        sourceMilestone: "M449",
        summary:
          "OOD regime " +
          le.regimeId +
          " NOT_PROMOTED (EL RMSE " +
          le.equivalentLinearRmse.toFixed(4) +
          " vs best baseline " +
          le.bestBaselineName +
          " " +
          le.bestBaselineRmse.toFixed(4) +
          ").",
        preservedAsLearningEvidence: true as const,
      }),
    );
  }

  const body = {
    contract: M450_CONTRACT,
    milestone: M450_MILESTONE,
    sequence: M450_SEQUENCE,
    pass: M450_PASS,
    vertical: "COMPUTE_SILICON_FIRST_VERTICAL" as const,
    valueFormula: "Value = Verified useful computation / (Compute + Memory + Network + Coordination + Overhead)" as const,
    verifiedBenchmarks: Object.freeze({
      m434OverallHeldOutRmse: Object.freeze({
        equivalentLinear: m434.overall.equivalentLinearRmse,
        pureLinear: m434.overall.pureLinearRmse,
        globalNonlinear: m434.overall.globalNonlinearRmse,
        reductionVsLinearPct: redLin,
        reductionVsGlobalNonlinearPct: redNl,
        promotedScopeCount: m434.promotedScopes.length,
        totalScopeCount: m434.perClass.length + 1,
        scopeTag: "CPU_LIVE_VERIFIED" as const,
      }),
      m434MemoryHierarchyRmse: Object.freeze({
        equivalentLinear: memClass.equivalentLinearRmse,
        pureLinear: memClass.pureLinearRmse,
        globalNonlinear: memClass.globalNonlinearRmse,
        scopeTag: "CPU_LIVE_VERIFIED" as const,
      }),
      m435HeldOutRanking: Object.freeze({
        secantKendallTau: m435.comparison.secantKendallTau,
        pureLinearKendallTau: m435.comparison.pureLinearKendallTau,
        globalNonlinearKendallTau: m435.comparison.globalNonlinearKendallTau,
        promotion: m435.comparison.promotion,
        scopeTag: "CPU_LIVE_VERIFIED" as const,
      }),
      m436TangentStepVerification: Object.freeze({
        proposedSteps: m436.proposedStepCount,
        acceptedSteps: m436.acceptedStepCount,
        rolledBackSteps: m436.rolledBackStepCount,
        allExactnessVerified: m436.allStepExecutionsExactnessVerified,
        scopeTag: "CPU_LIVE_VERIFIED" as const,
      }),
      m418VirtualGpuTrajectory: Object.freeze({
        initialCpuLiveVerifiedValue: m418.trajectory.initialCpuLiveVerifiedValue,
        finalCpuLiveVerifiedValue: m418.trajectory.finalCpuLiveVerifiedValue,
        initialVirtualGpuHeadroom: m418.trajectory.initialVirtualGpuHeadroom,
        finalVirtualGpuHeadroom: m418.trajectory.finalVirtualGpuHeadroom,
        evidenceOnly: true as const,
        scopeTag: "SIMULATION_ONLY_EVIDENCE" as const,
      }),
      m449OodGeneralizationStress: Object.freeze({
        totalProbes: m449.totalProbeCount,
        promotedRegimes: m449.promotedRegimes,
        notPromotedRegimes: m449.notPromotedRegimes,
        overallPromotion: m449.overall.promotion,
        scopeTag: "SIMULATION_ONLY_EVIDENCE" as const,
      }),
    }),
    pillars,
    nonWinDisclosures: Object.freeze(nonWinDisclosures),
    boundaryPosture: Object.freeze({
      liveExecutionSubstrate: "CPU_LIVE" as const,
      gpuTpuStatus: "NOT_AVAILABLE" as const,
      virtualSiliconMode: "SIMULATION_ONLY" as const,
      evidenceOnlyForVirtualModels: true as const,
      canOverrideCpuGate: false as const,
      customerSavingsStatus: HONESTY_POSTURE.commercialPosture.customerSavingsStatus,
      claimedAchievedSavings: false as const,
      zeroHardwareParityOrSpeedupClaims: true as const,
      acquisitionGate: HONESTY_POSTURE.commercialPosture.acquisitionGate,
      physicalBoardStatus: "needs real board" as const,
    }),
    honestyFooter: M450_HONESTY_FOOTER,
    wallClockExcludedFromDigest: true as const,
  };

  return Object.freeze({
    ...body,
    m450CommercialValuePositionManifestSha256: sha256Json(body),
  });
}

export function verifyM450CommercialValuePositionManifest(candidate: unknown): M450Verification {
  if (!isRecord(candidate)) return { accepted: false, rejectionCodes: ["REJECTED_MALFORMED_MANIFEST"] };
  const codes: string[] = [];
  const { m450CommercialValuePositionManifestSha256: claimed, ...rest } = candidate;
  if (typeof claimed !== "string" || claimed !== sha256Json(rest)) {
    codes.push("REJECTED_MANIFEST_SEAL_MISMATCH");
  }
  const live = buildM450CommercialValuePositionManifest();
  if (claimed !== live.m450CommercialValuePositionManifestSha256) {
    codes.push("REJECTED_LIVE_RECOMPUTATION_MISMATCH");
  }
  const bp = isRecord(candidate.boundaryPosture) ? candidate.boundaryPosture : {};
  if (
    bp.canOverrideCpuGate !== false ||
    bp.claimedAchievedSavings !== false ||
    bp.customerSavingsStatus !== "UNMEASURED_UNTIL_CUSTOMER_RUN" ||
    bp.zeroHardwareParityOrSpeedupClaims !== true
  ) {
    codes.push("REJECTED_BOUNDARY_DISHONEST");
  }
  return { accepted: codes.length === 0, rejectionCodes: codes };
}
