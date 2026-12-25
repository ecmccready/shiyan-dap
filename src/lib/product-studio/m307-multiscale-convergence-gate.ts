/**
 * M307 - Full-Stack M288-M306 Convergence Gate, Zero-Drift Release Digest & Final Honesty Audit.
 * PR 20 of 20 (FINAL) in the M288-M307 sequential additive rollout.
 *
 * Pure, deterministic, read-only convergence gate. Live-imports the landed M288-M306 stack and
 * verifies each milestone's invariants and manifest digest. M292 is anchored by its published
 * digest and its exported cache contract is inspected WITHOUT invoking the cold M277 + M278
 * recompute, so the gate completes in a few seconds.
 *
 * Honesty: CPU_LIVE is the sole live customer execution substrate. Virtual Silicon is
 * SIMULATION_ONLY added evidence (evidenceOnly: true, canOverrideCpuGate: false). GPU/TPU
 * NOT_AVAILABLE, 4D-SCP STUB_ONLY, physical chip NOT_ESTABLISHED, acquisition gate
 * LOCKED (0 of 5), customer savings UNMEASURED_UNTIL_CUSTOMER_RUN, physical board
 * "needs real board".
 */
import { createHash } from "node:crypto";
import { execSync } from "node:child_process";
import { existsSync, readFileSync } from "node:fs";
import path from "node:path";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";

import {
  TESSERACT_AXES,
  TESSERACT_DIMENSION,
  TESSERACT_EDGE_COUNT,
  TESSERACT_VERTEX_COUNT,
  buildTesseractTopologySnapshot,
  verifyTesseractTopologySeal,
} from "@/lib/multiscale-chip/tesseract-topology";
import {
  PROJECTION_TOLERANCE,
  SIX_TERMS,
  buildCostConservingProjectionSnapshot,
  verifyCostProjectionSeal,
} from "@/lib/multiscale-chip/cost-conserving-projection";
import {
  buildLatentOpportunityFieldSnapshot,
  verifyOpportunityFieldSeal,
} from "@/lib/multiscale-chip/latent-opportunity-field";
import {
  buildRecursiveMultiscaleSelfSnapshot,
  verifyRecursiveSelfSeal,
} from "@/lib/multiscale-chip/recursive-multiscale-self";
import * as M292Cache from "@/lib/multiscale-chip/fast-audit-cache";
import {
  buildBottleneckCouplingSnapshot,
  verifyBottleneckCouplingSeal,
} from "@/lib/multiscale-chip/bottleneck-coupling-simulator";
import {
  REVERIFICATION_CONTRACT,
  buildMultiscaleArtifactReuseSnapshot,
  verifyMultiscaleArtifactReuseSeal,
} from "@/lib/multiscale-chip/multiscale-artifact-reuse";
import {
  MIN_CPU_LIVE_CLASSES_FOR_PROMOTION,
  SYNTHETIC_PROFILE_COUNT,
  buildExpandedCalibrationBenchSnapshot,
  verifyExpandedCalibrationSeal,
} from "@/lib/multiscale-chip/expanded-calibration-bench";
import {
  FRONT_PAGE_OWNER,
  RETAINED_VERTICALS_EXPECTED,
  VERTICAL_IDS,
  buildAdjacentDomainContractsSnapshot,
  verifyAdjacentDomainSeal,
} from "@/lib/multiscale-chip/adjacent-domain-contracts";
import {
  M297_ROUTE,
  buildMultiscaleChipStudioSnapshot,
  verifyMultiscaleStudioSeal,
} from "@/lib/multiscale-chip/multiscale-chip-studio-snapshot";
import {
  PASS1_EXPECTED_DIGESTS,
  buildComputeProductViewModel,
  verifyComputeProductViewModelSeal,
} from "@/lib/product-studio/compute-product-view-model";
import {
  M305_ROUTE,
  buildComputeProductStudioApiResponse,
  verifyComputeProductStudioApiSeal,
} from "@/lib/product-studio/compute-product-studio-api-snapshot";
import * as M297Route from "@/app/api/v1/orchestrator/multiscale-chip-studio/route";
import * as M305Route from "@/app/api/v1/orchestrator/compute-product-studio/route";
import ComputeProductStudio, {
  COMPUTE_PRODUCT_STUDIO_HONESTY_FOOTER,
  STUDIO_TABS,
  normalizeStudioPayload,
  type ComputeProductStudioPayload,
  type StudioTabId,
} from "@/components/product-studio/ComputeProductStudio";
import ComputeProductWorkbenchMount, {
  ComputeProductWorkbenchMountFrame,
  PRODUCT_STUDIO_UNAVAILABLE_MESSAGE,
  readProductStudioApiResponse,
} from "@/components/product-studio/ComputeProductWorkbenchMount";

export const M307_MILESTONE = "M307" as const;
export const M307_CONTRACT = "aethel.product-studio.m307-multiscale-convergence-gate/1" as const;
export const M307_PR_POSITION = "PR 20 of 20" as const;
export const M307_SEQUENCE = "M288-M307" as const;
export const M307_ROLLOUT_NAME = "M288-M307 Convergent Multiscale Virtual Chip" as const;

export const M292_PUBLISHED_FAST_AUDIT_CACHE_SHA256 =
  "effa72273af10d34a68da97f6de536a7607ab67b5165aa5a8556ebcfe755dc53" as const;

export const M307_HONESTY_FOOTER = COMPUTE_PRODUCT_STUDIO_HONESTY_FOOTER;

export const ROOT = path.resolve(__dirname, "..", "..", "..");

export const M307_GATE_FILE = "src/lib/product-studio/m307-multiscale-convergence-gate.ts" as const;
export const M307_CHECK_FILE = "scripts/check-m307-multiscale-convergence-gate.ts" as const;
export const M307_NEW_FILES: readonly string[] = Object.freeze([M307_GATE_FILE, M307_CHECK_FILE]);

export const WORKBENCH_PAGE = "src/app/workbench/page.tsx" as const;
export const M297_ROUTE_FILE = "src/app/api/v1/orchestrator/multiscale-chip-studio/route.ts" as const;
export const M305_ROUTE_FILE = "src/app/api/v1/orchestrator/compute-product-studio/route.ts" as const;
export const M292_FILE = "src/lib/multiscale-chip/fast-audit-cache.ts" as const;

export const WORKBENCH_EXISTING_PANELS: readonly string[] = Object.freeze([
  "<ComputeSiliconCockpitBanner />",
  "<CustomerWorkloadRunner />",
  "<WorkbenchEmergentCockpitPanel />",
  "<ProductionExecutionStackPanel />",
  "<VirtualCompetitivenessProofPanel />",
  "<ComputeLoopWorkbenchMount />",
]);

export const PASS2_COMPONENT_FILES = Object.freeze({
  M299: "src/components/product-studio/WorkloadValueFlow.tsx",
  M300: "src/components/product-studio/MultiscaleTopologyView.tsx",
  M301: "src/components/product-studio/OpportunityFieldView.tsx",
  M302: "src/components/product-studio/AcceptanceProofView.tsx",
  M303: "src/components/product-studio/VerticalBridgeStrip.tsx",
  M304: "src/components/product-studio/ComputeProductStudio.tsx",
  M306: "src/components/product-studio/ComputeProductWorkbenchMount.tsx",
} as const);

export interface M307HonestyBoundary {
  readonly liveExecutionSubstrate: "CPU_LIVE";
  readonly gpuTpuStatus: "NOT_AVAILABLE";
  readonly virtualSiliconStatus: "SIMULATION_ONLY";
  readonly virtualSiliconEvidenceOnly: true;
  readonly virtualSiliconCanOverrideCpuGate: false;
  readonly scp4dStatus: "STUB_ONLY";
  readonly physicalChipStatus: "NOT_ESTABLISHED";
  readonly acquisitionGateStatus: "LOCKED (0 of 5)";
  readonly customerSavingsStatus: "UNMEASURED_UNTIL_CUSTOMER_RUN";
  readonly physicalBoardStatus: "needs real board";
}

export const M307_HONESTY_BOUNDARY: M307HonestyBoundary = Object.freeze({
  liveExecutionSubstrate: "CPU_LIVE" as const,
  gpuTpuStatus: "NOT_AVAILABLE" as const,
  virtualSiliconStatus: "SIMULATION_ONLY" as const,
  virtualSiliconEvidenceOnly: true as const,
  virtualSiliconCanOverrideCpuGate: false as const,
  scp4dStatus: "STUB_ONLY" as const,
  physicalChipStatus: "NOT_ESTABLISHED" as const,
  acquisitionGateStatus: "LOCKED (0 of 5)" as const,
  customerSavingsStatus: "UNMEASURED_UNTIL_CUSTOMER_RUN" as const,
  physicalBoardStatus: "needs real board" as const,
});

export type M307MilestoneId =
  | "M288" | "M289" | "M290" | "M291" | "M292" | "M293" | "M294" | "M295" | "M296" | "M297"
  | "M298" | "M299" | "M300" | "M301" | "M302" | "M303" | "M304" | "M305" | "M306";

export interface M307LedgerEntry {
  readonly milestone: M307MilestoneId;
  readonly title: string;
  readonly prNumber: number;
  readonly pass: "PASS_1" | "PASS_2";
  readonly files: readonly string[];
  readonly landedOnMain: boolean;
  readonly status: "LANDED_ON_MAIN" | "NOT_LANDED";
  readonly verificationMode:
    | "LIVE_BUILD_SEAL_VERIFIED"
    | "PUBLISHED_ANCHOR_CACHE_CONTRACT_INSPECTED_NOT_INVOKED"
    | "LIVE_ROUTE_HANDLER_VERIFIED"
    | "SOURCE_CONTRACT_AND_SSR_VERIFIED";
  readonly digestSha256: string;
  readonly expectedDigestSha256: string | null;
  readonly digestMatchesExpected: boolean | null;
  readonly sealValid: boolean | null;
  readonly invariantsHeld: boolean;
  readonly invariantNotes: readonly string[];
}

export interface M307TopologyInvariants {
  readonly vertexCount: number;
  readonly edgeCount: number;
  readonly axisCount: number;
  readonly bisectionWidth: number;
  readonly sixTermCount: number;
  readonly allProjectionsConserved: boolean;
  readonly maxCellToClusterResidual: number;
  readonly maxClusterToGlobalResidual: number;
  readonly maxSutureReconciliationResidual: number;
  readonly tolerance: number;
  readonly conservationWithinTolerance: boolean;
  readonly held: boolean;
}

export interface M307OpportunityAndSelfInvariants {
  readonly phiVerified: number;
  readonly phiVerifiedSubstrate: string;
  readonly phiEstimated: number;
  readonly phiEstimatedSubstrate: string;
  readonly phiResidual: number;
  readonly phiResidualStatus: string;
  readonly stateLabels: readonly string[];
  readonly allStepsAccepted: boolean;
  readonly strictlyMonotoneCumulative: boolean;
  readonly rollbackProbeCount: number;
  readonly rollbackProbesRejected: number;
  readonly systemBlocked: boolean;
  readonly held: boolean;
}

export interface M307CouplingReuseCalibrationVerticals {
  readonly dimensionOrderedPeakToMean: number;
  readonly antipodalDisjointPeakToMean: number;
  readonly antipodalReducesPeakToMean: boolean;
  readonly indexedArtifactCount: number;
  readonly allArtifactsTenantSafe: boolean;
  readonly requiresConsumerCpuLiveReverification: boolean;
  readonly realCpuLiveClassCount: number;
  readonly minRequiredCpuLiveClasses: number;
  readonly promotionAllowed: boolean;
  readonly syntheticProfileCount: number;
  readonly syntheticBenchTag: string;
  readonly syntheticCountsTowardCpuLive: boolean;
  readonly retainedVerticalsCount: number;
  readonly deletedVerticalsCount: number;
  readonly frontPageOwner: string;
  readonly held: boolean;
}

export interface M307ProductStudioInvariants {
  readonly viewModelSealValid: boolean;
  readonly viewModelDigest: string;
  readonly viewModelPass1DigestsMatch: boolean;
  readonly liveStudioPayloadValid: boolean;
  readonly invalidPayloadsRejected: number;
  readonly invalidPayloadsTried: number;
  readonly renderedTabs: readonly string[];
  readonly virtualSiliconToggleCountByTab: Readonly<Record<string, number>>;
  readonly honestyFooterCountByTab: Readonly<Record<string, number>>;
  readonly singleVirtualSiliconToggle: boolean;
  readonly singleHonestyFooter: boolean;
  readonly componentBrowserSafety: Readonly<Record<string, boolean>>;
  readonly held: boolean;
}

export interface M307RouteHygiene {
  readonly route: string;
  readonly file: string;
  readonly exportNames: readonly string[];
  readonly moduleKeys: readonly string[];
  readonly runtime: string;
  readonly dynamic: string;
  readonly defaultStatus: number;
  readonly defaultCacheControl: string | null;
  readonly invalidStatus: number;
  readonly invalidCacheControl: string | null;
  readonly payloadNormalized: boolean;
  readonly held: boolean;
}

export interface M307WorkbenchIntegration {
  readonly mountPresent: boolean;
  readonly mountImportPresent: boolean;
  readonly mountUseClient: boolean;
  readonly existingPanelsPresent: readonly string[];
  readonly allExistingPanelsRetained: boolean;
  readonly computeSiliconBannerAheadOfMount: boolean;
  readonly loadingState: string | null;
  readonly errorState: string | null;
  readonly loadingHasNoNumbers: boolean;
  readonly errorHasNoNumbers: boolean;
  readonly badResponsesRejected: number;
  readonly badResponsesTried: number;
  readonly liveApiReadOk: boolean;
  readonly held: boolean;
}

export interface M307MultiscaleConvergenceReport {
  readonly contract: typeof M307_CONTRACT;
  readonly milestone: "M307";
  readonly prPosition: typeof M307_PR_POSITION;
  readonly rolloutSequence: "M288-M307";
  readonly rolloutName: typeof M307_ROLLOUT_NAME;
  readonly landedMilestoneCount: 19;
  readonly gateMilestoneCount: 1;
  readonly totalMilestones: 20;
  readonly ledger: readonly M307LedgerEntry[];
  readonly allLandedOnMain: boolean;
  readonly allInvariantsHeld: boolean;
  readonly topologyAndConservation: M307TopologyInvariants;
  readonly opportunityAndSelf: M307OpportunityAndSelfInvariants;
  readonly couplingReuseCalibrationVerticals: M307CouplingReuseCalibrationVerticals;
  readonly productStudio: M307ProductStudioInvariants;
  readonly routes: { readonly m297: M307RouteHygiene; readonly m305: M307RouteHygiene };
  readonly workbench: M307WorkbenchIntegration;
  readonly m292: {
    readonly publishedDigestSha256: string;
    readonly anchoredDigestSha256: string;
    readonly anchorMatches: boolean;
    readonly contract: string;
    readonly exportedContractFunctions: readonly string[];
    readonly allContractFunctionsExported: boolean;
    readonly coldRecomputeInvoked: false;
  };
  readonly honestyBoundary: M307HonestyBoundary;
  readonly honestyFooter: string;
  readonly m307MultiscaleConvergenceManifestSha256: string;
}

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

export function canonicalJson(value: unknown): string {
  if (value === null || typeof value !== "object") return JSON.stringify(value) ?? "null";
  if (Array.isArray(value)) return "[" + value.map((v) => canonicalJson(v)).join(",") + "]";
  const obj = value as Record<string, unknown>;
  const keys = Object.keys(obj).sort();
  return "{" + keys.map((k) => JSON.stringify(k) + ":" + canonicalJson(obj[k])).join(",") + "}";
}

export function sha256Hex(text: string): string {
  return createHash("sha256").update(text, "utf8").digest("hex");
}

export function readRepoFile(rel: string): string {
  return readFileSync(path.join(ROOT, rel), "utf8");
}

export function isLandedOnMain(rel: string): boolean {
  try {
    return execSync("git ls-tree -r --name-only origin/main -- " + rel, { cwd: ROOT, encoding: "utf8" }).trim() !== "";
  } catch {
    return false;
  }
}

function countOccurrences(haystack: string, needle: string): number {
  let count = 0;
  let idx = haystack.indexOf(needle);
  while (idx !== -1) {
    count += 1;
    idx = haystack.indexOf(needle, idx + needle.length);
  }
  return count;
}

function decode(html: string): string {
  return html
    .replace(/&#x27;/g, "'")
    .replace(/&#39;/g, "'")
    .replace(/&quot;/g, '"')
    .replace(/&amp;/g, "&")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">");
}

function visibleText(html: string): string {
  return decode(html)
    .replace(/<style[^>]*>[\s\S]*?<\/style>/g, " ")
    .replace(/<[^>]*>/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

function attrOf(html: string, attr: string): string | null {
  const m = new RegExp(attr + '="([^"]*)"').exec(html);
  return m ? m[1] : null;
}

function isBrowserSafeClientComponent(src: string): boolean {
  if (!src.startsWith('"use client";')) return false;
  if (/node:/.test(src)) return false;
  if (/require\s*\(/.test(src)) return false;
  if (/from\s+["'](fs|path|crypto|child_process|next\/server)["']/.test(src)) return false;
  return true;
}

function routeExportNames(src: string): string[] {
  const names: string[] = [];
  for (const m of src.matchAll(/^export\s+(?:async\s+)?(?:const|let|var|function|class)\s+([A-Za-z0-9_$]+)/gm)) {
    names.push(m[1]);
  }
  for (const m of src.matchAll(/^export\s*\{([^}]*)\}/gm)) {
    for (const n of m[1].split(",")) if (n.trim()) names.push(n.trim());
  }
  return names.sort();
}

interface LedgerMeta {
  readonly milestone: M307MilestoneId;
  readonly title: string;
  readonly prNumber: number;
  readonly pass: "PASS_1" | "PASS_2";
  readonly files: readonly string[];
}

const LEDGER_META: readonly LedgerMeta[] = Object.freeze([
  { milestone: "M288", title: "4D Hypercube / Tesseract Topology Engine", prNumber: 307, pass: "PASS_1", files: ["src/lib/multiscale-chip/tesseract-topology.ts"] },
  { milestone: "M289", title: "Cost-Conserving CELL -> CLUSTER -> GLOBAL Projection & 6-Term Cost Suture", prNumber: 308, pass: "PASS_1", files: ["src/lib/multiscale-chip/cost-conserving-projection.ts"] },
  { milestone: "M290", title: "Latent Opportunity Field Phi Engine", prNumber: 309, pass: "PASS_1", files: ["src/lib/multiscale-chip/latent-opportunity-field.ts"] },
  { milestone: "M291", title: "Unified Recursive Multiscale self() Algorithm", prNumber: 310, pass: "PASS_1", files: ["src/lib/multiscale-chip/recursive-multiscale-self.ts"] },
  { milestone: "M292", title: "First-Vertical Suture & Fast-Path Audit Cache", prNumber: 311, pass: "PASS_1", files: [M292_FILE] },
  { milestone: "M293", title: "Cross-Axis Bottleneck Coupling & Tesseract Congestion Simulator", prNumber: 312, pass: "PASS_1", files: ["src/lib/multiscale-chip/bottleneck-coupling-simulator.ts"] },
  { milestone: "M294", title: "Multiscale Structural Artifact Reuse & Tesseract Coordinate Indexing", prNumber: 313, pass: "PASS_1", files: ["src/lib/multiscale-chip/multiscale-artifact-reuse.ts"] },
  { milestone: "M295", title: "Counterfactual Small-Sample Guard & Expanded Calibration Bench", prNumber: 314, pass: "PASS_1", files: ["src/lib/multiscale-chip/expanded-calibration-bench.ts"] },
  { milestone: "M296", title: "Adjacent-Possible Domain Reuse Contracts", prNumber: 315, pass: "PASS_1", files: ["src/lib/multiscale-chip/adjacent-domain-contracts.ts"] },
  { milestone: "M297", title: "Multiscale Virtual Chip Consolidated Audit & Fast Studio API", prNumber: 316, pass: "PASS_1", files: ["src/lib/multiscale-chip/multiscale-chip-studio-snapshot.ts", M297_ROUTE_FILE] },
  { milestone: "M298", title: "Premium Compute Product View-Model & Calm Executive Copy Contract", prNumber: 317, pass: "PASS_2", files: ["src/lib/product-studio/compute-product-view-model.ts"] },
  { milestone: "M299", title: "Interactive Workload Selector & One-Click Dry-Run Value Flow", prNumber: 318, pass: "PASS_2", files: [PASS2_COMPONENT_FILES.M299] },
  { milestone: "M300", title: "Calm Visual 4D Tesseract & CELL -> CLUSTER -> GLOBAL Scale Explorer", prNumber: 319, pass: "PASS_2", files: [PASS2_COMPONENT_FILES.M300] },
  { milestone: "M301", title: "Latent Opportunity Field (Phi) Visualizer", prNumber: 320, pass: "PASS_2", files: [PASS2_COMPONENT_FILES.M301] },
  { milestone: "M302", title: "Proof, Acceptance & Conversion Clarity Surface", prNumber: 321, pass: "PASS_2", files: [PASS2_COMPONENT_FILES.M302] },
  { milestone: "M303", title: "Adjacent-Possible Vertical Switcher & Governance Badge Strip", prNumber: 322, pass: "PASS_2", files: [PASS2_COMPONENT_FILES.M303] },
  { milestone: "M304", title: "Unified Premium Compute Product Studio Shell", prNumber: 323, pass: "PASS_2", files: [PASS2_COMPONENT_FILES.M304] },
  { milestone: "M305", title: "Read-Only Product Studio API", prNumber: 324, pass: "PASS_2", files: ["src/lib/product-studio/compute-product-studio-api-snapshot.ts", M305_ROUTE_FILE] },
  { milestone: "M306", title: "Additive /workbench Premium Compute Product Studio Integration", prNumber: 325, pass: "PASS_2", files: [PASS2_COMPONENT_FILES.M306, WORKBENCH_PAGE] },
] as const);

function expectedDigest(milestone: string): string | null {
  const table = PASS1_EXPECTED_DIGESTS as Readonly<Record<string, string>>;
  return Object.prototype.hasOwnProperty.call(table, milestone) ? table[milestone] : null;
}

async function inspectRoute(
  route: string,
  file: string,
  mod: Record<string, unknown>,
  get: (request: Request) => Promise<Response>,
  validateBody: (body: unknown) => boolean,
): Promise<M307RouteHygiene> {
  const src = readRepoFile(file);
  const exportNames = routeExportNames(src);
  const moduleKeys = Object.keys(mod).sort();
  const allowed = ["GET", "dynamic", "runtime"];
  const base = "http://127.0.0.1" + route;
  const ok = await get(new Request(base));
  const okText = await ok.text();
  let okBody: unknown = null;
  try {
    okBody = JSON.parse(okText) as unknown;
  } catch {
    okBody = null;
  }
  const bad = await get(new Request(base + "?workloadClass=__m307_invalid__"));
  await bad.text();
  const runtime = typeof mod.runtime === "string" ? mod.runtime : "";
  const dynamic = typeof mod.dynamic === "string" ? mod.dynamic : "";
  const defaultCacheControl = ok.headers.get("cache-control");
  const invalidCacheControl = bad.headers.get("cache-control");
  const payloadNormalized = validateBody(okBody);
  const noDefault = !/^export\s+default/m.test(src);
  const held =
    JSON.stringify(exportNames) === JSON.stringify(allowed) &&
    JSON.stringify(moduleKeys) === JSON.stringify(allowed) &&
    noDefault &&
    runtime === "nodejs" &&
    dynamic === "force-dynamic" &&
    ok.status === 200 &&
    (defaultCacheControl ?? "").includes("no-store") &&
    bad.status === 400 &&
    (invalidCacheControl ?? "").includes("no-store") &&
    payloadNormalized;
  return {
    route,
    file,
    exportNames,
    moduleKeys,
    runtime,
    dynamic,
    defaultStatus: ok.status,
    defaultCacheControl,
    invalidStatus: bad.status,
    invalidCacheControl,
    payloadNormalized,
    held,
  };
}

// ---------------------------------------------------------------------------
// Gate
// ---------------------------------------------------------------------------

export async function buildM307MultiscaleConvergenceReport(): Promise<M307MultiscaleConvergenceReport> {
  const notes: Record<string, string[]> = {};
  const heldBy: Record<string, boolean> = {};
  const digestBy: Record<string, string> = {};
  const sealBy: Record<string, boolean | null> = {};
  const modeBy: Record<string, M307LedgerEntry["verificationMode"]> = {};
  const note = (m: string, text: string): void => {
    (notes[m] ??= []).push(text);
  };

  // ---- M288 ----
  const topo = buildTesseractTopologySnapshot();
  const topoSeal = verifyTesseractTopologySeal(topo).valid;
  const topology: M307TopologyInvariants = {
    vertexCount: topo.metrics.vertexCount,
    edgeCount: topo.metrics.edgeCount,
    axisCount: topo.axes.length,
    bisectionWidth: topo.metrics.bisectionWidth,
    sixTermCount: SIX_TERMS.length,
    allProjectionsConserved: false,
    maxCellToClusterResidual: 0,
    maxClusterToGlobalResidual: 0,
    maxSutureReconciliationResidual: 0,
    tolerance: PROJECTION_TOLERANCE,
    conservationWithinTolerance: false,
    held: false,
  };
  const m288Held =
    topo.vertices.length === 16 &&
    topo.edges.length === 32 &&
    topo.metrics.vertexCount === TESSERACT_VERTEX_COUNT &&
    topo.metrics.edgeCount === TESSERACT_EDGE_COUNT &&
    topo.axes.length === 4 &&
    TESSERACT_AXES.length === TESSERACT_DIMENSION &&
    topo.metrics.bisectionWidth === 8 &&
    topo.axisBisections.length === 4 &&
    topo.axisBisections.every((b) => b.bisectionWidth === 8) &&
    topoSeal;
  heldBy.M288 = m288Held;
  digestBy.M288 = topo.tesseractTopologyManifestSha256;
  sealBy.M288 = topoSeal;
  modeBy.M288 = "LIVE_BUILD_SEAL_VERIFIED";
  note("M288", "vertices=" + String(topo.vertices.length) + " edges=" + String(topo.edges.length) + " axes=" + String(topo.axes.length) + " bisectionWidth=" + String(topo.metrics.bisectionWidth));

  // ---- M289 ----
  const proj = buildCostConservingProjectionSnapshot();
  const projSeal = verifyCostProjectionSeal(proj).valid;
  const conservationWithin =
    proj.summary.allProjectionsConserved &&
    proj.summary.maxCellToClusterResidual <= PROJECTION_TOLERANCE &&
    proj.summary.maxClusterToGlobalResidual <= PROJECTION_TOLERANCE &&
    proj.summary.maxAbsGlobalMinusM273Total <= PROJECTION_TOLERANCE &&
    proj.sutureAudit.allReconciled &&
    proj.sutureAudit.maxReconciliationResidual <= PROJECTION_TOLERANCE &&
    proj.axisCutConservationSummary.length === 4 &&
    proj.axisCutConservationSummary.every((a) => a.conserved) &&
    proj.multiAxisInvariance.invariant;
  const m289Held = SIX_TERMS.length === 6 && conservationWithin && projSeal && proj.m288TopologyAnchorSha256 === topo.tesseractTopologyManifestSha256;
  heldBy.M289 = m289Held;
  digestBy.M289 = proj.costProjectionManifestSha256;
  sealBy.M289 = projSeal;
  modeBy.M289 = "LIVE_BUILD_SEAL_VERIFIED";
  note("M289", "sixTerms=" + String(SIX_TERMS.length) + " maxCellToClusterResidual=" + String(proj.summary.maxCellToClusterResidual) + " maxClusterToGlobalResidual=" + String(proj.summary.maxClusterToGlobalResidual));

  const topologyAndConservation: M307TopologyInvariants = {
    ...topology,
    allProjectionsConserved: proj.summary.allProjectionsConserved,
    maxCellToClusterResidual: proj.summary.maxCellToClusterResidual,
    maxClusterToGlobalResidual: proj.summary.maxClusterToGlobalResidual,
    maxSutureReconciliationResidual: proj.sutureAudit.maxReconciliationResidual,
    conservationWithinTolerance: conservationWithin,
    held: m288Held && m289Held,
  };

  // ---- M290 ----
  const field = buildLatentOpportunityFieldSnapshot();
  const fieldSeal = verifyOpportunityFieldSeal(field).valid;
  const g = field.globalFieldSummary;
  const m290Held =
    g.phiVerifiedSubstrate === "CPU_LIVE" &&
    g.phiEstimatedSubstrate === "SIMULATION_ONLY" &&
    g.phiResidualStatus === "UNVERIFIED_LATENT_HEADROOM" &&
    g.allClassesConserved &&
    g.allBoundInvariantsHeld &&
    fieldSeal;
  heldBy.M290 = m290Held;
  digestBy.M290 = field.opportunityFieldManifestSha256;
  sealBy.M290 = fieldSeal;
  modeBy.M290 = "LIVE_BUILD_SEAL_VERIFIED";
  note("M290", "phiVerified=" + g.phiVerifiedSubstrate + " phiEstimated=" + g.phiEstimatedSubstrate + " phiResidual=" + g.phiResidualStatus);

  // ---- M291 ----
  const self = buildRecursiveMultiscaleSelfSnapshot();
  const selfSeal = verifyRecursiveSelfSeal(self).valid;
  const stateLabels = self.states.map((s) => s.label);
  const rejected = self.rollbackProbes.filter((p) => p.outcome === "ROLLED_BACK" && p.stateUnchanged).length;
  const m291Held =
    JSON.stringify(stateLabels) === JSON.stringify(["S_0", "S_1", "S_2", "S_3", "S_4"]) &&
    self.convergenceSummary.allStepsAccepted &&
    self.convergenceSummary.strictlyMonotoneCumulative &&
    self.convergenceSummary.convergedToCpuLiveVerifiedTotal &&
    self.rollbackProbes.length === 4 &&
    rejected === 4 &&
    self.systemBlocked === false &&
    selfSeal;
  heldBy.M291 = m291Held;
  digestBy.M291 = self.recursiveSelfManifestSha256;
  sealBy.M291 = selfSeal;
  modeBy.M291 = "LIVE_BUILD_SEAL_VERIFIED";
  note("M291", "states=" + stateLabels.join("->") + " rollbackRejected=" + String(rejected) + "/" + String(self.rollbackProbes.length) + " systemBlocked=" + String(self.systemBlocked));

  const opportunityAndSelf: M307OpportunityAndSelfInvariants = {
    phiVerified: g.phiVerified,
    phiVerifiedSubstrate: g.phiVerifiedSubstrate,
    phiEstimated: g.phiEstimated,
    phiEstimatedSubstrate: g.phiEstimatedSubstrate,
    phiResidual: g.phiResidual,
    phiResidualStatus: g.phiResidualStatus,
    stateLabels,
    allStepsAccepted: self.convergenceSummary.allStepsAccepted,
    strictlyMonotoneCumulative: self.convergenceSummary.strictlyMonotoneCumulative,
    rollbackProbeCount: self.rollbackProbes.length,
    rollbackProbesRejected: rejected,
    systemBlocked: self.systemBlocked,
    held: m290Held && m291Held,
  };

  // ---- M292 (anchored; cold recompute never invoked) ----
  const m292Source = readRepoFile(M292_FILE);
  const contractFns = [
    "getCachedSovereignAudit",
    "getCachedFirstVerticalPack",
    "resetFastAuditCacheForTest",
    "getFastAuditCacheCounters",
    "measureFastAuditCacheLatency",
    "buildFastAuditCacheSnapshot",
    "verifyFastAuditCacheSeal",
    "isDeeplyFrozen",
  ];
  const m292Module = M292Cache as unknown as Record<string, unknown>;
  const allContractFunctionsExported = contractFns.every((f) => typeof m292Module[f] === "function");
  const counters = M292Cache.getFastAuditCacheCounters();
  const cacheUntouched =
    counters.sovereignAuditBuilds === 0 &&
    counters.firstVerticalPackBuilds === 0 &&
    Object.values(counters.builderExecutions).every((n) => n === 0);
  const anchoredM292 = PASS1_EXPECTED_DIGESTS.M292;
  const m292AnchorMatches = anchoredM292 === M292_PUBLISHED_FAST_AUDIT_CACHE_SHA256;
  const m292Held =
    m292AnchorMatches &&
    allContractFunctionsExported &&
    cacheUntouched &&
    M292Cache.M292_CONTRACT === "aethel.multiscale-chip.fast-audit-cache/1" &&
    M292Cache.M292_MILESTONE === "M292" &&
    /DETERMINISTIC_READ_ONLY_IN_PROCESS_MEMOIZATION/.test(m292Source) &&
    /fastAuditCacheManifestSha256/.test(m292Source);
  heldBy.M292 = m292Held;
  digestBy.M292 = M292_PUBLISHED_FAST_AUDIT_CACHE_SHA256;
  sealBy.M292 = null;
  modeBy.M292 = "PUBLISHED_ANCHOR_CACHE_CONTRACT_INSPECTED_NOT_INVOKED";
  note("M292", "published anchor " + M292_PUBLISHED_FAST_AUDIT_CACHE_SHA256 + "; cache contract functions exported=" + String(allContractFunctionsExported) + "; cold M277+M278 recompute not invoked (builder executions=" + String(counters.sovereignAuditBuilds + counters.firstVerticalPackBuilds) + ")");

  // ---- M293 ----
  const coupling = buildBottleneckCouplingSnapshot();
  const couplingSeal = verifyBottleneckCouplingSeal(coupling).valid;
  const cc = coupling.congestionComparison;
  const antipodalReduces = cc.antipodalDisjointBalanced.peakToMeanCongestionRatio < cc.dimensionOrdered.peakToMeanCongestionRatio;
  const m293Held = antipodalReduces && cc.dimensionOrdered.flowConserved && cc.antipodalDisjointBalanced.flowConserved && couplingSeal && coupling.upstreamDigestsMatchExpected;
  heldBy.M293 = m293Held;
  digestBy.M293 = coupling.bottleneckCouplingManifestSha256;
  sealBy.M293 = couplingSeal;
  modeBy.M293 = "LIVE_BUILD_SEAL_VERIFIED";
  note("M293", "peakToMean dimensionOrdered=" + String(cc.dimensionOrdered.peakToMeanCongestionRatio) + " antipodalDisjoint=" + String(cc.antipodalDisjointBalanced.peakToMeanCongestionRatio));

  // ---- M294 ----
  const reuse = buildMultiscaleArtifactReuseSnapshot();
  const reuseSeal = verifyMultiscaleArtifactReuseSeal(reuse);
  const allArtifactsTenantSafe = reuse.indexedArtifacts.every(
    (a) =>
      a.tenantSafeProof.containsRawCustomerPayload === false &&
      a.tenantSafeProof.containsPiiOrSecrets === false &&
      a.tenantSafeProof.structuralMetadataOnly === true &&
      a.tenantSafeProof.leakageGuardClean === true,
  );
  const requiresReverify =
    REVERIFICATION_CONTRACT.requiresConsumerCpuLiveReverification === true &&
    reuse.indexedArtifacts.every((a) => a.reverificationContract.requiresConsumerCpuLiveReverification === true);
  const m294Held =
    reuse.indexedArtifacts.length === 4 &&
    reuse.coverageSummary.indexedArtifactCount === 4 &&
    allArtifactsTenantSafe &&
    requiresReverify &&
    reuse.tenantLeakageRejectionProbe.rejected &&
    reuseSeal.valid;
  heldBy.M294 = m294Held;
  digestBy.M294 = reuse.multiscaleArtifactReuseManifestSha256;
  sealBy.M294 = reuseSeal.valid;
  modeBy.M294 = "LIVE_BUILD_SEAL_VERIFIED";
  note("M294", "indexedArtifacts=" + String(reuse.indexedArtifacts.length) + " tenantSafe=" + String(allArtifactsTenantSafe) + " requiresConsumerCpuLiveReverification=" + String(requiresReverify));

  // ---- M295 ----
  const calib = buildExpandedCalibrationBenchSnapshot();
  const calibSeal = verifyExpandedCalibrationSeal(calib).valid;
  const guard = calib.smallSampleGuard;
  const m295Held =
    guard.realCpuLiveClassCount === 4 &&
    guard.minRequiredCpuLiveClasses === 12 &&
    MIN_CPU_LIVE_CLASSES_FOR_PROMOTION === 12 &&
    guard.promotionAllowed === false &&
    guard.smallSampleGuardPassed === false &&
    calib.realM272Summary.substrate === "CPU_LIVE" &&
    calib.syntheticStressBench.profileCount === 16 &&
    SYNTHETIC_PROFILE_COUNT === 16 &&
    calib.syntheticStressBench.tag === "SIMULATION_ONLY_SYNTHETIC_STRESS_BENCH" &&
    calib.syntheticStressBench.countsTowardCpuLiveValidation === false &&
    calib.syntheticRejectionProbe.syntheticNeverSatisfiesGate &&
    calibSeal;
  heldBy.M295 = m295Held;
  digestBy.M295 = calib.expandedCalibrationManifestSha256;
  sealBy.M295 = calibSeal;
  modeBy.M295 = "LIVE_BUILD_SEAL_VERIFIED";
  note("M295", "guard " + String(guard.realCpuLiveClassCount) + "/" + String(guard.minRequiredCpuLiveClasses) + " CPU_LIVE promotionAllowed=" + String(guard.promotionAllowed) + " syntheticProfiles=" + String(calib.syntheticStressBench.profileCount) + " " + calib.syntheticStressBench.tag);

  // ---- M296 ----
  const domains = buildAdjacentDomainContractsSnapshot();
  const domainsSeal = verifyAdjacentDomainSeal(domains).valid;
  const m296Held =
    domains.retainedVerticalsCount === 4 &&
    RETAINED_VERTICALS_EXPECTED === 4 &&
    domains.verticals.length === 4 &&
    VERTICAL_IDS.length === 4 &&
    domains.deletedVerticalsCount === 0 &&
    domains.frontPageOwner === "compute-silicon" &&
    FRONT_PAGE_OWNER === "compute-silicon" &&
    domainsSeal;
  heldBy.M296 = m296Held;
  digestBy.M296 = domains.adjacentDomainManifestSha256;
  sealBy.M296 = domainsSeal;
  modeBy.M296 = "LIVE_BUILD_SEAL_VERIFIED";
  note("M296", "retained=" + String(domains.retainedVerticalsCount) + " deleted=" + String(domains.deletedVerticalsCount) + " frontPageOwner=" + domains.frontPageOwner);

  const couplingReuseCalibrationVerticals: M307CouplingReuseCalibrationVerticals = {
    dimensionOrderedPeakToMean: cc.dimensionOrdered.peakToMeanCongestionRatio,
    antipodalDisjointPeakToMean: cc.antipodalDisjointBalanced.peakToMeanCongestionRatio,
    antipodalReducesPeakToMean: antipodalReduces,
    indexedArtifactCount: reuse.indexedArtifacts.length,
    allArtifactsTenantSafe,
    requiresConsumerCpuLiveReverification: requiresReverify,
    realCpuLiveClassCount: guard.realCpuLiveClassCount,
    minRequiredCpuLiveClasses: guard.minRequiredCpuLiveClasses,
    promotionAllowed: guard.promotionAllowed,
    syntheticProfileCount: calib.syntheticStressBench.profileCount,
    syntheticBenchTag: calib.syntheticStressBench.tag,
    syntheticCountsTowardCpuLive: calib.syntheticStressBench.countsTowardCpuLiveValidation,
    retainedVerticalsCount: domains.retainedVerticalsCount,
    deletedVerticalsCount: domains.deletedVerticalsCount,
    frontPageOwner: domains.frontPageOwner,
    held: m293Held && m294Held && m295Held && m296Held,
  };

  // ---- M297 ----
  const studio = buildMultiscaleChipStudioSnapshot();
  const studioSeal = verifyMultiscaleStudioSeal(studio).verified;
  const m297Route = await inspectRoute(
    M297_ROUTE,
    M297_ROUTE_FILE,
    M297Route as unknown as Record<string, unknown>,
    (req) => M297Route.GET(req),
    (body) => {
      if (body === null || typeof body !== "object") return false;
      const rec = body as Record<string, unknown>;
      return rec.milestone === "M297" && rec.multiscaleStudioManifestSha256 === studio.multiscaleStudioManifestSha256;
    },
  );
  const m297Held =
    studioSeal &&
    studio.allUpstreamAnchorsVerified &&
    studio.route === M297_ROUTE &&
    studio.liveCustomerSubstrate === "CPU_LIVE" &&
    studio.physicalBoardStatus === "needs real board" &&
    m297Route.held;
  heldBy.M297 = m297Held;
  digestBy.M297 = studio.multiscaleStudioManifestSha256;
  sealBy.M297 = studioSeal;
  modeBy.M297 = "LIVE_ROUTE_HANDLER_VERIFIED";
  note("M297", "GET " + M297_ROUTE + " -> " + String(m297Route.defaultStatus) + " cache-control=" + String(m297Route.defaultCacheControl) + " exports=" + m297Route.moduleKeys.join(","));

  // ---- M298 ----
  const vm = buildComputeProductViewModel();
  const vmSeal = verifyComputeProductViewModelSeal(vm).valid;
  const vmPass1Match = vm.proofDrawer.allDigestsMatchExpected && vm.proofDrawer.pass1Digests.length === 9 && vm.proofDrawer.pass1Digests.every((d) => d.matchesExpected);
  const m298Held = vmSeal && vmPass1Match && vm.milestone === "M298";
  heldBy.M298 = m298Held;
  digestBy.M298 = vm.productViewModelManifestSha256;
  sealBy.M298 = vmSeal;
  modeBy.M298 = "LIVE_BUILD_SEAL_VERIFIED";
  note("M298", "view-model seal=" + String(vmSeal) + " pass1DigestsMatch=" + String(vmPass1Match));

  // ---- M305 (built before component checks so the live payload feeds the shell) ----
  const api = buildComputeProductStudioApiResponse();
  const apiSeal = verifyComputeProductStudioApiSeal(api);
  const m305Route = await inspectRoute(
    M305_ROUTE,
    M305_ROUTE_FILE,
    M305Route as unknown as Record<string, unknown>,
    (req) => M305Route.GET(req),
    (body) => {
      if (body === null || typeof body !== "object") return false;
      const rec = body as Record<string, unknown>;
      return rec.milestone === "M305" && normalizeStudioPayload(rec.studioPayload).valid;
    },
  );
  const liveStudioPayloadValid = normalizeStudioPayload(api.studioPayload).valid;
  const m305Held = apiSeal.verified && api.allUpstreamAnchorsVerified && api.cpuLiveReconciliation.reconciles && liveStudioPayloadValid && m305Route.held;
  heldBy.M305 = m305Held;
  digestBy.M305 = api.productStudioApiManifestSha256;
  sealBy.M305 = apiSeal.verified;
  modeBy.M305 = "LIVE_ROUTE_HANDLER_VERIFIED";
  note("M305", "GET " + M305_ROUTE + " -> " + String(m305Route.defaultStatus) + " cache-control=" + String(m305Route.defaultCacheControl) + " exports=" + m305Route.moduleKeys.join(",") + " studioPayload normalized=" + String(liveStudioPayloadValid));

  // ---- M299-M304 components ----
  const componentBrowserSafety: Record<string, boolean> = {};
  for (const [m, rel] of Object.entries(PASS2_COMPONENT_FILES)) {
    componentBrowserSafety[m] = existsSync(path.join(ROOT, rel)) && isBrowserSafeClientComponent(readRepoFile(rel));
  }
  const studioPayload = api.studioPayload as unknown as ComputeProductStudioPayload;
  const tabHtml: Record<string, string> = {};
  const toggleCountByTab: Record<string, number> = {};
  const footerCountByTab: Record<string, number> = {};
  for (const tab of STUDIO_TABS as readonly StudioTabId[]) {
    const html = renderToStaticMarkup(createElement(ComputeProductStudio, { payload: studioPayload, initialTab: tab }));
    tabHtml[tab] = html;
    const toggleButtons = (html.match(/<button[^>]*data-m304-virtual-silicon-toggle[^>]*>/g) ?? []).length;
    const visibleInnerToggles = (html.match(/<button[^>]*data-m299-virtual-silicon-toggle[^>]*>/g) ?? []).length;
    toggleCountByTab[tab] = toggleButtons + (tab === "value" ? 0 : visibleInnerToggles);
    footerCountByTab[tab] = countOccurrences(decode(html), M307_HONESTY_FOOTER);
  }
  const singleToggle = STUDIO_TABS.every((t) => toggleCountByTab[t] === 1);
  const singleFooter = STUDIO_TABS.every((t) => footerCountByTab[t] === 1);
  const tabsRenderChildren =
    tabHtml.value.includes("data-m299-workload-value-flow") &&
    tabHtml.topology.includes("data-m300-multiscale-topology-view") &&
    tabHtml.opportunity.includes("data-m301-opportunity-field-view") &&
    tabHtml.proof.includes("data-m302-acceptance-proof-view") &&
    tabHtml.proof.includes("data-m303-vertical-bridge-strip");

  const invalidPayloads: readonly unknown[] = [
    null,
    undefined,
    "text",
    {},
    { ...api.studioPayload, workloads: [] },
    { ...api.studioPayload, honesty: { ...api.studioPayload.honesty, canOverrideCpuGate: true } },
    { ...api.studioPayload, honesty: { ...api.studioPayload.honesty, virtualSiliconStatus: "CPU_LIVE" } },
    { ...api.studioPayload, verticals: [] },
  ];
  const invalidRejected = invalidPayloads.filter((p) => !normalizeStudioPayload(p).valid).length;

  const normalizeContractHeld = liveStudioPayloadValid && invalidRejected === invalidPayloads.length;
  const shellHeld = tabsRenderChildren && singleToggle && singleFooter && componentBrowserSafety.M304 === true;

  for (const m of ["M299", "M300", "M301", "M302", "M303", "M304"] as const) {
    const rel = PASS2_COMPONENT_FILES[m];
    const src = existsSync(path.join(ROOT, rel)) ? readRepoFile(rel) : "";
    digestBy[m] = sha256Hex(src);
    sealBy[m] = null;
    modeBy[m] = "SOURCE_CONTRACT_AND_SSR_VERIFIED";
    const marker =
      m === "M299" ? "M299_CONTRACT" : m === "M300" ? "M300" : m === "M301" ? "M301" : m === "M302" ? "M302_CONTRACT" : m === "M303" ? "M303" : "M304_CONTRACT";
    heldBy[m] = componentBrowserSafety[m] === true && src.includes(marker) && normalizeContractHeld && shellHeld;
    note(m, rel + " present, browser-safe use-client=" + String(componentBrowserSafety[m]) + ", source sha256 recorded");
  }
  note("M304", "normalizeStudioPayload live valid=" + String(liveStudioPayloadValid) + " invalid rejected=" + String(invalidRejected) + "/" + String(invalidPayloads.length) + " singleToggle=" + String(singleToggle) + " singleFooter=" + String(singleFooter));

  const productStudio: M307ProductStudioInvariants = {
    viewModelSealValid: vmSeal,
    viewModelDigest: vm.productViewModelManifestSha256,
    viewModelPass1DigestsMatch: vmPass1Match,
    liveStudioPayloadValid,
    invalidPayloadsRejected: invalidRejected,
    invalidPayloadsTried: invalidPayloads.length,
    renderedTabs: [...STUDIO_TABS],
    virtualSiliconToggleCountByTab: toggleCountByTab,
    honestyFooterCountByTab: footerCountByTab,
    singleVirtualSiliconToggle: singleToggle,
    singleHonestyFooter: singleFooter,
    componentBrowserSafety,
    held: m298Held && normalizeContractHeld && shellHeld && ["M299", "M300", "M301", "M302", "M303"].every((m) => heldBy[m]),
  };

  // ---- M306 ----
  const pageSrc = readRepoFile(WORKBENCH_PAGE);
  const mountSrc = readRepoFile(PASS2_COMPONENT_FILES.M306);
  const mountPresent = pageSrc.includes("<ComputeProductWorkbenchMount />");
  const mountImportPresent = pageSrc.includes('import ComputeProductWorkbenchMount from "@/components/product-studio/ComputeProductWorkbenchMount";');
  const panelsPresent = WORKBENCH_EXISTING_PANELS.filter((p) => pageSrc.includes(p));
  const bannerIdx = pageSrc.indexOf("<ComputeSiliconCockpitBanner />");
  const mountIdx = pageSrc.indexOf("<ComputeProductWorkbenchMount />");
  const bannerAhead = bannerIdx >= 0 && mountIdx > bannerIdx;
  const loadingHtml = renderToStaticMarkup(createElement(ComputeProductWorkbenchMount));
  const errorHtml = renderToStaticMarkup(
    createElement(ComputeProductWorkbenchMountFrame, { payload: null, loading: false, errorMessage: PRODUCT_STUDIO_UNAVAILABLE_MESSAGE }),
  );
  const loadingStripped = visibleText(loadingHtml).split(M307_HONESTY_FOOTER).join(" ");
  const errorStripped = visibleText(errorHtml).split(M307_HONESTY_FOOTER).join(" ");
  const loadingHasNoNumbers = !/\d/.test(loadingStripped) && countOccurrences(visibleText(loadingHtml), M307_HONESTY_FOOTER) === 1;
  const errorHasNoNumbers =
    !/\d/.test(errorStripped) &&
    visibleText(errorHtml).includes(PRODUCT_STUDIO_UNAVAILABLE_MESSAGE) &&
    countOccurrences(visibleText(errorHtml), M307_HONESTY_FOOTER) === 1;
  const badReads: ReadonlyArray<readonly [boolean, unknown]> = [
    [false, null],
    [false, { studioPayload: api.studioPayload }],
    [true, "text"],
    [true, { ok: true }],
    [true, { studioPayload: null }],
    [true, { studioPayload: { workloads: [] } }],
  ];
  const badRejected = badReads.filter(([ok, body]) => !readProductStudioApiResponse(ok, body).ok).length;
  const liveApiReadOk = readProductStudioApiResponse(true, api).ok;
  const m306Held =
    mountPresent &&
    mountImportPresent &&
    componentBrowserSafety.M306 === true &&
    panelsPresent.length === WORKBENCH_EXISTING_PANELS.length &&
    bannerAhead &&
    attrOf(loadingHtml, "data-m306-state") === "loading" &&
    attrOf(errorHtml, "data-m306-state") === "error" &&
    loadingHasNoNumbers &&
    errorHasNoNumbers &&
    badRejected === badReads.length &&
    liveApiReadOk;
  heldBy.M306 = m306Held;
  digestBy.M306 = sha256Hex(mountSrc + "\n" + pageSrc);
  sealBy.M306 = null;
  modeBy.M306 = "SOURCE_CONTRACT_AND_SSR_VERIFIED";
  note("M306", "mount=" + String(mountPresent) + " panels=" + String(panelsPresent.length) + "/" + String(WORKBENCH_EXISTING_PANELS.length) + " loadingNoNumbers=" + String(loadingHasNoNumbers) + " errorNoNumbers=" + String(errorHasNoNumbers));

  const workbench: M307WorkbenchIntegration = {
    mountPresent,
    mountImportPresent,
    mountUseClient: componentBrowserSafety.M306 === true,
    existingPanelsPresent: panelsPresent,
    allExistingPanelsRetained: panelsPresent.length === WORKBENCH_EXISTING_PANELS.length,
    computeSiliconBannerAheadOfMount: bannerAhead,
    loadingState: attrOf(loadingHtml, "data-m306-state"),
    errorState: attrOf(errorHtml, "data-m306-state"),
    loadingHasNoNumbers,
    errorHasNoNumbers,
    badResponsesRejected: badRejected,
    badResponsesTried: badReads.length,
    liveApiReadOk,
    held: m306Held,
  };

  const ledger: M307LedgerEntry[] = LEDGER_META.map((meta) => {
    const landed = meta.files.every((f) => isLandedOnMain(f));
    const expected = expectedDigest(meta.milestone);
    const digest = digestBy[meta.milestone] ?? "";
    return {
      milestone: meta.milestone,
      title: meta.title,
      prNumber: meta.prNumber,
      pass: meta.pass,
      files: meta.files,
      landedOnMain: landed,
      status: landed ? ("LANDED_ON_MAIN" as const) : ("NOT_LANDED" as const),
      verificationMode: modeBy[meta.milestone],
      digestSha256: digest,
      expectedDigestSha256: expected,
      digestMatchesExpected: expected === null ? null : digest === expected,
      sealValid: sealBy[meta.milestone] ?? null,
      invariantsHeld: heldBy[meta.milestone] === true,
      invariantNotes: notes[meta.milestone] ?? [],
    };
  });

  const body = {
    contract: M307_CONTRACT,
    milestone: "M307" as const,
    prPosition: M307_PR_POSITION,
    rolloutSequence: "M288-M307" as const,
    rolloutName: M307_ROLLOUT_NAME,
    landedMilestoneCount: 19 as const,
    gateMilestoneCount: 1 as const,
    totalMilestones: 20 as const,
    ledger,
    allLandedOnMain: ledger.length === 19 && ledger.every((e) => e.landedOnMain),
    allInvariantsHeld: ledger.length === 19 && ledger.every((e) => e.invariantsHeld && e.digestMatchesExpected !== false),
    topologyAndConservation,
    opportunityAndSelf,
    couplingReuseCalibrationVerticals,
    productStudio,
    routes: { m297: m297Route, m305: m305Route },
    workbench,
    m292: {
      publishedDigestSha256: M292_PUBLISHED_FAST_AUDIT_CACHE_SHA256,
      anchoredDigestSha256: anchoredM292,
      anchorMatches: m292AnchorMatches,
      contract: M292Cache.M292_CONTRACT,
      exportedContractFunctions: contractFns,
      allContractFunctionsExported,
      coldRecomputeInvoked: false as const,
    },
    honestyBoundary: M307_HONESTY_BOUNDARY,
    honestyFooter: M307_HONESTY_FOOTER,
  };
  return { ...body, m307MultiscaleConvergenceManifestSha256: sha256Hex(canonicalJson(body)) };
}
