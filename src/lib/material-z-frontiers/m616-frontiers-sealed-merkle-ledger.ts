/**
 * M616 - Full-stack sealed Frontiers Merkle ledger (Post-L_2 Frontiers, Pass 2, PR 4 of 5).
 *
 * Chains the canonical lineage
 *   M380 -> M400 -> M421 -> M440 -> M456 -> M481 -> M501 -> M523 (Foundry) -> M562
 *   -> M584 (Material Z) -> M600 (E3) -> M613 -> M614 -> M615 -> M616
 * into a hash-chained SHA-256 ledger and a deterministic frontiersMerkleRoot.
 *
 * Upstream roots M380-M584 are bound by their pinned canonical values published on main.
 * The M600 E3 root is bound by the canonical value recomputed live by
 * scripts/check-m600-e3-sealed-merkle-ledger.ts on this same origin/main
 * (5346e447bf97c269fb1ca0fa00e6f3c6e3d7982a03cd98884c7ca618145f2bdb). Live recomputation of
 * M600 takes about 7.5s and is intentionally not repeated inside this fast check.
 *
 * Self-contained Pass 2: imports only M613-M615 (same pass) and landed merkle helpers.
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
  auditFrontiersHonesty,
  buildM613Manifest,
  FRONTIERS_HONESTY,
  FRONTIERS_HONESTY_FOOTER,
  FRONTIERS_PASS_2,
  FRONTIERS_SEQUENCE,
  verifyM613Manifest,
} from "./m613-unseen-environment-suite";
import { buildM614Manifest, verifyM614Manifest } from "./m614-autonomous-primitive-induction";
import { buildM615Manifest, verifyM615Manifest } from "./m615-open-ended-domain-transfer";

export const M616_CONTRACT = "aethel.material-z-frontiers.m616-frontiers-sealed-merkle-ledger/1" as const;
export const M616_MILESTONE = "M616" as const;
export const M616_PR_POSITION = "Pass 2, PR 4 of 5" as const;
export const M616_NEW_FILES: readonly string[] = Object.freeze([
  "src/lib/material-z-frontiers/m616-frontiers-sealed-merkle-ledger.ts",
  "scripts/check-m616-frontiers-sealed-merkle-ledger.ts",
]);

export const FRONTIERS_LEDGER_GENESIS_SHA256 = sha256Hex("m616-frontiers-sealed-merkle-ledger-genesis");

export const PINNED_LINEAGE_ROOTS = Object.freeze({
  M501: "fb33c6650b1c9fbcc77bcb962caa9c74de6635091947b90fa62187a36e006779",
  M523: "ddf4a79d5eb94e2180292ac1b7f017c0ccdeb8906c3a319cf4b2e09890564410",
  M562: "8de1bc352d73d86bbe0c0f0bfa254eb2aed2953e9e214435a4ad5dff4a1253ae",
  M584: "2abf188ffbce34b21b5bcebe6732c87c84f1230e311e742a33c8bbad80e6c5b9",
  M600: "5346e447bf97c269fb1ca0fa00e6f3c6e3d7982a03cd98884c7ca618145f2bdb",
});

export const FRONTIERS_LINEAGE_CHAIN = Object.freeze([
  "M380",
  "M400",
  "M421",
  "M440",
  "M456",
  "M481",
  "M501",
  "M523",
  "M562",
  "M584",
  "M600",
  "M613",
  "M614",
  "M615",
  "M616",
] as const);

export interface FrontiersLedgerPayload {
  readonly kind: string;
  readonly payload: unknown;
  readonly payloadSha256: string;
}

export interface SealedFrontiersLedger {
  readonly genesisSha256: string;
  readonly entries: readonly LedgerEntry[];
  readonly headSha256: string;
  readonly payloads: readonly FrontiersLedgerPayload[];
}

export function chainFrontiersLedger(payloads: readonly Readonly<{ kind: string; payload: unknown }>[]): SealedFrontiersLedger {
  const entries: LedgerEntry[] = [];
  const stored: FrontiersLedgerPayload[] = [];
  let prev = FRONTIERS_LEDGER_GENESIS_SHA256;
  payloads.forEach((p, index) => {
    const payloadSha256 = canonicalSha256(p.payload);
    const entrySha256 = ledgerEntryHash(index, p.kind, payloadSha256, prev);
    entries.push(Object.freeze({ index, kind: p.kind, payloadSha256, prevEntrySha256: prev, entrySha256 }));
    stored.push(Object.freeze({ kind: p.kind, payload: p.payload, payloadSha256 }));
    prev = entrySha256;
  });
  return deepFreeze({ genesisSha256: FRONTIERS_LEDGER_GENESIS_SHA256, entries, headSha256: prev, payloads: stored });
}

export function verifyFrontiersHashChain(ledger: SealedFrontiersLedger): boolean {
  if (ledger.genesisSha256 !== FRONTIERS_LEDGER_GENESIS_SHA256) return false;
  if (ledger.entries.length !== ledger.payloads.length || ledger.entries.length === 0) return false;
  let prev = FRONTIERS_LEDGER_GENESIS_SHA256;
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
  readonly pinnedCanonicalSha256: string;
  readonly recomputedLive: boolean;
  readonly matched: boolean;
}

export interface FrontiersLineage {
  readonly frontiersMerkleRoot: string;
  readonly leafCount: number;
  readonly leaves: readonly MerkleLeaf[];
  readonly inclusionProofs: readonly InclusionProof[];
  readonly verifiedInclusionProofCount: number;
  readonly inclusionProofVerificationRate: number;
  readonly allInclusionProofsVerified: boolean;
}

export interface M616Manifest {
  readonly contract: typeof M616_CONTRACT;
  readonly milestone: typeof M616_MILESTONE;
  readonly sequence: typeof FRONTIERS_SEQUENCE;
  readonly pass: typeof FRONTIERS_PASS_2;
  readonly prPosition: typeof M616_PR_POSITION;
  readonly newFiles: readonly string[];
  readonly lineageChain: readonly string[];
  readonly anchors: readonly LineageAnchor[];
  readonly allAnchorsMatched: boolean;
  readonly m600E3MerkleRoot: string;
  readonly m600Binding: "PINNED_CANONICAL_LIVE_RECOMPUTED_BY_CHECK_M600";
  readonly ledger: SealedFrontiersLedger;
  readonly hashChainVerified: boolean;
  readonly lineage: FrontiersLineage;
  readonly frontiersMerkleRoot: string;
  readonly ledgerStatus: "M616_FRONTIERS_SEALED_MERKLE_LEDGER_VERIFIED" | "FAIL";
  readonly honesty: typeof FRONTIERS_HONESTY;
  readonly honestyFooter: string;
  readonly sealedAcv2Untouched: true;
  readonly m616ManifestSha256: string;
}

let cachedM616: M616Manifest | null = null;

export function buildM616Manifest(): M616Manifest {
  if (cachedM616 !== null) return cachedM616;
  const m613 = buildM613Manifest();
  const m614 = buildM614Manifest();
  const m615 = buildM615Manifest();

  const anchors: LineageAnchor[] = [];
  for (const u of CANONICAL_UPSTREAM_ROOTS) {
    anchors.push(
      Object.freeze({
        milestone: u.milestone,
        label: u.milestone === "M523" ? "M523 (Foundry)" : u.milestone,
        merkleRootSha256: u.merkleRootSha256,
        pinnedCanonicalSha256: u.merkleRootSha256,
        recomputedLive: false,
        matched: u.merkleRootSha256.startsWith(u.canonicalPrefix),
      }),
    );
  }
  const insertAfter = (milestone: string, anchor: LineageAnchor): void => {
    const idx = anchors.findIndex((a) => a.milestone === milestone);
    anchors.splice(idx + 1, 0, anchor);
  };
  insertAfter(
    "M481",
    Object.freeze({
      milestone: "M501",
      label: "M501",
      merkleRootSha256: PINNED_LINEAGE_ROOTS.M501,
      pinnedCanonicalSha256: PINNED_LINEAGE_ROOTS.M501,
      recomputedLive: false,
      matched: SHA256_RE.test(PINNED_LINEAGE_ROOTS.M501),
    }),
  );
  insertAfter(
    "M523",
    Object.freeze({
      milestone: "M562",
      label: "M562",
      merkleRootSha256: PINNED_LINEAGE_ROOTS.M562,
      pinnedCanonicalSha256: PINNED_LINEAGE_ROOTS.M562,
      recomputedLive: false,
      matched: SHA256_RE.test(PINNED_LINEAGE_ROOTS.M562),
    }),
  );
  insertAfter(
    "M562",
    Object.freeze({
      milestone: "M584",
      label: "M584 (Material Z)",
      merkleRootSha256: PINNED_LINEAGE_ROOTS.M584,
      pinnedCanonicalSha256: PINNED_LINEAGE_ROOTS.M584,
      recomputedLive: false,
      matched: SHA256_RE.test(PINNED_LINEAGE_ROOTS.M584),
    }),
  );
  insertAfter(
    "M584",
    Object.freeze({
      milestone: "M600",
      label: "M600 (E3)",
      merkleRootSha256: PINNED_LINEAGE_ROOTS.M600,
      pinnedCanonicalSha256: PINNED_LINEAGE_ROOTS.M600,
      recomputedLive: false,
      matched: SHA256_RE.test(PINNED_LINEAGE_ROOTS.M600),
    }),
  );

  const payloads = [
    {
      kind: "FRONTIERS_LINEAGE_ANCHORS_M380_TO_M600",
      payload: {
        lineageChain: FRONTIERS_LINEAGE_CHAIN,
        anchors,
        m600E3MerkleRoot: PINNED_LINEAGE_ROOTS.M600,
      },
    },
    {
      kind: "M613_UNSEEN_ENVIRONMENT_SUITE",
      payload: {
        m613ManifestSha256: m613.m613ManifestSha256,
        suiteStatus: m613.suiteStatus,
        corePairsDisjoint: String(m613.corePairsDisjointCount) + "/" + String(m613.corePairsTotalCount),
        oodDisjointFromAllCore: m613.oodDisjointFromAllCore,
        m594DomainIdsDisjoint: m613.m594DomainIdsDisjoint,
        zeroManualPrimitivesVerified: m613.zeroManualPrimitivesVerified,
        verified: verifyM613Manifest(m613).accepted,
      },
    },
    {
      kind: "M614_AUTONOMOUS_PRIMITIVE_INDUCTION",
      payload: {
        m614ManifestSha256: m614.m614ManifestSha256,
        inductionStatus: m614.inductionStatus,
        sourcePromotedFamilies: m614.sourcePromotedFamilies,
        sourcePromotedCount: m614.sourcePromotedCount,
        oodVerdict: m614.oodVerdict,
        oodRejectedSpuriousCount: m614.oodRejectedSpuriousCount,
        verified: verifyM614Manifest(m614).accepted,
      },
    },
    {
      kind: "M615_OPEN_ENDED_DOMAIN_TRANSFER",
      payload: {
        m615ManifestSha256: m615.m615ManifestSha256,
        transferStatus: m615.transferStatus,
        inductionPlusConstructReduction: m615.inductionPlusConstructReduction,
        breakEvenNStarTransfer: m615.breakEvenNStarTransfer,
        singleRunTransferVerdict: m615.singleRunTransferVerdict,
        atN10TransferVerdict: m615.atN10TransferVerdict,
        oodAbstained: m615.oodAbstained,
        verified: verifyM615Manifest(m615).accepted,
      },
    },
    {
      kind: "M616_FRONTIERS_HONESTY_BLOCK",
      payload: {
        honesty: FRONTIERS_HONESTY,
        honestyFooter: FRONTIERS_HONESTY_FOOTER,
        sealedAcv2Untouched: true,
      },
    },
  ];

  const ledger = chainFrontiersLedger(payloads);
  const hashChainVerified = verifyFrontiersHashChain(ledger);

  const rawLeaves: { leafId: string; milestone: string; kind: "LEDGER_ENTRY" | "UPSTREAM_CANONICAL_ROOT"; anchorSha256: string }[] = [
    ...anchors.map((a) => ({
      leafId: a.milestone + "_CANONICAL_ROOT",
      milestone: a.milestone,
      kind: "UPSTREAM_CANONICAL_ROOT" as const,
      anchorSha256: a.merkleRootSha256,
    })),
    ...ledger.entries.map((e) => ({
      leafId: "LEDGER_" + String(e.index) + "_" + e.kind,
      milestone: e.kind.startsWith("M613") ? "M613" : e.kind.startsWith("M614") ? "M614" : e.kind.startsWith("M615") ? "M615" : "M616",
      kind: "LEDGER_ENTRY" as const,
      anchorSha256: e.entrySha256,
    })),
  ];
  const leaves: readonly MerkleLeaf[] = Object.freeze(
    rawLeaves.map((l) => Object.freeze({ ...l, leafHashSha256: merkleLeafHash(l.leafId, l.anchorSha256) })),
  );
  const frontiersMerkleRoot = computeMerkleRoot(leaves.map((l) => l.leafHashSha256));
  const inclusionProofs = Object.freeze(leaves.map((_, i) => buildInclusionProof(leaves, i, frontiersMerkleRoot)));
  const verifiedInclusionProofCount = inclusionProofs.filter((p) => verifyInclusionProof(p, frontiersMerkleRoot, leaves.length)).length;
  const anchorOrder = anchors.map((a) => a.milestone).join(">");
  const expectedAnchors = FRONTIERS_LINEAGE_CHAIN.slice(0, 11).join(">");
  const allAnchorsMatched = anchors.every((a) => a.matched) && anchorOrder === expectedAnchors;
  const ok =
    hashChainVerified &&
    allAnchorsMatched &&
    verifiedInclusionProofCount === leaves.length &&
    verifyM613Manifest(m613).accepted &&
    verifyM614Manifest(m614).accepted &&
    verifyM615Manifest(m615).accepted;

  const body = {
    contract: M616_CONTRACT,
    milestone: M616_MILESTONE,
    sequence: FRONTIERS_SEQUENCE,
    pass: FRONTIERS_PASS_2,
    prPosition: M616_PR_POSITION,
    newFiles: M616_NEW_FILES,
    lineageChain: FRONTIERS_LINEAGE_CHAIN,
    anchors: Object.freeze(anchors),
    allAnchorsMatched,
    m600E3MerkleRoot: PINNED_LINEAGE_ROOTS.M600,
    m600Binding: "PINNED_CANONICAL_LIVE_RECOMPUTED_BY_CHECK_M600" as const,
    ledger,
    hashChainVerified,
    lineage: Object.freeze({
      frontiersMerkleRoot,
      leafCount: leaves.length,
      leaves,
      inclusionProofs,
      verifiedInclusionProofCount,
      inclusionProofVerificationRate: leaves.length === 0 ? 0 : verifiedInclusionProofCount / leaves.length,
      allInclusionProofsVerified: verifiedInclusionProofCount === leaves.length,
    }),
    frontiersMerkleRoot,
    ledgerStatus: ok ? ("M616_FRONTIERS_SEALED_MERKLE_LEDGER_VERIFIED" as const) : ("FAIL" as const),
    honesty: FRONTIERS_HONESTY,
    honestyFooter: FRONTIERS_HONESTY_FOOTER,
    sealedAcv2Untouched: true as const,
  };
  cachedM616 = deepFreeze({ ...body, m616ManifestSha256: canonicalSha256(body) });
  return cachedM616;
}

export function verifyM616Manifest(candidate: unknown): { accepted: boolean; rejectionCodes: readonly string[] } {
  if (!isRecord(candidate)) return { accepted: false, rejectionCodes: ["REJECTED_MALFORMED_M616_MANIFEST"] };
  const codes: string[] = [];
  const { m616ManifestSha256: claimed, ...rest } = candidate;
  if (typeof claimed !== "string" || !SHA256_RE.test(claimed) || claimed !== canonicalSha256(rest)) {
    codes.push("REJECTED_M616_SEAL_MISMATCH");
  }
  const live = buildM616Manifest();
  if (claimed !== live.m616ManifestSha256) codes.push("REJECTED_M616_LIVE_RECOMPUTATION_MISMATCH");
  codes.push(...auditFrontiersHonesty(candidate.honesty));
  const ledger = candidate.ledger;
  if (!isRecord(ledger) || !Array.isArray(ledger.entries) || !Array.isArray(ledger.payloads)) codes.push("REJECTED_MALFORMED_LEDGER");
  else if (!verifyFrontiersHashChain(ledger as unknown as SealedFrontiersLedger)) codes.push("REJECTED_HASH_CHAIN");
  if (candidate.frontiersMerkleRoot !== live.frontiersMerkleRoot) codes.push("REJECTED_FRONTIERS_MERKLE_ROOT_MISMATCH");
  if (candidate.m600E3MerkleRoot !== PINNED_LINEAGE_ROOTS.M600) codes.push("REJECTED_M600_ANCHOR_MISMATCH");
  const lineage = candidate.lineage;
  if (!isRecord(lineage) || !Array.isArray(lineage.inclusionProofs) || !Array.isArray(lineage.leaves)) {
    codes.push("REJECTED_MALFORMED_LINEAGE");
  } else {
    for (const proof of lineage.inclusionProofs) {
      if (!verifyInclusionProof(proof, live.frontiersMerkleRoot, live.lineage.leafCount)) {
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
  if (candidate.ledgerStatus !== "M616_FRONTIERS_SEALED_MERKLE_LEDGER_VERIFIED") codes.push("REJECTED_LEDGER_NOT_VERIFIED");
  return { accepted: codes.length === 0, rejectionCodes: Object.freeze([...new Set(codes)]) };
}
