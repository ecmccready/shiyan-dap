/**
 * M713 Sealed Held-Out Runner (Protocol v2.1 primary + v1 secondary, N=100 & N=1,000).
 * Hard-enforces in code:
 *  - Byte-identical m711-engine.ts SHA-256 & reused M711 calibration receipt SHA-256
 *  - Passing dev freeze-gate receipt (m713-dev-comparison*.json with freezeGatePassed === true)
 *  - Strictly fresh 713xxxxx seed outside disallowed ranges (no earlier, no 711xxxxx, no 712xxxxx, no 71300xxx)
 *  - Supports --dry-run-dev (1 workload on dev seed 71300997) to verify the full held-out runner pre-freeze.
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
  type M711TrainingReceipt,
} from "../src/lib/optimization-intelligence-plane/m711-engine";
import { ensureM711Binaries, m711MatrixLeverSpace, readM711HostProfile } from "../src/lib/optimization-intelligence-plane/m711-levers";
import { M711_TRAINING_RECEIPT_REL_PATH } from "../src/lib/optimization-intelligence-plane/m711-protocol";
import { m712RegimeFor } from "../src/lib/optimization-intelligence-plane/m712-archive";
import {
  runM713SymmetricPairedSearchProbe,
  runM713UnifiedDecision,
  verifyM713ReusedCalibration,
} from "../src/lib/optimization-intelligence-plane/m713-decision-core";
import { loadM713VerifiedExperience } from "../src/lib/optimization-intelligence-plane/m713-experience-store";
import { M713_DEV_SEEDS_EXCLUDED, M713_PROTOCOL_V2_1 } from "../src/lib/optimization-intelligence-plane/m713-protocol";

const FREE_ARMS: readonly BaselineArmId[] = ["DEFAULTS", "EXPERT_SETUP", "LIBXSMM_OR_OPENBLAS"];
const r1 = (v: number) => Math.round(v * 10) / 10;
const r2 = (v: number) => Math.round(v * 100) / 100;

function isDisallowedHeldoutSeed(seed: number): boolean {
  if (!Number.isInteger(seed) || seed <= 0) return true;
  if ((M713_DEV_SEEDS_EXCLUDED as readonly number[]).includes(seed)) return true;
  if (seed >= 71100000 && seed <= 71299999) return true;
  if (seed >= 71300000 && seed <= 71300999) return true;
  if (seed < 71300000 || seed > 71399999) return true;
  return false;
}

async function main(): Promise<void> {
  const args = process.argv.slice(2);
  const dryRunDev = args.includes("--dry-run-dev");
  const repeat = args.includes("--repeat");
  const seedArg = Number(args.find((a) => a.startsWith("--seed="))?.split("=")[1] ?? (dryRunDev ? "71300997" : "0"));
  const devReceiptRel = args.find((a) => a.startsWith("--dev-receipt="))?.split("=")[1] ??
    "src/lib/optimization-intelligence-plane/receipts/m713-dev-comparison.json";

  const cal = verifyM713ReusedCalibration();
  if (!cal.passed) throw new Error("M713_CALIBRATION_GATE_FAILED");
  const exp = loadM713VerifiedExperience();

  let freezeCommitSha = "DRY_RUN_DEV";
  let protocolSha256 = "DRY_RUN_DEV";
  if (!dryRunDev) {
    if (isDisallowedHeldoutSeed(seedArg)) {
      throw new Error("M713_DISALLOWED_HELDOUT_SEED: " + seedArg);
    }
    const devPath = path.join(process.cwd(), devReceiptRel);
    if (!existsSync(devPath)) throw new Error("M713_MISSING_DEV_RECEIPT: " + devReceiptRel);
    const devRec = JSON.parse(readFileSync(devPath, "utf8")) as { freezeGatePassed: boolean };
    if (!devRec.freezeGatePassed) throw new Error("M713_FREEZE_GATE_FAILED: refusing held-out run");

    const protoRec = JSON.parse(
      readFileSync(path.join(process.cwd(), "src/lib/optimization-intelligence-plane/receipts/m713-protocol.json"), "utf8"),
    ) as { receiptSha256: string };
    protocolSha256 = protoRec.receiptSha256;
    freezeCommitSha = execFileSync("git", ["rev-parse", "HEAD"], { encoding: "utf8" }).trim();
  }

  ensureM711Binaries();
  const host711 = readM711HostProfile();
  const t711 = JSON.parse(readFileSync(path.join(process.cwd(), M711_TRAINING_RECEIPT_REL_PATH), "utf8")) as M711TrainingReceipt;
  const exp713 = (t711.costs.hostProfileCoreMs + t711.costs.kernelCompileCoreMs + t711.costs.matrixTrainingCoreMs) / 4;

  const allWorkloads = deriveWorkloads(seedArg, "heldout").filter((w): w is MatrixWorkload => w.family === "small_matrix_kernel");
  const workloads = dryRunDev ? allWorkloads.slice(0, 1) : allWorkloads;
  const root = "/tmp/m713-heldout-" + seedArg + (dryRunDev ? "-dryrun" : "");
  mkdirSync(root, { recursive: true });

  const results = [];
  for (let wi = 0; wi < workloads.length; wi++) {
    const w = workloads[wi]!;
    const regime = m712RegimeFor(w);
    const wdir = path.join(root, w.workloadId);
    mkdirSync(wdir, { recursive: true });
    const aa = await measureM711Aa(w, path.join(wdir, "aa"), seedArg + wi * 31);
    const seeds = searchSeedsFor(seedArg, wi, 5);

    const freeByArm: { arm: BaselineArmId; search: number; searchSamples: number[]; exec: number; execSamples: number[]; total100: number; lastCand: CandidateSpec }[] = [];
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

    const cand13 = m711MatrixLeverSpace(w, host711).candidates[0]!;
    const r13Recs = [];
    for (const s of seeds) r13Recs.push(await runM713SymmetricPairedSearchProbe({ workload: w, candidate: cand13, bestFreeCandidate: sharedFree.lastCand, workDir: path.join(wdir, "M713-" + s), pairSeed: s }));
    const s13Samples = r13Recs.map((r) => r.searchCostMs);
    const dec13 = await runM713UnifiedDecision({ workload: w, armRecs: r13Recs, bestFreeCandidate: sharedFree.lastCand, amortizedExperienceCoreMs: exp713, noiseFloorPct: aa.noiseFloorPct, confirmWorkDir: path.join(wdir, "conf-M713"), confirmSeed: seedArg + wi * 606, contextLabel: seedArg + ":" + w.workloadId + ":M713" });
    const v13 = dec13.confirmation ? dec13.confirmation.verificationCoreMs : 0;
    const f13 = dec13.keptFallback ? sharedFree.exec : (dec13.confirmation?.medianCandidateCoreMs ?? dec13.extracted.candidateOnlyMedianCoreMs);
    const ot13 = dec13.extracted.searchCostMedianCoreMs + exp713 + v13;

    const p13Pairs = await measureM711InterleavedPairs({ workload: w, freeCandidate: sharedFree.lastCand, shiyanCandidate: dec13.deployedCandidate, pairs: M713_PROTOCOL_V2_1.interleavedPairs, seed: seedArg + wi * 227 + 713, workDir: path.join(wdir, "v21-M713"), tag: "m713" });
    const z13_100 = exactWilcoxonHodgesLehmannCiV21({ pairedBlockDiffs: p13Pairs.pairedDiffs, freeExecBlockMs: p13Pairs.freeExecMs, freeSearchSamples: sharedFree.searchSamples, shiyanSearchSamples: s13Samples, fixedShiyanOneTimeCoreMs: exp713 + v13, jobs: 100, aaNoiseFloorPct: aa.noiseFloorPct, alphaOneSided: M713_PROTOCOL_V2_1.alphaOneSided });
    const z13_1000 = exactWilcoxonHodgesLehmannCiV21({ pairedBlockDiffs: p13Pairs.pairedDiffs, freeExecBlockMs: p13Pairs.freeExecMs, freeSearchSamples: sharedFree.searchSamples, shiyanSearchSamples: s13Samples, fixedShiyanOneTimeCoreMs: exp713 + v13, jobs: 1000, aaNoiseFloorPct: aa.noiseFloorPct, alphaOneSided: M713_PROTOCOL_V2_1.alphaOneSided });
    const v1Ci13_100 = honestTotalCostBootstrapCi({ searchSamples: s13Samples, execSamples: p13Pairs.shiyanExecMs, fixedOneTimeCoreMs: exp713 + v13, jobs: 100, seed: seedArg + wi * 227 + 131 });
    const v1Ci13_1000 = honestTotalCostBootstrapCi({ searchSamples: s13Samples, execSamples: p13Pairs.shiyanExecMs, fixedOneTimeCoreMs: exp713 + v13, jobs: 1000, seed: seedArg + wi * 227 + 132 });

    const row = {
      workloadId: w.workloadId,
      regime,
      shape: w.m + "x" + w.n + "x" + w.k,
      aaNoiseFloorPct: r2(aa.noiseFloorPct),
      bestFreeArm: sharedFree.arm,
      sharedFreeMs: r2(sharedFree.exec),
      sharedFree100Ms: r1(sharedFree.total100),
      searchedCandidateId: dec13.extracted.candidate.candidateId,
      deployedCandidateId: dec13.deployedCandidateId,
      action: dec13.action,
      totalOneTimeMs: r1(ot13),
      freshShiyanMs: r2(f13),
      perJobDeltaPct: r2(((f13 - sharedFree.exec) / sharedFree.exec) * 100),
      v21Z100Ms: r1(z13_100.median),
      v21Ci100: [r1(z13_100.ciLow), r1(z13_100.ciHigh)] as const,
      v21Guard100Ms: r1(z13_100.noiseFloorGuardMs),
      v21Win100: !p13Pairs.inconclusive && p13Pairs.allAnswerPassed && z13_100.v21Win,
      v21Z1000Ms: r1(z13_1000.median),
      v21Ci1000: [r1(z13_1000.ciLow), r1(z13_1000.ciHigh)] as const,
      v21Guard1000Ms: r1(z13_1000.noiseFloorGuardMs),
      v21Win1000: !p13Pairs.inconclusive && p13Pairs.allAnswerPassed && z13_1000.v21Win,
      v1Win100: v1Ci13_100.ciHigh < sharedFreeCi100.ciLow,
      v1Win1000: v1Ci13_1000.ciHigh < sharedFreeCi1000.ciLow,
      cleanPairs: p13Pairs.cleanPairs,
      inconclusive: p13Pairs.inconclusive,
      answerPassed: p13Pairs.allAnswerPassed,
    };
    results.push(row);
    console.log(
      "  [" + seedArg + " " + row.workloadId + " " + row.shape + "] " + row.action +
      " | free=" + row.bestFreeArm + " (" + row.sharedFreeMs + "ms) | perJob=" + (row.perJobDeltaPct >= 0 ? "+" : "") + row.perJobDeltaPct + "%" +
      " | 1x=" + row.totalOneTimeMs + "ms | v21Z100=" + row.v21Z100Ms + "ms CI=[" + row.v21Ci100[0] + "," + row.v21Ci100[1] + "] g=" + row.v21Guard100Ms + "ms " + (row.v21Win100 ? "WIN" : "NO") +
      " | v1@100=" + (row.v1Win100 ? "WIN" : "NO") + " | v21@1k=" + (row.v21Win1000 ? "WIN" : "NO"),
    );
  }
  execFileSync("rm", ["-rf", root]);

  if (dryRunDev) {
    console.log("M713 DEV DRY RUN: PASS");
    return;
  }

  const summary = {
    workloads: results.length,
    v21N100Wins: results.filter((r) => r.v21Win100).length,
    v21N1000Wins: results.filter((r) => r.v21Win1000).length,
    v1N100Wins: results.filter((r) => r.v1Win100).length,
    v1N1000Wins: results.filter((r) => r.v1Win1000).length,
    worstPerJobDeltaPct: r2(Math.max(...results.map((r) => r.perJobDeltaPct))),
    totalPairedZ100Ms: r1(results.reduce((s, r) => s + r.v21Z100Ms, 0)),
    totalPairedZ1000Ms: r1(results.reduce((s, r) => s + r.v21Z1000Ms, 0)),
    inconclusive: results.filter((r) => r.inconclusive).length,
    answerPasses: results.filter((r) => r.answerPassed).length,
  };
  const body = {
    milestone: "M713",
    runKind: repeat ? "SEALED_HELDOUT_REPEAT" : "SEALED_HELDOUT_PRIMARY",
    seed: seedArg,
    executedAtUtc: new Date().toISOString(),
    freezeCommitSha,
    protocolSha256,
    calibrationReuse: cal,
    verifiedExperience: exp,
    summary,
    results,
  };
  const receipt = { ...body, receiptSha256: sha256Canonical(body) };
  const fileName = repeat ? "m713-sealed-heldout-repeat.json" : "m713-sealed-heldout.json";
  const outPath = path.join(process.cwd(), "src/lib/optimization-intelligence-plane/receipts", fileName);
  writeFileSync(outPath, JSON.stringify(receipt, null, 2) + "\n");
  console.log("SEALED " + fileName + " sha256=" + receipt.receiptSha256);
  console.log("SUMMARY:", JSON.stringify(summary));
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
