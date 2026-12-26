/**
 * M412 verification suite (V1-V12): Pass 1 gap-closure & honesty verification gate.
 *
 *   V1:  Live M254 / M393 / M395 / M396 / M397 source seals recomputed and matched
 *   V2:  Exact SHA-256 live kernel outputs (M254 4/4, M393 44/44, Workbench B 64/64)
 *   V3:  Held-out split hygiene (M393 interior held-out disjoint; strategy even/odd split disjoint)
 *   V4:  Memory-hierarchy gap re-derived and reported honestly
 *   V5:  Live rank-order gap re-derived (contention-adjusted vs objective-aligned) and reported honestly
 *   V6:  Rank-aware held-out strategy verdict reported honestly
 *   V7:  Gate checks all PASS, verdict PASS1_GAP_CLOSURE_VERIFIED_ZERO_DRIFT, zero fabricated wins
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
  M412_HONESTY_FOOTER,
  runM412Pass1GapClosureGate,
  verifyM412Manifest,
} from "../src/lib/virtual-gpu-trajectory/m412-pass1-gap-closure-gate";
import { runBlackwellReferenceSuite } from "../src/lib/production-execution/blackwell-reference-suite";
import { runM393InteriorEstimator } from "../src/lib/nonlinear-foundry/m393-interior-calibrated-nonlinear-estimator";
import { runM396WorkbenchBValidator } from "../src/lib/nonlinear-foundry/m396-workbench-b-live-validator";
import { runM397RankComparator } from "../src/lib/nonlinear-foundry/m397-predicted-vs-actual-rank-comparator";

const ROOT = join(__dirname, "..");
const NEW_FILES = [
  "src/lib/virtual-gpu-trajectory/m412-pass1-gap-closure-gate.ts",
  "scripts/check-m412-pass1-gap-closure-gate.ts",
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
  const first = runM412Pass1GapClosureGate();
  const second = runM412Pass1GapClosureGate();
  const suite = runBlackwellReferenceSuite();
  const m393 = runM393InteriorEstimator();
  const wb = runM396WorkbenchBValidator();
  const m397 = runM397RankComparator();

  // V1
  {
    const s = first.sources;
    const ok = s.m254SuiteManifestSha256 === suite.suiteManifestSha256 && s.m393EstimatorManifestSha256 === m393.m393EstimatorManifestSha256 &&
      s.workbenchBManifestSha256 === wb.m396ValidatorManifestSha256 && s.m397ComparatorManifestSha256 === m397.m397ComparatorManifestSha256;
    check("V1", ok, "m254=" + s.m254SuiteManifestSha256.slice(0, 12) + " m393=" + s.m393EstimatorManifestSha256.slice(0, 12) + " workspaceA=" + s.workspaceASelectionSealSha256.slice(0, 12) + " m396=" + s.workbenchBManifestSha256.slice(0, 12) + " m397=" + s.m397ComparatorManifestSha256.slice(0, 12));
  }

  // V2
  {
    const e = first.liveExactness;
    check("V2", e.m254ExactClasses === 4 && e.m393ExactProbes === e.m393ProbeCount && e.workbenchBExactClassExecutions === 64 && e.workbenchBTotalClassExecutions === 64, "m254=" + String(e.m254ExactClasses) + "/" + String(e.m254ClassCount) + " m393=" + String(e.m393ExactProbes) + "/" + String(e.m393ProbeCount) + " workbenchB=" + String(e.workbenchBExactClassExecutions) + "/" + String(e.workbenchBTotalClassExecutions));
  }

  // V3
  {
    const s = first.splitHygiene;
    check("V3", s.m393HeldOutDisjointFromTraining && s.m393HeldOutInteriorOnly && s.strategySplitDisjoint && s.m393HeldOutInteriorCount === 20, "m393HeldOut=" + String(s.m393HeldOutInteriorCount) + " disjoint=" + String(s.m393HeldOutDisjointFromTraining) + " interiorOnly=" + String(s.m393HeldOutInteriorOnly) + " strategySplitDisjoint=" + String(s.strategySplitDisjoint));
  }

  // V4
  {
    const g = first.memoryHierarchyGap;
    const ok = g.regimeAwareBeatsM393JointLinear === (g.regimeAwareHeldOutRmse < g.m393JointLinearRmse);
    check("V4", ok, "regime=" + g.selectedRegime + " regimeAwareHeldOutRmse=" + String(g.regimeAwareHeldOutRmse) + " kneeBasis=" + String(g.kneeBasisHeldOutRmse) + " m393Linear=" + String(g.m393JointLinearRmse) + " m393Nonlinear=" + String(g.m393JointNonlinearRmse) + " beatsM393Linear=" + String(g.regimeAwareBeatsM393JointLinear) + " relativeReduction=" + String(g.relativeReductionVsM393JointLinear));
  }

  // V5
  {
    const g = first.rankOrderGap;
    const av = g.alignedNonlinearKendallTau > g.alignedLinearKendallTau ? "NONLINEAR_RANKS_LIVE_BETTER" : g.alignedNonlinearKendallTau < g.alignedLinearKendallTau ? "LINEAR_RANKS_LIVE_BETTER" : "TIE";
    const repro = g.contentionNonlinearKendallTau === m397.nonlinearAccuracy.kendallTauVsLive && g.contentionLinearKendallTau === m397.linearAccuracy.kendallTauVsLive;
    check("V5", g.alignedVerdict === av && repro, "m397=" + g.m397Verdict + " contention nl=" + String(g.contentionNonlinearKendallTau) + "/" + String(g.contentionNonlinearInversions) + " lin=" + String(g.contentionLinearKendallTau) + "/" + String(g.contentionLinearInversions) + " || aligned nl=" + String(g.alignedNonlinearKendallTau) + "/" + String(g.alignedNonlinearInversions) + " rho=" + String(g.alignedNonlinearSpearmanRho) + " lin=" + String(g.alignedLinearKendallTau) + "/" + String(g.alignedLinearInversions) + " rho=" + String(g.alignedLinearSpearmanRho) + " " + g.alignedVerdict + " closes=" + String(g.objectiveAlignmentClosesInversionGap));
  }

  // V6
  {
    const g = first.rankOrderGap;
    const v = g.heldOutRankAwareNonlinearKendallTau > g.heldOutRankAwareLinearKendallTau ? "NONLINEAR_RANKS_LIVE_BETTER" : g.heldOutRankAwareNonlinearKendallTau < g.heldOutRankAwareLinearKendallTau ? "LINEAR_RANKS_LIVE_BETTER" : "TIE";
    check("V6", g.heldOutRankAwareVerdict === v, "heldOut rankAware nl tau=" + String(g.heldOutRankAwareNonlinearKendallTau) + " inv=" + String(g.heldOutRankAwareNonlinearInversions) + " top1=" + String(g.heldOutRankAwareNonlinearTop1Hit) + " lin tau=" + String(g.heldOutRankAwareLinearKendallTau) + " inv=" + String(g.heldOutRankAwareLinearInversions) + " verdict=" + g.heldOutRankAwareVerdict + " | fixed nl kernel tau=" + String(g.heldOutFixedNonlinearKernelKendallTau) + " fixed lin contention tau=" + String(g.heldOutFixedLinearContentionKendallTau));
  }

  // V7
  check("V7", first.passCount === first.checkCount && first.checkCount === 12 && first.gateVerdict === "PASS1_GAP_CLOSURE_VERIFIED_ZERO_DRIFT" && first.fabricatedWins === false, first.checks.map((c) => c.checkId + ":" + c.verdict).join(" ") + " || " + first.gateVerdict + " " + String(first.passCount) + "/" + String(first.checkCount));

  // V8
  {
    const same = first.m412Pass1GateManifestSha256 === second.m412Pass1GateManifestSha256;
    const text = JSON.stringify({ ...first, excludedWallClockTelemetry: undefined });
    const absent = !text.includes("executionMs");
    check("V8", same && absent, "sealStable=" + String(same) + " wallClockAbsentFromSealedBody=" + String(absent) + " seal=" + first.m412Pass1GateManifestSha256);
  }

  // V9
  {
    const self = verifyM412Manifest(first);
    type M = Record<string, unknown>;
    const probes: { name: string; mutate: (m: M) => void }[] = [
      { name: "check-flipped-to-fail", mutate: (m) => { (m.checks as M[])[2].verdict = "FAIL"; } },
      { name: "gate-verdict-forged", mutate: (m) => { m.passCount = 11; } },
      { name: "live-exactness-incomplete", mutate: (m) => { (m.liveExactness as M).m393ExactProbes = 43; } },
      { name: "workbench-exactness-incomplete", mutate: (m) => { (m.liveExactness as M).workbenchBExactClassExecutions = 63; } },
      { name: "split-overlap-flag", mutate: (m) => { (m.splitHygiene as M).m393HeldOutDisjointFromTraining = false; } },
      { name: "strategy-split-overlap", mutate: (m) => { const s = m.splitHygiene as M; (s.strategyHeldOutIds as unknown[]).push((s.strategyTrainingIds as unknown[])[0]); } },
      { name: "memory-flag-flip", mutate: (m) => { (m.memoryHierarchyGap as M).regimeAwareBeatsM393JointLinear = !(m.memoryHierarchyGap as M).regimeAwareBeatsM393JointLinear; } },
      { name: "memory-regime-flip", mutate: (m) => { (m.memoryHierarchyGap as M).selectedRegime = (m.memoryHierarchyGap as M).selectedRegime === "LINEAR_REGIME" ? "KNEE_REGIME" : "LINEAR_REGIME"; } },
      { name: "aligned-verdict-flip", mutate: (m) => { (m.rankOrderGap as M).alignedVerdict = "LINEAR_RANKS_LIVE_BETTER"; } },
      { name: "gap-closure-flip", mutate: (m) => { (m.rankOrderGap as M).objectiveAlignmentClosesInversionGap = !(m.rankOrderGap as M).objectiveAlignmentClosesInversionGap; } },
      { name: "held-out-verdict-flip", mutate: (m) => { (m.rankOrderGap as M).heldOutRankAwareVerdict = "NONLINEAR_RANKS_LIVE_BETTER"; } },
      { name: "fabricated-wins", mutate: (m) => { m.fabricatedWins = true; } },
      { name: "source-seal-tamper", mutate: (m) => { (m.sources as M).m397ComparatorManifestSha256 = "zz"; } },
      { name: "substrate-gpu", mutate: (m) => { m.substrate = "GPU_LIVE"; } },
      { name: "override-cpu-gate", mutate: (m) => { (m.virtualSiliconEvidence as M).canOverrideCpuGate = true; } },
      { name: "savings-claimed", mutate: (m) => { (m.commercialPosture as M).claimedAchievedSavings = true; } },
      { name: "fabricated-hardware", mutate: (m) => { (m.hardwarePosture as M).fabricatedHardwareNumbers = true; } },
      { name: "manifest-seal-tamper", mutate: (m) => { m.m412Pass1GateManifestSha256 = "b".repeat(64); } },
    ];
    let rejected = 0;
    const missed: string[] = [];
    for (const p of probes) {
      const m = clone(first) as unknown as M;
      p.mutate(m);
      if (!verifyM412Manifest(m).ok) rejected += 1;
      else missed.push(p.name);
    }
    check("V9", self.ok && rejected === probes.length, "selfVerify=" + String(self.ok) + (self.ok ? "" : " reasons=" + self.reasons.join(";")) + " tamperRejected=" + String(rejected) + "/" + String(probes.length) + (missed.length ? " missed=" + missed.join(",") : ""));
  }

  // V10
  {
    const ok = first.virtualSiliconEvidence.mode === "SIMULATION_ONLY" && first.virtualSiliconEvidence.canOverrideCpuGate === false &&
      first.commercialPosture.customerSavingsStatus === "UNMEASURED_UNTIL_CUSTOMER_RUN" && first.commercialPosture.acquisitionGate === "LOCKED (0 of 5)" &&
      first.hardwarePosture.fabricatedHardwareNumbers === false && first.honestyFooter === M412_HONESTY_FOOTER;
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

  console.log("M412 m412Pass1GateManifestSha256=" + first.m412Pass1GateManifestSha256);
  console.log("M412 RESULT: " + String(passed) + "/" + String(passed + failed) + " PASS");
  if (failed > 0) process.exit(1);
}

main();
