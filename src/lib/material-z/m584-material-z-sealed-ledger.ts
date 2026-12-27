/**
 * M584 - Hash-chained SHA-256 Computational Material Z sealed ledger + Merkle root and inclusion
 * proofs anchored to the canonical upstream roots M380 (ea7dab4b) through M523 (ddf4a79d)
 * (Pass 2, PR 2 of 5, M578-M592 Computational Material Z Constitutive Engine).
 *
 * The ledger seals, in order, the structural-memory snapshots (S_1 after Gen 1, S_2 after Gen 2,
 * S_3 after Gen 3), every live CPU_LIVE construction arm (Gen 1 cold; Gen 2 cold vs S_1-guided;
 * Gen 3 cold vs S_1-guided vs S_2-guided; OOD controls cold / S_1-guided / S_2-guided), the
 * work-hardening stiffness curve K_Z, the OOD non-win preservation record, and the honesty block.
 *
 * Every entry carries payloadSha256, prevEntrySha256 and entrySha256. The Merkle tree covers every
 * ledger entry plus the 7 canonical upstream roots; every leaf has an inclusion proof.
 *
 * Self-contained against origin/main: builds on M583 (same pass) and merged M552/M563/M564 modules;
 * does not import the parallel Pass 1 modules M578-M582.
 *
 * Honesty: Computational Material Z is a computational abstraction only; CPU_LIVE sole live
 * substrate; GPU/TPU NOT_AVAILABLE; Virtual Silicon SIMULATION_ONLY; physical chip NOT_ESTABLISHED.
 */
import {
  buildInclusionProof,
  CANONICAL_UPSTREAM_ROOTS,
  computeMerkleRoot,
  ledgerEntryHash,
  merkleLeafHash,
  verifyInclusionProof,
  type InclusionProof,
  type LedgerEntry,
  type MerkleLeaf,
} from "../successor-machine-proof/m552-sealed-successor-ledger";
import { canonicalSha256, deepFreeze, isRecord, sha256Hex, SHA256_RE } from "../multigen-successor/m563-disjoint-workload-taxonomy";
import {
  auditMaterialZHonesty,
  buildM583Manifest,
  MATERIAL_Z_HONESTY,
  MATERIAL_Z_HONESTY_FOOTER,
  MATERIAL_Z_SCOPE,
  MZ_PASS_2,
  MZ_SEQUENCE,
  type MaterialZHonestyBlock,
} from "./m583-structural-memory-work-hardening";

export const M584_CONTRACT = "aethel.material-z.m584-material-z-sealed-ledger/1" as const;
export const M584_MILESTONE = "M584" as const;
export const M584_PR_POSITION = "Pass 2, PR 2 of 5" as const;
export const M584_NEW_FILES: readonly string[] = Object.freeze([
  "src/lib/material-z/m584-material-z-sealed-ledger.ts",
  "scripts/check-m584-material-z-ledger.ts",
]);

export const MATERIAL_Z_LEDGER_GENESIS_SHA256 = sha256Hex("m584-material-z-sealed-ledger-genesis");

export interface MaterialZLedgerPayload {
  readonly kind: string;
  readonly payload: unknown;
  readonly payloadSha256: string;
}

export interface SealedMaterialZLedger {
  readonly genesisSha256: string;
  readonly entries: readonly LedgerEntry[];
  readonly headSha256: string;
  readonly payloads: readonly MaterialZLedgerPayload[];
}

export function chainMaterialZLedger(payloads: readonly Readonly<{ kind: string; payload: unknown }>[]): SealedMaterialZLedger {
  const entries: LedgerEntry[] = [];
  const stored: MaterialZLedgerPayload[] = [];
  let prev = MATERIAL_Z_LEDGER_GENESIS_SHA256;
  payloads.forEach((p, index) => {
    const payloadSha256 = canonicalSha256(p.payload);
    const entrySha256 = ledgerEntryHash(index, p.kind, payloadSha256, prev);
    entries.push(Object.freeze({ index, kind: p.kind, payloadSha256, prevEntrySha256: prev, entrySha256 }));
    stored.push(Object.freeze({ kind: p.kind, payload: p.payload, payloadSha256 }));
    prev = entrySha256;
  });
  return deepFreeze({
    genesisSha256: MATERIAL_Z_LEDGER_GENESIS_SHA256,
    entries,
    headSha256: prev,
    payloads: stored,
  });
}

export function verifyMaterialZHashChain(ledger: SealedMaterialZLedger): boolean {
  if (ledger.genesisSha256 !== MATERIAL_Z_LEDGER_GENESIS_SHA256) return false;
  if (ledger.entries.length !== ledger.payloads.length || ledger.entries.length === 0) return false;
  let prev = MATERIAL_Z_LEDGER_GENESIS_SHA256;
  for (let i = 0; i < ledger.entries.length; i++) {
    const e = ledger.entries[i];
    const p = ledger.payloads[i];
    if (e.index !== i || e.kind !== p.kind) return false;
    if (e.prevEntrySha256 !== prev) return false;
    if (canonicalSha256(p.payload) !== p.payloadSha256 || p.payloadSha256 !== e.payloadSha256) return false;
    if (ledgerEntryHash(e.index, e.kind, e.payloadSha256, e.prevEntrySha256) !== e.entrySha256) return false;
    prev = e.entrySha256;
  }
  return ledger.headSha256 === prev;
}

export interface UpstreamAnchor {
  readonly milestone: string;
  readonly merkleRootSha256: string;
  readonly canonicalPrefix: string;
  readonly prefixMatched: boolean;
}

export interface MaterialZLineage {
  readonly merkleRootSha256: string;
  readonly leafCount: number;
  readonly leaves: readonly MerkleLeaf[];
  readonly inclusionProofs: readonly InclusionProof[];
  readonly verifiedInclusionProofCount: number;
  readonly allInclusionProofsVerified: boolean;
  readonly allCanonicalPrefixesMatched: boolean;
}

export interface M584Manifest {
  readonly contract: typeof M584_CONTRACT;
  readonly milestone: typeof M584_MILESTONE;
  readonly sequence: typeof MZ_SEQUENCE;
  readonly pass: typeof MZ_PASS_2;
  readonly prPosition: typeof M584_PR_POSITION;
  readonly vertical: "COMPUTE_SILICON_FIRST_VERTICAL";
  readonly materialZScope: typeof MATERIAL_Z_SCOPE;
  readonly m583ManifestSha256: string;
  readonly ledgerEntryKinds: readonly string[];
  readonly ledger: SealedMaterialZLedger;
  readonly hashChainVerified: boolean;
  readonly canonicalUpstreamRoots: readonly UpstreamAnchor[];
  readonly lineage: MaterialZLineage;
  readonly honesty: MaterialZHonestyBlock;
  readonly honestyFooter: string;
  readonly wallClockExcludedFromDigest: true;
  readonly m584ManifestSha256: string;
}

export function materialZLedgerPayloads(): readonly Readonly<{ kind: string; payload: unknown }>[] {
  const m = buildM583Manifest();
  const arm = (id: string): unknown => {
    const hit = m.arms.find((a) => a.armId === id);
    if (hit === undefined) throw new Error("M584: missing arm " + id);
    return hit;
  };
  return [
    {
      kind: "MATERIAL_Z_SCOPE_AND_TAXONOMY_BINDING",
      payload: {
        materialZScope: MATERIAL_Z_SCOPE,
        m563ManifestSha256: m.m563ManifestSha256,
        m564ManifestSha256: m.m564ManifestSha256,
        taxonomyDisjoint: m.taxonomyDisjoint,
        taxonomyMerkleRootSha256: m.taxonomyMerkleRootSha256,
        m583ManifestSha256: m.m583ManifestSha256,
      },
    },
    { kind: "STRUCTURAL_MEMORY_S1_AFTER_GEN_1", payload: m.structuralMemory[0] },
    { kind: "GEN_1_SEED_COLD_START", payload: { substrate: "CPU_LIVE", arm: arm("GEN1_COLD_START") } },
    { kind: "STRUCTURAL_MEMORY_S2_AFTER_GEN_2", payload: m.structuralMemory[1] },
    { kind: "GEN_2_UNSEEN_COLD_VS_S1_GUIDED", payload: { substrate: "CPU_LIVE", coldStart: arm("GEN2_COLD_START"), s1Guided: arm("GEN2_S1_GUIDED") } },
    { kind: "STRUCTURAL_MEMORY_S3_AFTER_GEN_3", payload: m.structuralMemory[2] },
    {
      kind: "GEN_3_DEEP_UNSEEN_COLD_VS_S1_GUIDED_VS_S2_GUIDED",
      payload: { substrate: "CPU_LIVE", coldStart: arm("GEN3_COLD_START"), s1Guided: arm("GEN3_S1_GUIDED"), s2Guided: arm("GEN3_S2_GUIDED") },
    },
    {
      kind: "OOD_NON_WIN_CONTROL",
      payload: { substrate: "CPU_LIVE", coldStart: arm("OOD_COLD_START"), s1Guided: arm("OOD_S1_GUIDED"), s2Guided: arm("OOD_S2_GUIDED"), preservation: m.oodPreservation },
    },
    {
      kind: "WORK_HARDENING_STIFFNESS_CURVE",
      payload: {
        stiffnessDefinition: m.stiffnessDefinition,
        netCostRule: m.netCostRule,
        curve: m.workHardeningCurve,
        gen2StiffnessS1: m.gen2StiffnessS1,
        gen3StiffnessS1: m.gen3StiffnessS1,
        gen3StiffnessS2: m.gen3StiffnessS2,
        gen3SingleRunHonestlyNotPromoted: m.gen3SingleRunHonestlyNotPromoted,
      },
    },
    {
      kind: "FIVE_TERM_CONSERVATION_AND_LOOKUP_CHARGING",
      payload: {
        fiveTermConservationHolds: m.fiveTermConservationHolds,
        lookupChargedOnEveryGuidedArm: m.lookupChargedOnEveryGuidedArm,
        arms: m.arms.map((a) => ({ armId: a.armId, fiveTerm: a.constructionCostFiveTerm, residual: a.fiveTermResidual, breakdownSum: a.breakdownSum, ledgerLookupCost: a.ledgerLookupCost })),
      },
    },
    { kind: "MATERIAL_Z_HONESTY_BLOCK", payload: { honesty: m.honesty, honestyFooter: m.honestyFooter } },
  ];
}

let cachedM584: M584Manifest | null = null;

export function buildM584Manifest(): M584Manifest {
  if (cachedM584 !== null) return cachedM584;
  const payloads = materialZLedgerPayloads();
  const ledger = chainMaterialZLedger(payloads);
  const canonicalUpstreamRoots: readonly UpstreamAnchor[] = Object.freeze(
    CANONICAL_UPSTREAM_ROOTS.map((u) =>
      Object.freeze({
        milestone: u.milestone,
        merkleRootSha256: u.merkleRootSha256,
        canonicalPrefix: u.canonicalPrefix,
        prefixMatched: u.merkleRootSha256.startsWith(u.canonicalPrefix),
      }),
    ),
  );
  const rawLeaves: { leafId: string; milestone: string; kind: "LEDGER_ENTRY" | "UPSTREAM_CANONICAL_ROOT"; anchorSha256: string }[] = [
    ...ledger.entries.map((e) => ({
      leafId: "LEDGER_" + String(e.index) + "_" + e.kind,
      milestone: "M584",
      kind: "LEDGER_ENTRY" as const,
      anchorSha256: e.entrySha256,
    })),
    ...canonicalUpstreamRoots.map((u) => ({
      leafId: u.milestone + "_CANONICAL_ROOT",
      milestone: u.milestone,
      kind: "UPSTREAM_CANONICAL_ROOT" as const,
      anchorSha256: u.merkleRootSha256,
    })),
  ];
  const leaves: readonly MerkleLeaf[] = Object.freeze(
    rawLeaves.map((l) => Object.freeze({ ...l, leafHashSha256: merkleLeafHash(l.leafId, l.anchorSha256) })),
  );
  const merkleRootSha256 = computeMerkleRoot(leaves.map((l) => l.leafHashSha256));
  const inclusionProofs = Object.freeze(leaves.map((_, i) => buildInclusionProof(leaves, i, merkleRootSha256)));
  const verifiedInclusionProofCount = inclusionProofs.filter((p) => verifyInclusionProof(p, merkleRootSha256, leaves.length)).length;
  const body = {
    contract: M584_CONTRACT,
    milestone: M584_MILESTONE,
    sequence: MZ_SEQUENCE,
    pass: MZ_PASS_2,
    prPosition: M584_PR_POSITION,
    vertical: "COMPUTE_SILICON_FIRST_VERTICAL" as const,
    materialZScope: MATERIAL_Z_SCOPE,
    m583ManifestSha256: buildM583Manifest().m583ManifestSha256,
    ledgerEntryKinds: Object.freeze(ledger.entries.map((e) => e.kind)),
    ledger,
    hashChainVerified: verifyMaterialZHashChain(ledger),
    canonicalUpstreamRoots,
    lineage: Object.freeze({
      merkleRootSha256,
      leafCount: leaves.length,
      leaves,
      inclusionProofs,
      verifiedInclusionProofCount,
      allInclusionProofsVerified: verifiedInclusionProofCount === leaves.length,
      allCanonicalPrefixesMatched: canonicalUpstreamRoots.every((r) => r.prefixMatched),
    }),
    honesty: MATERIAL_Z_HONESTY,
    honestyFooter: MATERIAL_Z_HONESTY_FOOTER,
    wallClockExcludedFromDigest: true as const,
  };
  cachedM584 = deepFreeze({ ...body, m584ManifestSha256: canonicalSha256(body) });
  return cachedM584;
}

export function verifyM584Manifest(candidate: unknown): { accepted: boolean; rejectionCodes: readonly string[] } {
  if (!isRecord(candidate)) return { accepted: false, rejectionCodes: ["REJECTED_MALFORMED_MANIFEST"] };
  const codes: string[] = [];
  const { m584ManifestSha256: claimed, ...rest } = candidate;
  if (typeof claimed !== "string" || !SHA256_RE.test(claimed) || claimed !== canonicalSha256(rest)) codes.push("REJECTED_MANIFEST_SEAL_MISMATCH");
  const live = buildM584Manifest();
  if (claimed !== live.m584ManifestSha256) codes.push("REJECTED_LIVE_RECOMPUTATION_MISMATCH");
  codes.push(...auditMaterialZHonesty(candidate.honesty));
  const ledger = candidate.ledger;
  if (!isRecord(ledger) || !Array.isArray(ledger.entries) || !Array.isArray(ledger.payloads)) {
    codes.push("REJECTED_MALFORMED_LEDGER");
  } else if (!verifyMaterialZHashChain(ledger as unknown as SealedMaterialZLedger)) {
    codes.push("REJECTED_HASH_CHAIN");
  }
  const lineage = candidate.lineage;
  if (!isRecord(lineage) || !Array.isArray(lineage.inclusionProofs) || !Array.isArray(lineage.leaves)) {
    codes.push("REJECTED_MALFORMED_LINEAGE");
  } else {
    if (lineage.merkleRootSha256 !== live.lineage.merkleRootSha256) codes.push("REJECTED_MERKLE_ROOT_MISMATCH");
    for (const proof of lineage.inclusionProofs) {
      if (!verifyInclusionProof(proof, live.lineage.merkleRootSha256, live.lineage.leafCount)) {
        codes.push("REJECTED_INCLUSION_PROOF");
        break;
      }
    }
    for (const leaf of lineage.leaves) {
      if (!isRecord(leaf) || typeof leaf.leafId !== "string" || typeof leaf.anchorSha256 !== "string") {
        codes.push("REJECTED_MALFORMED_LEAF");
        break;
      }
      if (leaf.leafHashSha256 !== merkleLeafHash(leaf.leafId, leaf.anchorSha256)) {
        codes.push("REJECTED_TAMPERED_MERKLE_LEAF");
        break;
      }
    }
  }
  return { accepted: codes.length === 0, rejectionCodes: Object.freeze(codes) };
}

export { canonicalSha256 as sha256Json };
