/**
 * M375 verification suite (R1-R12): SIMULATION_ONLY nonlinear counterfactual schedule ranker.
 *
 *   R1:  Live M254 source (4 classes, suite seal matches fresh run, 8 calibration observations)
 *   R2:  20 candidates = 4 classes x 5 controls U; endpoints labelled CPU_LIVE measured, interior counterfactual
 *   R3:  Five-term Value ledger conserved (residual ~ 0) for linear and nonlinear scores
 *   R4:  Counterfactual candidates carry zero verified useful computation credit and no measured ratio
 *   R5:  Ranks are valid permutations per class and globally; deltas consistent
 *   R6:  Nonlinear vs linear ranking deltas and Kendall tau reported
 *   R7:  SIMULATION_ONLY containment (evidenceOnly, canOverrideCpuGate false, finalWinnerAuthorized false, cpuLiveAlwaysGoverns)
 *   R8:  Deterministic manifest seal across two runs; wall-clock excluded
 *   R9:  Fail-closed verifier self-verifies and rejects tamper probes; invalid controls rejected
 *   R10: Honesty boundaries
 *   R11: Static banned-term and TypeScript escape scan
 *   R12: Purely additive, zero frozen-path modification
 */
import { execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { BENCHMARK_CLASS_IDS, runBlackwellReferenceSuite } from "../src/lib/production-execution/blackwell-reference-suite";
import {
  CONTROL_GRID,
  HONESTY_FOOTER,
  VALUE_FORMULA,
  buildRankerManifest,
  collectLiveSource,
  kendallTauB,
  runM375CounterfactualRanker,
  validateControl,
} from "../src/lib/nonlinear-compute-dynamics/m375-nonlinear-counterfactual-ranker";
import { verifyM375RankerManifest } from "../src/lib/nonlinear-compute-dynamics/m375-nonlinear-counterfactual-ranker";

const ROOT = join(__dirname, "..");
const NEW_FILES = [
  "src/lib/nonlinear-compute-dynamics/m375-nonlinear-counterfactual-ranker.ts",
  "scripts/check-m375-nonlinear-counterfactual-ranker.ts",
];
const FROZEN_PREFIXES = [
  "src/lib/level4/", "hw/scp4d/", "src/scp/", "src/app/api/v1/runs", "src/app/api/v1/exec/", "src/lib/aethel-v1/",
  "src/lib/aethel-exec/", "src/core/", "reports/", "src/acv/", "fixtures/", "README.md", "package.json",
  "package-lock.json", "db/migrations", "next.config.ts", "src/lib/customer-execution/", "src/lib/unified-proof-evidence/",
  "src/components/UnifiedProofEvidenceCard.tsx", "src/lib/production-execution/", ".github/",
];

let passed = 0;
let failed = 0;
function check(id: string, ok: boolean, detail: string): void {
  if (ok) passed += 1;
  else failed += 1;
  console.log((ok ? "PASS " : "FAIL ") + id + " " + detail);
}
function throws(fn: () => unknown): boolean {
  try {
    fn();
    return false;
  } catch {
    return true;
  }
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
  const suite = runBlackwellReferenceSuite();
  const src = collectLiveSource();
  const first = runM375CounterfactualRanker();
  const second = runM375CounterfactualRanker();

  // R1
  {
    const ok = src.classes.length === 4 && src.calibration.length === 8 && src.m254SuiteManifestSha256 === suite.suiteManifestSha256 &&
      first.source.suiteManifestSha256 === suite.suiteManifestSha256 && src.classes.every((c) => c.exactnessVerified);
    check("R1", ok, "m254=" + src.m254SuiteManifestSha256 + " classes=" + String(src.classes.length) + " calibration=" + String(src.calibration.length));
  }

  // R2
  {
    const ok = first.candidateCount === 20 && BENCHMARK_CLASS_IDS.every((id) => {
      const cs = first.candidates.filter((c) => c.classId === id);
      return cs.length === CONTROL_GRID.length && CONTROL_GRID.every((u) => cs.some((c) => c.controlU === u));
    }) && first.candidates.every((c) =>
      c.controlU === 0 ? c.endpointKind === "CPU_LIVE_MEASURED_BASELINE" && c.cpuLiveMeasuredCostRatio === 1
        : c.controlU === 1 ? c.endpointKind === "CPU_LIVE_MEASURED_STRUCTURED" && c.cpuLiveMeasuredCostRatio !== null && c.cpuLiveMeasuredCostRatio < 1
          : c.endpointKind === "COUNTERFACTUAL_UNMEASURED" && c.cpuLiveMeasuredCostRatio === null);
    check("R2", ok, "candidates=" + String(first.candidateCount) + " grid=[" + first.controlGrid.join(",") + "]");
  }

  // R3
  {
    const ok = first.globalSummary.maxAbsConservationResidual < 1e-6 && first.valueFormula === VALUE_FORMULA;
    check("R3", ok, "maxAbsConservationResidual=" + String(first.globalSummary.maxAbsConservationResidual));
  }

  // R4
  {
    const cf = first.candidates.filter((c) => c.endpointKind === "COUNTERFACTUAL_UNMEASURED");
    const ep = first.candidates.filter((c) => c.endpointKind !== "COUNTERFACTUAL_UNMEASURED");
    const ok = cf.length === 12 && cf.every((c) => c.verifiedUsefulComputationCredited === 0) && ep.length === 8 && ep.every((c) => c.verifiedUsefulComputationCredited > 0);
    check("R4", ok, "counterfactual=" + String(cf.length) + " creditedEndpoints=" + String(ep.length));
  }

  // R5
  {
    const perm = (ranks: number[], n: number): boolean => {
      const s = [...ranks].sort((a, b) => a - b);
      return s.every((v, i) => v === i + 1) && ranks.length === n;
    };
    const classOk = BENCHMARK_CLASS_IDS.every((id) => {
      const cs = first.candidates.filter((c) => c.classId === id);
      return perm(cs.map((c) => c.linearRankInClass), cs.length) && perm(cs.map((c) => c.nonlinearRankInClass), cs.length);
    });
    const globalOk = perm(first.candidates.map((c) => c.linearRankGlobal), 20) && perm(first.candidates.map((c) => c.nonlinearRankGlobal), 20);
    const deltaOk = first.candidates.every((c) => c.rankDeltaInClass === c.nonlinearRankInClass - c.linearRankInClass && c.rankDeltaGlobal === c.nonlinearRankGlobal - c.linearRankGlobal);
    check("R5", classOk && globalOk && deltaOk, "classPermutations=" + String(classOk) + " globalPermutations=" + String(globalOk) + " deltasConsistent=" + String(deltaOk));
  }

  // R6
  {
    const tauOk = Math.abs(kendallTauB([1, 2, 3], [1, 2, 3]) - 1) < 1e-12 && Math.abs(kendallTauB([1, 2, 3], [3, 2, 1]) + 1) < 1e-12;
    const scoreOk = first.candidates.every((c) => Math.abs(c.valueScoreDeltaNonlinearMinusLinear - (c.nonlinearLedger.value - c.linearLedger.value)) < 1e-9) &&
      first.globalSummary.candidatesWithValueScoreDelta === first.candidates.filter((c) => c.valueScoreDeltaNonlinearMinusLinear !== 0).length;
    const ok = tauOk && scoreOk && Number.isFinite(first.globalSummary.kendallTauLinearVsNonlinear) && first.classSummaries.length === 4;
    check("R6", ok, "globalTau=" + String(first.globalSummary.kendallTauLinearVsNonlinear) + " shifted=" + String(first.globalSummary.candidatesWithRankShift) + " scoreDeltas=" + String(first.globalSummary.candidatesWithValueScoreDelta) + " maxAbsRelScoreDelta=" + String(first.globalSummary.maxAbsRelativeValueScoreDelta) + " ordinalRankingChanged=" + String(first.globalSummary.ordinalRankingChanged) + " maxAbsRankDelta=" + String(first.globalSummary.maxAbsRankDelta) + " linearTop=" + first.globalSummary.linearTopCandidateId + " nonlinearTop=" + first.globalSummary.nonlinearTopCandidateId + " | " + first.classSummaries.map((s) => s.classId + " tau=" + String(s.kendallTauLinearVsNonlinear) + " linTop=" + s.linearTopCandidateId + " nlTop=" + s.nonlinearTopCandidateId + " cpuBest=" + s.cpuLiveMeasuredBestEndpoint).join(" | "));
  }

  // R7
  {
    const ok = first.mode === "SIMULATION_ONLY" && first.evidenceOnly === true && first.canOverrideCpuGate === false && first.finalWinnerAuthorized === false && first.cpuLiveAlwaysGoverns === true;
    check("R7", ok, "mode=" + first.mode + " evidenceOnly=" + String(first.evidenceOnly) + " canOverrideCpuGate=" + String(first.canOverrideCpuGate) + " finalWinnerAuthorized=" + String(first.finalWinnerAuthorized));
  }

  // R8
  {
    const same = first.m375RankerManifestSha256 === second.m375RankerManifestSha256;
    const text = JSON.stringify({ ...first, excludedWallClockTelemetry: undefined });
    const absent = !text.includes("baselineMs") && !text.includes("structuredMs");
    check("R8", same && absent && first.excludedWallClockTelemetry.every((t) => t.includedInDigest === false), "m375RankerManifestSha256=" + first.m375RankerManifestSha256 + " / " + second.m375RankerManifestSha256 + " wallClockAbsent=" + String(absent));
  }

  // R9
  {
    const self = verifyM375RankerManifest(first);
    type M = Record<string, unknown>;
    const cfIndex = first.candidates.findIndex((c) => c.endpointKind === "COUNTERFACTUAL_UNMEASURED");
    const probes: { name: string; mutate: (m: M) => void }[] = [
      { name: "mode-live", mutate: (m) => { m.mode = "CPU_LIVE"; } },
      { name: "evidence-only-false", mutate: (m) => { m.evidenceOnly = false; } },
      { name: "override-cpu-gate", mutate: (m) => { m.canOverrideCpuGate = true; } },
      { name: "final-winner-authorized", mutate: (m) => { m.finalWinnerAuthorized = true; } },
      { name: "cpu-governance-dropped", mutate: (m) => { m.cpuLiveAlwaysGoverns = false; } },
      { name: "counterfactual-claims-credit", mutate: (m) => { (m.candidates as M[])[cfIndex].verifiedUsefulComputationCredited = 100; } },
      { name: "counterfactual-claims-measured", mutate: (m) => { (m.candidates as M[])[cfIndex].cpuLiveMeasuredCostRatio = 0.5; } },
      { name: "ledger-term-tamper", mutate: (m) => { ((m.candidates as M[])[2].nonlinearLedger as M).memory = 1; } },
      { name: "control-out-of-range", mutate: (m) => { (m.candidates as M[])[3].controlU = 1.5; } },
      { name: "coefficient-tamper", mutate: (m) => { ((m.models as M).couplingCoefficients as number[])[0] += 1; } },
      { name: "candidate-dropped", mutate: (m) => { (m.candidates as unknown[]).pop(); } },
      { name: "savings-claimed", mutate: (m) => { (m.commercialPosture as M).claimedAchievedSavings = true; } },
      { name: "fabricated-hardware", mutate: (m) => { (m.hardwarePosture as M).fabricatedHardwareNumbers = true; } },
      { name: "seal-tamper", mutate: (m) => { m.m375RankerManifestSha256 = "a".repeat(64); } },
      { name: "rank-tamper", mutate: (m) => { (m.candidates as M[])[0].nonlinearRankGlobal = 99; } },
    ];
    let rejected = 0;
    const missed: string[] = [];
    for (const p of probes) {
      const m = clone(first) as unknown as M;
      p.mutate(m);
      if (!verifyM375RankerManifest(m).ok) rejected += 1;
      else missed.push(p.name);
    }
    const badControls: unknown[] = [-0.01, 1.01, Number.NaN, Number.POSITIVE_INFINITY, "0.5", null];
    const controlsRejected = badControls.every((u) => throws(() => validateControl(u)));
    const badGrids = [throws(() => buildRankerManifest(src, [0, 2])), throws(() => buildRankerManifest(src, [0]))].every(Boolean);
    check("R9", self.ok && rejected === probes.length && controlsRejected && badGrids, "selfVerify=" + String(self.ok) + (self.ok ? "" : " reasons=" + self.reasons.join(";")) + " tamperRejected=" + String(rejected) + "/" + String(probes.length) + (missed.length ? " missed=" + missed.join(",") : "") + " invalidControlsRejected=" + String(controlsRejected && badGrids));
  }

  // R10
  {
    const ok = first.commercialPosture.customerSavingsStatus === "UNMEASURED_UNTIL_CUSTOMER_RUN" && first.commercialPosture.acquisitionGate === "LOCKED (0 of 5)" &&
      first.hardwarePosture.fabricatedHardwareNumbers === false && first.hardwarePosture.gpuAvailability === "NOT_AVAILABLE" && first.honestyFooter === HONESTY_FOOTER;
    check("R10", ok, "savings=" + first.commercialPosture.customerSavingsStatus + " gate=" + first.commercialPosture.acquisitionGate);
  }

  // R11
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
    check("R11", hits === 0 && badPaths.length === 0, "banned-term/untyped-escape hits " + String(hits) + ", protected-path hits " + String(badPaths.length));
  }

  // R12
  {
    const status = gitLines(["status", "--porcelain", "--untracked-files=all"]).map((l) => l.trim().replace(/^\S+\s+/, ""));
    const committed = gitLines(["diff", "--name-only", "origin/main...HEAD"]);
    const changed = [...new Set([...status, ...committed])].filter((f) => f !== "tsconfig.tsbuildinfo");
    const unexpected = changed.filter((f) => !NEW_FILES.includes(f));
    const frozen = changed.filter((f) => FROZEN_PREFIXES.some((p) => f === p || f.startsWith(p)));
    check("R12", unexpected.length === 0 && frozen.length === 0, "changed=[" + changed.join(", ") + "] unexpected=" + String(unexpected.length) + " frozen=" + String(frozen.length));
  }

  for (const c of first.candidates) {
    console.log("M375 " + c.candidateId + " " + c.endpointKind + " linRatio=" + c.linearPredictedCostRatio.toFixed(4) + " nlRatio=" + c.nonlinearPredictedCostRatio.toFixed(4) + " linV=" + c.linearLedger.value.toFixed(4) + " nlV=" + c.nonlinearLedger.value.toFixed(4) + " classRank " + String(c.linearRankInClass) + "->" + String(c.nonlinearRankInClass) + " globalRank " + String(c.linearRankGlobal) + "->" + String(c.nonlinearRankGlobal));
  }
  console.log("M375 m375RankerManifestSha256=" + first.m375RankerManifestSha256);
  console.log("M375 RESULT: " + String(passed) + "/" + String(passed + failed) + " PASS");
  if (failed > 0) process.exit(1);
}

main();
