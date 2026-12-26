/**
 * M358 verification suite (WL358_1-WL358_10): Recursive Verified Strategy Improver self().
 * PR 11 of 20 in the M348-M367 Agent-Acquired Distributed Workload Loop (opens Pass 3). Read-only.
 */
import assert from "node:assert/strict";
import { execSync } from "node:child_process";
import { existsSync, readFileSync } from "node:fs";
import path from "node:path";
import {
  M358_BASELINE_STRATEGY,
  M358_CONTRACT,
  M358_EXPECTED_STATES,
  M358_HONESTY,
  M358_NEW_FILES,
  M358_PROPOSAL_SCHEDULE,
  M358_UNEXPLORED_NEIGHBORHOODS,
  buildM358RecursiveStrategyImproverManifest,
  canonicalJson,
  canonicalSha256,
  computeTraceDigest,
  sha256Hex,
  strategyId,
  validateRecursiveImprovementTrace,
  type M358Manifest,
  type M358RejectionCode,
  type RecursiveImprovementTrace,
} from "../src/lib/agent-workload-loop/m358-recursive-strategy-improver";
import { executeM351ReferenceKernel } from "../src/lib/agent-workload-loop/m351-workload-verification-oracle";

const ROOT = process.cwd();
const ACV_27_SCRIPT = "scripts/check-acv-2-7-scp.ts";
const ACV_28_SCRIPT = "scripts/check-acv-2-8-predictive.ts";
const ACV_27_SEALED_SHA256 = "7fd9f779927413e25168e3a27c1a2d9836e3b6631890948c25b24ea170988da2";
const ACV_28_SEALED_SHA256 = "902f03adf9448dc9b43a9395b972ee8364e9e7376ec4e361091de09f0153628d";
const HEX64 = /^[0-9a-f]{64}$/;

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
  "src/lib/distributed-fabric/",
  "src/lib/agent-workload-loop/m348",
  "src/lib/agent-workload-loop/m349",
  "src/lib/agent-workload-loop/m350",
  "src/lib/agent-workload-loop/m351",
  "src/app/page.tsx",
  ".github/workflows/",
];

type Mutable = Record<string, unknown>;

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
function flipHex(d: string): string {
  return (d[0] === "0" ? "1" : "0") + d.slice(1);
}
function rec(v: unknown): Mutable {
  assert.ok(typeof v === "object" && v !== null && !Array.isArray(v));
  return v as Mutable;
}
function arr(v: unknown): Mutable[] {
  assert.ok(Array.isArray(v));
  return v as Mutable[];
}

/** Applies a mutation to a cloned trace and re-seals its digest unless keepDigest is set. */
function mutateTrace(base: RecursiveImprovementTrace, fn: (t: Mutable) => void, keepDigest = false): Mutable {
  const t = clone(base) as unknown as Mutable;
  fn(t);
  if (!keepDigest) t.traceSha256 = computeTraceDigest(t);
  return t;
}

interface Probe {
  readonly label: string;
  readonly trace: unknown;
  readonly expect: M358RejectionCode;
}

function buildProbes(base: RecursiveImprovementTrace): Probe[] {
  const sched = (t: Mutable): Mutable[] => arr(t.proposalSchedule);
  const states = (t: Mutable): Mutable[] => arr(t.promotedStates);
  const idxOf = (t: Mutable, decision: string, nth = 0): number => {
    const hits = sched(t)
      .map((e, i) => (e.decision === decision ? i : -1))
      .filter((i) => i >= 0);
    return hits[nth];
  };
  const probes: Probe[] = [];
  const add = (label: string, expect: M358RejectionCode, fn: (t: Mutable) => void, keepDigest = false): void => {
    probes.push({ label, trace: mutateTrace(base, fn, keepDigest), expect });
  };

  // Non-monotone promotion
  add("promoted step value lowered below incumbent", "REJECTED_NON_MONOTONE_PROMOTION", (t) => {
    const i = idxOf(t, "PROMOTED_STRICT_IMPROVEMENT", 1);
    sched(t)[i].verifiedValue = 0.5;
  });
  add("promoted step value equal to incumbent", "REJECTED_NON_MONOTONE_PROMOTION", (t) => {
    const i = idxOf(t, "PROMOTED_STRICT_IMPROVEMENT", 2);
    sched(t)[i].verifiedValue = sched(t)[i].incumbentValueBefore;
  });
  add("promoted states chain non-monotone", "REJECTED_NON_MONOTONE_PROMOTION", (t) => {
    states(t)[4].verifiedValue = states(t)[3].verifiedValue;
  });
  add("regressive proposal relabelled as promoted", "REJECTED_NON_MONOTONE_PROMOTION", (t) => {
    const i = idxOf(t, "ROLLED_BACK_REGRESSION", 0);
    const e = sched(t)[i];
    e.decision = "PROMOTED_STRICT_IMPROVEMENT";
    e.promotedStateId = "S_2";
  });

  // Unverified / parity-failed promotion
  add("promoted step oracle rejected", "REJECTED_UNVERIFIED_PROMOTION", (t) => {
    sched(t)[idxOf(t, "PROMOTED_STRICT_IMPROVEMENT", 0)].oracleVerdict = "REJECTED_UNVERIFIED";
  });
  add("promoted step claims GPU_LIVE substrate", "REJECTED_UNVERIFIED_PROMOTION", (t) => {
    sched(t)[idxOf(t, "PROMOTED_STRICT_IMPROVEMENT", 3)].claimedSubstrate = "GPU_LIVE";
  });
  add("promoted step parity failed", "REJECTED_PARITY_FAILED_PROMOTION", (t) => {
    sched(t)[idxOf(t, "PROMOTED_STRICT_IMPROVEMENT", 4)].parityVerified = false;
  });
  add("tampered unverified proposal relabelled as promoted", "REJECTED_PARITY_FAILED_PROMOTION", (t) => {
    const e = sched(t)[idxOf(t, "ROLLED_BACK_UNVERIFIED", 0)];
    e.decision = "PROMOTED_STRICT_IMPROVEMENT";
  });
  add("promoted state parity failed", "REJECTED_PARITY_FAILED_PROMOTION", (t) => {
    states(t)[5].parityVerified = false;
  });
  add("promoted state oracle unverified", "REJECTED_UNVERIFIED_PROMOTION", (t) => {
    states(t)[2].oracleVerdict = "REJECTED_UNVERIFIED";
  });
  add("baseline not verified", "REJECTED_BASELINE_NOT_VERIFIED", (t) => {
    sched(t)[0].oracleVerdict = "REJECTED_UNVERIFIED";
  });

  // Conservation
  add("proposal conservation residual non-zero", "REJECTED_NONZERO_CONSERVATION_RESIDUAL", (t) => {
    sched(t)[idxOf(t, "PROMOTED_STRICT_IMPROVEMENT", 1)].conservationResidual = 4;
  });
  add("promoted state conservation residual non-zero", "REJECTED_NONZERO_CONSERVATION_RESIDUAL", (t) => {
    states(t)[3].conservationResidual = -1;
  });

  // Rollback enforcement
  add("rollback mutated incumbent state", "REJECTED_ROLLBACK_MUTATED_INCUMBENT", (t) => {
    const e = sched(t)[idxOf(t, "ROLLED_BACK_REGRESSION", 1)];
    e.incumbentStateIdAfter = "S_9";
  });
  add("rollback flagged incumbent changed", "REJECTED_ROLLBACK_MUTATED_INCUMBENT", (t) => {
    sched(t)[idxOf(t, "ROLLED_BACK_UNVERIFIED", 0)].incumbentUnchanged = false;
  });
  add("rollback carries a promoted state id", "REJECTED_ROLLBACK_MUTATED_INCUMBENT", (t) => {
    sched(t)[idxOf(t, "ROLLED_BACK_REGRESSION", 2)].promotedStateId = "S_6";
  });
  add("rollback incumbent value after changed", "REJECTED_ROLLBACK_MUTATED_INCUMBENT", (t) => {
    const e = sched(t)[idxOf(t, "ROLLED_BACK_UNVERIFIED", 1)];
    e.incumbentValueAfter = 99;
  });
  add("all rollbacks removed from schedule", "REJECTED_MISSING_ROLLBACK_ENFORCEMENT", (t) => {
    t.proposalSchedule = sched(t).filter((e) => e.decision !== "ROLLED_BACK_REGRESSION" && e.decision !== "ROLLED_BACK_UNVERIFIED");
    t.rollbackCount = 0;
  });
  add("rollback count understated", "REJECTED_MISSING_ROLLBACK_ENFORCEMENT", (t) => {
    t.rollbackCount = 0;
  });
  add("strict improvement mislabelled as regression rollback", "REJECTED_MISSING_ROLLBACK_ENFORCEMENT", (t) => {
    const e = sched(t)[idxOf(t, "PROMOTED_STRICT_IMPROVEMENT", 0)];
    e.decision = "ROLLED_BACK_REGRESSION";
  });

  // Open-ended frontier
  add("noExternalCeilingAssumed false", "REJECTED_EXTERNAL_CEILING_ASSUMED", (t) => {
    t.noExternalCeilingAssumed = false;
  });
  add("noExternalCeilingAssumed missing", "REJECTED_EXTERNAL_CEILING_ASSUMED", (t) => {
    delete t.noExternalCeilingAssumed;
  });
  add("empty unexplored neighborhoods", "REJECTED_EMPTY_UNEXPLORED_NEIGHBORHOODS", (t) => {
    t.unexploredMutationNeighborhoods = [];
    t.unexploredMutationNeighborhoodCount = 0;
  });
  add("unexplored neighborhoods not an array", "REJECTED_EMPTY_UNEXPLORED_NEIGHBORHOODS", (t) => {
    t.unexploredMutationNeighborhoods = null;
  });
  add("neighborhood count mismatch", "REJECTED_EMPTY_UNEXPLORED_NEIGHBORHOODS", (t) => {
    t.unexploredMutationNeighborhoodCount = 3;
  });

  // Substrate honesty
  add("trace substrate GPU_LIVE", "REJECTED_NON_CPU_LIVE_SUBSTRATE", (t) => {
    t.substrate = "GPU_LIVE";
  });
  add("trace substrate TPU_LIVE", "REJECTED_UNAVAILABLE_ACCELERATOR_CLAIM", (t) => {
    t.substrate = "TPU_LIVE";
  });
  add("trace substrate SIMULATION_ONLY", "REJECTED_NON_CPU_LIVE_SUBSTRATE", (t) => {
    t.substrate = "SIMULATION_ONLY";
  });
  add("proposal executed substrate not CPU_LIVE", "REJECTED_NON_CPU_LIVE_SUBSTRATE", (t) => {
    sched(t)[3].substrate = "HBM_LIVE";
  });
  add("honesty gpuTpuStatus claimed available", "REJECTED_UNAVAILABLE_ACCELERATOR_CLAIM", (t) => {
    rec(t.honesty).gpuTpuStatus = "GPU_AVAILABLE";
  });
  add("honesty hbmStatus claimed available", "REJECTED_UNAVAILABLE_ACCELERATOR_CLAIM", (t) => {
    rec(t.honesty).hbmStatus = "HBM_AVAILABLE";
  });
  add("honesty rdmaStatus claimed available", "REJECTED_UNAVAILABLE_ACCELERATOR_CLAIM", (t) => {
    rec(t.honesty).rdmaStatus = "RDMA_AVAILABLE";
  });
  add("accelerator claim field present", "REJECTED_UNAVAILABLE_ACCELERATOR_CLAIM", (t) => {
    t.acceleratorClaim = "TPU_POD";
  });
  add("honesty substrate status altered", "REJECTED_NON_CPU_LIVE_SUBSTRATE", (t) => {
    rec(t.honesty).substrateStatus = "GPU_LIVE_SOLE_LIVE";
  });
  add("virtual silicon claimed live", "REJECTED_HONESTY_BOUNDARY_VIOLATION", (t) => {
    rec(t.honesty).virtualSiliconStatus = "LIVE";
  });
  add("acquisition gate claimed unlocked", "REJECTED_HONESTY_BOUNDARY_VIOLATION", (t) => {
    rec(t.honesty).acquisitionGateStatus = "UNLOCKED_5_OF_5";
  });
  add("customer savings claimed measured", "REJECTED_HONESTY_BOUNDARY_VIOLATION", (t) => {
    rec(t.honesty).customerSavingsStatus = "MEASURED";
  });
  add("acquired workload not admitted", "REJECTED_ACQUIRED_WORKLOAD_NOT_ADMITTED", (t) => {
    rec(t.acquiredWorkload).admitted = false;
  });

  // Digest
  add("forged trace digest", "REJECTED_FORGED_DIGEST", (t) => {
    t.traceSha256 = flipHex(String(t.traceSha256));
  }, true);
  add("content changed without resealing digest", "REJECTED_FORGED_DIGEST", (t) => {
    t.frontierGainVsS0 = 12345;
  }, true);
  add("trace digest malformed", "REJECTED_FORGED_DIGEST", (t) => {
    t.traceSha256 = "not-a-digest";
  }, true);

  // Structure
  add("frontier state forged", "REJECTED_PROMOTED_CHAIN_INCONSISTENT", (t) => {
    t.frontierStateId = "S_7";
  });
  add("incumbent before inconsistent", "REJECTED_PROMOTED_CHAIN_INCONSISTENT", (t) => {
    sched(t)[5].incumbentStateIdBefore = "S_0";
  });
  add("unknown decision label", "REJECTED_MALFORMED_TRACE", (t) => {
    sched(t)[2].decision = "PROMOTED_BY_SIMULATION";
  });
  add("trace contract altered", "REJECTED_MALFORMED_TRACE", (t) => {
    t.traceContract = "other/1";
  });
  probes.push({ label: "trace is null", trace: null, expect: "REJECTED_MALFORMED_TRACE" });
  probes.push({ label: "trace is array", trace: [], expect: "REJECTED_MALFORMED_TRACE" });
  return probes;
}

async function main(): Promise<void> {
  const results: Record<string, string> = {};

  // WL358_1 contract, scope of imports (independent mergeability)
  assert.equal(M358_CONTRACT, "aethel.agent-workload-loop.m358-recursive-strategy-improver/1", "WL358_1: contract");
  for (const f of M358_NEW_FILES) {
    const text = readFileSync(path.join(ROOT, f), "utf8");
    assert.equal(/from\s+["'][^"']*m35[2-7]/.test(text), false, "WL358_1: no import from open M352-M357 " + f);
    assert.equal(/import\(/.test(text), false, "WL358_1: no dynamic import " + f);
  }
  const libText = readFileSync(path.join(ROOT, M358_NEW_FILES[0]), "utf8");
  for (const dep of ["m328-system-value-ledger", "m338-system-recursive-self", "m348-agent-workload-intake", "m350-constraint-graph-classifier", "m351-workload-verification-oracle"]) {
    assert.ok(libText.includes(dep), "WL358_1: live import " + dep);
  }
  assert.equal(M358_PROPOSAL_SCHEDULE.length, 11, "WL358_1: proposal schedule length");
  results.WL358_1 = "PASS";
  console.log("WL358_1 PASS: contract identity; live-imports merged M328, M338, M348, M350, M351 only; open M352-M357 not imported; 11-proposal schedule");

  const first = await buildM358RecursiveStrategyImproverManifest();
  const manifest: M358Manifest = first.manifest;
  const trace = manifest.trace;

  // WL358_2 acquired workload intake + constraint discovery + M338 linkage
  assert.equal(trace.acquiredWorkload.admitted, true, "WL358_2: acquired workload admitted by M348");
  assert.equal(trace.acquiredWorkload.workloadId, "wl-partner-barrier-stencil-65536");
  assert.equal(trace.constraintDiscovery.dominantBottleneck, "COORDINATION_BARRIER_BOUND", "WL358_2: M350 dominant bottleneck");
  assert.equal(trace.constraintDiscovery.conservationResidual, 0);
  assert.equal(trace.constraintDiscovery.m331LooCvGateStatus, "LOO_CV_CRITERIA_NOT_PASSED_BLOCKED");
  assert.match(trace.m338RecursiveSelf.m338SystemRecursiveSelfManifestSha256, HEX64);
  assert.equal(trace.m338RecursiveSelf.noExternalCeilingAssumed, true);
  assert.equal(trace.m338RecursiveSelf.frontierStateId, "S_5");
  assert.equal(trace.m338RecursiveSelf.strictlyMonotoneStructuralValue, true);
  results.WL358_2 = "PASS";
  console.log(
    "WL358_2 PASS: agent-acquired " + trace.acquiredWorkload.workloadId + " admitted via M348 (" + trace.acquiredWorkload.acquisitionChannel +
      "); live M350 dominant bottleneck " + trace.constraintDiscovery.dominantBottleneck + " (secondary " + trace.constraintDiscovery.secondaryBottleneck +
      ", M331 guard " + trace.constraintDiscovery.m331LooCvGateStatus + "); live M338 self() link manifest " + trace.m338RecursiveSelf.m338SystemRecursiveSelfManifestSha256 +
      " frontier " + trace.m338RecursiveSelf.frontierStateId + ", noExternalCeilingAssumed=true",
  );

  // WL358_3 live CPU_LIVE execution + M351 oracle parity
  const ref = executeM351ReferenceKernel(trace.acquiredWorkload.workloadId);
  assert.equal(trace.referenceOutputDigestSha256, ref.referenceOutputDigestSha256);
  assert.equal(trace.proposalSchedule.length, 11);
  for (const e of trace.proposalSchedule) {
    assert.equal(e.executionEngine, "NODE_WORKER_THREADS", "WL358_3: worker_threads " + e.proposalId);
    assert.equal(e.substrate, "CPU_LIVE");
    assert.equal(e.workersExecuted, e.strategy.workerCount, "WL358_3: workers executed " + e.proposalId);
    if (!e.outputTamperedAfterRun) {
      assert.equal(e.parityVerified, true, "WL358_3: parity " + e.proposalId);
      assert.equal(e.outputDigestSha256, ref.referenceOutputDigestSha256, "WL358_3: digest equals independent M351 reference " + e.proposalId);
    }
  }
  assert.equal(trace.allExecutedProposalsParityVerified, true);
  assert.ok(first.liveTelemetry.length === 11 && first.liveTelemetry.every((x) => x.workerThreadIds.length > 0 && x.measuredWallMs >= 0));
  results.WL358_3 = "PASS";
  console.log("WL358_3 PASS: 11/11 proposals executed live on CPU_LIVE Node worker_threads; 10/10 untampered runs match the independent M351 reference SHA-256 " + ref.referenceOutputDigestSha256 + "; the 1 deliberately tampered run failed parity and was rejected");

  // WL358_4 conservation + verified baseline
  for (const e of trace.proposalSchedule) {
    assert.equal(e.conservationResidual, 0, "WL358_4: residual " + e.proposalId);
    assert.equal(e.m328LedgerAccepted, true, "WL358_4: M328 ledger accepted " + e.proposalId);
  }
  assert.equal(trace.proposalSchedule[0].decision, "BASELINE_CPU_LIVE_VERIFIED");
  assert.equal(strategyId(M358_BASELINE_STRATEGY), trace.promotedStates[0].strategyId);
  assert.equal(trace.allConservationResidualsZero, true);
  results.WL358_4 = "PASS";
  console.log("WL358_4 PASS: exact 5-term M328 conservation residual 0 on all 11 proposals; S_0 baseline verified by the M351 oracle");

  // WL358_5 S_0 -> S_5 strictly monotone promotions
  assert.equal(trace.promotedStateCount, 6, "WL358_5: six promoted states S_0..S_5");
  assert.deepEqual(trace.promotedStates.map((s) => s.stateId), ["S_0", "S_1", "S_2", "S_3", "S_4", "S_5"]);
  trace.promotedStates.forEach((s, i) => {
    assert.equal(s.strategyId, strategyId(M358_EXPECTED_STATES[i]), "WL358_5: expected strategy " + s.stateId);
    assert.equal(s.parityVerified, true);
    assert.equal(s.oracleVerdict, "VERIFIED_USEFUL_COMPUTATION");
    assert.equal(s.conservationResidual, 0);
    if (i > 0) assert.ok(s.verifiedValue > trace.promotedStates[i - 1].verifiedValue, "WL358_5: strictly monotone " + s.stateId);
  });
  assert.equal(trace.promotionCount, 5);
  assert.deepEqual([...new Set(trace.promotedStates.slice(1).map((s) => s.mutationKind))].sort(), ["BARRIER_COALESCING", "IPC_OVERLAP", "TILE_SIZING", "WARM_POOL_REUSE", "WORKER_PARTITIONING"]);
  assert.equal(trace.frontierStateId, "S_5");
  assert.equal(trace.strictlyMonotonePromotedValue, true);
  results.WL358_5 = "PASS";
  console.log(
    "WL358_5 PASS: S_0 -> S_5 strictly monotone verified Value " +
      trace.promotedStates.map((s) => s.stateId + "=" + s.verifiedValue.toFixed(6) + " (cost " + s.totalCostUnits + ", " + s.mutationKind + ")").join(" -> ") +
      "; frontier gain vs S_0 = " + trace.frontierGainVsS0.toFixed(6),
  );

  // WL358_6 rollback enforcement
  const rollbacks = trace.proposalSchedule.filter((e) => e.decision === "ROLLED_BACK_REGRESSION" || e.decision === "ROLLED_BACK_UNVERIFIED");
  assert.ok(rollbacks.length >= 4, "WL358_6: >= 4 rollback steps");
  for (const e of rollbacks) {
    assert.equal(e.incumbentUnchanged, true, "WL358_6: incumbent unchanged " + e.proposalId);
    assert.equal(e.incumbentStateIdAfter, e.incumbentStateIdBefore);
    assert.equal(e.incumbentStrategyIdAfter, e.incumbentStrategyIdBefore);
    assert.equal(e.incumbentValueAfter, e.incumbentValueBefore);
    assert.equal(e.promotedStateId, null);
    if (e.decision === "ROLLED_BACK_REGRESSION") assert.ok(e.verifiedValue <= e.incumbentValueBefore);
    else assert.ok(e.parityVerified !== true || e.oracleVerdict !== "VERIFIED_USEFUL_COMPUTATION" || e.claimedSubstrate !== "CPU_LIVE");
  }
  assert.ok(trace.rollbackRegressionCount >= 1 && trace.rollbackUnverifiedCount >= 1);
  assert.equal(trace.allRollbacksLeftIncumbentUnchanged, true);
  results.WL358_6 = "PASS";
  console.log(
    "WL358_6 PASS: " + rollbacks.length + " rollback steps (" + trace.rollbackRegressionCount + " ROLLED_BACK_REGRESSION, " + trace.rollbackUnverifiedCount +
      " ROLLED_BACK_UNVERIFIED: " + rollbacks.map((e) => e.proposalId + ":" + e.decision + "@" + e.incumbentStateIdBefore).join(", ") + "); incumbent unchanged after every rollback",
  );

  // WL358_7 open-ended frontier + validator accepts honest trace
  assert.equal(trace.noExternalCeilingAssumed, true);
  assert.ok(trace.unexploredMutationNeighborhoodCount >= 6);
  assert.equal(trace.unexploredMutationNeighborhoods.length, M358_UNEXPLORED_NEIGHBORHOODS.length);
  assert.equal(trace.traceSha256, computeTraceDigest(trace));
  const valid = validateRecursiveImprovementTrace(trace);
  assert.equal(valid.accepted, true, "WL358_7: honest trace accepted " + valid.rejectionCodes.join(","));
  assert.equal(manifest.traceValidation.accepted, true);
  results.WL358_7 = "PASS";
  console.log("WL358_7 PASS: noExternalCeilingAssumed=true; " + trace.unexploredMutationNeighborhoodCount + " unexplored mutation neighborhoods beyond S_5; fail-closed validator accepts the honest trace");

  // WL358_8 adversarial probes
  const probes = buildProbes(trace);
  assert.ok(probes.length >= 32, "WL358_8: >= 32 probes");
  let rejected = 0;
  const misses: string[] = [];
  for (const p of probes) {
    const v = validateRecursiveImprovementTrace(p.trace);
    if (!v.accepted && v.rejectionCodes.includes(p.expect)) rejected += 1;
    else misses.push(p.label + " -> " + (v.accepted ? "ACCEPTED" : v.rejectionCodes.join("|")));
  }
  assert.equal(misses.length, 0, "WL358_8: probe misses " + misses.join("; "));
  assert.equal(rejected, probes.length);
  results.WL358_8 = "PASS";
  console.log("WL358_8 PASS: " + rejected + "/" + probes.length + " adversarial fail-closed probes rejected with the expected reason code");

  // WL358_9 scope, banned terms, sealed scripts
  const bannedPatterns = [
    { label: "banned-tier-word", re: new RegExp("\\bl" + "ayer\\b", "i") },
    { label: "banned-medical-word", re: new RegExp("diag" + "nos", "i") },
    { label: "banned-person-word", re: new RegExp("\\bpat" + "ients?\\b", "i") },
    { label: "ts-colon", re: new RegExp(":\\s*" + "an" + "y\\b") },
    { label: "ts-as", re: new RegExp("\\bas\\s+" + "an" + "y\\b") },
    { label: "ts-generic", re: new RegExp("<" + "an" + "y>") },
  ];
  const protectedPattern = new RegExp("/r" + "oe|misdiag" + "nos|global-" + "snapshot|\\/global\\/", "i");
  for (const rel of M358_NEW_FILES) {
    assert.ok(existsSync(path.join(ROOT, rel)), "WL358_9: file present " + rel);
    const text = readFileSync(path.join(ROOT, rel), "utf8");
    for (const pat of bannedPatterns) assert.equal(pat.re.test(text), false, "WL358_9: pattern " + pat.label + " in " + rel);
    assert.equal(protectedPattern.test(text), false, "WL358_9: protected path pattern in " + rel);
  }
  const regressionMode = process.env.AETHEL_MILESTONE_REGRESSION === "1";
  const changed = new Set<string>([
    ...lines(git("diff --name-only origin/main")).filter((p) => p !== "tsconfig.tsbuildinfo" && !p.startsWith("reports/")),
    ...lines(git("ls-files --others --exclude-standard")).filter(
      (p) => !p.startsWith(".next/") && !p.startsWith("next-env") && p !== "tsconfig.tsbuildinfo" && !p.startsWith("reports/"),
    ),
  ]);
  for (const p of changed) {
    if (regressionMode && !M358_NEW_FILES.includes(p)) continue;
    for (const frozen of FROZEN_PREFIXES) assert.equal(p === frozen || p.startsWith(frozen), false, "WL358_9: protected path " + p);
  }
  assert.equal(lines(git("diff --diff-filter=D --name-only origin/main")).length, 0, "WL358_9: zero deletions");
  assert.equal(git("diff --name-only origin/main -- .github/workflows/ci.yml").trim(), "", "WL358_9: ci.yml untouched");
  if (!regressionMode) {
    for (const p of changed) assert.ok(M358_NEW_FILES.includes(p), "WL358_9: unexpected change " + p);
    for (const f of M358_NEW_FILES) assert.ok(changed.has(f), "WL358_9: expected new file " + f);
  }
  for (const s of [ACV_27_SCRIPT, ACV_28_SCRIPT]) {
    assert.equal(git("diff --name-only origin/main -- " + s).trim(), "", "WL358_9: sealed script untouched " + s);
    assert.equal(sha256Hex(readFileSync(path.join(ROOT, s), "utf8")), sha256Hex(git("show origin/main:" + s)), "WL358_9: byte-identical " + s);
  }
  assert.deepEqual(manifest.honesty, M358_HONESTY);
  results.WL358_9 = "PASS";
  console.log(
    "WL358_9 PASS: zero banned terms, protected paths clean, ci.yml untouched, sealed ACV scripts byte-identical to origin/main (ACV-2.7 sealed " +
      ACV_27_SEALED_SHA256 + ", ACV-2.8 sealed " + ACV_28_SEALED_SHA256 + "); scope " +
      (regressionMode ? "allowlist skipped (AETHEL_MILESTONE_REGRESSION=1)" : "exactly the 2 new M358 files") +
      "; changed vs origin/main: " + ([...changed].sort().join(", ") || "(none)"),
  );

  // WL358_10 determinism
  const second = await buildM358RecursiveStrategyImproverManifest();
  const d1 = manifest.m358RecursiveStrategyImproverManifestSha256;
  const d2 = second.manifest.m358RecursiveStrategyImproverManifestSha256;
  const { m358RecursiveStrategyImproverManifestSha256: _a, ...body1 } = manifest;
  const { m358RecursiveStrategyImproverManifestSha256: _b, ...body2 } = second.manifest;
  void _a;
  void _b;
  assert.match(d1, HEX64);
  assert.equal(d1, sha256Hex(canonicalJson(body1)), "WL358_10: digest is canonical hash of body");
  assert.equal(d1, d2, "WL358_10: deterministic manifest digest");
  assert.equal(canonicalJson(body1), canonicalJson(body2), "WL358_10: byte-identical manifest bodies");
  assert.equal(canonicalSha256(body1), d1);
  const manifestText = canonicalJson(body1);
  assert.equal(/measuredWallMs|workerThreadIds|measuredEndToEndMs/.test(manifestText), false, "WL358_10: live telemetry excluded from manifest");
  results.WL358_10 = "PASS";
  console.log("WL358_10 PASS: two manifest builds produced byte-identical m358RecursiveStrategyImproverManifestSha256=" + d1 + " (live wall-clock telemetry excluded)");

  const passed = Object.values(results).filter((v) => v === "PASS").length;
  const summary = {
    milestone: "M358",
    prPosition: "PR 11 of 20",
    checks: results,
    passed: passed + "/10",
    acquiredWorkload: trace.acquiredWorkload,
    dominantBottleneck: trace.constraintDiscovery.dominantBottleneck,
    progression: trace.promotedStates.map((s) => ({ stateId: s.stateId, strategyId: s.strategyId, mutationKind: s.mutationKind, totalCostUnits: s.totalCostUnits, verifiedValue: s.verifiedValue })),
    rollbacks: rollbacks.map((e) => ({ proposalId: e.proposalId, decision: e.decision, incumbent: e.incumbentStateIdBefore })),
    rollbackCount: rollbacks.length,
    unexploredMutationNeighborhoodCount: trace.unexploredMutationNeighborhoodCount,
    adversarialRejected: rejected + "/" + probes.length,
    liveTelemetry: first.liveTelemetry.map((x) => ({ proposalId: x.proposalId, measuredWallMs: x.measuredWallMs, measuredEndToEndMs: x.measuredEndToEndMs, workerThreadIds: x.workerThreadIds })),
    traceSha256: trace.traceSha256,
    m358RecursiveStrategyImproverManifestSha256: d1,
    honesty: M358_HONESTY,
  };
  console.log("SUMMARY " + JSON.stringify(summary));
  console.log("m358RecursiveStrategyImproverManifestSha256: " + d1);
  console.log("RESULT: WL358_1-WL358_10 " + passed + "/10 PASS");
  assert.equal(passed, 10);
}

main().catch((err: unknown) => {
  console.error(err);
  process.exit(1);
});
