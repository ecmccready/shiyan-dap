/**
 * M715 Sealed Held-Out Runner (Protocol v2.1 primary + v1 secondary, N=100 & N=1,000).
 * Hard-enforces in code:
 *  - Byte-identical m711-engine.ts SHA-256 & reused M711 calibration receipt SHA-256
 *  - Passing M715 2-pair dev freeze-gate receipt (freezeGatePassed === true)
 *  - Frozen m715-protocol.json committed BEFORE drawing held-out seed
 *  - Strictly fresh 715xxxxx seed outside disallowed ranges (no earlier, no 706..714xxxxx, no 71500xxx)
 *  - Supports --dry-run-dev (1 workload on dev seed 71500997) and --repeat (second fresh seed if primary >= 3/4).
 */
import { execFileSync } from "node:child_process";
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import path from "node:path";
import { median } from "../src/lib/autonomous-heterogeneous-compute/m675-measurement-integrity";
import type { BaselineArmId, CandidateSpec, MatrixWorkload } from "../src/lib/optimization-intelligence-plane/m686-protocol";
import { sha256Canonical } from "../src/lib/optimization-intelligence-plane/m686-hash";
import { deriveWorkloads, searchSeedsFor } from "../src/lib/optimization-intelligence-plane/m691-workloads";
import {
  exactWilcoxonHodgesLehmannCiV21,
  honestTotalCostBootstrapCi,
  measureM711Aa,
  measureM711InterleavedPairs,
  runM711BaselineArm,
} from "../src/lib/optimization-intelligence-plane/m711-engine";
import { readM711HostProfile } from "../src/lib/optimization-intelligence-plane/m711-levers";
import { m712RegimeFor } from "../src/lib/optimization-intelligence-plane/m712-archive";
import { runM715UnifiedDecision, verifyM715ReusedCalibration } from "../src/lib/optimization-intelligence-plane/m715-decision-core";
import { loadM715VerifiedExperience } from "../src/lib/optimization-intelligence-plane/m715-experience-store";
import { ensureM715Binaries, m715MatrixLeverSpace } from "../src/lib/optimization-intelligence-plane/m715-levers";
import {
  M715_DEV_RECEIPT_REL_PATH,
  M715_DEV_SEEDS_EXCLUDED,
  M715_HELDOUT_RECEIPT_REL_PATH,
  M715_HELDOUT_REPEAT_RECEIPT_REL_PATH,
  M715_HONESTY_LABELS,
  M715_PROTOCOL_REL_PATH,
  M715_PROTOCOL_V2_1,
} from "../src/lib/optimization-intelligence-plane/m715-protocol";

const FREE_ARMS: readonly BaselineArmId[] = ["DEFAULTS", "EXPERT_SETUP", "LIBXSMM_OR_OPENBLAS"];
const r1 = (v: number) => Math.round(v * 10) / 10;
const r2 = (v: number) => Math.round(v * 100) / 100;

function isDisallowedHeldoutSeed(seed: number): boolean {
  if (!Number.isInteger(seed) || seed <= 0) return true;
  if ((M715_DEV_SEEDS_EXCLUDED as readonly number[]).includes(seed)) return true;
  if (seed >= 70600000 && seed <= 71499999) return true;
  if (seed >= 71500000 && seed <= 71500999) return true;
  if (seed < 71500000 || seed > 71599999) return true;
  return false;
}

async function main(): Promise<void> {
  const args = process.argv.slice(2);
  const dryRunDev = args.includes("--dry-run-dev");
  const repeat = args.includes("--repeat");
  const seedArg = Number(args.find((a) => a.startsWith("--seed="))?.split("=")[1] ?? (dryRunDev ? "71500997" : "0"));
  const devReceiptRel = args.find((a) => a.startsWith("--dev-receipt="))?.split("=")[1] ?? M715_DEV_RECEIPT_REL_PATH;

  const cal = verifyM715ReusedCalibration();
  if (!cal.passed) throw new Error("M715_CALIBRATION_GATE_FAILED");
  const exp = loadM715VerifiedExperience();

  let freezeCommitSha = "DRY_RUN_DEV";
  let protocolSha256 = "DRY_RUN_DEV";
  if (!dryRunDev) {
    if (isDisallowedHeldoutSeed(seedArg)) throw new Error("M715_DISALLOWED_HELDOUT_SEED: " + seedArg);
    const devPath = path.join(process.cwd(), devReceiptRel);
    if (!existsSync(devPath)) throw new Error("M715_MISSING_DEV_RECEIPT: " + devReceiptRel);
    const devRaw = JSON.parse(readFileSync(devPath, "utf8")) as { freezeGatePassed: boolean; receiptSha256: string };
    if (!devRaw.freezeGatePassed) throw new Error("M715_DEV_FREEZE_GATE_FAILED");

    const protoPath = path.join(process.cwd(), M715_PROTOCOL_REL_PATH);
    if (!existsSync(protoPath)) throw new Error("M715_MISSING_PROTOCOL_FREEZE: run freeze-m715-protocol.ts and commit first");
    const protoRaw = JSON.parse(readFileSync(protoPath, "utf8")) as { receiptSha256: string };
    protocolSha256 = protoRaw.receiptSha256;
    freezeCommitSha = execFileSync("git", ["rev-parse", "HEAD"], { encoding: "utf8" }).trim();

    if (repeat) {
      const primaryPath = path.join(process.cwd(), M715_HELDOUT_RECEIPT_REL_PATH);
      if (!existsSync(primaryPath)) throw new Error("M715_MISSING_PRIMARY_HELDOUT");
      const primaryRaw = JSON.parse(readFileSync(primaryPath, "utf8")) as { seed: number; summary: { v21N100Wins: number } };
      if (primaryRaw.seed === seedArg) throw new Error("M715_REPEAT_SAME_SEED_DISALLOWED");
      if (primaryRaw.summary.v21N100Wins < 3) throw new Error("M715_REPEAT_REQUIRES_PRIMARY_GE_3_OF_4");
    }
  }

  ensureM715Binaries();
  const host = readM711HostProfile();
  const allWs = deriveWorkloads(seedArg, "heldout").filter((w): w is MatrixWorkload => w.family === "small_matrix_kernel");
  const workloads = dryRunDev ? [allWs[0]!] : allWs;
  const root = "/tmp/m715-heldout-" + seedArg + (dryRunDev ? "-dryrun" : "");
  mkdirSync(root, { recursive: true });

  const results = [];
  for (let wi = 0; wi < workloads.length; wi++) {
    const w = workloads[wi]!;
    const regime = m712RegimeFor(w);
    const wdir = path.join(root, w.workloadId);
    mkdirSync(wdir, { recursive: true });
    const aa = await measureM711Aa(w, path.join(wdir, "aa"), seedArg + wi * 31);
    const seeds = searchSeedsFor(seedArg, wi, 5);

    const freeByArm: {
      arm: BaselineArmId;
      search: number;
      searchSamples: number[];
      exec: number;
      execSamples: number[];
      total100: number;
      lastCand: CandidateSpec;
    }[] = [];
    for (const arm of FREE_ARMS) {
      const recs = [];
      for (const s of seeds) recs.push(await runM711BaselineArm({ arm, workload: w, budget: 1, seed: s, workDir: path.join(wdir, "free-" + arm + "-" + s) }));
      const searchSamples = recs.map((r) => r.searchCostMs);
      const execSamples = recs.map((r) => r.chosen.costMs);
      const search = median(searchSamples);
      const exec = median(execSamples);
      freeByArm.push({ arm, search, searchSamples, exec, execSamples, total100: search + 100 * exec, lastCand: recs[recs.length - 1]!.chosen.candidate });
    }
    freeByArm.sort((a, b) => a.total100 - b.total100);
    const sharedFree = freeByArm[0]!;
    const sharedFreeCi100 = honestTotalCostBootstrapCi({ searchSamples: sharedFree.searchSamples, execSamples: sharedFree.execSamples, fixedOneTimeCoreMs: 0, jobs: 100, seed: seedArg + wi * 31 + 1 });
    const sharedFreeCi1000 = honestTotalCostBootstrapCi({ searchSamples: sharedFree.searchSamples, execSamples: sharedFree.execSamples, fixedOneTimeCoreMs: 0, jobs: 1000, seed: seedArg + wi * 31 + 2 });

    const cand15 = m715MatrixLeverSpace(w, host).candidates[0]!;
    const dec15 = await runM715UnifiedDecision({
      workload: w,
      candidate: cand15,
      bestFreeCandidate: sharedFree.lastCand,
      priors: exp.preProbeSkipPriors,
      amortizedExperienceCoreMs: exp.amortizedExperienceCoreMs,
      preProbeRoutingCoreMs: exp.preProbeRoutingCoreMs,
      noiseFloorPct: aa.noiseFloorPct,
      workDir: path.join(wdir, "M715"),
      searchSeeds: seeds,
      confirmSeed: seedArg + wi * 709,
      contextLabel: seedArg + ":" + w.workloadId + ":M715",
    });
    const f15 = dec15.keptFallback ? sharedFree.exec : (dec15.confirmation?.medianCandidateCoreMs ?? dec15.candidateOnlyMedianCoreMs ?? sharedFree.exec);
    const fixed15 = dec15.amortizedExperienceBilledMs + dec15.verificationCoreMs;

    const p15Pairs = await measureM711InterleavedPairs({ workload: w, freeCandidate: sharedFree.lastCand, shiyanCandidate: dec15.deployedCandidate, pairs: M715_PROTOCOL_V2_1.interleavedPairs, seed: seedArg + wi * 239 + 715, workDir: path.join(wdir, "v21-M715"), tag: "m715" });
    const z15_100 = exactWilcoxonHodgesLehmannCiV21({ pairedBlockDiffs: p15Pairs.pairedDiffs, freeExecBlockMs: p15Pairs.freeExecMs, freeSearchSamples: sharedFree.searchSamples, shiyanSearchSamples: dec15.probeSearchSamplesMs, fixedShiyanOneTimeCoreMs: fixed15, jobs: 100, aaNoiseFloorPct: aa.noiseFloorPct, alphaOneSided: M715_PROTOCOL_V2_1.alphaOneSided });
    const z15_1000 = exactWilcoxonHodgesLehmannCiV21({ pairedBlockDiffs: p15Pairs.pairedDiffs, freeExecBlockMs: p15Pairs.freeExecMs, freeSearchSamples: sharedFree.searchSamples, shiyanSearchSamples: dec15.probeSearchSamplesMs, fixedShiyanOneTimeCoreMs: fixed15, jobs: 1000, aaNoiseFloorPct: aa.noiseFloorPct, alphaOneSided: M715_PROTOCOL_V2_1.alphaOneSided });
    const v1Ci100 = honestTotalCostBootstrapCi({ searchSamples: dec15.probeSearchSamplesMs, execSamples: p15Pairs.shiyanExecMs, fixedOneTimeCoreMs: fixed15, jobs: 100, seed: seedArg + wi * 239 + 151 });
    const v1Ci1000 = honestTotalCostBootstrapCi({ searchSamples: dec15.probeSearchSamplesMs, execSamples: p15Pairs.shiyanExecMs, fixedOneTimeCoreMs: fixed15, jobs: 1000, seed: seedArg + wi * 239 + 152 });

    const row = {
      workloadId: w.workloadId,
      regime,
      isGemm: w.kernelFamily === "batched_gemm",
      shape: w.m + "x" + w.n + "x" + w.k,
      aaNoiseFloorPct: r2(aa.noiseFloorPct),
      bestFreeArm: sharedFree.arm,
      sharedFreeMs: r2(sharedFree.exec),
      sharedFree100Ms: r1(sharedFree.total100),
      searchedCandidateId: dec15.searchedCandidateId,
      deployedCandidateId: dec15.deployedCandidateId,
      action: dec15.action,
      preProbeReason: dec15.preProbe.reason,
      paybackReason: dec15.paybackGate?.reason ?? "N/A (PRE_PROBE_SKIP)",
      amortizedExperienceMs: dec15.amortizedExperienceBilledMs,
      probeMedianMs: r1(dec15.probeSearchMedianMs),
      confirmCostMs: r1(dec15.verificationCoreMs),
      totalOneTimeMs: r1(dec15.totalOneTimeCoreMs),
      freshShiyanMs: r2(f15),
      perJobDeltaPct: r2(((f15 - sharedFree.exec) / Math.max(1e-6, sharedFree.exec)) * 100),
      v21Z100Ms: r1(z15_100.median),
      v21Ci100: [r1(z15_100.ciLow), r1(z15_100.ciHigh)] as readonly [number, number],
      v21Guard100Ms: r1(z15_100.noiseFloorGuardMs),
      v21Win100: z15_100.v21Win && p15Pairs.allAnswerPassed && !p15Pairs.inconclusive,
      v21Z1000Ms: r1(z15_1000.median),
      v21Ci1000: [r1(z15_1000.ciLow), r1(z15_1000.ciHigh)] as readonly [number, number],
      v21Guard1000Ms: r1(z15_1000.noiseFloorGuardMs),
      v21Win1000: z15_1000.v21Win && p15Pairs.allAnswerPassed && !p15Pairs.inconclusive,
      v1Win100: v1Ci100.ciHigh < sharedFreeCi100.ciLow && p15Pairs.allAnswerPassed && !p15Pairs.inconclusive,
      v1Win1000: v1Ci1000.ciHigh < sharedFreeCi1000.ciLow && p15Pairs.allAnswerPassed && !p15Pairs.inconclusive,
      cleanPairs: p15Pairs.cleanPairs,
      inconclusive: p15Pairs.inconclusive,
      answerPassed: p15Pairs.allAnswerPassed,
    };
    results.push(row);
    console.log(
      "  " + row.workloadId + " (" + row.regime + " " + row.shape + ") free=" + row.bestFreeArm + "@" + row.sharedFreeMs +
        "ms | act=" + row.action + " cand=" + row.deployedCandidateId + " 1x=" + row.totalOneTimeMs + "ms pj=" + row.freshShiyanMs +
        "ms (" + row.perJobDeltaPct + "%) | Z100=" + row.v21Z100Ms + " [" + row.v21Ci100[0] + "," + row.v21Ci100[1] + "] guard=" + row.v21Guard100Ms +
        " win100=" + row.v21Win100 + " win1k=" + row.v21Win1000,
    );
  }

  const summary = {
    workloads: results.length,
    v21N100Wins: results.filter((r) => r.v21Win100).length,
    v21N1000Wins: results.filter((r) => r.v21Win1000).length,
    gemmV21N100Wins: results.filter((r) => r.isGemm && r.v21Win100).length,
    gemmV21N1000Wins: results.filter((r) => r.isGemm && r.v21Win1000).length,
    v1N100Wins: results.filter((r) => r.v1Win100).length,
    v1N1000Wins: results.filter((r) => r.v1Win1000).length,
    worstPerJobDeltaPct: r2(Math.max(...results.map((r) => r.perJobDeltaPct))),
    totalPairedZ100Ms: r1(results.reduce((a, r) => a + r.v21Z100Ms, 0)),
    totalPairedZ1000Ms: r1(results.reduce((a, r) => a + r.v21Z1000Ms, 0)),
    inconclusive: results.filter((r) => r.inconclusive).length,
    answerPasses: results.filter((r) => r.answerPassed).length,
  };

  if (dryRunDev) {
    console.log("M715 DRY-RUN DEV PASSED:", JSON.stringify(summary));
    return;
  }

  const body = {
    milestone: "M715" as const,
    kind: repeat ? ("M715_SEALED_HELDOUT_REPEAT" as const) : ("M715_SEALED_HELDOUT_PRIMARY" as const),
    honestyLabels: M715_HONESTY_LABELS,
    executedAtUtc: new Date().toISOString(),
    seed: seedArg,
    freezeCommitSha,
    protocolSha256,
    calibrationReuse: cal,
    summary,
    results,
  };
  const receipt = { ...body, receiptSha256: sha256Canonical(body) };
  const outRel = repeat ? M715_HELDOUT_REPEAT_RECEIPT_REL_PATH : M715_HELDOUT_RECEIPT_REL_PATH;
  const outPath = path.join(process.cwd(), outRel);
  mkdirSync(path.dirname(outPath), { recursive: true });
  writeFileSync(outPath, JSON.stringify(receipt, null, 2) + "\n");
  console.log("SEALED M715 HELD-OUT (" + (repeat ? "REPEAT" : "PRIMARY") + ") seed=" + seedArg + " -> " + outRel + " sha=" + receipt.receiptSha256);
  console.log("SUMMARY:", JSON.stringify(summary));
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
