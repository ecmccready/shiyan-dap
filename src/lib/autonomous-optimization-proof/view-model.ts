/**
 * M180 - read-only customer evidence view model (aethel.autonomous-optimization-proof/1).
 *
 * Pure, browser-safe, frozen snapshot of one recorded M180 verification pass
 * (npx tsx scripts/check-m180-autonomous-optimization-proof.ts, gates V1-V7 PASS).
 * Nothing here executes the CPU benchmark loop: pages only read these recorded values.
 * Zero node:, fs, pg, child_process, or environment imports.
 */

export const AUTONOMOUS_OPTIMIZATION_PROOF_VIEW_CONTRACT = "aethel.autonomous-optimization-proof/1" as const;

export const AUTONOMOUS_OPTIMIZATION_EVIDENCE_ROUTES: readonly string[] = Object.freeze([
  "/workbench/proof",
  "/workbench/acceptance",
]);

export const AUTONOMOUS_OPTIMIZATION_BOUNDARY_STRIP =
  'CPU is the sole live customer execution substrate · GPU/TPU NOT_AVAILABLE · Virtual Silicon SIMULATION_ONLY · 4D-SCP STUB_ONLY · Physical chip NOT_ESTABLISHED · Acquisition gate LOCKED (0 of 5) · Physical board remains "needs real board".' as const;

export const AUTONOMOUS_OPTIMIZATION_SCOPE_LIMIT =
  "Run 2's measured cost reduction comes from reusing Run 1's verified strategy and skipping cold strategy search, on generated inputs on one host. It does not claim the chosen kernel beats a customer's own baseline, and it is not a claim of achieved customer savings." as const;

export interface AutonomousOptimizationFamilyRow {
  readonly familyId: string;
  readonly size: number;
  readonly run1StrategiesExecuted: number;
  readonly run1Selection: "COLD_CHARACTERIZATION";
  readonly run1TotalComputeCostCpuMs: number;
  readonly run2Selection: "PERSISTED_BOUNDED_EXPERIENCE";
  readonly run2StrategyId: string;
  readonly run2TotalComputeCostCpuMs: number;
  readonly run2VsRun1MetricRatio: number;
  readonly ablationClearedCpuMs: number;
  readonly ablationDisabledCpuMs: number;
  readonly verifiedBitExact: true;
  readonly ablationReturnedToCold: true;
}

export interface AutonomousOptimizationEvidenceView {
  readonly contract: typeof AUTONOMOUS_OPTIMIZATION_PROOF_VIEW_CONTRACT;
  readonly source: string;
  readonly substrate: "CPU_LIVE";
  readonly metric: string;
  readonly families: readonly AutonomousOptimizationFamilyRow[];
  readonly familiesImproved: number;
  readonly familiesAblationReturnedToCold: number;
  readonly candidateExecutionsVerifiedBitExact: number;
  readonly candidateExecutionsTotal: number;
  readonly ledger: {
    readonly capacity: number;
    readonly retainedRecords: number;
    readonly headSha256: string;
    readonly coldRestartVerified: true;
    readonly chainVerified: true;
  };
  readonly ledgerChecks: readonly string[];
  readonly bundleSha256: string;
  readonly scopeLimits: readonly string[];
  readonly boundaryStrip: typeof AUTONOMOUS_OPTIMIZATION_BOUNDARY_STRIP;
}

export const AUTONOMOUS_OPTIMIZATION_EVIDENCE_VIEW: AutonomousOptimizationEvidenceView = Object.freeze({
  contract: AUTONOMOUS_OPTIMIZATION_PROOF_VIEW_CONTRACT,
  source: "Recorded M180 verification pass (scripts/check-m180-autonomous-optimization-proof.ts, gates V1-V7 PASS)",
  substrate: "CPU_LIVE",
  metric: "Verified useful outcomes / Total compute cost, measured, at the configured rate (configured-cpu-rate/1), on CPU_LIVE",
  families: Object.freeze([
    Object.freeze({
      familyId: "int-matmul",
      size: 192,
      run1StrategiesExecuted: 4,
      run1Selection: "COLD_CHARACTERIZATION",
      run1TotalComputeCostCpuMs: 399.762,
      run2Selection: "PERSISTED_BOUNDED_EXPERIENCE",
      run2StrategyId: "blocked_cache_tiled",
      run2TotalComputeCostCpuMs: 62.01,
      run2VsRun1MetricRatio: 6.447,
      ablationClearedCpuMs: 389.295,
      ablationDisabledCpuMs: 287.629,
      verifiedBitExact: true,
      ablationReturnedToCold: true,
    }),
    Object.freeze({
      familyId: "int-gram",
      size: 192,
      run1StrategiesExecuted: 4,
      run1Selection: "COLD_CHARACTERIZATION",
      run1TotalComputeCostCpuMs: 268.026,
      run2Selection: "PERSISTED_BOUNDED_EXPERIENCE",
      run2StrategyId: "transpose_contiguous",
      run2TotalComputeCostCpuMs: 58.376,
      run2VsRun1MetricRatio: 4.591,
      ablationClearedCpuMs: 253.662,
      ablationDisabledCpuMs: 283.632,
      verifiedBitExact: true,
      ablationReturnedToCold: true,
    }),
    Object.freeze({
      familyId: "int-sort",
      size: 10000,
      run1StrategiesExecuted: 4,
      run1Selection: "COLD_CHARACTERIZATION",
      run1TotalComputeCostCpuMs: 228.915,
      run2Selection: "PERSISTED_BOUNDED_EXPERIENCE",
      run2StrategyId: "partitioned_radix",
      run2TotalComputeCostCpuMs: 7.131,
      run2VsRun1MetricRatio: 32.101,
      ablationClearedCpuMs: 188.842,
      ablationDisabledCpuMs: 209.434,
      verifiedBitExact: true,
      ablationReturnedToCold: true,
    }),
    Object.freeze({
      familyId: "modp-convolution",
      size: 1024,
      run1StrategiesExecuted: 3,
      run1Selection: "COLD_CHARACTERIZATION",
      run1TotalComputeCostCpuMs: 104.029,
      run2Selection: "PERSISTED_BOUNDED_EXPERIENCE",
      run2StrategyId: "partitioned_karatsuba64",
      run2TotalComputeCostCpuMs: 17.235,
      run2VsRun1MetricRatio: 6.036,
      ablationClearedCpuMs: 75.475,
      ablationDisabledCpuMs: 73.335,
      verifiedBitExact: true,
      ablationReturnedToCold: true,
    }),
    Object.freeze({
      familyId: "modp-poly-square",
      size: 1024,
      run1StrategiesExecuted: 3,
      run1Selection: "COLD_CHARACTERIZATION",
      run1TotalComputeCostCpuMs: 78.688,
      run2Selection: "PERSISTED_BOUNDED_EXPERIENCE",
      run2StrategyId: "partitioned_karatsuba64",
      run2TotalComputeCostCpuMs: 17.011,
      run2VsRun1MetricRatio: 4.626,
      ablationClearedCpuMs: 76.868,
      ablationDisabledCpuMs: 72.639,
      verifiedBitExact: true,
      ablationReturnedToCold: true,
    }),
  ] as const),
  familiesImproved: 5,
  familiesAblationReturnedToCold: 5,
  candidateExecutionsVerifiedBitExact: 59,
  candidateExecutionsTotal: 59,
  ledger: Object.freeze({
    capacity: 8,
    retainedRecords: 5,
    headSha256: "3bdc85421eedab63a97c2b5fbe5d4966868e8049593e6518128a2dda2a5f33b7",
    coldRestartVerified: true,
    chainVerified: true,
  }),
  ledgerChecks: Object.freeze([
    "Cold restart from sealed serialized storage verified",
    "Tampered record rejected (REJECTED_RECORD_HASH_MISMATCH)",
    "Reordered hash chain rejected",
    "Bounded capacity enforced with deterministic eviction",
    "Unverified admission rejected",
  ]),
  bundleSha256: "bb2411d083710dbc248405a5aaac220a84a347d2361b00c7abe493126fb2dd0f",
  scopeLimits: Object.freeze([
    AUTONOMOUS_OPTIMIZATION_SCOPE_LIMIT,
    "CPU_LIVE: every measured value above ran on the host CPU.",
    "Virtual Silicon: SIMULATION_ONLY; not used in this proof and never mixed with CPU_LIVE measurements.",
    "Physical chip: NOT_ESTABLISHED. Physical board: needs real board.",
    "Timings are one recorded host measurement and vary between runs; the structural outcome (Run 2 reuses Run 1's verified strategy, ablation returns to cold) is what the gates check.",
  ]),
  boundaryStrip: AUTONOMOUS_OPTIMIZATION_BOUNDARY_STRIP,
});
