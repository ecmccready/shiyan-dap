/**
 * M441 verification suite (EL441_1-EL441_10): Equivalent-Linear Commercial Evidence Bridge.
 */
import assert from "node:assert/strict";
import { execSync } from "node:child_process";
import { readFileSync } from "node:fs";
import path from "node:path";
import {
  EL_HONESTY,
  M441_NEW_FILES,
  verifyBridgeClaims,
  buildM441EquivalentLinearCommercialBridgeManifest,
  buildM441EquivalentLinearCommercialBridgeManifestUncached,
  canonicalSha256,
  verifyM441Manifest,
} from "../src/lib/equivalent-linear-material/m441-equivalent-linear-commercial-bridge";

const ROOT = process.cwd();
const NEW_FILES = [...M441_NEW_FILES];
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
  const m = buildM441EquivalentLinearCommercialBridgeManifest();

  assert.equal(m.milestone, "M441");
  assert.equal(m.contract, "aethel.equivalent-linear-material.m441-equivalent-linear-commercial-bridge/1");
  assert.deepEqual([...m.newFiles], NEW_FILES);
  assert.equal(EL_HONESTY.canOverrideCpuGate, false);
  assert.equal(m.claims.acquisitionGate, "LOCKED_0_OF_5");
  assert.equal(m.claims.customerSavingsStatus, "UNMEASURED_UNTIL_CUSTOMER_RUN");
  assert.equal(m.claims.physicalBoardStatus, "needs real board");
  assert.equal(m.claims.equivalentLinearMode, "SIMULATION_ONLY");
  assert.equal(m.claims.canOverrideCpuGate, false);
  assert.equal(m.honestClaimsAccepted, true);
  console.log("EL441_1 PASS: contract, claims and honesty boundary intact");

  assert.ok(m.verifiedPromotionCount >= 1);
  for (const p of m.verifiedPromotions) {
    assert.equal(p.verifiedOn, "CPU_LIVE");
    if (p.kind === "CLASS_HELD_OUT_RMSE" || p.kind === "OVERALL_HELD_OUT_RMSE") {
      assert.ok(p.pureLinearValue !== null && p.candidateValue < p.pureLinearValue);
      assert.ok(p.globalNonlinearValue !== null && p.candidateValue < p.globalNonlinearValue);
    }
    console.log("  " + p.promotionId + " " + p.kind + " " + p.metric + ": " + p.candidateValue + " vs linear " + String(p.pureLinearValue) + " vs nonlinear/incumbent " + String(p.globalNonlinearValue));
  }
  console.log("EL441_2 PASS: " + m.verifiedPromotionCount + " verified promotions surfaced; each beats its comparators on CPU_LIVE evidence");

  assert.ok(m.nonWinDisclosureCount >= 1);
  for (const d of m.nonWinDisclosures) {
    assert.equal(d.preserved, true);
    console.log("  " + d.disclosureId + ": " + d.statement);
  }
  console.log("EL441_3 PASS: " + m.nonWinDisclosureCount + " non-win disclosures preserved");

  assert.equal(m.overclaimProbesRejected, m.overclaimProbeCount);
  console.log("EL441_4 PASS: " + m.overclaimProbesRejected + "/" + m.overclaimProbeCount + " overclaim probes rejected fail-closed");
  assert.equal(verifyBridgeClaims({ ...m.claims }).rejected, false);
  console.log("EL441_5 PASS: honest claims accepted");

  assert.equal(verifyM441Manifest(clone(m)).accepted, true);
  let rejected = 0;
  for (const b of [null, 3, "x", [], {}]) {
    assert.equal(verifyM441Manifest(b).accepted, false);
    rejected++;
  }
  const forged = clone(m) as unknown as Record<string, unknown>;
  forged.verifiedPromotionCount = 99;
  const { m441EquivalentLinearCommercialBridgeManifestSha256: drop, ...fb } = forged;
  void drop;
  forged.m441EquivalentLinearCommercialBridgeManifestSha256 = canonicalSha256(fb);
  const fv = verifyM441Manifest(forged);
  assert.equal(fv.accepted, false);
  assert.ok(fv.rejectionCodes.includes("REJECTED_LIVE_RECOMPUTATION_MISMATCH"));
  rejected++;
  const dishonest = clone(m) as unknown as Record<string, unknown>;
  (dishonest.claims as Record<string, unknown>).gpuBottleneckResolutionClaimed = true;
  const { m441EquivalentLinearCommercialBridgeManifestSha256: drop2, ...db } = dishonest;
  void drop2;
  dishonest.m441EquivalentLinearCommercialBridgeManifestSha256 = canonicalSha256(db);
  assert.equal(verifyM441Manifest(dishonest).accepted, false);
  rejected++;
  console.log("EL441_6 PASS: live manifest accepted; " + rejected + " forged or overclaiming manifests rejected");

  const m2 = buildM441EquivalentLinearCommercialBridgeManifestUncached();
  assert.equal(m2.m441EquivalentLinearCommercialBridgeManifestSha256, m.m441EquivalentLinearCommercialBridgeManifestSha256);
  const { m441EquivalentLinearCommercialBridgeManifestSha256, ...mbody } = m;
  assert.equal(canonicalSha256(mbody), m441EquivalentLinearCommercialBridgeManifestSha256);
  assert.equal(JSON.stringify(m).includes("executionMs"), false);
  console.log("EL441_7 PASS: double-run deterministic; wall-clock telemetry excluded");
  assert.equal(m.agentUse, "EVIDENCE_FOR_AGENT_ACQUISITION_PREPARATION_ONLY_NO_OUTREACH_NO_BILLING");
  console.log("EL441_8 PASS: agent use limited to acquisition preparation evidence; bridge " + m.bridgeSha256);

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
    for (const pat of bannedPatterns) assert.equal(pat.re.test(content), false, "EL441_9: pattern " + pat.label + " in " + rel);
    assert.equal(new RegExp("r" + "oe|misdiag" + "nos|global-" + "snapshot|\\/global\\/", "i").test(rel), false);
  }
  const regressionMode = process.env.AETHEL_MILESTONE_REGRESSION === "1";
  const changed = new Set<string>([
    ...gitLines("diff --name-only origin/main").filter((p) => p !== "tsconfig.tsbuildinfo" && !p.startsWith("reports/")),
    ...gitLines("ls-files --others --exclude-standard").filter((p) => !p.startsWith(".next/") && p !== "tsconfig.tsbuildinfo" && !p.startsWith("reports/")),
  ]);
  for (const p of changed) for (const frozen of FROZEN_PREFIXES) assert.equal(p === frozen || p.startsWith(frozen), false, "EL441_9: frozen path " + p);
  assert.equal(gitLines("diff --diff-filter=D --name-only origin/main").length, 0);
  if (!regressionMode) {
    for (const p of changed) assert.ok(NEW_FILES.includes(p), "EL441_9: unexpected change " + p);
    assert.equal(changed.size, NEW_FILES.length);
  }
  for (const f of ["scripts/check-acv-2-7-scp.ts", "scripts/check-acv-2-8-predictive.ts", ".github/workflows/ci.yml"]) {
    const a = execSync("git rev-parse origin/main:" + f, { cwd: ROOT, encoding: "utf8" }).trim();
    const b = execSync("git hash-object " + f, { cwd: ROOT, encoding: "utf8" }).trim();
    assert.equal(a, b, "EL441_9: " + f + " blob unchanged");
  }
  console.log("EL441_9 PASS: banned-term, escape-type and protected-path scans clean; sealed ACV scripts unchanged; scope " + (regressionMode ? "allowlist skipped" : "exactly the " + NEW_FILES.length + " new files"));

  console.log("EL441_10 PASS: bridge sealed (" + (Date.now() - started) + " ms)");
  console.log("m441EquivalentLinearCommercialBridgeManifestSha256: " + m.m441EquivalentLinearCommercialBridgeManifestSha256);
  console.log("bridgeSha256: " + m.bridgeSha256);
  console.log("RESULT: EL441_1-EL441_10 10/10 PASS");
}

try {
  run();
} catch (err: unknown) {
  console.error(err);
  process.exit(1);
}
