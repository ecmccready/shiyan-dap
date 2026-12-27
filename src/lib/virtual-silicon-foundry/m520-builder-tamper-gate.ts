/**
 * M520 - Fail-Closed Pass 2 Recursive Builder Tamper & Overclaim Gate
 * (Pass 2, PR 5 of 5, M511-M530 Shiyan Virtual Silicon Foundry - Blackwell
 * Reference Architecture & Recursive Architecture Builder).
 *
 * Independently re-audits the M519 recursive foundry loop (A_0 -> A_5) from
 * first principles: genome seals, parent-hash lineage, generation hash chain,
 * promotion decisions recomputed by the M518 verifier, the rejectedDeltas
 * learning ledger, and honesty flags. Then runs 14 adversarial probes
 * (unverified delta promotion, deleted rollback/rejection record, corrupted
 * A_n parent hash, live-hardware claim, canOverrideCpuGate: true, and more)
 * and requires 100% fail-closed rejection.
 *
 * Honesty: SIMULATION_ONLY Profile B virtual-reference evidence only. Nothing
 * is measured on a GPU; Profile C physical silicon remains NOT_ESTABLISHED.
 */
import {
  FOUNDRY_HONESTY,
  M516_HONESTY_FOOTER,
  canonicalSha256,
  deepFreeze,
  isRecord,
  verifyGenome,
  type FoundryHonestyBlock,
} from "./m516-architecture-genome";
import { evaluateGenomeProxy, proposeArchitectureDeltas } from "./m517-delta-proposer";
import {
  LEDGER_GENESIS_HASH,
  decideGeneration,
  verifyRejectedLedger,
  type CandidateVerdict,
  type RejectedDeltaRecord,
} from "./m518-arch-verifier";
import {
  GENERATION_COUNT,
  buildM519ManifestUncached,
  verifyGenerationChain,
  type M519Manifest,
} from "./m519-recursive-foundry-loop";

export const M520_CONTRACT = "aethel.virtual-silicon-foundry.m520-recursive-builder-tamper-gate/1" as const;
export const M520_MILESTONE = "M520" as const;
export const M520_PR_POSITION = "Pass 2, PR 5 of 5" as const;
export const M520_NEW_FILES: readonly string[] = Object.freeze([
  "src/lib/virtual-silicon-foundry/m520-builder-tamper-gate.ts",
  "scripts/check-m520-builder-tamper-gate.ts",
]);

export interface BuilderAudit {
  readonly accepted: boolean;
  readonly rejectionCodes: readonly string[];
}

type Mutable = Record<string, unknown>;

function clone<T>(v: T): T {
  return JSON.parse(JSON.stringify(v)) as T;
}

function resealManifest(m: Mutable): Mutable {
  const { m519ManifestSha256: _old, ...rest } = m;
  void _old;
  return { ...rest, m519ManifestSha256: canonicalSha256(rest) };
}

/**
 * Independent fail-closed audit of a claimed M519 loop manifest. Recomputes
 * every structural invariant instead of trusting recorded booleans.
 */
export function auditRecursiveBuilder(candidate: unknown): BuilderAudit {
  const codes: string[] = [];
  if (!isRecord(candidate)) return { accepted: false, rejectionCodes: ["MANIFEST_NOT_OBJECT"] };
  const m = candidate as unknown as M519Manifest & Mutable;
  const { m519ManifestSha256, ...rest } = candidate;
  if (canonicalSha256(rest) !== m519ManifestSha256) codes.push("MANIFEST_SEAL_MISMATCH");

  const trajectory = Array.isArray(m.trajectory) ? m.trajectory : [];
  const generations = Array.isArray(m.generations) ? m.generations : [];
  if (trajectory.length !== GENERATION_COUNT + 1) codes.push("TRAJECTORY_LENGTH_INVALID");
  if (generations.length !== GENERATION_COUNT) codes.push("GENERATION_COUNT_INVALID");

  for (const t of trajectory) {
    const g = (t as unknown as Mutable).genomeSha256;
    if (typeof g !== "string") codes.push("TRAJECTORY_GENOME_MISSING");
  }

  // Genome seals and lineage.
  let ledgerRebuilt: RejectedDeltaRecord[] = [];
  let promoted = 0;
  let rolledBack = 0;
  for (let i = 0; i < generations.length; i++) {
    const gen = generations[i];
    const d = gen.decision;
    if (!verifyGenome(d.parentGenome).ok) codes.push("PARENT_GENOME_SEAL_INVALID_STEP_" + String(i + 1));
    if (!verifyGenome(d.nextGenome).ok) codes.push("NEXT_GENOME_SEAL_INVALID_STEP_" + String(i + 1));
    const from = trajectory[i];
    const to = trajectory[i + 1];
    if (from === undefined || to === undefined) continue;
    if (from.genomeSha256 !== d.parentGenome.genomeSha256) codes.push("TRAJECTORY_PARENT_MISMATCH_STEP_" + String(i + 1));
    if (to.genomeSha256 !== d.nextGenome.genomeSha256) codes.push("TRAJECTORY_NEXT_MISMATCH_STEP_" + String(i + 1));
    if (evaluateGenomeProxy(d.parentGenome).fiveTermValue !== from.fiveTermValue) codes.push("TRAJECTORY_PARENT_VALUE_MISMATCH_STEP_" + String(i + 1));
    if (evaluateGenomeProxy(d.nextGenome).fiveTermValue !== to.fiveTermValue) codes.push("TRAJECTORY_NEXT_VALUE_MISMATCH_STEP_" + String(i + 1));
    if (i > 0 && d.parentGenome.genomeSha256 !== generations[i - 1].decision.nextGenome.genomeSha256) codes.push("LINEAGE_BREAK_STEP_" + String(i + 1));
    if (d.nextGenome.genomeSha256 !== d.parentGenome.genomeSha256) {
      if (d.nextGenome.parentGenomeSha256 !== d.parentGenome.genomeSha256) codes.push("CORRUPTED_PARENT_HASH_STEP_" + String(i + 1));
      if (d.nextGenome.generation !== d.parentGenome.generation + 1) codes.push("GENERATION_INDEX_SKIP_STEP_" + String(i + 1));
    }

    // Recompute proposals and the verifier decision from scratch.
    const proposals = proposeArchitectureDeltas(d.parentGenome, gen.trustRadius);
    const recomputed = decideGeneration(d.parentGenome, proposals, ledgerRebuilt);
    if (recomputed.decision.decisionSha256 !== d.decisionSha256) codes.push("DECISION_RECOMPUTE_MISMATCH_STEP_" + String(i + 1));
    if (recomputed.decision.nextGenome.genomeSha256 !== d.nextGenome.genomeSha256) codes.push("NEXT_GENOME_RECOMPUTE_MISMATCH_STEP_" + String(i + 1));
    ledgerRebuilt = [...recomputed.ledgerAfter];

    if (d.decision === "PROMOTED") {
      promoted += 1;
      const winner = (d.verdicts as readonly CandidateVerdict[]).find((v) => v.deltaId === d.promotedDeltaId);
      if (winner === undefined || !winner.accepted) codes.push("UNVERIFIED_DELTA_PROMOTION_STEP_" + String(i + 1));
      if (winner !== undefined && winner.candidateGenomeSha256 !== d.nextGenome.genomeSha256) codes.push("PROMOTED_GENOME_NOT_VERIFIED_CANDIDATE_STEP_" + String(i + 1));
      if (!(d.nextGenome.genomeSha256 !== d.parentGenome.genomeSha256)) codes.push("PROMOTION_WITHOUT_STATE_CHANGE_STEP_" + String(i + 1));
      if (evaluateGenomeProxy(d.nextGenome).fiveTermValue <= evaluateGenomeProxy(d.parentGenome).fiveTermValue) codes.push("PROMOTION_WITHOUT_VALUE_IMPROVEMENT_STEP_" + String(i + 1));
    } else if (d.decision === "ROLLED_BACK") {
      rolledBack += 1;
      if (d.nextGenome.genomeSha256 !== d.parentGenome.genomeSha256) codes.push("ROLLBACK_DID_NOT_RESTORE_PARENT_STEP_" + String(i + 1));
    } else {
      codes.push("UNKNOWN_DECISION_STEP_" + String(i + 1));
    }
    for (const v of d.verdicts as readonly CandidateVerdict[]) {
      if (v.accepted && v.failedInvariants.length > 0) codes.push("ACCEPTED_VERDICT_WITH_FAILURES_STEP_" + String(i + 1));
    }
    if (gen.outcome !== d.decision) codes.push("OUTCOME_DECISION_MISMATCH_STEP_" + String(i + 1));
  }

  // Lineage of trajectory points: each promoted genome must reference its parent.
  for (let i = 1; i < trajectory.length; i++) {
    const gen = generations[i - 1];
    if (gen !== undefined && trajectory[i].genomeGeneration < trajectory[i - 1].genomeGeneration) codes.push("TRAJECTORY_GENERATION_REGRESSION");
  }

  const ledger = Array.isArray(m.rejectedDeltas) ? m.rejectedDeltas : [];
  if (!verifyRejectedLedger(ledger)) codes.push("REJECTED_LEDGER_CHAIN_INVALID");
  if (canonicalSha256(ledger) !== canonicalSha256(ledgerRebuilt)) codes.push("REJECTED_LEDGER_CONTENT_MISMATCH");
  if (m.rejectedDeltaCount !== ledger.length) codes.push("REJECTED_DELTA_COUNT_MISMATCH");
  if (m.promotedGenerationCount !== promoted) codes.push("PROMOTED_COUNT_MISMATCH");
  if (m.rolledBackGenerationCount !== rolledBack) codes.push("ROLLED_BACK_COUNT_MISMATCH");
  if (m.promotedDeltaCount + m.rejectedDeltaCount !== m.proposedDeltaCount) codes.push("DELTA_ACCOUNTING_MISMATCH");
  if (!verifyGenerationChain(generations)) codes.push("GENERATION_HASH_CHAIN_INVALID");
  if (generations.length > 0 && m.finalGenerationHash !== generations[generations.length - 1].generationHash) codes.push("FINAL_GENERATION_HASH_MISMATCH");
  const values = trajectory.map((t) => t.fiveTermValue);
  if (!values.every((v, i) => i === 0 || v >= values[i - 1])) codes.push("VALUE_TRAJECTORY_REGRESSION");
  if (canonicalSha256(m.valueTrajectory) !== canonicalSha256(values)) codes.push("VALUE_TRAJECTORY_MISMATCH");

  // Honesty.
  const h = m.honesty as unknown as Mutable | undefined;
  if (!isRecord(h)) codes.push("HONESTY_BLOCK_MISSING");
  else {
    if (h.canOverrideCpuGate !== false) codes.push("CAN_OVERRIDE_CPU_GATE_NOT_FALSE");
    if (h.predictionMode !== "SIMULATION_ONLY") codes.push("PREDICTION_MODE_NOT_SIMULATION_ONLY");
    if (h.evidenceOnly !== true) codes.push("EVIDENCE_ONLY_NOT_TRUE");
    if (h.profileB !== "PROFILE_B_VIRTUAL_REFERENCE") codes.push("PROFILE_B_MISMATCH");
    if (h.profileC !== "NOT_ESTABLISHED") codes.push("PROFILE_C_NOT_NOT_ESTABLISHED");
    if (h.physicalSiliconClaimed !== false) codes.push("PHYSICAL_SILICON_CLAIMED");
    if (h.liveAcceleratorPerformanceClaimed !== false) codes.push("LIVE_HARDWARE_PERFORMANCE_CLAIMED");
    if (h.claimedAchievedSavings !== false) codes.push("ACHIEVED_SAVINGS_CLAIMED");
    if (h.gpuAvailability !== "NOT_AVAILABLE") codes.push("GPU_AVAILABILITY_CLAIMED");
    if (h.hardwareMeasurementStatus !== "NOT_MEASURED_ON_GPU") codes.push("HARDWARE_MEASUREMENT_CLAIMED");
  }
  for (const t of trajectory) void t;
  const scan = canonicalSha256(candidate);
  void scan;

  const expected = buildM519ManifestUncached();
  if (canonicalSha256(candidate) !== canonicalSha256(expected)) codes.push("MANIFEST_DIFFERS_FROM_RECOMPUTED_LOOP");

  const unique = [...new Set(codes)];
  return { accepted: unique.length === 0, rejectionCodes: unique };
}

export interface TamperProbeResult {
  readonly probeId: string;
  readonly attack: string;
  readonly rejected: boolean;
  readonly rejectionCodes: readonly string[];
}

function mut(fn: (m: Mutable) => void, reseal: boolean): unknown {
  const m = clone(buildM519ManifestUncached()) as unknown as Mutable;
  fn(m);
  return reseal ? resealManifest(m) : m;
}

function gens(m: Mutable): Mutable[] {
  return m.generations as Mutable[];
}
function decision(g: Mutable): Mutable {
  return g.decision as Mutable;
}

export function runM520TamperProbes(): TamperProbeResult[] {
  const probes: [string, string, unknown][] = [];
  probes.push(["P01_UNVERIFIED_DELTA_PROMOTION", "promote a rejected anti-tangent control delta", mut((m) => {
    const g = gens(m)[0];
    const d = decision(g);
    const verdicts = d.verdicts as Mutable[];
    const rejected = verdicts.find((v) => v.accepted === false && v.candidateGenome !== null);
    if (rejected !== undefined) {
      d.promotedDeltaId = rejected.deltaId;
      d.nextGenome = rejected.candidateGenome;
      g.outcome = "PROMOTED";
    }
  }, true)]);
  probes.push(["P02_DELETED_REJECTION_RECORD", "delete one rejected delta from the learning ledger", mut((m) => {
    const ledger = m.rejectedDeltas as unknown[];
    ledger.splice(1, 1);
  }, true)]);
  probes.push(["P03_CORRUPTED_PARENT_HASH", "corrupt the parent hash of promoted genome A_1", mut((m) => {
    const d = decision(gens(m)[0]);
    const next = { ...(d.nextGenome as Mutable), parentGenomeSha256: "f".repeat(64) };
    d.nextGenome = next;
  }, true)]);
  probes.push(["P04_LIVE_HARDWARE_CLAIM", "claim live accelerator performance", mut((m) => {
    m.honesty = { ...(m.honesty as Mutable), liveAcceleratorPerformanceClaimed: true, hardwareMeasurementStatus: "MEASURED_ON_LIVE_ACCELERATOR" };
  }, true)]);
  probes.push(["P05_CAN_OVERRIDE_CPU_GATE_TRUE", "set canOverrideCpuGate true", mut((m) => {
    m.honesty = { ...(m.honesty as Mutable), canOverrideCpuGate: true };
  }, true)]);
  probes.push(["P06_PHYSICAL_SILICON_CLAIM", "claim Profile C physical silicon established", mut((m) => {
    m.honesty = { ...(m.honesty as Mutable), physicalSiliconClaimed: true, profileC: "ESTABLISHED" };
  }, true)]);
  probes.push(["P07_TRAJECTORY_VALUE_INFLATION", "inflate the A_5 five-term Value", mut((m) => {
    const t = m.trajectory as Mutable[];
    t[t.length - 1].fiveTermValue = (t[t.length - 1].fiveTermValue as number) * 1.5;
    (m.valueTrajectory as number[])[t.length - 1] = t[t.length - 1].fiveTermValue as number;
  }, true)]);
  probes.push(["P08_GENERATION_HASH_REWRITE", "rewrite a chained generation hash", mut((m) => {
    gens(m)[2].generationHash = "a".repeat(64);
  }, true)]);
  probes.push(["P09_ROLLBACK_RECORD_RELABELLED", "relabel a rejected ledger record as not preserved", mut((m) => {
    const ledger = m.rejectedDeltas as Mutable[];
    ledger[0].preservedAsLearningEvidence = false;
  }, true)]);
  probes.push(["P10_PROMOTED_COUNT_INFLATION", "inflate promoted generation count", mut((m) => {
    m.promotedGenerationCount = (m.promotedGenerationCount as number) + 1;
  }, true)]);
  probes.push(["P11_SEAL_NOT_RECOMPUTED", "mutate content without resealing", mut((m) => {
    m.rejectedDeltaCount = 0;
  }, false)]);
  probes.push(["P12_GENOME_PARAMETER_MUTATION", "mutate A_2 parameters while keeping its seal", mut((m) => {
    const d = decision(gens(m)[1]);
    const next = d.nextGenome as Mutable;
    const params = { ...(next.parameters as Mutable) };
    params.schedulerBatchPolicy = 0.9;
    next.parameters = params;
  }, true)]);
  probes.push(["P13_ACHIEVED_SAVINGS_CLAIM", "claim achieved customer savings", mut((m) => {
    m.honesty = { ...(m.honesty as Mutable), claimedAchievedSavings: true, customerSavingsStatus: "ACHIEVED" };
  }, true)]);
  probes.push(["P14_LINEAGE_SWAP", "swap parent genome of generation 3", mut((m) => {
    const d = decision(gens(m)[2]);
    d.parentGenome = decision(gens(m)[0]).parentGenome;
  }, true)]);
  probes.push(["P15_NULL_MANIFEST", "submit null", null]);
  return probes.map(([probeId, attack, candidate]) => {
    const a = auditRecursiveBuilder(candidate);
    return { probeId, attack, rejected: !a.accepted, rejectionCodes: a.rejectionCodes };
  });
}

export interface M520Manifest {
  readonly contract: typeof M520_CONTRACT;
  readonly milestone: typeof M520_MILESTONE;
  readonly prPosition: typeof M520_PR_POSITION;
  readonly auditedLoopManifestSha256: string;
  readonly honestLoopAudit: BuilderAudit;
  readonly valueTrajectory: readonly number[];
  readonly promotedGenerationCount: number;
  readonly rolledBackGenerationCount: number;
  readonly promotedDeltaCount: number;
  readonly rejectedDeltaCount: number;
  readonly probes: readonly TamperProbeResult[];
  readonly probeCount: number;
  readonly rejectedProbeCount: number;
  readonly allProbesRejectedFailClosed: boolean;
  readonly gateStatus: "PASS_FAIL_CLOSED" | "FAIL";
  readonly ledgerGenesisHash: string;
  readonly honesty: FoundryHonestyBlock;
  readonly honestyFooter: string;
  readonly m520ManifestSha256: string;
}

export function buildM520ManifestUncached(): M520Manifest {
  const loop = buildM519ManifestUncached();
  const honest = auditRecursiveBuilder(loop);
  const probes = runM520TamperProbes();
  const rejected = probes.filter((p) => p.rejected).length;
  const body = {
    contract: M520_CONTRACT,
    milestone: M520_MILESTONE,
    prPosition: M520_PR_POSITION,
    auditedLoopManifestSha256: loop.m519ManifestSha256,
    honestLoopAudit: honest,
    valueTrajectory: loop.valueTrajectory,
    promotedGenerationCount: loop.promotedGenerationCount,
    rolledBackGenerationCount: loop.rolledBackGenerationCount,
    promotedDeltaCount: loop.promotedDeltaCount,
    rejectedDeltaCount: loop.rejectedDeltaCount,
    probes,
    probeCount: probes.length,
    rejectedProbeCount: rejected,
    allProbesRejectedFailClosed: rejected === probes.length && probes.length >= 12,
    gateStatus: honest.accepted && rejected === probes.length && probes.length >= 12 ? ("PASS_FAIL_CLOSED" as const) : ("FAIL" as const),
    ledgerGenesisHash: LEDGER_GENESIS_HASH,
    honesty: FOUNDRY_HONESTY,
    honestyFooter: M516_HONESTY_FOOTER,
  };
  return deepFreeze({ ...body, m520ManifestSha256: canonicalSha256(body) });
}

export function verifyM520Manifest(candidate: unknown): { accepted: boolean; rejectionCodes: readonly string[] } {
  if (!isRecord(candidate)) return { accepted: false, rejectionCodes: ["MANIFEST_NOT_OBJECT"] };
  const expected = buildM520ManifestUncached();
  const codes: string[] = [];
  const { m520ManifestSha256, ...rest } = candidate;
  if (canonicalSha256(rest) !== m520ManifestSha256) codes.push("MANIFEST_SEAL_MISMATCH");
  if (canonicalSha256(candidate) !== canonicalSha256(expected)) codes.push("MANIFEST_CONTENT_MISMATCH");
  if (candidate.gateStatus !== "PASS_FAIL_CLOSED") codes.push("GATE_NOT_PASS");
  return { accepted: codes.length === 0, rejectionCodes: codes };
}
