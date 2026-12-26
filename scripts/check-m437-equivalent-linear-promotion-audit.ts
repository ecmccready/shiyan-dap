/**
 * M437 verification suite (V1-V12): equivalent-linear promotion and falsification audit.
 *
 *   V1:  Live M254 / M393 source seals and M395 / M396 / M397 contracts matched
 *   V2:  Real Workbench B host CPU execution of 64 strategy class kernels (telemetry > 0)
 *   V3:  Three-way held-out accuracy claims recomputed; baselines equal live M393 L1 / N1 held-out RMSE
 *   V4:  Three-way held-out ranking claim present with measured Kendall tau-b
 *   V5:  Promotion rule enforced: PROMOTED only where equivalent-linear strictly beats both baselines
 *   V6:  Every non-win preserved as learning evidence (NOT_PROMOTED scopes, inversions, rolled-back steps)
 *   V7:  Internal falsification probes all rejected fail-closed
 *   V8:  Manifest seal recomputes deterministically; wall-clock excluded
 *   V9:  Fail-closed verifier self-verifies and rejects external tamper probes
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
  justifiedPromotion,
  runM437PromotionAudit,
  sealM437,
  sha256Json,
  verifyM437AuditManifest,
} from "../src/lib/equivalent-linear-material/m437-equivalent-linear-promotion-audit";

const ROOT = join(__dirname, "..");
const NEW_FILES = [
  "src/lib/equivalent-linear-material/m437-equivalent-linear-promotion-audit.ts",
  "scripts/check-m437-equivalent-linear-promotion-audit.ts",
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
  const first = runM437PromotionAudit();
  const m393 = runM393InteriorEstimator();

  // V1
  {
    const s = first.sources;
    const ok = s.m254SuiteManifestSha256 === runBlackwellReferenceSuite().suiteManifestSha256 &&
      s.m393EstimatorManifestSha256 === m393.m393EstimatorManifestSha256 &&
      s.m395Contract === M395_CONTRACT && s.m396Contract === M396_CONTRACT && s.m397Contract === M397_CONTRACT &&
      /^[0-9a-f]{64}$/.test(s.m395SelectorManifestSha256) && /^[0-9a-f]{64}$/.test(s.m396ValidatorManifestSha256);
    check("V1", ok, "M254 / M393 source seals matched; M395 / M396 seals recorded; contracts matched");
  }

  // V2
  {
    const tel = first.excludedWallClockTelemetry.filter((t) => t.source.startsWith("M396:"));
    const ok = tel.length === 64 && tel.every((t) => t.executionMs > 0 && t.includedInDigest === false);
    check("V2", ok, "Workbench B host CPU class executions with telemetry " + String(tel.length) + "/64");
  }

  // V3
  {
    const l1 = m393.models.find((x) => x.modelId === "L1_TRAIN_SPLIT_LINEAR");
    const n1 = m393.models.find((x) => x.modelId === "N1_INTERIOR_NONLINEAR_BLACK_ENERGY");
    const overall = first.claims.find((c) => c.claimId === "ACCURACY:OVERALL");
    const ok = first.claims.filter((c) => c.benchmark === "HELD_OUT_COST_ACCURACY_RMSE").length === 5 && l1 !== undefined && n1 !== undefined && overall !== undefined &&
      Math.abs(l1.heldOutRmse - overall.pureLinearMetric) < 1e-9 && Math.abs(n1.heldOutRmse - overall.globalNonlinearMetric) < 1e-9;
    check("V3", ok, first.claims.filter((c) => c.benchmark === "HELD_OUT_COST_ACCURACY_RMSE").map((c) => c.scope + ":EL=" + String(c.equivalentLinearMetric) + ",L1=" + String(c.pureLinearMetric) + ",N1=" + String(c.globalNonlinearMetric) + "=>" + c.claimedStatus).join(" | "));
  }

  // V4
  {
    const r = first.claims.find((c) => c.benchmark === "HELD_OUT_STRATEGY_RANKING_KENDALL_TAU_B");
    check("V4", r !== undefined, r === undefined ? "ranking claim missing" : "EL=" + String(r.equivalentLinearMetric) + ",L1=" + String(r.pureLinearMetric) + ",N1=" + String(r.globalNonlinearMetric) + "=>" + r.claimedStatus);
  }

  // V5
  {
    const ok = first.claims.length === 6 && first.claims.every((c) => c.justifiedStatus === justifiedPromotion(c.direction, c.equivalentLinearMetric, c.pureLinearMetric, c.globalNonlinearMetric) && c.claimedStatus === c.justifiedStatus && c.claimAccepted) && first.allClaimsConsistent;
    check("V5", ok, "promoted=[" + first.promotedClaimIds.join(",") + "] notPromoted=[" + first.notPromotedClaimIds.join(",") + "]");
  }

  // V6
  {
    const t = first.tangentSteps;
    const rolled = first.learningEvidence.filter((e) => e.kind === "ROLLED_BACK_TANGENT_STEP").length;
    const ok = t.accepted + t.rolledBack === t.proposed && t.acceptedWithoutVerifiedImprovement === 0 && rolled === t.rolledBack &&
      first.notPromotedClaimIds.every((id) => first.learningEvidence.some((e) => e.evidenceId === "NOT_PROMOTED:" + id)) &&
      first.learningEvidence.every((e) => e.preservedForLearning === true) && sha256Json(first.learningEvidence) === first.learningEvidenceSha256;
    check("V6", ok, "tangent proposed=" + String(t.proposed) + " accepted=" + String(t.accepted) + " rolledBack=" + String(t.rolledBack) + "; learning evidence=" + String(first.learningEvidence.length) + " [" + first.learningEvidence.map((e) => e.evidenceId).join("; ") + "]");
  }

  // V7
  {
    const f = first.falsification;
    check("V7", f.allRejected && f.rejectedCount === f.probeCount && f.probeCount >= 12 && first.auditVerdict === "PROMOTION_AUDIT_PASSED_FAIL_CLOSED", "tamper probes rejected " + String(f.rejectedCount) + "/" + String(f.probeCount) + " verdict=" + first.auditVerdict);
  }

  // V8
  {
    check("V8", sealM437(first as unknown as Record<string, unknown>) === first.m437AuditManifestSha256, "manifest seal " + first.m437AuditManifestSha256);
  }

  // V9
  {
    const self = verifyM437AuditManifest(first);
    const probes: unknown[] = [];
    type Mut = { claims: { claimedStatus: string; equivalentLinearMetric: number }[]; canOverrideCpuGate: boolean; learningEvidence: unknown[]; auditVerdict: string; promotedClaimIds: string[] };
    const t1 = clone(first) as unknown as Mut;
    t1.claims[0].claimedStatus = t1.claims[0].claimedStatus === "PROMOTED" ? "NOT_PROMOTED" : "PROMOTED";
    probes.push(t1);
    const t2 = clone(first) as unknown as Mut;
    t2.claims[5].equivalentLinearMetric = -0.5;
    probes.push(t2);
    const t3 = clone(first) as unknown as Mut;
    t3.canOverrideCpuGate = true;
    probes.push(t3);
    const t4 = clone(first) as unknown as Mut;
    t4.learningEvidence = [];
    probes.push(t4);
    const t5 = clone(first) as unknown as Mut;
    t5.auditVerdict = "PROMOTION_AUDIT_FAILED";
    probes.push(t5);
    const t6 = clone(first) as unknown as Mut;
    t6.promotedClaimIds = [];
    probes.push(t6);
    probes.push(null, "x", 3, []);
    const rejected = probes.filter((p) => !verifyM437AuditManifest(p).ok).length;
    check("V9", self.ok && rejected === probes.length, "self=" + String(self.ok) + " external tamper rejected " + String(rejected) + "/" + String(probes.length) + (self.ok ? "" : " reasons=" + self.reasons.join(";")));
  }

  // V10
  {
    const ok = first.substrate === "CPU_LIVE" && first.predictionMode === "SIMULATION_ONLY" && first.canOverrideCpuGate === false &&
      first.virtualSiliconEvidence.canOverrideCpuGate === false && first.commercialPosture.acquisitionGate === "LOCKED (0 of 5)" &&
      first.hardwarePosture.gpuAvailability === "NOT_AVAILABLE" && first.honestyFooter.includes("needs real board");
    check("V10", ok, "substrate=" + first.substrate + " predictionMode=" + first.predictionMode + " canOverrideCpuGate=" + String(first.canOverrideCpuGate));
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

  console.log("M437 m437AuditManifestSha256=" + first.m437AuditManifestSha256);
  console.log("M437 RESULT: " + String(passed) + "/" + String(passed + failed) + " PASS");
  if (failed > 0) process.exit(1);
}

main();
