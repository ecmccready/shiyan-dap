/**
 * M719 Confirmatory Replication Runner for Frozen M718 (e098dc81) — CPU_LIVE.
 *  - Measurement loop is a verbatim copy of scripts/run-m718-heldout.ts as frozen at e098dc81
 *    (same decision core, same paired v2.1 statistics, same pair-seed offsets +718, same billing views).
 *    The frozen runner itself cannot be invoked on 719xxxxx seeds because it asserts a 718xxxxx seed
 *    and writes to the sealed M718 receipt paths; only the seed-range guard, slot bookkeeping,
 *    pre-registration/identity guards and output receipt paths differ here.
 *  - Asserts byte-identical frozen M718 code (import closure of the frozen runner vs e098dc81),
 *    frozen protocol sha 6444e9ff..., engine sha 3c89518e..., and attempt-2 prebuilt binary SHAs.
 *  - Requires m719-m718-replication-preregistration.json committed BEFORE drawing seeds.
 *  - Slot 2 requires the slot-1 receipt to be committed (sealed) first.
 *  - Computes BOTH:
 *     (1) Primary pre-registered billing: amortizedBuildMs (buildMs / 100) + live loadVerifyMs + probe + confirm.
 *     (2) Full-build-cost sensitivity: 100% of class buildMs charged to each held-out workload (zero amortization).
 */
import { createHash } from "node:crypto";
import assert from "node:assert/strict";
import { execSync } from "node:child_process";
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
import { runM718UnifiedDecision, verifyM718ReusedCalibration } from "../src/lib/optimization-intelligence-plane/m718-decision-core";
import { loadM718VerifiedExperience } from "../src/lib/optimization-intelligence-plane/m718-experience-store";
import {
  M718_DEV_SEEDS_EXCLUDED,
  M718_HONESTY_LABELS,
  M718_PREBUILT_BILLING,
  M718_PROTOCOL_REL_PATH,
  M718_PROTOCOL_V2_1,
} from "../src/lib/optimization-intelligence-plane/m718-protocol";

const PREREG_REL_PATH = "src/lib/optimization-intelligence-plane/receipts/m719-m718-replication-preregistration.json";
const SEED1_REL_PATH = "src/lib/optimization-intelligence-plane/receipts/m719-m718-replication-seed1.json";
const SEED2_REL_PATH = "src/lib/optimization-intelligence-plane/receipts/m719-m718-replication-seed2.json";
const FROZEN_M718_COMMIT = "e098dc81db183b8d96813baf5e914867dd5f5064";
const FROZEN_M718_PROTOCOL_SHA = "6444e9ff595e9faae73f1d00185579af9b04a775f8ea5679119015cf0746fca1";
const FROZEN_ENGINE_SHA = "3c89518ec4b1b8d0d33a1bb1577c970fc2040a634f80bfa69f60b908be4b27c9";
const FROZEN_PREBUILT: Record<string, { variantId: string; compileProfile: string; buildMs: number; binarySha256: string }> = {
  small_gemm: { variantId: "sy_m715_gemm_fullm_zmm", compileProfile: "O1_LEAN", buildMs: 82.189, binarySha256: "e32df0157f6f92b041ebded8113e9aefed9cdd3ad9cfdd10a298d263b9c192ec" },
  medium_gemm: { variantId: "sy_m715_gemm_mr8_nv23", compileProfile: "O2_LEAN", buildMs: 153.159, binarySha256: "dd53657096993effe647910afeb5c78686cc52138119adb642569445aa3a3282" },
  fused: { variantId: "sy_m711_lean_fused_f", compileProfile: "O2_LEAN", buildMs: 133.41, binarySha256: "e04802121c8c22bce97ff39fc6924e7f7e37abef9d56c164af7fc17b42815cb1" },
};

function sha256File(rel: string): string {
  return createHash("sha256").update(readFileSync(path.join(process.cwd(), rel))).digest("hex");
}

/** Every tracked file reachable by import from the frozen M718 held-out runner must equal its e098dc81 blob. */
function verifyFrozenImportClosure(): { files: number; mismatches: string[] } {
  const seen = new Set<string>();
  const resolve = (from: string, spec: string): string | null => {
    if (!spec.startsWith(".")) return null;
    const base = path.resolve(path.dirname(from), spec);
    for (const c of [base, base + ".ts", base + ".tsx", path.join(base, "index.ts")]) {
      if (existsSync(c)) return path.relative(process.cwd(), c);
    }
    return null;
  };
  const walk = (f: string): void => {
    if (seen.has(f)) return;
    seen.add(f);
    const text = readFileSync(path.join(process.cwd(), f), "utf8");
    for (const m of text.matchAll(/(?:from|import)\s*\(?\s*["']([^"']+)["']/g)) {
      const r = resolve(f, m[1]!);
      if (r) walk(r);
    }
  };
  walk("scripts/run-m718-heldout.ts");
  const mismatches: string[] = [];
  for (const f of [...seen].sort()) {
    const frozen = execSync("git rev-parse " + FROZEN_M718_COMMIT + ":" + f, { encoding: "utf8" }).trim();
    const now = execSync("git hash-object " + f, { encoding: "utf8" }).trim();
    if (frozen !== now) mismatches.push(f);
  }
  return { files: seen.size, mismatches };
}

const r1 = (v: number) => Math.round(v * 10) / 10;
const r2 = (v: number) => Math.round(v * 100) / 100;
const r3 = (v: number) => Math.round(v * 1000) / 1000;
const FREE_ARMS: readonly BaselineArmId[] = ["DEFAULTS", "EXPERT_SETUP", "LIBXSMM_OR_OPENBLAS"];

async function main(): Promise<void> {
  const args = process.argv.slice(2);
  const seedIdx = args.indexOf("--seed");
  const slotIdx = args.indexOf("--slot");
  const seedArg = seedIdx >= 0 ? Number(args[seedIdx + 1]) : NaN;
  const slotArg = slotIdx >= 0 ? Number(args[slotIdx + 1]) : NaN;
  const noteIdx = args.indexOf("--interrupted-rerun-note");
  const interruptedRerunNote = noteIdx >= 0 ? String(args[noteIdx + 1] ?? "") : undefined;

  assert.ok(Number.isInteger(seedArg) && seedArg >= 71900000 && seedArg <= 71999999, "Expected fresh 719xxxxx --seed, got " + seedArg);
  assert.ok(slotArg === 1 || slotArg === 2, "Expected --slot 1 or 2, got " + slotArg);
  assert.ok(!(M718_DEV_SEEDS_EXCLUDED as readonly number[]).includes(seedArg), "Seed " + seedArg + " is excluded!");

  // Frozen M718 identity
  const closure = verifyFrozenImportClosure();
  assert.equal(closure.mismatches.length, 0, "Frozen M718 import closure differs from e098dc81: " + closure.mismatches.join(","));
  assert.equal(sha256File("src/lib/optimization-intelligence-plane/m711-engine.ts"), FROZEN_ENGINE_SHA, "m711-engine.ts SHA mismatch");

  // Pre-registration must exist and be committed before any seed is drawn
  const preregPath = path.join(process.cwd(), PREREG_REL_PATH);
  assert.ok(existsSync(preregPath), "Pre-registration file must exist and be committed before drawing seeds");
  const prereg = JSON.parse(readFileSync(preregPath, "utf8")) as { receiptSha256: string; [k: string]: unknown };
  const { receiptSha256: preregSha, ...preregBody } = prereg;
  assert.equal(sha256Canonical(preregBody), preregSha, "Pre-registration SHA-256 mismatch");
  const preregCommitSha = execSync("git log -n 1 --format=%H -- " + PREREG_REL_PATH, { encoding: "utf8" }).trim();
  assert.ok(preregCommitSha.length === 40, "Pre-registration file must be committed in git before running");
  execSync("git diff --quiet HEAD -- " + PREREG_REL_PATH);

  if (slotArg === 2) {
    const s1Path = path.join(process.cwd(), SEED1_REL_PATH);
    assert.ok(existsSync(s1Path), "Slot 1 receipt must be sealed before slot 2");
    execSync("git cat-file -e HEAD:" + SEED1_REL_PATH);
    const s1 = JSON.parse(readFileSync(s1Path, "utf8")) as { seed: number };
    assert.notEqual(s1.seed, seedArg, "Slot 2 seed must differ from Slot 1 seed");
  }
  const outRelCheck = slotArg === 1 ? SEED1_REL_PATH : SEED2_REL_PATH;
  assert.ok(!existsSync(path.join(process.cwd(), outRelCheck)) || interruptedRerunNote !== undefined, "Receipt " + outRelCheck + " already exists; refusing to overwrite a sealed result");

  const cal = verifyM718ReusedCalibration();
  assert.equal(cal.passed, true, "Calibration reuse failed");
  const exp = loadM718VerifiedExperience();
  ensureM711Binaries();
  const host = readM711HostProfile();

  const protoPath = path.join(process.cwd(), M718_PROTOCOL_REL_PATH);
  assert.ok(existsSync(protoPath), "Frozen M718 protocol missing");
  const proto = JSON.parse(readFileSync(protoPath, "utf8")) as { receiptSha256: string; [k: string]: unknown };
  const { receiptSha256, ...pBody } = proto;
  assert.equal(sha256Canonical(pBody), receiptSha256, "Frozen protocol SHA-256 mismatch");
  const protocolSha256 = receiptSha256;
  assert.equal(protocolSha256, FROZEN_M718_PROTOCOL_SHA, "Expected frozen M718 protocol SHA 6444e9ff...");
  const protocolBlobAtFreeze = execSync("git rev-parse " + FROZEN_M718_COMMIT + ":" + M718_PROTOCOL_REL_PATH, { encoding: "utf8" }).trim();
  assert.equal(execSync("git hash-object " + M718_PROTOCOL_REL_PATH, { encoding: "utf8" }).trim(), protocolBlobAtFreeze, "Protocol differs from e098dc81");
  const freezeCommitSha = FROZEN_M718_COMMIT;

  // Prebuilt attempt-2 artifacts: manifest fields and live binary SHA-256
  const prebuiltVerified: Record<string, { variantId: string; compileProfile: string; buildMs: number; binarySha256: string; liveBinarySha256: string }> = {};
  for (const cls of ["small_gemm", "medium_gemm", "fused"] as const) {
    const entry = exp.prebuiltManifest.byClass[cls]!;
    const want = FROZEN_PREBUILT[cls]!;
    assert.equal(entry.variantId, want.variantId, "Prebuilt variant mismatch for " + cls);
    assert.equal(entry.compileProfile, want.compileProfile, "Prebuilt compile profile mismatch for " + cls);
    assert.equal(entry.buildMs, want.buildMs, "Prebuilt buildMs mismatch for " + cls);
    assert.equal(entry.binarySha256, want.binarySha256, "Prebuilt manifest binary SHA mismatch for " + cls);
    const binFull = path.join(process.cwd(), entry.binaryRelPath);
    assert.ok(existsSync(binFull), "Prebuilt binary missing for " + cls + ": " + entry.binaryRelPath);
    const live = sha256File(entry.binaryRelPath);
    assert.equal(live, want.binarySha256, "Live prebuilt binary SHA mismatch for " + cls);
    prebuiltVerified[cls] = { ...want, liveBinarySha256: live };
  }

  const allWs = deriveWorkloads(seedArg, "heldout").filter(
    (w): w is MatrixWorkload => w.family === "small_matrix_kernel",
  );
  const ws = allWs;
  const runDir = "/tmp/m719-m718-repl-slot" + slotArg + "-" + seedArg;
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

    const dec18 = await runM718UnifiedDecision({
      workload: w,
      bestFreeArm: sharedFree.arm,
      measuredBestFreeCoreMs: sharedFree.exec,
      bestFreeCandidate: sharedFree.lastCand,
      prebuiltManifest: exp.prebuiltManifest,
      priors: exp.bestFreeSkipPriors,
      preProbeRoutingCoreMs: exp.preProbeRoutingCoreMs,
      host,
      noiseFloorPct: aa.noiseFloorPct,
      workDir: path.join(wdir, "M718"),
      searchSeeds: seeds,
      confirmSeed: seedArg + wi * 751,
      contextLabel: seedArg + ":" + w.workloadId + ":M718",
    });

    const f18 = dec18.keptFallback ? sharedFree.exec : (dec18.confirmation?.medianCandidateCoreMs ?? dec18.candidateOnlyMedianCoreMs ?? sharedFree.exec);
    const fixed18 = dec18.billedArtifactCoreMs + dec18.verificationCoreMs;
    const fixed18FullBuild = dec18.fullUnamortizedBuildMs + dec18.billedLoadVerifyMs + dec18.verificationCoreMs;

    const p18Pairs = await measureM711InterleavedPairs({
      workload: w,
      freeCandidate: sharedFree.lastCand,
      shiyanCandidate: dec18.deployedCandidate,
      pairs: M718_PROTOCOL_V2_1.interleavedPairs,
      seed: seedArg + wi * 263 + 718,
      workDir: path.join(wdir, "v21-M718"),
      tag: "m718",
    });

    const z18_100 = exactWilcoxonHodgesLehmannCiV21({ pairedBlockDiffs: p18Pairs.pairedDiffs, freeExecBlockMs: p18Pairs.freeExecMs, freeSearchSamples: sharedFree.searchSamples, shiyanSearchSamples: dec18.probeSearchSamplesMs, fixedShiyanOneTimeCoreMs: fixed18, jobs: 100, aaNoiseFloorPct: aa.noiseFloorPct, alphaOneSided: M718_PROTOCOL_V2_1.alphaOneSided });
    const z18_1000 = exactWilcoxonHodgesLehmannCiV21({ pairedBlockDiffs: p18Pairs.pairedDiffs, freeExecBlockMs: p18Pairs.freeExecMs, freeSearchSamples: sharedFree.searchSamples, shiyanSearchSamples: dec18.probeSearchSamplesMs, fixedShiyanOneTimeCoreMs: fixed18, jobs: 1000, aaNoiseFloorPct: aa.noiseFloorPct, alphaOneSided: M718_PROTOCOL_V2_1.alphaOneSided });
    const v1Ci100 = honestTotalCostBootstrapCi({ searchSamples: dec18.probeSearchSamplesMs, execSamples: p18Pairs.shiyanExecMs, fixedOneTimeCoreMs: fixed18, jobs: 100, seed: seedArg + wi * 263 + 181 });
    const v1Ci1000 = honestTotalCostBootstrapCi({ searchSamples: dec18.probeSearchSamplesMs, execSamples: p18Pairs.shiyanExecMs, fixedOneTimeCoreMs: fixed18, jobs: 1000, seed: seedArg + wi * 263 + 182 });

    const z18Full_100 = exactWilcoxonHodgesLehmannCiV21({ pairedBlockDiffs: p18Pairs.pairedDiffs, freeExecBlockMs: p18Pairs.freeExecMs, freeSearchSamples: sharedFree.searchSamples, shiyanSearchSamples: dec18.probeSearchSamplesMs, fixedShiyanOneTimeCoreMs: fixed18FullBuild, jobs: 100, aaNoiseFloorPct: aa.noiseFloorPct, alphaOneSided: M718_PROTOCOL_V2_1.alphaOneSided });
    const z18Full_1000 = exactWilcoxonHodgesLehmannCiV21({ pairedBlockDiffs: p18Pairs.pairedDiffs, freeExecBlockMs: p18Pairs.freeExecMs, freeSearchSamples: sharedFree.searchSamples, shiyanSearchSamples: dec18.probeSearchSamplesMs, fixedShiyanOneTimeCoreMs: fixed18FullBuild, jobs: 1000, aaNoiseFloorPct: aa.noiseFloorPct, alphaOneSided: M718_PROTOCOL_V2_1.alphaOneSided });

    const row = {
      workloadId: w.workloadId,
      regime,
      isGemm: w.kernelFamily === "batched_gemm",
      shape: w.m + "x" + w.n + "x" + w.k,
      aaNoiseFloorPct: r2(aa.noiseFloorPct),
      bestFreeArm: sharedFree.arm,
      sharedFreeMs: r2(sharedFree.exec),
      sharedFree100Ms: r1(sharedFree.total100),
      searchedCandidateId: dec18.searchedCandidateId,
      deployedCandidateId: dec18.deployedCandidateId,
      action: dec18.action,
      billedAmortizedBuildMs: r3(dec18.billedAmortizedBuildMs),
      billedLoadVerifyMs: r3(dec18.billedLoadVerifyMs),
      billedArtifactCoreMs: r3(dec18.billedArtifactCoreMs),
      fullUnamortizedBuildMs: r3(dec18.fullUnamortizedBuildMs),
      preProbeReason: dec18.preProbe.reason,
      gemmProbeGateReason: dec18.gemmProbeGate.reason,
      paybackReason: dec18.paybackGate?.reason ?? "N/A (" + dec18.action + ")",
      probeMedianMs: r1(dec18.probeSearchMedianMs),
      confirmCostMs: r1(dec18.verificationCoreMs),
      totalOneTimeMs: r1(dec18.totalOneTimeCoreMs),
      freshShiyanMs: r2(f18),
      perJobDeltaPct: r2(((f18 - sharedFree.exec) / Math.max(1e-6, sharedFree.exec)) * 100),
      v21Z100Ms: r1(z18_100.median),
      v21Ci100: [r1(z18_100.ciLow), r1(z18_100.ciHigh)] as readonly [number, number],
      v21Guard100Ms: r1(z18_100.noiseFloorGuardMs),
      v21Win100: z18_100.v21Win && p18Pairs.allAnswerPassed && !p18Pairs.inconclusive,
      v21Z1000Ms: r1(z18_1000.median),
      v21Ci1000: [r1(z18_1000.ciLow), r1(z18_1000.ciHigh)] as readonly [number, number],
      v21Guard1000Ms: r1(z18_1000.noiseFloorGuardMs),
      v21Win1000: z18_1000.v21Win && p18Pairs.allAnswerPassed && !p18Pairs.inconclusive,
      v1Win100: v1Ci100.ciHigh < sharedFreeCi100.ciLow && p18Pairs.allAnswerPassed && !p18Pairs.inconclusive,
      v1Win1000: v1Ci1000.ciHigh < sharedFreeCi1000.ciLow && p18Pairs.allAnswerPassed && !p18Pairs.inconclusive,
      fullBuildSensitivity: {
        fixedOneTimeCoreMs: r1(fixed18FullBuild),
        totalOneTimeMs: r1(dec18.probeSearchMedianMs + fixed18FullBuild),
        v21Z100Ms: r1(z18Full_100.median),
        v21Ci100: [r1(z18Full_100.ciLow), r1(z18Full_100.ciHigh)] as readonly [number, number],
        v21Guard100Ms: r1(z18Full_100.noiseFloorGuardMs),
        v21Win100: z18Full_100.v21Win && p18Pairs.allAnswerPassed && !p18Pairs.inconclusive,
        v21Z1000Ms: r1(z18Full_1000.median),
        v21Ci1000: [r1(z18Full_1000.ciLow), r1(z18Full_1000.ciHigh)] as readonly [number, number],
        v21Win1000: z18Full_1000.v21Win && p18Pairs.allAnswerPassed && !p18Pairs.inconclusive,
      },
      cleanPairs: p18Pairs.cleanPairs,
      inconclusive: p18Pairs.inconclusive,
      answerPassed: p18Pairs.allAnswerPassed,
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
    milestone: "M719" as const,
    kind: ("M719_M718_CONFIRMATORY_REPLICATION_SEED" + slotArg) as "M719_M718_CONFIRMATORY_REPLICATION_SEED1" | "M719_M718_CONFIRMATORY_REPLICATION_SEED2",
    slot: slotArg,
    preregistrationRelPath: PREREG_REL_PATH,
    preregistrationCommitSha: preregCommitSha,
    preregistrationSha256: preregSha,
    frozenSystemCommitSha: FROZEN_M718_COMMIT,
    frozenImportClosure: { root: "scripts/run-m718-heldout.ts", files: closure.files, mismatches: closure.mismatches },
    frozenEngineSha256: FROZEN_ENGINE_SHA,
    prebuiltVerified,
    honestyLabels: M718_HONESTY_LABELS,
    executedAtUtc: new Date().toISOString(),
    seed: seedArg,
    freezeCommitSha,
    protocolSha256,
    prebuiltBilling: M718_PREBUILT_BILLING,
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
  console.log("SEALED M719 REPLICATION SLOT " + slotArg + " seed=" + seedArg + ": " + JSON.stringify(summary));
  console.log("  receipt=" + outRel + " sha=" + receipt.receiptSha256);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
