/**
 * M435 verification suite (V1-V12): secant-modulus held-out CPU_LIVE strategy ranking benchmark.
 *
 *   V1:  Live M254 / M393 / M396 source seals and M395 / M397 contracts matched
 *   V2:  Real Workbench B host CPU execution of 64 strategy class kernels (telemetry > 0)
 *   V3:  Declared split: even catalog indices TRAINING, odd catalog indices strictly HELD_OUT
 *   V4:  Held-out live ranking equals ascending Workbench B live kernel units; all exact by SHA-256
 *   V5:  Pre-evaluation seal recomputed from calibration digest, split and held-out predicted orderings
 *   V6:  Kendall tau-b, Spearman rho and inversions recomputed for every ranker
 *   V7:  Promotion rule enforced: PROMOTED only where secant-modulus tau strictly beats both baselines
 *   V8:  Manifest seal recomputes deterministically; wall-clock excluded
 *   V9:  Fail-closed verifier self-verifies and rejects tamper probes
 *   V10: Honesty boundaries (SIMULATION_ONLY, canOverrideCpuGate false)
 *   V11: Static banned-term and TypeScript escape scan
 *   V12: Purely additive, zero frozen-path modification
 */
import { execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { runBlackwellReferenceSuite } from "../src/lib/production-execution/blackwell-reference-suite";
import { runM393InteriorEstimator } from "../src/lib/nonlinear-foundry/m393-interior-calibrated-nonlinear-estimator";
import { STRATEGY_CATALOG, kendallTauB } from "../src/lib/nonlinear-foundry/m395-workspace-a-strategy-selector";
import { spearmanRho } from "../src/lib/nonlinear-foundry/m397-predicted-vs-actual-rank-comparator";
import { M395_CONTRACT } from "../src/lib/nonlinear-foundry/m395-workspace-a-strategy-selector";
import { M396_CONTRACT } from "../src/lib/nonlinear-foundry/m396-workbench-b-live-validator";
import { M397_CONTRACT } from "../src/lib/nonlinear-foundry/m397-predicted-vs-actual-rank-comparator";
import {
  promotionOfTau,
  rankInversions,
  runM435SecantModulusRankBenchmark,
  sha256Json,
  sealM435,
  verifyM435RankManifest,
} from "../src/lib/equivalent-linear-material/m435-secant-modulus-rank-benchmark";

const ROOT = join(__dirname, "..");
const NEW_FILES = [
  "src/lib/equivalent-linear-material/m435-secant-modulus-rank-benchmark.ts",
  "scripts/check-m435-secant-modulus-rank-benchmark.ts",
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

const SHA256_RE_LOCAL = /^[0-9a-f]{64}$/;
function stableEq(a: readonly string[], b: readonly string[]): boolean {
  return JSON.stringify(a) === JSON.stringify(b);
}

function main(): void {
  const first = runM435SecantModulusRankBenchmark();
    const m393 = runM393InteriorEstimator();
  

  // V1
  {
    const s = first.sources;
    const ok = s.m254SuiteManifestSha256 === runBlackwellReferenceSuite().suiteManifestSha256 &&
      s.m393EstimatorManifestSha256 === m393.m393EstimatorManifestSha256 &&
      s.m395Contract === M395_CONTRACT && s.m396Contract === M396_CONTRACT && s.m397Contract === M397_CONTRACT &&
      SHA256_RE_LOCAL.test(s.m395SelectorManifestSha256) && SHA256_RE_LOCAL.test(s.m396ValidatorManifestSha256) &&
      s.m397Contract === M397_CONTRACT;
    check("V1", ok, "M254 / M393 / M396 source seals matched; M395 / M397 seals recorded; contracts matched");
  }

  // V2
  {
    const tel = first.excludedWallClockTelemetry.filter((t) => t.source.startsWith("M396:"));
    const ok = tel.length === 64 && tel.every((t) => t.executionMs > 0 && t.includedInDigest === false);
    check("V2", ok, "Workbench B host CPU class executions with telemetry " + String(tel.length) + "/64");
  }

  // V3
  {
    const ids = STRATEGY_CATALOG.map((s) => s.strategyId);
    const ok = stableEq(first.trainingStrategyIds, ids.filter((_, i) => i % 2 === 0)) && stableEq(first.heldOutStrategyIds, ids.filter((_, i) => i % 2 === 1)) &&
      first.trainingStrategyIds.every((t) => !first.heldOutStrategyIds.includes(t));
    check("V3", ok, "train=[" + first.trainingStrategyIds.join(",") + "] heldOut=[" + first.heldOutStrategyIds.join(",") + "]");
  }

  // V4
  {
    const live = new Map(first.rows.map((r) => [r.strategyId, r.liveKernelUnits]));
    const order = [...first.heldOutStrategyIds].sort((a, b) => (live.get(a) ?? 0) - (live.get(b) ?? 0) || (a < b ? -1 : 1));
    const ok = first.allExactnessVerified && stableEq(order, first.heldOutLiveRanking) && first.rows.every((r) => r.allClassesExactnessVerified);
    check("V4", ok, "held-out live ranking [" + first.heldOutLiveRanking.join(",") + "]");
  }

  // V5
  {
    const orders: Record<string, readonly string[]> = {};
    for (const r of first.rankers) orders[r.rankerId] = r.heldOutRanking;
    const re = sha256Json({
      contract: first.contract,
      splitRule: first.splitRule,
      calibrationDigestSha256: first.calibrationDigestSha256,
      trainingStrategyIds: first.trainingStrategyIds,
      heldOutStrategyIds: first.heldOutStrategyIds,
      heldOutPredictedOrderings: orders,
    });
    check("V5", re === first.preEvaluationSeal.preEvaluationSealSha256 && first.preEvaluationSeal.sealedBeforeHeldOutScoring, "preEvaluationSealSha256 " + first.preEvaluationSeal.preEvaluationSealSha256);
  }

  // V6
  {
    const held = first.heldOutStrategyIds;
    const liveRank = new Map(first.heldOutLiveRanking.map((id, i) => [id, i + 1]));
    let ok = first.rankers.length === 5;
    for (const r of first.rankers) {
      const pr = new Map(r.heldOutRanking.map((id, i) => [id, i + 1]));
      const tau = kendallTauB(held.map((s) => -(pr.get(s) ?? 0)), held.map((s) => -(liveRank.get(s) ?? 0)));
      const rho = spearmanRho(held.map((s) => pr.get(s) ?? 0), held.map((s) => liveRank.get(s) ?? 0));
      if (Math.abs(tau - r.heldOutKendallTauVsLive) > 1e-9 || Math.abs(rho - r.heldOutSpearmanRhoVsLive) > 1e-9) ok = false;
      if (r.heldOutInversionCount !== rankInversions(held, pr, liveRank).length) ok = false;
    }
    check("V6", ok, first.rankers.map((r) => r.rankerId + ":tau=" + String(r.heldOutKendallTauVsLive) + ",rho=" + String(r.heldOutSpearmanRhoVsLive) + ",top1=" + String(r.heldOutTop1Hit) + ",inv=" + String(r.heldOutInversionCount) + "/" + String(r.heldOutPairCount) + ",fullTau=" + String(r.fullCatalogKendallTauVsLive)).join(" | "));
  }

  // V7
  {
    const c = first.comparison;
    const ok = c.promotion === promotionOfTau(c.secantKendallTau, c.pureLinearKendallTau, c.globalNonlinearKendallTau) &&
      c.secantBeatsPureLinear === (c.secantKendallTau > c.pureLinearKendallTau) && c.secantBeatsGlobalNonlinear === (c.secantKendallTau > c.globalNonlinearKendallTau);
    check("V7", ok, "secant=" + String(c.secantKendallTau) + " linear=" + String(c.pureLinearKendallTau) + " nonlinear=" + String(c.globalNonlinearKendallTau) + " => " + c.promotion + " (" + c.verdict + ")");
  }

  // V8
  {
    check("V8", sealM435(first as unknown as Record<string, unknown>) === first.m435RankManifestSha256, "manifest seal " + first.m435RankManifestSha256);
  }

  // V9
  {
    const self = verifyM435RankManifest(first);
    const probes: unknown[] = [];
    type Mut = { comparison: { promotion: string; secantKendallTau: number }; rankers: { heldOutRanking: string[]; heldOutKendallTauVsLive: number }[]; preEvaluationSeal: { preEvaluationSealSha256: string }; virtualSiliconEvidence: { canOverrideCpuGate: boolean }; heldOutLiveRanking: string[] };
    const t1 = clone(first) as unknown as Mut;
    t1.comparison.promotion = t1.comparison.promotion === "PROMOTED" ? "NOT_PROMOTED" : "PROMOTED";
    probes.push(t1);
    const t2 = clone(first) as unknown as Mut;
    t2.rankers[1].heldOutKendallTauVsLive = -1;
    probes.push(t2);
    const t3 = clone(first) as unknown as Mut;
    t3.rankers[0].heldOutRanking = [...t3.rankers[0].heldOutRanking].reverse();
    probes.push(t3);
    const t4 = clone(first) as unknown as Mut;
    t4.preEvaluationSeal.preEvaluationSealSha256 = "0".repeat(64);
    probes.push(t4);
    const t5 = clone(first) as unknown as Mut;
    t5.virtualSiliconEvidence.canOverrideCpuGate = true;
    probes.push(t5);
    const t6 = clone(first) as unknown as Mut;
    t6.heldOutLiveRanking = [...t6.heldOutLiveRanking].reverse();
    probes.push(t6);
    const t7 = clone(first) as unknown as Mut;
    t7.comparison.secantKendallTau = 0.123;
    probes.push(t7);
    probes.push(null, "x", 3);
    const rejected = probes.filter((p) => !verifyM435RankManifest(p).ok).length;
    check("V9", self.ok && rejected === probes.length, "self=" + String(self.ok) + " tamper rejected " + String(rejected) + "/" + String(probes.length) + (self.ok ? "" : " reasons=" + self.reasons.join(";")));
  }

  // V10
  {
    const ok = first.substrate === "CPU_LIVE" && first.predictionMode === "SIMULATION_ONLY" &&
      first.virtualSiliconEvidence.canOverrideCpuGate === false && first.commercialPosture.acquisitionGate === "LOCKED (0 of 5)" &&
      first.hardwarePosture.gpuAvailability === "NOT_AVAILABLE" && first.honestyFooter.includes("needs real board");
    check("V10", ok, "substrate=" + first.substrate + " predictionMode=" + first.predictionMode);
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

  console.log("M435 m435RankManifestSha256=" + first.m435RankManifestSha256);
  console.log("M435 RESULT: " + String(passed) + "/" + String(passed + failed) + " PASS");
  if (failed > 0) process.exit(1);
}

main();
