import {
  canonicalSha256,
  deepFreeze,
  sha256Hex,
} from "@/lib/virtual-silicon-foundry/m516-architecture-genome";
import {
  buildSuccessorMachineProof,
  type SuccessorMachineProof,
} from "./SuccessorAdvantageCard";

/**
 * M558 - Sealed Ledger & Merkle Inclusion Replay Panel.
 * Pass 3, PR 2 of 5 in the M547-M561 Autonomous Successor Machine Proof sequence.
 *
 * Progressive-disclosure inspector showing how an independent reviewer
 * reproduces and verifies M_0 -> M_1 from the hash-chained sealed ledger:
 *   - eight ledger entries, each sealing the previous entry hash;
 *   - a Merkle root over the ledger entry hashes with one inclusion proof per entry;
 *   - a standalone replay that recomputes the proof, the chain, the root, and
 *     every inclusion proof, and fails closed on any mismatch.
 *
 * Self-contained against origin/main (imports only the M557 card and merged
 * M516 helpers). Server-safe, no data fetching.
 */

export const M558_MILESTONE = "M558" as const;
export const M558_CONTRACT = "aethel.successor-machine-proof.m558-sealed-ledger-replay-panel/1" as const;
export const LEDGER_GENESIS_HASH = "0".repeat(64);

export type LedgerStepKind =
  | "WORKLOAD_SPECIFIED"
  | "M0_GENERATED_FROM_WORKLOAD"
  | "M0_BENCHMARKED_CPU_LIVE_REFERENCE"
  | "M1_CONSTRUCTED_RECURSIVE_BUILDER"
  | "M1_EXECUTED_SAME_WORKLOAD"
  | "INDEPENDENTLY_VERIFIED"
  | "FULL_COST_ACCOUNTED"
  | "PROMOTION_DECIDED_FAIL_CLOSED";

export interface LedgerEntry {
  readonly index: number;
  readonly kind: LedgerStepKind;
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

export interface ReplayResult {
  readonly chainVerified: boolean;
  readonly merkleRootRecomputedMatch: boolean;
  readonly inclusionProofsVerified: number;
  readonly inclusionProofCount: number;
  readonly proofDigestRecomputedMatch: boolean;
  readonly tamperedEntryRejected: boolean;
  readonly reproduced: boolean;
}

export interface SealedSuccessorLedger {
  readonly contract: typeof M558_CONTRACT;
  readonly milestone: typeof M558_MILESTONE;
  readonly proofSha256: string;
  readonly entries: readonly LedgerEntry[];
  readonly ledgerHeadHash: string;
  readonly merkleRootSha256: string;
  readonly inclusionProofs: readonly LedgerInclusionProof[];
  readonly replay: ReplayResult;
  readonly ledgerSha256: string;
}

export function merkleNode(left: string, right: string): string {
  return sha256Hex("successor-node:" + left + ":" + right);
}

export function merkleLevels(leaves: readonly string[]): string[][] {
  if (leaves.length === 0) return [[sha256Hex("successor-empty")]];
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
    steps.push({
      siblingSha256: level[siblingIdx],
      siblingPosition: idx % 2 === 0 ? "RIGHT" : "LEFT",
    });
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

function entryHashOf(e: Omit<LedgerEntry, "entryHash">): string {
  return canonicalSha256({
    index: e.index,
    kind: e.kind,
    summary: e.summary,
    payloadSha256: e.payloadSha256,
    previousEntryHash: e.previousEntryHash,
  });
}

export function verifyLedgerChain(entries: readonly LedgerEntry[]): boolean {
  let prev = LEDGER_GENESIS_HASH;
  for (let i = 0; i < entries.length; i++) {
    const e = entries[i];
    if (e.index !== i || e.previousEntryHash !== prev) return false;
    if (entryHashOf(e) !== e.entryHash) return false;
    prev = e.entryHash;
  }
  return entries.length > 0;
}

function ledgerSteps(p: SuccessorMachineProof): { kind: LedgerStepKind; summary: string; payload: unknown }[] {
  const a = p.accounting;
  return [
    {
      kind: "WORKLOAD_SPECIFIED",
      summary: "Workload W: " + p.workload.classIds.join(", ") + ".",
      payload: p.workload,
    },
    {
      kind: "M0_GENERATED_FROM_WORKLOAD",
      summary: "M_0 generated from W as genesis architecture " + p.m0.genomeId + ".",
      payload: { genomeSha256: p.m0.genomeSha256, parameters: p.m0.parameters },
    },
    {
      kind: "M0_BENCHMARKED_CPU_LIVE_REFERENCE",
      summary: "M_0 benchmarked on the CPU_LIVE reference: V(M_0) = " + a.vM0.toFixed(6) + ".",
      payload: p.m0,
    },
    {
      kind: "M1_CONSTRUCTED_RECURSIVE_BUILDER",
      summary:
        "M_1 = M_0 + verified deltas via the recursive builder; " +
        String(p.construction.candidateEvaluationCount) +
        " candidates metered, C_construct = " +
        a.cConstruct.toFixed(6) +
        ".",
      payload: p.construction,
    },
    {
      kind: "M1_EXECUTED_SAME_WORKLOAD",
      summary: "M_1 (" + p.m1.genomeId + ") executed on the same W: V(M_1) = " + a.vM1ExecutionOnly.toFixed(6) + ".",
      payload: p.m1,
    },
    {
      kind: "INDEPENDENTLY_VERIFIED",
      summary: p.verification.verified
        ? "Independent recomputation from sealed genome parameters matched."
        : "Independent verification failed.",
      payload: p.verification,
    },
    {
      kind: "FULL_COST_ACCOUNTED",
      summary:
        "Execution-only advantage " +
        (a.executionOnlySuccessorAdvantage * 100).toFixed(2) +
        "%; single-run full-cost advantage " +
        (a.singleRunFullCostSuccessorAdvantage * 100).toFixed(2) +
        "%; break-even N* = " +
        String(a.breakEvenRunsNStar) +
        ".",
      payload: a,
    },
    {
      kind: "PROMOTION_DECIDED_FAIL_CLOSED",
      summary: "Single-run verdict: " + a.singleRunVerdict + ".",
      payload: { verdict: a.singleRunVerdict, verified: p.verification.verified },
    },
  ];
}

export function buildSealedSuccessorLedgerUncached(): SealedSuccessorLedger {
  const proof = buildSuccessorMachineProof();
  const entries: LedgerEntry[] = [];
  let prev = LEDGER_GENESIS_HASH;
  ledgerSteps(proof).forEach((s, index) => {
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
  const leaves = entries.map((e) => e.entryHash);
  const levels = merkleLevels(leaves);
  const root = levels[levels.length - 1][0];
  const inclusionProofs: LedgerInclusionProof[] = entries.map((e, index) => {
    const steps = inclusionSteps(levels, index);
    return deepFreeze({ index, leafSha256: e.entryHash, steps, verified: verifyInclusion(e.entryHash, steps, root) });
  });

  // Standalone replay: rebuild the proof from scratch and re-derive every seal.
  const replayProof = buildSuccessorMachineProof();
  const replayEntries: LedgerEntry[] = [];
  let rprev = LEDGER_GENESIS_HASH;
  ledgerSteps(replayProof).forEach((s, index) => {
    const partial = {
      index,
      kind: s.kind,
      summary: s.summary,
      payloadSha256: canonicalSha256(s.payload),
      previousEntryHash: rprev,
    };
    const entryHash = entryHashOf(partial);
    replayEntries.push({ ...partial, entryHash });
    rprev = entryHash;
  });
  const replayLevels = merkleLevels(replayEntries.map((e) => e.entryHash));
  const replayRoot = replayLevels[replayLevels.length - 1][0];
  const verifiedCount = inclusionProofs.filter((ip) => verifyInclusion(ip.leafSha256, ip.steps, root)).length;
  const tampered: LedgerEntry[] = entries.map((e, i) => (i === 3 ? { ...e, summary: e.summary + " " } : e));
  const replayBody = {
    chainVerified: verifyLedgerChain(entries),
    merkleRootRecomputedMatch: replayRoot === root && replayEntries.every((e, i) => e.entryHash === entries[i].entryHash),
    inclusionProofsVerified: verifiedCount,
    inclusionProofCount: inclusionProofs.length,
    proofDigestRecomputedMatch: replayProof.proofSha256 === proof.proofSha256,
    tamperedEntryRejected: verifyLedgerChain(tampered) === false,
  };
  const replay: ReplayResult = deepFreeze({
    ...replayBody,
    reproduced:
      replayBody.chainVerified &&
      replayBody.merkleRootRecomputedMatch &&
      replayBody.proofDigestRecomputedMatch &&
      replayBody.tamperedEntryRejected &&
      verifiedCount === inclusionProofs.length,
  });

  const body = {
    contract: M558_CONTRACT,
    milestone: M558_MILESTONE,
    proofSha256: proof.proofSha256,
    entries,
    ledgerHeadHash: prev,
    merkleRootSha256: root,
    inclusionProofs,
    replay,
  };
  return deepFreeze({ ...body, ledgerSha256: canonicalSha256(body) });
}

let cachedLedger: SealedSuccessorLedger | null = null;

export function buildSealedSuccessorLedger(): SealedSuccessorLedger {
  if (cachedLedger === null) cachedLedger = buildSealedSuccessorLedgerUncached();
  return cachedLedger;
}

function short(hash: string): string {
  return hash.slice(0, 12) + "…" + hash.slice(-6);
}

export interface SealedLedgerReplayPanelProps {
  readonly ledger?: SealedSuccessorLedger;
}

export function SealedLedgerReplayPanel({ ledger }: SealedLedgerReplayPanelProps) {
  const l = ledger ?? buildSealedSuccessorLedger();
  const r = l.replay;
  return (
    <section
      aria-label="Sealed ledger and Merkle inclusion replay"
      data-sealed-ledger-replay-panel={M558_MILESTONE}
      data-successor-merkle-root={l.merkleRootSha256}
      className="rounded-2xl border border-white/[0.08] bg-[#11151c] p-6 sm:p-8"
    >
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div className="max-w-2xl space-y-2">
          <p className="font-mono text-[11px] uppercase tracking-[0.18em] text-[#2dd4bf]">
            Sealed ledger · Independent replay
          </p>
          <h2 className="text-xl font-semibold tracking-tight text-[#f3f5f8] sm:text-2xl">
            Reproduce M_0 → M_1 from the hash-chained ledger
          </h2>
          <p className="text-sm leading-relaxed text-[#b6c0ce]">
            Every step of the successor proof is sealed to the step before it. A reviewer recomputes the
            proof, walks the chain, rebuilds the Merkle root, and checks one inclusion proof per entry.
            Any edited entry breaks the chain and is rejected.
          </p>
        </div>
        <span
          data-successor-replay-verdict={r.reproduced ? "REPRODUCED" : "NOT_REPRODUCED"}
          className={
            "rounded-full border px-3 py-1 font-mono text-[10px] tracking-[0.06em] " +
            (r.reproduced
              ? "border-[#2dd4bf]/35 bg-[#2dd4bf]/10 text-[#2dd4bf]"
              : "border-amber-400/30 bg-amber-400/10 text-amber-300")
          }
        >
          {r.reproduced ? "REPLAY REPRODUCED" : "REPLAY NOT REPRODUCED"}
        </span>
      </div>

      <dl className="mt-6 grid gap-4 sm:grid-cols-3">
        <div className="rounded-xl border border-white/[0.08] bg-[#161c25]/70 p-5">
          <dt className="font-mono text-[10px] uppercase tracking-[0.14em] text-[#7b8798]">Ledger entries</dt>
          <dd className="mt-2 text-2xl font-semibold text-[#f3f5f8]">{l.entries.length}</dd>
          <dd className="mt-1 font-mono text-[11px] text-[#b6c0ce]">head {short(l.ledgerHeadHash)}</dd>
        </div>
        <div className="rounded-xl border border-white/[0.08] bg-[#161c25]/70 p-5">
          <dt className="font-mono text-[10px] uppercase tracking-[0.14em] text-[#7b8798]">Merkle root</dt>
          <dd className="mt-2 break-all font-mono text-sm text-[#f3f5f8]">{short(l.merkleRootSha256)}</dd>
          <dd className="mt-1 text-xs text-[#b6c0ce]">Recomputed on replay: {r.merkleRootRecomputedMatch ? "match" : "mismatch"}</dd>
        </div>
        <div className="rounded-xl border border-white/[0.08] bg-[#161c25]/70 p-5">
          <dt className="font-mono text-[10px] uppercase tracking-[0.14em] text-[#7b8798]">Inclusion proofs</dt>
          <dd className="mt-2 text-2xl font-semibold text-[#f3f5f8]">
            {r.inclusionProofsVerified}/{r.inclusionProofCount}
          </dd>
          <dd className="mt-1 text-xs text-[#b6c0ce]">Tampered entry rejected: {r.tamperedEntryRejected ? "yes" : "no"}</dd>
        </div>
      </dl>

      <details className="mt-6 rounded-xl border border-white/[0.08] bg-[#090b0e]/60 px-4 py-3">
        <summary className="cursor-pointer select-none font-mono text-xs text-[#b6c0ce] transition-colors hover:text-[#f3f5f8]">
          View the hash-chained ledger entries
        </summary>
        <ol className="mt-3 space-y-2 border-t border-white/[0.06] pt-3">
          {l.entries.map((e) => (
            <li
              key={e.entryHash}
              data-successor-ledger-entry={e.kind}
              className="rounded-lg border border-white/[0.08] bg-[#11151c] p-4"
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="font-mono text-[11px] text-[#2dd4bf]">
                  {String(e.index + 1).padStart(2, "0")} · {e.kind}
                </span>
                <span className="font-mono text-[11px] text-[#7b8798]">entry {short(e.entryHash)}</span>
              </div>
              <p className="mt-1.5 text-xs leading-relaxed text-[#b6c0ce]">{e.summary}</p>
              <p className="mt-1 font-mono text-[10px] text-[#7b8798]">
                prev {short(e.previousEntryHash)} · payload {short(e.payloadSha256)}
              </p>
            </li>
          ))}
        </ol>
      </details>

      <details className="mt-3 rounded-xl border border-white/[0.08] bg-[#090b0e]/60 px-4 py-3">
        <summary className="cursor-pointer select-none font-mono text-xs text-[#b6c0ce] transition-colors hover:text-[#f3f5f8]">
          View Merkle inclusion proofs
        </summary>
        <div className="mt-3 overflow-x-auto border-t border-white/[0.06] pt-3">
          <table className="w-full text-left text-xs">
            <thead className="font-mono text-[10px] uppercase tracking-[0.12em] text-[#7b8798]">
              <tr>
                <th className="py-2 pr-4">Entry</th>
                <th className="py-2 pr-4">Leaf</th>
                <th className="py-2 pr-4">Path length</th>
                <th className="py-2">Verified</th>
              </tr>
            </thead>
            <tbody className="font-mono text-[#b6c0ce]">
              {l.inclusionProofs.map((ip) => (
                <tr key={ip.leafSha256} className="border-t border-white/[0.06]" data-successor-inclusion-proof={ip.index}>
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
          <li>Recompute the successor proof from the merged Foundry modules and compare its SHA-256 digest.</li>
          <li>Re-derive each ledger entry hash from its payload and the previous entry hash, starting from the genesis hash.</li>
          <li>Rebuild the Merkle root from the entry hashes and compare it with the sealed root.</li>
          <li>Check each inclusion proof against the root.</li>
          <li>Edit any entry and confirm the chain rejects it.</li>
        </ol>
        <p className="mt-3 font-mono text-[10px] text-[#7b8798]">
          proof {short(l.proofSha256)} · ledger {short(l.ledgerSha256)}
        </p>
      </details>
    </section>
  );
}

export default SealedLedgerReplayPanel;
