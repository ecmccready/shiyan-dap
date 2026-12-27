/**
 * M531: Compute/Silicon First-Vertical Integrity Audit.
 *
 * M531-M546 Compute/Silicon First-Vertical Hardening & Bootstrap -> Pre-Seed Launch Readiness,
 * Pass 1, PR 1 of 5.
 *
 * Verifies canonical Merkle root continuity across the Compute/Silicon proof chain
 *   M380 -> M400 -> M421 -> M440 -> M456 -> M481 -> M501 -> M523
 * against the canonical exported constants on origin/main, and confirms all 4 Compute/Silicon
 * class IDs and the honesty invariants hold with zero drift.
 *
 * Fast, deterministic verification (no heavy benchmark replay):
 *   - M380, M400, M421, M440, M456, M481 full roots are read from the exported
 *     M501_PINNED_CANONICAL_ROOTS and cross-checked against the exported M523
 *     CANONICAL_ROOT_PREFIXES and the independent pinned anchors in the M421 trajectory lineage
 *     source. Each anchor source file is read from disk and must contain the pinned value.
 *   - The M490 standalone package digest is recomputed live from package bytes.
 *   - The M501 continuity root is recomputed with computeM501ContinuityChain over the pinned
 *     canonical roots, the M488/M489 portable proof digests published by the verified M501
 *     continuity audit, and the live M490 package digest.
 *   - The M523 foundry Merkle root and all 8 inclusion proofs are recomputed with the exported
 *     M523 hash functions over the published M521/M522 artifact manifest digests and the six
 *     pinned upstream roots.
 * Rebuilding M380/M400/M521 replays multi-second CPU benchmark runs, so this audit binds to the
 * published canonical anchors instead and recomputes only the hash chains.
 */
import { readFileSync } from "node:fs";
import path from "node:path";
import {
  isRecord,
  sha256Json,
  SHA256_RE,
} from "../equivalent-linear-material/m433-cpu-live-equivalent-linear-calibrator";
import { BENCHMARK_CLASS_IDS } from "../production-execution/blackwell-reference-suite";
import {
  computeM490StandalonePackageDigest,
  computeM501ContinuityChain,
  M501_EXPECTED_CHAIN_ORDER,
  M501_PINNED_CANONICAL_ROOTS,
} from "../production-launch/m501-merkle-continuity-auditor";
import {
  FOUNDRY_HONESTY,
  M521_CLASS_IDS,
  VSF_HONESTY_FOOTER,
} from "../virtual-silicon-foundry/m521-cpu-arch-benchmarks";
import {
  buildFoundryInclusionProof,
  CANONICAL_ROOT_PREFIXES,
  computeFoundryMerkleRoot,
  foundryLeafHash,
  verifyFoundryInclusionProof,
  type FoundryMerkleLeaf,
} from "../virtual-silicon-foundry/m523-foundry-merkle";

export const M531_CONTRACT = "aethel.bootstrap-preseed.m531-first-vertical-integrity-audit/1" as const;
export const M531_MILESTONE = "M531" as const;
export const M531_SEQUENCE =
  "M531-M546 Compute/Silicon First-Vertical Hardening & Bootstrap -> Pre-Seed Launch Readiness" as const;
export const M531_PASS = "PASS_1_FIRST_VERTICAL_HARDENING_AND_FIXES" as const;
export const M531_HONESTY_FOOTER = VSF_HONESTY_FOOTER;

export const M531_CHAIN_ORDER = Object.freeze([
  "M380",
  "M400",
  "M421",
  "M440",
  "M456",
  "M481",
  "M501",
  "M523",
] as const);

export const M531_UPSTREAM_ORDER = Object.freeze(["M380", "M400", "M421", "M440", "M456", "M481"] as const);

/** Published M523 Virtual Silicon Foundry Merkle root (origin/main, verified by check-m523). */
export const M523_PUBLISHED_FOUNDRY_MERKLE_ROOT =
  "ddf4a79d5eb94e2180292ac1b7f017c0ccdeb8906c3a319cf4b2e09890564410" as const;
/** Published M501 continuity root (origin/main, verified by check-m501). */
export const M501_PUBLISHED_CONTINUITY_ROOT =
  "fb33c6650b1c9fbcc77bcb962caa9c74de6635091947b90fa62187a36e006779" as const;
/** M501 portable proof digests published by the verified M501 continuity audit. */
export const M501_PUBLISHED_PORTABLE_DIGESTS = Object.freeze({
  M488: "2d26cc81e2930507ac9c4b1e31c7c951d5188f3145fb8a86f02d99d4bb1c75ee",
  M489: "e808f8ea91ce29f0a5bc79bfed638936939b1c69f13279ffded33c1737638fea",
  M490: "37453d3323898b0b5790d01d4747bcaa173bc2ec3bc9294afe998c4844772891",
} as const);
/** Published M521 / M522 artifact manifest digests (the two artifact leaves of the M523 tree). */
export const M523_PUBLISHED_ARTIFACT_DIGESTS = Object.freeze({
  M521: "4d73731d976293d17beec79e07d08322a10463bd6ea51a369b9ee31dcf63bc7c",
  M522: "c8bc7f37c00582e16ecb8a1678fcde3e5ab4d45c1a4e30c0717d2c1292959b1d",
} as const);

export const M531_EXPECTED_CLASS_IDS = Object.freeze([
  "matrix-mult",
  "memory-hierarchy",
  "interconnect-network",
  "llm-inference-runtime",
] as const);

/** Anchor source files that must literally contain each pinned canonical root. */
export const M531_ANCHOR_SOURCE_FILES = Object.freeze({
  m501: "src/lib/production-launch/m501-merkle-continuity-auditor.ts",
  m523: "src/lib/virtual-silicon-foundry/m523-foundry-merkle.ts",
  m421: "src/lib/virtual-gpu-trajectory/m421-vgpu-trajectory-merkle-lineage.ts",
} as const);

export type RootSource = "PINNED_CANONICAL_ANCHOR" | "RECOMPUTED_FROM_CHAIN";

export interface M531ChainLink {
  readonly position: number;
  readonly milestone: (typeof M531_CHAIN_ORDER)[number];
  readonly rootSha256: string;
  readonly expectedPrefix: string;
  readonly source: RootSource;
  readonly anchorSourceMatched: boolean;
  readonly matched: boolean;
}

export interface M531Verification {
  readonly accepted: boolean;
  readonly rejectionCodes: readonly string[];
}

export interface M531IntegrityAuditManifest {
  readonly contract: typeof M531_CONTRACT;
  readonly milestone: typeof M531_MILESTONE;
  readonly sequence: typeof M531_SEQUENCE;
  readonly pass: typeof M531_PASS;
  readonly vertical: "COMPUTE_SILICON_FIRST_VERTICAL";
  readonly verificationBasis: "CANONICAL_EXPORTED_CONSTANTS_AND_RECOMPUTED_HASH_CHAINS";
  readonly chainOrder: typeof M531_CHAIN_ORDER;
  readonly chain: readonly M531ChainLink[];
  readonly chainLinkCount: number;
  readonly allChainLinksMatched: boolean;
  readonly foundryLineage: Readonly<{
    recomputedMerkleRootSha256: string;
    publishedMerkleRootSha256: typeof M523_PUBLISHED_FOUNDRY_MERKLE_ROOT;
    rootMatched: boolean;
    leafCount: number;
    leaves: readonly FoundryMerkleLeaf[];
    verifiedInclusionProofCount: number;
    allInclusionProofsVerified: boolean;
    m521PublishedManifestSha256: string;
    m522PublishedManifestSha256: string;
    artifactDigestBasis: "PUBLISHED_M521_M522_MANIFEST_DIGESTS_BOUND_BY_RECOMPUTED_M523_ROOT";
  }>;
  readonly continuity: Readonly<{
    recomputedContinuityRootSha256: string;
    publishedContinuityRootSha256: typeof M501_PUBLISHED_CONTINUITY_ROOT;
    rootMatched: boolean;
    m501ChainOrder: readonly string[];
    m490PackageDigestSha256: string;
    m490PackageDigestMatched: boolean;
    portableDigestBasis: "M488_M489_PINNED_FROM_VERIFIED_M501_AUDIT_M490_LIVE_PACKAGE_BYTES";
  }>;
  readonly classIds: readonly string[];
  readonly classCount: number;
  readonly allFourClassIdsPresent: boolean;
  readonly honestyFlags: typeof FOUNDRY_HONESTY;
  readonly honestyFlagsZeroDrift: boolean;
  readonly verdict: "FIRST_VERTICAL_INTEGRITY_HELD" | "FIRST_VERTICAL_INTEGRITY_BROKEN_FAIL_CLOSED";
  readonly honesty: typeof FOUNDRY_HONESTY;
  readonly honestyFooter: typeof M531_HONESTY_FOOTER;
  readonly wallClockExcludedFromDigest: true;
  readonly m531IntegrityAuditManifestSha256: string;
}

function flipHex(value: string): string {
  return (value.startsWith("0") ? "1" : "0") + value.slice(1);
}

function readSource(repoRoot: string, rel: string): string {
  try {
    return readFileSync(path.join(repoRoot, rel), "utf8");
  } catch {
    return "";
  }
}

export function foundryHonestyZeroDrift(): boolean {
  const h = FOUNDRY_HONESTY;
  return (
    h.profileA === "CPU_LIVE_SOLE_LIVE_SUBSTRATE" &&
    h.profileB === "SIMULATION_ONLY_REFERENCE_ENVELOPE_MODELING" &&
    h.profileC === "NOT_ESTABLISHED_PHYSICAL_SILICON" &&
    h.liveExecutionSubstrate === "CPU_LIVE" &&
    h.gpuTpuStatus === "NOT_AVAILABLE" &&
    h.virtualSiliconMode === "SIMULATION_ONLY" &&
    h.evidenceOnly === true &&
    h.canOverrideCpuGate === false &&
    h.liveHardwareMeasured === false &&
    h.physicalChipStatus === "NOT_ESTABLISHED" &&
    h.scp4dStatus === "STUB_ONLY" &&
    h.customerSavingsStatus === "UNMEASURED_UNTIL_CUSTOMER_RUN" &&
    h.claimedAchievedSavings === false &&
    h.acquisitionGate === "LOCKED (0 of 5)" &&
    h.physicalBoardStatus === "needs real board" &&
    h.zeroHardwareParityOrSpeedupClaim === true
  );
}

let cached: M531IntegrityAuditManifest | null = null;

export function buildM531IntegrityAuditManifest(repoRoot: string = process.cwd()): M531IntegrityAuditManifest {
  if (cached !== null && repoRoot === process.cwd()) return cached;
  const built = buildUncached(repoRoot);
  if (repoRoot === process.cwd()) cached = built;
  return built;
}

function buildUncached(repoRoot: string): M531IntegrityAuditManifest {
  const m501Source = readSource(repoRoot, M531_ANCHOR_SOURCE_FILES.m501);
  const m523Source = readSource(repoRoot, M531_ANCHOR_SOURCE_FILES.m523);
  const m421Source = readSource(repoRoot, M531_ANCHOR_SOURCE_FILES.m421);
  const m490 = computeM490StandalonePackageDigest(repoRoot);

  const upstream = M531_UPSTREAM_ORDER.map((milestone) => {
    const root = M501_PINNED_CANONICAL_ROOTS[milestone] ?? "";
    const prefix = CANONICAL_ROOT_PREFIXES[milestone];
    const inM501Source = root.length === 64 && m501Source.includes(root);
    const prefixInM523Source = m523Source.includes(milestone + ': "' + prefix + '"');
    const independentAnchor =
      milestone === "M380" || milestone === "M400" ? m421Source.includes(root) : true;
    return {
      milestone,
      root,
      prefix,
      anchorSourceMatched: inM501Source && prefixInM523Source && independentAnchor,
      matched: SHA256_RE.test(root) && root.startsWith(prefix) && inM501Source && prefixInM523Source && independentAnchor,
    };
  });
  const rootOf = (milestone: string): string => upstream.find((u) => u.milestone === milestone)?.root ?? "";

  const m501Links = M501_EXPECTED_CHAIN_ORDER.map((milestone) => {
    if (milestone === "M488" || milestone === "M489") {
      return { milestone, digestSha256: M501_PUBLISHED_PORTABLE_DIGESTS[milestone] };
    }
    if (milestone === "M490") return { milestone, digestSha256: m490.packageSha256 };
    return { milestone, digestSha256: rootOf(milestone) };
  });
  const m501Chain = computeM501ContinuityChain(m501Links);
  const recomputedContinuityRoot = m501Chain[m501Chain.length - 1] ?? "";

  const rawLeaves: {
    leafId: string;
    milestone: string;
    kind: "ARTIFACT_MANIFEST" | "UPSTREAM_PLANE_ROOT";
    anchorSha256: string;
    canonicalPrefixMatched: boolean;
  }[] = [
    {
      leafId: "M521_CPU_ONLY_VIRTUAL_ARCH_BENCHMARKS",
      milestone: "M521",
      kind: "ARTIFACT_MANIFEST",
      anchorSha256: M523_PUBLISHED_ARTIFACT_DIGESTS.M521,
      canonicalPrefixMatched: true,
    },
    {
      leafId: "M522_REFERENCE_ENVELOPE_BOTTLENECK_MATRIX",
      milestone: "M522",
      kind: "ARTIFACT_MANIFEST",
      anchorSha256: M523_PUBLISHED_ARTIFACT_DIGESTS.M522,
      canonicalPrefixMatched: true,
    },
    ...upstream.map((u) => ({
      leafId: u.milestone + "_CANONICAL_ROOT",
      milestone: u.milestone,
      kind: "UPSTREAM_PLANE_ROOT" as const,
      anchorSha256: u.root,
      canonicalPrefixMatched: u.root.startsWith(u.prefix),
    })),
  ];
  const leaves: readonly FoundryMerkleLeaf[] = Object.freeze(
    rawLeaves.map((l) => Object.freeze({ ...l, leafHashSha256: foundryLeafHash(l.leafId, l.anchorSha256) })),
  );
  const recomputedFoundryRoot = computeFoundryMerkleRoot(leaves.map((l) => l.leafHashSha256));
  const proofs = leaves.map((_, i) => buildFoundryInclusionProof(leaves, i, recomputedFoundryRoot));
  const verifiedInclusionProofCount = proofs.filter(
    (p) => verifyFoundryInclusionProof(p, M523_PUBLISHED_FOUNDRY_MERKLE_ROOT, leaves.length).accepted,
  ).length;

  const chain: M531ChainLink[] = M531_CHAIN_ORDER.map((milestone, position) => {
    if (milestone === "M501") {
      const matched = recomputedContinuityRoot === M501_PUBLISHED_CONTINUITY_ROOT;
      return Object.freeze({
        position,
        milestone,
        rootSha256: recomputedContinuityRoot,
        expectedPrefix: M501_PUBLISHED_CONTINUITY_ROOT.slice(0, 8),
        source: "RECOMPUTED_FROM_CHAIN" as const,
        anchorSourceMatched: matched,
        matched,
      });
    }
    if (milestone === "M523") {
      const matched =
        recomputedFoundryRoot === M523_PUBLISHED_FOUNDRY_MERKLE_ROOT && verifiedInclusionProofCount === leaves.length;
      return Object.freeze({
        position,
        milestone,
        rootSha256: recomputedFoundryRoot,
        expectedPrefix: M523_PUBLISHED_FOUNDRY_MERKLE_ROOT.slice(0, 8),
        source: "RECOMPUTED_FROM_CHAIN" as const,
        anchorSourceMatched: matched,
        matched,
      });
    }
    const u = upstream.find((x) => x.milestone === milestone);
    return Object.freeze({
      position,
      milestone,
      rootSha256: u?.root ?? "",
      expectedPrefix: u?.prefix ?? "",
      source: "PINNED_CANONICAL_ANCHOR" as const,
      anchorSourceMatched: u?.anchorSourceMatched ?? false,
      matched: u?.matched ?? false,
    });
  });

  const classIds = Object.freeze([...M521_CLASS_IDS]);
  const allFourClassIdsPresent =
    classIds.length === 4 &&
    BENCHMARK_CLASS_IDS.length === 4 &&
    M531_EXPECTED_CLASS_IDS.every((id, i) => classIds[i] === id && BENCHMARK_CLASS_IDS[i] === id);

  const allChainLinksMatched = chain.every((l) => l.matched);
  const honestyFlagsZeroDrift = foundryHonestyZeroDrift();
  const m490Matched = m490.packageSha256 === M501_PUBLISHED_PORTABLE_DIGESTS.M490;
  const held = allChainLinksMatched && allFourClassIdsPresent && honestyFlagsZeroDrift && m490Matched;

  const body = {
    contract: M531_CONTRACT,
    milestone: M531_MILESTONE,
    sequence: M531_SEQUENCE,
    pass: M531_PASS,
    vertical: "COMPUTE_SILICON_FIRST_VERTICAL" as const,
    verificationBasis: "CANONICAL_EXPORTED_CONSTANTS_AND_RECOMPUTED_HASH_CHAINS" as const,
    chainOrder: M531_CHAIN_ORDER,
    chain: Object.freeze(chain),
    chainLinkCount: chain.length,
    allChainLinksMatched,
    foundryLineage: Object.freeze({
      recomputedMerkleRootSha256: recomputedFoundryRoot,
      publishedMerkleRootSha256: M523_PUBLISHED_FOUNDRY_MERKLE_ROOT,
      rootMatched: recomputedFoundryRoot === M523_PUBLISHED_FOUNDRY_MERKLE_ROOT,
      leafCount: leaves.length,
      leaves,
      verifiedInclusionProofCount,
      allInclusionProofsVerified: verifiedInclusionProofCount === leaves.length,
      m521PublishedManifestSha256: M523_PUBLISHED_ARTIFACT_DIGESTS.M521,
      m522PublishedManifestSha256: M523_PUBLISHED_ARTIFACT_DIGESTS.M522,
      artifactDigestBasis: "PUBLISHED_M521_M522_MANIFEST_DIGESTS_BOUND_BY_RECOMPUTED_M523_ROOT" as const,
    }),
    continuity: Object.freeze({
      recomputedContinuityRootSha256: recomputedContinuityRoot,
      publishedContinuityRootSha256: M501_PUBLISHED_CONTINUITY_ROOT,
      rootMatched: recomputedContinuityRoot === M501_PUBLISHED_CONTINUITY_ROOT,
      m501ChainOrder: Object.freeze([...M501_EXPECTED_CHAIN_ORDER]),
      m490PackageDigestSha256: m490.packageSha256,
      m490PackageDigestMatched: m490Matched,
      portableDigestBasis: "M488_M489_PINNED_FROM_VERIFIED_M501_AUDIT_M490_LIVE_PACKAGE_BYTES" as const,
    }),
    classIds,
    classCount: classIds.length,
    allFourClassIdsPresent,
    honestyFlags: FOUNDRY_HONESTY,
    honestyFlagsZeroDrift,
    verdict: held
      ? ("FIRST_VERTICAL_INTEGRITY_HELD" as const)
      : ("FIRST_VERTICAL_INTEGRITY_BROKEN_FAIL_CLOSED" as const),
    honesty: FOUNDRY_HONESTY,
    honestyFooter: M531_HONESTY_FOOTER,
    wallClockExcludedFromDigest: true as const,
  };
  return Object.freeze({ ...body, m531IntegrityAuditManifestSha256: sha256Json(body) });
}

/** Fail-closed verifier: seal, recomputation, chain links, foundry proofs, classes, honesty. */
export function verifyM531IntegrityAuditManifest(candidate: unknown): M531Verification {
  if (!isRecord(candidate)) return { accepted: false, rejectionCodes: ["REJECTED_MALFORMED_MANIFEST"] };
  const codes: string[] = [];
  const { m531IntegrityAuditManifestSha256: claimed, ...rest } = candidate;
  if (typeof claimed !== "string" || !SHA256_RE.test(claimed) || claimed !== sha256Json(rest)) {
    codes.push("REJECTED_MANIFEST_SEAL_MISMATCH");
  }
  const live = buildM531IntegrityAuditManifest();
  if (claimed !== live.m531IntegrityAuditManifestSha256) codes.push("REJECTED_LIVE_RECOMPUTATION_MISMATCH");
  if (candidate.contract !== M531_CONTRACT) codes.push("REJECTED_CONTRACT_MISMATCH");

  const chain = candidate.chain;
  if (!Array.isArray(chain) || chain.length !== M531_CHAIN_ORDER.length) {
    codes.push("REJECTED_CHAIN_LENGTH_MISMATCH");
  } else {
    chain.forEach((link: unknown, i: number) => {
      if (!isRecord(link) || link.milestone !== M531_CHAIN_ORDER[i]) {
        codes.push("REJECTED_CHAIN_ORDER_MISMATCH");
      } else if (link.rootSha256 !== live.chain[i].rootSha256 || link.matched !== true) {
        codes.push("REJECTED_TAMPERED_MERKLE_ROOT_" + M531_CHAIN_ORDER[i]);
      }
    });
  }
  const foundry = candidate.foundryLineage;
  if (!isRecord(foundry) || foundry.recomputedMerkleRootSha256 !== M523_PUBLISHED_FOUNDRY_MERKLE_ROOT) {
    codes.push("REJECTED_FOUNDRY_ROOT_MISMATCH");
  }
  const continuity = candidate.continuity;
  if (!isRecord(continuity) || continuity.recomputedContinuityRootSha256 !== M501_PUBLISHED_CONTINUITY_ROOT) {
    codes.push("REJECTED_CONTINUITY_ROOT_MISMATCH");
  }
  if (candidate.allFourClassIdsPresent !== true) codes.push("REJECTED_CLASS_ID_DRIFT");
  const h = candidate.honesty;
  if (!isRecord(h)) codes.push("REJECTED_MALFORMED_HONESTY");
  else {
    if (h.canOverrideCpuGate !== false) codes.push("REJECTED_CPU_GATE_OVERRIDE");
    if (h.liveHardwareMeasured !== false) codes.push("REJECTED_HARDWARE_OVERCLAIM");
    if (h.liveExecutionSubstrate !== "CPU_LIVE") codes.push("REJECTED_INVALID_SUBSTRATE");
    if (h.physicalChipStatus !== "NOT_ESTABLISHED") codes.push("REJECTED_PHYSICAL_CHIP_OVERCLAIM");
    if (h.evidenceOnly !== true) codes.push("REJECTED_EVIDENCE_ONLY_VIOLATION");
  }
  if (candidate.verdict !== "FIRST_VERTICAL_INTEGRITY_HELD") codes.push("REJECTED_VERDICT_NOT_HELD");
  return { accepted: codes.length === 0, rejectionCodes: Array.from(new Set(codes)) };
}

/** Tamper helper used by gates: returns a copy of a root with one hex digit flipped. */
export function flipRootHexDigit(root: string): string {
  return flipHex(root);
}
