/** M725 training-only diagnosis of the failed canary (committed 65f97f03 canary). */
import path from "node:path";
import { median } from "../src/lib/autonomous-heterogeneous-compute/m675-measurement-integrity";
import type { BaselineArmId, CandidateSpec, MatrixWorkload } from "../src/lib/optimization-intelligence-plane/m686-protocol";
import { deriveWorkloads, searchSeedsFor } from "../src/lib/optimization-intelligence-plane/m691-workloads";
import { runM711BaselineArm } from "../src/lib/optimization-intelligence-plane/m711-engine";
import { ensureM711Binaries } from "../src/lib/optimization-intelligence-plane/m711-levers";
import { m712RegimeFor } from "../src/lib/optimization-intelligence-plane/m712-archive";
import { measureM722InterleavedPairs } from "../src/lib/optimization-intelligence-plane/m722-engine";
import { runM725BilledCanary } from "../src/lib/optimization-intelligence-plane/m725-decision-core";

const FREE_ARMS: readonly BaselineArmId[] = ["DEFAULTS", "EXPERT_SETUP", "LIBXSMM_OR_OPENBLAS"];
const cfg = { directDeployMinProbBeatFree: 0.985, directDeployMinProbBeatPayback: 0.90, directDeployMinZOverGuard: 1.5, preProbeSkipMaxProb: 0.25, canaryFastPassGainPct: 6.0, canaryInstantAbortRegPct: 3.0, canaryConfirmMinGainPct: 4.0, minPredictiveSdPct: 3.5 };
const r2 = (v: number) => Math.round(v * 100) / 100;

async function main() {
  ensureM711Binaries();
  const root = "/tmp/m725-diag-" + Date.now();
  for (const seed of [72500101, 72500102, 72500103, 72500104, 72500105, 72500106, 72500107, 72500108]) {
    const w = deriveWorkloads(seed, "train").find((x): x is MatrixWorkload => x.family === "small_matrix_kernel" && m712RegimeFor(x as MatrixWorkload) === "medium_gemm") as MatrixWorkload;
    let best: { arm: BaselineArmId; cand: CandidateSpec; exec: number } | null = null;
    let naive: CandidateSpec | null = null;
    for (const arm of FREE_ARMS) {
      const recs = [];
      for (const s of searchSeedsFor(seed, 3)) recs.push(await runM711BaselineArm({ arm, workload: w, budget: 1, seed: s, workDir: path.join(root, "s" + seed, "free-" + arm + "-" + s) }));
      const exec = median(recs.map((r) => r.chosen.costMs));
      const last = recs[recs.length - 1]!.chosen.candidate;
      if (arm === "DEFAULTS") naive = last;
      if (!best || exec < best.exec) best = { arm, cand: last, exec };
    }
    const tp = await measureM722InterleavedPairs({ workload: w, freeCandidate: best!.cand, shiyanCandidate: naive!, blocks: 6, seed: seed + 701, workDir: path.join(root, "s" + seed, "true"), tag: "t" });
    const trueDelta = r2((-median([...tp.pairedDiffs]) / median([...tp.freeExecMs])) * 100);
    const reps: string[] = [];
    for (let k = 0; k < 3; k++) {
      const c = await runM725BilledCanary({ workload: w, candidate: naive!, bestFreeCandidate: best!.cand, measuredBestFreeCoreMs: best!.exec, config: cfg, workDir: path.join(root, "s" + seed, "slow" + k), tag: "slow" + k });
      reps.push(c.verdict + "(g1=" + c.obsGain1Pct + "%,c2=" + c.confirmPairedGainPct + "%,dep=" + c.deployed + ")");
    }
    const nulls: string[] = [];
    for (let k = 0; k < 2; k++) {
      const c = await runM725BilledCanary({ workload: w, candidate: best!.cand, bestFreeCandidate: best!.cand, measuredBestFreeCoreMs: best!.exec, config: cfg, workDir: path.join(root, "s" + seed, "null" + k), tag: "null" + k });
      nulls.push(c.verdict + "(g1=" + c.obsGain1Pct + "%,dep=" + c.deployed + ")");
    }
    console.log("seed=" + seed + " " + w.m + "x" + w.n + "x" + w.k + " bestFree=" + best!.arm + "(" + r2(best!.exec) + "ms) naiveTrueDelta=" + trueDelta + "% | SLOW " + reps.join(" ") + " | NULL " + nulls.join(" "));
  }
}
main().catch((e) => { console.error(e); process.exit(1); });
