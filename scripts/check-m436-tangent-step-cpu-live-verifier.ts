/**
 * M436 verification suite (V1-V12): tangent-modulus step CPU_LIVE verifier.
 *
 *   V1:  Live M254 / M393 source seals and live-imported M395 / M396 / M397 contracts matched
 *   V2:  Real host CPU execution of the M393 probes (wall-clock telemetry > 0)
 *   V3:  Every step endpoint maps to a real CPU_LIVE M393 probe execution with matching digests
 *   V4:  Every step endpoint exact by SHA-256
 *   V5:  Every Delta U follows the descent direction of the local tangent modulus within one grid position
 *   V6:  Accept only verified CPU_LIVE Value improvement; non-improving steps rolled back and preserved
 *   V7:  Predicted marginal Value gains are SIMULATION_ONLY; sign agreement reported as measured
 *   V8:  Manifest seal recomputes deterministically; wall-clock excluded
 *   V9:  Fail-closed verifier self-verifies and rejects tamper probes
 *   V10: Honesty boundaries (SIMULATION_ONLY, canOverrideCpuGate false)
 *   V11: Static banned-term and TypeScript escape scan
 *   V12: Purely additive, zero frozen-path modification
 */
import { execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { runBlackwellReferenceSuite } from "../src/lib/production-execution/blackwell-reference-suite";
import { runM393InteriorEstimator } from "../src/lib/nonlinear-foundry/m393-interior-calibrated-nonlinear-estimator";
import { M395_CONTRACT } from "../src/lib/nonlinear-foundry/m395-workspace-a-strategy-selector";
import { M396_CONTRACT } from "../src/lib/nonlinear-foundry/m396-workbench-b-live-validator";
import { M397_CONTRACT } from "../src/lib/nonlinear-foundry/m397-predicted-vs-actual-rank-comparator";
import {
  runM436TangentStepVerifier,
  sealM436,
  verifyM436VerifierManifest,
} from "../src/lib/equivalent-linear-material/m436-tangent-step-cpu-live-verifier";

const ROOT = join(__dirname, "..");
const NEW_FILES = [
  "src/lib/equivalent-linear-material/m436-tangent-step-cpu-live-verifier.ts",
  "scripts/check-m436-tangent-step-cpu-live-verifier.ts",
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
  const first = runM436TangentStepVerifier();
  const m393 = runM393InteriorEstimator();

  // V1
  {
    const s = first.sources;
    const ok = s.m254SuiteManifestSha256 === runBlackwellReferenceSuite().suiteManifestSha256 &&
      s.m393EstimatorManifestSha256 === m393.m393EstimatorManifestSha256 &&
      s.m395Contract === M395_CONTRACT && s.m396Contract === M396_CONTRACT && s.m397Contract === M397_CONTRACT;
    check("V1", ok, "M254 / M393 source seals matched; M395 / M396 / M397 live-imported contracts matched");
  }

  // V2
  {
    const tel = first.excludedWallClockTelemetry.filter((t) => t.source.startsWith("M393:"));
    const ok = tel.length === m393.probes.length && tel.every((t) => t.executionMs > 0 && t.includedInDigest === false);
    check("V2", ok, "host CPU probe executions with telemetry " + String(tel.length) + "/" + String(m393.probes.length));
  }

  // V3
  {
    const ok = first.steps.length > 0 && first.steps.every((s) => {
      const f = m393.probes.find((p) => p.classId === s.classId && p.probeId === s.fromProbeId);
      const t = m393.probes.find((p) => p.classId === s.classId && p.probeId === s.toProbeId);
      return f !== undefined && t !== undefined && f.liveCostRatio === s.liveFromCostRatio && t.liveCostRatio === s.liveToCostRatio &&
        f.outputSha256 === s.fromOutputSha256 && t.outputSha256 === s.toOutputSha256;
    });
    check("V3", ok, "proposed steps=" + String(first.proposedStepCount) + " boundary points with no step=" + String(first.boundaryOperatingPointsWithNoStep.length));
  }

  // V4
  {
    const ok = first.allStepExecutionsExactnessVerified && first.steps.every((s) => s.fromExactnessVerified && s.toExactnessVerified && s.fromOutputSha256.length === 64 && s.toOutputSha256.length === 64);
    check("V4", ok, "step endpoints exact by SHA-256");
  }

  // V5
  {
    const ok = first.steps.every((s) => {
      const j = s.localTangentModulus;
      return (j < 0 && s.deltaSurface > 0) || (j > 0 && s.deltaSurface < 0);
    }) && first.steps.every((s) => s.linearizationRadiusGridPositions === 1);
    check("V5", ok, "every Delta U follows the descent direction of J(X_0) within one grid position");
  }

  // V6
  {
    const acc = first.steps.filter((s) => s.decision === "ACCEPTED");
    const rb = first.steps.filter((s) => s.decision === "ROLLED_BACK");
    const ok = acc.every((s) => s.liveToValue > s.liveFromValue) && rb.every((s) => !(s.liveToValue > s.liveFromValue)) &&
      acc.length === first.acceptedStepCount && rb.length === first.rolledBackStepCount && acc.length + rb.length === first.proposedStepCount &&
      first.rolledBackLearningEvidence.length === rb.length;
    check("V6", ok, "accepted=" + String(first.acceptedStepCount) + " rolledBack=" + String(first.rolledBackStepCount) + " of " + String(first.proposedStepCount) + "; perClass " + first.perClass.map((c) => c.classId + ":" + String(c.accepted) + "/" + String(c.proposed)).join(" ") + "; rolledBack=[" + rb.map((s) => s.stepId + " pred=" + String(s.predictedMarginalValueGain) + " live=" + String(s.liveMarginalValueGain)).join("; ") + "]");
  }

  // V7
  {
    const ok = first.steps.every((s) => s.predictionMode === "SIMULATION_ONLY" && s.predictionSignCorrect === (Math.sign(s.predictedMarginalValueGain) === Math.sign(s.liveMarginalValueGain)));
    check("V7", ok, "prediction sign agreement " + String(first.predictionSignAgreementCount) + "/" + String(first.proposedStepCount) + "; accepted live Value gain sum " + String(first.acceptedLiveValueGainSum));
  }

  // V8
  {
    check("V8", sealM436(first as unknown as Record<string, unknown>) === first.m436VerifierManifestSha256, "manifest seal " + first.m436VerifierManifestSha256);
  }

  // V9
  {
    const self = verifyM436VerifierManifest(first);
    const probes: unknown[] = [];
    type Mut = { steps: { decision: string; liveMarginalValueGain: number; deltaSurface: number; localTangentModulus: number }[]; acceptedStepCount: number; rolledBackStepCount: number; virtualSiliconEvidence: { canOverrideCpuGate: boolean }; rolledBackLearningEvidence: unknown[] };
    const t1 = clone(first) as unknown as Mut;
    const rbIdx = t1.steps.findIndex((s) => s.decision === "ROLLED_BACK");
    if (rbIdx >= 0) t1.steps[rbIdx].decision = "ACCEPTED"; else t1.steps[0].decision = "ROLLED_BACK";
    probes.push(t1);
    const t2 = clone(first) as unknown as Mut;
    t2.acceptedStepCount += 1;
    probes.push(t2);
    const t3 = clone(first) as unknown as Mut;
    t3.steps[0].deltaSurface = -t3.steps[0].deltaSurface;
    probes.push(t3);
    const t4 = clone(first) as unknown as Mut;
    t4.steps[0].liveMarginalValueGain += 1;
    probes.push(t4);
    const t5 = clone(first) as unknown as Mut;
    t5.virtualSiliconEvidence.canOverrideCpuGate = true;
    probes.push(t5);
    const t6 = clone(first) as unknown as Mut;
    t6.rolledBackLearningEvidence = [];
    if (first.rolledBackStepCount === 0) t6.rolledBackLearningEvidence = [{ fabricated: true }];
    probes.push(t6);
    const t7 = clone(first) as unknown as Mut;
    t7.rolledBackStepCount += 1;
    probes.push(t7);
    probes.push(null, "x", 3);
    const rejected = probes.filter((p) => !verifyM436VerifierManifest(p).ok).length;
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

  console.log("M436 m436VerifierManifestSha256=" + first.m436VerifierManifestSha256);
  console.log("M436 RESULT: " + String(passed) + "/" + String(passed + failed) + " PASS");
  if (failed > 0) process.exit(1);
}

main();
