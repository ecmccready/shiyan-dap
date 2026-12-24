/**
 * M260 verification suite (Q1-Q10): Workspace A Production Scheduler & Queue Orchestrator.
 *
 *   Q1:  Admitted canonical jobs across the 4 workload classes run in deterministic priority/cost/jobId order, verified
 *   Q2:  Priority ordering P0_CRITICAL < P1_STANDARD < P2_BATCH; lower estimatedBaselineJ first within a tier
 *   Q3:  Global backpressure cap fails closed with ADMISSION_REJECTED_BACKPRESSURE
 *   Q4:  Per-tenant fairness cap fails closed with ADMISSION_REJECTED_TENANT_CAP; other tenants still admitted
 *   Q5:  Invalid job payloads and duplicate jobId fail closed with ADMISSION_REJECTED_INVALID_JOB
 *   Q6:  Post-run budget cap violation fails closed with FAILED_BUDGET_EXCEEDED
 *   Q7:  Real live CPU execution, excluded from schedulerManifestSha256, deterministic across two runs
 *   Q8:  Honesty boundaries
 *   Q9:  Static banned-term and TypeScript escape scan of both new files
 *   Q10: Zero frozen-path or existing-file modification
 */
import { execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { hashOf } from "../src/lib/aethel-v1/sha256";
import {
  M260_CANONICAL_ANCHORS,
  M260_HONESTY_FOOTER,
  M260_TENANTS,
  compareScheduledJobs,
  createWorkspaceAScheduler,
  drainSchedulerQueue,
  estimateBaselineJ,
  runWorkspaceASchedulerEvaluation,
  submitScheduleJob,
  verifyJobReceipt,
  type ScheduleJobInput,
  type PriorityTier,
  type WorkloadClassId,
} from "../src/lib/production-execution/workspace-a-scheduler";

const ROOT = join(__dirname, "..");
const NEW_FILES = [
  "src/lib/production-execution/workspace-a-scheduler.ts",
  "scripts/check-m260-workspace-a-scheduler.ts",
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

const CLASSES: readonly WorkloadClassId[] = [
  "matrix-mult",
  "memory-hierarchy",
  "interconnect-network",
  "llm-inference-runtime",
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

function monotone(traj: readonly number[]): boolean {
  for (let i = 1; i < traj.length; i++) if (!(traj[i] <= traj[i - 1])) return false;
  return traj.length >= 2;
}

function main(): void {
  const m1 = runWorkspaceASchedulerEvaluation();
  const m2 = runWorkspaceASchedulerEvaluation();

  // Q1
  {
    const r = m1.receipts;
    const seqOk = r.every((x, i) => x.dispatchSequenceIndex === i);
    const sortedOk = r.every((x, i) => i === 0 || compareScheduledJobs(
      { ...m1.admittedJobs.find((j) => j.jobId === r[i - 1].jobId)! },
      { ...m1.admittedJobs.find((j) => j.jobId === x.jobId)! },
    ) <= 0);
    const classes = new Set(r.map((x) => x.classId));
    const ok =
      m1.summary.admitted === 6 &&
      r.length === 6 &&
      seqOk &&
      sortedOk &&
      CLASSES.every((c) => classes.has(c)) &&
      r.every(
        (x) =>
          x.outcome === "COMPLETED_VERIFIED" &&
          x.exactnessVerified === true &&
          x.monotoneInvariantHeld === true &&
          monotone(x.jTrajectory) &&
          x.finalJ <= x.baselineJ &&
          x.estimatedBaselineJ === x.baselineJ &&
          x.substrate === "CPU_LIVE" &&
          x.dispatchedTo === "WORKBENCH_B" &&
          x.queueWaitOrderDigestSha256 === m1.queueWaitOrderDigestSha256 &&
          verifyJobReceipt(x),
      ) &&
      m1.summary.allReceiptsSealed &&
      JSON.stringify(m1.dispatchOrderJobIds) === JSON.stringify(m2.dispatchOrderJobIds);
    check("Q1", ok, "dispatch=[" + m1.dispatchOrderJobIds.join(", ") + "] submitted=[" + m1.submissionOrderJobIds.join(", ") + "] completedVerified=" + String(m1.summary.completedVerified) + " classes=" + String(classes.size));
  }

  // Q2
  {
    const r = m1.receipts;
    let priorityOk = true;
    let costOk = true;
    for (let i = 1; i < r.length; i++) {
      if (r[i].priorityRank < r[i - 1].priorityRank) priorityOk = false;
      if (r[i].priorityRank === r[i - 1].priorityRank && r[i].estimatedBaselineJ < r[i - 1].estimatedBaselineJ) costOk = false;
    }
    const firstIdx = (t: PriorityTier): number => r.findIndex((x) => x.priorityTier === t);
    const lastIdx = (t: PriorityTier): number => r.map((x) => x.priorityTier).lastIndexOf(t);
    const tiersOrdered = lastIdx("P0_CRITICAL") < firstIdx("P1_STANDARD") && lastIdx("P1_STANDARD") < firstIdx("P2_BATCH");
    // Lexical tiebreak: same tier, same class (same estimatedBaselineJ), submitted in reverse lexical order.
    const tie = createWorkspaceAScheduler();
    submitScheduleJob(tie, { jobId: "tie-zeta", tenantId: M260_TENANTS.alpha, classId: "matrix-mult", priorityTier: "P1_STANDARD", maxCostBudgetUnits: 200_000 });
    submitScheduleJob(tie, { jobId: "tie-alpha", tenantId: M260_TENANTS.beta, classId: "matrix-mult", priorityTier: "P1_STANDARD", maxCostBudgetUnits: 200_000 });
    const tieDrain = drainSchedulerQueue(tie);
    const tieOk = JSON.stringify(tieDrain.dispatchOrderJobIds) === JSON.stringify(["tie-alpha", "tie-zeta"]);
    // Cost beats submission order: expensive class submitted first in same tier.
    const cost = createWorkspaceAScheduler();
    submitScheduleJob(cost, { jobId: "cost-exp", tenantId: M260_TENANTS.alpha, classId: "interconnect-network", priorityTier: "P2_BATCH", maxCostBudgetUnits: 200_000 });
    submitScheduleJob(cost, { jobId: "cost-cheap", tenantId: M260_TENANTS.beta, classId: "memory-hierarchy", priorityTier: "P2_BATCH", maxCostBudgetUnits: 200_000 });
    const costDrain = drainSchedulerQueue(cost);
    const costFirst = JSON.stringify(costDrain.dispatchOrderJobIds) === JSON.stringify(["cost-cheap", "cost-exp"]);
    // Priority beats cost: cheapest class at P2 submitted before expensive class at P0.
    const pri = createWorkspaceAScheduler();
    submitScheduleJob(pri, { jobId: "pri-batch-cheap", tenantId: M260_TENANTS.alpha, classId: "memory-hierarchy", priorityTier: "P2_BATCH", maxCostBudgetUnits: 200_000 });
    submitScheduleJob(pri, { jobId: "pri-critical-exp", tenantId: M260_TENANTS.beta, classId: "interconnect-network", priorityTier: "P0_CRITICAL", maxCostBudgetUnits: 200_000 });
    const priDrain = drainSchedulerQueue(pri);
    const priFirst = JSON.stringify(priDrain.dispatchOrderJobIds) === JSON.stringify(["pri-critical-exp", "pri-batch-cheap"]);
    const estimates = CLASSES.map((c) => c + "=" + String(estimateBaselineJ(c).estimatedBaselineJ)).join(" ");
    const ok = priorityOk && costOk && tiersOrdered && tieOk && costFirst && priFirst && m1.summary.priorityTiersCovered === 3;
    check("Q2", ok, "order=" + r.map((x) => x.priorityTier + ":" + String(x.estimatedBaselineJ)).join(" > ") + " tie=" + String(tieOk) + " costFirst=" + String(costFirst) + " priorityFirst=" + String(priFirst) + " estimates " + estimates);
  }

  // Q3
  {
    const p = m1.admissionProbes;
    const cap = p.find((x) => x.probe === "BACKPRESSURE_CAP");
    const fills = p.filter((x) => x.probe.startsWith("BACKPRESSURE_FILL"));
    const bp = createWorkspaceAScheduler({ maxQueueDepth: 1, perTenantInflightCap: 5 });
    const a = submitScheduleJob(bp, { jobId: "q3-1", tenantId: M260_TENANTS.alpha, classId: "matrix-mult", priorityTier: "P0_CRITICAL", maxCostBudgetUnits: 1 });
    const b = submitScheduleJob(bp, { jobId: "q3-2", tenantId: M260_TENANTS.beta, classId: "matrix-mult", priorityTier: "P0_CRITICAL", maxCostBudgetUnits: 1 });
    const depthHeld = bp.queue.length === 1;
    drainSchedulerQueue(bp);
    const afterDrain = submitScheduleJob(bp, { jobId: "q3-3", tenantId: M260_TENANTS.beta, classId: "matrix-mult", priorityTier: "P0_CRITICAL", maxCostBudgetUnits: 1 });
    const ok =
      cap?.decision === "ADMISSION_REJECTED_BACKPRESSURE" &&
      cap.admitted === false &&
      fills.length === 2 &&
      fills.every((x) => x.decision === "ADMITTED") &&
      a.decision === "ADMITTED" &&
      b.decision === "ADMISSION_REJECTED_BACKPRESSURE" &&
      depthHeld &&
      afterDrain.decision === "ADMITTED";
    check("Q3", ok, "cap=" + String(cap?.decision) + " depth1-second=" + b.decision + " depthAfter=" + String(depthHeld) + " afterDrain=" + afterDrain.decision);
  }

  // Q4
  {
    const p = m1.admissionProbes;
    const cap = p.find((x) => x.probe === "TENANT_CAP");
    const other = p.find((x) => x.probe === "TENANT_CAP_OTHER_TENANT");
    const s = createWorkspaceAScheduler({ maxQueueDepth: 8, perTenantInflightCap: 1 });
    const a1 = submitScheduleJob(s, { jobId: "q4-a1", tenantId: M260_TENANTS.gamma, classId: "matrix-mult", priorityTier: "P1_STANDARD", maxCostBudgetUnits: 1 });
    const a2 = submitScheduleJob(s, { jobId: "q4-a2", tenantId: M260_TENANTS.gamma, classId: "matrix-mult", priorityTier: "P1_STANDARD", maxCostBudgetUnits: 1 });
    const b1 = submitScheduleJob(s, { jobId: "q4-b1", tenantId: M260_TENANTS.alpha, classId: "matrix-mult", priorityTier: "P1_STANDARD", maxCostBudgetUnits: 1 });
    const ok =
      cap?.decision === "ADMISSION_REJECTED_TENANT_CAP" &&
      cap.admitted === false &&
      other?.decision === "ADMITTED" &&
      a1.decision === "ADMITTED" &&
      a2.decision === "ADMISSION_REJECTED_TENANT_CAP" &&
      b1.decision === "ADMITTED" &&
      s.queue.length === 2;
    check("Q4", ok, "capped=" + String(cap?.decision) + " otherTenant=" + String(other?.decision) + " cap1: same=" + a2.decision + " other=" + b1.decision);
  }

  // Q5
  {
    const s = createWorkspaceAScheduler();
    const base: ScheduleJobInput = { jobId: "q5-ok", tenantId: M260_TENANTS.alpha, classId: "matrix-mult", priorityTier: "P1_STANDARD", maxCostBudgetUnits: 200_000 };
    const cases: { name: string; input: ScheduleJobInput }[] = [
      { name: "emptyTenant", input: { ...base, tenantId: "" } },
      { name: "upperTenant", input: { ...base, tenantId: "UPPER" } },
      { name: "traversalTenant", input: { ...base, tenantId: "../root" } },
      { name: "wildcardTenant", input: { ...base, tenantId: "*" } },
      { name: "shortTenant", input: { ...base, tenantId: "a" } },
      { name: "missingTenant", input: { jobId: "q5-x", classId: "matrix-mult", priorityTier: "P1_STANDARD", maxCostBudgetUnits: 1 } },
      { name: "emptyJobId", input: { ...base, jobId: "" } },
      { name: "badJobId", input: { ...base, jobId: "Bad Job" } },
      { name: "missingJobId", input: { tenantId: M260_TENANTS.alpha, classId: "matrix-mult", priorityTier: "P1_STANDARD", maxCostBudgetUnits: 1 } },
      { name: "badClass", input: { ...base, classId: "quantum" } },
      { name: "badPriority", input: { ...base, priorityTier: "P3" } },
      { name: "zeroBudget", input: { ...base, maxCostBudgetUnits: 0 } },
      { name: "negativeBudget", input: { ...base, maxCostBudgetUnits: -1 } },
      { name: "nanBudget", input: { ...base, maxCostBudgetUnits: Number.NaN } },
      { name: "stringBudget", input: { ...base, maxCostBudgetUnits: "100" } },
      { name: "badIterations", input: { ...base, iterations: 0 } },
    ];
    const results = cases.map((c) => ({ name: c.name, r: submitScheduleJob(s, c.input) }));
    const noneQueued = s.queue.length === 0;
    const good = submitScheduleJob(s, base);
    const dup = submitScheduleJob(s, base);
    const dupOtherTenant = submitScheduleJob(s, { ...base, tenantId: M260_TENANTS.beta });
    const manifestInvalid = m1.admissionProbes.filter((x) => x.probe.startsWith("INVALID_"));
    const manifestDup = [...m1.admissionProbes, ...m1.admissionResults].filter((x) => x.probe.startsWith("DUPLICATE_JOB_ID"));
    const ok =
      results.every((x) => x.r.decision === "ADMISSION_REJECTED_INVALID_JOB" && !x.r.admitted && x.r.job === null) &&
      noneQueued &&
      good.decision === "ADMITTED" &&
      dup.decision === "ADMISSION_REJECTED_INVALID_JOB" &&
      dupOtherTenant.decision === "ADMISSION_REJECTED_INVALID_JOB" &&
      s.queue.length === 1 &&
      manifestInvalid.length === 8 &&
      manifestInvalid.every((x) => x.decision === "ADMISSION_REJECTED_INVALID_JOB") &&
      manifestDup.length === 3 &&
      manifestDup.every((x) => x.decision === "ADMISSION_REJECTED_INVALID_JOB");
    check("Q5", ok, results.filter((x) => x.r.decision !== "ADMISSION_REJECTED_INVALID_JOB").map((x) => x.name + "=" + x.r.decision).join(" ") + " rejected=" + String(results.filter((x) => x.r.decision === "ADMISSION_REJECTED_INVALID_JOB").length) + "/" + String(results.length) + " dup=" + dup.decision + " manifestInvalid=" + String(manifestInvalid.length) + " manifestDup=" + String(manifestDup.length));
  }

  // Q6
  {
    const b = m1.budgetProbe;
    const s = createWorkspaceAScheduler();
    submitScheduleJob(s, { jobId: "q6-tight", tenantId: M260_TENANTS.alpha, classId: "matrix-mult", priorityTier: "P0_CRITICAL", maxCostBudgetUnits: 42_445 });
    submitScheduleJob(s, { jobId: "q6-exact", tenantId: M260_TENANTS.beta, classId: "matrix-mult", priorityTier: "P0_CRITICAL", maxCostBudgetUnits: 42_445.64 });
    const d = drainSchedulerQueue(s);
    const tight = d.receipts.find((x) => x.jobId === "q6-tight");
    const exact = d.receipts.find((x) => x.jobId === "q6-exact");
    const ok =
      b.outcome === "FAILED_BUDGET_EXCEEDED" &&
      b.finalJ > b.maxCostBudgetUnits &&
      b.verifiedUsefulOutcome === false &&
      tight?.outcome === "FAILED_BUDGET_EXCEEDED" &&
      tight.verifiedUsefulOutcome === false &&
      exact?.outcome === "COMPLETED_VERIFIED" &&
      d.receipts.every((x) => verifyJobReceipt(x));
    check("Q6", ok, "probe finalJ=" + String(b.finalJ) + " budget=" + String(b.maxCostBudgetUnits) + " outcome=" + b.outcome + " tight=" + String(tight?.outcome) + " atBudget=" + String(exact?.outcome));
  }

  // Q7
  {
    const { schedulerManifestSha256, liveCpuSummaryMs, ...rest } = m1;
    const { schedulerManifestSha256: sha2, liveCpuSummaryMs: live2, ...rest2 } = m2;
    const recomputed = hashOf(rest);
    const withLive = hashOf({ ...rest, liveCpuSummaryMs });
    const ok =
      liveCpuSummaryMs.totalMs > 0 &&
      live2.totalMs > 0 &&
      liveCpuSummaryMs.cpuRuns > 0 &&
      liveCpuSummaryMs.substrate === "CPU_LIVE" &&
      recomputed === schedulerManifestSha256 &&
      withLive !== schedulerManifestSha256 &&
      schedulerManifestSha256 === sha2 &&
      JSON.stringify(rest) === JSON.stringify(rest2);
    check("Q7", ok, "totalMs=" + liveCpuSummaryMs.totalMs.toFixed(3) + " cpuRuns=" + String(liveCpuSummaryMs.cpuRuns) + " schedulerManifestSha256=" + schedulerManifestSha256 + " (run2 " + sha2.slice(0, 12) + ")");
  }

  // Q8
  {
    const ok =
      m1.substrate === "CPU_LIVE" &&
      m1.plane === "SCHEDULER_TENANCY_PLANE" &&
      m1.virtualSiliconEvidence.mode === "SIMULATION_ONLY" &&
      m1.virtualSiliconEvidence.evidenceOnly === true &&
      m1.virtualSiliconEvidence.canOverrideCpuGate === false &&
      m1.commercialPosture.substrate === "CPU_LIVE" &&
      m1.commercialPosture.claimedAchievedSavings === false &&
      m1.commercialPosture.customerSavingsStatus === "UNMEASURED_UNTIL_CUSTOMER_RUN" &&
      m1.commercialPosture.coreMetric === "Verified useful outcomes / Total compute cost" &&
      m1.commercialPosture.acquisitionGate === "LOCKED (0 of 5)" &&
      m1.canonicalAnchors.archiveRootDigest === M260_CANONICAL_ANCHORS.archiveRootDigest &&
      m1.canonicalAnchors.archiveRootDigest.startsWith("33a3efb3") &&
      m1.canonicalAnchors.portableModelRefDigest.startsWith("8cd9f51c") &&
      m1.honestyFooter === EXPECTED_FOOTER &&
      M260_HONESTY_FOOTER === EXPECTED_FOOTER &&
      m1.upstream.m253HarnessManifestSha256.startsWith("b65e266b");
    check("Q8", ok, "CPU_LIVE, VS SIMULATION_ONLY evidence-only, no claimed savings, LOCKED (0 of 5), anchors pinned, footer verbatim, m253=" + m1.upstream.m253HarnessManifestSha256.slice(0, 12));
  }

  // Q9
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
    check("Q9", hits === 0 && badPaths.length === 0, "banned-term/untyped-escape hits " + String(hits) + ", protected-path hits " + String(badPaths.length));
  }

  // Q10
  {
    const status = gitLines(["status", "--porcelain", "--untracked-files=all"]).map((l) => l.replace(/^\S+\s+/, ""));
    const committed = gitLines(["diff", "--name-only", "origin/main...HEAD"]);
    const changed = [...new Set([...status, ...committed])].filter((f) => f !== "tsconfig.tsbuildinfo");
    const unexpected = changed.filter((f) => !NEW_FILES.includes(f));
    const frozen = changed.filter((f) => FROZEN_PREFIXES.some((p) => f === p || f.startsWith(p)));
    check("Q10", unexpected.length === 0 && frozen.length === 0, "changed=[" + changed.join(", ") + "] unexpected=" + String(unexpected.length) + " frozen=" + String(frozen.length));
  }

  for (const a of m1.admissionResults) console.log("M260 admit " + a.probe + " " + String(a.jobId) + " " + a.decision);
  for (const r of m1.receipts) {
    console.log("M260 dispatch #" + String(r.dispatchSequenceIndex) + " " + r.jobId + " " + r.tenantId + " " + r.classId + " " + r.priorityTier + " estJ=" + String(r.estimatedBaselineJ) + " finalJ=" + String(r.finalJ) + " " + r.outcome + " receipt=" + r.jobReceiptSha256.slice(0, 12));
  }
  for (const p of m1.admissionProbes) console.log("M260 probe " + p.probe + " " + String(p.jobId) + " " + String(p.tenantId) + " " + p.decision);
  console.log("M260 budget " + JSON.stringify(m1.budgetProbe));
  console.log("M260 queueWaitOrderDigestSha256=" + m1.queueWaitOrderDigestSha256);
  console.log("M260 summary " + JSON.stringify(m1.summary));
  console.log("M260 schedulerManifestSha256=" + m1.schedulerManifestSha256);
  console.log("M260 RESULT: " + String(passed) + "/" + String(passed + failed) + " PASS");
  if (failed > 0) process.exit(1);
}

main();
