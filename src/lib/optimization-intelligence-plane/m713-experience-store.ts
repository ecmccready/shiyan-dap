/**
 * M713 Verified-Experience Store:
 * - Retains all M699..M707 sealed receipts (via getM711VerifiedExperienceStore)
 * - Retains M712's verified archive & discarded-merge experience (m712-archive-receipt.json, SHA-256 verified)
 *   without adding M712 archive build cost to the billed M713 runtime path.
 */
import { readFileSync } from "node:fs";
import path from "node:path";
import { sha256Canonical } from "./m686-hash";
import { getM711VerifiedExperienceStore } from "./m711-decision-core";
import type { M712ArchiveReceipt } from "./m712-archive";
import { M713_PRIOR_ARCHIVE_EXPERIENCE_REL_PATH } from "./m713-protocol";

export interface M713VerifiedExperienceSummary {
  readonly sealedReceiptCount: number;
  readonly m712ArchiveSha256: string;
  readonly m712AdmittedMerges: readonly string[];
  readonly m712DiscardedMerges: readonly string[];
  readonly extraBilledBuildCostMs: 0;
}

export function loadM713VerifiedExperience(): M713VerifiedExperienceSummary {
  const base = getM711VerifiedExperienceStore();
  const p = path.join(process.cwd(), M713_PRIOR_ARCHIVE_EXPERIENCE_REL_PATH);
  const raw = JSON.parse(readFileSync(p, "utf8")) as M712ArchiveReceipt;
  const { receiptSha256, ...body } = raw;
  if (sha256Canonical(body) !== receiptSha256) {
    throw new Error("M713_EXPERIENCE_SHA_MISMATCH: m712-archive-receipt.json integrity failed");
  }
  const admitted = raw.mergeEvaluations.filter((m) => m.status === "ADMITTED").map((m) => m.regime + ":" + m.childId);
  const discarded = raw.mergeEvaluations.filter((m) => m.status !== "ADMITTED").map((m) => m.regime + ":" + m.childId);
  return {
    sealedReceiptCount: base.sourceReceipts.length,
    m712ArchiveSha256: receiptSha256,
    m712AdmittedMerges: admitted,
    m712DiscardedMerges: discarded,
    extraBilledBuildCostMs: 0,
  };
}
