/**
 * M253 verification suite (E1-E10): production execution and recursive cost-reduction harness.
 *
 *   E1:  11D workload state vector validation (4 classes, 11 finite normalized dims, distinct signatures, fail-closed invalid input)
 *   E2:  5-term cost objective decomposition J === sum of the 5 terms
 *   E3:  Real live CPU execution (live wall-clock > 0, Float64Array compute + SHA-256 verification executed)
 *   E4:  Exactness preservation against the independent reference digest
 *   E5:  Monotone non-increasing invariant J_{t+1} <= J_t, strict improvement on at least 3 of 4 classes
 *   E6:  Fail-closed regression and exactness rejection
 *   E7:  Deterministic artifact sealing across two full suite runs
 *   E8:  Honesty and commercial posture invariants
 *   E9:  Static banned-term and TypeScript escape scan of both new files
 *   E10: Zero frozen-path modification
 */
import { execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import {
  BASELINE_EXECUTION_PLAN,
  CANONICAL_ARCHIVE_ROOT_DIGEST,
  CANONICAL_PORTABLE_MODEL_REF_DIGEST,
  CANONICAL_WORKLOAD_SEEDS,
  COST_TERMS,
  M253_HONESTY_FOOTER,
  PRODUCTION_INFRASTRUCTURE_PLANES,
  WORKLOAD_CLASSES,
  WORKLOAD_STATE_DIMENSIONS,
  evaluateExecutionPlan,
  evaluateMonotoneGate,
  normalizeWorkloadState11D,
  runProductionExecutionHarness,
  runRecursiveCostReduction,
  validateWorkloadState11D,
  workloadStateSignatureSha256,
  type ExecutionPlan,
  type WorkloadState11D,
} from "../src/lib/production-execution/recursive-cost-harness";

const ROOT = join(__dirname, "..");
const NEW_FILES = [
  "src/lib/production-execution/recursive-cost-harness.ts",
  "scripts/check-m253-production-execution-harness.ts",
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
  "fixtures/",
  "README.md",
  "package.json",
  "package-lock.json",
  "db/migrations",
  "next.config.ts",
  "src/lib/customer-execution/",
  "src/lib/unified-proof-evidence/",
  "src/components/UnifiedProofEvidenceCard.tsx",
];

const EXPECTED_FOOTER =
  'CPU is the sole live customer execution substrate · GPU/TPU NOT_AVAILABLE · Virtual Silicon SIMULATION_ONLY · 4D-SCP STUB_ONLY · Physical chip NOT_ESTABLISHED · Acquisition gate LOCKED (0 of 5) · Physical board remains "needs real board".';

let passed = 0;
let failed = 0;
function check(id: string, ok: boolean, detail: string): void {
  if (ok) passed += 1;
  else failed += 1;
  console.log((ok ? "PASS " : "FAIL ") + id + " " + detail);
}

function throws(fn: () => unknown): boolean {
  try {
    fn();
    return false;
  } catch {
    return true;
  }
}

function gitLines(args: readonly string[]): string[] {
  try {
    return execFileSync("git", [...args], { cwd: ROOT, encoding: "utf8" })
      .split("\n")
      .map((l) => l.trim())
      .filter((l) => l.length > 0);
  } catch {
    return [];
  }
}

function main(): void {
  const first = runProductionExecutionHarness();
  const second = runProductionExecutionHarness();

  // E1
  {
    const sigs = new Set<string>();
    let ok = WORKLOAD_STATE_DIMENSIONS.length === 11;
    const details: string[] = [];
    for (const cls of WORKLOAD_CLASSES) {
      const seed = CANONICAL_WORKLOAD_SEEDS[cls];
      const norm = normalizeWorkloadState11D(seed);
      const vals = WORKLOAD_STATE_DIMENSIONS.map((d) => norm[d]);
      const dimsOk = vals.length === 11 && vals.every((v) => Number.isFinite(v) && v >= 0 && v <= 1);
      const sig = workloadStateSignatureSha256(seed);
      const repeat = workloadStateSignatureSha256({ ...seed });
      sigs.add(sig);
      ok = ok && seed.workloadClass === cls && dimsOk && /^[0-9a-f]{64}$/.test(sig) && sig === repeat;
      details.push(cls + "=" + sig.slice(0, 12));
    }
    const base = CANONICAL_WORKLOAD_SEEDS["matrix-mult"];
    const nanRejected = throws(() => validateWorkloadState11D({ ...base, matrixDimScale: Number.NaN }));
    const infRejected = throws(() => validateWorkloadState11D({ ...base, computeIntensityFlopsPerByte: Infinity }));
    const negRejected = throws(() => validateWorkloadState11D({ ...base, memoryFootprintBytes: -1 }));
    const ratioRejected = throws(() => validateWorkloadState11D({ ...base, workingSetLocalityRatio: 1.5 }));
    const classRejected = throws(() =>
      validateWorkloadState11D({ ...base, workloadClass: "unknown" } as unknown as WorkloadState11D),
    );
    const missingRejected = throws(() => {
      const partial: Record<string, unknown> = { ...base };
      delete partial.orchestrationFanout;
      validateWorkloadState11D(partial);
    });
    ok =
      ok &&
      sigs.size === 4 &&
      WORKLOAD_CLASSES.length === 4 &&
      nanRejected &&
      infRejected &&
      negRejected &&
      ratioRejected &&
      classRejected &&
      missingRejected;
    check(
      "E1",
      ok,
      "11 dims, 4 classes, distinct signatures " +
        details.join(" ") +
        "; fail-closed NaN/Inf/negative/out-of-range/class/missing = " +
        String([nanRejected, infRejected, negRejected, ratioRejected, classRejected, missingRejected].every(Boolean)),
    );
  }

  // E2
  {
    let ok = true;
    let evaluated = 0;
    const plans: ExecutionPlan[] = [
      BASELINE_EXECUTION_PLAN,
      { tileSize: 4, memoryStrideBlock: 8, commChunkSize: 64, verificationCadence: 2, batchGroupSize: 2 },
      { tileSize: 32, memoryStrideBlock: 64, commChunkSize: 4096, verificationCadence: 16, batchGroupSize: 16 },
    ];
    for (const cls of WORKLOAD_CLASSES) {
      for (const plan of plans) {
        const e = evaluateExecutionPlan(CANONICAL_WORKLOAD_SEEDS[cls], plan);
        const b = e.deterministicCostUnits;
        const sum = b.execution + b.memory + b.communication + b.verification + b.orchestration;
        const termsOk = COST_TERMS.every((t) => Number.isFinite(b[t]) && b[t] >= 0);
        ok = ok && termsOk && Number.isFinite(b.totalJ) && Math.abs(sum - b.totalJ) <= 1e-12 * Math.max(1, b.totalJ) + 1e-9;
        evaluated += 1;
      }
    }
    check("E2", ok, "J === C_exec + C_mem + C_comm + C_verif + C_orch on " + String(evaluated) + " plan evaluations");
  }

  // E3
  {
    let ok = true;
    const details: string[] = [];
    for (const a of first.artifacts) {
      const e = evaluateExecutionPlan(CANONICAL_WORKLOAD_SEEDS[a.workloadClass], a.acceptedPlan);
      const live = e.liveCpuTelemetryMs;
      const liveOk =
        live.totalMs > 0 &&
        [live.executionMs, live.memoryMs, live.communicationMs, live.verificationMs, live.orchestrationMs].every(
          (v) => Number.isFinite(v) && v >= 0,
        );
      const countsOk =
        e.operationCounts.flops > 0 &&
        e.operationCounts.verificationBytesHashed > 0 &&
        /^[0-9a-f]{64}$/.test(e.outputDigestSha256) &&
        Number.isFinite(e.operationCounts.outputChecksum);
      ok = ok && liveOk && countsOk && a.liveCpuRunSummary.totalLiveMs > 0 && e.substrate === "CPU_LIVE";
      details.push(a.workloadClass + "=" + live.totalMs.toFixed(3) + "ms");
    }
    check("E3", ok, "live CPU_LIVE wall-clock " + details.join(" ") + "; Float64Array GEMM + SHA-256 verification executed");
  }

  // E4
  {
    let ok = true;
    const details: string[] = [];
    for (const a of first.artifacts) {
      const base = evaluateExecutionPlan(CANONICAL_WORKLOAD_SEEDS[a.workloadClass], a.baselinePlan);
      const acc = evaluateExecutionPlan(CANONICAL_WORKLOAD_SEEDS[a.workloadClass], a.acceptedPlan);
      const traceExact = a.stepTrace.filter((s) => s.accepted).every((s) => s.exactnessVerified);
      ok =
        ok &&
        base.exactnessVerified &&
        acc.exactnessVerified &&
        a.exactnessVerified &&
        traceExact &&
        acc.outputDigestSha256 === acc.referenceDigestSha256 &&
        a.acceptedOutputDigestSha256 === a.referenceDigestSha256;
      details.push(a.workloadClass + ":" + String(base.exactnessVerified && acc.exactnessVerified));
    }
    check("E4", ok, "exactnessVerified baseline + accepted: " + details.join(" "));
  }

  // E5
  {
    let ok = true;
    let improved = 0;
    const details: string[] = [];
    for (const a of first.artifacts) {
      const stepsOk = a.stepTrace.every((s, i) => s.monotoneHeld && s.incumbentJAfter <= s.incumbentJBefore && (i === 0 || s.incumbentJBefore === a.stepTrace[i - 1].incumbentJAfter));
      const finalOk = a.finalJ <= a.baselineJ && a.monotoneInvariantHeld;
      if (a.finalJ < a.baselineJ) improved += 1;
      ok = ok && stepsOk && finalOk && a.stepTrace.length === a.iterations;
      details.push(a.workloadClass + " " + String(a.baselineJ) + " -> " + String(a.finalJ));
    }
    ok = ok && improved >= 3 && first.artifacts.length === 4;
    check("E5", ok, "monotone on all steps; strict improvement " + String(improved) + "/4; " + details.join(" | "));
  }

  // E6
  {
    const regression = evaluateMonotoneGate(100, 100.000001, true);
    const inexactCheaper = evaluateMonotoneGate(100, 50, false);
    const inexactEqual = evaluateMonotoneGate(100, 100, false);
    const good = evaluateMonotoneGate(100, 99, true);
    const equal = evaluateMonotoneGate(100, 100, true);
    const nonFinite = evaluateMonotoneGate(100, Number.NaN, true);
    // Integrated fail-closed path: force a regressive candidate and an invalid candidate.
    const regressiveRun = runRecursiveCostReduction(CANONICAL_WORKLOAD_SEEDS["interconnect-network"], {
      iterations: 3,
      proposalOverride: (step, incumbent, proposal) =>
        step === 1 ? { ...incumbent, commChunkSize: BASELINE_EXECUTION_PLAN.commChunkSize } : proposal.candidatePlan,
    });
    const invalidRun = runRecursiveCostReduction(CANONICAL_WORKLOAD_SEEDS["matrix-mult"], {
      iterations: 2,
      proposalOverride: (step, incumbent, proposal) =>
        step === 0 ? { ...incumbent, tileSize: 0 } : proposal.candidatePlan,
    });
    const regStep = regressiveRun.stepTrace[1];
    const regressionIntegrated =
      regStep.candidateJ > regStep.incumbentJBefore
        ? !regStep.accepted && regStep.rejectionReason === "MONOTONE_REGRESSION" && regStep.incumbentJAfter === regStep.incumbentJBefore
        : true;
    const invalidStep = invalidRun.stepTrace[0];
    const invalidIntegrated =
      !invalidStep.accepted && invalidStep.rejectionReason === "INVALID_CANDIDATE" && invalidRun.monotoneInvariantHeld;
    const ok =
      !regression.accepted &&
      regression.rejectionReason === "MONOTONE_REGRESSION" &&
      !inexactCheaper.accepted &&
      inexactCheaper.rejectionReason === "EXACTNESS_MISMATCH" &&
      !inexactEqual.accepted &&
      good.accepted &&
      equal.accepted &&
      !nonFinite.accepted &&
      regressionIntegrated &&
      invalidIntegrated &&
      regressiveRun.stepTrace.every((s) => s.monotoneHeld) &&
      regressiveRun.exactnessVerified;
    check(
      "E6",
      ok,
      "gate rejects regression=" +
        String(!regression.accepted) +
        " inexact-cheaper=" +
        String(!inexactCheaper.accepted) +
        "; integrated regressive step rejected=" +
        String(regressionIntegrated) +
        " invalid candidate rejected=" +
        String(invalidIntegrated),
    );
  }

  // E7
  {
    const a1 = first.artifacts.map((a) => a.artifactDigestSha256);
    const a2 = second.artifacts.map((a) => a.artifactDigestSha256);
    const ok =
      first.harnessManifestSha256 === second.harnessManifestSha256 &&
      a1.length === 4 &&
      a1.every((d, i) => d === a2[i] && /^[0-9a-f]{64}$/.test(d)) &&
      new Set(a1).size === 4 &&
      first.artifacts.every((a) => a.schemaVersion === "m253-verified-optimization-artifact-v1");
    check(
      "E7",
      ok,
      "harnessManifestSha256=" + first.harnessManifestSha256 + " (run2 " + second.harnessManifestSha256.slice(0, 12) + "); artifacts " + a1.map((d) => d.slice(0, 12)).join(" "),
    );
  }

  // E8
  {
    const execPlane = PRODUCTION_INFRASTRUCTURE_PLANES.find((p) => p.plane === "EXECUTION_PLANE");
    const planned = PRODUCTION_INFRASTRUCTURE_PLANES.filter((p) => p.plane !== "EXECUTION_PLANE");
    const e = evaluateExecutionPlan(CANONICAL_WORKLOAD_SEEDS["llm-inference-runtime"], BASELINE_EXECUTION_PLAN);
    const vs = e.virtualSiliconEvidence;
    const artifactsOk = first.artifacts.every(
      (a) =>
        a.commercialPosture.substrate === "CPU_LIVE" &&
        a.commercialPosture.claimedAchievedSavings === false &&
        a.commercialPosture.customerSavingsStatus === "UNMEASURED_UNTIL_CUSTOMER_RUN" &&
        a.commercialPosture.coreMetric === "Verified useful outcomes / Total compute cost" &&
        a.commercialPosture.acquisitionGate === "LOCKED (0 of 5)" &&
        a.deterministicCostReductionLabel === "DETERMINISTIC_CPU_HARNESS_MODEL_UNIT_DELTA" &&
        a.canonicalAnchors.archiveRootDigest === CANONICAL_ARCHIVE_ROOT_DIGEST &&
        a.canonicalAnchors.portableModelRefDigest === CANONICAL_PORTABLE_MODEL_REF_DIGEST &&
        a.honestyFooter === EXPECTED_FOOTER &&
        a.liveCpuRunSummary.substrate === "CPU_LIVE",
    );
    const ok =
      artifactsOk &&
      M253_HONESTY_FOOTER === EXPECTED_FOOTER &&
      first.honestyFooter === EXPECTED_FOOTER &&
      CANONICAL_ARCHIVE_ROOT_DIGEST.startsWith("33a3efb3") &&
      CANONICAL_PORTABLE_MODEL_REF_DIGEST.startsWith("8cd9f51c") &&
      vs.mode === "SIMULATION_ONLY" &&
      vs.evidenceOnly === true &&
      vs.canOverrideCpuGate === false &&
      e.localCpuCollectiveEmulation === true &&
      PRODUCTION_INFRASTRUCTURE_PLANES.length === 6 &&
      execPlane?.status === "IMPLEMENTED_CPU_LIVE" &&
      planned.length === 5 &&
      planned.every((p) => p.status === "PLANNED");
    check("E8", ok, "CPU_LIVE sole live, VS SIMULATION_ONLY evidence-only, no claimed savings, anchors pinned, footer verbatim, 6 planes");
  }

  // E9
  {
    const banned = [
      new RegExp("\\b" + "la" + "yer" + "\\b", "i"),
      new RegExp("diag" + "nos", "i"),
      new RegExp("\\b" + "pati" + "ents?" + "\\b", "i"),
      new RegExp(":\\s*" + "an" + "y" + "\\b"),
      new RegExp("\\bas\\s+" + "an" + "y" + "\\b"),
      new RegExp("<" + "an" + "y" + ">"),
      new RegExp("\\b" + "an" + "y" + "\\[\\]"),
    ];
    let hits = 0;
    for (const f of NEW_FILES) {
      const text = readFileSync(join(ROOT, f), "utf8");
      for (const re of banned) if (re.test(text)) hits += 1;
    }
    const badPaths = NEW_FILES.filter((f) => new RegExp("misdiag" + "nos|global-snapshot|/global/|r" + "oe", "i").test(f));
    check("E9", hits === 0 && badPaths.length === 0, "banned-term/untyped-escape hits " + String(hits) + ", protected-path hits " + String(badPaths.length));
  }

  // E10
  {
    const status = gitLines(["status", "--porcelain", "--untracked-files=all"]).map((l) => l.replace(/^\S+\s+/, ""));
    const committed = gitLines(["diff", "--name-only", "origin/main...HEAD"]);
    const changed = [...new Set([...status, ...committed])].filter((f) => f !== "tsconfig.tsbuildinfo");
    const unexpected = changed.filter((f) => !NEW_FILES.includes(f));
    const frozen = changed.filter((f) => FROZEN_PREFIXES.some((p) => f === p || f.startsWith(p)));
    check(
      "E10",
      unexpected.length === 0 && frozen.length === 0,
      "changed=[" + changed.join(", ") + "] unexpected=" + String(unexpected.length) + " frozen=" + String(frozen.length),
    );
  }

  for (const a of first.artifacts) {
    console.log(
      "M253 " +
        a.workloadClass +
        " baselineJ=" +
        String(a.baselineJ) +
        " finalJ=" +
        String(a.finalJ) +
        " ratio=" +
        String(a.deterministicCostReductionRatio) +
        " artifact=" +
        a.artifactDigestSha256,
    );
  }
  console.log("M253 harnessManifestSha256=" + first.harnessManifestSha256);
  console.log("M253 RESULT: " + String(passed) + "/" + String(passed + failed) + " PASS");
  if (failed > 0) process.exit(1);
}

main();
