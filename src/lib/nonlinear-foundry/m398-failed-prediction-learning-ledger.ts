/**
 * M398: Immutable SHA-256 Failed-Prediction Learning Evidence Ledger.
 *
 * Multiscale Nonlinear Foundry Dynamics & Virtual Material Engine, Pass 3, PR 1 of 5
 * (M388-M407). Purely additive and self-contained against origin/main.
 *
 * Point 7 of the foundry pipeline: preserve failed predictions as learning evidence.
 *
 * Re-runs the live M376 CPU_LIVE 20-schedule residual oracle (M254 4-class Blackwell-reference
 * schedules executed on the host CPU, outputs verified by exact SHA-256 agreement) and records
 * every failed SIMULATION_ONLY prediction of the M376 nonlinear K(X) model as a permanent,
 * append-only ledger entry:
 *   - RANK_INVERSION: within a benchmark class, a pair of schedules whose predicted cost order
 *     strictly contradicts the CPU_LIVE measured cost order
 *   - RANK_TIE_UNRESOLVED: a pair the prediction ranks equal although CPU_LIVE measured a
 *     different cost (the prediction failed to separate them)
 *   - SIGN_ERROR: relative to the class baseline, the prediction says cheaper while CPU_LIVE
 *     measured more expensive, or the reverse
 *   - RESIDUAL_EXCEEDANCE: |predicted - measured| cost ratio exceeds the residual bound, fixed
 *     as the largest absolute nonlinear endpoint residual of the M376 oracle
 * plus the aggregate interior-error record from M376 (nonlinearReducesInteriorRmse: false,
 * interior RMSE 0.3866 nonlinear vs 0.3769 linear) and the M375 record of 0 rank-order flips
 * between the linear and nonlinear counterfactual rankings.
 *
 * The ledger is an append-only SHA-256 hash chain. Verification recomputes the expected failure
 * set from live CPU_LIVE evidence and rejects fail-closed if any failure is deleted, hidden,
 * reordered, altered, duplicated or marked unpreserved, even when the chain is resealed.
 *
 * Honesty: predictions are SIMULATION_ONLY evidence; CPU_LIVE is the sole live substrate and
 * governs. Nothing is measured on a GPU. Failures are preserved, never erased.
 */
import { createHash } from "node:crypto";
import {
  runM376ResidualVerifier,
  type M376VerifierManifest,
  type VerifiedScheduleRecord,
} from "../nonlinear-compute-dynamics/m376-cpu-live-residual-verifier";
import { runM375CounterfactualRanker } from "../nonlinear-compute-dynamics/m375-nonlinear-counterfactual-ranker";

export const M398_CONTRACT = "aethel.nonlinear-foundry.m398-failed-prediction-learning-ledger/1" as const;
export const M398_MILESTONE = "M398" as const;
export const M398_PR_POSITION = "Pass 3, PR 1 of 5" as const;
export const M398_SEQUENCE = "M388-M407 Multiscale Nonlinear Foundry Dynamics & Virtual Material Engine" as const;
export const M398_NEW_FILES: readonly string[] = Object.freeze([
  "src/lib/nonlinear-foundry/m398-failed-prediction-learning-ledger.ts",
  "scripts/check-m398-failed-prediction-learning-ledger.ts",
]);
export const M398_HONESTY_FOOTER =
  'CPU is the sole live customer execution substrate · GPU/TPU NOT_AVAILABLE · Virtual Silicon SIMULATION_ONLY · 4D-SCP STUB_ONLY · Physical chip NOT_ESTABLISHED · Acquisition gate LOCKED (0 of 5) · Physical board remains "needs real board"' as const;

export const M398_GENESIS_PREV_SHA256 = "0".repeat(64);
export const M398_TIE_EPSILON = 1e-9 as const;

export interface FoundryHonestyBoundary {
  readonly substrateStatus: "CPU_LIVE_SOLE_LIVE";
  readonly liveExecutionSubstrate: "CPU_LIVE";
  readonly gpuTpuStatus: "NOT_AVAILABLE";
  readonly virtualSiliconStatus: "SIMULATION_ONLY";
  readonly nonlinearDynamicsMode: "SIMULATION_ONLY";
  readonly virtualMaterialModel: true;
  readonly physicalSiliconRequired: false;
  readonly noExternalCeilingAssumed: true;
  readonly evidenceOnly: true;
  readonly canOverrideCpuGate: false;
  readonly cpuLiveAlwaysGoverns: true;
  readonly scp4dStatus: "STUB_ONLY";
  readonly physicalChipStatus: "NOT_ESTABLISHED";
  readonly acquisitionGateStatus: "LOCKED_0_OF_5";
  readonly customerSavingsStatus: "UNMEASURED_UNTIL_CUSTOMER_RUN";
  readonly physicalBoardStatus: "needs real board";
  readonly autoMergeAllowed: false;
  readonly autoBillingAllowed: false;
}

export const M398_HONESTY: FoundryHonestyBoundary = Object.freeze({
  substrateStatus: "CPU_LIVE_SOLE_LIVE" as const,
  liveExecutionSubstrate: "CPU_LIVE" as const,
  gpuTpuStatus: "NOT_AVAILABLE" as const,
  virtualSiliconStatus: "SIMULATION_ONLY" as const,
  nonlinearDynamicsMode: "SIMULATION_ONLY" as const,
  virtualMaterialModel: true as const,
  physicalSiliconRequired: false as const,
  noExternalCeilingAssumed: true as const,
  evidenceOnly: true as const,
  canOverrideCpuGate: false as const,
  cpuLiveAlwaysGoverns: true as const,
  scp4dStatus: "STUB_ONLY" as const,
  physicalChipStatus: "NOT_ESTABLISHED" as const,
  acquisitionGateStatus: "LOCKED_0_OF_5" as const,
  customerSavingsStatus: "UNMEASURED_UNTIL_CUSTOMER_RUN" as const,
  physicalBoardStatus: "needs real board" as const,
  autoMergeAllowed: false as const,
  autoBillingAllowed: false as const,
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

export function round12(v: number): number {
  const r = Math.round(v * 1e12) / 1e12;
  return Object.is(r, -0) ? 0 : r;
}

function isRecord(v: unknown): v is Record<string, unknown> {
  return typeof v === "object" && v !== null && !Array.isArray(v);
}

// ---------------------------------------------------------------------------
// Failure detection
// ---------------------------------------------------------------------------

export type FailureKind =
  | "RANK_INVERSION"
  | "RANK_TIE_UNRESOLVED"
  | "SIGN_ERROR"
  | "RESIDUAL_EXCEEDANCE"
  | "AGGREGATE_INTERIOR_RMSE_NOT_REDUCED"
  | "AGGREGATE_NO_RANK_ORDER_SEPARATION_VS_LINEAR";

export type FailureScope = "SCHEDULE" | "SCHEDULE_PAIR" | "AGGREGATE";

export interface FailureBody {
  readonly failureId: string;
  readonly kind: FailureKind;
  readonly scope: FailureScope;
  readonly sourceMilestone: "M375" | "M376";
  readonly predictionModel: "M376_NONLINEAR_K_OF_X" | "M375_LINEAR_VS_NONLINEAR_COUNTERFACTUAL";
  readonly classId: string | null;
  readonly scheduleIds: readonly string[];
  readonly interiorOnly: boolean;
  readonly measured: Readonly<Record<string, number | boolean | string | null>>;
  readonly learningNote: string;
}

export interface LedgerEntry extends FailureBody {
  readonly sequence: number;
  readonly preserved: true;
  readonly appendOnly: true;
  readonly prevEntrySha256: string;
  readonly entrySha256: string;
}

function entryHash(body: Omit<LedgerEntry, "entrySha256">): string {
  return sha256Hex("m398-ledger-entry:" + canonicalJson(body));
}

export function detectFailures(m376: M376VerifierManifest, m375CandidatesWithRankShift: number, m375OrdinalChanged: boolean): {
  readonly failures: readonly FailureBody[];
  readonly residualBound: number;
} {
  const residualBound = round12(m376.oracle.maxAbsNonlinearEndpointResidual);
  const out: FailureBody[] = [];
  const classes = [...new Set(m376.schedules.map((s) => s.classId))];

  // Aggregate records first (stable order).
  out.push({
    failureId: "F:AGG:M376:INTERIOR_RMSE_NOT_REDUCED",
    kind: "AGGREGATE_INTERIOR_RMSE_NOT_REDUCED",
    scope: "AGGREGATE",
    sourceMilestone: "M376",
    predictionModel: "M376_NONLINEAR_K_OF_X",
    classId: null,
    scheduleIds: m376.schedules.filter((s) => !s.usedInCalibration).map((s) => s.classId + "/" + s.scheduleId),
    interiorOnly: true,
    measured: {
      interiorLinearRmse: m376.oracle.interiorLinearRmse,
      interiorNonlinearRmse: m376.oracle.interiorNonlinearRmse,
      nonlinearReducesInteriorRmse: m376.oracle.nonlinearReducesInteriorRmse,
      nonlinearReducesEndpointRmse: m376.oracle.nonlinearReducesEndpointRmse,
      interiorScheduleCount: m376.schedules.filter((s) => !s.usedInCalibration).length,
    },
    learningNote:
      "M376 real record: on interior schedules never used in calibration the nonlinear K(X) model does not reduce RMSE versus the linear model; preserved as learning evidence, not hidden.",
  });
  out.push({
    failureId: "F:AGG:M375:NO_RANK_ORDER_SEPARATION_VS_LINEAR",
    kind: "AGGREGATE_NO_RANK_ORDER_SEPARATION_VS_LINEAR",
    scope: "AGGREGATE",
    sourceMilestone: "M375",
    predictionModel: "M375_LINEAR_VS_NONLINEAR_COUNTERFACTUAL",
    classId: null,
    scheduleIds: [],
    interiorOnly: false,
    measured: {
      candidatesWithRankShift: m375CandidatesWithRankShift,
      ordinalRankingChanged: m375OrdinalChanged,
    },
    learningNote:
      "M375 real record: the nonlinear counterfactual ranking produced 0 rank-order flips versus the linear ranking; preserved so later recalibration is judged against it.",
  });

  for (const classId of classes) {
    const rows = m376.schedules.filter((s) => s.classId === classId);
    const baseline = rows.find((s) => s.role === "BASELINE");
    if (baseline === undefined) throw new Error("M398: baseline schedule missing for " + classId);

    // Pairwise rank failures.
    for (let i = 0; i < rows.length; i++) {
      for (let j = i + 1; j < rows.length; j++) {
        const a = rows[i];
        const b = rows[j];
        const dm = a.liveCostRatio - b.liveCostRatio;
        if (Math.abs(dm) <= M398_TIE_EPSILON) continue;
        const dp = a.nonlinearPrediction - b.nonlinearPrediction;
        const tie = Math.abs(dp) <= M398_TIE_EPSILON;
        if (!tie && Math.sign(dm) === Math.sign(dp)) continue;
        const kind: FailureKind = tie ? "RANK_TIE_UNRESOLVED" : "RANK_INVERSION";
        out.push({
          failureId: "F:" + kind + ":" + classId + ":" + a.scheduleId + "|" + b.scheduleId,
          kind,
          scope: "SCHEDULE_PAIR",
          sourceMilestone: "M376",
          predictionModel: "M376_NONLINEAR_K_OF_X",
          classId,
          scheduleIds: [a.scheduleId, b.scheduleId],
          interiorOnly: !a.usedInCalibration && !b.usedInCalibration,
          measured: {
            firstMeasuredCostRatio: a.liveCostRatio,
            secondMeasuredCostRatio: b.liveCostRatio,
            firstPredictedCostRatio: a.nonlinearPrediction,
            secondPredictedCostRatio: b.nonlinearPrediction,
            firstPolicyCoordinateP: a.state[4],
            secondPolicyCoordinateP: b.state[4],
            identicalStateVector: canonicalJson(a.state) === canonicalJson(b.state),
          },
          learningNote: tie
            ? "Prediction assigns equal cost to schedules that CPU_LIVE measured differently; a state-only model cannot separate schedules that share the same state vector."
            : "Predicted cost order strictly contradicts the CPU_LIVE measured cost order.",
        });
      }
    }

    // Per-schedule sign errors and residual exceedances.
    for (const s of rows) {
      if (s.scheduleId !== baseline.scheduleId) {
        const dm = s.liveCostRatio - baseline.liveCostRatio;
        const dp = s.nonlinearPrediction - baseline.nonlinearPrediction;
        if (Math.abs(dm) > 1e-6 && Math.abs(dp) > 1e-6 && Math.sign(dm) !== Math.sign(dp)) {
          out.push(scheduleFailure(s, "SIGN_ERROR", residualBound, {
            measuredDeltaVsBaseline: round12(dm),
            predictedDeltaVsBaseline: round12(dp),
          }, "Relative to the class baseline the prediction has the wrong sign versus the CPU_LIVE measurement."));
        }
      }
      if (Math.abs(s.nonlinearResidual) > residualBound) {
        out.push(scheduleFailure(s, "RESIDUAL_EXCEEDANCE", residualBound, {
          linearResidual: s.linearResidual,
          nonlinearCloserThanLinear: s.nonlinearCloserThanLinear,
        }, "Absolute nonlinear prediction residual exceeds the residual bound fixed by the largest M376 endpoint residual."));
      }
    }
  }
  return { failures: out, residualBound };
}

function scheduleFailure(
  s: VerifiedScheduleRecord,
  kind: "SIGN_ERROR" | "RESIDUAL_EXCEEDANCE",
  residualBound: number,
  extra: Readonly<Record<string, number | boolean | string | null>>,
  note: string,
): FailureBody {
  return {
    failureId: "F:" + kind + ":" + s.classId + ":" + s.scheduleId,
    kind,
    scope: "SCHEDULE",
    sourceMilestone: "M376",
    predictionModel: "M376_NONLINEAR_K_OF_X",
    classId: s.classId,
    scheduleIds: [s.scheduleId],
    interiorOnly: !s.usedInCalibration,
    measured: {
      measuredCostRatio: s.liveCostRatio,
      predictedCostRatio: s.nonlinearPrediction,
      nonlinearResidual: s.nonlinearResidual,
      residualBound,
      usedInCalibration: s.usedInCalibration,
      exactnessVerified: s.exactnessVerified,
      outputSha256: s.outputSha256,
      ...extra,
    },
    learningNote: note,
  };
}

export function appendFailures(failures: readonly FailureBody[]): LedgerEntry[] {
  const entries: LedgerEntry[] = [];
  let prev = M398_GENESIS_PREV_SHA256;
  failures.forEach((f, i) => {
    const body = { ...f, sequence: i, preserved: true as const, appendOnly: true as const, prevEntrySha256: prev };
    const entrySha256 = entryHash(body);
    entries.push({ ...body, entrySha256 });
    prev = entrySha256;
  });
  return entries;
}

// ---------------------------------------------------------------------------
// Ledger
// ---------------------------------------------------------------------------

export interface FailureCounts {
  readonly RANK_INVERSION: number;
  readonly RANK_TIE_UNRESOLVED: number;
  readonly SIGN_ERROR: number;
  readonly RESIDUAL_EXCEEDANCE: number;
  readonly AGGREGATE_INTERIOR_RMSE_NOT_REDUCED: number;
  readonly AGGREGATE_NO_RANK_ORDER_SEPARATION_VS_LINEAR: number;
}

export interface M398Ledger {
  readonly genesisPrevSha256: string;
  readonly entries: readonly LedgerEntry[];
  readonly entryCount: number;
  readonly ledgerHeadSha256: string;
  readonly preservedFailureIdsSha256: string;
  readonly counts: FailureCounts;
  readonly residualBound: number;
  readonly residualBoundSource: "M376_MAX_ABS_NONLINEAR_ENDPOINT_RESIDUAL";
  readonly interiorFailureCount: number;
  readonly source: {
    readonly m254SuiteManifestSha256: string;
    readonly m376VerifierManifestSha256: string;
    readonly m375RankerManifestSha256: string;
    readonly m376ScheduleCount: number;
    readonly m376AllExactnessVerified: boolean;
    readonly m376InteriorLinearRmse: number;
    readonly m376InteriorNonlinearRmse: number;
    readonly m376NonlinearReducesInteriorRmse: boolean;
  };
}

export function countKinds(entries: readonly { readonly kind: FailureKind }[]): FailureCounts {
  const c = {
    RANK_INVERSION: 0,
    RANK_TIE_UNRESOLVED: 0,
    SIGN_ERROR: 0,
    RESIDUAL_EXCEEDANCE: 0,
    AGGREGATE_INTERIOR_RMSE_NOT_REDUCED: 0,
    AGGREGATE_NO_RANK_ORDER_SEPARATION_VS_LINEAR: 0,
  };
  for (const e of entries) c[e.kind] += 1;
  return c;
}

export function buildM398Ledger(): M398Ledger {
  const m376 = runM376ResidualVerifier();
  const m375 = runM375CounterfactualRanker();
  const { failures, residualBound } = detectFailures(
    m376,
    m375.globalSummary.candidatesWithRankShift,
    m375.globalSummary.ordinalRankingChanged,
  );
  const entries = appendFailures(failures);
  return {
    genesisPrevSha256: M398_GENESIS_PREV_SHA256,
    entries,
    entryCount: entries.length,
    ledgerHeadSha256: entries.length === 0 ? M398_GENESIS_PREV_SHA256 : entries[entries.length - 1].entrySha256,
    preservedFailureIdsSha256: canonicalSha256(entries.map((e) => e.failureId)),
    counts: countKinds(entries),
    residualBound,
    residualBoundSource: "M376_MAX_ABS_NONLINEAR_ENDPOINT_RESIDUAL",
    interiorFailureCount: entries.filter((e) => e.interiorOnly).length,
    source: {
      m254SuiteManifestSha256: m376.source.suiteManifestSha256,
      m376VerifierManifestSha256: m376.m376VerifierManifestSha256,
      m375RankerManifestSha256: m375.m375RankerManifestSha256,
      m376ScheduleCount: m376.scheduleCount,
      m376AllExactnessVerified: m376.oracle.allExactnessVerified,
      m376InteriorLinearRmse: m376.oracle.interiorLinearRmse,
      m376InteriorNonlinearRmse: m376.oracle.interiorNonlinearRmse,
      m376NonlinearReducesInteriorRmse: m376.oracle.nonlinearReducesInteriorRmse,
    },
  };
}

// ---------------------------------------------------------------------------
// Fail-closed ledger verification (append-only, no deletion or hiding)
// ---------------------------------------------------------------------------

export interface LedgerVerification {
  readonly accepted: boolean;
  readonly rejectionCodes: readonly string[];
}

export function verifyLedgerEntries(candidate: unknown, expected: M398Ledger): LedgerVerification {
  const codes: string[] = [];
  if (!Array.isArray(candidate)) return { accepted: false, rejectionCodes: ["REJECTED_LEDGER_NOT_ARRAY"] };
  const rows = candidate as unknown[];
  const ids: string[] = [];
  let prev = M398_GENESIS_PREV_SHA256;
  rows.forEach((row, i) => {
    if (!isRecord(row)) {
      codes.push("REJECTED_ENTRY_NOT_OBJECT");
      return;
    }
    if (typeof row.failureId === "string") ids.push(row.failureId);
    if (row.preserved !== true) codes.push("REJECTED_FAILURE_HIDDEN");
    if (row.appendOnly !== true) codes.push("REJECTED_APPEND_ONLY_FLAG_REMOVED");
    if (row.sequence !== i) codes.push("REJECTED_SEQUENCE_MISMATCH");
    if (row.prevEntrySha256 !== prev) codes.push("REJECTED_CHAIN_LINK_BROKEN");
    const { entrySha256, ...body } = row;
    if (typeof entrySha256 !== "string" || entrySha256 !== entryHash(body as Omit<LedgerEntry, "entrySha256">)) {
      codes.push("REJECTED_ENTRY_SEAL_MISMATCH");
    }
    prev = typeof entrySha256 === "string" ? entrySha256 : "";
  });
  const expectedIds = expected.entries.map((e) => e.failureId);
  const missing = expectedIds.filter((id) => !ids.includes(id));
  if (missing.length > 0) codes.push("REJECTED_FAILURE_DELETED");
  if (new Set(ids).size !== ids.length) codes.push("REJECTED_DUPLICATE_FAILURE");
  if (ids.some((id) => !expectedIds.includes(id))) codes.push("REJECTED_UNKNOWN_FAILURE_INSERTED");
  if (rows.length === expected.entries.length && canonicalJson(rows) !== canonicalJson(expected.entries)) {
    codes.push("REJECTED_LIVE_RECOMPUTATION_MISMATCH");
  }
  if (prev !== expected.ledgerHeadSha256) codes.push("REJECTED_LEDGER_HEAD_MISMATCH");
  const unique = [...new Set(codes)];
  return { accepted: unique.length === 0, rejectionCodes: unique };
}

export interface TamperProbeResult {
  readonly probeId: string;
  readonly description: string;
  readonly rejectedFailClosed: boolean;
  readonly rejectionCodes: readonly string[];
}

function cloneJson<T>(v: T): T {
  return JSON.parse(JSON.stringify(v)) as T;
}

/** Reseal a mutated chain so probes test semantic detection, not only broken seals. */
function resealChain(rows: Record<string, unknown>[]): Record<string, unknown>[] {
  let prev = M398_GENESIS_PREV_SHA256;
  return rows.map((r, i) => {
    const { entrySha256: _old, ...rest } = r;
    void _old;
    const body = { ...rest, sequence: i, prevEntrySha256: prev };
    const entrySha256 = entryHash(body as Omit<LedgerEntry, "entrySha256">);
    prev = entrySha256;
    return { ...body, entrySha256 };
  });
}

export function runM398TamperProbes(ledger: M398Ledger): TamperProbeResult[] {
  const base = cloneJson(ledger.entries) as unknown as Record<string, unknown>[];
  const out: TamperProbeResult[] = [];
  const probe = (probeId: string, description: string, rows: unknown): void => {
    const v = verifyLedgerEntries(rows, ledger);
    out.push({ probeId, description, rejectedFailClosed: !v.accepted, rejectionCodes: v.rejectionCodes });
  };
  const interiorIdx = base.findIndex((r) => r.failureId === "F:AGG:M376:INTERIOR_RMSE_NOT_REDUCED");
  const inversionIdx = base.findIndex((r) => r.kind === "RANK_INVERSION");

  probe("T01_DELETE_FIRST", "delete the first entry", base.slice(1));
  probe("T02_DELETE_LAST", "delete the last entry", base.slice(0, -1));
  probe("T03_DELETE_M376_INTERIOR_RECORD", "delete the M376 interior RMSE record", base.filter((_, i) => i !== interiorIdx));
  probe("T04_DELETE_M376_INTERIOR_RECORD_RESEALED", "delete the M376 interior RMSE record and reseal the chain", resealChain(base.filter((_, i) => i !== interiorIdx)));
  if (inversionIdx >= 0) {
    probe("T05_DELETE_RANK_INVERSION_RESEALED", "delete a rank inversion and reseal the chain", resealChain(base.filter((_, i) => i !== inversionIdx)));
  }
  probe("T06_HIDE_FAILURE_FLAG", "mark a failure as not preserved", base.map((r, i) => (i === 2 ? { ...r, preserved: false } : r)));
  probe("T07_HIDE_FAILURE_FLAG_RESEALED", "mark a failure as not preserved and reseal", resealChain(base.map((r, i) => (i === 2 ? { ...r, preserved: false } : r))));
  probe("T08_REORDER", "swap two entries", base.map((r, i) => (i === 3 ? base[4] : i === 4 ? base[3] : r)));
  probe("T09_ALTER_MEASURED_RESEALED", "alter a measured value and reseal", resealChain(base.map((r, i) => (i === 1 ? { ...r, measured: { forged: true } } : r))));
  probe("T10_FLIP_INTERIOR_FLAG_RESEALED", "rewrite nonlinearReducesInteriorRmse to true and reseal", resealChain(base.map((r, i) => (i === interiorIdx ? { ...r, measured: { ...(r.measured as Record<string, unknown>), nonlinearReducesInteriorRmse: true } } : r))));
  probe("T11_DUPLICATE", "duplicate an entry", [...base, base[0]]);
  probe("T12_INSERT_UNKNOWN_RESEALED", "insert an unknown failure and reseal", resealChain([...base, { ...base[0], failureId: "F:FORGED" }]));
  probe("T13_TRUNCATE_ALL", "erase the whole ledger", []);
  probe("T14_NOT_ARRAY", "ledger replaced by an object", { entries: base });
  probe("T15_BREAK_PREV", "alter a prev hash", base.map((r, i) => (i === 5 ? { ...r, prevEntrySha256: "f".repeat(64) } : r)));
  probe("T16_DROP_APPEND_ONLY_RESEALED", "remove appendOnly and reseal", resealChain(base.map((r, i) => (i === 6 ? { ...r, appendOnly: false } : r))));
  return out;
}

export interface M398Manifest {
  readonly contract: typeof M398_CONTRACT;
  readonly milestone: typeof M398_MILESTONE;
  readonly prPosition: typeof M398_PR_POSITION;
  readonly sequence: typeof M398_SEQUENCE;
  readonly newFiles: readonly string[];
  readonly ledger: M398Ledger;
  readonly ledgerSelfVerified: boolean;
  readonly tamperProbes: readonly TamperProbeResult[];
  readonly tamperProbeCount: number;
  readonly tamperProbesRejectedCount: number;
  readonly allTamperProbesRejectedFailClosed: boolean;
  readonly learningEvidencePolicy: {
    readonly failedPredictionsPreserved: true;
    readonly appendOnly: true;
    readonly deletionAllowed: false;
    readonly failuresUsedForLearning: true;
    readonly wallClockExcludedFromDigest: true;
  };
  readonly honesty: FoundryHonestyBoundary;
  readonly honestyFooter: typeof M398_HONESTY_FOOTER;
  readonly m398FailedPredictionLearningLedgerManifestSha256: string;
}

export function buildM398FailedPredictionLearningLedgerManifestUncached(): M398Manifest {
  const ledger = buildM398Ledger();
  const self = verifyLedgerEntries(cloneJson(ledger.entries), ledger);
  const tamperProbes = runM398TamperProbes(ledger);
  const rejected = tamperProbes.filter((p) => p.rejectedFailClosed).length;
  const body = {
    contract: M398_CONTRACT,
    milestone: M398_MILESTONE,
    prPosition: M398_PR_POSITION,
    sequence: M398_SEQUENCE,
    newFiles: M398_NEW_FILES,
    ledger,
    ledgerSelfVerified: self.accepted,
    tamperProbes,
    tamperProbeCount: tamperProbes.length,
    tamperProbesRejectedCount: rejected,
    allTamperProbesRejectedFailClosed: tamperProbes.length >= 16 && rejected === tamperProbes.length,
    learningEvidencePolicy: {
      failedPredictionsPreserved: true as const,
      appendOnly: true as const,
      deletionAllowed: false as const,
      failuresUsedForLearning: true as const,
      wallClockExcludedFromDigest: true as const,
    },
    honesty: M398_HONESTY,
    honestyFooter: M398_HONESTY_FOOTER,
  };
  return { ...body, m398FailedPredictionLearningLedgerManifestSha256: canonicalSha256(body) };
}

let cached: M398Manifest | null = null;
export function buildM398FailedPredictionLearningLedgerManifest(): M398Manifest {
  if (cached === null) cached = buildM398FailedPredictionLearningLedgerManifestUncached();
  return cached;
}

export interface M398Verification {
  readonly accepted: boolean;
  readonly rejectionCodes: readonly string[];
}

export function verifyM398Manifest(candidate: unknown): M398Verification {
  if (!isRecord(candidate)) return { accepted: false, rejectionCodes: ["REJECTED_MALFORMED_MANIFEST"] };
  const codes: string[] = [];
  const { m398FailedPredictionLearningLedgerManifestSha256: claimed, ...rest } = candidate;
  if (typeof claimed !== "string" || claimed !== canonicalSha256(rest)) codes.push("REJECTED_MANIFEST_SEAL_MISMATCH");
  const live = buildM398FailedPredictionLearningLedgerManifest();
  const { m398FailedPredictionLearningLedgerManifestSha256: liveSeal, ...liveBody } = live;
  void liveSeal;
  if (canonicalJson(rest) !== canonicalJson(liveBody)) codes.push("REJECTED_LIVE_RECOMPUTATION_MISMATCH");
  const ledger = isRecord(candidate.ledger) ? candidate.ledger : {};
  const lv = verifyLedgerEntries(ledger.entries, live.ledger);
  if (!lv.accepted) codes.push(...lv.rejectionCodes);
  const h = isRecord(candidate.honesty) ? candidate.honesty : {};
  if (h.canOverrideCpuGate !== false || h.evidenceOnly !== true) codes.push("REJECTED_VIRTUAL_SILICON_OVERRIDE");
  const unique = [...new Set(codes)];
  return { accepted: unique.length === 0, rejectionCodes: unique };
}
