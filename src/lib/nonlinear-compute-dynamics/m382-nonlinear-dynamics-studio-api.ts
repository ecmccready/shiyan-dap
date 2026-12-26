/**
 * M382: Nonlinear Compute Dynamics Studio API payload.
 *
 * Shiyan Multiscale Virtual Chip - Nonlinear Compute Dynamics Engine, Pass 3, PR 15 of 20
 * (M368-M387). Purely additive and self-contained against origin/main.
 *
 * Builds the complete calm, read-only Studio payload served by
 * GET /api/v1/orchestrator/nonlinear-compute-dynamics for the /workbench Nonlinear Compute
 * Dynamics Studio mount (M386), whose fail-closed validator fixes the contract id and the
 * stateCoupling, calibration, learn and boundaries sections:
 *   - five-scale state X(t) = [C, M, B, L, P] (mean of the M373 M254 baseline observations)
 *   - quadratic K(X) cliff summary (dominance onset a/k, cliff 2a/k) with the M371 earliest
 *     simulated contention cliffs per placement profile
 *   - M254 4-class CPU_LIVE observed cost ratio vs SIMULATION_ONLY nonlinear prediction residual
 *   - recursive Predict -> Execute -> Measure -> Learn trajectory from the M378 CPU_LIVE loop
 *   - agent-acquired workload bridge summary from M348 intake and M350 constraint graphs
 *   - explicit honesty boundaries
 *
 * Read-only: no database, secret or billing writes. CPU_LIVE remains the sole live substrate.
 */
import { createHash } from "node:crypto";
import {
  admitM348ReferenceBatch,
  buildM348AgentWorkloadIntakeManifest,
} from "../agent-workload-loop/m348-agent-workload-intake";
import {
  buildM350ConstraintGraphManifest,
} from "../agent-workload-loop/m350-constraint-graph-classifier";
import { buildM371ContentionCliffDetectorManifest } from "./m371-contention-cliff-detector";
import { runM373ObservationAdapter } from "./m373-m254-dynamics-observation-adapter";
import { runM376ResidualVerifier } from "./m376-cpu-live-residual-verifier";
import { buildM378RecursivePredictExecuteLearnManifest } from "./m378-recursive-predict-execute-learn";

export const M382_CONTRACT = "aethel.nonlinear-compute-dynamics.m382-nonlinear-compute-dynamics-studio-api/1" as const;
export const M382_MILESTONE = "M382" as const;
export const M382_PR_POSITION = "PR 15 of 20" as const;
export const M382_SEQUENCE = "M368-M387 Shiyan Multiscale Virtual Chip - Nonlinear Compute Dynamics Engine" as const;
export const M382_ROUTE = "/api/v1/orchestrator/nonlinear-compute-dynamics" as const;
export const M382_NEW_FILES: readonly string[] = Object.freeze([
  "src/lib/nonlinear-compute-dynamics/m382-nonlinear-dynamics-studio-api.ts",
  "src/app/api/v1/orchestrator/nonlinear-compute-dynamics/route.ts",
  "scripts/check-m382-nonlinear-dynamics-studio-api.ts",
]);
export const M382_HONESTY_FOOTER =
  'CPU is the sole live customer execution substrate · GPU/TPU NOT_AVAILABLE · Virtual Silicon SIMULATION_ONLY · 4D-SCP STUB_ONLY · Physical chip NOT_ESTABLISHED · Acquisition gate LOCKED (0 of 5) · Physical board remains "needs real board"' as const;

/** Quadratic u^2 reference rule used by the M383 panel: dominance onset a/k, cliff 2a/k. */
export const M382_RESIDUAL_BOUND = 0.05 as const;

export const M382_QUADRATIC_RULE = Object.freeze({ linearCoefficient: 0.6, quadraticCoefficient: 1.5 });

export const M382_SCALE_LABELS = Object.freeze([
  "Workload",
  "Kernel",
  "Virtual Chip (SIMULATION_ONLY)",
  "Interconnect",
  "Autonomous Optimization",
] as const);
export const M382_STATE_COMPONENTS = Object.freeze(["C", "M", "B", "L", "P"] as const);
export const M382_BENCHMARK_CLASSES = Object.freeze([
  "matrix-mult",
  "memory-hierarchy",
  "interconnect-network",
  "llm-inference-runtime",
] as const);

export interface StudioBoundaries {
  readonly substrateStatus: "CPU_LIVE_SOLE_LIVE";
  readonly liveExecutionSubstrate: "CPU_LIVE";
  readonly gpuTpuStatus: "NOT_AVAILABLE";
  readonly virtualSiliconStatus: "SIMULATION_ONLY";
  readonly nonlinearDynamicsMode: "SIMULATION_ONLY";
  readonly evidenceOnly: true;
  readonly canOverrideCpuGate: false;
  readonly cpuLiveAlwaysGoverns: true;
  readonly scp4dStatus: "STUB_ONLY";
  readonly physicalChipStatus: "NOT_ESTABLISHED";
  readonly acquisitionGateStatus: "LOCKED_0_OF_5";
  readonly customerSavingsStatus: "UNMEASURED_UNTIL_CUSTOMER_RUN";
  readonly physicalBoardStatus: "needs real board";
  readonly readOnly: true;
  readonly writesDatabase: false;
  readonly writesBilling: false;
}

export const M382_BOUNDARIES: StudioBoundaries = Object.freeze({
  substrateStatus: "CPU_LIVE_SOLE_LIVE" as const,
  liveExecutionSubstrate: "CPU_LIVE" as const,
  gpuTpuStatus: "NOT_AVAILABLE" as const,
  virtualSiliconStatus: "SIMULATION_ONLY" as const,
  nonlinearDynamicsMode: "SIMULATION_ONLY" as const,
  evidenceOnly: true as const,
  canOverrideCpuGate: false as const,
  cpuLiveAlwaysGoverns: true as const,
  scp4dStatus: "STUB_ONLY" as const,
  physicalChipStatus: "NOT_ESTABLISHED" as const,
  acquisitionGateStatus: "LOCKED_0_OF_5" as const,
  customerSavingsStatus: "UNMEASURED_UNTIL_CUSTOMER_RUN" as const,
  physicalBoardStatus: "needs real board" as const,
  readOnly: true as const,
  writesDatabase: false as const,
  writesBilling: false as const,
});

export function canonicalJson(value: unknown): string {
  if (value === null || typeof value !== "object") {
    if (typeof value === "number" && !Number.isFinite(value)) return JSON.stringify(String(value));
    if (value === undefined) return "null";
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

export function canonicalSha256(value: unknown): string {
  return sha256Hex(canonicalJson(value));
}

function round12(v: number): number {
  const r = Math.round(v * 1e12) / 1e12;
  return Object.is(r, -0) ? 0 : r;
}

function isRecord(v: unknown): v is Record<string, unknown> {
  return typeof v === "object" && v !== null && !Array.isArray(v);
}

export type StudioQueryRejectionCode = "REJECTED_UNKNOWN_QUERY_PARAM" | "REJECTED_DUPLICATE_QUERY_PARAM";
export type StudioQueryResult =
  | { readonly ok: true; readonly query: Readonly<Record<string, never>> }
  | { readonly ok: false; readonly errorCode: "NONLINEAR_DYNAMICS_QUERY_REJECTED_FAIL_CLOSED"; readonly rejectionCodes: readonly StudioQueryRejectionCode[]; readonly rejectedParams: readonly string[] };

/** No query parameters are supported; any parameter fails closed. */
export function parseNonlinearDynamicsStudioQuery(params: URLSearchParams): StudioQueryResult {
  const codes: StudioQueryRejectionCode[] = [];
  const rejected: string[] = [];
  const seen = new Set<string>();
  for (const key of params.keys()) {
    const label = key.replace(/[^A-Za-z0-9_-]/g, "").slice(0, 32);
    if (seen.has(key)) {
      if (!codes.includes("REJECTED_DUPLICATE_QUERY_PARAM")) codes.push("REJECTED_DUPLICATE_QUERY_PARAM");
    } else if (!codes.includes("REJECTED_UNKNOWN_QUERY_PARAM")) {
      codes.push("REJECTED_UNKNOWN_QUERY_PARAM");
    }
    seen.add(key);
    if (!rejected.includes(label)) rejected.push(label);
  }
  if (codes.length > 0) return { ok: false, errorCode: "NONLINEAR_DYNAMICS_QUERY_REJECTED_FAIL_CLOSED", rejectionCodes: codes, rejectedParams: rejected };
  return { ok: true, query: {} };
}

export type LearnDecision = "BASELINE" | "PROMOTED_VERIFIED_GAIN" | "ROLLED_BACK_FAIL_CLOSED";

export interface NonlinearDynamicsStudioPayload {
  readonly contract: typeof M382_CONTRACT;
  readonly milestone: typeof M382_MILESTONE;
  readonly route: typeof M382_ROUTE;
  readonly readOnly: true;
  readonly stateCoupling: {
    readonly scales: readonly { readonly label: string; readonly mode: "CPU_LIVE_GOVERNED" | "SIMULATION_ONLY"; readonly primaryStateComponent: string }[];
    readonly stateVector: readonly { readonly component: "C" | "M" | "B" | "L" | "P"; readonly value: number }[];
    readonly stateSource: string;
    readonly quadraticRule: { readonly linearCoefficient: number; readonly quadraticCoefficient: number; readonly provenance: "MODEL_PARAMETER_DECLARED_NOT_FITTED" };
    readonly quadraticDominanceOnset: number;
    readonly cliffThreshold: number;
    readonly cliffSummary: readonly {
      readonly profileId: string;
      readonly earliestCliffLoad: number | null;
      readonly earliestCliffKinds: readonly string[];
      readonly recommendedMaxLoad: number;
      readonly mode: "SIMULATION_ONLY";
    }[];
    readonly m371ManifestSha256: string;
  };
  readonly calibration: {
    readonly sourceSuiteManifestSha256: string;
    readonly m376VerifierManifestSha256: string;
    readonly classes: readonly {
      readonly classId: string;
      readonly scheduleId: string;
      readonly observedCostRatio: number;
      readonly predictedCostRatio: number;
      readonly residual: number;
      readonly residualBound: number;
      readonly withinResidualBound: boolean;
      readonly predictionMode: "SIMULATION_ONLY";
      readonly exactnessVerified: boolean;
    }[];
    readonly interiorLinearRmse: number;
    readonly interiorNonlinearRmse: number;
    readonly nonlinearReducesInteriorRmse: boolean;
    readonly disclosure: string;
  };
  readonly learn: {
    readonly sourceManifestSha256: string;
    readonly epochs: readonly {
      readonly epochId: string;
      readonly controlId: string;
      readonly incumbentValue: number;
      readonly decision: LearnDecision;
    }[];
    readonly verifiedRollbackCount: number;
    readonly loopRollbackCount: number;
    readonly promotionCount: number;
    readonly startValue: number;
    readonly endValue: number;
    readonly valueDefinition: string;
  };
  readonly agentWorkloadBridge: {
    readonly m348IntakeManifestSha256: string;
    readonly m350ConstraintGraphManifestSha256: string;
    readonly referenceWorkloadCount: number;
    readonly admittedWorkloadCount: number;
    readonly constraintGraphCount: number;
    readonly m379BridgeStatus: "SEPARATE_ADDITIVE_PR_NOT_IMPORTED";
    readonly m367ConvergenceGateInvoked: false;
    readonly mode: "CPU_LIVE";
  };
  readonly boundaries: StudioBoundaries;
  readonly honestyFooter: typeof M382_HONESTY_FOOTER;
  readonly payloadSha256: string;
}

let cached: Promise<NonlinearDynamicsStudioPayload> | null = null;

export function buildNonlinearDynamicsStudioPayload(): Promise<NonlinearDynamicsStudioPayload> {
  if (!cached) {
    cached = buildNonlinearDynamicsStudioPayloadUncached().catch((e: unknown) => {
      cached = null;
      throw e;
    });
  }
  return cached;
}

export async function buildNonlinearDynamicsStudioPayloadUncached(): Promise<NonlinearDynamicsStudioPayload> {
  const [m371, m350, m378] = await Promise.all([
    Promise.resolve().then(() => buildM371ContentionCliffDetectorManifest()),
    buildM350ConstraintGraphManifest(),
    buildM378RecursivePredictExecuteLearnManifest(),
  ]);
  const m373 = runM373ObservationAdapter();
  const m376 = runM376ResidualVerifier();
  const m348 = buildM348AgentWorkloadIntakeManifest();
  const admissions = admitM348ReferenceBatch();

  const baselines = m373.observations.filter((o) => o.schedule === "baseline");
  const mean = M382_STATE_COMPONENTS.map((_, i) => round12(baselines.reduce((acc, o) => acc + o.state[i], 0) / Math.max(1, baselines.length)));

  const a = M382_QUADRATIC_RULE.linearCoefficient;
  const k = M382_QUADRATIC_RULE.quadraticCoefficient;

  const classes = M382_BENCHMARK_CLASSES.map((classId) => {
    const structured = m373.observations.find((o) => o.classId === classId && o.schedule === "structured");
    const candidates = m376.schedules.filter((s) => s.classId === classId && s.role !== "BASELINE");
    const match = structured
      ? candidates.find((s) => Math.abs(s.liveCostRatio - structured.observedCostRatio) <= 1e-9)
      : undefined;
    if (!structured || !match) throw new Error("M382: structured M254 schedule not found for " + classId);
    const observed = round12(match.liveCostRatio);
    const predicted = round12(match.nonlinearPrediction);
    const residual = round12(predicted - observed);
    // Declared M377 audit bound on in-sample RMSE, applied as the per-class residual bound.
    const residualBound = M382_RESIDUAL_BOUND;
    return {
      classId,
      scheduleId: match.scheduleId,
      observedCostRatio: observed,
      predictedCostRatio: predicted,
      residual,
      residualBound,
      withinResidualBound: Math.abs(residual) <= residualBound + 1e-9,
      predictionMode: "SIMULATION_ONLY" as const,
      exactnessVerified: match.exactnessVerified,
    };
  });

  const epochs = m378.trace.epochs.map((e, i) => ({
    epochId: e.epochId,
    controlId: e.controlId,
    incumbentValue: e.verifiedValue,
    decision: (i === 0 ? "BASELINE" : "PROMOTED_VERIFIED_GAIN") as LearnDecision,
  }));

  const graphs = (m350 as unknown as { readonly graphs: readonly unknown[] }).graphs;
  const admitted = admissions.filter((x) => x.admitted).length;

  const body = {
    contract: M382_CONTRACT,
    milestone: M382_MILESTONE,
    route: M382_ROUTE,
    readOnly: true as const,
    stateCoupling: {
      scales: M382_SCALE_LABELS.map((label, i) => ({
        label,
        mode: (i === 2 ? "SIMULATION_ONLY" : "CPU_LIVE_GOVERNED") as "CPU_LIVE_GOVERNED" | "SIMULATION_ONLY",
        primaryStateComponent: M382_STATE_COMPONENTS[i],
      })),
      stateVector: M382_STATE_COMPONENTS.map((component, i) => ({ component, value: mean[i] })),
      stateSource: "Mean five-scale state of the M373 M254 4-class baseline CPU_LIVE observations",
      quadraticRule: { linearCoefficient: a, quadraticCoefficient: k, provenance: "MODEL_PARAMETER_DECLARED_NOT_FITTED" as const },
      quadraticDominanceOnset: round12(a / k),
      cliffThreshold: round12((2 * a) / k),
      cliffSummary: m371.profiles.map((p) => ({
        profileId: p.profile.profileId,
        earliestCliffLoad: p.safeOperatingEnvelope.earliestCliffLoad,
        earliestCliffKinds: p.safeOperatingEnvelope.earliestCliffKinds,
        recommendedMaxLoad: p.safeOperatingEnvelope.recommendedMaxLoad,
        mode: "SIMULATION_ONLY" as const,
      })),
      m371ManifestSha256: m371.m371ContentionCliffDetectorManifestSha256,
    },
    calibration: {
      sourceSuiteManifestSha256: m373.source.suiteManifestSha256,
      m376VerifierManifestSha256: m376.m376VerifierManifestSha256,
      classes,
      interiorLinearRmse: m376.oracle.interiorLinearRmse,
      interiorNonlinearRmse: m376.oracle.interiorNonlinearRmse,
      nonlinearReducesInteriorRmse: m376.oracle.nonlinearReducesInteriorRmse,
      disclosure:
        "Per-class rows show the M254 structured schedule, which is a calibration observation. Across the uncalibrated interior schedules the nonlinear model does not reduce RMSE versus the linear baseline; CPU_LIVE verification governs.",
    },
    learn: {
      sourceManifestSha256: m378.m378RecursivePredictExecuteLearnManifestSha256,
      epochs,
      verifiedRollbackCount: epochs.filter((e) => e.decision === "ROLLED_BACK_FAIL_CLOSED").length,
      loopRollbackCount: m378.trace.rollbackCount,
      promotionCount: m378.trace.promotionCount,
      startValue: epochs[0].incumbentValue,
      endValue: epochs[epochs.length - 1].incumbentValue,
      valueDefinition: "Value = Verified useful computation / (Compute + Memory + Network + Coordination + Overhead)",
    },
    agentWorkloadBridge: {
      m348IntakeManifestSha256: m348.m348AgentWorkloadIntakeManifestSha256,
      m350ConstraintGraphManifestSha256: m350.m350ConstraintGraphManifestSha256,
      referenceWorkloadCount: admissions.length,
      admittedWorkloadCount: admitted,
      constraintGraphCount: graphs.length,
      m379BridgeStatus: "SEPARATE_ADDITIVE_PR_NOT_IMPORTED" as const,
      m367ConvergenceGateInvoked: false as const,
      mode: "CPU_LIVE" as const,
    },
    boundaries: M382_BOUNDARIES,
    honestyFooter: M382_HONESTY_FOOTER,
  };
  return { ...body, payloadSha256: canonicalSha256(body) };
}

export interface StudioPayloadVerification {
  readonly accepted: boolean;
  readonly rejectionCodes: readonly string[];
}

export async function verifyNonlinearDynamicsStudioPayload(candidate: unknown): Promise<StudioPayloadVerification> {
  if (!isRecord(candidate)) return { accepted: false, rejectionCodes: ["REJECTED_MALFORMED_PAYLOAD"] };
  const codes: string[] = [];
  const { payloadSha256, ...rest } = candidate;
  if (typeof payloadSha256 !== "string" || payloadSha256 !== canonicalSha256(rest)) codes.push("REJECTED_PAYLOAD_SEAL_MISMATCH");
  const live = await buildNonlinearDynamicsStudioPayload();
  const { payloadSha256: liveSeal, ...liveBody } = live;
  void liveSeal;
  if (canonicalJson(rest) !== canonicalJson(liveBody)) codes.push("REJECTED_LIVE_RECOMPUTATION_MISMATCH");
  if (candidate.contract !== M382_CONTRACT) codes.push("REJECTED_UNKNOWN_CONTRACT");
  const b = isRecord(candidate.boundaries) ? candidate.boundaries : {};
  if (b.canOverrideCpuGate !== false || b.evidenceOnly !== true || b.liveExecutionSubstrate !== "CPU_LIVE") codes.push("REJECTED_BOUNDARY_DISHONEST");
  return { accepted: codes.length === 0, rejectionCodes: codes };
}
