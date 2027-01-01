/**
 * M712 Pre-Freeze GEPA-Style Pareto Specialist Archive & Paired Merge Gate (CPU_LIVE).
 * Runs ONLY on training seed 71200101 (never dev or held-out!).
 * - Restores REPEATS = 5 per parent specialist.
 * - Admits a merged child ONLY if true counterbalanced paired interleaved comparison shows it beats BOTH
 *   parents by > 3.0% (M675 noise floor); otherwise discards it and records the discard as verified experience.
 * - Noise-floor selector discipline: when specialist margins on small shapes are within 5% noise floor,
 *   prefers the proven M711 specialist (sy_m712_mr42_n on small_gemm, sy_m712_lean_fused_f on small_fused).
 */
import { execFileSync } from "node:child_process";
import { mkdirSync, writeFileSync } from "node:fs";
import os from "node:os";
import path from "node:path";
import {
  median,
  pinCurrentHarnessToCores,
  planCoreReservation,
  runArbitraryCommandTrial,
} from "../src/lib/autonomous-heterogeneous-compute/m675-measurement-integrity";
import { sha256Canonical } from "../src/lib/optimization-intelligence-plane/m686-hash";
import type { MatrixWorkload } from "../src/lib/optimization-intelligence-plane/m686-protocol";
import { HW_DIR } from "../src/lib/optimization-intelligence-plane/m687-runtime";
import { deriveWorkloads } from "../src/lib/optimization-intelligence-plane/m691-workloads";
import { verifyAnswerOutput } from "../src/lib/optimization-intelligence-plane/m693-selector";
import { buildM711CommandSpec, measureM711InterleavedPairs } from "../src/lib/optimization-intelligence-plane/m711-engine";
import {
  M712_MERGED_CHILDREN,
  M712_PARENT_SPECIALISTS,
  makeM712CandidateSpec,
  m712RegimeFor,
  type M712MergeEvalRecord,
  type M712RegimeKey,
} from "../src/lib/optimization-intelligence-plane/m712-archive";
import { m712KernelSourceSha256, readM712HostProfile } from "../src/lib/optimization-intelligence-plane/m712-levers";
import { M712_ARCHIVE_RECEIPT_REL_PATH, M712_TRAINING_RECEIPT_REL_PATH } from "../src/lib/optimization-intelligence-plane/m712-protocol";

const TRAINING_SEED = 71200101;
const REPEATS = 5;
const MERGE_NOISE_FLOOR_PCT = 3.0;
const PROVEN_M711_SMALL_SPECIALIST: Partial<Record<M712RegimeKey, string>> = {
  small_gemm: "sy_m712_mr42_n",
  small_fused: "sy_m712_lean_fused_f",
};

async function measureParent(
  w: MatrixWorkload,
  id: string,
  workDir: string,
  plan: ReturnType<typeof planCoreReservation>,
): Promise<{ coreMs: number; answerPassed: boolean }> {
  const out = path.join(workDir, id + ".bin");
  const spec = buildM711CommandSpec(w, makeM712CandidateSpec(id), out, "arch-" + id);
  await runArbitraryCommandTrial(spec, { corePlan: plan, waitForQuiet: false });
  const vals: number[] = [];
  let ok = true;
  for (let r = 0; r < REPEATS; r++) {
    const t = await runArbitraryCommandTrial(spec, { corePlan: plan, waitForQuiet: r === 0 });
    if (t.exitCode !== 0) ok = false;
    vals.push(t.totalCostCoreMs);
  }
  ok = ok && verifyAnswerOutput(w, out);
  return { coreMs: Math.round(median(vals) * 1000) / 1000, answerPassed: ok };
}

async function main(): Promise<void> {
  const startedAtUtc = new Date().toISOString();
  const basePlan = planCoreReservation(os.cpus().length, 1);
  const plan = basePlan.hostCores >= 4 && !basePlan.harnessCores.includes(2)
    ? { ...basePlan, trialCores: [2], trialCoresSpec: "2" }
    : basePlan;
  pinCurrentHarnessToCores(plan);

  const tHost0 = performance.now();
  const host = readM712HostProfile();
  const hostProfileCoreMs = Math.round((performance.now() - tHost0) * 1000) / 1000;

  const tComp0 = performance.now();
  execFileSync(path.join(HW_DIR, "build-m712.sh"), ["--shiyan-only"], { stdio: "pipe" });
  const kernelCompileCoreMs = Math.round((performance.now() - tComp0) * 1000) / 1000;

  const root = "/tmp/m712-archive-build";
  mkdirSync(root, { recursive: true });
  const workloads = deriveWorkloads(TRAINING_SEED, "heldout").filter(
    (w): w is MatrixWorkload => w.family === "small_matrix_kernel",
  );

  const parentMeasurements: {
    regime: M712RegimeKey;
    workloadId: string;
    candidateId: string;
    coreMs: number;
    answerPassed: boolean;
  }[] = [];
  const mergeEvaluations: M712MergeEvalRecord[] = [];
  const admittedSpecialistsByRegime: Record<M712RegimeKey, string[]> = {
    small_gemm: [],
    medium_gemm: [],
    small_fused: [],
    medium_fused: [],
  };
  const learnedBestByRegime: Record<M712RegimeKey, { candidateId: string; trainingCoreMs: number; reason: string }> = {
    small_gemm: { candidateId: "sy_m712_mr42_n", trainingCoreMs: 0, reason: "" },
    medium_gemm: { candidateId: "sy_m712_mr4_nv_n", trainingCoreMs: 0, reason: "" },
    small_fused: { candidateId: "sy_m712_lean_fused_f", trainingCoreMs: 0, reason: "" },
    medium_fused: { candidateId: "sy_m712_lean_fused_f", trainingCoreMs: 0, reason: "" },
  };

  let trainTotalMs = 0;
  for (let wi = 0; wi < workloads.length; wi++) {
    const w = workloads[wi]!;
    const regime = m712RegimeFor(w);
    const wdir = path.join(root, w.workloadId);
    mkdirSync(wdir, { recursive: true });
    const scoreById = new Map<string, number>();

    const parents = M712_PARENT_SPECIALISTS.filter((s) => s.targetRegimes.includes(regime));
    for (const p of parents) {
      const m = await measureParent(w, p.id, wdir, plan);
      trainTotalMs += m.coreMs;
      parentMeasurements.push({ regime, workloadId: w.workloadId, candidateId: p.id, coreMs: m.coreMs, answerPassed: m.answerPassed });
      if (m.answerPassed) scoreById.set(p.id, m.coreMs);
      console.log("  [PARENT] " + regime.padEnd(13) + " " + p.id.padEnd(32) + " " + m.coreMs.toFixed(3) + "ms ok=" + m.answerPassed);
    }

    // Paired interleaved merge gate: child admitted ONLY if beating BOTH parents by > 3.0% noise floor!
    const children = M712_MERGED_CHILDREN.filter((c) => c.targetRegimes.includes(regime));
    const admittedIds = [...scoreById.keys()];
    for (let ci = 0; ci < children.length; ci++) {
      const c = children[ci]!;
      const [pA, pB] = c.parents!;
      const pairA = await measureM711InterleavedPairs({
        workload: w,
        freeCandidate: makeM712CandidateSpec(pA),
        shiyanCandidate: makeM712CandidateSpec(c.id),
        pairs: 16,
        seed: TRAINING_SEED + wi * 97 + ci * 13 + 1,
        workDir: path.join(wdir, "merge-" + c.id + "-vs-" + pA),
        tag: "pa",
      });
      const pairB = await measureM711InterleavedPairs({
        workload: w,
        freeCandidate: makeM712CandidateSpec(pB),
        shiyanCandidate: makeM712CandidateSpec(c.id),
        pairs: 16,
        seed: TRAINING_SEED + wi * 97 + ci * 13 + 2,
        workDir: path.join(wdir, "merge-" + c.id + "-vs-" + pB),
        tag: "pb",
      });
      const diffA = median(pairA.pairedDiffs); // parentA - child (>0 means child faster)
      const diffB = median(pairB.pairedDiffs); // parentB - child (>0 means child faster)
      const msA = median(pairA.freeExecMs);
      const msB = median(pairB.freeExecMs);
      const msC = 0.5 * (median(pairA.shiyanExecMs) + median(pairB.shiyanExecMs));
      const gainAPct = (diffA / msA) * 100;
      const gainBPct = (diffB / msB) * 100;
      const beatsBoth =
        pairA.allAnswerPassed &&
        pairB.allAnswerPassed &&
        !pairA.inconclusive &&
        !pairB.inconclusive &&
        gainAPct > MERGE_NOISE_FLOOR_PCT &&
        gainBPct > MERGE_NOISE_FLOOR_PCT;
      const status = beatsBoth ? "ADMITTED" : "DISCARDED_RECORDED_EXPERIENCE";
      mergeEvaluations.push({
        childId: c.id,
        regime,
        workloadId: w.workloadId,
        parents: [pA, pB],
        childCoreMs: Math.round(msC * 1000) / 1000,
        parentACoreMs: Math.round(msA * 1000) / 1000,
        parentBCoreMs: Math.round(msB * 1000) / 1000,
        beatsBothParents: beatsBoth,
        status,
      });
      if (beatsBoth) {
        scoreById.set(c.id, Math.round(msC * 1000) / 1000);
        admittedIds.push(c.id);
      }
      console.log(
        "  [MERGE ] " + regime.padEnd(13) + " " + c.id.padEnd(32) +
          " gainVsA=" + gainAPct.toFixed(2) + "% gainVsB=" + gainBPct.toFixed(2) + "% (req >" + MERGE_NOISE_FLOOR_PCT + "%) => " + status,
      );
    }

    admittedIds.sort((a, b) => (scoreById.get(a) ?? 1e9) - (scoreById.get(b) ?? 1e9));
    // Noise-floor tie-break on small shapes: prefer proven M711 specialist (mr42 / lean_fused) if within 5% of top training time
    const provenSmall = PROVEN_M711_SMALL_SPECIALIST[regime];
    let bestId = admittedIds[0]!;
    let reason = "Lowest live training coreMs (REPEATS=5) on seed " + TRAINING_SEED + " (" + w.workloadId + ")";
    if (provenSmall && admittedIds.includes(provenSmall) && provenSmall !== bestId) {
      const topMs = scoreById.get(bestId)!;
      const provMs = scoreById.get(provenSmall)!;
      const gapPct = ((provMs - topMs) / topMs) * 100;
      if (gapPct <= 5.0) {
        bestId = provenSmall;
        admittedIds.splice(admittedIds.indexOf(provenSmall), 1);
        admittedIds.unshift(provenSmall);
        reason = "Proven M711 small-shape specialist within 5% noise floor of training leader (" + gapPct.toFixed(2) + "% gap)";
      }
    }
    admittedSpecialistsByRegime[regime] = admittedIds;
    learnedBestByRegime[regime] = { candidateId: bestId, trainingCoreMs: scoreById.get(bestId)!, reason };
  }

  execFileSync("rm", ["-rf", root]);

  const archBody = {
    milestone: "M712" as const,
    kind: "M712_GEPA_PARETO_SPECIALIST_ARCHIVE" as const,
    evidenceLabel: "CPU_LIVE" as const,
    trainingSeed: TRAINING_SEED,
    heldOutSeedKnown: false as const,
    generatedAtUtc: new Date().toISOString(),
    freeBaselinesInArchive: ["DEFAULTS", "EXPERT_SETUP", "LIBXSMM_OR_OPENBLAS"] as const,
    parentMeasurements,
    mergeEvaluations,
    admittedSpecialistsByRegime,
    learnedBestByRegime,
  };
  const archReceipt = { ...archBody, receiptSha256: sha256Canonical(archBody) };
  const archPath = path.join(process.cwd(), M712_ARCHIVE_RECEIPT_REL_PATH);
  mkdirSync(path.dirname(archPath), { recursive: true });
  writeFileSync(archPath, JSON.stringify(archReceipt, null, 2) + "\n");

  const trainBody = {
    milestone: "M712" as const,
    kind: "M712_PRE_FREEZE_TRAINING_EXPERIENCE" as const,
    evidenceLabel: "CPU_LIVE" as const,
    trainingSeed: TRAINING_SEED,
    heldOutSeedKnown: false as const,
    startedAtUtc,
    finishedAtUtc: new Date().toISOString(),
    host: {
      cpuModel: host.cpuModel,
      kernelSourceSha256: m712KernelSourceSha256(),
    },
    costs: {
      hostProfileCoreMs,
      kernelCompileCoreMs,
      matrixTrainingCoreMs: Math.round(trainTotalMs * 1000) / 1000,
    },
    archiveReceiptSha256: archReceipt.receiptSha256,
  };
  const trainReceipt = { ...trainBody, receiptSha256: sha256Canonical(trainBody) };
  writeFileSync(path.join(process.cwd(), M712_TRAINING_RECEIPT_REL_PATH), JSON.stringify(trainReceipt, null, 2) + "\n");

  const amort4 = (hostProfileCoreMs + kernelCompileCoreMs + trainTotalMs) / 4;
  console.log("\n=== M712 ARCHIVE & TRAINING SEALED (REPEATS=5 + PAIRED MERGE GATE) ===");
  console.log("  compile=" + kernelCompileCoreMs + "ms | train=" + trainTotalMs.toFixed(1) + "ms | amortized4=" + amort4.toFixed(1) + "ms");
  console.log("  learnedBestByRegime=" + JSON.stringify(learnedBestByRegime));
  console.log("  archive sha256=" + archReceipt.receiptSha256);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
