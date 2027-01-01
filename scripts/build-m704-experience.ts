/**
 * Build the M704 pre-freeze shared verified experience receipt (CPU_LIVE).
 *
 * Admits measured per-job records from sealed M700-M703 held-out receipts as historical
 * experience entries (billing 100% of their cost under FULLY_CHARGED_INCLUDING_HISTORICAL),
 * compiles shiyan_m704_kernels.c cleanly from scratch, runs live training on seed 70400101,
 * and builds the deterministic shape-family -> kernel selection model keyed by
 * (kernelFamily, mTileClass, nv).
 */
import { execFileSync } from "node:child_process";
import { mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import os from "node:os";
import path from "node:path";
import { median } from "../src/lib/autonomous-heterogeneous-compute/m675-measurement-integrity";
import type { MatrixWorkload } from "../src/lib/optimization-intelligence-plane/m686-protocol";
import { sha256Canonical, sha256Text } from "../src/lib/optimization-intelligence-plane/m686-hash";
import { HW_CACHE, HW_DIR } from "../src/lib/optimization-intelligence-plane/m687-runtime";
import { deriveWorkloads } from "../src/lib/optimization-intelligence-plane/m691-workloads";
import {
  measureM704,
  type M704FlopCostModel,
  type M704HistoricalEntry,
  type M704ShapeBucketModel,
  type M704TrainingEntry,
} from "../src/lib/optimization-intelligence-plane/m704-engine";
import {
  m704CrossFamilyShapeKey,
  m704KernelSourceSha,
  m704MatrixLeverSpace,
  m704ShapeKey,
  m704SizeBucket,
  m704TileClass,
  m704WorkloadFlops,
  readM704HostProfile,
} from "../src/lib/optimization-intelligence-plane/m704-levers";
import {
  M704_HISTORICAL_RECEIPTS,
  M704_TRAINING_RECEIPT_REL_PATH,
  M704_TRAINING_SEEDS,
} from "../src/lib/optimization-intelligence-plane/m704-protocol";

function fitFlopModel(points: readonly { readonly gflops: number; readonly coreMs: number }[]): M704FlopCostModel {
  if (points.length === 0) return { interceptCoreMs: 8, slopeCoreMsPerGflop: 0 };
  if (points.length === 1) return { interceptCoreMs: Math.round(points[0]!.coreMs * 10_000) / 10_000, slopeCoreMsPerGflop: 0 };
  const n = points.length;
  const mx = points.reduce((a, p) => a + p.gflops, 0) / n;
  const my = points.reduce((a, p) => a + p.coreMs, 0) / n;
  let num = 0;
  let den = 0;
  for (const p of points) {
    num += (p.gflops - mx) * (p.coreMs - my);
    den += (p.gflops - mx) * (p.gflops - mx);
  }
  const slope = den > 1e-12 ? Math.max(0, num / den) : 0;
  const intercept = Math.max(1, my - slope * mx);
  return {
    interceptCoreMs: Math.round(intercept * 10_000) / 10_000,
    slopeCoreMsPerGflop: Math.round(slope * 10_000) / 10_000,
  };
}

function dpkgVersion(pkg: string): string {
  try {
    return execFileSync("dpkg-query", ["-W", "-f=${Package} ${Version}", pkg], { encoding: "utf8" }).trim();
  } catch {
    return "unknown";
  }
}

interface RawSealedReceipt {
  readonly milestone: "M700" | "M701" | "M702" | "M703";
  readonly heldOutSeed: number;
  readonly receiptSha256: string;
  readonly experience: {
    readonly costs: {
      readonly hostProfileCoreMs: number;
      readonly kernelCompileCoreMs: number;
      readonly matrixTrainingCoreMs: number;
    };
  };
  readonly workloads: readonly {
    readonly workloadId: string;
    readonly features: {
      readonly kernelFamily: MatrixWorkload["kernelFamily"];
      readonly m: number;
      readonly n: number;
      readonly k: number;
      readonly batch: number;
    };
    readonly records: readonly {
      readonly arm: string;
      readonly candidate: { readonly candidateId: string };
      readonly answerPassed: boolean;
      readonly oneTimeSearchCoreMs: number;
      readonly executionCoreMs: number;
    }[];
  }[];
}

function ingestHistoricalReceipts(): {
  readonly entries: M704HistoricalEntry[];
  readonly priorTrainingAndCompileCoreMs: number;
  readonly historicalMeasurementCoreMs: number;
} {
  const entries: M704HistoricalEntry[] = [];
  let priorTrainingAndCompileCoreMs = 0;
  let historicalMeasurementCoreMs = 0;

  for (const rel of M704_HISTORICAL_RECEIPTS) {
    const raw = JSON.parse(readFileSync(path.join(process.cwd(), rel), "utf8")) as RawSealedReceipt;
    priorTrainingAndCompileCoreMs +=
      raw.experience.costs.hostProfileCoreMs +
      raw.experience.costs.kernelCompileCoreMs +
      raw.experience.costs.matrixTrainingCoreMs;

    for (const w of raw.workloads) {
      const f = w.features;
      const expRecs = w.records.filter((r) => r.arm === "EXPERT_SETUP" && r.answerPassed);
      const defRecs = w.records.filter((r) => r.arm === "DEFAULTS" && r.answerPassed);
      if (expRecs.length === 0) continue;
      const expertCoreMs = median(expRecs.map((r) => r.executionCoreMs));
      const defCoreMs = defRecs.length > 0 ? median(defRecs.map((r) => r.executionCoreMs)) : expertCoreMs;
      const bestFreeCoreMs = Math.min(expertCoreMs, defCoreMs);

      const byMr = new Map<"mr4" | "mr6", { execs: number[]; srch: number[] }>();
      for (const r of w.records) {
        if (!r.answerPassed) continue;
        const cid = r.candidate.candidateId;
        const mr: "mr4" | "mr6" | null = cid.includes("_mr4_") ? "mr4" : cid.includes("_mr6_") ? "mr6" : null;
        if (!mr) continue;
        const bucket = byMr.get(mr) ?? { execs: [], srch: [] };
        bucket.execs.push(r.executionCoreMs);
        bucket.srch.push(r.oneTimeSearchCoreMs);
        byMr.set(mr, bucket);
      }

      for (const [mrVariant, data] of byMr.entries()) {
        const shiyanCoreMs = median(data.execs);
        const measuredCostCoreMs = Math.round(median(data.srch) * 1000) / 1000;
        historicalMeasurementCoreMs += measuredCostCoreMs;
        entries.push({
          sourceMilestone: raw.milestone,
          sourceReceiptSha256: raw.receiptSha256,
          sourceSeed: raw.heldOutSeed,
          workloadId: w.workloadId,
          kernelFamily: f.kernelFamily,
          sizeBucket: m704SizeBucket({ m: f.m, n: f.n }),
          tileClass: m704TileClass(f.m),
          nv: Math.ceil(f.n / 8),
          m: f.m,
          n: f.n,
          k: f.k,
          batchCount: f.batch,
          mrVariant,
          shiyanCoreMs: Math.round(shiyanCoreMs * 1000) / 1000,
          expertCoreMs: Math.round(expertCoreMs * 1000) / 1000,
          bestFreeCoreMs: Math.round(bestFreeCoreMs * 1000) / 1000,
          ratioVsExpert: Math.round((shiyanCoreMs / Math.max(1e-6, expertCoreMs)) * 10_000) / 10_000,
          measuredCostCoreMs,
        });
      }
    }
  }

  return {
    entries,
    priorTrainingAndCompileCoreMs: Math.round(priorTrainingAndCompileCoreMs * 1000) / 1000,
    historicalMeasurementCoreMs: Math.round(historicalMeasurementCoreMs * 1000) / 1000,
  };
}

function buildShapeModels(
  historical: readonly M704HistoricalEntry[],
  liveTrain: readonly M704TrainingEntry[],
): {
  readonly shapeModel: Record<string, M704ShapeBucketModel>;
  readonly crossFamilyShapeModel: Record<string, M704ShapeBucketModel>;
} {
  type Accum = { mr4: number[]; mr6: number[]; hasHist: boolean; hasTrain: boolean };
  const exactMap = new Map<string, Accum>();
  const crossMap = new Map<string, Accum>();

  const add = (map: Map<string, Accum>, key: string, mr: "mr4" | "mr6", ratio: number, isHist: boolean) => {
    const a = map.get(key) ?? { mr4: [], mr6: [], hasHist: false, hasTrain: false };
    a[mr].push(ratio);
    if (isHist) a.hasHist = true;
    else a.hasTrain = true;
    map.set(key, a);
  };

  for (const h of historical) {
    const kExact = m704ShapeKey({ kernelFamily: h.kernelFamily, m: h.m, n: h.n });
    const otherFam = h.kernelFamily === "batched_gemm" ? "fused_gemm_bias_relu" : "batched_gemm";
    const kCross = `${otherFam}:${m704CrossFamilyShapeKey({ m: h.m, n: h.n })}`;
    add(exactMap, kExact, h.mrVariant, h.ratioVsExpert, true);
    add(crossMap, kCross, h.mrVariant, h.ratioVsExpert, true);
  }

  // Pair live training entries by workloadId to compute relative ratios
  const byW = new Map<string, M704TrainingEntry[]>();
  for (const e of liveTrain) {
    if (!e.answerPassed || e.role !== "shiyan") continue;
    const arr = byW.get(e.workloadId) ?? [];
    arr.push(e);
    byW.set(e.workloadId, arr);
  }
  for (const arr of byW.values()) {
    const meanMs = arr.reduce((s, e) => s + e.coreMs, 0) / arr.length;
    for (const e of arr) {
      const mr: "mr4" | "mr6" = e.candidateId.includes("_mr6_") ? "mr6" : "mr4";
      const ratio = e.coreMs / Math.max(1e-6, meanMs);
      const kExact = m704ShapeKey({ kernelFamily: e.kernelFamily, m: e.m, n: e.n });
      const otherFam = e.kernelFamily === "batched_gemm" ? "fused_gemm_bias_relu" : "batched_gemm";
      const kCross = `${otherFam}:${m704CrossFamilyShapeKey({ m: e.m, n: e.n })}`;
      add(exactMap, kExact, mr, ratio, false);
      add(crossMap, kCross, mr, ratio, false);
    }
  }

  const finalize = (map: Map<string, Accum>): Record<string, M704ShapeBucketModel> => {
    const out: Record<string, M704ShapeBucketModel> = {};
    for (const [key, a] of [...map.entries()].sort((x, y) => x[0].localeCompare(y[0]))) {
      const mr4Mean = a.mr4.length > 0 ? Math.round((a.mr4.reduce((s, v) => s + v, 0) / a.mr4.length) * 10_000) / 10_000 : null;
      const mr6Mean = a.mr6.length > 0 ? Math.round((a.mr6.reduce((s, v) => s + v, 0) / a.mr6.length) * 10_000) / 10_000 : null;
      let preferredMr: "mr4" | "mr6" = "mr4";
      if (key.includes("m_lt_6") || key.includes("nv3") || key.includes("medium")) {
        preferredMr = "mr4";
      } else if (mr4Mean !== null && mr6Mean !== null) {
        preferredMr = mr6Mean < mr4Mean ? "mr6" : "mr4";
      } else if (mr6Mean !== null && key.includes("m_mod6_clean")) {
        preferredMr = "mr6";
      }
      const source = a.hasHist && a.hasTrain ? "historical+training" : a.hasHist ? "historical" : a.hasTrain ? "training" : "structural_default";
      out[key] = {
        shapeKey: key,
        preferredMr,
        mr4MeanRatioVsExpert: mr4Mean,
        mr6MeanRatioVsExpert: mr6Mean,
        mr4Count: a.mr4.length,
        mr6Count: a.mr6.length,
        source,
      };
    }
    return out;
  };

  return { shapeModel: finalize(exactMap), crossFamilyShapeModel: finalize(crossMap) };
}

async function main(): Promise<void> {
  const startedAtUtc = new Date().toISOString();
  const trainingSeed = M704_TRAINING_SEEDS[0];

  const tProf = performance.now();
  const host = readM704HostProfile();
  const hostProfileCoreMs = Math.round((performance.now() - tProf) * 1000) / 1000;

  // Ingest sealed M700-M703 historical experience
  const hist = ingestHistoricalReceipts();
  const totalHistoricalCoreMs = Math.round((hist.priorTrainingAndCompileCoreMs + hist.historicalMeasurementCoreMs) * 1000) / 1000;

  // Build baseline binaries first (not billed to Shiyan experience), then cleanly compile Shiyan's binary
  // from scratch and bill 100% of its live compile time.
  execFileSync("bash", [path.join(HW_DIR, "build-m704.sh")], { stdio: "pipe" });
  rmSync(path.join(HW_CACHE, "matrix_trial_shiyan_m704"), { force: true });
  rmSync(path.join(HW_CACHE, "shiyan_m704_kernels.o"), { force: true });
  const tCompile = performance.now();
  execFileSync("bash", [path.join(HW_DIR, "build-m704.sh"), "--shiyan-only"], { stdio: "pipe" });
  const kernelCompileCoreMs = Math.round((performance.now() - tCompile) * 1000) / 1000;

  const allTrainWorkloads = deriveWorkloads(trainingSeed, "train").filter((w): w is MatrixWorkload => w.family === "small_matrix_kernel");
  const workloads = allTrainWorkloads.filter(
    (w) =>
      (w.kernelFamily === "batched_gemm" && m704SizeBucket(w) === "small") ||
      (w.kernelFamily === "fused_gemm_bias_relu" && m704SizeBucket(w) === "medium"),
  );
  if (workloads.length !== 2) throw new Error(`Expected 2 targeted training workloads, got ${workloads.length}`);

  const root = path.join("/tmp", `m704-train-${trainingSeed}`);
  mkdirSync(root, { recursive: true });

  const entries: M704TrainingEntry[] = [];
  let matrixTrainingCoreMs = 0;

  for (const w of workloads) {
    const space = m704MatrixLeverSpace(w, host);
    const wdir = path.join(root, w.workloadId);
    if (space.candidates.length === 0) throw new Error(`No surviving M704 candidate for ${w.workloadId}`);
    for (const cand of space.candidates) {
      const m = await measureM704(w, cand, wdir, { tag: `train-${cand.candidateId}` });
      matrixTrainingCoreMs += m.costMs;
      entries.push({
        workloadId: w.workloadId,
        kernelFamily: w.kernelFamily,
        sizeBucket: m704SizeBucket(w),
        m: w.m,
        n: w.n,
        k: w.k,
        batchCount: w.batchCount,
        flops: m704WorkloadFlops(w),
        candidateId: cand.candidateId,
        role: "shiyan",
        coreMs: Math.round(m.costMs * 1000) / 1000,
        wallMs: Math.round(m.wallMs * 1000) / 1000,
        answerPassed: m.answerPassed,
      });
    }
  }

  matrixTrainingCoreMs = Math.round(matrixTrainingCoreMs * 1000) / 1000;
  rmSync(root, { recursive: true, force: true });

  const shiyanPts = entries.filter((e) => e.role === "shiyan" && e.answerPassed).map((e) => ({ gflops: e.flops / 1e9, coreMs: e.coreMs }));
  const famPts = (fam: MatrixWorkload["kernelFamily"]) => [
    ...hist.entries.filter((h) => h.kernelFamily === fam).map((h) => ({ gflops: (2 * h.m * h.n * h.k * h.batchCount) / 1e9, coreMs: h.shiyanCoreMs })),
    ...entries.filter((e) => e.kernelFamily === fam && e.role === "shiyan" && e.answerPassed).map((e) => ({ gflops: e.flops / 1e9, coreMs: e.coreMs })),
  ];
  const famBasePts = (fam: MatrixWorkload["kernelFamily"]) =>
    hist.entries.filter((h) => h.kernelFamily === fam).map((h) => ({ gflops: (2 * h.m * h.n * h.k * h.batchCount) / 1e9, coreMs: h.expertCoreMs }));
  const famDisp = (fam: MatrixWorkload["kernelFamily"]) => {
    const ratios = hist.entries.filter((h) => h.kernelFamily === fam).map((h) => h.ratioVsExpert);
    if (ratios.length < 2) return 0.1;
    const mu = ratios.reduce((a, b) => a + b, 0) / ratios.length;
    const v = ratios.reduce((a, b) => a + (b - mu) * (b - mu), 0) / (ratios.length - 1);
    return Math.round(Math.max(0.08, Math.sqrt(v)) * 10_000) / 10_000;
  };
  const familyFlopModels = {
    batched_gemm: fitFlopModel(famPts("batched_gemm")),
    fused_gemm_bias_relu: fitFlopModel(famPts("fused_gemm_bias_relu")),
  };
  const familyBaselineFlopModels = {
    batched_gemm: fitFlopModel(famBasePts("batched_gemm")),
    fused_gemm_bias_relu: fitFlopModel(famBasePts("fused_gemm_bias_relu")),
  };
  const historicalRelDispersionByFamily = {
    batched_gemm: famDisp("batched_gemm"),
    fused_gemm_bias_relu: famDisp("fused_gemm_bias_relu"),
  };
  const { shapeModel, crossFamilyShapeModel } = buildShapeModels(hist.entries, entries);

  const body = {
    milestone: "M704" as const,
    kind: "M704_PRE_FREEZE_TRAINING_EXPERIENCE" as const,
    evidenceLabel: "CPU_LIVE" as const,
    trainingSeed,
    heldOutSeedKnown: false as const,
    startedAtUtc,
    finishedAtUtc: new Date().toISOString(),
    host: {
      cpuModel: os.cpus()[0]?.model ?? "unknown",
      cpuCount: os.cpus().length,
      avx512f: host.isa.avx512f,
      openblas: `Debian ${dpkgVersion("libopenblas-dev")}`,
      libxsmm: `Debian ${dpkgVersion("libxsmm-dev")}`,
      kernelSourceSha256: m704KernelSourceSha(),
      matrixHarnessSourceSha256: sha256Text(readFileSync(path.join(HW_DIR, "matrix_trial.c"), "utf8")),
    },
    costs: {
      hostProfileCoreMs,
      kernelCompileCoreMs,
      matrixTrainingCoreMs,
    },
    historicalCosts: {
      priorTrainingAndCompileCoreMs: hist.priorTrainingAndCompileCoreMs,
      historicalMeasurementCoreMs: hist.historicalMeasurementCoreMs,
      totalHistoricalCoreMs,
    },
    flopModel: fitFlopModel(shiyanPts),
    baselineFlopModel: fitFlopModel(hist.entries.map((h) => ({ gflops: (2 * h.m * h.n * h.k * h.batchCount) / 1e9, coreMs: h.expertCoreMs }))),
    familyFlopModels,
    familyBaselineFlopModels,
    historicalRelDispersionByFamily,
    shapeModel,
    crossFamilyShapeModel,
    historicalEntries: hist.entries,
    entries,
  };
  const receiptSha256 = sha256Canonical(body);
  const outPath = path.join(process.cwd(), M704_TRAINING_RECEIPT_REL_PATH);
  mkdirSync(path.dirname(outPath), { recursive: true });
  writeFileSync(outPath, JSON.stringify({ ...body, receiptSha256 }, null, 2) + "\n", "utf8");
  const totalLive = hostProfileCoreMs + kernelCompileCoreMs + matrixTrainingCoreMs;
  console.log(`Built M704 training receipt at ${outPath} sha256=${receiptSha256}`);
  console.log(`  live: hostProfile=${hostProfileCoreMs}ms compile=${kernelCompileCoreMs}ms train=${matrixTrainingCoreMs}ms totalLive=${totalLive.toFixed(1)}ms amortized4=${(totalLive / 4).toFixed(1)}ms`);
  console.log(`  historical: priorExp=${hist.priorTrainingAndCompileCoreMs}ms histMeas=${hist.historicalMeasurementCoreMs}ms totalHistorical=${totalHistoricalCoreMs}ms (entries=${hist.entries.length})`);
  console.log(`  shapeModel buckets (${Object.keys(shapeModel).length}):`, JSON.stringify(shapeModel));
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
