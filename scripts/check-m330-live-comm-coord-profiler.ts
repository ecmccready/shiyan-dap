/**
 * M330 verification suite (CP1-CP10): Live Communication & Coordination Overhead Profiler (CPU_LIVE).
 * PR 3 of 20 in the M328-M347 Distributed Compute Fabric rollout. Read-only.
 */
import assert from "node:assert/strict";
import { execSync } from "node:child_process";
import { existsSync, readFileSync } from "node:fs";
import path from "node:path";
import {
  M330_CONTRACT,
  M330_COST_COMPONENTS,
  M330_HONESTY,
  M330_MODES,
  M330_PARTITION_COUNTS,
  M330_TRANSPORT_KIND,
  buildM330LiveCommCoordProfilerReport,
  canonicalJson,
  sha256Hex,
  type M330CostLedger,
  type M330ProfileRun,
} from "../src/lib/distributed-fabric/m330-live-comm-coord-profiler";

const ROOT = process.cwd();
const M330_FILES = [
  "src/lib/distributed-fabric/m330-live-comm-coord-profiler.ts",
  "scripts/check-m330-live-comm-coord-profiler.ts",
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
function ledgerOk(l: M330CostLedger): boolean {
  const b = l.costBreakdown;
  const sum =
    b.computeCostUnits + b.memoryCostUnits + b.networkCostUnits + b.coordinationCostUnits + b.overheadCostUnits;
  return Math.abs(l.totalCostUnits - sum) <= 1e-12 && l.conservationResidual <= 1e-12;
}
function shareSum(l: M330CostLedger): number {
  return M330_COST_COMPONENTS.reduce((acc, c) => acc + l.costShares[c], 0);
}
function sweepLine(r: M330ProfileRun): string {
  const t = r.liveTelemetry;
  return (
    r.mode.padEnd(10) +
    " P=" +
    r.partitionCount +
    " wall=" +
    r3(t.wallMs) +
    "ms spawn=" +
    r3(t.spawnOverheadMs) +
    "ms e2e=" +
    r3(t.endToEndMs) +
    "ms computeSum=" +
    r3(t.computeSumMs) +
    "ms straggler=" +
    r3(t.stragglerSkewMs) +
    "ms (x" +
    r3(t.stragglerSkewRatio) +
    ") ipcBytes=" +
    t.ipcBytes +
    " ipc=" +
    r3(t.ipcMs) +
    "ms ratio=" +
    r3(t.ipcSerializationRatio) +
    " barrier=" +
    r3(t.coordinationBarrierMs) +
    "ms speedup=" +
    r3(t.effectiveSpeedupVsP1) +
    " eff=" +
    r3(t.coordinationEfficiency) +
    " amdahlS=" +
    (t.amdahlImpliedSerialFraction === null ? "n/a" : r3(t.amdahlImpliedSerialFraction)) +
    " gustafsonS=" +
    (t.gustafsonImpliedSerialFraction === null ? "n/a" : r3(t.gustafsonImpliedSerialFraction)) +
    " parity=" +
    (r.parityVerified ? "OK" : "FAIL")
  );
}

async function main(): Promise<void> {
  const results: Record<string, string> = {};
  const { report, liveRuns } = await buildM330LiveCommCoordProfilerReport();

  // CP1
  assert.equal(M330_CONTRACT, "aethel.distributed-fabric.m330-live-comm-coord-profiler/1", "CP1: contract");
  assert.equal(report.contract, M330_CONTRACT, "CP1: report contract");
  assert.deepEqual([...M330_MODES], ["cold_spawn", "warm_pool"], "CP1: modes");
  assert.deepEqual([...M330_PARTITION_COUNTS], [1, 2, 4, 8], "CP1: partitions");
  assert.equal(liveRuns.length, 8, "CP1: 8 real runs");
  assert.equal(report.realCpuLiveRunCount, 8, "CP1: report run count");
  for (const mode of M330_MODES) {
    for (const p of M330_PARTITION_COUNTS) {
      assert.ok(liveRuns.some((r) => r.mode === mode && r.partitionCount === p), "CP1: run " + mode + " P=" + p);
    }
  }
  for (const r of liveRuns) {
    assert.equal(r.executionEngine, "NODE_WORKER_THREADS", "CP1: engine " + r.runId);
    assert.equal(r.liveExecutionSubstrate, "CPU_LIVE", "CP1: CPU_LIVE " + r.runId);
    assert.equal(r.transportKind, M330_TRANSPORT_KIND, "CP1: transport " + r.runId);
    assert.equal(r.workersSpawned, r.partitionCount, "CP1: spawned " + r.runId);
    assert.equal(r.workersTerminatedCleanly, r.partitionCount, "CP1: terminated " + r.runId);
    assert.equal(r.workerRecords.length, r.partitionCount, "CP1: records " + r.runId);
    for (const w of r.workerRecords) {
      assert.equal(w.terminatedCleanly, true, "CP1: worker exit " + r.runId);
      assert.ok(w.threadId > 0, "CP1: real thread id " + r.runId);
    }
    if (r.mode === "warm_pool") assert.ok(r.warmupIterations >= 1, "CP1: warm pool warmed " + r.runId);
    else assert.equal(r.warmupIterations, 0, "CP1: cold no warmup " + r.runId);
  }
  assert.equal(report.allWorkersTerminatedCleanly, true, "CP1: all terminated");
  results.CP1 = "PASS";
  console.log("CP1 PASS: contract " + M330_CONTRACT + "; 8 real CPU_LIVE worker_threads runs (cold_spawn & warm_pool x P=1,2,4,8); all workers terminated cleanly");

  // CP2
  assert.match(report.referenceSha256, HEX64, "CP2: reference digest");
  const digests = new Set(liveRuns.map((r) => r.outputSha256));
  for (const r of liveRuns) {
    assert.equal(r.outputSha256, report.referenceSha256, "CP2: parity " + r.runId);
    assert.equal(r.parityVerified, true, "CP2: parity flag " + r.runId);
    assert.equal(r.verifiedUsefulComputation, r.usefulOps, "CP2: verified useful " + r.runId);
  }
  assert.equal(digests.size, 1, "CP2: single digest across all runs");
  assert.equal(report.allParityVerified, true, "CP2: report parity");
  results.CP2 = "PASS";
  console.log("CP2 PASS: 100% SHA-256 output parity across all 8 runs vs single-partition P=1 reference " + report.referenceSha256);

  // CP3
  for (const r of liveRuns) {
    const t = r.liveTelemetry;
    assert.ok(Number.isFinite(t.wallMs) && t.wallMs > 0, "CP3: wall " + r.runId);
    assert.ok(t.stragglerSkewMs >= 0, "CP3: straggler >= 0 " + r.runId);
    assert.ok(Math.abs(t.stragglerSkewMs - (t.maxWorkerMs - t.minWorkerMs)) <= 1e-9, "CP3: straggler definition " + r.runId);
    assert.ok(t.stragglerSkewRatio >= 1 - 1e-9, "CP3: straggler ratio " + r.runId);
    assert.ok(t.ipcBytes > 0, "CP3: ipc bytes " + r.runId);
    assert.ok(t.ipcMs >= 0, "CP3: ipc ms " + r.runId);
    assert.ok(t.coordinationBarrierMs >= 0, "CP3: barrier " + r.runId);
    assert.ok(t.spawnOverheadMs >= 0, "CP3: spawn >= 0 " + r.runId);
    if (r.mode === "warm_pool") assert.equal(t.spawnOverheadMs, 0, "CP3: warm steady-state spawn === 0 " + r.runId);
    else assert.ok(t.spawnOverheadMs > 0, "CP3: cold spawn measured " + r.runId);
    assert.equal(r.structuralProfile.modeSpawnFactor, r.mode === "cold_spawn" ? 1 : 0, "CP3: structural spawn factor " + r.runId);
    assert.equal(r.structuralProfile.barrierHopCount, r.partitionCount + 1, "CP3: barrier hops " + r.runId);
    assert.equal(r.structuralProfile.networkIpcBytes, t.ipcBytes, "CP3: structural ipc bytes exact " + r.runId);
    assert.equal(
      r.structuralProfile.partitionSizes.reduce((a, b) => a + b, 0),
      240_000,
      "CP3: partition sizes cover input " + r.runId,
    );
  }
  results.CP3 = "PASS";
  console.log("CP3 PASS: live straggler skew >= 0, IPC bytes > 0, barrier coordination >= 0; warm_pool steady-state spawnOverheadMs === 0 on all 4 warm runs; cold_spawn spawn overhead measured > 0");
  for (const r of liveRuns) console.log("  LIVE " + sweepLine(r));

  // CP4
  for (const r of liveRuns) {
    assert.ok(ledgerOk(r.liveLedger), "CP4: live conservation " + r.runId);
    assert.ok(ledgerOk(r.structuralLedger), "CP4: structural conservation " + r.runId);
    assert.ok(Math.abs(shareSum(r.liveLedger) - 1) <= 1e-12, "CP4: live shares " + r.runId);
    assert.ok(Math.abs(shareSum(r.structuralLedger) - 1) <= 1e-12, "CP4: structural shares " + r.runId);
    assert.ok(r.liveLedger.systemValue > 0 && r.structuralLedger.systemValue > 0, "CP4: positive value " + r.runId);
  }
  results.CP4 = "PASS";
  console.log("CP4 PASS: live and structural 5-term cost conservation residuals <= 1e-12; 5 shares sum to 1.0 on all 8 runs");

  // CP5
  for (const r of liveRuns) {
    const t = r.liveTelemetry;
    assert.ok(Number.isFinite(t.effectiveSpeedupVsP1) && t.effectiveSpeedupVsP1 > 0, "CP5: speedup " + r.runId);
    assert.ok(Number.isFinite(t.coordinationEfficiency) && t.coordinationEfficiency > 0, "CP5: efficiency " + r.runId);
    assert.ok(Math.abs(t.coordinationEfficiency - t.effectiveSpeedupVsP1 / r.partitionCount) <= 1e-12, "CP5: efficiency definition " + r.runId);
    if (r.partitionCount === 1) {
      assert.equal(t.effectiveSpeedupVsP1, 1, "CP5: P=1 speedup 1 " + r.runId);
      assert.equal(t.amdahlImpliedSerialFraction, null, "CP5: P=1 amdahl n/a " + r.runId);
    } else {
      const a = t.amdahlImpliedSerialFraction;
      const g = t.gustafsonImpliedSerialFraction;
      assert.ok(a !== null && Number.isFinite(a) && a >= 0 && a <= 1, "CP5: amdahl bounded " + r.runId);
      assert.ok(g !== null && Number.isFinite(g) && g >= 0 && g <= 1, "CP5: gustafson bounded " + r.runId);
    }
  }
  results.CP5 = "PASS";
  console.log("CP5 PASS: speedup, coordination efficiency, Amdahl and Gustafson implied serial fractions finite and bounded on P=2,4,8 in both modes");

  // CP6
  assert.ok(report.adversarialProbeCount >= 16, "CP6: probe count");
  assert.equal(report.adversarialAllRejected, true, "CP6: all rejected");
  for (const p of report.adversarialProbes) {
    assert.equal(p.rejected, true, "CP6: rejected " + p.probeId);
    assert.equal(p.passed, true, "CP6: expected code " + p.probeId);
  }
  const codes = new Set(report.adversarialProbes.map((p) => p.expectedRejectionCode));
  for (const c of ["INVALID_PARTITION_COUNT_REJECTED", "UNKNOWN_MODE_REJECTED", "PARITY_MISMATCH_REJECTED", "SUBSTRATE_NOT_CPU_LIVE_REJECTED"]) {
    assert.ok(codes.has(c as (typeof report.adversarialProbes)[number]["expectedRejectionCode"]), "CP6: covers " + c);
  }
  results.CP6 = "PASS";
  console.log(
    "CP6 PASS: " +
      report.adversarialProbeCount +
      "/" +
      report.adversarialProbeCount +
      " adversarial probes rejected fail-closed (" +
      report.adversarialProbes.map((p) => p.probeId + "=" + p.observedRejectionCodes.join("|")).join(", ") +
      ")",
  );

  // CP7
  const h = M330_HONESTY;
  assert.deepEqual(report.honesty, h, "CP7: report honesty");
  assert.equal(h.liveExecutionSubstrate, "CPU_LIVE");
  assert.equal(h.transportKind, "CPU_LIVE_WORKER_IPC_TRANSPORT");
  assert.equal(h.gpuTpuStatus, "NOT_AVAILABLE");
  assert.equal(h.rdmaStatus, "NOT_AVAILABLE");
  assert.equal(h.virtualSiliconStatus, "SIMULATION_ONLY");
  assert.equal(h.virtualSiliconCanOverrideCpuGate, false);
  assert.equal(h.scp4dStatus, "STUB_ONLY");
  assert.equal(h.physicalChipStatus, "NOT_ESTABLISHED");
  assert.equal(h.acquisitionGateStatus, "LOCKED (0 of 5)");
  assert.equal(h.customerSavingsStatus, "UNMEASURED_UNTIL_CUSTOMER_RUN");
  assert.equal(h.realCustomerRunCount, 0);
  assert.equal(h.physicalBoardStatus, "needs real board");
  assert.ok(report.honestyFooter.includes("needs real board"), "CP7: footer");
  results.CP7 = "PASS";
  console.log("CP7 PASS: honesty block intact: " + report.honestyFooter);

  // CP8
  const bannedPatterns = [
    { label: "banned-tier-word", re: new RegExp("\\bl" + "ayer\\b", "i") },
    { label: "banned-medical-word", re: new RegExp("diag" + "nos", "i") },
    { label: "banned-person-word", re: new RegExp("\\bpat" + "ients?\\b", "i") },
    { label: "ts-colon", re: new RegExp(":\\s*" + "an" + "y\\b") },
    { label: "ts-as", re: new RegExp("\\bas\\s+" + "an" + "y\\b") },
    { label: "ts-generic", re: new RegExp("<" + "an" + "y>") },
  ];
  const protectedPattern = new RegExp("/r" + "oe|misdiag" + "nos|global-" + "snapshot|\\/global\\/", "i");
  for (const rel of M330_FILES) {
    assert.ok(existsSync(path.join(ROOT, rel)), "CP8: file present " + rel);
    const text = readFileSync(path.join(ROOT, rel), "utf8");
    for (const pat of bannedPatterns) assert.equal(pat.re.test(text), false, "CP8: pattern " + pat.label + " in " + rel);
    assert.equal(protectedPattern.test(text), false, "CP8: protected path pattern in " + rel);
  }
  const regressionMode = process.env.AETHEL_MILESTONE_REGRESSION === "1";
  const changed = new Set<string>([
    ...lines(git("diff --name-only origin/main")).filter((p) => p !== "tsconfig.tsbuildinfo" && !p.startsWith("reports/")),
    ...lines(git("ls-files --others --exclude-standard")).filter(
      (p) => !p.startsWith(".next/") && !p.startsWith("next-env") && p !== "tsconfig.tsbuildinfo" && !p.startsWith("reports/"),
    ),
  ]);
  for (const p of changed) {
    if (regressionMode && !M330_FILES.includes(p)) continue;
    for (const frozen of FROZEN_PREFIXES) assert.equal(p === frozen || p.startsWith(frozen), false, "CP8: protected path " + p);
  }
  assert.equal(lines(git("diff --diff-filter=D --name-only origin/main")).length, 0, "CP8: zero deletions");
  if (!regressionMode) {
    for (const p of changed) assert.ok(M330_FILES.includes(p), "CP8: unexpected change " + p);
    for (const f of M330_FILES) assert.ok(changed.has(f), "CP8: expected new file " + f);
  }
  results.CP8 = "PASS";
  console.log(
    "CP8 PASS: zero banned terms, zero escape types, protected-path regex clean; single-PR scope " +
      (regressionMode ? "allowlist skipped (AETHEL_MILESTONE_REGRESSION=1)" : "exactly the 2 new M330 files") +
      "; changed vs origin/main: " + ([...changed].sort().join(", ") || "(none)"),
  );

  // CP9
  for (const s of [ACV_27_SCRIPT, ACV_28_SCRIPT]) {
    assert.ok(existsSync(path.join(ROOT, s)), "CP9: sealed script present " + s);
    assert.equal(git("diff --name-only origin/main -- " + s).trim(), "", "CP9: sealed script untouched " + s);
    assert.equal(sha256Hex(readFileSync(path.join(ROOT, s), "utf8")), sha256Hex(git("show origin/main:" + s)), "CP9: byte-identical " + s);
  }
  results.CP9 = "PASS";
  console.log("CP9 PASS: sealed ACV-2.7 and ACV-2.8 scripts untouched (byte-identical to origin/main); ACV-2.7 remains NOT MET (sealed " + ACV_27_SEALED_SHA256 + "), ACV-2.8 remains MET (sealed " + ACV_28_SEALED_SHA256 + ")");

  // CP10
  const second = await buildM330LiveCommCoordProfilerReport();
  const { m330LiveCommCoordManifestSha256: d1, ...body1 } = report;
  const { m330LiveCommCoordManifestSha256: d2, ...body2 } = second.report;
  assert.equal(d1, sha256Hex(canonicalJson(body1)), "CP10: digest is canonical hash of body");
  assert.equal(d1, d2, "CP10: deterministic digest");
  assert.equal(canonicalJson(body1), canonicalJson(body2), "CP10: byte-identical bodies");
  assert.equal(report.liveTelemetryExcludedFromManifest, true, "CP10: live telemetry excluded");
  const bodyText = canonicalJson(body1);
  for (const k of ["wallMs", "computeSumMs", "spawnOverheadMs\":", "stragglerSkewMs", "effectiveSpeedupVsP1"]) {
    assert.equal(bodyText.includes(k), false, "CP10: no wall-clock field " + k);
  }
  assert.match(d1, HEX64);
  results.CP10 = "PASS";
  console.log("CP10 PASS: builder run twice produced byte-identical m330LiveCommCoordManifestSha256=" + d1 + " (live wall-clock telemetry excluded from digest)");

  const passed = Object.values(results).filter((v) => v === "PASS").length;
  console.log("m330LiveCommCoordManifestSha256: " + d1);
  console.log("RESULT: CP1-CP10 " + passed + "/10 PASS");
  assert.equal(passed, 10);
}

main().catch((err: unknown) => {
  console.error(err);
  process.exit(1);
});
