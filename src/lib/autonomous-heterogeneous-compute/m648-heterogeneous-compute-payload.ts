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

/**
 * M648 - Read-only Autonomous Heterogeneous Compute Intelligence Payload & View Builder.
 * Kept separate from src/app/api/v1/orchestrator/heterogeneous-compute/route.ts
 * to satisfy Next.js 16 route export restrictions.
 */

export const M648_MILESTONE = "M648" as const;

export const VALID_HETEROGENEOUS_SECTIONS = [
  "summary",
  "instrumentation",
  "residual",
  "topology",
  "ledger",
  "honesty",
] as const;

export type HeterogeneousComputeSection = (typeof VALID_HETEROGENEOUS_SECTIONS)[number];

export type HeterogeneousQueryParseResult =
  | { readonly ok: true; readonly section: HeterogeneousComputeSection | null }
  | { readonly ok: false; readonly errorCode: "INVALID_QUERY_SECTION"; readonly allowedSections: readonly string[] };

export function parseHeterogeneousComputeQuery(
  searchParams: URLSearchParams
): HeterogeneousQueryParseResult {
  const raw = searchParams.get("section");
  if (raw === null || raw.trim() === "") {
    return { ok: true, section: null };
  }
  const normalized = raw.trim().toLowerCase();
  if ((VALID_HETEROGENEOUS_SECTIONS as readonly string[]).includes(normalized)) {
    return { ok: true, section: normalized as HeterogeneousComputeSection };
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
  readonly route: "/api/v1/orchestrator/heterogeneous-compute";
  readonly readOnly: true;
  readonly section: HeterogeneousComputeSection | "full";
  readonly status: "HETEROGENEOUS_COMPUTE_LEDGER_SEALED";
  readonly heterogeneousComputeMerkleRoot: string;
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
}

export function buildM648HeterogeneousComputeResponse(
  section: HeterogeneousComputeSection | null
): M648HeterogeneousComputeResponse {
  const m645 = buildM645Manifest();
  const m646 = buildM646Manifest();
  const m647 = buildM647LedgerManifest();

  const n1 = m646.amortization.points.find((p) => p.runsN === 1);
  const n10 = m646.amortization.points.find((p) => p.runsN === 10);
  if (!n1 || !n10) {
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

  const basePayload = {
    ok: true as const,
    milestone: M648_MILESTONE,
    route: "/api/v1/orchestrator/heterogeneous-compute" as const,
    readOnly: true as const,
    section: (section ?? "full") as HeterogeneousComputeSection | "full",
    status: m647.status,
    heterogeneousComputeMerkleRoot: m647.heterogeneousComputeMerkleRoot,
    honesty,
    summary,
    ...(section === null || section === "instrumentation" ? { instrumentation: m645 } : {}),
    ...(section === null || section === "residual" ? { residual: m646 } : {}),
    ...(section === null || section === "topology" ? { topology: m647.simulatedProfiles } : {}),
    ...(section === null || section === "ledger" ? { ledger: ledgerSlice } : {}),
  };

  return {
    ...basePayload,
    payloadSha256: sha256Canonical(basePayload),
  };
}

export interface HeterogeneousComputeCardView {
  readonly milestone: typeof M648_MILESTONE;
  readonly merkleRootFull: string;
  readonly merkleRootShort: string;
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
}

export function buildHeterogeneousComputeCardView(): HeterogeneousComputeCardView {
  const full = buildM648HeterogeneousComputeResponse(null);
  const m645 = buildM645Manifest();
  const m647 = buildM647LedgerManifest();
  return {
    milestone: M648_MILESTONE,
    merkleRootFull: full.heterogeneousComputeMerkleRoot,
    merkleRootShort: full.heterogeneousComputeMerkleRoot.slice(0, 12),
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
  };
}
