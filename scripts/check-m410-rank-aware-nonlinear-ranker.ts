/**
 * M410 verification suite (V1-V12): pairwise rank-aware nonlinear strategy ranker.
 *
 *   V1:  Live M395 / M396 / M397 source seals present; M397 full-catalog verdict recorded
 *   V2:  Workbench B live kernel outputs exact by SHA-256 (64/64 class executions)
 *   V3:  Split hygiene: declared even/odd split, held-out disjoint from training, never used for weight selection
 *   V4:  Rank-aware weights re-derived from TRAINING pairs only for nonlinear and linear families
 *   V5:  Pre-evaluation seal recomputed from weights, training pairs and held-out predicted orderings
 *   V6:  Held-out Kendall tau-b, Spearman rho and inversions recomputed from strategy rows
 *   V7:  Held-out verdict reported honestly (rank-aware nonlinear vs rank-aware linear and vs M397 linear)
 *   V8:  Deterministic manifest seal across two runs; wall-clock excluded
 *   V9:  Fail-closed verifier self-verifies and rejects tamper probes
 *   V10: Honesty boundaries (SIMULATION_ONLY, canOverrideCpuGate false, no fabricated hardware)
 *   V11: Static banned-term and TypeScript escape scan
 *   V12: Purely additive, zero frozen-path modification
 */
import { execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import {
  M410_HONESTY_FOOTER,
  M410_SPLIT_RULE,
  pairInversions,
  runM410RankAwareNonlinearRanker,
  selectWeightsByTrainingPairs,
  sha256Json,
  verdictOf,
  verifyM410Manifest,
} from "../src/lib/virtual-gpu-trajectory/m410-rank-aware-nonlinear-ranker";
import { kendallTauB, runM396WorkbenchBValidator } from "../src/lib/nonlinear-foundry/m396-workbench-b-live-validator";
import { runM397RankComparator, spearmanRho } from "../src/lib/nonlinear-foundry/m397-predicted-vs-actual-rank-comparator";
import { BENCHMARK_CLASS_IDS } from "../src/lib/production-execution/blackwell-reference-suite";

const ROOT = join(__dirname, "..");
const NEW_FILES = [
  "src/lib/virtual-gpu-trajectory/m410-rank-aware-nonlinear-ranker.ts",
  "scripts/check-m410-rank-aware-nonlinear-ranker.ts",
];
const FROZEN_PREFIXES = [
  "src/lib/level4/", "hw/scp4d/", "src/scp/", "src/app/api/v1/runs", "src/app/api/v1/exec/", "src/lib/aethel-v1/",
  "src/lib/aethel-exec/", "src/core/", "reports/", "src/acv/", "fixtures/", "README.md", "package.json",
  "package-lock.json", "db/migrations", "next.config.ts", "src/lib/customer-execution/", "src/lib/unified-proof-evidence/",
  "src/components/UnifiedProofEvidenceCard.tsx", "src/lib/production-execution/", ".github/", "src/lib/nonlinear-compute-dynamics/",
  "src/lib/nonlinear-foundry/",
];

let passed = 0;
let failed = 0;
function check(id: string, ok: boolean, detail: string): void {
  if (ok) passed += 1;
  else failed += 1;
  console.log((ok ? "PASS " : "FAIL ") + id + " " + detail);
}
function gitLines(args: string[]): string[] {
  try {
    return execFileSync("git", args, { cwd: ROOT, encoding: "utf8" }).split("\n").map((l) => l.trimEnd()).filter((l) => l.length > 0);
  } catch {
    return [];
  }
}
function clone<T>(v: T): T {
  return JSON.parse(JSON.stringify(v)) as T;
}

function main(): void {
  const first = runM410RankAwareNonlinearRanker();
  const second = runM410RankAwareNonlinearRanker();
  const m397 = runM397RankComparator();
  const wb = runM396WorkbenchBValidator();

  // V1
  {
    const s = first.sources;
    const ok = s.m397ComparatorManifestSha256 === m397.m397ComparatorManifestSha256 && s.workbenchBManifestSha256 === wb.m396ValidatorManifestSha256 && s.m397FullCatalogVerdict === m397.comparison.verdict;
    check("V1", ok, "m397=" + s.m397ComparatorManifestSha256.slice(0, 12) + " fullCatalogVerdict=" + s.m397FullCatalogVerdict + " nlTau=" + String(s.m397FullCatalogNonlinearKendallTau) + " linTau=" + String(s.m397FullCatalogLinearKendallTau));
  }

  // V2
  check("V2", first.allLiveExactnessVerified && first.liveExactClassExecutions === 64 && first.liveTotalClassExecutions === 64 && first.rows.every((r) => r.allClassesExactnessVerified && r.substrate === "CPU_LIVE"), "exactClassExecutions=" + String(first.liveExactClassExecutions) + "/" + String(first.liveTotalClassExecutions));

  // V3
  {
    const tr = new Set(first.trainingStrategyIds);
    const disjoint = first.heldOutStrategyIds.every((id) => !tr.has(id));
    const rule = first.rows.every((r, i) => r.catalogIndex === i && r.split === (i % 2 === 0 ? "TRAIN" : "HELD_OUT"));
    check("V3", disjoint && rule && first.splitRule === M410_SPLIT_RULE && first.trainingStrategyIds.length === 8 && first.heldOutStrategyIds.length === 8 && first.heldOut.heldOutUsedInWeightSelection === false && first.trainingPairs.length === 28, "train=[" + first.trainingStrategyIds.map((s) => s.slice(0, 3)).join(",") + "] heldOut=[" + first.heldOutStrategyIds.map((s) => s.slice(0, 3)).join(",") + "] disjoint=" + String(disjoint) + " trainingPairs=" + String(first.trainingPairs.length));
  }

  // V4
  {
    const live = new Map(first.rows.map((r) => [r.strategyId, r.liveKernelUnits]));
    const nl = new Map(first.rows.map((r) => [r.strategyId, r.nonlinearPredictedClassUnits]));
    const lin = new Map(first.rows.map((r) => [r.strategyId, r.linearPredictedClassUnits]));
    void BENCHMARK_CLASS_IDS;
    const a = selectWeightsByTrainingPairs(first.trainingStrategyIds, nl, live);
    const b = selectWeightsByTrainingPairs(first.trainingStrategyIds, lin, live);
    const ra = first.rankers.find((r) => r.rankerId === "RANK_AWARE_NONLINEAR");
    const rb = first.rankers.find((r) => r.rankerId === "RANK_AWARE_LINEAR");
    const ok = ra !== undefined && rb !== undefined && JSON.stringify(a.weights) === JSON.stringify(ra.weights) && JSON.stringify(b.weights) === JSON.stringify(rb.weights);
    check("V4", ok, "nonlinearWeights=" + JSON.stringify(a.weights) + " trainConcordance=" + String(a.concordance) + "/" + String(a.pairCount) + " linearWeights=" + JSON.stringify(b.weights) + " trainConcordance=" + String(b.concordance) + "/" + String(b.pairCount) + " candidates=" + String(a.candidateCount));
  }

  // V5
  {
    const ra = first.rankers.find((r) => r.rankerId === "RANK_AWARE_NONLINEAR");
    const rb = first.rankers.find((r) => r.rankerId === "RANK_AWARE_LINEAR");
    const orders: Record<string, readonly string[]> = {};
    for (const r of first.rankers) orders[r.rankerId] = r.heldOutRanking;
    const re = sha256Json({ contract: first.contract, splitRule: M410_SPLIT_RULE, trainingStrategyIds: first.trainingStrategyIds, heldOutStrategyIds: first.heldOutStrategyIds, trainingPairs: first.trainingPairs, nonlinearWeights: ra?.weights ?? null, linearWeights: rb?.weights ?? null, heldOutPredictedOrderings: orders });
    check("V5", re === first.preEvaluationSeal.preEvaluationSealSha256 && first.preEvaluationSeal.sealedBeforeHeldOutScoring === true, "preEvaluationSealSha256=" + first.preEvaluationSeal.preEvaluationSealSha256 + " recomputedMatch=" + String(re === first.preEvaluationSeal.preEvaluationSealSha256));
  }

  // V6
  {
    const held = first.heldOutStrategyIds;
    const live = new Map(first.rows.map((r) => [r.strategyId, r.liveKernelUnits]));
    const liveOrder = [...held].sort((a, b) => live.get(a)! - live.get(b)! || a.localeCompare(b));
    const lr = new Map(liveOrder.map((id, i) => [id, i + 1]));
    const ok = first.rankers.every((r) => {
      const pr = new Map(r.heldOutRanking.map((id, i) => [id, i + 1]));
      const tau = kendallTauB(held.map((s) => -(pr.get(s) ?? 0)), held.map((s) => -(lr.get(s) ?? 0)));
      const rho = spearmanRho(held.map((s) => pr.get(s) ?? 0), held.map((s) => lr.get(s) ?? 0));
      return tau === r.heldOutKendallTauVsLive && rho === r.heldOutSpearmanRhoVsLive && pairInversions(held, pr, lr).length === r.heldOutInversionCount && r.heldOutInversions.length === r.heldOutInversionCount;
    });
    check("V6", ok, first.rankers.map((r) => r.rankerId + " tau=" + String(r.heldOutKendallTauVsLive) + " rho=" + String(r.heldOutSpearmanRhoVsLive) + " inv=" + String(r.heldOutInversionCount) + "/" + String(r.heldOutPairCount) + " top1=" + String(r.heldOutTop1Hit)).join(" | "));
  }

  // V7
  {
    const h = first.heldOut;
    const ok = h.verdictRankAwareNonlinearVsRankAwareLinear === verdictOf(h.rankAwareNonlinearKendallTau, h.rankAwareLinearKendallTau) &&
      h.verdictRankAwareNonlinearVsFixedLinearContention === verdictOf(h.rankAwareNonlinearKendallTau, h.fixedLinearContentionKendallTau);
    check("V7", ok, "rankAware nl tau=" + String(h.rankAwareNonlinearKendallTau) + " inv=" + String(h.rankAwareNonlinearInversions) + " | rankAware lin tau=" + String(h.rankAwareLinearKendallTau) + " inv=" + String(h.rankAwareLinearInversions) + " | verdict=" + h.verdictRankAwareNonlinearVsRankAwareLinear + " || fixedLinearContention tau=" + String(h.fixedLinearContentionKendallTau) + " verdict=" + h.verdictRankAwareNonlinearVsFixedLinearContention + " || M397 full catalog=" + first.sources.m397FullCatalogVerdict);
  }

  // V8
  {
    const same = first.m410RankAwareRankerManifestSha256 === second.m410RankAwareRankerManifestSha256;
    const text = JSON.stringify({ ...first, excludedWallClockTelemetry: undefined });
    const absent = !text.includes("executionMs");
    check("V8", same && absent, "sealStable=" + String(same) + " wallClockAbsentFromSealedBody=" + String(absent) + " seal=" + first.m410RankAwareRankerManifestSha256);
  }

  // V9
  {
    const self = verifyM410Manifest(first);
    type M = Record<string, unknown>;
    const resealRecord = (s: M): void => {
      const rest = { ...s };
      delete rest.recordSha256;
      s.recordSha256 = sha256Json(rest);
    };
    const heldIndex = (m: M): number => (m.rows as M[]).findIndex((p) => p.split === "HELD_OUT");
    const probes: { name: string; mutate: (m: M) => void }[] = [
      { name: "split-swap", mutate: (m) => { const s = (m.rows as M[])[heldIndex(m)]; s.split = "TRAIN"; resealRecord(s); } },
      { name: "live-units-tamper", mutate: (m) => { const s = (m.rows as M[])[heldIndex(m)]; s.liveKernelUnits = 1; resealRecord(s); } },
      { name: "weights-tamper", mutate: (m) => { ((m.rankers as M[])[0].weights as number[])[0] = 2; } },
      { name: "held-out-tau-tamper", mutate: (m) => { (m.rankers as M[])[0].heldOutKendallTauVsLive = 1; } },
      { name: "inversion-drop", mutate: (m) => { ((m.rankers as M[])[0].heldOutInversions as unknown[]).pop(); } },
      { name: "verdict-flip", mutate: (m) => { (m.heldOut as M).verdictRankAwareNonlinearVsRankAwareLinear = "NONLINEAR_RANKS_LIVE_BETTER"; } },
      { name: "held-out-leak-flag", mutate: (m) => { (m.heldOut as M).heldOutUsedInWeightSelection = true; } },
      { name: "pre-eval-seal-tamper", mutate: (m) => { (m.preEvaluationSeal as M).preEvaluationSealSha256 = "c".repeat(64); } },
      { name: "record-seal-tamper", mutate: (m) => { (m.rows as M[])[1].recordSha256 = "1".repeat(64); } },
      { name: "strategy-dropped", mutate: (m) => { (m.rows as unknown[]).pop(); } },
      { name: "substrate-gpu", mutate: (m) => { m.substrate = "GPU_LIVE"; } },
      { name: "override-cpu-gate", mutate: (m) => { (m.virtualSiliconEvidence as M).canOverrideCpuGate = true; } },
      { name: "live-exactness-false", mutate: (m) => { (m.rows as M[])[2].allClassesExactnessVerified = false; resealRecord((m.rows as M[])[2]); } },
      { name: "wall-clock-in-record", mutate: (m) => { const s = (m.rows as M[])[6]; s.executionMs = 4; resealRecord(s); } },
      { name: "savings-claimed", mutate: (m) => { (m.commercialPosture as M).claimedAchievedSavings = true; } },
      { name: "fabricated-hardware", mutate: (m) => { (m.hardwarePosture as M).fabricatedHardwareNumbers = true; } },
      { name: "manifest-seal-tamper", mutate: (m) => { m.m410RankAwareRankerManifestSha256 = "b".repeat(64); } },
    ];
    let rejected = 0;
    const missed: string[] = [];
    for (const p of probes) {
      const m = clone(first) as unknown as M;
      p.mutate(m);
      if (!verifyM410Manifest(m).ok) rejected += 1;
      else missed.push(p.name);
    }
    check("V9", self.ok && rejected === probes.length, "selfVerify=" + String(self.ok) + (self.ok ? "" : " reasons=" + self.reasons.join(";")) + " tamperRejected=" + String(rejected) + "/" + String(probes.length) + (missed.length ? " missed=" + missed.join(",") : ""));
  }

  // V10
  {
    const ok = first.virtualSiliconEvidence.mode === "SIMULATION_ONLY" && first.virtualSiliconEvidence.canOverrideCpuGate === false &&
      first.commercialPosture.customerSavingsStatus === "UNMEASURED_UNTIL_CUSTOMER_RUN" && first.commercialPosture.acquisitionGate === "LOCKED (0 of 5)" &&
      first.hardwarePosture.fabricatedHardwareNumbers === false && first.honestyFooter === M410_HONESTY_FOOTER;
    check("V10", ok, "substrate=" + first.substrate + " predictionMode=" + first.predictionMode + " savings=" + first.commercialPosture.customerSavingsStatus);
  }

  // V11
  {
    const banned = [
      new RegExp("\\b" + "la" + "yer" + "\\b", "i"),
      new RegExp("diag" + "nos", "i"),
      new RegExp("\\b" + "pati" + "ents?" + "\\b", "i"),
      new RegExp(":\\s*" + "an" + "y" + "\\b"),
      new RegExp("\\bas\\s+" + "an" + "y" + "\\b"),
      new RegExp("<" + "an" + "y" + ">"),
    ];
    let hits = 0;
    for (const f of NEW_FILES) {
      const text = readFileSync(join(ROOT, f), "utf8");
      for (const re of banned) if (re.test(text)) hits += 1;
    }
    const badPaths = NEW_FILES.filter((f) => new RegExp("misdiag" + "nos|global-snapshot|/global/|r" + "oe", "i").test(f));
    check("V11", hits === 0 && badPaths.length === 0, "banned-term/untyped-escape hits " + String(hits) + ", protected-path hits " + String(badPaths.length));
  }

  // V12
  {
    const status = gitLines(["status", "--porcelain", "--untracked-files=all"]).map((l) => l.trim().replace(/^\S+\s+/, ""));
    const committed = gitLines(["diff", "--name-only", "origin/main...HEAD"]);
    const changed = [...new Set([...status, ...committed])].filter((f) => f !== "tsconfig.tsbuildinfo");
    const unexpected = changed.filter((f) => !NEW_FILES.includes(f));
    const frozen = changed.filter((f) => FROZEN_PREFIXES.some((p) => f === p || f.startsWith(p)));
    check("V12", unexpected.length === 0 && frozen.length === 0, "changed=[" + changed.join(", ") + "] unexpected=" + String(unexpected.length) + " frozen=" + String(frozen.length));
  }

  console.log("M410 m410RankAwareRankerManifestSha256=" + first.m410RankAwareRankerManifestSha256);
  console.log("M410 RESULT: " + String(passed) + "/" + String(passed + failed) + " PASS");
  if (failed > 0) process.exit(1);
}

main();
