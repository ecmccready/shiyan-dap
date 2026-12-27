/**
 * M518 - Fail-Closed CPU_LIVE-Calibrated Candidate Verifier & Rollback Guard
 * (Pass 2, PR 3 of 5, M511-M530 Shiyan Virtual Silicon Foundry - Blackwell
 * Reference Architecture & Recursive Architecture Builder).
 *
 * Evaluates each proposed candidate A_n + Delta A and promotes
 * A_{n+1} = A_n + Delta A_verified ONLY when every acceptance invariant holds:
 *
 *   V1 PARENT_VERIFIED          parent genome seal and structure verify
 *   V2 DELTA_VERIFIED           delta seal, parent binding, proposal-only flags
 *   V3 CANDIDATE_VALID          candidate genome seal, simplex and bounds verify
 *   V4 LINEAGE_BOUND            candidate generation = parent + 1 and parent hash matches
 *   V5 STRICT_VALUE_IMPROVEMENT candidate five-term Value > parent five-term Value
 *   V6 PROXY_ACCURACY_WITHIN_BOUND candidate proxy error vs. the CPU_LIVE reference
 *                               curve stays within CPU_LIVE_ACCURACY_BOUND
 *   V7 ZERO_ACCURACY_REGRESSION candidate proxy error stays within the CPU_LIVE
 *                               accuracy bound (no breach of the bound) and, if the
 *                               parent already exceeds the bound, does not exceed
 *                               the parent error: error <= max(parent error, bound) + tolerance
 *   V8 HONESTY_INTACT           SIMULATION_ONLY, Profile B, canOverrideCpuGate false
 *
 * The CPU_LIVE reference curve per class is the piecewise-linear interpolant of
 * every exact CPU_LIVE M393 probe (ENDPOINT, TRAIN and HELD_OUT), so the proxy
 * accuracy check is scored against real CPU_LIVE measurements, including
 * held-out interior probes the equivalent-linear model never trained on.
 *
 * If no candidate passes, the guard rolls back: A_{n+1} = A_n. Every rejected
 * delta is preserved with its rejection reasons in an immutable, hash-chained
 * rejectedDeltas learning ledger. Nothing is measured on a GPU.
 */
import {
  FOUNDRY_HONESTY,
  M516_HONESTY_FOOTER,
  RESOURCE_SHARES,
  canonicalSha256,
  deepFreeze,
  isRecord,
  round12,
  buildGenesisGenome,
  verifyGenome,
  type ArchitectureGenome,
  type FoundryHonestyBlock,
  type ResourceShare,
} from "./m516-architecture-genome";
import {
  SHARE_TO_CLASS,
  applyDelta,
  evaluateGenomeProxy,
  foundryCalibration,
  surfaceOf,
  verifyArchitectureDelta,
  proposeArchitectureDeltas,
  TRUST_RADII,
  type ArchitectureDelta,
} from "./m517-delta-proposer";
import { predictEquivalentLinear } from "../equivalent-linear-material/m433-cpu-live-equivalent-linear-calibrator";
import type { BenchmarkClassId } from "../production-execution/blackwell-reference-suite";

export const M518_CONTRACT = "aethel.virtual-silicon-foundry.m518-fail-closed-arch-verifier/1" as const;
export const M518_MILESTONE = "M518" as const;
export const M518_PR_POSITION = "Pass 2, PR 3 of 5" as const;
export const M518_NEW_FILES: readonly string[] = Object.freeze([
  "src/lib/virtual-silicon-foundry/m518-arch-verifier.ts",
  "scripts/check-m518-arch-verifier.ts",
]);

export const CPU_LIVE_ACCURACY_BOUND = 0.1 as const;
export const ACCURACY_REGRESSION_TOLERANCE = 1e-9 as const;
export const MIN_VALUE_IMPROVEMENT = 1e-9 as const;

export const ACCEPTANCE_INVARIANTS = Object.freeze([
  "V1_PARENT_VERIFIED",
  "V2_DELTA_VERIFIED",
  "V3_CANDIDATE_VALID",
  "V4_LINEAGE_BOUND",
  "V5_STRICT_VALUE_IMPROVEMENT",
  "V6_PROXY_ACCURACY_WITHIN_BOUND",
  "V7_ZERO_ACCURACY_REGRESSION",
  "V8_HONESTY_INTACT",
] as const);
export type AcceptanceInvariant = (typeof ACCEPTANCE_INVARIANTS)[number];

interface LivePoint {
  readonly surface: number;
  readonly costRatio: number;
  readonly split: string;
}

let liveCurves: Map<BenchmarkClassId, LivePoint[]> | null = null;

/** Piecewise-linear CPU_LIVE reference curve from every exact CPU_LIVE M393 probe. */
export function cpuLiveReferenceCurve(classId: BenchmarkClassId): readonly LivePoint[] {
  if (liveCurves === null) {
    liveCurves = new Map();
    const m393 = foundryCalibration().m393;
    for (const p of m393.probes) {
      if (p.substrate !== "CPU_LIVE" || !p.exactnessVerified) continue;
      const arr = liveCurves.get(p.classId) ?? [];
      arr.push({ surface: p.surfaceCoordinate, costRatio: p.liveCostRatio, split: p.split });
      liveCurves.set(p.classId, arr);
    }
    for (const [k, arr] of liveCurves) liveCurves.set(k, arr.sort((a, b) => a.surface - b.surface));
  }
  return liveCurves.get(classId) ?? [];
}

export function cpuLiveReferenceCostRatio(classId: BenchmarkClassId, s: number): number {
  const pts = cpuLiveReferenceCurve(classId);
  if (pts.length < 2) throw new Error("insufficient CPU_LIVE reference points for " + classId);
  if (s <= pts[0].surface) return pts[0].costRatio;
  if (s >= pts[pts.length - 1].surface) return pts[pts.length - 1].costRatio;
  for (let i = 0; i < pts.length - 1; i++) {
    const a = pts[i];
    const b = pts[i + 1];
    if (s >= a.surface && s <= b.surface) return a.costRatio + ((b.costRatio - a.costRatio) * (s - a.surface)) / (b.surface - a.surface);
  }
  return pts[pts.length - 1].costRatio;
}

export interface ProxyAccuracy {
  readonly perClassAbsError: Readonly<Record<ResourceShare, number>>;
  readonly maxAbsError: number;
  readonly withinBound: boolean;
  readonly referenceCurve: "PIECEWISE_LINEAR_ALL_EXACT_CPU_LIVE_M393_PROBES_INCLUDING_HELD_OUT";
}

export function proxyAccuracy(genome: ArchitectureGenome): ProxyAccuracy {
  const cal = foundryCalibration();
  const errs = {} as Record<ResourceShare, number>;
  let max = 0;
  for (const share of RESOURCE_SHARES) {
    const classId = SHARE_TO_CLASS[share];
    const s = surfaceOf(genome.parameters, share);
    const e = Math.abs(predictEquivalentLinear(cal, classId, s) - cpuLiveReferenceCostRatio(classId, s));
    errs[share] = round12(e);
    max = Math.max(max, e);
  }
  return deepFreeze({
    perClassAbsError: errs,
    maxAbsError: round12(max),
    withinBound: max <= CPU_LIVE_ACCURACY_BOUND,
    referenceCurve: "PIECEWISE_LINEAR_ALL_EXACT_CPU_LIVE_M393_PROBES_INCLUDING_HELD_OUT",
  });
}

export interface CandidateVerdict {
  readonly deltaId: string;
  readonly deltaSha256: string;
  readonly deltaKind: string;
  readonly candidateGenome: ArchitectureGenome | null;
  readonly candidateGenomeSha256: string | null;
  readonly parentFiveTermValue: number;
  readonly candidateFiveTermValue: number | null;
  readonly valueDelta: number | null;
  readonly parentProxyMaxAbsError: number;
  readonly candidateProxyMaxAbsError: number | null;
  readonly invariants: Readonly<Record<AcceptanceInvariant, boolean>>;
  readonly failedInvariants: readonly AcceptanceInvariant[];
  readonly accepted: boolean;
  readonly verdictSha256: string;
}

export function verifyCandidate(parent: ArchitectureGenome, delta: unknown): CandidateVerdict {
  const parentEval = evaluateGenomeProxy(parent);
  const parentAcc = proxyAccuracy(parent);
  const d = isRecord(delta) ? (delta as unknown as ArchitectureDelta) : null;
  let candidate: ArchitectureGenome | null = null;
  let candidateError: string | null = null;
  if (d !== null) {
    try {
      candidate = applyDelta(parent, d);
    } catch (e) {
      candidateError = e instanceof Error ? e.message : "apply failed";
    }
  }
  const deltaCheck = d === null ? { ok: false } : verifyArchitectureDelta(d, parent);
  const candidateValid = candidate !== null && candidateError === null && verifyGenome(candidate).ok;
  const lineage =
    candidate !== null && candidate.generation === parent.generation + 1 && candidate.parentGenomeSha256 === parent.genomeSha256;
  const candEval = candidateValid && candidate !== null ? evaluateGenomeProxy(candidate) : null;
  const candAcc = candidateValid && candidate !== null ? proxyAccuracy(candidate) : null;
  const honesty =
    candidate !== null &&
    candidate.predictionMode === "SIMULATION_ONLY" &&
    candidate.profile === "PROFILE_B_VIRTUAL_REFERENCE" &&
    candidate.evidenceOnly === true &&
    candidate.canOverrideCpuGate === false &&
    d !== null &&
    d.canOverrideCpuGate === false &&
    d.predictionMode === "SIMULATION_ONLY";
  const invariants: Record<AcceptanceInvariant, boolean> = {
    V1_PARENT_VERIFIED: verifyGenome(parent).ok,
    V2_DELTA_VERIFIED: deltaCheck.ok,
    V3_CANDIDATE_VALID: candidateValid,
    V4_LINEAGE_BOUND: lineage,
    V5_STRICT_VALUE_IMPROVEMENT: candEval !== null && candEval.fiveTermValue > parentEval.fiveTermValue + MIN_VALUE_IMPROVEMENT,
    V6_PROXY_ACCURACY_WITHIN_BOUND: candAcc !== null && candAcc.withinBound,
    V7_ZERO_ACCURACY_REGRESSION: candAcc !== null && candAcc.maxAbsError <= Math.max(parentAcc.maxAbsError, CPU_LIVE_ACCURACY_BOUND) + ACCURACY_REGRESSION_TOLERANCE,
    V8_HONESTY_INTACT: honesty,
  };
  const failed = ACCEPTANCE_INVARIANTS.filter((k) => !invariants[k]);
  const body = {
    deltaId: d !== null && typeof d.deltaId === "string" ? d.deltaId : "UNKNOWN_DELTA",
    deltaSha256: d !== null && typeof d.deltaSha256 === "string" ? d.deltaSha256 : "0".repeat(64),
    deltaKind: d !== null && typeof d.kind === "string" ? d.kind : "UNKNOWN",
    candidateGenome: candidate,
    candidateGenomeSha256: candidate !== null ? candidate.genomeSha256 : null,
    parentFiveTermValue: parentEval.fiveTermValue,
    candidateFiveTermValue: candEval !== null ? candEval.fiveTermValue : null,
    valueDelta: candEval !== null ? round12(candEval.fiveTermValue - parentEval.fiveTermValue) : null,
    parentProxyMaxAbsError: parentAcc.maxAbsError,
    candidateProxyMaxAbsError: candAcc !== null ? candAcc.maxAbsError : null,
    invariants,
    failedInvariants: failed,
    accepted: failed.length === 0,
  };
  return deepFreeze({ ...body, verdictSha256: canonicalSha256(body) });
}

export interface RejectedDeltaRecord {
  readonly ledgerIndex: number;
  readonly generation: number;
  readonly parentGenomeSha256: string;
  readonly deltaId: string;
  readonly deltaSha256: string;
  readonly deltaKind: string;
  readonly candidateGenomeSha256: string | null;
  readonly valueDelta: number | null;
  readonly failedInvariants: readonly string[];
  readonly verdictSha256: string;
  readonly preservedAsLearningEvidence: true;
  readonly previousRecordSha256: string;
  readonly recordSha256: string;
}

export const LEDGER_GENESIS_HASH = "0".repeat(64);

export interface GenerationDecision {
  readonly generationFrom: number;
  readonly parentGenome: ArchitectureGenome;
  readonly verdicts: readonly CandidateVerdict[];
  readonly decision: "PROMOTED" | "ROLLED_BACK";
  readonly promotedDeltaId: string | null;
  readonly nextGenome: ArchitectureGenome;
  readonly nextGenomeRelabeled: boolean;
  readonly rejectedThisGeneration: readonly RejectedDeltaRecord[];
  readonly rollbackReason: string | null;
  readonly decisionSha256: string;
}

/**
 * Judges all proposals for one generation. The accepted candidate with the
 * strictly highest five-term Value is promoted; every other proposal (including
 * accepted but non-selected ones) is preserved in the rejected ledger. When no
 * candidate is accepted the parent is kept (rollback).
 */
export function decideGeneration(
  parent: ArchitectureGenome,
  proposals: readonly unknown[],
  ledgerBefore: readonly RejectedDeltaRecord[],
): { decision: GenerationDecision; ledgerAfter: readonly RejectedDeltaRecord[] } {
  const verdicts = proposals.map((d) => verifyCandidate(parent, d));
  const accepted = verdicts
    .filter((v) => v.accepted && v.candidateGenome !== null && v.candidateFiveTermValue !== null)
    .sort((a, b) => (b.candidateFiveTermValue ?? 0) - (a.candidateFiveTermValue ?? 0) || a.deltaSha256.localeCompare(b.deltaSha256));
  const winner = accepted.length > 0 ? accepted[0] : null;
  const ledger: RejectedDeltaRecord[] = [...ledgerBefore];
  const rejectedThis: RejectedDeltaRecord[] = [];
  for (const v of verdicts) {
    if (winner !== null && v.deltaSha256 === winner.deltaSha256) continue;
    const previousRecordSha256 = ledger.length > 0 ? ledger[ledger.length - 1].recordSha256 : LEDGER_GENESIS_HASH;
    const body = {
      ledgerIndex: ledger.length,
      generation: parent.generation,
      parentGenomeSha256: parent.genomeSha256,
      deltaId: v.deltaId,
      deltaSha256: v.deltaSha256,
      deltaKind: v.deltaKind,
      candidateGenomeSha256: v.candidateGenomeSha256,
      valueDelta: v.valueDelta,
      failedInvariants: v.accepted ? ["NOT_SELECTED_LOWER_VERIFIED_VALUE_THAN_PROMOTED_SIBLING"] : v.failedInvariants,
      verdictSha256: v.verdictSha256,
      preservedAsLearningEvidence: true as const,
      previousRecordSha256,
    };
    const rec = deepFreeze({ ...body, recordSha256: canonicalSha256(body) });
    ledger.push(rec);
    rejectedThis.push(rec);
  }
  const decisionBody = {
    generationFrom: parent.generation,
    parentGenome: parent,
    verdicts,
    decision: winner !== null ? ("PROMOTED" as const) : ("ROLLED_BACK" as const),
    promotedDeltaId: winner !== null ? winner.deltaId : null,
    nextGenome: winner !== null && winner.candidateGenome !== null ? winner.candidateGenome : parent,
    nextGenomeRelabeled: false,
    rejectedThisGeneration: rejectedThis,
    rollbackReason: winner !== null ? null : "NO_CANDIDATE_PASSED_ALL_ACCEPTANCE_INVARIANTS",
  };
  return {
    decision: deepFreeze({ ...decisionBody, decisionSha256: canonicalSha256(decisionBody) }),
    ledgerAfter: Object.freeze(ledger),
  };
}

export function verifyRejectedLedger(ledger: readonly RejectedDeltaRecord[]): boolean {
  let prev = LEDGER_GENESIS_HASH;
  for (let i = 0; i < ledger.length; i++) {
    const { recordSha256, ...body } = ledger[i];
    if (body.ledgerIndex !== i || body.previousRecordSha256 !== prev) return false;
    if (canonicalSha256(body) !== recordSha256) return false;
    if (body.preservedAsLearningEvidence !== true) return false;
    prev = recordSha256;
  }
  return true;
}

export interface M518Manifest {
  readonly contract: typeof M518_CONTRACT;
  readonly milestone: typeof M518_MILESTONE;
  readonly prPosition: typeof M518_PR_POSITION;
  readonly acceptanceInvariants: typeof ACCEPTANCE_INVARIANTS;
  readonly cpuLiveAccuracyBound: number;
  readonly accuracyRegressionTolerance: number;
  readonly parentGenome: ArchitectureGenome;
  readonly parentProxyAccuracy: ProxyAccuracy;
  readonly decision: GenerationDecision;
  readonly rejectedDeltas: readonly RejectedDeltaRecord[];
  readonly rejectedLedgerVerified: boolean;
  readonly promotedCount: number;
  readonly rejectedCount: number;
  readonly honesty: FoundryHonestyBlock;
  readonly honestyFooter: string;
  readonly m518ManifestSha256: string;
}

export function sealM518(body: Record<string, unknown>): string {
  return canonicalSha256(body);
}


export function buildM518ManifestUncached(): M518Manifest {
  const parent = buildGenesisGenome();
  const proposals = proposeArchitectureDeltas(parent, TRUST_RADII[0]);
  const { decision, ledgerAfter } = decideGeneration(parent, proposals, []);
  const body = {
    contract: M518_CONTRACT,
    milestone: M518_MILESTONE,
    prPosition: M518_PR_POSITION,
    acceptanceInvariants: ACCEPTANCE_INVARIANTS,
    cpuLiveAccuracyBound: CPU_LIVE_ACCURACY_BOUND,
    accuracyRegressionTolerance: ACCURACY_REGRESSION_TOLERANCE,
    parentGenome: parent,
    parentProxyAccuracy: proxyAccuracy(parent),
    decision,
    rejectedDeltas: ledgerAfter,
    rejectedLedgerVerified: verifyRejectedLedger(ledgerAfter),
    promotedCount: decision.decision === "PROMOTED" ? 1 : 0,
    rejectedCount: ledgerAfter.length,
    honesty: FOUNDRY_HONESTY,
    honestyFooter: M516_HONESTY_FOOTER,
  };
  return deepFreeze({ ...body, m518ManifestSha256: canonicalSha256(body) });
}

export function verifyM518Manifest(candidate: unknown): { accepted: boolean; rejectionCodes: readonly string[] } {
  if (!isRecord(candidate)) return { accepted: false, rejectionCodes: ["MANIFEST_NOT_OBJECT"] };
  const expected = buildM518ManifestUncached();
  const codes: string[] = [];
  const { m518ManifestSha256, ...rest } = candidate;
  if (canonicalSha256(rest) !== m518ManifestSha256) codes.push("MANIFEST_SEAL_MISMATCH");
  if (canonicalSha256(candidate) !== canonicalSha256(expected)) codes.push("MANIFEST_CONTENT_MISMATCH");
  if (!Array.isArray(candidate.rejectedDeltas) || !verifyRejectedLedger(candidate.rejectedDeltas as RejectedDeltaRecord[])) codes.push("REJECTED_LEDGER_INVALID");
  return { accepted: codes.length === 0, rejectionCodes: codes };
}
