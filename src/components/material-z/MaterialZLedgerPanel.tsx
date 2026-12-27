import { canonicalSha256, deepFreeze, sha256Hex } from "@/lib/successor-machine-proof/m547-workload-and-m0-generator";
import {
  buildMaterialZConstitutiveProof,
  buildMaterialZConstitutiveProofUncached,
  formatFixed,
  formatInt,
  formatReduction,
  formatSignedPercent,
  shortHash,
  type MaterialZConstitutiveProof,
} from "./MaterialZConstitutiveCard";

/**
 * M589 - Computational Material Z Sealed Ledger & Merkle Inclusion Replay Panel.
 * Pass 3, PR 2 of 5 in the M578-M592 Computational Material Z sequence.
 *
 * Progressive-disclosure inspector for outside technical diligence:
 *   - a hash-chained ledger over the X / Y / Z model, CPU_LIVE constitutive stiffness,
 *     structural memory, the single-run and OOD non-wins, the SIMULATION_ONLY
 *     black-energy floor at each scale, the multiscale medium, and the profile boundary;
 *   - a Merkle root with one inclusion proof per entry;
 *   - an independent replay that rebuilds the Material Z proof from scratch, re-derives
 *     the chain and root, checks every inclusion proof, and rejects an edited entry.
 *
 * Self-contained against origin/main (imports only the M588 card and merged M547
 * helpers). Server-safe, no data fetching.
 */

export const M589_MILESTONE = "M589" as const;
export const M589_CONTRACT = "aethel.material-z.m589-ledger-panel/1" as const;
export const MATERIAL_Z_LEDGER_GENESIS_HASH = "0".repeat(64);

export type MaterialZLedgerKind =
  | "XYZ_MODEL_SEALED_COMPUTATIONAL_MATERIAL"
  | "CONSTITUTIVE_STIFFNESS_CPU_LIVE"
  | "TANGENT_STEPS_CPU_LIVE_VERIFIED"
  | "STRUCTURAL_MEMORY_C_CONSTRUCT_REDUCED"
  | "SINGLE_RUN_NON_WIN_PRESERVED"
  | "OOD_CONTROL_NON_WIN_PRESERVED"
  | "BLACK_ENERGY_FLOOR_CELL_SIMULATION_ONLY"
  | "BLACK_ENERGY_FLOOR_CLUSTER_SIMULATION_ONLY"
  | "BLACK_ENERGY_FLOOR_GLOBAL_SIMULATION_ONLY"
  | "MULTISCALE_MEDIUM_REFERENCE_ENVELOPES"
  | "BREAK_EVEN_N_STAR_COMPRESSION_AUDITED"
  | "PROFILE_A_B_C_BOUNDARY_SEALED";

export interface MaterialZLedgerEntry {
  readonly index: number;
  readonly kind: MaterialZLedgerKind;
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

export interface MaterialZReplayResult {
  readonly chainVerified: boolean;
  readonly merkleRootRecomputedMatch: boolean;
  readonly inclusionProofsVerified: number;
  readonly inclusionProofCount: number;
  readonly proofDigestRecomputedMatch: boolean;
  readonly tamperedEntryRejected: boolean;
  readonly reorderedEntriesRejected: boolean;
  readonly droppedEntryRejected: boolean;
  readonly reproduced: boolean;
}

export interface MaterialZLedger {
  readonly contract: typeof M589_CONTRACT;
  readonly milestone: typeof M589_MILESTONE;
  readonly proofSha256: string;
  readonly entries: readonly MaterialZLedgerEntry[];
  readonly ledgerHeadHash: string;
  readonly merkleRootSha256: string;
  readonly inclusionProofs: readonly LedgerInclusionProof[];
  readonly replay: MaterialZReplayResult;
  readonly ledgerSha256: string;
}

export function merkleNode(left: string, right: string): string {
  return sha256Hex("material-z-node:" + left + ":" + right);
}

export function merkleLevels(leaves: readonly string[]): string[][] {
  if (leaves.length === 0) return [[sha256Hex("material-z-empty")]];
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

function entryHashOf(e: Omit<MaterialZLedgerEntry, "entryHash">): string {
  return canonicalSha256({
    index: e.index,
    kind: e.kind,
    summary: e.summary,
    payloadSha256: e.payloadSha256,
    previousEntryHash: e.previousEntryHash,
  });
}

export function verifyLedgerChain(entries: readonly MaterialZLedgerEntry[]): boolean {
  let prev = MATERIAL_Z_LEDGER_GENESIS_HASH;
  for (let i = 0; i < entries.length; i++) {
    const e = entries[i];
    if (e.index !== i || e.previousEntryHash !== prev) return false;
    if (entryHashOf(e) !== e.entryHash) return false;
    prev = e.entryHash;
  }
  return true;
}

interface StepSpec {
  readonly kind: MaterialZLedgerKind;
  readonly summary: string;
  readonly payload: unknown;
}

function scaleKind(scale: string): MaterialZLedgerKind {
  if (scale === "CELL") return "BLACK_ENERGY_FLOOR_CELL_SIMULATION_ONLY";
  if (scale === "CLUSTER") return "BLACK_ENERGY_FLOOR_CLUSTER_SIMULATION_ONLY";
  return "BLACK_ENERGY_FLOOR_GLOBAL_SIMULATION_ONLY";
}

function ledgerSteps(p: MaterialZConstitutiveProof): StepSpec[] {
  const m = p.structuralMemory;
  const k = p.stiffness;
  const steps: StepSpec[] = [
    {
      kind: "XYZ_MODEL_SEALED_COMPUTATIONAL_MATERIAL",
      summary: "X / Y / Z model sealed as " + p.materialScope + "; physical material claim " + String(p.physicalMaterialClaim) + ".",
      payload: p.axes,
    },
    {
      kind: "CONSTITUTIVE_STIFFNESS_CPU_LIVE",
      summary:
        "CPU_LIVE held-out RMSE " + formatFixed(k.heldOutRmse, 4) + " over " + String(k.heldOutProbeCount) +
        " probes; Kendall tau-b " + formatFixed(k.heldOutKendallTauB, 4) + ".",
      payload: { m434: k.sourceM434Sha256, m435: k.sourceM435Sha256 },
    },
    {
      kind: "TANGENT_STEPS_CPU_LIVE_VERIFIED",
      summary:
        "Tangent steps accepted " + String(k.tangentStepsAccepted) + " of " + String(k.tangentStepsProposed) + "; " +
        String(k.tangentStepsRolledBack) + " rolled back and preserved.",
      payload: k.sourceM436Sha256,
    },
    {
      kind: "STRUCTURAL_MEMORY_C_CONSTRUCT_REDUCED",
      summary:
        "Gen-3 unseen C_construct " + formatInt(m.coldCConstruct) + " cold -> " + formatInt(m.gen2GuidedCConstruct) +
        " Gen-2 guided (" + formatReduction(m.coldToGen2GuidedReduction) + "), lookup cost charged.",
      payload: m.sourceProofSha256,
    },
    {
      kind: "SINGLE_RUN_NON_WIN_PRESERVED",
      summary: "N = 1 full-cost advantage " + formatSignedPercent(m.singleRunFullCostAdvantage) + ": " + m.singleRunVerdict + ".",
      payload: { advantage: m.singleRunFullCostAdvantage, verdict: m.singleRunVerdict },
    },
    {
      kind: "OOD_CONTROL_NON_WIN_PRESERVED",
      summary:
        "OOD control full-cost advantage " + formatSignedPercent(m.oodSingleRunAdvantage) + ": " + m.oodVerdict +
        ", preserved " + String(m.oodNonWinPreserved) + ".",
      payload: { advantage: m.oodSingleRunAdvantage, verdict: m.oodVerdict, preserved: m.oodNonWinPreserved },
    },
  ];
  for (const s of p.blackEnergy.scales) {
    steps.push({
      kind: scaleKind(s.scale),
      summary: s.scale + " mean etaBound " + formatFixed(s.meanEtaBound, 4) + "; residual share " + formatFixed(s.meanBlackEnergyResidualShare, 4) + " (SIMULATION_ONLY).",
      payload: s,
    });
  }
  steps.push(
    {
      kind: "MULTISCALE_MEDIUM_REFERENCE_ENVELOPES",
      summary:
        "Multiscale medium across " + String(p.multiscaleMedium.classCount) + " classes against " +
        p.multiscaleMedium.referenceEnvelopeIds.join(", ") + "; liveHardwareMeasured " + String(p.multiscaleMedium.liveHardwareMeasured) + ".",
      payload: p.multiscaleMedium.sourceM522Sha256,
    },
    {
      kind: "BREAK_EVEN_N_STAR_COMPRESSION_AUDITED",
      summary: "Break-even N* " + String(m.coldNStar) + " cold -> " + String(m.gen2GuidedNStar) + " Gen-2 guided.",
      payload: { coldNStar: m.coldNStar, gen2GuidedNStar: m.gen2GuidedNStar },
    },
    {
      kind: "PROFILE_A_B_C_BOUNDARY_SEALED",
      summary: "Profile A CPU_LIVE governs; Profile B SIMULATION_ONLY cannot override the CPU gate; Profile C NOT_ESTABLISHED.",
      payload: p.honestyFooter,
    },
  );
  return steps;
}

function chain(steps: readonly StepSpec[]): MaterialZLedgerEntry[] {
  const entries: MaterialZLedgerEntry[] = [];
  let prev = MATERIAL_Z_LEDGER_GENESIS_HASH;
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

export function buildMaterialZLedgerUncached(): MaterialZLedger {
  const proof = buildMaterialZConstitutiveProof();
  const entries = chain(ledgerSteps(proof));
  const levels = merkleLevels(entries.map((e) => e.entryHash));
  const root = levels[levels.length - 1][0];
  const inclusionProofs: LedgerInclusionProof[] = entries.map((e, index) => {
    const steps = inclusionSteps(levels, index);
    return deepFreeze({ index, leafSha256: e.entryHash, steps, verified: verifyInclusion(e.entryHash, steps, root) });
  });

  const replayProof = buildMaterialZConstitutiveProofUncached();
  const replayEntries = chain(ledgerSteps(replayProof));
  const replayLevels = merkleLevels(replayEntries.map((e) => e.entryHash));
  const replayRoot = replayLevels[replayLevels.length - 1][0];
  const verifiedCount = inclusionProofs.filter((ip) => verifyInclusion(ip.leafSha256, ip.steps, root)).length;
  const tampered = entries.map((e, i) => (i === 4 ? { ...e, summary: e.summary + " " } : e));
  const reordered = [...entries];
  [reordered[3], reordered[5]] = [reordered[5], reordered[3]];
  const dropped = entries.filter((e) => e.kind !== "OOD_CONTROL_NON_WIN_PRESERVED");
  const replayBody = {
    chainVerified: verifyLedgerChain(entries),
    merkleRootRecomputedMatch: replayRoot === root && replayEntries.every((e, i) => e.entryHash === entries[i].entryHash),
    inclusionProofsVerified: verifiedCount,
    inclusionProofCount: inclusionProofs.length,
    proofDigestRecomputedMatch: replayProof.proofSha256 === proof.proofSha256,
    tamperedEntryRejected: verifyLedgerChain(tampered) === false,
    reorderedEntriesRejected: verifyLedgerChain(reordered) === false,
    droppedEntryRejected: verifyLedgerChain(dropped) === false,
  };
  const replay: MaterialZReplayResult = deepFreeze({
    ...replayBody,
    reproduced:
      replayBody.chainVerified &&
      replayBody.merkleRootRecomputedMatch &&
      replayBody.proofDigestRecomputedMatch &&
      replayBody.tamperedEntryRejected &&
      replayBody.reorderedEntriesRejected &&
      replayBody.droppedEntryRejected &&
      verifiedCount === inclusionProofs.length,
  });

  const body = {
    contract: M589_CONTRACT,
    milestone: M589_MILESTONE,
    proofSha256: proof.proofSha256,
    entries,
    ledgerHeadHash: entries[entries.length - 1].entryHash,
    merkleRootSha256: root,
    inclusionProofs,
    replay,
  };
  return deepFreeze({ ...body, ledgerSha256: canonicalSha256(body) });
}

let cachedLedger: MaterialZLedger | null = null;

export function buildMaterialZLedger(): MaterialZLedger {
  if (cachedLedger === null) cachedLedger = buildMaterialZLedgerUncached();
  return cachedLedger;
}

export interface MaterialZLedgerPanelProps {
  readonly ledger?: MaterialZLedger;
}

export function MaterialZLedgerPanel({ ledger }: MaterialZLedgerPanelProps) {
  const l = ledger ?? buildMaterialZLedger();
  const r = l.replay;
  return (
    <section
      aria-label="Computational Material Z sealed ledger and replay"
      data-material-z-ledger-panel={M589_MILESTONE}
      data-material-z-merkle-root={l.merkleRootSha256}
      className="rounded-2xl border border-white/[0.08] bg-[#11151c] p-6 sm:p-8"
    >
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div className="max-w-2xl space-y-2">
          <p className="font-mono text-[11px] uppercase tracking-[0.18em] text-[#2dd4bf]">Sealed ledger · Merkle inclusion · Independent replay</p>
          <h2 className="text-xl font-semibold tracking-tight text-[#f3f5f8] sm:text-2xl">Can an outside reviewer reproduce every Material Z figure?</h2>
          <p className="text-sm leading-relaxed text-[#b6c0ce]">
            Each constitutive measurement is sealed as one entry in a hash-chained ledger, including the single-run and
            out-of-distribution non-wins. A reviewer rebuilds the Material Z proof, walks the chain, rebuilds the Merkle
            root, and checks one inclusion proof per entry. Any edited, reordered, or dropped entry breaks the chain.
          </p>
        </div>
        <span
          data-material-z-replay-verdict={r.reproduced ? "REPRODUCED" : "NOT_REPRODUCED"}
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
          <dt className="font-mono text-[10px] uppercase tracking-[0.14em] text-[#7b8798]">Ledger entries</dt>
          <dd className="mt-2 text-2xl font-semibold text-[#f3f5f8]">{l.entries.length}</dd>
          <dd className="mt-1 text-xs text-[#b6c0ce]">Hash-chained from genesis</dd>
        </div>
        <div className="rounded-xl border border-white/[0.08] bg-[#161c25]/70 p-5">
          <dt className="font-mono text-[10px] uppercase tracking-[0.14em] text-[#7b8798]">Inclusion proofs</dt>
          <dd className="mt-2 text-2xl font-semibold text-[#f3f5f8]">
            {r.inclusionProofsVerified}/{r.inclusionProofCount}
          </dd>
          <dd className="mt-1 text-xs text-[#b6c0ce]">Verified against the sealed root</dd>
        </div>
        <div className="rounded-xl border border-white/[0.08] bg-[#161c25]/70 p-5">
          <dt className="font-mono text-[10px] uppercase tracking-[0.14em] text-[#7b8798]">Tamper probes</dt>
          <dd className="mt-2 text-2xl font-semibold text-[#f3f5f8]">
            {[r.tamperedEntryRejected, r.reorderedEntriesRejected, r.droppedEntryRejected].filter(Boolean).length}/3
          </dd>
          <dd className="mt-1 text-xs text-[#b6c0ce]">Edited, reordered, dropped entry rejected</dd>
        </div>
        <div className="rounded-xl border border-white/[0.08] bg-[#161c25]/70 p-5">
          <dt className="font-mono text-[10px] uppercase tracking-[0.14em] text-[#7b8798]">Merkle root</dt>
          <dd className="mt-2 font-mono text-sm text-[#f3f5f8]">{shortHash(l.merkleRootSha256)}</dd>
          <dd className="mt-1 text-xs text-[#b6c0ce]">Recomputed match: {r.merkleRootRecomputedMatch ? "yes" : "no"}</dd>
        </div>
      </dl>

      <details className="mt-6 rounded-xl border border-white/[0.08] bg-[#090b0e]/60 px-4 py-3" open>
        <summary className="cursor-pointer select-none font-mono text-xs text-[#b6c0ce] transition-colors hover:text-[#f3f5f8]">
          Sealed ledger entries
        </summary>
        <div className="mt-3 overflow-x-auto border-t border-white/[0.06] pt-3">
          <table className="w-full text-left text-xs" data-material-z-ledger-table>
            <thead className="font-mono text-[10px] uppercase tracking-[0.12em] text-[#7b8798]">
              <tr>
                <th className="py-2 pr-4">#</th>
                <th className="py-2 pr-4">Entry</th>
                <th className="py-2 pr-4">Summary</th>
                <th className="py-2">Entry hash</th>
              </tr>
            </thead>
            <tbody className="text-[#b6c0ce]">
              {l.entries.map((e) => (
                <tr key={e.entryHash} className="border-t border-white/[0.06] align-top" data-material-z-ledger-entry={e.kind}>
                  <td className="py-2 pr-4 font-mono text-[#f3f5f8]">{String(e.index + 1).padStart(2, "0")}</td>
                  <td className="py-2 pr-4 font-mono text-[11px]">{e.kind}</td>
                  <td className="py-2 pr-4">{e.summary}</td>
                  <td className="py-2 font-mono">{shortHash(e.entryHash)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </details>

      <details className="mt-3 rounded-xl border border-white/[0.08] bg-[#090b0e]/60 px-4 py-3">
        <summary className="cursor-pointer select-none font-mono text-xs text-[#b6c0ce] transition-colors hover:text-[#f3f5f8]">
          Merkle inclusion proofs
        </summary>
        <div className="mt-3 overflow-x-auto border-t border-white/[0.06] pt-3">
          <table className="w-full text-left text-xs">
            <thead className="font-mono text-[10px] uppercase tracking-[0.12em] text-[#7b8798]">
              <tr>
                <th className="py-2 pr-4">#</th>
                <th className="py-2 pr-4">Leaf</th>
                <th className="py-2 pr-4">Steps</th>
                <th className="py-2">Verified</th>
              </tr>
            </thead>
            <tbody className="font-mono text-[#b6c0ce]">
              {l.inclusionProofs.map((ip) => (
                <tr key={ip.leafSha256} className="border-t border-white/[0.06]" data-material-z-inclusion-proof={ip.index}>
                  <td className="py-2 pr-4 text-[#f3f5f8]">{String(ip.index + 1).padStart(2, "0")}</td>
                  <td className="py-2 pr-4">{shortHash(ip.leafSha256)}</td>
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
          <li>Recompute the Material Z proof from the sealed M434, M435, M436, multi-generation, M513, and M522 sources and compare its SHA-256 digest.</li>
          <li>Re-derive each ledger entry hash from its payload and the previous entry hash, starting from the genesis hash.</li>
          <li>Rebuild the Merkle root from the entry hashes and compare it with the sealed root.</li>
          <li>Check each inclusion proof against the root.</li>
          <li>Edit, reorder, or drop any entry and confirm the chain rejects it.</li>
        </ol>
        <p className="mt-3 font-mono text-[10px] text-[#7b8798]">
          proof {shortHash(l.proofSha256)} · ledger {shortHash(l.ledgerSha256)} · head {shortHash(l.ledgerHeadHash)} · chain verified:{" "}
          {r.chainVerified ? "yes" : "no"}
        </p>
      </details>
    </section>
  );
}

export default MaterialZLedgerPanel;
