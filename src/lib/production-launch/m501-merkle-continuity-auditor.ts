/**
 * M501: Cross-Plane Merkle Continuity & Lineage Auditor.
 *
 * M491-M510 Production-Grade Extrapolation Closure, Pilot Evaluation Kit, Telemetry & /evaluate UX,
 * Pass 3, PR 1 of 5 (M501-M505).
 *
 * Verifies the live canonical Merkle roots across the full chain
 *   M380 -> M400 -> M421 -> M440 -> M456 -> M481
 * (each upstream manifest re-verified by its own fail-closed verifier and each root compared with
 * its pinned canonical value), then extends the chain with deterministic M488-M490 portable proof
 * digests. The M488/M489/M490 receipts seal wall-clock CPU timings, process ids, and timing-selected
 * strategies, so their raw receipt digests are not replay-stable; the portable proof digest used
 * here binds only replay-stable evidence: bit-exact output/oracle SHA-256 values, parity flags,
 * workload identities, and (for M490) the standalone package source bytes.
 *
 * All nine links are folded into one chained continuity digest (continuityRootSha256). Any link
 * mismatch, reorder, omission, or root substitution is detected fail-closed.
 */
import { createHash } from "node:crypto";
import { readdirSync, readFileSync, statSync } from "node:fs";
import path from "node:path";
import {
  buildM380NonlinearDynamicsMerkleLineageManifest,
  verifyM380Manifest,
} from "../nonlinear-compute-dynamics/m380-nonlinear-dynamics-merkle-lineage";
import {
  buildM400FoundryDynamicsMerkleLineageManifest,
  verifyM400Manifest,
} from "../nonlinear-foundry/m400-foundry-dynamics-merkle-lineage";
import {
  buildM421VgpuTrajectoryMerkleLineageManifest,
  verifyM421Manifest,
} from "../virtual-gpu-trajectory/m421-vgpu-trajectory-merkle-lineage";
import {
  buildM440EquivalentLinearMerkleLineageManifest,
  verifyM440Manifest,
} from "../equivalent-linear-material/m440-equivalent-linear-merkle-lineage";
import {
  buildM456LaunchMerkleGateManifest,
  verifyM456LaunchMerkleGateManifest,
} from "../commercial-launch/m456-launch-merkle-gate";
import {
  buildM481AethelAssetMerkleLineageManifest,
  verifyM481AethelAssetMerkleLineageManifest,
} from "../aethel-asset/m481-asset-merkle";
import {
  buildM488AccumulatedExperienceAdvantageProof,
  verifyM488ProofManifest,
} from "../aethel-asset/m488-accumulated-experience-advantage";
import {
  runM489PortableEvaluation,
  verifyM489EvaluationReceipt,
} from "../aethel-asset/m489-portable-experience-eval";
import {
  isRecord,
  M433_HONESTY_FOOTER,
  SHA256_RE,
  sha256Json,
} from "../equivalent-linear-material/m433-cpu-live-equivalent-linear-calibrator";

export const M501_CONTRACT = "aethel.production-launch.m501-merkle-continuity-auditor/1" as const;
export const M501_MILESTONE = "M501" as const;
export const M501_SEQUENCE =
  "M491-M510 Production-Grade Extrapolation Closure, Pilot Evaluation Kit, Telemetry & /evaluate UX" as const;
export const M501_PASS = "PASS_3_HORIZONTAL_PRODUCTION_TELEMETRY_DRIFT_GOVERNANCE" as const;
export const M501_HONESTY_FOOTER = M433_HONESTY_FOOTER;
export const M501_CHAIN_SEED = "aethel.production-launch.m501-continuity-chain/1" as const;
export const M490_PACKAGE_DIR = "packages/aethel-experience-evaluator" as const;

export type M501LinkMilestone =
  | "M380"
  | "M400"
  | "M421"
  | "M440"
  | "M456"
  | "M481"
  | "M488"
  | "M489"
  | "M490";

export type M501LinkKind = "CANONICAL_MERKLE_ROOT" | "PORTABLE_PROOF_DIGEST";

export const M501_EXPECTED_CHAIN_ORDER: readonly M501LinkMilestone[] = Object.freeze([
  "M380",
  "M400",
  "M421",
  "M440",
  "M456",
  "M481",
  "M488",
  "M489",
  "M490",
] as const);

/** Pinned canonical Merkle roots (published by the upstream lineage milestones on main). */
export const M501_PINNED_CANONICAL_ROOTS: Readonly<Record<string, string>> = Object.freeze({
  M380: "ea7dab4bce268e8117dd30d5a595b4940024a98d151130429380ed4885b8696e",
  M400: "ea520c3ff4e25d6987055a7c80f4aad29c90063e3306cf6255d665c4b317ec27",
  M421: "231a053e647f3751dca9afcf67f932241bb0c462e2784ff015e9db18df474392",
  M440: "24a3535d5da522948d0cc1ce0139dee52285814eacb63bda3db3d553974bda1e",
  M456: "499bae63292463e302845d8a112d91cc362cf104f7251f5b39b246839bb7e6ac",
  M481: "1db7893953f2fdad166a6d4f1c828d750ecdfaac45a1dca20a7a406781abde5d",
});

export interface M501ContinuityLink {
  readonly linkIndex: number;
  readonly milestone: M501LinkMilestone;
  readonly kind: M501LinkKind;
  readonly planeName: string;
  readonly digestSha256: string;
  readonly pinnedCanonicalSha256: string | null;
  readonly pinnedMatched: boolean;
  readonly upstreamManifestVerified: boolean;
  readonly digestBasis: string;
  readonly previousChainSha256: string;
  readonly chainSha256: string;
}

export interface M501MismatchProbeResult {
  readonly probeId: string;
  readonly description: string;
  readonly detectedFailClosed: boolean;
  readonly detectionCodes: readonly string[];
}

export interface M501PortableEvidence {
  readonly m488ProofAccepted: boolean;
  readonly m488AllParity: boolean;
  readonly m488RunCount: number;
  readonly m489ReceiptAccepted: boolean;
  readonly m489AllParity: boolean;
  readonly m489BoundaryVerified: boolean;
  readonly m490PackageFileCount: number;
  readonly m490PackageFiles: readonly string[];
  readonly timingDependentReceiptDigestsExcluded: true;
}

export interface M501MerkleContinuityManifest {
  readonly contract: typeof M501_CONTRACT;
  readonly milestone: typeof M501_MILESTONE;
  readonly sequence: typeof M501_SEQUENCE;
  readonly pass: typeof M501_PASS;
  readonly chainOrder: readonly M501LinkMilestone[];
  readonly links: readonly M501ContinuityLink[];
  readonly linkCount: number;
  readonly canonicalRootLinkCount: number;
  readonly portableProofLinkCount: number;
  readonly allPinnedCanonicalRootsMatched: boolean;
  readonly allUpstreamManifestsVerified: boolean;
  readonly chainOrderIntact: boolean;
  readonly continuityRootSha256: string;
  readonly continuityVerified: boolean;
  readonly portableEvidence: M501PortableEvidence;
  readonly mismatchGate: Readonly<{
    totalProbeCount: number;
    detectedProbeCount: number;
    allMismatchProbesDetectedFailClosed: boolean;
    probes: readonly M501MismatchProbeResult[];
  }>;
  readonly honesty: Readonly<{
    liveExecutionSubstrate: "CPU_LIVE";
    modelMode: "SIMULATION_ONLY";
    evidenceOnly: true;
    canOverrideCpuGate: false;
    customerSavingsStatus: "UNMEASURED_UNTIL_CUSTOMER_RUN";
    acquisitionGate: "LOCKED (0 of 5)";
    physicalBoardStatus: "needs real board";
  }>;
  readonly honestyFooter: typeof M501_HONESTY_FOOTER;
  readonly wallClockExcludedFromDigest: true;
  readonly m501MerkleContinuityManifestSha256: string;
}

export interface M501Verification {
  readonly accepted: boolean;
  readonly rejectionCodes: readonly string[];
}

export interface M501ChainStepInput {
  readonly milestone: string;
  readonly digestSha256: string;
}

function sha256Text(text: string): string {
  return createHash("sha256").update(text, "utf8").digest("hex");
}

export function computeM501ContinuityChain(links: readonly M501ChainStepInput[]): readonly string[] {
  const chain: string[] = [];
  let previous = sha256Text(M501_CHAIN_SEED);
  for (const link of links) {
    previous = sha256Text(previous + "|" + link.milestone + "|" + link.digestSha256);
    chain.push(previous);
  }
  return chain;
}

export interface M501ContinuityAudit {
  readonly accepted: boolean;
  readonly codes: readonly string[];
  readonly recomputedRootSha256: string;
}

/** Fail-closed audit of an ordered link list against the pinned canonical chain. */
export function auditM501ContinuityLinks(
  links: readonly M501ChainStepInput[],
  claimedRootSha256: string,
): M501ContinuityAudit {
  const codes: string[] = [];
  if (links.length !== M501_EXPECTED_CHAIN_ORDER.length) codes.push("REJECTED_LINK_COUNT_MISMATCH");
  links.forEach((link, idx) => {
    if (link.milestone !== M501_EXPECTED_CHAIN_ORDER[idx]) codes.push("REJECTED_CHAIN_ORDER_MISMATCH_" + String(idx));
    if (!SHA256_RE.test(link.digestSha256)) codes.push("REJECTED_MALFORMED_DIGEST_" + String(idx));
    const pinned = M501_PINNED_CANONICAL_ROOTS[link.milestone];
    if (pinned !== undefined && pinned !== link.digestSha256) {
      codes.push("REJECTED_CANONICAL_ROOT_MISMATCH_" + link.milestone);
    }
  });
  const chain = computeM501ContinuityChain(links);
  const recomputedRootSha256 = chain.length > 0 ? chain[chain.length - 1] : sha256Text(M501_CHAIN_SEED);
  if (recomputedRootSha256 !== claimedRootSha256) codes.push("REJECTED_CONTINUITY_ROOT_MISMATCH");
  return { accepted: codes.length === 0, codes: Object.freeze(codes), recomputedRootSha256 };
}

interface PortableRow {
  readonly workloadId: string;
  readonly armAOutput: string;
  readonly armBOutput: string;
  readonly armAOracle: string;
  readonly armBOracle: string;
  readonly armAParity: boolean;
  readonly armBParity: boolean;
}

function portableRow(row: {
  readonly workloadId: string;
  readonly armA: { readonly outputSha256: string; readonly oracleSha256: string; readonly bitExactParity: boolean };
  readonly armB: { readonly outputSha256: string; readonly oracleSha256: string; readonly bitExactParity: boolean };
}): PortableRow {
  return {
    workloadId: row.workloadId,
    armAOutput: row.armA.outputSha256,
    armBOutput: row.armB.outputSha256,
    armAOracle: row.armA.oracleSha256,
    armBOracle: row.armB.oracleSha256,
    armAParity: row.armA.bitExactParity,
    armBParity: row.armB.bitExactParity,
  };
}

export function computeM488PortableProofDigest(
  proof: ReturnType<typeof buildM488AccumulatedExperienceAdvantageProof>,
): string {
  return sha256Json({
    milestone: "M488",
    contract: proof.contract,
    basis: "BIT_EXACT_OUTPUT_AND_ORACLE_EVIDENCE",
    runs: proof.runs.map((run, runIndex) => ({ runIndex, rows: run.map((row) => portableRow(row)) })),
  });
}

export function computeM489PortableProofDigest(receipt: ReturnType<typeof runM489PortableEvaluation>): string {
  return sha256Json({
    milestone: "M489",
    contract: receipt.contract,
    basis: "BIT_EXACT_OUTPUT_AND_ORACLE_EVIDENCE",
    intakeSha256: receipt.intakeSha256,
    rows: receipt.results.map((row) => portableRow(row)),
  });
}

export interface M490PackageDigest {
  readonly packageSha256: string;
  readonly files: readonly string[];
}

export function computeM490StandalonePackageDigest(repoRoot: string = process.cwd()): M490PackageDigest {
  const root = path.join(repoRoot, M490_PACKAGE_DIR);
  const files: string[] = [];
  const walk = (dir: string): void => {
    for (const name of readdirSync(dir).sort()) {
      const full = path.join(dir, name);
      if (statSync(full).isDirectory()) walk(full);
      else files.push(full);
    }
  };
  walk(root);
  const relative = files.map((f) => path.relative(root, f).split(path.sep).join("/")).sort();
  const hash = createHash("sha256");
  hash.update("aethel.production-launch.m501-m490-standalone-package/1\u0000", "utf8");
  for (const rel of relative) {
    hash.update(rel, "utf8");
    hash.update("\u0000", "utf8");
    hash.update(createHash("sha256").update(readFileSync(path.join(root, rel))).digest("hex"), "utf8");
    hash.update("\u0000", "utf8");
  }
  return { packageSha256: hash.digest("hex"), files: Object.freeze(relative) };
}

function flipHex(value: string): string {
  return (value.startsWith("0") ? "1" : "0") + value.slice(1);
}

function runMismatchProbes(
  links: readonly M501ChainStepInput[],
  root: string,
): readonly M501MismatchProbeResult[] {
  const probes: M501MismatchProbeResult[] = [];
  const record = (probeId: string, description: string, audit: M501ContinuityAudit): void => {
    probes.push({
      probeId,
      description,
      detectedFailClosed: !audit.accepted,
      detectionCodes: audit.codes,
    });
  };

  M501_EXPECTED_CHAIN_ORDER.forEach((milestone, idx) => {
    const mutated = links.map((l, i) => (i === idx ? { ...l, digestSha256: flipHex(l.digestSha256) } : l));
    record("M501_LINK_DIGEST_FLIP_" + milestone, "Flip one hex digit of the " + milestone + " link digest", auditM501ContinuityLinks(mutated, root));
  });

  const swapped = links.map((l) => ({ ...l }));
  const tmp = swapped[1];
  swapped[1] = swapped[2];
  swapped[2] = tmp;
  record("M501_LINK_REORDER", "Swap the M400 and M421 links", auditM501ContinuityLinks(swapped, root));

  record("M501_LINK_OMITTED", "Drop the M481 link", auditM501ContinuityLinks(links.filter((l) => l.milestone !== "M481"), root));
  record("M501_ROOT_SUBSTITUTED", "Substitute the claimed continuity root", auditM501ContinuityLinks(links, flipHex(root)));
  record(
    "M501_LINK_DUPLICATED",
    "Duplicate the M440 link in place of M456",
    auditM501ContinuityLinks(links.map((l) => (l.milestone === "M456" ? { ...links[3] } : l)), root),
  );
  record(
    "M501_MALFORMED_DIGEST",
    "Replace the M489 portable digest with a non-hex value",
    auditM501ContinuityLinks(links.map((l) => (l.milestone === "M489" ? { ...l, digestSha256: "not-a-sha256" } : l)), root),
  );
  return Object.freeze(probes);
}

let cachedM501: Promise<M501MerkleContinuityManifest> | null = null;

export function buildM501MerkleContinuityManifest(): Promise<M501MerkleContinuityManifest> {
  if (cachedM501 === null) cachedM501 = buildM501MerkleContinuityManifestUncached();
  return cachedM501;
}

export async function buildM501MerkleContinuityManifestUncached(): Promise<M501MerkleContinuityManifest> {
  const m380 = await buildM380NonlinearDynamicsMerkleLineageManifest();
  const m400 = await buildM400FoundryDynamicsMerkleLineageManifest();
  const m421 = await buildM421VgpuTrajectoryMerkleLineageManifest();
  const m440 = await buildM440EquivalentLinearMerkleLineageManifest();
  const m456 = await buildM456LaunchMerkleGateManifest();
  const m481 = await buildM481AethelAssetMerkleLineageManifest();

  const verified380 = (await verifyM380Manifest(m380)).accepted;
  const verified400 = (await verifyM400Manifest(m400)).accepted;
  const verified421 = (await verifyM421Manifest(m421)).accepted;
  const verified440 = (await verifyM440Manifest(m440)).accepted;
  const verified456 = verifyM456LaunchMerkleGateManifest(m456).valid;
  const verified481 = (await verifyM481AethelAssetMerkleLineageManifest(m481)).accepted;

  const m488 = buildM488AccumulatedExperienceAdvantageProof();
  const m488Accepted = verifyM488ProofManifest(m488).accepted;
  const m489 = runM489PortableEvaluation({
    intake: { presetId: "portable-pack", measuredRepeats: 3 },
    boundaryMode: "STATELESS_FRESH_EVALUATOR_BOUNDARY",
  });
  const m489Accepted = verifyM489EvaluationReceipt(m489).accepted;
  const m490 = computeM490StandalonePackageDigest();

  const raw: readonly Readonly<{
    milestone: M501LinkMilestone;
    kind: M501LinkKind;
    planeName: string;
    digestSha256: string;
    upstreamManifestVerified: boolean;
    digestBasis: string;
  }>[] = [
    { milestone: "M380", kind: "CANONICAL_MERKLE_ROOT", planeName: "Nonlinear compute dynamics lineage", digestSha256: m380.lineage.merkleRootSha256, upstreamManifestVerified: verified380, digestBasis: "LIVE_MERKLE_ROOT" },
    { milestone: "M400", kind: "CANONICAL_MERKLE_ROOT", planeName: "Nonlinear foundry dynamics lineage", digestSha256: m400.lineage.merkleRootSha256, upstreamManifestVerified: verified400, digestBasis: "LIVE_MERKLE_ROOT" },
    { milestone: "M421", kind: "CANONICAL_MERKLE_ROOT", planeName: "Virtual accelerator trajectory lineage (SIMULATION_ONLY)", digestSha256: m421.lineage.merkleRootSha256, upstreamManifestVerified: verified421, digestBasis: "LIVE_MERKLE_ROOT" },
    { milestone: "M440", kind: "CANONICAL_MERKLE_ROOT", planeName: "Equivalent-linear material lineage", digestSha256: m440.lineage.merkleRootSha256, upstreamManifestVerified: verified440, digestBasis: "LIVE_MERKLE_ROOT" },
    { milestone: "M456", kind: "CANONICAL_MERKLE_ROOT", planeName: "Commercial launch lineage", digestSha256: m456.lineage.merkleRootSha256, upstreamManifestVerified: verified456, digestBasis: "LIVE_MERKLE_ROOT" },
    { milestone: "M481", kind: "CANONICAL_MERKLE_ROOT", planeName: "Aethel asset lineage", digestSha256: m481.lineage.merkleRootSha256, upstreamManifestVerified: verified481, digestBasis: "LIVE_MERKLE_ROOT" },
    { milestone: "M488", kind: "PORTABLE_PROOF_DIGEST", planeName: "Accumulated-experience advantage proof", digestSha256: computeM488PortableProofDigest(m488), upstreamManifestVerified: m488Accepted, digestBasis: "BIT_EXACT_OUTPUT_AND_ORACLE_EVIDENCE" },
    { milestone: "M489", kind: "PORTABLE_PROOF_DIGEST", planeName: "Portable accumulated-experience evaluation receipt", digestSha256: computeM489PortableProofDigest(m489), upstreamManifestVerified: m489Accepted, digestBasis: "BIT_EXACT_OUTPUT_AND_ORACLE_EVIDENCE" },
    { milestone: "M490", kind: "PORTABLE_PROOF_DIGEST", planeName: "Standalone outside-the-repository evaluator package", digestSha256: m490.packageSha256, upstreamManifestVerified: m490.files.length > 0, digestBasis: "STANDALONE_PACKAGE_SOURCE_BYTES" },
  ];

  const chainInputs: M501ChainStepInput[] = raw.map((r) => ({ milestone: r.milestone, digestSha256: r.digestSha256 }));
  const chain = computeM501ContinuityChain(chainInputs);
  const seed = sha256Text(M501_CHAIN_SEED);

  const links: M501ContinuityLink[] = raw.map((r, idx) => {
    const pinned = M501_PINNED_CANONICAL_ROOTS[r.milestone] ?? null;
    return Object.freeze({
      linkIndex: idx,
      milestone: r.milestone,
      kind: r.kind,
      planeName: r.planeName,
      digestSha256: r.digestSha256,
      pinnedCanonicalSha256: pinned,
      pinnedMatched: pinned === null ? true : pinned === r.digestSha256,
      upstreamManifestVerified: r.upstreamManifestVerified,
      digestBasis: r.digestBasis,
      previousChainSha256: idx === 0 ? seed : chain[idx - 1],
      chainSha256: chain[idx],
    });
  });

  const continuityRootSha256 = chain[chain.length - 1];
  const audit = auditM501ContinuityLinks(chainInputs, continuityRootSha256);
  const canonicalLinks = links.filter((l) => l.kind === "CANONICAL_MERKLE_ROOT");
  const allPinnedCanonicalRootsMatched = canonicalLinks.every((l) => l.pinnedMatched);
  const allUpstreamManifestsVerified = links.every((l) => l.upstreamManifestVerified);
  const chainOrderIntact = links.every((l, idx) => l.milestone === M501_EXPECTED_CHAIN_ORDER[idx]);
  const probes = runMismatchProbes(chainInputs, continuityRootSha256);
  const detectedProbeCount = probes.filter((p) => p.detectedFailClosed).length;

  const body: Omit<M501MerkleContinuityManifest, "m501MerkleContinuityManifestSha256"> = {
    contract: M501_CONTRACT,
    milestone: M501_MILESTONE,
    sequence: M501_SEQUENCE,
    pass: M501_PASS,
    chainOrder: M501_EXPECTED_CHAIN_ORDER,
    links: Object.freeze(links),
    linkCount: links.length,
    canonicalRootLinkCount: canonicalLinks.length,
    portableProofLinkCount: links.length - canonicalLinks.length,
    allPinnedCanonicalRootsMatched,
    allUpstreamManifestsVerified,
    chainOrderIntact,
    continuityRootSha256,
    continuityVerified: audit.accepted && allPinnedCanonicalRootsMatched && allUpstreamManifestsVerified && chainOrderIntact,
    portableEvidence: Object.freeze({
      m488ProofAccepted: m488Accepted,
      m488AllParity: m488.allParity,
      m488RunCount: m488.runs.length,
      m489ReceiptAccepted: m489Accepted,
      m489AllParity: m489.allParity,
      m489BoundaryVerified: m489.boundaryVerified,
      m490PackageFileCount: m490.files.length,
      m490PackageFiles: m490.files,
      timingDependentReceiptDigestsExcluded: true as const,
    }),
    mismatchGate: Object.freeze({
      totalProbeCount: probes.length,
      detectedProbeCount,
      allMismatchProbesDetectedFailClosed: detectedProbeCount === probes.length,
      probes,
    }),
    honesty: Object.freeze({
      liveExecutionSubstrate: "CPU_LIVE" as const,
      modelMode: "SIMULATION_ONLY" as const,
      evidenceOnly: true as const,
      canOverrideCpuGate: false as const,
      customerSavingsStatus: "UNMEASURED_UNTIL_CUSTOMER_RUN" as const,
      acquisitionGate: "LOCKED (0 of 5)" as const,
      physicalBoardStatus: "needs real board" as const,
    }),
    honestyFooter: M501_HONESTY_FOOTER,
    wallClockExcludedFromDigest: true as const,
  };

  return Object.freeze({ ...body, m501MerkleContinuityManifestSha256: sha256Json(body) });
}

export async function verifyM501MerkleContinuityManifest(candidate: unknown): Promise<M501Verification> {
  const codes: string[] = [];
  if (!isRecord(candidate)) return { accepted: false, rejectionCodes: ["REJECTED_MALFORMED_MANIFEST"] };
  const { m501MerkleContinuityManifestSha256: claimed, ...rest } = candidate;
  if (typeof claimed !== "string" || claimed !== sha256Json(rest)) codes.push("REJECTED_MANIFEST_DIGEST_MISMATCH");
  if (candidate.contract !== M501_CONTRACT) codes.push("REJECTED_CONTRACT_MISMATCH");
  const linksRaw = candidate.links;
  if (!Array.isArray(linksRaw)) {
    codes.push("REJECTED_LINKS_MISSING");
  } else {
    const inputs: M501ChainStepInput[] = [];
    for (const l of linksRaw) {
      if (!isRecord(l) || typeof l.milestone !== "string" || typeof l.digestSha256 !== "string") {
        codes.push("REJECTED_MALFORMED_LINK");
        continue;
      }
      inputs.push({ milestone: l.milestone, digestSha256: l.digestSha256 });
    }
    const claimedRoot = typeof candidate.continuityRootSha256 === "string" ? candidate.continuityRootSha256 : "";
    const audit = auditM501ContinuityLinks(inputs, claimedRoot);
    for (const c of audit.codes) codes.push(c);
  }
  if (candidate.continuityVerified !== true) codes.push("REJECTED_CONTINUITY_NOT_VERIFIED");
  const honesty = candidate.honesty;
  if (!isRecord(honesty) || honesty.canOverrideCpuGate !== false || honesty.liveExecutionSubstrate !== "CPU_LIVE") {
    codes.push("REJECTED_HONESTY_BOUNDARY");
  }
  const live = await buildM501MerkleContinuityManifest();
  if (candidate.continuityRootSha256 !== live.continuityRootSha256) codes.push("REJECTED_LIVE_CONTINUITY_ROOT_DRIFT");
  if (claimed !== live.m501MerkleContinuityManifestSha256) codes.push("REJECTED_LIVE_MANIFEST_DRIFT");
  return { accepted: codes.length === 0, rejectionCodes: Object.freeze(codes) };
}
