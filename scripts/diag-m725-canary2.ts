/** M725 training-only check of the redesigned counterbalanced sequential canary. */
import path from "node:path";
import { median } from "../src/lib/autonomous-heterogeneous-compute/m675-measurement-integrity";
import type { BaselineArmId, CandidateSpec, MatrixWorkload } from "../src/lib/optimization-intelligence-plane/m686-protocol";
import { deriveWorkloads, searchSeedsFor } from "../src/lib/optimization-intelligence-plane/m691-workloads";
import { runM711BaselineArm } from "../src/lib/optimization-intelligence-plane/m711-engine";
import { ensureM711Binaries } from "../src/lib/optimization-intelligence-plane/m711-levers";
import { m712RegimeFor } from "../src/lib/optimization-intelligence-plane/m712-archive";
import { measureM722InterleavedPairs } from "../src/lib/optimization-intelligence-plane/m722-engine";
import { runM725BilledCanary } from "../src/lib/optimization-intelligence-plane/m725-decision-core";
import { M691_V2_BUDGETS } from "../src/lib/optimization-intelligence-plane/m691-v2-protocol";

const FREE_ARMS: readonly BaselineArmId[] = ["DEFAULTS", "EXPERT_SETUP", "LIBXSMM_OR_OPENBLAS"];
const cfg = { directDeployMinProbBeatFree: 0.985, directDeployMinProbBeatPayback: 0.90, directDeployMinZOverGuard: 1.5, preProbeSkipMaxProb: 0.25, canaryFastPassGainPct: 6.0, canaryInstantAbortRegPct: 3.0, canaryConfirmMinGainPct: 4.0, minPredictiveSdPct: 3.5 };
const r2 = (v: number) => Math.round(v * 100) / 100;
const spec = path.resolve("hw/m686-intelligence-plane/.cache/m725-prebuilt/matrix_trial_m725_prebuilt_medium_gemm_sy_m724_mr4_ku1_min_o1_plus");

async function main() {
  ensureM711Binaries();
  const root = "/tmp/m725-diag2-" + Date.now();
  const { m720CandidateSpec } = await import("../src/lib/optimization-intelligence-plane/m720-levers");
  const specialist = m720CandidateSpec("sy_m724_mr4_ku1", spec);
  const seeds = [72500101, 72500102, 72500103, 72500104, 72500105, 72500106, 72500107, 72500108];
  for (const seed of seeds) {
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
    const fmt = (c: Awaited<ReturnType<typeof runM725BilledCanary>>) => c.verdict + "(m1=" + c.obsGain1Pct + "%,all=" + c.confirmPairedGainPct + "%,dep=" + c.deployed + ",jobs=" + c.canaryJobsCand + ",ms=" + c.billedCanaryCoreMs + ")";
    const slow: string[] = [];
    for (let k = 0; k < 2; k++) slow.push(fmt(await runM725BilledCanary({ workload: w, candidate: naive!, bestFreeCandidate: best!.cand, measuredBestFreeCoreMs: best!.exec, config: cfg, workDir: path.join(root, "s" + seed, "slow" + k), tag: "slow" + k })));
    const nul: string[] = [];
    for (let k = 0; k < 2; k++) nul.push(fmt(await runM725BilledCanary({ workload: w, candidate: best!.cand, bestFreeCandidate: best!.cand, measuredBestFreeCoreMs: best!.exec, config: cfg, workDir: path.join(root, "s" + seed, "null" + k), tag: "null" + k })));
    const pos = fmt(await runM725BilledCanary({ workload: w, candidate: specialist, bestFreeCandidate: best!.cand, measuredBestFreeCoreMs: best!.exec, config: cfg, workDir: path.join(root, "s" + seed, "pos"), tag: "pos" }));
    console.log("seed=" + seed + " bestFree=" + best!.arm + " naiveTrueDelta=" + trueDelta + "% | POS " + pos + " | SLOW " + slow.join(" ") + " | NULL " + nul.join(" "));
  }
}
main().catch((e) => { console.error(e); process.exit(1); });
