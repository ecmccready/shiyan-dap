/**
 * M710 Pillar D — Verified-Experience Store (Recursive Loop).
 * Learns WHICH STRATEGY works for WHICH SHAPE CLASS and COST REGIME from the
 * already-committed sealed held-out receipts of past rounds (M699-M707), including
 * failures, with confidence attached. All source seeds are burned and disallowed.
 */
import { existsSync, readFileSync } from "node:fs";
import path from "node:path";
import type { MatrixWorkload } from "./m686-protocol";

export type M710ShapeClass = "small_gemm" | "large_gemm" | "small_fused" | "large_fused";

export interface M710SourceReceiptRef {
  readonly milestone: string;
  readonly relPath: string;
  readonly heldOutSeed: number;
  readonly receiptSha256: string;
  readonly matrixWorkloadsUsed: number;
}

export interface M710ShapeStrategyPrior {
  readonly shapeClass: M710ShapeClass;
  readonly observations: number;
  readonly n100Wins: number;
  readonly n1000Wins: number;
  readonly confirmedBetterCount: number;
  readonly skippedCount: number;
  readonly regressedCount: number;
  readonly empiricalBetterProb: number;
  readonly meanN100SavingPct: number;
  readonly confidence: number;
  readonly recommendedStrategy: "CONFIRM_CANDIDATE" | "SKIP_TO_BEST_FREE";
  readonly recommendedKernelFamily: string;
  readonly recommendedConfirmPairs: number;
}

export interface M710VerifiedExperienceStore {
  readonly sourceReceipts: readonly M710SourceReceiptRef[];
  readonly totalObservations: number;
  readonly strategyTable: Record<M710ShapeClass, M710ShapeStrategyPrior>;
}

const PAST_MILESTONES = ["m699", "m700", "m701", "m702", "m703", "m705", "m706", "m707"] as const;

export function classifyM710ShapeClass(w: {
  readonly kernelFamily?: string;
  readonly workloadId?: string;
  readonly m?: number;
  readonly n?: number;
  readonly k?: number;
  readonly batchCount?: number;
}): M710ShapeClass {
  const fused =
    w.kernelFamily === "fused_gemm_bias_relu" ||
    (typeof w.workloadId === "string" && w.workloadId.includes("fused"));
  const maxDim = Math.max(w.m ?? 0, w.n ?? 0, w.k ?? 0);
  const isSmall = maxDim > 0 ? maxDim <= 10 : (w.batchCount ?? 0) >= 3000 || (typeof w.workloadId === "string" && w.workloadId.endsWith("-a"));
  if (fused) return isSmall ? "small_fused" : "large_fused";
  return isSmall ? "small_gemm" : "large_gemm";
}

function defaultKernelForShape(sc: M710ShapeClass): string {
  if (sc === "small_gemm") return "sy_m710_mr42_n";
  if (sc === "large_gemm") return "sy_m710_mr4_nv_n";
  return "sy_m710_lean_fused_f";
}

export function buildM710VerifiedExperienceStore(rootDir: string = process.cwd()): M710VerifiedExperienceStore {
  const sourceReceipts: M710SourceReceiptRef[] = [];
  const buckets: Record<
    M710ShapeClass,
    {
      obs: number;
      n100Wins: number;
      n1000Wins: number;
      better: number;
      skipped: number;
      regressed: number;
      sav100Sum: number;
    }
  > = {
    small_gemm: { obs: 0, n100Wins: 0, n1000Wins: 0, better: 0, skipped: 0, regressed: 0, sav100Sum: 0 },
    large_gemm: { obs: 0, n100Wins: 0, n1000Wins: 0, better: 0, skipped: 0, regressed: 0, sav100Sum: 0 },
    small_fused: { obs: 0, n100Wins: 0, n1000Wins: 0, better: 0, skipped: 0, regressed: 0, sav100Sum: 0 },
    large_fused: { obs: 0, n100Wins: 0, n1000Wins: 0, better: 0, skipped: 0, regressed: 0, sav100Sum: 0 },
  };

  for (const ms of PAST_MILESTONES) {
    const relPath = "src/lib/optimization-intelligence-plane/receipts/" + ms + "-heldout-receipt.json";
    const absPath = path.join(rootDir, relPath);
    if (!existsSync(absPath)) continue;
    const raw = JSON.parse(readFileSync(absPath, "utf8")) as {
      heldOutSeed?: number;
      receiptSha256?: string;
      workloads?: {
        workloadId?: string;
        family?: string;
        kernelFamily?: string;
        features?: { m?: number; n?: number; k?: number; batchCount?: number };
        evaluations?: {
          arm?: string;
          freeSet?: string;
          costRule?: string;
          label?: string;
          secondary1000Label?: string;
          confirmationVerdict?: string;
          confirmationSkippedByPaybackGate?: boolean;
          primary?: { savingPct?: number };
          horizons?: { jobs: number; savingPct?: number }[];
        }[];
      }[];
    };

    const matrixW = (raw.workloads ?? []).filter(
      (w) =>
        w.family === "small_matrix_kernel" ||
        (typeof w.workloadId === "string" && (w.workloadId.includes("gemm") || w.workloadId.includes("fused"))),
    );

    sourceReceipts.push({
      milestone: ms.toUpperCase(),
      relPath,
      heldOutSeed: Number(raw.heldOutSeed ?? 0),
      receiptSha256: String(raw.receiptSha256 ?? ""),
      matrixWorkloadsUsed: matrixW.length,
    });

    for (const w of matrixW) {
      const sc = classifyM710ShapeClass({
        kernelFamily: w.kernelFamily,
        workloadId: w.workloadId,
        m: w.features?.m,
        n: w.features?.n,
        k: w.features?.k,
        batchCount: w.features?.batchCount,
      });
      const evals = w.evaluations ?? [];
      const primaryEval =
        evals.find(
          (e) =>
            (e.arm?.endsWith("_REUSE") || e.arm === "SHIYAN_REUSE") &&
            (e.freeSet === "PRIMARY_M693_FREE_SET" || !e.freeSet) &&
            (e.costRule === "AMORTIZED_OVER_CONSUMING_HELDOUT_WORKLOADS" || !e.costRule),
        ) ?? evals[0];
      if (!primaryEval) continue;

      const b = buckets[sc];
      b.obs++;
      if (primaryEval.label === "MEASURED_WIN") b.n100Wins++;
      if (primaryEval.secondary1000Label === "MEASURED_WIN") b.n1000Wins++;
      if (primaryEval.confirmationVerdict === "BETTER") b.better++;
      if (primaryEval.confirmationSkippedByPaybackGate || primaryEval.confirmationVerdict === "SKIPPED_BY_PAYBACK_GATE") {
        b.skipped++;
      }
      const sav100 =
        primaryEval.primary?.savingPct ??
        primaryEval.horizons?.find((h) => h.jobs === 100)?.savingPct ??
        0;
      if (Number.isFinite(sav100)) {
        b.sav100Sum += sav100;
        if (sav100 < -5.0) b.regressed++;
      }
    }
  }

  const makePrior = (sc: M710ShapeClass): M710ShapeStrategyPrior => {
    const b = buckets[sc];
    const obs = b.obs;
    const confidence = Math.round((obs / (obs + 2)) * 1000) / 1000;
    // Laplace-smoothed P(BETTER) from historical observations (excluding unconfirmed skips from denominator when available)
    const attempted = Math.max(1, obs - b.skipped);
    const empiricalBetterProb = Math.round(((b.better + 1) / (attempted + 2)) * 1000) / 1000;
    const meanN100SavingPct = obs > 0 ? Math.round((b.sav100Sum / obs) * 100) / 100 : 0;
    // Learn strategy: recommend CONFIRM_CANDIDATE when empiricalBetterProb >= 0.40 or strong N=1000 track record, else conservative SKIP_TO_BEST_FREE prior
    const recommendedStrategy: "CONFIRM_CANDIDATE" | "SKIP_TO_BEST_FREE" =
      empiricalBetterProb >= 0.4 || b.n1000Wins >= 2 ? "CONFIRM_CANDIDATE" : "SKIP_TO_BEST_FREE";
    return {
      shapeClass: sc,
      observations: obs,
      n100Wins: b.n100Wins,
      n1000Wins: b.n1000Wins,
      confirmedBetterCount: b.better,
      skippedCount: b.skipped,
      regressedCount: b.regressed,
      empiricalBetterProb,
      meanN100SavingPct,
      confidence,
      recommendedStrategy,
      recommendedKernelFamily: defaultKernelForShape(sc),
      recommendedConfirmPairs: 9,
    };
  };

  const strategyTable: Record<M710ShapeClass, M710ShapeStrategyPrior> = {
    small_gemm: makePrior("small_gemm"),
    large_gemm: makePrior("large_gemm"),
    small_fused: makePrior("small_fused"),
    large_fused: makePrior("large_fused"),
  };

  const totalObservations =
    buckets.small_gemm.obs + buckets.large_gemm.obs + buckets.small_fused.obs + buckets.large_fused.obs;

  return { sourceReceipts, totalObservations, strategyTable };
}

export function shapeClassForWorkload(w: MatrixWorkload): M710ShapeClass {
  return classifyM710ShapeClass(w);
}
