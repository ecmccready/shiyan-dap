/**
 * M718 Part A: Confirmatory Replication Runner for Frozen M717 (ac04175b) — CPU_LIVE.
 *  - Executes frozen M717 (ac04175b) BYTE-IDENTICAL with zero changes to engine, decision core,
 *    levers, experience store, protocol, or prebuilt binaries.
 *  - Asserts exact SHA-256 parity of all M717 modules, m717-protocol.json, and prebuilt ELF binaries.
 *  - Requires m718-m717-replication-preregistration.json committed BEFORE drawing seeds.
 *  - Runs the exact same measurement loop as scripts/run-m717-heldout.ts on fresh 718xxxxx seeds.
 *  - Reports BOTH pre-registered billing and full-build-cost sensitivity.
 */
import assert from "node:assert/strict";
import { execSync } from "node:child_process";
import { createHash } from "node:crypto";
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
import { ensureM711Binaries, readM711HostProfile } from "../src/lib/optimization-intelligence-plane/m711-levers";
import { m712RegimeFor } from "../src/lib/optimization-intelligence-plane/m712-archive";
import { runM717UnifiedDecision, verifyM717ReusedCalibration } from "../src/lib/optimization-intelligence-plane/m717-decision-core";
import { loadM717VerifiedExperience } from "../src/lib/optimization-intelligence-plane/m717-experience-store";
import {
  M717_HONESTY_LABELS,
  M717_PREBUILT_BILLING,
  M717_PROTOCOL_REL_PATH,
  M717_PROTOCOL_V2_1,
} from "../src/lib/optimization-intelligence-plane/m717-protocol";

const r1 = (v: number) => Math.round(v * 10) / 10;
const r2 = (v: number) => Math.round(v * 100) / 100;
const r3 = (v: number) => Math.round(v * 1000) / 1000;
const FREE_ARMS: readonly BaselineArmId[] = ["DEFAULTS", "EXPERT_SETUP", "LIBXSMM_OR_OPENBLAS"];

const PREREG_REL_PATH = "src/lib/optimization-intelligence-plane/receipts/m718-m717-replication-preregistration.json";
const SEED1_REL_PATH = "src/lib/optimization-intelligence-plane/receipts/m718-m717-replication-seed1.json";
const SEED2_REL_PATH = "src/lib/optimization-intelligence-plane/receipts/m718-m717-replication-seed2.json";

const EXPECTED_AC04175B_SHAS: Record<string, string> = {
  "src/lib/optimization-intelligence-plane/m711-engine.ts": "3c89518ec4b1b8d0d33a1bb1577c970fc2040a634f80bfa69f60b908be4b27c9",
  "src/lib/optimization-intelligence-plane/m717-decision-core.ts": "434fd4700ac52f292ab35196542b210b257358b7b5c45ab13a3656b6b9eaead5",
  "src/lib/optimization-intelligence-plane/m717-levers.ts": "2e39452411f954c23920e1c45180c0dac446833e12b973f9aea95b73b54c7154",
  "src/lib/optimization-intelligence-plane/m717-experience-store.ts": "e41744f2db225a154bc1bf8632dceeb8eec45ec8b183cdae69e15f772c76a31d",
  "src/lib/optimization-intelligence-plane/m717-protocol.ts": "b3b9c63589080953d936b7323d5cdc5bc24915033172f7ffe500cd7d27c7b0da",
};

function sha256File(rel: string): string {
  return createHash("sha256").update(readFileSync(path.join(process.cwd(), rel))).digest("hex");
}

async function main(): Promise<void> {
  const args = process.argv.slice(2);
  const seedIdx = args.indexOf("--seed");
  const slotIdx = args.indexOf("--slot");
  const seedArg = seedIdx >= 0 ? Number(args[seedIdx + 1]) : NaN;
  const slotArg = slotIdx >= 0 ? Number(args[slotIdx + 1]) : NaN;
  const noteIdx = args.indexOf("--interrupted-rerun-note");
  const interruptedRerunNote = noteIdx >= 0 ? String(args[noteIdx + 1] ?? "") : undefined;

  assert.ok(Number.isInteger(seedArg) && seedArg >= 71810000 && seedArg <= 71899999, "Expected fresh 71810000..71899999 --seed, got " + seedArg);
  assert.ok(slotArg === 1 || slotArg === 2, "Expected --slot 1 or 2, got " + slotArg);

  // Verify byte-identical frozen M717 (ac04175b) code
  for (const [rel, expectedSha] of Object.entries(EXPECTED_AC04175B_SHAS)) {
    assert.equal(sha256File(rel), expectedSha, "Frozen M717 file SHA mismatch for " + rel);
  }

  // Verify pre-registration exists and is canonical
  const preregPath = path.join(process.cwd(), PREREG_REL_PATH);
  assert.ok(existsSync(preregPath), "Pre-registration file must exist and be committed before drawing seeds");
  const prereg = JSON.parse(readFileSync(preregPath, "utf8")) as { receiptSha256: string; [k: string]: unknown };
  const { receiptSha256: preregSha, ...preregBody } = prereg;
  assert.equal(sha256Canonical(preregBody), preregSha, "Pre-registration SHA-256 mismatch");
  const preregCommitSha = execSync("git log -n 1 --format=%H -- " + PREREG_REL_PATH, { encoding: "utf8" }).trim();
  assert.ok(preregCommitSha.length === 40, "Pre-registration file must be committed in git before running");

  // Verify frozen M717 protocol SHA matches ac04175b
  const protoPath = path.join(process.cwd(), M717_PROTOCOL_REL_PATH);
  const proto = JSON.parse(readFileSync(protoPath, "utf8")) as { receiptSha256: string; [k: string]: unknown };
  const { receiptSha256: protocolSha256, ...pBody } = proto;
  assert.equal(sha256Canonical(pBody), protocolSha256, "Frozen M717 protocol SHA-256 mismatch");
  assert.equal(protocolSha256, "7f709e78b0f156e41bb39a9c8076709d86e6e686bcf4fadf5bab312c0c3c9925", "Expected M717 protocol SHA 7f709e78...");

  if (slotArg === 2) {
    const s1Path = path.join(process.cwd(), SEED1_REL_PATH);
    assert.ok(existsSync(s1Path), "Slot 1 receipt must be sealed before slot 2");
    const s1 = JSON.parse(readFileSync(s1Path, "utf8")) as { seed: number };
    assert.notEqual(s1.seed, seedArg, "Slot 2 seed must differ from Slot 1 seed");
  }

  const cal = verifyM717ReusedCalibration();
  assert.equal(cal.passed, true, "Calibration reuse failed");
  const exp = loadM717VerifiedExperience();
  // Verify prebuilt binary SHAs match ac04175b manifest
  for (const cls of ["small_gemm", "medium_gemm", "fused"] as const) {
    const entry = exp.prebuiltManifest.byClass[cls];
    assert.equal(sha256File(entry.binaryRelPath), entry.binarySha256, "Prebuilt binary SHA mismatch for " + cls);
  }

  ensureM711Binaries();
  const host = readM711HostProfile();

  const ws = deriveWorkloads(seedArg, "heldout").filter(
    (w): w is MatrixWorkload => w.family === "small_matrix_kernel",
  );
  const runDir = "/tmp/m718-m717-repl-slot" + slotArg + "-" + seedArg;
  mkdirSync(runDir, { recursive: true });

  const results = [];
  for (let wi = 0; wi < ws.length; wi++) {
    const w = ws[wi]!;
    const wdir = path.join(runDir, w.workloadId);
    mkdirSync(wdir, { recursive: true });
    const regime = m712RegimeFor(w);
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
      for (const s of seeds) {
        recs.push(await runM711BaselineArm({ arm, workload: w, budget: 1, seed: s, workDir: path.join(wdir, "free-" + arm + "-" + s) }));
      }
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

    const dec17 = await runM717UnifiedDecision({
      workload: w,
      bestFreeArm: sharedFree.arm,
      measuredBestFreeCoreMs: sharedFree.exec,
      bestFreeCandidate: sharedFree.lastCand,
      prebuiltManifest: exp.prebuiltManifest,
      priors: exp.bestFreeSkipPriors,
      preProbeRoutingCoreMs: exp.preProbeRoutingCoreMs,
      host,
      noiseFloorPct: aa.noiseFloorPct,
      workDir: path.join(wdir, "M717"),
      searchSeeds: seeds,
      confirmSeed: seedArg + wi * 743,
      contextLabel: seedArg + ":" + w.workloadId + ":M717_REPL",
    });

    const f17 = dec17.keptFallback ? sharedFree.exec : (dec17.confirmation?.medianCandidateCoreMs ?? dec17.candidateOnlyMedianCoreMs ?? sharedFree.exec);
    const fixed17 = dec17.billedArtifactCoreMs + dec17.verificationCoreMs;
    const fixed17FullBuild = dec17.fullUnamortizedBuildMs + dec17.billedLoadVerifyMs + dec17.verificationCoreMs;

    const p17Pairs = await measureM711InterleavedPairs({
      workload: w,
      freeCandidate: sharedFree.lastCand,
      shiyanCandidate: dec17.deployedCandidate,
      pairs: M717_PROTOCOL_V2_1.interleavedPairs,
      seed: seedArg + wi * 257 + 717,
      workDir: path.join(wdir, "v21-M717"),
      tag: "m717",
    });

    const z17_100 = exactWilcoxonHodgesLehmannCiV21({ pairedBlockDiffs: p17Pairs.pairedDiffs, freeExecBlockMs: p17Pairs.freeExecMs, freeSearchSamples: sharedFree.searchSamples, shiyanSearchSamples: dec17.probeSearchSamplesMs, fixedShiyanOneTimeCoreMs: fixed17, jobs: 100, aaNoiseFloorPct: aa.noiseFloorPct, alphaOneSided: M717_PROTOCOL_V2_1.alphaOneSided });
    const z17_1000 = exactWilcoxonHodgesLehmannCiV21({ pairedBlockDiffs: p17Pairs.pairedDiffs, freeExecBlockMs: p17Pairs.freeExecMs, freeSearchSamples: sharedFree.searchSamples, shiyanSearchSamples: dec17.probeSearchSamplesMs, fixedShiyanOneTimeCoreMs: fixed17, jobs: 1000, aaNoiseFloorPct: aa.noiseFloorPct, alphaOneSided: M717_PROTOCOL_V2_1.alphaOneSided });
    const v1Ci100 = honestTotalCostBootstrapCi({ searchSamples: dec17.probeSearchSamplesMs, execSamples: p17Pairs.shiyanExecMs, fixedOneTimeCoreMs: fixed17, jobs: 100, seed: seedArg + wi * 257 + 171 });
    const v1Ci1000 = honestTotalCostBootstrapCi({ searchSamples: dec17.probeSearchSamplesMs, execSamples: p17Pairs.shiyanExecMs, fixedOneTimeCoreMs: fixed17, jobs: 1000, seed: seedArg + wi * 257 + 172 });

    const z17Full_100 = exactWilcoxonHodgesLehmannCiV21({ pairedBlockDiffs: p17Pairs.pairedDiffs, freeExecBlockMs: p17Pairs.freeExecMs, freeSearchSamples: sharedFree.searchSamples, shiyanSearchSamples: dec17.probeSearchSamplesMs, fixedShiyanOneTimeCoreMs: fixed17FullBuild, jobs: 100, aaNoiseFloorPct: aa.noiseFloorPct, alphaOneSided: M717_PROTOCOL_V2_1.alphaOneSided });
    const z17Full_1000 = exactWilcoxonHodgesLehmannCiV21({ pairedBlockDiffs: p17Pairs.pairedDiffs, freeExecBlockMs: p17Pairs.freeExecMs, freeSearchSamples: sharedFree.searchSamples, shiyanSearchSamples: dec17.probeSearchSamplesMs, fixedShiyanOneTimeCoreMs: fixed17FullBuild, jobs: 1000, aaNoiseFloorPct: aa.noiseFloorPct, alphaOneSided: M717_PROTOCOL_V2_1.alphaOneSided });

    const row = {
      workloadId: w.workloadId,
      regime,
      isGemm: w.kernelFamily === "batched_gemm",
      shape: w.m + "x" + w.n + "x" + w.k,
      aaNoiseFloorPct: r2(aa.noiseFloorPct),
      bestFreeArm: sharedFree.arm,
      sharedFreeMs: r2(sharedFree.exec),
      sharedFree100Ms: r1(sharedFree.total100),
      searchedCandidateId: dec17.searchedCandidateId,
      deployedCandidateId: dec17.deployedCandidateId,
      action: dec17.action,
      billedAmortizedBuildMs: r3(dec17.billedAmortizedBuildMs),
      billedLoadVerifyMs: r3(dec17.billedLoadVerifyMs),
      billedArtifactCoreMs: r3(dec17.billedArtifactCoreMs),
      fullUnamortizedBuildMs: r3(dec17.fullUnamortizedBuildMs),
      preProbeReason: dec17.preProbe.reason,
      gemmProbeGateReason: dec17.gemmProbeGate.reason,
      paybackReason: dec17.paybackGate?.reason ?? "N/A (" + dec17.action + ")",
      probeMedianMs: r1(dec17.probeSearchMedianMs),
      confirmCostMs: r1(dec17.verificationCoreMs),
      totalOneTimeMs: r1(dec17.totalOneTimeCoreMs),
      freshShiyanMs: r2(f17),
      perJobDeltaPct: r2(((f17 - sharedFree.exec) / Math.max(1e-6, sharedFree.exec)) * 100),
      v21Z100Ms: r1(z17_100.median),
      v21Ci100: [r1(z17_100.ciLow), r1(z17_100.ciHigh)] as readonly [number, number],
      v21Guard100Ms: r1(z17_100.noiseFloorGuardMs),
      v21Win100: z17_100.v21Win && p17Pairs.allAnswerPassed && !p17Pairs.inconclusive,
      v21Z1000Ms: r1(z17_1000.median),
      v21Ci1000: [r1(z17_1000.ciLow), r1(z17_1000.ciHigh)] as readonly [number, number],
      v21Guard1000Ms: r1(z17_1000.noiseFloorGuardMs),
      v21Win1000: z17_1000.v21Win && p17Pairs.allAnswerPassed && !p17Pairs.inconclusive,
      v1Win100: v1Ci100.ciHigh < sharedFreeCi100.ciLow && p17Pairs.allAnswerPassed && !p17Pairs.inconclusive,
      v1Win1000: v1Ci1000.ciHigh < sharedFreeCi1000.ciLow && p17Pairs.allAnswerPassed && !p17Pairs.inconclusive,
      fullBuildSensitivity: {
        fixedOneTimeCoreMs: r1(fixed17FullBuild),
        totalOneTimeMs: r1(dec17.probeSearchMedianMs + fixed17FullBuild),
        v21Z100Ms: r1(z17Full_100.median),
        v21Ci100: [r1(z17Full_100.ciLow), r1(z17Full_100.ciHigh)] as readonly [number, number],
        v21Guard100Ms: r1(z17Full_100.noiseFloorGuardMs),
        v21Win100: z17Full_100.v21Win && p17Pairs.allAnswerPassed && !p17Pairs.inconclusive,
        v21Z1000Ms: r1(z17Full_1000.median),
        v21Ci1000: [r1(z17Full_1000.ciLow), r1(z17Full_1000.ciHigh)] as readonly [number, number],
        v21Win1000: z17Full_1000.v21Win && p17Pairs.allAnswerPassed && !p17Pairs.inconclusive,
      },
      cleanPairs: p17Pairs.cleanPairs,
      inconclusive: p17Pairs.inconclusive,
      answerPassed: p17Pairs.allAnswerPassed,
    };
    results.push(row);
    console.log(
      "  [SLOT " + slotArg + "] " + row.workloadId + " (" + row.regime + " " + row.shape + ") free=" + row.bestFreeArm + "@" + row.sharedFreeMs +
        "ms | act=" + row.action + " 1x=" + row.totalOneTimeMs + "ms pj=" + row.freshShiyanMs + "ms (" + row.perJobDeltaPct + "%) | " +
        "PRIMARY Z100=" + row.v21Z100Ms + " [" + row.v21Ci100[0] + "," + row.v21Ci100[1] + "] g=" + row.v21Guard100Ms + " win=" + row.v21Win100 +
        " | FULL_BUILD Z100=" + row.fullBuildSensitivity.v21Z100Ms + " [" + row.fullBuildSensitivity.v21Ci100[0] + "," + row.fullBuildSensitivity.v21Ci100[1] + "] win=" + row.fullBuildSensitivity.v21Win100,
    );
  }

  const summary = {
    workloads: results.length,
    v21N100Wins: results.filter((r) => r.v21Win100).length,
    v21N1000Wins: results.filter((r) => r.v21Win1000).length,
    gemmV21N100Wins: results.filter((r) => r.isGemm && r.v21Win100).length,
    gemmV21N1000Wins: results.filter((r) => r.isGemm && r.v21Win1000).length,
    fusedV21N100Wins: results.filter((r) => !r.isGemm && r.v21Win100).length,
    fusedV21N1000Wins: results.filter((r) => !r.isGemm && r.v21Win1000).length,
    v1N100Wins: results.filter((r) => r.v1Win100).length,
    v1N1000Wins: results.filter((r) => r.v1Win1000).length,
    worstPerJobDeltaPct: r2(Math.max(...results.map((r) => r.perJobDeltaPct))),
    meanOneTimeMs: r1(results.reduce((a, r) => a + r.totalOneTimeMs, 0) / results.length),
    meanLoadVerifyMs: r3(results.reduce((a, r) => a + r.billedLoadVerifyMs, 0) / results.length),
    totalPairedZ100Ms: r1(results.reduce((a, r) => a + r.v21Z100Ms, 0)),
    totalPairedZ1000Ms: r1(results.reduce((a, r) => a + r.v21Z1000Ms, 0)),
    inconclusive: results.filter((r) => r.inconclusive).length,
    answerPasses: results.filter((r) => r.answerPassed).length,
    fullBuildSensitivity: {
      v21N100Wins: results.filter((r) => r.fullBuildSensitivity.v21Win100).length,
      v21N1000Wins: results.filter((r) => r.fullBuildSensitivity.v21Win1000).length,
      gemmV21N100Wins: results.filter((r) => r.isGemm && r.fullBuildSensitivity.v21Win100).length,
      fusedV21N100Wins: results.filter((r) => !r.isGemm && r.fullBuildSensitivity.v21Win100).length,
      totalPairedZ100Ms: r1(results.reduce((a, r) => a + r.fullBuildSensitivity.v21Z100Ms, 0)),
      totalPairedZ1000Ms: r1(results.reduce((a, r) => a + r.fullBuildSensitivity.v21Z1000Ms, 0)),
    },
  };

  const body = {
    milestone: "M718" as const,
    kind: ("M718_M717_CONFIRMATORY_REPLICATION_SEED" + slotArg) as "M718_M717_CONFIRMATORY_REPLICATION_SEED1" | "M718_M717_CONFIRMATORY_REPLICATION_SEED2",
    honestyLabels: M717_HONESTY_LABELS,
    executedAtUtc: new Date().toISOString(),
    slot: slotArg,
    seed: seedArg,
    preregistrationRelPath: PREREG_REL_PATH,
    preregistrationCommitSha: preregCommitSha,
    preregistrationSha256: preregSha,
    frozenSystemCommitSha: "ac04175b",
    frozenM717ProtocolSha256: protocolSha256,
    verifiedFrozenFileShas: EXPECTED_AC04175B_SHAS,
    prebuiltBilling: M717_PREBUILT_BILLING,
    prebuiltManifest: exp.prebuiltManifest,
    calibrationReuse: cal,
    ...(interruptedRerunNote ? { interruptedRerunNote } : {}),
    summary,
    results,
  };
  const receipt = { ...body, receiptSha256: sha256Canonical(body) };
  const outRel = slotArg === 1 ? SEED1_REL_PATH : SEED2_REL_PATH;
  const outPath = path.join(process.cwd(), outRel);
  mkdirSync(path.dirname(outPath), { recursive: true });
  writeFileSync(outPath, JSON.stringify(receipt, null, 2) + "\n");
  console.log("SEALED M718 PART A REPLICATION SLOT " + slotArg + " seed=" + seedArg + ": " + JSON.stringify(summary));
  console.log("  receipt=" + outRel + " sha=" + receipt.receiptSha256);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
