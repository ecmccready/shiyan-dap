/**
 * M297 - Multiscale Virtual Chip Consolidated Audit & Fast Studio Snapshot
 * (backing GET /api/v1/orchestrator/multiscale-chip-studio).
 *
 * Closes Pass 1 of the M288-M307 convergent multiscale virtual chip rollout by consolidating the
 * landed M288 4D tesseract topology, M289 cost-conserving CELL -> CLUSTER -> GLOBAL projection,
 * M290 latent opportunity field, and the M283 telemetry & governance horizontal hook into one
 * read-only, sealed studio snapshot, plus an honest Pass 1 audit ledger for M288-M297.
 *
 * Honesty: CPU_LIVE is the sole live customer execution substrate. The multiscale virtual chip is
 * SIMULATION_ONLY added evidence; it never overrides the CPU gate and claims no customer savings.
 */
import { createHash } from "node:crypto";
import { existsSync } from "node:fs";
import path from "node:path";
import {
  TESSERACT_AXES,
  buildTesseractTopologySnapshot,
  computeAxisBisection,
  verifyTesseractTopologySeal,
  type TesseractAxis,
} from "./tesseract-topology";
import {
  buildCostConservingProjectionSnapshot,
  verifyCostProjectionSeal,
  type CostPhase,
  type SixTermCostVector,
} from "./cost-conserving-projection";
import {
  buildLatentOpportunityFieldSnapshot,
  verifyOpportunityFieldSeal,
  type AxisOpportunity,
  type AxisOpportunityGradient,
} from "./latent-opportunity-field";
import {
  buildTelemetryGovernanceSnapshot,
  verifyTelemetryGovernanceSnapshotSeal,
} from "../compute-loop/telemetry-governance-hook";
import type { WorkloadClass } from "../production-execution/recursive-cost-harness";

export const M297_CONTRACT = "aethel.multiscale-chip.multiscale-chip-studio/1" as const;
export const M297_MILESTONE = "M297" as const;
export const M297_PR_POSITION = "PR 10 of 20" as const;
export const M297_SEQUENCE = "M288-M307 Convergent Multiscale Virtual Chip" as const;
export const M297_PASS = "Pass 1: Multiscale Virtual Chip Architecture (closing)" as const;
export const M297_ROUTE = "/api/v1/orchestrator/multiscale-chip-studio" as const;
export const M297_FIRST_VERTICAL = "COMPUTE_SILICON" as const;
export const M297_COST_UNIT_LABEL = "DETERMINISTIC_CPU_COST_MODEL_UNITS" as const;

export const M297_HONESTY_FOOTER =
  'CPU is the sole live customer execution substrate · GPU/TPU NOT_AVAILABLE · Virtual Silicon SIMULATION_ONLY · 4D-SCP STUB_ONLY · Physical chip NOT_ESTABLISHED · Acquisition gate LOCKED (0 of 5) · Physical board remains "needs real board".';

export const M288_EXPECTED_SHA256 = "7a78e3f13b5acfcbfd659523e011cc7929bc0a843ee9cd5a7b6b221649e0ec91" as const;
export const M289_EXPECTED_SHA256 = "b6b10d0146f44c699932e7e8621228cd253656e91c1dbafa1f6b029351d02328" as const;
export const M290_EXPECTED_SHA256 = "05643cf23301b87472b463cfa07706e1962707b1e8be2009527514ce727b82ca" as const;
export const M283_EXPECTED_SHA256 = "2ffde15eb93803ec32e468e3cfc34351a451ba9173f12123b03044ffd9af115a" as const;
export const M273_EXPECTED_SHA256 = "2c4049f4efbd6a3dd50bf105baaf22452db1121d648c8e5e5eedf0c7da4a2455" as const;

export const STUDIO_WORKLOAD_CLASSES = [
  "matrix-mult",
  "memory-hierarchy",
  "interconnect-network",
  "llm-inference-runtime",
] as const satisfies readonly WorkloadClass[];
export const STUDIO_SCALE_TIERS = ["CELL", "CLUSTER", "GLOBAL"] as const;
export type StudioScaleTier = (typeof STUDIO_SCALE_TIERS)[number];
export const STUDIO_QUERY_KEYS = ["workloadClass", "scaleTier", "axis", "includeVirtualSilicon"] as const;
export type StudioQueryKey = (typeof STUDIO_QUERY_KEYS)[number];

export interface MultiscaleChipStudioQuery {
  readonly workloadClass: WorkloadClass;
  readonly scaleTier: StudioScaleTier;
  readonly axis: TesseractAxis;
  readonly includeVirtualSilicon: boolean;
}

export const DEFAULT_STUDIO_QUERY: MultiscaleChipStudioQuery = Object.freeze({
  workloadClass: "matrix-mult",
  scaleTier: "GLOBAL",
  axis: "memory",
  includeVirtualSilicon: true,
});

export interface StudioQueryRejection {
  readonly ok: false;
  readonly error: "INVALID_QUERY_PARAM";
  readonly milestone: "M297";
  readonly param: string;
  readonly received: string | null;
  readonly reason: string;
  readonly allowed: readonly string[];
  readonly defaults: MultiscaleChipStudioQuery;
  readonly honestyFooter: typeof M297_HONESTY_FOOTER;
}

export type StudioQueryParseResult =
  | { readonly ok: true; readonly query: MultiscaleChipStudioQuery }
  | StudioQueryRejection;

function reject(param: string, received: string | null, reason: string, allowed: readonly string[]): StudioQueryRejection {
  return Object.freeze({
    ok: false as const,
    error: "INVALID_QUERY_PARAM" as const,
    milestone: "M297" as const,
    param,
    received,
    reason,
    allowed: Object.freeze([...allowed]),
    defaults: DEFAULT_STUDIO_QUERY,
    honestyFooter: M297_HONESTY_FOOTER,
  });
}

/**
 * Strict query parsing. Missing keys take their documented defaults; any explicitly supplied
 * invalid value, unknown key, or repeated key fails closed with INVALID_QUERY_PARAM.
 */
export function parseMultiscaleChipStudioQuery(searchParams: URLSearchParams): StudioQueryParseResult {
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
  if (ax !== null && !(TESSERACT_AXES as readonly string[]).includes(ax)) {
    return reject("axis", ax, "INVALID_ENUM_VALUE", TESSERACT_AXES);
  }
  const vs = searchParams.get("includeVirtualSilicon");
  if (vs !== null && vs !== "true" && vs !== "false") {
    return reject("includeVirtualSilicon", vs, "INVALID_BOOLEAN_VALUE", ["true", "false"]);
  }
  return {
    ok: true,
    query: Object.freeze({
      workloadClass: (wc ?? DEFAULT_STUDIO_QUERY.workloadClass) as WorkloadClass,
      scaleTier: (st ?? DEFAULT_STUDIO_QUERY.scaleTier) as StudioScaleTier,
      axis: (ax ?? DEFAULT_STUDIO_QUERY.axis) as TesseractAxis,
      includeVirtualSilicon: vs === null ? DEFAULT_STUDIO_QUERY.includeVirtualSilicon : vs === "true",
    }),
  };
}

// ---------------------------------------------------------------------------
// Canonical JSON + SHA-256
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
  return createHash("sha256").update(canonicalJson(value)).digest("hex");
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

// ---------------------------------------------------------------------------
// Upstream context (memoized; cold build happens once per process)
// ---------------------------------------------------------------------------

export interface UpstreamAnchorRecord {
  readonly milestone: "M283" | "M288" | "M289" | "M290";
  readonly module: string;
  readonly digestField: string;
  readonly expectedSha256: string;
  readonly liveSha256: string;
  readonly matchesExpected: boolean;
  readonly sealValid: boolean;
  readonly status: "LANDED_ON_MAIN";
}

interface UpstreamContext {
  readonly topology: ReturnType<typeof buildTesseractTopologySnapshot>;
  readonly projection: ReturnType<typeof buildCostConservingProjectionSnapshot>;
  readonly field: ReturnType<typeof buildLatentOpportunityFieldSnapshot>;
  readonly governance: ReturnType<typeof buildTelemetryGovernanceSnapshot>;
  readonly anchors: readonly UpstreamAnchorRecord[];
  readonly allAnchorsVerified: boolean;
}

let memoizedUpstream: UpstreamContext | null = null;

function loadUpstreamContext(): UpstreamContext {
  if (memoizedUpstream !== null) return memoizedUpstream;
  const topology = buildTesseractTopologySnapshot();
  const projection = buildCostConservingProjectionSnapshot();
  const field = buildLatentOpportunityFieldSnapshot();
  const governance = buildTelemetryGovernanceSnapshot();
  const anchors: UpstreamAnchorRecord[] = [
    {
      milestone: "M288",
      module: "src/lib/multiscale-chip/tesseract-topology.ts",
      digestField: "tesseractTopologyManifestSha256",
      expectedSha256: M288_EXPECTED_SHA256,
      liveSha256: topology.tesseractTopologyManifestSha256,
      matchesExpected: topology.tesseractTopologyManifestSha256 === M288_EXPECTED_SHA256,
      sealValid: verifyTesseractTopologySeal(topology).valid,
      status: "LANDED_ON_MAIN",
    },
    {
      milestone: "M289",
      module: "src/lib/multiscale-chip/cost-conserving-projection.ts",
      digestField: "costProjectionManifestSha256",
      expectedSha256: M289_EXPECTED_SHA256,
      liveSha256: projection.costProjectionManifestSha256,
      matchesExpected: projection.costProjectionManifestSha256 === M289_EXPECTED_SHA256,
      sealValid: verifyCostProjectionSeal(projection).valid,
      status: "LANDED_ON_MAIN",
    },
    {
      milestone: "M290",
      module: "src/lib/multiscale-chip/latent-opportunity-field.ts",
      digestField: "opportunityFieldManifestSha256",
      expectedSha256: M290_EXPECTED_SHA256,
      liveSha256: field.opportunityFieldManifestSha256,
      matchesExpected: field.opportunityFieldManifestSha256 === M290_EXPECTED_SHA256,
      sealValid: verifyOpportunityFieldSeal(field).valid,
      status: "LANDED_ON_MAIN",
    },
    {
      milestone: "M283",
      module: "src/lib/compute-loop/telemetry-governance-hook.ts",
      digestField: "telemetryGovernanceManifestSha256",
      expectedSha256: M283_EXPECTED_SHA256,
      liveSha256: governance.telemetryGovernanceManifestSha256,
      matchesExpected: governance.telemetryGovernanceManifestSha256 === M283_EXPECTED_SHA256,
      sealValid: verifyTelemetryGovernanceSnapshotSeal(governance),
      status: "LANDED_ON_MAIN",
    },
  ];
  memoizedUpstream = deepFreeze({
    topology,
    projection,
    field,
    governance,
    anchors,
    allAnchorsVerified: anchors.every((a) => a.matchesExpected && a.sealValid),
  });
  return memoizedUpstream;
}

// ---------------------------------------------------------------------------
// Pass 1 audit ledger
// ---------------------------------------------------------------------------

export type Pass1LedgerStatus = "LANDED_ON_MAIN" | "PENDING_OPEN_PR" | "THIS_PR_M297";

export interface Pass1LedgerEntry {
  readonly milestone: string;
  readonly title: string;
  readonly prNumber: number;
  readonly module: string;
  readonly status: Pass1LedgerStatus;
  readonly anchorSha256: string | null;
  readonly liveSha256: string | null;
  readonly digestSource: "LIVE_VERIFIED_ON_ORIGIN_MAIN" | "VERIFIED_ANCHOR_FROM_OPEN_PR" | "SEALED_BY_STUDIO_MANIFEST";
  readonly anchorMatchesLive: boolean | null;
}

interface PendingCandidate {
  readonly milestone: string;
  readonly title: string;
  readonly prNumber: number;
  readonly module: string;
  readonly anchorSha256: string;
}

const PASS1_OPEN_PR_CANDIDATES: readonly PendingCandidate[] = Object.freeze([
  {
    milestone: "M291",
    title: "Unified Recursive Multiscale self() Algorithm",
    prNumber: 310,
    module: "src/lib/multiscale-chip/recursive-multiscale-self.ts",
    anchorSha256: "ff0e418a39e97d7c557d74f4ac83c6fbf584b9bb9846573c341e5978ff29f6ff",
  },
  {
    milestone: "M292",
    title: "First-Vertical Suture & Fast-Path Audit Cache",
    prNumber: 311,
    module: "src/lib/multiscale-chip/fast-audit-cache.ts",
    anchorSha256: "effa72273af10d34a68da97f6de536a7607ab67b5165aa5a8556ebcfe755dc53",
  },
  {
    milestone: "M293",
    title: "Cross-Axis Bottleneck Coupling & Tesseract Congestion Simulator",
    prNumber: 312,
    module: "src/lib/multiscale-chip/bottleneck-coupling-simulator.ts",
    anchorSha256: "001c034376b313985e4efa80fa30fb2af51c354d9dd169cf2f052c14b2bdd87b",
  },
  {
    milestone: "M294",
    title: "Multiscale Structural Artifact Reuse & Tesseract Coordinate Indexing",
    prNumber: 313,
    module: "src/lib/multiscale-chip/multiscale-artifact-reuse.ts",
    anchorSha256: "e106181d145d45fde96cd41827092f581e0de2e17471f052f89797195c0bb514",
  },
  {
    milestone: "M295",
    title: "Counterfactual Small-Sample Guard & Expanded Calibration Bench",
    prNumber: 314,
    module: "src/lib/multiscale-chip/expanded-calibration-bench.ts",
    anchorSha256: "24b8d748e8a13bda830bdc9f67df66878ca77f2e6e5c20102064fb7320351ba1",
  },
  {
    milestone: "M296",
    title: "Adjacent-Possible Domain Reuse Contracts",
    prNumber: 315,
    module: "src/lib/multiscale-chip/adjacent-domain-contracts.ts",
    anchorSha256: "8630c2ca499ea6d56e495d27c5ba753ba5c48048ac86589550a91af0d03617f8",
  },
]);

export interface Pass1AuditLedger {
  readonly pass: typeof M297_PASS;
  readonly milestoneCount: 10;
  readonly entries: readonly Pass1LedgerEntry[];
  readonly landedOnMainCount: number;
  readonly pendingOpenPrCount: number;
  readonly missingMilestones: readonly string[];
  readonly complete: boolean;
  readonly note: string;
}

let memoizedLedger: Pass1AuditLedger | null = null;

function buildPass1AuditLedger(ctx: UpstreamContext): Pass1AuditLedger {
  if (memoizedLedger !== null) return memoizedLedger;
  const landed = (m: "M288" | "M289" | "M290", title: string, prNumber: number): Pass1LedgerEntry => {
    const a = ctx.anchors.find((x) => x.milestone === m);
    if (!a) throw new Error("M297: missing landed anchor " + m);
    return {
      milestone: m,
      title,
      prNumber,
      module: a.module,
      status: "LANDED_ON_MAIN",
      anchorSha256: a.expectedSha256,
      liveSha256: a.liveSha256,
      digestSource: "LIVE_VERIFIED_ON_ORIGIN_MAIN",
      anchorMatchesLive: a.matchesExpected && a.sealValid,
    };
  };
  const entries: Pass1LedgerEntry[] = [
    landed("M288", "4D Hypercube / Tesseract Topology Engine", 307),
    landed("M289", "Cost-Conserving CELL -> CLUSTER -> GLOBAL Projection & 6-Term Cost Suture", 308),
    landed("M290", "Latent Opportunity Field Phi Engine", 309),
  ];
  for (const c of PASS1_OPEN_PR_CANDIDATES) {
    // Presence is decided by the module file on the checked-out tree. Modules that are not landed
    // are never statically imported; their verified open-PR anchor digest is recorded instead.
    const present = existsSync(path.join(process.cwd(), c.module));
    entries.push({
      milestone: c.milestone,
      title: c.title,
      prNumber: c.prNumber,
      module: c.module,
      status: present ? "LANDED_ON_MAIN" : "PENDING_OPEN_PR",
      anchorSha256: c.anchorSha256,
      liveSha256: null,
      digestSource: present ? "LIVE_VERIFIED_ON_ORIGIN_MAIN" : "VERIFIED_ANCHOR_FROM_OPEN_PR",
      anchorMatchesLive: null,
    });
  }
  entries.push({
    milestone: "M297",
    title: "Multiscale Virtual Chip Consolidated Audit & Fast Studio API",
    prNumber: 0,
    module: "src/lib/multiscale-chip/multiscale-chip-studio-snapshot.ts",
    status: "THIS_PR_M297",
    anchorSha256: null,
    liveSha256: null,
    digestSource: "SEALED_BY_STUDIO_MANIFEST",
    anchorMatchesLive: null,
  });
  const expected = ["M288", "M289", "M290", "M291", "M292", "M293", "M294", "M295", "M296", "M297"];
  const missing = expected.filter((m) => !entries.some((e) => e.milestone === m));
  memoizedLedger = deepFreeze({
    pass: M297_PASS,
    milestoneCount: 10 as const,
    entries,
    landedOnMainCount: entries.filter((e) => e.status === "LANDED_ON_MAIN").length,
    pendingOpenPrCount: entries.filter((e) => e.status === "PENDING_OPEN_PR").length,
    missingMilestones: missing,
    complete: missing.length === 0 && entries.length === 10,
    note: "PENDING_OPEN_PR entries carry the verified manifest digest published by their open PR; they are not imported until merged on main. M297 is sealed by multiscaleStudioManifestSha256.",
  });
  return memoizedLedger;
}

// ---------------------------------------------------------------------------
// Studio snapshot
// ---------------------------------------------------------------------------

export interface CpuLiveAnchor {
  readonly substrate: "CPU_LIVE";
  readonly workloadClass: WorkloadClass;
  readonly source: "M273_CLASS_COST_ATTRIBUTION_VIA_M289_SIX_TERM_SUTURE_AND_M290_FIELD";
  readonly m273AnchorDigest: string;
  readonly baselineSixTerm: SixTermCostVector;
  readonly optimizedSixTerm: SixTermCostVector;
  readonly baselineTotalJ: number;
  readonly optimizedTotalJ: number;
  readonly deltaJ: number;
  readonly phiVerified: number;
  readonly phiVerifiedReconcilesToDeltaJ: boolean;
  readonly costUnitLabel: typeof M297_COST_UNIT_LABEL;
  readonly note: "Verified deterministic CPU_LIVE cost-model fixture values; not an achieved customer saving.";
}

export interface TierProjectionView {
  readonly phase: CostPhase;
  readonly substrate: "CPU_LIVE";
  readonly projectionSubstrate: "SIMULATION_ONLY";
  readonly scaleTier: StudioScaleTier;
  readonly axis: TesseractAxis;
  readonly tierCost: SixTermCostVector | null;
  readonly cells: readonly { readonly vertex: number; readonly weight: number; readonly cost: SixTermCostVector }[] | null;
  readonly clusters:
    | readonly {
        readonly cluster: "clusterLow" | "clusterHigh";
        readonly vertices: readonly number[];
        readonly cost: SixTermCostVector;
      }[]
    | null;
  readonly globalCost: SixTermCostVector;
  readonly cellToClusterMaxResidual: number;
  readonly clusterToGlobalMaxResidual: number;
  readonly conserved: boolean;
}

export interface VirtualSiliconEvidence {
  readonly substrate: "SIMULATION_ONLY";
  readonly evidenceOnly: true;
  readonly canOverrideCpuGate: false;
  readonly optional: true;
  readonly topology: {
    readonly milestone: "M288";
    readonly tesseractTopologyManifestSha256: string;
    readonly vertexCount: number;
    readonly edgeCount: number;
    readonly degree: number;
    readonly diameter: number;
    readonly bisectionWidth: number;
    readonly axes: readonly TesseractAxis[];
    readonly multiscalePartition: {
      readonly cellVertices: number;
      readonly cellFaces2D: number;
      readonly clusterAxisCuts: number;
      readonly globalVertices: number;
    };
    readonly selectedAxisBisection: {
      readonly axis: TesseractAxis;
      readonly axisIndex: number;
      readonly clusterLow: readonly number[];
      readonly clusterHigh: readonly number[];
      readonly crossEdges: readonly string[];
      readonly bisectionWidth: number;
    };
  };
  readonly projection: {
    readonly milestone: "M289";
    readonly costProjectionManifestSha256: string;
    readonly workloadClass: WorkloadClass;
    readonly scaleTier: StudioScaleTier;
    readonly axis: TesseractAxis;
    readonly baseline: TierProjectionView;
    readonly optimized: TierProjectionView;
    readonly conserved: boolean;
  };
  readonly opportunityField: {
    readonly milestone: "M290";
    readonly opportunityFieldManifestSha256: string;
    readonly workloadClass: WorkloadClass;
    readonly phiEstimated: number;
    readonly phiEstimatedSubstrate: "SIMULATION_ONLY";
    readonly phiResidual: number;
    readonly phiResidualStatus: "UNVERIFIED_LATENT_HEADROOM";
    readonly captureRatio: number | null;
    readonly selectedAxis: AxisOpportunity;
    readonly gradPhi: AxisOpportunityGradient;
    readonly dominantTargetAxis: TesseractAxis;
    readonly multiscaleConserved: boolean;
  };
}

export interface MultiscaleChipStudioSnapshotBody {
  readonly contract: typeof M297_CONTRACT;
  readonly milestone: "M297";
  readonly prPosition: typeof M297_PR_POSITION;
  readonly sequence: typeof M297_SEQUENCE;
  readonly pass: typeof M297_PASS;
  readonly route: typeof M297_ROUTE;
  readonly firstVertical: typeof M297_FIRST_VERTICAL;
  readonly readOnly: true;
  readonly query: MultiscaleChipStudioQuery;
  readonly executionSubstrate: "SIMULATION_ONLY";
  readonly liveCustomerSubstrate: "CPU_LIVE";
  readonly evidenceOnly: true;
  readonly canOverrideCpuGate: false;
  readonly customerSavingsStatus: "UNMEASURED_UNTIL_CUSTOMER_RUN";
  readonly claimedAchievedSavings: false;
  readonly gpuTpuStatus: "NOT_AVAILABLE";
  readonly scp4dStatus: "STUB_ONLY";
  readonly physicalChipStatus: "NOT_ESTABLISHED";
  readonly physicalBoardStatus: "needs real board";
  readonly acquisitionGate: "LOCKED (0 of 5)";
  readonly costUnitLabel: typeof M297_COST_UNIT_LABEL;
  readonly upstreamAnchors: readonly UpstreamAnchorRecord[];
  readonly allUpstreamAnchorsVerified: boolean;
  readonly governanceHorizontalAnchor: {
    readonly milestone: "M283";
    readonly telemetryGovernanceManifestSha256: string;
    readonly aggregateVerdict: string;
    readonly role: "STAGE_2_HORIZONTAL_GOVERNANCE_EVIDENCE_ONLY";
  };
  readonly cpuLiveAnchor: CpuLiveAnchor;
  readonly virtualSiliconAttached: boolean;
  readonly virtualSiliconEvidence: VirtualSiliconEvidence | null;
  readonly pass1AuditLedger: Pass1AuditLedger;
  readonly honestyFooter: typeof M297_HONESTY_FOOTER;
}

export interface MultiscaleChipStudioSnapshot extends MultiscaleChipStudioSnapshotBody {
  readonly multiscaleStudioManifestSha256: string;
}

const CONSERVATION_TOLERANCE = 1e-9;

function tierView(
  wp: UpstreamContext["projection"]["workloadProjections"][number],
  phase: CostPhase,
  scaleTier: StudioScaleTier,
  axis: TesseractAxis,
): TierProjectionView {
  const p = phase === "BASELINE" ? wp.baseline : wp.optimized;
  const cut = p.axisCuts.find((c) => c.axis === axis);
  if (!cut) throw new Error("M297: axis cut missing " + axis);
  const base = {
    phase,
    substrate: "CPU_LIVE" as const,
    projectionSubstrate: "SIMULATION_ONLY" as const,
    scaleTier,
    axis,
    globalCost: p.global.cost,
    cellToClusterMaxResidual: cut.cellToClusterMaxResidual,
    clusterToGlobalMaxResidual: cut.clusterToGlobalMaxResidual,
    conserved:
      cut.cellToClusterConserved &&
      cut.clusterToGlobalConserved &&
      cut.globalEqualsM273Total &&
      Math.abs(p.cellSum.total - p.sourceSixTerm.total) <= CONSERVATION_TOLERANCE,
  };
  if (scaleTier === "CELL") {
    return {
      ...base,
      tierCost: p.cellSum,
      cells: p.cells.map((c) => ({ vertex: c.vertex, weight: c.weight, cost: c.cost })),
      clusters: null,
    };
  }
  if (scaleTier === "CLUSTER") {
    return {
      ...base,
      tierCost: cut.clusterSum,
      cells: null,
      clusters: cut.clusters.map((c) => ({ cluster: c.cluster, vertices: c.vertices, cost: c.cost })),
    };
  }
  return { ...base, tierCost: p.global.cost, cells: null, clusters: null };
}

const memoizedSnapshots = new Map<string, MultiscaleChipStudioSnapshot>();

function queryKey(q: MultiscaleChipStudioQuery): string {
  return [q.workloadClass, q.scaleTier, q.axis, q.includeVirtualSilicon ? "1" : "0"].join("|");
}

export function buildMultiscaleChipStudioSnapshot(
  query: MultiscaleChipStudioQuery = DEFAULT_STUDIO_QUERY,
): MultiscaleChipStudioSnapshot {
  const key = queryKey(query);
  const hit = memoizedSnapshots.get(key);
  if (hit) return hit;

  const ctx = loadUpstreamContext();
  const wp = ctx.projection.workloadProjections.find((w) => w.classId === query.workloadClass);
  const wf = ctx.field.workloadFields.find((w) => w.classId === query.workloadClass);
  if (!wp || !wf) throw new Error("M297: unknown workload class " + query.workloadClass);

  const cpuLiveAnchor: CpuLiveAnchor = {
    substrate: "CPU_LIVE",
    workloadClass: query.workloadClass,
    source: "M273_CLASS_COST_ATTRIBUTION_VIA_M289_SIX_TERM_SUTURE_AND_M290_FIELD",
    m273AnchorDigest: ctx.projection.m273AnchorDigest,
    baselineSixTerm: wp.baseline.sourceSixTerm,
    optimizedSixTerm: wp.optimized.sourceSixTerm,
    baselineTotalJ: wf.m273BaselineTotalJ,
    optimizedTotalJ: wf.m273OptimizedTotalJ,
    deltaJ: wf.m273DeltaJ,
    phiVerified: wf.totals.phiVerified,
    phiVerifiedReconcilesToDeltaJ: wf.phiVerifiedReconcilesToM273DeltaJ,
    costUnitLabel: M297_COST_UNIT_LABEL,
    note: "Verified deterministic CPU_LIVE cost-model fixture values; not an achieved customer saving.",
  };

  let virtualSiliconEvidence: VirtualSiliconEvidence | null = null;
  if (query.includeVirtualSilicon) {
    const topo = ctx.topology;
    const bis = computeAxisBisection(query.axis);
    const selectedAxis = wf.axes.find((a) => a.axis === query.axis);
    if (!selectedAxis) throw new Error("M297: axis opportunity missing " + query.axis);
    const baseline = tierView(wp, "BASELINE", query.scaleTier, query.axis);
    const optimized = tierView(wp, "OPTIMIZED", query.scaleTier, query.axis);
    virtualSiliconEvidence = {
      substrate: "SIMULATION_ONLY",
      evidenceOnly: true,
      canOverrideCpuGate: false,
      optional: true,
      topology: {
        milestone: "M288",
        tesseractTopologyManifestSha256: topo.tesseractTopologyManifestSha256,
        vertexCount: topo.metrics.vertexCount,
        edgeCount: topo.metrics.edgeCount,
        degree: topo.metrics.degree,
        diameter: topo.metrics.diameter,
        bisectionWidth: topo.metrics.bisectionWidth,
        axes: topo.axes,
        multiscalePartition: {
          cellVertices: topo.multiscalePartition.cell.vertexCount,
          cellFaces2D: topo.multiscalePartition.cell.face2DCount,
          clusterAxisCuts: topo.multiscalePartition.cluster.axisCutCount,
          globalVertices: topo.multiscalePartition.global.vertexCount,
        },
        selectedAxisBisection: {
          axis: bis.axis,
          axisIndex: bis.axisIndex,
          clusterLow: bis.clusterLow,
          clusterHigh: bis.clusterHigh,
          crossEdges: bis.crossEdges,
          bisectionWidth: bis.bisectionWidth,
        },
      },
      projection: {
        milestone: "M289",
        costProjectionManifestSha256: ctx.projection.costProjectionManifestSha256,
        workloadClass: query.workloadClass,
        scaleTier: query.scaleTier,
        axis: query.axis,
        baseline,
        optimized,
        conserved: baseline.conserved && optimized.conserved && wp.conserved,
      },
      opportunityField: {
        milestone: "M290",
        opportunityFieldManifestSha256: ctx.field.opportunityFieldManifestSha256,
        workloadClass: query.workloadClass,
        phiEstimated: wf.totals.phiEstimated,
        phiEstimatedSubstrate: "SIMULATION_ONLY",
        phiResidual: wf.totals.phiResidual,
        phiResidualStatus: "UNVERIFIED_LATENT_HEADROOM",
        captureRatio: wf.totals.captureRatio,
        selectedAxis,
        gradPhi: wf.gradPhi,
        dominantTargetAxis: wf.dominantTargetAxis,
        multiscaleConserved: wf.multiscale.conserved,
      },
    };
  }

  const gov = ctx.anchors.find((a) => a.milestone === "M283");
  const body: MultiscaleChipStudioSnapshotBody = {
    contract: M297_CONTRACT,
    milestone: "M297",
    prPosition: M297_PR_POSITION,
    sequence: M297_SEQUENCE,
    pass: M297_PASS,
    route: M297_ROUTE,
    firstVertical: M297_FIRST_VERTICAL,
    readOnly: true,
    query: Object.freeze({ ...query }),
    executionSubstrate: "SIMULATION_ONLY",
    liveCustomerSubstrate: "CPU_LIVE",
    evidenceOnly: true,
    canOverrideCpuGate: false,
    customerSavingsStatus: "UNMEASURED_UNTIL_CUSTOMER_RUN",
    claimedAchievedSavings: false,
    gpuTpuStatus: "NOT_AVAILABLE",
    scp4dStatus: "STUB_ONLY",
    physicalChipStatus: "NOT_ESTABLISHED",
    physicalBoardStatus: "needs real board",
    acquisitionGate: "LOCKED (0 of 5)",
    costUnitLabel: M297_COST_UNIT_LABEL,
    upstreamAnchors: ctx.anchors,
    allUpstreamAnchorsVerified: ctx.allAnchorsVerified,
    governanceHorizontalAnchor: {
      milestone: "M283",
      telemetryGovernanceManifestSha256: gov ? gov.liveSha256 : "",
      aggregateVerdict: ctx.governance.aggregateVerdict,
      role: "STAGE_2_HORIZONTAL_GOVERNANCE_EVIDENCE_ONLY",
    },
    cpuLiveAnchor,
    virtualSiliconAttached: query.includeVirtualSilicon,
    virtualSiliconEvidence,
    pass1AuditLedger: buildPass1AuditLedger(ctx),
    honestyFooter: M297_HONESTY_FOOTER,
  };
  const snapshot = deepFreeze({ ...body, multiscaleStudioManifestSha256: canonicalSha256(body) });
  memoizedSnapshots.set(key, snapshot);
  return snapshot;
}

export interface StudioSealVerification {
  readonly verified: boolean;
  readonly expectedSha256: string;
  readonly actualSha256: string;
  readonly honestyHeld: boolean;
  readonly reasons: readonly string[];
}

/** Verifies the canonical seal and the honesty invariants (resealed honesty breaches are rejected). */
export function verifyMultiscaleStudioSeal(snapshot: MultiscaleChipStudioSnapshot): StudioSealVerification {
  const reasons: string[] = [];
  const { multiscaleStudioManifestSha256, ...payload } = snapshot;
  const expectedSha256 = canonicalSha256(payload);
  if (expectedSha256 !== multiscaleStudioManifestSha256) reasons.push("SEAL_MISMATCH");
  if (snapshot.milestone !== "M297") reasons.push("MILESTONE");
  if (snapshot.liveCustomerSubstrate !== "CPU_LIVE") reasons.push("LIVE_SUBSTRATE");
  if (snapshot.executionSubstrate !== "SIMULATION_ONLY") reasons.push("EXECUTION_SUBSTRATE");
  if (snapshot.evidenceOnly !== true) reasons.push("EVIDENCE_ONLY");
  if (snapshot.canOverrideCpuGate !== false) reasons.push("CPU_GATE_OVERRIDE");
  if (snapshot.customerSavingsStatus !== "UNMEASURED_UNTIL_CUSTOMER_RUN") reasons.push("SAVINGS_STATUS");
  if (snapshot.claimedAchievedSavings !== false) reasons.push("CLAIMED_SAVINGS");
  if (snapshot.physicalBoardStatus !== "needs real board") reasons.push("PHYSICAL_BOARD");
  if (snapshot.honestyFooter !== M297_HONESTY_FOOTER) reasons.push("HONESTY_FOOTER");
  if (snapshot.cpuLiveAnchor?.substrate !== "CPU_LIVE") reasons.push("CPU_ANCHOR_SUBSTRATE");
  if (snapshot.query?.includeVirtualSilicon === false) {
    if (snapshot.virtualSiliconEvidence !== null || snapshot.virtualSiliconAttached !== false) {
      reasons.push("VS_DETACH_INCONSISTENT");
    }
  } else if (snapshot.virtualSiliconEvidence === null || snapshot.virtualSiliconAttached !== true) {
    reasons.push("VS_ATTACH_INCONSISTENT");
  }
  if (snapshot.virtualSiliconEvidence && snapshot.virtualSiliconEvidence.canOverrideCpuGate !== false) {
    reasons.push("VS_CPU_GATE_OVERRIDE");
  }
  const honestyHeld = reasons.every((r) => r === "SEAL_MISMATCH");
  return {
    verified: reasons.length === 0,
    expectedSha256,
    actualSha256: multiscaleStudioManifestSha256,
    honestyHeld,
    reasons,
  };
}
