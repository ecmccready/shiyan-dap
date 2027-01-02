/**
 * Derive paired per-job savings from the unchanged sealed M722 receipts.
 *   npx tsx scripts/derive-m722-paired-savings.ts
 *   npx tsx scripts/derive-m722-paired-savings.ts --check
 *
 * The v2.1 verdict computed:
 *   Z(N) = N * HL(free - Shiyan) + free search - Shiyan one-time cost.
 * Therefore, backing out HL must also remove the free arm's own search cost.
 */
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { readFileSync, writeFileSync } from "node:fs";
import path from "node:path";
import { sha256Canonical } from "../src/lib/optimization-intelligence-plane/m686-hash";

const root = process.cwd();
const dir = "src/lib/optimization-intelligence-plane/receipts";
const output = dir + "/m722-paired-savings-derived.json";
const scriptPath = "scripts/derive-m722-paired-savings.ts";

type Row = {
  workloadId: string;
  regime: string;
  specialistClass: string;
  action: string;
  keptFallback: boolean;
  aaNoiseFloorPct: number;
  sharedFreeMs: number;
  sharedFree100Ms: number;
  fullUnamortizedBuildMs: number;
  billedAmortizedBuildMs: number;
  billedLoadVerifyMs: number;
  extraProbeCoreMs: number;
  probeMedianMs: number;
  fullBuildOneTimeMs: number;
  amortizedOneTimeMs: number;
  perJobDeltaPct: number;
  fullBuildV21Z100Ms: number;
  fullBuildV21Ci100?: [number, number];
  fullBuildV21Guard100Ms: number;
  fullBuildV21Win100: boolean;
  fullBuildV21Z1000Ms: number;
  amortizedV21Z100Ms: number;
  amortizedV21Z1000Ms: number;
  pairedDiffs?: number[];
  pairedBlockDiffs?: number[];
  hlDiffMs?: number;
};

type Input = Record<string, unknown> & {
  freezeCommitSha: string;
  protocolSha256: string;
  honestyLabels: unknown;
  seed: number;
  results: Row[];
  receiptSha256: string;
};

const round = (v: number, digits = 4): number => {
  assert.ok(Number.isFinite(v), "non-finite derived value");
  const f = 10 ** digits;
  const r = Math.round(v * f) / f;
  return r === 0 ? 0 : r;
};

function median(values: readonly number[]): number {
  assert.ok(values.length > 0, "empty values");
  const s = [...values].sort((a, b) => a - b);
  const m = Math.floor(s.length / 2);
  return s.length % 2 === 1 ? s[m]! : (s[m - 1]! + s[m]!) / 2;
}

const inputs: { path: string; fileSha256: string; receiptSha256: string }[] = [];

function hashFile(rel: string): { raw: Buffer; sha: string } {
  const raw = readFileSync(path.join(root, rel));
  return { raw, sha: createHash("sha256").update(raw).digest("hex") };
}

function load<T>(name: string): T {
  const rel = dir + "/" + name;
  const { raw, sha } = hashFile(rel);
  const data = JSON.parse(raw.toString("utf8")) as Record<string, unknown>;
  const key = name === "m722-protocol.json" ? "protocolSha256" : "receiptSha256";
  const body = { ...data };
  delete body[key];
  assert.equal(sha256Canonical(body), data[key], "Seal mismatch in " + rel);
  inputs.push({ path: rel, fileSha256: sha, receiptSha256: String(data[key]) });
  return data as T;
}

const protocol = load<{
  protocolSha256: string;
  protocolV21: { primaryJobCount: number; secondaryJobCount: number; noiseFloorMinPct: number; alphaOneSided: number };
}>("m722-protocol.json");
const N = protocol.protocolV21.primaryJobCount;
const N2 = protocol.protocolV21.secondaryJobCount;

const stages = [
  { stage: "heldout", name: "m722-sealed-heldout.json" },
  { stage: "repeat", name: "m722-sealed-heldout-repeat.json" },
  { stage: "replication1", name: "m722-replication-seed1.json" },
  { stage: "replication2", name: "m722-replication-seed2.json" },
];

let honestyLabels: unknown = null;
let freezeCommitSha = "";

const workloads = stages.flatMap(({ stage, name }) => {
  const data = load<Input>(name);
  assert.equal(data.protocolSha256, protocol.protocolSha256, "protocol mismatch in " + name);
  if (!freezeCommitSha) {
    freezeCommitSha = data.freezeCommitSha;
    honestyLabels = data.honestyLabels;
  }
  assert.equal(data.freezeCommitSha, freezeCommitSha, "freeze mismatch in " + name);

  return data.results.map((r) => {
    assert.ok(r.sharedFreeMs > 0, "invalid free baseline");
    const billedBuildMs = r.fullUnamortizedBuildMs;
    const billedBuildAndLoadMs = r.fullUnamortizedBuildMs + r.billedLoadVerifyMs;
    // Recorded total Shiyan one-time cost includes build, load/verify, search and extra probes.
    const billedOtherOneTimeMs = r.fullBuildOneTimeMs - billedBuildMs;
    const freeSearchMs = r.sharedFree100Ms - N * r.sharedFreeMs;

    const fromZ = (z: number, shiyanOneTime: number) => (z + shiyanOneTime - freeSearchMs) / N;
    const backedOut = fromZ(r.fullBuildV21Z100Ms, r.fullBuildOneTimeMs);
    const fromAmortized = fromZ(r.amortizedV21Z100Ms, r.amortizedOneTimeMs);
    const fromSlopeFull = (r.fullBuildV21Z1000Ms - r.fullBuildV21Z100Ms) / (N2 - N);
    const fromSlopeAmortized = (r.amortizedV21Z1000Ms - r.amortizedV21Z100Ms) / (N2 - N);

    // Maximum discrepancy caused by the decimal rounding stored in the sealed receipts:
    // totals at 0.1 ms, sharedFreeMs at 0.01 ms.
    const zRounding = 0.05;
    const freeSearchRounding = zRounding + N * 0.005;
    const fromZRounding = (zRounding + zRounding + freeSearchRounding) / N;
    const slopeRounding = (zRounding + zRounding) / (N2 - N);
    for (const slope of [fromSlopeFull, fromSlopeAmortized]) {
      assert.ok(
        Math.abs(backedOut - slope) <= fromZRounding + slopeRounding + 1e-9,
        "reconstruction disagrees with job-count slope: " + r.workloadId
      );
    }
    assert.ok(
      Math.abs(backedOut - fromAmortized) <= 2 * (zRounding + zRounding) / N + 1e-9,
      "full-build and amortized reconstructions disagree: " + r.workloadId
    );

    // The recorded noise guard is the effective noise percentage of the free arm's
    // cost in the same paired evaluation blocks:
    // guard = noisePct / 100 * (free search + N * median(paired free execution)).
    const effectiveNoisePct = Math.max(protocol.protocolV21.noiseFloorMinPct, r.aaNoiseFloorPct);
    const pairedFreeMs = (r.fullBuildV21Guard100Ms / (effectiveNoisePct / 100) - freeSearchMs) / N;
    assert.ok(pairedFreeMs > 0, "invalid paired free baseline");

    let savingMs = backedOut;
    let method = "BACKED_OUT_FROM_FULL_BUILD_Z100";
    const diffs = r.pairedDiffs ?? r.pairedBlockDiffs;
    let exactCi: [number, number] | null = null;
    if (diffs && diffs.length > 0) {
      const walsh: number[] = [];
      for (let i = 0; i < diffs.length; i++) {
        for (let j = i; j < diffs.length; j++) walsh.push((diffs[i]! + diffs[j]!) / 2);
      }
      savingMs = median(walsh);
      method = "STORED_PAIRED_DIFFS_HODGES_LEHMANN";
      const k = (protocol.protocolV21 as { exactSignK?: number }).exactSignK;
      if (typeof k === "number" && diffs.length === (protocol.protocolV21 as { interleavedBlocks?: number }).interleavedBlocks) {
        walsh.sort((a, b) => a - b);
        exactCi = [walsh[Math.min(k, walsh.length - 1)]!, walsh[Math.max(0, walsh.length - 1 - k)]!];
      }
    } else if (typeof r.hlDiffMs === "number") {
      savingMs = r.hlDiffMs;
      method = "STORED_HODGES_LEHMANN";
    }

    const transformedCi: [number, number] | null = r.fullBuildV21Ci100
      ? [fromZ(r.fullBuildV21Ci100[0], r.fullBuildOneTimeMs), fromZ(r.fullBuildV21Ci100[1], r.fullBuildOneTimeMs)]
      : null;
    const ci = exactCi ?? transformedCi;
    const deployed = !r.keptFallback;
    const pct = (v: number) => round((100 * v) / pairedFreeMs, 2);

    return {
      stage,
      seed: data.seed,
      sourcePath: dir + "/" + name,
      workloadId: r.workloadId,
      regime: r.regime,
      specialistClass: r.specialistClass,
      action: r.action,
      deployed,
      fullBuildV21Win100: r.fullBuildV21Win100,
      deployedWin: deployed && r.fullBuildV21Win100,
      method,
      pairedSavingMs: round(savingMs),
      pairedSavingPct: pct(savingMs),
      pairedSavingPctOfSeparateBaseline: round((100 * savingMs) / r.sharedFreeMs, 2),
      freePerJobMs: {
        pairedEvaluationMedianMs: round(pairedFreeMs),
        separateBaselineMs: r.sharedFreeMs,
      },
      ci: ci
        ? {
            source: exactCi ? "STORED_PAIRED_DIFFS_EXACT_WILCOXON" : "TRANSFORMED_FULL_BUILD_Z100_INTERVAL",
            ms: [round(ci[0]), round(ci[1])],
            pct: [pct(ci[0]), pct(ci[1])],
          }
        : null,
      originalFullBuildZ100: {
        zMs: r.fullBuildV21Z100Ms,
        ciMs: r.fullBuildV21Ci100 ?? null,
      },
      billing: {
        billedBuildMs,
        billedLoadVerifyMs: r.billedLoadVerifyMs,
        billedBuildAndLoadMs: round(billedBuildAndLoadMs),
        billedOtherOneTimeMs: round(billedOtherOneTimeMs),
        shiyanFullBuildOneTimeMs: r.fullBuildOneTimeMs,
        freeSearchMs: round(freeSearchMs),
      },
      crossChecksMs: {
        fullBuildZ100: round(backedOut),
        amortizedZ100: round(fromAmortized),
        fullBuildJobCountSlope: round(fromSlopeFull),
        amortizedJobCountSlope: round(fromSlopeAmortized),
      },
    };
  });
});

type Derived = (typeof workloads)[number];

function summarize(rows: Derived[]) {
  if (rows.length === 0) return null;
  const ms = rows.map((r) => r.pairedSavingMs);
  const pc = rows.map((r) => r.pairedSavingPct);
  const separate = rows.map((r) => r.pairedSavingPctOfSeparateBaseline);
  return {
    count: rows.length,
    minSavingMs: Math.min(...ms),
    maxSavingMs: Math.max(...ms),
    minSavingPct: Math.min(...pc),
    maxSavingPct: Math.max(...pc),
    minSavingPctOfSeparateBaseline: Math.min(...separate),
    maxSavingPctOfSeparateBaseline: Math.max(...separate),
  };
}

function grouped(rows: Derived[], key: (r: Derived) => string) {
  const out: Record<string, ReturnType<typeof summarize>> = {};
  for (const k of [...new Set(rows.map(key))].sort()) out[k] = summarize(rows.filter((r) => key(r) === k));
  return out;
}

const wins = workloads.filter((r) => r.deployedWin);
const deployedWinsBySeed: Record<string, ReturnType<typeof summarize>> = {};
for (const seed of new Set(workloads.map((r) => String(r.seed)))) {
  deployedWinsBySeed[seed] = summarize(wins.filter((r) => String(r.seed) === seed));
}

const body = {
  milestone: "M722",
  kind: "m722_derived_paired_per_job_savings",
  honestyLabels,
  freezeCommitSha,
  generatedBy: { path: scriptPath, fileSha256: hashFile(scriptPath).sha },
  inputs,
  verdictsChanged: false,
  method: {
    sign: "Positive values are savings (free execution time minus Shiyan execution time); negative values are slowdowns. Values exclude build and other one-time costs, which remain in the unchanged verdicts.",
    backedOut:
      "savingMs = (fullBuildV21Z100Ms + fullBuildOneTimeMs - freeSearchMs) / primaryJobCount, where fullBuildOneTimeMs is the billed build plus all other billed Shiyan one-time overheads, and freeSearchMs = sharedFree100Ms - primaryJobCount * sharedFreeMs. The free search cost is removed because the v2.1 Z credits it to the free arm.",
    percentage:
      "Primary percentage divides by the median free execution time of the same paired evaluation blocks, reconstructed from fullBuildV21Guard100Ms: (guard / (effective aaNoiseFloorPct / 100) - freeSearchMs) / primaryJobCount. Secondary percentage divides by the separately run sharedFreeMs baseline.",
    ci:
      "The sealed receipts store confidence intervals for total Z, not for execution alone. The reported per-job interval applies the same linear transformation, using median one-time costs, to the stored full-build Z100 interval. The stored Z interval used conservative extremes of search costs, so this transformed interval is not the exact execution-only Wilcoxon interval. One-sided alpha is " +
      String(protocol.protocolV21.alphaOneSided) + ".",
    crossCheck:
      "Reconstructed values agree, within receipt rounding, with the amortized view and with (Z1000 - Z100) / (1000 - 100), which cancels all one-time costs.",
    disclosure:
      "Earlier reports' per-job percentages compared a hot probe candidate median with a separately run baseline arm. That non-paired comparison overstated savings; the paired-verdict results and verdicts are unaffected.",
  },
  workloads,
  deployedWins: {
    overall: summarize(wins),
    byRegime: grouped(wins, (r) => r.regime),
    bySpecialistClass: grouped(wins, (r) => r.specialistClass),
    bySeed: deployedWinsBySeed,
  },
  allWorkloadsByStage: Object.fromEntries(
    stages.map(({ stage }) => {
      const rows = workloads.filter((r) => r.stage === stage);
      const worst = Math.max(...rows.map((r) => -r.pairedSavingPct));
      return [stage, { seed: rows[0]!.seed, worstPairedPerJobDeltaPct: round(worst, 2) }];
    })
  ),
};
const result = { ...body, receiptSha256: sha256Canonical(body) };
const text = JSON.stringify(result, null, 2) + "\n";

if (process.argv.includes("--check")) {
  assert.equal(readFileSync(path.join(root, output), "utf8"), text, output + " is out of date");
  console.log("PASS [M722 derived paired savings match sealed receipts]");
} else {
  writeFileSync(path.join(root, output), text, "utf8");
  console.log("Wrote " + output);
}
for (const w of workloads) {
  console.log(
    [w.stage, w.seed, w.regime, w.action, w.fullBuildV21Win100 ? "win" : "miss", w.pairedSavingMs, w.pairedSavingPct, w.pairedSavingPctOfSeparateBaseline, JSON.stringify(w.ci), w.method].join(" | ")
  );
}
console.log(JSON.stringify({ deployedWins: body.deployedWins, all: body.allWorkloadsByStage }, null, 2));
