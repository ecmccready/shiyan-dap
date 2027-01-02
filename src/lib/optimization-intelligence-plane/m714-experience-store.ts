/**
 * M714 Verified-Experience Store:
 * - Retains all M699..M707 sealed receipts (via getM711VerifiedExperienceStore)
 * - Retains M712 archive/discarded merges & M713 sealed held-out diagnosis (SHA-256 verified, 0ms extra billed cost)
 * - Loads live-measured M714 lean compile+profile receipt (separate shiyan_m711_kernels.c compile + link against
 *   shared matrix_trial.o, 0ms unused FLOP-model training), amortized honestly over 4 consuming workloads.
 */
import { readFileSync } from "node:fs";
import path from "node:path";
import { sha256Canonical } from "./m686-hash";
import { getM711VerifiedExperienceStore } from "./m711-decision-core";
import type { M712ArchiveReceipt } from "./m712-archive";
import { M714_EXPERIENCE_RECEIPT_REL_PATH, M714_PRIOR_EXPERIENCE_RECEIPTS } from "./m714-protocol";

export interface M714ExperienceReceipt {
  readonly milestone: "M714";
  readonly kind: "M714_LEAN_EXPERIENCE_BUILD";
  readonly evidenceLabel: "CPU_LIVE";
  readonly measuredAtUtc: string;
  readonly kernelSourceSha256: string;
  readonly harnessSourceSha256: string;
  readonly costs: {
    readonly hostProfileCoreMs: number;
    readonly shiyanKernelCompileAndLinkCoreMs: number;
    readonly unusedFlopTrainingCoreMs: 0;
    readonly totalOneTimeCoreMs: number;
    readonly amortizedOver4WorkloadsCoreMs: number;
  };
  readonly revalidatedBitExact: boolean;
  readonly receiptSha256: string;
}

export interface M714VerifiedExperienceSummary {
  readonly sealedReceiptCount: number;
  readonly m712ArchiveSha256: string;
  readonly m712DiscardedMerges: readonly string[];
  readonly m713HeldoutSha256: string;
  readonly m714ExperienceSha256: string;
  readonly amortizedExperienceCoreMs: number;
  readonly extraBilledArchiveCostMs: 0;
}

function verifyJsonReceipt<T extends { receiptSha256: string }>(relPath: string): T {
  const full = path.join(process.cwd(), relPath);
  const raw = JSON.parse(readFileSync(full, "utf8")) as T;
  const { receiptSha256, ...body } = raw;
  if (sha256Canonical(body) !== receiptSha256) {
    throw new Error("M714_EXPERIENCE_SHA_MISMATCH: " + relPath);
  }
  return raw;
}

export function loadM714ExperienceReceipt(): M714ExperienceReceipt {
  return verifyJsonReceipt<M714ExperienceReceipt>(M714_EXPERIENCE_RECEIPT_REL_PATH);
}

export function loadM714VerifiedExperience(): M714VerifiedExperienceSummary {
  const base = getM711VerifiedExperienceStore();
  const m712 = verifyJsonReceipt<M712ArchiveReceipt>(M714_PRIOR_EXPERIENCE_RECEIPTS.m712ArchiveRelPath);
  const m713 = verifyJsonReceipt<{ receiptSha256: string }>(M714_PRIOR_EXPERIENCE_RECEIPTS.m713HeldoutRelPath);
  const m714Exp = loadM714ExperienceReceipt();
  const discarded = m712.mergeEvaluations.filter((m) => m.status !== "ADMITTED").map((m) => m.regime + ":" + m.childId);
  return {
    sealedReceiptCount: base.sourceReceipts.length + 1,
    m712ArchiveSha256: m712.receiptSha256,
    m712DiscardedMerges: discarded,
    m713HeldoutSha256: m713.receiptSha256,
    m714ExperienceSha256: m714Exp.receiptSha256,
    amortizedExperienceCoreMs: m714Exp.costs.amortizedOver4WorkloadsCoreMs,
    extraBilledArchiveCostMs: 0,
  };
}
