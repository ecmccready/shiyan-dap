/**
 * M714 Sealed Held-Out Runner (Protocol v2.1 primary + v1 secondary, N=100 & N=1,000).
 * Hard-enforces in code:
 *  - Byte-identical m711-engine.ts SHA-256 & reused M711 calibration receipt SHA-256
 *  - Passing M714 2-pair dev freeze-gate receipt (freezeGatePassed === true)
 *  - Strictly fresh 714xxxxx seed outside disallowed ranges (no earlier, no 706..713xxxxx, no 71400xxx)
 *  - Supports --dry-run-dev (1 workload on dev seed 71400997) and --repeat (second fresh seed if primary >= 3/4).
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
import { ensureM711Binaries, m711MatrixLeverSpace, readM711HostProfile } from "../src/lib/optimization-intelligence-plane/m711-levers";
import { m712RegimeFor } from "../src/lib/optimization-intelligence-plane/m712-archive";
import {
  runM714SymmetricPairedSearchProbe,
  runM714UnifiedDecision,
  verifyM714ReusedCalibration,
} from "../src/lib/optimization-intelligence-plane/m714-decision-core";
import { loadM714VerifiedExperience } from "../src/lib/optimization-intelligence-plane/m714-experience-store";
import { M714_DEV_SEEDS_EXCLUDED, M714_PROTOCOL_V2_1 } from "../src/lib/optimization-intelligence-plane/m714-protocol";

const FREE_ARMS: readonly BaselineArmId[] = ["DEFAULTS", "EXPERT_SETUP", "LIBXSMM_OR_OPENBLAS"];
const r1 = (v: number) => Math.round(v * 10) / 10;
const r2 = (v: number) => Math.round(v * 100) / 100;

function isDisallowedHeldoutSeed(seed: number): boolean {
  if (!Number.isInteger(seed) || seed <= 0) return true;
  if ((M714_DEV_SEEDS_EXCLUDED as readonly number[]).includes(seed)) return true;
  if (seed >= 70600000 && seed <= 71399999) return true;
  if (seed >= 71400000 && seed <= 71400999) return true;
  if (seed < 71400000 || seed > 71499999) return true;
  return false;
}

async function main(): Promise<void> {
  const args = process.argv.slice(2);
  const dryRunDev = args.includes("--dry-run-dev");
  const repeat = args.includes("--repeat");
  const seedArg = Number(args.find((a) => a.startsWith("--seed="))?.split("=")[1] ?? (dryRunDev ? "71400997" : "0"));
  const devReceiptRel =
    args.find((a) => a.startsWith("--dev-receipt="))?.split("=")[1] ??
    "src/lib/optimization-intelligence-plane/receipts/m714-dev-comparison.json";

  const cal = verifyM714ReusedCalibration();
  if (!cal.passed) throw new Error("M714_CALIBRATION_GATE_FAILED");
  const exp = loadM714VerifiedExperience();

  let freezeCommitSha = "DRY_RUN_DEV";
  let protocolSha256 = "DRY_RUN_DEV";
  if (!dryRunDev) {
    if (isDisallowedHeldoutSeed(seedArg)) {
      throw new Error("M714_DISALLOWED_HELDOUT_SEED: " + seedArg);
    }
    const devPath = path.join(process.cwd(), devReceiptRel);
    if (!existsSync(devPath)) throw new Error("M714_MISSING_DEV_RECEIPT: " + devReceiptRel);
    const devRec = JSON.parse(readFileSync(devPath, "utf8")) as { freezeGatePassed: boolean };
    if (!devRec.freezeGatePassed) throw new Error("M714_FREEZE_GATE_FAILED: refusing held-out run");

    if (repeat) {
      const primaryPath = path.join(process.cwd(), "src/lib/optimization-intelligence-plane/receipts/m714-sealed-heldout.json");
      if (!existsSync(primaryPath)) throw new Error("M714_MISSING_PRIMARY_HELDOUT_FOR_REPEAT");
      const prim = JSON.parse(readFileSync(primaryPath, "utf8")) as { seed: number };
      if (prim.seed === seedArg) throw new Error("M714_REPEAT_SEED_MUST_DIFFER_FROM_PRIMARY");
    }

    const protoRec = JSON.parse(
      readFileSync(path.join(process.cwd(), "src/lib/optimization-intelligence-plane/receipts/m714-protocol.json"), "utf8"),
    ) as { receiptSha256: string };
    protocolSha256 = protoRec.receiptSha256;
    freezeCommitSha = execFileSync("git", ["rev-parse", "HEAD"], { encoding: "utf8" }).trim();
  }

  ensureM711Binaries();
  const host711 = readM711HostProfile();
  const exp714 = exp.amortizedExperienceCoreMs;

  const allWorkloads = deriveWorkloads(seedArg, "heldout").filter((w): w is MatrixWorkload => w.family === "small_matrix_kernel");
  const workloads = dryRunDev ? allWorkloads.slice(0, 1) : allWorkloads;
  const root = "/tmp/m714-heldout-" + seedArg + (dryRunDev ? "-dryrun" : "");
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

    const cand14 = m711MatrixLeverSpace(w, host711).candidates[0]!;
    const r14Recs = [];
    for (const s of seeds) r14Recs.push(await runM714SymmetricPairedSearchProbe({ workload: w, candidate: cand14, bestFreeCandidate: sharedFree.lastCand, workDir: path.join(wdir, "M714-" + s), pairSeed: s }));
    const s14Samples = r14Recs.map((r) => r.searchCostMs);
    const dec14 = await runM714UnifiedDecision({
      workload: w,
      armRecs: r14Recs,
      bestFreeCandidate: sharedFree.lastCand,
      amortizedExperienceCoreMs: exp714,
      noiseFloorPct: aa.noiseFloorPct,
      confirmWorkDir: path.join(wdir, "conf-M714"),
      confirmSeed: seedArg + wi * 707,
      contextLabel: seedArg + ":" + w.workloadId + ":M714",
    });
    const v14 = dec14.confirmation ? dec14.confirmation.verificationCoreMs : 0;
    const f14 = dec14.keptFallback ? sharedFree.exec : (dec14.confirmation?.medianCandidateCoreMs ?? dec14.extracted.candidateOnlyMedianCoreMs);
    const ot14 = dec14.extracted.searchCostMedianCoreMs + exp714 + v14;

    const p14Pairs = await measureM711InterleavedPairs({ workload: w, freeCandidate: sharedFree.lastCand, shiyanCandidate: dec14.deployedCandidate, pairs: M714_PROTOCOL_V2_1.interleavedPairs, seed: seedArg + wi * 239 + 714, workDir: path.join(wdir, "v21-M714"), tag: "m714" });
    const z14_100 = exactWilcoxonHodgesLehmannCiV21({ pairedBlockDiffs: p14Pairs.pairedDiffs, freeExecBlockMs: p14Pairs.freeExecMs, freeSearchSamples: sharedFree.searchSamples, shiyanSearchSamples: s14Samples, fixedShiyanOneTimeCoreMs: exp714 + v14, jobs: 100, aaNoiseFloorPct: aa.noiseFloorPct, alphaOneSided: M714_PROTOCOL_V2_1.alphaOneSided });
    const z14_1000 = exactWilcoxonHodgesLehmannCiV21({ pairedBlockDiffs: p14Pairs.pairedDiffs, freeExecBlockMs: p14Pairs.freeExecMs, freeSearchSamples: sharedFree.searchSamples, shiyanSearchSamples: s14Samples, fixedShiyanOneTimeCoreMs: exp714 + v14, jobs: 1000, aaNoiseFloorPct: aa.noiseFloorPct, alphaOneSided: M714_PROTOCOL_V2_1.alphaOneSided });
    const v1Ci14_100 = honestTotalCostBootstrapCi({ searchSamples: s14Samples, execSamples: p14Pairs.shiyanExecMs, fixedOneTimeCoreMs: exp714 + v14, jobs: 100, seed: seedArg + wi * 239 + 141 });
    const v1Ci14_1000 = honestTotalCostBootstrapCi({ searchSamples: s14Samples, execSamples: p14Pairs.shiyanExecMs, fixedOneTimeCoreMs: exp714 + v14, jobs: 1000, seed: seedArg + wi * 239 + 142 });

    const row = {
      workloadId: w.workloadId,
      regime,
      shape: w.m + "x" + w.n + "x" + w.k,
      aaNoiseFloorPct: r2(aa.noiseFloorPct),
      bestFreeArm: sharedFree.arm,
      sharedFreeMs: r2(sharedFree.exec),
      sharedFree100Ms: r1(sharedFree.total100),
      searchedCandidateId: dec14.extracted.candidate.candidateId,
      deployedCandidateId: dec14.deployedCandidateId,
      action: dec14.action,
      paybackReason: dec14.paybackGate.reason,
      amortizedExperienceMs: exp714,
      probeMedianMs: r1(dec14.extracted.searchCostMedianCoreMs),
      confirmCostMs: r1(v14),
      totalOneTimeMs: r1(ot14),
      freshShiyanMs: r2(f14),
      perJobDeltaPct: r2(((f14 - sharedFree.exec) / sharedFree.exec) * 100),
      v21Z100Ms: r1(z14_100.median),
      v21Ci100: [r1(z14_100.ciLow), r1(z14_100.ciHigh)] as const,
      v21Guard100Ms: r1(z14_100.noiseFloorGuardMs),
      v21Win100: !p14Pairs.inconclusive && p14Pairs.allAnswerPassed && z14_100.v21Win,
      v21Z1000Ms: r1(z14_1000.median),
      v21Ci1000: [r1(z14_1000.ciLow), r1(z14_1000.ciHigh)] as const,
      v21Guard1000Ms: r1(z14_1000.noiseFloorGuardMs),
      v21Win1000: !p14Pairs.inconclusive && p14Pairs.allAnswerPassed && z14_1000.v21Win,
      v1Win100: v1Ci14_100.ciHigh < sharedFreeCi100.ciLow,
      v1Win1000: v1Ci14_1000.ciHigh < sharedFreeCi1000.ciLow,
      cleanPairs: p14Pairs.cleanPairs,
      inconclusive: p14Pairs.inconclusive,
      answerPassed: p14Pairs.allAnswerPassed,
    };
    results.push(row);
    console.log(
      "  [" +
        seedArg +
        " " +
        row.workloadId +
        " " +
        row.shape +
        "] " +
        row.action +
        " | free=" +
        row.bestFreeArm +
        " (" +
        row.sharedFreeMs +
        "ms) | perJob=" +
        (row.perJobDeltaPct >= 0 ? "+" : "") +
        row.perJobDeltaPct +
        "% | 1x=" +
        row.totalOneTimeMs +
        "ms (exp=" +
        row.amortizedExperienceMs +
        "+probe=" +
        row.probeMedianMs +
        "+conf=" +
        row.confirmCostMs +
        ") | v21Z100=" +
        row.v21Z100Ms +
        "ms CI=[" +
        row.v21Ci100[0] +
        "," +
        row.v21Ci100[1] +
        "] g=" +
        row.v21Guard100Ms +
        "ms " +
        (row.v21Win100 ? "WIN" : "NO") +
        " | v1@100=" +
        (row.v1Win100 ? "WIN" : "NO") +
        " | v21@1k=" +
        (row.v21Win1000 ? "WIN" : "NO"),
    );
  }
  execFileSync("rm", ["-rf", root]);

  if (dryRunDev) {
    console.log("M714 DEV DRY RUN: PASS");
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
    milestone: "M714" as const,
    runKind: repeat ? ("SEALED_HELDOUT_REPEAT" as const) : ("SEALED_HELDOUT_PRIMARY" as const),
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
  const relOut = repeat
    ? "src/lib/optimization-intelligence-plane/receipts/m714-sealed-heldout-repeat.json"
    : "src/lib/optimization-intelligence-plane/receipts/m714-sealed-heldout.json";
  const outPath = path.join(process.cwd(), relOut);
  mkdirSync(path.dirname(outPath), { recursive: true });
  writeFileSync(outPath, JSON.stringify(receipt, null, 2) + "\n");
  console.log("Sealed M714 held-out receipt at " + relOut + " | v21@100=" + summary.v21N100Wins + "/4 | v21@1k=" + summary.v21N1000Wins + "/4 | Z100=" + summary.totalPairedZ100Ms + "ms | worst=" + summary.worstPerJobDeltaPct + "%");
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
