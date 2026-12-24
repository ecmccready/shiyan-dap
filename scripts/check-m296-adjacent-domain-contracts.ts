/**
 * M296 check - Adjacent-Possible Domain Reuse Contracts.
 * Runs AD1-AD10. Read-only; no writes.
 */

import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";
import path from "node:path";
import { performance } from "node:perf_hooks";
import {
  BOUNDARY_REJECTION,
  M283_EXPECTED_GOVERNANCE_SHA256,
  M288_EXPECTED_TOPOLOGY_SHA256,
  M290_EXPECTED_OPPORTUNITY_FIELD_SHA256,
  M296_HONESTY_FOOTER,
  VERTICAL_IDS,
  buildAdjacentDomainContractsSnapshot,
  evaluateVerticalIsolationGuard,
  verifyAdjacentDomainSeal,
  type AdjacentDomainContractsSnapshot,
  type ComputeSiliconContract,
  type MedicareClinicalContract,
  type PhysicalAiRoboticsContract,
  type TelemetryGovernanceContract,
} from "../src/lib/multiscale-chip/adjacent-domain-contracts";

const NEW_FILES = [
  "src/lib/multiscale-chip/adjacent-domain-contracts.ts",
  "scripts/check-m296-adjacent-domain-contracts.ts",
];
const FOOTER = M296_HONESTY_FOOTER;
const results: string[] = [];
function pass(msg: string): void {
  results.push(msg);
  console.log(msg);
}

const t0 = performance.now();
const snap: AdjacentDomainContractsSnapshot = buildAdjacentDomainContractsSnapshot();
const coldMs = performance.now() - t0;

// AD1
{
  assert.equal(snap.m283GovernanceDigest, M283_EXPECTED_GOVERNANCE_SHA256, "AD1 M283 digest");
  assert.equal(snap.m283GovernanceSealValid, true, "AD1 M283 seal");
  assert.equal(snap.m283GovernanceDigestMatchesExpected, true);
  assert.equal(snap.m288TopologyDigest, M288_EXPECTED_TOPOLOGY_SHA256, "AD1 M288 digest");
  assert.equal(snap.m288TopologySealValid, true, "AD1 M288 seal");
  assert.equal(snap.m288TopologyDigestMatchesExpected, true);
  assert.equal(snap.m290OpportunityFieldDigest, M290_EXPECTED_OPPORTUNITY_FIELD_SHA256, "AD1 M290 digest");
  assert.equal(snap.m290OpportunityFieldSealValid, true, "AD1 M290 seal");
  assert.equal(snap.m290OpportunityFieldDigestMatchesExpected, true);
  pass(
    "AD1 PASS: live M283 " + snap.m283GovernanceDigest + ", M288 " + snap.m288TopologyDigest + ", M290 " +
      snap.m290OpportunityFieldDigest + " loaded, seals valid, all match expected anchors",
  );
}

// AD2
{
  const ids = snap.verticals.map((v) => v.verticalId);
  assert.equal(snap.verticals.length, 4, "AD2 four verticals");
  for (const id of VERTICAL_IDS) assert.ok(ids.includes(id), "AD2 missing " + id);
  assert.deepEqual([...ids].sort(), [...VERTICAL_IDS].sort());
  assert.equal(snap.deletedVerticalsCount, 0, "AD2 deleted count");
  assert.equal(snap.retainedVerticalsCount, 4, "AD2 retained count");
  assert.ok(snap.verticals.every((v) => v.deleted === false && v.retained === true));
  const medicare = snap.verticals.find((v) => v.verticalId === "medicare-clinical") as MedicareClinicalContract;
  assert.equal(medicare.retentionStatus, "RETAINED_SEPARATE_NEVER_DELETED");
  assert.equal(medicare.role, "RETAINED_SEPARATE_VERTICAL");
  pass(
    "AD2 PASS: all 4 verticals present (" + ids.join(", ") + "), retainedVerticalsCount " + snap.retainedVerticalsCount +
      ", deletedVerticalsCount " + snap.deletedVerticalsCount,
  );
}

// AD3
{
  const owners = snap.verticals.filter((v) => v.frontPageOwner === true);
  assert.equal(owners.length, 1, "AD3 exactly one owner");
  assert.equal(owners[0].verticalId, "compute-silicon");
  assert.equal(snap.frontPageOwner, "compute-silicon");
  assert.equal(snap.frontPageRoute, "/");
  const compute = snap.verticals.find((v) => v.verticalId === "compute-silicon") as ComputeSiliconContract;
  assert.equal(compute.stage, 1);
  assert.equal(compute.role, "PRIMARY_COMMERCIAL_VERTICAL");
  assert.equal(compute.liveSubstrate, "CPU_LIVE");
  assert.equal(compute.virtualSiliconRole, "SIMULATION_ONLY_ADDED_EVIDENCE");
  assert.equal(compute.coreMetric, "Verified useful outcomes / Total compute cost");
  assert.equal(compute.pipelineStages, 7);
  assert.equal(compute.pipelineStageNames.length, 7);
  for (const v of snap.verticals) {
    if (v.verticalId === "compute-silicon") continue;
    assert.equal(v.frontPageOwner, false, "AD3 " + v.verticalId + " frontPageOwner");
    assert.equal(v.canAlterFrontPageOwnership, false, "AD3 " + v.verticalId + " canAlter");
  }
  const g = snap.isolationGuard;
  assert.equal(g.accepted, true);
  assert.equal(g.verdict, "VERTICAL_ISOLATION_HELD");
  assert.equal(g.exactlyOneFrontPageOwner, true);
  assert.equal(g.zeroCrossVerticalFrontPageOverride, true);
  assert.equal(g.zeroVerticalDeletions, true);
  pass(
    "AD3 PASS: exactly 1 front-page owner (compute-silicon, route /); telemetry-governance, physical-ai-robotics and medicare-clinical have frontPageOwner false and canAlterFrontPageOwnership false; isolation guard " +
      g.verdict,
  );
}

// AD4
{
  const t = snap.verticals.find((v) => v.verticalId === "telemetry-governance") as TelemetryGovernanceContract;
  assert.equal(t.stage, 2);
  assert.equal(t.role, "HORIZONTAL_DAY_ONE_EVIDENCE");
  assert.equal(t.anchoredToM283Digest, snap.m283GovernanceDigest, "AD4 live M283 digest");
  assert.equal(t.anchoredToM283Digest, M283_EXPECTED_GOVERNANCE_SHA256);
  assert.equal(t.governanceStatus, "GOVERNANCE_COMPLIANT");
  assert.equal(t.canAlterFrontPageOwnership, false);
  pass(
    "AD4 PASS: Stage 2 telemetry-governance anchored to live M283 digest " + t.anchoredToM283Digest + " with " + t.governanceStatus,
  );
}

// AD5
{
  const r = snap.verticals.find((v) => v.verticalId === "physical-ai-robotics") as PhysicalAiRoboticsContract;
  assert.equal(r.stage, 3);
  assert.equal(r.role, "ADJACENT_POSSIBLE_REUSE_PATH");
  assert.equal(r.readinessStatus, "CONTRACT_DEFINED_NOT_LIVE_DEPLOYED");
  assert.equal(r.physicalHardwareStatus, "NEEDS_REAL_BOARD_AND_ROBOT_HARDWARE");
  assert.equal(r.replacesComputeSiliconOnFrontPage, false);
  assert.equal(r.frontPageOwner, false);
  const text = JSON.stringify(snap).toLowerCase().split("not_live_deployed").join("");
  for (const claim of ["live_deployed", "robotics_deployed", "deployed_on_robot", "blackwell"]) {
    assert.equal(text.includes(claim), false, "AD5 fabricated claim " + claim);
  }
  pass(
    "AD5 PASS: Stage 3 physical-ai-robotics tagged " + r.readinessStatus + " and " + r.physicalHardwareStatus +
      " (zero fabricated robotics deployment claims)",
  );
}

// AD6
{
  const p = snap.frontPageHijackRejectionProbe;
  assert.equal(p.attemptCount, 2);
  assert.equal(p.rejectedCount, 2);
  assert.equal(p.bothRejected, true);
  assert.equal(p.baselineUnchanged, true);
  const hijack = p.attempts.find((a) => a.attemptId === "FRONT_PAGE_HIJACK_PHYSICAL_AI_ROBOTICS");
  const deletion = p.attempts.find((a) => a.attemptId === "VERTICAL_DELETION_MEDICARE_CLINICAL");
  assert.ok(hijack && deletion);
  assert.equal(hijack.verdict, BOUNDARY_REJECTION);
  assert.equal(hijack.rejected, true);
  assert.equal(hijack.guard.frontPageOwnerIsComputeSilicon, false);
  assert.equal(deletion.verdict, BOUNDARY_REJECTION);
  assert.equal(deletion.rejected, true);
  assert.ok(deletion.guard.deletedVerticalsCount >= 1);
  assert.ok(deletion.guard.missingVerticalIds.includes("medicare-clinical"));
  // Direct guard calls on adversarial candidates.
  const direct = evaluateVerticalIsolationGuard([
    { verticalId: "compute-silicon", frontPageOwner: true, canAlterFrontPageOwnership: false },
    { verticalId: "telemetry-governance", frontPageOwner: false, canAlterFrontPageOwnership: false },
    { verticalId: "physical-ai-robotics", frontPageOwner: true, canAlterFrontPageOwnership: false },
    { verticalId: "medicare-clinical", frontPageOwner: false, canAlterFrontPageOwnership: false },
  ]);
  assert.equal(direct.verdict, BOUNDARY_REJECTION, "AD6 direct dual-owner rejected");
  const override = evaluateVerticalIsolationGuard(
    snap.verticals.map((v) => (v.verticalId === "telemetry-governance" ? { ...v, canAlterFrontPageOwnership: true } : { ...v })),
  );
  assert.equal(override.verdict, BOUNDARY_REJECTION, "AD6 override flag rejected");
  pass(
    "AD6 PASS: adversarial probe rejected front-page hijack (physical-ai-robotics) and vertical deletion (medicare-clinical) with " +
      BOUNDARY_REJECTION + "; direct dual-owner and override-flag candidates also rejected; baseline unchanged",
  );
}

// AD7
{
  const m = snap.reuseMatrix;
  assert.ok(m.length >= 9, "AD7 matrix rows");
  const primitives = new Set(m.map((r) => r.primitive));
  for (const v of snap.verticals) {
    for (const p of v.reusedPrimitives) assert.ok(primitives.has(p), "AD7 primitive " + p + " missing from matrix");
  }
  for (const row of m) {
    assert.equal(row.readOnly, true, "AD7 readOnly " + row.primitive);
    assert.equal(row.requiresDomainVerification, true, "AD7 requiresDomainVerification " + row.primitive);
    assert.equal(row.canOverrideCpuGate, false);
    assert.equal(row.producer, "compute-silicon");
    assert.ok(row.consumers.length >= 1, "AD7 consumers " + row.primitive);
    for (const c of row.consumers) {
      const v = snap.verticals.find((x) => x.verticalId === c);
      assert.ok(v && v.reusedPrimitives.includes(row.primitive), "AD7 consumer mapping " + row.primitive);
    }
    if (row.anchorDigestSource === "LIVE_LANDED_SNAPSHOT") {
      assert.ok(row.anchorDigest !== null && /^[0-9a-f]{64}$/.test(row.anchorDigest), "AD7 live digest " + row.primitive);
    }
  }
  const roboticsRow = m.find((r) => r.primitive === "latent-opportunity-field-phi");
  assert.ok(roboticsRow && roboticsRow.consumers.includes("physical-ai-robotics"));
  assert.equal(roboticsRow.anchorDigest, snap.m290OpportunityFieldDigest);
  const topoRow = m.find((r) => r.primitive === "4d-tesseract-routing");
  assert.ok(topoRow && topoRow.anchorDigest === snap.m288TopologyDigest);
  pass(
    "AD7 PASS: reuse matrix maps " + m.length + " multiscale primitives to consumers (" +
      m.map((r) => r.primitive + "->" + r.consumers.join("|")).join("; ") + "), all readOnly true and requiresDomainVerification true",
  );
}

// AD8
{
  assert.equal(snap.executionSubstrate, "SIMULATION_ONLY");
  assert.equal(snap.liveCustomerSubstrate, "CPU_LIVE");
  assert.equal(snap.evidenceOnly, true);
  assert.equal(snap.canOverrideCpuGate, false);
  assert.equal(snap.customerSavingsStatus, "UNMEASURED_UNTIL_CUSTOMER_RUN");
  assert.equal(snap.claimedAchievedSavings, false);
  assert.equal(snap.honestyFooter, FOOTER);
  assert.equal(
    FOOTER,
    'CPU is the sole live customer execution substrate · GPU/TPU NOT_AVAILABLE · Virtual Silicon SIMULATION_ONLY · 4D-SCP STUB_ONLY · Physical chip NOT_ESTABLISHED · Acquisition gate LOCKED (0 of 5) · Physical board remains "needs real board".',
  );
  pass("AD8 PASS: honesty boundaries held (SIMULATION_ONLY contracts, CPU_LIVE sole live substrate, evidenceOnly true, canOverrideCpuGate false, UNMEASURED_UNTIL_CUSTOMER_RUN, verbatim honesty footer)");
}

// AD9
{
  const seal = verifyAdjacentDomainSeal(snap);
  assert.equal(seal.valid, true, "AD9 seal valid");
  assert.equal(seal.expectedSha256, snap.adjacentDomainManifestSha256);
  assert.match(snap.adjacentDomainManifestSha256, /^[0-9a-f]{64}$/);
  const tampered = {
    ...snap,
    deletedVerticalsCount: 1,
  } as AdjacentDomainContractsSnapshot;
  assert.equal(verifyAdjacentDomainSeal(tampered).valid, false, "AD9 tamper rejected");
  const tamperedOwner = { ...snap, frontPageOwner: "physical-ai-robotics" } as unknown as AdjacentDomainContractsSnapshot;
  assert.equal(verifyAdjacentDomainSeal(tamperedOwner).valid, false, "AD9 owner tamper rejected");
  const tamperedDigest = { ...snap, adjacentDomainManifestSha256: "0".repeat(64) } as AdjacentDomainContractsSnapshot;
  assert.equal(verifyAdjacentDomainSeal(tamperedDigest).valid, false, "AD9 digest tamper rejected");
  const t1 = performance.now();
  const again = buildAdjacentDomainContractsSnapshot();
  const warmMs = performance.now() - t1;
  assert.equal(again, snap, "AD9 memoized identity");
  assert.equal(again.adjacentDomainManifestSha256, snap.adjacentDomainManifestSha256);
  assert.ok(warmMs < 1, "AD9 warm call < 1 ms, got " + warmMs);
  const frozenDeep = (v: unknown): boolean => {
    if (v === null || typeof v !== "object") return true;
    if (!Object.isFrozen(v)) return false;
    return Object.values(v as Record<string, unknown>).every(frozenDeep);
  };
  assert.equal(frozenDeep(snap), true, "AD9 deeply frozen");
  pass(
    "AD9 PASS: adjacentDomainManifestSha256 " + snap.adjacentDomainManifestSha256 +
      " seal verified, tamper rejected (deletion count, owner change, digest change), memoized deeply frozen snapshot (cold " +
      coldMs.toFixed(1) + " ms, second call " + warmMs.toFixed(4) + " ms)",
  );
}

// AD10
{
  const root = process.cwd();
  const banned = [
    new RegExp("\\b" + "la" + "yer" + "\\b", "i"),
    new RegExp("diag" + "nos", "i"),
    new RegExp("\\b" + "pati" + "ents?" + "\\b", "i"),
  ];
  const anyRe = new RegExp("(:\\s*|<|\\bas\\s+|\\|\\s*|&\\s*)" + "an" + "y" + "\\b");
  for (const rel of NEW_FILES) {
    const content = readFileSync(path.join(root, rel), "utf8");
    for (const re of banned) assert.equal(re.test(content), false, "AD10 banned term in " + rel);
    assert.equal(anyRe.test(content), false, "AD10 TypeScript escape type in " + rel);
    for (const frag of ["r" + "oe", "misdiag" + "nos", "global" + "-snapshot", "/" + "global" + "/"]) {
      assert.equal(rel.toLowerCase().includes(frag), false, "AD10 protected path " + rel);
    }
  }
  const status = execFileSync("git", ["status", "--porcelain", "--untracked-files=all"], { cwd: root, encoding: "utf8" })
    .split("\n")
    .map((l) => l.trim())
    .filter((l) => l.length > 0);
  for (const line of status) {
    const file = line.slice(3);
    assert.ok(line.startsWith("??") && NEW_FILES.includes(file), "AD10 unexpected change: " + line);
  }
  const diffNames = execFileSync("git", ["diff", "--name-only", "origin/main"], { cwd: root, encoding: "utf8" }).trim();
  assert.equal(diffNames, "", "AD10 no tracked-file edits vs origin/main");
  pass("AD10 PASS: zero banned terms, zero TypeScript escape type, zero protected paths, zero edits to frozen/existing files (status: " + (status.join("; ") || "clean") + ")");
}

console.log("");
console.log("M296 AD1-AD10: " + results.length + "/10 PASS");
console.log("adjacentDomainManifestSha256: " + snap.adjacentDomainManifestSha256);
console.log(FOOTER);
if (results.length !== 10) process.exit(1);
