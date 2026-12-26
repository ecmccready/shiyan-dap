import {
  EVAL_CLASS_IDS,
  M473_HONESTY_FOOTER,
  M473_PASS,
  M473_SEQUENCE,
  SHA256_HEX_RE,
  canonicalSha256,
  isPlainRecord,
  round12,
  verifyHonestyMarkers,
  type EvalHonestyMarkers,
} from "./m473-eval-spec";
import {
  M475_CONTRACT,
  buildM475EvalProofReceipt,
  buildM475EvalProofReceiptUncached,
  recomputeAndVerifyReceipt,
  verifyM475EvalProofReceipt,
  type M475EvalProofReceipt,
} from "./m475-eval-receipt";

export const M476_CONTRACT = "aethel.aethel-asset.m476-independent-auditor-verifier/1" as const;
export const M476_MILESTONE = "M476" as const;
export const M476_PR_POSITION = "Pass 2, PR 4 of 5" as const;

export type AuditorVerdictStatus = "VERIFIED_AUDIT_PASS" | "AUDIT_REJECTED_FAIL_CLOSED";

export interface AuditorCheckItem {
  readonly checkId: string;
  readonly passed: boolean;
  readonly detail: string;
}

export interface M476AuditorVerdict {
  readonly verdict: AuditorVerdictStatus;
  readonly passed: boolean;
  readonly receiptSha256: string | null;
  readonly merkleRootSha256: string | null;
  readonly checks: readonly AuditorCheckItem[];
  readonly failureReasons: readonly string[];
  readonly plainLanguageSummary: string;
  readonly buyerDisclosureNote: string;
  readonly verdictSha256: string;
}

export interface M476AuditorReportManifest {
  readonly schemaVersion: "m476-independent-auditor-report-v1";
  readonly contract: typeof M476_CONTRACT;
  readonly milestone: typeof M476_MILESTONE;
  readonly sequence: typeof M473_SEQUENCE;
  readonly pass: typeof M473_PASS;
  readonly prPosition: typeof M476_PR_POSITION;
  readonly auditedReceiptContract: typeof M475_CONTRACT;
  readonly auditedReceiptSha256: string;
  readonly auditedMerkleRootSha256: string;
  readonly independentAudit: M476AuditorVerdict;
  readonly deterministicReplayVerified: boolean;
  readonly honesty: EvalHonestyMarkers;
  readonly honestyFooter: typeof M473_HONESTY_FOOTER;
  readonly auditorReportSha256: string;
}

export interface M476Verification {
  readonly valid: boolean;
  readonly reasons: readonly string[];
}

function checkEmbeddedLeafBindings(candidate: Record<string, unknown>): string[] {
  const reasons: string[] = [];
  const leaves = candidate.merkleLeaves;
  const classResults = candidate.classResults;
  const rankSummary = candidate.rankSummary;
  const anchors = candidate.anchors;
  const summary = candidate.summary;

  if (!Array.isArray(leaves) || !Array.isArray(classResults) || !isPlainRecord(rankSummary) || !isPlainRecord(anchors) || !isPlainRecord(summary)) {
    return ["MISSING_REQUIRED_EMBEDDED_SECTIONS"];
  }

  const leafById = new Map<string, string>();
  for (const l of leaves) {
    if (isPlainRecord(l) && typeof l.leafId === "string" && typeof l.bodySha256 === "string") {
      leafById.set(l.leafId, l.bodySha256);
    }
  }

  if (leafById.get("spec-pack") !== candidate.specInputSha256) {
    reasons.push("SPEC_PACK_LEAF_BINDING_MISMATCH");
  }
  if (leafById.get("upstream-anchors") !== canonicalSha256(anchors)) {
    reasons.push("UPSTREAM_ANCHORS_LEAF_BINDING_MISMATCH");
  }
  if (
    leafById.get("honesty-boundary") !==
    canonicalSha256({ honesty: candidate.honesty, honestyFooter: candidate.honestyFooter })
  ) {
    reasons.push("HONESTY_BOUNDARY_LEAF_BINDING_MISMATCH");
  }

  const rankCopy = { ...rankSummary };
  delete rankCopy.rankSummarySha256;
  const rankRecomputed = canonicalSha256(rankCopy);
  if (rankRecomputed !== rankSummary.rankSummarySha256 || leafById.get("rank-summary") !== rankRecomputed) {
    reasons.push("RANK_SUMMARY_LEAF_BINDING_MISMATCH");
  }
  if (summary.secantHeldOutKendallTau !== rankSummary.secantHeldOutKendallTau) {
    reasons.push("SUMMARY_RANK_TAU_INCONSISTENCY");
  }

  if (classResults.length !== EVAL_CLASS_IDS.length) {
    reasons.push("CLASS_RESULTS_LENGTH_MISMATCH");
  } else {
    let valueSum = 0;
    for (const row of classResults) {
      if (!isPlainRecord(row) || typeof row.classId !== "string") {
        reasons.push("INVALID_EMBEDDED_CLASS_ROW");
        continue;
      }
      if (row.substrate !== "CPU_LIVE") {
        reasons.push("NON_CPU_LIVE_CLASS_SUBSTRATE:" + row.classId);
      }
      const rowCopy = { ...row };
      delete rowCopy.classResultSha256;
      const rowRecomputed = canonicalSha256(rowCopy);
      if (rowRecomputed !== row.classResultSha256 || leafById.get("class:" + row.classId) !== rowRecomputed) {
        reasons.push("CLASS_LEAF_BINDING_MISMATCH:" + row.classId);
      }
      if (isPlainRecord(row.fiveTermValue) && typeof row.fiveTermValue.valueScore === "number") {
        if (row.fiveTermValue.projectionMode !== "SIMULATION_ONLY") {
          reasons.push("FIVE_TERM_PROJECTION_NOT_SIMULATION_ONLY:" + row.classId);
        }
        valueSum += row.fiveTermValue.valueScore;
      } else {
        reasons.push("MISSING_FIVE_TERM_VALUE:" + row.classId);
      }
    }
    const expectedAggregate = round12(valueSum / classResults.length);
    if (
      typeof summary.aggregateFiveTermValueScore !== "number" ||
      Math.abs(summary.aggregateFiveTermValueScore - expectedAggregate) > 1e-9
    ) {
      reasons.push("AGGREGATE_FIVE_TERM_VALUE_INCONSISTENCY");
    }
  }

  if (typeof summary.overallEquivalentLinearRmse !== "number" || summary.overallEquivalentLinearRmse <= 0 || summary.overallEquivalentLinearRmse > 0.02) {
    reasons.push("OVERALL_RMSE_OUT_OF_ACCEPTED_BOUNDS");
  }
  if (typeof summary.secantHeldOutKendallTau !== "number" || summary.secantHeldOutKendallTau < 0.9 || summary.secantHeldOutKendallTau > 1) {
    reasons.push("KENDALL_TAU_OUT_OF_ACCEPTED_BOUNDS");
  }
  if (summary.allExactnessVerified !== true || summary.allThresholdsMet !== true) {
    reasons.push("EXACTNESS_OR_THRESHOLDS_NOT_MET");
  }

  return reasons;
}

export function auditPortableEvalReceipt(
  candidate: unknown,
  options: { readonly verifyReplay?: boolean } = {},
): M476AuditorVerdict {
  const checks: AuditorCheckItem[] = [];
  const failureReasons: string[] = [];

  const isRec = isPlainRecord(candidate);
  checks.push({
    checkId: "SCHEMA_RECORD",
    passed: isRec,
    detail: isRec ? "Candidate is a valid JSON object record." : "Candidate is not a JSON object record.",
  });
  if (!isRec) {
    failureReasons.push("NOT_A_RECORD");
  }

  const m475Check = verifyM475EvalProofReceipt(candidate);
  const digestAndMerklePassed = m475Check.valid;
  checks.push({
    checkId: "SHA256_AND_MERKLE_INTEGRITY",
    passed: digestAndMerklePassed,
    detail: digestAndMerklePassed
      ? "Receipt SHA-256 digest, Merkle root, and all 8 inclusion proofs verified."
      : "Receipt verification failed: " + m475Check.reasons.join(", "),
  });
  failureReasons.push(...m475Check.reasons);

  const honestyReasons = isRec
    ? [
        ...verifyHonestyMarkers(candidate.honesty),
        ...(candidate.honestyFooter === M473_HONESTY_FOOTER ? [] : ["HONESTY_FOOTER_MISMATCH"]),
      ]
    : ["HONESTY_BLOCK_MISSING"];
  const honestyPassed = honestyReasons.length === 0;
  checks.push({
    checkId: "EVIDENCE_HONESTY_LOCKS",
    passed: honestyPassed,
    detail: honestyPassed
      ? "All evidence honesty locks intact (CPU_LIVE sole live substrate, SIMULATION_ONLY projections, canOverrideCpuGate=false, UNMEASURED_UNTIL_CUSTOMER_RUN)."
      : "Honesty lock violations: " + honestyReasons.join(", "),
  });
  for (const r of honestyReasons) {
    if (!failureReasons.includes(r)) failureReasons.push(r);
  }

  const bindingReasons = isRec ? checkEmbeddedLeafBindings(candidate) : ["MISSING_EMBEDDED_SECTIONS"];
  const bindingPassed = bindingReasons.length === 0;
  checks.push({
    checkId: "LEAF_TO_PAYLOAD_BINDING_AND_BOUNDS",
    passed: bindingPassed,
    detail: bindingPassed
      ? "All embedded class RMSE rows, rank summary, five-term Value scores, and anchors match their Merkle leaf digests and acceptance bounds."
      : "Leaf binding or bounds failures: " + bindingReasons.join(", "),
  });
  for (const r of bindingReasons) {
    if (!failureReasons.includes(r)) failureReasons.push(r);
  }

  if (options.verifyReplay === true) {
    const replay = recomputeAndVerifyReceipt(candidate);
    checks.push({
      checkId: "DETERMINISTIC_CPU_LIVE_REPLAY",
      passed: replay.exactReplayMatch,
      detail: replay.exactReplayMatch
        ? "Independent CPU_LIVE replay reproduced identical receipt SHA-256 and Merkle root."
        : "Replay mismatch: " + replay.reasons.join(", "),
    });
    for (const r of replay.reasons) {
      if (!failureReasons.includes(r)) failureReasons.push(r);
    }
  }

  const passed = failureReasons.length === 0;
  const verdict: AuditorVerdictStatus = passed
    ? "VERIFIED_AUDIT_PASS"
    : "AUDIT_REJECTED_FAIL_CLOSED";

  const receiptSha256 =
    isRec && typeof candidate.receiptSha256 === "string" && SHA256_HEX_RE.test(candidate.receiptSha256)
      ? candidate.receiptSha256
      : null;
  const merkleRootSha256 =
    isRec && typeof candidate.merkleRootSha256 === "string" && SHA256_HEX_RE.test(candidate.merkleRootSha256)
      ? candidate.merkleRootSha256
      : null;

  const plainLanguageSummary = passed
    ? "AUDIT PASS: Portable Aethel Node Compute/Silicon evaluation receipt verified cleanly with intact SHA-256 digests, 8/8 Merkle inclusion proofs, and strict CPU_LIVE / SIMULATION_ONLY honesty locks."
    : "AUDIT REJECTED (FAIL-CLOSED): Portable receipt failed independent verification (" +
      failureReasons.slice(0, 5).join(", ") +
      "). Do not present this receipt as verified evidence.";

  const buyerDisclosureNote =
    "Verified benchmarks reflect deterministic CPU_LIVE within-family interpolation; virtual-GPU pressure and five-term Value projections are SIMULATION_ONLY, customer savings remain UNMEASURED_UNTIL_CUSTOMER_RUN, acquisition gate is LOCKED (0 of 5), and physical board remains 'needs real board'.";

  const body = {
    verdict,
    passed,
    receiptSha256,
    merkleRootSha256,
    checks: Object.freeze(checks),
    failureReasons: Object.freeze(failureReasons),
    plainLanguageSummary,
    buyerDisclosureNote,
  };

  return Object.freeze({
    ...body,
    verdictSha256: canonicalSha256(body),
  });
}

let cachedReport: M476AuditorReportManifest | null = null;

export function buildM476AuditorReportUncached(
  receipt: M475EvalProofReceipt = buildM475EvalProofReceiptUncached(),
): M476AuditorReportManifest {
  const independentAudit = auditPortableEvalReceipt(receipt, { verifyReplay: true });
  const body = {
    schemaVersion: "m476-independent-auditor-report-v1" as const,
    contract: M476_CONTRACT,
    milestone: M476_MILESTONE,
    sequence: M473_SEQUENCE,
    pass: M473_PASS,
    prPosition: M476_PR_POSITION,
    auditedReceiptContract: M475_CONTRACT,
    auditedReceiptSha256: receipt.receiptSha256,
    auditedMerkleRootSha256: receipt.merkleRootSha256,
    independentAudit,
    deterministicReplayVerified: independentAudit.passed,
    honesty: receipt.honesty,
    honestyFooter: M473_HONESTY_FOOTER,
  };
  return Object.freeze({
    ...body,
    auditorReportSha256: canonicalSha256(body),
  });
}

export function buildM476AuditorReport(): M476AuditorReportManifest {
  if (cachedReport === null) {
    cachedReport = buildM476AuditorReportUncached(buildM475EvalProofReceipt());
  }
  return cachedReport;
}

export function verifyM476AuditorReport(candidate: unknown): M476Verification {
  const reasons: string[] = [];
  if (!isPlainRecord(candidate)) {
    return { valid: false, reasons: ["NOT_A_RECORD"] };
  }
  if (candidate.contract !== M476_CONTRACT) reasons.push("CONTRACT_MISMATCH");
  if (candidate.milestone !== M476_MILESTONE) reasons.push("MILESTONE_MISMATCH");
  if (candidate.honestyFooter !== M473_HONESTY_FOOTER) reasons.push("HONESTY_FOOTER_MISMATCH");
  reasons.push(...verifyHonestyMarkers(candidate.honesty));

  const providedSha = candidate.auditorReportSha256;
  if (typeof providedSha !== "string" || !SHA256_HEX_RE.test(providedSha)) {
    reasons.push("INVALID_REPORT_DIGEST_FORMAT");
  } else {
    const body = { ...candidate };
    delete body.auditorReportSha256;
    if (canonicalSha256(body) !== providedSha) {
      reasons.push("REPORT_DIGEST_MISMATCH");
    }
  }

  return { valid: reasons.length === 0, reasons };
}
