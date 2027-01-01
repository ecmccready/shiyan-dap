/**
 * M709 Pillar B — Workload-Aware Selection Policy.
 * Evaluates K* = argmin_K (T_compile + T_search + T_confirm + N * T_exec(K))
 * across candidates INCLUDING the best free config, informed by the Verified-Experience Store (D).
 */
import type { CandidateSpec, MatrixWorkload } from "./m686-protocol";
import { classifyM709ShapeClass, type M709ShapeClass, type M709ShapeStrategyPrior } from "./m709-experience-store";

export interface M709PolicyCandidateEstimate {
  readonly candidateId: string;
  readonly isFreeConfig: boolean;
  readonly tCompileAmortMs: number;
  readonly tSearchMs: number;
  readonly tConfirmMs: number;
  readonly tExecMs: number;
  readonly totalNJobsMs: number;
}

export interface M709WorkloadPolicyDecision {
  readonly shapeClass: M709ShapeClass;
  readonly selectedKStarId: string;
  readonly selectedIsFreeFallback: boolean;
  readonly estimates: readonly M709PolicyCandidateEstimate[];
  readonly priorConfidence: number;
  readonly priorRecommendedStrategy: "CONFIRM_CANDIDATE" | "SKIP_TO_BEST_FREE";
  readonly rationale: string;
}

export function selectM709WorkloadKStar(input: {
  readonly workload: MatrixWorkload;
  readonly shiyanCandidate: CandidateSpec;
  readonly bestFreeCandidate: CandidateSpec;
  readonly probeShiyanExecMs: number;
  readonly probeFreeExecMs: number;
  readonly searchCostMs: number;
  readonly amortizedCompileMs: number;
  readonly estimatedConfirmMs: number;
  readonly jobs: number;
  readonly prior: M709ShapeStrategyPrior;
}): M709WorkloadPolicyDecision {
  const shapeClass = classifyM709ShapeClass(input.workload);
  const shiyanTotal =
    input.amortizedCompileMs +
    input.searchCostMs +
    input.estimatedConfirmMs +
    input.jobs * input.probeShiyanExecMs;
  // Choosing best free config skips confirmation (tConfirm = 0), while search + amortized compile are already sunk
  const freeTotal =
    input.amortizedCompileMs +
    input.searchCostMs +
    0 +
    input.jobs * input.probeFreeExecMs;

  const estimates: M709PolicyCandidateEstimate[] = [
    {
      candidateId: input.shiyanCandidate.candidateId,
      isFreeConfig: false,
      tCompileAmortMs: Math.round(input.amortizedCompileMs * 10) / 10,
      tSearchMs: Math.round(input.searchCostMs * 10) / 10,
      tConfirmMs: Math.round(input.estimatedConfirmMs * 10) / 10,
      tExecMs: Math.round(input.probeShiyanExecMs * 100) / 100,
      totalNJobsMs: Math.round(shiyanTotal * 10) / 10,
    },
    {
      candidateId: input.bestFreeCandidate.candidateId,
      isFreeConfig: true,
      tCompileAmortMs: Math.round(input.amortizedCompileMs * 10) / 10,
      tSearchMs: Math.round(input.searchCostMs * 10) / 10,
      tConfirmMs: 0,
      tExecMs: Math.round(input.probeFreeExecMs * 100) / 100,
      totalNJobsMs: Math.round(freeTotal * 10) / 10,
    },
  ];

  const winner = [...estimates].sort((a, b) => a.totalNJobsMs - b.totalNJobsMs)[0]!;
  return {
    shapeClass,
    selectedKStarId: winner.candidateId,
    selectedIsFreeFallback: winner.isFreeConfig,
    estimates,
    priorConfidence: input.prior.confidence,
    priorRecommendedStrategy: input.prior.recommendedStrategy,
    rationale:
      "K*=" +
      winner.candidateId +
      " (" +
      winner.totalNJobsMs.toFixed(1) +
      "ms vs alt " +
      (winner.isFreeConfig ? shiyanTotal : freeTotal).toFixed(1) +
      "ms at N=" +
      input.jobs +
      "; shape=" +
      shapeClass +
      ", prior=" +
      input.prior.recommendedStrategy +
      " conf=" +
      input.prior.confidence +
      ")",
  };
}
