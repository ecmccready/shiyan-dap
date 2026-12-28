/**
 * M600 - Full-stack sealed E3 Merkle lineage ledger (Pass 2, PR 3 of 5, M598-M602).
 *
 * Chains the canonical lineage
 *   M380 -> M400 -> M421 -> M440 -> M456 -> M481 -> M501 -> M523 (Foundry) -> M562 -> M584 (Material Z)
 *   -> M598 (Endogenous L_0 -> L_2) -> M599 (Multiscale) -> M600 (E3 Sum)
 * into a hash-chained SHA-256 ledger and a deterministic Merkle root (e3MerkleRoot). Every leaf
 * (ledger entries plus canonical upstream roots) carries an inclusion proof, and 100% of inclusion
 * proofs are verified. The M501 continuity root and the M523 Foundry root are bound by their pinned
 * canonical values (published on main; live recomputation of those two upstream auditors takes
 * minutes and is outside this fast check), while the M562 and M584 roots are recomputed live and
 * compared with their pinned canonical values.
 *
 * Self-contained against origin/main plus M598-M599 (same pass). Does not import Pass 1 or Pass 3
 * E3 modules.
 *
 * Honesty: CPU_LIVE sole live substrate; Virtual Silicon SIMULATION_ONLY; physical chip
 * NOT_ESTABLISHED; sealed ACV-2 / AC-2 untouched; acquisition gate LOCKED (0 of 5).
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
import { buildM562Manifest } from "../successor-machine-proof/m562-unseen-successor-convergence";
import { canonicalSha256, deepFreeze, isRecord, sha256Hex, SHA256_RE } from "../multigen-successor/m563-disjoint-workload-taxonomy";
import { buildM584Manifest, verifyM584Manifest } from "../material-z/m584-material-z-sealed-ledger";
import {
  auditE3Honesty,
  buildM598Manifest,
  E3_HONESTY,
  E3_HONESTY_FOOTER,
  E3_PASS_2,
  E3_SEQUENCE,
  verifyM598Manifest,
  type E3HonestyBlock,
} from "./m598-endogenous-learning-architecture";
import { buildM599Manifest, verifyM599Manifest } from "./m599-e3-multiscale-value-projection";

export const M600_CONTRACT = "aethel.material-z-e3.m600-e3-sealed-merkle-ledger/1" as const;
export const M600_MILESTONE = "M600" as const;
export const M600_PR_POSITION = "Pass 2, PR 3 of 5" as const;
export const M600_NEW_FILES: readonly string[] = Object.freeze([
  "src/lib/material-z-e3/m600-e3-sealed-merkle-ledger.ts",
  "scripts/check-m600-e3-sealed-merkle-ledger.ts",
]);

export const E3_LEDGER_GENESIS_SHA256 = sha256Hex("m600-e3-sealed-merkle-ledger-genesis");

export const PINNED_LINEAGE_ROOTS = Object.freeze({
  M501: "fb33c6650b1c9fbcc77bcb962caa9c74de6635091947b90fa62187a36e006779",
  M523: "ddf4a79d5eb94e2180292ac1b7f017c0ccdeb8906c3a319cf4b2e09890564410",
  M562: "8de1bc352d73d86bbe0c0f0bfa254eb2aed2953e9e214435a4ad5dff4a1253ae",
  M584: "2abf188ffbce34b21b5bcebe6732c87c84f1230e311e742a33c8bbad80e6c5b9",
});

export interface E3LedgerPayload {
  readonly kind: string;
  readonly payload: unknown;
  readonly payloadSha256: string;
}

export interface SealedE3Ledger {
  readonly genesisSha256: string;
  readonly entries: readonly LedgerEntry[];
  readonly headSha256: string;
  readonly payloads: readonly E3LedgerPayload[];
}

export function chainE3Ledger(payloads: readonly Readonly<{ kind: string; payload: unknown }>[]): SealedE3Ledger {
  const entries: LedgerEntry[] = [];
  const stored: E3LedgerPayload[] = [];
  let prev = E3_LEDGER_GENESIS_SHA256;
  payloads.forEach((p, index) => {
    const payloadSha256 = canonicalSha256(p.payload);
    const entrySha256 = ledgerEntryHash(index, p.kind, payloadSha256, prev);
    entries.push(Object.freeze({ index, kind: p.kind, payloadSha256, prevEntrySha256: prev, entrySha256 }));
    stored.push(Object.freeze({ kind: p.kind, payload: p.payload, payloadSha256 }));
    prev = entrySha256;
  });
  return deepFreeze({ genesisSha256: E3_LEDGER_GENESIS_SHA256, entries, headSha256: prev, payloads: stored });
}

export function verifyE3HashChain(ledger: SealedE3Ledger): boolean {
  if (ledger.genesisSha256 !== E3_LEDGER_GENESIS_SHA256) return false;
  if (ledger.entries.length !== ledger.payloads.length || ledger.entries.length === 0) return false;
  let prev = E3_LEDGER_GENESIS_SHA256;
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

export interface LineageAnchor {
  readonly milestone: string;
  readonly label: string;
  readonly merkleRootSha256: string;
  readonly pinnedCanonicalSha256: string | null;
  readonly recomputedLive: boolean;
  readonly matched: boolean;
}

export interface E3Lineage {
  readonly e3MerkleRoot: string;
  readonly leafCount: number;
  readonly leaves: readonly MerkleLeaf[];
  readonly inclusionProofs: readonly InclusionProof[];
  readonly verifiedInclusionProofCount: number;
  readonly inclusionProofVerificationRate: number;
  readonly allInclusionProofsVerified: boolean;
}

export interface M600Manifest {
  readonly contract: typeof M600_CONTRACT;
  readonly milestone: typeof M600_MILESTONE;
  readonly sequence: typeof E3_SEQUENCE;
  readonly pass: typeof E3_PASS_2;
  readonly prPosition: typeof M600_PR_POSITION;
  readonly vertical: "COMPUTE_SILICON_FIRST_VERTICAL";
  readonly newFiles: readonly string[];
  readonly lineageChain: readonly string[];
  readonly anchors: readonly LineageAnchor[];
  readonly allAnchorsMatched: boolean;
  readonly ledgerEntryKinds: readonly string[];
  readonly ledger: SealedE3Ledger;
  readonly hashChainVerified: boolean;
  readonly lineage: E3Lineage;
  readonly e3MerkleRoot: string;
  readonly ledgerStatus: "E3_SEALED_MERKLE_LEDGER_VERIFIED" | "FAIL";
  readonly honesty: E3HonestyBlock;
  readonly honestyFooter: string;
  readonly sealedAcv2Untouched: true;
  readonly wallClockExcludedFromDigest: true;
  readonly m600ManifestSha256: string;
}

export const E3_LINEAGE_CHAIN = Object.freeze([
  "M380", "M400", "M421", "M440", "M456", "M481", "M501", "M523", "M562", "M584", "M598", "M599", "M600",
] as const);

let cachedM600: M600Manifest | null = null;

export function buildM600Manifest(): M600Manifest {
  if (cachedM600 !== null) return cachedM600;
  const m598 = buildM598Manifest();
  const m599 = buildM599Manifest();
  const m584 = buildM584Manifest();
  const m562 = buildM562Manifest();

  const anchors: LineageAnchor[] = [];
  for (const u of CANONICAL_UPSTREAM_ROOTS) {
    anchors.push(Object.freeze({
      milestone: u.milestone,
      label: u.milestone === "M523" ? "M523 (Foundry)" : u.milestone,
      merkleRootSha256: u.merkleRootSha256,
      pinnedCanonicalSha256: u.merkleRootSha256,
      recomputedLive: false,
      matched: u.merkleRootSha256.startsWith(u.canonicalPrefix),
    }));
  }
  const insertAfter = (milestone: string, anchor: LineageAnchor): void => {
    const idx = anchors.findIndex((a) => a.milestone === milestone);
    anchors.splice(idx + 1, 0, anchor);
  };
  insertAfter("M481", Object.freeze({
    milestone: "M501",
    label: "M501",
    merkleRootSha256: PINNED_LINEAGE_ROOTS.M501,
    pinnedCanonicalSha256: PINNED_LINEAGE_ROOTS.M501,
    recomputedLive: false,
    matched: SHA256_RE.test(PINNED_LINEAGE_ROOTS.M501),
  }));
  const m523Anchor = anchors.find((a) => a.milestone === "M523");
  if (m523Anchor !== undefined) {
    const idx = anchors.indexOf(m523Anchor);
    anchors[idx] = Object.freeze({ ...m523Anchor, pinnedCanonicalSha256: PINNED_LINEAGE_ROOTS.M523, recomputedLive: false, matched: m523Anchor.merkleRootSha256 === PINNED_LINEAGE_ROOTS.M523 && m523Anchor.matched });
  }
  insertAfter("M523", Object.freeze({
    milestone: "M562",
    label: "M562",
    merkleRootSha256: m562.merkleRootSha256,
    pinnedCanonicalSha256: PINNED_LINEAGE_ROOTS.M562,
    recomputedLive: true,
    matched: m562.merkleRootSha256 === PINNED_LINEAGE_ROOTS.M562,
  }));
  insertAfter("M562", Object.freeze({
    milestone: "M584",
    label: "M584 (Material Z)",
    merkleRootSha256: m584.lineage.merkleRootSha256,
    pinnedCanonicalSha256: PINNED_LINEAGE_ROOTS.M584,
    recomputedLive: true,
    matched: m584.lineage.merkleRootSha256 === PINNED_LINEAGE_ROOTS.M584 && verifyM584Manifest(m584).accepted,
  }));

  const payloads = [
    {
      kind: "E3_LINEAGE_ANCHORS_M380_TO_M584",
      payload: { lineageChain: E3_LINEAGE_CHAIN, anchors },
    },
    {
      kind: "M598_ENDOGENOUS_LEARNING_ARCHITECTURE_L0_TO_L2",
      payload: {
        substrate: "CPU_LIVE",
        m598ManifestSha256: m598.m598ManifestSha256,
        verdict: m598.verdict,
        cConstructL0: m598.l0.cConstruct,
        cConstructL1: m598.l1.cConstruct,
        cConstructL2: m598.l2.cConstruct,
        cMetaConstruct: m598.metaConstruction.cMetaConstruct,
        nStarMeta: m598.nStarMeta,
        n1Verdict: m598.horizonN1.verdict,
        n10Verdict: m598.horizonN10.verdict,
        bothBadCandidatesRolledBackToL1: m598.bothBadCandidatesRolledBackToL1,
        verified: verifyM598Manifest(m598).accepted,
      },
    },
    {
      kind: "M599_MULTISCALE_VALUE_PROJECTION",
      payload: {
        mode: m599.mode,
        evidenceOnly: m599.evidenceOnly,
        canOverrideCpuGate: m599.canOverrideCpuGate,
        liveHardwareMeasured: m599.liveHardwareMeasured,
        m599ManifestSha256: m599.m599ManifestSha256,
        projectionStatus: m599.projectionStatus,
        etaBoundMonotoneAcrossScales: m599.etaBoundMonotoneAcrossScales,
        freeLunchRejected: m599.freeLunchRejectedCount + "/" + m599.freeLunchProbeCount,
        verified: verifyM599Manifest(m599).accepted,
      },
    },
    {
      kind: "M600_E3_SUM_HONESTY_BLOCK",
      payload: {
        honesty: E3_HONESTY,
        honestyFooter: E3_HONESTY_FOOTER,
        sealedAcv2Untouched: true,
        ac2Status: "SEALED_ACV2_AC2_UNTOUCHED_NOT_REINTERPRETED",
      },
    },
  ];
  const ledger = chainE3Ledger(payloads);
  const hashChainVerified = verifyE3HashChain(ledger);

  const rawLeaves: { leafId: string; milestone: string; kind: "LEDGER_ENTRY" | "UPSTREAM_CANONICAL_ROOT"; anchorSha256: string }[] = [
    ...anchors.map((a) => ({
      leafId: a.milestone + "_CANONICAL_ROOT",
      milestone: a.milestone,
      kind: "UPSTREAM_CANONICAL_ROOT" as const,
      anchorSha256: a.merkleRootSha256,
    })),
    ...ledger.entries.map((e) => ({
      leafId: "LEDGER_" + String(e.index) + "_" + e.kind,
      milestone: "M600",
      kind: "LEDGER_ENTRY" as const,
      anchorSha256: e.entrySha256,
    })),
  ];
  const leaves: readonly MerkleLeaf[] = Object.freeze(rawLeaves.map((l) => Object.freeze({ ...l, leafHashSha256: merkleLeafHash(l.leafId, l.anchorSha256) })));
  const e3MerkleRoot = computeMerkleRoot(leaves.map((l) => l.leafHashSha256));
  const inclusionProofs = Object.freeze(leaves.map((_, i) => buildInclusionProof(leaves, i, e3MerkleRoot)));
  const verifiedInclusionProofCount = inclusionProofs.filter((p) => verifyInclusionProof(p, e3MerkleRoot, leaves.length)).length;
  const allAnchorsMatched = anchors.every((a) => a.matched) && anchors.map((a) => a.milestone).join(">") === E3_LINEAGE_CHAIN.slice(0, 10).join(">");
  const ok = hashChainVerified && allAnchorsMatched && verifiedInclusionProofCount === leaves.length && verifyM598Manifest(m598).accepted && verifyM599Manifest(m599).accepted;

  const body = {
    contract: M600_CONTRACT,
    milestone: M600_MILESTONE,
    sequence: E3_SEQUENCE,
    pass: E3_PASS_2,
    prPosition: M600_PR_POSITION,
    vertical: "COMPUTE_SILICON_FIRST_VERTICAL" as const,
    newFiles: M600_NEW_FILES,
    lineageChain: E3_LINEAGE_CHAIN,
    anchors: Object.freeze(anchors),
    allAnchorsMatched,
    ledgerEntryKinds: Object.freeze(ledger.entries.map((e) => e.kind)),
    ledger,
    hashChainVerified,
    lineage: Object.freeze({
      e3MerkleRoot,
      leafCount: leaves.length,
      leaves,
      inclusionProofs,
      verifiedInclusionProofCount,
      inclusionProofVerificationRate: leaves.length === 0 ? 0 : verifiedInclusionProofCount / leaves.length,
      allInclusionProofsVerified: verifiedInclusionProofCount === leaves.length,
    }),
    e3MerkleRoot,
    ledgerStatus: ok ? ("E3_SEALED_MERKLE_LEDGER_VERIFIED" as const) : ("FAIL" as const),
    honesty: E3_HONESTY,
    honestyFooter: E3_HONESTY_FOOTER,
    sealedAcv2Untouched: true as const,
    wallClockExcludedFromDigest: true as const,
  };
  cachedM600 = deepFreeze({ ...body, m600ManifestSha256: canonicalSha256(body) });
  return cachedM600;
}

export function verifyM600Manifest(candidate: unknown): { accepted: boolean; rejectionCodes: readonly string[] } {
  if (!isRecord(candidate)) return { accepted: false, rejectionCodes: ["REJECTED_MALFORMED_MANIFEST"] };
  const codes: string[] = [];
  const { m600ManifestSha256: claimed, ...rest } = candidate;
  if (typeof claimed !== "string" || !SHA256_RE.test(claimed) || claimed !== canonicalSha256(rest)) codes.push("REJECTED_MANIFEST_SEAL_MISMATCH");
  const live = buildM600Manifest();
  if (claimed !== live.m600ManifestSha256) codes.push("REJECTED_LIVE_RECOMPUTATION_MISMATCH");
  codes.push(...auditE3Honesty(candidate.honesty));
  const ledger = candidate.ledger;
  if (!isRecord(ledger) || !Array.isArray(ledger.entries) || !Array.isArray(ledger.payloads)) codes.push("REJECTED_MALFORMED_LEDGER");
  else if (!verifyE3HashChain(ledger as unknown as SealedE3Ledger)) codes.push("REJECTED_HASH_CHAIN");
  if (candidate.e3MerkleRoot !== live.e3MerkleRoot) codes.push("REJECTED_E3_MERKLE_ROOT_MISMATCH");
  const lineage = candidate.lineage;
  if (!isRecord(lineage) || !Array.isArray(lineage.inclusionProofs) || !Array.isArray(lineage.leaves)) codes.push("REJECTED_MALFORMED_LINEAGE");
  else {
    for (const proof of lineage.inclusionProofs) {
      if (!verifyInclusionProof(proof, live.e3MerkleRoot, live.lineage.leafCount)) {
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
  if (candidate.ledgerStatus !== "E3_SEALED_MERKLE_LEDGER_VERIFIED") codes.push("REJECTED_LEDGER_NOT_VERIFIED");
  return { accepted: codes.length === 0, rejectionCodes: Object.freeze([...new Set(codes)]) };
}
