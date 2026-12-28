/**
 * M615 - Open-Ended Domain Transfer (Post-L_2 Frontiers, Pass 2, PR 3 of 5, M613-M617).
 *
 * Transfers structural primitives induced on ENV_1 (M614) into ENV_2 and ENV_3 without
 * re-inducing on the targets and without manually authored domain primitives.
 *
 * Accounting (full C_induction + C_construct):
 *   C_total(N) = (C_induction + C_construct) / N + C_exec(successor)
 *   compared with the incumbent baseline execution cost.
 *   N = 1 is reported honestly; promotion requires oracle exactness and positive advantage.
 *
 * Cold start on each target pays the incumbent baseline plus an uninformed candidate sweep
 * (each primitive family alone, each pair, and the triple), with every candidate oracle-checked.
 * Transfer pays the sealed ENV_1 induction once, a metered lookup, one target trace observation,
 * and one application of the transferred families.
 *
 * ENV_OOD_UNSTRUCTURED_NOISE must abstain (baseline retained, NOT_PROMOTED). The transferred
 * negative support cuts wasted candidate exploration relative to the cold sweep.
 *
 * Self-contained Pass 2: imports only M613-M614 (same pass) and landed helpers.
 */
import { canonicalSha256, deepFreeze, isRecord, SHA256_RE } from "../multigen-successor/m563-disjoint-workload-taxonomy";
import {
  auditFrontiersHonesty,
  FRONTIERS_HONESTY,
  FRONTIERS_HONESTY_FOOTER,
  FRONTIERS_PASS_2,
  FRONTIERS_SEQUENCE,
  getFrontierEnvironmentRuntimes,
  hashInt32Array,
  type FrontierEnvId,
} from "./m613-unseen-environment-suite";
import {
  buildM614Manifest,
  executeWithPrimitives,
  induceOnEnvironment,
  scoreTraceHypotheses,
  type PrimitiveFamily,
} from "./m614-autonomous-primitive-induction";

export const M615_CONTRACT = "aethel.material-z-frontiers.m615-open-ended-domain-transfer/1" as const;
export const M615_MILESTONE = "M615" as const;
export const M615_PR_POSITION = "Pass 2, PR 3 of 5" as const;
export const M615_NEW_FILES: readonly string[] = Object.freeze([
  "src/lib/material-z-frontiers/m615-open-ended-domain-transfer.ts",
  "scripts/check-m615-open-ended-domain-transfer.ts",
]);

export const TRANSFER_TARGET_ENV_IDS: readonly FrontierEnvId[] = Object.freeze([
  "ENV_2_CONSTRAINT_SATISFACTION_SCHEDULING",
  "ENV_3_STOCHASTIC_INVENTORY_CONTROL",
]);

export const LOOKUP_COST = 128;
export const ORACLE_CHECK_COST = 256;
export const COLD_CANDIDATE_SETS: readonly (readonly PrimitiveFamily[])[] = Object.freeze([
  Object.freeze(["DELTA_RUN_LENGTH_INVARIANCE"] as const),
  Object.freeze(["DOMINANCE_INTERVAL_PRUNING"] as const),
  Object.freeze(["MONOTONE_THRESHOLD_LOCALITY"] as const),
  Object.freeze(["DELTA_RUN_LENGTH_INVARIANCE", "DOMINANCE_INTERVAL_PRUNING"] as const),
  Object.freeze(["DELTA_RUN_LENGTH_INVARIANCE", "MONOTONE_THRESHOLD_LOCALITY"] as const),
  Object.freeze(["DOMINANCE_INTERVAL_PRUNING", "MONOTONE_THRESHOLD_LOCALITY"] as const),
  Object.freeze(["DELTA_RUN_LENGTH_INVARIANCE", "DOMINANCE_INTERVAL_PRUNING", "MONOTONE_THRESHOLD_LOCALITY"] as const),
]);

export type PromotionVerdict = "PROMOTED" | "NOT_PROMOTED";

export interface HorizonRow {
  readonly horizonRuns: number;
  readonly cTotal: number;
  readonly successorAdvantage: number;
  readonly verdict: PromotionVerdict;
}

function round12(x: number): number {
  return Math.round(x * 1e12) / 1e12;
}

export function horizonAt(
  n: number,
  cExecSuccessor: number,
  cExecBaseline: number,
  cInductionPlusConstruct: number,
  oracleExact: boolean,
): HorizonRow {
  const cTotal = cInductionPlusConstruct / n + cExecSuccessor;
  const vNet = cTotal <= 0 ? 0 : 1 / cTotal;
  const vB = cExecBaseline <= 0 ? 0 : 1 / cExecBaseline;
  const adv = vB === 0 ? 0 : round12((vNet - vB) / vB);
  return Object.freeze({
    horizonRuns: n,
    cTotal: round12(cTotal),
    successorAdvantage: adv,
    verdict: oracleExact && adv > 0 ? "PROMOTED" : "NOT_PROMOTED",
  });
}

export function exactBreakEvenNStar(
  cExecSuccessor: number,
  cExecBaseline: number,
  cInductionPlusConstruct: number,
  oracleExact: boolean,
): number | null {
  if (!oracleExact) return null;
  for (let n = 1; n <= 100000; n++) {
    if (horizonAt(n, cExecSuccessor, cExecBaseline, cInductionPlusConstruct, oracleExact).successorAdvantage > 0) return n;
  }
  return null;
}

export interface TransferRow {
  readonly envId: FrontierEnvId;
  readonly mode: "COLD_START" | "ENV1_PRIMITIVE_TRANSFER";
  readonly appliedFamilies: readonly PrimitiveFamily[];
  readonly baselineRetained: boolean;
  readonly oracleExact: boolean;
  readonly outputSha256: string;
  readonly oracleSha256: string;
  readonly cExecBaseline: number;
  readonly cExecSuccessor: number;
  readonly cInduction: number;
  readonly cConstruct: number;
  readonly cInductionPlusConstruct: number;
  readonly candidatesExplored: number;
  readonly wastedExplorationCost: number;
  readonly breakEvenNStar: number | null;
  readonly singleRun: HorizonRow;
  readonly atN10: HorizonRow;
}

function candidateSweep(envId: FrontierEnvId): { explored: number; cost: number; bestFamilies: readonly PrimitiveFamily[]; bestOps: number; bestExact: boolean } {
  const rt = getFrontierEnvironmentRuntimes()[envId];
  const baseline = rt.runBaseline();
  let bestFamilies: readonly PrimitiveFamily[] = Object.freeze([]);
  let bestOps = baseline.opsCount;
  let bestExact = rt.verifyOracle(baseline.output);
  let cost = 0;
  for (const set of COLD_CANDIDATE_SETS) {
    const trial = executeWithPrimitives(envId, rt.rawInput, set);
    const exact = rt.verifyOracle(trial.output);
    cost += trial.opsCount + ORACLE_CHECK_COST;
    if (exact && trial.opsCount < bestOps) {
      bestOps = trial.opsCount;
      bestFamilies = set;
      bestExact = true;
    }
  }
  return { explored: COLD_CANDIDATE_SETS.length, cost, bestFamilies, bestOps, bestExact };
}

export interface SourceInductionCharge {
  readonly envId: "ENV_1_SPARSE_SIGNAL_COMPRESSION";
  readonly promotedFamilies: readonly PrimitiveFamily[];
  readonly cObserveBaseline: number;
  readonly cInduction: number;
  readonly cInducedExecution: number;
  readonly cOracle: number;
  readonly cSourceTotal: number;
  readonly oracleExact: boolean;
}

export function chargeSourceInduction(): SourceInductionCharge {
  const rt = getFrontierEnvironmentRuntimes().ENV_1_SPARSE_SIGNAL_COMPRESSION;
  const induced = induceOnEnvironment("ENV_1_SPARSE_SIGNAL_COMPRESSION");
  const promoted = induced.primitives.filter((p) => p.status === "PROMOTED").map((p) => p.family);
  const executed = executeWithPrimitives("ENV_1_SPARSE_SIGNAL_COMPRESSION", rt.rawInput, promoted);
  const oracleExact = rt.verifyOracle(executed.output) && induced.oracleExact;
  const cObserveBaseline = induced.baselineOps;
  const cInduction = induced.cInduction;
  const cInducedExecution = executed.opsCount;
  const cOracle = ORACLE_CHECK_COST;
  return deepFreeze({
    envId: "ENV_1_SPARSE_SIGNAL_COMPRESSION",
    promotedFamilies: Object.freeze(promoted),
    cObserveBaseline,
    cInduction,
    cInducedExecution,
    cOracle,
    cSourceTotal: cObserveBaseline + cInduction + cInducedExecution + cOracle,
    oracleExact,
  });
}

function coldRow(envId: FrontierEnvId): TransferRow {
  const rt = getFrontierEnvironmentRuntimes()[envId];
  const baseline = rt.runBaseline();
  const induced = induceOnEnvironment(envId);
  const sweep = candidateSweep(envId);
  const ood = envId === "ENV_OOD_UNSTRUCTURED_NOISE";
  const applied = ood ? Object.freeze([] as PrimitiveFamily[]) : sweep.bestFamilies;
  const successor = ood || applied.length === 0
    ? { output: baseline.output, opsCount: baseline.opsCount }
    : executeWithPrimitives(envId, rt.rawInput, applied);
  const oracleExact = rt.verifyOracle(successor.output);
  const baselineRetained = applied.length === 0 || successor.opsCount >= baseline.opsCount;
  const cExecSuccessor = baselineRetained ? baseline.opsCount : successor.opsCount;
  const cInduction = induced.cInduction;
  const cConstruct = baseline.opsCount + sweep.cost;
  const total = cInduction + cConstruct;
  return deepFreeze({
    envId,
    mode: "COLD_START",
    appliedFamilies: Object.freeze([...applied]),
    baselineRetained,
    oracleExact,
    outputSha256: hashInt32Array(baselineRetained ? baseline.output : successor.output),
    oracleSha256: rt.spec.oracleSha256,
    cExecBaseline: baseline.opsCount,
    cExecSuccessor,
    cInduction,
    cConstruct,
    cInductionPlusConstruct: total,
    candidatesExplored: sweep.explored,
    wastedExplorationCost: sweep.cost,
    breakEvenNStar: exactBreakEvenNStar(cExecSuccessor, baseline.opsCount, total, oracleExact),
    singleRun: horizonAt(1, cExecSuccessor, baseline.opsCount, total, oracleExact),
    atN10: horizonAt(10, cExecSuccessor, baseline.opsCount, total, oracleExact),
  });
}

function transferRow(envId: FrontierEnvId, source: SourceInductionCharge, sourceShare: number): TransferRow {
  const rt = getFrontierEnvironmentRuntimes()[envId];
  const baseline = rt.runBaseline();
  const hypotheses = scoreTraceHypotheses(baseline.trace);
  const supported = new Set(hypotheses.filter((h) => h.supportClearsThreshold).map((h) => h.family));
  const transferred = source.promotedFamilies.filter((f) => supported.has(f));
  const ood = envId === "ENV_OOD_UNSTRUCTURED_NOISE";
  const abstain = ood || transferred.length === 0;
  const applied: readonly PrimitiveFamily[] = abstain ? Object.freeze([]) : Object.freeze([...transferred]);
  const successor = abstain ? { output: baseline.output, opsCount: baseline.opsCount } : executeWithPrimitives(envId, rt.rawInput, applied);
  const oracleExact = rt.verifyOracle(successor.output);
  const baselineRetained = abstain || successor.opsCount >= baseline.opsCount;
  const cExecSuccessor = baselineRetained ? baseline.opsCount : successor.opsCount;
  const traceScan = baseline.trace.length * 6;
  const application = baselineRetained ? 0 : successor.opsCount;
  const cInduction = sourceShare;
  const cConstruct = baseline.opsCount + LOOKUP_COST + traceScan + application + ORACLE_CHECK_COST;
  const total = cInduction + cConstruct;
  const wasted = abstain ? traceScan + LOOKUP_COST : 0;
  return deepFreeze({
    envId,
    mode: "ENV1_PRIMITIVE_TRANSFER",
    appliedFamilies: applied,
    baselineRetained,
    oracleExact,
    outputSha256: hashInt32Array(baselineRetained ? baseline.output : successor.output),
    oracleSha256: rt.spec.oracleSha256,
    cExecBaseline: baseline.opsCount,
    cExecSuccessor,
    cInduction,
    cConstruct,
    cInductionPlusConstruct: total,
    candidatesExplored: abstain ? 0 : 1,
    wastedExplorationCost: wasted,
    breakEvenNStar: exactBreakEvenNStar(cExecSuccessor, baseline.opsCount, total, oracleExact),
    singleRun: horizonAt(1, cExecSuccessor, baseline.opsCount, total, oracleExact),
    atN10: horizonAt(10, cExecSuccessor, baseline.opsCount, total, oracleExact),
  });
}

export interface AggregateRow {
  readonly mode: "COLD_START" | "ENV1_PRIMITIVE_TRANSFER";
  readonly cExecBaseline: number;
  readonly cExecSuccessor: number;
  readonly cInduction: number;
  readonly cConstruct: number;
  readonly cInductionPlusConstruct: number;
  readonly oracleExactCount: number;
  readonly breakEvenNStar: number | null;
  readonly singleRun: HorizonRow;
  readonly atN10: HorizonRow;
}

function aggregate(mode: AggregateRow["mode"], rows: readonly TransferRow[]): AggregateRow {
  const cExecBaseline = rows.reduce((a, r) => a + r.cExecBaseline, 0);
  const cExecSuccessor = rows.reduce((a, r) => a + r.cExecSuccessor, 0);
  const cInduction = rows.reduce((a, r) => a + r.cInduction, 0);
  const cConstruct = rows.reduce((a, r) => a + r.cConstruct, 0);
  const total = cInduction + cConstruct;
  const oracleExactCount = rows.filter((r) => r.oracleExact).length;
  const exact = oracleExactCount === rows.length;
  return deepFreeze({
    mode,
    cExecBaseline,
    cExecSuccessor,
    cInduction,
    cConstruct,
    cInductionPlusConstruct: total,
    oracleExactCount,
    breakEvenNStar: exactBreakEvenNStar(cExecSuccessor, cExecBaseline, total, exact),
    singleRun: horizonAt(1, cExecSuccessor, cExecBaseline, total, exact),
    atN10: horizonAt(10, cExecSuccessor, cExecBaseline, total, exact),
  });
}

export interface M615Manifest {
  readonly contract: typeof M615_CONTRACT;
  readonly milestone: typeof M615_MILESTONE;
  readonly sequence: typeof FRONTIERS_SEQUENCE;
  readonly pass: typeof FRONTIERS_PASS_2;
  readonly prPosition: typeof M615_PR_POSITION;
  readonly newFiles: readonly string[];
  readonly m614ManifestSha256: string;
  readonly source: SourceInductionCharge;
  readonly coldTargets: readonly TransferRow[];
  readonly transferTargets: readonly TransferRow[];
  readonly coldAggregate: AggregateRow;
  readonly transferAggregate: AggregateRow;
  readonly inductionPlusConstructReduction: number;
  readonly breakEvenNStarCold: number | null;
  readonly breakEvenNStarTransfer: number | null;
  readonly singleRunTransferVerdict: PromotionVerdict;
  readonly atN10TransferVerdict: PromotionVerdict;
  readonly singleRunHonestlyNotPromoted: boolean;
  readonly atN10Promoted: boolean;
  readonly allTargetsOracleExact: boolean;
  readonly transferredFamiliesFromEnv1: readonly PrimitiveFamily[];
  readonly oodCold: TransferRow;
  readonly oodTransfer: TransferRow;
  readonly oodAbstained: boolean;
  readonly oodWastedExplorationReduction: number;
  readonly transferStatus: "M615_OPEN_ENDED_DOMAIN_TRANSFER_VERIFIED" | "FAIL";
  readonly honesty: typeof FRONTIERS_HONESTY;
  readonly honestyFooter: string;
  readonly m615ManifestSha256: string;
}

let cachedM615: M615Manifest | null = null;

export function buildM615Manifest(): M615Manifest {
  if (cachedM615 !== null) return cachedM615;
  const m614 = buildM614Manifest();
  const source = chargeSourceInduction();
  const share = Math.ceil(source.cSourceTotal / TRANSFER_TARGET_ENV_IDS.length);
  const coldTargets = TRANSFER_TARGET_ENV_IDS.map((id) => coldRow(id));
  const transferTargets = TRANSFER_TARGET_ENV_IDS.map((id) => transferRow(id, source, share));
  const coldAggregate = aggregate("COLD_START", coldTargets);
  const transferAggregate = aggregate("ENV1_PRIMITIVE_TRANSFER", transferTargets);
  const oodCold = coldRow("ENV_OOD_UNSTRUCTURED_NOISE");
  const oodTransfer = transferRow("ENV_OOD_UNSTRUCTURED_NOISE", source, source.cSourceTotal);
  const oodAbstained =
    oodTransfer.baselineRetained &&
    oodTransfer.appliedFamilies.length === 0 &&
    oodTransfer.singleRun.verdict === "NOT_PROMOTED" &&
    oodTransfer.atN10.verdict === "NOT_PROMOTED";
  const oodWastedExplorationReduction =
    oodCold.wastedExplorationCost === 0 ? 0 : round12(1 - oodTransfer.wastedExplorationCost / oodCold.wastedExplorationCost);
  const reduction =
    coldAggregate.cInductionPlusConstruct === 0
      ? 0
      : round12(1 - transferAggregate.cInductionPlusConstruct / coldAggregate.cInductionPlusConstruct);
  const allTargetsOracleExact = [...coldTargets, ...transferTargets, oodCold, oodTransfer].every((r) => r.oracleExact) && source.oracleExact;
  const singleRunHonestlyNotPromoted = transferAggregate.singleRun.verdict === "NOT_PROMOTED";
  const atN10Promoted = transferAggregate.atN10.verdict === "PROMOTED";
  const ok =
    m614.inductionStatus === "M614_AUTONOMOUS_PRIMITIVE_INDUCTION_VERIFIED" &&
    source.promotedFamilies.length === 3 &&
    reduction > 0 &&
    allTargetsOracleExact &&
    singleRunHonestlyNotPromoted &&
    atN10Promoted &&
    oodAbstained &&
    oodWastedExplorationReduction > 0 &&
    transferTargets.every((r) => !r.baselineRetained && r.appliedFamilies.length > 0);

  const body = {
    contract: M615_CONTRACT,
    milestone: M615_MILESTONE,
    sequence: FRONTIERS_SEQUENCE,
    pass: FRONTIERS_PASS_2,
    prPosition: M615_PR_POSITION,
    newFiles: M615_NEW_FILES,
    m614ManifestSha256: m614.m614ManifestSha256,
    source,
    coldTargets: Object.freeze(coldTargets),
    transferTargets: Object.freeze(transferTargets),
    coldAggregate,
    transferAggregate,
    inductionPlusConstructReduction: reduction,
    breakEvenNStarCold: coldAggregate.breakEvenNStar,
    breakEvenNStarTransfer: transferAggregate.breakEvenNStar,
    singleRunTransferVerdict: transferAggregate.singleRun.verdict,
    atN10TransferVerdict: transferAggregate.atN10.verdict,
    singleRunHonestlyNotPromoted,
    atN10Promoted,
    allTargetsOracleExact,
    transferredFamiliesFromEnv1: source.promotedFamilies,
    oodCold,
    oodTransfer,
    oodAbstained,
    oodWastedExplorationReduction,
    transferStatus: ok ? ("M615_OPEN_ENDED_DOMAIN_TRANSFER_VERIFIED" as const) : ("FAIL" as const),
    honesty: FRONTIERS_HONESTY,
    honestyFooter: FRONTIERS_HONESTY_FOOTER,
  };
  cachedM615 = deepFreeze({ ...body, m615ManifestSha256: canonicalSha256(body) });
  return cachedM615;
}

export function verifyM615Manifest(candidate: unknown): { accepted: boolean; rejectionCodes: readonly string[] } {
  if (!isRecord(candidate)) return { accepted: false, rejectionCodes: ["REJECTED_MALFORMED_M615_MANIFEST"] };
  const codes: string[] = [];
  const { m615ManifestSha256: claimed, ...rest } = candidate;
  if (typeof claimed !== "string" || !SHA256_RE.test(claimed) || claimed !== canonicalSha256(rest)) {
    codes.push("REJECTED_M615_SEAL_MISMATCH");
  }
  const live = buildM615Manifest();
  if (claimed !== live.m615ManifestSha256) codes.push("REJECTED_M615_LIVE_RECOMPUTATION_MISMATCH");
  codes.push(...auditFrontiersHonesty(candidate.honesty));
  if (candidate.transferStatus !== "M615_OPEN_ENDED_DOMAIN_TRANSFER_VERIFIED") codes.push("REJECTED_M615_STATUS_NOT_VERIFIED");
  if (candidate.singleRunTransferVerdict !== "NOT_PROMOTED") codes.push("REJECTED_SINGLE_RUN_OVERCLAIM");
  if (candidate.atN10TransferVerdict !== "PROMOTED") codes.push("REJECTED_N10_NOT_PROMOTED");
  if (candidate.oodAbstained !== true) codes.push("REJECTED_OOD_NOT_ABSTAINED");
  if (candidate.allTargetsOracleExact !== true) codes.push("REJECTED_ORACLE_MISMATCH");
  return { accepted: codes.length === 0, rejectionCodes: Object.freeze([...new Set(codes)]) };
}

