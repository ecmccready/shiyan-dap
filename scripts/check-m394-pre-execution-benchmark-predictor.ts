/**
 * M394 verification suite (V1-V12): pre-execution benchmark predictor with immutable prediction seal.
 *
 *   V1:  Live M254 / M374 / M375 / M376 source seals recomputed and matched
 *   V2:  Execution trace is CALIBRATION -> PREDICT -> SEAL -> EXECUTE; no candidate in calibration
 *   V3:  Predicted units and Value scores consistent with predicted cost ratios
 *   V4:  preExecutionSealSha256 recomputes from sealed fields; unchanged when live results change; broken when a prediction changes
 *   V5:  Candidate CPU_LIVE execution: exact SHA-256 agreement for every candidate
 *   V6:  Predicted rankings are permutations consistent with predicted Value scores
 *   V7:  Post-execution prediction error reported honestly (nonlinear vs linear), including floored linear predictions
 *   V8:  Deterministic seals across two runs; wall-clock excluded
 *   V9:  Fail-closed verifier self-verifies and rejects tamper probes
 *   V10: Honesty boundaries
 *   V11: Static banned-term and TypeScript escape scan
 *   V12: Purely additive, zero frozen-path modification
 */
import { execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { runBlackwellReferenceSuite } from "../src/lib/production-execution/blackwell-reference-suite";
import { runM374CouplingEstimator } from "../src/lib/nonlinear-compute-dynamics/m374-cpu-live-coupling-estimator";
import { runM375CounterfactualRanker } from "../src/lib/nonlinear-compute-dynamics/m375-nonlinear-counterfactual-ranker";
import { runM376ResidualVerifier } from "../src/lib/nonlinear-compute-dynamics/m376-cpu-live-residual-verifier";
import {
  HONESTY_FOOTER,
  preExecutionSealBody,
  runM394PreExecutionPredictor,
  sha256Json,
  stableStringify,
  verifyM394PredictorManifest,
} from "../src/lib/nonlinear-foundry/m394-pre-execution-benchmark-predictor";

const ROOT = join(__dirname, "..");
const NEW_FILES = [
  "src/lib/nonlinear-foundry/m394-pre-execution-benchmark-predictor.ts",
  "scripts/check-m394-pre-execution-benchmark-predictor.ts",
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
  const first = runM394PreExecutionPredictor();
  const second = runM394PreExecutionPredictor();
  type M = Record<string, unknown>;

  // V1
  {
    const s = first.sources;
    const ok = s.m254SuiteManifestSha256 === runBlackwellReferenceSuite().suiteManifestSha256 &&
      s.m374CouplingManifestSha256 === runM374CouplingEstimator().m374CouplingManifestSha256 &&
      s.m375RankerManifestSha256 === runM375CounterfactualRanker().m375RankerManifestSha256 &&
      s.m376VerifierManifestSha256 === runM376ResidualVerifier().m376VerifierManifestSha256;
    check("V1", ok, "m254=" + s.m254SuiteManifestSha256.slice(0, 12) + " m374=" + s.m374CouplingManifestSha256.slice(0, 12) + " m375=" + s.m375RankerManifestSha256.slice(0, 12) + " m376=" + s.m376VerifierManifestSha256.slice(0, 12));
  }

  // V2
  {
    const expected = ["1_CALIBRATION_CPU_LIVE", "2_PREDICT_CANDIDATES_BEFORE_EXECUTION", "3_SEAL_PRE_EXECUTION_PREDICTIONS", "4_EXECUTE_CANDIDATES_CPU_LIVE"];
    const live = first.excludedWallClockTelemetry.filter((t) => t.phase === "CANDIDATE_EXECUTION");
    const cal = first.excludedWallClockTelemetry.filter((t) => t.phase === "CALIBRATION");
    const ok = stableStringify(first.executionTrace) === stableStringify(expected) && first.calibration.candidateIdsInCalibration.length === 0 &&
      first.calibration.calibrationProbeCount === 24 && cal.length === 24 && live.length === first.candidateCount &&
      first.excludedWallClockTelemetry.every((t) => t.executionMs > 0);
    check("V2", ok, "trace=" + first.executionTrace.join(" -> ") + " calibrationProbes=" + String(first.calibration.calibrationProbeCount) + " candidatesInCalibration=" + String(first.calibration.candidateIdsInCalibration.length) + " candidates=" + String(first.candidateCount));
  }

  // V3
  {
    const ok = first.predictions.every((p) =>
      Math.abs(p.nonlinearPredictedUnits - p.nonlinearPredictedCostRatio * p.deterministicBaselineUnits) < 1e-3 * p.deterministicBaselineUnits &&
      Math.abs(p.linearPredictedUnits - p.linearPredictedCostRatio * p.deterministicBaselineUnits) < 1e-3 * p.deterministicBaselineUnits &&
      Math.abs(p.nonlinearPredictedValue - p.deterministicBaselineUnits / p.nonlinearPredictedUnits) < 1e-6 * (p.deterministicBaselineUnits / p.nonlinearPredictedUnits) &&
      p.verifiedUsefulComputationCreditedBeforeExecution === 0);
    check("V3", ok, "units/value identities hold=" + String(ok) + " zeroPreExecutionCredit=" + String(first.predictions.every((p) => p.verifiedUsefulComputationCreditedBeforeExecution === 0)));
  }

  // V4
  {
    const seal = sha256Json(preExecutionSealBody({ sources: first.sources, calibration: first.calibration, predictions: first.predictions, predictedRankings: first.predictedRankings }));
    const alteredLive = clone(first) as unknown as M;
    ((alteredLive.liveResults as M[])[0]).liveCostRatio = 0.5;
    const liveSeal = sha256Json(preExecutionSealBody({ sources: alteredLive.sources, calibration: alteredLive.calibration, predictions: alteredLive.predictions, predictedRankings: alteredLive.predictedRankings }));
    const alteredPred = clone(first) as unknown as M;
    ((alteredPred.predictions as M[])[0]).nonlinearPredictedCostRatio = 0.5;
    const predSeal = sha256Json(preExecutionSealBody({ sources: alteredPred.sources, calibration: alteredPred.calibration, predictions: alteredPred.predictions, predictedRankings: alteredPred.predictedRankings }));
    const ok = seal === first.preExecutionSealSha256 && liveSeal === seal && predSeal !== seal;
    check("V4", ok, "preExecutionSealSha256=" + first.preExecutionSealSha256 + " unchangedByLiveResultChange=" + String(liveSeal === seal) + " brokenByPredictionChange=" + String(predSeal !== seal));
  }

  // V5
  check("V5", first.liveResults.length === first.candidateCount && first.liveResults.every((r) => r.exactnessVerified && r.outputSha256 === r.baselineOutputSha256 && r.substrate === "CPU_LIVE"), "exact=" + String(first.liveResults.filter((r) => r.exactnessVerified).length) + "/" + String(first.candidateCount));

  // V6
  {
    const ids = new Set(first.predictions.map((p) => p.candidateId));
    const perm = (r: readonly string[]): boolean => r.length === ids.size && new Set(r).size === ids.size && r.every((x) => ids.has(x));
    const byNl = [...first.predictions].sort((a, b) => b.nonlinearPredictedValue - a.nonlinearPredictedValue || (a.candidateId < b.candidateId ? -1 : 1)).map((p) => p.candidateId);
    const ok = perm(first.predictedRankings.linear) && perm(first.predictedRankings.nonlinear) && perm(first.liveRanking) && stableStringify(byNl) === stableStringify(first.predictedRankings.nonlinear);
    check("V6", ok, "nonlinearTop=" + first.predictedRankings.nonlinear[0] + " linearTop=" + first.predictedRankings.linear[0] + " liveTop=" + first.liveRanking[0]);
  }

  // V7
  {
    const a = first.postExecutionAudit;
    const floored = first.predictions.filter((p) => p.linearPredictionFloored).map((p) => p.candidateId);
    const top1Nl = first.predictedRankings.nonlinear[0] === first.liveRanking[0];
    const top1Lin = first.predictedRankings.linear[0] === first.liveRanking[0];
    check("V7", Number.isFinite(a.linearPredictionRmse) && Number.isFinite(a.nonlinearPredictionRmse) && a.nonlinearPredictionCloserThanLinear === (a.nonlinearPredictionRmse < a.linearPredictionRmse),
      "linearPredictionRmse=" + String(a.linearPredictionRmse) + " nonlinearPredictionRmse=" + String(a.nonlinearPredictionRmse) + " nonlinearCloser=" + String(a.nonlinearPredictionCloserThanLinear) + " linearFlooredPredictions=" + String(floored.length) + "[" + floored.join(",") + "] top1HitNonlinear=" + String(top1Nl) + " top1HitLinear=" + String(top1Lin));
  }

  // V8
  {
    const same = first.m394PredictorManifestSha256 === second.m394PredictorManifestSha256 && first.preExecutionSealSha256 === second.preExecutionSealSha256;
    const text = JSON.stringify({ ...first, excludedWallClockTelemetry: undefined });
    check("V8", same && !text.includes("executionMs"), "m394PredictorManifestSha256=" + first.m394PredictorManifestSha256 + " / " + second.m394PredictorManifestSha256 + " wallClockAbsent=" + String(!text.includes("executionMs")));
  }

  // V9
  {
    const self = verifyM394PredictorManifest(first);
    const resealLive = (s: M): void => {
      const rest = { ...s };
      delete rest.recordSha256;
      s.recordSha256 = sha256Json(rest);
    };
    const probes: { name: string; mutate: (m: M) => void }[] = [
      { name: "prediction-tamper", mutate: (m) => { (m.predictions as M[])[3].nonlinearPredictedCostRatio = 0.01; } },
      { name: "predicted-units-tamper", mutate: (m) => { (m.predictions as M[])[2].linearPredictedUnits = 1; } },
      { name: "ranking-swap", mutate: (m) => { const r = (m.predictedRankings as M).nonlinear as string[]; [r[0], r[1]] = [r[1], r[0]]; } },
      { name: "seal-tamper", mutate: (m) => { m.preExecutionSealSha256 = "c".repeat(64); } },
      { name: "trace-reorder", mutate: (m) => { const t = m.executionTrace as string[]; [t[2], t[3]] = [t[3], t[2]]; } },
      { name: "candidate-in-calibration", mutate: (m) => { (m.calibration as M).candidateIdsInCalibration = [first.predictions[0].candidateId]; } },
      { name: "coefficient-tamper", mutate: (m) => { ((m.calibration as M).nonlinearCoefficients as number[])[2] += 0.1; } },
      { name: "pre-execution-credit", mutate: (m) => { (m.predictions as M[])[1].verifiedUsefulComputationCreditedBeforeExecution = 1; } },
      { name: "live-output-tamper", mutate: (m) => { const s = (m.liveResults as M[])[4]; s.outputSha256 = "0".repeat(64); resealLive(s); } },
      { name: "live-record-seal", mutate: (m) => { (m.liveResults as M[])[5].recordSha256 = "1".repeat(64); } },
      { name: "live-dropped", mutate: (m) => { (m.liveResults as unknown[]).pop(); } },
      { name: "substrate-gpu", mutate: (m) => { m.substrate = "GPU_LIVE"; } },
      { name: "override-cpu-gate", mutate: (m) => { (m.virtualSiliconEvidence as M).canOverrideCpuGate = true; } },
      { name: "savings-claimed", mutate: (m) => { (m.commercialPosture as M).claimedAchievedSavings = true; } },
      { name: "fabricated-hardware", mutate: (m) => { (m.hardwarePosture as M).fabricatedHardwareNumbers = true; } },
      { name: "manifest-seal-tamper", mutate: (m) => { m.m394PredictorManifestSha256 = "b".repeat(64); } },
    ];
    let rejected = 0;
    const missed: string[] = [];
    for (const p of probes) {
      const m = clone(first) as unknown as M;
      p.mutate(m);
      if (!verifyM394PredictorManifest(m).ok) rejected += 1;
      else missed.push(p.name);
    }
    check("V9", self.ok && rejected === probes.length, "selfVerify=" + String(self.ok) + (self.ok ? "" : " reasons=" + self.reasons.join(";")) + " tamperRejected=" + String(rejected) + "/" + String(probes.length) + (missed.length ? " missed=" + missed.join(",") : ""));
  }

  // V10
  {
    const ok = first.virtualSiliconEvidence.mode === "SIMULATION_ONLY" && first.virtualSiliconEvidence.canOverrideCpuGate === false &&
      first.commercialPosture.customerSavingsStatus === "UNMEASURED_UNTIL_CUSTOMER_RUN" && first.commercialPosture.acquisitionGate === "LOCKED (0 of 5)" &&
      first.hardwarePosture.fabricatedHardwareNumbers === false && first.honestyFooter === HONESTY_FOOTER;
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

  console.log("M394 preExecutionSealSha256=" + first.preExecutionSealSha256);
  console.log("M394 m394PredictorManifestSha256=" + first.m394PredictorManifestSha256);
  console.log("M394 RESULT: " + String(passed) + "/" + String(passed + failed) + " PASS");
  if (failed > 0) process.exit(1);
}

main();
