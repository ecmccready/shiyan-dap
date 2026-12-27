/**
 * M502: Deterministic Evaluation Latency, Memory & Reproducibility SLO Budget Verifier.
 *
 * M491-M510 Production-Grade Extrapolation Closure, Pilot Evaluation Kit, Telemetry & /evaluate UX,
 * Pass 3, PR 2 of 5 (M501-M505).
 *
 * Runs bounded deterministic verification passes of the core evaluators (M434 three-way accuracy
 * benchmark, M474 self-contained evaluation runner, M478 4-way compounding proof), each twice, and
 * measures wall-clock latency, heap delta, and byte-identical double-run replay.
 *
 * Replay comparison uses each evaluator's own sealed digest, which excludes wall-clock telemetry
 * (M434 excludedWallClockTelemetry), plus a canonical JSON comparison with wall-clock telemetry
 * removed. Measured latency and heap values are reported as observations only and are excluded
 * from the manifest digest, so the digest stays reproducible across machines.
 */
import {
  isRecord,
  M433_HONESTY_FOOTER,
  sha256Json,
} from "../equivalent-linear-material/m433-cpu-live-equivalent-linear-calibrator";
import { runM434ThreeWayAccuracyBenchmark } from "../equivalent-linear-material/m434-three-way-accuracy-benchmark";
import { runM474SelfContainedEval } from "../aethel-asset/m474-eval-runner";
import { runM478FourWayCompoundingProof } from "../aethel-asset/m478-four-way-compounding";
import { buildM501MerkleContinuityManifest } from "./m501-merkle-continuity-auditor";

export const M502_CONTRACT = "aethel.production-launch.m502-slo-budget-verifier/1" as const;
export const M502_MILESTONE = "M502" as const;
export const M502_SEQUENCE =
  "M491-M510 Production-Grade Extrapolation Closure, Pilot Evaluation Kit, Telemetry & /evaluate UX" as const;
export const M502_PASS = "PASS_3_HORIZONTAL_PRODUCTION_TELEMETRY_DRIFT_GOVERNANCE" as const;
export const M502_HONESTY_FOOTER = M433_HONESTY_FOOTER;

/** Generous production budgets: catches pathological regressions without flaking on shared CI hosts. */
export const M502_LATENCY_BUDGET_MS = 120_000 as const;
export const M502_HEAP_DELTA_BUDGET_BYTES = 1_536 * 1024 * 1024;

export type M502EvaluatorId = "M434" | "M474" | "M478";

export interface M502EvaluatorSloRow {
  readonly evaluatorId: M502EvaluatorId;
  readonly evaluatorName: string;
  readonly runs: 2;
  readonly sealedDigestRun1Sha256: string;
  readonly sealedDigestRun2Sha256: string;
  readonly sealedDigestMatch: boolean;
  readonly canonicalReplaySha256Run1: string;
  readonly canonicalReplaySha256Run2: string;
  readonly canonicalReplayMatch: boolean;
  readonly deterministicReplayMatch: boolean;
  readonly latencyBudgetMs: number;
  readonly latencyWithinBudget: boolean;
  readonly heapDeltaBudgetBytes: number;
  readonly heapWithinBudget: boolean;
  readonly sloStatus: "WITHIN_SLO" | "SLO_BREACH";
  readonly observed: Readonly<{
    latencyMsRun1: number;
    latencyMsRun2: number;
    maxLatencyMs: number;
    heapUsedBeforeBytes: number;
    heapUsedAfterBytes: number;
    heapDeltaBytes: number;
    includedInDigest: false;
  }>;
}

export interface M502SloBudgetManifest {
  readonly contract: typeof M502_CONTRACT;
  readonly milestone: typeof M502_MILESTONE;
  readonly sequence: typeof M502_SEQUENCE;
  readonly pass: typeof M502_PASS;
  readonly m501ContinuityRootSha256: string;
  readonly budgets: Readonly<{
    latencyBudgetMsPerRun: number;
    heapDeltaBudgetBytes: number;
    reproducibilityRequirement: "BYTE_IDENTICAL_DOUBLE_RUN_REPLAY";
  }>;
  readonly evaluators: readonly M502EvaluatorSloRow[];
  readonly evaluatorCount: number;
  readonly deterministicReplayMatch: boolean;
  readonly allLatencyWithinBudget: boolean;
  readonly allHeapWithinBudget: boolean;
  readonly sloVerdict: "SLO_BUDGETS_MET" | "SLO_BUDGET_BREACH";
  readonly observationNote: string;
  readonly honesty: Readonly<{
    liveExecutionSubstrate: "CPU_LIVE";
    modelMode: "SIMULATION_ONLY";
    evidenceOnly: true;
    canOverrideCpuGate: false;
    customerSavingsStatus: "UNMEASURED_UNTIL_CUSTOMER_RUN";
    acquisitionGate: "LOCKED (0 of 5)";
    physicalBoardStatus: "needs real board";
    latencyIsHostObservationNotPerformanceClaim: true;
  }>;
  readonly honestyFooter: typeof M502_HONESTY_FOOTER;
  readonly wallClockExcludedFromDigest: true;
  readonly m502SloBudgetManifestSha256: string;
}

export interface M502Verification {
  readonly accepted: boolean;
  readonly rejectionCodes: readonly string[];
}

const WALL_CLOCK_KEY_RE = /^(excludedWallClockTelemetry|executionMs|elapsedMs|wallClockMs|durationMs|latencyMs)$/;

/** Canonical JSON with wall-clock telemetry keys removed and object keys sorted. */
export function canonicalReplayJson(value: unknown): string {
  if (value === null || typeof value !== "object") return JSON.stringify(value) ?? "null";
  if (Array.isArray(value)) return "[" + value.map((v) => canonicalReplayJson(v)).join(",") + "]";
  const rec = value as Record<string, unknown>;
  const keys = Object.keys(rec)
    .filter((k) => !WALL_CLOCK_KEY_RE.test(k) && rec[k] !== undefined)
    .sort();
  return "{" + keys.map((k) => JSON.stringify(k) + ":" + canonicalReplayJson(rec[k])).join(",") + "}";
}

interface EvaluatorRun {
  readonly sealedDigestSha256: string;
  readonly manifest: unknown;
}

interface EvaluatorSpec {
  readonly evaluatorId: M502EvaluatorId;
  readonly evaluatorName: string;
  readonly run: () => EvaluatorRun;
}

const EVALUATORS: readonly EvaluatorSpec[] = Object.freeze([
  {
    evaluatorId: "M434",
    evaluatorName: "Three-way held-out accuracy benchmark",
    run: () => {
      const m = runM434ThreeWayAccuracyBenchmark();
      return { sealedDigestSha256: m.m434BenchmarkManifestSha256, manifest: m };
    },
  },
  {
    evaluatorId: "M474",
    evaluatorName: "Self-contained evaluation runner",
    run: () => {
      const m = runM474SelfContainedEval();
      return { sealedDigestSha256: m.evalOutputSha256, manifest: m };
    },
  },
  {
    evaluatorId: "M478",
    evaluatorName: "4-way compounding proof",
    run: () => {
      const m = runM478FourWayCompoundingProof();
      return { sealedDigestSha256: m.m478FourWayCompoundingManifestSha256, manifest: m };
    },
  },
] as const);

function round3(x: number): number {
  return Math.round(x * 1000) / 1000;
}

function measureEvaluator(spec: EvaluatorSpec): M502EvaluatorSloRow {
  const heapBefore = process.memoryUsage().heapUsed;
  const t1 = performance.now();
  const r1 = spec.run();
  const latency1 = performance.now() - t1;
  const t2 = performance.now();
  const r2 = spec.run();
  const latency2 = performance.now() - t2;
  const heapAfter = process.memoryUsage().heapUsed;

  const replay1 = sha256Json(canonicalReplayJson(r1.manifest));
  const replay2 = sha256Json(canonicalReplayJson(r2.manifest));
  const sealedDigestMatch = r1.sealedDigestSha256 === r2.sealedDigestSha256;
  const canonicalReplayMatch = replay1 === replay2;
  const deterministicReplayMatch = sealedDigestMatch && canonicalReplayMatch;
  const maxLatencyMs = Math.max(latency1, latency2);
  const heapDeltaBytes = heapAfter - heapBefore;
  const latencyWithinBudget = maxLatencyMs <= M502_LATENCY_BUDGET_MS;
  const heapWithinBudget = heapDeltaBytes <= M502_HEAP_DELTA_BUDGET_BYTES;

  return Object.freeze({
    evaluatorId: spec.evaluatorId,
    evaluatorName: spec.evaluatorName,
    runs: 2 as const,
    sealedDigestRun1Sha256: r1.sealedDigestSha256,
    sealedDigestRun2Sha256: r2.sealedDigestSha256,
    sealedDigestMatch,
    canonicalReplaySha256Run1: replay1,
    canonicalReplaySha256Run2: replay2,
    canonicalReplayMatch,
    deterministicReplayMatch,
    latencyBudgetMs: M502_LATENCY_BUDGET_MS,
    latencyWithinBudget,
    heapDeltaBudgetBytes: M502_HEAP_DELTA_BUDGET_BYTES,
    heapWithinBudget,
    sloStatus: deterministicReplayMatch && latencyWithinBudget && heapWithinBudget ? "WITHIN_SLO" : "SLO_BREACH",
    observed: Object.freeze({
      latencyMsRun1: round3(latency1),
      latencyMsRun2: round3(latency2),
      maxLatencyMs: round3(maxLatencyMs),
      heapUsedBeforeBytes: heapBefore,
      heapUsedAfterBytes: heapAfter,
      heapDeltaBytes,
      includedInDigest: false as const,
    }),
  });
}

function digestBody(m: Omit<M502SloBudgetManifest, "m502SloBudgetManifestSha256">): unknown {
  return {
    ...m,
    evaluators: m.evaluators.map((e) => {
      const { observed: _observed, ...rest } = e;
      void _observed;
      return rest;
    }),
  };
}

export async function buildM502SloBudgetManifest(): Promise<M502SloBudgetManifest> {
  const m501 = await buildM501MerkleContinuityManifest();
  const evaluators = EVALUATORS.map((spec) => measureEvaluator(spec));
  const deterministicReplayMatch = evaluators.every((e) => e.deterministicReplayMatch);
  const allLatencyWithinBudget = evaluators.every((e) => e.latencyWithinBudget);
  const allHeapWithinBudget = evaluators.every((e) => e.heapWithinBudget);

  const body: Omit<M502SloBudgetManifest, "m502SloBudgetManifestSha256"> = {
    contract: M502_CONTRACT,
    milestone: M502_MILESTONE,
    sequence: M502_SEQUENCE,
    pass: M502_PASS,
    m501ContinuityRootSha256: m501.continuityRootSha256,
    budgets: Object.freeze({
      latencyBudgetMsPerRun: M502_LATENCY_BUDGET_MS,
      heapDeltaBudgetBytes: M502_HEAP_DELTA_BUDGET_BYTES,
      reproducibilityRequirement: "BYTE_IDENTICAL_DOUBLE_RUN_REPLAY" as const,
    }),
    evaluators: Object.freeze(evaluators),
    evaluatorCount: evaluators.length,
    deterministicReplayMatch,
    allLatencyWithinBudget,
    allHeapWithinBudget,
    sloVerdict: deterministicReplayMatch && allLatencyWithinBudget && allHeapWithinBudget ? "SLO_BUDGETS_MET" : "SLO_BUDGET_BREACH",
    observationNote:
      "Latency and heap values are host observations from this verification pass; they are excluded from the digest and are not performance claims.",
    honesty: Object.freeze({
      liveExecutionSubstrate: "CPU_LIVE" as const,
      modelMode: "SIMULATION_ONLY" as const,
      evidenceOnly: true as const,
      canOverrideCpuGate: false as const,
      customerSavingsStatus: "UNMEASURED_UNTIL_CUSTOMER_RUN" as const,
      acquisitionGate: "LOCKED (0 of 5)" as const,
      physicalBoardStatus: "needs real board" as const,
      latencyIsHostObservationNotPerformanceClaim: true as const,
    }),
    honestyFooter: M502_HONESTY_FOOTER,
    wallClockExcludedFromDigest: true as const,
  };
  return Object.freeze({ ...body, m502SloBudgetManifestSha256: sha256Json(digestBody(body)) });
}

export async function verifyM502SloBudgetManifest(candidate: unknown): Promise<M502Verification> {
  const codes: string[] = [];
  if (!isRecord(candidate)) return { accepted: false, rejectionCodes: ["REJECTED_MALFORMED_MANIFEST"] };
  const { m502SloBudgetManifestSha256: claimed, ...rest } = candidate;
  if (typeof claimed !== "string") {
    codes.push("REJECTED_MANIFEST_DIGEST_MISSING");
  } else {
    const typed = rest as unknown as Omit<M502SloBudgetManifest, "m502SloBudgetManifestSha256">;
    if (!Array.isArray(typed.evaluators)) codes.push("REJECTED_EVALUATORS_MISSING");
    else if (claimed !== sha256Json(digestBody(typed))) codes.push("REJECTED_MANIFEST_DIGEST_MISMATCH");
  }
  if (candidate.contract !== M502_CONTRACT) codes.push("REJECTED_CONTRACT_MISMATCH");
  if (candidate.deterministicReplayMatch !== true) codes.push("REJECTED_REPLAY_MISMATCH");
  if (candidate.sloVerdict !== "SLO_BUDGETS_MET") codes.push("REJECTED_SLO_BREACH");
  const live = await buildM502SloBudgetManifest();
  if (claimed !== live.m502SloBudgetManifestSha256) codes.push("REJECTED_LIVE_MANIFEST_DRIFT");
  if (candidate.m501ContinuityRootSha256 !== live.m501ContinuityRootSha256) codes.push("REJECTED_CONTINUITY_ROOT_DRIFT");
  return { accepted: codes.length === 0, rejectionCodes: Object.freeze(codes) };
}
