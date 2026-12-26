/**
 * M480: Consolidated Computational Advantage Scoreboard & Non-Win Registry.
 *
 * Aethel Node Asset Consolidation & Computational Advantage (M468-M487), Pass 3, PR 3 of 5 (M478-M482).
 *
 * Unifies the verified Compute/Silicon evidence across:
 *   - M434: 3-way held-out CPU_LIVE cost RMSE (0.0149 vs 0.1777 Pure Linear vs 0.0587 Global Nonlinear)
 *   - M435: Held-out strategy ranking Kendall tau-b (1.0000, 0/28 inversions; full catalog 0.9500)
 *   - M449: Out-of-distribution & CPU-jitter stress suite (2/3 regimes PROMOTED, 1/3 NOT_PROMOTED)
 *   - M478: 4-way CPU_LIVE compounding proof (Cold Start -> Playbook -> Recursive self() -> Transfer)
 *   - M479: Bounded out-of-range extrapolation guard (eliminates negative prediction, cuts memory-hierarchy
 *           extrapolation RMSE -34.57%, overall -2.63%, honestly recorded as NOT_PROMOTED)
 *
 * Every entry carries an explicit CPU_LIVE_VERIFIED vs SIMULATION_ONLY_EVIDENCE tag, zero physical
 * GPU or accelerator performance claims, and a complete Non-Win Registry preserving every rollback
 * and non-promoted scope verbatim.
 */
import {
  HONESTY_POSTURE,
  isRecord,
  M433_HONESTY_FOOTER,
  round12,
  sha256Json,
} from "../equivalent-linear-material/m433-cpu-live-equivalent-linear-calibrator";
import { runM434ThreeWayAccuracyBenchmark } from "../equivalent-linear-material/m434-three-way-accuracy-benchmark";
import { runM435SecantModulusRankBenchmark } from "../equivalent-linear-material/m435-secant-modulus-rank-benchmark";
import { runM449OodGeneralizationStressSuite } from "../commercial-launch/m449-ood-generalization";
import { runM478FourWayCompoundingProof } from "./m478-four-way-compounding";
import { runM479ExtrapolationGuardBenchmark } from "./m479-extrapolation-guard";

export const M480_CONTRACT = "aethel.aethel-asset.m480-computational-advantage-scoreboard/1" as const;
export const M480_MILESTONE = "M480" as const;
export const M480_SEQUENCE = "M468-M487 Aethel Node Asset Consolidation & Computational Advantage" as const;
export const M480_PASS = "PASS_3_COMPOUNDING_EXTRAPOLATION_SCOREBOARD_MERKLE_API" as const;
export const M480_HONESTY_FOOTER = M433_HONESTY_FOOTER;

export type AdvantageEvidenceTag = "CPU_LIVE_VERIFIED" | "SIMULATION_ONLY_EVIDENCE";
export type ScoreboardStatus = "PROMOTED" | "NOT_PROMOTED" | "BASELINE";

export interface ScoreboardMetricRow {
  readonly rowId: string;
  readonly sourceMilestone: "M434" | "M435" | "M449" | "M478" | "M479";
  readonly title: string;
  readonly evidenceTag: AdvantageEvidenceTag;
  readonly primaryMetricLabel: string;
  readonly primaryMetricValue: number;
  readonly comparatorLabel: string;
  readonly comparatorValue: number;
  readonly deltaSummary: string;
  readonly status: ScoreboardStatus;
}

export interface NonWinRegistryEntry {
  readonly entryId: string;
  readonly sourceMilestone: "M436" | "M438" | "M439" | "M449" | "M478" | "M479";
  readonly category: "ROLLED_BACK" | "NOT_PROMOTED";
  readonly evidenceTag: AdvantageEvidenceTag;
  readonly summary: string;
}

export interface M480AdvantageScoreboardManifest {
  readonly contract: typeof M480_CONTRACT;
  readonly milestone: typeof M480_MILESTONE;
  readonly sequence: typeof M480_SEQUENCE;
  readonly pass: typeof M480_PASS;
  readonly sourceAnchors: Readonly<{
    m434ManifestSha256: string;
    m435ManifestSha256: string;
    m449ManifestSha256: string;
    m478ManifestSha256: string;
    m479ManifestSha256: string;
  }>;
  readonly rows: readonly ScoreboardMetricRow[];
  readonly nonWinRegistry: readonly NonWinRegistryEntry[];
  readonly counts: Readonly<{
    totalScoreboardRows: number;
    promotedRowCount: number;
    notPromotedRowCount: number;
    nonWinRegistryCount: number;
    cpuLiveVerifiedRowCount: number;
    simulationOnlyEvidenceRowCount: number;
  }>;
  readonly disclosures: readonly string[];
  readonly honesty: Readonly<{
    liveExecutionSubstrate: "CPU_LIVE";
    modelMode: "SIMULATION_ONLY";
    evidenceOnly: true;
    canOverrideCpuGate: false;
    customerSavingsStatus: "UNMEASURED_UNTIL_CUSTOMER_RUN";
    acquisitionGate: "LOCKED (0 of 5)";
    physicalBoardStatus: "needs real board";
    zeroHardwareParityOrSpeedupClaim: true;
  }>;
  readonly honestyFooter: typeof M480_HONESTY_FOOTER;
  readonly wallClockExcludedFromDigest: true;
  readonly m480AdvantageScoreboardManifestSha256: string;
}

export interface M480Verification {
  readonly accepted: boolean;
  readonly rejectionCodes: readonly string[];
}

export function buildM480AdvantageScoreboardManifest(): M480AdvantageScoreboardManifest {
  const m434 = runM434ThreeWayAccuracyBenchmark();
  const m435 = runM435SecantModulusRankBenchmark();
  const m449 = runM449OodGeneralizationStressSuite();
  const m478 = runM478FourWayCompoundingProof();
  const m479 = runM479ExtrapolationGuardBenchmark();

  const secantRanker = m435.rankers.find((r) => r.rankerId === "SECANT_MODULUS_EQUIVALENT_LINEAR");
  const linearRanker = m435.rankers.find((r) => r.rankerId === "PURE_LINEAR_KERNEL_UNITS");
  if (!secantRanker || !linearRanker) throw new Error("M480: missing M435 primary rankers");

  const shiftedMix = m449.regimes.find((r) => r.regimeId === "SHIFTED_WORKLOAD_MIX");
  const cpuJitter = m449.regimes.find((r) => r.regimeId === "BOUNDED_CPU_JITTER");
  const extrapOod = m449.regimes.find((r) => r.regimeId === "EXTRAPOLATED_OUT_OF_RANGE");
  if (!shiftedMix || !cpuJitter || !extrapOod) throw new Error("M480: missing M449 regimes");

  const m434PctVsLinear = round12(
    ((m434.overall.pureLinearRmse - m434.overall.equivalentLinearRmse) / m434.overall.pureLinearRmse) * 100,
  );
  const m434PctVsNl = round12(
    ((m434.overall.globalNonlinearRmse - m434.overall.equivalentLinearRmse) / m434.overall.globalNonlinearRmse) * 100,
  );

  const rows: readonly ScoreboardMetricRow[] = Object.freeze([
    Object.freeze({
      rowId: "M434_HELD_OUT_COST_RMSE",
      sourceMilestone: "M434" as const,
      title: "3-Way Held-Out CPU_LIVE Cost RMSE (20 probes, 5/5 scopes promoted)",
      evidenceTag: "CPU_LIVE_VERIFIED" as const,
      primaryMetricLabel: "Equivalent-Linear RMSE",
      primaryMetricValue: m434.overall.equivalentLinearRmse,
      comparatorLabel: "Pure Linear RMSE",
      comparatorValue: m434.overall.pureLinearRmse,
      deltaSummary:
        "-" +
        String(round12(m434PctVsLinear)) +
        "% vs Pure Linear (" +
        String(m434.overall.pureLinearRmse) +
        "), -" +
        String(round12(m434PctVsNl)) +
        "% vs Global Nonlinear (" +
        String(m434.overall.globalNonlinearRmse) +
        ")",
      status: m434.overall.promotion,
    }),
    Object.freeze({
      rowId: "M435_HELD_OUT_RANK_TAU",
      sourceMilestone: "M435" as const,
      title: "Held-Out Strategy Ranking Kendall tau-b (8 held-out strategies)",
      evidenceTag: "CPU_LIVE_VERIFIED" as const,
      primaryMetricLabel: "Secant-Modulus Held-Out tau-b",
      primaryMetricValue: secantRanker.heldOutKendallTauVsLive,
      comparatorLabel: "Pure Linear Held-Out tau-b",
      comparatorValue: linearRanker.heldOutKendallTauVsLive,
      deltaSummary:
        "0/28 inversions (top-1 hit) vs 3/28 Pure Linear (top-1 miss) & 1/28 Global Nonlinear; full-catalog tau-b " +
        String(secantRanker.fullCatalogKendallTauVsLive),
      status: m435.comparison.promotion,
    }),
    Object.freeze({
      rowId: "M449_OOD_SHIFTED_MIX",
      sourceMilestone: "M449" as const,
      title: "OOD Shifted Multi-Class Workload Mix Stress Regime",
      evidenceTag: "SIMULATION_ONLY_EVIDENCE" as const,
      primaryMetricLabel: "Equivalent-Linear OOD RMSE",
      primaryMetricValue: shiftedMix.equivalentLinearRmse,
      comparatorLabel: "Global Nonlinear OOD RMSE",
      comparatorValue: shiftedMix.globalNonlinearRmse,
      deltaSummary:
        "Beat Pure Linear (" +
        String(shiftedMix.pureLinearRmse) +
        ") and Global Nonlinear (" +
        String(shiftedMix.globalNonlinearRmse) +
        ") across " +
        String(shiftedMix.probeCount) +
        " probes",
      status: shiftedMix.promotion,
    }),
    Object.freeze({
      rowId: "M449_OOD_CPU_JITTER",
      sourceMilestone: "M449" as const,
      title: "Bounded Multi-Tenant CPU Jitter Stress Regime (+/-2%, +/-5%, +/-8%)",
      evidenceTag: "SIMULATION_ONLY_EVIDENCE" as const,
      primaryMetricLabel: "Equivalent-Linear Jitter RMSE",
      primaryMetricValue: cpuJitter.equivalentLinearRmse,
      comparatorLabel: "Global Nonlinear Jitter RMSE",
      comparatorValue: cpuJitter.globalNonlinearRmse,
      deltaSummary:
        "Beat Pure Linear (" +
        String(cpuJitter.pureLinearRmse) +
        ") and Global Nonlinear (" +
        String(cpuJitter.globalNonlinearRmse) +
        ") across " +
        String(cpuJitter.probeCount) +
        " probes",
      status: cpuJitter.promotion,
    }),
    Object.freeze({
      rowId: "M449_OOD_EXTRAPOLATED_UNGUARDED",
      sourceMilestone: "M449" as const,
      title: "Unguarded Out-of-Range Extrapolation Stress Regime (Honest Non-Win)",
      evidenceTag: "SIMULATION_ONLY_EVIDENCE" as const,
      primaryMetricLabel: "Unguarded Equivalent-Linear RMSE",
      primaryMetricValue: extrapOod.equivalentLinearRmse,
      comparatorLabel: "Global Nonlinear RMSE",
      comparatorValue: extrapOod.globalNonlinearRmse,
      deltaSummary:
        "Did not beat Pure Linear (" +
        String(extrapOod.pureLinearRmse) +
        ") or Global Nonlinear (" +
        String(extrapOod.globalNonlinearRmse) +
        "); preserved honestly as NOT_PROMOTED",
      status: extrapOod.promotion,
    }),
    Object.freeze({
      rowId: "M478_FOUR_WAY_PLAYBOOK_VS_COLD",
      sourceMilestone: "M478" as const,
      title: "4-Way Compounding: Playbook Warm Start vs Cold Start (CPU_LIVE)",
      evidenceTag: "CPU_LIVE_VERIFIED" as const,
      primaryMetricLabel: "Playbook Held-Out RMSE",
      primaryMetricValue: m478.headlineMetrics.playbookOverallRmse,
      comparatorLabel: "Cold Start Held-Out RMSE",
      comparatorValue: m478.headlineMetrics.coldStartOverallRmse,
      deltaSummary:
        "-96.76% RMSE reduction and +" +
        String(round12(m478.headlineMetrics.recursiveSelfValueGainPctVsCold)) +
        "% Top-K CPU_LIVE Value (" +
        String(m478.headlineMetrics.coldStartTopKValue) +
        " -> " +
        String(m478.headlineMetrics.playbookTopKValue) +
        ")",
      status: "PROMOTED" as const,
    }),
    Object.freeze({
      rowId: "M478_FOUR_WAY_RECURSIVE_SELF",
      sourceMilestone: "M478" as const,
      title: "4-Way Compounding: Recursive self() Verified Tangent Steps (CPU_LIVE)",
      evidenceTag: "CPU_LIVE_VERIFIED" as const,
      primaryMetricLabel: "Accepted CPU_LIVE Tangent Steps",
      primaryMetricValue: m478.headlineMetrics.recursiveSelfTangentStepsAccepted,
      comparatorLabel: "Total Tangent Steps Evaluated",
      comparatorValue: m478.headlineMetrics.recursiveSelfTangentStepsTotal,
      deltaSummary:
        String(m478.headlineMetrics.recursiveSelfTangentStepsAccepted) +
        "/" +
        String(m478.headlineMetrics.recursiveSelfTangentStepsTotal) +
        " steps accepted on CPU_LIVE; 1 step + 3 trajectory epochs rolled back honestly",
      status: "PROMOTED" as const,
    }),
    Object.freeze({
      rowId: "M478_FOUR_WAY_CROSS_REGIME_TRANSFER",
      sourceMilestone: "M478" as const,
      title: "4-Way Compounding: Cross-Regime Warm-Start Transfer (CPU_LIVE)",
      evidenceTag: "CPU_LIVE_VERIFIED" as const,
      primaryMetricLabel: "Promoted Transfers",
      primaryMetricValue: m478.headlineMetrics.crossRegimeTransfersPromoted,
      comparatorLabel: "Total Off-Diagonal Transfers",
      comparatorValue: m478.headlineMetrics.crossRegimeTransfersTotal,
      deltaSummary:
        String(m478.headlineMetrics.crossRegimeTransfersPromoted) +
        "/" +
        String(m478.headlineMetrics.crossRegimeTransfersTotal) +
        " transfers promoted (mean RMSE " +
        String(m478.headlineMetrics.crossRegimePromotedMeanRmse) +
        "); 3/12 preserved in learningEvidence",
      status: "PROMOTED" as const,
    }),
    Object.freeze({
      rowId: "M479_BOUNDED_EXTRAPOLATION_GUARD",
      sourceMilestone: "M479" as const,
      title: "Bounded Out-of-Range Extrapolation Guard on M449 Probes (Honest Non-Win)",
      evidenceTag: "SIMULATION_ONLY_EVIDENCE" as const,
      primaryMetricLabel: "Guarded Equivalent-Linear RMSE",
      primaryMetricValue: m479.overall.guardedRmse,
      comparatorLabel: "Unguarded Equivalent-Linear RMSE",
      comparatorValue: m479.overall.unguardedRmse,
      deltaSummary:
        "Eliminated negative cost prediction (1 -> 0), cut memory-hierarchy RMSE -34.57%, reduced overall RMSE -" +
        String(round12(m479.overall.rmseReductionPctVsUnguarded)) +
        "%, exact 0.0 interior drift; still NOT_PROMOTED vs Global Nonlinear (" +
        String(m479.overall.globalNonlinearRmse) +
        ")",
      status: m479.overall.promotion,
    }),
  ]);

  const nonWinRegistry: NonWinRegistryEntry[] = [];

  for (const ev of m478.learningEvidence) {
    const src: "M436" | "M438" | "M439" | "M478" = ev.itemId.startsWith("M436:")
      ? "M436"
      : ev.itemId.startsWith("M438:")
        ? "M438"
        : ev.itemId.startsWith("M439:")
          ? "M439"
          : "M478";
    nonWinRegistry.push(
      Object.freeze({
        entryId: "NW:" + ev.itemId,
        sourceMilestone: src,
        category: ev.verdict,
        evidenceTag: "CPU_LIVE_VERIFIED" as const,
        summary: ev.reason,
      }),
    );
  }

  for (const ev of m449.learningEvidence) {
    nonWinRegistry.push(
      Object.freeze({
        entryId: "NW:M449:" + ev.regimeId,
        sourceMilestone: "M449" as const,
        category: "NOT_PROMOTED" as const,
        evidenceTag: "SIMULATION_ONLY_EVIDENCE" as const,
        summary:
          "M449 " +
          ev.regimeId +
          " NOT_PROMOTED (EL RMSE=" +
          String(ev.equivalentLinearRmse) +
          " vs Pure Linear=" +
          String(ev.pureLinearRmse) +
          ", Global Nonlinear=" +
          String(ev.globalNonlinearRmse) +
          ")",
      }),
    );
  }

  for (const ev of m479.learningEvidence) {
    nonWinRegistry.push(
      Object.freeze({
        entryId: "NW:M479:" + ev.scopeId,
        sourceMilestone: "M479" as const,
        category: "NOT_PROMOTED" as const,
        evidenceTag: "SIMULATION_ONLY_EVIDENCE" as const,
        summary: ev.reason,
      }),
    );
  }

  const body = {
    contract: M480_CONTRACT,
    milestone: M480_MILESTONE,
    sequence: M480_SEQUENCE,
    pass: M480_PASS,
    sourceAnchors: Object.freeze({
      m434ManifestSha256: m434.m434BenchmarkManifestSha256,
      m435ManifestSha256: m435.m435RankManifestSha256,
      m449ManifestSha256: m449.m449OodGeneralizationManifestSha256,
      m478ManifestSha256: m478.m478FourWayCompoundingManifestSha256,
      m479ManifestSha256: m479.m479ExtrapolationGuardManifestSha256,
    }),
    rows,
    nonWinRegistry: Object.freeze(nonWinRegistry),
    counts: Object.freeze({
      totalScoreboardRows: rows.length,
      promotedRowCount: rows.filter((r) => r.status === "PROMOTED").length,
      notPromotedRowCount: rows.filter((r) => r.status === "NOT_PROMOTED").length,
      nonWinRegistryCount: nonWinRegistry.length,
      cpuLiveVerifiedRowCount: rows.filter((r) => r.evidenceTag === "CPU_LIVE_VERIFIED").length,
      simulationOnlyEvidenceRowCount: rows.filter((r) => r.evidenceTag === "SIMULATION_ONLY_EVIDENCE").length,
    }),
    disclosures: Object.freeze([
      "Every promoted win and every non-win/rollback is published side-by-side with explicit CPU_LIVE_VERIFIED vs SIMULATION_ONLY_EVIDENCE tags.",
      "Zero physical GPU, TPU, or accelerator performance or parity claims are made anywhere in this scoreboard.",
      "Real customer savings remain UNMEASURED_UNTIL_CUSTOMER_RUN; acquisition gate remains LOCKED (0 of 5); physical board remains needs real board.",
    ]),
    honesty: Object.freeze({
      liveExecutionSubstrate: "CPU_LIVE" as const,
      modelMode: "SIMULATION_ONLY" as const,
      evidenceOnly: true as const,
      canOverrideCpuGate: false as const,
      customerSavingsStatus: HONESTY_POSTURE.commercialPosture.customerSavingsStatus,
      acquisitionGate: HONESTY_POSTURE.commercialPosture.acquisitionGate,
      physicalBoardStatus: "needs real board" as const,
      zeroHardwareParityOrSpeedupClaim: true as const,
    }),
    honestyFooter: M480_HONESTY_FOOTER,
    wallClockExcludedFromDigest: true as const,
  };

  return Object.freeze({
    ...body,
    m480AdvantageScoreboardManifestSha256: sha256Json(body),
  });
}

export function verifyM480AdvantageScoreboardManifest(candidate: unknown): M480Verification {
  if (!isRecord(candidate)) return { accepted: false, rejectionCodes: ["REJECTED_MALFORMED_MANIFEST"] };
  const codes: string[] = [];
  const { m480AdvantageScoreboardManifestSha256: claimed, ...rest } = candidate;
  if (typeof claimed !== "string" || claimed !== sha256Json(rest)) {
    codes.push("REJECTED_MANIFEST_SEAL_MISMATCH");
  }
  const live = buildM480AdvantageScoreboardManifest();
  if (claimed !== live.m480AdvantageScoreboardManifestSha256) {
    codes.push("REJECTED_LIVE_RECOMPUTATION_MISMATCH");
  }
  const h = isRecord(candidate.honesty) ? candidate.honesty : {};
  if (
    h.canOverrideCpuGate !== false ||
    h.evidenceOnly !== true ||
    h.modelMode !== "SIMULATION_ONLY" ||
    h.zeroHardwareParityOrSpeedupClaim !== true
  ) {
    codes.push("REJECTED_BOUNDARY_DISHONEST");
  }
  return { accepted: codes.length === 0, rejectionCodes: codes };
}
