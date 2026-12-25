/**
 * M305 - Read-Only Product Studio API snapshot builder.
 * PR 18 of 20 in the M288-M307 sequential additive rollout (Pass 2: Premium Calm Compute Product UI/UX).
 *
 * Builds the calm Compute Product Studio payload served by
 * GET /api/v1/orchestrator/compute-product-studio from landed modules on origin/main:
 * M298 (compute product view-model), M290 (latent opportunity field), M293 (bottleneck coupling),
 * M295 (expanded calibration bench) and M296 (adjacent-domain contracts), each live-imported and
 * digest-verified. M292's published fast-path audit cache digest and M282's certificate digest are
 * carried as published anchors; M292's cold builder is deliberately not invoked so the API stays fast.
 *
 * The studioPayload carries the calm UI fields (hero, workloads, selectedWorkloadClass,
 * topologySummary, opportunityFieldByWorkload, acceptanceProof, verticalBridge, honestyFooter) and,
 * alongside them, the ComputeProductStudio shell fields (workloads, opportunity, topology, honesty,
 * proofDigests, verticals) so a later mount can pass studioPayload straight into the shell.
 *
 * Honesty: CPU_LIVE is the sole live customer execution substrate. Virtual Silicon results are
 * SIMULATION_ONLY added evidence (evidenceOnly: true, canOverrideCpuGate: false). Customer savings
 * stay UNMEASURED_UNTIL_CUSTOMER_RUN. Strictly read-only; no writes, no secrets.
 */

import { createHash } from "node:crypto";
import {
  buildComputeProductViewModel,
  verifyComputeProductViewModelSeal,
  type ComputeProductHero,
  type ProductAxis,
  type ProductScaleTier,
  type ProductWorkloadClassId,
  type ScaleTierOption,
  type WorkloadExecutiveCard,
} from "./compute-product-view-model";
import {
  buildLatentOpportunityFieldSnapshot,
  verifyOpportunityFieldSeal,
} from "../multiscale-chip/latent-opportunity-field";
import {
  buildBottleneckCouplingSnapshot,
  verifyBottleneckCouplingSeal,
} from "../multiscale-chip/bottleneck-coupling-simulator";
import {
  buildExpandedCalibrationBenchSnapshot,
  verifyExpandedCalibrationSeal,
} from "../multiscale-chip/expanded-calibration-bench";
import {
  buildAdjacentDomainContractsSnapshot,
  verifyAdjacentDomainSeal,
} from "../multiscale-chip/adjacent-domain-contracts";

// ---------------------------------------------------------------------------
// Constants
// ---------------------------------------------------------------------------

export const M305_CONTRACT = "aethel.product-studio.compute-product-studio-api/1" as const;
export const M305_MILESTONE = "M305" as const;
export const M305_PR_POSITION = "PR 18 of 20" as const;
export const M305_SEQUENCE = "M288-M307 Convergent Multiscale Virtual Chip" as const;
export const M305_PASS = "PASS_2_PREMIUM_CALM_COMPUTE_PRODUCT_UI_UX" as const;
export const M305_ROUTE = "/api/v1/orchestrator/compute-product-studio" as const;

export const M305_HONESTY_FOOTER =
  'CPU is the sole live customer execution substrate · GPU/TPU NOT_AVAILABLE · Virtual Silicon SIMULATION_ONLY · 4D-SCP STUB_ONLY · Physical chip NOT_ESTABLISHED · Acquisition gate LOCKED (0 of 5) · Physical board remains "needs real board".' as const;

export const ACCEPTANCE_CRITERION = "demonstrate repeatable, independently verified net compute improvement" as const;
export const CUSTOMER_SAVINGS_PILL = "Unmeasured until customer run" as const;
export const ACQUISITION_GATE_BADGE = "Acquisition gate LOCKED (0 of 5)" as const;
export const EXPECTED_TOTAL_VERIFIED_REDUCIBLE = 376663 as const;
export const RECONCILE_TOLERANCE = 1e-6 as const;

export const M305_EXPECTED_DIGESTS = Object.freeze({
  M290: "05643cf23301b87472b463cfa07706e1962707b1e8be2009527514ce727b82ca",
  M293: "001c034376b313985e4efa80fa30fb2af51c354d9dd169cf2f052c14b2bdd87b",
  M295: "24b8d748e8a13bda830bdc9f67df66878ca77f2e6e5c20102064fb7320351ba1",
  M296: "8630c2ca499ea6d56e495d27c5ba753ba5c48048ac86589550a91af0d03617f8",
} as const);

/** Published anchors carried by value (M292 cold builder is never invoked here). */
export const M292_PUBLISHED_FAST_AUDIT_CACHE_SHA256 =
  "effa72273af10d34a68da97f6de536a7607ab67b5165aa5a8556ebcfe755dc53" as const;
export const M282_PUBLISHED_CERTIFICATE_SHA256 =
  "41e39d84615f0df082fbe5f80f23a1bc093e4d3ce9631d0946e841805a5f8a06" as const;
export const M283_PUBLISHED_GOVERNANCE_SHA256 =
  "2ffde15eb93803ec32e468e3cfc34351a451ba9173f12123b03044ffd9af115a" as const;

export const STUDIO_WORKLOAD_CLASSES = Object.freeze([
  "matrix-mult",
  "memory-hierarchy",
  "interconnect-network",
  "llm-inference-runtime",
] as const);
export const STUDIO_SCALE_TIERS = Object.freeze(["CELL", "CLUSTER", "GLOBAL"] as const);
export const STUDIO_AXES = Object.freeze(["compute", "memory", "communication", "synchronization"] as const);
export const STUDIO_QUERY_KEYS = Object.freeze(["workloadClass", "scaleTier", "axis", "includeVirtualSilicon"] as const);

const WORKLOAD_TITLES: Readonly<Record<ProductWorkloadClassId, string>> = Object.freeze({
  "matrix-mult": "Matrix Compute",
  "memory-hierarchy": "Memory Systems",
  "interconnect-network": "Interconnect Fabric",
  "llm-inference-runtime": "LLM Inference Runtime",
});

const AXIS_LABELS: Readonly<Record<ProductAxis, string>> = Object.freeze({
  compute: "Compute",
  memory: "Memory",
  communication: "Communication",
  synchronization: "Synchronization",
});

const VERTICAL_DISPLAY: Readonly<Record<string, { displayName: string; stageLabel: string; statusBadge: string }>> =
  Object.freeze({
    "compute-silicon": { displayName: "Compute & Silicon", stageLabel: "Stage 1", statusBadge: "Front-page owner" },
    "telemetry-governance": {
      displayName: "Telemetry & Governance",
      stageLabel: "Stage 2",
      statusBadge: "Separate vertical · Horizontal reuse",
    },
    "physical-ai-robotics": {
      displayName: "Physical AI & Robotics",
      stageLabel: "Stage 3",
      statusBadge: "Contract defined · Not live deployed",
    },
    "medicare-clinical": {
      displayName: "Medicare & Clinical",
      stageLabel: "Stage 4",
      statusBadge: "Separate vertical · Retained",
    },
  });

const VERTICAL_ROLE_SUMMARY: Readonly<Record<string, string>> = Object.freeze({
  "compute-silicon":
    "Compute & Silicon is the first commercial vertical and the sole owner of the front page.",
  "telemetry-governance":
    "Telemetry & Governance stays in its own vertical area and contributes horizontal governance evidence only.",
  "physical-ai-robotics":
    "Physical AI & Robotics is an adjacent reuse path. Contract defined, not live deployed; needs real board and robot hardware.",
  "medicare-clinical":
    "Medicare & Clinical is retained as its own separate vertical and is never deleted or moved onto the front page.",
});

export const CUSTOMER_PIPELINE_STAGES = Object.freeze([
  Object.freeze({ index: 1, id: "COMMERCIAL_ENTRY", label: "Commercial Entry", acceptsOptionalVirtualSiliconEvidence: false }),
  Object.freeze({ index: 2, id: "WORKSPACE_A", label: "Workspace A", acceptsOptionalVirtualSiliconEvidence: false }),
  Object.freeze({ index: 3, id: "WORKBENCH_B", label: "Workbench B", acceptsOptionalVirtualSiliconEvidence: false }),
  Object.freeze({ index: 4, id: "PROOF", label: "Proof", acceptsOptionalVirtualSiliconEvidence: true }),
  Object.freeze({ index: 5, id: "ACCEPTANCE", label: "Acceptance", acceptsOptionalVirtualSiliconEvidence: true }),
  Object.freeze({ index: 6, id: "PAID_CONVERSION", label: "Paid Conversion", acceptsOptionalVirtualSiliconEvidence: false }),
  Object.freeze({ index: 7, id: "WORKSPACE_A_REENTRY", label: "Workspace A Re-entry", acceptsOptionalVirtualSiliconEvidence: false }),
] as const);

// ---------------------------------------------------------------------------
// Query
// ---------------------------------------------------------------------------

export interface ComputeProductStudioApiQuery {
  readonly workloadClass: ProductWorkloadClassId;
  readonly scaleTier: ProductScaleTier;
  readonly axis: ProductAxis;
  readonly includeVirtualSilicon: boolean;
}

export const DEFAULT_STUDIO_API_QUERY: ComputeProductStudioApiQuery = Object.freeze({
  workloadClass: "matrix-mult",
  scaleTier: "GLOBAL",
  axis: "memory",
  includeVirtualSilicon: true,
});

export interface StudioApiQueryRejection {
  readonly ok: false;
  readonly error: "INVALID_QUERY_PARAM";
  readonly milestone: "M305";
  readonly param: string;
  readonly received: string | null;
  readonly reason: string;
  readonly allowed: readonly string[];
  readonly defaults: ComputeProductStudioApiQuery;
  readonly honestyFooter: typeof M305_HONESTY_FOOTER;
}

export type StudioApiQueryParseResult =
  | { readonly ok: true; readonly query: ComputeProductStudioApiQuery }
  | StudioApiQueryRejection;

function reject(
  param: string,
  received: string | null,
  reason: string,
  allowed: readonly string[],
): StudioApiQueryRejection {
  return Object.freeze({
    ok: false as const,
    error: "INVALID_QUERY_PARAM" as const,
    milestone: "M305" as const,
    param,
    received,
    reason,
    allowed: Object.freeze([...allowed]),
    defaults: DEFAULT_STUDIO_API_QUERY,
    honestyFooter: M305_HONESTY_FOOTER,
  });
}

/**
 * Strict query parsing. Missing keys take their documented defaults; any explicitly supplied invalid
 * value, unknown key, or repeated key fails closed with INVALID_QUERY_PARAM.
 */
export function parseComputeProductStudioApiQuery(searchParams: URLSearchParams): StudioApiQueryParseResult {
  for (const key of searchParams.keys()) {
    if (!(STUDIO_QUERY_KEYS as readonly string[]).includes(key)) {
      return reject(key, searchParams.get(key), "UNKNOWN_QUERY_PARAM", STUDIO_QUERY_KEYS);
    }
  }
  for (const key of STUDIO_QUERY_KEYS) {
    if (searchParams.getAll(key).length > 1) {
      return reject(key, searchParams.getAll(key).join(","), "REPEATED_QUERY_PARAM", STUDIO_QUERY_KEYS);
    }
  }
  const wc = searchParams.get("workloadClass");
  if (wc !== null && !(STUDIO_WORKLOAD_CLASSES as readonly string[]).includes(wc)) {
    return reject("workloadClass", wc, "INVALID_ENUM_VALUE", STUDIO_WORKLOAD_CLASSES);
  }
  const st = searchParams.get("scaleTier");
  if (st !== null && !(STUDIO_SCALE_TIERS as readonly string[]).includes(st)) {
    return reject("scaleTier", st, "INVALID_ENUM_VALUE", STUDIO_SCALE_TIERS);
  }
  const ax = searchParams.get("axis");
  if (ax !== null && !(STUDIO_AXES as readonly string[]).includes(ax)) {
    return reject("axis", ax, "INVALID_ENUM_VALUE", STUDIO_AXES);
  }
  const vs = searchParams.get("includeVirtualSilicon");
  if (vs !== null && vs !== "true" && vs !== "false") {
    return reject("includeVirtualSilicon", vs, "INVALID_BOOLEAN_VALUE", ["true", "false"]);
  }
  return {
    ok: true,
    query: Object.freeze({
      workloadClass: (wc ?? DEFAULT_STUDIO_API_QUERY.workloadClass) as ProductWorkloadClassId,
      scaleTier: (st ?? DEFAULT_STUDIO_API_QUERY.scaleTier) as ProductScaleTier,
      axis: (ax ?? DEFAULT_STUDIO_API_QUERY.axis) as ProductAxis,
      includeVirtualSilicon: vs === null ? DEFAULT_STUDIO_API_QUERY.includeVirtualSilicon : vs === "true",
    }),
  };
}

// ---------------------------------------------------------------------------
// Canonical JSON + SHA-256
// ---------------------------------------------------------------------------

export function canonicalJson(value: unknown): string {
  if (value === null || typeof value !== "object") return JSON.stringify(value) ?? "null";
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

function round6(x: number): number {
  return Math.round(x * 1e6) / 1e6;
}

// ---------------------------------------------------------------------------
// Payload types
// ---------------------------------------------------------------------------

export interface StudioDigestAnchor {
  readonly milestone: string;
  readonly label: string;
  readonly sha256: string;
  readonly expectedSha256: string | null;
  readonly matchesExpected: boolean | null;
  readonly sealValid: boolean | null;
  readonly digestSource: "LIVE_VERIFIED_ON_ORIGIN_MAIN" | "PUBLISHED_ANCHOR_NOT_INVOKED";
}

export interface StudioOpportunityAxisBar {
  readonly axis: ProductAxis;
  readonly label: string;
  readonly baselineCost: number;
  readonly phiVerified: number;
  readonly phiVerifiedSubstrate: "CPU_LIVE";
  readonly phiEstimated: number;
  readonly phiResidual: number;
  readonly phiResidualSubstrate: "SIMULATION_ONLY";
  readonly cFloor: number;
  readonly captureRatio: number;
}

export interface StudioOpportunityField {
  readonly workloadClassId: ProductWorkloadClassId;
  readonly workloadLabel: string;
  readonly axes: readonly StudioOpportunityAxisBar[];
  readonly dominantTargetAxis: ProductAxis;
  readonly totals: {
    readonly baselineCost: number;
    readonly phiVerified: number;
    readonly phiResidual: number;
    readonly cFloor: number;
  };
  readonly unverifiedLatentHeadroomVisible: boolean;
  readonly executionSubstrate: "SIMULATION_ONLY";
  readonly evidenceOnly: true;
}

export interface StudioWorkloadCard extends WorkloadExecutiveCard {
  readonly description: string;
}

export interface StudioTopologySummary {
  readonly scaleTier: ProductScaleTier;
  readonly scaleTierLabel: string;
  readonly scaleTierDescription: string;
  readonly vertexCountLabel: ScaleTierOption["vertexCountLabel"];
  readonly vertexCount: number;
  readonly activeAxis: ProductAxis;
  readonly activeAxisLabel: string;
  readonly vertexTotal: 16;
  readonly edgeTotal: 32;
  readonly scaleOptions: readonly ScaleTierOption[];
  readonly conservationStatus: ScaleTierOption["conservationStatus"];
  readonly conservationResidual: number;
  readonly balancedCongestionRatio: number;
  readonly dimensionOrderedCongestionRatio: number;
  readonly balancedRoutingLowerPeak: boolean;
  readonly simulatedEvidenceVisible: boolean;
  readonly badge: "SIMULATION_ONLY · Evidence Only";
  readonly executionSubstrate: "SIMULATION_ONLY";
  readonly evidenceOnly: true;
  readonly canOverrideCpuGate: false;
}

export interface StudioShellOpportunity {
  readonly workloadLabel: string;
  readonly axes: readonly StudioOpportunityAxisBar[];
  readonly dominantTargetAxis: ProductAxis;
}

export interface StudioShellTopology {
  readonly conservationResidual: number;
  readonly balancedCongestionRatio: number;
  readonly dimensionOrderedCongestionRatio: number;
}

export interface StudioHonestyFlags {
  readonly liveCustomerSubstrate: "CPU_LIVE";
  readonly virtualSiliconStatus: "SIMULATION_ONLY";
  readonly customerSavingsStatus: "UNMEASURED_UNTIL_CUSTOMER_RUN";
  readonly evidenceOnly: true;
  readonly canOverrideCpuGate: false;
}

export interface StudioProofDigest {
  readonly milestone: string;
  readonly label: string;
  readonly sha256: string;
}

export interface StudioVertical {
  readonly verticalId: string;
  readonly displayName: string;
  readonly stageLabel: string;
  readonly statusBadge: string;
  readonly frontPageOwner: boolean;
}

export interface StudioVerticalBridgeItem {
  readonly id: string;
  readonly title: string;
  readonly stageLabel: string;
  readonly statusBadge: string;
  readonly roleSummary: string;
  readonly reusedPrimitives: readonly string[];
  readonly boundaryLine: string;
  readonly readinessNote: string;
  readonly frontPageOwner: boolean;
  readonly canAlterFrontPageOwnership: boolean;
  readonly deleted: false;
}

export interface StudioAcceptanceProof {
  readonly acceptanceCriterion: typeof ACCEPTANCE_CRITERION;
  readonly pipelineStages: typeof CUSTOMER_PIPELINE_STAGES;
  readonly virtualSiliconEvidenceStages: readonly ["PROOF", "ACCEPTANCE"];
  readonly customerSavingsPill: typeof CUSTOMER_SAVINGS_PILL;
  readonly customerSavingsStatus: "UNMEASURED_UNTIL_CUSTOMER_RUN";
  readonly acquisitionGateBadge: typeof ACQUISITION_GATE_BADGE;
  readonly acquisitionGate: "LOCKED (0 of 5)";
  readonly paidConversionUnlocked: false;
  readonly customerLiveRunCompleted: false;
  readonly m282CertificateDigest: typeof M282_PUBLISHED_CERTIFICATE_SHA256;
  readonly calibrationGuard: {
    readonly sourceMilestone: "M295";
    readonly realCpuLiveClassCount: number;
    readonly minRequiredCpuLiveClasses: number;
    readonly promotionAllowed: boolean;
    readonly validationStatus: string;
    readonly syntheticProfilesCountedTowardCpuLive: number;
  };
  readonly proofDrawer: {
    readonly title: "Proof & Verification Drawer";
    readonly defaultExpanded: false;
    readonly digests: readonly StudioProofDigest[];
  };
}

export interface StudioVerticalBridge {
  readonly frontPageOwner: "compute-silicon";
  readonly retainedVerticalsCount: number;
  readonly deletedVerticalsCount: number;
  readonly m283GovernanceDigest: string;
  readonly items: readonly StudioVerticalBridgeItem[];
}

export interface ComputeProductStudioPayload {
  readonly hero: ComputeProductHero;
  readonly workloads: readonly StudioWorkloadCard[];
  readonly selectedWorkloadClass: ProductWorkloadClassId;
  readonly selectedScaleTier: ProductScaleTier;
  readonly selectedAxis: ProductAxis;
  readonly topologySummary: StudioTopologySummary;
  readonly opportunityFieldByWorkload: Readonly<Record<ProductWorkloadClassId, StudioOpportunityField>>;
  readonly acceptanceProof: StudioAcceptanceProof;
  readonly verticalBridge: StudioVerticalBridge;
  readonly honestyFooter: typeof M305_HONESTY_FOOTER;
  readonly virtualSiliconAttached: boolean;
  readonly simulatedEvidenceVisibility: "VISIBLE_AS_OPTIONAL_EVIDENCE" | "HIDDEN_BY_QUERY";
  readonly opportunity: StudioShellOpportunity;
  readonly topology: StudioShellTopology;
  readonly honesty: StudioHonestyFlags;
  readonly proofDigests: readonly StudioProofDigest[];
  readonly verticals: readonly StudioVertical[];
  /** M308: explicit CPU_LIVE acceptance gate carried from the M298 view-model (strict boolean). */
  readonly cpuLiveGatePassed: boolean;
  readonly cpuLiveGateReason: string;
}

export interface CpuLiveReconciliation {
  readonly aggregateVerifiedReducibleUnits: number;
  readonly expectedAggregateVerifiedReducibleUnits: typeof EXPECTED_TOTAL_VERIFIED_REDUCIBLE;
  readonly reconciles: boolean;
  readonly perWorkload: readonly {
    readonly workloadClassId: ProductWorkloadClassId;
    readonly baselineCostUnits: number;
    readonly verifiedReducibleUnits: number;
    readonly baselineSubstrate: "CPU_LIVE";
    readonly verifiedSubstrate: "CPU_LIVE";
  }[];
  readonly selectedWorkloadClass: ProductWorkloadClassId;
  readonly selectedBaselineCostUnits: number;
  readonly selectedVerifiedReducibleUnits: number;
}

export interface ComputeProductStudioApiResponseBody {
  readonly contract: typeof M305_CONTRACT;
  readonly milestone: "M305";
  readonly prPosition: typeof M305_PR_POSITION;
  readonly sequence: typeof M305_SEQUENCE;
  readonly pass: typeof M305_PASS;
  readonly route: typeof M305_ROUTE;
  readonly method: "GET";
  readonly readOnly: true;
  readonly query: ComputeProductStudioApiQuery;
  readonly executionSubstrate: "SIMULATION_ONLY";
  readonly liveCustomerSubstrate: "CPU_LIVE";
  readonly evidenceOnly: true;
  readonly canOverrideCpuGate: false;
  readonly customerSavingsStatus: "UNMEASURED_UNTIL_CUSTOMER_RUN";
  readonly claimedAchievedSavings: false;
  readonly virtualSiliconAttached: boolean;
  readonly upstreamAnchors: readonly StudioDigestAnchor[];
  readonly allUpstreamAnchorsVerified: boolean;
  readonly cpuLiveReconciliation: CpuLiveReconciliation;
  readonly studioPayload: ComputeProductStudioPayload;
  readonly honestyFooter: typeof M305_HONESTY_FOOTER;
}

export interface ComputeProductStudioApiResponse extends ComputeProductStudioApiResponseBody {
  readonly productStudioApiManifestSha256: string;
}

// ---------------------------------------------------------------------------
// Memoized base pack
// ---------------------------------------------------------------------------

interface BasePack {
  readonly hero: ComputeProductHero;
  readonly workloads: readonly StudioWorkloadCard[];
  readonly scaleOptions: readonly ScaleTierOption[];
  readonly opportunityFieldByWorkload: Readonly<Record<ProductWorkloadClassId, StudioOpportunityField>>;
  readonly anchors: readonly StudioDigestAnchor[];
  readonly allAnchorsVerified: boolean;
  readonly proofDigests: readonly StudioProofDigest[];
  readonly verticals: readonly StudioVertical[];
  readonly verticalBridge: StudioVerticalBridge;
  readonly conservationResidual: number;
  readonly balancedCongestionRatio: number;
  readonly dimensionOrderedCongestionRatio: number;
  readonly balancedRoutingLowerPeak: boolean;
  readonly calibrationGuard: StudioAcceptanceProof["calibrationGuard"];
  readonly aggregateVerified: number;
  readonly cpuLiveGatePassed: boolean;
  readonly cpuLiveGateReason: string;
}

let memoizedBase: BasePack | null = null;

function loadBasePack(): BasePack {
  if (memoizedBase !== null) return memoizedBase;

  const vm = buildComputeProductViewModel();
  const field = buildLatentOpportunityFieldSnapshot();
  const coupling = buildBottleneckCouplingSnapshot();
  const calibration = buildExpandedCalibrationBenchSnapshot();
  const domains = buildAdjacentDomainContractsSnapshot();

  const vmSeal = verifyComputeProductViewModelSeal(vm).valid;
  const anchors: StudioDigestAnchor[] = [
    {
      milestone: "M298",
      label: "Compute product view-model",
      sha256: vm.productViewModelManifestSha256,
      expectedSha256: null,
      matchesExpected: null,
      sealValid: vmSeal,
      digestSource: "LIVE_VERIFIED_ON_ORIGIN_MAIN",
    },
    {
      milestone: "M290",
      label: "Latent opportunity field",
      sha256: field.opportunityFieldManifestSha256,
      expectedSha256: M305_EXPECTED_DIGESTS.M290,
      matchesExpected: field.opportunityFieldManifestSha256 === M305_EXPECTED_DIGESTS.M290,
      sealValid: verifyOpportunityFieldSeal(field).valid,
      digestSource: "LIVE_VERIFIED_ON_ORIGIN_MAIN",
    },
    {
      milestone: "M293",
      label: "Bottleneck coupling & congestion",
      sha256: coupling.bottleneckCouplingManifestSha256,
      expectedSha256: M305_EXPECTED_DIGESTS.M293,
      matchesExpected: coupling.bottleneckCouplingManifestSha256 === M305_EXPECTED_DIGESTS.M293,
      sealValid: verifyBottleneckCouplingSeal(coupling).valid,
      digestSource: "LIVE_VERIFIED_ON_ORIGIN_MAIN",
    },
    {
      milestone: "M295",
      label: "Expanded calibration bench",
      sha256: calibration.expandedCalibrationManifestSha256,
      expectedSha256: M305_EXPECTED_DIGESTS.M295,
      matchesExpected: calibration.expandedCalibrationManifestSha256 === M305_EXPECTED_DIGESTS.M295,
      sealValid: verifyExpandedCalibrationSeal(calibration).valid,
      digestSource: "LIVE_VERIFIED_ON_ORIGIN_MAIN",
    },
    {
      milestone: "M296",
      label: "Adjacent-domain contracts",
      sha256: domains.adjacentDomainManifestSha256,
      expectedSha256: M305_EXPECTED_DIGESTS.M296,
      matchesExpected: domains.adjacentDomainManifestSha256 === M305_EXPECTED_DIGESTS.M296,
      sealValid: verifyAdjacentDomainSeal(domains).valid,
      digestSource: "LIVE_VERIFIED_ON_ORIGIN_MAIN",
    },
    {
      milestone: "M292",
      label: "Fast-path audit cache (published)",
      sha256: M292_PUBLISHED_FAST_AUDIT_CACHE_SHA256,
      expectedSha256: M292_PUBLISHED_FAST_AUDIT_CACHE_SHA256,
      matchesExpected: true,
      sealValid: null,
      digestSource: "PUBLISHED_ANCHOR_NOT_INVOKED",
    },
    {
      milestone: "M282",
      label: "Acceptance certificate (published)",
      sha256: M282_PUBLISHED_CERTIFICATE_SHA256,
      expectedSha256: M282_PUBLISHED_CERTIFICATE_SHA256,
      matchesExpected: true,
      sealValid: null,
      digestSource: "PUBLISHED_ANCHOR_NOT_INVOKED",
    },
  ];
  const allAnchorsVerified =
    vmSeal &&
    vm.proofDrawer.allDigestsMatchExpected &&
    anchors.every((a) => a.matchesExpected !== false && a.sealValid !== false);
  if (!allAnchorsVerified) throw new Error("M305: upstream anchor verification failed");

  const workloads: StudioWorkloadCard[] = vm.workloadCards.map((card) => ({
    ...card,
    description:
      "Benchmark reference on CPU. Largest verified opportunity: " + card.dominantOpportunityAxisLabel + ".",
  }));

  const opportunityEntries = STUDIO_WORKLOAD_CLASSES.map((classId): [ProductWorkloadClassId, StudioOpportunityField] => {
    const wf = field.workloadFields.find((w) => w.classId === classId);
    if (!wf) throw new Error("M305: missing opportunity field for " + classId);
    const byAxis = new Map(wf.axes.map((a) => [a.axis as ProductAxis, a]));
    const axes: StudioOpportunityAxisBar[] = STUDIO_AXES.map((axis) => {
      const a = byAxis.get(axis);
      if (!a) throw new Error("M305: missing axis " + axis + " for " + classId);
      return {
        axis,
        label: AXIS_LABELS[axis],
        baselineCost: a.baselineCost,
        phiVerified: a.phiVerified,
        phiVerifiedSubstrate: "CPU_LIVE",
        phiEstimated: a.phiEstimated,
        phiResidual: a.phiResidual,
        phiResidualSubstrate: "SIMULATION_ONLY",
        cFloor: a.cFloor,
        captureRatio: a.captureRatio ?? 0,
      };
    });
    return [
      classId,
      {
        workloadClassId: classId,
        workloadLabel: WORKLOAD_TITLES[classId],
        axes,
        dominantTargetAxis: wf.dominantTargetAxis as ProductAxis,
        totals: {
          baselineCost: wf.totals.baselineCost,
          phiVerified: wf.totals.phiVerified,
          phiResidual: wf.totals.phiResidual,
          cFloor: wf.totals.cFloor,
        },
        unverifiedLatentHeadroomVisible: true,
        executionSubstrate: "SIMULATION_ONLY",
        evidenceOnly: true,
      },
    ];
  });
  const opportunityFieldByWorkload = Object.fromEntries(opportunityEntries) as Record<
    ProductWorkloadClassId,
    StudioOpportunityField
  >;

  const congestion = coupling.congestionComparison;
  const dimensionOrderedCongestionRatio = round6(congestion.dimensionOrdered.peakToMeanCongestionRatio);
  const balancedCongestionRatio = round6(congestion.antipodalDisjointBalanced.peakToMeanCongestionRatio);
  const conservationResidual = Math.max(
    Math.abs(congestion.dimensionOrdered.hopConservationResidual),
    Math.abs(congestion.antipodalDisjointBalanced.hopConservationResidual),
  );

  const verticals: StudioVertical[] = domains.verticals.map((v) => {
    const meta = VERTICAL_DISPLAY[v.verticalId];
    return {
      verticalId: v.verticalId,
      displayName: meta ? meta.displayName : v.displayName,
      stageLabel: meta ? meta.stageLabel : "Stage " + v.stage,
      statusBadge: meta ? meta.statusBadge : "Separate vertical",
      frontPageOwner: v.frontPageOwner,
    };
  });
  const bridgeItems: StudioVerticalBridgeItem[] = domains.verticals.map((v) => {
    const meta = VERTICAL_DISPLAY[v.verticalId];
    return {
      id: v.verticalId,
      title: meta ? meta.displayName : v.displayName,
      stageLabel: meta ? meta.stageLabel : "Stage " + v.stage,
      statusBadge: meta ? meta.statusBadge : "Separate vertical",
      roleSummary: VERTICAL_ROLE_SUMMARY[v.verticalId] ?? "Separate retained vertical.",
      reusedPrimitives: [...v.reusedPrimitives],
      boundaryLine: v.frontPageOwner
        ? "Front-page owner · Compute & Silicon"
        : "Separate vertical · Cannot alter Compute & Silicon front-page ownership",
      readinessNote:
        v.verticalId === "physical-ai-robotics"
          ? "Contract defined · Not live deployed · Needs real board and robot hardware"
          : v.frontPageOwner
            ? "Live customer execution on CPU"
            : "Retained separate vertical · Never deleted",
      frontPageOwner: v.frontPageOwner,
      canAlterFrontPageOwnership: v.canAlterFrontPageOwnership,
      deleted: false,
    };
  });

  const proofDigests: StudioProofDigest[] = vm.proofDrawer.pass1Digests.map((d) => ({
    milestone: d.milestone,
    label: d.label,
    sha256: d.sha256,
  }));
  proofDigests.push({ milestone: "M298", label: "Compute product view-model", sha256: vm.productViewModelManifestSha256 });

  const guard = calibration.smallSampleGuard;

  memoizedBase = deepFreeze<BasePack>({
    cpuLiveGatePassed:
      vm.cpuLiveGatePassed === true &&
      vmSeal &&
      Math.abs(vm.workloadCards.reduce((acc, c) => acc + c.verifiedReducibleUnits, 0) - EXPECTED_TOTAL_VERIFIED_REDUCIBLE) <=
        RECONCILE_TOLERANCE,
    cpuLiveGateReason:
      vm.cpuLiveGatePassed === true &&
      vmSeal &&
      Math.abs(vm.workloadCards.reduce((acc, c) => acc + c.verifiedReducibleUnits, 0) - EXPECTED_TOTAL_VERIFIED_REDUCIBLE) <=
        RECONCILE_TOLERANCE
        ? vm.cpuLiveGateReason
        : "CPU_LIVE gate not verified — fail closed (M298 view-model gate, seal, or CPU_LIVE reconciliation)",
    hero: vm.hero,
    workloads,
    scaleOptions: vm.scaleExplorer,
    opportunityFieldByWorkload,
    anchors,
    allAnchorsVerified,
    proofDigests,
    verticals,
    verticalBridge: {
      frontPageOwner: "compute-silicon",
      retainedVerticalsCount: domains.retainedVerticalsCount,
      deletedVerticalsCount: domains.deletedVerticalsCount,
      m283GovernanceDigest: domains.m283GovernanceDigest,
      items: bridgeItems,
    },
    conservationResidual,
    balancedCongestionRatio,
    dimensionOrderedCongestionRatio,
    balancedRoutingLowerPeak: balancedCongestionRatio <= dimensionOrderedCongestionRatio,
    calibrationGuard: {
      sourceMilestone: "M295",
      realCpuLiveClassCount: guard.realCpuLiveClassCount,
      minRequiredCpuLiveClasses: guard.minRequiredCpuLiveClasses,
      promotionAllowed: guard.promotionAllowed,
      validationStatus: guard.validationStatus,
      syntheticProfilesCountedTowardCpuLive: guard.syntheticProfilesCountedTowardCpuLive,
    },
    aggregateVerified: workloads.reduce((acc, w) => acc + w.verifiedReducibleUnits, 0),
  });
  return memoizedBase;
}

// ---------------------------------------------------------------------------
// Response builder
// ---------------------------------------------------------------------------

const memoizedResponses = new Map<string, ComputeProductStudioApiResponse>();

function queryKey(q: ComputeProductStudioApiQuery): string {
  return [q.workloadClass, q.scaleTier, q.axis, q.includeVirtualSilicon ? "1" : "0"].join("|");
}

function buildResponseUncached(query: ComputeProductStudioApiQuery): ComputeProductStudioApiResponse {
  const base = loadBasePack();
  const vs = query.includeVirtualSilicon;
  const selectedField = base.opportunityFieldByWorkload[query.workloadClass];
  const selectedCard = base.workloads.find((w) => w.workloadClassId === query.workloadClass);
  const tier = base.scaleOptions.find((s) => s.tier === query.scaleTier);
  if (!selectedField || !selectedCard || !tier) throw new Error("M305: selection not found");

  const opportunityFieldByWorkload = Object.fromEntries(
    STUDIO_WORKLOAD_CLASSES.map((id) => [
      id,
      { ...base.opportunityFieldByWorkload[id], unverifiedLatentHeadroomVisible: vs },
    ]),
  ) as Record<ProductWorkloadClassId, StudioOpportunityField>;

  const topologySummary: StudioTopologySummary = {
    scaleTier: tier.tier,
    scaleTierLabel: tier.label,
    scaleTierDescription: tier.description,
    vertexCountLabel: tier.vertexCountLabel,
    vertexCount: tier.vertexCount,
    activeAxis: query.axis,
    activeAxisLabel: AXIS_LABELS[query.axis],
    vertexTotal: 16,
    edgeTotal: 32,
    scaleOptions: base.scaleOptions,
    conservationStatus: tier.conservationStatus,
    conservationResidual: base.conservationResidual,
    balancedCongestionRatio: base.balancedCongestionRatio,
    dimensionOrderedCongestionRatio: base.dimensionOrderedCongestionRatio,
    balancedRoutingLowerPeak: base.balancedRoutingLowerPeak,
    simulatedEvidenceVisible: vs,
    badge: "SIMULATION_ONLY · Evidence Only",
    executionSubstrate: "SIMULATION_ONLY",
    evidenceOnly: true,
    canOverrideCpuGate: false,
  };

  const acceptanceProof: StudioAcceptanceProof = {
    acceptanceCriterion: ACCEPTANCE_CRITERION,
    pipelineStages: CUSTOMER_PIPELINE_STAGES,
    virtualSiliconEvidenceStages: ["PROOF", "ACCEPTANCE"],
    customerSavingsPill: CUSTOMER_SAVINGS_PILL,
    customerSavingsStatus: "UNMEASURED_UNTIL_CUSTOMER_RUN",
    acquisitionGateBadge: ACQUISITION_GATE_BADGE,
    acquisitionGate: "LOCKED (0 of 5)",
    paidConversionUnlocked: false,
    customerLiveRunCompleted: false,
    m282CertificateDigest: M282_PUBLISHED_CERTIFICATE_SHA256,
    calibrationGuard: base.calibrationGuard,
    proofDrawer: {
      title: "Proof & Verification Drawer",
      defaultExpanded: false,
      digests: base.proofDigests,
    },
  };

  const studioPayload: ComputeProductStudioPayload = {
    hero: base.hero,
    workloads: base.workloads,
    selectedWorkloadClass: query.workloadClass,
    selectedScaleTier: query.scaleTier,
    selectedAxis: query.axis,
    topologySummary,
    opportunityFieldByWorkload,
    acceptanceProof,
    verticalBridge: base.verticalBridge,
    honestyFooter: M305_HONESTY_FOOTER,
    virtualSiliconAttached: vs,
    simulatedEvidenceVisibility: vs ? "VISIBLE_AS_OPTIONAL_EVIDENCE" : "HIDDEN_BY_QUERY",
    opportunity: {
      workloadLabel: selectedField.workloadLabel,
      axes: selectedField.axes,
      dominantTargetAxis: selectedField.dominantTargetAxis,
    },
    topology: {
      conservationResidual: base.conservationResidual,
      balancedCongestionRatio: base.balancedCongestionRatio,
      dimensionOrderedCongestionRatio: base.dimensionOrderedCongestionRatio,
    },
    honesty: {
      liveCustomerSubstrate: "CPU_LIVE",
      virtualSiliconStatus: "SIMULATION_ONLY",
      customerSavingsStatus: "UNMEASURED_UNTIL_CUSTOMER_RUN",
      evidenceOnly: true,
      canOverrideCpuGate: false,
    },
    proofDigests: base.proofDigests,
    verticals: base.verticals,
    // M308: propagate the live-derived M298 gate explicitly; Virtual Silicon never alters it.
    cpuLiveGatePassed: base.cpuLiveGatePassed === true,
    cpuLiveGateReason: base.cpuLiveGateReason,
  };

  const body: ComputeProductStudioApiResponseBody = {
    contract: M305_CONTRACT,
    milestone: "M305",
    prPosition: M305_PR_POSITION,
    sequence: M305_SEQUENCE,
    pass: M305_PASS,
    route: M305_ROUTE,
    method: "GET",
    readOnly: true,
    query,
    executionSubstrate: "SIMULATION_ONLY",
    liveCustomerSubstrate: "CPU_LIVE",
    evidenceOnly: true,
    canOverrideCpuGate: false,
    customerSavingsStatus: "UNMEASURED_UNTIL_CUSTOMER_RUN",
    claimedAchievedSavings: false,
    virtualSiliconAttached: vs,
    upstreamAnchors: base.anchors,
    allUpstreamAnchorsVerified: base.allAnchorsVerified,
    cpuLiveReconciliation: {
      aggregateVerifiedReducibleUnits: base.aggregateVerified,
      expectedAggregateVerifiedReducibleUnits: EXPECTED_TOTAL_VERIFIED_REDUCIBLE,
      reconciles: Math.abs(base.aggregateVerified - EXPECTED_TOTAL_VERIFIED_REDUCIBLE) <= RECONCILE_TOLERANCE,
      perWorkload: base.workloads.map((w) => ({
        workloadClassId: w.workloadClassId,
        baselineCostUnits: w.baselineCostUnits,
        verifiedReducibleUnits: w.verifiedReducibleUnits,
        baselineSubstrate: "CPU_LIVE",
        verifiedSubstrate: "CPU_LIVE",
      })),
      selectedWorkloadClass: query.workloadClass,
      selectedBaselineCostUnits: selectedCard.baselineCostUnits,
      selectedVerifiedReducibleUnits: selectedCard.verifiedReducibleUnits,
    },
    studioPayload,
    honestyFooter: M305_HONESTY_FOOTER,
  };

  return deepFreeze({ ...body, productStudioApiManifestSha256: canonicalSha256(body) });
}

/** Memoized read-only product studio API response for a validated query. */
export function buildComputeProductStudioApiResponse(
  query: ComputeProductStudioApiQuery = DEFAULT_STUDIO_API_QUERY,
): ComputeProductStudioApiResponse {
  const normalized: ComputeProductStudioApiQuery = Object.freeze({
    workloadClass: query.workloadClass,
    scaleTier: query.scaleTier,
    axis: query.axis,
    includeVirtualSilicon: query.includeVirtualSilicon,
  });
  const key = queryKey(normalized);
  const cached = memoizedResponses.get(key);
  if (cached) return cached;
  const built = buildResponseUncached(normalized);
  memoizedResponses.set(key, built);
  return built;
}

export interface StudioApiSealVerification {
  readonly verified: boolean;
  readonly expectedSha256: string;
  readonly actualSha256: string;
  readonly honestyHeld: boolean;
  readonly reasons: readonly string[];
}

/** Verifies the canonical seal and the honesty invariants (resealed honesty breaches are rejected). */
export function verifyComputeProductStudioApiSeal(
  response: ComputeProductStudioApiResponse,
): StudioApiSealVerification {
  const reasons: string[] = [];
  const { productStudioApiManifestSha256, ...payload } = response;
  const expectedSha256 = canonicalSha256(payload);
  if (expectedSha256 !== productStudioApiManifestSha256) reasons.push("SEAL_MISMATCH");
  if (response.milestone !== "M305") reasons.push("MILESTONE");
  if (response.liveCustomerSubstrate !== "CPU_LIVE") reasons.push("LIVE_SUBSTRATE");
  if (response.executionSubstrate !== "SIMULATION_ONLY") reasons.push("EXECUTION_SUBSTRATE");
  if (response.evidenceOnly !== true) reasons.push("EVIDENCE_ONLY");
  if (response.canOverrideCpuGate !== false) reasons.push("CPU_GATE_OVERRIDE");
  if (response.customerSavingsStatus !== "UNMEASURED_UNTIL_CUSTOMER_RUN") reasons.push("SAVINGS_STATUS");
  if (response.claimedAchievedSavings !== false) reasons.push("ACHIEVED_SAVINGS_CLAIM");
  if (response.honestyFooter !== M305_HONESTY_FOOTER) reasons.push("HONESTY_FOOTER");
  const sp = response.studioPayload;
  if (!sp || sp.honestyFooter !== M305_HONESTY_FOOTER) reasons.push("PAYLOAD_HONESTY_FOOTER");
  if (sp && sp.honesty.liveCustomerSubstrate !== "CPU_LIVE") reasons.push("PAYLOAD_LIVE_SUBSTRATE");
  if (sp && sp.honesty.canOverrideCpuGate !== false) reasons.push("PAYLOAD_CPU_GATE_OVERRIDE");
  if (sp && sp.virtualSiliconAttached !== response.virtualSiliconAttached) reasons.push("VS_ATTACHED_MISMATCH");
  if (sp && sp.virtualSiliconAttached !== response.query.includeVirtualSilicon) reasons.push("VS_QUERY_MISMATCH");
  if (!response.cpuLiveReconciliation || response.cpuLiveReconciliation.reconciles !== true) {
    reasons.push("CPU_LIVE_RECONCILIATION");
  }
  const honestyReasons = reasons.filter((r) => r !== "SEAL_MISMATCH");
  return {
    verified: reasons.length === 0,
    expectedSha256,
    actualSha256: productStudioApiManifestSha256,
    honestyHeld: honestyReasons.length === 0,
    reasons,
  };
}
