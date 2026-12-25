/**
 * M316: Proprietary Artifact Lineage & Cryptographic Proof Chain (PR 9 of 20,
 * M308-M327 sequential additive rollout, Pass 2).
 *
 * A deterministic, tamper-evident SHA-256 hash-linked lineage chain plus a
 * binary Merkle root that binds accepted recursive self() policies, CPU_LIVE
 * verification runs, and optional SIMULATION_ONLY Virtual Silicon evidence
 * attachments (evidenceOnly: true, canOverrideCpuGate: false) into an
 * independently auditable lineage anchored to the landed M291 recursive self()
 * and M294 multiscale artifact reuse manifests.
 *
 * Pure computation: no writes, no persistence, no network, no wall-clock
 * timestamps inside hashed fields.
 */

import { createHash } from "node:crypto";
import { canonicalJson, canonicalSha256 } from "./tesseract-topology";
import {
  buildRecursiveMultiscaleSelfSnapshot,
  verifyRecursiveSelfSeal,
} from "./recursive-multiscale-self";
import {
  buildMultiscaleArtifactReuseSnapshot,
  verifyMultiscaleArtifactReuseSeal,
} from "./multiscale-artifact-reuse";

export const M316_CONTRACT = "aethel.multiscale-chip.artifact-lineage-proof-chain/1" as const;
export const M316_MILESTONE = "M316" as const;
export const M316_PR_POSITION = "PR 9 of 20" as const;
export const M316_SEQUENCE = "M308-M327 Sequential Additive Rollout" as const;

export const M316_NEW_FILES: readonly string[] = Object.freeze([
  "scripts/check-m316-artifact-lineage-proof-chain.ts",
  "src/lib/multiscale-chip/artifact-lineage-proof-chain.ts",
]);

export const M316_GENESIS_PREVIOUS_SHA256 = "0".repeat(64);

/** Landed seals on origin/main, verified live (read-only) at build time. */
export const M291_EXPECTED_RECURSIVE_SELF_SHA256 =
  "ff0e418a39e97d7c557d74f4ac83c6fbf584b9bb9846573c341e5978ff29f6ff" as const;
export const M294_EXPECTED_ARTIFACT_REUSE_SHA256 =
  "e106181d145d45fde96cd41827092f581e0de2e17471f052f89797195c0bb514" as const;

export const M316_HONESTY_FOOTER =
  'CPU is the sole live customer execution substrate · GPU/TPU NOT_AVAILABLE · Virtual Silicon SIMULATION_ONLY · 4D-SCP STUB_ONLY · Physical chip NOT_ESTABLISHED · Acquisition gate LOCKED (0 of 5) · Physical board remains "needs real board".' as const;

export const M316_HONESTY_BOUNDARY = Object.freeze({
  liveExecutionSubstrate: "CPU_LIVE" as const,
  gpuTpuStatus: "NOT_AVAILABLE" as const,
  virtualSiliconStatus: "SIMULATION_ONLY" as const,
  virtualSiliconEvidenceOnly: true as const,
  virtualSiliconCanOverrideCpuGate: false as const,
  scp4dStatus: "STUB_ONLY" as const,
  physicalChipStatus: "NOT_ESTABLISHED" as const,
  acquisitionGateStatus: "LOCKED (0 of 5)" as const,
  customerSavingsStatus: "UNMEASURED_UNTIL_CUSTOMER_RUN" as const,
  claimedAchievedSavings: false as const,
  physicalBoardStatus: "needs real board" as const,
});

export type LineageLinkKind =
  | "GENESIS_POLICY_SEED"
  | "CPU_LIVE_VERIFICATION_RUN"
  | "ACCEPTED_SELF_POLICY"
  | "OPTIONAL_VS_SIMULATION_EVIDENCE"
  | "LINEAGE_CHECKPOINT";

export const M316_LINK_KINDS: readonly LineageLinkKind[] = Object.freeze([
  "GENESIS_POLICY_SEED",
  "CPU_LIVE_VERIFICATION_RUN",
  "ACCEPTED_SELF_POLICY",
  "OPTIONAL_VS_SIMULATION_EVIDENCE",
  "LINEAGE_CHECKPOINT",
]);

export type LineageSubstrate = "CPU_LIVE" | "SIMULATION_ONLY" | "LINEAGE_METADATA";

export interface LineageLinkInput {
  readonly kind: LineageLinkKind;
  readonly substrate: LineageSubstrate;
  readonly evidenceOnly: boolean;
  readonly canOverrideCpuGate: boolean;
  readonly artifactId: string;
  readonly payloadDigestSha256: string;
  readonly policyId: string;
}

/** The exact fields covered by linkSha256 (fixed key order is irrelevant: canonical JSON sorts keys). */
export interface LineageLinkBody extends LineageLinkInput {
  readonly index: number;
  readonly previousLinkSha256: string;
}

export interface LineageLink extends LineageLinkBody {
  readonly linkSha256: string;
}

export interface ArtifactLineageChain {
  readonly contract: typeof M316_CONTRACT;
  readonly links: readonly LineageLink[];
  readonly merkleRootSha256: string;
  readonly headLinkSha256: string;
}

export type LineageFailureCode =
  | "EMPTY_CHAIN"
  | "INDEX_OR_PARENT_MISMATCH"
  | "PARENT_LINK_MISMATCH"
  | "LINK_HASH_MISMATCH"
  | "MERKLE_ROOT_MISMATCH"
  | "HEAD_LINK_MISMATCH"
  | "SUBSTRATE_OR_VS_BOUNDARY_VIOLATION"
  | "POLICY_ACCEPTED_WITHOUT_PRIOR_CPU_LIVE_VERIFICATION"
  | "UNKNOWN_LINK_KIND"
  | "MALFORMED_DIGEST";

export interface LineageVerificationResult {
  readonly valid: boolean;
  readonly failureCode: LineageFailureCode | null;
  readonly failureIndex: number | null;
  readonly detail: string;
  readonly linkCount: number;
  readonly recomputedMerkleRootSha256: string;
  readonly headLinkSha256: string;
  readonly checks: {
    readonly contiguousIndices: boolean;
    readonly genesisPreviousIsZero: boolean;
    readonly allLinkHashesRecompute: boolean;
    readonly allParentPointersMatch: boolean;
    readonly merkleRootMatches: boolean;
    readonly cpuLiveKindsOnCpuLiveSubstrate: boolean;
    readonly everyAcceptedPolicyPrecededByCpuLiveRun: boolean;
    readonly vsEvidenceBoundaryIntact: boolean;
  };
}

const HEX64 = /^[0-9a-f]{64}$/;

function sha256HexBytes(parts: readonly string[]): string {
  const h = createHash("sha256");
  for (const p of parts) h.update(Buffer.from(p, "hex"));
  return h.digest("hex");
}

export function computeLineageLinkSha256(body: LineageLinkBody): string {
  return canonicalSha256({
    schema: "m316-lineage-link-v1",
    index: body.index,
    previousLinkSha256: body.previousLinkSha256,
    kind: body.kind,
    substrate: body.substrate,
    evidenceOnly: body.evidenceOnly,
    canOverrideCpuGate: body.canOverrideCpuGate,
    artifactId: body.artifactId,
    payloadDigestSha256: body.payloadDigestSha256,
    policyId: body.policyId,
  });
}

export function createEmptyLineageChain(): ArtifactLineageChain {
  return {
    contract: M316_CONTRACT,
    links: [],
    merkleRootSha256: canonicalSha256({ schema: "m316-lineage-merkle-empty-v1" }),
    headLinkSha256: M316_GENESIS_PREVIOUS_SHA256,
  };
}

/**
 * Deterministic binary SHA-256 Merkle root over linkSha256 values with RFC 6962
 * style domain separation (0x00 leaf prefix, 0x01 node prefix) so leaves and
 * internal nodes cannot be confused. An odd node is promoted unchanged.
 */
export function computeLineageMerkleRootSha256(links: readonly Pick<LineageLink, "linkSha256">[]): string {
  if (links.length === 0) return canonicalSha256({ schema: "m316-lineage-merkle-empty-v1" });
  let level = links.map((l) => sha256HexBytes(["00", l.linkSha256]));
  while (level.length > 1) {
    const next: string[] = [];
    for (let i = 0; i < level.length; i += 2) {
      if (i + 1 < level.length) next.push(sha256HexBytes(["01", level[i], level[i + 1]]));
      else next.push(level[i]);
    }
    level = next;
  }
  return level[0];
}

function sealChain(links: readonly LineageLink[]): ArtifactLineageChain {
  return {
    contract: M316_CONTRACT,
    links,
    merkleRootSha256: computeLineageMerkleRootSha256(links),
    headLinkSha256: links.length > 0 ? links[links.length - 1].linkSha256 : M316_GENESIS_PREVIOUS_SHA256,
  };
}

export function appendLineageLink(chain: ArtifactLineageChain, input: LineageLinkInput): ArtifactLineageChain {
  const index = chain.links.length;
  const previousLinkSha256 = index === 0 ? M316_GENESIS_PREVIOUS_SHA256 : chain.links[index - 1].linkSha256;
  const body: LineageLinkBody = {
    index,
    previousLinkSha256,
    kind: input.kind,
    substrate: input.substrate,
    evidenceOnly: input.evidenceOnly,
    canOverrideCpuGate: input.canOverrideCpuGate,
    artifactId: input.artifactId,
    payloadDigestSha256: input.payloadDigestSha256,
    policyId: input.policyId,
  };
  const link: LineageLink = { ...body, linkSha256: computeLineageLinkSha256(body) };
  return sealChain([...chain.links, link]);
}

/** Re-seal a (possibly tampered) link list WITHOUT repairing indices or parents: used by adversarial probes. */
export function resealLineageChainForProbe(
  links: readonly LineageLink[],
  opts: { readonly recomputeMerkle: boolean },
  original: ArtifactLineageChain,
): ArtifactLineageChain {
  return {
    contract: M316_CONTRACT,
    links,
    merkleRootSha256: opts.recomputeMerkle ? computeLineageMerkleRootSha256(links) : original.merkleRootSha256,
    headLinkSha256: links.length > 0 ? links[links.length - 1].linkSha256 : M316_GENESIS_PREVIOUS_SHA256,
  };
}

function fail(
  code: LineageFailureCode,
  index: number | null,
  detail: string,
  chain: ArtifactLineageChain,
  checks: LineageVerificationResult["checks"],
): LineageVerificationResult {
  return {
    valid: false,
    failureCode: code,
    failureIndex: index,
    detail,
    linkCount: chain.links.length,
    recomputedMerkleRootSha256: computeLineageMerkleRootSha256(chain.links),
    headLinkSha256: chain.headLinkSha256,
    checks,
  };
}

/**
 * Strictly fail-closed independent verifier. Structural checks run first
 * (index/order, parent pointers, link hashes, Merkle root, head), then the
 * substrate and Virtual Silicon boundary rules.
 */
export function verifyArtifactLineageChain(chain: ArtifactLineageChain): LineageVerificationResult {
  const checks = {
    contiguousIndices: false,
    genesisPreviousIsZero: false,
    allLinkHashesRecompute: false,
    allParentPointersMatch: false,
    merkleRootMatches: false,
    cpuLiveKindsOnCpuLiveSubstrate: false,
    everyAcceptedPolicyPrecededByCpuLiveRun: false,
    vsEvidenceBoundaryIntact: false,
  };
  const links = chain.links;
  if (!Array.isArray(links) || links.length === 0) return fail("EMPTY_CHAIN", null, "chain has no links", chain, checks);
  if (chain.contract !== M316_CONTRACT) return fail("UNKNOWN_LINK_KIND", null, "unexpected contract", chain, checks);

  // 1. Contiguous indices 0..n-1 (a reordered chain breaks here).
  for (let i = 0; i < links.length; i++) {
    if (links[i].index !== i) {
      return fail("INDEX_OR_PARENT_MISMATCH", i, "link at position " + i + " carries index " + String(links[i].index), chain, checks);
    }
  }
  checks.contiguousIndices = true;

  // 2. Genesis previous pointer is 64 zeros.
  if (links[0].previousLinkSha256 !== M316_GENESIS_PREVIOUS_SHA256) {
    return fail("PARENT_LINK_MISMATCH", 0, "genesis previousLinkSha256 is not 64 zeros", chain, checks);
  }
  checks.genesisPreviousIsZero = true;

  // 3. Parent pointers.
  for (let i = 1; i < links.length; i++) {
    if (links[i].previousLinkSha256 !== links[i - 1].linkSha256) {
      return fail("PARENT_LINK_MISMATCH", i, "previousLinkSha256 does not match prior linkSha256", chain, checks);
    }
  }
  checks.allParentPointersMatch = true;

  // 4. Link hashes recompute.
  for (let i = 0; i < links.length; i++) {
    const l = links[i];
    if (!HEX64.test(l.payloadDigestSha256) || !HEX64.test(l.linkSha256) || !HEX64.test(l.previousLinkSha256)) {
      return fail("MALFORMED_DIGEST", i, "digest is not 64 lowercase hex chars", chain, checks);
    }
    if (computeLineageLinkSha256(l) !== l.linkSha256) {
      return fail("LINK_HASH_MISMATCH", i, "linkSha256 does not recompute from link body", chain, checks);
    }
  }
  checks.allLinkHashesRecompute = true;

  // 5. Merkle root and head.
  const root = computeLineageMerkleRootSha256(links);
  if (root !== chain.merkleRootSha256) return fail("MERKLE_ROOT_MISMATCH", null, "merkleRootSha256 mismatch", chain, checks);
  checks.merkleRootMatches = true;
  if (chain.headLinkSha256 !== links[links.length - 1].linkSha256) {
    return fail("HEAD_LINK_MISMATCH", links.length - 1, "headLinkSha256 is not the last linkSha256", chain, checks);
  }

  // 6. Kind and substrate boundary rules.
  let genesisSeen = false;
  let cpuLiveRunsSeen = 0;
  let cpuKindsOk = true;
  let policyOrderOk = true;
  let vsOk = true;
  for (let i = 0; i < links.length; i++) {
    const l = links[i];
    if (!M316_LINK_KINDS.includes(l.kind)) return fail("UNKNOWN_LINK_KIND", i, "unknown kind " + String(l.kind), chain, checks);
    if (l.canOverrideCpuGate !== false && l.kind !== "OPTIONAL_VS_SIMULATION_EVIDENCE") {
      vsOk = false;
      return fail("SUBSTRATE_OR_VS_BOUNDARY_VIOLATION", i, "canOverrideCpuGate must be false", chain, checks);
    }
    switch (l.kind) {
      case "GENESIS_POLICY_SEED":
        if (i !== 0 || genesisSeen) return fail("INDEX_OR_PARENT_MISMATCH", i, "genesis must be the single first link", chain, checks);
        genesisSeen = true;
        break;
      case "CPU_LIVE_VERIFICATION_RUN":
        if (l.substrate !== "CPU_LIVE" || l.evidenceOnly !== false) {
          cpuKindsOk = false;
          return fail("SUBSTRATE_OR_VS_BOUNDARY_VIOLATION", i, "CPU_LIVE_VERIFICATION_RUN must be substrate CPU_LIVE and not evidence-only", chain, checks);
        }
        cpuLiveRunsSeen += 1;
        break;
      case "ACCEPTED_SELF_POLICY":
        if (l.substrate !== "CPU_LIVE" || l.evidenceOnly !== false) {
          cpuKindsOk = false;
          return fail("SUBSTRATE_OR_VS_BOUNDARY_VIOLATION", i, "ACCEPTED_SELF_POLICY must be substrate CPU_LIVE and not evidence-only", chain, checks);
        }
        if (cpuLiveRunsSeen < 1) {
          policyOrderOk = false;
          return fail("POLICY_ACCEPTED_WITHOUT_PRIOR_CPU_LIVE_VERIFICATION", i, "accepted self() policy has no preceding CPU_LIVE verification run", chain, checks);
        }
        break;
      case "OPTIONAL_VS_SIMULATION_EVIDENCE":
        if (l.substrate !== "SIMULATION_ONLY" || l.evidenceOnly !== true || l.canOverrideCpuGate !== false) {
          vsOk = false;
          return fail("SUBSTRATE_OR_VS_BOUNDARY_VIOLATION", i, "Virtual Silicon evidence must be SIMULATION_ONLY, evidenceOnly true, canOverrideCpuGate false", chain, checks);
        }
        break;
      case "LINEAGE_CHECKPOINT":
        if (l.substrate === "SIMULATION_ONLY") {
          return fail("SUBSTRATE_OR_VS_BOUNDARY_VIOLATION", i, "checkpoint cannot be SIMULATION_ONLY", chain, checks);
        }
        break;
    }
  }
  if (!genesisSeen) return fail("INDEX_OR_PARENT_MISMATCH", 0, "chain does not start with GENESIS_POLICY_SEED", chain, checks);
  checks.cpuLiveKindsOnCpuLiveSubstrate = cpuKindsOk;
  checks.everyAcceptedPolicyPrecededByCpuLiveRun = policyOrderOk;
  checks.vsEvidenceBoundaryIntact = vsOk;

  return {
    valid: true,
    failureCode: null,
    failureIndex: null,
    detail: "lineage chain verified",
    linkCount: links.length,
    recomputedMerkleRootSha256: root,
    headLinkSha256: chain.headLinkSha256,
    checks,
  };
}

export interface TamperProbeResult {
  readonly probeId: string;
  readonly description: string;
  readonly expectedFailureCode: LineageFailureCode;
  readonly observedFailureCode: LineageFailureCode | null;
  readonly observedFailureIndex: number | null;
  readonly valid: boolean;
  readonly failedClosed: boolean;
}

export interface M316ArtifactLineageReportBody {
  readonly contract: typeof M316_CONTRACT;
  readonly milestone: typeof M316_MILESTONE;
  readonly prPosition: typeof M316_PR_POSITION;
  readonly sequence: typeof M316_SEQUENCE;
  readonly anchors: {
    readonly m291RecursiveSelfManifestSha256: string;
    readonly m291SealValid: boolean;
    readonly m291MatchesExpected: boolean;
    readonly m294MultiscaleArtifactReuseManifestSha256: string;
    readonly m294SealValid: boolean;
    readonly m294MatchesExpected: boolean;
    readonly anchorMode: "READ_ONLY_LIVE_RECOMPUTE";
  };
  readonly chain: ArtifactLineageChain;
  readonly linkSummaries: readonly {
    readonly index: number;
    readonly kind: LineageLinkKind;
    readonly substrate: LineageSubstrate;
    readonly artifactId: string;
    readonly policyId: string;
    readonly linkSha256: string;
  }[];
  readonly linkKindCounts: Readonly<Record<LineageLinkKind, number>>;
  readonly verification: LineageVerificationResult;
  readonly tamperProbes: readonly TamperProbeResult[];
  readonly allTamperProbesFailedClosed: boolean;
  readonly merkleRootSha256: string;
  readonly headLinkSha256: string;
  readonly honestyBoundary: typeof M316_HONESTY_BOUNDARY;
  readonly honestyFooter: typeof M316_HONESTY_FOOTER;
}

export interface M316ArtifactLineageReport extends M316ArtifactLineageReportBody {
  readonly m316ArtifactLineageManifestSha256: string;
}

function flipHexBit(hex: string): string {
  const last = hex.slice(-1);
  const flipped = (parseInt(last, 16) ^ 0x1).toString(16);
  return hex.slice(0, -1) + flipped;
}

function withRecomputedLinkHash(link: LineageLink, patch: Partial<LineageLinkBody>): LineageLink {
  const body: LineageLinkBody = {
    index: link.index,
    previousLinkSha256: link.previousLinkSha256,
    kind: link.kind,
    substrate: link.substrate,
    evidenceOnly: link.evidenceOnly,
    canOverrideCpuGate: link.canOverrideCpuGate,
    artifactId: link.artifactId,
    payloadDigestSha256: link.payloadDigestSha256,
    policyId: link.policyId,
    ...patch,
  };
  return { ...body, linkSha256: computeLineageLinkSha256(body) };
}

function probe(
  probeId: string,
  description: string,
  expected: LineageFailureCode,
  tampered: ArtifactLineageChain,
): TamperProbeResult {
  const v = verifyArtifactLineageChain(tampered);
  return {
    probeId,
    description,
    expectedFailureCode: expected,
    observedFailureCode: v.failureCode,
    observedFailureIndex: v.failureIndex,
    valid: v.valid,
    failedClosed: v.valid === false && v.failureCode === expected,
  };
}

export function buildM316LineageChain(): { chain: ArtifactLineageChain; anchors: M316ArtifactLineageReportBody["anchors"] } {
  const m291 = buildRecursiveMultiscaleSelfSnapshot();
  const m294 = buildMultiscaleArtifactReuseSnapshot();
  const m291Seal = verifyRecursiveSelfSeal(m291);
  const m294Seal = verifyMultiscaleArtifactReuseSeal(m294);
  const anchors = {
    m291RecursiveSelfManifestSha256: m291.recursiveSelfManifestSha256,
    m291SealValid: m291Seal.valid,
    m291MatchesExpected: m291.recursiveSelfManifestSha256 === M291_EXPECTED_RECURSIVE_SELF_SHA256,
    m294MultiscaleArtifactReuseManifestSha256: m294.multiscaleArtifactReuseManifestSha256,
    m294SealValid: m294Seal.valid,
    m294MatchesExpected: m294.multiscaleArtifactReuseManifestSha256 === M294_EXPECTED_ARTIFACT_REUSE_SHA256,
    anchorMode: "READ_ONLY_LIVE_RECOMPUTE" as const,
  };

  let chain = createEmptyLineageChain();
  const seed = m291.states[0];
  chain = appendLineageLink(chain, {
    kind: "GENESIS_POLICY_SEED",
    substrate: "CPU_LIVE",
    evidenceOnly: false,
    canOverrideCpuGate: false,
    artifactId: "m291-recursive-self:" + seed.label,
    payloadDigestSha256: canonicalSha256({
      schema: "m316-genesis-seed-v1",
      m291RecursiveSelfManifestSha256: m291.recursiveSelfManifestSha256,
      m294MultiscaleArtifactReuseManifestSha256: m294.multiscaleArtifactReuseManifestSha256,
      seedStateSha256: seed.stateSha256,
    }),
    policyId: "self-policy:" + seed.label,
  });

  for (const step of m291.steps) {
    const policyId = "self-policy:" + step.toLabel;
    chain = appendLineageLink(chain, {
      kind: "CPU_LIVE_VERIFICATION_RUN",
      substrate: step.candidate.deltaSubstrate === "CPU_LIVE" ? "CPU_LIVE" : "SIMULATION_ONLY",
      evidenceOnly: false,
      canOverrideCpuGate: false,
      artifactId: "m291-verified-delta:" + step.classId,
      payloadDigestSha256: step.m268VerifiedDeltaSha256,
      policyId,
    });
    chain = appendLineageLink(chain, {
      kind: "ACCEPTED_SELF_POLICY",
      substrate: "CPU_LIVE",
      evidenceOnly: false,
      canOverrideCpuGate: false,
      artifactId: "m291-state:" + step.toLabel,
      payloadDigestSha256: step.postStateSha256,
      policyId,
    });
  }

  for (const artifact of m294.indexedArtifacts) {
    chain = appendLineageLink(chain, {
      kind: "OPTIONAL_VS_SIMULATION_EVIDENCE",
      substrate: "SIMULATION_ONLY",
      evidenceOnly: true,
      canOverrideCpuGate: false,
      artifactId: artifact.artifactId,
      payloadDigestSha256: artifact.artifactIndexSha256,
      policyId: "self-policy:S_" + String(m291.steps.length),
    });
  }

  chain = appendLineageLink(chain, {
    kind: "LINEAGE_CHECKPOINT",
    substrate: "LINEAGE_METADATA",
    evidenceOnly: false,
    canOverrideCpuGate: false,
    artifactId: "m316-lineage-checkpoint",
    payloadDigestSha256: canonicalSha256({
      schema: "m316-checkpoint-v1",
      priorHeadLinkSha256: chain.headLinkSha256,
      linkCountBeforeCheckpoint: chain.links.length,
      m291RecursiveSelfManifestSha256: m291.recursiveSelfManifestSha256,
      m294MultiscaleArtifactReuseManifestSha256: m294.multiscaleArtifactReuseManifestSha256,
    }),
    policyId: "self-policy:S_" + String(m291.steps.length),
  });

  return { chain, anchors };
}

export function runM316TamperProbes(chain: ArtifactLineageChain): TamperProbeResult[] {
  const links = chain.links;
  const probes: TamperProbeResult[] = [];

  // Probe 1: mutated payload digest (link hash left as originally sealed).
  {
    const target = 2;
    const mutated = links.map((l, i) => (i === target ? { ...l, payloadDigestSha256: flipHexBit(l.payloadDigestSha256) } : l));
    probes.push(probe("TAMPER_1_MUTATED_PAYLOAD_DIGEST", "payloadDigestSha256 of link " + target + " flipped by one bit", "LINK_HASH_MISMATCH", resealLineageChainForProbe(mutated, { recomputeMerkle: false }, chain)));
  }

  // Probe 2: broken parent pointer, attacker re-seals the link hash and Merkle root.
  {
    const target = 3;
    const mutated = links.map((l, i) => (i === target ? withRecomputedLinkHash(l, { previousLinkSha256: flipHexBit(l.previousLinkSha256) }) : l));
    probes.push(probe("TAMPER_2_BROKEN_PARENT_POINTER", "previousLinkSha256 of link " + target + " altered and link re-sealed", "PARENT_LINK_MISMATCH", resealLineageChainForProbe(mutated, { recomputeMerkle: true }, chain)));
  }

  // Probe 3: reordered links (swap two interior links), Merkle root recomputed by attacker.
  {
    const swapped = links.map((l) => l);
    const tmp = swapped[3];
    swapped[3] = swapped[4];
    swapped[4] = tmp;
    probes.push(probe("TAMPER_3_REORDERED_LINKS", "links at positions 3 and 4 swapped", "INDEX_OR_PARENT_MISMATCH", resealLineageChainForProbe(swapped, { recomputeMerkle: true }, chain)));
  }

  // Probe 4a: Virtual Silicon SIMULATION_ONLY link masquerading as CPU_LIVE_VERIFICATION_RUN (fully re-sealed chain).
  {
    const target = links.findIndex((l) => l.kind === "CPU_LIVE_VERIFICATION_RUN");
    const rebuilt = resealFrom(links, target, (l) => withRecomputedLinkHash(l, { substrate: "SIMULATION_ONLY" }));
    probes.push(probe("TAMPER_4A_VS_MASQUERADING_AS_CPU_LIVE_RUN", "CPU_LIVE_VERIFICATION_RUN at link " + target + " relabeled SIMULATION_ONLY and chain fully re-sealed", "SUBSTRATE_OR_VS_BOUNDARY_VIOLATION", rebuilt));
  }

  // Probe 4b: Virtual Silicon evidence asserting canOverrideCpuGate true (fully re-sealed chain).
  {
    const target = links.findIndex((l) => l.kind === "OPTIONAL_VS_SIMULATION_EVIDENCE");
    const rebuilt = resealFrom(links, target, (l) => withRecomputedLinkHash(l, { canOverrideCpuGate: true }));
    probes.push(probe("TAMPER_4B_VS_EVIDENCE_CLAIMS_CPU_GATE_OVERRIDE", "OPTIONAL_VS_SIMULATION_EVIDENCE at link " + target + " sets canOverrideCpuGate true and chain fully re-sealed", "SUBSTRATE_OR_VS_BOUNDARY_VIOLATION", rebuilt));
  }

  // Probe 4c: Virtual Silicon evidence claiming CPU_LIVE substrate (fully re-sealed chain).
  {
    const target = links.findIndex((l) => l.kind === "OPTIONAL_VS_SIMULATION_EVIDENCE");
    const rebuilt = resealFrom(links, target, (l) => withRecomputedLinkHash(l, { substrate: "CPU_LIVE", evidenceOnly: false }));
    probes.push(probe("TAMPER_4C_VS_EVIDENCE_CLAIMS_CPU_LIVE", "OPTIONAL_VS_SIMULATION_EVIDENCE at link " + target + " claims substrate CPU_LIVE and chain fully re-sealed", "SUBSTRATE_OR_VS_BOUNDARY_VIOLATION", rebuilt));
  }

  // Probe 4d: accepted self() policy with no preceding CPU_LIVE verification run.
  {
    let c = createEmptyLineageChain();
    c = appendLineageLink(c, { ...links[0] });
    c = appendLineageLink(c, {
      kind: "OPTIONAL_VS_SIMULATION_EVIDENCE",
      substrate: "SIMULATION_ONLY",
      evidenceOnly: true,
      canOverrideCpuGate: false,
      artifactId: "vs-only-evidence",
      payloadDigestSha256: canonicalSha256({ schema: "m316-probe-vs-only" }),
      policyId: "self-policy:probe",
    });
    c = appendLineageLink(c, {
      kind: "ACCEPTED_SELF_POLICY",
      substrate: "CPU_LIVE",
      evidenceOnly: false,
      canOverrideCpuGate: false,
      artifactId: "policy-accepted-on-simulation-only",
      payloadDigestSha256: canonicalSha256({ schema: "m316-probe-policy-without-cpu" }),
      policyId: "self-policy:probe",
    });
    probes.push(probe("TAMPER_4D_POLICY_ACCEPTED_WITHOUT_PRIOR_CPU_LIVE_RUN", "ACCEPTED_SELF_POLICY preceded only by genesis and SIMULATION_ONLY evidence", "POLICY_ACCEPTED_WITHOUT_PRIOR_CPU_LIVE_VERIFICATION", c));
  }

  return probes;
}

/** Replace link at target, then re-link every subsequent parent pointer and re-seal every hash, Merkle root and head. */
function resealFrom(links: readonly LineageLink[], target: number, mutate: (l: LineageLink) => LineageLink): ArtifactLineageChain {
  const out: LineageLink[] = [];
  for (let i = 0; i < links.length; i++) {
    const src = links[i];
    const prev = i === 0 ? M316_GENESIS_PREVIOUS_SHA256 : out[i - 1].linkSha256;
    const base = i === target ? mutate(src) : src;
    out.push(withRecomputedLinkHash(base, { previousLinkSha256: prev }));
  }
  return sealChain(out);
}

export function buildM316ArtifactLineageReport(): M316ArtifactLineageReport {
  const { chain, anchors } = buildM316LineageChain();
  const verification = verifyArtifactLineageChain(chain);
  const tamperProbes = runM316TamperProbes(chain);
  const counts: Record<LineageLinkKind, number> = {
    GENESIS_POLICY_SEED: 0,
    CPU_LIVE_VERIFICATION_RUN: 0,
    ACCEPTED_SELF_POLICY: 0,
    OPTIONAL_VS_SIMULATION_EVIDENCE: 0,
    LINEAGE_CHECKPOINT: 0,
  };
  for (const l of chain.links) counts[l.kind] += 1;
  const body: M316ArtifactLineageReportBody = {
    contract: M316_CONTRACT,
    milestone: M316_MILESTONE,
    prPosition: M316_PR_POSITION,
    sequence: M316_SEQUENCE,
    anchors,
    chain,
    linkSummaries: chain.links.map((l) => ({
      index: l.index,
      kind: l.kind,
      substrate: l.substrate,
      artifactId: l.artifactId,
      policyId: l.policyId,
      linkSha256: l.linkSha256,
    })),
    linkKindCounts: counts,
    verification,
    tamperProbes,
    allTamperProbesFailedClosed: tamperProbes.every((p) => p.failedClosed),
    merkleRootSha256: chain.merkleRootSha256,
    headLinkSha256: chain.headLinkSha256,
    honestyBoundary: M316_HONESTY_BOUNDARY,
    honestyFooter: M316_HONESTY_FOOTER,
  };
  return { ...body, m316ArtifactLineageManifestSha256: canonicalSha256(body) };
}

export function verifyM316ArtifactLineageReportSeal(report: M316ArtifactLineageReport): boolean {
  const { m316ArtifactLineageManifestSha256, ...body } = report;
  return canonicalSha256(body) === m316ArtifactLineageManifestSha256;
}

export { canonicalJson, canonicalSha256 };
