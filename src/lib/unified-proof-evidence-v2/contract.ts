/**
 * aethel.unified-proof-evidence/2 - M177 read-only Unified Proof & Acceptance Evidence v2 contract.
 *
 * Pure, browser-safe TypeScript (zero node: imports). Imports only isomorphic SHA-256 helpers and
 * browser-safe aethel.execution/1 contract constants. Never executes workloads, writes storage,
 * calls an API, or feeds metering, BYOB or arm selection.
 *
 * Two strictly separated evidence panes:
 *   Pane 1 (cpuLiveGeneralization): CPU_LIVE, liveCustomerEligible = true
 *     Sealed M175 Cross-Family Generalization v2 + real host CPU calibration reference.
 *   Pane 2 (virtualSiliconFoundry): VIRTUAL_SILICON_SIMULATION_ONLY, liveCustomerEligible = false
 *     Sealed M176 Virtual Silicon Foundry & Reusable Design Network (zero physical-board prerequisite).
 *
 * Plus a Cross-Milestone Seal Continuity Index linking M172, M173, M174, M175, M176, V1.5, Tetrix,
 * and PR #169 on one read-only card rendered strictly on /workbench/proof and /workbench/acceptance.
 */
import { canonicalJson, sha256Hex } from "../aethel-v1/sha256";
import {
  CORE_COMMERCIAL_METRIC,
  HARDWARE_BOUNDARY,
  type HardwareBoundary,
} from "../execution-protocol/contract";

export const UNIFIED_PROOF_EVIDENCE_V2_CONTRACT = "aethel.unified-proof-evidence/2" as const;
export const UNIFIED_PROOF_EVIDENCE_V2_READ_ONLY_LABEL = "READ-ONLY EVIDENCE" as const;
export const UNIFIED_PROOF_EVIDENCE_V2_METRIC = CORE_COMMERCIAL_METRIC;
export const ALLOWED_EVIDENCE_V2_ROUTES: readonly string[] = Object.freeze([
  "/workbench/proof",
  "/workbench/acceptance",
]);

export const UNIFIED_PROOF_EVIDENCE_V2_BOUNDARY_STRIP =
  'CPU is the sole live customer execution substrate · GPU/TPU NOT_AVAILABLE · Virtual Silicon SIMULATION_ONLY · 4D-SCP STUB_ONLY · Physical chip NOT_ESTABLISHED · Acquisition gate LOCKED (0 of 5) · Physical board remains "needs real board".' as const;

export const SEALED_CHAIN_V2_SHA256 = Object.freeze({
  m172ExecutionProtocol: "8ba70d98dd8e2fbd9f3a024ac495e2fb63040119d3c8dae9f80727874a924e46",
  m173ProductionPersistence: "f0705078dc194bc4bab1f3dc7480c4831b938fb9438d3e2e2160f0d4fd87c464",
  m174UnifiedProofSnapshot: "ec0101a57367f094ca372575a10bba5d90eccab7769c9c101d536ebe30aa3007",
  m175GeneralizationV2Bundle: "613737f1fcd67d62b768eeff242b591d21a75f6d68291676be53d67effd6a074",
  m175TransferModel: "bec06b566d59c4846c346d6043b9f4cf5e248ff30736a7227b3f6f14f8552806",
  m175CpuLiveLedger: "ddc88768ebb6f8f6c2d274e23b5a20155e341525da4584d81ce82b7cd9c191e2",
  m175VirtualResearchLedger: "8c9da2ff716e6f5a05061e0cfa3d08063a735555cd73606ac79fabcd05eb08c7",
  m176FoundryNetworkBundle: "7633239a662eeca136a772aa37da69321d228cc50f23d075edb7130407fbf2eb",
  m176RegistryManifest: "6f99403dbdda7468bcb239200f87274fd536dc51a73b7fabf9e011b01156453e",
  v15VirtualSufficiency: "1568b0c73e593ed627dd53ef6ab921f3526ddefd25d8918edb873b0c55b9dc5d",
  sierpinskiTetrix: "0f25c0bd2035ff5e52d60e0abc3bfe108b2b52aa31c92836466b968f75cd95c5",
  tetrahedralFabricPr169: "822f611f8a7cc86e72dd2082366381d2da847c1fdaf7ebe2aa36ae631b14547b",
});

export type FoundryVerticalId =
  | "compute_silicon"
  | "physical_ai_robotics"
  | "telematics_governance";

export interface HostCalibrationReference {
  readonly referenceNote: string;
  readonly achievedCustomerSavingsClaim: false;
  readonly baselineWallMs: number;
  readonly zeroShotWallMs: number;
  readonly wallSpeedupRatio: number;
  readonly cpuSpeedupRatio: number;
  readonly spearmanRankCorrelation: number;
  readonly pairwiseMonotonicConcordance: number;
  readonly beatsOrMatchesBaselineCount: number;
  readonly totalHeldOutInstances: number;
}

export interface CpuLiveGeneralizationPane {
  readonly paneId: "cpuLiveGeneralization";
  readonly title: "Live Customer Generalization & Host CPU Calibration (M175)";
  readonly providerClass: "CPU_LIVE";
  readonly liveCustomerEligible: true;
  readonly contractVersion: "aethel.generalization-v2/1";
  readonly metricName: typeof CORE_COMMERCIAL_METRIC;
  readonly calibrationNotice: "Live CPU execution calibration evidence only; not achieved customer savings.";
  readonly bundleSha256: string;
  readonly transferModelSha256: string;
  readonly cpuLiveLedgerSha256: string;
  readonly virtualResearchLedgerSha256: string;
  readonly trainFamilyIds: readonly string[];
  readonly heldOutFamilyIds: readonly string[];
  readonly unseenHeldOutInstances: number;
  readonly oracleBestHits: number;
  readonly independentOracleId: "independent-reference-oracle/1";
  readonly independentOraclePassCount: number;
  readonly independentOracleTotalCount: number;
  readonly meanImprovementRatioVsBaseline: number;
  readonly minImprovementRatioVsBaseline: number;
  readonly maxRegretVsOracleBest: number;
  readonly cpuLiveReceiptCount: number;
  readonly virtualResearchReceiptCount: number;
  readonly crossLedgerContaminationCount: 0;
  readonly coldRestartExactMatch: true;
  readonly gatesSummary: "X1-X8 8/8 PASS";
  readonly hostCalibrationReference: HostCalibrationReference;
}

export interface FoundryArenaChampionRow {
  readonly assetId: string;
  readonly workloadId: string;
  readonly vertical: FoundryVerticalId;
  readonly primaryVertical: boolean;
  readonly topologyFamily: "hybrid_hierarchical_tetrix";
  readonly recursionDepth: number;
  readonly nodeCount: number;
  readonly baselineTopology: "flat_mesh_baseline";
  readonly efficiencyRatioVsBaseline: number;
  readonly licenseTerms: string;
  readonly parentAssetId: string | null;
  readonly forkDepth: number;
  readonly oracleCertified: true;
  readonly assetSha256: string;
}

export interface FoundryForkLineageSummary {
  readonly parentAssetId: "shiyan-chip-compute-sparse-v1";
  readonly childAssetId: "shiyan-chip-compute-sparse-scaled-v2";
  readonly forkDepth: 1;
  readonly lineagePath: "shiyan-chip-compute-sparse-v1 -> shiyan-chip-compute-sparse-scaled-v2";
  readonly lineageVerified: true;
  readonly childEfficiencyRatioVsBaseline: number;
}

export interface VirtualSiliconFoundryPane {
  readonly paneId: "virtualSiliconFoundry";
  readonly title: "Virtual Silicon Foundry & Reusable Design Network (M176)";
  readonly separationLabel: "Research & Added Evidence Only · Zero Physical-Board Prerequisite";
  readonly providerClass: "VIRTUAL_SILICON_SIMULATION_ONLY";
  readonly liveCustomerEligible: false;
  readonly physicalBoardRequired: false;
  readonly physicalHardwareExcludedFromAcceptance: true;
  readonly physicalBoardStatus: "needs real board";
  readonly contractVersion: "aethel.foundry-network/1";
  readonly metricName: typeof CORE_COMMERCIAL_METRIC;
  readonly bundleSha256: string;
  readonly registryManifestSha256: string;
  readonly publishedAssetCount: number;
  readonly independentOracleId: "independent-foundry-oracle/1";
  readonly independentOraclePassCount: number;
  readonly independentOracleTotalCount: number;
  readonly tamperRejectionsPassed: number;
  readonly tamperRejectionsTotal: number;
  readonly unboundedWorkloadRejectionsPassed: number;
  readonly unboundedWorkloadRejectionsTotal: number;
  readonly cpuLiveContaminationCount: 0;
  readonly coldRestartExactMatch: true;
  readonly gatesSummary: "F1-F8 8/8 PASS";
  readonly computeSiliconPrimaryChampions: readonly FoundryArenaChampionRow[];
  readonly separatedVerticalDescriptors: readonly FoundryArenaChampionRow[];
  readonly forkLineage: FoundryForkLineageSummary;
}

export interface SealContinuityEntry {
  readonly id: "M172" | "M173" | "M174" | "M175" | "M176" | "V1.5" | "TETRIX" | "PR169";
  readonly label: string;
  readonly contractVersion: string;
  readonly substrateClass: "CPU_LIVE" | "VIRTUAL_SILICON_SIMULATION_ONLY" | "UNIFIED_READ_ONLY";
  readonly liveCustomerEligible: boolean;
  readonly script: string;
  readonly sha256: string;
  readonly gates: string;
}

export interface UnifiedProofEvidenceV2Payload {
  readonly contractVersion: typeof UNIFIED_PROOF_EVIDENCE_V2_CONTRACT;
  readonly readOnly: true;
  readonly allowedRoutes: readonly string[];
  readonly cpuLiveGeneralization: CpuLiveGeneralizationPane;
  readonly virtualSiliconFoundry: VirtualSiliconFoundryPane;
  readonly sealContinuityIndex: readonly SealContinuityEntry[];
  readonly hardwareBoundaries: {
    readonly boundary: HardwareBoundary;
    readonly strip: typeof UNIFIED_PROOF_EVIDENCE_V2_BOUNDARY_STRIP;
    readonly physicalBoardStatus: "needs real board";
  };
}

export interface UnifiedProofEvidenceV2Snapshot extends UnifiedProofEvidenceV2Payload {
  readonly snapshotSha256: string;
}

export function deepFreeze<T>(value: T): Readonly<T> {
  if (value !== null && typeof value === "object") {
    Object.freeze(value);
    for (const key of Object.keys(value as Record<string, unknown>)) {
      const child = (value as Record<string, unknown>)[key];
      if (child !== null && typeof child === "object" && !Object.isFrozen(child)) {
        deepFreeze(child);
      }
    }
  }
  return value;
}

export function buildUnifiedProofEvidenceV2Snapshot(): Readonly<UnifiedProofEvidenceV2Snapshot> {
  const payload: UnifiedProofEvidenceV2Payload = {
    contractVersion: UNIFIED_PROOF_EVIDENCE_V2_CONTRACT,
    readOnly: true,
    allowedRoutes: ALLOWED_EVIDENCE_V2_ROUTES,
    cpuLiveGeneralization: {
      paneId: "cpuLiveGeneralization",
      title: "Live Customer Generalization & Host CPU Calibration (M175)",
      providerClass: "CPU_LIVE",
      liveCustomerEligible: true,
      contractVersion: "aethel.generalization-v2/1",
      metricName: UNIFIED_PROOF_EVIDENCE_V2_METRIC,
      calibrationNotice: "Live CPU execution calibration evidence only; not achieved customer savings.",
      bundleSha256: SEALED_CHAIN_V2_SHA256.m175GeneralizationV2Bundle,
      transferModelSha256: SEALED_CHAIN_V2_SHA256.m175TransferModel,
      cpuLiveLedgerSha256: SEALED_CHAIN_V2_SHA256.m175CpuLiveLedger,
      virtualResearchLedgerSha256: SEALED_CHAIN_V2_SHA256.m175VirtualResearchLedger,
      trainFamilyIds: [
        "train-sparse-matvec",
        "train-dense-stencil-1d",
        "train-key-aggregate",
        "train-sparse-reach-weights",
      ],
      heldOutFamilyIds: [
        "heldout-banded-spmv",
        "heldout-2d-separable-filter",
        "heldout-multikey-window-join",
        "heldout-dag-critical-path",
      ],
      unseenHeldOutInstances: 8,
      oracleBestHits: 8,
      independentOracleId: "independent-reference-oracle/1",
      independentOraclePassCount: 8,
      independentOracleTotalCount: 8,
      meanImprovementRatioVsBaseline: 97.883277,
      minImprovementRatioVsBaseline: 4.629145,
      maxRegretVsOracleBest: 0,
      cpuLiveReceiptCount: 8,
      virtualResearchReceiptCount: 2,
      crossLedgerContaminationCount: 0,
      coldRestartExactMatch: true,
      gatesSummary: "X1-X8 8/8 PASS",
      hostCalibrationReference: {
        referenceNote:
          "Sealed host CPU reference run via process.hrtime.bigint() and process.cpuUsage(); live host timings vary by runner and are excluded from deterministic bundleSha256.",
        achievedCustomerSavingsClaim: false,
        baselineWallMs: 66.136,
        zeroShotWallMs: 6.481,
        wallSpeedupRatio: 10.205,
        cpuSpeedupRatio: 11.047,
        spearmanRankCorrelation: 0.861765,
        pairwiseMonotonicConcordance: 0.858333,
        beatsOrMatchesBaselineCount: 8,
        totalHeldOutInstances: 8,
      },
    },
    virtualSiliconFoundry: {
      paneId: "virtualSiliconFoundry",
      title: "Virtual Silicon Foundry & Reusable Design Network (M176)",
      separationLabel: "Research & Added Evidence Only · Zero Physical-Board Prerequisite",
      providerClass: "VIRTUAL_SILICON_SIMULATION_ONLY",
      liveCustomerEligible: false,
      physicalBoardRequired: false,
      physicalHardwareExcludedFromAcceptance: true,
      physicalBoardStatus: "needs real board",
      contractVersion: "aethel.foundry-network/1",
      metricName: UNIFIED_PROOF_EVIDENCE_V2_METRIC,
      bundleSha256: SEALED_CHAIN_V2_SHA256.m176FoundryNetworkBundle,
      registryManifestSha256: SEALED_CHAIN_V2_SHA256.m176RegistryManifest,
      publishedAssetCount: 5,
      independentOracleId: "independent-foundry-oracle/1",
      independentOraclePassCount: 5,
      independentOracleTotalCount: 5,
      tamperRejectionsPassed: 3,
      tamperRejectionsTotal: 3,
      unboundedWorkloadRejectionsPassed: 3,
      unboundedWorkloadRejectionsTotal: 3,
      cpuLiveContaminationCount: 0,
      coldRestartExactMatch: true,
      gatesSummary: "F1-F8 8/8 PASS",
      computeSiliconPrimaryChampions: [
        {
          assetId: "shiyan-chip-compute-sparse-v1",
          workloadId: "compute-sparse-tensor-v1",
          vertical: "compute_silicon",
          primaryVertical: true,
          topologyFamily: "hybrid_hierarchical_tetrix",
          recursionDepth: 3,
          nodeCount: 64,
          baselineTopology: "flat_mesh_baseline",
          efficiencyRatioVsBaseline: 5.145704,
          licenseTerms: "SHIYAN-COMMERCIAL-ROYALTY-1.0",
          parentAssetId: null,
          forkDepth: 0,
          oracleCertified: true,
          assetSha256: "2b356a30d7bff8df4731e7f81ab3742e7577f644afed9c2862b69dcf117ee307",
        },
        {
          assetId: "shiyan-chip-compute-relational-v1",
          workloadId: "compute-relational-graph-v1",
          vertical: "compute_silicon",
          primaryVertical: true,
          topologyFamily: "hybrid_hierarchical_tetrix",
          recursionDepth: 2,
          nodeCount: 16,
          baselineTopology: "flat_mesh_baseline",
          efficiencyRatioVsBaseline: 6.476756,
          licenseTerms: "SHIYAN-COMMERCIAL-ROYALTY-1.0",
          parentAssetId: null,
          forkDepth: 0,
          oracleCertified: true,
          assetSha256: "90cc6de88a636e0404ec05bd8b797d9bda4a1241822ecfce01fc73a3172f8833",
        },
        {
          assetId: "shiyan-chip-compute-sparse-scaled-v2",
          workloadId: "compute-sparse-tensor-scaled-v2",
          vertical: "compute_silicon",
          primaryVertical: true,
          topologyFamily: "hybrid_hierarchical_tetrix",
          recursionDepth: 2,
          nodeCount: 16,
          baselineTopology: "flat_mesh_baseline",
          efficiencyRatioVsBaseline: 7.378955,
          licenseTerms: "SHIYAN-COMMERCIAL-ROYALTY-1.0",
          parentAssetId: "shiyan-chip-compute-sparse-v1",
          forkDepth: 1,
          oracleCertified: true,
          assetSha256: "98c0dd362011e44a87da919d67c32510e8e587c7afc7870f1ad260e6f0bbc1db",
        },
      ],
      separatedVerticalDescriptors: [
        {
          assetId: "shiyan-chip-robotics-fusion-v1",
          workloadId: "robotics-sensor-fusion-v1",
          vertical: "physical_ai_robotics",
          primaryVertical: false,
          topologyFamily: "hybrid_hierarchical_tetrix",
          recursionDepth: 2,
          nodeCount: 16,
          baselineTopology: "flat_mesh_baseline",
          efficiencyRatioVsBaseline: 2.964276,
          licenseTerms: "SHIYAN-OPEN-EVAL-1.0",
          parentAssetId: null,
          forkDepth: 0,
          oracleCertified: true,
          assetSha256: "9f9054e1611ec591ab3042ce2032b5d45300d8f2100ee366e54ae36806563fa0",
        },
        {
          assetId: "shiyan-chip-telematics-policy-v1",
          workloadId: "telematics-fleet-policy-v1",
          vertical: "telematics_governance",
          primaryVertical: false,
          topologyFamily: "hybrid_hierarchical_tetrix",
          recursionDepth: 2,
          nodeCount: 16,
          baselineTopology: "flat_mesh_baseline",
          efficiencyRatioVsBaseline: 4.140873,
          licenseTerms: "SHIYAN-OPEN-EVAL-1.0",
          parentAssetId: null,
          forkDepth: 0,
          oracleCertified: true,
          assetSha256: "5b78f9bbc176db2d3adabd6970381bbee5310dc3c7857ce7aba652c1d7b66af2",
        },
      ],
      forkLineage: {
        parentAssetId: "shiyan-chip-compute-sparse-v1",
        childAssetId: "shiyan-chip-compute-sparse-scaled-v2",
        forkDepth: 1,
        lineagePath: "shiyan-chip-compute-sparse-v1 -> shiyan-chip-compute-sparse-scaled-v2",
        lineageVerified: true,
        childEfficiencyRatioVsBaseline: 7.378955,
      },
    },
    sealContinuityIndex: [
      {
        id: "M172",
        label: "Execution Protocol & Workspace A self()",
        contractVersion: "aethel.execution/1",
        substrateClass: "CPU_LIVE",
        liveCustomerEligible: true,
        script: "scripts/check-execution-protocol-v1.ts",
        sha256: SEALED_CHAIN_V2_SHA256.m172ExecutionProtocol,
        gates: "E1-E8 8/8 PASS",
      },
      {
        id: "M173",
        label: "Production Persistence & Ledger Separation",
        contractVersion: "aethel.execution-store/1",
        substrateClass: "CPU_LIVE",
        liveCustomerEligible: true,
        script: "scripts/check-m173-production-persistence.ts",
        sha256: SEALED_CHAIN_V2_SHA256.m173ProductionPersistence,
        gates: "P1-P7 7/7 PASS",
      },
      {
        id: "M174",
        label: "Unified Proof & Acceptance Evidence v1",
        contractVersion: "aethel.unified-proof-evidence/1",
        substrateClass: "UNIFIED_READ_ONLY",
        liveCustomerEligible: false,
        script: "scripts/check-m174-unified-proof-evidence.ts",
        sha256: SEALED_CHAIN_V2_SHA256.m174UnifiedProofSnapshot,
        gates: "U1-U7 snapshot sealed",
      },
      {
        id: "M175",
        label: "Cross-Family Generalization v2 & Host CPU Calibration",
        contractVersion: "aethel.generalization-v2/1",
        substrateClass: "CPU_LIVE",
        liveCustomerEligible: true,
        script: "scripts/check-m175-generalization-v2.ts",
        sha256: SEALED_CHAIN_V2_SHA256.m175GeneralizationV2Bundle,
        gates: "X1-X8 8/8 PASS",
      },
      {
        id: "M176",
        label: "Virtual Silicon Foundry & Reusable Design Network",
        contractVersion: "aethel.foundry-network/1",
        substrateClass: "VIRTUAL_SILICON_SIMULATION_ONLY",
        liveCustomerEligible: false,
        script: "scripts/check-m176-foundry-network.ts",
        sha256: SEALED_CHAIN_V2_SHA256.m176FoundryNetworkBundle,
        gates: "F1-F8 8/8 PASS",
      },
      {
        id: "V1.5",
        label: "4D-SCP Virtual Sufficiency & RTL Co-Sim",
        contractVersion: "aethel.v15-virtual-sufficiency/1",
        substrateClass: "VIRTUAL_SILICON_SIMULATION_ONLY",
        liveCustomerEligible: false,
        script: "scripts/check-v15-virtual-sufficiency.ts",
        sha256: SEALED_CHAIN_V2_SHA256.v15VirtualSufficiency,
        gates: "G1-G7 7/7 PASS",
      },
      {
        id: "TETRIX",
        label: "Recursive Sierpiński Tetrix Fabric (d=0..3)",
        contractVersion: "aethel.sierpinski-tetrix/1",
        substrateClass: "VIRTUAL_SILICON_SIMULATION_ONLY",
        liveCustomerEligible: false,
        script: "scripts/check-sierpinski-tetrix-fabric.ts",
        sha256: SEALED_CHAIN_V2_SHA256.sierpinskiTetrix,
        gates: "7/7 PASS",
      },
      {
        id: "PR169",
        label: "Replicated Tetrahedral Compute Fabric",
        contractVersion: "aethel.tetra-fabric/1",
        substrateClass: "VIRTUAL_SILICON_SIMULATION_ONLY",
        liveCustomerEligible: false,
        script: "scripts/check-tetrahedral-compute-fabric.ts",
        sha256: SEALED_CHAIN_V2_SHA256.tetrahedralFabricPr169,
        gates: "7/7 PASS",
      },
    ],
    hardwareBoundaries: {
      boundary: HARDWARE_BOUNDARY,
      strip: UNIFIED_PROOF_EVIDENCE_V2_BOUNDARY_STRIP,
      physicalBoardStatus: "needs real board",
    },
  };

  const snapshotSha256 = sha256Hex(canonicalJson(payload));
  return deepFreeze({
    ...payload,
    snapshotSha256,
  });
}

export function verifyUnifiedProofEvidenceV2SnapshotSeal(
  snapshot: Readonly<UnifiedProofEvidenceV2Snapshot>,
): boolean {
  const { snapshotSha256, ...payload } = snapshot;
  return sha256Hex(canonicalJson(payload)) === snapshotSha256;
}
