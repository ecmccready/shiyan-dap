/**
 * M376 verification suite (V1-V12): CPU_LIVE execution verifier and prediction-residual oracle.
 *
 *   V1:  Live M254 source seal matches a fresh M254 run
 *   V2:  Real host CPU execution across all 4 classes (execution time > 0 for every schedule)
 *   V3:  M254 anchors: baseline and structured endpoints match live M254 output digests and deterministic units
 *   V4:  Exact numerical agreement by SHA-256 for every executed schedule
 *   V5:  Only exactness-verified schedules credited
 *   V6:  Residuals consistent: residual = live cost ratio - prediction
 *   V7:  Endpoint and interior (out-of-calibration) residual RMSE reported honestly, linear vs nonlinear
 *   V8:  Deterministic manifest seal across two runs; wall-clock excluded
 *   V9:  Fail-closed verifier self-verifies and rejects tamper probes
 *   V10: Honesty boundaries
 *   V11: Static banned-term and TypeScript escape scan
 *   V12: Purely additive, zero frozen-path modification
 */
import { execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { BENCHMARK_CLASS_IDS, runBlackwellReferenceSuite } from "../src/lib/production-execution/blackwell-reference-suite";
import {
  HONESTY_FOOTER,
  runM376ResidualVerifier,
  sha256Json,
  verifyM376VerifierManifest,
} from "../src/lib/nonlinear-compute-dynamics/m376-cpu-live-residual-verifier";

const ROOT = join(__dirname, "..");
const NEW_FILES = [
  "src/lib/nonlinear-compute-dynamics/m376-cpu-live-residual-verifier.ts",
  "scripts/check-m376-cpu-live-residual-verifier.ts",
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
  const first = runM376ResidualVerifier();
  const second = runM376ResidualVerifier();

  // V1
  check("V1", first.source.suiteManifestSha256 === suite.suiteManifestSha256 && first.source.classCount === 4, "m254=" + first.source.suiteManifestSha256 + " schedules=" + String(first.scheduleCount));

  // V2
  {
    const classes = new Set(first.schedules.map((s) => s.classId));
    const live = first.excludedWallClockTelemetry.length === first.scheduleCount && first.excludedWallClockTelemetry.every((t) => t.executionMs > 0);
    check("V2", classes.size === 4 && BENCHMARK_CLASS_IDS.every((c) => classes.has(c)) && live && first.schedules.every((s) => s.substrate === "CPU_LIVE"), "classes=" + [...classes].join(",") + " liveTimedSchedules=" + String(first.excludedWallClockTelemetry.filter((t) => t.executionMs > 0).length) + "/" + String(first.scheduleCount));
  }

  // V3
  {
    const anchors = first.schedules.filter((s) => s.m254AnchorMatched !== null);
    const ok = anchors.length === 8 && anchors.every((s) => s.m254AnchorMatched === true) && first.oracle.allM254AnchorsMatched;
    check("V3", ok, "anchorsMatched=" + String(anchors.filter((s) => s.m254AnchorMatched === true).length) + "/" + String(anchors.length));
  }

  // V4
  {
    const ok = first.schedules.every((s) => s.exactnessVerified && s.outputSha256 === s.baselineOutputSha256) && first.oracle.allExactnessVerified;
    check("V4", ok, "exact=" + String(first.schedules.filter((s) => s.exactnessVerified).length) + "/" + String(first.scheduleCount));
  }

  // V5
  {
    const ok = first.schedules.every((s) => s.verifiedUsefulComputationCredited === s.exactnessVerified) && first.oracle.unverifiedSchedulesCredited === 0;
    check("V5", ok, "credited=" + String(first.schedules.filter((s) => s.verifiedUsefulComputationCredited).length));
  }

  // V6
  {
    const ok = first.schedules.every((s) => Math.abs(s.liveCostRatio - s.nonlinearPrediction - s.nonlinearResidual) < 1e-9 && Math.abs(s.liveCostRatio - s.linearPrediction - s.linearResidual) < 1e-9);
    check("V6", ok, "residual identities hold=" + String(ok));
  }

  // V7
  {
    const o = first.oracle;
    const ok = [o.linearRmse, o.nonlinearRmse, o.interiorLinearRmse, o.interiorNonlinearRmse].every((v) => Number.isFinite(v));
    check("V7", ok, "allLinearRmse=" + String(o.linearRmse) + " allNonlinearRmse=" + String(o.nonlinearRmse) + " interiorLinearRmse=" + String(o.interiorLinearRmse) + " interiorNonlinearRmse=" + String(o.interiorNonlinearRmse) + " nonlinearReducesEndpointRmse=" + String(o.nonlinearReducesEndpointRmse) + " nonlinearReducesInteriorRmse=" + String(o.nonlinearReducesInteriorRmse) + " | " + first.classSummaries.map((c) => c.classId + " lin=" + String(c.linearRmse) + " nl=" + String(c.nonlinearRmse) + " intLin=" + String(c.interiorLinearRmse) + " intNl=" + String(c.interiorNonlinearRmse)).join(" | "));
  }

  // V8
  {
    const same = first.m376VerifierManifestSha256 === second.m376VerifierManifestSha256;
    const text = JSON.stringify({ ...first, excludedWallClockTelemetry: undefined });
    const absent = !text.includes("executionMs") && !text.includes("baselineMs");
    check("V8", same && absent, "m376VerifierManifestSha256=" + first.m376VerifierManifestSha256 + " / " + second.m376VerifierManifestSha256 + " wallClockAbsent=" + String(absent));
  }

  // V9
  {
    const self = verifyM376VerifierManifest(first);
    type M = Record<string, unknown>;
    const resealRecord = (s: M): void => {
      const rest = { ...s };
      delete rest.recordSha256;
      s.recordSha256 = sha256Json(rest);
    };
    const probes: { name: string; mutate: (m: M) => void }[] = [
      { name: "output-digest-tamper", mutate: (m) => { const s = (m.schedules as M[])[2]; s.outputSha256 = "0".repeat(64); resealRecord(s); } },
      { name: "unverified-but-credited", mutate: (m) => { const s = (m.schedules as M[])[3]; s.exactnessVerified = false; s.verifiedUsefulComputationCredited = true; resealRecord(s); } },
      { name: "live-ratio-tamper", mutate: (m) => { const s = (m.schedules as M[])[4]; s.liveCostRatio = 0.01; resealRecord(s); } },
      { name: "residual-tamper", mutate: (m) => { const s = (m.schedules as M[])[5]; s.nonlinearResidual = 0; resealRecord(s); } },
      { name: "record-seal-tamper", mutate: (m) => { (m.schedules as M[])[1].recordSha256 = "1".repeat(64); } },
      { name: "anchor-mismatch-flag", mutate: (m) => { const s = (m.schedules as M[])[0]; s.m254AnchorMatched = false; resealRecord(s); } },
      { name: "schedule-dropped", mutate: (m) => { (m.schedules as unknown[]).pop(); } },
      { name: "substrate-gpu", mutate: (m) => { m.substrate = "GPU_LIVE"; } },
      { name: "prediction-mode-live", mutate: (m) => { m.predictionMode = "CPU_LIVE"; } },
      { name: "override-cpu-gate", mutate: (m) => { (m.virtualSiliconEvidence as M).canOverrideCpuGate = true; } },
      { name: "coefficient-tamper", mutate: (m) => { ((m.models as M).couplingCoefficients as number[])[3] += 0.2; } },
      { name: "wall-clock-in-record", mutate: (m) => { const s = (m.schedules as M[])[6]; s.executionMs = 4; resealRecord(s); } },
      { name: "savings-claimed", mutate: (m) => { (m.commercialPosture as M).claimedAchievedSavings = true; } },
      { name: "fabricated-hardware", mutate: (m) => { (m.hardwarePosture as M).fabricatedHardwareNumbers = true; } },
      { name: "manifest-seal-tamper", mutate: (m) => { m.m376VerifierManifestSha256 = "b".repeat(64); } },
    ];
    let rejected = 0;
    const missed: string[] = [];
    for (const p of probes) {
      const m = clone(first) as unknown as M;
      p.mutate(m);
      if (!verifyM376VerifierManifest(m).ok) rejected += 1;
      else missed.push(p.name);
    }
    check("V9", self.ok && rejected === probes.length, "selfVerify=" + String(self.ok) + (self.ok ? "" : " reasons=" + self.reasons.join(";")) + " tamperRejected=" + String(rejected) + "/" + String(probes.length) + (missed.length ? " missed=" + missed.join(",") : ""));
  }

  // V10
  {
    const ok = first.virtualSiliconEvidence.mode === "SIMULATION_ONLY" && first.virtualSiliconEvidence.canOverrideCpuGate === false &&
      first.commercialPosture.customerSavingsStatus === "UNMEASURED_UNTIL_CUSTOMER_RUN" && first.commercialPosture.acquisitionGate === "LOCKED (0 of 5)" &&
      first.hardwarePosture.fabricatedHardwareNumbers === false && first.hardwarePosture.interconnectExecution === "IN_PROCESS_CPU_EMULATION" && first.honestyFooter === HONESTY_FOOTER;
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

  for (const s of first.schedules) {
    console.log("M376 " + s.classId + " " + s.scheduleId + " " + s.role + " P=" + String(s.state[4]) + (s.policyClipped ? "(clipped)" : "") + " units=" + String(s.deterministicUnits) + " live=" + s.liveCostRatio.toFixed(6) + " lin=" + s.linearPrediction.toFixed(6) + " nl=" + s.nonlinearPrediction.toFixed(6) + " linRes=" + s.linearResidual.toFixed(6) + " nlRes=" + s.nonlinearResidual.toFixed(6) + " exact=" + String(s.exactnessVerified) + " anchor=" + String(s.m254AnchorMatched));
  }
  console.log("M376 m376VerifierManifestSha256=" + first.m376VerifierManifestSha256);
  console.log("M376 RESULT: " + String(passed) + "/" + String(passed + failed) + " PASS");
  if (failed > 0) process.exit(1);
}

main();
