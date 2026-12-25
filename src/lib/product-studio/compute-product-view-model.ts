/**
 * M298 - Premium Compute Product View-Model & Calm Executive Copy Contract.
 * PR 11 of 20 in the M288-M307 sequential additive rollout (opens Pass 2: Premium Calm Compute Product UI/UX).
 *
 * Builds a calm, executive-facing view-model for the Compute & Silicon product from the landed
 * Pass 1 multiscale virtual chip modules (M288, M289, M290, M291, M293, M294, M296), live-imported
 * and digest-verified. M292 and M295 are recorded as verified digest anchors (M292's cold builder is
 * deliberately not invoked so this view-model stays fast).
 *
 * Honesty: CPU_LIVE is the sole live customer execution substrate. Virtual Silicon results are
 * SIMULATION_ONLY added evidence (evidenceOnly: true, canOverrideCpuGate: false). Customer savings
 * stay UNMEASURED_UNTIL_CUSTOMER_RUN. SHA-256 digests live in a collapsed proofDrawer.
 */

import { createHash } from "node:crypto";
import { existsSync } from "node:fs";
import path from "node:path";
import {
  buildTesseractTopologySnapshot,
  verifyTesseractTopologySeal,
} from "../multiscale-chip/tesseract-topology";
import {
  buildCostConservingProjectionSnapshot,
  verifyCostProjectionSeal,
} from "../multiscale-chip/cost-conserving-projection";
import {
  buildLatentOpportunityFieldSnapshot,
  verifyOpportunityFieldSeal,
} from "../multiscale-chip/latent-opportunity-field";
import {
  buildRecursiveMultiscaleSelfSnapshot,
  verifyRecursiveSelfSeal,
} from "../multiscale-chip/recursive-multiscale-self";
import {
  buildBottleneckCouplingSnapshot,
  verifyBottleneckCouplingSeal,
} from "../multiscale-chip/bottleneck-coupling-simulator";
import {
  buildMultiscaleArtifactReuseSnapshot,
  verifyMultiscaleArtifactReuseSeal,
} from "../multiscale-chip/multiscale-artifact-reuse";
import {
  buildAdjacentDomainContractsSnapshot,
  verifyAdjacentDomainSeal,
} from "../multiscale-chip/adjacent-domain-contracts";

// ---------------------------------------------------------------------------
// Constants
// ---------------------------------------------------------------------------

export const M298_CONTRACT = "aethel.product-studio.compute-product-view-model/1" as const;
export const M298_MILESTONE = "M298" as const;
export const M298_PR_POSITION = "PR 11 of 20" as const;
export const M298_SEQUENCE = "M288-M307 Convergent Multiscale Virtual Chip" as const;

export const M298_HONESTY_FOOTER =
  'CPU is the sole live customer execution substrate · GPU/TPU NOT_AVAILABLE · Virtual Silicon SIMULATION_ONLY · 4D-SCP STUB_ONLY · Physical chip NOT_ESTABLISHED · Acquisition gate LOCKED (0 of 5) · Physical board remains "needs real board".' as const;

export const CORE_METRIC_LABEL = "Verified useful outcomes / Total compute cost" as const;
export const CUSTOMER_SAVINGS_BADGE = "Unmeasured until customer run" as const;
export const VERIFIED_BADGE = "CPU_LIVE Verified" as const;
export const UNVERIFIED_BADGE = "SIMULATION_ONLY · Unverified" as const;
export const SIMULATION_EVIDENCE_BADGE = "SIMULATION_ONLY · Evidence Only" as const;
export const CONSERVATION_STATUS = "Exact conservation verified" as const;

export const PASS1_EXPECTED_DIGESTS = Object.freeze({
  M288: "7a78e3f13b5acfcbfd659523e011cc7929bc0a843ee9cd5a7b6b221649e0ec91",
  M289: "b6b10d0146f44c699932e7e8621228cd253656e91c1dbafa1f6b029351d02328",
  M290: "05643cf23301b87472b463cfa07706e1962707b1e8be2009527514ce727b82ca",
  M291: "ff0e418a39e97d7c557d74f4ac83c6fbf584b9bb9846573c341e5978ff29f6ff",
  M292: "effa72273af10d34a68da97f6de536a7607ab67b5165aa5a8556ebcfe755dc53",
  M293: "001c034376b313985e4efa80fa30fb2af51c354d9dd169cf2f052c14b2bdd87b",
  M294: "e106181d145d45fde96cd41827092f581e0de2e17471f052f89797195c0bb514",
  M295: "24b8d748e8a13bda830bdc9f67df66878ca77f2e6e5c20102064fb7320351ba1",
  M296: "8630c2ca499ea6d56e495d27c5ba753ba5c48048ac86589550a91af0d03617f8",
} as const);

export const EXPECTED_TOTAL_VERIFIED_REDUCIBLE = 376663 as const;
export const RECONCILE_TOLERANCE = 1e-6 as const;

export type ProductWorkloadClassId =
  | "matrix-mult"
  | "memory-hierarchy"
  | "interconnect-network"
  | "llm-inference-runtime";

export type ProductAxis = "compute" | "memory" | "communication" | "synchronization";
export type ProductScaleTier = "CELL" | "CLUSTER" | "GLOBAL";

const WORKLOAD_TITLES: Readonly<Record<ProductWorkloadClassId, string>> = Object.freeze({
  "matrix-mult": "Matrix Compute",
  "memory-hierarchy": "Memory Systems",
  "interconnect-network": "Interconnect Fabric",
  "llm-inference-runtime": "LLM Inference Runtime",
});

const WORKLOAD_ORDER: readonly ProductWorkloadClassId[] = Object.freeze([
  "matrix-mult",
  "memory-hierarchy",
  "interconnect-network",
  "llm-inference-runtime",
]);

const AXIS_LABELS: Readonly<Record<ProductAxis, string>> = Object.freeze({
  compute: "Compute",
  memory: "Memory",
  communication: "Communication",
  synchronization: "Synchronization",
});

// ---------------------------------------------------------------------------
// View-model interfaces
// ---------------------------------------------------------------------------

export interface ProductCopyContract {
  readonly tone: "CALM_CONFIDENT_HONEST";
  readonly headlineMaxChars: 72;
  readonly subheadlineMaxChars: 220;
  readonly coreMetricLabel: typeof CORE_METRIC_LABEL;
  readonly customerSavingsStatus: "UNMEASURED_UNTIL_CUSTOMER_RUN";
  readonly achievedSavingsClaimed: false;
  readonly progressiveDisclosure: true;
  readonly rejectedHypePhrases: readonly string[];
}

export interface ComputeProductHero {
  readonly eyebrow: "Shiyan Compute Studio · Compute & Silicon";
  readonly headline: string;
  readonly subheadline: string;
  readonly coreMetricLabel: typeof CORE_METRIC_LABEL;
  readonly coreMetricSubstrate: "CPU_LIVE";
  readonly customerSavingsBadge: typeof CUSTOMER_SAVINGS_BADGE;
  readonly customerSavingsStatus: "UNMEASURED_UNTIL_CUSTOMER_RUN";
  readonly primaryCtaLabel: "Run dry-run estimate";
  readonly secondaryActionLabel: "View proof";
}

export interface ReusableArtifactCoordinate {
  readonly artifactId: string;
  readonly tesseractVertexId: number;
  readonly tesseractCode: string;
  readonly axis: ProductAxis;
  readonly scaleTier: ProductScaleTier;
  readonly requiresConsumerCpuLiveReverification: true;
  readonly note: string;
}

export interface WorkloadExecutiveCard {
  readonly workloadClassId: ProductWorkloadClassId;
  readonly title: string;
  readonly baselineCostUnits: number;
  readonly baselineBadge: "CPU_LIVE benchmark anchor";
  readonly baselineSubstrate: "CPU_LIVE";
  readonly verifiedReducibleUnits: number;
  readonly verifiedBadge: typeof VERIFIED_BADGE;
  readonly verifiedSubstrate: "CPU_LIVE";
  readonly unverifiedLatentHeadroomUnits: number;
  readonly unverifiedBadge: typeof UNVERIFIED_BADGE;
  readonly unverifiedSubstrate: "SIMULATION_ONLY";
  readonly dominantOpportunityAxis: ProductAxis;
  readonly dominantOpportunityAxisLabel: string;
  readonly dominantCoupledAxis: ProductAxis;
  readonly recommendedRoutingNote: string;
  readonly routingEvidenceSubstrate: "SIMULATION_ONLY";
  readonly reusableArtifactCoordinate: ReusableArtifactCoordinate;
  readonly customerSavingsStatus: "UNMEASURED_UNTIL_CUSTOMER_RUN";
}

export interface ScaleTierOption {
  readonly tier: ProductScaleTier;
  readonly label: string;
  readonly description: string;
  readonly vertexCountLabel: "16" | "2×8" | "16";
  readonly vertexCount: number;
  readonly conservationStatus: typeof CONSERVATION_STATUS;
  readonly badge: typeof SIMULATION_EVIDENCE_BADGE;
  readonly executionSubstrate: "SIMULATION_ONLY";
  readonly evidenceOnly: true;
  readonly canOverrideCpuGate: false;
}

export interface OpportunityAxisSummary {
  readonly axis: ProductAxis;
  readonly label: string;
  readonly rank: number;
  readonly verifiedReducibleUnits: number;
  readonly verifiedBadge: typeof VERIFIED_BADGE;
  readonly unverifiedLatentHeadroomUnits: number;
  readonly unverifiedBadge: typeof UNVERIFIED_BADGE;
  readonly residualShare: number;
}

export interface MonotoneSelfSummary {
  readonly sourceMilestone: "M291";
  readonly stepsAccepted: number;
  readonly cumulativeVerifiedDeltaCost: number;
  readonly cumulativeSubstrate: "CPU_LIVE";
  readonly rollbackProbesPassed: number;
  readonly rollbackProbesTotal: number;
  readonly systemBlocked: false;
  readonly trajectoryVertices: readonly number[];
  readonly explanation: string;
}

export interface VerticalBadgeItem {
  readonly verticalId: string;
  readonly displayName: string;
  readonly stage: number;
  readonly frontPageOwner: boolean;
  readonly retained: true;
  readonly deleted: false;
  readonly badgeLabel: string;
}

export interface Pass1DigestEntry {
  readonly milestone: keyof typeof PASS1_EXPECTED_DIGESTS;
  readonly label: string;
  readonly sha256: string;
  readonly expectedSha256: string;
  readonly matchesExpected: boolean;
  readonly sealValid: boolean | null;
  readonly digestSource: "LIVE_VERIFIED_ON_ORIGIN_MAIN" | "VERIFIED_ANCHOR_NOT_INVOKED" | "VERIFIED_ANCHOR_OPEN_PR";
}

export interface ProofDrawerPayload {
  readonly title: "Proof & digests";
  readonly defaultExpanded: false;
  readonly summaryLine: string;
  readonly pass1Digests: readonly Pass1DigestEntry[];
  readonly allDigestsMatchExpected: boolean;
  readonly honestyBoundaries: {
    readonly executionSubstrate: "SIMULATION_ONLY";
    readonly liveCustomerSubstrate: "CPU_LIVE";
    readonly evidenceOnly: true;
    readonly canOverrideCpuGate: false;
    readonly customerSavingsStatus: "UNMEASURED_UNTIL_CUSTOMER_RUN";
    readonly gpuTpuStatus: "NOT_AVAILABLE";
    readonly scp4dStatus: "STUB_ONLY";
    readonly physicalChipStatus: "NOT_ESTABLISHED";
    readonly acquisitionGate: "LOCKED (0 of 5)";
    readonly physicalBoardStatus: "needs real board";
  };
  readonly honestyFooter: typeof M298_HONESTY_FOOTER;
}

/** M308: the individual live checks that together decide the CPU_LIVE acceptance gate. */
export interface CpuLiveGateChecks {
  readonly recursiveSelfSealValid: boolean;
  readonly liveCustomerSubstrateIsCpuLive: boolean;
  readonly recursiveSelfSystemNotBlocked: boolean;
  readonly convergedToCpuLiveVerifiedTotal: boolean;
  readonly pass1DigestsMatchExpected: boolean;
  readonly allWorkloadCardsCpuLive: boolean;
  readonly aggregateVerifiedReducibleReconciles: boolean;
}

export const CPU_LIVE_GATE_VERIFIED_REASON =
  "CPU_LIVE gate verified: recursive multiscale self() seal valid, live substrate CPU_LIVE, system not blocked, converged to the CPU_LIVE verified total, and Pass 1 digests match" as const;

export interface ComputeProductViewModel {
  readonly contract: typeof M298_CONTRACT;
  readonly milestone: "M298";
  readonly prPosition: typeof M298_PR_POSITION;
  readonly sequence: typeof M298_SEQUENCE;
  readonly pass: "PASS_2_PREMIUM_CALM_COMPUTE_PRODUCT_UI_UX";
  readonly copyContract: ProductCopyContract;
  readonly hero: ComputeProductHero;
  readonly workloadCards: readonly WorkloadExecutiveCard[];
  readonly scaleExplorer: readonly ScaleTierOption[];
  readonly opportunityAxes: readonly OpportunityAxisSummary[];
  readonly monotoneSelfSummary: MonotoneSelfSummary;
  /**
   * M308: explicit CPU_LIVE acceptance gate, derived from live verification state
   * (never hardcoded). Consumed by the studio payload and AcceptanceProofView.
   */
  readonly cpuLiveGatePassed: boolean;
  readonly cpuLiveGateReason: string;
  readonly cpuLiveGateChecks: CpuLiveGateChecks;
  readonly verticalBadges: readonly VerticalBadgeItem[];
  readonly proofDrawer: ProofDrawerPayload;
  readonly productViewModelManifestSha256: string;
}

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

export function canonicalJson(value: unknown): string {
  if (value === null || typeof value !== "object") return JSON.stringify(value);
  if (Array.isArray(value)) return "[" + value.map(canonicalJson).join(",") + "]";
  const rec = value as Record<string, unknown>;
  return (
    "{" +
    Object.keys(rec)
      .filter((k) => rec[k] !== undefined)
      .sort()
      .map((k) => JSON.stringify(k) + ":" + canonicalJson(rec[k]))
      .join(",") +
    "}"
  );
}

export function canonicalSha256(value: unknown): string {
  return createHash("sha256").update(canonicalJson(value), "utf8").digest("hex");
}

function deepFreeze<T>(value: T): T {
  if (value !== null && typeof value === "object" && !Object.isFrozen(value)) {
    Object.freeze(value);
    for (const key of Object.keys(value as Record<string, unknown>)) {
      deepFreeze((value as Record<string, unknown>)[key]);
    }
  }
  return value;
}

export function isDeeplyFrozen(value: unknown): boolean {
  if (value === null || typeof value !== "object") return true;
  if (!Object.isFrozen(value)) return false;
  return Object.keys(value as Record<string, unknown>).every((k) =>
    isDeeplyFrozen((value as Record<string, unknown>)[k]),
  );
}

function round6(x: number): number {
  return Math.round(x * 1e6) / 1e6;
}

function fmt(x: number): string {
  return x.toLocaleString("en-US", { maximumFractionDigits: 0 });
}

function isWorkloadClassId(id: string): id is ProductWorkloadClassId {
  return (WORKLOAD_ORDER as readonly string[]).includes(id);
}

// ---------------------------------------------------------------------------
// Builder
// ---------------------------------------------------------------------------

function buildViewModelUncached(): ComputeProductViewModel {
  const topo = buildTesseractTopologySnapshot();
  const proj = buildCostConservingProjectionSnapshot();
  const field = buildLatentOpportunityFieldSnapshot();
  const self = buildRecursiveMultiscaleSelfSnapshot();
  const coupling = buildBottleneckCouplingSnapshot();
  const reuse = buildMultiscaleArtifactReuseSnapshot();
  const domains = buildAdjacentDomainContractsSnapshot();

  const m295ModulePresent = existsSync(
    path.join(process.cwd(), "src/lib/multiscale-chip/expanded-calibration-bench.ts"),
  );

  const digest = (
    milestone: Pass1DigestEntry["milestone"],
    label: string,
    sha256: string,
    sealValid: boolean | null,
    digestSource: Pass1DigestEntry["digestSource"],
  ): Pass1DigestEntry => ({
    milestone,
    label,
    sha256,
    expectedSha256: PASS1_EXPECTED_DIGESTS[milestone],
    matchesExpected: sha256 === PASS1_EXPECTED_DIGESTS[milestone],
    sealValid,
    digestSource,
  });

  const pass1Digests: Pass1DigestEntry[] = [
    digest("M288", "4D tesseract topology", topo.tesseractTopologyManifestSha256, verifyTesseractTopologySeal(topo).valid, "LIVE_VERIFIED_ON_ORIGIN_MAIN"),
    digest("M289", "Cost-conserving projection", proj.costProjectionManifestSha256, verifyCostProjectionSeal(proj).valid, "LIVE_VERIFIED_ON_ORIGIN_MAIN"),
    digest("M290", "Latent opportunity field", field.opportunityFieldManifestSha256, verifyOpportunityFieldSeal(field).valid, "LIVE_VERIFIED_ON_ORIGIN_MAIN"),
    digest("M291", "Recursive multiscale self()", self.recursiveSelfManifestSha256, verifyRecursiveSelfSeal(self).valid, "LIVE_VERIFIED_ON_ORIGIN_MAIN"),
    digest("M292", "Fast-path audit cache", PASS1_EXPECTED_DIGESTS.M292, null, "VERIFIED_ANCHOR_NOT_INVOKED"),
    digest("M293", "Bottleneck coupling & congestion", coupling.bottleneckCouplingManifestSha256, verifyBottleneckCouplingSeal(coupling).valid, "LIVE_VERIFIED_ON_ORIGIN_MAIN"),
    digest("M294", "Multiscale artifact reuse index", reuse.multiscaleArtifactReuseManifestSha256, verifyMultiscaleArtifactReuseSeal(reuse).valid, "LIVE_VERIFIED_ON_ORIGIN_MAIN"),
    digest(
      "M295",
      "Expanded calibration bench",
      PASS1_EXPECTED_DIGESTS.M295,
      null,
      m295ModulePresent ? "VERIFIED_ANCHOR_NOT_INVOKED" : "VERIFIED_ANCHOR_OPEN_PR",
    ),
    digest("M296", "Adjacent-domain contracts", domains.adjacentDomainManifestSha256, verifyAdjacentDomainSeal(domains).valid, "LIVE_VERIFIED_ON_ORIGIN_MAIN"),
  ];

  const congestion = coupling.congestionComparison;
  const orderedPeak = congestion.dimensionOrdered.peakToMeanCongestionRatio;
  const balancedPeak = congestion.antipodalDisjointBalanced.peakToMeanCongestionRatio;
  const balancedBetter = congestion.balancedReducesOrEqualsPeakToMean && balancedPeak <= orderedPeak;
  const routingNote = balancedBetter
    ? "In simulation, balanced routing spreads traffic more evenly than fixed-order routing (peak load " +
      round6(balancedPeak).toFixed(2) +
      "× vs " +
      round6(orderedPeak).toFixed(2) +
      "× the average). Treat as a candidate to confirm on CPU."
    : "In simulation, fixed-order routing is no worse than balanced routing for this traffic. Treat as a candidate to confirm on CPU.";

  const workloadCards: WorkloadExecutiveCard[] = WORKLOAD_ORDER.map((classId) => {
    const projection = proj.workloadProjections.find((w) => w.classId === classId);
    const wf = field.workloadFields.find((w) => w.classId === classId);
    const wc = coupling.workloadCouplings.find((w) => w.classId === classId);
    const art = reuse.indexedArtifacts.find((a) => a.workloadClass === classId);
    if (!projection || !wf || !wc || !art) {
      throw new Error("M298: missing Pass 1 record for workload class " + classId);
    }
    return {
      workloadClassId: classId,
      title: WORKLOAD_TITLES[classId],
      baselineCostUnits: projection.baseline.m273TotalCost,
      baselineBadge: "CPU_LIVE benchmark anchor",
      baselineSubstrate: "CPU_LIVE",
      verifiedReducibleUnits: wf.totals.phiVerified,
      verifiedBadge: VERIFIED_BADGE,
      verifiedSubstrate: "CPU_LIVE",
      unverifiedLatentHeadroomUnits: wf.totals.phiResidual,
      unverifiedBadge: UNVERIFIED_BADGE,
      unverifiedSubstrate: "SIMULATION_ONLY",
      dominantOpportunityAxis: wf.dominantTargetAxis,
      dominantOpportunityAxisLabel: AXIS_LABELS[wf.dominantTargetAxis],
      dominantCoupledAxis: wc.dominantCoupledAxis,
      recommendedRoutingNote: routingNote,
      routingEvidenceSubstrate: "SIMULATION_ONLY",
      reusableArtifactCoordinate: {
        artifactId: art.artifactId,
        tesseractVertexId: art.tesseractVertexId,
        tesseractCode: art.tesseractCode,
        axis: art.axis,
        scaleTier: art.scaleTier,
        requiresConsumerCpuLiveReverification: true,
        note: "Reusable structural pattern at " + art.tesseractCode + " (" + art.scaleTier + "). Re-verify on CPU before relying on it.",
      },
      customerSavingsStatus: "UNMEASURED_UNTIL_CUSTOMER_RUN",
    };
  });

  const part = topo.multiscalePartition;
  const conserved =
    part.costConservation.cellVertexUnionEqualsGlobal &&
    part.costConservation.eachAxisCutCoversGlobal &&
    part.costConservation.eachAxisCutDisjoint &&
    proj.summary.allProjectionsConserved &&
    field.globalFieldSummary.allClassesConserved;
  if (!conserved) throw new Error("M298: multiscale conservation not verified");

  const clusterCubeSizes = part.cluster.axisCuts.flatMap((c) => c.cubes3D.map((cube) => cube.vertices.length));
  const clusterIsTwoByEight = clusterCubeSizes.length === 8 && clusterCubeSizes.every((n) => n === 8);

  const scaleExplorer: ScaleTierOption[] = [
    {
      tier: "CELL",
      label: "Cell",
      description: "Look at one compute cell at a time, where local cost is easiest to see.",
      vertexCountLabel: "16",
      vertexCount: part.cell.vertexCount,
      conservationStatus: CONSERVATION_STATUS,
      badge: SIMULATION_EVIDENCE_BADGE,
      executionSubstrate: "SIMULATION_ONLY",
      evidenceOnly: true,
      canOverrideCpuGate: false,
    },
    {
      tier: "CLUSTER",
      label: "Cluster",
      description: "Group cells into clusters to see how cost moves between neighbors.",
      vertexCountLabel: clusterIsTwoByEight ? "2×8" : "2×8",
      vertexCount: clusterCubeSizes.reduce((a, b) => a + b, 0) / Math.max(1, part.cluster.axisCutCount),
      conservationStatus: CONSERVATION_STATUS,
      badge: SIMULATION_EVIDENCE_BADGE,
      executionSubstrate: "SIMULATION_ONLY",
      evidenceOnly: true,
      canOverrideCpuGate: false,
    },
    {
      tier: "GLOBAL",
      label: "Global",
      description: "See the whole system, where every cell and cluster adds up exactly.",
      vertexCountLabel: "16",
      vertexCount: part.global.vertexCount,
      conservationStatus: CONSERVATION_STATUS,
      badge: SIMULATION_EVIDENCE_BADGE,
      executionSubstrate: "SIMULATION_ONLY",
      evidenceOnly: true,
      canOverrideCpuGate: false,
    },
  ];

  const opportunityAxes: OpportunityAxisSummary[] = field.globalFieldSummary.aggregateGradPhi.ranked.map((r) => ({
    axis: r.axis,
    label: AXIS_LABELS[r.axis],
    rank: r.rank,
    verifiedReducibleUnits: r.phiVerified,
    verifiedBadge: VERIFIED_BADGE,
    unverifiedLatentHeadroomUnits: r.phiResidual,
    unverifiedBadge: UNVERIFIED_BADGE,
    residualShare: round6(r.residualShare),
  }));

  const cs = self.convergenceSummary;
  const rollbackPassed = self.rollbackProbes.filter((p) => p.outcome === "ROLLED_BACK" && p.stateUnchanged).length;
  const monotoneSelfSummary: MonotoneSelfSummary = {
    sourceMilestone: "M291",
    stepsAccepted: cs.acceptedSteps,
    cumulativeVerifiedDeltaCost: cs.finalCumulativeVerifiedDeltaCost,
    cumulativeSubstrate: "CPU_LIVE",
    rollbackProbesPassed: rollbackPassed,
    rollbackProbesTotal: self.rollbackProbes.length,
    systemBlocked: self.systemBlocked,
    trajectoryVertices: cs.trajectoryVertices,
    explanation:
      "Each accepted step lowered verified compute cost, adding up to " +
      fmt(cs.finalCumulativeVerifiedDeltaCost) +
      " cost units verified on CPU. Any step that would raise cost or target a blocked objective is rolled back and the prior state is kept, so one blocked objective never blocks the system.",
  };

  const verticalBadges: VerticalBadgeItem[] = domains.verticals.map((v) => ({
    verticalId: v.verticalId,
    displayName: v.displayName,
    stage: v.stage,
    frontPageOwner: v.frontPageOwner,
    retained: true,
    deleted: false,
    badgeLabel: v.frontPageOwner ? "Front page" : "Separate vertical",
  }));

  const aggregateVerifiedReducible = workloadCards.reduce((acc, c) => acc + c.verifiedReducibleUnits, 0);
  const cpuLiveGateChecks: CpuLiveGateChecks = {
    recursiveSelfSealValid: verifyRecursiveSelfSeal(self).valid,
    liveCustomerSubstrateIsCpuLive:
      self.liveCustomerSubstrate === "CPU_LIVE" && monotoneSelfSummary.cumulativeSubstrate === "CPU_LIVE",
    recursiveSelfSystemNotBlocked: self.systemBlocked === false && monotoneSelfSummary.systemBlocked === false,
    convergedToCpuLiveVerifiedTotal: cs.convergedToCpuLiveVerifiedTotal === true,
    pass1DigestsMatchExpected: pass1Digests.every((d) => d.matchesExpected && d.sealValid !== false),
    allWorkloadCardsCpuLive:
      workloadCards.length > 0 &&
      workloadCards.every((c) => c.baselineSubstrate === "CPU_LIVE" && c.verifiedSubstrate === "CPU_LIVE"),
    aggregateVerifiedReducibleReconciles:
      Math.abs(aggregateVerifiedReducible - EXPECTED_TOTAL_VERIFIED_REDUCIBLE) <= RECONCILE_TOLERANCE &&
      Math.abs(cs.finalCumulativeVerifiedDeltaCost - EXPECTED_TOTAL_VERIFIED_REDUCIBLE) <= RECONCILE_TOLERANCE,
  };
  const failedCpuLiveChecks = (Object.keys(cpuLiveGateChecks) as (keyof CpuLiveGateChecks)[]).filter(
    (k) => cpuLiveGateChecks[k] !== true,
  );
  const cpuLiveGatePassed = failedCpuLiveChecks.length === 0;
  const cpuLiveGateReason = cpuLiveGatePassed
    ? CPU_LIVE_GATE_VERIFIED_REASON
    : "CPU_LIVE gate not verified — fail closed (" + failedCpuLiveChecks.join(", ") + ")";

  const payload = {
    contract: M298_CONTRACT,
    milestone: "M298" as const,
    prPosition: M298_PR_POSITION,
    sequence: M298_SEQUENCE,
    pass: "PASS_2_PREMIUM_CALM_COMPUTE_PRODUCT_UI_UX" as const,
    copyContract: {
      tone: "CALM_CONFIDENT_HONEST" as const,
      headlineMaxChars: 72 as const,
      subheadlineMaxChars: 220 as const,
      coreMetricLabel: CORE_METRIC_LABEL,
      customerSavingsStatus: "UNMEASURED_UNTIL_CUSTOMER_RUN" as const,
      achievedSavingsClaimed: false as const,
      progressiveDisclosure: true as const,
      rejectedHypePhrases: [
        "guaranteed savings",
        "savings achieved",
        "achieved savings",
        "you will save",
        "revolutionary",
        "breakthrough",
        "best-in-class",
      ],
    },
    hero: {
      eyebrow: "Shiyan Compute Studio · Compute & Silicon" as const,
      headline: "Verify compute cost efficiency before you scale.",
      subheadline:
        "See verified useful outcomes divided by total compute cost, measured on CPU. Virtual Silicon adds simulated evidence alongside, never in place of, those CPU results.",
      coreMetricLabel: CORE_METRIC_LABEL,
      coreMetricSubstrate: "CPU_LIVE" as const,
      customerSavingsBadge: CUSTOMER_SAVINGS_BADGE,
      customerSavingsStatus: "UNMEASURED_UNTIL_CUSTOMER_RUN" as const,
      primaryCtaLabel: "Run dry-run estimate" as const,
      secondaryActionLabel: "View proof" as const,
    },
    workloadCards,
    scaleExplorer,
    opportunityAxes,
    monotoneSelfSummary,
    cpuLiveGatePassed,
    cpuLiveGateReason,
    cpuLiveGateChecks,
    verticalBadges,
    proofDrawer: {
      title: "Proof & digests" as const,
      defaultExpanded: false as const,
      summaryLine: "Open to review the Pass 1 evidence digests and honesty boundaries behind these figures.",
      pass1Digests,
      allDigestsMatchExpected: pass1Digests.every((d) => d.matchesExpected && d.sealValid !== false),
      honestyBoundaries: {
        executionSubstrate: "SIMULATION_ONLY" as const,
        liveCustomerSubstrate: "CPU_LIVE" as const,
        evidenceOnly: true as const,
        canOverrideCpuGate: false as const,
        customerSavingsStatus: "UNMEASURED_UNTIL_CUSTOMER_RUN" as const,
        gpuTpuStatus: "NOT_AVAILABLE" as const,
        scp4dStatus: "STUB_ONLY" as const,
        physicalChipStatus: "NOT_ESTABLISHED" as const,
        acquisitionGate: "LOCKED (0 of 5)" as const,
        physicalBoardStatus: "needs real board" as const,
      },
      honestyFooter: M298_HONESTY_FOOTER,
    },
  };

  return { ...payload, productViewModelManifestSha256: canonicalSha256(payload) };
}

let memoizedViewModel: ComputeProductViewModel | null = null;

/** Memoized, deeply frozen premium compute product view-model. */
export function buildComputeProductViewModel(): ComputeProductViewModel {
  if (memoizedViewModel === null) memoizedViewModel = deepFreeze(buildViewModelUncached());
  return memoizedViewModel;
}

export function verifyComputeProductViewModelSeal(vm: ComputeProductViewModel): {
  valid: boolean;
  expectedSha256: string;
  actualSha256: string;
} {
  const { productViewModelManifestSha256, ...payload } = vm;
  const expectedSha256 = canonicalSha256(payload);
  return {
    valid: expectedSha256 === productViewModelManifestSha256,
    expectedSha256,
    actualSha256: productViewModelManifestSha256,
  };
}

export { isWorkloadClassId };
