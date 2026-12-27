/**
 * M519 - Multi-Generation Recursive Foundry Loop A_0 -> A_5
 * ("a machine that builds the machine")
 * (Pass 2, PR 4 of 5, M511-M530 Shiyan Virtual Silicon Foundry - Blackwell
 * Reference Architecture & Recursive Architecture Builder).
 *
 * Executes five deterministic generations of
 *   propose (M517 tangent-guided Delta A) -> verify (M518 fail-closed verifier)
 *   -> promote A_{n+1} = A_n + Delta A_verified, or roll back to A_n.
 *
 * Outputs the exact A_0 -> A_5 five-term Value trajectory, the exact promoted
 * vs. rolled-back generation counts, the immutable rejectedDeltas learning
 * ledger (every rejected or non-selected delta preserved), and chained
 * SHA-256 generation hashes where each generation hash seals the previous
 * generation hash, the parent and next genome hashes, the decision and the
 * ledger head.
 *
 * Honesty: the loop improves a SIMULATION_ONLY Profile B virtual-reference
 * architecture scored by a CPU_LIVE-calibrated proxy. It is not a physical
 * chip design loop, nothing is measured on a GPU, and canOverrideCpuGate is
 * false.
 */
import {
  FOUNDRY_HONESTY,
  M516_HONESTY_FOOTER,
  buildGenesisGenome,
  canonicalSha256,
  deepFreeze,
  isRecord,
  verifyGenome,
  type ArchitectureGenome,
  type FoundryHonestyBlock,
} from "./m516-architecture-genome";
import { TRUST_RADII, evaluateGenomeProxy, proposeArchitectureDeltas } from "./m517-delta-proposer";
import {
  LEDGER_GENESIS_HASH,
  decideGeneration,
  proxyAccuracy,
  verifyRejectedLedger,
  type GenerationDecision,
  type RejectedDeltaRecord,
} from "./m518-arch-verifier";

export const M519_CONTRACT = "aethel.virtual-silicon-foundry.m519-recursive-foundry-loop-a0-a5/1" as const;
export const M519_MILESTONE = "M519" as const;
export const M519_PR_POSITION = "Pass 2, PR 4 of 5" as const;
export const M519_NEW_FILES: readonly string[] = Object.freeze([
  "src/lib/virtual-silicon-foundry/m519-recursive-foundry-loop.ts",
  "scripts/check-m519-recursive-foundry-loop.ts",
]);
export const GENERATION_COUNT = 5 as const;
export const RECURSION_RULE = "A_{n+1} = A_n + Delta A_verified (promote only when every M518 acceptance invariant passes; otherwise roll back A_{n+1} = A_n)" as const;

export interface TrajectoryPoint {
  readonly label: string;
  readonly stepIndex: number;
  readonly genomeGeneration: number;
  readonly genomeId: string;
  readonly genomeSha256: string;
  readonly fiveTermValue: number;
  readonly proxyMaxAbsError: number;
  readonly parameters: ArchitectureGenome["parameters"];
}

export interface GenerationRecord {
  readonly stepIndex: number;
  readonly fromLabel: string;
  readonly toLabel: string;
  readonly trustRadius: number;
  readonly proposalCount: number;
  readonly decision: GenerationDecision;
  readonly outcome: "PROMOTED" | "ROLLED_BACK";
  readonly rejectedLedgerHeadSha256: string;
  readonly previousGenerationHash: string;
  readonly generationHash: string;
}

export interface M519Manifest {
  readonly contract: typeof M519_CONTRACT;
  readonly milestone: typeof M519_MILESTONE;
  readonly prPosition: typeof M519_PR_POSITION;
  readonly recursionRule: typeof RECURSION_RULE;
  readonly generationCount: typeof GENERATION_COUNT;
  readonly trajectory: readonly TrajectoryPoint[];
  readonly valueTrajectory: readonly number[];
  readonly generations: readonly GenerationRecord[];
  readonly promotedGenerationCount: number;
  readonly rolledBackGenerationCount: number;
  readonly proposedDeltaCount: number;
  readonly promotedDeltaCount: number;
  readonly rejectedDeltaCount: number;
  readonly rejectedDeltas: readonly RejectedDeltaRecord[];
  readonly rejectedLedgerVerified: boolean;
  readonly atLeastOneHonestRollback: boolean;
  readonly valueMonotonicNonDecreasing: boolean;
  readonly finalGenomeIsBestVerified: boolean;
  readonly generationChainVerified: boolean;
  readonly finalGenerationHash: string;
  readonly honesty: FoundryHonestyBlock;
  readonly honestyFooter: string;
  readonly m519ManifestSha256: string;
}

function point(label: string, stepIndex: number, g: ArchitectureGenome): TrajectoryPoint {
  return {
    label,
    stepIndex,
    genomeGeneration: g.generation,
    genomeId: g.genomeId,
    genomeSha256: g.genomeSha256,
    fiveTermValue: evaluateGenomeProxy(g).fiveTermValue,
    proxyMaxAbsError: proxyAccuracy(g).maxAbsError,
    parameters: g.parameters,
  };
}

export function buildM519ManifestUncached(): M519Manifest {
  let current = buildGenesisGenome();
  let ledger: readonly RejectedDeltaRecord[] = [];
  let prevHash = LEDGER_GENESIS_HASH;
  const trajectory: TrajectoryPoint[] = [point("A0", 0, current)];
  const generations: GenerationRecord[] = [];
  for (let step = 0; step < GENERATION_COUNT; step++) {
    const trustRadius = TRUST_RADII[step];
    const proposals = proposeArchitectureDeltas(current, trustRadius);
    const { decision, ledgerAfter } = decideGeneration(current, proposals, ledger);
    ledger = ledgerAfter;
    const next = decision.nextGenome;
    const head = ledger.length > 0 ? ledger[ledger.length - 1].recordSha256 : LEDGER_GENESIS_HASH;
    const body = {
      stepIndex: step + 1,
      fromLabel: "A" + String(step),
      toLabel: "A" + String(step + 1),
      trustRadius,
      proposalCount: proposals.length,
      decisionSha256: decision.decisionSha256,
      outcome: decision.decision,
      parentGenomeSha256: current.genomeSha256,
      nextGenomeSha256: next.genomeSha256,
      rejectedLedgerHeadSha256: head,
      previousGenerationHash: prevHash,
    };
    const generationHash = canonicalSha256(body);
    generations.push(
      deepFreeze({
        stepIndex: step + 1,
        fromLabel: body.fromLabel,
        toLabel: body.toLabel,
        trustRadius,
        proposalCount: proposals.length,
        decision,
        outcome: decision.decision,
        rejectedLedgerHeadSha256: head,
        previousGenerationHash: prevHash,
        generationHash,
      }),
    );
    prevHash = generationHash;
    current = next;
    trajectory.push(point("A" + String(step + 1), step + 1, current));
  }
  const promoted = generations.filter((g) => g.outcome === "PROMOTED").length;
  const rolled = generations.filter((g) => g.outcome === "ROLLED_BACK").length;
  const values = trajectory.map((t) => t.fiveTermValue);
  const proposedDeltaCount = generations.reduce((a, g) => a + g.proposalCount, 0);
  const body = {
    contract: M519_CONTRACT,
    milestone: M519_MILESTONE,
    prPosition: M519_PR_POSITION,
    recursionRule: RECURSION_RULE,
    generationCount: GENERATION_COUNT,
    trajectory,
    valueTrajectory: values,
    generations,
    promotedGenerationCount: promoted,
    rolledBackGenerationCount: rolled,
    proposedDeltaCount,
    promotedDeltaCount: promoted,
    rejectedDeltaCount: ledger.length,
    rejectedDeltas: ledger,
    rejectedLedgerVerified: verifyRejectedLedger(ledger),
    atLeastOneHonestRollback: rolled >= 1 || ledger.some((r) => r.failedInvariants.length > 0),
    valueMonotonicNonDecreasing: values.every((v, i) => i === 0 || v >= values[i - 1]),
    finalGenomeIsBestVerified: values[values.length - 1] === Math.max(...values),
    generationChainVerified: verifyGenerationChain(generations),
    finalGenerationHash: prevHash,
    honesty: FOUNDRY_HONESTY,
    honestyFooter: M516_HONESTY_FOOTER,
  };
  return deepFreeze({ ...body, m519ManifestSha256: canonicalSha256(body) });
}

export function verifyGenerationChain(generations: readonly GenerationRecord[]): boolean {
  let prev = LEDGER_GENESIS_HASH;
  for (const g of generations) {
    if (g.previousGenerationHash !== prev) return false;
    const body = {
      stepIndex: g.stepIndex,
      fromLabel: g.fromLabel,
      toLabel: g.toLabel,
      trustRadius: g.trustRadius,
      proposalCount: g.proposalCount,
      decisionSha256: g.decision.decisionSha256,
      outcome: g.outcome,
      parentGenomeSha256: g.decision.parentGenome.genomeSha256,
      nextGenomeSha256: g.decision.nextGenome.genomeSha256,
      rejectedLedgerHeadSha256: g.rejectedLedgerHeadSha256,
      previousGenerationHash: g.previousGenerationHash,
    };
    if (canonicalSha256(body) !== g.generationHash) return false;
    if (!verifyGenome(g.decision.nextGenome).ok) return false;
    prev = g.generationHash;
  }
  return generations.length === GENERATION_COUNT;
}

export function verifyM519Manifest(candidate: unknown): { accepted: boolean; rejectionCodes: readonly string[] } {
  if (!isRecord(candidate)) return { accepted: false, rejectionCodes: ["MANIFEST_NOT_OBJECT"] };
  const expected = buildM519ManifestUncached();
  const codes: string[] = [];
  const { m519ManifestSha256, ...rest } = candidate;
  if (canonicalSha256(rest) !== m519ManifestSha256) codes.push("MANIFEST_SEAL_MISMATCH");
  if (canonicalSha256(candidate) !== canonicalSha256(expected)) codes.push("MANIFEST_CONTENT_MISMATCH");
  if (!Array.isArray(candidate.rejectedDeltas) || !verifyRejectedLedger(candidate.rejectedDeltas as RejectedDeltaRecord[])) codes.push("REJECTED_LEDGER_INVALID");
  if (!Array.isArray(candidate.generations) || !verifyGenerationChain(candidate.generations as GenerationRecord[])) codes.push("GENERATION_CHAIN_INVALID");
  return { accepted: codes.length === 0, rejectionCodes: codes };
}
