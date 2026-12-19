/**
 * aethel.unified-proof-evidence/1 - M174 read-only Unified Proof & Acceptance evidence contract.
 *
 * Pure, browser-safe TypeScript (no node: imports). Imports only the isomorphic SHA-256 helpers and the
 * browser-safe aethel.execution/1 contract constants. It never executes workloads, writes storage, calls an API,
 * or feeds metering, BYOB or arm selection.
 *
 * Two strictly separated evidence sections:
 *   cpuLiveEvidence          CPU_LIVE, liveCustomerEligible = true   (aethel.execution/1 + M173 CPU_LIVE ledger)
 *   virtualResearchEvidence  VIRTUAL_RESEARCH_SIMULATION_ONLY, liveCustomerEligible = false (V1.5, Tetrix, Tetrahedral)
 *
 * The figures below are the sealed results of the M172, M173, V1.5, Tetrix and Tetrahedral certification bundles.
 * scripts/check-m174-unified-proof-evidence.ts re-runs those sealed checks and proves every displayed figure and hash
 * still matches (zero drift). Physical board remains "needs real board".
 */
import { canonicalJson, sha256Hex } from "../aethel-v1/sha256";
import {
  CORE_COMMERCIAL_METRIC,
  EXECUTION_PROTOCOL_VERSION,
  EXECUTION_STAGES,
  HARDWARE_BOUNDARY,
  type CpuFamilyId,
  type ExecutionStage,
  type HardwareBoundary,
} from "../execution-protocol/contract";

export const UNIFIED_PROOF_EVIDENCE_VERSION = "aethel.unified-proof-evidence/1" as const;
export const UNIFIED_PROOF_EVIDENCE_READ_ONLY_LABEL = "READ-ONLY EVIDENCE" as const;
export const UNIFIED_PROOF_EVIDENCE_METRIC = CORE_COMMERCIAL_METRIC;
export const UNIFIED_PROOF_EVIDENCE_PATHS: readonly string[] = Object.freeze(["/workbench/proof", "/workbench/acceptance"]);

export const HARDWARE_BOUNDARY_STRIP =
  'CPU is the sole live customer execution substrate \u00b7 GPU/TPU NOT_AVAILABLE \u00b7 Virtual Silicon SIMULATION_ONLY \u00b7 4D-SCP STUB_ONLY \u00b7 Physical chip NOT_ESTABLISHED \u00b7 Acquisition gate LOCKED (0 of 5) \u00b7 Physical board remains "needs real board"' as const;

export const SEALED_BUNDLE_SHA256 = Object.freeze({
  m172ExecutionProtocol: "8ba70d98dd8e2fbd9f3a024ac495e2fb63040119d3c8dae9f80727874a924e46",
  m173ProductionPersistence: "f0705078dc194bc4bab1f3dc7480c4831b938fb9438d3e2e2160f0d4fd87c464",
  v15VirtualSufficiency: "1568b0c73e593ed627dd53ef6ab921f3526ddefd25d8918edb873b0c55b9dc5d",
  sierpinskiTetrix: "0f25c0bd2035ff5e52d60e0abc3bfe108b2b52aa31c92836466b968f75cd95c5",
  tetrahedralFabricPr169: "822f611f8a7cc86e72dd2082366381d2da847c1fdaf7ebe2aa36ae631b14547b",
  m173CpuLiveLedger: "b98986be589bfa1c694600f3e3ada1b3f398dd3e7bf2b2ad3ffc48c311e78013",
  m173VirtualResearchLedger: "00654d4c017142bbec162ba90f4464d0305b6534b07b1b63fc69bd86132e0b0a",
});

export interface SealedBundleRef {
  readonly id: "M172" | "M173" | "V1.5" | "TETRIX" | "PR169";
  readonly label: string;
  readonly contractVersion: string;
  readonly script: string;
  readonly sha256: string;
  readonly gates: string;
}

export interface CpuFamilyEvidenceRow {
  readonly familyId: CpuFamilyId;
  readonly verifiedRuns: number;
  readonly verifiedUsefulOutcomes: number;
  readonly totalComputeCost: number;
  readonly verifiedUsefulOutcomesPerTotalComputeCost: number;
  readonly round1StrategyId: string;
  readonly round1Metric: number;
  readonly round2StrategyId: string;
  readonly round2SelectionSource: "RECURSED_POLICY";
  readonly round2Metric: number;
  readonly improved: boolean;
}

export interface CpuLiveEvidence {
  readonly sectionId: "cpuLiveEvidence";
  readonly title: "Live Customer Execution (CPU_LIVE)";
  readonly providerClass: "CPU_LIVE";
  readonly liveCustomerEligible: true;
  readonly protocolVersion: typeof EXECUTION_PROTOCOL_VERSION;
  readonly stageOrder: readonly ExecutionStage[];
  readonly metricName: typeof CORE_COMMERCIAL_METRIC;
  readonly computeCostUnit: "deterministic_operation_cost";
  readonly ledgerSchema: "aethel.execution-store-cpu-live-ledger/1";
  readonly ledgerVerifiedReceipts: number;
  readonly ledgerVerifiedUsefulOutcomes: number;
  readonly ledgerTotalComputeCost: number;
  readonly ledgerVerifiedUsefulOutcomesPerTotalComputeCost: number;
  readonly ledgerSha256: string;
  readonly families: readonly CpuFamilyEvidenceRow[];
  readonly m173PersistenceGates: "P1-P7 7/7 PASS";
  readonly m173PersistenceSummary: string;
  readonly sealedBundles: readonly SealedBundleRef[];
}

export interface V15GateBadge {
  readonly gateId: string;
  readonly name: string;
  readonly status: "PASS";
  readonly detail: string;
}

export interface TetrixCrossoverRow {
  readonly regime: "sparse" | "medium" | "dense" | "relational";
  readonly bestCostDepth: 0;
  readonly costSelection: string;
  readonly costSelectionTotalCostCycles: number;
  readonly latencySelection: string;
  readonly latencySelectionCriticalPathCycles: number;
  readonly shallowDepthWinner: "vertex_bridged";
  readonly depth3Winner: "vertex_bridged" | "cavity_hubbed";
}

export interface VirtualResearchEvidence {
  readonly sectionId: "virtualResearchEvidence";
  readonly title: "Separate Virtual-Silicon Research Evidence (SIMULATION_ONLY)";
  readonly separationLabel: "Research & Added Evidence Only (Not Live Customer Execution)";
  readonly providerClass: "VIRTUAL_RESEARCH_SIMULATION_ONLY";
  readonly liveCustomerEligible: false;
  readonly researchEvidenceOnly: true;
  readonly physicalHardwareExcludedFromAcceptance: true;
  readonly physicalBoardStatus: "needs real board";
  readonly v15: {
    readonly contractVersion: "aethel.v15-virtual-sufficiency/1";
    readonly passedGates: 7;
    readonly totalGates: 7;
    readonly gates: readonly V15GateBadge[];
    readonly rtlCoSim: "14/14 live Icarus Verilog 12.0 RTL co-sim vectors";
    readonly coldRestartPersistence: "2/2 cold-restart persistence scenarios PASS";
    readonly cleanEnvReproducibility: "G6 clean-env child process bit-exact";
    readonly physicalTestingBoundaries: "AC6 explicit physical-testing boundaries; physicalHardwareExcludedFromAcceptance=true";
    readonly bundleSha256: string;
  };
  readonly tetrix: {
    readonly contractVersion: "aethel.tetrix-fabric/1";
    readonly depths: "d = 0..3 (1, 4, 16, 64 chips)";
    readonly matrixVerified: "64/64 matrix points verified bit-exact";
    readonly faultRecovery: "8/8 recursive fault scenarios recovered bit-exact";
    readonly crossoverSummary: string;
    readonly crossoverRows: readonly TetrixCrossoverRow[];
    readonly bundleSha256: string;
  };
  readonly tetrahedral: {
    readonly contractVersion: "aethel.tetra-fabric/1";
    readonly chipRange: "1-8 chips";
    readonly gates: "7/7 PASS";
    readonly bundleSha256: string;
  };
  readonly researchLedger: {
    readonly schema: "aethel.execution-store-virtual-research-ledger/1";
    readonly verifiedReceipts: number;
    readonly totalCycleCost: number;
    readonly liveCustomerEligible: false;
    readonly ledgerSha256: string;
  };
  readonly sealedBundles: readonly SealedBundleRef[];
}

export interface UnifiedProofEvidenceSnapshot {
  readonly contractVersion: typeof UNIFIED_PROOF_EVIDENCE_VERSION;
  readonly readOnly: true;
  readonly cpuLiveEvidence: CpuLiveEvidence;
  readonly virtualResearchEvidence: VirtualResearchEvidence;
  readonly hardwareBoundaries: {
    readonly boundary: HardwareBoundary;
    readonly strip: typeof HARDWARE_BOUNDARY_STRIP;
    readonly physicalBoardStatus: "needs real board";
  };
  readonly snapshotSha256: string;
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

const M172_REF: SealedBundleRef = {
  id: "M172",
  label: "M172 aethel.execution/1 Core & Generalization v1",
  contractVersion: EXECUTION_PROTOCOL_VERSION,
  script: "scripts/check-execution-protocol-v1.ts",
  sha256: SEALED_BUNDLE_SHA256.m172ExecutionProtocol,
  gates: "E1-E8 8/8 PASS",
};

const M173_REF: SealedBundleRef = {
  id: "M173",
  label: "M173 production persistence, accounting & operator protocol integration",
  contractVersion: "aethel.execution-store/1",
  script: "scripts/check-m173-production-persistence.ts",
  sha256: SEALED_BUNDLE_SHA256.m173ProductionPersistence,
  gates: "P1-P7 7/7 PASS",
};

const V15_REF: SealedBundleRef = {
  id: "V1.5",
  label: "V1.5 4D-SCP virtual sufficiency proof",
  contractVersion: "aethel.v15-virtual-sufficiency/1",
  script: "scripts/check-v15-virtual-sufficiency.ts",
  sha256: SEALED_BUNDLE_SHA256.v15VirtualSufficiency,
  gates: "G1-G7 7/7 PASS",
};

const TETRIX_REF: SealedBundleRef = {
  id: "TETRIX",
  label: "Recursive Sierpinski tetrix compute fabric",
  contractVersion: "aethel.tetrix-fabric/1",
  script: "scripts/check-sierpinski-tetrix-fabric.ts",
  sha256: SEALED_BUNDLE_SHA256.sierpinskiTetrix,
  gates: "7/7 PASS",
};

const TETRA_REF: SealedBundleRef = {
  id: "PR169",
  label: "Replicated tetrahedral compute fabric (PR #169)",
  contractVersion: "aethel.tetra-fabric/1",
  script: "scripts/check-tetrahedral-compute-fabric.ts",
  sha256: SEALED_BUNDLE_SHA256.tetrahedralFabricPr169,
  gates: "7/7 PASS",
};

const CPU_FAMILIES: readonly CpuFamilyEvidenceRow[] = [
  { familyId: "int-matmul", verifiedRuns: 5, verifiedUsefulOutcomes: 20480, totalComputeCost: 5541888, verifiedUsefulOutcomesPerTotalComputeCost: 0.003695, round1StrategyId: "baseline_scalar", round1Metric: 0.003115, round2StrategyId: "strided_reduced", round2SelectionSource: "RECURSED_POLICY", round2Metric: 0.003891, improved: true },
  { familyId: "int-gram", verifiedRuns: 5, verifiedUsefulOutcomes: 20480, totalComputeCost: 5541888, verifiedUsefulOutcomesPerTotalComputeCost: 0.003695, round1StrategyId: "baseline_scalar", round1Metric: 0.003115, round2StrategyId: "strided_reduced", round2SelectionSource: "RECURSED_POLICY", round2Metric: 0.003891, improved: true },
  { familyId: "int-sort", verifiedRuns: 5, verifiedUsefulOutcomes: 20000, totalComputeCost: 12154221, verifiedUsefulOutcomesPerTotalComputeCost: 0.001646, round1StrategyId: "baseline_scalar", round1Metric: 0.000337, round2StrategyId: "comparator_sort", round2SelectionSource: "RECURSED_POLICY", round2Metric: 0.073351, improved: true },
  { familyId: "modp-convolution", verifiedRuns: 4, verifiedUsefulOutcomes: 1532, totalComputeCost: 575254, verifiedUsefulOutcomesPerTotalComputeCost: 0.002663, round1StrategyId: "baseline_scalar", round1Metric: 0.002071, round2StrategyId: "partitioned_karatsuba32", round2SelectionSource: "RECURSED_POLICY", round2Metric: 0.00312, improved: true },
  { familyId: "modp-poly-square", verifiedRuns: 4, verifiedUsefulOutcomes: 1532, totalComputeCost: 575254, verifiedUsefulOutcomesPerTotalComputeCost: 0.002663, round1StrategyId: "baseline_scalar", round1Metric: 0.002071, round2StrategyId: "partitioned_karatsuba32", round2SelectionSource: "RECURSED_POLICY", round2Metric: 0.00312, improved: true },
];

const V15_GATES: readonly V15GateBadge[] = [
  { gateId: "G1", name: "Correctness", status: "PASS", detail: "14/14 golden vectors bit-exact; RTL co-sim PASS (14/14)" },
  { gateId: "G2", name: "Independence", status: "PASS", detail: "0 violations; physicalBoardIoDependencies=0" },
  { gateId: "G3", name: "Determinism", status: "PASS", detail: "Double-run match; feedback probes 4/4 PASS" },
  { gateId: "G4", name: "Recovery", status: "PASS", detail: "Persistence 2/2 PASS; fault recovery 4/4 PASS" },
  { gateId: "G5", name: "Coverage", status: "PASS", detail: "14/14 required coverage classes verified" },
  { gateId: "G6", name: "Reproducibility", status: "PASS", detail: "Clean-env child process bit-exact deterministic payload" },
  { gateId: "G7", name: "Performance", status: "PASS", detail: "Measured virtual timing and resource use (simulation only)" },
];

const TETRIX_ROWS: readonly TetrixCrossoverRow[] = [
  { regime: "sparse", bestCostDepth: 0, costSelection: "vertex_bridged / EDE / d=0", costSelectionTotalCostCycles: 1032, latencySelection: "vertex_bridged / EDE / d=3", latencySelectionCriticalPathCycles: 127, shallowDepthWinner: "vertex_bridged", depth3Winner: "vertex_bridged" },
  { regime: "medium", bestCostDepth: 0, costSelection: "vertex_bridged / EDE / d=0", costSelectionTotalCostCycles: 4488, latencySelection: "vertex_bridged / FSD / d=3", latencySelectionCriticalPathCycles: 181, shallowDepthWinner: "vertex_bridged", depth3Winner: "vertex_bridged" },
  { regime: "dense", bestCostDepth: 0, costSelection: "vertex_bridged / FSD / d=0", costSelectionTotalCostCycles: 6408, latencySelection: "vertex_bridged / FSD / d=3", latencySelectionCriticalPathCycles: 200, shallowDepthWinner: "vertex_bridged", depth3Winner: "vertex_bridged" },
  { regime: "relational", bestCostDepth: 0, costSelection: "vertex_bridged / FSD / d=0", costSelectionTotalCostCycles: 5192, latencySelection: "cavity_hubbed / FSD / d=3", latencySelectionCriticalPathCycles: 1182, shallowDepthWinner: "vertex_bridged", depth3Winner: "cavity_hubbed" },
];

/** Canonical seal input: the snapshot without its own snapshotSha256 field. */
export function unifiedProofEvidenceSealInput(snapshot: Omit<UnifiedProofEvidenceSnapshot, "snapshotSha256">): string {
  return canonicalJson(snapshot);
}

export function computeUnifiedProofEvidenceSha256(snapshot: Omit<UnifiedProofEvidenceSnapshot, "snapshotSha256">): string {
  return sha256Hex(unifiedProofEvidenceSealInput(snapshot));
}

export function buildUnifiedProofEvidenceSnapshot(): UnifiedProofEvidenceSnapshot {
  const core: Omit<UnifiedProofEvidenceSnapshot, "snapshotSha256"> = {
    contractVersion: UNIFIED_PROOF_EVIDENCE_VERSION,
    readOnly: true,
    cpuLiveEvidence: {
      sectionId: "cpuLiveEvidence",
      title: "Live Customer Execution (CPU_LIVE)",
      providerClass: "CPU_LIVE",
      liveCustomerEligible: true,
      protocolVersion: EXECUTION_PROTOCOL_VERSION,
      stageOrder: EXECUTION_STAGES,
      metricName: CORE_COMMERCIAL_METRIC,
      computeCostUnit: "deterministic_operation_cost",
      ledgerSchema: "aethel.execution-store-cpu-live-ledger/1",
      ledgerVerifiedReceipts: 23,
      ledgerVerifiedUsefulOutcomes: 64024,
      ledgerTotalComputeCost: 24388505,
      ledgerVerifiedUsefulOutcomesPerTotalComputeCost: 0.002625,
      ledgerSha256: SEALED_BUNDLE_SHA256.m173CpuLiveLedger,
      families: CPU_FAMILIES,
      m173PersistenceGates: "P1-P7 7/7 PASS",
      m173PersistenceSummary:
        "Real child-process cold restart recovered the Workspace A self() policy bit-exact; 4/4 on-disk tamper mutations rejected; 13/13 ledger-separation checks; bounded resource limits rejected with zero state mutation.",
      sealedBundles: [M172_REF, M173_REF],
    },
    virtualResearchEvidence: {
      sectionId: "virtualResearchEvidence",
      title: "Separate Virtual-Silicon Research Evidence (SIMULATION_ONLY)",
      separationLabel: "Research & Added Evidence Only (Not Live Customer Execution)",
      providerClass: "VIRTUAL_RESEARCH_SIMULATION_ONLY",
      liveCustomerEligible: false,
      researchEvidenceOnly: true,
      physicalHardwareExcludedFromAcceptance: true,
      physicalBoardStatus: "needs real board",
      v15: {
        contractVersion: "aethel.v15-virtual-sufficiency/1",
        passedGates: 7,
        totalGates: 7,
        gates: V15_GATES,
        rtlCoSim: "14/14 live Icarus Verilog 12.0 RTL co-sim vectors",
        coldRestartPersistence: "2/2 cold-restart persistence scenarios PASS",
        cleanEnvReproducibility: "G6 clean-env child process bit-exact",
        physicalTestingBoundaries: "AC6 explicit physical-testing boundaries; physicalHardwareExcludedFromAcceptance=true",
        bundleSha256: SEALED_BUNDLE_SHA256.v15VirtualSufficiency,
      },
      tetrix: {
        contractVersion: "aethel.tetrix-fabric/1",
        depths: "d = 0..3 (1, 4, 16, 64 chips)",
        matrixVerified: "64/64 matrix points verified bit-exact",
        faultRecovery: "8/8 recursive fault scenarios recovered bit-exact",
        crossoverSummary:
          "Honest crossover: d=0 wins total compute cost across all 4 regimes; vertex_bridged wins shallow depth (d=1, d=2); cavity_hubbed wins d=3 relational on both cost and latency.",
        crossoverRows: TETRIX_ROWS,
        bundleSha256: SEALED_BUNDLE_SHA256.sierpinskiTetrix,
      },
      tetrahedral: {
        contractVersion: "aethel.tetra-fabric/1",
        chipRange: "1-8 chips",
        gates: "7/7 PASS",
        bundleSha256: SEALED_BUNDLE_SHA256.tetrahedralFabricPr169,
      },
      researchLedger: {
        schema: "aethel.execution-store-virtual-research-ledger/1",
        verifiedReceipts: 56,
        totalCycleCost: 596835,
        liveCustomerEligible: false,
        ledgerSha256: SEALED_BUNDLE_SHA256.m173VirtualResearchLedger,
      },
      sealedBundles: [V15_REF, TETRIX_REF, TETRA_REF],
    },
    hardwareBoundaries: {
      boundary: HARDWARE_BOUNDARY,
      strip: HARDWARE_BOUNDARY_STRIP,
      physicalBoardStatus: "needs real board",
    },
  };
  return deepFreeze({ ...core, snapshotSha256: computeUnifiedProofEvidenceSha256(core) });
}

export function verifyUnifiedProofEvidenceSeal(snapshot: UnifiedProofEvidenceSnapshot): boolean {
  const { snapshotSha256, ...core } = snapshot;
  return computeUnifiedProofEvidenceSha256(core) === snapshotSha256;
}

export type UnifiedProofEvidenceSeparation =
  | { readonly ok: true }
  | { readonly ok: false; readonly problems: readonly string[] };

/** Structural separation guard: CPU_LIVE and virtual research must never mix. */
export function checkUnifiedProofEvidenceSeparation(snapshot: UnifiedProofEvidenceSnapshot): UnifiedProofEvidenceSeparation {
  const problems: string[] = [];
  const cpu = snapshot.cpuLiveEvidence;
  const vr = snapshot.virtualResearchEvidence;
  if (cpu.providerClass !== "CPU_LIVE" || cpu.liveCustomerEligible !== true) problems.push("cpuLiveEvidence class mismatch");
  if (vr.providerClass !== "VIRTUAL_RESEARCH_SIMULATION_ONLY" || vr.liveCustomerEligible !== false) problems.push("virtualResearchEvidence class mismatch");
  if (vr.researchLedger.liveCustomerEligible !== false) problems.push("research ledger marked live-eligible");
  const cpuText = JSON.stringify(cpu);
  if (/scp4d_|tetrix_|SIMULATION_ONLY|1568b0c7|0f25c0bd|822f611f|00654d4c/.test(cpuText)) problems.push("virtual research content inside cpuLiveEvidence");
  const vrText = JSON.stringify(vr);
  if (/b98986be|"CPU_LIVE"/.test(vrText)) problems.push("CPU_LIVE ledger content inside virtualResearchEvidence");
  return problems.length === 0 ? { ok: true } : { ok: false, problems };
}
