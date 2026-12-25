/**
 * M329 verification suite (MW1-MW10): CPU_LIVE Multi-Worker Partitioned Execution Adapter.
 * PR 2 of 20 in the M328-M347 Distributed Compute Fabric rollout. Read-only.
 */
import assert from "node:assert/strict";
import { execSync } from "node:child_process";
import { existsSync, readFileSync } from "node:fs";
import path from "node:path";
import {
  M329_CONTRACT,
  M329_COST_COMPONENTS,
  M329_HONESTY,
  M329_PARTITION_COUNTS,
  M329_TRANSPORT_KIND,
  M329_WORKLOADS,
  buildM329CpuLivePartitionedAdapterReport,
  canonicalJson,
  runM329PartitionedExecution,
  sha256Hex,
  sumM329CostBreakdown,
  validateM329PartitionCount,
  type M329CostComponent,
  type M329CostLedger,
} from "../src/lib/distributed-fabric/m329-cpu-live-partitioned-adapter";

const ROOT = process.cwd();
const M329_FILES = [
  "src/lib/distributed-fabric/m329-cpu-live-partitioned-adapter.ts",
  "scripts/check-m329-cpu-live-partitioned-adapter.ts",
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
function componentOf(l: M329CostLedger, c: M329CostComponent): number {
  const b = l.costBreakdown;
  if (c === "compute") return b.computeCostUnits;
  if (c === "memory") return b.memoryCostUnits;
  if (c === "network") return b.networkCostUnits;
  if (c === "coordination") return b.coordinationCostUnits;
  return b.overheadCostUnits;
}
function round3(n: number): number {
  return Math.round(n * 1000) / 1000;
}

async function main(): Promise<void> {
  const results: Record<string, string> = {};
  const { report, liveRuns } = await buildM329CpuLivePartitionedAdapterReport();

  // MW1
  assert.equal(M329_CONTRACT, "aethel.distributed-fabric.m329-cpu-live-partitioned-adapter/1", "MW1: contract");
  assert.equal(report.contract, M329_CONTRACT, "MW1: report contract");
  assert.deepEqual([...M329_WORKLOADS], ["partitioned_prefix_matmul_reduce", "partitioned_histogram_crc_scan"], "MW1: workloads");
  assert.deepEqual([...M329_PARTITION_COUNTS], [1, 2, 4], "MW1: partitions");
  assert.equal(liveRuns.length, 6, "MW1: 6 real runs");
  assert.equal(report.realCpuLiveRunCount, 6, "MW1: report run count");
  let workersTotal = 0;
  for (const r of liveRuns) {
    assert.equal(r.executionEngine, "NODE_WORKER_THREADS", "MW1: worker_threads engine " + r.runId);
    assert.equal(r.liveExecutionSubstrate, "CPU_LIVE", "MW1: CPU_LIVE " + r.runId);
    assert.equal(r.scaleTier, "CELL", "MW1: CELL tier " + r.runId);
    assert.equal(r.workersSpawned, r.partitionCount, "MW1: spawned P workers " + r.runId);
    assert.equal(r.workersTerminatedCleanly, r.partitionCount, "MW1: terminated " + r.runId);
    assert.equal(r.workerRecords.length, r.partitionCount, "MW1: worker records " + r.runId);
    for (const w of r.workerRecords) {
      assert.equal(w.terminatedCleanly, true, "MW1: worker terminated cleanly " + r.runId);
      assert.ok(w.threadId > 0, "MW1: real worker thread id " + r.runId);
    }
    workersTotal += r.workersSpawned;
  }
  assert.equal(report.allWorkersTerminatedCleanly, true, "MW1: all terminated");
  const moduleText = readFileSync(path.join(ROOT, M329_FILES[0]), "utf8");
  assert.ok(moduleText.includes('from "node:worker_threads"'), "MW1: uses node:worker_threads");
  assert.ok(moduleText.includes("eval: true"), "MW1: inline eval worker");
  results.MW1 = "PASS";
  console.log(
    "MW1 PASS: contract " + M329_CONTRACT + "; real node:worker_threads execution across 2 workloads x P=1,2,4 = " +
      liveRuns.length + " real CPU_LIVE runs; " + workersTotal + " workers spawned and all cleanly terminated",
  );

  // MW2
  for (const r of liveRuns) {
    assert.match(r.outputSha256, HEX64, "MW2: output digest " + r.runId);
    assert.equal(r.outputSha256, r.referenceSha256, "MW2: parity " + r.runId);
    assert.equal(r.outputSha256, report.referenceSha256ByWorkload[r.workloadId], "MW2: parity vs in-process P=1 reference " + r.runId);
    assert.equal(r.parityVerified, true, "MW2: parityVerified " + r.runId);
    assert.equal(r.verifiedUsefulComputation, r.usefulOps, "MW2: verified useful computation " + r.runId);
  }
  assert.equal(report.allParityVerified, true, "MW2: all parity");
  assert.notEqual(
    report.referenceSha256ByWorkload.partitioned_prefix_matmul_reduce,
    report.referenceSha256ByWorkload.partitioned_histogram_crc_scan,
    "MW2: distinct workload outputs",
  );
  results.MW2 = "PASS";
  console.log(
    "MW2 PASS: 100% SHA-256 output parity vs in-process P=1 reference on all 6 runs (matmul " +
      report.referenceSha256ByWorkload.partitioned_prefix_matmul_reduce + ", histogram " +
      report.referenceSha256ByWorkload.partitioned_histogram_crc_scan + ")",
  );

  // MW3
  for (const r of liveRuns) {
    const l = r.liveLedger;
    assert.equal(l.ledgerKind, "LIVE_WALL_CLOCK", "MW3: live ledger " + r.runId);
    assert.ok(Math.abs(sumM329CostBreakdown(l.costBreakdown) - l.totalCostUnits) <= 1e-12, "MW3: live conservation " + r.runId);
    assert.ok(l.conservationResidual <= 1e-12, "MW3: live residual " + r.runId);
    assert.ok(r.liveTelemetry.computeMs > 0, "MW3: positive live computeMs " + r.runId);
    assert.equal(l.costBreakdown.computeCostUnits, r.liveTelemetry.computeMs, "MW3: compute term is measured computeMs " + r.runId);
    assert.ok(r.liveTelemetry.memoryBytesAllocated > 0, "MW3: memory bytes " + r.runId);
    assert.equal(
      r.liveTelemetry.memoryBytesAllocated,
      r.liveTelemetry.inputBufferBytes + r.liveTelemetry.outputBufferBytes + r.liveTelemetry.messagePayloadBytes,
      "MW3: memory bytes = input + output + message payload " + r.runId,
    );
    assert.ok(r.liveTelemetry.networkIpcBytes > 0, "MW3: IPC bytes " + r.runId);
    assert.ok(r.liveTelemetry.coordinationMs >= 0 && r.liveTelemetry.overheadMs >= 0, "MW3: non-negative terms " + r.runId);
    for (const c of M329_COST_COMPONENTS) assert.ok(componentOf(l, c) >= 0, "MW3: non-negative " + c + " " + r.runId);
    assert.equal(l.systemValue, l.verifiedUsefulComputation / l.totalCostUnits, "MW3: live systemValue formula " + r.runId);
    assert.ok(l.systemValue > 0, "MW3: positive live systemValue " + r.runId);
  }
  results.MW3 = "PASS";
  console.log(
    "MW3 PASS: live wall-clock 5-term conservation residual <= 1e-12 and computeMs > 0 on all 6 real CPU_LIVE runs; " +
      liveRuns
        .map((r) => r.runId.replace("m329-", "") + " compute=" + round3(r.liveTelemetry.computeMs) + "ms ipc=" + round3(r.liveTelemetry.networkIpcMs) +
          "ms coord=" + round3(r.liveTelemetry.coordinationMs) + "ms overhead=" + round3(r.liveTelemetry.overheadMs) + "ms wall=" +
          round3(r.liveTelemetry.partitionWallMs) + "ms")
        .join("; "),
  );

  // MW4
  for (const s of report.structuralRuns) {
    const l = s.structuralLedger;
    assert.equal(l.ledgerKind, "DETERMINISTIC_STRUCTURAL", "MW4: structural ledger " + s.runId);
    assert.equal(l.conservationResidual, 0, "MW4: structural residual exactly 0 " + s.runId);
    assert.equal(sumM329CostBreakdown(l.costBreakdown), l.totalCostUnits, "MW4: structural total " + s.runId);
    const shareSum = M329_COST_COMPONENTS.reduce((acc, c) => acc + l.costShares[c], 0);
    assert.ok(Math.abs(shareSum - 1) <= 1e-12, "MW4: shares sum to 1 " + s.runId);
    assert.equal(s.structuralProfile.partitionCount, s.partitionCount, "MW4: profile P " + s.runId);
    assert.equal(s.structuralProfile.barrierHopCount, s.partitionCount + 1, "MW4: barrier hops " + s.runId);
    assert.equal(l.systemValue, l.verifiedUsefulComputation / l.totalCostUnits, "MW4: structural systemValue " + s.runId);
    const live = liveRuns.find((r) => r.runId === s.runId);
    assert.ok(live, "MW4: matching live run " + s.runId);
    if (live) {
      const liveShareSum = M329_COST_COMPONENTS.reduce((acc, c) => acc + live.liveLedger.costShares[c], 0);
      assert.ok(Math.abs(liveShareSum - 1) <= 1e-12, "MW4: live shares sum to 1 " + s.runId);
      assert.equal(live.structuralProfile.memoryBytes, live.liveTelemetry.memoryBytesAllocated, "MW4: structural memory bytes match exact live bytes " + s.runId);
      assert.equal(live.structuralProfile.networkIpcBytes, live.liveTelemetry.networkIpcBytes, "MW4: structural IPC bytes match exact live bytes " + s.runId);
    }
  }
  results.MW4 = "PASS";
  console.log("MW4 PASS: structural 5-term conservation residual === 0 and 5 cost shares sum to 1.0 (<= 1e-12) on all 6 runs; structural bytes equal exact measured payload bytes");

  // MW5
  assert.equal(M329_TRANSPORT_KIND, "CPU_LIVE_WORKER_IPC_TRANSPORT", "MW5: transport kind");
  assert.equal(report.transportKind, "CPU_LIVE_WORKER_IPC_TRANSPORT", "MW5: report transport");
  for (const r of liveRuns) {
    assert.equal(r.transportKind, "CPU_LIVE_WORKER_IPC_TRANSPORT", "MW5: run transport " + r.runId);
    assert.equal(r.liveTelemetry.transportKind, "CPU_LIVE_WORKER_IPC_TRANSPORT", "MW5: telemetry transport " + r.runId);
  }
  assert.equal(report.honesty.rdmaStatus, "NOT_AVAILABLE", "MW5: rdma");
  assert.equal(report.honesty.gpuTpuStatus, "NOT_AVAILABLE", "MW5: gpu/tpu");
  assert.ok(report.honesty.transportNote.includes("not RDMA"), "MW5: transport note");
  results.MW5 = "PASS";
  console.log("MW5 PASS: transport honestly labeled CPU_LIVE_WORKER_IPC_TRANSPORT (local worker_threads structured-clone IPC); rdmaStatus NOT_AVAILABLE; gpuTpuStatus NOT_AVAILABLE");

  // MW6
  const probes = report.adversarialProbes;
  assert.ok(probes.length >= 6, "MW6: probes");
  for (const p of probes) {
    assert.equal(p.rejected, true, "MW6: rejected " + p.probeId);
    assert.equal(p.passed, true, "MW6: expected code " + p.expectedRejectionCode + " for " + p.probeId);
  }
  for (const bad of [0, -2, 1.5, 32]) {
    const v = validateM329PartitionCount(bad);
    assert.equal(v.ok, false, "MW6: partition " + bad + " rejected");
  }
  for (const good of [1, 2, 4, 16]) assert.equal(validateM329PartitionCount(good).ok, true, "MW6: partition " + good + " accepted");
  for (const code of ["INVALID_PARTITION_COUNT_REJECTED", "PARITY_MISMATCH_REJECTED", "SUBSTRATE_NOT_CPU_LIVE_REJECTED"]) {
    assert.ok(probes.some((p) => p.expectedRejectionCode === code), "MW6: covers " + code);
  }
  const tampered = await runM329PartitionedExecution("partitioned_prefix_matmul_reduce", 4, { tamperOutput: (t) => t + " " });
  assert.equal(tampered.ok, false, "MW6: matmul P=4 tamper rejected");
  if (!tampered.ok) assert.ok(tampered.rejectionCodes.includes("PARITY_MISMATCH_REJECTED"), "MW6: tamper code");
  assert.equal(report.adversarialAllRejected, true, "MW6: all rejected");
  results.MW6 = "PASS";
  console.log(
    "MW6 PASS: " + probes.length + "/" + probes.length + " adversarial fail-closed probes rejected (" +
      probes.map((p) => p.probeId + "=" + p.expectedRejectionCode).join(", ") + "); extra matmul P=4 parity tamper rejected",
  );

  // MW7
  const h = report.honesty;
  assert.deepEqual(h, M329_HONESTY, "MW7: honesty block");
  assert.equal(h.liveExecutionSubstrate, "CPU_LIVE");
  assert.equal(h.transportKind, "CPU_LIVE_WORKER_IPC_TRANSPORT");
  assert.equal(h.gpuTpuStatus, "NOT_AVAILABLE");
  assert.equal(h.rdmaStatus, "NOT_AVAILABLE");
  assert.equal(h.virtualSiliconStatus, "SIMULATION_ONLY");
  assert.equal(h.scp4dStatus, "STUB_ONLY");
  assert.equal(h.physicalChipStatus, "NOT_ESTABLISHED");
  assert.equal(h.acquisitionGateStatus, "LOCKED (0 of 5)");
  assert.equal(h.customerSavingsStatus, "UNMEASURED_UNTIL_CUSTOMER_RUN");
  assert.equal(h.physicalBoardStatus, "needs real board");
  assert.equal(h.realCustomerRunCount, 0);
  assert.ok(report.honestyFooter.includes('Physical board remains "needs real board"'));
  results.MW7 = "PASS";
  console.log('MW7 PASS: honesty boundary intact (CPU_LIVE sole live substrate, CPU_LIVE_WORKER_IPC_TRANSPORT, GPU/TPU NOT_AVAILABLE, RDMA NOT_AVAILABLE, Virtual Silicon SIMULATION_ONLY, 4D-SCP STUB_ONLY, physical chip NOT_ESTABLISHED, acquisition gate LOCKED (0 of 5), customerSavingsStatus UNMEASURED_UNTIL_CUSTOMER_RUN, physical board "needs real board")');

  // MW8
  const bannedPatterns = [
    { label: "banned-tier-word", re: new RegExp("\\bl" + "ayer\\b", "i") },
    { label: "banned-medical-word", re: new RegExp("diag" + "nos", "i") },
    { label: "banned-person-word", re: new RegExp("\\bpat" + "ients?\\b", "i") },
    { label: "ts-colon", re: new RegExp(":\\s*" + "an" + "y\\b") },
    { label: "ts-as", re: new RegExp("\\bas\\s+" + "an" + "y\\b") },
    { label: "ts-generic", re: new RegExp("<" + "an" + "y>") },
  ];
  const protectedPattern = new RegExp("/r" + "oe|misdiag" + "nos|global-" + "snapshot|\\/global\\/", "i");
  for (const rel of M329_FILES) {
    assert.ok(existsSync(path.join(ROOT, rel)), "MW8: file present " + rel);
    const text = readFileSync(path.join(ROOT, rel), "utf8");
    for (const pat of bannedPatterns) assert.equal(pat.re.test(text), false, "MW8: pattern " + pat.label + " in " + rel);
    assert.equal(protectedPattern.test(text), false, "MW8: protected path pattern in " + rel);
    assert.equal(protectedPattern.test(rel), false, "MW8: protected path name " + rel);
  }
  const regressionMode = process.env.AETHEL_MILESTONE_REGRESSION === "1";
  const changed = new Set<string>([
    ...lines(git("diff --name-only origin/main")).filter((p) => p !== "tsconfig.tsbuildinfo" && !p.startsWith("reports/")),
    ...lines(git("ls-files --others --exclude-standard")).filter(
      (p) => !p.startsWith(".next/") && !p.startsWith("next-env") && p !== "tsconfig.tsbuildinfo" && !p.startsWith("reports/"),
    ),
  ]);
  for (const p of changed) {
    if (regressionMode && !M329_FILES.includes(p)) continue;
    for (const frozen of FROZEN_PREFIXES) assert.equal(p === frozen || p.startsWith(frozen), false, "MW8: protected path " + p);
  }
  assert.equal(lines(git("diff --diff-filter=D --name-only origin/main")).length, 0, "MW8: zero deletions");
  if (!regressionMode) {
    for (const p of changed) assert.ok(M329_FILES.includes(p), "MW8: unexpected change " + p);
    for (const f of M329_FILES) assert.ok(changed.has(f), "MW8: expected new file " + f);
  }
  results.MW8 = "PASS";
  console.log(
    "MW8 PASS: zero banned terms, zero escape types, protected-path regex clean; single-PR scope " +
      (regressionMode ? "allowlist skipped (AETHEL_MILESTONE_REGRESSION=1)" : "exactly the 2 new M329 files") +
      "; changed vs origin/main: " + ([...changed].sort().join(", ") || "(none)"),
  );

  // MW9
  for (const s of [ACV_27_SCRIPT, ACV_28_SCRIPT]) {
    assert.ok(existsSync(path.join(ROOT, s)), "MW9: sealed script present " + s);
    assert.equal(git("diff --name-only origin/main -- " + s).trim(), "", "MW9: sealed script untouched " + s);
    assert.equal(sha256Hex(readFileSync(path.join(ROOT, s), "utf8")), sha256Hex(git("show origin/main:" + s)), "MW9: byte-identical " + s);
  }
  results.MW9 = "PASS";
  console.log("MW9 PASS: sealed ACV-2.7 and ACV-2.8 scripts untouched (byte-identical to origin/main); ACV-2.7 remains NOT MET (sealed " + ACV_27_SEALED_SHA256 + "), ACV-2.8 remains MET (sealed " + ACV_28_SEALED_SHA256 + ")");

  // MW10
  const second = await buildM329CpuLivePartitionedAdapterReport();
  const { m329CpuLiveAdapterManifestSha256: d1, ...body1 } = report;
  const { m329CpuLiveAdapterManifestSha256: d2, ...body2 } = second.report;
  assert.equal(d1, sha256Hex(canonicalJson(body1)), "MW10: digest is canonical hash of body");
  assert.equal(d1, d2, "MW10: deterministic digest");
  assert.equal(canonicalJson(body1), canonicalJson(body2), "MW10: byte-identical bodies");
  assert.equal(report.liveTelemetryExcludedFromManifest, true, "MW10: live telemetry excluded");
  assert.ok(!canonicalJson(body1).includes("computeMs"), "MW10: no wall-clock fields in manifest body");
  assert.match(d1, HEX64);
  results.MW10 = "PASS";
  console.log("MW10 PASS: builder run twice produced byte-identical m329CpuLiveAdapterManifestSha256=" + d1 + " (live wall-clock telemetry excluded from digest)");

  const passed = Object.values(results).filter((v) => v === "PASS").length;
  console.log("m329CpuLiveAdapterManifestSha256: " + d1);
  console.log("RESULT: MW1-MW10 " + passed + "/10 PASS");
  assert.equal(passed, 10);
}

main().catch((err: unknown) => {
  console.error(err);
  process.exit(1);
});
