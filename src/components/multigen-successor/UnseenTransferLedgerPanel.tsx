import { canonicalSha256, deepFreeze, sha256Hex } from "@/lib/successor-machine-proof/m547-workload-and-m0-generator";
import {
  buildMultiGenConvergenceProof,
  buildMultiGenConvergenceProofUncached,
  type MultiGenConvergenceProof,
  type SealedPrior,
} from "./MultiGenConvergenceCard";

/**
 * M574 - Unseen-Workload Transfer & Sealed Ledger Panel.
 * Pass 3, PR 2 of 5 in the M563-M577 Multi-Generation Unseen-Workload Successor sequence.
 *
 * Progressive-disclosure inspector for the multi-generation proof:
 *   - verified motifs sealed after Gen-1 and extended after Gen-2;
 *   - negative (non-win) candidate records sealed alongside the motifs;
 *   - a hash-chained ledger across Gen-1, Gen-2, Gen-3 arms, and the OOD control;
 *   - a Merkle root with one inclusion proof per entry;
 *   - an independent replay that rebuilds the proof from scratch, re-derives the
 *     chain and root, checks every inclusion proof, re-executes nothing it cannot
 *     verify, and rejects an edited entry.
 *
 * Self-contained against origin/main (imports only the M573 card and merged M547
 * helpers). Server-safe, no data fetching.
 */

export const M574_MILESTONE = "M574" as const;
export const M574_CONTRACT = "aethel.multigen-successor.m574-unseen-transfer-ledger-panel/1" as const;
export const MULTIGEN_LEDGER_GENESIS_HASH = "0".repeat(64);

export type MultiGenLedgerKind =
  | "TAXONOMY_SEALED_DISJOINT_INPUTS"
  | "GEN1_SEED_COLD_START_CONSTRUCTED"
  | "GEN1_MOTIFS_AND_NON_WINS_SEALED"
  | "GEN2_UNSEEN_COLD_START"
  | "GEN2_UNSEEN_GEN1_GUIDED"
  | "GEN2_MOTIFS_AND_NON_WINS_SEALED"
  | "GEN3_COMPOSITIONAL_COLD_START"
  | "GEN3_COMPOSITIONAL_GEN1_GUIDED"
  | "GEN3_COMPOSITIONAL_GEN2_GUIDED"
  | "OOD_CONTROL_NON_WIN_PRESERVED"
  | "CONSTRUCTION_DECAY_AND_BREAK_EVEN_AUDITED"
  | "PROMOTION_DECIDED_FAIL_CLOSED";

export interface MultiGenLedgerEntry {
  readonly index: number;
  readonly kind: MultiGenLedgerKind;
  readonly summary: string;
  readonly payloadSha256: string;
  readonly previousEntryHash: string;
  readonly entryHash: string;
}

export interface MerkleProofStep {
  readonly siblingSha256: string;
  readonly siblingPosition: "LEFT" | "RIGHT";
}

export interface LedgerInclusionProof {
  readonly index: number;
  readonly leafSha256: string;
  readonly steps: readonly MerkleProofStep[];
  readonly verified: boolean;
}

export interface MultiGenReplayResult {
  readonly chainVerified: boolean;
  readonly merkleRootRecomputedMatch: boolean;
  readonly inclusionProofsVerified: number;
  readonly inclusionProofCount: number;
  readonly proofDigestRecomputedMatch: boolean;
  readonly tamperedEntryRejected: boolean;
  readonly reproduced: boolean;
}

export interface MotifTransferRow {
  readonly key: string;
  readonly classId: string;
  readonly incumbent: string;
  readonly motif: string;
  readonly negative: readonly string[];
  readonly sealedBy: SealedPrior["sealedBy"];
  readonly gen3Outcome: string;
}

export interface UnseenTransferLedger {
  readonly contract: typeof M574_CONTRACT;
  readonly milestone: typeof M574_MILESTONE;
  readonly proofSha256: string;
  readonly entries: readonly MultiGenLedgerEntry[];
  readonly ledgerHeadHash: string;
  readonly merkleRootSha256: string;
  readonly inclusionProofs: readonly LedgerInclusionProof[];
  readonly motifRows: readonly MotifTransferRow[];
  readonly negativePriorCount: number;
  readonly replay: MultiGenReplayResult;
  readonly ledgerSha256: string;
}

export function merkleNode(left: string, right: string): string {
  return sha256Hex("multigen-node:" + left + ":" + right);
}

export function merkleLevels(leaves: readonly string[]): string[][] {
  if (leaves.length === 0) return [[sha256Hex("multigen-empty")]];
  const levels: string[][] = [[...leaves]];
  while (levels[levels.length - 1].length > 1) {
    const cur = levels[levels.length - 1];
    const next: string[] = [];
    for (let i = 0; i < cur.length; i += 2) {
      const left = cur[i];
      const right = i + 1 < cur.length ? cur[i + 1] : cur[i];
      next.push(merkleNode(left, right));
    }
    levels.push(next);
  }
  return levels;
}

export function inclusionSteps(levels: readonly string[][], index: number): MerkleProofStep[] {
  const steps: MerkleProofStep[] = [];
  let idx = index;
  for (let l = 0; l < levels.length - 1; l++) {
    const level = levels[l];
    const siblingIdx = idx % 2 === 0 ? Math.min(idx + 1, level.length - 1) : idx - 1;
    steps.push({ siblingSha256: level[siblingIdx], siblingPosition: idx % 2 === 0 ? "RIGHT" : "LEFT" });
    idx = Math.floor(idx / 2);
  }
  return steps;
}

export function verifyInclusion(leaf: string, steps: readonly MerkleProofStep[], root: string): boolean {
  let acc = leaf;
  for (const s of steps) {
    acc = s.siblingPosition === "RIGHT" ? merkleNode(acc, s.siblingSha256) : merkleNode(s.siblingSha256, acc);
  }
  return acc === root;
}

function entryHashOf(e: Omit<MultiGenLedgerEntry, "entryHash">): string {
  return canonicalSha256({
    index: e.index,
    kind: e.kind,
    summary: e.summary,
    payloadSha256: e.payloadSha256,
    previousEntryHash: e.previousEntryHash,
  });
}

export function verifyLedgerChain(entries: readonly MultiGenLedgerEntry[]): boolean {
  let prev = MULTIGEN_LEDGER_GENESIS_HASH;
  for (let i = 0; i < entries.length; i++) {
    const e = entries[i];
    if (e.index !== i || e.previousEntryHash !== prev) return false;
    if (entryHashOf(e) !== e.entryHash) return false;
    prev = e.entryHash;
  }
  return true;
}

interface StepSpec {
  readonly kind: MultiGenLedgerKind;
  readonly summary: string;
  readonly payload: unknown;
}

function ledgerSteps(p: MultiGenConvergenceProof): StepSpec[] {
  return [
    {
      kind: "TAXONOMY_SEALED_DISJOINT_INPUTS",
      summary:
        String(p.disjointness.distinctInputCount) + " of " + String(p.disjointness.familyCount) + " family inputs are SHA-256 disjoint.",
      payload: p.disjointness,
    },
    {
      kind: "GEN1_SEED_COLD_START_CONSTRUCTED",
      summary: "Gen-1 seed cold start: C_construct " + String(p.gen1.cConstruct) + ", N* " + String(p.gen1.breakEvenRunsNStar) + ".",
      payload: p.gen1.summarySha256,
    },
    {
      kind: "GEN1_MOTIFS_AND_NON_WINS_SEALED",
      summary: String(p.priorsAfterGen1.length) + " verified motifs sealed after Gen-1.",
      payload: p.priorsAfterGen1,
    },
    {
      kind: "GEN2_UNSEEN_COLD_START",
      summary: "Gen-2 unseen cold start: C_construct " + String(p.gen2Cold.cConstruct) + ".",
      payload: p.gen2Cold.summarySha256,
    },
    {
      kind: "GEN2_UNSEEN_GEN1_GUIDED",
      summary:
        "Gen-2 unseen Gen-1 guided: C_construct " + String(p.gen2Guided.cConstruct) + ", motif hits " + String(p.gen2Guided.motifHits) +
        ", prior misses " + String(p.gen2Guided.priorMisses) + ".",
      payload: p.gen2Guided.summarySha256,
    },
    {
      kind: "GEN2_MOTIFS_AND_NON_WINS_SEALED",
      summary: String(p.priorsAfterGen2.length) + " verified motifs sealed after Gen-2, with non-win records.",
      payload: p.priorsAfterGen2,
    },
    {
      kind: "GEN3_COMPOSITIONAL_COLD_START",
      summary: "Gen-3 cold start: C_construct " + String(p.gen3Cold.cConstruct) + ", N* " + String(p.gen3Cold.breakEvenRunsNStar) + ".",
      payload: p.gen3Cold.summarySha256,
    },
    {
      kind: "GEN3_COMPOSITIONAL_GEN1_GUIDED",
      summary: "Gen-3 Gen-1 guided: C_construct " + String(p.gen3Gen1Guided.cConstruct) + ", N* " + String(p.gen3Gen1Guided.breakEvenRunsNStar) + ".",
      payload: p.gen3Gen1Guided.summarySha256,
    },
    {
      kind: "GEN3_COMPOSITIONAL_GEN2_GUIDED",
      summary: "Gen-3 Gen-2 guided: C_construct " + String(p.gen3Gen2Guided.cConstruct) + ", N* " + String(p.gen3Gen2Guided.breakEvenRunsNStar) + ".",
      payload: p.gen3Gen2Guided.summarySha256,
    },
    {
      kind: "OOD_CONTROL_NON_WIN_PRESERVED",
      summary: "OOD already-optimal control: " + p.oodGuided.singleRunVerdict + ", baseline retained, preserved " + String(p.oodNonWinPreserved) + ".",
      payload: p.oodGuided.summarySha256,
    },
    {
      kind: "CONSTRUCTION_DECAY_AND_BREAK_EVEN_AUDITED",
      summary: "Gen-3 construction decay and break-even compression recorded.",
      payload: { decay: p.gen3ConstructionDecay, compression: p.gen3BreakEvenCompression },
    },
    {
      kind: "PROMOTION_DECIDED_FAIL_CLOSED",
      summary: "Gen-3 Gen-2 guided single-run verdict: " + p.gen3Gen2Guided.singleRunVerdict + ".",
      payload: { verdict: p.gen3Gen2Guided.singleRunVerdict, n1: p.gen3Gen2Guided.singleRunFullCostSuccessorAdvantage },
    },
  ];
}

function chain(steps: readonly StepSpec[]): MultiGenLedgerEntry[] {
  const entries: MultiGenLedgerEntry[] = [];
  let prev = MULTIGEN_LEDGER_GENESIS_HASH;
  steps.forEach((s, index) => {
    const partial = {
      index,
      kind: s.kind,
      summary: s.summary,
      payloadSha256: canonicalSha256(s.payload),
      previousEntryHash: prev,
    };
    const entryHash = entryHashOf(partial);
    entries.push(deepFreeze({ ...partial, entryHash }));
    prev = entryHash;
  });
  return entries;
}

export function buildUnseenTransferLedgerUncached(): UnseenTransferLedger {
  const proof = buildMultiGenConvergenceProof();
  const entries = chain(ledgerSteps(proof));
  const levels = merkleLevels(entries.map((e) => e.entryHash));
  const root = levels[levels.length - 1][0];
  const inclusionProofs: LedgerInclusionProof[] = entries.map((e, index) => {
    const steps = inclusionSteps(levels, index);
    return deepFreeze({ index, leafSha256: e.entryHash, steps, verified: verifyInclusion(e.entryHash, steps, root) });
  });

  const replayProof = buildMultiGenConvergenceProofUncached();
  const replayEntries = chain(ledgerSteps(replayProof));
  const replayLevels = merkleLevels(replayEntries.map((e) => e.entryHash));
  const replayRoot = replayLevels[replayLevels.length - 1][0];
  const verifiedCount = inclusionProofs.filter((ip) => verifyInclusion(ip.leafSha256, ip.steps, root)).length;
  const tampered = entries.map((e, i) => (i === 5 ? { ...e, summary: e.summary + " " } : e));
  const replayBody = {
    chainVerified: verifyLedgerChain(entries),
    merkleRootRecomputedMatch: replayRoot === root && replayEntries.every((e, i) => e.entryHash === entries[i].entryHash),
    inclusionProofsVerified: verifiedCount,
    inclusionProofCount: inclusionProofs.length,
    proofDigestRecomputedMatch: replayProof.proofSha256 === proof.proofSha256,
    tamperedEntryRejected: verifyLedgerChain(tampered) === false,
  };
  const replay: MultiGenReplayResult = deepFreeze({
    ...replayBody,
    reproduced:
      replayBody.chainVerified &&
      replayBody.merkleRootRecomputedMatch &&
      replayBody.proofDigestRecomputedMatch &&
      replayBody.tamperedEntryRejected &&
      verifiedCount === inclusionProofs.length,
  });

  const motifRows: MotifTransferRow[] = proof.priorsAfterGen2.map((pr) => {
    const hit = proof.gen3Gen2Guided.families.find((f) => f.classId === pr.classId && f.incumbent === pr.incumbent);
    return deepFreeze({
      key: pr.key,
      classId: pr.classId,
      incumbent: pr.incumbent,
      motif: pr.motif,
      negative: pr.negative,
      sealedBy: pr.sealedBy,
      gen3Outcome: hit === undefined ? "NOT_EXERCISED_ON_GEN3" : hit.lookupOutcome,
    });
  });

  const body = {
    contract: M574_CONTRACT,
    milestone: M574_MILESTONE,
    proofSha256: proof.proofSha256,
    entries,
    ledgerHeadHash: entries[entries.length - 1].entryHash,
    merkleRootSha256: root,
    inclusionProofs,
    motifRows,
    negativePriorCount: proof.priorsAfterGen2.reduce((a, pr) => a + pr.negative.length, 0),
    replay,
  };
  return deepFreeze({ ...body, ledgerSha256: canonicalSha256(body) });
}

let cachedLedger: UnseenTransferLedger | null = null;

export function buildUnseenTransferLedger(): UnseenTransferLedger {
  if (cachedLedger === null) cachedLedger = buildUnseenTransferLedgerUncached();
  return cachedLedger;
}

function short(hash: string): string {
  return hash.slice(0, 12) + "…" + hash.slice(-6);
}

export interface UnseenTransferLedgerPanelProps {
  readonly ledger?: UnseenTransferLedger;
}

export function UnseenTransferLedgerPanel({ ledger }: UnseenTransferLedgerPanelProps) {
  const l = ledger ?? buildUnseenTransferLedger();
  const r = l.replay;
  return (
    <section
      aria-label="Unseen-workload transfer and sealed ledger"
      data-unseen-transfer-ledger-panel={M574_MILESTONE}
      data-multigen-merkle-root={l.merkleRootSha256}
      className="rounded-2xl border border-white/[0.08] bg-[#11151c] p-6 sm:p-8"
    >
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div className="max-w-2xl space-y-2">
          <p className="font-mono text-[11px] uppercase tracking-[0.18em] text-[#2dd4bf]">Sealed experience · Motif transfer · Independent replay</p>
          <h2 className="text-xl font-semibold tracking-tight text-[#f3f5f8] sm:text-2xl">Which sealed motifs carried over to unseen workloads?</h2>
          <p className="text-sm leading-relaxed text-[#b6c0ce]">
            Verified motifs and non-win records from Gen-1 and Gen-2 are sealed in a hash-chained ledger. A reviewer
            rebuilds the multi-generation proof, walks the chain, rebuilds the Merkle root, and checks one inclusion
            proof per entry. Any edited entry breaks the chain and is rejected.
          </p>
        </div>
        <span
          data-multigen-replay-verdict={r.reproduced ? "REPRODUCED" : "NOT_REPRODUCED"}
          className={
            "rounded-full border px-3 py-1 font-mono text-[10px] tracking-[0.06em] " +
            (r.reproduced ? "border-[#2dd4bf]/35 bg-[#2dd4bf]/10 text-[#2dd4bf]" : "border-amber-400/30 bg-amber-400/10 text-amber-300")
          }
        >
          {r.reproduced ? "REPLAY REPRODUCED" : "REPLAY NOT REPRODUCED"}
        </span>
      </div>

      <dl className="mt-6 grid gap-4 sm:grid-cols-4">
        <div className="rounded-xl border border-white/[0.08] bg-[#161c25]/70 p-5">
          <dt className="font-mono text-[10px] uppercase tracking-[0.14em] text-[#7b8798]">Sealed motifs</dt>
          <dd className="mt-2 text-2xl font-semibold text-[#f3f5f8]">{l.motifRows.length}</dd>
          <dd className="mt-1 text-xs text-[#b6c0ce]">Keyed by class and incumbent</dd>
        </div>
        <div className="rounded-xl border border-white/[0.08] bg-[#161c25]/70 p-5">
          <dt className="font-mono text-[10px] uppercase tracking-[0.14em] text-[#7b8798]">Non-win records</dt>
          <dd className="mt-2 text-2xl font-semibold text-[#f3f5f8]">{l.negativePriorCount}</dd>
          <dd className="mt-1 text-xs text-[#b6c0ce]">Rejected candidates kept as negative priors</dd>
        </div>
        <div className="rounded-xl border border-white/[0.08] bg-[#161c25]/70 p-5">
          <dt className="font-mono text-[10px] uppercase tracking-[0.14em] text-[#7b8798]">Ledger entries</dt>
          <dd className="mt-2 text-2xl font-semibold text-[#f3f5f8]">{l.entries.length}</dd>
          <dd className="mt-1 font-mono text-[11px] text-[#b6c0ce]">head {short(l.ledgerHeadHash)}</dd>
        </div>
        <div className="rounded-xl border border-white/[0.08] bg-[#161c25]/70 p-5">
          <dt className="font-mono text-[10px] uppercase tracking-[0.14em] text-[#7b8798]">Inclusion proofs</dt>
          <dd className="mt-2 text-2xl font-semibold text-[#f3f5f8]">
            {r.inclusionProofsVerified}/{r.inclusionProofCount}
          </dd>
          <dd className="mt-1 text-xs text-[#b6c0ce]">Tampered entry rejected: {r.tamperedEntryRejected ? "yes" : "no"}</dd>
        </div>
      </dl>

      <div className="mt-6 overflow-x-auto rounded-xl border border-white/[0.08] bg-[#090b0e]/60 px-4 py-3">
        <p className="font-mono text-xs text-[#b6c0ce]">Sealed motifs and transfer outcome on Gen-3</p>
        <table className="mt-3 w-full text-left text-xs" data-multigen-motif-table>
          <thead className="font-mono text-[10px] uppercase tracking-[0.12em] text-[#7b8798]">
            <tr>
              <th className="py-2 pr-4">Class</th>
              <th className="py-2 pr-4">Incumbent</th>
              <th className="py-2 pr-4">Verified motif</th>
              <th className="py-2 pr-4">Negative priors</th>
              <th className="py-2 pr-4">Sealed by</th>
              <th className="py-2">Gen-3 outcome</th>
            </tr>
          </thead>
          <tbody className="font-mono text-[#b6c0ce]">
            {l.motifRows.map((m) => (
              <tr key={m.key} className="border-t border-white/[0.06]" data-multigen-motif={m.key}>
                <td className="py-2 pr-4 text-[#f3f5f8]">{m.classId}</td>
                <td className="py-2 pr-4">{m.incumbent}</td>
                <td className="py-2 pr-4">{m.motif}</td>
                <td className="py-2 pr-4">{m.negative.length === 0 ? "none" : m.negative.join(", ")}</td>
                <td className="py-2 pr-4">{m.sealedBy === "GEN_1_SEED" ? "Gen-1" : "Gen-2"}</td>
                <td className="py-2">{m.gen3Outcome}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <details className="mt-6 rounded-xl border border-white/[0.08] bg-[#090b0e]/60 px-4 py-3">
        <summary className="cursor-pointer select-none font-mono text-xs text-[#b6c0ce] transition-colors hover:text-[#f3f5f8]">
          View the hash-chained ledger entries
        </summary>
        <ol className="mt-3 space-y-2 border-t border-white/[0.06] pt-3">
          {l.entries.map((e) => (
            <li key={e.entryHash} className="rounded-lg border border-white/[0.06] bg-[#161c25]/50 px-3 py-2" data-multigen-ledger-entry={e.index}>
              <p className="font-mono text-[11px] text-[#2dd4bf]">
                {String(e.index + 1).padStart(2, "0")} · {e.kind}
              </p>
              <p className="mt-1 text-xs text-[#b6c0ce]">{e.summary}</p>
              <p className="mt-1 font-mono text-[10px] text-[#7b8798]">
                entry {short(e.entryHash)} · prev {short(e.previousEntryHash)}
              </p>
            </li>
          ))}
        </ol>
      </details>

      <details className="mt-3 rounded-xl border border-white/[0.08] bg-[#090b0e]/60 px-4 py-3">
        <summary className="cursor-pointer select-none font-mono text-xs text-[#b6c0ce] transition-colors hover:text-[#f3f5f8]">
          View Merkle root and inclusion proofs
        </summary>
        <div className="mt-3 overflow-x-auto border-t border-white/[0.06] pt-3">
          <p className="break-all font-mono text-[11px] text-[#b6c0ce]">root {l.merkleRootSha256}</p>
          <table className="mt-2 w-full text-left text-xs">
            <thead className="font-mono text-[10px] uppercase tracking-[0.12em] text-[#7b8798]">
              <tr>
                <th className="py-2 pr-4">Leaf</th>
                <th className="py-2 pr-4">Entry hash</th>
                <th className="py-2 pr-4">Path length</th>
                <th className="py-2">Verified</th>
              </tr>
            </thead>
            <tbody className="font-mono text-[#b6c0ce]">
              {l.inclusionProofs.map((ip) => (
                <tr key={ip.leafSha256} className="border-t border-white/[0.06]" data-multigen-inclusion-proof={ip.index}>
                  <td className="py-2 pr-4 text-[#f3f5f8]">{String(ip.index + 1).padStart(2, "0")}</td>
                  <td className="py-2 pr-4">{short(ip.leafSha256)}</td>
                  <td className="py-2 pr-4">{ip.steps.length}</td>
                  <td className="py-2">{ip.verified ? "yes" : "no"}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </details>

      <details className="mt-3 rounded-xl border border-white/[0.08] bg-[#090b0e]/60 px-4 py-3">
        <summary className="cursor-pointer select-none font-mono text-xs text-[#b6c0ce] transition-colors hover:text-[#f3f5f8]">
          How an independent reviewer replays this
        </summary>
        <ol className="mt-3 list-decimal space-y-1.5 border-t border-white/[0.06] pt-3 pl-5 text-xs leading-relaxed text-[#b6c0ce]">
          <li>Recompute the multi-generation proof on CPU_LIVE and compare its SHA-256 digest.</li>
          <li>Re-derive each ledger entry hash from its payload and the previous entry hash, starting from the genesis hash.</li>
          <li>Rebuild the Merkle root from the entry hashes and compare it with the sealed root.</li>
          <li>Check each inclusion proof against the root.</li>
          <li>Edit any entry and confirm the chain rejects it.</li>
        </ol>
        <p className="mt-3 font-mono text-[10px] text-[#7b8798]">
          proof {short(l.proofSha256)} · ledger {short(l.ledgerSha256)} · replay root match: {r.merkleRootRecomputedMatch ? "yes" : "no"}
        </p>
      </details>
    </section>
  );
}

export default UnseenTransferLedgerPanel;
