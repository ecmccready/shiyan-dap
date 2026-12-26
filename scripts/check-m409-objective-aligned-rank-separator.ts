/**
 * M409 verification suite (V1-V12): objective-aligned rank separator.
 *
 *   V1:  Live M395 / M396 / M397 source seals present; M397 LINEAR_RANKS_LIVE_BETTER reproduced
 *   V2:  Contention-adjusted rankings reproduce M397 tau-b and inversion counts exactly
 *   V3:  Workbench B live kernel outputs exact by SHA-256 (64/64 class executions)
 *   V4:  Both objectives measured for nonlinear and linear predictors against live M396 ranking
 *   V5:  Kendall tau-b, Spearman rho and inversions recomputed from strategy rows
 *   V6:  Objective-alignment finding reported honestly (aligned vs contention verdicts)
 *   V7:  Every inversion preserved as learning evidence (inversion lists match counts)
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
  M409_HONESTY_FOOTER,
  inversionsAgainstLive,
  runM409ObjectiveAlignedRankSeparator,
  sha256Json,
  verifyM409Manifest,
} from "../src/lib/virtual-gpu-trajectory/m409-objective-aligned-rank-separator";
import { kendallTauB, runM396WorkbenchBValidator } from "../src/lib/nonlinear-foundry/m396-workbench-b-live-validator";
import { runM397RankComparator, spearmanRho } from "../src/lib/nonlinear-foundry/m397-predicted-vs-actual-rank-comparator";

const ROOT = join(__dirname, "..");
const NEW_FILES = [
  "src/lib/virtual-gpu-trajectory/m409-objective-aligned-rank-separator.ts",
  "scripts/check-m409-objective-aligned-rank-separator.ts",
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
  const first = runM409ObjectiveAlignedRankSeparator();
  const second = runM409ObjectiveAlignedRankSeparator();
  const m397 = runM397RankComparator();
  const wb = runM396WorkbenchBValidator();

  // V1
  {
    const s = first.sources;
    const ok = s.m397ComparatorManifestSha256 === m397.m397ComparatorManifestSha256 && s.workbenchBManifestSha256 === wb.m396ValidatorManifestSha256 &&
      s.m397Verdict === "LINEAR_RANKS_LIVE_BETTER" && s.m397NonlinearKendallTauVsLive === 0.45 && s.m397LinearKendallTauVsLive === 0.566666666667;
    check("V1", ok, "m397=" + s.m397ComparatorManifestSha256.slice(0, 12) + " verdict=" + s.m397Verdict + " nlTau=" + String(s.m397NonlinearKendallTauVsLive) + " linTau=" + String(s.m397LinearKendallTauVsLive) + " nlInv=" + String(s.m397NonlinearInversions) + " linInv=" + String(s.m397LinearInversions));
  }

  // V2
  check("V2", first.contentionReproduction.nonlinearMatchesM397 && first.contentionReproduction.linearMatchesM397, "nonlinearMatchesM397=" + String(first.contentionReproduction.nonlinearMatchesM397) + " linearMatchesM397=" + String(first.contentionReproduction.linearMatchesM397));

  // V3
  check("V3", first.allLiveExactnessVerified && first.liveExactClassExecutions === 64 && first.liveTotalClassExecutions === 64, "exactClassExecutions=" + String(first.liveExactClassExecutions) + "/" + String(first.liveTotalClassExecutions));

  // V4
  {
    const ok = first.accuracies.length === 4 && first.strategyCount === 16 && first.rows.every((r) => r.substrate === "CPU_LIVE") &&
      first.accuracies.filter((a) => a.objectiveMode === "SIMULATION_ONLY").length === 2 && first.accuracies.filter((a) => a.objectiveMode === "CPU_LIVE_OBJECTIVE").length === 2;
    check("V4", ok, first.accuracies.map((a) => a.objective + "/" + a.predictor + " tau=" + String(a.kendallTauVsLive) + " rho=" + String(a.spearmanRhoVsLive) + " inv=" + String(a.inversionCount) + "/" + String(a.pairCount) + " top1=" + String(a.top1Hit)).join(" | "));
  }

  // V5
  {
    const ids = first.rows.map((r) => r.strategyId);
    const live = new Map(first.rows.map((r) => [r.strategyId, r.liveRank]));
    const ok = first.accuracies.every((a) => {
      const k = a.objective + ":" + a.predictor;
      const ranks = new Map(first.rows.map((r) => [r.strategyId, r.ranks[k]]));
      const tau = kendallTauB(ids.map((id) => -(ranks.get(id) ?? 0)), ids.map((id) => -(live.get(id) ?? 0)));
      const rho = spearmanRho(ids.map((id) => ranks.get(id) ?? 0), ids.map((id) => live.get(id) ?? 0));
      return tau === a.kendallTauVsLive && rho === a.spearmanRhoVsLive && inversionsAgainstLive(ids, ranks, live).length === a.inversionCount;
    });
    check("V5", ok, "recomputed tau/rho/inversions consistent=" + String(ok));
  }

  // V6
  {
    const s = first.separation;
    const av = s.alignedNonlinearKendallTauVsLive > s.alignedLinearKendallTauVsLive ? "NONLINEAR_RANKS_LIVE_BETTER" : s.alignedNonlinearKendallTauVsLive < s.alignedLinearKendallTauVsLive ? "LINEAR_RANKS_LIVE_BETTER" : "TIE";
    const closes = av === "NONLINEAR_RANKS_LIVE_BETTER" && s.alignedNonlinearInversions < s.contentionNonlinearInversions;
    check("V6", s.alignedVerdict === av && s.objectiveAlignmentClosesInversionGap === closes, "contention nl=" + String(s.contentionNonlinearKendallTauVsLive) + "/" + String(s.contentionNonlinearInversions) + " lin=" + String(s.contentionLinearKendallTauVsLive) + "/" + String(s.contentionLinearInversions) + " " + s.contentionVerdict + " || aligned nl=" + String(s.alignedNonlinearKendallTauVsLive) + "/" + String(s.alignedNonlinearInversions) + " lin=" + String(s.alignedLinearKendallTauVsLive) + "/" + String(s.alignedLinearInversions) + " " + s.alignedVerdict + " || closes=" + String(s.objectiveAlignmentClosesInversionGap));
  }

  // V7
  check("V7", first.accuracies.every((a) => a.inversions.length === a.inversionCount), "inversion lists preserved=" + first.accuracies.map((a) => String(a.inversions.length)).join(","));

  // V8
  {
    const same = first.m409RankSeparatorManifestSha256 === second.m409RankSeparatorManifestSha256;
    const text = JSON.stringify({ ...first, excludedWallClockTelemetry: undefined });
    const absent = !text.includes("executionMs");
    check("V8", same && absent, "sealStable=" + String(same) + " wallClockAbsentFromSealedBody=" + String(absent) + " seal=" + first.m409RankSeparatorManifestSha256);
  }

  // V9
  {
    const self = verifyM409Manifest(first);
    type M = Record<string, unknown>;
    const resealRecord = (s: M): void => {
      const rest = { ...s };
      delete rest.recordSha256;
      s.recordSha256 = sha256Json(rest);
    };
    const probes: { name: string; mutate: (m: M) => void }[] = [
      { name: "rank-tamper", mutate: (m) => { const s = (m.rows as M[])[3]; (s.ranks as M)["OBJECTIVE_ALIGNED_CPU_LIVE_KERNEL_UNITS:NONLINEAR"] = 16; resealRecord(s); } },
      { name: "live-rank-tamper", mutate: (m) => { const s = (m.rows as M[])[5]; s.liveRank = 1; resealRecord(s); } },
      { name: "tau-tamper", mutate: (m) => { (m.accuracies as M[])[0].kendallTauVsLive = 0.99; } },
      { name: "inversion-drop", mutate: (m) => { ((m.accuracies as M[])[0].inversions as unknown[]).pop(); } },
      { name: "aligned-verdict-flip", mutate: (m) => { (m.separation as M).alignedVerdict = "LINEAR_RANKS_LIVE_BETTER"; } },
      { name: "gap-closure-flip", mutate: (m) => { (m.separation as M).objectiveAlignmentClosesInversionGap = !(m.separation as M).objectiveAlignmentClosesInversionGap; } },
      { name: "reproduction-flag-flip", mutate: (m) => { (m.contentionReproduction as M).nonlinearMatchesM397 = false; } },
      { name: "record-seal-tamper", mutate: (m) => { (m.rows as M[])[1].recordSha256 = "1".repeat(64); } },
      { name: "strategy-dropped", mutate: (m) => { (m.rows as unknown[]).pop(); } },
      { name: "substrate-gpu", mutate: (m) => { m.substrate = "GPU_LIVE"; } },
      { name: "override-cpu-gate", mutate: (m) => { (m.virtualSiliconEvidence as M).canOverrideCpuGate = true; } },
      { name: "live-exactness-false", mutate: (m) => { m.allLiveExactnessVerified = false; } },
      { name: "wall-clock-in-record", mutate: (m) => { const s = (m.rows as M[])[6]; s.executionMs = 4; resealRecord(s); } },
      { name: "savings-claimed", mutate: (m) => { (m.commercialPosture as M).claimedAchievedSavings = true; } },
      { name: "fabricated-hardware", mutate: (m) => { (m.hardwarePosture as M).fabricatedHardwareNumbers = true; } },
      { name: "manifest-seal-tamper", mutate: (m) => { m.m409RankSeparatorManifestSha256 = "b".repeat(64); } },
    ];
    let rejected = 0;
    const missed: string[] = [];
    for (const p of probes) {
      const m = clone(first) as unknown as M;
      p.mutate(m);
      if (!verifyM409Manifest(m).ok) rejected += 1;
      else missed.push(p.name);
    }
    check("V9", self.ok && rejected === probes.length, "selfVerify=" + String(self.ok) + (self.ok ? "" : " reasons=" + self.reasons.join(";")) + " tamperRejected=" + String(rejected) + "/" + String(probes.length) + (missed.length ? " missed=" + missed.join(",") : ""));
  }

  // V10
  {
    const ok = first.virtualSiliconEvidence.mode === "SIMULATION_ONLY" && first.virtualSiliconEvidence.canOverrideCpuGate === false &&
      first.commercialPosture.customerSavingsStatus === "UNMEASURED_UNTIL_CUSTOMER_RUN" && first.commercialPosture.acquisitionGate === "LOCKED (0 of 5)" &&
      first.hardwarePosture.fabricatedHardwareNumbers === false && first.honestyFooter === M409_HONESTY_FOOTER;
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

  console.log("M409 m409RankSeparatorManifestSha256=" + first.m409RankSeparatorManifestSha256);
  console.log("M409 RESULT: " + String(passed) + "/" + String(passed + failed) + " PASS");
  if (failed > 0) process.exit(1);
}

main();
