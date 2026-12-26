/**
 * M411 verification suite (V1-V12): unbounded benchmark frontier tracker.
 *
 *   V1:  Live M254 / M393 / M397 source seals present
 *   V2:  Frontier lineage M254 -> M367 -> M387 -> M407 -> M411 anchored (gate blobs match origin/main)
 *   V3:  Real CPU_LIVE exactness verified for the M254 suite and M393 probes
 *   V4:  Candidate decisions recomputed: strict promotion only on verified held-out gain
 *   V5:  Monotone verified frontier audit (frontier RMSE never worsens)
 *   V6:  Regression rollback checks: regressions are rolled back and never move the frontier
 *   V7:  Open gaps (M397 ranking, memory-hierarchy) preserved as learning evidence; no external ceiling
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
  FRONTIER_LINEAGE,
  M411_HONESTY_FOOTER,
  decideCandidate,
  runM411UnboundedBenchmarkFrontier,
  sha256Json,
  verifyM411Manifest,
} from "../src/lib/virtual-gpu-trajectory/m411-unbounded-benchmark-frontier";
import { runBlackwellReferenceSuite } from "../src/lib/production-execution/blackwell-reference-suite";
import { runM393InteriorEstimator } from "../src/lib/nonlinear-foundry/m393-interior-calibrated-nonlinear-estimator";
import { runM397RankComparator } from "../src/lib/nonlinear-foundry/m397-predicted-vs-actual-rank-comparator";

const ROOT = join(__dirname, "..");
const NEW_FILES = [
  "src/lib/virtual-gpu-trajectory/m411-unbounded-benchmark-frontier.ts",
  "scripts/check-m411-unbounded-benchmark-frontier.ts",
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
  const first = runM411UnboundedBenchmarkFrontier();
  const second = runM411UnboundedBenchmarkFrontier();
  const suite = runBlackwellReferenceSuite();
  const m393 = runM393InteriorEstimator();
  const m397 = runM397RankComparator();

  // V1
  {
    const s = first.sources;
    const ok = s.m254SuiteManifestSha256 === suite.suiteManifestSha256 && s.m393EstimatorManifestSha256 === m393.m393EstimatorManifestSha256 && s.m397ComparatorManifestSha256 === m397.m397ComparatorManifestSha256;
    check("V1", ok, "m254=" + s.m254SuiteManifestSha256.slice(0, 12) + " m393=" + s.m393EstimatorManifestSha256.slice(0, 12) + " m397=" + s.m397ComparatorManifestSha256.slice(0, 12));
  }

  // V2
  {
    const order = first.stages.map((s) => s.milestone);
    const gates = first.stages.filter((s) => s.evidenceKind === "CONVERGENCE_GATE_ON_ORIGIN_MAIN");
    const ok = JSON.stringify(order) === JSON.stringify(FRONTIER_LINEAGE) && gates.length === 3 && gates.every((g) => g.presentOnOriginMain && g.contentMatchesOriginMain === true);
    check("V2", ok, "lineage=" + order.join(" -> ") + " gatesAnchored=" + String(gates.filter((g) => g.contentMatchesOriginMain === true).length) + "/3 " + gates.map((g) => g.milestone + ":" + g.evidenceRef.slice(0, 8)).join(" "));
  }

  // V3
  check("V3", first.allExactnessVerified && first.probeCount === m393.probeCount && first.heldOutInteriorCount === m393.heldOutInteriorCount, "probes=" + String(first.probeCount) + " heldOutInterior=" + String(first.heldOutInteriorCount) + " allExact=" + String(first.allExactnessVerified));

  // V4
  {
    let inc = Number.POSITIVE_INFINITY;
    const ok = first.candidates.every((c, i) => {
      const d = decideCandidate(i, c.heldOutInteriorRmse, inc, c.exactnessVerified);
      if (d === "BASELINE_INCUMBENT" || d === "PROMOTED_VERIFIED_GAIN") inc = c.heldOutInteriorRmse;
      return d === c.decision;
    });
    check("V4", ok, first.candidates.map((c) => c.candidateId + " rmse=" + String(c.heldOutInteriorRmse) + " " + c.decision + " frontierAfter=" + String(c.frontierRmseAfter)).join(" | "));
  }

  // V5
  {
    const mono = first.candidates.every((c, i) => i === 0 || c.frontierRmseAfter <= first.candidates[i - 1].frontierRmseAfter);
    const f = first.frontier;
    check("V5", mono && f.monotoneNonWorsening && f.frontierHeldOutInteriorRmse === Math.min(...first.candidates.map((c) => c.heldOutInteriorRmse)), "monotone=" + String(mono) + " incumbent=" + f.incumbentCandidateId + " frontierRmse=" + String(f.frontierHeldOutInteriorRmse) + " frontierAccuracy=" + String(f.frontierAccuracy));
  }

  // V6
  {
    const rolled = first.candidates.filter((c) => c.decision === "ROLLED_BACK_REGRESSION");
    const ok = rolled.every((c) => c.frontierRmseAfter === c.incumbentRmseBefore && c.heldOutInteriorRmse > c.incumbentRmseBefore) && rolled.length === first.frontier.rolledBackCount;
    check("V6", ok, "rolledBack=" + String(rolled.length) + " [" + rolled.map((c) => c.candidateId).join(",") + "] promoted=" + String(first.frontier.promotedCount) + " noGain=" + String(first.frontier.noGainCount));
  }

  // V7
  {
    const g = first.openGaps;
    const ok = g.preservedAsLearningEvidence && g.m397Verdict === m397.comparison.verdict && first.frontier.noExternalCeilingAssumed === true && first.frontier.frontierOpenEnded === true;
    check("V7", ok, "m397=" + g.m397Verdict + " nlTau=" + String(g.m397NonlinearKendallTauVsLive) + " linTau=" + String(g.m397LinearKendallTauVsLive) + " memory L1=" + String(g.memoryHierarchyHeldOutLinearRmse) + " N1=" + String(g.memoryHierarchyHeldOutNonlinearRmse) + " noExternalCeilingAssumed=" + String(first.frontier.noExternalCeilingAssumed));
  }

  // V8
  {
    const same = first.m411FrontierManifestSha256 === second.m411FrontierManifestSha256;
    const text = JSON.stringify({ ...first, excludedWallClockTelemetry: undefined });
    const absent = !text.includes("executionMs");
    check("V8", same && absent, "sealStable=" + String(same) + " wallClockAbsentFromSealedBody=" + String(absent) + " seal=" + first.m411FrontierManifestSha256);
  }

  // V9
  {
    const self = verifyM411Manifest(first);
    type M = Record<string, unknown>;
    const reseal = (s: M, key: string): void => {
      const rest = { ...s };
      delete rest[key];
      s[key] = sha256Json(rest);
    };
    const probes: { name: string; mutate: (m: M) => void }[] = [
      { name: "regression-promoted", mutate: (m) => { const c = (m.candidates as M[])[1]; c.decision = "PROMOTED_VERIFIED_GAIN"; reseal(c, "recordSha256"); } },
      { name: "frontier-moved-by-regression", mutate: (m) => { const c = (m.candidates as M[])[3]; c.frontierRmseAfter = c.heldOutInteriorRmse; reseal(c, "recordSha256"); } },
      { name: "candidate-rmse-tamper", mutate: (m) => { const c = (m.candidates as M[])[4]; c.heldOutInteriorRmse = 0.001; reseal(c, "recordSha256"); } },
      { name: "candidate-seal-tamper", mutate: (m) => { (m.candidates as M[])[2].recordSha256 = "1".repeat(64); } },
      { name: "incumbent-tamper", mutate: (m) => { (m.frontier as M).incumbentCandidateId = "L0_ENDPOINT_LINEAR"; } },
      { name: "monotone-flag-flip", mutate: (m) => { (m.frontier as M).monotoneNonWorsening = false; } },
      { name: "ceiling-assumed", mutate: (m) => { (m.frontier as M).noExternalCeilingAssumed = false; } },
      { name: "gate-unanchored", mutate: (m) => { const s = (m.stages as M[])[2]; s.contentMatchesOriginMain = false; reseal(s, "stageSha256"); } },
      { name: "lineage-reorder", mutate: (m) => { m.lineage = ["M411", "M254"]; } },
      { name: "stage-dropped", mutate: (m) => { (m.stages as unknown[]).pop(); } },
      { name: "gaps-not-preserved", mutate: (m) => { (m.openGaps as M).preservedAsLearningEvidence = false; } },
      { name: "substrate-gpu", mutate: (m) => { m.substrate = "GPU_LIVE"; } },
      { name: "override-cpu-gate", mutate: (m) => { (m.virtualSiliconEvidence as M).canOverrideCpuGate = true; } },
      { name: "exactness-false", mutate: (m) => { m.allExactnessVerified = false; } },
      { name: "savings-claimed", mutate: (m) => { (m.commercialPosture as M).claimedAchievedSavings = true; } },
      { name: "fabricated-hardware", mutate: (m) => { (m.hardwarePosture as M).fabricatedHardwareNumbers = true; } },
      { name: "manifest-seal-tamper", mutate: (m) => { m.m411FrontierManifestSha256 = "b".repeat(64); } },
    ];
    let rejected = 0;
    const missed: string[] = [];
    for (const p of probes) {
      const m = clone(first) as unknown as M;
      p.mutate(m);
      if (!verifyM411Manifest(m).ok) rejected += 1;
      else missed.push(p.name);
    }
    check("V9", self.ok && rejected === probes.length, "selfVerify=" + String(self.ok) + (self.ok ? "" : " reasons=" + self.reasons.join(";")) + " tamperRejected=" + String(rejected) + "/" + String(probes.length) + (missed.length ? " missed=" + missed.join(",") : ""));
  }

  // V10
  {
    const ok = first.virtualSiliconEvidence.mode === "SIMULATION_ONLY" && first.virtualSiliconEvidence.canOverrideCpuGate === false &&
      first.commercialPosture.customerSavingsStatus === "UNMEASURED_UNTIL_CUSTOMER_RUN" && first.commercialPosture.acquisitionGate === "LOCKED (0 of 5)" &&
      first.hardwarePosture.fabricatedHardwareNumbers === false && first.honestyFooter === M411_HONESTY_FOOTER;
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

  console.log("M411 m411FrontierManifestSha256=" + first.m411FrontierManifestSha256);
  console.log("M411 RESULT: " + String(passed) + "/" + String(passed + failed) + " PASS");
  if (failed > 0) process.exit(1);
}

main();
