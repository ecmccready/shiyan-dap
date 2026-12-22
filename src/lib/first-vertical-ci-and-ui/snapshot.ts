/**
 * Read-only static snapshot for the M196 Multiscale Virtual Silicon Differentiation
 * evidence card (aethel.first-vertical-ci-and-ui/1).
 *
 * Grounded in the controlled verification outputs of M194 (multiscale
 * CELL -> CLUSTER -> GLOBAL differentiation over real CPU_LIVE baselines) and
 * M193 (multi-instance cloud persistence handoff for M188-M191). Modeled scaling
 * factors are deterministic SIMULATION_ONLY model values; CPU_LIVE timing values
 * are host-dependent measurements from one controlled internal run. Structural
 * results are re-verified live by scripts/check-m196-first-vertical-ci-and-ui.ts.
 *
 * Browser-safe: zero node: imports, zero network calls, zero runtime side effects.
 */
import {
  BOUNDARY_STRIP,
  CORE_VALUE_METRIC,
  FIRST_VERTICAL_CI_AND_UI_CONTRACT,
  HONEST_SUBSTRATE_STATUS,
  MULTISCALE_EVIDENCE_SNAPSHOT_SCHEMA,
  digestOf,
  verifyMultiscaleEvidenceSnapshot,
  type MultiscaleEvidenceSnapshot,
  type MultiscaleEvidenceSnapshotPayload,
} from "./contract";

export const MULTISCALE_SNAPSHOT_LABEL =
  "Controlled internal CPU_LIVE baselines paired with SIMULATION_ONLY (evidenceOnly: true) multiscale differentiation models; not customer production telemetry and not a physical chip benchmark." as const;

export const MULTISCALE_EVIDENCE_SNAPSHOT_PAYLOAD: MultiscaleEvidenceSnapshotPayload = {
  schema: MULTISCALE_EVIDENCE_SNAPSHOT_SCHEMA,
  contract: FIRST_VERTICAL_CI_AND_UI_CONTRACT,
  boundaryStrip: BOUNDARY_STRIP,
  substrateStatus: HONEST_SUBSTRATE_STATUS,
  coreValueMetric: CORE_VALUE_METRIC,
  multiscaleDifferentiation: {
    milestone: "M194",
    contract: "aethel.multiscale-virtual-chip/1",
    substrate: "SIMULATION_ONLY",
    evidenceOnly: true,
    modelLabel: "SIMULATION_ONLY_MODEL",
    benchmarkClass: "NOT_A_PHYSICAL_CHIP_BENCHMARK",
    scaleTiers: ["CELL", "CLUSTER", "GLOBAL"],
    normalization: "Modeled relative scaling factors normalized to CELL = 1.0",
    profileCount: 15,
    rows: [
      {
        workloadFamily: "int-matmul",
        workloadStructure: "COMPUTE_DENSE",
        cpuLiveBaselineBitExact: true,
        cellModeledFactor: 1,
        clusterModeledFactor: 4.320774,
        globalModeledFactor: 1.742627,
        globalOverClusterModeledFactor: 0.403314,
        bottleneckByTier: { CELL: "COMPUTE_BOUND", CLUSTER: "INTERCONNECT_BOUND", GLOBAL: "INTERCONNECT_BOUND" },
        globalBelowClusterAtDefaultSize: true,
      },
      {
        workloadFamily: "int-gram",
        workloadStructure: "COMPUTE_DENSE",
        cpuLiveBaselineBitExact: true,
        cellModeledFactor: 1,
        clusterModeledFactor: 4.001803,
        globalModeledFactor: 1.585247,
        globalOverClusterModeledFactor: 0.396133,
        bottleneckByTier: { CELL: "COMPUTE_BOUND", CLUSTER: "INTERCONNECT_BOUND", GLOBAL: "INTERCONNECT_BOUND" },
        globalBelowClusterAtDefaultSize: true,
      },
      {
        workloadFamily: "int-sort",
        workloadStructure: "COMPARISON_MEMORY",
        cpuLiveBaselineBitExact: true,
        cellModeledFactor: 1,
        clusterModeledFactor: 4.606256,
        globalModeledFactor: 1.563484,
        globalOverClusterModeledFactor: 0.339426,
        bottleneckByTier: { CELL: "COMPUTE_BOUND", CLUSTER: "INTERCONNECT_BOUND", GLOBAL: "INTERCONNECT_BOUND" },
        globalBelowClusterAtDefaultSize: true,
      },
      {
        workloadFamily: "modp-convolution",
        workloadStructure: "MODULAR_POLYNOMIAL",
        cpuLiveBaselineBitExact: true,
        cellModeledFactor: 1,
        clusterModeledFactor: 3.48584,
        globalModeledFactor: 1.310133,
        globalOverClusterModeledFactor: 0.375844,
        bottleneckByTier: { CELL: "COMPUTE_BOUND", CLUSTER: "INTERCONNECT_BOUND", GLOBAL: "INTERCONNECT_BOUND" },
        globalBelowClusterAtDefaultSize: true,
      },
      {
        workloadFamily: "modp-poly-square",
        workloadStructure: "MODULAR_POLYNOMIAL",
        cpuLiveBaselineBitExact: true,
        cellModeledFactor: 1,
        clusterModeledFactor: 3.520095,
        globalModeledFactor: 1.341401,
        globalOverClusterModeledFactor: 0.38107,
        bottleneckByTier: { CELL: "COMPUTE_BOUND", CLUSTER: "INTERCONNECT_BOUND", GLOBAL: "INTERCONNECT_BOUND" },
        globalBelowClusterAtDefaultSize: true,
      },
    ],
    globalBelowClusterFamilies: 5,
    overheadNote:
      "At default problem sizes the modeled GLOBAL tier pays more inter-cluster coordination overhead than it gains, so its modeled factor sits below CLUSTER for all 5 families. Topology parameters are explicit modeling assumptions, not silicon measurements.",
    deterministicModelProjectionSha256: "ea8fbe3d67d70a361e286185290dd26bbc88a83c6e410a738c68425eb50aa581",
    deterministicAcrossRuns: true,
    cpuLiveBaseline: {
      substrate: "CPU_LIVE",
      familiesEvaluated: 5,
      verifiedBitExactFamilies: 5,
      verifiedOutcomes: 15,
      totalComputeCostCpuMs: 417.545,
      outcomesPerComputeSecond: 35.924272,
      unverifiedAdmissions: 0,
      note: "Real measured CPU_LIVE baseline reconciled separately from SIMULATION_ONLY architectural scaling models.",
    },
  },
  cloudReadiness: {
    milestone: "M193",
    contract: "aethel.first-vertical-cloud-persistence/1",
    verificationBackend: "DETERMINISTIC_IN_MEMORY_TRANSACTIONAL_SQL",
    liveNeonPostgres: "AWAITING_FOUNDER_NEON_WALKTHROUGH",
    ddlAutoApplied: false,
    schemaLocation: "src/lib/first-vertical-cloud-persistence/schema/",
    dbMigrationsEdited: false,
    rows: [
      { subsystem: "M188_COORDINATION", milestone: "M188", instanceAToInstanceBHandoff: "VERIFIED", sealPreserved: true, auditChainContinued: true, optimisticEpochFencing: "ENFORCED", oneByteTamperDetection: "REJECTED" },
      { subsystem: "M189_ONBOARDING", milestone: "M189", instanceAToInstanceBHandoff: "VERIFIED", sealPreserved: true, auditChainContinued: true, optimisticEpochFencing: "ENFORCED", oneByteTamperDetection: "REJECTED" },
      { subsystem: "M190_ACQUISITION", milestone: "M190", instanceAToInstanceBHandoff: "VERIFIED", sealPreserved: true, auditChainContinued: true, optimisticEpochFencing: "ENFORCED", oneByteTamperDetection: "REJECTED" },
      { subsystem: "M191_PROGRESSION", milestone: "M191", instanceAToInstanceBHandoff: "VERIFIED", sealPreserved: true, auditChainContinued: true, optimisticEpochFencing: "ENFORCED", oneByteTamperDetection: "REJECTED" },
    ],
    note: "Verified against the deterministic in-memory transactional SQL executor. The additive idempotent DDL is not auto-applied; live Neon Postgres wiring awaits the founder walkthrough.",
  },
  hardwarePathway: {
    physicalChip: "NOT_ESTABLISHED",
    physicalBoard: "needs real board",
    items: [
      { requirementId: "HW-1", requirement: "RTL synthesis of the modeled CELL / CLUSTER / GLOBAL fabric on a target implementation fabric", status: "NOT_ESTABLISHED" },
      { requirementId: "HW-2", requirement: "Place-and-route with timing closure at the target clock", status: "NOT_ESTABLISHED" },
      { requirementId: "HW-3", requirement: "Static timing, power and area sign-off against the synthesized netlist", status: "NOT_ESTABLISHED" },
      { requirementId: "HW-4", requirement: "Tape-out or FPGA mapping followed by physical board bring-up: needs real board", status: "NOT_ESTABLISHED" },
      { requirementId: "HW-5", requirement: "Independent physical measurement on the real board, compared bit-exactly with the CPU_LIVE baseline", status: "NOT_ESTABLISHED" },
    ],
  },
  regressionScope: {
    liveMilestones: ["M188", "M189", "M190", "M191", "M192", "M193", "M194"],
    m195Dossier: "PENDING_PR_204_MERGE",
    note: "M195 (PR #204) is not on main at the time of this build; the unified gate covers live M188-M194 and records M195 as pending.",
  },
  externalActionsExecuted: 0,
};

export const MULTISCALE_EVIDENCE_SNAPSHOT: MultiscaleEvidenceSnapshot = Object.freeze({
  ...MULTISCALE_EVIDENCE_SNAPSHOT_PAYLOAD,
  snapshotSha256: digestOf(MULTISCALE_EVIDENCE_SNAPSHOT_PAYLOAD),
});

export function multiscaleEvidenceSnapshotIntegrityOk(): boolean {
  return verifyMultiscaleEvidenceSnapshot(MULTISCALE_EVIDENCE_SNAPSHOT);
}
