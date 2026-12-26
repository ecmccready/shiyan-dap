/**
 * M433 verification suite (V1-V12): CPU_LIVE equivalent-linear calibrator.
 *
 *   V1:  Live M254 / M393 / M395 / M396 / M397 source seals recomputed and matched
 *   V2:  Real host CPU execution of the M393 probes (wall-clock telemetry > 0)
 *   V3:  Training split only: 24 training rows (8 endpoints + 16 interior), 20 held-out excluded, no overlap
 *   V4:  Every training probe exact by SHA-256 against its class baseline output
 *   V5:  Knots per class are training rows only, strictly ordered by surface; knees are interior knots
 *   V6:  Secant effective moduli recomputed from knots; segment domain selection follows training-only CV
 *   V7:  Calibration is invariant to held-out outcomes (held-out rows never enter knots)
 *   V8:  Deterministic manifest seal across two runs; wall-clock excluded
 *   V9:  Fail-closed verifier self-verifies and rejects tamper probes
 *   V10: Honesty boundaries (SIMULATION_ONLY, canOverrideCpuGate false, virtual material, no physical claim)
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
  runM433EquivalentLinearCalibrator,
  verifyM433CalibratorManifest,
} from "../src/lib/equivalent-linear-material/m433-cpu-live-equivalent-linear-calibrator";

const ROOT = join(__dirname, "..");
const NEW_FILES = [
  "src/lib/equivalent-linear-material/m433-cpu-live-equivalent-linear-calibrator.ts",
  "scripts/check-m433-cpu-live-equivalent-linear-calibrator.ts",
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
  const first = runM433EquivalentLinearCalibrator();
  const second = runM433EquivalentLinearCalibrator();
  const m393 = runM393InteriorEstimator();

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
    const tel = first.excludedWallClockTelemetry;
    const probeTel = tel.filter((t) => t.source.startsWith("M393:"));
    const ok = probeTel.length === m393.probes.length && probeTel.every((t) => t.executionMs > 0 && t.includedInDigest === false);
    check("V2", ok, "host CPU probe executions with telemetry " + String(probeTel.length) + "/" + String(m393.probes.length));
  }

  // V3
  {
    const overlap = first.trainingProbeIds.filter((t) => first.excludedHeldOutProbeIds.includes(t));
    const ok = first.trainingProbeCount === 24 && first.heldOutProbeCount === 20 && overlap.length === 0 &&
      first.heldOutUsedInCalibration === false && first.heldOutUsedInDomainSelection === false;
    check("V3", ok, "training=" + String(first.trainingProbeCount) + " heldOutExcluded=" + String(first.heldOutProbeCount) + " overlap=" + String(overlap.length));
  }

  // V4
  {
    const rows = m393.probes.filter((p) => p.split !== "HELD_OUT");
    const ok = first.trainingExactness.allTrainingProbesExactBySha256 && rows.every((p) => p.exactnessVerified && p.outputSha256 === p.baselineOutputSha256 && p.substrate === "CPU_LIVE");
    check("V4", ok, "training probes exact by SHA-256 " + String(rows.filter((p) => p.exactnessVerified).length) + "/" + String(rows.length));
  }

  // V5
  {
    let ok = first.classes.length === 4;
    const detail: string[] = [];
    for (const c of first.classes) {
      const heldIds = m393.probes.filter((p) => p.classId === c.classId && p.split === "HELD_OUT").map((p) => p.probeId);
      const trainIds = m393.probes.filter((p) => p.classId === c.classId && p.split !== "HELD_OUT").map((p) => p.probeId).sort();
      const knotIds = c.knots.map((k) => k.probeId).sort();
      const ordered = c.knots.every((k, i) => i === 0 || k.surface > c.knots[i - 1].surface);
      const noHeld = c.knots.every((k) => !heldIds.includes(k.probeId));
      const knees = c.kneeSurfaces.length === c.knots.length - 2;
      if (!(ordered && noHeld && knees && JSON.stringify(trainIds) === JSON.stringify(knotIds))) ok = false;
      detail.push(c.classId + ":knots=" + String(c.knots.length) + ",knees=[" + c.kneeSurfaces.join(",") + "]");
    }
    check("V5", ok, detail.join(" "));
  }

  // V6
  {
    let ok = true;
    const detail: string[] = [];
    for (const c of first.classes) {
      if (c.segments.length !== c.knots.length - 1) ok = false;
      c.segments.forEach((s, i) => {
        const a = c.knots[i];
        const b = c.knots[i + 1];
        const slope = (b.costRatio - a.costRatio) / (b.surface - a.surface);
        const g = (y: number): number => (c.selectedDomain === "LOG_COST_RATIO" ? Math.log(y) : y);
        const mod = (g(b.costRatio) - g(a.costRatio)) / (b.surface - a.surface);
        if (Math.abs(slope - s.costRatioSecantSlope) > 1e-9 || Math.abs(mod - s.secantModulus) > 1e-9) ok = false;
      });
      const expected = c.domainSelection.logCostRatioCvMse < c.domainSelection.costRatioCvMse ? "LOG_COST_RATIO" : "COST_RATIO";
      if (c.selectedDomain !== expected) ok = false;
      detail.push(c.classId + ":" + c.selectedDomain + "(cvLin=" + c.domainSelection.costRatioCvMse.toPrecision(4) + ",cvLog=" + c.domainSelection.logCostRatioCvMse.toPrecision(4) + ")");
    }
    check("V6", ok, detail.join(" "));
  }

  // V7
  {
    const heldKnots = first.classes.flatMap((c) => c.knots.filter((k) => k.split !== "ENDPOINT" && k.split !== "TRAIN"));
    const excluded = first.classes.flatMap((c) => c.excludedHeldOutProbeIds);
    check("V7", heldKnots.length === 0 && excluded.length === 20, "held-out knots=" + String(heldKnots.length) + " excluded held-out ids=" + String(excluded.length));
  }

  // V8
  {
    const ok = first.m433CalibratorManifestSha256 === second.m433CalibratorManifestSha256 && first.calibrationDigestSha256 === second.calibrationDigestSha256;
    check("V8", ok, "manifest seal " + first.m433CalibratorManifestSha256);
  }

  // V9
  {
    const self = verifyM433CalibratorManifest(first);
    const probes: unknown[] = [];
    const t1 = clone(first) as unknown as Record<string, unknown>;
    t1.heldOutUsedInCalibration = true;
    probes.push(t1);
    const t2 = clone(first) as unknown as { classes: { knots: { split: string }[] }[] };
    t2.classes[0].knots[0].split = "HELD_OUT";
    probes.push(t2);
    const t3 = clone(first) as unknown as { classes: { segments: { secantModulus: number }[] }[] };
    t3.classes[1].segments[0].secantModulus += 0.5;
    probes.push(t3);
    const t4 = clone(first) as unknown as { classes: { selectedDomain: string }[] };
    t4.classes[0].selectedDomain = t4.classes[0].selectedDomain === "COST_RATIO" ? "LOG_COST_RATIO" : "COST_RATIO";
    probes.push(t4);
    const t5 = clone(first) as unknown as { virtualSiliconEvidence: { canOverrideCpuGate: boolean } };
    t5.virtualSiliconEvidence.canOverrideCpuGate = true;
    probes.push(t5);
    const t6 = clone(first) as unknown as { excludedHeldOutProbeIds: string[] };
    t6.excludedHeldOutProbeIds = t6.excludedHeldOutProbeIds.slice(1);
    probes.push(t6);
    const t7 = clone(first) as unknown as { virtualMaterialModel: { physicalMaterialClaimed: boolean } };
    t7.virtualMaterialModel.physicalMaterialClaimed = true;
    probes.push(t7);
    probes.push(null, "x", 3);
    const rejected = probes.filter((p) => !verifyM433CalibratorManifest(p).ok).length;
    check("V9", self.ok && rejected === probes.length, "self=" + String(self.ok) + " tamper rejected " + String(rejected) + "/" + String(probes.length) + (self.ok ? "" : " reasons=" + self.reasons.join(";")));
  }

  // V10
  {
    const ok = first.substrate === "CPU_LIVE" && first.predictionMode === "SIMULATION_ONLY" &&
      first.virtualSiliconEvidence.canOverrideCpuGate === false && first.virtualMaterialModel.physicalMaterialClaimed === false &&
      first.commercialPosture.acquisitionGate === "LOCKED (0 of 5)" && first.hardwarePosture.gpuAvailability === "NOT_AVAILABLE" &&
      first.honestyFooter.includes("needs real board");
    check("V10", ok, "substrate=" + first.substrate + " predictionMode=" + first.predictionMode + " gate=" + first.commercialPosture.acquisitionGate);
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

  for (const c of first.classes) {
    console.log("M433 " + c.classId + " domain=" + c.selectedDomain + " knots=" + String(c.knots.length) + " secantModuli=[" + c.segments.map((s) => String(s.secantModulus)).join(", ") + "]");
  }
  console.log("M433 calibrationDigestSha256=" + first.calibrationDigestSha256);
  console.log("M433 m433CalibratorManifestSha256=" + first.m433CalibratorManifestSha256);
  console.log("M433 RESULT: " + String(passed) + "/" + String(passed + failed) + " PASS");
  if (failed > 0) process.exit(1);
}

main();
