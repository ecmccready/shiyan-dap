/**
 * M434 verification suite (V1-V12): three-way held-out CPU_LIVE cost-accuracy benchmark.
 *
 *   V1:  Live M254 / M393 source seals and live-imported M395 / M396 / M397 contracts matched
 *   V2:  Real host CPU execution of the M393 probes (wall-clock telemetry > 0)
 *   V3:  Exactly 20 strictly held-out interior probes scored; held-out never used in calibration
 *   V4:  Every held-out probe exact by SHA-256
 *   V5:  Held-out RMSE recomputed from rows matches per-class and overall summaries for all 3 models
 *   V6:  Pure linear and global nonlinear comparators equal the live M393 L1 / N1 held-out predictions
 *   V7:  Promotion rule enforced: PROMOTED only where equivalent-linear strictly beats both baselines
 *   V8:  Deterministic manifest seal across two runs; wall-clock excluded
 *   V9:  Fail-closed verifier self-verifies and rejects tamper probes (including false promotion)
 *   V10: Honesty boundaries (SIMULATION_ONLY, canOverrideCpuGate false)
 *   V11: Static banned-term and TypeScript escape scan
 *   V12: Purely additive, zero frozen-path modification
 */
import { execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { runBlackwellReferenceSuite } from "../src/lib/production-execution/blackwell-reference-suite";
import { runM393InteriorEstimator } from "../src/lib/nonlinear-foundry/m393-interior-calibrated-nonlinear-estimator";
import { M395_CONTRACT, M395_MILESTONE } from "../src/lib/nonlinear-foundry/m395-workspace-a-strategy-selector";
import { M396_CONTRACT, M396_MILESTONE } from "../src/lib/nonlinear-foundry/m396-workbench-b-live-validator";
import { M397_CONTRACT, M397_MILESTONE } from "../src/lib/nonlinear-foundry/m397-predicted-vs-actual-rank-comparator";
import {
  promotionOf,
  runM434ThreeWayAccuracyBenchmark,
  verifyM434BenchmarkManifest,
} from "../src/lib/equivalent-linear-material/m434-three-way-accuracy-benchmark";

const ROOT = join(__dirname, "..");
const NEW_FILES = [
  "src/lib/equivalent-linear-material/m434-three-way-accuracy-benchmark.ts",
  "scripts/check-m434-three-way-accuracy-benchmark.ts",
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
  const first = runM434ThreeWayAccuracyBenchmark();
  const second = runM434ThreeWayAccuracyBenchmark();
  const m393 = runM393InteriorEstimator();
  const held = m393.probes.filter((p) => p.split === "HELD_OUT");

  // V1
  {
    const s = first.sources;
    const ok = s.m254SuiteManifestSha256 === runBlackwellReferenceSuite().suiteManifestSha256 &&
      s.m393EstimatorManifestSha256 === m393.m393EstimatorManifestSha256 &&
      s.m395Contract === M395_CONTRACT && M395_MILESTONE === "M395" &&
      s.m396Contract === M396_CONTRACT && M396_MILESTONE === "M396" &&
      s.m397Contract === M397_CONTRACT && M397_MILESTONE === "M397";
    check("V1", ok, "M254 / M393 source seals matched; M395 / M396 / M397 live-imported contracts matched");
  }

  // V2
  {
    const probeTel = first.excludedWallClockTelemetry.filter((t) => t.source.startsWith("M393:"));
    const ok = probeTel.length === m393.probes.length && probeTel.every((t) => t.executionMs > 0 && t.includedInDigest === false);
    check("V2", ok, "host CPU probe executions with telemetry " + String(probeTel.length) + "/" + String(m393.probes.length));
  }

  // V3
  {
    const ok = first.heldOutProbeCount === 20 && first.rows.length === 20 && first.heldOutUsedInCalibration === false &&
      first.rows.every((r) => held.some((p) => p.classId === r.classId && p.probeId === r.probeId && p.split === "HELD_OUT"));
    check("V3", ok, "held-out rows=" + String(first.rows.length));
  }

  // V4
  {
    const ok = first.allExactnessVerified && held.every((p) => p.exactnessVerified && p.substrate === "CPU_LIVE");
    check("V4", ok, "held-out exact by SHA-256 " + String(held.filter((p) => p.exactnessVerified).length) + "/" + String(held.length));
  }

  // V5
  {
    let ok = true;
    for (const s of [...first.perClass, first.overall]) {
      const rows = s.scope === "OVERALL" ? first.rows : first.rows.filter((r) => r.classId === s.scope);
      if (Math.abs(rmse(rows.map((r) => r.equivalentLinearPredicted - r.liveCostRatio)) - s.equivalentLinearRmse) > 1e-9) ok = false;
      if (Math.abs(rmse(rows.map((r) => r.pureLinearPredicted - r.liveCostRatio)) - s.pureLinearRmse) > 1e-9) ok = false;
      if (Math.abs(rmse(rows.map((r) => r.globalNonlinearPredicted - r.liveCostRatio)) - s.globalNonlinearRmse) > 1e-9) ok = false;
    }
    check("V5", ok && first.perClass.length === 4, "RMSE summaries recomputed for " + String(first.perClass.length + 1) + " scopes");
  }

  // V6
  {
    const l1 = m393.models.find((x) => x.modelId === "L1_TRAIN_SPLIT_LINEAR");
    const n1 = m393.models.find((x) => x.modelId === "N1_INTERIOR_NONLINEAR_BLACK_ENERGY");
    const rowsMatch = first.rows.every((r) => {
      const p = held.find((q) => q.classId === r.classId && q.probeId === r.probeId);
      return p !== undefined && p.predictions.L1_TRAIN_SPLIT_LINEAR === r.pureLinearPredicted && p.predictions.N1_INTERIOR_NONLINEAR_BLACK_ENERGY === r.globalNonlinearPredicted && p.liveCostRatio === r.liveCostRatio;
    });
    const ok = l1 !== undefined && n1 !== undefined && rowsMatch &&
      Math.abs(l1.heldOutRmse - first.overall.pureLinearRmse) < 1e-9 && Math.abs(n1.heldOutRmse - first.overall.globalNonlinearRmse) < 1e-9;
    check("V6", ok, "L1 overall=" + String(l1?.heldOutRmse) + " N1 overall=" + String(n1?.heldOutRmse));
  }

  // V7
  {
    const scopes = [...first.perClass, first.overall];
    const ok = scopes.every((s) => s.promotion === promotionOf(s.equivalentLinearRmse, s.pureLinearRmse, s.globalNonlinearRmse)) &&
      first.promotedScopes.every((x) => scopes.find((s) => s.scope === x)?.promotion === "PROMOTED") &&
      first.notPromotedScopes.every((x) => scopes.find((s) => s.scope === x)?.promotion === "NOT_PROMOTED");
    check("V7", ok, scopes.map((s) => s.scope + ":EL=" + s.equivalentLinearRmse.toPrecision(6) + ",L1=" + s.pureLinearRmse.toPrecision(6) + ",N1=" + s.globalNonlinearRmse.toPrecision(6) + "=>" + s.promotion).join(" | "));
  }

  // V8
  {
    check("V8", first.m434BenchmarkManifestSha256 === second.m434BenchmarkManifestSha256, "manifest seal " + first.m434BenchmarkManifestSha256);
  }

  // V9
  {
    const self = verifyM434BenchmarkManifest(first);
    const probes: unknown[] = [];
    type Mut = { perClass: { promotion: string; equivalentLinearRmse: number }[]; overall: { promotion: string; equivalentLinearRmse: number }; rows: { equivalentLinearPredicted: number; liveCostRatio: number }[]; promotedScopes: string[]; virtualSiliconEvidence: { canOverrideCpuGate: boolean }; heldOutUsedInCalibration: boolean };
    const t1 = clone(first) as unknown as Mut;
    const np = t1.perClass.find((s) => s.promotion === "NOT_PROMOTED");
    if (np !== undefined) np.promotion = "PROMOTED"; else t1.overall.promotion = t1.overall.promotion === "PROMOTED" ? "NOT_PROMOTED" : "PROMOTED";
    probes.push(t1);
    const t2 = clone(first) as unknown as Mut;
    t2.overall.equivalentLinearRmse = 0;
    probes.push(t2);
    const t3 = clone(first) as unknown as Mut;
    t3.rows[0].equivalentLinearPredicted = t3.rows[0].liveCostRatio + 0.123;
    probes.push(t3);
    const t4 = clone(first) as unknown as Mut;
    t4.virtualSiliconEvidence.canOverrideCpuGate = true;
    probes.push(t4);
    const t5 = clone(first) as unknown as Mut;
    t5.heldOutUsedInCalibration = true;
    probes.push(t5);
    const t6 = clone(first) as unknown as Mut;
    t6.promotedScopes = [...t6.promotedScopes, "FABRICATED_SCOPE"];
    probes.push(t6);
    const t7 = clone(first) as unknown as Mut & { rows: unknown[] };
    t7.rows = t7.rows.slice(1);
    probes.push(t7);
    probes.push(null, "x", 3);
    const rejected = probes.filter((p) => !verifyM434BenchmarkManifest(p).ok).length;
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

  for (const s of [...first.perClass, first.overall]) {
    console.log("M434 " + s.scope + " EL=" + String(s.equivalentLinearRmse) + " L1=" + String(s.pureLinearRmse) + " N1=" + String(s.globalNonlinearRmse) + " " + s.promotion);
  }
  console.log("M434 m434BenchmarkManifestSha256=" + first.m434BenchmarkManifestSha256);
  console.log("M434 RESULT: " + String(passed) + "/" + String(passed + failed) + " PASS");
  if (failed > 0) process.exit(1);
}

main();
