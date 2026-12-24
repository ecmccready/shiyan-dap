/**
 * M291 check - Unified Recursive Multiscale self() Algorithm (RS1-RS10).
 */

import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";
import path from "node:path";
import { performance } from "node:perf_hooks";

import {
  M268_EXPECTED_ANCHOR_SHA256,
  M273_EXPECTED_ANCHOR_SHA256,
  M288_EXPECTED_TOPOLOGY_SHA256,
  M289_PROJECTION_ANCHOR_SHA256,
  M290_OPPORTUNITY_FIELD_ANCHOR_SHA256,
  M291_HONESTY_FOOTER,
  buildRecursiveMultiscaleSelfSnapshot,
  evaluateMonotoneAcceptance,
  verifyRecursiveSelfSeal,
  verifyStateSeal,
  type RecursiveMultiscaleSelfSnapshot,
} from "../src/lib/multiscale-chip/recursive-multiscale-self";
import {
  buildTesseractTopologySnapshot,
  hammingDistance4D,
  routeTesseractDimensionOrder,
} from "../src/lib/multiscale-chip/tesseract-topology";
import {
  runRecursiveSelfAdvancementEvaluation,
  verifySelfAdvancementManifestSeal,
} from "../src/lib/self-advancement/recursive-self-advancement";
import {
  runMultiscaleCostAttributionEvaluation,
  verifyCostAttributionManifestSeal,
} from "../src/lib/self-advancement/multiscale-cost-attribution";

const NEW_FILES = [
  "src/lib/multiscale-chip/recursive-multiscale-self.ts",
  "scripts/check-m291-recursive-multiscale-self.ts",
];
const FOOTER =
  'CPU is the sole live customer execution substrate · GPU/TPU NOT_AVAILABLE · Virtual Silicon SIMULATION_ONLY · 4D-SCP STUB_ONLY · Physical chip NOT_ESTABLISHED · Acquisition gate LOCKED (0 of 5) · Physical board remains "needs real board".';

const results: string[] = [];
function pass(line: string): void {
  results.push(line);
  console.log(line);
}

const snap = buildRecursiveMultiscaleSelfSnapshot();

// RS1
{
  const m268 = runRecursiveSelfAdvancementEvaluation();
  const m273 = runMultiscaleCostAttributionEvaluation();
  const m288 = buildTesseractTopologySnapshot();
  assert.equal(m268.advancementManifestSha256, M268_EXPECTED_ANCHOR_SHA256);
  assert.equal(verifySelfAdvancementManifestSeal(m268), true);
  assert.equal(m273.costAttributionManifestSha256, M273_EXPECTED_ANCHOR_SHA256);
  assert.equal(verifyCostAttributionManifestSeal(m273), true);
  assert.equal(m288.tesseractTopologyManifestSha256, M288_EXPECTED_TOPOLOGY_SHA256);
  assert.equal(snap.m268AnchorDigest, m268.advancementManifestSha256);
  assert.equal(snap.m273AnchorDigest, m273.costAttributionManifestSha256);
  assert.equal(snap.m288TopologyDigest, m288.tesseractTopologyManifestSha256);
  assert.ok(snap.m268AnchorSealValid && snap.m268AnchorDigestMatchesExpected);
  assert.ok(snap.m273AnchorSealValid && snap.m273AnchorDigestMatchesExpected);
  assert.ok(snap.m288TopologySealValid && snap.m288TopologyDigestMatchesExpected);
  assert.equal(snap.m289ProjectionAnchorSha256, "b6b10d0146f44c699932e7e8621228cd253656e91c1dbafa1f6b029351d02328");
  assert.equal(snap.m290OpportunityFieldAnchorSha256, "05643cf23301b87472b463cfa07706e1962707b1e8be2009527514ce727b82ca");
  assert.equal(M289_PROJECTION_ANCHOR_SHA256, snap.m289ProjectionAnchorSha256);
  assert.equal(M290_OPPORTUNITY_FIELD_ANCHOR_SHA256, snap.m290OpportunityFieldAnchorSha256);
  pass(
    "RS1 PASS: live M268 " + snap.m268AnchorDigest.slice(0, 8) + "..." + snap.m268AnchorDigest.slice(-4) +
      ", M273 " + snap.m273AnchorDigest.slice(0, 8) + "..." + snap.m273AnchorDigest.slice(-4) +
      ", M288 " + snap.m288TopologyDigest.slice(0, 8) + "..." + snap.m288TopologyDigest.slice(-4) +
      " anchors loaded and sealed; M289/M290 digest-anchored",
  );
}

// RS2
{
  assert.deepEqual(snap.states.map((s) => s.label), ["S_0", "S_1", "S_2", "S_3", "S_4"]);
  assert.equal(snap.steps.length, 4);
  assert.equal(snap.states[0].cumulativeVerifiedDeltaCost, 0);
  for (const st of snap.steps) {
    assert.equal(st.stepDecision, "ACCEPTED_STATE_ADVANCED", st.classId);
    assert.equal(st.gate.decision, "ACCEPT");
    assert.ok(st.cumulativeAfter > st.cumulativeBefore, "strict increase " + st.classId);
    assert.ok(st.m268M273DeltaAgree, "M268/M273 delta agree " + st.classId);
    assert.equal(st.toState.cumulativeVerifiedDeltaCost, st.cumulativeAfter);
  }
  const cum = snap.states.map((s) => s.cumulativeVerifiedDeltaCost);
  assert.deepEqual(cum, [0, 109199, 185639, 277227, 376663]);
  assert.equal(cum[4], 376663);
  assert.equal(snap.convergenceSummary.convergedToCpuLiveVerifiedTotal, true);
  assert.deepEqual(snap.states[4].verifiedClassIds, [
    "matrix-mult",
    "memory-hierarchy",
    "interconnect-network",
    "llm-inference-runtime",
  ]);
  for (const s of snap.states) assert.equal(verifyStateSeal(s), true, "state seal " + s.label);
  assert.equal(snap.convergenceSummary.distinctChainedStateHashes, true);
  pass("RS2 PASS: S_0 -> S_4 cumulativeVerifiedDeltaCost " + cum.join(" -> ") + " strictly monotone, S_4 = exact 376,663 CPU_LIVE");
}

// RS3
{
  for (const st of snap.steps) {
    assert.equal(st.hammingDistance, 1, st.classId);
    assert.equal(hammingDistance4D(st.fromVertex, st.toVertex), 1);
    const route = routeTesseractDimensionOrder(st.fromVertex, st.toVertex);
    assert.equal(route.hops, 1);
    assert.deepEqual(route.axesTraversed, [st.axisSelection.selectedAxis]);
    assert.equal(st.routeValidHamming1, true);
    assert.equal(st.fromState.activeTesseractVertex, st.fromVertex);
    assert.equal(st.toState.activeTesseractVertex, st.toVertex);
    const top = [...st.axisSelection.scores].sort((a, b) => b.verifiedAxisDelta - a.verifiedAxisDelta)[0];
    assert.equal(st.axisSelection.selectedAxis, top.axis, "dominant axis " + st.classId);
  }
  pass(
    "RS3 PASS: every step is a valid Hamming-1 tesseract route via routeTesseractDimensionOrder; vertices " +
      snap.convergenceSummary.trajectoryVertices.join(" -> ") + ", axes " + snap.convergenceSummary.trajectoryAxes.join(", "),
  );
}

// RS4
{
  for (const st of snap.steps) {
    const p = st.projection;
    assert.equal(p.cellLocalTransform.cells.length, 16);
    assert.equal(p.clusterAggregation.axisCuts.length, 4);
    assert.ok(Math.abs(p.cellLocalTransform.cellSum - st.candidate.verifiedDeltaCost) <= 1e-9);
    for (const cut of p.clusterAggregation.axisCuts) assert.ok(cut.residualVsGlobal <= 1e-9, cut.axis);
    assert.ok(p.globalConservation.residualVsCandidate <= 1e-9);
    assert.ok(p.maxConservationResidual <= 1e-9);
    assert.equal(p.costConserved, true);
  }
  pass(
    "RS4 PASS: CELL -> CLUSTER -> GLOBAL cost conservation holds on every accepted step across all 4 axis cuts (max residual " +
      snap.convergenceSummary.maxConservationResidual.toExponential(3) + " <= 1e-9)",
  );
}

// RS5
{
  assert.ok(snap.blockedObjectivesCount >= 3);
  assert.equal(snap.systemBlocked, false);
  for (const s of snap.states) {
    assert.equal(s.systemBlocked, false);
    assert.equal(s.blockedObjectives.length, snap.blockedObjectivesCount);
  }
  for (const b of snap.blockedObjectives) {
    assert.equal(b.status, "BLOCKED");
    assert.equal(b.blocksSystemProgress, false);
  }
  const ids = snap.blockedObjectives.map((b) => b.objectiveId);
  for (const id of ["physical_board_4d_scp", "gpu_tpu_substrate", "physical_chip_tapeout"]) assert.ok(ids.includes(id), id);
  assert.equal(snap.constraintIndependencePrinciple, "Blocked objective != Blocked system");
  pass(
    "RS5 PASS: constraint independence (Blocked objective != Blocked system): blockedObjectivesCount " +
      snap.blockedObjectivesCount + " [" + ids.join(", ") + "], systemBlocked === false",
  );
}

// RS6
{
  const p = snap.rollbackProbes.find((x) => x.probeId === "regression_negative_delta");
  assert.ok(p);
  assert.ok(p.candidate.verifiedDeltaCost < 0);
  assert.equal(p.gate.decision, "ROLLBACK");
  assert.ok(p.gate.rejectionReasons.includes("VERIFIED_DELTA_NOT_POSITIVE"));
  assert.equal(p.outcome, "ROLLED_BACK");
  assert.equal(p.postStateSha256, p.preStateSha256);
  assert.equal(p.preStateSha256, snap.states[4].stateSha256);
  assert.equal(p.cumulativeAfter, p.cumulativeBefore);
  pass("RS6 PASS: injected negative-delta candidate (" + p.candidate.verifiedDeltaCost + ") ROLLED_BACK, postStateSha256 === preStateSha256 " + p.preStateSha256.slice(0, 12) + "...");
}

// RS7
{
  const probes = snap.rollbackProbes.filter((x) => x.injectedFault !== "NEGATIVE_VERIFIED_DELTA");
  assert.ok(probes.length >= 2);
  for (const p of probes) {
    assert.equal(p.gate.decision, "ROLLBACK", p.probeId);
    assert.ok(p.gate.rejectionReasons.includes("TARGET_OBJECTIVE_BLOCKED"), p.probeId);
    assert.equal(p.gate.targetObjectiveBlocked, true);
    assert.equal(p.outcome, "ROLLED_BACK");
    assert.equal(p.postStateSha256, p.preStateSha256);
    assert.equal(p.systemBlocked, false);
  }
  assert.ok(probes.some((p) => p.candidate.targetObjectiveId === "physical_chip_tapeout"));
  assert.ok(probes.some((p) => p.candidate.targetObjectiveId === "gpu_tpu_substrate"));
  assert.equal(snap.systemBlocked, false);
  const direct = evaluateMonotoneAcceptance({
    candidateId: "direct_blocked",
    verifiedDeltaCost: 10,
    deltaSubstrate: "CPU_LIVE",
    costConserved: true,
    honestyBoundaryIntact: true,
    noSafetyViolation: true,
    targetObjectiveId: "physical_chip_tapeout",
  });
  assert.equal(direct.decision, "ROLLBACK");
  pass(
    "RS7 PASS: blocked-objective probes (" + probes.map((p) => p.candidate.targetObjectiveId).join(", ") +
      ") ROLLED_BACK with unchanged state hash; systemBlocked === false",
  );
}

// RS8
{
  assert.equal(snap.executionSubstrate, "SIMULATION_ONLY");
  assert.equal(snap.liveCustomerSubstrate, "CPU_LIVE");
  assert.equal(snap.evidenceOnly, true);
  assert.equal(snap.canOverrideCpuGate, false);
  assert.equal(snap.customerSavingsStatus, "UNMEASURED_UNTIL_CUSTOMER_RUN");
  assert.equal(snap.claimedAchievedSavings, false);
  assert.equal(snap.honestyFooter, FOOTER);
  assert.equal(M291_HONESTY_FOOTER, FOOTER);
  for (const st of snap.steps) assert.equal(st.projection.projectionSubstrate, "SIMULATION_ONLY");
  const lp = snap.latentResidualProbe;
  assert.equal(lp.status, "SIMULATION_ONLY_CANDIDATE_NOT_CPU_VERIFIED");
  assert.equal(lp.candidate.deltaSubstrate, "SIMULATION_ONLY");
  assert.equal(lp.outcome, "ROLLED_BACK");
  assert.equal(lp.postStateSha256, lp.preStateSha256);
  assert.ok(lp.gate.rejectionReasons.includes("DELTA_NOT_CPU_LIVE_VERIFIED"));
  assert.ok(Math.abs(lp.estimatedResidual - 102805.9675) < 1e-6, "residual " + lp.estimatedResidual);
  const json = JSON.stringify(snap);
  assert.ok(!/\bBlackwell\b/i.test(json), "no accelerator-specific claims");
  pass(
    "RS8 PASS: SIMULATION_ONLY execution, CPU_LIVE sole live substrate, evidenceOnly true, canOverrideCpuGate false, UNMEASURED_UNTIL_CUSTOMER_RUN, latent residual " +
      lp.estimatedResidual.toFixed(3) + " SIMULATION_ONLY_CANDIDATE_NOT_CPU_VERIFIED and not accumulated; verbatim honesty footer",
  );
}

// RS9
{
  const seal = verifyRecursiveSelfSeal(snap);
  assert.equal(seal.valid, true);
  assert.equal(seal.actualSha256, snap.recursiveSelfManifestSha256);
  const tampered = JSON.parse(JSON.stringify(snap)) as RecursiveMultiscaleSelfSnapshot & {
    convergenceSummary: { finalCumulativeVerifiedDeltaCost: number };
  };
  (tampered.convergenceSummary as { finalCumulativeVerifiedDeltaCost: number }).finalCumulativeVerifiedDeltaCost = 999999;
  assert.equal(verifyRecursiveSelfSeal(tampered).valid, false, "tamper rejected");
  const tampered2 = { ...snap, systemBlocked: true } as unknown as RecursiveMultiscaleSelfSnapshot;
  assert.equal(verifyRecursiveSelfSeal(tampered2).valid, false, "tamper 2 rejected");
  assert.ok(Object.isFrozen(snap) && Object.isFrozen(snap.steps) && Object.isFrozen(snap.steps[0].projection));
  const t0 = performance.now();
  const again = buildRecursiveMultiscaleSelfSnapshot();
  const elapsed = performance.now() - t0;
  assert.equal(again, snap, "memoized identity");
  assert.ok(elapsed < 1, "second call < 1ms, got " + elapsed);
  pass(
    "RS9 PASS: deterministic recursiveSelfManifestSha256 " + snap.recursiveSelfManifestSha256 +
      " seal verified, tamper rejected, frozen memoized snapshot (second call " + elapsed.toFixed(4) + " ms)",
  );
}

// RS10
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
    for (const re of banned) assert.equal(re.test(content), false, "RS10 banned term in " + rel);
    assert.equal(anyRe.test(content), false, "RS10 TypeScript escape type in " + rel);
    for (const frag of ["r" + "oe", "misdiag" + "nos", "global" + "-snapshot", "/" + "global" + "/"]) {
      assert.equal(rel.toLowerCase().includes(frag), false, "RS10 protected path " + rel);
    }
  }
  const status = execFileSync("git", ["status", "--porcelain", "--untracked-files=all"], { cwd: root, encoding: "utf8" })
    .split("\n")
    .map((l) => l.trim())
    .filter((l) => l.length > 0);
  for (const line of status) {
    const file = line.slice(3);
    assert.ok(NEW_FILES.includes(file), "RS10 unexpected change: " + line);
  }
  const diffNames = execFileSync("git", ["diff", "--name-only", "origin/main"], { cwd: root, encoding: "utf8" }).trim();
  assert.equal(diffNames, "", "RS10 no tracked-file edits vs origin/main");
  pass("RS10 PASS: zero banned terms, zero TypeScript escape type, zero protected paths, zero edits to frozen/existing files (status: " + (status.join("; ") || "clean") + ")");
}

console.log("");
console.log("M291 RS1-RS10: " + results.length + "/10 PASS");
console.log("recursiveSelfManifestSha256: " + snap.recursiveSelfManifestSha256);
console.log(FOOTER);
if (results.length !== 10) process.exit(1);
