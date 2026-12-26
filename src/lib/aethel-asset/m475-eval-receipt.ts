import {
  M473_HONESTY_FOOTER,
  M473_PASS,
  M473_SEQUENCE,
  SHA256_HEX_RE,
  canonicalSha256,
  isPlainRecord,
  sha256Hex,
  verifyHonestyMarkers,
  type EvalHonestyMarkers,
} from "./m473-eval-spec";
import {
  M474_CONTRACT,
  runM474SelfContainedEval,
  runM474SelfContainedEvalUncached,
  verifyM474EvalRun,
  type EvalClassResult,
  type EvalRankSummary,
  type EvalUpstreamAnchors,
  type M474EvalRunManifest,
} from "./m474-eval-runner";

export const M475_CONTRACT = "aethel.aethel-asset.m475-portable-eval-proof-receipt/1" as const;
export const M475_MILESTONE = "M475" as const;
export const M475_PR_POSITION = "Pass 2, PR 3 of 5" as const;

export interface EvalMerkleLeaf {
  readonly index: number;
  readonly leafId: string;
  readonly bodySha256: string;
  readonly leafHash: string;
}

export interface EvalMerkleProofStep {
  readonly direction: "LEFT" | "RIGHT";
  readonly siblingHash: string;
}

export interface EvalMerkleInclusionProof {
  readonly leafIndex: number;
  readonly leafId: string;
  readonly leafHash: string;
  readonly steps: readonly EvalMerkleProofStep[];
}

export interface M475EvalProofReceipt {
  readonly schemaVersion: "m475-portable-eval-proof-receipt-v1";
  readonly contract: typeof M475_CONTRACT;
  readonly milestone: typeof M475_MILESTONE;
  readonly sequence: typeof M473_SEQUENCE;
  readonly pass: typeof M473_PASS;
  readonly prPosition: typeof M475_PR_POSITION;
  readonly sourceEvalContract: typeof M474_CONTRACT;
  readonly specInputSha256: string;
  readonly evalOutputSha256: string;
  readonly anchors: EvalUpstreamAnchors;
  readonly summary: Readonly<{
    overallEquivalentLinearRmse: number;
    overallPureLinearRmse: number;
    overallGlobalNonlinearRmse: number;
    overallPromotion: "PROMOTED" | "NOT_PROMOTED";
    secantHeldOutKendallTau: number;
    secantFullCatalogKendallTau: number;
    heldOutInversionCount: number;
    heldOutTop1Hit: boolean;
    aggregateFiveTermValueScore: number;
    allExactnessVerified: boolean;
    allThresholdsMet: boolean;
  }>;
  readonly classResults: readonly EvalClassResult[];
  readonly rankSummary: EvalRankSummary;
  readonly preservedNonWinDisclosures: readonly string[];
  readonly merkleLeaves: readonly EvalMerkleLeaf[];
  readonly inclusionProofs: readonly EvalMerkleInclusionProof[];
  readonly merkleRootSha256: string;
  readonly honesty: EvalHonestyMarkers;
  readonly honestyFooter: typeof M473_HONESTY_FOOTER;
  readonly receiptSha256: string;
}

export interface M475Verification {
  readonly valid: boolean;
  readonly reasons: readonly string[];
}

export interface M475ReplayResult {
  readonly valid: boolean;
  readonly exactReplayMatch: boolean;
  readonly recomputedReceiptSha256: string;
  readonly recomputedMerkleRootSha256: string;
  readonly reasons: readonly string[];
}

export function evalMerkleLeafHash(leafId: string, bodySha256: string): string {
  return sha256Hex("aethel-eval-leaf:v1:" + leafId + ":" + bodySha256);
}

export function evalMerkleNodeHash(left: string, right: string): string {
  return sha256Hex("aethel-eval-node:v1:" + left + ":" + right);
}

export function computeEvalMerkleRoot(leafHashes: readonly string[]): string {
  if (leafHashes.length === 0) {
    throw new Error("M475: cannot compute Merkle root of empty leaf set");
  }
  let level = [...leafHashes];
  while (level.length > 1) {
    const next: string[] = [];
    for (let i = 0; i < level.length; i += 2) {
      const left = level[i];
      const right = level[i + 1] ?? level[i];
      next.push(evalMerkleNodeHash(left, right));
    }
    level = next;
  }
  return level[0];
}

export function buildEvalInclusionProof(
  leaves: readonly EvalMerkleLeaf[],
  leafIndex: number,
): EvalMerkleInclusionProof {
  if (leafIndex < 0 || leafIndex >= leaves.length) {
    throw new Error("M475: leafIndex out of bounds: " + String(leafIndex));
  }
  const steps: EvalMerkleProofStep[] = [];
  let idx = leafIndex;
  let level = leaves.map((l) => l.leafHash);
  while (level.length > 1) {
    const isRight = idx % 2 === 1;
    const siblingIdx = isRight ? idx - 1 : Math.min(idx + 1, level.length - 1);
    steps.push(
      Object.freeze({
        direction: isRight ? "LEFT" : "RIGHT",
        siblingHash: level[siblingIdx],
      }),
    );
    const next: string[] = [];
    for (let i = 0; i < level.length; i += 2) {
      const left = level[i];
      const right = level[i + 1] ?? level[i];
      next.push(evalMerkleNodeHash(left, right));
    }
    level = next;
    idx = Math.floor(idx / 2);
  }
  const leaf = leaves[leafIndex];
  return Object.freeze({
    leafIndex,
    leafId: leaf.leafId,
    leafHash: leaf.leafHash,
    steps: Object.freeze(steps),
  });
}

export function verifyEvalInclusionProof(
  proof: EvalMerkleInclusionProof,
  expectedRoot: string,
): boolean {
  if (!SHA256_HEX_RE.test(proof.leafHash) || !SHA256_HEX_RE.test(expectedRoot)) {
    return false;
  }
  let current = proof.leafHash;
  for (const step of proof.steps) {
    if (!SHA256_HEX_RE.test(step.siblingHash)) return false;
    current =
      step.direction === "LEFT"
        ? evalMerkleNodeHash(step.siblingHash, current)
        : evalMerkleNodeHash(current, step.siblingHash);
  }
  return current === expectedRoot;
}

function buildCanonicalLeaves(run: M474EvalRunManifest): EvalMerkleLeaf[] {
  const entries: readonly { readonly leafId: string; readonly bodySha256: string }[] = [
    { leafId: "spec-pack", bodySha256: run.specInputSha256 },
    ...run.classResults.map((c) => ({
      leafId: "class:" + c.classId,
      bodySha256: c.classResultSha256,
    })),
    { leafId: "rank-summary", bodySha256: run.rankSummary.rankSummarySha256 },
    { leafId: "upstream-anchors", bodySha256: canonicalSha256(run.anchors) },
    {
      leafId: "honesty-boundary",
      bodySha256: canonicalSha256({ honesty: run.honesty, honestyFooter: run.honestyFooter }),
    },
  ];
  return entries.map((e, index) =>
    Object.freeze({
      index,
      leafId: e.leafId,
      bodySha256: e.bodySha256,
      leafHash: evalMerkleLeafHash(e.leafId, e.bodySha256),
    }),
  );
}

let cachedReceipt: M475EvalProofReceipt | null = null;

export function buildM475EvalProofReceiptUncached(
  run: M474EvalRunManifest = runM474SelfContainedEvalUncached(),
): M475EvalProofReceipt {
  const runCheck = verifyM474EvalRun(run);
  if (!runCheck.valid) {
    throw new Error("M475: cannot seal invalid M474 eval run: " + runCheck.reasons.join(","));
  }

  const merkleLeaves = Object.freeze(buildCanonicalLeaves(run));
  const merkleRootSha256 = computeEvalMerkleRoot(merkleLeaves.map((l) => l.leafHash));
  const inclusionProofs = Object.freeze(
    merkleLeaves.map((_, idx) => buildEvalInclusionProof(merkleLeaves, idx)),
  );

  const body = {
    schemaVersion: "m475-portable-eval-proof-receipt-v1" as const,
    contract: M475_CONTRACT,
    milestone: M475_MILESTONE,
    sequence: M473_SEQUENCE,
    pass: M473_PASS,
    prPosition: M475_PR_POSITION,
    sourceEvalContract: M474_CONTRACT,
    specInputSha256: run.specInputSha256,
    evalOutputSha256: run.evalOutputSha256,
    anchors: run.anchors,
    summary: Object.freeze({
      overallEquivalentLinearRmse: run.overallEquivalentLinearRmse,
      overallPureLinearRmse: run.overallPureLinearRmse,
      overallGlobalNonlinearRmse: run.overallGlobalNonlinearRmse,
      overallPromotion: run.overallPromotion,
      secantHeldOutKendallTau: run.rankSummary.secantHeldOutKendallTau,
      secantFullCatalogKendallTau: run.rankSummary.secantFullCatalogKendallTau,
      heldOutInversionCount: run.rankSummary.heldOutInversionCount,
      heldOutTop1Hit: run.rankSummary.heldOutTop1Hit,
      aggregateFiveTermValueScore: run.aggregateFiveTermValueScore,
      allExactnessVerified: run.allExactnessVerified,
      allThresholdsMet: run.allThresholdsMet,
    }),
    classResults: run.classResults,
    rankSummary: run.rankSummary,
    preservedNonWinDisclosures: run.preservedNonWinDisclosures,
    merkleLeaves,
    inclusionProofs,
    merkleRootSha256,
    honesty: run.honesty,
    honestyFooter: run.honestyFooter,
  };

  return Object.freeze({
    ...body,
    receiptSha256: canonicalSha256(body),
  });
}

export function buildM475EvalProofReceipt(): M475EvalProofReceipt {
  if (cachedReceipt === null) {
    cachedReceipt = buildM475EvalProofReceiptUncached(runM474SelfContainedEval());
  }
  return cachedReceipt;
}

export function verifyM475EvalProofReceipt(candidate: unknown): M475Verification {
  const reasons: string[] = [];
  if (!isPlainRecord(candidate)) {
    return { valid: false, reasons: ["NOT_A_RECORD"] };
  }
  if (candidate.contract !== M475_CONTRACT) reasons.push("CONTRACT_MISMATCH");
  if (candidate.milestone !== M475_MILESTONE) reasons.push("MILESTONE_MISMATCH");
  if (candidate.honestyFooter !== M473_HONESTY_FOOTER) reasons.push("HONESTY_FOOTER_MISMATCH");
  reasons.push(...verifyHonestyMarkers(candidate.honesty));

  if (typeof candidate.specInputSha256 !== "string" || !SHA256_HEX_RE.test(candidate.specInputSha256)) {
    reasons.push("INVALID_SPEC_INPUT_DIGEST");
  }
  if (typeof candidate.evalOutputSha256 !== "string" || !SHA256_HEX_RE.test(candidate.evalOutputSha256)) {
    reasons.push("INVALID_EVAL_OUTPUT_DIGEST");
  }
  if (typeof candidate.merkleRootSha256 !== "string" || !SHA256_HEX_RE.test(candidate.merkleRootSha256)) {
    reasons.push("INVALID_MERKLE_ROOT_FORMAT");
  }

  const leaves = candidate.merkleLeaves;
  const proofs = candidate.inclusionProofs;
  if (!Array.isArray(leaves) || leaves.length !== 8) {
    reasons.push("INVALID_MERKLE_LEAF_COUNT");
  } else if (!Array.isArray(proofs) || proofs.length !== leaves.length) {
    reasons.push("INCLUSION_PROOF_COUNT_MISMATCH");
  } else {
    const leafHashes: string[] = [];
    for (let i = 0; i < leaves.length; i += 1) {
      const leaf = leaves[i];
      const proof = proofs[i];
      if (
        !isPlainRecord(leaf) ||
        typeof leaf.leafId !== "string" ||
        typeof leaf.bodySha256 !== "string" ||
        typeof leaf.leafHash !== "string"
      ) {
        reasons.push("INVALID_LEAF_ENTRY:" + String(i));
        continue;
      }
      const expectedHash = evalMerkleLeafHash(leaf.leafId, leaf.bodySha256);
      if (leaf.leafHash !== expectedHash) {
        reasons.push("LEAF_HASH_MISMATCH:" + leaf.leafId);
      }
      leafHashes.push(leaf.leafHash);

      if (
        !isPlainRecord(proof) ||
        proof.leafIndex !== i ||
        proof.leafId !== leaf.leafId ||
        proof.leafHash !== leaf.leafHash ||
        !Array.isArray(proof.steps)
      ) {
        reasons.push("INVALID_PROOF_STRUCTURE:" + leaf.leafId);
        continue;
      }
      const typedProof = proof as unknown as EvalMerkleInclusionProof;
      if (
        typeof candidate.merkleRootSha256 === "string" &&
        !verifyEvalInclusionProof(typedProof, candidate.merkleRootSha256)
      ) {
        reasons.push("MERKLE_INCLUSION_PROOF_FAILED:" + leaf.leafId);
      }
    }
    if (
      leafHashes.length === leaves.length &&
      typeof candidate.merkleRootSha256 === "string" &&
      computeEvalMerkleRoot(leafHashes) !== candidate.merkleRootSha256
    ) {
      reasons.push("MERKLE_ROOT_MISMATCH");
    }
  }

  const providedReceiptSha = candidate.receiptSha256;
  if (typeof providedReceiptSha !== "string" || !SHA256_HEX_RE.test(providedReceiptSha)) {
    reasons.push("INVALID_RECEIPT_DIGEST_FORMAT");
  } else {
    const body = { ...candidate };
    delete body.receiptSha256;
    if (canonicalSha256(body) !== providedReceiptSha) {
      reasons.push("RECEIPT_DIGEST_MISMATCH");
    }
  }

  return { valid: reasons.length === 0, reasons };
}

export function recomputeAndVerifyReceipt(candidate: unknown): M475ReplayResult {
  const fresh = buildM475EvalProofReceiptUncached();
  const structural = verifyM475EvalProofReceipt(candidate);
  const reasons: string[] = [...structural.reasons];

  if (isPlainRecord(candidate)) {
    if (candidate.specInputSha256 !== fresh.specInputSha256) {
      reasons.push("REPLAY_SPEC_INPUT_MISMATCH");
    }
    if (candidate.evalOutputSha256 !== fresh.evalOutputSha256) {
      reasons.push("REPLAY_EVAL_OUTPUT_MISMATCH");
    }
    if (candidate.merkleRootSha256 !== fresh.merkleRootSha256) {
      reasons.push("REPLAY_MERKLE_ROOT_MISMATCH");
    }
    if (candidate.receiptSha256 !== fresh.receiptSha256) {
      reasons.push("REPLAY_RECEIPT_SHA_MISMATCH");
    }
  }

  return {
    valid: reasons.length === 0,
    exactReplayMatch: reasons.length === 0,
    recomputedReceiptSha256: fresh.receiptSha256,
    recomputedMerkleRootSha256: fresh.merkleRootSha256,
    reasons,
  };
}
