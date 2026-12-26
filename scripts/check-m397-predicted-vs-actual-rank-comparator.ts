/**
 * M397 verification suite (V1-V12): predicted vs actual execution ranking comparator.
 *
 */
import { execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { runBlackwellReferenceSuite } from "../src/lib/production-execution/blackwell-reference-suite";
import {
  HONESTY_FOOTER,
  STRATEGY_CATALOG,
  runM397RankComparator,
  sha256Json,
  verifyM397ComparatorManifest,
} from "../src/lib/nonlinear-foundry/m397-predicted-vs-actual-rank-comparator";

const ROOT = join(__dirname, "..");
const NEW_FILES = [
  "src/lib/nonlinear-foundry/m397-predicted-vs-actual-rank-comparator.ts",
  "scripts/check-m397-predicted-vs-actual-rank-comparator.ts",
];
const FROZEN_PREFIXES = [
  "src/lib/level4/", "hw/scp4d/", "src/scp/", "src/app/api/v1/runs", "src/app/api/v1/exec/", "src/lib/aethel-v1/",
  "src/lib/aethel-exec/", "src/core/", "reports/", "src/acv/", "fixtures/", "README.md", "package.json",
  "package-lock.json", "db/migrations", "next.config.ts", "src/lib/customer-execution/", "src/lib/unified-proof-evidence/",
  "src/components/UnifiedProofEvidenceCard.tsx", "src/lib/production-execution/", ".github/", "src/lib/nonlinear-compute-dynamics/",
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
  const first = runM397RankComparator();
  const second = runM397RankComparator();
  type M = Record<string, unknown>;

  // V1
  check("V1", first.sources.m254SuiteManifestSha256 === runBlackwellReferenceSuite().suiteManifestSha256, "m254=" + first.sources.m254SuiteManifestSha256.slice(0, 12));
  // V2 sealed predictions
  check("V2", first.sources.workspaceASelectionSealMatched && first.sources.workspaceASelectionSealSha256 === "32955ed31005699d98b8606d8616fcd743c5a3b9280f1f2b2b35ba3fb943d5af" && first.sources.workbenchBManifestSha256 === "d12337102dad26b1841874430e3985a1b59c12d806fbae38ae066e927592352f", "selectionSeal=" + first.sources.workspaceASelectionSealSha256 + " matched=" + String(first.sources.workspaceASelectionSealMatched) + " workbenchB=" + first.sources.workbenchBManifestSha256.slice(0, 12));
  // V3 rankings permutations
  {
    const ids = new Set(STRATEGY_CATALOG.map((s) => s.strategyId));
    const perm = (r: readonly string[]): boolean => r.length === ids.size && new Set(r).size === ids.size && r.every((x) => ids.has(x));
    check("V3", first.strategyCount === 16 && perm(first.rankings.nonlinearPredicted) && perm(first.rankings.linearPredicted) && perm(first.rankings.live), "strategies=" + String(first.strategyCount) + " live=" + first.rankings.live.join(" > "));
  }
  // V4 rank errors
  check("V4", first.rows.every((r) => r.nonlinearRankError === r.nonlinearPredictedRank - r.liveRank && r.linearRankError === r.linearPredictedRank - r.liveRank), "rank error identities hold");
  // V5 metrics finite
  {
    const n = first.nonlinearAccuracy;
    const l = first.linearAccuracy;
    const ok = [n.kendallTauVsLive, n.spearmanRhoVsLive, l.kendallTauVsLive, l.spearmanRhoVsLive].every((v) => Number.isFinite(v) && v >= -1 && v <= 1);
    check("V5", ok, "nonlinear tau=" + String(n.kendallTauVsLive) + " rho=" + String(n.spearmanRhoVsLive) + " top1Hit=" + String(n.top1Hit) + " top3Overlap=" + String(n.top3OverlapWithLive) + " inversions=" + String(n.inversionCount) + " meanAbsRankError=" + String(n.meanAbsRankError) + " | linear tau=" + String(l.kendallTauVsLive) + " rho=" + String(l.spearmanRhoVsLive) + " top1Hit=" + String(l.top1Hit) + " top3Overlap=" + String(l.top3OverlapWithLive) + " inversions=" + String(l.inversionCount) + " meanAbsRankError=" + String(l.meanAbsRankError));
  }
  // V6 verdict honest
  {
    const c = first.comparison;
    const a = first.nonlinearAccuracy.kendallTauVsLive;
    const b = first.linearAccuracy.kendallTauVsLive;
    const verdict = a > b ? "NONLINEAR_RANKS_LIVE_BETTER" : a < b ? "LINEAR_RANKS_LIVE_BETTER" : "TIE_ON_KENDALL";
    check("V6", c.verdict === verdict, "verdict=" + c.verdict + " nonlinearKendallHigherThanLinear=" + String(c.nonlinearKendallHigherThanLinear) + " nonlinearSpearmanHigherThanLinear=" + String(c.nonlinearSpearmanHigherThanLinear) + " nonlinearFewerInversionsThanLinear=" + String(c.nonlinearFewerInversionsThanLinear));
  }
  // V7 learning evidence
  {
    const le = first.learningEvidence;
    check("V7", le.preservedForLearning && le.nonlinearInversionsPreserved === first.nonlinearAccuracy.inversions.length, "failedPredictions(nonlinear inversions)=" + String(le.failedPredictionCount) + " selectedNotInLiveTop3=[" + le.workspaceASelectedNotInLiveTop3.join(", ") + "] liveTop3MissedByWorkspaceA=[" + le.liveTop3MissedByWorkspaceA.join(", ") + "]");
    for (const inv of first.nonlinearAccuracy.inversions) console.log("M397 NL inversion predicted " + inv.predictedOrder + " | live " + inv.liveOrder);
    for (const inv of first.linearAccuracy.inversions) console.log("M397 LIN inversion predicted " + inv.predictedOrder + " | live " + inv.liveOrder);
  }
  // V8 determinism
  {
    const same = first.m397ComparatorManifestSha256 === second.m397ComparatorManifestSha256;
    const text = JSON.stringify({ ...first, excludedWallClockTelemetry: undefined });
    check("V8", same && !text.includes("executionMs"), "m397ComparatorManifestSha256=" + first.m397ComparatorManifestSha256 + " / " + second.m397ComparatorManifestSha256 + " wallClockAbsent=" + String(!text.includes("executionMs")));
  }
  // V9 tamper
  {
    const self = verifyM397ComparatorManifest(first);
    const reseal = (s: M): void => {
      const rest = { ...s };
      delete rest.recordSha256;
      s.recordSha256 = sha256Json(rest);
    };
    const probes: { name: string; mutate: (m: M) => void }[] = [
      { name: "tau-tamper", mutate: (m) => { (m.nonlinearAccuracy as M).kendallTauVsLive = 0.99; } },
      { name: "rho-tamper", mutate: (m) => { (m.linearAccuracy as M).spearmanRhoVsLive = 0.99; } },
      { name: "inversion-dropped", mutate: (m) => { ((m.nonlinearAccuracy as M).inversions as unknown[]).pop(); } },
      { name: "inversion-count", mutate: (m) => { (m.linearAccuracy as M).inversionCount = 0; } },
      { name: "verdict-flip", mutate: (m) => { (m.comparison as M).verdict = "NONLINEAR_RANKS_LIVE_BETTER"; } },
      { name: "rank-tamper", mutate: (m) => { const r = (m.rows as M[])[3]; r.liveRank = 1; reseal(r); } },
      { name: "rank-error-tamper", mutate: (m) => { const r = (m.rows as M[])[4]; r.nonlinearRankError = 0; reseal(r); } },
      { name: "row-seal", mutate: (m) => { (m.rows as M[])[2].recordSha256 = "1".repeat(64); } },
      { name: "selection-seal-unmatched", mutate: (m) => { (m.sources as M).workspaceASelectionSealMatched = false; } },
      { name: "learning-evidence-dropped", mutate: (m) => { (m.learningEvidence as M).preservedForLearning = false; } },
      { name: "row-dropped", mutate: (m) => { (m.rows as unknown[]).pop(); } },
      { name: "substrate-gpu", mutate: (m) => { m.substrate = "GPU_LIVE"; } },
      { name: "override-cpu-gate", mutate: (m) => { (m.virtualSiliconEvidence as M).canOverrideCpuGate = true; } },
      { name: "savings-claimed", mutate: (m) => { (m.commercialPosture as M).claimedAchievedSavings = true; } },
      { name: "fabricated-hardware", mutate: (m) => { (m.hardwarePosture as M).fabricatedHardwareNumbers = true; } },
      { name: "manifest-seal-tamper", mutate: (m) => { m.m397ComparatorManifestSha256 = "b".repeat(64); } },
    ];
    let rejected = 0;
    const missed: string[] = [];
    for (const p of probes) {
      const m = clone(first) as unknown as M;
      p.mutate(m);
      if (!verifyM397ComparatorManifest(m).ok) rejected += 1;
      else missed.push(p.name);
    }
    check("V9", self.ok && rejected === probes.length, "selfVerify=" + String(self.ok) + (self.ok ? "" : " reasons=" + self.reasons.join(";")) + " tamperRejected=" + String(rejected) + "/" + String(probes.length) + (missed.length ? " missed=" + missed.join(",") : ""));
  }
  // V10
  {
    const ok = first.virtualSiliconEvidence.canOverrideCpuGate === false && first.commercialPosture.acquisitionGate === "LOCKED (0 of 5)" && first.hardwarePosture.fabricatedHardwareNumbers === false && first.honestyFooter === HONESTY_FOOTER;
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
  for (const r of first.rows) console.log("M397 " + r.strategyId + " nlRank=" + String(r.nonlinearPredictedRank) + " linRank=" + String(r.linearPredictedRank) + " liveRank=" + String(r.liveRank) + (r.selectedByWorkspaceA ? " SELECTED" : ""));
  console.log("M397 m397ComparatorManifestSha256=" + first.m397ComparatorManifestSha256);
  console.log("M397 RESULT: " + String(passed) + "/" + String(passed + failed) + " PASS");
  if (failed > 0) process.exit(1);
}

main();
