/**
 * M632 - Full-Stack Sealed Enterprise Merkle Ledger (Enterprise Runtime, Pass 2, PR 4 of 5).
 *
 * Chains the canonical lineage
 *   M380 -> M400 -> M421 -> M440 -> M456 -> M481 -> M501 -> M523 (Foundry) -> M562
 *   -> M584 (Material Z) -> M600 (E3) -> M616 (Frontiers) -> M629 -> M630 -> M631 -> M632
 * into a hash-chained SHA-256 ledger and a deterministic enterpriseMerkleRoot, with an inclusion
 * proof verified for every leaf.
 *
 * The M616 Frontiers ledger is recomputed live (fast) and its frontiersMerkleRoot must equal the
 * pinned canonical afd80139...; the M600 E3 root is bound by the pinned canonical 5346e447...
 * published through M616 on main.
 *
 * Self-contained Pass 2 module: imports only M629-M631 (same pass) and landed helpers.
 */
import {
  buildInclusionProof,
  computeMerkleRoot,
  ledgerEntryHash,
  merkleLeafHash,
  verifyInclusionProof,
  type InclusionProof,
  type LedgerEntry,
  type MerkleLeaf,
} from "../successor-machine-proof/m552-sealed-successor-ledger";
import { canonicalSha256, deepFreeze, isRecord, sha256Hex, SHA256_RE } from "../multigen-successor/m563-disjoint-workload-taxonomy";
import { buildM616Manifest, verifyM616Manifest } from "../material-z-frontiers/m616-frontiers-sealed-merkle-ledger";
import {
  auditEnterpriseHonesty,
  buildM629Manifest,
  ENTERPRISE_HONESTY,
  ENTERPRISE_HONESTY_FOOTER,
  ENTERPRISE_PASS_2,
  ENTERPRISE_SEQUENCE,
  verifyM629Manifest,
  type EnterpriseHonestyBlock,
} from "./m629-autonomous-agent-runtime-loop";
import { buildM630Manifest, verifyM630Manifest } from "./m630-blackwell-challenge-multiscale-envelope";
import { buildM631Manifest, verifyM631Manifest } from "./m631-independent-benchmark-runner-suite";

export const M632_CONTRACT = "aethel.enterprise-runtime.m632-enterprise-sealed-merkle-ledger/1" as const;
export const M632_MILESTONE = "M632" as const;
export const M632_PR_POSITION = "Pass 2, PR 4 of 5" as const;
export const M632_NEW_FILES: readonly string[] = Object.freeze([
  "src/lib/enterprise-runtime/m632-enterprise-sealed-merkle-ledger.ts",
  "scripts/check-m632-enterprise-sealed-merkle-ledger.ts",
]);

export const ENTERPRISE_LEDGER_GENESIS_SHA256 = sha256Hex("m632-enterprise-sealed-merkle-ledger-genesis");

export const PINNED_M600_E3_MERKLE_ROOT = "5346e447bf97c269fb1ca0fa00e6f3c6e3d7982a03cd98884c7ca618145f2bdb";
export const PINNED_M616_FRONTIERS_MERKLE_ROOT = "afd801395b84195fc28a54ea8a26ea1ccac1331df747475803ea77e513afc1fe";

export const ENTERPRISE_LINEAGE_CHAIN = Object.freeze([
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
  "M616",
  "M629",
  "M630",
  "M631",
  "M632",
] as const);

export interface EnterpriseLedgerPayload {
  readonly kind: string;
  readonly payload: unknown;
  readonly payloadSha256: string;
}

export interface SealedEnterpriseLedger {
  readonly genesisSha256: string;
  readonly entries: readonly LedgerEntry[];
  readonly headSha256: string;
  readonly payloads: readonly EnterpriseLedgerPayload[];
}

export function chainEnterpriseLedger(payloads: readonly Readonly<{ kind: string; payload: unknown }>[]): SealedEnterpriseLedger {
  const entries: LedgerEntry[] = [];
  const stored: EnterpriseLedgerPayload[] = [];
  let prev = ENTERPRISE_LEDGER_GENESIS_SHA256;
  payloads.forEach((p, index) => {
    const payloadSha256 = canonicalSha256(p.payload);
    const entrySha256 = ledgerEntryHash(index, p.kind, payloadSha256, prev);
    entries.push(Object.freeze({ index, kind: p.kind, payloadSha256, prevEntrySha256: prev, entrySha256 }));
    stored.push(Object.freeze({ kind: p.kind, payload: p.payload, payloadSha256 }));
    prev = entrySha256;
  });
  return deepFreeze({ genesisSha256: ENTERPRISE_LEDGER_GENESIS_SHA256, entries, headSha256: prev, payloads: stored });
}

export function verifyEnterpriseHashChain(ledger: SealedEnterpriseLedger): boolean {
  if (ledger.genesisSha256 !== ENTERPRISE_LEDGER_GENESIS_SHA256) return false;
  if (ledger.entries.length !== ledger.payloads.length || ledger.entries.length === 0) return false;
  let prev = ENTERPRISE_LEDGER_GENESIS_SHA256;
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

export interface EnterpriseAnchor {
  readonly milestone: string;
  readonly label: string;
  readonly merkleRootSha256: string;
  readonly pinnedCanonicalSha256: string;
  readonly recomputedLive: boolean;
  readonly matched: boolean;
}

export interface M632Manifest {
  readonly contract: typeof M632_CONTRACT;
  readonly milestone: typeof M632_MILESTONE;
  readonly sequence: typeof ENTERPRISE_SEQUENCE;
  readonly pass: typeof ENTERPRISE_PASS_2;
  readonly prPosition: typeof M632_PR_POSITION;
  readonly newFiles: readonly string[];
  readonly lineageChain: readonly string[];
  readonly anchors: readonly EnterpriseAnchor[];
  readonly allAnchorsMatched: boolean;
  readonly m600E3MerkleRoot: string;
  readonly m616FrontiersMerkleRoot: string;
  readonly m616RecomputedLive: true;
  readonly ledger: SealedEnterpriseLedger;
  readonly hashChainVerified: boolean;
  readonly leaves: readonly MerkleLeaf[];
  readonly leafCount: number;
  readonly inclusionProofs: readonly InclusionProof[];
  readonly verifiedInclusionProofCount: number;
  readonly allInclusionProofsVerified: boolean;
  readonly enterpriseMerkleRoot: string;
  readonly ledgerStatus: "M632_ENTERPRISE_SEALED_MERKLE_LEDGER_VERIFIED" | "FAIL";
  readonly honesty: EnterpriseHonestyBlock;
  readonly honestyFooter: string;
  readonly sealedAcv2Untouched: true;
  readonly m632ManifestSha256: string;
}

let cachedM632: M632Manifest | null = null;

export function buildM632Manifest(): M632Manifest {
  if (cachedM632 !== null) return cachedM632;
  const m616 = buildM616Manifest();
  const m616Ok = verifyM616Manifest(m616).accepted;
  const m629 = buildM629Manifest();
  const m630 = buildM630Manifest();
  const m631 = buildM631Manifest();

  const anchors: EnterpriseAnchor[] = m616.anchors.map((a) =>
    Object.freeze({
      milestone: a.milestone,
      label: a.label,
      merkleRootSha256: a.merkleRootSha256,
      pinnedCanonicalSha256: a.pinnedCanonicalSha256,
      recomputedLive: a.recomputedLive,
      matched: a.matched,
    }),
  );
  anchors.push(
    Object.freeze({
      milestone: "M616",
      label: "M616 (Frontiers)",
      merkleRootSha256: m616.frontiersMerkleRoot,
      pinnedCanonicalSha256: PINNED_M616_FRONTIERS_MERKLE_ROOT,
      recomputedLive: true,
      matched: m616.frontiersMerkleRoot === PINNED_M616_FRONTIERS_MERKLE_ROOT && m616Ok,
    }),
  );
  const m600 = anchors.find((a) => a.milestone === "M600");
  const anchorOrder = anchors.map((a) => a.milestone).join(">");
  const expectedAnchors = ENTERPRISE_LINEAGE_CHAIN.slice(0, 12).join(">");
  const allAnchorsMatched = anchors.every((a) => a.matched) && anchorOrder === expectedAnchors && m600?.merkleRootSha256 === PINNED_M600_E3_MERKLE_ROOT;

  const payloads = [
    {
      kind: "ENTERPRISE_LINEAGE_ANCHORS_M380_TO_M616",
      payload: { lineageChain: ENTERPRISE_LINEAGE_CHAIN, anchors, m600E3MerkleRoot: PINNED_M600_E3_MERKLE_ROOT, m616FrontiersMerkleRoot: m616.frontiersMerkleRoot },
    },
    {
      kind: "M629_AUTONOMOUS_AGENT_RUNTIME_LOOP",
      payload: {
        m629ManifestSha256: m629.m629ManifestSha256,
        runtimeStatus: m629.runtimeStatus,
        authUnset: m629.authUnset.status,
        unsafeBlocked: String(m629.unsafeBlockedCount) + "/" + String(m629.unsafeProbeTotal),
        oracleExact: String(m629.oracleChecksExact) + "/" + String(m629.oracleChecksTotal),
        verified: verifyM629Manifest(m629).accepted,
      },
    },
    {
      kind: "M630_BLACKWELL_CHALLENGE_MULTISCALE_ENVELOPE",
      payload: {
        m630ManifestSha256: m630.m630ManifestSha256,
        envelopeStatus: m630.envelopeStatus,
        mode: m630.mode,
        overclaimsRejected: String(m630.overclaimRejectedCount) + "/" + String(m630.overclaimProbeTotal),
        dominanceFindings: m630.dominanceFindings,
        verified: verifyM630Manifest(m630).accepted,
      },
    },
    {
      kind: "M631_INDEPENDENT_BENCHMARK_RUNNER_SUITE",
      payload: {
        m631ManifestSha256: m631.m631ManifestSha256,
        benchmarkStatus: m631.benchmarkStatus,
        independentBenchmarkBundleSha256: m631.independentBenchmarkBundleSha256,
        aggregateSingleRunVerdict: m631.aggregateSingleRunVerdict,
        aggregateAtN10Verdict: m631.aggregateAtN10Verdict,
        verified: verifyM631Manifest(m631).accepted,
      },
    },
    {
      kind: "M632_ENTERPRISE_HONESTY_BLOCK",
      payload: { honesty: ENTERPRISE_HONESTY, honestyFooter: ENTERPRISE_HONESTY_FOOTER, sealedAcv2Untouched: true },
    },
  ];

  const ledger = chainEnterpriseLedger(payloads);
  const hashChainVerified = verifyEnterpriseHashChain(ledger);

  const rawLeaves = [
    ...anchors.map((a) => ({ leafId: a.milestone + "_CANONICAL_ROOT", anchorSha256: a.merkleRootSha256 })),
    ...ledger.entries.map((e) => ({ leafId: "LEDGER_" + String(e.index) + "_" + e.kind, anchorSha256: e.entrySha256 })),
  ];
  const leaves: readonly MerkleLeaf[] = Object.freeze(
    rawLeaves.map((l) =>
      Object.freeze({
        leafId: l.leafId,
        milestone: l.leafId,
        kind: l.leafId.startsWith("LEDGER_") ? ("LEDGER_ENTRY" as const) : ("UPSTREAM_CANONICAL_ROOT" as const),
        anchorSha256: l.anchorSha256,
        leafHashSha256: merkleLeafHash(l.leafId, l.anchorSha256),
      }),
    ),
  );
  const enterpriseMerkleRoot = computeMerkleRoot(leaves.map((l) => l.leafHashSha256));
  const inclusionProofs = Object.freeze(leaves.map((_, i) => buildInclusionProof(leaves, i, enterpriseMerkleRoot)));
  const verifiedInclusionProofCount = inclusionProofs.filter((p) => verifyInclusionProof(p, enterpriseMerkleRoot, leaves.length)).length;

  const ok =
    hashChainVerified &&
    allAnchorsMatched &&
    verifiedInclusionProofCount === leaves.length &&
    verifyM629Manifest(m629).accepted &&
    verifyM630Manifest(m630).accepted &&
    verifyM631Manifest(m631).accepted &&
    auditEnterpriseHonesty(ENTERPRISE_HONESTY).length === 0;

  const body = {
    contract: M632_CONTRACT,
    milestone: M632_MILESTONE,
    sequence: ENTERPRISE_SEQUENCE,
    pass: ENTERPRISE_PASS_2,
    prPosition: M632_PR_POSITION,
    newFiles: M632_NEW_FILES,
    lineageChain: ENTERPRISE_LINEAGE_CHAIN,
    anchors: Object.freeze(anchors),
    allAnchorsMatched,
    m600E3MerkleRoot: PINNED_M600_E3_MERKLE_ROOT,
    m616FrontiersMerkleRoot: m616.frontiersMerkleRoot,
    m616RecomputedLive: true as const,
    ledger,
    hashChainVerified,
    leaves,
    leafCount: leaves.length,
    inclusionProofs,
    verifiedInclusionProofCount,
    allInclusionProofsVerified: verifiedInclusionProofCount === leaves.length,
    enterpriseMerkleRoot,
    ledgerStatus: ok ? ("M632_ENTERPRISE_SEALED_MERKLE_LEDGER_VERIFIED" as const) : ("FAIL" as const),
    honesty: ENTERPRISE_HONESTY,
    honestyFooter: ENTERPRISE_HONESTY_FOOTER,
    sealedAcv2Untouched: true as const,
  };
  cachedM632 = deepFreeze({ ...body, m632ManifestSha256: canonicalSha256(body) });
  return cachedM632;
}

export function verifyM632Manifest(candidate: unknown): { accepted: boolean; rejectionCodes: readonly string[] } {
  if (!isRecord(candidate)) return { accepted: false, rejectionCodes: ["REJECTED_MALFORMED_M632_MANIFEST"] };
  const live = buildM632Manifest();
  const codes: string[] = [];
  if (candidate.contract !== M632_CONTRACT) codes.push("REJECTED_CONTRACT_MISMATCH");
  if (candidate.ledgerStatus !== "M632_ENTERPRISE_SEALED_MERKLE_LEDGER_VERIFIED") codes.push("REJECTED_LEDGER_NOT_VERIFIED");
  if (candidate.enterpriseMerkleRoot !== live.enterpriseMerkleRoot) codes.push("REJECTED_ENTERPRISE_ROOT_MISMATCH");
  if (candidate.m632ManifestSha256 !== live.m632ManifestSha256) codes.push("REJECTED_MANIFEST_DIGEST_MISMATCH");
  if (typeof candidate.m632ManifestSha256 !== "string" || !SHA256_RE.test(candidate.m632ManifestSha256)) codes.push("REJECTED_MALFORMED_DIGEST");
  else {
    const { m632ManifestSha256: _d, ...rest } = candidate;
    void _d;
    if (canonicalSha256(rest) !== candidate.m632ManifestSha256) codes.push("REJECTED_TAMPERED_MANIFEST_BODY");
  }
  if (candidate.m600E3MerkleRoot !== PINNED_M600_E3_MERKLE_ROOT) codes.push("REJECTED_M600_ANCHOR_MISMATCH");
  if (candidate.m616FrontiersMerkleRoot !== PINNED_M616_FRONTIERS_MERKLE_ROOT) codes.push("REJECTED_M616_ANCHOR_MISMATCH");
  codes.push(...auditEnterpriseHonesty(candidate.honesty));
  return { accepted: codes.length === 0, rejectionCodes: Object.freeze([...new Set(codes)]) };
}
