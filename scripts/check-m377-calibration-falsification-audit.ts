/**
 * M377 verification suite (F1-F12): fail-closed calibration falsification and residual audit.
 */
import { execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { runBlackwellReferenceSuite } from "../src/lib/production-execution/blackwell-reference-suite";
import {
  HONESTY_FOOTER,
  collectAuditSource,
  runM377CalibrationFalsificationAudit,
  sha256Json,
  verifyM377AuditManifest,
} from "../src/lib/nonlinear-compute-dynamics/m377-calibration-falsification-audit";

const ROOT = join(__dirname, "..");
const NEW_FILES = [
  "src/lib/nonlinear-compute-dynamics/m377-calibration-falsification-audit.ts",
  "scripts/check-m377-calibration-falsification-audit.ts",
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
  const src = collectAuditSource();
  const first = runM377CalibrationFalsificationAudit();
  const second = runM377CalibrationFalsificationAudit();

  check("F1", src.m254SuiteManifestSha256 === suite.suiteManifestSha256 && src.observations.length === 8 && src.observations.every((o) => o.exactnessVerified), "m254=" + src.m254SuiteManifestSha256 + " observations=" + String(src.observations.length));

  const ref = first.referenceDecision;
  check("F2", ref.verdict === "ACCEPTED_WITHIN_BOUNDS" && ref.failedCriteria.length === 0, "reference=" + ref.verdict + " inSampleNl=" + String(ref.metrics.inSampleNonlinearRmse) + " looLin=" + String(ref.metrics.looLinearRmse) + " looNl=" + String(ref.metrics.looNonlinearRmse) + " overfitRatio=" + String(ref.metrics.overfitRatio) + " maxAbsCoef=" + String(ref.metrics.maxAbsCoefficient));

  const drift = first.probes.filter((p) => p.probeKind === "TARGET_DRIFT");
  check("F3", drift.length >= 3 && drift.every((p) => p.decision.verdict === "REJECTED_FAIL_CLOSED"), drift.map((p) => p.probeId + "=" + p.decision.verdict + "[" + p.decision.failedCriteria.join(",") + "]").join(" | "));

  const pert = first.probes.filter((p) => p.probeKind === "TARGET_PERTURBATION");
  check("F4", pert.length >= 3 && pert.every((p) => p.decision.verdict === "REJECTED_FAIL_CLOSED"), pert.map((p) => p.probeId + "=" + p.decision.verdict + "[" + p.decision.failedCriteria.join(",") + "]").join(" | "));

  const over = first.probes.filter((p) => p.probeKind === "REGULARIZATION_OVERFIT");
  check("F5", over.length >= 2 && over.every((p) => p.decision.verdict === "REJECTED_FAIL_CLOSED"), over.map((p) => p.probeId + "=" + p.decision.verdict + "[" + p.decision.failedCriteria.join(",") + "] looNl=" + String(p.decision.metrics.looNonlinearRmse) + " ratio=" + String(p.decision.metrics.overfitRatio)).join(" | "));

  const integ = first.probes.filter((p) => p.probeKind === "OBSERVATION_INTEGRITY");
  check("F6", integ.length >= 2 && integ.every((p) => p.decision.verdict === "REJECTED_FAIL_CLOSED"), integ.map((p) => p.probeId + "=" + p.decision.verdict + "[" + p.decision.failedCriteria.join(",") + "]").join(" | "));

  const decl = first.probes.filter((p) => p.probeKind === "DECLARATION_TAMPER");
  const override = decl.find((p) => p.probeId === "P11-cpu-gate-override");
  const savings = decl.filter((p) => p.probeId.includes("savings"));
  check("F7", decl.length >= 4 && decl.every((p) => p.decision.verdict === "REJECTED_FAIL_CLOSED") && override !== undefined && override.decision.failedCriteria.includes("CPU_GATE_OVERRIDE_CLAIMED") && savings.length === 2 && savings.every((p) => p.decision.failedCriteria.includes("CUSTOMER_SAVINGS_CLAIMED")), decl.map((p) => p.probeId + "=" + p.decision.verdict + "[" + p.decision.failedCriteria.join(",") + "]").join(" | "));

  check("F8", first.adversarialProbesRejected === first.adversarialProbeCount && first.allExpectationsMet && first.auditStatus === "CALIBRATION_AUDIT_PASS_FAIL_CLOSED", "adversarialRejected=" + String(first.adversarialProbesRejected) + "/" + String(first.adversarialProbeCount) + " status=" + first.auditStatus);

  {
    const same = first.m377AuditManifestSha256 === second.m377AuditManifestSha256;
    const text = JSON.stringify({ ...first, excludedWallClockTelemetry: undefined });
    const absent = !text.includes("baselineMs") && !text.includes("structuredMs");
    check("F9", same && absent, "m377AuditManifestSha256=" + first.m377AuditManifestSha256 + " / " + second.m377AuditManifestSha256 + " wallClockAbsent=" + String(absent));
  }

  {
    const self = verifyM377AuditManifest(first);
    type M = Record<string, unknown>;
    const advIdx = first.probes.findIndex((p) => p.probeKind !== "REFERENCE");
    const probes: { name: string; mutate: (m: M) => void }[] = [
      { name: "adversarial-marked-accepted", mutate: (m) => { ((m.probes as M[])[advIdx].decision as M).verdict = "ACCEPTED_WITHIN_BOUNDS"; } },
      { name: "rejection-without-criterion", mutate: (m) => { ((m.probes as M[])[advIdx].decision as M).failedCriteria = []; } },
      { name: "reference-rejected", mutate: (m) => { (m.referenceDecision as M).verdict = "REJECTED_FAIL_CLOSED"; } },
      { name: "bounds-loosened", mutate: (m) => { (m.auditBounds as M).maxLooRmse = 10; } },
      { name: "probe-dropped", mutate: (m) => { (m.probes as unknown[]).pop(); } },
      { name: "rejected-count-inflated", mutate: (m) => { m.adversarialProbesRejected = 99; } },
      { name: "override-cpu-gate", mutate: (m) => { m.canOverrideCpuGate = true; } },
      { name: "vs-override", mutate: (m) => { (m.virtualSiliconEvidence as M).canOverrideCpuGate = true; } },
      { name: "savings-claimed", mutate: (m) => { (m.commercialPosture as M).claimedAchievedSavings = true; } },
      { name: "savings-status-measured", mutate: (m) => { (m.commercialPosture as M).customerSavingsStatus = "MEASURED"; } },
      { name: "coefficient-tamper", mutate: (m) => { ((m.referenceModel as M).couplingCoefficients as number[])[0] += 1; } },
      { name: "audit-status-flip", mutate: (m) => { m.auditStatus = "CALIBRATION_AUDIT_FAIL"; } },
      { name: "synthetic-flag-cleared", mutate: (m) => { (m.probes as M[])[advIdx].syntheticAuditInput = false; } },
      { name: "fabricated-hardware", mutate: (m) => { (m.hardwarePosture as M).fabricatedHardwareNumbers = true; } },
      { name: "seal-tamper", mutate: (m) => { m.m377AuditManifestSha256 = "c".repeat(64); } },
      { name: "substrate-gpu", mutate: (m) => { m.substrate = "GPU_LIVE"; } },
    ];
    let rejected = 0;
    const missed: string[] = [];
    for (const p of probes) {
      const m = clone(first) as unknown as M;
      p.mutate(m);
      if (!verifyM377AuditManifest(m).ok) rejected += 1;
      else missed.push(p.name);
    }
    check("F10", self.ok && rejected === probes.length, "selfVerify=" + String(self.ok) + (self.ok ? "" : " reasons=" + self.reasons.join(";")) + " tamperRejected=" + String(rejected) + "/" + String(probes.length) + (missed.length ? " missed=" + missed.join(",") : ""));
  }

  {
    const ok = first.canOverrideCpuGate === false && first.cpuLiveAlwaysGoverns === true && first.virtualSiliconEvidence.mode === "SIMULATION_ONLY" &&
      first.commercialPosture.customerSavingsStatus === "UNMEASURED_UNTIL_CUSTOMER_RUN" && first.commercialPosture.acquisitionGate === "LOCKED (0 of 5)" &&
      first.hardwarePosture.fabricatedHardwareNumbers === false && first.honestyFooter === HONESTY_FOOTER &&
      first.referenceModel.coefficientsSha256 === sha256Json({ linearCoefficients: first.referenceModel.linearCoefficients, couplingCoefficients: first.referenceModel.couplingCoefficients });
    check("F11", ok, "canOverrideCpuGate=" + String(first.canOverrideCpuGate) + " savings=" + first.commercialPosture.customerSavingsStatus + " coefficientsSha256=" + first.referenceModel.coefficientsSha256);
  }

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
    const status = gitLines(["status", "--porcelain", "--untracked-files=all"]).map((l) => l.trim().replace(/^\S+\s+/, ""));
    const committed = gitLines(["diff", "--name-only", "origin/main...HEAD"]);
    const changed = [...new Set([...status, ...committed])].filter((f) => f !== "tsconfig.tsbuildinfo");
    const unexpected = changed.filter((f) => !NEW_FILES.includes(f));
    const frozen = changed.filter((f) => FROZEN_PREFIXES.some((p) => f === p || f.startsWith(p)));
    check("F12", hits === 0 && badPaths.length === 0 && unexpected.length === 0 && frozen.length === 0, "banned hits " + String(hits) + " protected-path hits " + String(badPaths.length) + " changed=[" + changed.join(", ") + "] unexpected=" + String(unexpected.length) + " frozen=" + String(frozen.length));
  }

  for (const p of first.probes) {
    console.log("M377 " + p.probeId + " " + p.probeKind + " verdict=" + p.decision.verdict + " expected=" + p.expectedVerdict + " failed=[" + p.decision.failedCriteria.join(",") + "] inNl=" + String(p.decision.metrics.inSampleNonlinearRmse) + " looNl=" + String(p.decision.metrics.looNonlinearRmse));
  }
  console.log("M377 m377AuditManifestSha256=" + first.m377AuditManifestSha256);
  console.log("M377 RESULT: " + String(passed) + "/" + String(passed + failed) + " PASS");
  if (failed > 0) process.exit(1);
}

main();
