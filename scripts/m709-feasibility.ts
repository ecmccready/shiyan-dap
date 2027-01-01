/**
 * M709 Lever 0 — Arithmetic Feasibility Analysis for N=100 Joint-Interval Disjointness.
 * Reads measured dev workloads from docs/m708-dev-comparison.json (and docs/m707-dev-comparison.json)
 * and computes, per workload:
 *  - Gross 100-job execution saving: 100 * (sharedFreeMs - candidateMs)
 *  - One-time cost components: amortizedCompileMs, searchMs, confirmMs
 *  - Measured CI half-widths: shiyanHalfWidthMs, freeHalfWidthMs
 *  - Arithmetic achievability under:
 *      (1) M708 regime (with paid confirmation)
 *      (2) Probe-to-Deploy regime (confirm = 0 ms)
 *      (3) Theoretical zero-one-time ceiling (oneTime = 0 ms)
 *  - Exact deficit and which component must shrink by how much to achieve disjointness.
 */
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import path from "node:path";

interface DevRow {
  strategy: string;
  searchedCandidateId: string;
  deployedCandidateId: string;
  gateDecision: string;
  searchOneTimeMs: number;
  expAmortMs: number;
  verifMs: number;
  freshShiyanMs: number;
  sharedFreeMs: number;
  free100Ms: number;
  hindsightCandidateMs?: number;
  shiyanCi100WidthMs?: number;
  freeCi100WidthMs?: number;
  disjoint100: boolean;
}

interface DevWorkload {
  seed: number;
  workloadId: string;
  shape: string;
  aaNoiseFloorPct: number;
  sharedFreeMs: number;
  sharedFree100Ms: number;
  rows: DevRow[];
}

interface DevReport {
  workloads: DevWorkload[];
}

function r1(x: number): number {
  return Math.round(x * 10) / 10;
}

function main(): void {
  const m8 = JSON.parse(readFileSync(path.join(process.cwd(), "docs/m708-dev-comparison.json"), "utf8")) as DevReport;
  const rows = [];

  for (const w of m8.workloads) {
    const r = w.rows.find((x) => x.strategy === "M708")!;
    const candMs = r.hindsightCandidateMs ?? r.freshShiyanMs;
    const freeMs = w.sharedFreeMs;
    const perJobSavingMs = freeMs - candMs;
    const gross100SavingMs = 100 * perJobSavingMs;
    const searchMs = r.searchOneTimeMs;
    const amortCompileMs = r.expAmortMs;
    const confirmMs = r.verifMs;
    const shHalf = (r.shiyanCi100WidthMs ?? 280) / 2;
    const frHalf = (r.freeCi100WidthMs ?? 280) / 2;
    const requiredMarginMs = shHalf + frHalf;

    // Net point-estimate margin above required CI half-width sum
    const netWithConfirmMs = gross100SavingMs - (searchMs + amortCompileMs + confirmMs);
    const netProbeToDeployMs = gross100SavingMs - (searchMs + amortCompileMs);
    const netZeroOneTimeMs = gross100SavingMs;

    const feasibleWithConfirm = netWithConfirmMs > requiredMarginMs;
    const feasibleProbeToDeploy = netProbeToDeployMs > requiredMarginMs;
    const feasibleZeroOneTime = netZeroOneTimeMs > requiredMarginMs;

    const gapProbeToDeployMs = r1(requiredMarginMs - netProbeToDeployMs);
    let primaryBarrier = "FEASIBLE_UNDER_PROBE_TO_DEPLOY";
    if (!feasibleProbeToDeploy) {
      if (feasibleZeroOneTime) {
        primaryBarrier = "ONE_TIME_COST (need search+compile <= " + r1(gross100SavingMs - requiredMarginMs) + "ms, currently " + r1(searchMs + amortCompileMs) + "ms)";
      } else if (gross100SavingMs <= 0) {
        primaryBarrier = "NO_PER_JOB_SAVING (candidate not faster than free)";
      } else {
        primaryBarrier = "CI_WIDTH_VS_SAVING (gross100=" + r1(gross100SavingMs) + "ms <= CI_half_sum=" + r1(requiredMarginMs) + "ms; need CI_half_sum shrink by " + r1(requiredMarginMs - netProbeToDeployMs) + "ms or larger per-job saving / N)";
      }
    }

    rows.push({
      seed: w.seed,
      workloadId: w.workloadId,
      shape: w.shape,
      aaNoiseFloorPct: w.aaNoiseFloorPct,
      freeMs: r1(freeMs),
      candMs: r1(candMs),
      perJobSavingPct: r1((perJobSavingMs / freeMs) * 100),
      gross100SavingMs: r1(gross100SavingMs),
      searchMs: r1(searchMs),
      amortCompileMs: r1(amortCompileMs),
      confirmMs: r1(confirmMs),
      shiyanHalfWidthMs: r1(shHalf),
      freeHalfWidthMs: r1(frHalf),
      requiredMarginMs: r1(requiredMarginMs),
      netWithConfirmMs: r1(netWithConfirmMs),
      netProbeToDeployMs: r1(netProbeToDeployMs),
      feasibleWithConfirm,
      feasibleProbeToDeploy,
      feasibleZeroOneTime,
      gapProbeToDeployMs,
      primaryBarrier,
    });
  }

  const summary = {
    generatedAtUtc: new Date().toISOString(),
    sourceDevComparison: "docs/m708-dev-comparison.json",
    counts: {
      totalWorkloads: rows.length,
      feasibleWithConfirm: rows.filter((x) => x.feasibleWithConfirm).length,
      feasibleProbeToDeploy: rows.filter((x) => x.feasibleProbeToDeploy).length,
      feasibleZeroOneTime: rows.filter((x) => x.feasibleZeroOneTime).length,
    },
    rows,
  };

  mkdirSync(path.join(process.cwd(), "docs"), { recursive: true });
  writeFileSync(path.join(process.cwd(), "docs/m709-feasibility.json"), JSON.stringify(summary, null, 2) + "\n");

  console.log("=== M709 FEASIBILITY TABLE (from docs/m708-dev-comparison.json) ===");
  for (const x of rows) {
    console.log(
      x.workloadId.padEnd(26) +
        " (" + x.shape.padEnd(20) + ") " +
        "sav=" + (x.perJobSavingPct >= 0 ? "+" : "") + x.perJobSavingPct + "% " +
        "gross100=" + x.gross100SavingMs + "ms | " +
        "1time(srch=" + x.searchMs + "+cmp=" + x.amortCompileMs + "+cnf=" + x.confirmMs + ") | " +
        "CI_req=" + x.requiredMarginMs + "ms | " +
        "netP2D=" + x.netProbeToDeployMs + "ms | " +
        "P2D_ok=" + x.feasibleProbeToDeploy + " zero1T_ok=" + x.feasibleZeroOneTime + " | " +
        x.primaryBarrier,
    );
  }
  console.log("COUNTS:", JSON.stringify(summary.counts));
}

main();
