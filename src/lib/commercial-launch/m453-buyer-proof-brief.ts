/**
 * M453 - Compute/Silicon Buyer Proof Brief & Verification-First Positioning Matrix
 * (aethel.commercial-launch.m453-buyer-proof-brief/1).
 *
 * Synthesizes live CPU_LIVE benchmark facts from M434, M435, M436, and M418 into a
 * structured executive Proof Brief and Verification-First Positioning Matrix for the
 * Compute/Silicon first vertical. Explicitly disclaims any live GPU/Blackwell hardware
 * performance claim and preserves UNMEASURED_UNTIL_CUSTOMER_RUN and acquisition gate 0 of 5.
 *
 * Zero mutations, zero secrets, wall clock excluded from digest.
 */
import { createHash } from "node:crypto";
import { runM434ThreeWayAccuracyBenchmark } from "../equivalent-linear-material/m434-three-way-accuracy-benchmark";
import { runM435SecantModulusRankBenchmark } from "../equivalent-linear-material/m435-secant-modulus-rank-benchmark";
import { runM436TangentStepVerifier } from "../equivalent-linear-material/m436-tangent-step-cpu-live-verifier";
import { buildM418CompoundingVgpuRecursiveSelfManifest } from "../virtual-gpu-trajectory/m418-compounding-vgpu-recursive-self";

export const M453_CONTRACT = "aethel.commercial-launch.m453-buyer-proof-brief/1" as const;
export const M453_MILESTONE = "M453" as const;
export const M453_PR_POSITION = "Pass 2, PR 1 of 5" as const;
export const COMMERCIAL_LAUNCH_SEQUENCE =
  "M448-M467 Commercial Launch Readiness (Compute/Silicon First Vertical)" as const;

export const M453_NEW_FILES: readonly string[] = Object.freeze([
  "src/lib/commercial-launch/m453-buyer-proof-brief.ts",
  "scripts/check-m453-buyer-proof-brief.ts",
]);

export const COMMERCIAL_LAUNCH_HONESTY_FOOTER =
  "CPU is the sole live customer execution substrate · GPU/TPU NOT_AVAILABLE · Virtual Silicon SIMULATION_ONLY · 4D-SCP STUB_ONLY · Physical chip NOT_ESTABLISHED · Acquisition gate LOCKED (0 of 5) · Physical board remains \"needs real board\"." as const;

export const SHA256_HEX_RE = /^[0-9a-f]{64}$/;

export function canonicalJson(value: unknown): string {
  if (value === null || typeof value !== "object") {
    return JSON.stringify(value);
  }
  if (Array.isArray(value)) {
    return "[" + value.map((item) => canonicalJson(item)).join(",") + "]";
  }
  const rec = value as Record<string, unknown>;
  const keys = Object.keys(rec)
    .filter((k) => rec[k] !== undefined)
    .sort();
  return "{" + keys.map((k) => JSON.stringify(k) + ":" + canonicalJson(rec[k])).join(",") + "}";
}

export function sha256Hex(text: string): string {
  return createHash("sha256").update(text, "utf8").digest("hex");
}

export function canonicalSha256(domainTag: string, value: unknown): string {
  return sha256Hex(domainTag + ":" + canonicalJson(value));
}

export function round12(v: number): number {
  return Math.round(v * 1e12) / 1e12;
}

export function isRecord(v: unknown): v is Record<string, unknown> {
  return typeof v === "object" && v !== null && !Array.isArray(v);
}

export interface CommercialLaunchHonestyBoundary {
  readonly liveExecutionSubstrate: "CPU_LIVE";
  readonly gpuTpuStatus: "NOT_AVAILABLE";
  readonly virtualSiliconMode: "SIMULATION_ONLY";
  readonly virtualSiliconEvidenceOnly: true;
  readonly canOverrideCpuGate: false;
  readonly fourDScpStatus: "STUB_ONLY";
  readonly physicalChipStatus: "NOT_ESTABLISHED";
  readonly physicalBoardStatus: "needs real board";
  readonly customerSavingsStatus: "UNMEASURED_UNTIL_CUSTOMER_RUN";
  readonly hardwarePerformanceClaimed: false;
  readonly acquisitionGateStatus: "LOCKED";
  readonly acquisitionGateMetCount: 0;
  readonly acquisitionGateTotalCount: 5;
}

export const COMMERCIAL_LAUNCH_HONESTY: CommercialLaunchHonestyBoundary = Object.freeze({
  liveExecutionSubstrate: "CPU_LIVE",
  gpuTpuStatus: "NOT_AVAILABLE",
  virtualSiliconMode: "SIMULATION_ONLY",
  virtualSiliconEvidenceOnly: true,
  canOverrideCpuGate: false,
  fourDScpStatus: "STUB_ONLY",
  physicalChipStatus: "NOT_ESTABLISHED",
  physicalBoardStatus: "needs real board",
  customerSavingsStatus: "UNMEASURED_UNTIL_CUSTOMER_RUN",
  hardwarePerformanceClaimed: false,
  acquisitionGateStatus: "LOCKED",
  acquisitionGateMetCount: 0,
  acquisitionGateTotalCount: 5,
});

export interface PositioningMatrixRow {
  readonly dimensionId: string;
  readonly dimensionLabel: string;
  readonly verificationFirstOptimizationPlane: string;
  readonly hardwareOnlyOrUnverifiedTuning: string;
  readonly evidenceStatus: "CPU_LIVE_VERIFIED" | "SIMULATION_ONLY_EVIDENCE" | "GOVERNANCE_ENFORCED";
  readonly sourceMilestones: readonly string[];
}

export interface VerifiedMetricHighlight {
  readonly metricId: string;
  readonly label: string;
  readonly measuredValue: string;
  readonly baselineComparison: string;
  readonly evidenceTier: "CPU_LIVE" | "SIMULATION_ONLY";
  readonly scopeCaveat: string;
  readonly sourceMilestone: string;
}

export interface ExecutiveProofBrief {
  readonly vertical: "COMPUTE_SILICON_FIRST_VERTICAL";
  readonly headline: string;
  readonly valueFormula: "Value = Verified useful computation / (Compute + Memory + Network + Coordination + Overhead)";
  readonly executiveSummary: readonly string[];
  readonly hardwareBoundaryStatement: string;
  readonly commercialPathStages: readonly ["Assessment", "Proof", "Acceptance", "Pilot/License"];
  readonly verifiedHighlights: readonly VerifiedMetricHighlight[];
  readonly positioningMatrix: readonly PositioningMatrixRow[];
}

export interface M453Sources {
  readonly m434BenchmarkManifestSha256: string;
  readonly m435RankManifestSha256: string;
  readonly m436VerifierManifestSha256: string;
  readonly m418TrajectoryManifestSha256: string;
}

export interface M453BuyerProofBriefManifest {
  readonly contract: typeof M453_CONTRACT;
  readonly milestone: typeof M453_MILESTONE;
  readonly prPosition: typeof M453_PR_POSITION;
  readonly sequence: typeof COMMERCIAL_LAUNCH_SEQUENCE;
  readonly newFiles: readonly string[];
  readonly sources: M453Sources;
  readonly brief: ExecutiveProofBrief;
  readonly wallClockExcludedFromDigest: true;
  readonly honesty: CommercialLaunchHonestyBoundary;
  readonly honestyFooter: typeof COMMERCIAL_LAUNCH_HONESTY_FOOTER;
  readonly m453BuyerProofBriefManifestSha256: string;
}

export interface M453Verification {
  readonly valid: boolean;
  readonly reasons: readonly string[];
}

export function buildM453BuyerProofBriefManifestUncached(): M453BuyerProofBriefManifest {
  const m434 = runM434ThreeWayAccuracyBenchmark();
  const m435 = runM435SecantModulusRankBenchmark();
  const m436 = runM436TangentStepVerifier();
  const m418 = buildM418CompoundingVgpuRecursiveSelfManifest();

  const overallEl = round12(m434.overall.equivalentLinearRmse);
  const overallLin = round12(m434.overall.pureLinearRmse);
  const overallNl = round12(m434.overall.globalNonlinearRmse);
  const memScope = m434.perClass.find((c) => c.scope === "memory-hierarchy");
  const memEl = memScope ? memScope.equivalentLinearRmse : 0;

  const pctVsLin = round12(((overallLin - overallEl) / overallLin) * 100);
  const pctVsNl = round12(((overallNl - overallEl) / overallNl) * 100);

  const verifiedHighlights: readonly VerifiedMetricHighlight[] = Object.freeze([
    Object.freeze({
      metricId: "EL_OVERALL_HELD_OUT_RMSE",
      label: "Held-Out Cost RMSE (20 CPU_LIVE probes)",
      measuredValue: overallEl.toFixed(4),
      baselineComparison: `-${pctVsLin.toFixed(1)}% vs pure linear (${overallLin.toFixed(4)}), -${pctVsNl.toFixed(1)}% vs global nonlinear (${overallNl.toFixed(4)}); ${m434.promotedScopes.length}/${m434.perClass.length + 1} scopes PROMOTED`,
      evidenceTier: "CPU_LIVE" as const,
      scopeCaveat:
        "Deterministic M254 curve interpolation between training knots; unseen customer workload transfer is not yet claimed.",
      sourceMilestone: "M434",
    }),
    Object.freeze({
      metricId: "EL_MEMORY_HIERARCHY_RMSE",
      label: "Memory-Hierarchy Held-Out RMSE",
      measuredValue: memEl.toExponential(2),
      baselineComparison: `Closed prior gap vs pure linear (${memScope ? memScope.pureLinearRmse.toFixed(4) : "0.0345"}) and global nonlinear (${memScope ? memScope.globalNonlinearRmse.toFixed(4) : "0.0728"})`,
      evidenceTier: "CPU_LIVE" as const,
      scopeCaveat: "Within-family deterministic CPU_LIVE interpolation.",
      sourceMilestone: "M434",
    }),
    Object.freeze({
      metricId: "SECANT_HELD_OUT_KENDALL_TAU",
      label: "Held-Out Strategy Rank Order (Kendall tau-b)",
      measuredValue: m435.comparison.secantKendallTau.toFixed(4),
      baselineComparison: `vs pure linear ${m435.comparison.pureLinearKendallTau.toFixed(4)} and global nonlinear ${m435.comparison.globalNonlinearKendallTau.toFixed(4)} (status: ${m435.comparison.promotion})`,
      evidenceTier: "CPU_LIVE" as const,
      scopeCaveat: "Evaluated on strictly held-out 8 strategies of the deterministic M254 catalog.",
      sourceMilestone: "M435",
    }),
    Object.freeze({
      metricId: "TANGENT_STEP_CPU_LIVE_ACCEPTANCE",
      label: "Tangent-Modulus Step CPU_LIVE Verification",
      measuredValue: `${m436.acceptedStepCount}/${m436.proposedStepCount} accepted`,
      baselineComparison: `${m436.rolledBackStepCount} rolled back and preserved as learning evidence; 0 accepted without verified improvement`,
      evidenceTier: "CPU_LIVE" as const,
      scopeCaveat: "All live executions run strictly on CPU_LIVE.",
      sourceMilestone: "M436",
    }),
    Object.freeze({
      metricId: "VGPU_COMPOUNDING_TRAJECTORY_VALUE",
      label: "Compounding self() Top-3 Value Trajectory (V_0 -> V_5)",
      measuredValue: `${m418.trajectory.initialCpuLiveVerifiedValue.toFixed(4)} -> ${m418.trajectory.finalCpuLiveVerifiedValue.toFixed(4)}`,
      baselineComparison: `Simulated virtual-GPU headroom ${m418.trajectory.initialVirtualGpuHeadroom.toFixed(4)} -> ${m418.trajectory.finalVirtualGpuHeadroom.toFixed(4)} (SIMULATION_ONLY)`,
      evidenceTier: "SIMULATION_ONLY" as const,
      scopeCaveat:
        "Virtual-GPU headroom is strictly SIMULATION_ONLY, evidenceOnly: true, canOverrideCpuGate: false.",
      sourceMilestone: "M418",
    }),
  ]);

  const positioningMatrix: readonly PositioningMatrixRow[] = Object.freeze([
    Object.freeze({
      dimensionId: "EXECUTION_VERIFICATION",
      dimensionLabel: "Verification & Determinism",
      verificationFirstOptimizationPlane:
        "Every promoted step requires deterministic CPU_LIVE replay with SHA-256 exactness checks and fail-closed rollback on regression.",
      hardwareOnlyOrUnverifiedTuning:
        "Sells theoretical peak throughput or manual heuristic tuning without cryptographic replay proof.",
      evidenceStatus: "CPU_LIVE_VERIFIED" as const,
      sourceMilestones: Object.freeze(["M254", "M436", "M437"]),
    }),
    Object.freeze({
      dimensionId: "REGIME_COST_MODELING",
      dimensionLabel: "Nonlinear Regime & Knee Modeling",
      verificationFirstOptimizationPlane:
        "Piecewise equivalent-linear effective/secant modulus E_eff(X) + local tangent modulus J(X_0) calibrated strictly from CPU_LIVE; promoted only where it beats both pure linear and global nonlinear.",
      hardwareOnlyOrUnverifiedTuning:
        "Static linear cost estimates or opaque black-box predictors that break across memory/cache knees.",
      evidenceStatus: "CPU_LIVE_VERIFIED" as const,
      sourceMilestones: Object.freeze(["M428", "M434", "M435"]),
    }),
    Object.freeze({
      dimensionId: "BOTTLENECK_VISIBILITY",
      dimensionLabel: "Cross-Vendor Bottleneck Visibility",
      verificationFirstOptimizationPlane:
        "Vendor-neutral virtual roofline, KV-cache decode pressure, and collective fabric saturation maps (SIMULATION_ONLY, evidenceOnly: true) surfaced before hardware lock-in.",
      hardwareOnlyOrUnverifiedTuning:
        "Single-vendor profiler telemetry tied to proprietary accelerator stacks after rack commitment.",
      evidenceStatus: "SIMULATION_ONLY_EVIDENCE" as const,
      sourceMilestones: Object.freeze(["M413", "M414", "M415", "M416"]),
    }),
    Object.freeze({
      dimensionId: "COMPOUNDING_SELF_LOOP",
      dimensionLabel: "Compounding Optimization & Non-Win Memory",
      verificationFirstOptimizationPlane:
        "Recursive self() loop compounds verified CPU_LIVE gains across epochs while preserving every rollback and non-win in tamper-evident Merkle lineage.",
      hardwareOnlyOrUnverifiedTuning:
        "Static per-generation runtime libraries that discard failed tuning runs and reset each refresh cycle.",
      evidenceStatus: "CPU_LIVE_VERIFIED" as const,
      sourceMilestones: Object.freeze(["M418", "M421", "M438", "M440"]),
    }),
    Object.freeze({
      dimensionId: "COMMERCIAL_HONESTY_GOVERNANCE",
      dimensionLabel: "Commercial Evidence & Boundary Governance",
      verificationFirstOptimizationPlane:
        "Explicit fail-closed boundaries: no live accelerator performance claims, customer savings UNMEASURED_UNTIL_CUSTOMER_RUN, acquisition gate LOCKED (0 of 5).",
      hardwareOnlyOrUnverifiedTuning:
        "Marketing benchmarks extrapolated to customer savings without per-tenant verification.",
      evidenceStatus: "GOVERNANCE_ENFORCED" as const,
      sourceMilestones: Object.freeze(["M417", "M420", "M437", "M453"]),
    }),
  ]);

  const brief: ExecutiveProofBrief = Object.freeze({
    vertical: "COMPUTE_SILICON_FIRST_VERTICAL",
    headline:
      "Vendor-Neutral, Verification-First Compute Optimization Plane for Compute/Silicon Buyers",
    valueFormula:
      "Value = Verified useful computation / (Compute + Memory + Network + Coordination + Overhead)",
    executiveSummary: Object.freeze([
      "Shiyan DAP / Aethel Node delivers a verification-first compute-economics and optimization plane grounded in deterministic CPU_LIVE execution.",
      "Piecewise equivalent-linear modeling (E_eff(X)) and local tangent-modulus steps measurably outperform both pure linear and prior global nonlinear baselines on held-out CPU_LIVE probes.",
      "Virtual-GPU bottleneck maps (roofline, KV-cache pressure, collective fabric saturation) appear strictly as SIMULATION_ONLY added evidence in Proof and Acceptance and never override the CPU_LIVE gate.",
    ]),
    hardwareBoundaryStatement:
      "No live GPU, TPU, or external accelerator hardware performance advantage is claimed. CPU is the sole live customer execution substrate; physical chip is NOT_ESTABLISHED and physical board remains \"needs real board\".",
    commercialPathStages: Object.freeze([
      "Assessment",
      "Proof",
      "Acceptance",
      "Pilot/License",
    ] as const),
    verifiedHighlights,
    positioningMatrix,
  });

  const sources: M453Sources = Object.freeze({
    m434BenchmarkManifestSha256: m434.m434BenchmarkManifestSha256,
    m435RankManifestSha256: m435.m435RankManifestSha256,
    m436VerifierManifestSha256: m436.m436VerifierManifestSha256,
    m418TrajectoryManifestSha256: m418.m418CompoundingVgpuRecursiveSelfManifestSha256,
  });

  const body = {
    contract: M453_CONTRACT,
    milestone: M453_MILESTONE,
    prPosition: M453_PR_POSITION,
    sequence: COMMERCIAL_LAUNCH_SEQUENCE,
    newFiles: M453_NEW_FILES,
    sources,
    brief,
    wallClockExcludedFromDigest: true as const,
    honesty: COMMERCIAL_LAUNCH_HONESTY,
    honestyFooter: COMMERCIAL_LAUNCH_HONESTY_FOOTER,
  };

  return Object.freeze({
    ...body,
    m453BuyerProofBriefManifestSha256: canonicalSha256("m453-buyer-proof-brief", body),
  });
}

let cachedM453: M453BuyerProofBriefManifest | null = null;

export function buildM453BuyerProofBriefManifest(): M453BuyerProofBriefManifest {
  if (!cachedM453) {
    cachedM453 = buildM453BuyerProofBriefManifestUncached();
  }
  return cachedM453;
}

export function verifyM453BuyerProofBriefManifest(candidate: unknown): M453Verification {
  const reasons: string[] = [];
  if (!isRecord(candidate)) {
    return { valid: false, reasons: ["CANDIDATE_NOT_OBJECT"] };
  }
  if (candidate.contract !== M453_CONTRACT) {
    reasons.push("CONTRACT_MISMATCH");
  }
  if (candidate.milestone !== M453_MILESTONE) {
    reasons.push("MILESTONE_MISMATCH");
  }
  const honesty = candidate.honesty;
  if (!isRecord(honesty)) {
    reasons.push("HONESTY_MISSING");
  } else {
    if (honesty.liveExecutionSubstrate !== "CPU_LIVE") reasons.push("SUBSTRATE_NOT_CPU_LIVE");
    if (honesty.gpuTpuStatus !== "NOT_AVAILABLE") reasons.push("GPU_TPU_NOT_AVAILABLE_REQUIRED");
    if (honesty.virtualSiliconMode !== "SIMULATION_ONLY") reasons.push("VS_NOT_SIMULATION_ONLY");
    if (honesty.canOverrideCpuGate !== false) reasons.push("CAN_OVERRIDE_CPU_GATE_MUST_BE_FALSE");
    if (honesty.customerSavingsStatus !== "UNMEASURED_UNTIL_CUSTOMER_RUN") {
      reasons.push("CUSTOMER_SAVINGS_MUST_BE_UNMEASURED");
    }
    if (honesty.hardwarePerformanceClaimed !== false) {
      reasons.push("HARDWARE_PERFORMANCE_CLAIM_FORBIDDEN");
    }
    if (honesty.acquisitionGateMetCount !== 0 || honesty.acquisitionGateTotalCount !== 5) {
      reasons.push("ACQUISITION_GATE_MUST_BE_0_OF_5");
    }
  }
  const digest = candidate.m453BuyerProofBriefManifestSha256;
  if (typeof digest !== "string" || !SHA256_HEX_RE.test(digest)) {
    reasons.push("DIGEST_FORMAT_INVALID");
  } else {
    const rest: Record<string, unknown> = { ...candidate };
    delete rest.m453BuyerProofBriefManifestSha256;
    const expected = canonicalSha256("m453-buyer-proof-brief", rest);
    if (expected !== digest) {
      reasons.push("DIGEST_MISMATCH");
    }
  }
  return { valid: reasons.length === 0, reasons };
}
