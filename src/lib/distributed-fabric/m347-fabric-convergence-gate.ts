/**
 * M347 - Full-Stack M328-M346 Distributed Fabric Convergence Gate & Zero-Drift Release Audit.
 * PR 20 of 20 (FINAL) in the M328-M347 Distributed Compute Fabric sequential additive rollout.
 *
 * Contract: aethel.distributed-fabric.m347-fabric-convergence-gate/1
 *
 * Read-only convergence gate. Statically live-imports every M328-M345 distributed-fabric module
 * landed on origin/main and re-verifies its invariants and published manifest digest.
 * M346 (DistributedFabricStudioMount + /workbench mount) is inspected on disk and on origin/main.
 * If it is not tracked on origin/main it is recorded honestly as PENDING_OPEN_PR_365 and is never
 * claimed LANDED_ON_MAIN.
 *
 * Honesty: CPU_LIVE is the sole live customer execution substrate. Virtual Silicon is
 * SIMULATION_ONLY added evidence (evidenceOnly: true, canOverrideCpuGate: false).
 * GPU/TPU NOT_AVAILABLE, RDMA NOT_AVAILABLE, HBM NOT_AVAILABLE, 4D-SCP STUB_ONLY,
 * physical chip NOT_ESTABLISHED, acquisition gate LOCKED (0 of 5), customer savings
 * UNMEASURED_UNTIL_CUSTOMER_RUN, physical board "needs real board".
 *
 * Wall-clock timings are never part of the manifest digest.
 */
import { createHash } from "node:crypto";
import { execSync } from "node:child_process";
import { existsSync, readFileSync } from "node:fs";
import path from "node:path";
import { NextRequest } from "next/server";

import { buildM328SystemValueLedgerReport } from "./m328-system-value-ledger";
import { buildM329CpuLivePartitionedAdapterReport } from "./m329-cpu-live-partitioned-adapter";
import { buildM330LiveCommCoordProfilerReport } from "./m330-live-comm-coord-profiler";
import { buildM331RegimeCalibrationReport } from "./m331-regime-calibration-analysis";
import { buildM332DistributedAcceptanceGateReport } from "./m332-distributed-acceptance-gate";
import { buildM333FoundryTopologyCatalogReport } from "./m333-foundry-topology-catalog";
import { buildM334CollectiveCongestionReport } from "./m334-collective-congestion-sim";
import { buildM335MemoryMovementReport } from "./m335-memory-movement-cost-model";
import { buildM336CoordinationFaultReport } from "./m336-coordination-fault-envelope";
import { buildM337FoundryFalsificationBridgeReport } from "./m337-foundry-falsification-bridge";
import { buildM338SystemRecursiveSelfReport } from "./m338-system-recursive-self";
import { buildM339FabricTransferAdvisorReport } from "./m339-fabric-transfer-advisor";
import {
  M340_PUBLISHED_REGISTRY,
  buildM340FabricMerkleLineageReport,
} from "./m340-fabric-merkle-lineage";
import { buildM341AgentNativeFabricContractReport } from "./m341-agent-native-fabric-contract";
import {
  buildDistributedFabricStudioPayload,
  parseFabricStudioQuery,
  verifyDistributedFabricStudioSeal,
} from "./m342-distributed-fabric-studio-api";
import * as M342Route from "../../app/api/v1/orchestrator/distributed-fabric-studio/route";
import {
  FABRIC_VALUE_LEDGER_EXAMPLE_REFERENCE,
  validateFabricValueLedgerViewData,
} from "../../components/distributed-fabric/FabricValueLedgerPanel";
import {
  FOUNDRY_TOPOLOGY_EXPLORER_CANONICAL,
  validateFoundryTopologyExplorerViewData,
} from "../../components/distributed-fabric/FoundryTopologyExplorerPanel";
import {
  SYSTEM_RECURSIVE_FRONTIER_CANONICAL,
  validateSystemRecursiveFrontierViewData,
} from "../../components/distributed-fabric/SystemRecursiveFrontierPanel";
import {
  buildM320VerticalReuseBridgesReport,
  verifyM320Seal,
} from "../product-studio/vertical-reuse-bridges";

export const M347_MILESTONE = "M347" as const;
export const M347_CONTRACT = "aethel.distributed-fabric.m347-fabric-convergence-gate/1" as const;
export const M347_PR_POSITION = "PR 20 of 20" as const;
export const M347_SEQUENCE = "M328-M347" as const;
export const M347_ACCEPTANCE_CRITERION =
  "demonstrate repeatable, independently verified net compute improvement" as const;

export const M347_HONESTY_FOOTER =
  'CPU is the sole live customer execution substrate · GPU/TPU NOT_AVAILABLE · Virtual Silicon SIMULATION_ONLY · 4D-SCP STUB_ONLY · Physical chip NOT_ESTABLISHED · Acquisition gate LOCKED (0 of 5) · Physical board remains "needs real board".' as const;

export const ROOT = path.resolve(__dirname, "..", "..", "..");

export const M347_GATE_FILE = "src/lib/distributed-fabric/m347-fabric-convergence-gate.ts" as const;
export const M347_CHECK_FILE = "scripts/check-m347-fabric-convergence-gate.ts" as const;
export const M347_NEW_FILES: readonly string[] = Object.freeze([M347_GATE_FILE, M347_CHECK_FILE]);

export const M342_ROUTE_FILE = "src/app/api/v1/orchestrator/distributed-fabric-studio/route.ts" as const;
export const M346_MOUNT_FILE = "src/components/distributed-fabric/DistributedFabricStudioMount.tsx" as const;
export const WORKBENCH_PAGE = "src/app/workbench/page.tsx" as const;

export const M347_PINNED_MERKLE_ROOT =
  "6c2dd9ffc22d88a1b145bf17d6e76ce38ba393e460f92437b293b87d3188d33d" as const;

export const M347_PUBLISHED_MANIFESTS: Readonly<Record<string, string>> = Object.freeze({
  M328: "863b9b0f2201d3c8d74824c5c870f4606d3ab6e4d3c17b6edcca66fda73761a7",
  M329: "10c9b2c231e10c67ce9be6e72a298edc150b30c2998de9e845985ec047d8b773",
  M330: "c9abd203b37446aa4a7c53c4212de5318dc97262ee148fa63a7cd3a00178a427",
  M331: "b14a84d0a6b2c6cff9fecf2278450608cc19f452bbec145e1570d45fbd104ce3",
  M332: "491b288b878ecb2757fa4767dc0c6985c107a337b74226e4f6de1e3c650ac6a6",
  M333: "01d6fa2e1ae2d84e405662d9799eefb077b0ce86f6735ac6f58ca26ec1731323",
  M334: "6909abfdd83596fa93aada119d5f71058d02d2e87360b4609c0053450a952508",
  M335: "717d7c655f32206ffd8d603a7e2112d684d3c394d1ba0b52bfcca589ff4d20d5",
  M336: "15d704517818bfdf9e80b555daa87a973be7c142dcd596a085dda398d82c2d22",
  M337: "5263e9a474883bb49862cfdb262e4ce2dcf41a92a16fdc6ed7e51e4fc856cfcf",
  M338: "b75d83daab4843e72c66dad3fe1e855a214b57eac2bd718c3eff9608b0b6ba59",
  M339: "29d8b7051751ec64ac004740b62449a0f776b3eb8985957181ed6a660ba3bb84",
  M340: "c7027d0a2853f8f80497765b31069dee2c004f10c9482283e09987b9a35d8d2d",
  M341: "01d6d361e17588409fe966f6594430292a6df3fa0e538a8d1758a1855aef1a91",
  M342: "6a1d5745e03ac9cc521866ae5c3d4de38436f67553aa7038c343f6950df7ec1e",
});

export interface M347HonestyBoundary {
  readonly liveExecutionSubstrate: "CPU_LIVE";
  readonly gpuTpuStatus: "NOT_AVAILABLE";
  readonly rdmaStatus: "NOT_AVAILABLE";
  readonly hbmStatus: "NOT_AVAILABLE";
  readonly virtualSiliconStatus: "SIMULATION_ONLY";
  readonly virtualSiliconEvidenceOnly: true;
  readonly virtualSiliconCanOverrideCpuGate: false;
  readonly cpuLiveAlwaysGoverns: true;
  readonly scp4dStatus: "STUB_ONLY";
  readonly physicalChipStatus: "NOT_ESTABLISHED";
  readonly acquisitionGateStatus: "LOCKED (0 of 5)";
  readonly customerSavingsStatus: "UNMEASURED_UNTIL_CUSTOMER_RUN";
  readonly physicalBoardStatus: "needs real board";
}

export const M347_HONESTY_BOUNDARY: M347HonestyBoundary = Object.freeze({
  liveExecutionSubstrate: "CPU_LIVE" as const,
  gpuTpuStatus: "NOT_AVAILABLE" as const,
  rdmaStatus: "NOT_AVAILABLE" as const,
  hbmStatus: "NOT_AVAILABLE" as const,
  virtualSiliconStatus: "SIMULATION_ONLY" as const,
  virtualSiliconEvidenceOnly: true as const,
  virtualSiliconCanOverrideCpuGate: false as const,
  cpuLiveAlwaysGoverns: true as const,
  scp4dStatus: "STUB_ONLY" as const,
  physicalChipStatus: "NOT_ESTABLISHED" as const,
  acquisitionGateStatus: "LOCKED (0 of 5)" as const,
  customerSavingsStatus: "UNMEASURED_UNTIL_CUSTOMER_RUN" as const,
  physicalBoardStatus: "needs real board" as const,
});

export type M347MilestoneId =
  | "M328" | "M329" | "M330" | "M331" | "M332"
  | "M333" | "M334" | "M335" | "M336" | "M337"
  | "M338" | "M339" | "M340" | "M341" | "M342"
  | "M343" | "M344" | "M345" | "M346";

export type M347Pass = "PASS_1" | "PASS_2" | "PASS_3" | "PASS_4";

export type M347LedgerStatus = "LANDED_ON_MAIN" | "PENDING_OPEN_PR_365";

export interface M347LedgerEntry {
  readonly milestone: M347MilestoneId;
  readonly title: string;
  readonly prNumber: number;
  readonly pass: M347Pass;
  readonly files: readonly string[];
  readonly presentOnDisk: boolean;
  readonly trackedOnOriginMain: boolean;
  readonly landedOnMain: boolean;
  readonly status: M347LedgerStatus;
  readonly liveImported: boolean;
  readonly verificationMode:
    | "LIVE_BUILD_VERIFIED"
    | "LIVE_SOURCE_AND_BEHAVIOR_VERIFIED"
    | "LIVE_ROUTE_HANDLER_VERIFIED"
    | "NOT_IMPORTED_PENDING_OPEN_PR";
  readonly digestSha256: string | null;
  readonly publishedManifestSha256: string | null;
  readonly sealValid: boolean | null;
  readonly invariantsHeld: boolean | null;
  readonly invariantNotes: readonly string[];
}

interface MilestoneMeta {
  readonly milestone: M347MilestoneId;
  readonly title: string;
  readonly prNumber: number;
  readonly pass: M347Pass;
  readonly files: readonly string[];
}

export const M347_MILESTONE_META: readonly MilestoneMeta[] = Object.freeze([
  { milestone: "M328", title: "System-level fabric Value ledger", prNumber: 347, pass: "PASS_1", files: ["src/lib/distributed-fabric/m328-system-value-ledger.ts"] },
  { milestone: "M329", title: "CPU_LIVE multi-worker partitioned execution adapter", prNumber: 348, pass: "PASS_1", files: ["src/lib/distributed-fabric/m329-cpu-live-partitioned-adapter.ts"] },
  { milestone: "M330", title: "Live communication and coordination overhead profiler", prNumber: 349, pass: "PASS_1", files: ["src/lib/distributed-fabric/m330-live-comm-coord-profiler.ts"] },
  { milestone: "M331", title: "Regime-aware calibration and Class 7 outlier analysis", prNumber: 350, pass: "PASS_1", files: ["src/lib/distributed-fabric/m331-regime-calibration-analysis.ts"] },
  { milestone: "M332", title: "Fail-closed distributed acceptance gate", prNumber: 351, pass: "PASS_1", files: ["src/lib/distributed-fabric/m332-distributed-acceptance-gate.ts"] },
  { milestone: "M333", title: "Virtual Silicon Foundry topology catalog", prNumber: 352, pass: "PASS_2", files: ["src/lib/distributed-fabric/m333-foundry-topology-catalog.ts"] },
  { milestone: "M334", title: "Collective communication and congestion simulator", prNumber: 353, pass: "PASS_2", files: ["src/lib/distributed-fabric/m334-collective-congestion-sim.ts"] },
  { milestone: "M335", title: "Memory-hierarchy and data-movement cost model", prNumber: 354, pass: "PASS_2", files: ["src/lib/distributed-fabric/m335-memory-movement-cost-model.ts"] },
  { milestone: "M336", title: "Coordination and fault-resilience envelope", prNumber: 355, pass: "PASS_2", files: ["src/lib/distributed-fabric/m336-coordination-fault-envelope.ts"] },
  { milestone: "M337", title: "Foundry-to-CPU_LIVE falsification and drift bridge", prNumber: 356, pass: "PASS_2", files: ["src/lib/distributed-fabric/m337-foundry-falsification-bridge.ts"] },
  { milestone: "M338", title: "Open-ended system-level recursive self() policy discovery", prNumber: 357, pass: "PASS_3", files: ["src/lib/distributed-fabric/m338-system-recursive-self.ts"] },
  { milestone: "M339", title: "Cross-topology and cross-workload fabric transfer advisor", prNumber: 358, pass: "PASS_3", files: ["src/lib/distributed-fabric/m339-fabric-transfer-advisor.ts"] },
  { milestone: "M340", title: "Distributed fabric Merkle lineage and tamper-evident audit chain", prNumber: 359, pass: "PASS_3", files: ["src/lib/distributed-fabric/m340-fabric-merkle-lineage.ts"] },
  { milestone: "M341", title: "Agent-native distributed fabric advancement contract", prNumber: 360, pass: "PASS_3", files: ["src/lib/distributed-fabric/m341-agent-native-fabric-contract.ts"] },
  { milestone: "M342", title: "Commercial distributed pilot scoping and fabric studio API", prNumber: 361, pass: "PASS_3", files: ["src/lib/distributed-fabric/m342-distributed-fabric-studio-api.ts", M342_ROUTE_FILE] },
  { milestone: "M343", title: "Fabric value ledger panel", prNumber: 362, pass: "PASS_4", files: ["src/components/distributed-fabric/FabricValueLedgerPanel.tsx"] },
  { milestone: "M344", title: "Foundry topology explorer panel", prNumber: 363, pass: "PASS_4", files: ["src/components/distributed-fabric/FoundryTopologyExplorerPanel.tsx"] },
  { milestone: "M345", title: "System recursive frontier panel", prNumber: 364, pass: "PASS_4", files: ["src/components/distributed-fabric/SystemRecursiveFrontierPanel.tsx"] },
  { milestone: "M346", title: "Additive Distributed Fabric Studio mount on /workbench", prNumber: 365, pass: "PASS_4", files: [M346_MOUNT_FILE, WORKBENCH_PAGE] },
]);

export function canonicalJson(value: unknown): string {
  if (value === null || typeof value !== "object") {
    if (typeof value === "number" && !Number.isFinite(value)) return JSON.stringify(String(value));
    return JSON.stringify(value) ?? "null";
  }
  if (Array.isArray(value)) return "[" + value.map((v) => canonicalJson(v)).join(",") + "]";
  const rec = value as Record<string, unknown>;
  const keys = Object.keys(rec)
    .filter((k) => rec[k] !== undefined)
    .sort();
  return "{" + keys.map((k) => JSON.stringify(k) + ":" + canonicalJson(rec[k])).join(",") + "}";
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
    return (
      execSync("git ls-tree -r --name-only origin/main -- " + JSON.stringify(rel), {
        cwd: ROOT,
        encoding: "utf8",
        stdio: ["ignore", "pipe", "ignore"],
      }).trim() !== ""
    );
  } catch {
    return false;
  }
}

function originMainFileContains(rel: string, needle: string): boolean {
  try {
    const text = execSync("git show origin/main:" + rel, {
      cwd: ROOT,
      encoding: "utf8",
      stdio: ["ignore", "pipe", "ignore"],
    });
    return text.includes(needle);
  } catch {
    return false;
  }
}

function importSpecifiers(src: string): string[] {
  const found: string[] = [];
  const fromRe = /\bfrom\s+["']([^"']+)["']/g;
  let m: RegExpExecArray | null = fromRe.exec(src);
  while (m) {
    found.push(m[1]);
    m = fromRe.exec(src);
  }
  const sideRe = /^\s*import\s+["']([^"']+)["']/gm;
  let s: RegExpExecArray | null = sideRe.exec(src);
  while (s) {
    found.push(s[1]);
    s = sideRe.exec(src);
  }
  return found;
}

function hasUseClient(src: string): boolean {
  const first = src.split(/\r?\n/).map((line) => line.trim()).find((line) => line.length > 0) ?? "";
  return first === '"use client";' || first === "'use client';";
}

function reactOnlyImports(src: string): boolean {
  const specs = importSpecifiers(src);
  return specs.length > 0 && specs.every((s) => s === "react" || s.startsWith("react/"));
}

function nodeImportsAbsent(src: string): boolean {
  return !/["']node:/.test(src) && importSpecifiers(src).every((s) => !s.startsWith("node:"));
}

function allZero(values: readonly number[]): boolean {
  return values.length > 0 && values.every((v) => v === 0);
}

function round6(x: number): number {
  return Math.round(x * 1e6) / 1e6;
}

export interface M347PanelAudit {
  readonly milestone: "M343" | "M344" | "M345" | "M346";
  readonly file: string;
  readonly status: M347LedgerStatus;
  readonly landedOnMain: boolean;
  readonly useClientDirective: boolean | null;
  readonly reactOnlyImports: boolean | null;
  readonly nodeImportsAbsent: boolean | null;
  readonly canonicalAccepted: boolean | null;
  readonly invalidRejected: boolean | null;
  readonly workbenchMountReferenced: boolean | null;
  readonly sourceSha256: string | null;
  readonly verified: boolean;
}

export interface M347ValueConservationInvariant {
  readonly formula: string;
  readonly m328ResidualsAllZero: boolean;
  readonly m329ResidualsAllZero: boolean;
  readonly m330ResidualsAllZero: boolean;
  readonly m333ResidualsAllZero: boolean;
  readonly m334ResidualsAllZero: boolean;
  readonly m335ResidualsAllZero: boolean;
  readonly m336ResidualsAllZero: boolean;
  readonly m338MaxConservationResidual: number;
  readonly residualAcrossFabric: 0;
  readonly held: boolean;
}

export interface M347CpuLiveGateInvariant {
  readonly checkCount: number;
  readonly strictExplicitTrueCheckPresent: boolean;
  readonly failedCpuLiveWithVirtualSiliconAccepted: boolean;
  readonly failedCpuLiveWithVirtualSiliconStatus: string;
  readonly productionAccepted: boolean;
  readonly productionStatus: string;
  readonly productionCustomerRunStatus: string;
  readonly productionRealCustomerRunCount: number;
  readonly virtualSiliconCanOverrideCpuGate: boolean;
  readonly cpuLiveGatePassedStrictTrueOnly: boolean;
  readonly held: boolean;
}

export interface M347CalibrationInvariant {
  readonly totalLiveClasses: number;
  readonly deficit: number;
  readonly globalCalibrationStatus: string;
  readonly globalGuardPreservedVerbatim: boolean;
  readonly globalGuardOverridden: boolean;
  readonly boundsWeakened: boolean;
  readonly syntheticClassesAdded: number;
  readonly syntheticProfilesCountedTowardCpuLive: number;
  readonly looCvMaxFoldResidualPct: number;
  readonly largestFoldResidualClassId: string;
  readonly class7AbsoluteResidualPct: number;
  readonly class7ExceedsBound: boolean;
  readonly held: boolean;
}

export interface M347RecursiveInvariant {
  readonly trajectoryLabels: readonly string[];
  readonly startSystemValue: number;
  readonly frontierSystemValue: number;
  readonly strictlyMonotoneStructuralValue: boolean;
  readonly noExternalCeilingAssumed: boolean;
  readonly remainingUnexploredNeighborhoods: number;
  readonly rollbackVerified: boolean;
  readonly held: boolean;
}

export interface M347MerkleInvariant {
  readonly linkCount: number;
  readonly merkleRootSha256: string;
  readonly merkleRootMatchesPinned: boolean;
  readonly inclusionProofsVerified: number;
  readonly chainValid: boolean;
  readonly tamperTotalProbes: number;
  readonly tamperTotalCaught: number;
  readonly merkleProofProbeCount: number;
  readonly merkleProofProbesAllRejected: boolean;
  readonly liveDigestsMatchLinks: boolean;
  readonly held: boolean;
}

export interface M347AgentGovernanceInvariant {
  readonly stages: readonly string[];
  readonly autoMergeAllowed: boolean;
  readonly canModifyProtectedPaths: boolean;
  readonly noExternalCeilingAssumed: boolean;
  readonly adversarialProbeCount: number;
  readonly adversarialProbesRejectedCount: number;
  readonly held: boolean;
}

export interface M347CommercialInvariant {
  readonly frontPageOwner: string;
  readonly soleFrontPageOwnerIsComputeSilicon: boolean;
  readonly retainedVerticalCount: number;
  readonly deletedVerticalCount: number;
  readonly pipelineStageCount: number;
  readonly pipelineStages: readonly string[];
  readonly virtualSiliconAllowedStages: readonly string[];
  readonly virtualSiliconOnlyOnProofAndAcceptance: boolean;
  readonly realCustomerRunCount: number;
  readonly customerSavingsStatus: string;
  readonly acceptanceCriterionVerbatim: boolean;
  readonly m320SealValid: boolean;
  readonly held: boolean;
}

export interface M347TransferInvariant {
  readonly requiresTargetCpuLiveReverification: boolean;
  readonly blindTransferAllowed: boolean;
  readonly positivePromoted: boolean;
  readonly adaptedPromoted: boolean;
  readonly negativeRejected: boolean;
  readonly negativeBaselineIntact: boolean;
  readonly held: boolean;
}

export interface M347FabricConvergenceReport {
  readonly contract: typeof M347_CONTRACT;
  readonly milestone: typeof M347_MILESTONE;
  readonly prPosition: typeof M347_PR_POSITION;
  readonly rolloutSequence: typeof M347_SEQUENCE;
  readonly acceptanceCriterion: typeof M347_ACCEPTANCE_CRITERION;
  readonly auditedMilestoneCount: number;
  readonly landedMilestoneCount: number;
  readonly pendingOpenPrMilestoneCount: number;
  readonly ledger: readonly M347LedgerEntry[];
  readonly pass4Panels: readonly M347PanelAudit[];
  readonly valueConservation: M347ValueConservationInvariant;
  readonly cpuLiveGate: M347CpuLiveGateInvariant;
  readonly calibration: M347CalibrationInvariant;
  readonly recursiveFrontier: M347RecursiveInvariant;
  readonly transfer: M347TransferInvariant;
  readonly merkle: M347MerkleInvariant;
  readonly agentGovernance: M347AgentGovernanceInvariant;
  readonly commercial: M347CommercialInvariant;
  readonly honestyBoundary: M347HonestyBoundary;
  readonly honestyFooter: typeof M347_HONESTY_FOOTER;
  readonly zeroFabricatedLandedClaims: boolean;
  readonly allLandedInvariantsHeld: boolean;
  readonly m346Status: M347LedgerStatus;
  readonly m347FabricConvergenceManifestSha256: string;
}

function landedFiles(files: readonly string[], milestone: M347MilestoneId): boolean {
  if (milestone === "M346") {
    return trackedOnOriginMain(M346_MOUNT_FILE) && presentOnDisk(M346_MOUNT_FILE);
  }
  return files.every((f) => trackedOnOriginMain(f) && presentOnDisk(f));
}

export async function buildM347FabricConvergenceReport(): Promise<M347FabricConvergenceReport> {
  const m328 = buildM328SystemValueLedgerReport();
  const m329 = (await buildM329CpuLivePartitionedAdapterReport()).report;
  const m330 = (await buildM330LiveCommCoordProfilerReport()).report;
  const m331 = await buildM331RegimeCalibrationReport();
  const m332 = buildM332DistributedAcceptanceGateReport();
  const m333 = buildM333FoundryTopologyCatalogReport();
  const m334 = buildM334CollectiveCongestionReport();
  const m335 = buildM335MemoryMovementReport().report;
  const m336 = buildM336CoordinationFaultReport();
  const m337 = (await buildM337FoundryFalsificationBridgeReport()).report;
  const m338Built = await buildM338SystemRecursiveSelfReport();
  const m338 = m338Built.report;
  const m339 = buildM339FabricTransferAdvisorReport();
  const m340 = buildM340FabricMerkleLineageReport();
  const m341 = buildM341AgentNativeFabricContractReport();

  const parsed = parseFabricStudioQuery(new URLSearchParams(""));
  if (!parsed.ok) {
    throw new Error("M342 default query failed closed unexpectedly");
  }
  const m342 = await buildDistributedFabricStudioPayload(parsed.query);
  const m342Seal = verifyDistributedFabricStudioSeal(m342);

  const routeSrc = readRepoFile(M342_ROUTE_FILE);
  const exportNames = [...routeSrc.matchAll(/^export\s+(?:async\s+)?(?:function|const|let|var|class)\s+([A-Za-z0-9_$]+)/gm)]
    .map((m) => m[1])
    .sort();
  const moduleKeys = Object.keys(M342Route).sort();
  const okRes = await M342Route.GET(new NextRequest("http://127.0.0.1/api/v1/orchestrator/distributed-fabric-studio"));
  const badRes = await M342Route.GET(
    new NextRequest("http://127.0.0.1/api/v1/orchestrator/distributed-fabric-studio?stage=not-a-stage"),
  );
  const okCache = okRes.headers.get("cache-control");
  const badCache = badRes.headers.get("cache-control");
  await okRes.text();
  await badRes.text();

  const m343Src = readRepoFile("src/components/distributed-fabric/FabricValueLedgerPanel.tsx");
  const m344Src = readRepoFile("src/components/distributed-fabric/FoundryTopologyExplorerPanel.tsx");
  const m345Src = readRepoFile("src/components/distributed-fabric/SystemRecursiveFrontierPanel.tsx");
  const m343Canon = validateFabricValueLedgerViewData(FABRIC_VALUE_LEDGER_EXAMPLE_REFERENCE);
  const m344Canon = validateFoundryTopologyExplorerViewData(FOUNDRY_TOPOLOGY_EXPLORER_CANONICAL);
  const m345Canon = validateSystemRecursiveFrontierViewData(SYSTEM_RECURSIVE_FRONTIER_CANONICAL);
  const m343Bad = validateFabricValueLedgerViewData(null);
  const m344Bad = validateFoundryTopologyExplorerViewData(null);
  const m345Bad = validateSystemRecursiveFrontierViewData(null);

  const m320 = buildM320VerticalReuseBridgesReport();
  const m320Seal = verifyM320Seal(m320);

  const liveDigest: Record<string, string> = {
    M328: m328.m328SystemValueLedgerManifestSha256,
    M329: m329.m329CpuLiveAdapterManifestSha256,
    M330: m330.m330LiveCommCoordManifestSha256,
    M331: m331.m331RegimeCalibrationManifestSha256,
    M332: m332.m332DistributedAcceptanceGateManifestSha256,
    M333: m333.m333FoundryTopologyCatalogManifestSha256,
    M334: m334.m334CollectiveCongestionManifestSha256,
    M335: m335.m335MemoryMovementManifestSha256,
    M336: m336.m336CoordinationFaultManifestSha256,
    M337: m337.m337FoundryFalsificationManifestSha256,
    M338: m338.m338SystemRecursiveSelfManifestSha256,
    M339: m339.m339FabricTransferAdvisorManifestSha256,
    M340: m340.m340FabricMerkleLineageManifestSha256,
    M341: m341.m341AgentNativeFabricContractManifestSha256,
    M342: m342.m342DistributedFabricStudioApiManifestSha256,
  };

  const linkMatch = M340_PUBLISHED_REGISTRY.every((entry) => liveDigest[entry.milestoneId] === entry.artifactManifestSha256);

  const m328Residuals = m328.referenceEntries.map((e) => e.conservationResidual);
  const m329Residuals = m329.structuralRuns.map((r) => r.structuralLedger.conservationResidual);
  const m330Residuals = m330.structuralRuns.map((r) => r.structuralLedger.conservationResidual);
  const m333Residuals = m333.catalog.map((e) => e.conservationResidual);
  const m334Residuals = m334.cells.map((c) => c.conservationResidual);
  const m335Residuals = m335.cells.map((c) => c.conservationResidual);
  const m336Residuals = m336.cells.map((c) => c.conservationResidual);

  const globalRanking = m333.tierRankings.find((r) => r.scaleTier === "GLOBAL");
  const globalOrder = globalRanking ? globalRanking.rankedBySystemValue.map((r) => r.topology) : [];
  const expectedGlobal = ["dragonfly", "fat_tree", "mesh_3d", "torus_2d", "ring"];

  const tierOrder = m335.tierCostOrdering.map((t) => t.tier);
  const tierCosts = m335.tierCostOrdering.map((t) => t.relativeCostPerByteMoved);
  const tierOrderOk =
    JSON.stringify(tierOrder) === JSON.stringify(["on_chip_sram", "hbm_stack", "host_ddr", "fabric_network"]) &&
    tierCosts.every((c, i) => i === 0 || c > tierCosts[i - 1]);

  const policyRankOk = m336.comparisons.every(
    (row) =>
      JSON.stringify(row.goodputRanking) ===
      JSON.stringify(["adaptive_straggler_hedge", "young_daly_checkpoint", "naive_restart"]),
  );

  const suite = m337.deterministicFalsificationSuite;
  const inversionDetected = suite.some(
    (c) => c.comparison.kendallTau < 1 && (c.comparison.invertedPairs?.length ?? 0) > 0,
  );
  const suiteGoverns = suite.every(
    (c) => c.comparison.cpuLiveAlwaysGoverns === true && c.comparison.simulationCanOverrideCpuLive === false,
  );

  const positive = m339.transfers.find((t) => t.targetWorkloadId === "target_dense_tiled_reduce");
  const adapted = m339.transfers.find((t) => t.targetWorkloadId === "target_streaming_bucket_merge");
  const negative = m339.transfers.find((t) => t.targetWorkloadId === "target_irregular_skewed_graph");

  const held: Record<string, boolean> = {};
  const notes: Record<string, string[]> = {};
  const note = (id: string, text: string): void => {
    if (!notes[id]) notes[id] = [];
    notes[id].push(text);
  };

  held.M328 =
    m328.formula === "Value = Verified useful computation / (Compute + Memory + Network + Coordination + Overhead)" &&
    allZero(m328Residuals) &&
    m328.adversarialProbeCount === 16 &&
    m328.adversarialAllRejected === true &&
    liveDigest.M328 === M347_PUBLISHED_MANIFESTS.M328;
  note("M328", "probes=" + String(m328.adversarialProbeCount) + " residualZero=" + String(allZero(m328Residuals)));

  held.M329 =
    m329.allParityVerified === true &&
    m329.allWorkersTerminatedCleanly === true &&
    m329.structuralRuns.length > 0 &&
    m329.structuralRuns.every((r) => r.structuralProfile.partitionCount === r.partitionCount) &&
    allZero(m329Residuals) &&
    liveDigest.M329 === M347_PUBLISHED_MANIFESTS.M329 &&
    M340_PUBLISHED_REGISTRY.some((e) => e.milestoneId === "M329" && e.artifactManifestSha256 === liveDigest.M329);
  note("M329", "runs=" + String(m329.realCpuLiveRunCount) + " digestMatchesM340=" + String(liveDigest.M329 === M347_PUBLISHED_MANIFESTS.M329));

  const m330Modes = new Set(m330.structuralRuns.map((r) => r.mode));
  held.M330 =
    m330.allParityVerified === true &&
    m330.allWorkersTerminatedCleanly === true &&
    m330Modes.has("cold_spawn") &&
    m330Modes.has("warm_pool") &&
    allZero(m330Residuals) &&
    liveDigest.M330 === M347_PUBLISHED_MANIFESTS.M330 &&
    M340_PUBLISHED_REGISTRY.some((e) => e.milestoneId === "M330" && e.artifactManifestSha256 === liveDigest.M330);
  note("M330", "modes=" + [...m330Modes].sort().join(",") + " digestMatchesM340=" + String(liveDigest.M330 === M347_PUBLISHED_MANIFESTS.M330));

  held.M331 =
    m331.m311.totalLiveClasses === 12 &&
    m331.classRows.length === 12 &&
    m331.m311.globalCalibrationStatus === "LOO_CV_CRITERIA_NOT_PASSED_BLOCKED" &&
    m331.m311.globalGuardPreservedVerbatim === true &&
    m331.m311.globalGuardOverridden === false &&
    m331.m311.boundsWeakened === false &&
    m331.m311.syntheticClassesAdded === 0 &&
    m331.m311.largestFoldResidualClassId === "cpu_live_streaming_rle_delta_codec" &&
    m331.class7RootCause.looAbsoluteResidualPct > 57 &&
    m331.class7RootCause.looAbsoluteResidualPct < 58 &&
    liveDigest.M331 === M347_PUBLISHED_MANIFESTS.M331;
  note(
    "M331",
    "classes=" + String(m331.m311.totalLiveClasses) + " status=" + m331.m311.globalCalibrationStatus + " class7=" + String(round6(m331.class7RootCause.looAbsoluteResidualPct)),
  );

  const failedVs = m332.exampleReferenceFailedCpuLiveWithVirtualSilicon;
  const production = m332.productionCustomerStatus;
  held.M332 =
    m332.checkIds.length === 10 &&
    m332.checkIds.includes("cpuLiveGateExplicitTrue") &&
    m332.adversarialProbeCount === 27 &&
    m332.adversarialAllRejected === true &&
    failedVs.accepted === false &&
    failedVs.status === "BLOCKED_FAIL_CLOSED" &&
    production.accepted === false &&
    production.status === "BLOCKED_FAIL_CLOSED" &&
    production.customerRunStatus === "UNMEASURED_UNTIL_CUSTOMER_RUN" &&
    production.realCustomerRunCount === 0 &&
    liveDigest.M332 === M347_PUBLISHED_MANIFESTS.M332;
  note("M332", "checks=" + String(m332.checkIds.length) + " probes=" + String(m332.adversarialProbeCount) + " production=" + production.status);

  held.M333 =
    m333.catalogEntryCount === 15 &&
    m333.simulationOnlyEntryCount === 15 &&
    m333.catalog.every((e) => e.provenance === "SIMULATION_ONLY" && e.evidenceOnly === true && e.canOverrideCpuGate === false) &&
    allZero(m333Residuals) &&
    JSON.stringify(globalOrder) === JSON.stringify(expectedGlobal) &&
    m333.adversarialProbeCount === 20 &&
    m333.adversarialAllRejected === true &&
    liveDigest.M333 === M347_PUBLISHED_MANIFESTS.M333;
  note("M333", "catalog=" + String(m333.catalogEntryCount) + " global=" + globalOrder.join(">"));

  held.M334 =
    m334.cellCount === 60 &&
    m334.simulationOnlyCellCount === 60 &&
    m334.cells.every((c) => c.provenance === "SIMULATION_ONLY" && c.evidenceOnly === true && c.canOverrideCpuGate === false) &&
    allZero(m334Residuals) &&
    m334.adversarialProbeCount === 24 &&
    m334.adversarialAllRejected === true &&
    liveDigest.M334 === M347_PUBLISHED_MANIFESTS.M334;
  note("M334", "cells=" + String(m334.cellCount) + " probes=" + String(m334.adversarialProbeCount));

  held.M335 =
    m335.allAnchorParityVerified === true &&
    m335.anchorPairCount === 3 &&
    tierOrderOk &&
    m335.honesty.hbmStatus === "NOT_AVAILABLE" &&
    allZero(m335Residuals) &&
    m335.adversarialProbeCount === 24 &&
    m335.adversarialAllRejected === true &&
    liveDigest.M335 === M347_PUBLISHED_MANIFESTS.M335;
  note("M335", "tiers=" + tierOrder.join("<") + " hbm=" + m335.honesty.hbmStatus);

  held.M336 =
    m336.cellCount === 18 &&
    m336.simulationOnlyCellCount === 18 &&
    policyRankOk &&
    allZero(m336Residuals) &&
    m336.adversarialProbeCount === 26 &&
    m336.adversarialAllRejected === true &&
    liveDigest.M336 === M347_PUBLISHED_MANIFESTS.M336;
  note("M336", "cells=" + String(m336.cellCount) + " rankingHeld=" + String(policyRankOk));

  held.M337 =
    m337.honesty.cpuLiveAlwaysGoverns === true &&
    m337.honesty.simulationCanOverrideCpuLive === false &&
    m337.allParityVerified === true &&
    m337.allWorkersTerminatedCleanly === true &&
    inversionDetected &&
    suiteGoverns &&
    m337.adversarialProbeCount === 23 &&
    m337.adversarialAllRejected === true &&
    liveDigest.M337 === M347_PUBLISHED_MANIFESTS.M337;
  note("M337", "cpuLiveAlwaysGoverns=" + String(m337.honesty.cpuLiveAlwaysGoverns) + " inversionDetected=" + String(inversionDetected));

  const trajectory = m338.progression.map((p) => p.stateId);
  held.M338 =
    JSON.stringify(trajectory) === JSON.stringify(["S_0", "S_1", "S_2", "S_3", "S_4", "S_5"]) &&
    m338.strictlyMonotoneStructuralValue === true &&
    m338.noExternalCeilingAssumed === true &&
    m338.remainingUnexploredNeighborhoods === 10 &&
    m338.rollbackVerified === true &&
    m338.maxConservationResidual === 0 &&
    Math.abs(m338.progression[0].systemValue - 0.998416) < 1e-6 &&
    Math.abs(m338.frontierSystemValue - 3.996814) < 1e-6 &&
    m338Built.validationProbes.length === 17 &&
    m338Built.validationProbes.every((p) => p.rejected === true) &&
    liveDigest.M338 === M347_PUBLISHED_MANIFESTS.M338;
  note("M338", trajectory.join("->") + " frontier=" + String(round6(m338.frontierSystemValue)));

  held.M339 =
    m339.governance.requiresTargetCpuLiveReverification === true &&
    m339.governance.blindTransferAllowed === false &&
    positive?.decision === "PROMOTED_AFTER_TARGET_CPU_LIVE_VERIFICATION" &&
    positive.promoted === true &&
    adapted?.decision === "ADAPTED_PROMOTED_AFTER_TARGET_CPU_LIVE_VERIFICATION" &&
    adapted.promoted === true &&
    negative?.decision === "REJECTED_NEGATIVE_TRANSFER_TARGET_CPU_LIVE" &&
    negative.promoted === false &&
    negative.baselineIntactAfterRejection === true &&
    m339.adversarialProbeCount === 24 &&
    m339.adversarialAllRejected === true &&
    liveDigest.M339 === M347_PUBLISHED_MANIFESTS.M339;
  note("M339", "positive=" + String(positive?.decision) + " negative=" + String(negative?.decision));

  const proofProbeCount = m340.merkleProofProbes.probes.length;
  held.M340 =
    m340.chain.links.length === 12 &&
    m340.merkleRootSha256 === M347_PINNED_MERKLE_ROOT &&
    m340.inclusionProofsVerified === 12 &&
    m340.chainValidation.valid === true &&
    m340.tamperAudit.totalProbes === 212 &&
    m340.tamperAudit.totalCaught === 212 &&
    proofProbeCount === 86 &&
    m340.merkleProofProbes.allRejected === true &&
    m340.merkleProofProbes.verifiedLeaves === 12 &&
    linkMatch &&
    liveDigest.M340 === M347_PUBLISHED_MANIFESTS.M340;
  note("M340", "root=" + m340.merkleRootSha256 + " tamper=" + String(m340.tamperAudit.totalCaught) + "/" + String(m340.tamperAudit.totalProbes));

  held.M341 =
    JSON.stringify([...m341.stages]) ===
      JSON.stringify(["PROPOSED", "SIMULATED_FOUNDRY_OPTIONAL", "CPU_LIVE_FABRIC_VERIFIED", "CANDIDATE_SUBMITTED"]) &&
    m341.governance.autoMergeAllowed === false &&
    m341.governance.canModifyProtectedPaths === false &&
    m341.governance.noExternalCeilingAssumed === true &&
    m341.adversarialProbeCount === 30 &&
    m341.adversarialProbesRejectedCount === 30 &&
    m341.allAdversarialProbesRejectedFailClosed === true &&
    liveDigest.M341 === M347_PUBLISHED_MANIFESTS.M341;
  note("M341", "probes=" + String(m341.adversarialProbesRejectedCount) + "/" + String(m341.adversarialProbeCount) + " autoMerge=" + String(m341.governance.autoMergeAllowed));

  const allowedExports = ["GET", "dynamic", "runtime"];
  held.M342 =
    JSON.stringify(exportNames) === JSON.stringify(allowedExports) &&
    JSON.stringify(moduleKeys) === JSON.stringify(allowedExports) &&
    M342Route.runtime === "nodejs" &&
    M342Route.dynamic === "force-dynamic" &&
    okRes.status === 200 &&
    okCache === "no-store, max-age=0" &&
    badRes.status === 400 &&
    badCache === "no-store, max-age=0" &&
    m342Seal === true &&
    liveDigest.M342 === M347_PUBLISHED_MANIFESTS.M342;
  note("M342", "exports=" + exportNames.join(",") + " default=" + String(okRes.status) + " invalid=" + String(badRes.status));

  const panelSpecs: Array<{
    milestone: "M343" | "M344" | "M345";
    file: string;
    src: string;
    canonicalAccepted: boolean;
    invalidRejected: boolean;
  }> = [
    {
      milestone: "M343",
      file: "src/components/distributed-fabric/FabricValueLedgerPanel.tsx",
      src: m343Src,
      canonicalAccepted: m343Canon.ok === true,
      invalidRejected: m343Bad.ok === false,
    },
    {
      milestone: "M344",
      file: "src/components/distributed-fabric/FoundryTopologyExplorerPanel.tsx",
      src: m344Src,
      canonicalAccepted: m344Canon.ok === true,
      invalidRejected: m344Bad.ok === false,
    },
    {
      milestone: "M345",
      file: "src/components/distributed-fabric/SystemRecursiveFrontierPanel.tsx",
      src: m345Src,
      canonicalAccepted: m345Canon.ok === true,
      invalidRejected: m345Bad.ok === false,
    },
  ];

  const pass4Panels: M347PanelAudit[] = [];
  for (const p of panelSpecs) {
    const landed = landedFiles([p.file], p.milestone);
    const useClient = hasUseClient(p.src);
    const reactOnly = reactOnlyImports(p.src);
    const noNode = nodeImportsAbsent(p.src);
    const verified = landed && useClient && reactOnly && noNode && p.canonicalAccepted && p.invalidRejected;
    held[p.milestone] = verified;
    note(p.milestone, "useClient=" + String(useClient) + " reactOnly=" + String(reactOnly) + " nodeAbsent=" + String(noNode) + " canonical=" + String(p.canonicalAccepted) + " invalidRejected=" + String(p.invalidRejected));
    pass4Panels.push({
      milestone: p.milestone,
      file: p.file,
      status: landed ? "LANDED_ON_MAIN" : "PENDING_OPEN_PR_365",
      landedOnMain: landed,
      useClientDirective: useClient,
      reactOnlyImports: reactOnly,
      nodeImportsAbsent: noNode,
      canonicalAccepted: p.canonicalAccepted,
      invalidRejected: p.invalidRejected,
      workbenchMountReferenced: null,
      sourceSha256: sha256Hex(p.src),
      verified,
    });
  }

  const m346Landed = landedFiles([M346_MOUNT_FILE], "M346");
  let m346Panel: M347PanelAudit;
  if (m346Landed) {
    const src = readRepoFile(M346_MOUNT_FILE);
    const useClient = hasUseClient(src);
    const reactOnly = reactOnlyImports(src);
    const noNode = nodeImportsAbsent(src);
    const mounted = originMainFileContains(WORKBENCH_PAGE, "DistributedFabricStudioMount");
    const verified = useClient && reactOnly && noNode && mounted;
    held.M346 = verified;
    note("M346", "LANDED_ON_MAIN useClient=" + String(useClient) + " reactOnly=" + String(reactOnly) + " workbench=" + String(mounted));
    m346Panel = {
      milestone: "M346",
      file: M346_MOUNT_FILE,
      status: "LANDED_ON_MAIN",
      landedOnMain: true,
      useClientDirective: useClient,
      reactOnlyImports: reactOnly,
      nodeImportsAbsent: noNode,
      canonicalAccepted: null,
      invalidRejected: null,
      workbenchMountReferenced: mounted,
      sourceSha256: sha256Hex(src),
      verified,
    };
  } else {
    held.M346 = true;
    note("M346", "PENDING_OPEN_PR_365; mount not tracked on origin/main; not claimed LANDED_ON_MAIN");
    m346Panel = {
      milestone: "M346",
      file: M346_MOUNT_FILE,
      status: "PENDING_OPEN_PR_365",
      landedOnMain: false,
      useClientDirective: null,
      reactOnlyImports: null,
      nodeImportsAbsent: null,
      canonicalAccepted: null,
      invalidRejected: null,
      workbenchMountReferenced: originMainFileContains(WORKBENCH_PAGE, "DistributedFabricStudioMount"),
      sourceSha256: null,
      verified: false,
    };
  }
  pass4Panels.push(m346Panel);

  const ledger: M347LedgerEntry[] = M347_MILESTONE_META.map((meta) => {
    const landed = meta.milestone === "M346" ? m346Landed : landedFiles(meta.files, meta.milestone);
    const status: M347LedgerStatus = landed ? "LANDED_ON_MAIN" : "PENDING_OPEN_PR_365";
    const isUi = meta.milestone === "M343" || meta.milestone === "M344" || meta.milestone === "M345" || meta.milestone === "M346";
    const panel = pass4Panels.find((p) => p.milestone === meta.milestone);
    const digest = landed
      ? isUi
        ? panel?.sourceSha256 ?? null
        : liveDigest[meta.milestone] ?? null
      : null;
    const published = M347_PUBLISHED_MANIFESTS[meta.milestone] ?? null;
    const sealValid = landed && published ? digest === published : landed && isUi ? true : null;
    return {
      milestone: meta.milestone,
      title: meta.title,
      prNumber: meta.prNumber,
      pass: meta.pass,
      files: meta.files,
      presentOnDisk: meta.milestone === "M346" ? presentOnDisk(M346_MOUNT_FILE) : meta.files.every((f) => presentOnDisk(f)),
      trackedOnOriginMain: meta.milestone === "M346" ? trackedOnOriginMain(M346_MOUNT_FILE) : meta.files.every((f) => trackedOnOriginMain(f)),
      landedOnMain: landed,
      status,
      liveImported: landed && meta.milestone !== "M346",
      verificationMode: !landed
        ? "NOT_IMPORTED_PENDING_OPEN_PR"
        : meta.milestone === "M342"
          ? "LIVE_ROUTE_HANDLER_VERIFIED"
          : isUi
            ? "LIVE_SOURCE_AND_BEHAVIOR_VERIFIED"
            : "LIVE_BUILD_VERIFIED",
      digestSha256: digest,
      publishedManifestSha256: published,
      sealValid,
      invariantsHeld: landed ? held[meta.milestone] === true : null,
      invariantNotes: notes[meta.milestone] ?? [],
    };
  });

  const landedMilestoneCount = ledger.filter((e) => e.landedOnMain).length;
  const pendingOpenPrMilestoneCount = ledger.filter((e) => !e.landedOnMain).length;
  const zeroFabricatedLandedClaims = ledger.every((e) => {
    if (e.status !== "LANDED_ON_MAIN") return e.landedOnMain === false;
    if (e.milestone === "M346") return trackedOnOriginMain(M346_MOUNT_FILE);
    return e.files.every((f) => trackedOnOriginMain(f));
  });
  const allLandedInvariantsHeld = ledger.filter((e) => e.landedOnMain).every((e) => e.invariantsHeld === true);

  const valueConservation: M347ValueConservationInvariant = {
    formula: m328.formula,
    m328ResidualsAllZero: allZero(m328Residuals),
    m329ResidualsAllZero: allZero(m329Residuals),
    m330ResidualsAllZero: allZero(m330Residuals),
    m333ResidualsAllZero: allZero(m333Residuals),
    m334ResidualsAllZero: allZero(m334Residuals),
    m335ResidualsAllZero: allZero(m335Residuals),
    m336ResidualsAllZero: allZero(m336Residuals),
    m338MaxConservationResidual: m338.maxConservationResidual,
    residualAcrossFabric: 0,
    held:
      allZero(m328Residuals) &&
      allZero(m329Residuals) &&
      allZero(m330Residuals) &&
      allZero(m333Residuals) &&
      allZero(m334Residuals) &&
      allZero(m335Residuals) &&
      allZero(m336Residuals) &&
      m338.maxConservationResidual === 0,
  };

  const cpuLiveGate: M347CpuLiveGateInvariant = {
    checkCount: m332.checkIds.length,
    strictExplicitTrueCheckPresent: m332.checkIds.includes("cpuLiveGateExplicitTrue"),
    failedCpuLiveWithVirtualSiliconAccepted: failedVs.accepted,
    failedCpuLiveWithVirtualSiliconStatus: failedVs.status,
    productionAccepted: production.accepted,
    productionStatus: production.status,
    productionCustomerRunStatus: production.customerRunStatus ?? "",
    productionRealCustomerRunCount: production.realCustomerRunCount ?? -1,
    virtualSiliconCanOverrideCpuGate: failedVs.virtualSiliconCanOverrideCpuGate,
    cpuLiveGatePassedStrictTrueOnly:
      failedVs.accepted === false &&
      failedVs.rejectionCodes.includes("REJECTED_CPU_LIVE_GATE_NOT_EXPLICIT_TRUE") &&
      m332.checkIds.includes("cpuLiveGateExplicitTrue"),
    held:
      m332.checkIds.length === 10 &&
      failedVs.accepted === false &&
      failedVs.status === "BLOCKED_FAIL_CLOSED" &&
      production.status === "BLOCKED_FAIL_CLOSED" &&
      production.customerRunStatus === "UNMEASURED_UNTIL_CUSTOMER_RUN" &&
      production.realCustomerRunCount === 0 &&
      failedVs.virtualSiliconCanOverrideCpuGate === false,
  };

  const calibration: M347CalibrationInvariant = {
    totalLiveClasses: m331.m311.totalLiveClasses,
    deficit: m331.m311.deficit,
    globalCalibrationStatus: m331.m311.globalCalibrationStatus,
    globalGuardPreservedVerbatim: m331.m311.globalGuardPreservedVerbatim,
    globalGuardOverridden: m331.m311.globalGuardOverridden,
    boundsWeakened: m331.m311.boundsWeakened,
    syntheticClassesAdded: m331.m311.syntheticClassesAdded,
    syntheticProfilesCountedTowardCpuLive: m331.m311.syntheticProfilesCountedTowardCpuLive,
    looCvMaxFoldResidualPct: m331.m311.looCvMaxFoldResidualPct,
    largestFoldResidualClassId: m331.m311.largestFoldResidualClassId,
    class7AbsoluteResidualPct: m331.class7RootCause.looAbsoluteResidualPct,
    class7ExceedsBound: m331.class7RootCause.looAbsoluteResidualPct > m331.class7RootCause.maxFoldBoundPct,
    held: held.M331 === true,
  };

  const recursiveFrontier: M347RecursiveInvariant = {
    trajectoryLabels: trajectory,
    startSystemValue: m338.progression[0].systemValue,
    frontierSystemValue: m338.frontierSystemValue,
    strictlyMonotoneStructuralValue: m338.strictlyMonotoneStructuralValue,
    noExternalCeilingAssumed: m338.noExternalCeilingAssumed,
    remainingUnexploredNeighborhoods: m338.remainingUnexploredNeighborhoods,
    rollbackVerified: m338.rollbackVerified,
    held: held.M338 === true,
  };

  const transfer: M347TransferInvariant = {
    requiresTargetCpuLiveReverification: m339.governance.requiresTargetCpuLiveReverification,
    blindTransferAllowed: m339.governance.blindTransferAllowed,
    positivePromoted: positive?.promoted === true,
    adaptedPromoted: adapted?.promoted === true,
    negativeRejected: negative?.promoted === false && negative.decision === "REJECTED_NEGATIVE_TRANSFER_TARGET_CPU_LIVE",
    negativeBaselineIntact: negative?.baselineIntactAfterRejection === true,
    held: held.M339 === true,
  };

  const merkle: M347MerkleInvariant = {
    linkCount: m340.chain.links.length,
    merkleRootSha256: m340.merkleRootSha256,
    merkleRootMatchesPinned: m340.merkleRootSha256 === M347_PINNED_MERKLE_ROOT,
    inclusionProofsVerified: m340.inclusionProofsVerified,
    chainValid: m340.chainValidation.valid,
    tamperTotalProbes: m340.tamperAudit.totalProbes,
    tamperTotalCaught: m340.tamperAudit.totalCaught,
    merkleProofProbeCount: proofProbeCount,
    merkleProofProbesAllRejected: m340.merkleProofProbes.allRejected,
    liveDigestsMatchLinks: linkMatch,
    held: held.M340 === true,
  };

  const agentGovernance: M347AgentGovernanceInvariant = {
    stages: [...m341.stages],
    autoMergeAllowed: m341.governance.autoMergeAllowed,
    canModifyProtectedPaths: m341.governance.canModifyProtectedPaths,
    noExternalCeilingAssumed: m341.governance.noExternalCeilingAssumed,
    adversarialProbeCount: m341.adversarialProbeCount,
    adversarialProbesRejectedCount: m341.adversarialProbesRejectedCount,
    held: held.M341 === true,
  };

  const pipelineStages = m342.commercialPilotScope.pipelineStages.map((s) => s.stage);
  const vsAllowed = [...m342.commercialPilotScope.virtualSiliconAllowedStages];
  const commercial: M347CommercialInvariant = {
    frontPageOwner: m320.frontPageOwners[0] ?? "",
    soleFrontPageOwnerIsComputeSilicon: m320.soleFrontPageOwnerIsComputeSilicon,
    retainedVerticalCount: m320.retainedVerticalCount,
    deletedVerticalCount: m320.deletedVerticalCount,
    pipelineStageCount: m342.commercialPilotScope.pipelineStageCount,
    pipelineStages,
    virtualSiliconAllowedStages: vsAllowed,
    virtualSiliconOnlyOnProofAndAcceptance:
      JSON.stringify(vsAllowed) === JSON.stringify(["Proof", "Acceptance"]) &&
      m342.commercialPilotScope.pipelineStages.every((s) =>
        s.virtualSiliconEvidenceAllowed === (s.stage === "Proof" || s.stage === "Acceptance"),
      ),
    realCustomerRunCount: m342.commercialPilotScope.realCustomerRunCount,
    customerSavingsStatus: m342.commercialPilotScope.customerSavingsStatus,
    acceptanceCriterionVerbatim: m342.commercialPilotScope.acceptanceCriterion === M347_ACCEPTANCE_CRITERION,
    m320SealValid: m320Seal,
    held:
      m320.soleFrontPageOwnerIsComputeSilicon === true &&
      m320.frontPageOwners[0] === "compute-silicon" &&
      m320.retainedVerticalCount === 4 &&
      m320.deletedVerticalCount === 0 &&
      m320.allProbesPassed === true &&
      m320Seal === true &&
      m342.commercialPilotScope.pipelineStageCount === 7 &&
      JSON.stringify(vsAllowed) === JSON.stringify(["Proof", "Acceptance"]) &&
      m342.commercialPilotScope.realCustomerRunCount === 0 &&
      m342.commercialPilotScope.customerSavingsStatus === "UNMEASURED_UNTIL_CUSTOMER_RUN" &&
      m342.commercialPilotScope.acceptanceCriterion === M347_ACCEPTANCE_CRITERION &&
      m342.commercialPilotScope.frontPageOwner === "compute-silicon",
  };

  const body = {
    contract: M347_CONTRACT,
    milestone: M347_MILESTONE,
    prPosition: M347_PR_POSITION,
    rolloutSequence: M347_SEQUENCE,
    acceptanceCriterion: M347_ACCEPTANCE_CRITERION,
    auditedMilestoneCount: ledger.length,
    landedMilestoneCount,
    pendingOpenPrMilestoneCount,
    ledger,
    pass4Panels,
    valueConservation,
    cpuLiveGate,
    calibration,
    recursiveFrontier,
    transfer,
    merkle,
    agentGovernance,
    commercial,
    honestyBoundary: M347_HONESTY_BOUNDARY,
    honestyFooter: M347_HONESTY_FOOTER,
    zeroFabricatedLandedClaims,
    allLandedInvariantsHeld,
    m346Status: m346Panel.status,
  };

  return {
    ...body,
    m347FabricConvergenceManifestSha256: sha256Hex(canonicalJson(body)),
  };
}
