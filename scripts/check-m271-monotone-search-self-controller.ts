/**
 * M271 Verification Suite (MS1-MS10):
 * Self-Healing Monotone Search Policy & Adaptive Residual self() Controller.
 */

import fs from "node:fs";
import path from "node:path";
import { execSync } from "node:child_process";
import {
  EXPECTED_M253_HARNESS_MANIFEST_SHA256,
  EXPECTED_M254_SUITE_MANIFEST_SHA256,
  EXPECTED_M260_SCHEDULER_MANIFEST_SHA256,
  EXPECTED_M263_BASELINE_MANIFEST_SHA256,
  M271_HONESTY_FOOTER,
  computeInitialResidualPriorities,
  computeResidualPriorities,
  runMonotoneSearchSelfControllerEvaluation,
  verifyControllerManifestSeal,
  verifyControllerStateSeal,
} from "../src/lib/self-advancement/monotone-search-self-controller";
import { WORKLOAD_CLASSES } from "../src/lib/production-execution/recursive-cost-harness";

interface CheckResult {
  readonly id: string;
  readonly passed: boolean;
  readonly detail: string;
}

const results: CheckResult[] = [];

function record(id: string, passed: boolean, detail: string): void {
  results.push({ id, passed, detail });
  console.log(`[${passed ? "PASS" : "FAIL"}] ${id}: ${detail}`);
}

const NEW_FILES = [
  "src/lib/self-advancement/monotone-search-self-controller.ts",
  "scripts/check-m271-monotone-search-self-controller.ts",
];

const sha64 = /^[0-9a-f]{64}$/;

function main(): void {
  const repoRoot = process.cwd();
  const e1 = runMonotoneSearchSelfControllerEvaluation();
  const e2 = runMonotoneSearchSelfControllerEvaluation();
  const m1 = e1.manifest;
  const m2 = e2.manifest;
  const cycle = e1.cycle;

  // MS1: upstream anchoring and seal integrity
  const u = m1.upstream;
  record(
    "MS1",
    u.allUpstreamSealsVerified &&
      u.m253HarnessManifestSha256 === EXPECTED_M253_HARNESS_MANIFEST_SHA256 &&
      u.m254SuiteManifestSha256 === EXPECTED_M254_SUITE_MANIFEST_SHA256 &&
      u.m260SchedulerManifestSha256 === EXPECTED_M260_SCHEDULER_MANIFEST_SHA256 &&
      u.m263BaselineManifestSha256 === EXPECTED_M263_BASELINE_MANIFEST_SHA256 &&
      u.m253ArtifactSealsVerified === 4 &&
      verifyControllerManifestSeal(m1) &&
      verifyControllerManifestSeal(m2),
    `M253=${u.m253HarnessManifestSha256} M254=${u.m254SuiteManifestSha256} M260=${u.m260SchedulerManifestSha256} M263=${u.m263BaselineManifestSha256} upstreamSeals=${u.allUpstreamSealsVerified} m253ArtifactSeals=${u.m253ArtifactSealsVerified}/4 manifestSeal=${verifyControllerManifestSeal(m1)}`,
  );

  // MS2: residual priority ranking determinism and finite positive scores
  const q1 = computeInitialResidualPriorities();
  const q2 = computeInitialResidualPriorities();
  const q3 = computeResidualPriorities([]);
  const rankingSorted = q1.entries
    .filter((x) => x.eligible)
    .slice()
    .sort((a, b) => a.rank - b.rank)
    .map((x) => x.classId);
  const monotoneRanks = rankingSorted.every((id, i) => i === 0 || (q1.entries.find((x) => x.classId === rankingSorted[i - 1])?.rawResidualOpportunity ?? 0) >= (q1.entries.find((x) => x.classId === id)?.rawResidualOpportunity ?? 0));
  record(
    "MS2",
    q1.entries.length === WORKLOAD_CLASSES.length &&
      q1.queueDigestSha256 === q2.queueDigestSha256 &&
      q1.queueDigestSha256 === m1.residualPriorityPolicy.queue.queueDigestSha256 &&
      m1.residualPriorityPolicy.deterministic &&
      q1.allScoresFinitePositive &&
      q1.entries.every((x) => x.eligible && Number.isFinite(x.normalizedResidualScore) && x.normalizedResidualScore > 0) &&
      Math.abs(q1.normalizedScoreSum - 1) < 1e-6 &&
      monotoneRanks &&
      q1.rankedClassIds.join(",") === rankingSorted.join(",") &&
      q3.topClassId === null,
    `classes=${q1.entries.length} ranking=${q1.rankedClassIds.join(" > ")} scores=${q1.entries.map((x) => x.classId + "=" + x.normalizedResidualScore).join(" ")} sum=${q1.normalizedScoreSum} deterministic=${q1.queueDigestSha256 === q2.queueDigestSha256} emptyQueueFailsClosed=${q3.topClassId === null}`,
  );

  // MS3: strict monotone non-regression across committed epochs
  let mono = cycle.epochs.length > 0;
  for (const ep of cycle.epochs) {
    if (ep.aggregateIncumbentJAfter > ep.aggregateIncumbentJBefore) mono = false;
    if (ep.aggregateIncumbentVCAfter < ep.aggregateIncumbentVCBefore) mono = false;
    if (ep.outcome === "COMMITTED_MONOTONE_ADVANCE" && !(ep.aggregateIncumbentJAfter < ep.aggregateIncumbentJBefore)) mono = false;
    for (const v of ep.evaluations) {
      if (v.admitted && !(v.exactnessVerified && v.candidateJ < v.incumbentJBefore && v.vcGainRatio > 1.0)) mono = false;
      if (!v.admitted && v.incumbentJAfter !== v.incumbentJBefore) mono = false;
    }
  }
  const perClassMono = cycle.perClass.every((p) => p.finalJ <= p.startJ && p.finalVC >= p.startVC);
  record(
    "MS3",
    mono && perClassMono && cycle.monotoneNonRegressionHeld && cycle.incumbentVcNeverLowered && cycle.committedEpochs > 0,
    `epochs=${cycle.epochsRun} committedEpochs=${cycle.committedEpochs} committedEvaluations=${cycle.committedEvaluations} aggregateJ ${cycle.initialState.aggregateIncumbentJ} -> ${cycle.finalState.aggregateIncumbentJ} (deltaJ=${cycle.aggregateDeltaJ}) aggregateVC ${cycle.initialState.aggregateIncumbentVC} -> ${cycle.finalState.aggregateIncumbentVC} perClass=${cycle.perClass.map((p) => p.classId + ":" + p.startJ + "->" + p.finalJ + " vcX" + p.vcGainVsStart).join(" ")}`,
  );

  // MS4: strict budget conservation (main loop and every probe)
  const budgets = [cycle.budget, ...e1.probeCycles.map((c) => c.budget)];
  const budgetOk = budgets.every(
    (b) =>
      b.spentBudgetUnits <= b.totalBudgetUnits &&
      b.remainingBudgetUnits >= 0 &&
      b.sumOfEpochSpends === b.spentBudgetUnits &&
      b.spentBudgetUnits + b.remainingBudgetUnits === b.totalBudgetUnits &&
      b.budgetConserved,
  );
  const epochBudgetOk = [cycle, ...e1.probeCycles].every((c) =>
    c.epochs.every(
      (ep) =>
        ep.spentBudgetUnits <= ep.allocatedBudgetUnits &&
        ep.remainingBudgetAfter >= 0 &&
        ep.spentBudgetUnits === ep.evaluations.length &&
        ep.remainingBudgetBefore - ep.spentBudgetUnits === ep.remainingBudgetAfter,
    ),
  );
  record(
    "MS4",
    budgetOk && epochBudgetOk,
    `main total=${cycle.budget.totalBudgetUnits} spent=${cycle.budget.spentBudgetUnits} remaining=${cycle.budget.remainingBudgetUnits} sumEpochSpends=${cycle.budget.sumOfEpochSpends}; probes spent=${e1.probeCycles.map((c) => c.budget.spentBudgetUnits + "/" + c.budget.totalBudgetUnits).join(",")} epochBudgetOk=${epochBudgetOk}`,
  );

  // MS5: chained epoch state digests
  let chain = verifyControllerStateSeal(cycle.initialState) && verifyControllerStateSeal(cycle.finalState);
  let cursor = cycle.initialState.stateDigestSha256;
  const digests = new Set<string>([cursor]);
  let commits = 0;
  let rollbacks = 0;
  for (const ep of cycle.epochs) {
    if (ep.previousStateDigestSha256 !== cursor) chain = false;
    if (ep.committedCount > 0) {
      commits += 1;
      if (ep.nextStateDigestSha256 === ep.previousStateDigestSha256 || digests.has(ep.nextStateDigestSha256)) chain = false;
      digests.add(ep.nextStateDigestSha256);
    } else {
      rollbacks += 1;
      if (ep.nextStateDigestSha256 !== ep.previousStateDigestSha256) chain = false;
    }
    cursor = ep.nextStateDigestSha256;
  }
  if (cursor !== cycle.finalState.stateDigestSha256) chain = false;
  record(
    "MS5",
    chain && cycle.digestChainValid && commits > 0 && digests.size === commits + 1,
    `chainValid=${chain} committedEpochs=${commits} rollbackEpochs=${rollbacks} distinctStateDigests=${digests.size} initial=${cycle.initialState.stateDigestSha256.slice(0, 12)} final=${cycle.finalState.stateDigestSha256.slice(0, 12)}`,
  );

  const probe = (kind: string) => m1.faultProbes.find((p) => p.faultInjection === kind);

  // MS6: regression-candidate fault probe
  const reg = probe("COST_REGRESSION_CANDIDATE");
  record(
    "MS6",
    reg !== undefined && reg.passed && reg.injectedEpochOutcome === "ROLLED_BACK_SELF_HEALED" && reg.injectedEpochDigestPreserved && reg.injectedEpochRollbackReasons.includes("COST_NOT_STRICTLY_REDUCED"),
    reg ? `${reg.probeId} epoch=${reg.faultEpoch} outcome=${String(reg.injectedEpochOutcome)} reasons=${reg.injectedEpochRollbackReasons.join(",")} digestPreserved=${reg.injectedEpochDigestPreserved} recovered=${reg.recoveredAfterFault} committedAfter=${reg.committedEpochsAfterFault} termination=${reg.terminationReason}` : "missing",
  );

  // MS7: exactness-failure fault probe
  const ex = probe("EXACTNESS_FAILURE");
  record(
    "MS7",
    ex !== undefined && ex.passed && ex.injectedEpochOutcome === "ROLLED_BACK_SELF_HEALED" && ex.injectedEpochDigestPreserved && ex.injectedEpochRollbackReasons.includes("EXACTNESS_NOT_VERIFIED"),
    ex ? `${ex.probeId} epoch=${ex.faultEpoch} outcome=${String(ex.injectedEpochOutcome)} reasons=${ex.injectedEpochRollbackReasons.join(",")} digestPreserved=${ex.injectedEpochDigestPreserved} recovered=${ex.recoveredAfterFault} committedAfter=${ex.committedEpochsAfterFault} termination=${ex.terminationReason}` : "missing",
  );

  // MS8: budget-overflow and zero-delta stall probes
  const ov = probe("BUDGET_OVERFLOW_REQUEST");
  const st = probe("ZERO_DELTA_STALL_OSCILLATION");
  record(
    "MS8",
    ov !== undefined &&
      st !== undefined &&
      ov.passed &&
      st.passed &&
      ov.injectedEpochOutcome === "REJECTED_BUDGET_OVERFLOW" &&
      ov.injectedEpochSpentUnits === 0 &&
      ov.injectedEpochDigestPreserved &&
      st.injectedEpochOutcome === "ROLLED_BACK_SELF_HEALED" &&
      st.injectedEpochRollbackReasons.includes("ZERO_DELTA_STALL") &&
      st.injectedEpochDigestPreserved &&
      m1.allFaultProbesPassed &&
      m1.faultProbes.length === 4,
    [ov, st]
      .map((p) =>
        p
          ? `${p.probeId} ${p.faultInjection} outcome=${String(p.injectedEpochOutcome)} spent=${p.injectedEpochSpentUnits} digestPreserved=${p.injectedEpochDigestPreserved} epochs=${p.epochsRun} budget=${p.spentBudgetUnits}/${p.totalBudgetUnits} stalled=[${p.stalledClasses.join(",")}] termination=${p.terminationReason}`
          : "missing",
      )
      .join(" | ") + ` allFaultProbesPassed=${m1.allFaultProbesPassed}`,
  );

  // MS9: honesty boundaries and banned terms
  const hp = m1.honestyPosture;
  const honestyOk =
    hp.substrateStatus === "CPU_LIVE" &&
    hp.gpuTpuStatus === "NOT_AVAILABLE" &&
    hp.virtualSiliconMode === "SIMULATION_ONLY" &&
    hp.evidenceOnly === true &&
    hp.canOverrideCpuGate === false &&
    hp.customerSavingsStatus === "UNMEASURED_UNTIL_CUSTOMER_RUN" &&
    hp.claimedAchievedSavings === false &&
    hp.physicalBoardStatus === "needs real board" &&
    m1.virtualSiliconEvidence.mode === "SIMULATION_ONLY" &&
    m1.virtualSiliconEvidence.evidenceOnly === true &&
    m1.virtualSiliconEvidence.canOverrideCpuGate === false &&
    m1.honestyFooter === M271_HONESTY_FOOTER;
  const bannedPatterns: readonly [string, RegExp][] = [
    ["banned-word-1", new RegExp("\\b" + "lay" + "er\\b", "i")],
    ["banned-word-2", new RegExp("diag" + "nos", "i")],
    ["banned-word-3", new RegExp("\\b" + "pati" + "ents?\\b", "i")],
    ["ts-any", /(?:[:<]\s*any\b|\bas\s+any\b|\bany\[\])/],
    ["protected-path", new RegExp("r" + "oe|mis" + "diag|global-" + "snapshot|/" + "glob" + "al/", "i")],
  ];
  const hits: string[] = [];
  for (const rel of NEW_FILES) {
    const content = fs.readFileSync(path.join(repoRoot, rel), "utf8");
    for (const [label, re] of bannedPatterns) {
      if (re.test(content)) hits.push(`${rel}:${label}`);
    }
  }
  record("MS9", honestyOk && hits.length === 0, `honesty boundaries and footer verified=${honestyOk}; banned-term, any and protected-path hits=${hits.length}${hits.length ? " (" + hits.join(", ") + ")" : ""}`);

  // MS10: deterministic manifest digest and additive-only status
  const statusOut = execSync("git status --porcelain -uall", { cwd: repoRoot, encoding: "utf8" });
  const allowed = new Set([...NEW_FILES, "tsconfig.tsbuildinfo"]);
  const unexpected = statusOut
    .split("\n")
    .filter((l) => l.trim().length > 0)
    .map((l) => l.slice(3).trim())
    .filter((p) => !allowed.has(p) && !p.startsWith("reports/"));
  const deterministic =
    sha64.test(m1.controllerManifestSha256) &&
    m1.controllerManifestSha256 === m2.controllerManifestSha256 &&
    verifyControllerManifestSeal(m1) &&
    verifyControllerManifestSeal(m2);
  record(
    "MS10",
    deterministic && unexpected.length === 0,
    `deterministic=${deterministic} controllerManifestSha256=${m1.controllerManifestSha256} unexpectedPaths=${unexpected.length}${unexpected.length ? " (" + unexpected.join(", ") + ")" : ""}`,
  );

  const passed = results.filter((r) => r.passed).length;
  console.log(`\nM271 Verification Summary: ${passed}/${results.length} PASS`);
  console.log(`controllerManifestSha256=${m1.controllerManifestSha256}`);
  if (passed !== results.length) process.exit(1);
}

try {
  main();
} catch (err) {
  console.error("M271 check script failed:", err);
  process.exit(1);
}
