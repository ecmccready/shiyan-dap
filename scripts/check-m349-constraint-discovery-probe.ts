/**
 * M349 verification suite (WL349_1-WL349_10): CPU_LIVE Multi-Worker Constraint Discovery Probe.
 * PR 2 of 20 in the M348-M367 Agent-Acquired Distributed Workload Loop. Read-only.
 */
import assert from "node:assert/strict";
import { execSync } from "node:child_process";
import { existsSync, readFileSync } from "node:fs";
import path from "node:path";
import {
  M349_COMPUTE_PARTITION_COUNTS,
  M349_CONTRACT,
  M349_COORDINATION_PARTITION_COUNTS,
  M349_HONESTY,
  M349_MEMORY_STRIDES,
  M349_WORKLOAD_PROFILES,
  buildM349Manifest,
  canonicalJson,
  referenceComputeDigest,
  referenceMemoryDigest,
  runM349ConstraintDiscovery,
  sha256Hex,
  validateConstraintDiscoveryProbe,
  type CpuLiveConstraintDiscoveryReport,
} from "../src/lib/agent-workload-loop/m349-constraint-discovery-probe";

const ROOT = process.cwd();
const M349_FILES = [
  "src/lib/agent-workload-loop/m349-constraint-discovery-probe.ts",
  "scripts/check-m349-constraint-discovery-probe.ts",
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
  "fixtures/",
  "README.md",
  "package.json",
  "package-lock.json",
  "db/migrations",
  "next.config.ts",
  "src/lib/customer-execution/",
  "src/lib/unified-proof-evidence/",
  "src/components/UnifiedProofEvidenceCard.tsx",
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
function clone<T>(v: T): T {
  return JSON.parse(JSON.stringify(v)) as T;
}
function positive(v: number): boolean {
  return Number.isFinite(v) && v > 0;
}

interface AdversarialCase {
  label: string;
  mutate: (r: Record<string, unknown>) => unknown;
}

function live(r: Record<string, unknown>): Record<string, unknown> {
  return r.liveMeasurements as Record<string, unknown>;
}
function arr(v: unknown): Record<string, unknown>[] {
  return v as Record<string, unknown>[];
}

const ADVERSARIAL: AdversarialCase[] = [
  { label: "top-level parityVerified false", mutate: (r) => ({ ...r, parityVerified: false }) },
  { label: "partitioned digest differs from reference", mutate: (r) => ({ ...r, partitionedDigestSha256: "0".repeat(64) }) },
  { label: "reference digest malformed", mutate: (r) => ({ ...r, referenceDigestSha256: "not-a-digest", partitionedDigestSha256: "not-a-digest" }) },
  {
    label: "P=2 compute run parity mismatch",
    mutate: (r) => {
      arr(live(r).computeRuns)[1].partitionedDigestSha256 = "f".repeat(64);
      return r;
    },
  },
  {
    label: "P=4 compute run parityVerified false",
    mutate: (r) => {
      arr(live(r).computeRuns)[2].parityVerified = false;
      return r;
    },
  },
  {
    label: "stride-16 memory digest differs from stride-1",
    mutate: (r) => {
      arr(live(r).memoryRuns)[1].digestSha256 = "a".repeat(64);
      return r;
    },
  },
  { label: "computeMs NaN", mutate: (r) => ({ ...r, computeMs: Number.NaN }) },
  { label: "memoryProbeRatio Infinity", mutate: (r) => ({ ...r, memoryProbeRatio: Number.POSITIVE_INFINITY }) },
  { label: "coordinationBarrierMs negative", mutate: (r) => ({ ...r, coordinationBarrierMs: -1 }) },
  { label: "ipcTransportMs zero", mutate: (r) => ({ ...r, ipcTransportMs: 0 }) },
  { label: "coldSpawnTaxMs negative infinity", mutate: (r) => ({ ...r, coldSpawnTaxMs: Number.NEGATIVE_INFINITY }) },
  { label: "warmPoolOverheadMs string", mutate: (r) => ({ ...r, warmPoolOverheadMs: "0.04" }) },
  {
    label: "nested strided traversal NaN",
    mutate: (r) => {
      arr(live(r).memoryRuns)[1].traverseMs = Number.NaN;
      return r;
    },
  },
  {
    label: "nested barrier ms negative",
    mutate: (r) => {
      arr(live(r).coordinationRuns)[0].barrierMs = -0.5;
      return r;
    },
  },
  { label: "substrate GPU", mutate: (r) => ({ ...r, substrate: "GPU" }) },
  { label: "substrate TPU", mutate: (r) => ({ ...r, substrate: "TPU_LIVE" }) },
  { label: "HBM status claimed available", mutate: (r) => ({ ...r, hbmStatus: "HBM3_AVAILABLE" }) },
  { label: "RDMA transport claim", mutate: (r) => ({ ...r, transport: "RDMA_INFINIBAND" }) },
  { label: "GPU execution claim field", mutate: (r) => ({ ...r, gpuExecutionMs: 1.2 }) },
  { label: "zero-worker claim", mutate: (r) => ({ ...r, workersExecuted: 0 }) },
  { label: "worker execution not observed", mutate: (r) => ({ ...r, workerExecutionObserved: false }) },
  {
    label: "P=4 compute run executed zero workers",
    mutate: (r) => {
      arr(live(r).computeRuns)[2].workersExecuted = 0;
      return r;
    },
  },
  { label: "canOverrideCpuGate true", mutate: (r) => ({ ...r, canOverrideCpuGate: true }) },
  { label: "Virtual Silicon not evidence-only", mutate: (r) => ({ ...r, virtualSiliconEvidenceOnly: false }) },
  { label: "Virtual Silicon claimed live", mutate: (r) => ({ ...r, virtualSiliconStatus: "CPU_LIVE" }) },
  { label: "physical chip claimed established", mutate: (r) => ({ ...r, physicalChipStatus: "ESTABLISHED" }) },
  { label: "acquisition gate claimed open", mutate: (r) => ({ ...r, acquisitionGateStatus: "OPEN_5_OF_5" }) },
  { label: "fabricated achieved savings", mutate: (r) => ({ ...r, claimedAchievedSavings: true }) },
  { label: "physical board claimed present", mutate: (r) => ({ ...r, physicalBoardStatus: "board present" }) },
  {
    label: "structural fingerprint tampered",
    mutate: (r) => {
      (r.structuralFingerprint as Record<string, unknown>).barrierRounds = 1;
      return r;
    },
  },
  { label: "missing live measurements", mutate: (r) => ({ ...r, liveMeasurements: undefined }) },
  { label: "unknown profile", mutate: (r) => ({ ...r, profileId: "gpu_cluster_profile" }) },
  { label: "null report", mutate: () => null },
  { label: "array report", mutate: () => [] },
];

async function main(): Promise<void> {
  const results: Record<string, string> = {};
  const first = await runM349ConstraintDiscovery();
  const reports = first.reports;

  // WL349_1
  assert.equal(M349_CONTRACT, "aethel.agent-workload-loop.m349-constraint-discovery-probe/1", "WL349_1: contract");
  assert.equal(reports.length, 4, "WL349_1: four profiles");
  assert.deepEqual(
    reports.map((r) => r.profileId),
    ["compute_heavy_reduction", "memory_stride_kernel", "barrier_heavy_stencil", "mixed_pipeline_transform"],
    "WL349_1: canonical profile order",
  );
  assert.equal(new Set(reports.map((r) => r.intakeWorkloadId)).size, 4, "WL349_1: distinct intake identifiers");
  for (const f of M349_FILES) {
    const text = readFileSync(path.join(ROOT, f), "utf8");
    assert.equal(/^\s*(import|export)\b[^;]*m348-agent-workload-intake/m.test(text), false, "WL349_1: does not import open M348 module " + f);
    assert.equal(/from\s+["'][^"']*m348/.test(text), false, "WL349_1: no import from m348 " + f);
  }
  results.WL349_1 = "PASS";
  console.log("WL349_1 PASS: contract identity; 4 canonical profiles (compute_heavy_reduction, memory_stride_kernel, barrier_heavy_stencil, mixed_pipeline_transform); open M348 module not imported");

  // WL349_2 compute parity
  let computeParityChecks = 0;
  for (let i = 0; i < reports.length; i++) {
    const r = reports[i];
    const ref = referenceComputeDigest(M349_WORKLOAD_PROFILES[i]);
    assert.deepEqual(r.liveMeasurements.computeRuns.map((c) => c.partitionCount), [...M349_COMPUTE_PARTITION_COUNTS], "WL349_2: P=1,2,4");
    for (const c of r.liveMeasurements.computeRuns) {
      assert.equal(c.referenceDigestSha256, ref, "WL349_2: reference digest recomputes " + r.profileId);
      assert.equal(c.partitionedDigestSha256, ref, "WL349_2: P=" + c.partitionCount + " parity " + r.profileId);
      assert.equal(c.parityVerified, true);
      assert.equal(c.workersExecuted, c.partitionCount, "WL349_2: real workers executed P=" + c.partitionCount);
      assert.ok(c.workerThreadIds.every((id) => id > 0), "WL349_2: worker thread ids");
      computeParityChecks++;
    }
    assert.equal(r.referenceDigestSha256, r.partitionedDigestSha256, "WL349_2: top-level parity " + r.profileId);
  }
  results.WL349_2 = "PASS";
  console.log("WL349_2 PASS: compute probe 100% SHA-256 parity vs single-threaded reference across P=1,2,4 for all 4 profiles (" + computeParityChecks + "/12 runs)");

  // WL349_3 memory parity
  for (let i = 0; i < reports.length; i++) {
    const r = reports[i];
    const ref = referenceMemoryDigest(M349_WORKLOAD_PROFILES[i]);
    assert.deepEqual(r.liveMeasurements.memoryRuns.map((m) => m.stride), [...M349_MEMORY_STRIDES], "WL349_3: stride 1 and 16");
    for (const m of r.liveMeasurements.memoryRuns) assert.equal(m.digestSha256, ref, "WL349_3: stride " + m.stride + " parity " + r.profileId);
    assert.ok(positive(r.memoryProbeRatio), "WL349_3: positive ratio");
    assert.equal(r.hbmStatus, "NOT_AVAILABLE");
  }
  results.WL349_3 = "PASS";
  console.log(
    "WL349_3 PASS: memory-stride probe sequential vs stride-16 exact SHA-256 parity for all 4 profiles; stride/sequential time ratios " +
      reports.map((r) => r.profileId + "=" + r.memoryProbeRatio.toFixed(3)).join(", ") +
      " (CPU cache/DRAM sensitivity only; hbmStatus NOT_AVAILABLE)",
  );

  // WL349_4 coordination
  for (const r of reports) {
    assert.deepEqual(r.liveMeasurements.coordinationRuns.map((c) => c.partitionCount), [...M349_COORDINATION_PARTITION_COUNTS]);
    for (const c of r.liveMeasurements.coordinationRuns) {
      assert.equal(c.workersExecuted, c.partitionCount, "WL349_4: workers " + r.profileId);
      assert.ok(positive(c.barrierMs), "WL349_4: barrier ms " + r.profileId);
      assert.ok(positive(c.ipcTransportMs), "WL349_4: ipc ms " + r.profileId);
      assert.equal(c.ipcMessagesExchanged, c.ipcRounds * c.partitionCount * 2, "WL349_4: MessageChannel round trips " + r.profileId);
    }
    assert.equal(r.transport, "CPU_LIVE_WORKER_IPC_TRANSPORT");
  }
  results.WL349_4 = "PASS";
  console.log(
    "WL349_4 PASS: IPC/barrier probe real Atomics barrier rounds + MessageChannel exchange across P=2,4; P=4 barrier ms " +
      reports.map((r) => r.profileId + "=" + r.coordinationBarrierMs.toFixed(3)).join(", ") +
      "; P=4 IPC ms " +
      reports.map((r) => r.profileId + "=" + r.ipcTransportMs.toFixed(3)).join(", "),
  );

  // WL349_5 spawn tax
  for (const r of reports) {
    const s = r.liveMeasurements.spawn;
    assert.ok(positive(r.coldSpawnTaxMs) && positive(r.warmPoolOverheadMs), "WL349_5: spawn timings " + r.profileId);
    assert.equal(s.coldSpawnTrialsMs.length, s.coldTrials);
    assert.equal(s.warmPoolTrialsMs.length, s.warmTrials);
    assert.ok(s.coldSpawnTrialsMs.every(positive) && s.warmPoolTrialsMs.every(positive));
    assert.equal(s.poolThreadIds.filter((id) => id > 0).length, s.poolWorkers, "WL349_5: warm pool workers alive");
  }
  results.WL349_5 = "PASS";
  console.log(
    "WL349_5 PASS: spawn-tax probe cold spawn vs warm pool captured; cold ms " +
      reports.map((r) => r.profileId + "=" + r.coldSpawnTaxMs.toFixed(3)).join(", ") +
      "; warm ms " +
      reports.map((r) => r.profileId + "=" + r.warmPoolOverheadMs.toFixed(3)).join(", "),
  );

  // WL349_6 timings + workers + honesty
  for (const r of reports) {
    for (const v of [r.computeMs, r.memoryProbeRatio, r.coordinationBarrierMs, r.ipcTransportMs, r.coldSpawnTaxMs, r.warmPoolOverheadMs]) {
      assert.ok(positive(v), "WL349_6: positive finite timing " + r.profileId);
    }
    assert.ok(r.workersExecuted > 0 && r.workerExecutionObserved, "WL349_6: worker execution " + r.profileId);
    assert.equal(r.substrate, "CPU_LIVE");
    assert.equal(r.gpuTpuStatus, "NOT_AVAILABLE");
    assert.equal(r.hbmStatus, "NOT_AVAILABLE");
    assert.equal(r.virtualSiliconStatus, "SIMULATION_ONLY");
    assert.equal(r.physicalChipStatus, "NOT_ESTABLISHED");
    assert.equal(r.acquisitionGateStatus, "LOCKED_0_OF_5");
    assert.equal(r.customerSavingsStatus, "UNMEASURED_UNTIL_CUSTOMER_RUN");
    assert.equal(r.physicalBoardStatus, "needs real board");
    assert.equal(r.canOverrideCpuGate, false);
    assert.deepEqual(r.structuralFingerprint.honesty, M349_HONESTY);
  }
  results.WL349_6 = "PASS";
  console.log("WL349_6 PASS: all live timings positive and finite; worker execution observed; honesty fields intact on all 4 reports");

  // WL349_7 validator accepts genuine
  for (const r of reports) {
    const v = validateConstraintDiscoveryProbe(r);
    assert.equal(v.accepted, true, "WL349_7: genuine report accepted " + r.profileId + " " + v.rejectionCodes.join(","));
  }
  const tamperedParity = clone(reports[0]) as unknown as Record<string, unknown>;
  tamperedParity.parityVerified = false;
  assert.equal(validateConstraintDiscoveryProbe(tamperedParity).accepted, false, "WL349_7: parity mismatch fails closed");
  results.WL349_7 = "PASS";
  console.log("WL349_7 PASS: validateConstraintDiscoveryProbe accepts 4/4 genuine CPU_LIVE reports and fails closed on parity mismatch");

  // WL349_8 adversarial
  let rejected = 0;
  const rejectionSummary: string[] = [];
  for (const c of ADVERSARIAL) {
    const base = clone(reports[rejected % reports.length]) as unknown as Record<string, unknown>;
    const candidate = c.mutate(base);
    const v = validateConstraintDiscoveryProbe(candidate);
    assert.equal(v.accepted, false, "WL349_8: adversarial accepted: " + c.label);
    assert.equal(v.decision, "REJECTED_FAIL_CLOSED");
    assert.ok(v.rejectionCodes.length > 0, "WL349_8: rejection code present: " + c.label);
    rejected++;
    rejectionSummary.push(c.label + " -> " + v.rejectionCodes.join("|"));
  }
  assert.ok(ADVERSARIAL.length >= 20, "WL349_8: at least 20 adversarial cases");
  assert.equal(rejected, ADVERSARIAL.length);
  results.WL349_8 = "PASS";
  console.log("WL349_8 PASS: adversarial fail-closed probe validation " + rejected + "/" + ADVERSARIAL.length + " rejected");
  for (const s of rejectionSummary) console.log("  - " + s);

  // WL349_9 scope, banned terms, sealed scripts
  const bannedPatterns = [
    { label: "banned-tier-word", re: new RegExp("\\bl" + "ayer\\b", "i") },
    { label: "banned-medical-word", re: new RegExp("diag" + "nos", "i") },
    { label: "banned-person-word", re: new RegExp("\\bpat" + "ients?\\b", "i") },
    { label: "ts-colon", re: new RegExp(":\\s*" + "an" + "y\\b") },
    { label: "ts-as", re: new RegExp("\\bas\\s+" + "an" + "y\\b") },
    { label: "ts-generic", re: new RegExp("<" + "an" + "y>") },
  ];
  const protectedPattern = new RegExp("/r" + "oe|misdiag" + "nos|global-" + "snapshot|\\/global\\/", "i");
  for (const rel of M349_FILES) {
    assert.ok(existsSync(path.join(ROOT, rel)), "WL349_9: file present " + rel);
    const text = readFileSync(path.join(ROOT, rel), "utf8");
    for (const pat of bannedPatterns) assert.equal(pat.re.test(text), false, "WL349_9: pattern " + pat.label + " in " + rel);
    assert.equal(protectedPattern.test(text), false, "WL349_9: protected path pattern in " + rel);
  }
  const regressionMode = process.env.AETHEL_MILESTONE_REGRESSION === "1";
  const changed = new Set<string>([
    ...lines(git("diff --name-only origin/main")).filter((p) => p !== "tsconfig.tsbuildinfo" && !p.startsWith("reports/")),
    ...lines(git("ls-files --others --exclude-standard")).filter(
      (p) => !p.startsWith(".next/") && !p.startsWith("next-env") && p !== "tsconfig.tsbuildinfo" && !p.startsWith("reports/"),
    ),
  ]);
  for (const p of changed) {
    if (regressionMode && !M349_FILES.includes(p)) continue;
    for (const frozen of FROZEN_PREFIXES) assert.equal(p === frozen || p.startsWith(frozen), false, "WL349_9: protected path " + p);
  }
  assert.equal(lines(git("diff --diff-filter=D --name-only origin/main")).length, 0, "WL349_9: zero deletions");
  if (!regressionMode) {
    for (const p of changed) assert.ok(M349_FILES.includes(p), "WL349_9: unexpected change " + p);
    for (const f of M349_FILES) assert.ok(changed.has(f), "WL349_9: expected new file " + f);
  }
  for (const s of [ACV_27_SCRIPT, ACV_28_SCRIPT]) {
    assert.equal(git("diff --name-only origin/main -- " + s).trim(), "", "WL349_9: sealed script untouched " + s);
    assert.equal(sha256Hex(readFileSync(path.join(ROOT, s), "utf8")), sha256Hex(git("show origin/main:" + s)), "WL349_9: byte-identical " + s);
  }
  results.WL349_9 = "PASS";
  console.log(
    "WL349_9 PASS: zero banned terms, protected paths clean, sealed ACV scripts byte-identical to origin/main (ACV-2.7 sealed " + ACV_27_SEALED_SHA256 + ", ACV-2.8 sealed " + ACV_28_SEALED_SHA256 + "); scope " +
      (regressionMode ? "allowlist skipped (AETHEL_MILESTONE_REGRESSION=1)" : "exactly the 2 new M349 files") +
      "; changed vs origin/main: " + ([...changed].sort().join(", ") || "(none)"),
  );

  // WL349_10 determinism
  const second = await runM349ConstraintDiscovery();
  const d1 = first.m349ConstraintDiscoveryManifestSha256;
  const d2 = second.m349ConstraintDiscoveryManifestSha256;
  assert.match(d1, HEX64);
  assert.equal(d1, canonicalJson(first.manifest) && sha256Hex(canonicalJson(first.manifest)), "WL349_10: digest is canonical hash");
  assert.equal(d1, d2, "WL349_10: deterministic manifest digest");
  assert.equal(canonicalJson(first.manifest), canonicalJson(second.manifest), "WL349_10: byte-identical manifest bodies");
  const rebuilt = buildM349Manifest(second.reports);
  assert.equal(rebuilt.m349ConstraintDiscoveryManifestSha256, d1);
  const manifestText = canonicalJson(first.manifest);
  for (const k of ["computeMs\"", "memoryProbeRatio\"", "coordinationBarrierMs\"", "ipcTransportMs\"", "coldSpawnTaxMs\"", "warmPoolOverheadMs\"", "wallMs\"", "traverseMs\"", "barrierMs\""]) {
    assert.equal(manifestText.includes(k), false, "WL349_10: no wall-clock field in manifest " + k);
  }
  for (const r of second.reports) assert.equal(validateConstraintDiscoveryProbe(r).accepted, true, "WL349_10: second run valid " + r.profileId);
  assert.equal(first.manifest.allParityVerified, true);
  results.WL349_10 = "PASS";
  console.log("WL349_10 PASS: two discovery runs produced byte-identical m349ConstraintDiscoveryManifestSha256=" + d1 + " (live wall-clock telemetry excluded)");

  const passed = Object.values(results).filter((v) => v === "PASS").length;
  const summary = {
    milestone: "M349",
    prPosition: "PR 2 of 20",
    checks: results,
    passed: passed + "/10",
    profiles: reports.map((r: CpuLiveConstraintDiscoveryReport) => ({
      profileId: r.profileId,
      intakeWorkloadId: r.intakeWorkloadId,
      parityVerified: r.parityVerified,
      workersExecuted: r.workersExecuted,
      computeMs: r.computeMs,
      memoryProbeRatio: r.memoryProbeRatio,
      coordinationBarrierMs: r.coordinationBarrierMs,
      ipcTransportMs: r.ipcTransportMs,
      coldSpawnTaxMs: r.coldSpawnTaxMs,
      warmPoolOverheadMs: r.warmPoolOverheadMs,
      structuralFingerprintSha256: r.structuralFingerprintSha256,
    })),
    computeParityRuns: computeParityChecks,
    adversarialRejected: rejected + "/" + ADVERSARIAL.length,
    m349ConstraintDiscoveryManifestSha256: d1,
    honesty: M349_HONESTY,
  };
  console.log("SUMMARY " + JSON.stringify(summary));
  console.log("m349ConstraintDiscoveryManifestSha256: " + d1);
  console.log("RESULT: WL349_1-WL349_10 " + passed + "/10 PASS");
  assert.equal(passed, 10);
}

main().catch((err: unknown) => {
  console.error(err);
  process.exit(1);
});
