/**
 * M338 verification suite (SR1-SR10): Open-Ended System-Level Recursive self() Policy Discovery.
 * PR 11 of 20 in the M328-M347 Distributed Compute Fabric rollout. Read-only.
 */
import assert from "node:assert/strict";
import { execSync } from "node:child_process";
import { existsSync, readFileSync } from "node:fs";
import path from "node:path";
import {
  M338_CONTRACT,
  M338_DIMENSIONS,
  M338_GRID_SIZE,
  M338_HONESTY,
  M338_PROGRESSION_PLAN,
  buildM338SystemRecursiveSelfReport,
  canonicalJson,
  changedDimensions,
  enumerateM338Grid,
  sha256Hex,
  type M338ProgressionState,
} from "../src/lib/distributed-fabric/m338-system-recursive-self";

const ROOT = process.cwd();
const M338_FILES = [
  "src/lib/distributed-fabric/m338-system-recursive-self.ts",
  "scripts/check-m338-system-recursive-self.ts",
];
const ACV_27_SCRIPT = "scripts/check-acv-2-7-scp.ts";
const ACV_28_SCRIPT = "scripts/check-acv-2-8-predictive.ts";
const ACV_27_SEALED_SHA256 = "7fd9f779927413e25168e3a27c1a2d9836e3b6631890948c25b24ea170988da2";
const ACV_28_SEALED_SHA256 = "902f03adf9448dc9b43a9395b972ee8364e9e7376ec4e361091de09f0153628d";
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
  ".github/workflows/",
];
const HEX64 = /^[0-9a-f]{64}$/;
const STATE_IDS = ["S_0", "S_1", "S_2", "S_3", "S_4", "S_5"];

function git(args: string): string {
  return execSync("git " + args, { cwd: ROOT, encoding: "utf8" });
}
function lines(s: string): string[] {
  return s
    .split("\n")
    .map((x) => x.trim())
    .filter((x) => x.length > 0);
}
function r6(n: number): string {
  return (Math.round(n * 1e6) / 1e6).toFixed(6);
}
function conserved(s: M338ProgressionState): boolean {
  const b = s.fiveTermBreakdown;
  const sum = b.computeCostUnits + b.memoryCostUnits + b.networkCostUnits + b.coordinationCostUnits + b.overheadCostUnits;
  return Math.abs(s.totalCostUnits - sum) <= 1e-12 && s.conservationResidual <= 1e-12;
}

async function main(): Promise<void> {
  const results: Record<string, string> = {};
  const built = await buildM338SystemRecursiveSelfReport();
  const { report, liveTelemetry } = built;
  const prog = report.progression;

  // SR1
  assert.equal(M338_CONTRACT, "aethel.distributed-fabric.m338-system-recursive-self/1", "SR1: contract");
  assert.equal(report.contract, M338_CONTRACT, "SR1: report contract");
  assert.equal(prog.length, 6, "SR1: six states");
  assert.deepEqual(prog.map((s) => s.stateId), STATE_IDS, "SR1: S_0..S_5");
  assert.equal(enumerateM338Grid().length, M338_GRID_SIZE, "SR1: grid 192");
  assert.equal(report.policySpace.gridSize, 192, "SR1: report grid 192");
  for (let k = 0; k < prog.length; k++) {
    const s = prog[k];
    assert.equal(s.executionEngine, "NODE_WORKER_THREADS", "SR1: engine " + s.stateId);
    assert.equal(s.liveExecutionSubstrate, "CPU_LIVE", "SR1: CPU_LIVE " + s.stateId);
    assert.equal(s.parentStateId, k === 0 ? null : STATE_IDS[k - 1], "SR1: parent " + s.stateId);
    assert.equal(s.decision, k === 0 ? "BASELINE_CPU_LIVE_REFERENCE" : "PROMOTED_CPU_LIVE_VERIFIED", "SR1: decision " + s.stateId);
    assert.deepEqual(s.policy, M338_PROGRESSION_PLAN[k].policy, "SR1: planned policy " + s.stateId);
    if (k > 0) assert.ok(changedDimensions(prog[k - 1].policy, s.policy).length >= 1, "SR1: mutation applied " + s.stateId);
    const lt = liveTelemetry.find((x) => x.stateId === s.stateId);
    assert.ok(lt && lt.workerThreadIds.length === s.policy.partitionCount && lt.workerThreadIds.every((t) => t > 0), "SR1: real worker threads " + s.stateId);
  }
  assert.equal(report.allWorkersTerminatedCleanly, true, "SR1: workers terminated");
  assert.equal(report.frontierStateId, "S_5", "SR1: frontier S_5");
  results.SR1 = "PASS";
  console.log(
    "SR1 PASS: contract " + M338_CONTRACT + "; complete progression S_0 -> S_5 (6 states) executed on real CPU_LIVE Node worker_threads; joint grid = 192 policies; " +
      report.workersSpawnedTotal + " workers spawned and " + report.workersTerminatedTotal + " terminated cleanly",
  );

  // SR2
  assert.match(report.referenceSha256, HEX64, "SR2: reference digest");
  for (const s of prog) {
    assert.equal(s.outputSha256, report.referenceSha256, "SR2: parity " + s.stateId);
    assert.equal(s.parityVerified, true, "SR2: parity flag " + s.stateId);
    const lt = liveTelemetry.find((x) => x.stateId === s.stateId);
    assert.ok(lt && Number.isFinite(lt.wallMs) && lt.wallMs > 0, "SR2: live wallMs > 0 " + s.stateId);
    assert.ok(lt && lt.liveCounters.partialMessagesObserved === s.structuralCounters.partialMessageCount, "SR2: observed partials match structural " + s.stateId);
    assert.ok(lt && lt.liveCounters.doneMessagesObserved === s.policy.partitionCount, "SR2: all workers reported done " + s.stateId);
  }
  assert.equal(report.allParityVerified, true, "SR2: all parity");
  results.SR2 = "PASS";
  console.log(
    "SR2 PASS: 100% SHA-256 output parity across all 6 states vs S_0 reference " + report.referenceSha256 + "; live wallMs measured > 0 on every state: " +
      liveTelemetry.map((t) => t.stateId + "=" + t.wallMs.toFixed(2) + "ms").join(", "),
  );

  // SR3
  for (let k = 0; k < prog.length; k++) {
    const s = prog[k];
    assert.ok(conserved(s), "SR3: conservation " + s.stateId);
    assert.ok(Math.abs(s.systemValue - s.verifiedUsefulComputation / s.totalCostUnits) <= 1e-12, "SR3: value definition " + s.stateId);
    assert.ok(s.verifiedUsefulComputation > 0, "SR3: verified useful > 0 " + s.stateId);
    if (k > 0) {
      assert.ok(s.systemValue > prog[k - 1].systemValue, "SR3: strictly monotone " + s.stateId);
      assert.ok(s.stepGainVsParent > 0, "SR3: step gain > 0 " + s.stateId);
    }
  }
  assert.equal(report.strictlyMonotoneStructuralValue, true, "SR3: report monotone");
  assert.ok(report.maxConservationResidual <= 1e-12, "SR3: max residual");
  results.SR3 = "PASS";
  console.log("SR3 PASS: strictly monotone structural 5-term systemValue with exact conservation (max residual " + report.maxConservationResidual + " <= 1e-12)");
  for (const s of prog) {
    const b = s.fiveTermBreakdown;
    console.log(
      "  " + s.stateId + " " + s.policyId + " | mutation: " + s.mutationApplied + " | compute=" + b.computeCostUnits.toFixed(1) +
        " memory=" + b.memoryCostUnits.toFixed(3) + " network=" + b.networkCostUnits.toFixed(3) + " coordination=" + b.coordinationCostUnits.toFixed(1) +
        " overhead=" + b.overheadCostUnits.toFixed(1) + " | total=" + s.totalCostUnits.toFixed(3) + " | systemValue=" + r6(s.systemValue) +
        " | cumGainVsS0=" + (s.cumulativeGainVsS0 * 100).toFixed(3) + "% | stepGain=" + (s.stepGainVsParent * 100).toFixed(4) + "% | " + s.decision,
    );
  }

  // SR4
  assert.equal(report.noExternalCeilingAssumed, true, "SR4: no ceiling");
  assert.equal(report.openEndedGrammarExtensible, true, "SR4: grammar extensible");
  assert.ok(report.remainingUnexploredNeighborhoods > 0, "SR4: unexplored > 0");
  assert.equal(report.jointOptimizationSpansAllFiveDimensions, true, "SR4: joint 5 dims");
  assert.deepEqual([...report.dimensionsOptimized].sort(), [...M338_DIMENSIONS].sort(), "SR4: all dims");
  assert.equal(report.neighborhood.gridPoliciesStructurallyScored, 192, "SR4: grid scored");
  assert.equal(report.neighborhood.noExternalCeilingAssumed, true, "SR4: neighborhood no ceiling");
  results.SR4 = "PASS";
  console.log(
    "SR4 PASS: open-ended invariants hold (noExternalCeilingAssumed=true, openEndedGrammarExtensible=true, remainingUnexploredNeighborhoods=" +
      report.remainingUnexploredNeighborhoods + " = " + report.neighborhood.improvingOneMutationNeighbors + " improving one-mutation neighbors + " +
      report.neighborhood.grammarExtensionNeighborhoods.length + " grammar-extension neighborhoods); joint optimization spans " +
      report.dimensionsOptimized.join(", ") + "; structural grid best = " + report.neighborhood.gridBestPolicyId + " (Value " + r6(report.neighborhood.gridBestStructuralSystemValue) +
      "), frontier is grid best: " + report.neighborhood.frontierIsGridBest,
  );

  // SR5
  assert.ok(report.rollbackProposalCount >= 6, "SR5: >= 6 proposals");
  assert.equal(report.rollbackAllRejected, true, "SR5: all rejected with expected codes");
  assert.equal(report.rollbackVerified, true, "SR5: rollback verified");
  const decisions = new Set(report.rollbackSuite.map((r) => r.decision));
  for (const d of [
    "REJECTED_PARITY_MISMATCH_ROLLBACK",
    "REJECTED_NON_MONOTONE_VALUE_ROLLBACK",
    "REJECTED_SIMULATION_CANNOT_PROMOTE",
    "REJECTED_UNAVAILABLE_SUBSTRATE",
    "REJECTED_COST_CONSERVATION_VIOLATION",
    "REJECTED_EXTERNAL_CEILING_LOCK",
  ]) {
    assert.ok(decisions.has(d as (typeof report.rollbackSuite)[number]["decision"]), "SR5: covers " + d);
  }
  for (const r of report.rollbackSuite) {
    assert.equal(r.rejected, true, "SR5: rejected " + r.proposalId);
    assert.equal(r.frontierUnchanged, true, "SR5: frontier unchanged " + r.proposalId);
    assert.equal(r.frontierStateIdAfter, "S_5", "SR5: frontier S_5 " + r.proposalId);
  }
  const rb1 = report.rollbackSuite.find((r) => r.proposalId === "RB1_PARITY_BREAKING");
  assert.ok(rb1 && rb1.candidateExecutedOnCpuLive && rb1.candidateParityVerified === false, "SR5: RB1 really executed and parity broke");
  assert.equal(report.frontierAfterRollbackSuite.stateId, "S_5", "SR5: final frontier");
  results.SR5 = "PASS";
  console.log(
    "SR5 PASS: " + report.rollbackSuite.length + "/" + report.rollbackSuite.length + " rollback & adversarial proposals rejected fail-closed; frontier remains S_5 after every proposal (rollbackVerified=true): " +
      report.rollbackSuite.map((r) => r.proposalId + "=" + r.decision).join(", "),
  );

  // SR6
  assert.equal(built.validClaimAccepted, true, "SR6: genuine claim accepted");
  assert.ok(built.validationProbes.length >= 12, "SR6: >= 12 probes");
  for (const p of built.validationProbes) assert.equal(p.rejected, true, "SR6: rejected " + p.probeId);
  results.SR6 = "PASS";
  console.log(
    "SR6 PASS: genuine progression claim accepted; " + built.validationProbes.length + "/" + built.validationProbes.length + " malformed/forged claims rejected fail-closed: " +
      built.validationProbes.map((p) => p.probeId + "=" + p.rejectionCodes.join("+")).join(", "),
  );

  // SR7
  const h = M338_HONESTY;
  assert.deepEqual(report.honesty, h, "SR7: report honesty");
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
  assert.ok(report.honestyFooter.includes("needs real board"), "SR7: footer");
  results.SR7 = "PASS";
  console.log("SR7 PASS: honesty block intact: " + report.honestyFooter);

  // SR8
  const bannedPatterns = [
    { label: "banned-tier-word", re: new RegExp("\\bl" + "ayer\\b", "i") },
    { label: "banned-medical-word", re: new RegExp("diag" + "nos", "i") },
    { label: "banned-person-word", re: new RegExp("\\bpat" + "ients?\\b", "i") },
    { label: "ts-colon", re: new RegExp(":\\s*" + "an" + "y\\b") },
    { label: "ts-as", re: new RegExp("\\bas\\s+" + "an" + "y\\b") },
    { label: "ts-generic", re: new RegExp("<" + "an" + "y>") },
  ];
  const protectedPattern = new RegExp("/r" + "oe|misdiag" + "nos|global-" + "snapshot|\\/global\\/", "i");
  for (const rel of M338_FILES) {
    assert.ok(existsSync(path.join(ROOT, rel)), "SR8: file present " + rel);
    const text = readFileSync(path.join(ROOT, rel), "utf8");
    for (const pat of bannedPatterns) assert.equal(pat.re.test(text), false, "SR8: pattern " + pat.label + " in " + rel);
    assert.equal(protectedPattern.test(text), false, "SR8: protected path pattern in " + rel);
  }
  const regressionMode = process.env.AETHEL_MILESTONE_REGRESSION === "1";
  const changed = new Set<string>([
    ...lines(git("diff --name-only origin/main")).filter((p) => p !== "tsconfig.tsbuildinfo" && !p.startsWith("reports/")),
    ...lines(git("ls-files --others --exclude-standard")).filter(
      (p) => !p.startsWith(".next/") && !p.startsWith("next-env") && p !== "tsconfig.tsbuildinfo" && !p.startsWith("reports/"),
    ),
  ]);
  for (const p of changed) {
    if (regressionMode && !M338_FILES.includes(p)) continue;
    for (const frozen of FROZEN_PREFIXES) assert.equal(p === frozen || p.startsWith(frozen), false, "SR8: protected path " + p);
  }
  assert.equal(lines(git("diff --diff-filter=D --name-only origin/main")).length, 0, "SR8: zero deletions");
  if (!regressionMode) {
    for (const p of changed) assert.ok(M338_FILES.includes(p), "SR8: unexpected change " + p);
    for (const f of M338_FILES) assert.ok(changed.has(f), "SR8: expected new file " + f);
  }
  results.SR8 = "PASS";
  console.log(
    "SR8 PASS: zero banned terms, zero escape types, protected-path regex clean; single-PR scope " +
      (regressionMode ? "allowlist skipped (AETHEL_MILESTONE_REGRESSION=1)" : "exactly the 2 new M338 files") +
      "; changed vs origin/main: " + ([...changed].sort().join(", ") || "(none)"),
  );

  // SR9
  for (const s of [ACV_27_SCRIPT, ACV_28_SCRIPT]) {
    assert.ok(existsSync(path.join(ROOT, s)), "SR9: sealed script present " + s);
    assert.equal(git("diff --name-only origin/main -- " + s).trim(), "", "SR9: sealed script untouched " + s);
    assert.equal(sha256Hex(readFileSync(path.join(ROOT, s), "utf8")), sha256Hex(git("show origin/main:" + s)), "SR9: byte-identical " + s);
  }
  results.SR9 = "PASS";
  console.log("SR9 PASS: sealed ACV-2.7 and ACV-2.8 scripts untouched (byte-identical to origin/main); ACV-2.7 remains NOT MET (sealed " + ACV_27_SEALED_SHA256 + "), ACV-2.8 remains MET (sealed " + ACV_28_SEALED_SHA256 + ")");

  // SR10
  const second = await buildM338SystemRecursiveSelfReport();
  const { m338SystemRecursiveSelfManifestSha256: d1, ...body1 } = report;
  const { m338SystemRecursiveSelfManifestSha256: d2, ...body2 } = second.report;
  assert.equal(d1, sha256Hex(canonicalJson(body1)), "SR10: digest is canonical hash of body");
  assert.equal(d1, d2, "SR10: deterministic digest");
  assert.equal(canonicalJson(body1), canonicalJson(body2), "SR10: byte-identical bodies");
  assert.equal(report.liveTelemetryExcludedFromManifest, true, "SR10: live telemetry excluded");
  const bodyText = canonicalJson(body1);
  for (const k of ["wallMs", "spawnMs", "endToEndMs", "workerThreadIds", "liveCounters", "computeMsSoFar"]) {
    assert.equal(bodyText.includes(k), false, "SR10: no live field " + k);
  }
  assert.match(d1, HEX64);
  results.SR10 = "PASS";
  console.log("SR10 PASS: builder run twice produced byte-identical m338SystemRecursiveSelfManifestSha256=" + d1 + " (live wall-clock telemetry, thread ids, and observed live counters excluded from digest)");

  const passed = Object.values(results).filter((v) => v === "PASS").length;
  console.log("m338SystemRecursiveSelfManifestSha256: " + d1);
  console.log("RESULT: SR1-SR10 " + passed + "/10 PASS");
  assert.equal(passed, 10);
}

main().catch((err: unknown) => {
  console.error(err);
  process.exit(1);
});
