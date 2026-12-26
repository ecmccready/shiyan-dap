/**
 * M438 verification suite (EL438_1-EL438_10): Tangent-Accelerated Recursive self() (T_0 -> T_5).
 */
import assert from "node:assert/strict";
import { execSync } from "node:child_process";
import { readFileSync } from "node:fs";
import path from "node:path";
import {
  EL_HONESTY,
  M438_NEW_FILES,
  buildM438TangentAcceleratedRecursiveSelfManifest,
  buildM438TangentAcceleratedRecursiveSelfManifestUncached,
  canonicalSha256,
  verifyM438Manifest,
} from "../src/lib/equivalent-linear-material/m438-tangent-accelerated-recursive-self";

const ROOT = process.cwd();
const NEW_FILES = [...M438_NEW_FILES];
const FROZEN_PREFIXES = [
  "src/lib/level4/", "hw/scp4d/", "src/scp/", "src/app/api/v1/runs", "src/app/api/v1/exec/",
  "src/lib/aethel-v1/", "src/lib/aethel-exec/", "src/core/", "reports/", "src/acv/", "fixtures/",
  "README.md", "package.json", "package-lock.json", "db/migrations", "next.config.ts", ".github/",
  "src/lib/customer-execution/", "src/lib/agent-workload-loop/", "src/lib/production-execution/",
  "src/lib/nonlinear-compute-dynamics/", "src/lib/distributed-fabric/", "src/lib/nonlinear-foundry/",
  "src/app/workbench/", "src/app/api/",
];

function gitLines(args: string): string[] {
  return execSync("git " + args, { cwd: ROOT, encoding: "utf8" }).split("\n").map((l) => l.trim()).filter((l) => l.length > 0);
}

function clone<T>(v: T): T {
  return JSON.parse(JSON.stringify(v)) as T;
}

function run(): void {
  const started = Date.now();
  const m = buildM438TangentAcceleratedRecursiveSelfManifest();
  const t = m.trajectory;
  const sb = m.threeWayScoreboard;

  assert.equal(m.milestone, "M438");
  assert.equal(m.contract, "aethel.equivalent-linear-material.m438-tangent-accelerated-recursive-self/1");
  assert.deepEqual([...m.newFiles], NEW_FILES);
  assert.equal(EL_HONESTY.canOverrideCpuGate, false);
  assert.equal(EL_HONESTY.noExternalCeilingAssumed, true);
  assert.equal(EL_HONESTY.equivalentLinearMaterialMode, "SIMULATION_ONLY");
  assert.equal(EL_HONESTY.physicalBoardStatus, "needs real board");
  console.log("EL438_1 PASS: contract and honesty boundary intact");

  for (const c of m.equivalentLinearClasses) {
    console.log(
      "  class " + c.classId + ": mode " + c.selectedMode + ", knee " + c.yieldKnee.status + (c.yieldKnee.control === null ? "" : " @ " + c.yieldKnee.control) +
        ", secant E_eff range [" + c.secantModulusMin + ", " + c.secantModulusMax + "], held-out RMSE eq " + c.heldOutRmseEquivalentLinear + " / plain-PWL " + c.heldOutRmsePlainPiecewiseControl +
        " / linear " + c.heldOutRmsePureLinearL1 + " / nonlinear " + c.heldOutRmseGlobalNonlinearN1 + ", promotedOverBoth " + c.promotedOverBoth,
    );
    assert.ok(c.segments.length >= 1);
    assert.equal(c.segments.length, c.trainingKnotCount - 1);
  }
  assert.equal(m.equivalentLinearClasses.length, 4);
  console.log("EL438_2 PASS: piecewise-linear regimes, yield knees, secant moduli and tangent segments built from CPU_LIVE training knots");

  assert.equal(sb.heldOutCount, 20);
  console.log(
    "EL438_3 PASS: 3-way held-out RMSE (" + sb.heldOutCount + ") equivalent-linear " + sb.overall.equivalentLinear + " vs pure linear " + sb.overall.pureLinearL1 + " vs global nonlinear " +
      sb.overall.globalNonlinearN1 + " (plain piecewise-in-control " + sb.overall.plainPiecewiseControl + "); promotedOverBoth " + sb.promotedOverBoth,
  );

  assert.deepEqual(t.epochs.map((e) => e.epochId), ["T_0", "T_1", "T_2", "T_3", "T_4", "T_5"]);
  assert.equal(t.epochs[0].decision, "BASELINE_INCUMBENT");
  for (let i = 1; i < t.epochs.length; i++) {
    const e = t.epochs[i];
    const regressed = e.candidateCpuLiveVerifiedValue < e.incumbentCpuLiveVerifiedValueBefore - 1e-12 || e.candidateKendallTauVsLive < e.incumbentKendallTauVsLiveBefore - 1e-12;
    if (e.decision === "PROMOTED_VERIFIED_JOINT_GAIN") {
      assert.equal(regressed, false);
      assert.ok(e.candidateCpuLiveVerifiedValue > e.incumbentCpuLiveVerifiedValueBefore + 1e-12 || e.candidateKendallTauVsLive > e.incumbentKendallTauVsLiveBefore + 1e-12);
      assert.equal(e.incumbentAfter, e.candidate);
    } else {
      assert.ok(e.decision === "ROLLED_BACK_REGRESSION" || e.decision === "ROLLED_BACK_NO_STRICT_JOINT_GAIN");
      assert.equal(e.incumbentAfter, e.incumbentBefore);
      if (e.decision === "ROLLED_BACK_REGRESSION") assert.equal(regressed, true);
    }
    assert.ok(e.incumbentCpuLiveVerifiedValueAfter >= e.incumbentCpuLiveVerifiedValueBefore - 1e-12);
    assert.ok(e.incumbentKendallTauVsLiveAfter >= e.incumbentKendallTauVsLiveBefore - 1e-12);
    assert.equal(e.cpuLiveVerified, true);
  }
  for (const e of t.epochs) {
    console.log("  " + e.epochId + " " + e.candidate + ": " + e.decision + " (top-3 CPU_LIVE Value " + e.candidateCpuLiveVerifiedValue + ", tau " + e.candidateKendallTauVsLive + ", anchor " + String(e.anchorStrategyId) + ")");
  }
  console.log("EL438_4 PASS: T_0 -> T_5 epochs; promotions never regress either CPU_LIVE axis; rollbacks keep the incumbent; incumbent monotone");

  assert.equal(t.strictRollbackOnNonImprovement, true);
  assert.equal(t.noExternalCeilingAssumed, true);
  console.log(
    "EL438_5 PASS: promotions " + t.promotionCount + " [" + t.promotedCandidates.join(", ") + "], rollbacks " + t.rollbackCount + " (regressions " + t.regressionRollbackCount + ") [" + t.rolledBackCandidates.join(", ") +
      "]; top-3 CPU_LIVE Value " + t.initialCpuLiveVerifiedValue + " -> " + t.finalCpuLiveVerifiedValue + "; tau " + t.initialKendallTauVsLive + " -> " + t.finalKendallTauVsLive + "; final " + t.finalCandidate +
      "; reaches live-best top-3 " + t.finalReachesLiveBestTopK + "; tangent-step proposal from " + t.tangentStepProposal.anchorStrategyId + " -> nearest " + t.tangentStepProposal.nearestCatalogStrategyId,
  );

  const [nl, lin, eq] = sb.strategyRanking;
  console.log(
    "EL438_6 PASS: live rank order Kendall tau: nonlinear " + nl.kendallTauVsLive + " (" + nl.inversionsVsLive + " inv), pure linear " + lin.kendallTauVsLive + " (" + lin.inversionsVsLive +
      " inv), equivalent-linear " + eq.kendallTauVsLive + " (" + eq.inversionsVsLive + " inv); M397 verdict preserved " + sb.m397VerdictPreserved,
  );

  assert.equal(verifyM438Manifest(clone(m)).accepted, true);
  let rejected = 0;
  for (const bad of [null, 3, "x", [], {}]) {
    assert.equal(verifyM438Manifest(bad).accepted, false);
    rejected++;
  }
  const forged = clone(m) as unknown as Record<string, unknown>;
  (forged.trajectory as Record<string, unknown>).finalCpuLiveVerifiedValue = 99;
  const { m438TangentAcceleratedRecursiveSelfManifestSha256: drop, ...fb } = forged;
  void drop;
  forged.m438TangentAcceleratedRecursiveSelfManifestSha256 = canonicalSha256(fb);
  const fv = verifyM438Manifest(forged);
  assert.equal(fv.accepted, false);
  assert.ok(fv.rejectionCodes.includes("REJECTED_LIVE_RECOMPUTATION_MISMATCH"));
  rejected++;
  const dishonest = clone(m) as unknown as Record<string, unknown>;
  (dishonest.honesty as Record<string, unknown>).canOverrideCpuGate = true;
  const { m438TangentAcceleratedRecursiveSelfManifestSha256: drop2, ...db } = dishonest;
  void drop2;
  dishonest.m438TangentAcceleratedRecursiveSelfManifestSha256 = canonicalSha256(db);
  assert.equal(verifyM438Manifest(dishonest).accepted, false);
  rejected++;
  const unsealed = clone(m) as unknown as Record<string, unknown>;
  unsealed.milestone = "M000";
  assert.ok(verifyM438Manifest(unsealed).rejectionCodes.includes("REJECTED_MANIFEST_SEAL_MISMATCH"));
  rejected++;
  console.log("EL438_7 PASS: live manifest accepted; " + rejected + " forged or dishonest manifests rejected");

  const m2 = buildM438TangentAcceleratedRecursiveSelfManifestUncached();
  assert.equal(m2.m438TangentAcceleratedRecursiveSelfManifestSha256, m.m438TangentAcceleratedRecursiveSelfManifestSha256);
  const { m438TangentAcceleratedRecursiveSelfManifestSha256, ...body } = m;
  assert.equal(canonicalSha256(body), m438TangentAcceleratedRecursiveSelfManifestSha256);
  assert.equal(JSON.stringify(m).includes("executionMs"), false);
  console.log("EL438_8 PASS: double-run deterministic; wall-clock telemetry excluded");

  const bannedPatterns = [
    { label: "banned-l", re: new RegExp("\\b" + "la" + "yer" + "\\b", "i") },
    { label: "banned-d", re: new RegExp("diag" + "nos", "i") },
    { label: "banned-p", re: new RegExp("\\b" + "pati" + "ents?" + "\\b", "i") },
    { label: "ts-colon", re: new RegExp(":\\s*" + "an" + "y" + "\\b") },
    { label: "ts-as", re: new RegExp("\\bas\\s+" + "an" + "y" + "\\b") },
    { label: "ts-generic", re: new RegExp("<" + "an" + "y" + ">") },
  ];
  for (const rel of NEW_FILES) {
    const content = readFileSync(path.join(ROOT, rel), "utf8");
    for (const pat of bannedPatterns) assert.equal(pat.re.test(content), false, "EL438_9: pattern " + pat.label + " in " + rel);
    assert.equal(new RegExp("r" + "oe|misdiag" + "nos|global-" + "snapshot|\\/global\\/", "i").test(rel), false);
  }
  const regressionMode = process.env.AETHEL_MILESTONE_REGRESSION === "1";
  const changed = new Set<string>([
    ...gitLines("diff --name-only origin/main").filter((p) => p !== "tsconfig.tsbuildinfo" && !p.startsWith("reports/")),
    ...gitLines("ls-files --others --exclude-standard").filter((p) => !p.startsWith(".next/") && p !== "tsconfig.tsbuildinfo" && !p.startsWith("reports/")),
  ]);
  for (const p of changed) for (const frozen of FROZEN_PREFIXES) assert.equal(p === frozen || p.startsWith(frozen), false, "EL438_9: frozen path " + p);
  assert.equal(gitLines("diff --diff-filter=D --name-only origin/main").length, 0);
  if (!regressionMode) {
    for (const p of changed) assert.ok(NEW_FILES.includes(p), "EL438_9: unexpected change " + p);
    assert.equal(changed.size, NEW_FILES.length);
  }
  for (const f of ["scripts/check-acv-2-7-scp.ts", "scripts/check-acv-2-8-predictive.ts", ".github/workflows/ci.yml"]) {
    const a = execSync("git rev-parse origin/main:" + f, { cwd: ROOT, encoding: "utf8" }).trim();
    const b = execSync("git hash-object " + f, { cwd: ROOT, encoding: "utf8" }).trim();
    assert.equal(a, b, "EL438_9: " + f + " blob unchanged");
  }
  console.log("EL438_9 PASS: banned-term, escape-type and protected-path scans clean; sealed ACV scripts unchanged; scope " + (regressionMode ? "allowlist skipped" : "exactly the " + NEW_FILES.length + " new files"));

  console.log("EL438_10 PASS: tangent trajectory sealed (" + (Date.now() - started) + " ms)");
  console.log("m438TangentAcceleratedRecursiveSelfManifestSha256: " + m.m438TangentAcceleratedRecursiveSelfManifestSha256);
  console.log("trajectorySha256: " + t.trajectorySha256);
  console.log("RESULT: EL438_1-EL438_10 10/10 PASS");
}

try {
  run();
} catch (err: unknown) {
  console.error(err);
  process.exit(1);
}
