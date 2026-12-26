/**
 * M401 verification suite (NF401_1-NF401_10): Compute/Silicon Virtual Asset Commercial Bridge.
 */
import assert from "node:assert/strict";
import { execSync } from "node:child_process";
import { readFileSync } from "node:fs";
import path from "node:path";
import {
  M401_HONEST_CLAIMS,
  M401_HONESTY,
  M401_NEW_FILES,
  buildM401VirtualAssetCommercialBridgeManifest,
  buildM401VirtualAssetCommercialBridgeManifestUncached,
  canonicalSha256,
  evaluateCommercialClaims,
  verifyM401Manifest,
} from "../src/lib/nonlinear-foundry/m401-virtual-asset-commercial-bridge";

const ROOT = process.cwd();
const NEW_FILES = [...M401_NEW_FILES];
const FROZEN_PREFIXES = [
  "src/lib/level4/", "hw/scp4d/", "src/scp/", "src/app/api/v1/runs", "src/app/api/v1/exec/",
  "src/lib/aethel-v1/", "src/lib/aethel-exec/", "src/core/", "reports/", "src/acv/", "fixtures/",
  "README.md", "package.json", "package-lock.json", "db/migrations", "next.config.ts", ".github/",
  "src/lib/customer-execution/", "src/lib/agent-workload-loop/", "src/lib/production-execution/",
  "src/lib/nonlinear-compute-dynamics/", "src/app/workbench/",
];

function gitLines(args: string): string[] {
  return execSync("git " + args, { cwd: ROOT, encoding: "utf8" }).split("\n").map((l) => l.trim()).filter((l) => l.length > 0);
}

function clone<T>(v: T): T {
  return JSON.parse(JSON.stringify(v)) as T;
}

const r4 = (v: number): number => Math.round(v * 1e4) / 1e4;

function run(): void {
  const m = buildM401VirtualAssetCommercialBridgeManifest();

  // NF401_1
  assert.equal(m.milestone, "M401");
  assert.equal(m.contract, "aethel.nonlinear-foundry.m401-virtual-asset-commercial-bridge/1");
  assert.deepEqual([...m.newFiles], NEW_FILES);
  assert.equal(M401_HONESTY.evidenceOnly, true);
  assert.equal(M401_HONESTY.canOverrideCpuGate, false);
  assert.equal(M401_HONESTY.acquisitionGate, "LOCKED_0_OF_5");
  assert.equal(M401_HONESTY.customerSavingsStatus, "UNMEASURED_UNTIL_CUSTOMER_RUN");
  assert.equal(M401_HONESTY.physicalBoardStatus, "needs real board");
  console.log("NF401_1 PASS: contract and required commercial boundaries intact");

  // NF401_2: virtual asset scope
  const v = m.virtualAsset;
  assert.equal(v.vertical, "COMPUTE_SILICON");
  assert.deepEqual(v.components.map((c) => c.componentId), ["MULTISCALE_VIRTUAL_CHIP", "BLACK_MATTER_VIRTUAL_MATERIAL", "BLACK_ENERGY_SURFACE_MODEL"]);
  for (const c of v.components) {
    assert.equal(c.mode, "SIMULATION_ONLY");
    assert.equal(c.physicalSiliconRequired, false);
    assert.equal(c.externalCeilingAssumed, false);
  }
  assert.deepEqual([...v.scales], ["CELL", "CLUSTER", "GLOBAL"]);
  assert.equal(v.replacesCustomerPipeline, false);
  console.log("NF401_2 PASS: virtual asset scoped as Multiscale Virtual Chip + Black Matter virtual material + Black Energy surface model");

  // NF401_3: pipeline
  assert.deepEqual(m.stages.map((s) => s.stage), ["ASSESSMENT", "PROOF", "ACCEPTANCE", "PILOT_LICENSE"]);
  for (const s of m.stages) {
    assert.equal(s.governingSubstrate, "CPU_LIVE");
    assert.equal(s.virtualAssetRole, "ADDED_SIMULATION_ONLY_EVIDENCE");
    assert.equal(s.authorized, false);
    assert.equal(s.canOverrideCpuGate, false);
  }
  assert.equal(m.stages[2].customerFacingStatus, "BLOCKED_FAIL_CLOSED_UNTIL_CUSTOMER_RUN");
  console.log("NF401_3 PASS: Assessment -> Proof -> Acceptance -> Pilot / License scoped with CPU_LIVE governing and nothing authorized");

  // NF401_4: honest findings
  const f = m.findings;
  assert.equal(f.m376NonlinearReducesInteriorRmse, false);
  assert.equal(r4(f.m376InteriorNonlinearRmse), 0.3866);
  assert.equal(r4(f.m376InteriorLinearRmse), 0.3769);
  assert.equal(r4(f.blackEnergySurfaceInteriorRmse), 0.2105);
  assert.equal(f.blackEnergySurfaceBeatsLinearInteriorRmse, true);
  assert.equal(f.remainingStrictRankInversions, 1);
  assert.equal(f.remainingUnresolvedRankTies, 4);
  assert.equal(f.measuredOnGpu, false);
  assert.equal(f.claimedParityOrSpeedupOverBlackwell, false);
  console.log("NF401_4 PASS: findings disclosed honestly (M376 interior gap, surface 0.2105, remaining rank issues, no GPU claim)");

  // NF401_5: overclaim probes
  assert.equal(evaluateCommercialClaims(M401_HONEST_CLAIMS).accepted, true);
  assert.equal(m.honestClaimsAccepted, true);
  assert.ok(m.overclaimProbeCount >= 16);
  assert.equal(m.allOverclaimProbesRejectedFailClosed, true);
  console.log("NF401_5 PASS: honest claims accepted; " + m.overclaimProbesRejectedCount + "/" + m.overclaimProbeCount + " overclaim probes rejected fail-closed");

  // NF401_6: manifest verification
  assert.equal(verifyM401Manifest(clone(m)).accepted, true);
  let rejected = 0;
  for (const bad of [null, 3, "x", [], {}]) {
    assert.equal(verifyM401Manifest(bad).accepted, false);
    rejected++;
  }
  const forged = clone(m) as unknown as Record<string, unknown>;
  (forged.claims as Record<string, unknown>).acquisitionGate = "OPEN";
  const { m401VirtualAssetCommercialBridgeManifestSha256: drop, ...fb } = forged;
  void drop;
  forged.m401VirtualAssetCommercialBridgeManifestSha256 = canonicalSha256(fb);
  const fv = verifyM401Manifest(forged);
  assert.equal(fv.accepted, false);
  assert.ok(fv.rejectionCodes.includes("REJECTED_ACQUISITION_GATE_OPENED"));
  rejected++;
  console.log("NF401_6 PASS: live manifest accepted; " + rejected + " forged manifests rejected (including a resealed gate opening)");

  // NF401_7: posture
  assert.equal(m.commercialPosture.acquisitionGate, "LOCKED_0_OF_5");
  assert.equal(m.commercialPosture.customerSavingsStatus, "UNMEASURED_UNTIL_CUSTOMER_RUN");
  assert.equal(m.commercialPosture.physicalBoardStatus, "needs real board");
  assert.equal(m.commercialPosture.pilotLicenseStatus, "NOT_AUTHORIZED_REQUIRES_HUMAN_COMMERCIAL_APPROVAL");
  console.log("NF401_7 PASS: commercial posture LOCKED_0_OF_5, savings unmeasured, pilot/license not authorized");

  // NF401_8: determinism
  const m2 = buildM401VirtualAssetCommercialBridgeManifestUncached();
  assert.equal(m2.m401VirtualAssetCommercialBridgeManifestSha256, m.m401VirtualAssetCommercialBridgeManifestSha256);
  const { m401VirtualAssetCommercialBridgeManifestSha256, ...body } = m;
  assert.equal(canonicalSha256(body), m401VirtualAssetCommercialBridgeManifestSha256);
  assert.equal(JSON.stringify(m).includes("executionMs"), false);
  console.log("NF401_8 PASS: double-run deterministic; wall-clock telemetry excluded");

  // NF401_9: hygiene and scope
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
    for (const pat of bannedPatterns) assert.equal(pat.re.test(content), false, "NF401_9: pattern " + pat.label + " in " + rel);
    assert.equal(new RegExp("r" + "oe|misdiag" + "nos|global-" + "snapshot|\\/global\\/", "i").test(rel), false);
  }
  const regressionMode = process.env.AETHEL_MILESTONE_REGRESSION === "1";
  const changed = new Set<string>([
    ...gitLines("diff --name-only origin/main").filter((p) => p !== "tsconfig.tsbuildinfo" && !p.startsWith("reports/")),
    ...gitLines("ls-files --others --exclude-standard").filter((p) => !p.startsWith(".next/") && p !== "tsconfig.tsbuildinfo" && !p.startsWith("reports/")),
  ]);
  for (const p of changed) for (const frozen of FROZEN_PREFIXES) assert.equal(p === frozen || p.startsWith(frozen), false, "NF401_9: frozen path " + p);
  assert.equal(gitLines("diff --diff-filter=D --name-only origin/main").length, 0);
  if (!regressionMode) {
    for (const p of changed) assert.ok(NEW_FILES.includes(p), "NF401_9: unexpected change " + p);
    assert.equal(changed.size, NEW_FILES.length);
  }
  for (const f of ["scripts/check-acv-2-7-scp.ts", "scripts/check-acv-2-8-predictive.ts", ".github/workflows/ci.yml"]) {
    const a = execSync("git rev-parse origin/main:" + f, { cwd: ROOT, encoding: "utf8" }).trim();
    const b = execSync("git hash-object " + f, { cwd: ROOT, encoding: "utf8" }).trim();
    assert.equal(a, b, "NF401_9: " + f + " blob unchanged");
  }
  console.log("NF401_9 PASS: banned-term, escape-type and protected-path scans clean; sealed ACV scripts unchanged; scope " + (regressionMode ? "allowlist skipped" : "exactly the 2 new M401 files"));

  // NF401_10: seals
  for (const c of m.virtualAsset.components) {
    const { componentSha256, ...cb } = c;
    assert.equal(canonicalSha256(cb), componentSha256);
  }
  console.log("NF401_10 PASS: component seals intact");
  console.log("m401VirtualAssetCommercialBridgeManifestSha256: " + m.m401VirtualAssetCommercialBridgeManifestSha256);
  console.log("RESULT: NF401_1-NF401_10 10/10 PASS");
}

try {
  run();
} catch (err: unknown) {
  console.error(err);
  process.exit(1);
}
