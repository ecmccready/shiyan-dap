/**
 * M598 verification suite: live CPU_LIVE endogenous learning-architecture self-improvement L_0 -> L_1 -> L_2.
 */
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import path from "node:path";
import {
  M598_NEW_FILES,
  buildM598Manifest,
  verifyM598Manifest,
} from "../src/lib/material-z-e3/m598-endogenous-learning-architecture";
import { constructFamily, buildGenerationExperience } from "../src/lib/multigen-successor/m564-sealed-motif-prior-store";

function flip(hex: string): string {
  return (hex.startsWith("0") ? "1" : "0") + hex.slice(1);
}

function main(): void {
  const started = Date.now();
  const m = buildM598Manifest();
  const v = verifyM598Manifest(m);
  assert.equal(v.accepted, true, "manifest verifies: " + v.rejectionCodes.join(","));
  assert.equal(buildM598Manifest().m598ManifestSha256, m.m598ManifestSha256, "deterministic");
  assert.equal(m.verdict, "ENDOGENOUS_LEARNING_ARCHITECTURE_IMPROVEMENT_VERIFIED");
  assert.equal(m.liveExecutionSubstrate, "CPU_LIVE");

  // L_0 and L_1 reproduce the merged M564 construction accounting exactly.
  const s1 = buildGenerationExperience().gen1Store;
  for (const r of m.l0.records) assert.equal(r.constructionCost, constructFamily(r.familyId, "COLD_START", null).constructionCost.total, "L0 matches M564 cold " + r.familyId);
  for (const r of m.l1.records) assert.equal(r.constructionCost, constructFamily(r.familyId, "GEN1_GUIDED", s1).constructionCost.total, "L1 matches M564 guided " + r.familyId);
  assert.equal(m.l0.architecture.stiffnessWeighting, false);
  assert.equal(m.l0.architecture.negativePriors, false);
  assert.equal(m.l1.architecture.stiffnessWeighting, true);

  assert.ok(m.l0.cConstruct > m.l1.cConstruct, "L1 beats L0 on C_construct");
  assert.ok(m.l1.cConstruct > m.l2.cConstruct, "L2 beats L1 on C_construct");
  assert.ok(m.l2.cExecSelected <= m.l1.cExecSelected, "L2 does not regress held-out execution");
  assert.equal(m.l2.allSelectedOracleExact, true);
  assert.equal(m.l2.allBreakdownsConserved, true);
  assert.equal(m.metaGateAccepted, true);
  assert.equal(m.l2Architecture.oracleMemoization, true);
  assert.equal(m.l2Architecture.compositionalDiscovery, true);
  assert.ok(m.discoveredStrategiesExplored.length > 0, "new compositional strategies discovered and evaluated");

  const meta = m.metaConstruction;
  assert.equal(meta.cMetaConstruct, meta.l1TelemetryRunsOnSourceDomains + meta.sealedTelemetryRead + meta.metaUpdateDerivation + meta.metaGateSourceDomainEvaluation);
  assert.ok(meta.l1TelemetryRunsOnSourceDomains > 0);
  assert.equal(m.horizonN10.verdict, "PROMOTED");
  assert.equal(m.l2StrictlyBeatsL1AndL0AtN10, true);
  assert.ok(m.horizonN10.netL2 < m.horizonN10.netL1 && m.horizonN10.netL2 < m.horizonN10.netL0);
  assert.equal(m.horizonN1.verdict, "NOT_PROMOTED");
  assert.equal(m.cMetaExceedsSingleRunGain, true);
  assert.equal(m.n1HonestlyNotPromoted, true);
  assert.ok(m.nStarMeta !== null && m.nStarMeta > 1 && m.nStarMeta <= 10, "N*_meta in (1, 10]");

  assert.equal(m.oodBaselinesRetainedByL2, true);
  assert.equal(m.bothBadCandidatesRolledBackToL1, true);
  assert.equal(m.rollbackRegressed.rolledBackTo, "L_1");
  assert.equal(m.rollbackRegressed.verdict, "NOT_PROMOTED");
  assert.ok(m.rollbackRegressed.rejectionCodes.includes("REJECTED_HELD_OUT_EXECUTION_REGRESSION"));
  assert.equal(m.rollbackOodOverreach.rolledBackTo, "L_1");
  assert.equal(m.rollbackOodOverreach.verdict, "NOT_PROMOTED");
  assert.ok(m.rollbackOodOverreach.rejectionCodes.includes("REJECTED_OOD_OVERREACH"));

  assert.equal(m.honesty.customerSavingsStatus, "UNMEASURED_UNTIL_CUSTOMER_RUN");
  assert.equal(m.honesty.acquisitionGate, "LOCKED (0 of 5)");
  assert.equal(m.honesty.physicalBoardStatus, "needs real board");
  assert.equal(m.honesty.physicalChipStatus, "NOT_ESTABLISHED");

  const tampered = JSON.parse(JSON.stringify(m)) as typeof m & { l2: { cConstruct: number } };
  tampered.l2.cConstruct = tampered.l2.cConstruct - 1;
  assert.equal(verifyM598Manifest(tampered).accepted, false, "tampered L2 cost rejected");
  const omittedMeta = JSON.parse(JSON.stringify(m)) as typeof m & { metaConstruction: { cMetaConstruct: number } };
  omittedMeta.metaConstruction.cMetaConstruct = 0;
  assert.equal(verifyM598Manifest(omittedMeta).accepted, false, "omitted meta cost rejected");
  assert.equal(verifyM598Manifest({ ...m, m598ManifestSha256: flip(m.m598ManifestSha256) }).accepted, false);
  assert.equal(verifyM598Manifest({ ...m, honesty: { ...m.honesty, physicalChipStatus: "ESTABLISHED" } }).accepted, false);
  assert.equal(verifyM598Manifest(null).accepted, false);

  const banned = [
    new RegExp("\\b" + "la" + "yer" + "\\b", "i"),
    new RegExp("diag" + "nos", "i"),
    new RegExp("\\b" + "pati" + "ents?" + "\\b", "i"),
    new RegExp(":\\s*" + "an" + "y\\b"),
    new RegExp("\\bas\\s+" + "an" + "y\\b"),
    new RegExp("<" + "an" + "y>"),
  ];
  const protectedPath = new RegExp("/r" + "oe|misdiag" + "nos|global-" + "snapshot|\\/global\\/", "i");
  for (const rel of M598_NEW_FILES) {
    assert.equal(protectedPath.test(rel), false, "protected path " + rel);
    const text = readFileSync(path.join(process.cwd(), rel), "utf8");
    for (const re of banned) assert.equal(re.test(text), false, "banned pattern " + re + " in " + rel);
    for (const other of ["m593", "m594", "m595", "m596", "m597", "m603", "m604", "m605", "m606", "m607"]) {
      assert.equal(new RegExp("from\\s+[\"'][^\"']*" + other).test(text), false, "no import of " + other);
    }
  }

  console.log("M598 PASS: endogenous learning-architecture self-improvement L_0 -> L_1 -> L_2 (CPU_LIVE)");
  console.log("  heldOut=" + m.heldOutCrossDomainIds.join(","));
  console.log("  C_construct L0=" + m.l0.cConstruct + " L1=" + m.l1.cConstruct + " L2=" + m.l2.cConstruct);
  console.log("  reduction L0->L1=" + m.cConstructReductionL0ToL1 + " L1->L2=" + m.cConstructReductionL1ToL2 + " L0->L2=" + m.cConstructReductionL0ToL2);
  console.log("  C_exec selected L0=" + m.l0.cExecSelected + " L1=" + m.l1.cExecSelected + " L2=" + m.l2.cExecSelected);
  console.log("  L2 architecture K=" + m.l2Architecture.exploreK + " stiffnessThreshold=" + m.l2Architecture.stiffnessPruneThreshold + " negativePriorDecay=" + m.l2Architecture.negativePriorDecay + " memo=" + m.l2Architecture.oracleMemoization + " discovery=" + m.l2Architecture.compositionalDiscovery + " continuation=" + m.l2Architecture.improvementGuidedContinuation);
  console.log("  C_meta_construct=" + meta.cMetaConstruct + " (telemetry=" + meta.l1TelemetryRunsOnSourceDomains + " read=" + meta.sealedTelemetryRead + " derivation=" + meta.metaUpdateDerivation + " metaGate=" + meta.metaGateSourceDomainEvaluation + ")");
  console.log("  singleRunGain(L1->L2)=" + m.singleRunGainL1ToL2 + " cMetaExceedsSingleRunGain=" + m.cMetaExceedsSingleRunGain);
  console.log("  N=1 net L0=" + m.horizonN1.netL0 + " L1=" + m.horizonN1.netL1 + " L2=" + m.horizonN1.netL2 + " verdict=" + m.horizonN1.verdict);
  console.log("  N=10 net L0=" + m.horizonN10.netL0 + " L1=" + m.horizonN10.netL1 + " L2=" + m.horizonN10.netL2 + " verdict=" + m.horizonN10.verdict);
  console.log("  N*_meta=" + m.nStarMeta);
  console.log("  discoveredExplored=" + m.discoveredStrategiesExplored.join(",") + " discoveredSelected=" + (m.discoveredStrategySelectedFamilies.join(",") || "none"));
  for (const r of m.l2.records) console.log("  L2 " + r.familyId + " " + r.incumbentStrategy + " -> " + r.selectedStrategy + " C_construct=" + r.constructionCost + " explored=" + r.exploredCount + " exact=" + r.selectedOracleExact);
  console.log("  rollback " + m.rollbackRegressed.candidateLearnerId + " -> " + m.rollbackRegressed.rolledBackTo + " " + m.rollbackRegressed.verdict + " codes=" + m.rollbackRegressed.rejectionCodes.join(","));
  console.log("  rollback " + m.rollbackOodOverreach.candidateLearnerId + " -> " + m.rollbackOodOverreach.rolledBackTo + " " + m.rollbackOodOverreach.verdict + " codes=" + m.rollbackOodOverreach.rejectionCodes.join(","));
  console.log("  m598ManifestSha256=" + m.m598ManifestSha256);
  console.log("  elapsedMs=" + (Date.now() - started));
}

try {
  main();
} catch (err) {
  console.error(err);
  process.exit(1);
}
