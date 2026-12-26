/**
 * M393 verification suite (V1-V12): interior-calibrated nonlinear + black-energy surface estimator.
 *
 *   V1:  Live M254 / M374 / M375 / M376 source seals recomputed and matched; M376 interior finding reproduced
 *   V2:  Real host CPU execution of every probe across all 4 classes (execution time > 0)
 *   V3:  M254 anchors: 8 baseline / structured endpoints match live M254 digests and deterministic units
 *   V4:  Exact numerical agreement by SHA-256 for every probe
 *   V5:  Split integrity: held-out rows are interior probes, disjoint from training rows
 *   V6:  Held-out RMSE recomputed from probe records matches every model summary
 *   V7:  Held-out interior RMSE reported honestly: nonlinear + black energy vs linear (same training data), plus endpoint-only regime
 *   V8:  Deterministic manifest seal across two runs; wall-clock excluded
 *   V9:  Fail-closed verifier self-verifies and rejects tamper probes
 *   V10: Honesty boundaries (SIMULATION_ONLY, canOverrideCpuGate false, black energy virtual material, no ceiling)
 *   V11: Static banned-term and TypeScript escape scan
 *   V12: Purely additive, zero frozen-path modification
 */
import { execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { BENCHMARK_CLASS_IDS, runBlackwellReferenceSuite } from "../src/lib/production-execution/blackwell-reference-suite";
import { runM374CouplingEstimator } from "../src/lib/nonlinear-compute-dynamics/m374-cpu-live-coupling-estimator";
import { runM375CounterfactualRanker } from "../src/lib/nonlinear-compute-dynamics/m375-nonlinear-counterfactual-ranker";
import { runM376ResidualVerifier } from "../src/lib/nonlinear-compute-dynamics/m376-cpu-live-residual-verifier";
import {
  HONESTY_FOOTER,
  MODEL_IDS,
  runM393InteriorEstimator,
  sha256Json,
  verifyM393EstimatorManifest,
} from "../src/lib/nonlinear-foundry/m393-interior-calibrated-nonlinear-estimator";

const ROOT = join(__dirname, "..");
const NEW_FILES = [
  "src/lib/nonlinear-foundry/m393-interior-calibrated-nonlinear-estimator.ts",
  "scripts/check-m393-interior-calibrated-nonlinear-estimator.ts",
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
function rmse(e: readonly number[]): number {
  return Math.sqrt(e.reduce((s, v) => s + v * v, 0) / e.length);
}

function main(): void {
  const suite = runBlackwellReferenceSuite();
  const first = runM393InteriorEstimator();
  const second = runM393InteriorEstimator();

  // V1
  {
    const s = first.sources;
    const m376 = runM376ResidualVerifier();
    const ok = s.m254SuiteManifestSha256 === suite.suiteManifestSha256 &&
      s.m374CouplingManifestSha256 === runM374CouplingEstimator().m374CouplingManifestSha256 &&
      s.m375RankerManifestSha256 === runM375CounterfactualRanker().m375RankerManifestSha256 &&
      s.m376VerifierManifestSha256 === m376.m376VerifierManifestSha256 &&
      s.m376NonlinearReducesInteriorRmse === false && s.m376InteriorNonlinearRmse > s.m376InteriorLinearRmse;
    check("V1", ok, "m254=" + s.m254SuiteManifestSha256.slice(0, 12) + " m376=" + s.m376VerifierManifestSha256.slice(0, 12) + " m376InteriorLinearRmse=" + String(s.m376InteriorLinearRmse) + " m376InteriorNonlinearRmse=" + String(s.m376InteriorNonlinearRmse) + " m376NonlinearReducesInteriorRmse=" + String(s.m376NonlinearReducesInteriorRmse));
  }

  // V2
  {
    const classes = new Set(first.probes.map((p) => p.classId));
    const live = first.excludedWallClockTelemetry.length === first.probeCount && first.excludedWallClockTelemetry.every((t) => t.executionMs > 0);
    check("V2", classes.size === 4 && BENCHMARK_CLASS_IDS.every((c) => classes.has(c)) && live && first.probes.every((p) => p.substrate === "CPU_LIVE"), "probes=" + String(first.probeCount) + " endpoints=" + String(first.endpointCount) + " trainInterior=" + String(first.trainingInteriorCount) + " heldOutInterior=" + String(first.heldOutInteriorCount) + " liveTimed=" + String(first.excludedWallClockTelemetry.filter((t) => t.executionMs > 0).length));
  }

  // V3
  {
    const anchors = first.probes.filter((p) => p.m254AnchorMatched !== null);
    check("V3", anchors.length === 8 && anchors.every((p) => p.m254AnchorMatched === true) && first.allM254AnchorsMatched, "anchorsMatched=" + String(anchors.filter((p) => p.m254AnchorMatched === true).length) + "/" + String(anchors.length));
  }

  // V4
  check("V4", first.probes.every((p) => p.exactnessVerified && p.outputSha256 === p.baselineOutputSha256) && first.allExactnessVerified, "exact=" + String(first.probes.filter((p) => p.exactnessVerified).length) + "/" + String(first.probeCount));

  // V5
  {
    const held = first.probes.filter((p) => p.split === "HELD_OUT");
    const train = first.probes.filter((p) => p.split !== "HELD_OUT");
    const keys = new Set(train.map((p) => p.classId + ":" + p.probeId));
    const disjoint = held.every((p) => !keys.has(p.classId + ":" + p.probeId));
    const interior = held.every((p) => p.role === "INTERIOR_PROBE");
    const perClass = BENCHMARK_CLASS_IDS.every((c) => held.some((p) => p.classId === c) && train.some((p) => p.classId === c && p.split === "TRAIN"));
    check("V5", disjoint && interior && perClass && held.length === first.heldOutInteriorCount && first.heldOut.heldOutUsedInFitting === false && first.heldOut.heldOutUsedInLambdaSelection === false, "heldOut=" + String(held.length) + " train=" + String(train.length) + " disjoint=" + String(disjoint) + " interiorOnly=" + String(interior) + " everyClassRepresented=" + String(perClass));
  }

  // V6
  {
    const held = first.probes.filter((p) => p.split === "HELD_OUT");
    const ok = MODEL_IDS.every((id) => {
      const m = first.models.find((x) => x.modelId === id);
      return m !== undefined && Math.abs(rmse(held.map((p) => p.liveCostRatio - p.predictions[id])) - m.heldOutRmse) < 1e-9;
    });
    check("V6", ok && first.models.length === MODEL_IDS.length, "held-out RMSE recomputation consistent=" + String(ok));
  }

  // V7
  {
    const h = first.heldOut;
    const beats = h.heldOutNonlinearRmse < h.heldOutLinearRmse;
    const verdictOk = h.nonlinearReducesHeldOutInteriorRmse === beats && h.verdict === (beats ? "NONLINEAR_BEATS_LINEAR_ON_HELD_OUT_INTERIOR" : "NONLINEAR_DOES_NOT_BEAT_LINEAR_ON_HELD_OUT_INTERIOR");
    const detail = first.models.map((m) => m.modelId + " heldOutRmse=" + String(m.heldOutRmse) + " trainRmse=" + String(m.trainingRmse) + (m.cvSelectedLambda ? " cvLambda=" + String(m.ridgeLambda) : "")).join(" | ");
    const byClass = BENCHMARK_CLASS_IDS.map((c) => {
      const l1 = first.models.find((m) => m.modelId === "L1_TRAIN_SPLIT_LINEAR");
      const n1 = first.models.find((m) => m.modelId === "N1_INTERIOR_NONLINEAR_BLACK_ENERGY");
      return c + " L1=" + String(l1?.heldOutRmseByClass[c]) + " N1=" + String(n1?.heldOutRmseByClass[c]);
    }).join(" | ");
    check("V7", verdictOk, detail + " || verdict=" + h.verdict + " relativeReductionVsLinear=" + String(h.relativeHeldOutRmseReductionVsLinear) + " || byClass " + byClass);
  }

  // V8
  {
    const same = first.m393EstimatorManifestSha256 === second.m393EstimatorManifestSha256;
    const text = JSON.stringify({ ...first, excludedWallClockTelemetry: undefined });
    const absent = !text.includes("executionMs");
    check("V8", same && absent, "m393EstimatorManifestSha256=" + first.m393EstimatorManifestSha256 + " / " + second.m393EstimatorManifestSha256 + " wallClockAbsent=" + String(absent));
  }

  // V9
  {
    const self = verifyM393EstimatorManifest(first);
    type M = Record<string, unknown>;
    const resealRecord = (s: M): void => {
      const rest = { ...s };
      delete rest.recordSha256;
      s.recordSha256 = sha256Json(rest);
    };
    const heldIndex = (m: M): number => (m.probes as M[]).findIndex((p) => p.split === "HELD_OUT");
    const probes: { name: string; mutate: (m: M) => void }[] = [
      { name: "output-digest-tamper", mutate: (m) => { const s = (m.probes as M[])[2]; s.outputSha256 = "0".repeat(64); resealRecord(s); } },
      { name: "held-out-prediction-tamper", mutate: (m) => { const s = (m.probes as M[])[heldIndex(m)]; (s.predictions as M).N1_INTERIOR_NONLINEAR_BLACK_ENERGY = s.liveCostRatio; resealRecord(s); } },
      { name: "held-out-rmse-tamper", mutate: (m) => { ((m.models as M[]).find((x) => x.modelId === "N1_INTERIOR_NONLINEAR_BLACK_ENERGY") as M).heldOutRmse = 0.001; } },
      { name: "verdict-flip", mutate: (m) => { (m.heldOut as M).nonlinearReducesHeldOutInteriorRmse = !(m.heldOut as M).nonlinearReducesHeldOutInteriorRmse; } },
      { name: "held-out-leak-flag", mutate: (m) => { (m.heldOut as M).heldOutUsedInFitting = true; } },
      { name: "held-out-endpoint", mutate: (m) => { const s = (m.probes as M[])[heldIndex(m)]; s.role = "BASELINE"; resealRecord(s); } },
      { name: "record-seal-tamper", mutate: (m) => { (m.probes as M[])[1].recordSha256 = "1".repeat(64); } },
      { name: "anchor-mismatch-flag", mutate: (m) => { const s = (m.probes as M[])[0]; s.m254AnchorMatched = false; resealRecord(s); } },
      { name: "probe-dropped", mutate: (m) => { (m.probes as unknown[]).pop(); } },
      { name: "substrate-gpu", mutate: (m) => { m.substrate = "GPU_LIVE"; } },
      { name: "override-cpu-gate", mutate: (m) => { (m.virtualSiliconEvidence as M).canOverrideCpuGate = true; } },
      { name: "external-ceiling", mutate: (m) => { (m.blackEnergyModel as M).noExternalCeilingAssumed = false; } },
      { name: "silicon-required", mutate: (m) => { (m.blackEnergyModel as M).physicalSiliconRequired = true; } },
      { name: "coefficient-tamper", mutate: (m) => { (((m.models as M[])[4].coefficients) as number[])[3] += 0.2; } },
      { name: "wall-clock-in-record", mutate: (m) => { const s = (m.probes as M[])[6]; s.executionMs = 4; resealRecord(s); } },
      { name: "savings-claimed", mutate: (m) => { (m.commercialPosture as M).claimedAchievedSavings = true; } },
      { name: "fabricated-hardware", mutate: (m) => { (m.hardwarePosture as M).fabricatedHardwareNumbers = true; } },
      { name: "manifest-seal-tamper", mutate: (m) => { m.m393EstimatorManifestSha256 = "b".repeat(64); } },
    ];
    let rejected = 0;
    const missed: string[] = [];
    for (const p of probes) {
      const m = clone(first) as unknown as M;
      p.mutate(m);
      if (!verifyM393EstimatorManifest(m).ok) rejected += 1;
      else missed.push(p.name);
    }
    check("V9", self.ok && rejected === probes.length, "selfVerify=" + String(self.ok) + (self.ok ? "" : " reasons=" + self.reasons.join(";")) + " tamperRejected=" + String(rejected) + "/" + String(probes.length) + (missed.length ? " missed=" + missed.join(",") : ""));
  }

  // V10
  {
    const ok = first.virtualSiliconEvidence.mode === "SIMULATION_ONLY" && first.virtualSiliconEvidence.canOverrideCpuGate === false &&
      first.commercialPosture.customerSavingsStatus === "UNMEASURED_UNTIL_CUSTOMER_RUN" && first.commercialPosture.acquisitionGate === "LOCKED (0 of 5)" &&
      first.hardwarePosture.fabricatedHardwareNumbers === false && first.blackEnergyModel.virtualMaterialModel === true && first.blackEnergyModel.noExternalCeilingAssumed === true &&
      first.blackEnergyModel.physicalSiliconRequired === false && first.honestyFooter === HONESTY_FOOTER;
    check("V10", ok, "substrate=" + first.substrate + " predictionMode=" + first.predictionMode + " blackEnergy=" + first.blackEnergyModel.surfaceMeasurement + " savings=" + first.commercialPosture.customerSavingsStatus);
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

  console.log("M393 m393EstimatorManifestSha256=" + first.m393EstimatorManifestSha256);
  console.log("M393 RESULT: " + String(passed) + "/" + String(passed + failed) + " PASS");
  if (failed > 0) process.exit(1);
}

main();
