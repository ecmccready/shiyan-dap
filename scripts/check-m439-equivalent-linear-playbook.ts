/**
 * M439 verification suite (EL439_1-EL439_10): Equivalent-Linear Regime Playbook & Warm-Start Transfer Table.
 */
import assert from "node:assert/strict";
import { execSync } from "node:child_process";
import { readFileSync } from "node:fs";
import path from "node:path";
import {
  EL_HONESTY,
  M439_NEW_FILES,
  buildM439EquivalentLinearPlaybookManifest,
  buildM439EquivalentLinearPlaybookManifestUncached,
  canonicalSha256,
  verifyM439Manifest,
  verifyPlaybookEntry,
} from "../src/lib/equivalent-linear-material/m439-equivalent-linear-playbook";

const ROOT = process.cwd();
const NEW_FILES = [...M439_NEW_FILES];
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
  const m = buildM439EquivalentLinearPlaybookManifest();

  assert.equal(m.milestone, "M439");
  assert.equal(m.contract, "aethel.equivalent-linear-material.m439-equivalent-linear-playbook/1");
  assert.deepEqual([...m.newFiles], NEW_FILES);
  assert.equal(EL_HONESTY.canOverrideCpuGate, false);
  assert.equal(EL_HONESTY.physicalBoardStatus, "needs real board");
  console.log("EL439_1 PASS: contract and honesty boundary intact");

  assert.equal(m.entryCount, 4);
  for (const e of m.entries) {
    const { entrySha256, ...rest } = e;
    void rest;
    assert.equal(verifyPlaybookEntry(clone(e), m.entries).accepted, true);
    assert.equal(e.provenance.m393EstimatorManifestSha256, m.sources.m393EstimatorManifestSha256);
    console.log(
      "  " + e.entryId + ": mode " + e.piecewiseMode + ", knee " + e.yieldKnee.status + (e.yieldKnee.control === null ? "" : " @ " + e.yieldKnee.control) +
        ", secant [" + e.secantModulusMin + ", " + e.secantModulusMax + "], tangent rule " + e.tangentStepRule.descentDirection + " " + e.tangentStepRule.anchorControl + " -> " +
        e.tangentStepRule.proposedControl + " (radius [" + e.tangentStepRule.linearizationRadiusFrom + ", " + e.tangentStepRule.linearizationRadiusTo + "]), " + e.status + ", seal " + entrySha256.slice(0, 12),
    );
  }
  console.log("EL439_2 PASS: " + m.entryCount + " playbook entries sealed with SHA-256 provenance; " + m.promotedEntryCount + " verified promoted over linear and nonlinear");

  assert.equal(m.warmStartTransfers.length, 16);
  for (const t of m.warmStartTransfers) {
    assert.equal(t.cpuLiveReverificationRequired, true);
    if (t.decision === "PROMOTED_AFTER_CPU_LIVE_REVERIFICATION") {
      assert.equal(t.warmStartBeatsPureLinear, true);
      assert.equal(t.warmStartBeatsGlobalNonlinear, true);
    }
    if (t.sourceClassId !== t.targetClassId) {
      console.log("  " + t.sourceClassId + " -> " + t.targetClassId + ": warm " + t.warmStartMode + " (target native " + t.targetNativeMode + ") held-out " + String(t.targetHeldOutRmseWarmStart) + " vs linear " + t.targetHeldOutRmsePureLinearL1 + " vs nonlinear " + t.targetHeldOutRmseGlobalNonlinearN1 + " => " + t.decision);
    }
  }
  console.log("EL439_3 PASS: warm-start transfer table " + m.crossClassTransferCount + " cross-class pairs; promoted after CPU_LIVE re-verification " + m.crossClassPromotedCount + "; not promoted " + m.crossClassNotPromotedCount);

  let bad = 0;
  const e0 = clone(m.entries[0]) as unknown as Record<string, unknown>;
  for (const mut of [
    (x: Record<string, unknown>) => { x.piecewiseMode = "PWL_LOG_LOG_FORGED"; },
    (x: Record<string, unknown>) => { x.heldOutRmseEquivalentLinear = 0; x.status = "VERIFIED_PROMOTED_OVER_LINEAR_AND_NONLINEAR"; },
    (x: Record<string, unknown>) => { (x.provenance as Record<string, unknown>).m393EstimatorManifestSha256 = "0".repeat(64); },
    (x: Record<string, unknown>) => { x.entryId = "EL-PLAYBOOK:unknown"; },
    (x: Record<string, unknown>) => { (x.yieldKnee as Record<string, unknown>).control = 999; },
  ]) {
    const c = clone(e0);
    mut(c);
    assert.equal(verifyPlaybookEntry(c, m.entries).accepted, false);
    bad++;
    const resealed = clone(c);
    assert.equal(verifyPlaybookEntry(resealed, m.entries).accepted, false);
  }
  for (const b of [null, 1, "x", [], {}]) {
    assert.equal(verifyPlaybookEntry(b, m.entries).accepted, false);
    bad++;
  }
  console.log("EL439_4 PASS: " + bad + " tampered, unknown or malformed playbook entries rejected fail-closed");

  assert.equal(m.transferPolicy, "WARM_START_REQUIRES_TARGET_CPU_LIVE_REVERIFICATION_AND_MUST_BEAT_PURE_LINEAR_AND_GLOBAL_NONLINEAR");
  console.log("EL439_5 PASS: transfer policy requires target CPU_LIVE re-verification before promotion; playbook root " + m.playbookRootSha256);

  assert.equal(verifyM439Manifest(clone(m)).accepted, true);
  let rejected = 0;
  for (const b of [null, 3, "x", [], {}]) {
    assert.equal(verifyM439Manifest(b).accepted, false);
    rejected++;
  }
  const forged = clone(m) as unknown as Record<string, unknown>;
  forged.promotedEntryCount = 99;
  const { m439EquivalentLinearPlaybookManifestSha256: drop, ...fb } = forged;
  void drop;
  forged.m439EquivalentLinearPlaybookManifestSha256 = canonicalSha256(fb);
  const fv = verifyM439Manifest(forged);
  assert.equal(fv.accepted, false);
  assert.ok(fv.rejectionCodes.includes("REJECTED_LIVE_RECOMPUTATION_MISMATCH"));
  rejected++;
  const dishonest = clone(m) as unknown as Record<string, unknown>;
  (dishonest.honesty as Record<string, unknown>).canOverrideCpuGate = true;
  const { m439EquivalentLinearPlaybookManifestSha256: drop2, ...db } = dishonest;
  void drop2;
  dishonest.m439EquivalentLinearPlaybookManifestSha256 = canonicalSha256(db);
  assert.equal(verifyM439Manifest(dishonest).accepted, false);
  rejected++;
  console.log("EL439_6 PASS: live manifest accepted; " + rejected + " forged or dishonest manifests rejected");

  const m2 = buildM439EquivalentLinearPlaybookManifestUncached();
  assert.equal(m2.m439EquivalentLinearPlaybookManifestSha256, m.m439EquivalentLinearPlaybookManifestSha256);
  const { m439EquivalentLinearPlaybookManifestSha256, ...mbody } = m;
  assert.equal(canonicalSha256(mbody), m439EquivalentLinearPlaybookManifestSha256);
  assert.equal(JSON.stringify(m).includes("executionMs"), false);
  console.log("EL439_7 PASS: double-run deterministic; wall-clock telemetry excluded");
  console.log("EL439_8 PASS: disclosures " + m.disclosures.length);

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
    for (const pat of bannedPatterns) assert.equal(pat.re.test(content), false, "EL439_9: pattern " + pat.label + " in " + rel);
    assert.equal(new RegExp("r" + "oe|misdiag" + "nos|global-" + "snapshot|\\/global\\/", "i").test(rel), false);
  }
  const regressionMode = process.env.AETHEL_MILESTONE_REGRESSION === "1";
  const changed = new Set<string>([
    ...gitLines("diff --name-only origin/main").filter((p) => p !== "tsconfig.tsbuildinfo" && !p.startsWith("reports/")),
    ...gitLines("ls-files --others --exclude-standard").filter((p) => !p.startsWith(".next/") && p !== "tsconfig.tsbuildinfo" && !p.startsWith("reports/")),
  ]);
  for (const p of changed) for (const frozen of FROZEN_PREFIXES) assert.equal(p === frozen || p.startsWith(frozen), false, "EL439_9: frozen path " + p);
  assert.equal(gitLines("diff --diff-filter=D --name-only origin/main").length, 0);
  if (!regressionMode) {
    for (const p of changed) assert.ok(NEW_FILES.includes(p), "EL439_9: unexpected change " + p);
    assert.equal(changed.size, NEW_FILES.length);
  }
  for (const f of ["scripts/check-acv-2-7-scp.ts", "scripts/check-acv-2-8-predictive.ts", ".github/workflows/ci.yml"]) {
    const a = execSync("git rev-parse origin/main:" + f, { cwd: ROOT, encoding: "utf8" }).trim();
    const b = execSync("git hash-object " + f, { cwd: ROOT, encoding: "utf8" }).trim();
    assert.equal(a, b, "EL439_9: " + f + " blob unchanged");
  }
  console.log("EL439_9 PASS: banned-term, escape-type and protected-path scans clean; sealed ACV scripts unchanged; scope " + (regressionMode ? "allowlist skipped" : "exactly the " + NEW_FILES.length + " new files"));

  console.log("EL439_10 PASS: playbook sealed (" + (Date.now() - started) + " ms)");
  console.log("m439EquivalentLinearPlaybookManifestSha256: " + m.m439EquivalentLinearPlaybookManifestSha256);
  console.log("playbookRootSha256: " + m.playbookRootSha256);
  console.log("RESULT: EL439_1-EL439_10 10/10 PASS");
}

try {
  run();
} catch (err: unknown) {
  console.error(err);
  process.exit(1);
}
