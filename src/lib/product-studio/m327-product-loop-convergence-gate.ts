/**
 * M327 - Full-Stack M308-M326 Convergence Gate & Zero-Drift Release Audit.
 * PR 20 of 20 (FINAL) in the M308-M327 sequential additive rollout.
 *
 * Pure, deterministic, read-only convergence gate. Statically live-imports every M308-M326 module
 * that is landed on origin/main and verifies its invariants and manifest digest. Milestones whose
 * PRs are still open (detected from git ls-tree origin/main plus the on-disk checkout) are recorded
 * honestly as PENDING_OPEN_PR and are never imported.
 *
 * Honesty: CPU_LIVE is the sole live customer execution substrate. Virtual Silicon is
 * SIMULATION_ONLY added evidence (evidenceOnly: true, canOverrideCpuGate: false). GPU/TPU
 * NOT_AVAILABLE, 4D-SCP STUB_ONLY, physical chip NOT_ESTABLISHED, acquisition gate
 * LOCKED (0 of 5), customer savings UNMEASURED_UNTIL_CUSTOMER_RUN, physical board
 * "needs real board".
 *
 * Wall-clock timings are never part of the manifest digest.
 */
import { createHash } from "node:crypto";
import { execSync } from "node:child_process";
import { existsSync, readFileSync } from "node:fs";
import path from "node:path";

import {
  buildComputeProductViewModel,
  verifyComputeProductViewModelSeal,
} from "../product-studio/compute-product-view-model";
import {
  classifyCpuLiveGate,
  evaluateAcceptanceReadinessView,
} from "../../components/product-studio/AcceptanceProofView";
import { buildM310CpuLiveBatch1Manifest } from "../multiscale-chip/cpu-live-workload-classes-batch1";
import { buildM311CpuLiveBatch2Manifest } from "../multiscale-chip/cpu-live-workload-classes-batch2";
import { buildM312CustomerRunEvidenceBridgeReport } from "./customer-run-evidence-bridge";
import {
  runM313PolicyDiscovery,
  verifyM313ManifestSeal,
} from "../multiscale-chip/recursive-policy-discovery-engine";
import {
  runM314TransferAdvisor,
  verifyM314ManifestSeal,
} from "../multiscale-chip/cross-workload-transfer-advisor";
import { buildMultiscaleCostCurveEnvelope } from "../multiscale-chip/multiscale-cost-curve-envelope";
import {
  buildM316ArtifactLineageReport,
  verifyM316ArtifactLineageReportSeal,
} from "../multiscale-chip/artifact-lineage-proof-chain";
import {
  buildM317AgentNativeContractReport,
  verifyM317ManifestSeal,
} from "./agent-native-advancement-contract";
import {
  M318_PIPELINE_STAGE_NAMES,
  buildM318CommercialPilotScopingReport,
  verifyPilotScopeContract,
} from "./commercial-pilot-scoping-engine";
import { buildM319AcceptanceDossierReport } from "./verifiable-acceptance-dossier-exporter";
import {
  buildM320VerticalReuseBridgesReport,
  verifyM320Seal,
} from "./vertical-reuse-bridges";
import {
  M321_ROUTE,
  buildAgentNativeProductStudioSnapshot,
  verifyAgentNativeProductStudioSeal,
} from "./agent-native-product-studio-snapshot";
import * as M321Route from "../../app/api/v1/orchestrator/agent-native-product-studio/route";
import { buildM322PipelineConversionTelemetryReport } from "./pipeline-conversion-telemetry";

export const M327_MILESTONE = "M327" as const;
export const M327_CONTRACT = "aethel.product-studio.m327-product-loop-convergence-gate/1" as const;
export const M327_PR_POSITION = "PR 20 of 20" as const;
export const M327_SEQUENCE = "M308-M327" as const;
export const M327_ACCEPTANCE_CRITERION =
  "demonstrate repeatable, independently verified net compute improvement" as const;

export const M327_HONESTY_FOOTER =
  'CPU is the sole live customer execution substrate · GPU/TPU NOT_AVAILABLE · Virtual Silicon SIMULATION_ONLY · 4D-SCP STUB_ONLY · Physical chip NOT_ESTABLISHED · Acquisition gate LOCKED (0 of 5) · Physical board remains "needs real board".' as const;

export const ROOT = path.resolve(__dirname, "..", "..", "..");

export const M327_GATE_FILE = "src/lib/product-studio/m327-product-loop-convergence-gate.ts" as const;
export const M327_CHECK_FILE = "scripts/check-m327-product-loop-convergence-gate.ts" as const;
export const M327_NEW_FILES: readonly string[] = Object.freeze([M327_GATE_FILE, M327_CHECK_FILE]);

export const CI_WORKFLOW_FILE = ".github/workflows/ci.yml" as const;
export const WORKBENCH_PAGE = "src/app/workbench/page.tsx" as const;
export const M321_ROUTE_FILE = "src/app/api/v1/orchestrator/agent-native-product-studio/route.ts" as const;
export const ACCEPTANCE_PROOF_VIEW_FILE = "src/components/product-studio/AcceptanceProofView.tsx" as const;

export interface M327HonestyBoundary {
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

export const M327_HONESTY_BOUNDARY: M327HonestyBoundary = Object.freeze({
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

export type M327MilestoneId =
  | "M308" | "M309" | "M310" | "M311" | "M312"
  | "M313" | "M314" | "M315" | "M316" | "M317"
  | "M318" | "M319" | "M320" | "M321" | "M322"
  | "M323" | "M324" | "M325" | "M326";

export type M327Pass = "PASS_1" | "PASS_2" | "PASS_3" | "PASS_4";

export type M327LedgerStatus = "LANDED_ON_MAIN" | "PENDING_OPEN_PR" | "PENDING_OPEN_PR_336";

export interface M327LedgerEntry {
  readonly milestone: M327MilestoneId;
  readonly title: string;
  readonly prNumber: number;
  readonly pass: M327Pass;
  readonly files: readonly string[];
  readonly presentOnDisk: boolean;
  readonly trackedOnOriginMain: boolean;
  readonly landedOnMain: boolean;
  readonly status: M327LedgerStatus;
  readonly liveImported: boolean;
  readonly verificationMode:
    | "LIVE_BUILD_VERIFIED"
    | "LIVE_SOURCE_AND_BEHAVIOR_VERIFIED"
    | "LIVE_ROUTE_HANDLER_VERIFIED"
    | "CI_WORKFLOW_INSPECTED_READ_ONLY"
    | "NOT_IMPORTED_PENDING_OPEN_PR";
  readonly digestSha256: string | null;
  readonly sealValid: boolean | null;
  readonly invariantsHeld: boolean | null;
  readonly invariantNotes: readonly string[];
}

interface MilestoneMeta {
  readonly milestone: M327MilestoneId;
  readonly title: string;
  readonly prNumber: number;
  readonly pass: M327Pass;
  readonly files: readonly string[];
}

export const M327_MILESTONE_META: readonly MilestoneMeta[] = Object.freeze([
  { milestone: "M308", title: "Fail-closed CPU_LIVE acceptance gate", prNumber: 327, pass: "PASS_1", files: [ACCEPTANCE_PROOF_VIEW_FILE, "src/lib/product-studio/compute-product-view-model.ts", "scripts/check-m308-fail-closed-acceptance-gate.ts"] },
  { milestone: "M309", title: "CI regression lock-in for M307/M308 gates", prNumber: 336, pass: "PASS_1", files: [CI_WORKFLOW_FILE] },
  { milestone: "M310", title: "Real CPU_LIVE workload classes 5-8", prNumber: 328, pass: "PASS_1", files: ["src/lib/multiscale-chip/cpu-live-workload-classes-batch1.ts"] },
  { milestone: "M311", title: "Real CPU_LIVE workload classes 9-12 and 12-class LOO-CV gate", prNumber: 329, pass: "PASS_1", files: ["src/lib/multiscale-chip/cpu-live-workload-classes-batch2.ts"] },
  { milestone: "M312", title: "Customer-run CPU_LIVE evidence ingestion bridge", prNumber: 330, pass: "PASS_1", files: ["src/lib/product-studio/customer-run-evidence-bridge.ts"] },
  { milestone: "M313", title: "Open-ended recursive self() policy discovery engine", prNumber: 331, pass: "PASS_2", files: ["src/lib/multiscale-chip/recursive-policy-discovery-engine.ts"] },
  { milestone: "M314", title: "Cross-workload structural transfer advisor", prNumber: 332, pass: "PASS_2", files: ["src/lib/multiscale-chip/cross-workload-transfer-advisor.ts"] },
  { milestone: "M315", title: "Multiscale cost-curve envelope and bottleneck sensitivity", prNumber: 333, pass: "PASS_2", files: ["src/lib/multiscale-chip/multiscale-cost-curve-envelope.ts"] },
  { milestone: "M316", title: "Artifact lineage and cryptographic proof chain", prNumber: 334, pass: "PASS_2", files: ["src/lib/multiscale-chip/artifact-lineage-proof-chain.ts"] },
  { milestone: "M317", title: "Agent-native recursive advancement contract", prNumber: 335, pass: "PASS_2", files: ["src/lib/product-studio/agent-native-advancement-contract.ts"] },
  { milestone: "M318", title: "Commercial pilot scoping and acceptance criteria engine", prNumber: 337, pass: "PASS_3", files: ["src/lib/product-studio/commercial-pilot-scoping-engine.ts"] },
  { milestone: "M319", title: "Verifiable acceptance dossier exporter", prNumber: 338, pass: "PASS_3", files: ["src/lib/product-studio/verifiable-acceptance-dossier-exporter.ts"] },
  { milestone: "M320", title: "Vertical reuse bridges for Stage 2 and Stage 3", prNumber: 339, pass: "PASS_3", files: ["src/lib/product-studio/vertical-reuse-bridges.ts"] },
  { milestone: "M321", title: "Unified agent-native Product Studio API", prNumber: 340, pass: "PASS_3", files: ["src/lib/product-studio/agent-native-product-studio-snapshot.ts", M321_ROUTE_FILE] },
  { milestone: "M322", title: "End-to-end commercial pipeline conversion telemetry", prNumber: 341, pass: "PASS_3", files: ["src/lib/product-studio/pipeline-conversion-telemetry.ts"] },
  { milestone: "M323", title: "Calibration and evidence studio panel", prNumber: 342, pass: "PASS_4", files: ["src/components/product-studio/CalibrationEvidenceStudioPanel.tsx"] },
  { milestone: "M324", title: "Recursive self() frontier and proof lineage explorer panel", prNumber: 343, pass: "PASS_4", files: ["src/components/product-studio/RecursiveFrontierLineagePanel.tsx"] },
  { milestone: "M325", title: "Pilot acceptance and verifiable dossier studio panel", prNumber: 344, pass: "PASS_4", files: ["src/components/product-studio/PilotAcceptanceDossierPanel.tsx"] },
  { milestone: "M326", title: "Additive /workbench end-to-end product loop integration", prNumber: 345, pass: "PASS_4", files: ["src/components/product-studio/AgentNativeProductLoopMount.tsx", WORKBENCH_PAGE] },
] as const);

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

export function presentOnDisk(rel: string): boolean {
  return existsSync(path.join(ROOT, rel));
}

export function trackedOnOriginMain(rel: string): boolean {
  try {
    return execSync("git ls-tree -r --name-only origin/main -- " + JSON.stringify(rel), { cwd: ROOT, encoding: "utf8", stdio: ["ignore", "pipe", "ignore"] }).trim() !== "";
  } catch {
    return false;
  }
}

function round6(x: number): number {
  return Math.round(x * 1e6) / 1e6;
}

function isRecord(v: unknown): v is Record<string, unknown> {
  return v !== null && typeof v === "object" && !Array.isArray(v);
}

// ---------------------------------------------------------------------------
// Report sections
// ---------------------------------------------------------------------------

export interface M327CpuLiveGateInvariant {
  readonly acceptanceProofViewStrictTrueOnly: boolean;
  readonly acceptanceProofViewLooseNotFalseAbsent: boolean;
  readonly classifyTrue: string;
  readonly classifyFalse: string;
  readonly classifyOmitted: string;
  readonly classifyNonBoolean: string;
  readonly omittedFailsClosed: boolean;
  readonly falseFailsClosed: boolean;
  readonly nonBooleanFailsClosed: boolean;
  readonly virtualSiliconNeverOverridesMissingOrFailedGate: boolean;
  readonly m298CpuLiveGatePassed: boolean;
  readonly m298CpuLiveGateCheckCount: number;
  readonly m298CpuLiveGateChecksAllTrue: boolean;
  readonly m298CpuLiveGateChecks: Readonly<Record<string, boolean>>;
  readonly m298ViewModelSealValid: boolean;
  readonly m298ViewModelManifestSha256: string;
  readonly held: boolean;
}

export interface M327CalibrationInvariant {
  readonly m310CombinedRealCpuLiveClassCount: number;
  readonly m310ManifestSha256: string;
  readonly m311SourceMode: string;
  readonly realCpuLiveClassCount: number;
  readonly minRequiredCpuLiveClasses: number;
  readonly deficitClassesNeeded: number;
  readonly classCountLabel: string;
  readonly smallSampleGuardPassed: boolean;
  readonly looCvCriteriaPassed: boolean;
  readonly holdoutCriteriaPassed: boolean;
  readonly validationStatus: string;
  readonly promotionAllowed: boolean;
  readonly looCvMaxFoldResidualPct: number;
  readonly looCvLargestFoldResidualClassId: string;
  readonly maxLooFoldResidualBoundPct: number;
  readonly holdoutRmsePct: number;
  readonly syntheticProfilesCountedTowardCpuLive: number;
  readonly allTwelveClassIdsDistinct: boolean;
  readonly allNewClassesCpuLive: boolean;
  readonly allNewClassesExactParity: boolean;
  readonly m311ManifestSha256: string;
  readonly held: boolean;
}

export interface M327CustomerEvidenceInvariant {
  readonly acceptanceCriterion: string;
  readonly acceptanceCriterionVerbatim: boolean;
  readonly realCustomerRunCount: number;
  readonly platformDefaultCustomerSavingsStatus: string;
  readonly selfTestAllPassed: boolean;
  readonly m312ManifestSha256: string;
  readonly held: boolean;
}

export interface M327RecursiveFrontierInvariant {
  readonly trajectoryLabels: readonly string[];
  readonly trajectoryVc: readonly number[];
  readonly strictlyMonotoneAcceptedChain: boolean;
  readonly allTrajectoryStepsCpuLiveWithParity: boolean;
  readonly rollbackProbeCount: number;
  readonly rollbackProbesRolledBack: number;
  readonly rollbackVerified: boolean;
  readonly noExternalCeilingAssumed: boolean;
  readonly unexploredNeighborhoodCount: number;
  readonly sealValid: boolean;
  readonly m313ManifestSha256: string;
  readonly held: boolean;
}

export interface M327TransferInvariant {
  readonly libraryDescriptorCount: number;
  readonly requiresTargetCpuLiveReverification: boolean;
  readonly autoPromoteAllowed: boolean;
  readonly positiveTransferDecision: string;
  readonly positiveTransferPromoted: boolean;
  readonly negativeTransferDecision: string;
  readonly negativeTransferRejected: boolean;
  readonly unverifiedPromotionDecision: string;
  readonly virtualSiliconOverrideDecision: string;
  readonly sealValid: boolean;
  readonly m314ManifestSha256: string;
  readonly held: boolean;
}

export interface M327CostCurveInvariant {
  readonly cellSubstrate: string;
  readonly cellScales: readonly number[];
  readonly cellAllExactOutputParity: boolean;
  readonly clusterProjectionSubstrate: string;
  readonly globalProjectionSubstrate: string;
  readonly projectionsEvidenceOnly: boolean;
  readonly projectionsCanOverrideCpuGate: boolean;
  readonly sixTermCount: number;
  readonly maxConservationResidual: number;
  readonly allConserved: boolean;
  readonly maxEulerIdentityResidual: number;
  readonly allEulerIdentitiesHeld: boolean;
  readonly m315ManifestSha256: string;
  readonly held: boolean;
}

export interface M327LineageInvariant {
  readonly linkCount: number;
  readonly verificationValid: boolean;
  readonly merkleRootSha256: string;
  readonly recomputedMerkleRootSha256: string;
  readonly tamperProbeCount: number;
  readonly allTamperProbesFailedClosed: boolean;
  readonly sealValid: boolean;
  readonly m316ManifestSha256: string;
  readonly held: boolean;
}

export interface M327AgentNativeInvariant {
  readonly stageOrder: readonly string[];
  readonly completedFourStageLoop: boolean;
  readonly cpuLiveVerificationSubstrate: string;
  readonly cpuLiveExactOutputParity: boolean;
  readonly monotoneVcGain: boolean;
  readonly adversarialProbeCount: number;
  readonly adversarialProbesRejected: number;
  readonly allAdversarialProbesRejectedFailClosed: boolean;
  readonly sealValid: boolean;
  readonly m317ManifestSha256: string;
  readonly held: boolean;
}

export interface M327PilotScopingInvariant {
  readonly acceptanceCriterionVerbatim: boolean;
  readonly referencePilotStages: readonly number[];
  readonly referencePilotsAllAcceptedOnCpuLive: boolean;
  readonly referencePilotContractsVerified: boolean;
  readonly pipelineStageNames: readonly string[];
  readonly virtualSiliconAllowedStages: readonly string[];
  readonly virtualSiliconOnlyOnProofAndAcceptance: boolean;
  readonly adversarialAllRejected: boolean;
  readonly readinessSelfTestsAllPassed: boolean;
  readonly realCustomerRunCount: number;
  readonly customerSavingsStatus: string;
  readonly m318ManifestSha256: string;
  readonly held: boolean;
}

export interface M327DossierInvariant {
  readonly dossierSealWithoutVirtualSiliconSha256: string;
  readonly dossierSealWithVirtualSiliconSha256: string;
  readonly sealWithoutVirtualSiliconValid: boolean;
  readonly sealWithVirtualSiliconValid: boolean;
  readonly sealsDistinct: boolean;
  readonly cpuLiveGatePassed: boolean;
  readonly tamperProbeCount: number;
  readonly allTamperProbesRejected: boolean;
  readonly realCustomerRunCount: number;
  readonly m319ManifestSha256: string;
  readonly held: boolean;
}

export interface M327VerticalInvariant {
  readonly frontPageOwner: string;
  readonly soleFrontPageOwnerIsComputeSilicon: boolean;
  readonly retainedVerticalCount: number;
  readonly deletedVerticalCount: number;
  readonly allProbesPassed: boolean;
  readonly sealValid: boolean;
  readonly m320ManifestSha256: string;
  readonly held: boolean;
}

export interface M327StudioApiInvariant {
  readonly route: string;
  readonly exportNames: readonly string[];
  readonly moduleKeys: readonly string[];
  readonly runtime: string;
  readonly dynamic: string;
  readonly defaultStatus: number;
  readonly defaultCacheControl: string | null;
  readonly invalidStatus: number;
  readonly invalidCacheControl: string | null;
  readonly snapshotSealValid: boolean;
  readonly snapshotCpuLiveGatePassed: boolean;
  readonly snapshotGateCheckCount: number;
  readonly m321ManifestSha256: string;
  readonly held: boolean;
}

export interface M327PipelineInvariant {
  readonly stageIds: readonly string[];
  readonly stageCount: number;
  readonly virtualSiliconAllowedStageIds: readonly string[];
  readonly virtualSiliconOnlyOnProofAndAcceptance: boolean;
  readonly realCustomerRunCount: number;
  readonly paidConversionCount: number;
  readonly customerSavingsStatus: string;
  readonly commercialBlockerIds: readonly string[];
  readonly selfTestVisitedAllSevenStagesInOrder: boolean;
  readonly adversarialAllRejected: boolean;
  readonly supplementaryAllRejected: boolean;
  readonly m322ManifestSha256: string;
  readonly held: boolean;
}

export interface M327Pass4PanelAudit {
  readonly milestone: M327MilestoneId;
  readonly prNumber: number;
  readonly files: readonly string[];
  readonly presentOnDisk: boolean;
  readonly trackedOnOriginMain: boolean;
  readonly status: "LANDED_ON_MAIN" | "PENDING_OPEN_PR";
  readonly useClientDirective: boolean | null;
  readonly importSpecifiers: readonly string[];
  readonly nodeImportsAbsent: boolean | null;
  readonly reactOnlyImports: boolean | null;
  readonly workbenchMountReferenced: boolean | null;
  readonly verified: boolean | null;
}

export interface M327CiLockinAudit {
  readonly workflowFile: string;
  readonly wiresM307Gate: boolean;
  readonly wiresM308Gate: boolean;
  readonly status: "LANDED_ON_MAIN" | "PENDING_OPEN_PR_336";
  readonly prNumber: 336;
}

export interface M327ProductLoopConvergenceReport {
  readonly contract: typeof M327_CONTRACT;
  readonly milestone: "M327";
  readonly prPosition: typeof M327_PR_POSITION;
  readonly rolloutSequence: typeof M327_SEQUENCE;
  readonly acceptanceCriterion: typeof M327_ACCEPTANCE_CRITERION;
  readonly auditedMilestoneCount: number;
  readonly landedMilestoneCount: number;
  readonly pendingOpenPrMilestoneCount: number;
  readonly landedMilestones: readonly M327MilestoneId[];
  readonly pendingOpenPrMilestones: readonly M327MilestoneId[];
  readonly ledger: readonly M327LedgerEntry[];
  readonly allLandedInvariantsHeld: boolean;
  readonly zeroFabricatedLandedClaims: boolean;
  readonly cpuLiveGate: M327CpuLiveGateInvariant;
  readonly ciLockin: M327CiLockinAudit;
  readonly calibration: M327CalibrationInvariant;
  readonly customerEvidence: M327CustomerEvidenceInvariant;
  readonly recursiveFrontier: M327RecursiveFrontierInvariant;
  readonly transfer: M327TransferInvariant;
  readonly costCurve: M327CostCurveInvariant;
  readonly lineage: M327LineageInvariant;
  readonly agentNative: M327AgentNativeInvariant;
  readonly pilotScoping: M327PilotScopingInvariant;
  readonly dossier: M327DossierInvariant;
  readonly verticals: M327VerticalInvariant;
  readonly studioApi: M327StudioApiInvariant;
  readonly pipeline: M327PipelineInvariant;
  readonly pass4Panels: readonly M327Pass4PanelAudit[];
  readonly honestyBoundary: M327HonestyBoundary;
  readonly honestyFooter: typeof M327_HONESTY_FOOTER;
  readonly m327ProductLoopConvergenceManifestSha256: string;
}

// ---------------------------------------------------------------------------
// Pass 4 source audit (read-only; never imports unmerged components)
// ---------------------------------------------------------------------------

function importSpecifiersOf(src: string): string[] {
  const out: string[] = [];
  const re = /(?:^|\n)\s*(?:import|export)\b[^;]*?\bfrom\s*["']([^"']+)["']|(?:^|\n)\s*import\s*["']([^"']+)["']|\bimport\(\s*["']([^"']+)["']\s*\)|\brequire\(\s*["']([^"']+)["']\s*\)/g;
  let m: RegExpExecArray | null = re.exec(src);
  while (m !== null) {
    const spec = m[1] ?? m[2] ?? m[3] ?? m[4];
    if (typeof spec === "string") out.push(spec);
    m = re.exec(src);
  }
  return out;
}

function hasUseClient(src: string): boolean {
  const head = src.replace(/^\uFEFF/, "").split("\n").map((l) => l.trim()).filter((l) => l.length > 0 && !l.startsWith("//"));
  const first = head[0] ?? "";
  return first === '"use client";' || first === "'use client';" || first === '"use client"' || first === "'use client'";
}

function auditPass4(meta: MilestoneMeta): M327Pass4PanelAudit {
  const componentFile = meta.files[0];
  const onDisk = meta.files.every((f) => presentOnDisk(f)) && presentOnDisk(componentFile);
  const onMain = meta.files.every((f) => f === WORKBENCH_PAGE || trackedOnOriginMain(f)) && trackedOnOriginMain(componentFile);
  const landed = onDisk && onMain;
  if (!landed) {
    return {
      milestone: meta.milestone,
      prNumber: meta.prNumber,
      files: meta.files,
      presentOnDisk: onDisk,
      trackedOnOriginMain: onMain,
      status: "PENDING_OPEN_PR",
      useClientDirective: null,
      importSpecifiers: [],
      nodeImportsAbsent: null,
      reactOnlyImports: null,
      workbenchMountReferenced: null,
      verified: null,
    };
  }
  const src = readRepoFile(componentFile);
  const specs = importSpecifiersOf(src);
  const nodeAbsent = !specs.some((s) => s.startsWith("node:")) && !/\bfrom\s+["'](fs|path|crypto|child_process)["']/.test(src);
  const reactOnly = specs.every((s) => s === "react" || s.startsWith("react/") || s.startsWith("@/") || s.startsWith("./") || s.startsWith("../"));
  const useClient = hasUseClient(src);
  let mountRef: boolean | null = null;
  if (meta.milestone === "M326") {
    mountRef = presentOnDisk(WORKBENCH_PAGE) && /AgentNativeProductLoopMount/.test(readRepoFile(WORKBENCH_PAGE));
  }
  const verified = useClient && nodeAbsent && reactOnly && (mountRef === null || mountRef === true);
  return {
    milestone: meta.milestone,
    prNumber: meta.prNumber,
    files: meta.files,
    presentOnDisk: onDisk,
    trackedOnOriginMain: onMain,
    status: "LANDED_ON_MAIN",
    useClientDirective: useClient,
    importSpecifiers: specs,
    nodeImportsAbsent: nodeAbsent,
    reactOnlyImports: reactOnly,
    workbenchMountReferenced: mountRef,
    verified,
  };
}

// ---------------------------------------------------------------------------
// Gate
// ---------------------------------------------------------------------------

export async function buildM327ProductLoopConvergenceReport(): Promise<M327ProductLoopConvergenceReport> {
  const notes: Record<string, string[]> = {};
  const heldBy: Record<string, boolean> = {};
  const digestBy: Record<string, string> = {};
  const sealBy: Record<string, boolean | null> = {};
  const note = (m: string, text: string): void => {
    (notes[m] ??= []).push(text);
  };

  // ---- M308: fail-closed CPU_LIVE acceptance gate ----
  const viewSrc = readRepoFile(ACCEPTANCE_PROOF_VIEW_FILE);
  const strictTrueOnly = /if\s*\(\s*value\s*===\s*true\s*\)\s*return Object\.freeze\(\{\s*passed:\s*true/.test(viewSrc);
  const looseAbsent = !/cpuLiveGatePassed\s*!==\s*false/.test(viewSrc);
  const cTrue = classifyCpuLiveGate(true);
  const cFalse = classifyCpuLiveGate(false);
  const cOmitted = classifyCpuLiveGate(undefined);
  const cNonBool = classifyCpuLiveGate("true");
  const vsCases: unknown[] = [undefined, false, "true", 1, null];
  const vsNeverOverrides = vsCases.every((v) => {
    const r = evaluateAcceptanceReadinessView({ cpuLiveGatePassed: v as boolean | undefined, optionalVirtualSiliconAttached: true });
    return r.cpuLiveGatePassed === false && r.canOverrideCpuGate === false;
  });
  const vm = buildComputeProductViewModel();
  const vmSeal = verifyComputeProductViewModelSeal(vm).valid === true;
  const checks = vm.cpuLiveGateChecks as unknown as Readonly<Record<string, boolean>>;
  const checkKeys = Object.keys(checks);
  const checksAllTrue = checkKeys.length === 7 && checkKeys.every((k) => checks[k] === true);
  const gateHeld =
    strictTrueOnly &&
    looseAbsent &&
    cTrue.passed === true &&
    cFalse.passed === false &&
    cOmitted.passed === false &&
    cOmitted.status === "MISSING" &&
    cNonBool.passed === false &&
    vsNeverOverrides &&
    vm.cpuLiveGatePassed === true &&
    checksAllTrue &&
    vmSeal;
  const cpuLiveGate: M327CpuLiveGateInvariant = {
    acceptanceProofViewStrictTrueOnly: strictTrueOnly,
    acceptanceProofViewLooseNotFalseAbsent: looseAbsent,
    classifyTrue: cTrue.status,
    classifyFalse: cFalse.status,
    classifyOmitted: cOmitted.status,
    classifyNonBoolean: cNonBool.status,
    omittedFailsClosed: cOmitted.passed === false,
    falseFailsClosed: cFalse.passed === false,
    nonBooleanFailsClosed: cNonBool.passed === false,
    virtualSiliconNeverOverridesMissingOrFailedGate: vsNeverOverrides,
    m298CpuLiveGatePassed: vm.cpuLiveGatePassed === true,
    m298CpuLiveGateCheckCount: checkKeys.length,
    m298CpuLiveGateChecksAllTrue: checksAllTrue,
    m298CpuLiveGateChecks: checks,
    m298ViewModelSealValid: vmSeal,
    m298ViewModelManifestSha256: vm.productViewModelManifestSha256,
    held: gateHeld,
  };
  heldBy.M308 = gateHeld;
  digestBy.M308 = vm.productViewModelManifestSha256;
  sealBy.M308 = vmSeal;
  note("M308", "strictTrueOnly=" + String(strictTrueOnly) + " omitted=" + cOmitted.status + " checks=" + String(checkKeys.length) + " vsNeverOverrides=" + String(vsNeverOverrides));

  // ---- M309: CI workflow lock-in (read-only inspection) ----
  const ciSrc = presentOnDisk(CI_WORKFLOW_FILE) ? readRepoFile(CI_WORKFLOW_FILE) : "";
  const wiresM307 = /check-m307-multiscale-convergence-gate/.test(ciSrc);
  const wiresM308 = /check-m308-fail-closed-acceptance-gate/.test(ciSrc);
  const ciLanded = wiresM307 && wiresM308;
  const ciLockin: M327CiLockinAudit = {
    workflowFile: CI_WORKFLOW_FILE,
    wiresM307Gate: wiresM307,
    wiresM308Gate: wiresM308,
    status: ciLanded ? "LANDED_ON_MAIN" : "PENDING_OPEN_PR_336",
    prNumber: 336,
  };

  // ---- M310 + M311: 12-class CPU_LIVE calibration corpus ----
  const m310 = buildM310CpuLiveBatch1Manifest();
  const m310Held =
    m310.combinedRealCpuLiveClassCount === 8 &&
    m310.allClassesCpuLive &&
    m310.allClassesExactParity &&
    m310.m310CpuLiveBatch1ManifestSha256.length === 64;
  heldBy.M310 = m310Held;
  digestBy.M310 = m310.m310CpuLiveBatch1ManifestSha256;
  sealBy.M310 = null;
  note("M310", "combinedRealCpuLiveClassCount=" + String(m310.combinedRealCpuLiveClassCount) + " allExactParity=" + String(m310.allClassesExactParity));

  const m311 = await buildM311CpuLiveBatch2Manifest();
  const guard = m311.combined12ClassGuard;
  const cal = m311.calibration;
  const m311Held =
    guard.realCpuLiveClassCount === 12 &&
    guard.deficitClassesNeeded === 0 &&
    guard.smallSampleGuardPassed === true &&
    guard.validationStatus === "LOO_CV_CRITERIA_NOT_PASSED_BLOCKED" &&
    guard.looCvCriteriaPassed === false &&
    guard.promotionAllowed === false &&
    guard.syntheticProfilesCountedTowardCpuLive === 0 &&
    cal.holdoutCriteriaPassed === true &&
    cal.looCv.largestFoldResidualClassId === "cpu_live_streaming_rle_delta_codec" &&
    cal.looCv.maxFoldResidualPct > cal.thresholds.maxLooFoldResidualPct &&
    m311.allTwelveClassIdsDistinct &&
    m311.allClassesCpuLive &&
    m311.allClassesExactParity &&
    m311.m310.m310SourceMode === "LIVE_ON_MAIN" &&
    m311.m310.m310ObservedManifestSha256 === m310.m310CpuLiveBatch1ManifestSha256;
  const calibration: M327CalibrationInvariant = {
    m310CombinedRealCpuLiveClassCount: m310.combinedRealCpuLiveClassCount,
    m310ManifestSha256: m310.m310CpuLiveBatch1ManifestSha256,
    m311SourceMode: m311.m310.m310SourceMode,
    realCpuLiveClassCount: guard.realCpuLiveClassCount,
    minRequiredCpuLiveClasses: guard.minRequiredCpuLiveClasses,
    deficitClassesNeeded: guard.deficitClassesNeeded,
    classCountLabel: String(guard.realCpuLiveClassCount) + "/" + String(guard.minRequiredCpuLiveClasses),
    smallSampleGuardPassed: guard.smallSampleGuardPassed,
    looCvCriteriaPassed: guard.looCvCriteriaPassed,
    holdoutCriteriaPassed: cal.holdoutCriteriaPassed,
    validationStatus: guard.validationStatus,
    promotionAllowed: guard.promotionAllowed,
    looCvMaxFoldResidualPct: round6(cal.looCv.maxFoldResidualPct),
    looCvLargestFoldResidualClassId: cal.looCv.largestFoldResidualClassId,
    maxLooFoldResidualBoundPct: cal.thresholds.maxLooFoldResidualPct,
    holdoutRmsePct: round6(cal.holdout.rmsePct),
    syntheticProfilesCountedTowardCpuLive: guard.syntheticProfilesCountedTowardCpuLive,
    allTwelveClassIdsDistinct: m311.allTwelveClassIdsDistinct,
    allNewClassesCpuLive: m311.allClassesCpuLive,
    allNewClassesExactParity: m311.allClassesExactParity,
    m311ManifestSha256: m311.m311CpuLiveBatch2ManifestSha256,
    held: m310Held && m311Held,
  };
  heldBy.M311 = m311Held;
  digestBy.M311 = m311.m311CpuLiveBatch2ManifestSha256;
  sealBy.M311 = null;
  note("M311", "classes=" + calibration.classCountLabel + " status=" + guard.validationStatus + " maxFoldResidualPct=" + String(calibration.looCvMaxFoldResidualPct) + " bound=" + String(calibration.maxLooFoldResidualBoundPct) + " holdoutRmsePct=" + String(calibration.holdoutRmsePct));

  // ---- M312 ----
  const m312 = buildM312CustomerRunEvidenceBridgeReport();
  const m312Held =
    m312.realCustomerRunCount === 0 &&
    m312.platformDefaultCustomerSavingsStatus === "UNMEASURED_UNTIL_CUSTOMER_RUN" &&
    m312.acceptanceCriterion === M327_ACCEPTANCE_CRITERION &&
    m312.selfTestAllPassed === true;
  const customerEvidence: M327CustomerEvidenceInvariant = {
    acceptanceCriterion: m312.acceptanceCriterion,
    acceptanceCriterionVerbatim: m312.acceptanceCriterion === M327_ACCEPTANCE_CRITERION,
    realCustomerRunCount: m312.realCustomerRunCount,
    platformDefaultCustomerSavingsStatus: m312.platformDefaultCustomerSavingsStatus,
    selfTestAllPassed: m312.selfTestAllPassed,
    m312ManifestSha256: m312.m312CustomerEvidenceBridgeManifestSha256,
    held: m312Held,
  };
  heldBy.M312 = m312Held;
  digestBy.M312 = m312.m312CustomerEvidenceBridgeManifestSha256;
  sealBy.M312 = null;
  note("M312", "realCustomerRunCount=" + String(m312.realCustomerRunCount) + " status=" + m312.platformDefaultCustomerSavingsStatus);

  // ---- M313 ----
  const m313 = runM313PolicyDiscovery();
  const m313Seal = verifyM313ManifestSeal(m313) === true;
  const labels = [...m313.trajectoryLabels];
  const vcs = m313.trajectory.map((t) => t.vc);
  const monotone = vcs.every((v, i) => i === 0 || v > vcs[i - 1]);
  const trajCpu = m313.trajectory.every((t) => t.substrate === "CPU_LIVE" && t.exactOutputParity === true);
  const rolled = m313.rollbackProbes.filter((p) => p.rolledBack === true).length;
  const m313Held =
    JSON.stringify(labels) === JSON.stringify(["S_0", "S_1", "S_2", "S_3", "S_4", "S_5"]) &&
    m313.strictlyMonotoneAcceptedChain === true &&
    monotone &&
    trajCpu &&
    m313.rollbackProbes.length === 3 &&
    rolled === 3 &&
    m313.rollbackVerified === true &&
    m313.openEndedDiscovery.noExternalCeilingAssumed === true &&
    m313.openEndedDiscovery.unexploredNeighborhoodCount === 102 &&
    m313Seal;
  const recursiveFrontier: M327RecursiveFrontierInvariant = {
    trajectoryLabels: labels,
    trajectoryVc: vcs.map(round6),
    strictlyMonotoneAcceptedChain: m313.strictlyMonotoneAcceptedChain && monotone,
    allTrajectoryStepsCpuLiveWithParity: trajCpu,
    rollbackProbeCount: m313.rollbackProbes.length,
    rollbackProbesRolledBack: rolled,
    rollbackVerified: m313.rollbackVerified,
    noExternalCeilingAssumed: m313.openEndedDiscovery.noExternalCeilingAssumed,
    unexploredNeighborhoodCount: m313.openEndedDiscovery.unexploredNeighborhoodCount,
    sealValid: m313Seal,
    m313ManifestSha256: m313.m313PolicyDiscoveryManifestSha256,
    held: m313Held,
  };
  heldBy.M313 = m313Held;
  digestBy.M313 = m313.m313PolicyDiscoveryManifestSha256;
  sealBy.M313 = m313Seal;
  note("M313", "trajectory=" + labels.join("->") + " rollback=" + String(rolled) + "/" + String(m313.rollbackProbes.length) + " unexplored=" + String(m313.openEndedDiscovery.unexploredNeighborhoodCount));

  // ---- M314 ----
  const m314 = runM314TransferAdvisor();
  const m314Seal = verifyM314ManifestSeal(m314) === true;
  const pos = m314.positiveTransfer.decision;
  const neg = m314.negativeTransferProbe.decision;
  const unv = m314.unverifiedPromotionProbe.decision;
  const vsp = m314.virtualSiliconOverrideProbe.decision;
  const m314Held =
    m314.advice.requiresTargetCpuLiveReverification === true &&
    m314.advice.autoPromoteAllowed === false &&
    m314.libraryDistinctness.descriptorCount === 12 &&
    pos.decision === "PROMOTED_AFTER_CPU_LIVE_REVERIFICATION" &&
    pos.promoted === true &&
    neg.decision === "REJECTED_NEGATIVE_TRANSFER_ROLLBACK" &&
    neg.promoted === false &&
    unv.promoted === false &&
    vsp.promoted === false &&
    m314Seal;
  const transfer: M327TransferInvariant = {
    libraryDescriptorCount: m314.libraryDistinctness.descriptorCount,
    requiresTargetCpuLiveReverification: m314.advice.requiresTargetCpuLiveReverification,
    autoPromoteAllowed: m314.advice.autoPromoteAllowed,
    positiveTransferDecision: pos.decision,
    positiveTransferPromoted: pos.promoted,
    negativeTransferDecision: neg.decision,
    negativeTransferRejected: neg.promoted === false && neg.decision === "REJECTED_NEGATIVE_TRANSFER_ROLLBACK",
    unverifiedPromotionDecision: unv.decision,
    virtualSiliconOverrideDecision: vsp.decision,
    sealValid: m314Seal,
    m314ManifestSha256: m314.m314TransferAdvisorManifestSha256,
    held: m314Held,
  };
  heldBy.M314 = m314Held;
  digestBy.M314 = m314.m314TransferAdvisorManifestSha256;
  sealBy.M314 = m314Seal;
  note("M314", "positive=" + pos.decision + " negative=" + neg.decision + " requiresReverification=" + String(m314.advice.requiresTargetCpuLiveReverification));

  // ---- M315 ----
  const m315 = buildMultiscaleCostCurveEnvelope().snapshot;
  const eulerResiduals: number[] = [
    ...m315.cellScale.elasticitiesByScale.map((e) => e.elasticities.eulerIdentityResidual),
    ...m315.clusterScale.points.map((p) => p.elasticities.eulerIdentityResidual),
    ...m315.globalScale.points.map((p) => p.elasticities.eulerIdentityResidual),
  ];
  const eulerHeld =
    m315.cellScale.elasticitiesByScale.every((e) => e.elasticities.eulerIdentityHeld) &&
    m315.clusterScale.points.every((p) => p.elasticities.eulerIdentityHeld) &&
    m315.globalScale.points.every((p) => p.elasticities.eulerIdentityHeld);
  const maxEuler = eulerResiduals.reduce((a, b) => Math.max(a, Math.abs(b)), 0);
  const sixTermCount = m315.cellScale.points.length > 0 ? Object.keys(m315.cellScale.points[0].optimized.sixTerm).filter((k) => k !== "total").length : 0;
  const m315Held =
    m315.cellScale.substrate === "CPU_LIVE" &&
    m315.cellScale.points.length === 4 &&
    JSON.stringify([...m315.cellScale.scales]) === JSON.stringify([64, 128, 256, 512]) &&
    m315.cellScale.allExactOutputParity === true &&
    m315.cellScale.points.every((p) => p.optimized.executedLiveOnCpu === true && p.baseline.executedLiveOnCpu === true) &&
    m315.clusterScale.projectionSubstrate === "SIMULATION_ONLY" &&
    m315.globalScale.projectionSubstrate === "SIMULATION_ONLY" &&
    m315.clusterScale.evidenceOnly === true &&
    m315.globalScale.evidenceOnly === true &&
    m315.clusterScale.canOverrideCpuGate === false &&
    m315.globalScale.canOverrideCpuGate === false &&
    sixTermCount === 6 &&
    m315.conservation.maxConservationResidual === 0 &&
    m315.conservation.allConserved === true &&
    maxEuler <= 1e-9 &&
    eulerHeld;
  const costCurve: M327CostCurveInvariant = {
    cellSubstrate: m315.cellScale.substrate,
    cellScales: [...m315.cellScale.scales],
    cellAllExactOutputParity: m315.cellScale.allExactOutputParity,
    clusterProjectionSubstrate: m315.clusterScale.projectionSubstrate,
    globalProjectionSubstrate: m315.globalScale.projectionSubstrate,
    projectionsEvidenceOnly: m315.clusterScale.evidenceOnly && m315.globalScale.evidenceOnly,
    projectionsCanOverrideCpuGate: m315.clusterScale.canOverrideCpuGate || m315.globalScale.canOverrideCpuGate,
    sixTermCount,
    maxConservationResidual: m315.conservation.maxConservationResidual,
    allConserved: m315.conservation.allConserved,
    maxEulerIdentityResidual: maxEuler,
    allEulerIdentitiesHeld: eulerHeld,
    m315ManifestSha256: m315.m315CostCurveEnvelopeManifestSha256,
    held: m315Held,
  };
  heldBy.M315 = m315Held;
  digestBy.M315 = m315.m315CostCurveEnvelopeManifestSha256;
  sealBy.M315 = null;
  note("M315", "cellScales=" + m315.cellScale.scales.join(",") + " maxConservationResidual=" + String(m315.conservation.maxConservationResidual) + " maxEulerResidual=" + maxEuler.toExponential(3));

  // ---- M316 ----
  const m316 = buildM316ArtifactLineageReport();
  const m316Seal = verifyM316ArtifactLineageReportSeal(m316) === true;
  const m316Held =
    m316.chain.links.length === 14 &&
    m316.verification.valid === true &&
    m316.verification.linkCount === 14 &&
    m316.merkleRootSha256 === m316.verification.recomputedMerkleRootSha256 &&
    m316.allTamperProbesFailedClosed === true &&
    m316.tamperProbes.length > 0 &&
    m316.tamperProbes.every((p) => p.failedClosed === true) &&
    m316Seal;
  const lineage: M327LineageInvariant = {
    linkCount: m316.chain.links.length,
    verificationValid: m316.verification.valid,
    merkleRootSha256: m316.merkleRootSha256,
    recomputedMerkleRootSha256: m316.verification.recomputedMerkleRootSha256,
    tamperProbeCount: m316.tamperProbes.length,
    allTamperProbesFailedClosed: m316.allTamperProbesFailedClosed,
    sealValid: m316Seal,
    m316ManifestSha256: m316.m316ArtifactLineageManifestSha256,
    held: m316Held,
  };
  heldBy.M316 = m316Held;
  digestBy.M316 = m316.m316ArtifactLineageManifestSha256;
  sealBy.M316 = m316Seal;
  note("M316", "links=" + String(m316.chain.links.length) + " valid=" + String(m316.verification.valid) + " tamperProbes=" + String(m316.tamperProbes.length));

  // ---- M317 ----
  const m317 = buildM317AgentNativeContractReport();
  const m317Seal = verifyM317ManifestSeal(m317) === true;
  const m317Cpu = m317.advancementLoop.cpuLiveVerification;
  const rejected317 = m317.adversarialProbes.filter((p) => p.rejectedFailClosed === true).length;
  const m317Held =
    m317.stageOrder.length === 4 &&
    JSON.stringify([...m317.stageOrder]) === JSON.stringify(["PROPOSED", "SIMULATED_OPTIONAL_VS", "CPU_LIVE_VERIFIED", "CANDIDATE_SUBMITTED"]) &&
    m317.advancementLoop.completedFourStageLoop === true &&
    m317Cpu !== null && m317Cpu.substrate === "CPU_LIVE" &&
    m317Cpu !== null && m317Cpu.exactOutputParity === true &&
    m317.advancementLoop.monotoneVcGain === true &&
    m317.adversarialProbeCount === 6 &&
    rejected317 === 6 &&
    m317.allAdversarialProbesRejectedFailClosed === true &&
    m317Seal;
  const agentNative: M327AgentNativeInvariant = {
    stageOrder: [...m317.stageOrder],
    completedFourStageLoop: m317.advancementLoop.completedFourStageLoop,
    cpuLiveVerificationSubstrate: m317Cpu !== null ? m317Cpu.substrate : "NONE",
    cpuLiveExactOutputParity: m317Cpu !== null && m317Cpu.exactOutputParity === true,
    monotoneVcGain: m317.advancementLoop.monotoneVcGain,
    adversarialProbeCount: m317.adversarialProbeCount,
    adversarialProbesRejected: rejected317,
    allAdversarialProbesRejectedFailClosed: m317.allAdversarialProbesRejectedFailClosed,
    sealValid: m317Seal,
    m317ManifestSha256: m317.m317AgentNativeContractManifestSha256,
    held: m317Held,
  };
  heldBy.M317 = m317Held;
  digestBy.M317 = m317.m317AgentNativeContractManifestSha256;
  sealBy.M317 = m317Seal;
  note("M317", "stages=" + m317.stageOrder.join(">") + " probesRejected=" + String(rejected317) + "/" + String(m317.adversarialProbeCount));

  // ---- M318 ----
  const m318 = buildM318CommercialPilotScopingReport();
  const pilots = m318.referencePilots;
  const pilotContractsOk = pilots.every((p) => p.contract !== undefined && verifyPilotScopeContract(p.contract) === true);
  const stageNames = [...M318_PIPELINE_STAGE_NAMES];
  const vsAllowed = stageNames.filter((s) => s === "Proof" || s === "Acceptance");
  const m318Held =
    m318.acceptanceCriterion === M327_ACCEPTANCE_CRITERION &&
    pilots.length === 3 &&
    JSON.stringify(pilots.map((p) => p.verticalStage)) === JSON.stringify([1, 2, 3]) &&
    pilots.every((p) => p.accepted === true && p.executionSubstrate === "CPU_LIVE") &&
    pilotContractsOk &&
    stageNames.length === 7 &&
    m318.frontPageOwner === "compute-silicon" &&
    m318.adversarialAllRejected === true &&
    m318.readinessSelfTestsAllPassed === true &&
    m318.realCustomerRunCount === 0 &&
    m318.customerSavingsStatus === "UNMEASURED_UNTIL_CUSTOMER_RUN";
  const pilotScoping: M327PilotScopingInvariant = {
    acceptanceCriterionVerbatim: m318.acceptanceCriterion === M327_ACCEPTANCE_CRITERION,
    referencePilotStages: pilots.map((p) => p.verticalStage),
    referencePilotsAllAcceptedOnCpuLive: pilots.every((p) => p.accepted === true && p.executionSubstrate === "CPU_LIVE"),
    referencePilotContractsVerified: pilotContractsOk,
    pipelineStageNames: stageNames,
    virtualSiliconAllowedStages: vsAllowed,
    virtualSiliconOnlyOnProofAndAcceptance: vsAllowed.length === 2,
    adversarialAllRejected: m318.adversarialAllRejected,
    readinessSelfTestsAllPassed: m318.readinessSelfTestsAllPassed,
    realCustomerRunCount: m318.realCustomerRunCount,
    customerSavingsStatus: m318.customerSavingsStatus,
    m318ManifestSha256: m318.m318PilotScopingManifestSha256,
    held: m318Held,
  };
  heldBy.M318 = m318Held;
  digestBy.M318 = m318.m318PilotScopingManifestSha256;
  sealBy.M318 = pilotContractsOk;
  note("M318", "pilotStages=" + pilots.map((p) => String(p.verticalStage)).join(",") + " pipelineStages=" + String(stageNames.length) + " vsAllowed=" + vsAllowed.join("+"));

  // ---- M319 ----
  const m319 = buildM319AcceptanceDossierReport();
  const m319Held =
    m319.withoutVirtualSilicon.verification.valid === true &&
    m319.withVirtualSilicon.verification.valid === true &&
    m319.withoutVirtualSilicon.dossierSealSha256 !== m319.withVirtualSilicon.dossierSealSha256 &&
    m319.cpuLiveGatePassed === true &&
    m319.allTamperProbesRejected === true &&
    m319.tamperProbes.length > 0 &&
    m319.tamperProbes.every((p) => p.rejected === true) &&
    m319.realCustomerRunCount === 0;
  const dossier: M327DossierInvariant = {
    dossierSealWithoutVirtualSiliconSha256: m319.withoutVirtualSilicon.dossierSealSha256,
    dossierSealWithVirtualSiliconSha256: m319.withVirtualSilicon.dossierSealSha256,
    sealWithoutVirtualSiliconValid: m319.withoutVirtualSilicon.verification.valid,
    sealWithVirtualSiliconValid: m319.withVirtualSilicon.verification.valid,
    sealsDistinct: m319.withoutVirtualSilicon.dossierSealSha256 !== m319.withVirtualSilicon.dossierSealSha256,
    cpuLiveGatePassed: m319.cpuLiveGatePassed,
    tamperProbeCount: m319.tamperProbes.length,
    allTamperProbesRejected: m319.allTamperProbesRejected,
    realCustomerRunCount: m319.realCustomerRunCount,
    m319ManifestSha256: m319.m319AcceptanceDossierManifestSha256,
    held: m319Held,
  };
  heldBy.M319 = m319Held;
  digestBy.M319 = m319.m319AcceptanceDossierManifestSha256;
  sealBy.M319 = m319.withoutVirtualSilicon.verification.valid && m319.withVirtualSilicon.verification.valid;
  note("M319", "sealOff=" + m319.withoutVirtualSilicon.dossierSealSha256.slice(0, 8) + " sealOn=" + m319.withVirtualSilicon.dossierSealSha256.slice(0, 8) + " tamperProbes=" + String(m319.tamperProbes.length));

  // ---- M320 ----
  const m320 = buildM320VerticalReuseBridgesReport();
  const m320Seal = verifyM320Seal(m320) === true;
  const m320Held =
    m320.soleFrontPageOwnerIsComputeSilicon === true &&
    JSON.stringify([...m320.frontPageOwners]) === JSON.stringify(["compute-silicon"]) &&
    m320.retainedVerticalCount === 4 &&
    m320.deletedVerticalCount === 0 &&
    m320.allProbesPassed === true &&
    m320Seal;
  const verticals: M327VerticalInvariant = {
    frontPageOwner: m320.frontPageOwners[0] ?? "",
    soleFrontPageOwnerIsComputeSilicon: m320.soleFrontPageOwnerIsComputeSilicon,
    retainedVerticalCount: m320.retainedVerticalCount,
    deletedVerticalCount: m320.deletedVerticalCount,
    allProbesPassed: m320.allProbesPassed,
    sealValid: m320Seal,
    m320ManifestSha256: m320.m320VerticalReuseBridgesManifestSha256,
    held: m320Held,
  };
  heldBy.M320 = m320Held;
  digestBy.M320 = m320.m320VerticalReuseBridgesManifestSha256;
  sealBy.M320 = m320Seal;
  note("M320", "frontPageOwners=" + m320.frontPageOwners.join(",") + " retained=" + String(m320.retainedVerticalCount) + " deleted=" + String(m320.deletedVerticalCount));

  // ---- M321 ----
  const routeSrc = readRepoFile(M321_ROUTE_FILE);
  const exportNames = [...routeSrc.matchAll(/^export\s+(?:async\s+)?(?:function|const|let|var|class)\s+([A-Za-z0-9_$]+)/gm)].map((m) => m[1]).sort();
  const routeMod = M321Route as unknown as Record<string, unknown>;
  const moduleKeys = Object.keys(routeMod).sort();
  const base = "http://127.0.0.1" + M321_ROUTE;
  const okRes = await M321Route.GET(new Request(base));
  const okText = await okRes.text();
  let okBody: unknown = null;
  try {
    okBody = JSON.parse(okText) as unknown;
  } catch {
    okBody = null;
  }
  const badRes = await M321Route.GET(new Request(base + "?m327UnknownParam=1"));
  await badRes.text();
  const snap = await buildAgentNativeProductStudioSnapshot();
  const snapSeal = verifyAgentNativeProductStudioSeal(snap).verified === true;
  const allowedExports = ["GET", "dynamic", "runtime"];
  const runtimeStr = typeof routeMod.runtime === "string" ? routeMod.runtime : "";
  const dynamicStr = typeof routeMod.dynamic === "string" ? routeMod.dynamic : "";
  const okCache = okRes.headers.get("cache-control");
  const badCache = badRes.headers.get("cache-control");
  const bodyOk = isRecord(okBody) && okBody.milestone === "M321" && typeof okBody.m321AgentNativeStudioApiManifestSha256 === "string";
  const m321Held =
    JSON.stringify(exportNames) === JSON.stringify(allowedExports) &&
    JSON.stringify(moduleKeys) === JSON.stringify(allowedExports) &&
    !/^export\s+default/m.test(routeSrc) &&
    runtimeStr === "nodejs" &&
    dynamicStr === "force-dynamic" &&
    okRes.status === 200 &&
    (okCache ?? "").includes("no-store") &&
    badRes.status === 400 &&
    (badCache ?? "").includes("no-store") &&
    bodyOk &&
    snapSeal &&
    snap.cpuLiveGatePassed === true;
  const studioApi: M327StudioApiInvariant = {
    route: M321_ROUTE,
    exportNames,
    moduleKeys,
    runtime: runtimeStr,
    dynamic: dynamicStr,
    defaultStatus: okRes.status,
    defaultCacheControl: okCache,
    invalidStatus: badRes.status,
    invalidCacheControl: badCache,
    snapshotSealValid: snapSeal,
    snapshotCpuLiveGatePassed: snap.cpuLiveGatePassed === true,
    snapshotGateCheckCount: snap.cpuLiveGate.cpuLiveGateCheckCount,
    m321ManifestSha256: snap.m321AgentNativeStudioApiManifestSha256,
    held: m321Held,
  };
  heldBy.M321 = m321Held;
  digestBy.M321 = snap.m321AgentNativeStudioApiManifestSha256;
  sealBy.M321 = snapSeal;
  note("M321", "exports=" + exportNames.join(",") + " default=" + String(okRes.status) + "/" + String(okCache) + " invalid=" + String(badRes.status) + "/" + String(badCache));

  // ---- M322 ----
  const m322 = await buildM322PipelineConversionTelemetryReport();
  const stageIds = m322.stages.map((s) => s.stageId);
  const vsStages = m322.stages.filter((s) => s.virtualSiliconEvidenceAllowed === true).map((s) => s.stageId);
  const vsOnlyProofAcceptance = JSON.stringify(vsStages) === JSON.stringify(["PROOF", "ACCEPTANCE"]);
  const live = m322.liveCommercialTelemetry;
  const m322Held =
    stageIds.length === 7 &&
    JSON.stringify(stageIds) === JSON.stringify(["COMMERCIAL_ENTRY", "WORKSPACE_A", "WORKBENCH_B", "PROOF", "ACCEPTANCE", "PAID_CONVERSION", "WORKSPACE_A_REENTRY"]) &&
    vsOnlyProofAcceptance &&
    live.realCustomerRunCount === 0 &&
    live.paidConversionCount === 0 &&
    live.customerSavingsStatus === "UNMEASURED_UNTIL_CUSTOMER_RUN" &&
    m322.commercialBlockers.length > 0 &&
    m322.selfTestFixture.visitedAllSevenStagesInOrder === true &&
    m322.adversarialAllRejected === true &&
    m322.supplementaryAllRejected === true;
  const pipeline: M327PipelineInvariant = {
    stageIds,
    stageCount: stageIds.length,
    virtualSiliconAllowedStageIds: vsStages,
    virtualSiliconOnlyOnProofAndAcceptance: vsOnlyProofAcceptance,
    realCustomerRunCount: live.realCustomerRunCount,
    paidConversionCount: live.paidConversionCount,
    customerSavingsStatus: live.customerSavingsStatus,
    commercialBlockerIds: m322.commercialBlockers.map((b) => b.blockerId),
    selfTestVisitedAllSevenStagesInOrder: m322.selfTestFixture.visitedAllSevenStagesInOrder,
    adversarialAllRejected: m322.adversarialAllRejected,
    supplementaryAllRejected: m322.supplementaryAllRejected,
    m322ManifestSha256: m322.m322PipelineTelemetryManifestSha256,
    held: m322Held,
  };
  heldBy.M322 = m322Held;
  digestBy.M322 = m322.m322PipelineTelemetryManifestSha256;
  sealBy.M322 = null;
  note("M322", "stages=" + String(stageIds.length) + " vsAllowed=" + vsStages.join("+") + " realCustomerRunCount=" + String(live.realCustomerRunCount) + " paidConversionCount=" + String(live.paidConversionCount));

  // ---- Pass 4 ----
  const pass4Panels = M327_MILESTONE_META.filter((m) => m.pass === "PASS_4").map(auditPass4);

  // ---- Ledger ----
  const ledger: M327LedgerEntry[] = M327_MILESTONE_META.map((meta) => {
    const onDisk = meta.files.every((f) => presentOnDisk(f));
    const onMain = meta.files.every((f) => trackedOnOriginMain(f));
    if (meta.milestone === "M309") {
      return {
        milestone: meta.milestone,
        title: meta.title,
        prNumber: meta.prNumber,
        pass: meta.pass,
        files: meta.files,
        presentOnDisk: onDisk,
        trackedOnOriginMain: onMain,
        landedOnMain: ciLanded,
        status: ciLockin.status,
        liveImported: false,
        verificationMode: "CI_WORKFLOW_INSPECTED_READ_ONLY",
        digestSha256: null,
        sealValid: null,
        invariantsHeld: ciLanded ? true : null,
        invariantNotes: ["wiresM307Gate=" + String(wiresM307), "wiresM308Gate=" + String(wiresM308), "workflow file inspected read-only; never edited"],
      };
    }
    if (meta.pass === "PASS_4") {
      const audit = pass4Panels.find((p) => p.milestone === meta.milestone);
      const landed = audit?.status === "LANDED_ON_MAIN";
      return {
        milestone: meta.milestone,
        title: meta.title,
        prNumber: meta.prNumber,
        pass: meta.pass,
        files: meta.files,
        presentOnDisk: audit?.presentOnDisk ?? false,
        trackedOnOriginMain: audit?.trackedOnOriginMain ?? false,
        landedOnMain: landed,
        status: landed ? "LANDED_ON_MAIN" : "PENDING_OPEN_PR",
        liveImported: false,
        verificationMode: landed ? "LIVE_SOURCE_AND_BEHAVIOR_VERIFIED" : "NOT_IMPORTED_PENDING_OPEN_PR",
        digestSha256: null,
        sealValid: null,
        invariantsHeld: landed ? audit?.verified === true : null,
        invariantNotes: landed
          ? ["useClient=" + String(audit?.useClientDirective), "nodeImportsAbsent=" + String(audit?.nodeImportsAbsent), "reactOnlyImports=" + String(audit?.reactOnlyImports)]
          : ["not merged onto origin/main; recorded PENDING_OPEN_PR (#" + String(meta.prNumber) + "); component not imported"],
      };
    }
    const landed = onDisk && onMain;
    const mode: M327LedgerEntry["verificationMode"] =
      meta.milestone === "M308" ? "LIVE_SOURCE_AND_BEHAVIOR_VERIFIED" : meta.milestone === "M321" ? "LIVE_ROUTE_HANDLER_VERIFIED" : "LIVE_BUILD_VERIFIED";
    return {
      milestone: meta.milestone,
      title: meta.title,
      prNumber: meta.prNumber,
      pass: meta.pass,
      files: meta.files,
      presentOnDisk: onDisk,
      trackedOnOriginMain: onMain,
      landedOnMain: landed,
      status: landed ? "LANDED_ON_MAIN" : "PENDING_OPEN_PR",
      liveImported: true,
      verificationMode: landed ? mode : "NOT_IMPORTED_PENDING_OPEN_PR",
      digestSha256: digestBy[meta.milestone] ?? null,
      sealValid: sealBy[meta.milestone] ?? null,
      invariantsHeld: landed ? heldBy[meta.milestone] === true : null,
      invariantNotes: notes[meta.milestone] ?? [],
    };
  });

  const landedMilestones = ledger.filter((e) => e.status === "LANDED_ON_MAIN").map((e) => e.milestone);
  const pendingMilestones = ledger.filter((e) => e.status !== "LANDED_ON_MAIN").map((e) => e.milestone);
  const zeroFabricated = ledger.every((e) => {
    if (e.status !== "LANDED_ON_MAIN") return true;
    if (e.milestone === "M309") return ciLanded;
    return e.presentOnDisk && e.trackedOnOriginMain;
  });

  const body = {
    contract: M327_CONTRACT,
    milestone: "M327" as const,
    prPosition: M327_PR_POSITION,
    rolloutSequence: M327_SEQUENCE,
    acceptanceCriterion: M327_ACCEPTANCE_CRITERION,
    auditedMilestoneCount: ledger.length,
    landedMilestoneCount: landedMilestones.length,
    pendingOpenPrMilestoneCount: pendingMilestones.length,
    landedMilestones,
    pendingOpenPrMilestones: pendingMilestones,
    ledger,
    allLandedInvariantsHeld: ledger.filter((e) => e.status === "LANDED_ON_MAIN").every((e) => e.invariantsHeld === true),
    zeroFabricatedLandedClaims: zeroFabricated,
    cpuLiveGate,
    ciLockin,
    calibration,
    customerEvidence,
    recursiveFrontier,
    transfer,
    costCurve,
    lineage,
    agentNative,
    pilotScoping,
    dossier,
    verticals,
    studioApi,
    pipeline,
    pass4Panels,
    honestyBoundary: M327_HONESTY_BOUNDARY,
    honestyFooter: M327_HONESTY_FOOTER,
  };
  return { ...body, m327ProductLoopConvergenceManifestSha256: sha256Hex(canonicalJson(body)) };
}
