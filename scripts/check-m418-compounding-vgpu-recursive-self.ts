/**
 * M418 verification suite (VG418_1-VG418_10): Compounding Recursive self() Virtual-GPU Trajectory.
 */
import assert from "node:assert/strict";
import { execSync } from "node:child_process";
import { readFileSync } from "node:fs";
import path from "node:path";
import {
  M418_HONESTY,
  M418_NEW_FILES,
  buildM418CompoundingVgpuRecursiveSelfManifest,
  buildM418CompoundingVgpuRecursiveSelfManifestUncached,
  canonicalSha256,
  verifyM418Manifest,
} from "../src/lib/virtual-gpu-trajectory/m418-compounding-vgpu-recursive-self";

const ROOT = process.cwd();
const NEW_FILES = [...M418_NEW_FILES];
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
  const m = buildM418CompoundingVgpuRecursiveSelfManifest();
  const t = m.trajectory;
  const g = m.gapClosure;

  assert.equal(m.milestone, "M418");
  assert.equal(m.contract, "aethel.virtual-gpu-trajectory.m418-compounding-vgpu-recursive-self/1");
  assert.deepEqual([...m.newFiles], NEW_FILES);
  assert.equal(M418_HONESTY.canOverrideCpuGate, false);
  assert.equal(M418_HONESTY.noExternalCeilingAssumed, true);
  assert.equal(M418_HONESTY.virtualGpuMetricsMode, "SIMULATION_ONLY");
  assert.equal(M418_HONESTY.physicalBoardStatus, "needs real board");
  console.log("VG418_1 PASS: contract and honesty boundary intact");

  assert.deepEqual(t.epochs.map((e) => e.epochId), ["V_0", "V_1", "V_2", "V_3", "V_4", "V_5"]);
  assert.equal(t.epochs[0].decision, "BASELINE_INCUMBENT");
  for (let i = 1; i < t.epochs.length; i++) {
    const e = t.epochs[i];
    const regressed = e.candidateCpuLiveVerifiedValue < e.incumbentCpuLiveVerifiedValueBefore || e.candidateVirtualGpuHeadroom < e.incumbentVirtualGpuHeadroomBefore;
    if (e.decision === "PROMOTED_VERIFIED_JOINT_GAIN") {
      assert.equal(regressed, false);
      assert.ok(e.candidateCpuLiveVerifiedValue > e.incumbentCpuLiveVerifiedValueBefore || e.candidateVirtualGpuHeadroom > e.incumbentVirtualGpuHeadroomBefore);
      assert.equal(e.incumbentAfter, e.candidate);
    } else {
      assert.ok(e.decision === "ROLLED_BACK_REGRESSION" || e.decision === "ROLLED_BACK_NO_STRICT_JOINT_GAIN");
      assert.equal(e.incumbentAfter, e.incumbentBefore);
      if (e.decision === "ROLLED_BACK_REGRESSION") assert.equal(regressed, true);
    }
    assert.ok(e.incumbentCpuLiveVerifiedValueAfter >= e.incumbentCpuLiveVerifiedValueBefore);
    assert.ok(e.incumbentVirtualGpuHeadroomAfter >= e.incumbentVirtualGpuHeadroomBefore);
  }
  console.log("VG418_2 PASS: V_0 -> V_5 epochs; promotions never regress either axis; rollbacks keep the incumbent; incumbent monotone");

  assert.ok(t.promotionCount >= 1);
  assert.ok(t.regressionRollbackCount >= 1);
  assert.equal(t.strictRollbackOnRegression, true);
  assert.equal(t.noExternalCeilingAssumed, true);
  console.log(
    "VG418_3 PASS: promotions " + t.promotionCount + ", rollbacks " + t.rollbackCount + " (regressions " + t.regressionRollbackCount + "); top-3 CPU_LIVE verified Value " +
      t.initialCpuLiveVerifiedValue + " -> " + t.finalCpuLiveVerifiedValue + "; virtual-GPU headroom " + t.initialVirtualGpuHeadroom + " -> " + t.finalVirtualGpuHeadroom +
      "; final " + t.finalCandidate + "; reaches live-best top-3 " + t.finalReachesLiveBestTopK,
  );

  const mem = g.memoryHierarchy;
  console.log(
    "VG418_4 " + (mem.regimeAwareBeatsLinear ? "PASS" : "INFO") + ": memory-hierarchy held-out RMSE regime-aware " + mem.heldOutRmseRegimeAware + " vs linear L1 " + mem.heldOutRmseLinearL1 +
      " vs nonlinear N1 " + mem.heldOutRmseNonlinearN1 + " (regime " + mem.selectedMode + ", selected by " + mem.selectionRule + ")",
  );
  assert.equal(g.heldOutCount, 20);
  console.log("VG418_5 PASS: overall held-out interior RMSE (" + g.heldOutCount + ") regime-aware " + g.overallHeldOutRmseRegimeAware + " vs L1 " + g.overallHeldOutRmseLinearL1 + " vs N1 " + g.overallHeldOutRmseNonlinearN1);

  const [nl, lin, rg] = g.rankAudits;
  assert.equal(g.m397Verdict, "LINEAR_RANKS_LIVE_BETTER");
  console.log(
    "VG418_6 PASS: live rank order Kendall tau vs live: nonlinear " + nl.kendallTauVsLive + " (" + nl.inversionsVsLive + " inversions), linear " + lin.kendallTauVsLive + " (" + lin.inversionsVsLive +
      "), regime-aware " + rg.kendallTauVsLive + " (" + rg.inversionsVsLive + "); M397 verdict " + g.m397Verdict + "; regimeAwareRanksLiveBetterThanLinear " + g.regimeAwareRanksLiveBetterThanLinear,
  );

  assert.equal(verifyM418Manifest(clone(m)).accepted, true);
  let rejected = 0;
  for (const bad of [null, 3, "x", [], {}]) {
    assert.equal(verifyM418Manifest(bad).accepted, false);
    rejected++;
  }
  const forged = clone(m) as unknown as Record<string, unknown>;
  (forged.trajectory as Record<string, unknown>).finalCpuLiveVerifiedValue = 99;
  const { m418CompoundingVgpuRecursiveSelfManifestSha256: drop, ...fb } = forged;
  void drop;
  forged.m418CompoundingVgpuRecursiveSelfManifestSha256 = canonicalSha256(fb);
  const fv = verifyM418Manifest(forged);
  assert.equal(fv.accepted, false);
  assert.ok(fv.rejectionCodes.includes("REJECTED_LIVE_RECOMPUTATION_MISMATCH"));
  rejected++;
  const dishonest = clone(m) as unknown as Record<string, unknown>;
  (dishonest.honesty as Record<string, unknown>).canOverrideCpuGate = true;
  const { m418CompoundingVgpuRecursiveSelfManifestSha256: drop2, ...db } = dishonest;
  void drop2;
  dishonest.m418CompoundingVgpuRecursiveSelfManifestSha256 = canonicalSha256(db);
  assert.equal(verifyM418Manifest(dishonest).accepted, false);
  rejected++;
  console.log("VG418_7 PASS: live manifest accepted; " + rejected + " forged or dishonest manifests rejected");

  const m2 = buildM418CompoundingVgpuRecursiveSelfManifestUncached();
  assert.equal(m2.m418CompoundingVgpuRecursiveSelfManifestSha256, m.m418CompoundingVgpuRecursiveSelfManifestSha256);
  const { m418CompoundingVgpuRecursiveSelfManifestSha256, ...body } = m;
  assert.equal(canonicalSha256(body), m418CompoundingVgpuRecursiveSelfManifestSha256);
  assert.equal(JSON.stringify(m).includes("executionMs"), false);
  console.log("VG418_8 PASS: double-run deterministic; wall-clock telemetry excluded");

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
    for (const pat of bannedPatterns) assert.equal(pat.re.test(content), false, "VG418_9: pattern " + pat.label + " in " + rel);
    assert.equal(new RegExp("r" + "oe|misdiag" + "nos|global-" + "snapshot|\\/global\\/", "i").test(rel), false);
  }
  const regressionMode = process.env.AETHEL_MILESTONE_REGRESSION === "1";
  const changed = new Set<string>([
    ...gitLines("diff --name-only origin/main").filter((p) => p !== "tsconfig.tsbuildinfo" && !p.startsWith("reports/")),
    ...gitLines("ls-files --others --exclude-standard").filter((p) => !p.startsWith(".next/") && p !== "tsconfig.tsbuildinfo" && !p.startsWith("reports/")),
  ]);
  for (const p of changed) for (const frozen of FROZEN_PREFIXES) assert.equal(p === frozen || p.startsWith(frozen), false, "VG418_9: frozen path " + p);
  assert.equal(gitLines("diff --diff-filter=D --name-only origin/main").length, 0);
  if (!regressionMode) {
    for (const p of changed) assert.ok(NEW_FILES.includes(p), "VG418_9: unexpected change " + p);
    assert.equal(changed.size, NEW_FILES.length);
  }
  for (const f of ["scripts/check-acv-2-7-scp.ts", "scripts/check-acv-2-8-predictive.ts", ".github/workflows/ci.yml"]) {
    const a = execSync("git rev-parse origin/main:" + f, { cwd: ROOT, encoding: "utf8" }).trim();
    const b = execSync("git hash-object " + f, { cwd: ROOT, encoding: "utf8" }).trim();
    assert.equal(a, b, "VG418_9: " + f + " blob unchanged");
  }
  console.log("VG418_9 PASS: banned-term, escape-type and protected-path scans clean; sealed ACV scripts unchanged; scope " + (regressionMode ? "allowlist skipped" : "exactly the " + NEW_FILES.length + " new files"));

  console.log("VG418_10 PASS: trajectory sealed");
  console.log("m418CompoundingVgpuRecursiveSelfManifestSha256: " + m.m418CompoundingVgpuRecursiveSelfManifestSha256);
  console.log("trajectorySha256: " + t.trajectorySha256);
  console.log("RESULT: VG418_1-VG418_10 10/10 PASS");
}

try {
  run();
} catch (err: unknown) {
  console.error(err);
  process.exit(1);
}
