/**
 * M337 verification suite (FB1-FB10): Foundry-to-CPU_LIVE Falsification & Drift Bridge.
 * PR 10 of 20 in the M328-M347 Distributed Compute Fabric rollout. Read-only.
 */
import assert from "node:assert/strict";
import { execSync } from "node:child_process";
import { existsSync, readFileSync } from "node:fs";
import path from "node:path";
import {
  M337_CONTRACT,
  M337_HONESTY,
  M337_SCHEDULES,
  M337_SCHEDULE_STRUCTURE,
  M337_TRANSPORT_KIND,
  buildM337FoundryFalsificationBridgeReport,
  canonicalJson,
  evaluateFalsificationComparison,
  sha256Hex,
  type M337CostLedger,
} from "../src/lib/distributed-fabric/m337-foundry-falsification-bridge";

const ROOT = process.cwd();
const M337_FILES = [
  "src/lib/distributed-fabric/m337-foundry-falsification-bridge.ts",
  "scripts/check-m337-foundry-falsification-bridge.ts",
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

function git(args: string): string {
  return execSync("git " + args, { cwd: ROOT, encoding: "utf8" });
}
function lines(s: string): string[] {
  return s
    .split("\n")
    .map((x) => x.trim())
    .filter((x) => x.length > 0);
}
function r3(n: number): string {
  return (Math.round(n * 1000) / 1000).toFixed(3);
}
function ledgerOk(l: M337CostLedger): boolean {
  const b = l.costBreakdown;
  const sum =
    b.computeCostUnits + b.memoryCostUnits + b.networkCostUnits + b.coordinationCostUnits + b.overheadCostUnits;
  const nonNeg = [b.computeCostUnits, b.memoryCostUnits, b.networkCostUnits, b.coordinationCostUnits, b.overheadCostUnits].every(
    (v) => Number.isFinite(v) && v >= 0,
  );
  return nonNeg && Math.abs(l.totalCostUnits - sum) <= 1e-12 && l.conservationResidual <= 1e-12;
}

async function main(): Promise<void> {
  const results: Record<string, string> = {};
  const { report, live, liveComparison } = await buildM337FoundryFalsificationBridgeReport();

  // FB1
  assert.equal(M337_CONTRACT, "aethel.distributed-fabric.m337-foundry-falsification-bridge/1", "FB1: contract");
  assert.equal(report.contract, M337_CONTRACT, "FB1: report contract");
  assert.deepEqual([...M337_SCHEDULES], ["direct_fan_in", "binary_tree_gather", "ring_relay", "all_to_all_exchange"], "FB1: schedules");
  assert.equal(live.runs.length, 4, "FB1: 4 real schedule runs");
  assert.equal(report.realCpuLiveScheduleRunCount, 4, "FB1: report run count");
  assert.deepEqual(live.runs.map((r) => r.scheduleId), [...M337_SCHEDULES], "FB1: all schedules executed");
  for (const r of live.runs) {
    assert.equal(r.executionEngine, "NODE_WORKER_THREADS", "FB1: worker_threads " + r.runId);
    assert.equal(r.liveExecutionSubstrate, "CPU_LIVE", "FB1: CPU_LIVE " + r.runId);
    assert.equal(r.partitionCount, 4, "FB1: P=4 " + r.runId);
    assert.equal(r.transportKind, M337_TRANSPORT_KIND, "FB1: transport " + r.runId);
    assert.equal(r.totalMessagesExchanged, M337_SCHEDULE_STRUCTURE[r.scheduleId].messagesExchanged, "FB1: message count " + r.runId);
    assert.equal(r.liveTelemetry.totalMessagesReceived, r.liveTelemetry.totalMessagesSent, "FB1: sent == received " + r.runId);
    assert.equal(r.liveTelemetry.observedMaxHop, r.hopCount, "FB1: observed hop count " + r.runId);
  }
  assert.equal(live.pool.poolKind, "PERSISTENT_WARM_POOL", "FB1: warm pool");
  assert.equal(live.pool.workersSpawned, 4, "FB1: 4 workers spawned");
  assert.equal(new Set(live.pool.workerThreadIds).size, 4, "FB1: 4 distinct worker threads");
  assert.equal(live.pool.interWorkerPortsEstablished, 12, "FB1: full mesh ports");
  assert.equal(live.pool.workersTerminatedCleanly, 4, "FB1: workers terminated cleanly");
  assert.deepEqual(live.pool.exitCodes, [0, 0, 0, 0], "FB1: exit codes 0");
  assert.equal(report.allWorkersTerminatedCleanly, true, "FB1: report termination");
  results.FB1 = "PASS";
  console.log(
    "FB1 PASS: contract " + M337_CONTRACT + "; 4 real CPU_LIVE worker_threads schedules at P=4 on a persistent warm pool (thread ids " +
      live.pool.workerThreadIds.join(",") + ", 12 inter-worker ports); pool terminated cleanly " + live.pool.workersTerminatedCleanly +
      "/4 (exit codes " + live.pool.exitCodes.join(",") + ")",
  );

  // FB2
  assert.match(live.referenceSha256, HEX64, "FB2: reference digest");
  for (const r of live.runs) {
    assert.equal(r.outputSha256, live.referenceSha256, "FB2: parity " + r.runId);
    assert.equal(r.parityVerified, true, "FB2: parity flag " + r.runId);
    assert.ok(r.liveTelemetry.wallMs > 0, "FB2: wallMs > 0 " + r.runId);
    assert.ok(r.liveTelemetry.totalIpcBytes > 0, "FB2: ipc bytes > 0 " + r.runId);
    const t = r.liveTelemetry;
    console.log(
      "  LIVE " + r.scheduleId.padEnd(22) + " hops=" + r.hopCount + " msgs=" + r.totalMessagesExchanged + " ipcBytes=" + t.totalIpcBytes +
        " wallMs(median of " + t.repetitions + ")=" + r3(t.wallMs) + " samples=[" + t.wallMsSamples.map(r3).join(", ") + "]" +
        " computeSum=" + r3(t.computeSumMs) + "ms commPhase=" + r3(t.communicationPhaseMs) + "ms sha256=" + r.outputSha256.slice(0, 16) + " parity=OK",
    );
  }
  assert.equal(report.allParityVerified, true, "FB2: report parity");
  results.FB2 = "PASS";
  console.log("FB2 PASS: 100% SHA-256 output parity across all 4 schedules vs P=1 reference " + live.referenceSha256 + "; live wallMs > 0 measured");

  // FB3
  const suite = report.deterministicFalsificationSuite;
  const baseline = suite.find((c) => c.caseId === "DS1_CONCORDANT_BASELINE");
  const fullInv = suite.find((c) => c.caseId === "DS2_ADVERSARIAL_FULL_INVERSION");
  const swap = suite.find((c) => c.caseId === "DS3_ADVERSARIAL_SINGLE_SWAP");
  assert.ok(baseline && fullInv && swap, "FB3: suite cases present");
  for (const c of [...suite, { caseId: "LIVE", comparison: liveComparison }]) {
    const k = c.comparison;
    assert.ok(Number.isFinite(k.kendallTau) && k.kendallTau >= -1 && k.kendallTau <= 1, "FB3: tau in [-1,1] " + c.caseId);
    assert.equal(k.totalPairs, 6, "FB3: 6 pairs " + c.caseId);
    assert.equal(k.concordantPairs + k.discordantPairs + k.tiedPairs, k.totalPairs, "FB3: pair accounting " + c.caseId);
    assert.equal(k.kendallTau, (k.concordantPairs - k.discordantPairs) / k.totalPairs, "FB3: tau formula " + c.caseId);
    assert.equal(k.invertedPairs.length, k.discordantPairs, "FB3: inverted list length " + c.caseId);
    for (const p of k.invertedPairs) {
      assert.notEqual(p.simulationRanksBetter, p.cpuLiveMeasuredBetter, "FB3: inverted pair differs " + c.caseId);
    }
  }
  assert.equal(baseline.comparison.kendallTau, 1, "FB3: concordant baseline tau === 1");
  assert.equal(baseline.comparison.verdict, "CONCORDANT_CPU_LIVE_GOVERNS", "FB3: baseline verdict");
  assert.equal(fullInv.comparison.kendallTau, -1, "FB3: full inversion tau === -1");
  assert.ok(fullInv.comparison.kendallTau < 1 && fullInv.comparison.invertedPairs.length > 0, "FB3: inversion probe fires");
  assert.equal(fullInv.comparison.verdict, "SIM_TO_REAL_INVERSION_DETECTED_CPU_LIVE_GOVERNS", "FB3: inversion verdict");
  assert.ok(swap.comparison.kendallTau < 1 && swap.comparison.invertedPairs.length === 1, "FB3: single swap detected");
  assert.equal(swap.comparison.verdict, "SIM_TO_REAL_INVERSION_DETECTED_CPU_LIVE_GOVERNS", "FB3: swap verdict");
  // Independent brute-force tau check on the single-swap case.
  const brute = evaluateFalsificationComparison(
    [{ scheduleId: "ring_relay", cost: 3 }, { scheduleId: "direct_fan_in", cost: 1 }, { scheduleId: "all_to_all_exchange", cost: 4 }, { scheduleId: "binary_tree_gather", cost: 2 }],
    [{ scheduleId: "direct_fan_in", cost: 1 }, { scheduleId: "binary_tree_gather", cost: 3 }, { scheduleId: "ring_relay", cost: 2 }, { scheduleId: "all_to_all_exchange", cost: 4 }],
  );
  assert.equal(brute.kendallTau, swap.comparison.kendallTau, "FB3: order-independent tau");
  results.FB3 = "PASS";
  console.log(
    "FB3 PASS: Kendall tau exact: baseline tau=" + baseline.comparison.kendallTau + " (" + baseline.comparison.verdict + "); full inversion tau=" +
      fullInv.comparison.kendallTau + " inverted=" + fullInv.comparison.invertedPairs.length + " (" + fullInv.comparison.verdict + "); single swap tau=" +
      swap.comparison.kendallTau + " inverted=" + swap.comparison.invertedPairs.length + " (" + swap.comparison.verdict + ")",
  );
  for (const c of suite) {
    console.log(
      "  SUITE " + c.caseId + " tau=" + r3(c.comparison.kendallTau) + " concordant=" + c.comparison.concordantPairs + " discordant=" + c.comparison.discordantPairs +
        " simRank=[" + c.comparison.simulatedRanking.join(" > ") + "] cpuRank=[" + c.comparison.cpuLiveRanking.join(" > ") + "] maxDrift=" +
        r3(c.comparison.maxAbsRelativeDriftPct) + "% verdict=" + c.comparison.verdict,
    );
  }
  console.log(
    "  LIVE HOST simRank=[" + liveComparison.simulatedRanking.join(" > ") + "] cpuLiveRank=[" + liveComparison.cpuLiveRanking.join(" > ") + "] tau=" +
      r3(liveComparison.kendallTau) + " concordant=" + liveComparison.concordantPairs + " discordant=" + liveComparison.discordantPairs + " tied=" +
      liveComparison.tiedPairs + " inverted=" + JSON.stringify(liveComparison.invertedPairs) + " maxDrift=" + r3(liveComparison.maxAbsRelativeDriftPct) +
      "% verdict=" + liveComparison.verdict,
  );
  for (const d of liveComparison.relativeDriftBySchedule) {
    console.log("  LIVE DRIFT " + d.scheduleId.padEnd(22) + " simNorm=" + r3(d.simulatedNormalizedCost) + " cpuNorm=" + r3(d.cpuLiveNormalizedCost) + " drift=" + r3(d.relativeDriftPct) + "%");
  }

  // FB4
  for (const c of [...suite.map((s) => s.comparison), liveComparison]) {
    assert.equal(c.governingSubstrate, "CPU_LIVE", "FB4: governing substrate");
    assert.equal(c.cpuLiveAlwaysGoverns, true, "FB4: cpuLiveAlwaysGoverns");
    assert.equal(c.simulationCanOverrideCpuLive, false, "FB4: simulation cannot override");
    assert.ok(c.verdict.endsWith("CPU_LIVE_GOVERNS"), "FB4: verdict governed by CPU_LIVE");
  }
  for (const p of report.simulatedPredictions) {
    assert.equal(p.predictionKind, "SIMULATION_ONLY", "FB4: prediction kind");
    assert.equal(p.evidenceOnly, true, "FB4: evidence only");
    assert.equal(p.canOverrideCpuGate, false, "FB4: cannot override gate");
  }
  assert.equal(liveComparison.comparisonKind, "LIVE_HOST_TELEMETRY", "FB4: live comparison kind");
  results.FB4 = "PASS";
  console.log("FB4 PASS: governingSubstrate=CPU_LIVE, cpuLiveAlwaysGoverns=true, simulationCanOverrideCpuLive=false across live and deterministic suites; simulations evidenceOnly");

  // FB5
  for (const r of live.runs) {
    assert.ok(ledgerOk(r.liveLedger), "FB5: live ledger " + r.runId);
    assert.ok(ledgerOk(r.structuralLedger), "FB5: structural ledger " + r.runId);
  }
  for (const r of report.structuralRuns) assert.ok(ledgerOk(r.structuralLedger), "FB5: report structural ledger " + r.runId);
  for (const p of report.simulatedPredictions) assert.ok(ledgerOk(p.ledger), "FB5: simulated ledger " + p.scheduleId);
  results.FB5 = "PASS";
  console.log("FB5 PASS: exact 5-term cost conservation (residual <= 1e-12) across 4 live ledgers, 4 structural ledgers and 4 simulated ledgers");

  // FB6
  assert.ok(report.adversarialProbeCount >= 16, "FB6: probe count");
  assert.equal(report.adversarialAllRejected, true, "FB6: all rejected");
  for (const p of report.adversarialProbes) {
    assert.equal(p.rejected, true, "FB6: rejected " + p.probeId);
    assert.equal(p.passed, true, "FB6: expected code " + p.probeId);
    assert.ok(p.observedRejectionCodes.length > 0, "FB6: explicit code " + p.probeId);
  }
  assert.equal(report.honestClaimAccepted, true, "FB6: honest concordant claim accepted");
  assert.equal(report.honestInversionClaimAccepted, true, "FB6: honest inversion claim accepted");
  results.FB6 = "PASS";
  console.log(
    "FB6 PASS: " + report.adversarialProbeCount + "/" + report.adversarialProbeCount + " adversarial probes rejected fail-closed (" +
      report.adversarialProbes.map((p) => p.probeId + "=" + p.observedRejectionCodes.join("|")).join(", ") + "); honest claims accepted",
  );

  // FB7
  const h = M337_HONESTY;
  assert.deepEqual(report.honesty, h, "FB7: report honesty");
  assert.equal(h.liveExecutionSubstrate, "CPU_LIVE");
  assert.equal(h.transportKind, "CPU_LIVE_WORKER_IPC_TRANSPORT");
  assert.equal(h.gpuTpuStatus, "NOT_AVAILABLE");
  assert.equal(h.rdmaStatus, "NOT_AVAILABLE");
  assert.equal(h.virtualSiliconStatus, "SIMULATION_ONLY");
  assert.equal(h.virtualSiliconEvidenceOnly, true);
  assert.equal(h.virtualSiliconCanOverrideCpuGate, false);
  assert.equal(h.scp4dStatus, "STUB_ONLY");
  assert.equal(h.physicalChipStatus, "NOT_ESTABLISHED");
  assert.equal(h.acquisitionGateStatus, "LOCKED (0 of 5)");
  assert.equal(h.customerSavingsStatus, "UNMEASURED_UNTIL_CUSTOMER_RUN");
  assert.equal(h.realCustomerRunCount, 0);
  assert.equal(h.physicalBoardStatus, "needs real board");
  assert.ok(report.honestyFooter.includes("needs real board"), "FB7: footer");
  results.FB7 = "PASS";
  console.log("FB7 PASS: honesty block intact: " + report.honestyFooter);

  // FB8
  const bannedPatterns = [
    { label: "banned-tier-word", re: new RegExp("\\bl" + "ayer\\b", "i") },
    { label: "banned-medical-word", re: new RegExp("diag" + "nos", "i") },
    { label: "banned-person-word", re: new RegExp("\\bpat" + "ients?\\b", "i") },
    { label: "ts-colon", re: new RegExp(":\\s*" + "an" + "y\\b") },
    { label: "ts-as", re: new RegExp("\\bas\\s+" + "an" + "y\\b") },
    { label: "ts-generic", re: new RegExp("<" + "an" + "y>") },
  ];
  const protectedPattern = new RegExp("/r" + "oe|misdiag" + "nos|global-" + "snapshot|\\/global\\/", "i");
  for (const rel of M337_FILES) {
    assert.ok(existsSync(path.join(ROOT, rel)), "FB8: file present " + rel);
    const text = readFileSync(path.join(ROOT, rel), "utf8");
    for (const pat of bannedPatterns) assert.equal(pat.re.test(text), false, "FB8: pattern " + pat.label + " in " + rel);
    assert.equal(protectedPattern.test(text), false, "FB8: protected path pattern in " + rel);
  }
  const regressionMode = process.env.AETHEL_MILESTONE_REGRESSION === "1";
  const changed = new Set<string>([
    ...lines(git("diff --name-only origin/main")).filter((p) => p !== "tsconfig.tsbuildinfo" && !p.startsWith("reports/")),
    ...lines(git("ls-files --others --exclude-standard")).filter(
      (p) => !p.startsWith(".next/") && !p.startsWith("next-env") && p !== "tsconfig.tsbuildinfo" && !p.startsWith("reports/"),
    ),
  ]);
  for (const p of changed) {
    if (regressionMode && !M337_FILES.includes(p)) continue;
    for (const frozen of FROZEN_PREFIXES) assert.equal(p === frozen || p.startsWith(frozen), false, "FB8: protected path " + p);
  }
  assert.equal(lines(git("diff --diff-filter=D --name-only origin/main")).length, 0, "FB8: zero deletions");
  if (!regressionMode) {
    for (const p of changed) assert.ok(M337_FILES.includes(p), "FB8: unexpected change " + p);
    for (const f of M337_FILES) assert.ok(changed.has(f), "FB8: expected new file " + f);
  }
  results.FB8 = "PASS";
  console.log(
    "FB8 PASS: zero banned terms, zero escape types, protected-path regex clean; single-PR scope " +
      (regressionMode ? "allowlist skipped (AETHEL_MILESTONE_REGRESSION=1)" : "exactly the 2 new M337 files") +
      "; changed vs origin/main: " + ([...changed].sort().join(", ") || "(none)"),
  );

  // FB9
  for (const s of [ACV_27_SCRIPT, ACV_28_SCRIPT]) {
    assert.ok(existsSync(path.join(ROOT, s)), "FB9: sealed script present " + s);
    assert.equal(git("diff --name-only origin/main -- " + s).trim(), "", "FB9: sealed script untouched " + s);
    assert.equal(sha256Hex(readFileSync(path.join(ROOT, s), "utf8")), sha256Hex(git("show origin/main:" + s)), "FB9: byte-identical " + s);
  }
  results.FB9 = "PASS";
  console.log("FB9 PASS: sealed ACV-2.7 and ACV-2.8 scripts untouched (byte-identical to origin/main); ACV-2.7 remains NOT MET (sealed " + ACV_27_SEALED_SHA256 + "), ACV-2.8 remains MET (sealed " + ACV_28_SEALED_SHA256 + ")");

  // FB10
  const second = await buildM337FoundryFalsificationBridgeReport();
  const { m337FoundryFalsificationManifestSha256: d1, ...body1 } = report;
  const { m337FoundryFalsificationManifestSha256: d2, ...body2 } = second.report;
  assert.equal(d1, sha256Hex(canonicalJson(body1)), "FB10: digest is canonical hash of body");
  assert.equal(d1, d2, "FB10: deterministic digest");
  assert.equal(canonicalJson(body1), canonicalJson(body2), "FB10: byte-identical bodies");
  assert.equal(report.liveComparisonExcludedFromManifest, true, "FB10: live comparison excluded");
  const bodyText = canonicalJson(body1);
  for (const k of ["wallMs", "computeSumMs", "communicationPhaseMs", "dispatchSerializationMs", "LIVE_HOST_TELEMETRY", "poolSpawnMs"]) {
    assert.equal(bodyText.includes(k), false, "FB10: no live field " + k);
  }
  assert.match(d1, HEX64);
  results.FB10 = "PASS";
  console.log("FB10 PASS: builder run twice produced byte-identical m337FoundryFalsificationManifestSha256=" + d1 + " (live wall-clock telemetry and live comparison excluded from digest)");

  const passed = Object.values(results).filter((v) => v === "PASS").length;
  console.log("m337FoundryFalsificationManifestSha256: " + d1);
  console.log("RESULT: FB1-FB10 " + passed + "/10 PASS");
  assert.equal(passed, 10);
}

main().catch((err: unknown) => {
  console.error(err);
  process.exit(1);
});
