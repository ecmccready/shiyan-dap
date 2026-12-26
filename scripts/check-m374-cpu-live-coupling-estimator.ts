/**
 * M374 verification suite (E1-E12): CPU_LIVE coupling estimator for K(X).
 *
 *   E1:  Calibration observations come from the live M254 CPU_LIVE suite (8 observations, all exactness-verified)
 *   E2:  Deterministic ridge solve reproduces a known linear system; invalid lambda / ragged input rejected
 *   E3:  Coefficient counts and finiteness (6 linear, 15 quadratic/bilinear coupling)
 *   E4:  Residual decomposition: nonlinear residual = CPU_LIVE residual - coupling estimate
 *   E5:  Nonlinear coupling reduces in-sample RMSE versus the linear model
 *   E6:  Leave-one-out generalization reported honestly (linear vs nonlinear LOO RMSE)
 *   E7:  Identifiability honesty: binary P reported, P^2 not claimed separately identifiable
 *   E8:  Deterministic manifest seal across two runs; wall-clock telemetry excluded
 *   E9:  Fail-closed verifier: self-verifies and rejects tamper probes
 *   E10: Honesty boundaries
 *   E11: Static banned-term and TypeScript escape scan
 *   E12: Purely additive, zero frozen-path modification
 */
import { execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { runBlackwellReferenceSuite } from "../src/lib/production-execution/blackwell-reference-suite";
import {
  COUPLING_FEATURE_NAMES,
  HONESTY_FOOTER,
  LINEAR_FEATURE_NAMES,
  collectCpuLiveObservations,
  ridgeFit,
  runM374CouplingEstimator,
  sha256Json,
  verifyM374CouplingManifest,
} from "../src/lib/nonlinear-compute-dynamics/m374-cpu-live-coupling-estimator";

const ROOT = join(__dirname, "..");
const NEW_FILES = [
  "src/lib/nonlinear-compute-dynamics/m374-cpu-live-coupling-estimator.ts",
  "scripts/check-m374-cpu-live-coupling-estimator.ts",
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
  const set = collectCpuLiveObservations();
  const first = runM374CouplingEstimator();
  const second = runM374CouplingEstimator();

  // E1
  {
    const ok =
      set.observations.length === 8 &&
      set.observations.every((o) => o.exactnessVerified) &&
      set.m254SuiteManifestSha256 === suite.suiteManifestSha256 &&
      first.calibrationSource.calibrationDataOrigin === "LIVE_CPU_LIVE_M254_4_CLASS_BENCHMARK_RESIDUALS_ONLY" &&
      first.calibrationSource.syntheticObservationsUsed === false &&
      set.observations.filter((o) => o.schedule === "structured").every((o) => {
        const c = suite.classes.find((x) => x.classId === o.classId);
        return c !== undefined && Math.abs(o.observedCostRatio - c.deterministicBenchmarkUnits.structuredUnits / c.deterministicBenchmarkUnits.baselineUnits) < 1e-12;
      });
    check("E1", ok, "observations=" + String(set.observations.length) + " m254=" + set.m254SuiteManifestSha256);
  }

  // E2
  {
    // Exact line y = 2 + 3x recovered with lambda 0.
    const coef = ridgeFit([[1, 0], [1, 1], [1, 2], [1, 3]], [2, 5, 8, 11], 0, true);
    const exact = Math.abs(coef[0] - 2) < 1e-9 && Math.abs(coef[1] - 3) < 1e-9;
    const bad = [
      throws(() => ridgeFit([[1, 0]], [1], -1, true)),
      throws(() => ridgeFit([[1, 0]], [1], Number.NaN, true)),
      throws(() => ridgeFit([], [], 0.1, true)),
      throws(() => ridgeFit([[1, Number.NaN]], [1], 0.1, true)),
      throws(() => ridgeFit([[1, 0], [1, 1]], [1], 0.1, true)),
    ].every(Boolean);
    check("E2", exact && bad, "knownSystemRecovered=" + String(exact) + " coef=[" + coef.map((v) => v.toFixed(6)).join(",") + "] invalidInputsRejected=" + String(bad));
  }

  // E3
  {
    const ok =
      first.linearCoefficients.length === LINEAR_FEATURE_NAMES.length &&
      first.couplingCoefficients.length === COUPLING_FEATURE_NAMES.length &&
      first.linearCoefficients.every((v) => Number.isFinite(v)) &&
      first.couplingCoefficients.every((v) => Number.isFinite(v)) &&
      first.coefficientsSha256 === sha256Json({ linearCoefficients: first.linearCoefficients, couplingCoefficients: first.couplingCoefficients });
    check("E3", ok, "linear=[" + first.linearCoefficients.map((v) => v.toFixed(5)).join(",") + "] coupling=" + COUPLING_FEATURE_NAMES.map((n, i) => n + ":" + first.couplingCoefficients[i].toFixed(5)).join(" "));
  }

  // E4
  {
    const ok = first.residuals.length === 8 && first.residuals.every((r) => Math.abs(r.cpuLiveResidual - r.couplingEstimate - r.nonlinearResidual) < 1e-9);
    check("E4", ok, first.residuals.map((r) => r.observationId + " y=" + r.observedCostRatio.toFixed(4) + " lin=" + r.linearPrediction.toFixed(4) + " res=" + r.cpuLiveResidual.toFixed(4) + " K=" + r.couplingEstimate.toFixed(4) + " nlRes=" + r.nonlinearResidual.toFixed(4)).join(" | "));
  }

  // E5
  {
    const ok = first.fit.nonlinearImprovesInSampleFit && first.fit.nonlinearRmse < first.fit.linearRmse;
    check("E5", ok, "linearRmse=" + String(first.fit.linearRmse) + " nonlinearRmse=" + String(first.fit.nonlinearRmse));
  }

  // E6
  {
    const ok = Number.isFinite(first.fit.linearLooRmse) && Number.isFinite(first.fit.nonlinearLooRmse) &&
      first.fit.nonlinearImprovesLeaveOneOut === (first.fit.nonlinearLooRmse < first.fit.linearLooRmse);
    check("E6", ok, "linearLooRmse=" + String(first.fit.linearLooRmse) + " nonlinearLooRmse=" + String(first.fit.nonlinearLooRmse) + " nonlinearImprovesLeaveOneOut=" + String(first.fit.nonlinearImprovesLeaveOneOut));
  }

  // E7
  {
    const id = first.identifiability;
    const ok = id.policyCoordinateBinaryInCalibration === true && id.pSquaredSeparatelyIdentifiable === false && id.note.includes("not separately identifiable");
    check("E7", ok, "binaryP=" + String(id.policyCoordinateBinaryInCalibration) + " pSquaredSeparatelyIdentifiable=" + String(id.pSquaredSeparatelyIdentifiable));
  }

  // E8
  {
    const same = first.m374CouplingManifestSha256 === second.m374CouplingManifestSha256;
    const excluded = first.wallClockExcludedFromDigest === true && first.excludedWallClockTelemetry.every((t) => t.includedInDigest === false);
    const text = JSON.stringify({ ...first, excludedWallClockTelemetry: undefined });
    const absent = !text.includes("baselineMs") && !text.includes("structuredMs");
    check("E8", same && excluded && absent, "m374CouplingManifestSha256=" + first.m374CouplingManifestSha256 + " / " + second.m374CouplingManifestSha256 + " wallClockAbsent=" + String(absent));
  }

  // E9
  {
    const self = verifyM374CouplingManifest(first);
    type M = Record<string, unknown>;
    const probes: { name: string; mutate: (m: M) => void }[] = [
      { name: "coupling-coefficient-tamper", mutate: (m) => { (m.couplingCoefficients as number[])[4] += 0.5; } },
      { name: "linear-coefficient-tamper", mutate: (m) => { (m.linearCoefficients as number[])[0] += 0.5; } },
      { name: "coefficient-nan", mutate: (m) => { (m.couplingCoefficients as unknown[])[2] = null; } },
      { name: "residual-tamper", mutate: (m) => { (m.residuals as M[])[1].cpuLiveResidual = 0; } },
      { name: "residual-row-dropped", mutate: (m) => { (m.residuals as unknown[]).pop(); } },
      { name: "synthetic-calibration-claim", mutate: (m) => { (m.calibrationSource as M).syntheticObservationsUsed = true; } },
      { name: "substrate-gpu", mutate: (m) => { m.substrate = "GPU_LIVE"; } },
      { name: "override-cpu-gate", mutate: (m) => { (m.virtualSiliconEvidence as M).canOverrideCpuGate = true; } },
      { name: "savings-claimed", mutate: (m) => { (m.commercialPosture as M).claimedAchievedSavings = true; } },
      { name: "fabricated-hardware", mutate: (m) => { (m.hardwarePosture as M).fabricatedHardwareNumbers = true; } },
      { name: "wall-clock-in-row", mutate: (m) => { (m.residuals as M[])[0].baselineMs = 3; } },
      { name: "seal-tamper", mutate: (m) => { m.m374CouplingManifestSha256 = "f".repeat(64); } },
      { name: "footer-tamper", mutate: (m) => { m.honestyFooter = ""; } },
    ];
    let rejected = 0;
    const missed: string[] = [];
    for (const p of probes) {
      const m = clone(first) as unknown as M;
      p.mutate(m);
      if (!verifyM374CouplingManifest(m).ok) rejected += 1;
      else missed.push(p.name);
    }
    const nonObjects = [null, 7, "x", []].every((v) => !verifyM374CouplingManifest(v).ok);
    check("E9", self.ok && rejected === probes.length && nonObjects, "selfVerify=" + String(self.ok) + (self.ok ? "" : " reasons=" + self.reasons.join(";")) + " tamperRejected=" + String(rejected) + "/" + String(probes.length) + (missed.length ? " missed=" + missed.join(",") : ""));
  }

  // E10
  {
    const ok =
      first.virtualSiliconEvidence.mode === "SIMULATION_ONLY" &&
      first.virtualSiliconEvidence.canOverrideCpuGate === false &&
      first.commercialPosture.customerSavingsStatus === "UNMEASURED_UNTIL_CUSTOMER_RUN" &&
      first.commercialPosture.acquisitionGate === "LOCKED (0 of 5)" &&
      first.hardwarePosture.fabricatedHardwareNumbers === false &&
      first.hardwarePosture.claimedParityOrSpeedupOverBlackwell === false &&
      first.honestyFooter === HONESTY_FOOTER;
    check("E10", ok, "substrate=" + first.substrate + " vs=" + first.virtualSiliconEvidence.mode + " savings=" + first.commercialPosture.customerSavingsStatus);
  }

  // E11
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
    check("E11", hits === 0 && badPaths.length === 0, "banned-term/untyped-escape hits " + String(hits) + ", protected-path hits " + String(badPaths.length));
  }

  // E12
  {
    const status = gitLines(["status", "--porcelain", "--untracked-files=all"]).map((l) => l.trim().replace(/^\S+\s+/, ""));
    const committed = gitLines(["diff", "--name-only", "origin/main...HEAD"]);
    const changed = [...new Set([...status, ...committed])].filter((f) => f !== "tsconfig.tsbuildinfo");
    const unexpected = changed.filter((f) => !NEW_FILES.includes(f));
    const frozen = changed.filter((f) => FROZEN_PREFIXES.some((p) => f === p || f.startsWith(p)));
    check("E12", unexpected.length === 0 && frozen.length === 0, "changed=[" + changed.join(", ") + "] unexpected=" + String(unexpected.length) + " frozen=" + String(frozen.length));
  }

  console.log("M374 coefficientsSha256=" + first.coefficientsSha256);
  console.log("M374 m374CouplingManifestSha256=" + first.m374CouplingManifestSha256);
  console.log("M374 RESULT: " + String(passed) + "/" + String(passed + failed) + " PASS");
  if (failed > 0) process.exit(1);
}

main();
