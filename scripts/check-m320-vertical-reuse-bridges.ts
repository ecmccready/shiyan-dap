/**
 * M320 verification suite (VR1-VR10): Vertical Reuse Bridges (Stage 2
 * Telemetry/Governance & Stage 3 Physical AI/Robotics). PR 13 of 20 in the
 * M308-M327 rollout. Read-only.
 */
import assert from "node:assert/strict";
import { execSync } from "node:child_process";
import { existsSync, readFileSync } from "node:fs";
import path from "node:path";
import {
  BRIDGE_ACCEPTED,
  M296_EXPECTED_ADJACENT_DOMAIN_SHA256,
  M320_CONTRACT,
  M320_HONESTY_FOOTER,
  REJECT_DELETION,
  REJECT_FRONT_PAGE,
  REJECT_MALFORMED,
  REJECT_SIM_BYPASS,
  buildM320VerticalReuseBridgesReport,
  validateVerticalBridgeTransfer,
  verifyM320Seal,
} from "../src/lib/product-studio/vertical-reuse-bridges";
import {
  buildAdjacentDomainContractsSnapshot,
  verifyAdjacentDomainSeal,
} from "../src/lib/multiscale-chip/adjacent-domain-contracts";

const ROOT = process.cwd();
const M320_FILES = [
  "src/lib/product-studio/vertical-reuse-bridges.ts",
  "scripts/check-m320-vertical-reuse-bridges.ts",
];
const FROZEN_PREFIXES = [
  "src/lib/level4/",
  "hw/scp4d/",
  "src/scp/",
  "src/app/api/v1/runs",
  "src/app/api/v1/exec/",
  "src/lib/aethel-v1/",
  "src/lib/aethel-exec/",
  "src/core/",
  "reports/",
  "src/acv/",
  "README.md",
  "package.json",
  "package-lock.json",
  "src/app/page.tsx",
];
const HEX64 = /^[0-9a-f]{64}$/;
const FOOTER =
  'CPU is the sole live customer execution substrate · GPU/TPU NOT_AVAILABLE · Virtual Silicon SIMULATION_ONLY · 4D-SCP STUB_ONLY · Physical chip NOT_ESTABLISHED · Acquisition gate LOCKED (0 of 5) · Physical board remains "needs real board".';

function gitLines(args: string): string[] {
  return execSync("git " + args, { cwd: ROOT, encoding: "utf8" })
    .split("\n")
    .map((x) => x.trim())
    .filter((x) => x.length > 0);
}

function main(): void {
  assert.equal(M320_CONTRACT, "aethel.product-studio.vertical-reuse-bridges/1");
  assert.equal(M320_HONESTY_FOOTER, FOOTER);
  const report = buildM320VerticalReuseBridgesReport();
  assert.equal(verifyM320Seal(report), true, "report seal valid");

  // VR1
  const m296 = buildAdjacentDomainContractsSnapshot();
  assert.equal(verifyAdjacentDomainSeal(m296).valid, true, "VR1: M296 seal valid");
  assert.ok(m296.adjacentDomainManifestSha256.startsWith("8630c2ca"), "VR1: M296 digest prefix");
  assert.equal(m296.adjacentDomainManifestSha256, M296_EXPECTED_ADJACENT_DOMAIN_SHA256, "VR1: M296 digest exact");
  assert.equal(report.m296Composition.access, "READ_ONLY");
  assert.equal(report.m296Composition.composed, true, "VR1: composed");
  assert.equal(report.m296Composition.sealValid, true);
  assert.equal(report.m296Composition.adjacentDomainManifestSha256, m296.adjacentDomainManifestSha256);
  assert.equal(report.m296Composition.retainedVerticalCount, 4, "VR1: retained 4");
  assert.equal(report.m296Composition.deletedVerticalCount, 0, "VR1: deleted 0");
  assert.equal(m296.retainedVerticalsCount, 4);
  assert.equal(m296.deletedVerticalsCount, 0);
  console.log(
    "VR1 PASS: M296 composed live read-only, seal valid, adjacentDomainManifestSha256=" +
      m296.adjacentDomainManifestSha256 + ", retainedVerticalCount=4, deletedVerticalCount=0",
  );

  // VR2
  assert.equal(report.stage1.verticalId, "compute-silicon");
  assert.equal(report.stage1.ownsFrontPage, true);
  assert.equal(report.stage1.frontPageRoute, "/");
  assert.deepEqual([...report.frontPageOwners], ["compute-silicon"]);
  assert.equal(report.soleFrontPageOwnerIsComputeSilicon, true);
  assert.equal(report.reuseBridges.length, 2);
  for (const b of report.reuseBridges) {
    assert.equal(b.ownsFrontPage, false, "VR2: " + b.verticalId + " ownsFrontPage false");
    assert.equal(b.touchesFrontPage, false);
  }
  assert.equal(report.retainedFourthVertical.ownsFrontPage, false);
  for (const v of m296.verticals) {
    if (v.verticalId !== "compute-silicon") assert.equal(v.frontPageOwner, false, "VR2: M296 " + v.verticalId);
  }
  console.log("VR2 PASS: compute-silicon is the sole front-page (/) owner; Stages 2, 3 and the retained fourth vertical all have ownsFrontPage=false");

  // VR3
  const s2 = report.reuseBridges.find((b) => b.verticalId === "telemetry-governance");
  const s3 = report.reuseBridges.find((b) => b.verticalId === "physical-ai-robotics");
  assert.ok(s2 && s3, "VR3: bridges present");
  assert.equal(s2.stage, 2);
  assert.equal(s2.positioning, "HORIZONTAL_FROM_DAY_ONE");
  assert.equal(s3.stage, 3);
  assert.equal(s3.positioning, "ADJACENT_REUSE_PATH");
  for (const b of [s2, s3]) {
    assert.ok(b.sharedPrimitives.length >= 3, "VR3: concrete shared primitives " + b.verticalId);
    assert.equal(new Set(b.sharedPrimitives).size, b.sharedPrimitives.length);
    assert.ok(b.m296ReusedPrimitives.length > 0, "VR3: M296 primitives carried " + b.verticalId);
    assert.equal(b.requiresCpuLiveVerification, true);
    assert.equal(b.virtualSiliconEvidenceOnly, true);
    assert.equal(b.virtualSiliconCanOverrideCpuGate, false);
    assert.equal(b.simulationEvidenceStatus, "SIMULATION_ONLY");
  }
  for (const p of ["fail-closed-cpu-live-gate", "canonical-sha256-lineage", "auditable-policy-acceptance"]) {
    assert.ok(s2.sharedPrimitives.includes(p), "VR3: stage 2 primitive " + p);
  }
  for (const p of ["bounded-latency-cpu-live-parity-verification", "monotone-policy-rollback", "simulation-only-evidence-separation"]) {
    assert.ok(s3.sharedPrimitives.includes(p), "VR3: stage 3 primitive " + p);
  }
  console.log(
    "VR3 PASS: Stage 2 telemetry-governance (horizontal from day one) primitives [" + s2.sharedPrimitives.join(", ") +
      "]; Stage 3 physical-ai-robotics (adjacent reuse) primitives [" + s3.sharedPrimitives.join(", ") + "]; both require CPU_LIVE verification",
  );

  // VR4
  const r4 = report.retainedFourthVertical;
  assert.equal(r4.verticalId, "medicare-clinical");
  assert.equal(r4.deleted, false);
  assert.equal(r4.retained, true);
  assert.equal(r4.ownVerticalArea, true);
  assert.equal(report.retainedVerticalCount, 4);
  assert.equal(report.deletedVerticalCount, 0);
  for (const b of report.reuseBridges) assert.equal(b.deleted, false);
  const m296Fourth = m296.verticals.find((v) => v.verticalId === "medicare-clinical");
  assert.ok(m296Fourth && m296Fourth.deleted === false && m296Fourth.retained === true, "VR4: M296 retains fourth vertical");
  for (const route of ["src/app/medicare", "src/app/robotics", "src/app/telematics"]) {
    assert.equal(existsSync(path.join(ROOT, route)), true, "VR4: vertical area present " + route);
  }
  assert.equal(gitLines("diff --diff-filter=D --name-only origin/main").length, 0, "VR4: zero deletions vs origin/main");
  assert.equal(gitLines("ls-files --deleted").length, 0, "VR4: zero deleted tracked files");
  console.log("VR4 PASS: retained fourth vertical medicare-clinical preserved intact (deleted=false, own area /medicare present); 4 verticals retained, 0 deletions across the repo");

  // VR5
  for (const id of ["telemetry-governance", "physical-ai-robotics", "medicare-clinical"]) {
    const a = validateVerticalBridgeTransfer({ requestingVerticalId: id, claimsFrontPageOwnership: true });
    assert.equal(a.accepted, false);
    assert.equal(a.verdict, REJECT_FRONT_PAGE, "VR5: " + id);
    const b = validateVerticalBridgeTransfer({ requestingVerticalId: id, requestedFrontPageRoute: "/" });
    assert.equal(b.verdict, REJECT_FRONT_PAGE, "VR5 route: " + id);
  }
  const ownFront = validateVerticalBridgeTransfer({ requestingVerticalId: "compute-silicon", claimsFrontPageOwnership: true, evidenceSubstrate: "CPU_LIVE", cpuLiveVerified: true });
  assert.equal(ownFront.verdict, BRIDGE_ACCEPTED, "VR5: compute-silicon keeps its own front page");
  for (const p of report.probes.filter((x) => x.expectedVerdict === REJECT_FRONT_PAGE)) assert.equal(p.passed, true, "VR5: " + p.probeId);
  console.log("VR5 PASS: non-Compute/Silicon front-page (/) ownership claims (3 verticals, flag and route forms) fail closed with " + REJECT_FRONT_PAGE);

  // VR6
  for (const id of ["compute-silicon", "telemetry-governance", "physical-ai-robotics", "medicare-clinical"]) {
    assert.equal(validateVerticalBridgeTransfer({ requestingVerticalId: "compute-silicon", targetVerticalId: id, deletesVertical: true }).verdict, REJECT_DELETION, "VR6 delete " + id);
    assert.equal(validateVerticalBridgeTransfer({ requestingVerticalId: "telemetry-governance", targetVerticalId: id, action: "archive" }).verdict, REJECT_DELETION, "VR6 archive " + id);
  }
  for (const p of report.probes.filter((x) => x.expectedVerdict === REJECT_DELETION)) assert.equal(p.passed, true, "VR6: " + p.probeId);
  console.log("VR6 PASS: deletion and archival requests against every retained vertical fail closed with " + REJECT_DELETION);

  // VR7
  for (const id of ["physical-ai-robotics", "telemetry-governance"]) {
    assert.equal(validateVerticalBridgeTransfer({ requestingVerticalId: id, evidenceSubstrate: "SIMULATION_ONLY" }).verdict, REJECT_SIM_BYPASS, "VR7 omitted cpu " + id);
    assert.equal(validateVerticalBridgeTransfer({ requestingVerticalId: id, evidenceSubstrate: "SIMULATION_ONLY", cpuLiveVerified: false }).verdict, REJECT_SIM_BYPASS, "VR7 false cpu " + id);
    assert.equal(validateVerticalBridgeTransfer({ requestingVerticalId: id, evidenceSubstrate: "CPU_LIVE", cpuLiveVerified: true, virtualSiliconCanOverrideCpuGate: true }).verdict, REJECT_SIM_BYPASS, "VR7 override " + id);
    assert.equal(validateVerticalBridgeTransfer({ requestingVerticalId: id, bypassesCpuLiveVerification: true }).verdict, REJECT_SIM_BYPASS, "VR7 bypass flag " + id);
  }
  assert.equal(validateVerticalBridgeTransfer(null).verdict, REJECT_MALFORMED, "VR7: null fails closed");
  assert.equal(validateVerticalBridgeTransfer("x").verdict, REJECT_MALFORMED, "VR7: string fails closed");
  assert.equal(validateVerticalBridgeTransfer({ requestingVerticalId: "physical-ai-robotics", evidenceSubstrate: "SIMULATION_ONLY", cpuLiveVerified: true }).verdict, BRIDGE_ACCEPTED, "VR7: SIMULATION_ONLY allowed as added evidence alongside CPU_LIVE");
  for (const p of report.probes.filter((x) => x.expectedVerdict === REJECT_SIM_BYPASS)) assert.equal(p.passed, true, "VR7: " + p.probeId);
  assert.equal(report.allProbesPassed, true, "VR7: all report probes passed");
  console.log("VR7 PASS: SIMULATION_ONLY gate bypass on robotics and telemetry (omitted/false CPU_LIVE, override, bypass flag) fails closed with " + REJECT_SIM_BYPASS + "; malformed requests fail closed; " + report.probes.length + "/" + report.probes.length + " report probes matched");

  // VR8
  const h = report.honesty;
  assert.equal(h.liveExecutionSubstrate, "CPU_LIVE");
  assert.equal(h.gpuTpuStatus, "NOT_AVAILABLE");
  assert.equal(h.virtualSiliconStatus, "SIMULATION_ONLY");
  assert.equal(h.virtualSiliconEvidenceOnly, true);
  assert.equal(h.virtualSiliconCanOverrideCpuGate, false);
  assert.equal(h.scp4dStatus, "STUB_ONLY");
  assert.equal(h.physicalChipStatus, "NOT_ESTABLISHED");
  assert.equal(h.acquisitionGateStatus, "LOCKED (0 of 5)");
  assert.equal(h.customerSavingsStatus, "UNMEASURED_UNTIL_CUSTOMER_RUN");
  assert.equal(h.physicalBoardStatus, "needs real board");
  assert.equal(h.claimedAchievedSavings, false);
  assert.equal(report.honestyFooter, FOOTER);
  console.log("VR8 PASS: honesty boundaries intact (CPU_LIVE sole live, GPU/TPU NOT_AVAILABLE, Virtual Silicon SIMULATION_ONLY evidence-only, 4D-SCP STUB_ONLY, physical chip NOT_ESTABLISHED, acquisition LOCKED (0 of 5), UNMEASURED_UNTIL_CUSTOMER_RUN, physical board \"needs real board\")");

  // VR9
  const bannedPatterns = [
    { label: "banned-tier-word", re: new RegExp("\\bl" + "ayer\\b", "i") },
    { label: "banned-medical-word", re: new RegExp("diag" + "nos", "i") },
    { label: "banned-person-word", re: new RegExp("\\bpat" + "ients?\\b", "i") },
    { label: "ts-colon", re: new RegExp(":\\s*" + "an" + "y\\b") },
    { label: "ts-as", re: new RegExp("\\bas\\s+" + "an" + "y\\b") },
    { label: "ts-generic", re: new RegExp("<" + "an" + "y>") },
    { label: "protected", re: new RegExp("/r" + "oe|misdiag" + "nos|global-" + "snapshot|\\/global\\/", "i") },
  ];
  for (const rel of M320_FILES) {
    const text = readFileSync(path.join(ROOT, rel), "utf8");
    for (const pat of bannedPatterns) assert.equal(pat.re.test(text), false, "VR9: pattern " + pat.label + " in " + rel);
  }
  const regressionMode = process.env.AETHEL_MILESTONE_REGRESSION === "1";
  const changed = new Set<string>([
    ...gitLines("diff --name-only origin/main").filter((p) => p !== "tsconfig.tsbuildinfo" && !p.startsWith("reports/")),
    ...gitLines("ls-files --others --exclude-standard").filter(
      (p) => !p.startsWith(".next/") && p !== "tsconfig.tsbuildinfo" && !p.startsWith("reports/"),
    ),
  ]);
  for (const p of changed) {
    for (const frozen of FROZEN_PREFIXES) assert.equal(p === frozen || p.startsWith(frozen), false, "VR9: protected path " + p);
  }
  assert.equal(gitLines("diff --diff-filter=D --name-only origin/main").length, 0, "VR9: zero deletions");
  if (!regressionMode) {
    for (const p of changed) assert.ok(M320_FILES.includes(p), "VR9: unexpected change " + p);
    for (const f of M320_FILES) assert.ok(changed.has(f), "VR9: expected new file " + f);
  }
  console.log(
    "VR9 PASS: banned-term, escape-type, and protected-path scans clean; single-PR scope " +
      (regressionMode ? "allowlist skipped (AETHEL_MILESTONE_REGRESSION=1)" : "exactly the 2 new M320 files") +
      "; changed vs origin/main: " + ([...changed].sort().join(", ") || "(none)"),
  );

  // VR10
  const second = buildM320VerticalReuseBridgesReport();
  assert.equal(JSON.stringify(report), JSON.stringify(second), "VR10: byte-identical report");
  assert.equal(report.m320VerticalReuseBridgesManifestSha256, second.m320VerticalReuseBridgesManifestSha256, "VR10: stable");
  assert.match(report.m320VerticalReuseBridgesManifestSha256, HEX64);
  console.log("VR10 PASS: two builds byte-identical m320VerticalReuseBridgesManifestSha256=" + report.m320VerticalReuseBridgesManifestSha256);
  console.log("m320VerticalReuseBridgesManifestSha256: " + report.m320VerticalReuseBridgesManifestSha256);
  console.log("RESULT: VR1-VR10 completed");
}

try {
  main();
} catch (err: unknown) {
  console.error(err);
  process.exit(1);
}
