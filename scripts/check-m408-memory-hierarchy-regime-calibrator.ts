/**
 * M408 verification suite (V1-V12): regime-aware memory-hierarchy knee calibrator.
 *
 *   V1:  Live M393 source seal recomputed; M393 memory-hierarchy non-win reproduced (N1 0.0728 vs L1 0.0345)
 *   V2:  Real host CPU execution of every memory-hierarchy probe (execution time > 0)
 *   V3:  M254 anchors: strided baseline and blocked structured endpoints matched
 *   V4:  Exact SHA-256 agreement for every memory-hierarchy probe
 *   V5:  Split hygiene: held-out rows are interior, disjoint from training rows, never used for fitting / lambda / regime
 *   V6:  Held-out RMSE recomputed from rows matches every model summary
 *   V7:  Held-out memory-hierarchy RMSE reported honestly: regime-aware candidate vs M393 linear / nonlinear
 *   V8:  Deterministic manifest seal across two runs; wall-clock excluded
 *   V9:  Fail-closed verifier self-verifies and rejects tamper probes
 *   V10: Honesty boundaries (SIMULATION_ONLY, canOverrideCpuGate false, black energy virtual material, no ceiling)
 *   V11: Static banned-term and TypeScript escape scan
 *   V12: Purely additive, zero frozen-path modification
 */
import { execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import {
  M408_HONESTY_FOOTER,
  M408_MODEL_IDS,
  runM408MemoryHierarchyRegimeCalibrator,
  sha256Json,
  verifyM408Manifest,
} from "../src/lib/virtual-gpu-trajectory/m408-memory-hierarchy-regime-calibrator";
import { runM393InteriorEstimator } from "../src/lib/nonlinear-foundry/m393-interior-calibrated-nonlinear-estimator";

const ROOT = join(__dirname, "..");
const NEW_FILES = [
  "src/lib/virtual-gpu-trajectory/m408-memory-hierarchy-regime-calibrator.ts",
  "scripts/check-m408-memory-hierarchy-regime-calibrator.ts",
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
function rmse(e: readonly number[]): number {
  return Math.sqrt(e.reduce((s, v) => s + v * v, 0) / e.length);
}

function main(): void {
  const first = runM408MemoryHierarchyRegimeCalibrator();
  const second = runM408MemoryHierarchyRegimeCalibrator();
  const m393 = runM393InteriorEstimator();

  // V1
  {
    const s = first.sources;
    const l1 = m393.models.find((m) => m.modelId === "L1_TRAIN_SPLIT_LINEAR");
    const n1 = m393.models.find((m) => m.modelId === "N1_INTERIOR_NONLINEAR_BLACK_ENERGY");
    const ok = s.m393EstimatorManifestSha256 === m393.m393EstimatorManifestSha256 &&
      l1 !== undefined && n1 !== undefined &&
      s.m393MemoryHeldOutLinearRmse === l1.heldOutRmseByClass["memory-hierarchy"] &&
      s.m393MemoryHeldOutNonlinearRmse === n1.heldOutRmseByClass["memory-hierarchy"] &&
      s.m393MemoryNonlinearBeatLinear === false;
    check("V1", ok, "m393=" + s.m393EstimatorManifestSha256.slice(0, 12) + " memory L1=" + String(s.m393MemoryHeldOutLinearRmse) + " N1=" + String(s.m393MemoryHeldOutNonlinearRmse) + " m393MemoryNonlinearBeatLinear=" + String(s.m393MemoryNonlinearBeatLinear));
  }

  // V2
  {
    const live = first.excludedWallClockTelemetry.length === first.rows.length && first.excludedWallClockTelemetry.every((t) => t.executionMs > 0);
    check("V2", live && first.rows.every((r) => r.substrate === "CPU_LIVE"), "rows=" + String(first.rows.length) + " train=" + String(first.trainingRowCount) + " heldOut=" + String(first.heldOutRowCount) + " liveTimed=" + String(first.excludedWallClockTelemetry.filter((t) => t.executionMs > 0).length));
  }

  // V3
  {
    const anchors = first.rows.filter((r) => r.m254AnchorMatched !== null);
    check("V3", anchors.length === 2 && anchors.every((r) => r.m254AnchorMatched === true) && first.allM254AnchorsMatched, "anchorsMatched=" + String(anchors.filter((r) => r.m254AnchorMatched === true).length) + "/" + String(anchors.length));
  }

  // V4
  check("V4", first.rows.every((r) => r.exactnessVerified && r.outputSha256 === r.baselineOutputSha256) && first.allExactnessVerified, "exact=" + String(first.rows.filter((r) => r.exactnessVerified).length) + "/" + String(first.rows.length));

  // V5
  {
    const held = first.rows.filter((r) => r.split === "HELD_OUT");
    const train = first.rows.filter((r) => r.split !== "HELD_OUT");
    const keys = new Set(train.map((r) => r.probeId));
    const disjoint = held.every((r) => !keys.has(r.probeId));
    const interior = held.every((r) => r.role === "INTERIOR_PROBE");
    const h = first.heldOut;
    check("V5", disjoint && interior && held.length === 4 && train.length === 5 && !h.heldOutUsedInFitting && !h.heldOutUsedInLambdaSelection && !h.heldOutUsedInRegimeClassification, "heldOut=" + String(held.length) + " train=" + String(train.length) + " disjoint=" + String(disjoint) + " interiorOnly=" + String(interior));
  }

  // V6
  {
    const held = first.rows.filter((r) => r.split === "HELD_OUT");
    const ok = M408_MODEL_IDS.every((id) => {
      const m = first.models.find((x) => x.modelId === id);
      return m !== undefined && Math.abs(rmse(held.map((r) => r.liveCostRatio - r.predictions[id])) - m.heldOutRmse) < 1e-9;
    });
    check("V6", ok && first.models.length === M408_MODEL_IDS.length, "held-out RMSE recomputation consistent=" + String(ok));
  }

  // V7
  {
    const h = first.heldOut;
    const beats = h.regimeAwareSelectedRmse < h.m393JointLinearRmse;
    const verdictOk = h.candidateBeatsM393JointLinear === beats && h.verdict === (beats ? "REGIME_AWARE_BEATS_M393_LINEAR_ON_HELD_OUT_MEMORY" : "REGIME_AWARE_DOES_NOT_BEAT_M393_LINEAR_ON_HELD_OUT_MEMORY");
    const detail = first.models.map((m) => m.modelId + " heldOutRmse=" + String(m.heldOutRmse) + " trainRmse=" + String(m.trainingRmse) + (m.ridgeLambda !== null ? " lambda=" + String(m.ridgeLambda) : "") + (m.looRmse !== null ? " looRmse=" + String(m.looRmse) : "")).join(" | ");
    check("V7", verdictOk, detail + " || regime=" + first.regime.classification + " selected=" + first.regime.selectedModelId + " verdict=" + h.verdict + " relativeReductionVsM393Linear=" + String(h.relativeReductionVsM393JointLinear));
  }

  // V8
  {
    const same = first.m408RegimeCalibratorManifestSha256 === second.m408RegimeCalibratorManifestSha256;
    const text = JSON.stringify({ ...first, excludedWallClockTelemetry: undefined });
    const absent = !text.includes("executionMs");
    check("V8", same && absent, "sealStable=" + String(same) + " wallClockAbsentFromSealedBody=" + String(absent) + " seal=" + first.m408RegimeCalibratorManifestSha256);
  }

  // V9
  {
    const self = verifyM408Manifest(first);
    type M = Record<string, unknown>;
    const resealRecord = (s: M): void => {
      const rest = { ...s };
      delete rest.recordSha256;
      s.recordSha256 = sha256Json(rest);
    };
    const heldIndex = (m: M): number => (m.rows as M[]).findIndex((p) => p.split === "HELD_OUT");
    const probes: { name: string; mutate: (m: M) => void }[] = [
      { name: "output-digest-tamper", mutate: (m) => { const s = (m.rows as M[])[2]; s.outputSha256 = "0".repeat(64); resealRecord(s); } },
      { name: "held-out-prediction-tamper", mutate: (m) => { const s = (m.rows as M[])[heldIndex(m)]; (s.predictions as M).REGIME_AWARE_SELECTED = 0; resealRecord(s); } },
      { name: "held-out-rmse-tamper", mutate: (m) => { ((m.models as M[]).find((x) => x.modelId === "REGIME_AWARE_SELECTED") as M).heldOutRmse = 0.5; } },
      { name: "verdict-flip", mutate: (m) => { (m.heldOut as M).candidateBeatsM393JointLinear = !(m.heldOut as M).candidateBeatsM393JointLinear; } },
      { name: "gap-closed-flip", mutate: (m) => { (m.heldOut as M).memoryGapClosedVsM393Linear = !(m.heldOut as M).memoryGapClosedVsM393Linear; } },
      { name: "held-out-leak-flag", mutate: (m) => { (m.heldOut as M).heldOutUsedInFitting = true; } },
      { name: "held-out-endpoint", mutate: (m) => { const s = (m.rows as M[])[heldIndex(m)]; s.role = "BASELINE"; resealRecord(s); } },
      { name: "record-seal-tamper", mutate: (m) => { (m.rows as M[])[1].recordSha256 = "1".repeat(64); } },
      { name: "regime-flip", mutate: (m) => { (m.regime as M).classification = (m.regime as M).classification === "LINEAR_REGIME" ? "KNEE_REGIME" : "LINEAR_REGIME"; } },
      { name: "row-dropped", mutate: (m) => { (m.rows as unknown[]).pop(); } },
      { name: "substrate-gpu", mutate: (m) => { m.substrate = "GPU_LIVE"; } },
      { name: "override-cpu-gate", mutate: (m) => { (m.virtualSiliconEvidence as M).canOverrideCpuGate = true; } },
      { name: "external-ceiling", mutate: (m) => { (m.blackEnergyModel as M).noExternalCeilingAssumed = false; } },
      { name: "silicon-required", mutate: (m) => { (m.blackEnergyModel as M).physicalSiliconRequired = true; } },
      { name: "coefficient-tamper", mutate: (m) => { (((m.models as M[])[3].coefficients) as number[])[1] += 0.2; } },
      { name: "wall-clock-in-record", mutate: (m) => { const s = (m.rows as M[])[6]; s.executionMs = 4; resealRecord(s); } },
      { name: "savings-claimed", mutate: (m) => { (m.commercialPosture as M).claimedAchievedSavings = true; } },
      { name: "fabricated-hardware", mutate: (m) => { (m.hardwarePosture as M).fabricatedHardwareNumbers = true; } },
      { name: "manifest-seal-tamper", mutate: (m) => { m.m408RegimeCalibratorManifestSha256 = "b".repeat(64); } },
    ];
    let rejected = 0;
    const missed: string[] = [];
    for (const p of probes) {
      const m = clone(first) as unknown as M;
      p.mutate(m);
      if (!verifyM408Manifest(m).ok) rejected += 1;
      else missed.push(p.name);
    }
    check("V9", self.ok && rejected === probes.length, "selfVerify=" + String(self.ok) + (self.ok ? "" : " reasons=" + self.reasons.join(";")) + " tamperRejected=" + String(rejected) + "/" + String(probes.length) + (missed.length ? " missed=" + missed.join(",") : ""));
  }

  // V10
  {
    const ok = first.virtualSiliconEvidence.mode === "SIMULATION_ONLY" && first.virtualSiliconEvidence.canOverrideCpuGate === false &&
      first.commercialPosture.customerSavingsStatus === "UNMEASURED_UNTIL_CUSTOMER_RUN" && first.commercialPosture.acquisitionGate === "LOCKED (0 of 5)" &&
      first.hardwarePosture.fabricatedHardwareNumbers === false && first.blackEnergyModel.virtualMaterialModel === true && first.blackEnergyModel.noExternalCeilingAssumed === true &&
      first.blackEnergyModel.physicalSiliconRequired === false && first.honestyFooter === M408_HONESTY_FOOTER;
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

  console.log("M408 m408RegimeCalibratorManifestSha256=" + first.m408RegimeCalibratorManifestSha256);
  console.log("M408 RESULT: " + String(passed) + "/" + String(passed + failed) + " PASS");
  if (failed > 0) process.exit(1);
}

main();
