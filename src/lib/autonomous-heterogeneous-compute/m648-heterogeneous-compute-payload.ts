import {
  buildM645Manifest,
  sha256Canonical,
  type M645FiveTermManifest,
} from "@/lib/autonomous-heterogeneous-compute/m645-five-term-cpu-instrumentation";
import {
  buildM646Manifest,
  type M646ResidualLoopManifest,
} from "@/lib/autonomous-heterogeneous-compute/m646-residual-prediction-loop";
import {
  buildM647LedgerManifest,
  type M647HeterogeneousLedgerManifest,
} from "@/lib/autonomous-heterogeneous-compute/m647-heterogeneous-compute-ledger";
import {
  buildM650CoreOptimizationManifest,
  type M650CoreOptimizationManifest,
} from "@/lib/autonomous-heterogeneous-compute/m650-core-optimization-loop";
import {
  buildM651GeneralizationManifest,
  type M651GeneralizationManifest,
} from "@/lib/autonomous-heterogeneous-compute/m651-heldout-generalization-asset-utility";
import {
  buildM652ConsolidatedLedgerManifest,
  type M652ConsolidatedCoreLedgerManifest,
} from "@/lib/autonomous-heterogeneous-compute/m652-consolidated-core-ledger";
import {
  buildMeasuredAdvantageView,
  type MeasuredAdvantageView,
} from "@/lib/autonomous-heterogeneous-compute/m658-measured-advantage-payload";
import {
  buildLlmInferenceAdvantageView,
  type LlmInferenceAdvantageView,
} from "@/lib/autonomous-heterogeneous-compute/m663-llm-inference-payload";
import {
  buildMeasuredKernelSearchView,
  type MeasuredKernelSearchView,
} from "@/lib/autonomous-heterogeneous-compute/m669-kernel-search-payload";

/**
 * M648 / M653 - Read-only Consolidated Autonomous Heterogeneous Compute Intelligence
 * Payload & View Builder.
 * Kept separate from src/app/api/v1/orchestrator/heterogeneous-compute/route.ts
 * to satisfy Next.js 16 route export restrictions.
 */

export const M648_MILESTONE = "M648" as const;
export const M653_CONSOLIDATION_MILESTONE = "M653" as const;

export const VALID_HETEROGENEOUS_SECTIONS = [
  "summary",
  "instrumentation",
  "residual",
  "topology",
  "ledger",
  "honesty",
  "coreLoop",
  "generalization",
  "consolidatedLedger",
  "measuredAdvantage",
  "llmInferenceAdvantage",
  "measuredKernelSearch",
] as const;

export type HeterogeneousComputeSection = (typeof VALID_HETEROGENEOUS_SECTIONS)[number];

export type HeterogeneousQueryParseResult =
  | { readonly ok: true; readonly section: HeterogeneousComputeSection | null }
  | {
      readonly ok: false;
      readonly errorCode: "INVALID_QUERY_SECTION";
      readonly allowedSections: readonly string[];
    };

export function parseHeterogeneousComputeQuery(
  searchParams: URLSearchParams
): HeterogeneousQueryParseResult {
  const raw = searchParams.get("section");
  if (raw === null || raw.trim() === "") {
    return { ok: true, section: null };
  }
  const normalized = raw.trim().toLowerCase();
  const matched = VALID_HETEROGENEOUS_SECTIONS.find((s) => s.toLowerCase() === normalized);
  if (matched) {
    return { ok: true, section: matched };
  }
  return {
    ok: false,
    errorCode: "INVALID_QUERY_SECTION",
    allowedSections: VALID_HETEROGENEOUS_SECTIONS,
  };
}

export interface HeterogeneousHonestyBlock {
  readonly liveSubstrate: "CPU_LIVE";
  readonly gpuTpuStatus: "NOT_AVAILABLE";
  readonly virtualSiliconStatus: "SIMULATION_ONLY";
  readonly scp4dStatus: "STUB_ONLY";
  readonly physicalChipStatus: "NOT_ESTABLISHED";
  readonly acquisitionGateStatus: "LOCKED_0_OF_5";
  readonly customerSavingsStatus: "UNMEASURED_UNTIL_CUSTOMER_RUN";
  readonly physicalBoardStatus: "NEEDS_REAL_BOARD";
  readonly billingWritesEnabled: false;
  readonly simulationCanOverrideCpuGate: false;
}

export interface M648HeterogeneousComputeResponse {
  readonly ok: true;
  readonly milestone: typeof M648_MILESTONE;
  readonly consolidationMilestone: typeof M653_CONSOLIDATION_MILESTONE;
  readonly route: "/api/v1/orchestrator/heterogeneous-compute";
  readonly readOnly: true;
  readonly section: HeterogeneousComputeSection | "full";
  readonly status: "HETEROGENEOUS_COMPUTE_LEDGER_SEALED";
  readonly consolidatedStatus: "CONSOLIDATED_CORE_LEDGER_SEALED";
  readonly heterogeneousComputeMerkleRoot: string;
  readonly consolidatedCoreMerkleRoot: string;
  readonly payloadSha256: string;
  readonly honesty: HeterogeneousHonestyBlock;
  readonly summary: {
    readonly canonicalCpuWorkloads: number;
    readonly meanNonComputeCostSharePct: number;
    readonly meanFullSystemValue: number;
    readonly initialHeldOutMapePct: number;
    readonly finalHeldOutMapePct: number;
    readonly heldOutErrorReductionPct: number;
    readonly breakEvenNStar: number;
    readonly n1NetImprovementPct: number;
    readonly n1Decision: "PROMOTED" | "NOT_PROMOTED";
    readonly n10NetImprovementPct: number;
    readonly n10Decision: "PROMOTED" | "NOT_PROMOTED";
    readonly rollbacksVerified: number;
    readonly simulatedTiersCount: number;
    readonly vercelZeroSilentTmpFallback: boolean;
    readonly ledgerLeavesVerified: string;
    readonly ledgerTamperRejected: string;
    readonly coreLoopMeanValueGainPct: number;
    readonly coreLoopMeanResidualAbsErrorPct: number;
    readonly coreLoopBreakEvenNStar: number;
    readonly coreLoopN1NetImprovementPct: number;
    readonly coreLoopN1Decision: "PROMOTED" | "NOT_PROMOTED";
    readonly coreLoopN10NetImprovementPct: number;
    readonly coreLoopN10Decision: "PROMOTED" | "NOT_PROMOTED";
    readonly heldOutValueCompoundingLiftPct: number;
    readonly heldOutExplorationReductionPct: number;
    readonly oodAbstentionsVerified: number;
    readonly consolidatedLeavesVerified: string;
    readonly consolidatedTamperRejected: string;
  };
  readonly instrumentation?: M645FiveTermManifest;
  readonly residual?: M646ResidualLoopManifest;
  readonly topology?: M647HeterogeneousLedgerManifest["simulatedProfiles"];
  readonly ledger?: Pick<
    M647HeterogeneousLedgerManifest,
    | "milestone"
    | "status"
    | "heterogeneousComputeMerkleRoot"
    | "leaves"
    | "proofsVerified"
    | "proofsTotal"
    | "tamperProbesRejected"
    | "tamperProbesTotal"
  >;
  readonly coreLoop?: M650CoreOptimizationManifest;
  readonly generalization?: M651GeneralizationManifest;
  readonly consolidatedLedger?: Pick<
    M652ConsolidatedCoreLedgerManifest,
    | "milestone"
    | "status"
    | "parentM647MerkleRoot"
    | "consolidatedCoreMerkleRoot"
    | "leaves"
    | "proofsVerified"
    | "proofsTotal"
    | "tamperProbesRejected"
    | "tamperProbesTotal"
  >;
  readonly measuredAdvantage?: MeasuredAdvantageView;
  readonly llmInferenceAdvantage?: LlmInferenceAdvantageView;
  readonly measuredKernelSearch?: MeasuredKernelSearchView;
  readonly modelledFigureNotice?: string;
}

export function buildM648HeterogeneousComputeResponse(
  section: HeterogeneousComputeSection | null
): M648HeterogeneousComputeResponse {
  const m645 = buildM645Manifest();
  const m646 = buildM646Manifest();
  const m647 = buildM647LedgerManifest();
  const m650 = buildM650CoreOptimizationManifest();
  const m651 = buildM651GeneralizationManifest();
  const m652 = buildM652ConsolidatedLedgerManifest();
  const measuredAdvantage = buildMeasuredAdvantageView();
  const llmInferenceAdvantage = buildLlmInferenceAdvantageView();
  const measuredKernelSearch = buildMeasuredKernelSearchView();

  const n1 = m646.amortization.points.find((p) => p.runsN === 1);
  const n10 = m646.amortization.points.find((p) => p.runsN === 10);
  const m650N1 = m650.amortization.points.find((p) => p.runsN === 1);
  const m650N10 = m650.amortization.points.find((p) => p.runsN === 10);
  if (!n1 || !n10 || !m650N1 || !m650N10) {
    throw new Error("Missing canonical amortization points N=1 or N=10");
  }

  const honesty: HeterogeneousHonestyBlock = {
    liveSubstrate: "CPU_LIVE",
    gpuTpuStatus: "NOT_AVAILABLE",
    virtualSiliconStatus: "SIMULATION_ONLY",
    scp4dStatus: "STUB_ONLY",
    physicalChipStatus: "NOT_ESTABLISHED",
    acquisitionGateStatus: "LOCKED_0_OF_5",
    customerSavingsStatus: "UNMEASURED_UNTIL_CUSTOMER_RUN",
    physicalBoardStatus: "NEEDS_REAL_BOARD",
    billingWritesEnabled: false,
    simulationCanOverrideCpuGate: false,
  };

  const summary = {
    canonicalCpuWorkloads: m645.canonicalWorkloads.length,
    meanNonComputeCostSharePct: m645.meanNonComputeCostSharePct,
    meanFullSystemValue: m645.meanFullSystemValue,
    initialHeldOutMapePct: m646.initialHeldOutMapePct,
    finalHeldOutMapePct: m646.finalHeldOutMapePct,
    heldOutErrorReductionPct: m646.heldOutErrorReductionPct,
    breakEvenNStar: m646.amortization.breakEvenNStar,
    n1NetImprovementPct: n1.netImprovementPct,
    n1Decision: n1.decision,
    n10NetImprovementPct: n10.netImprovementPct,
    n10Decision: n10.decision,
    rollbacksVerified: m646.rollbackChecks.length,
    simulatedTiersCount: m647.simulatedProfiles.length,
    vercelZeroSilentTmpFallback: m645.storageGuard.zeroSilentTmpFallbackOnVercel,
    ledgerLeavesVerified: `${m647.proofsVerified}/${m647.proofsTotal}`,
    ledgerTamperRejected: `${m647.tamperProbesRejected}/${m647.tamperProbesTotal}`,
    coreLoopMeanValueGainPct: m650.meanValueGainPct,
    coreLoopMeanResidualAbsErrorPct: m650.meanResidualAbsErrorPct,
    coreLoopBreakEvenNStar: m650.amortization.breakEvenNStar,
    coreLoopN1NetImprovementPct: m650N1.netImprovementPct,
    coreLoopN1Decision: m650N1.decision,
    coreLoopN10NetImprovementPct: m650N10.netImprovementPct,
    coreLoopN10Decision: m650N10.decision,
    heldOutValueCompoundingLiftPct: m651.meanValueCompoundingLiftPct,
    heldOutExplorationReductionPct: m651.meanWastedExplorationReductionPct,
    oodAbstentionsVerified: m651.oodAbstentionsVerified,
    consolidatedLeavesVerified: `${m652.proofsVerified}/${m652.proofsTotal}`,
    consolidatedTamperRejected: `${m652.tamperProbesRejected}/${m652.tamperProbesTotal}`,
  };

  const ledgerSlice = {
    milestone: m647.milestone,
    status: m647.status,
    heterogeneousComputeMerkleRoot: m647.heterogeneousComputeMerkleRoot,
    leaves: m647.leaves,
    proofsVerified: m647.proofsVerified,
    proofsTotal: m647.proofsTotal,
    tamperProbesRejected: m647.tamperProbesRejected,
    tamperProbesTotal: m647.tamperProbesTotal,
  };

  const consolidatedLedgerSlice = {
    milestone: m652.milestone,
    status: m652.status,
    parentM647MerkleRoot: m652.parentM647MerkleRoot,
    consolidatedCoreMerkleRoot: m652.consolidatedCoreMerkleRoot,
    leaves: m652.leaves,
    proofsVerified: m652.proofsVerified,
    proofsTotal: m652.proofsTotal,
    tamperProbesRejected: m652.tamperProbesRejected,
    tamperProbesTotal: m652.tamperProbesTotal,
  };

  const basePayload = {
    ok: true as const,
    milestone: M648_MILESTONE,
    consolidationMilestone: M653_CONSOLIDATION_MILESTONE,
    route: "/api/v1/orchestrator/heterogeneous-compute" as const,
    readOnly: true as const,
    section: (section ?? "full") as HeterogeneousComputeSection | "full",
    status: m647.status,
    consolidatedStatus: m652.status,
    heterogeneousComputeMerkleRoot: m647.heterogeneousComputeMerkleRoot,
    consolidatedCoreMerkleRoot: m652.consolidatedCoreMerkleRoot,
    honesty,
    summary,
    ...(section === null || section === "instrumentation" ? { instrumentation: m645 } : {}),
    ...(section === null || section === "residual" ? { residual: m646 } : {}),
    ...(section === null || section === "topology" ? { topology: m647.simulatedProfiles } : {}),
    ...(section === null || section === "ledger" ? { ledger: ledgerSlice } : {}),
    ...(section === null || section === "coreLoop" ? { coreLoop: m650 } : {}),
    ...(section === null || section === "generalization" ? { generalization: m651 } : {}),
    ...(section === null || section === "consolidatedLedger"
      ? { consolidatedLedger: consolidatedLedgerSlice }
      : {}),
    ...(section === null || section === "measuredAdvantage" ? { measuredAdvantage } : {}),
    ...(section === null || section === "llmInferenceAdvantage" ? { llmInferenceAdvantage } : {}),
    ...(section === null || section === "measuredKernelSearch" ? { measuredKernelSearch } : {}),
    modelledFigureNotice: measuredAdvantage.modelledFigureNotice,
  };

  return {
    ...basePayload,
    payloadSha256: sha256Canonical(basePayload),
  };
}

export interface HeterogeneousComputeCardView {
  readonly milestone: typeof M648_MILESTONE;
  readonly consolidationMilestone: typeof M653_CONSOLIDATION_MILESTONE;
  readonly merkleRootFull: string;
  readonly merkleRootShort: string;
  readonly consolidatedMerkleRootFull: string;
  readonly consolidatedMerkleRootShort: string;
  readonly payloadSha256Full: string;
  readonly payloadSha256Short: string;
  readonly meanNonComputeCostSharePct: number;
  readonly meanFullSystemValue: number;
  readonly initialHeldOutMapePct: number;
  readonly finalHeldOutMapePct: number;
  readonly heldOutErrorReductionPct: number;
  readonly breakEvenNStar: number;
  readonly n1NetImprovementPct: number;
  readonly n1Decision: "PROMOTED" | "NOT_PROMOTED";
  readonly n10NetImprovementPct: number;
  readonly n10Decision: "PROMOTED" | "NOT_PROMOTED";
  readonly rollbacksVerified: number;
  readonly vercelZeroSilentTmpFallback: boolean;
  readonly workloads: M645FiveTermManifest["canonicalWorkloads"];
  readonly simulatedProfiles: M647HeterogeneousLedgerManifest["simulatedProfiles"];
  readonly ledgerLeavesVerified: string;
  readonly ledgerTamperRejected: string;
  readonly coreLoopMeanValueGainPct: number;
  readonly coreLoopMeanResidualAbsErrorPct: number;
  readonly coreLoopBreakEvenNStar: number;
  readonly coreLoopN1NetImprovementPct: number;
  readonly coreLoopN1Decision: "PROMOTED" | "NOT_PROMOTED";
  readonly coreLoopN10NetImprovementPct: number;
  readonly coreLoopN10Decision: "PROMOTED" | "NOT_PROMOTED";
  readonly experienceRecords: M650CoreOptimizationManifest["experienceRecords"];
  readonly heldOutValueCompoundingLiftPct: number;
  readonly heldOutExplorationReductionPct: number;
  readonly oodAbstentionsVerified: number;
  readonly heldOutEvaluations: M651GeneralizationManifest["heldOutEvaluations"];
  readonly oodControlEvaluations: M651GeneralizationManifest["oodControlEvaluations"];
  readonly blackwellRegimes: M651GeneralizationManifest["blackwellComparison"]["regimes"];
  readonly blackwellPositioningStatement: string;
  readonly consolidatedLeavesVerified: string;
  readonly consolidatedTamperRejected: string;
  readonly measuredAdvantage: MeasuredAdvantageView;
  readonly llmInferenceAdvantage: LlmInferenceAdvantageView;
  readonly measuredKernelSearch: MeasuredKernelSearchView;
}

export function buildHeterogeneousComputeCardView(): HeterogeneousComputeCardView {
  const full = buildM648HeterogeneousComputeResponse(null);
  const m645 = buildM645Manifest();
  const m647 = buildM647LedgerManifest();
  const m650 = buildM650CoreOptimizationManifest();
  const m651 = buildM651GeneralizationManifest();
  return {
    milestone: M648_MILESTONE,
    consolidationMilestone: M653_CONSOLIDATION_MILESTONE,
    merkleRootFull: full.heterogeneousComputeMerkleRoot,
    merkleRootShort: full.heterogeneousComputeMerkleRoot.slice(0, 12),
    consolidatedMerkleRootFull: full.consolidatedCoreMerkleRoot,
    consolidatedMerkleRootShort: full.consolidatedCoreMerkleRoot.slice(0, 12),
    payloadSha256Full: full.payloadSha256,
    payloadSha256Short: full.payloadSha256.slice(0, 12),
    meanNonComputeCostSharePct: full.summary.meanNonComputeCostSharePct,
    meanFullSystemValue: full.summary.meanFullSystemValue,
    initialHeldOutMapePct: full.summary.initialHeldOutMapePct,
    finalHeldOutMapePct: full.summary.finalHeldOutMapePct,
    heldOutErrorReductionPct: full.summary.heldOutErrorReductionPct,
    breakEvenNStar: full.summary.breakEvenNStar,
    n1NetImprovementPct: full.summary.n1NetImprovementPct,
    n1Decision: full.summary.n1Decision,
    n10NetImprovementPct: full.summary.n10NetImprovementPct,
    n10Decision: full.summary.n10Decision,
    rollbacksVerified: full.summary.rollbacksVerified,
    vercelZeroSilentTmpFallback: full.summary.vercelZeroSilentTmpFallback,
    workloads: m645.canonicalWorkloads,
    simulatedProfiles: m647.simulatedProfiles,
    ledgerLeavesVerified: full.summary.ledgerLeavesVerified,
    ledgerTamperRejected: full.summary.ledgerTamperRejected,
    coreLoopMeanValueGainPct: full.summary.coreLoopMeanValueGainPct,
    coreLoopMeanResidualAbsErrorPct: full.summary.coreLoopMeanResidualAbsErrorPct,
    coreLoopBreakEvenNStar: full.summary.coreLoopBreakEvenNStar,
    coreLoopN1NetImprovementPct: full.summary.coreLoopN1NetImprovementPct,
    coreLoopN1Decision: full.summary.coreLoopN1Decision,
    coreLoopN10NetImprovementPct: full.summary.coreLoopN10NetImprovementPct,
    coreLoopN10Decision: full.summary.coreLoopN10Decision,
    experienceRecords: m650.experienceRecords,
    heldOutValueCompoundingLiftPct: full.summary.heldOutValueCompoundingLiftPct,
    heldOutExplorationReductionPct: full.summary.heldOutExplorationReductionPct,
    oodAbstentionsVerified: full.summary.oodAbstentionsVerified,
    heldOutEvaluations: m651.heldOutEvaluations,
    oodControlEvaluations: m651.oodControlEvaluations,
    blackwellRegimes: m651.blackwellComparison.regimes,
    blackwellPositioningStatement: m651.blackwellComparison.positioningStatement,
    consolidatedLeavesVerified: full.summary.consolidatedLeavesVerified,
    consolidatedTamperRejected: full.summary.consolidatedTamperRejected,
    measuredAdvantage: buildMeasuredAdvantageView(),
    llmInferenceAdvantage: buildLlmInferenceAdvantageView(),
    measuredKernelSearch: buildMeasuredKernelSearchView(),
  };
}
