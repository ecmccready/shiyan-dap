/**
 * M268 Verification Suite (SA1-SA10):
 * Recursive Self-Advancement & Constraint-Independence Engine.
 */

import fs from "node:fs";
import path from "node:path";
import { execSync } from "node:child_process";
import {
  EXTERNAL_CONSTRAINTS,
  LOCAL_ADVANCEABLE_FRONTIER,
  M268_CORE_COMMERCIAL_METRIC,
  M268_HONESTY_FOOTER,
  computeSystemBlocked,
  createInitialSelfAdvancementState,
  executeSelfAdvancementStep,
  runRecursiveSelfAdvancementEvaluation,
  verifySelfAdvancementManifestSeal,
  verifySelfAdvancementStateSeal,
} from "../src/lib/self-advancement/recursive-self-advancement";
import { WORKLOAD_CLASSES } from "../src/lib/production-execution/recursive-cost-harness";

interface CheckResult {
  readonly id: string;
  readonly passed: boolean;
  readonly detail: string;
}

const results: CheckResult[] = [];

function record(id: string, passed: boolean, detail: string): void {
  results.push({ id, passed, detail });
  const tag = passed ? "PASS" : "FAIL";
  console.log(`[${tag}] ${id}: ${detail}`);
}

const NEW_FILES = [
  "src/lib/self-advancement/recursive-self-advancement.ts",
  "scripts/check-m268-recursive-self-advancement.ts",
];

const EXPECTED_FOOTER =
  'CPU is the sole live customer execution substrate · GPU/TPU NOT_AVAILABLE · Virtual Silicon SIMULATION_ONLY · 4D-SCP STUB_ONLY · Physical chip NOT_ESTABLISHED · Acquisition gate LOCKED (0 of 5) · Physical board remains "needs real board".';

function main(): void {
  const repoRoot = process.cwd();
  const sha64 = /^[0-9a-f]{64}$/;

  const m1 = runRecursiveSelfAdvancementEvaluation();
  const m2 = runRecursiveSelfAdvancementEvaluation();

  // SA1: external constraints stay honestly unavailable; blocked objective != blocked system
  const expectedConstraints: Record<string, string> = {
    customer_live_workload: "UNMEASURED_UNTIL_CUSTOMER_RUN",
    physical_board_4d_scp: "NEEDS_REAL_BOARD_STUB_ONLY",
    gpu_tpu_substrate: "GPU_TPU_NOT_AVAILABLE",
  };
  const sa1Pass =
    m1.externalConstraints.length === 3 &&
    Object.entries(expectedConstraints).every(([id, rule]) =>
      m1.externalConstraints.some(
        (c) =>
          c.constraintId === id &&
          c.status === "UNAVAILABLE_EXTERNAL_CONSTRAINT" &&
          c.blocksSystemProgress === false &&
          c.localGateRule === rule,
      ),
    ) &&
    m1.constraintSummary.blockedObjectivesCount === 3 &&
    m1.constraintSummary.systemBlocked === false &&
    computeSystemBlocked() === false &&
    EXTERNAL_CONSTRAINTS.length === 3;
  record(
    "SA1",
    sa1Pass,
    `externalConstraints=${m1.externalConstraints.map((c) => c.constraintId + ":" + c.status).join(", ")}, blockedObjectives=${m1.constraintSummary.blockedObjectivesCount}, systemBlocked=${m1.constraintSummary.systemBlocked}`,
  );

  // SA2: verified trajectory S_0 -> S_4 across all 4 classes
  const traj = m1.trajectory;
  const digests = traj.map((t) => t.state.stateDigestSha256);
  const sa2Pass =
    traj.length === 5 &&
    traj.every((t, i) => t.label === `S_${i}`) &&
    m1.steps.length === 4 &&
    m1.steps.every(
      (s, i) =>
        s.classId === WORKLOAD_CLASSES[i] &&
        s.stepDecision === "STATE_ADVANCED_VERIFIED" &&
        s.exactnessVerified === true &&
        s.monotoneGatePassed === true &&
        s.deltaJ > 0 &&
        s.vcGainRatio > 1 &&
        s.previousStateDigestSha256 === traj[i].state.stateDigestSha256 &&
        s.nextStateDigestSha256 === traj[i + 1].state.stateDigestSha256,
    ) &&
    new Set(digests).size === 5 &&
    digests.every((d) => sha64.test(d)) &&
    traj.every((t) => verifySelfAdvancementStateSeal(t.state)) &&
    m1.finalState.stateDigestSha256 === traj[4].state.stateDigestSha256;
  record(
    "SA2",
    sa2Pass,
    m1.steps
      .map((s) => `${s.classId}: dJ=${s.deltaJ}, vcGain=${s.vcGainRatio}, ${s.stepDecision}`)
      .join(" | ") + `; distinctDigests=${new Set(digests).size}/5`,
  );

  // SA3: cumulative verified state grows monotonically
  let sa3Pass = true;
  for (let i = 1; i < traj.length; i++) {
    const p = traj[i - 1].state;
    const n = traj[i].state;
    if (
      n.verifiedCapabilitiesCount !== p.verifiedCapabilitiesCount + 1 ||
      !(n.cumulativeVerifiedDeltaJ > p.cumulativeVerifiedDeltaJ) ||
      !(n.cumulativeVerifiedVcGainSum > p.cumulativeVerifiedVcGainSum)
    ) {
      sa3Pass = false;
    }
  }
  sa3Pass = sa3Pass && m1.summary.strictlyMonotoneStateGrowth && m1.finalState.verifiedCapabilitiesCount === 4;
  record(
    "SA3",
    sa3Pass,
    `capabilities=${traj.map((t) => t.state.verifiedCapabilitiesCount).join("->")}, cumulativeDeltaJ=${traj.map((t) => t.state.cumulativeVerifiedDeltaJ).join("->")}`,
  );

  // SA4: fault probes fail closed and preserve state exactly
  const expectedFaults = ["EXACTNESS_FAULT", "MONOTONE_REGRESSION", "EXTERNAL_CONSTRAINT_BYPASS"];
  const sa4Pass =
    m1.faultProbes.length === 3 &&
    expectedFaults.every((f) =>
      m1.faultProbes.some(
        (p) =>
          p.faultInjection === f &&
          p.stepDecision === "STEP_REJECTED_STATE_PRESERVED" &&
          p.nextStateDigestSha256 === p.previousStateDigestSha256 &&
          p.nextStateDigestSha256 === m1.finalState.stateDigestSha256 &&
          p.rejectionReasons.length > 0,
      ),
    ) &&
    m1.summary.allFaultProbesRejectedAndPreserved;
  // Direct step-level probe from S_0 as well
  const s0 = createInitialSelfAdvancementState();
  const directBypass = executeSelfAdvancementStep(s0, "matrix-mult", "EXTERNAL_CONSTRAINT_BYPASS");
  const directExact = executeSelfAdvancementStep(s0, "matrix-mult", "EXACTNESS_FAULT");
  const directMono = executeSelfAdvancementStep(s0, "memory-hierarchy", "MONOTONE_REGRESSION");
  const directUnknown = executeSelfAdvancementStep(s0, "not-a-class");
  const directPass = [directBypass, directExact, directMono, directUnknown].every(
    (r) =>
      r.step.stepDecision === "STEP_REJECTED_STATE_PRESERVED" &&
      r.nextState.stateDigestSha256 === s0.stateDigestSha256 &&
      r.nextState === s0,
  );
  record(
    "SA4",
    sa4Pass && directPass,
    m1.faultProbes
      .map((p) => `${p.faultInjection}:${p.stepDecision}[${p.rejectionReasons.join("+")}]`)
      .join(" | ") + `; directFromS0=${directPass}`,
  );

  // SA5: local frontier distinguishes CPU_LIVE vs SIMULATION_ONLY
  const vs = LOCAL_ADVANCEABLE_FRONTIER.find((f) => f.frontierId === "virtual_silicon_calibration");
  const cpuFrontiers = LOCAL_ADVANCEABLE_FRONTIER.filter((f) => f.substrate === "CPU_LIVE");
  const sa5Pass =
    LOCAL_ADVANCEABLE_FRONTIER.length === 3 &&
    LOCAL_ADVANCEABLE_FRONTIER.some(
      (f) => f.frontierId === "cpu_live_recursive_optimization" && f.substrate === "CPU_LIVE",
    ) &&
    LOCAL_ADVANCEABLE_FRONTIER.some(
      (f) => f.frontierId === "cross_workbench_artifact_reuse" && f.substrate === "CPU_LIVE",
    ) &&
    vs !== undefined &&
    vs.substrate === "SIMULATION_ONLY" &&
    vs.evidenceOnly === true &&
    vs.canOverrideCpuGate === false &&
    cpuFrontiers.every((f) => f.canOverrideCpuGate === false) &&
    LOCAL_ADVANCEABLE_FRONTIER.every((f) => f.advanceable === true);
  record(
    "SA5",
    sa5Pass,
    LOCAL_ADVANCEABLE_FRONTIER.map((f) => `${f.frontierId}=${f.substrate}(evidenceOnly=${f.evidenceOnly})`).join(", "),
  );

  // SA6: real live CPU execution, excluded from seal, deterministic across two runs
  const sa6Pass =
    m1.liveCpuSummaryMs.totalMs > 0 &&
    m2.liveCpuSummaryMs.totalMs > 0 &&
    m1.liveCpuSummaryMs.cpuEvaluations > 0 &&
    m1.liveCpuSummaryMs.includedInDigest === false &&
    m1.advancementManifestSha256 === m2.advancementManifestSha256 &&
    verifySelfAdvancementManifestSeal(m1) &&
    verifySelfAdvancementManifestSeal(m2);
  record(
    "SA6",
    sa6Pass,
    `liveCpuMs=(${m1.liveCpuSummaryMs.totalMs}, ${m2.liveCpuSummaryMs.totalMs}), cpuEvaluations=${m1.liveCpuSummaryMs.cpuEvaluations}, sealsValid=${verifySelfAdvancementManifestSeal(m1) && verifySelfAdvancementManifestSeal(m2)}, deterministic=${m1.advancementManifestSha256 === m2.advancementManifestSha256}`,
  );

  // SA7: reproducibility across two fresh calls
  const m3 = runRecursiveSelfAdvancementEvaluation();
  const sa7Pass =
    sha64.test(m3.advancementManifestSha256) &&
    m3.advancementManifestSha256 === m1.advancementManifestSha256 &&
    m3.finalState.stateDigestSha256 === m1.finalState.stateDigestSha256 &&
    m1.upstream.m263BaselineManifestSealValid === true;
  record(
    "SA7",
    sa7Pass,
    `advancementManifestSha256=${m1.advancementManifestSha256} vs fresh ${m3.advancementManifestSha256}; m253=${m1.upstream.m253HarnessManifestSha256.slice(0, 12)}..., m263=${m1.upstream.m263BaselineManifestSha256.slice(0, 12)}...`,
  );

  // SA8: honesty boundaries
  const cp = m1.commercialPosture;
  const ve = m1.virtualSiliconEvidence;
  const sa8Pass =
    m1.milestone === "M268" &&
    m1.substrate === "CPU_LIVE" &&
    ve.mode === "SIMULATION_ONLY" &&
    ve.evidenceOnly === true &&
    ve.canOverrideCpuGate === false &&
    cp.claimedAchievedSavings === false &&
    cp.customerSavingsStatus === "UNMEASURED_UNTIL_CUSTOMER_RUN" &&
    cp.acquisitionGate === "LOCKED (0 of 5)" &&
    cp.substrate === "CPU_LIVE" &&
    cp.coreMetric === "Verified useful outcomes / Total compute cost" &&
    M268_CORE_COMMERCIAL_METRIC === "Verified useful outcomes / Total compute cost" &&
    m1.canonicalAnchors.archiveRootDigest.startsWith("33a3efb3") &&
    m1.canonicalAnchors.portableModelRefDigest.startsWith("8cd9f51c") &&
    m1.honestyFooter === EXPECTED_FOOTER &&
    M268_HONESTY_FOOTER === EXPECTED_FOOTER;
  record("SA8", sa8Pass, "honesty boundaries, canonical anchors and verbatim honesty footer verified");

  // SA9: banned-term and TypeScript any check
  const bannedPatterns: readonly [string, RegExp][] = [
    ["banned-word-1", new RegExp("\\b" + "lay" + "er\\b", "i")],
    ["banned-word-2", new RegExp("diag" + "nos", "i")],
    ["banned-word-3", new RegExp("\\b" + "pati" + "ents?\\b", "i")],
    ["ts-any", /(?:[:<]\s*any\b|\bas\s+any\b|\bany\[\])/],
  ];
  const hits: string[] = [];
  for (const rel of NEW_FILES) {
    const content = fs.readFileSync(path.join(repoRoot, rel), "utf8");
    for (const [label, re] of bannedPatterns) {
      if (re.test(content)) hits.push(`${rel}:${label}`);
    }
    if (new RegExp("misdiag" + "nos", "i").test(rel) || rel.includes("roe") || rel.includes("global-snapshot") || rel.includes("/global/")) hits.push(`${rel}:protected-path`);
  }
  record("SA9", hits.length === 0, `banned-term & any hits=${hits.length}${hits.length ? " (" + hits.join(", ") + ")" : ""}`);

  // SA10: zero frozen-path or existing-file modification
  const statusOut = execSync("git status --porcelain -uall", { cwd: repoRoot, encoding: "utf8" });
  const allowed = new Set(NEW_FILES);
  const unexpected: string[] = [];
  for (const line of statusOut.split("\n").filter((l) => l.trim().length > 0)) {
    const p = line.slice(3).trim();
    const code = line.slice(0, 2);
    if (!allowed.has(p) || code.trim() !== "??" && code.trim() !== "A") unexpected.push(line.trim());
  }
  const diffExisting = execSync("git diff --name-only HEAD", { cwd: repoRoot, encoding: "utf8" }).trim();
  record(
    "SA10",
    unexpected.length === 0 && diffExisting.length === 0,
    `unexpected paths=${unexpected.length}${unexpected.length ? " (" + unexpected.join(", ") + ")" : ""}; modified existing=${diffExisting.length === 0 ? 0 : diffExisting}`,
  );

  const passedCount = results.filter((r) => r.passed).length;
  console.log(`\nM268 Verification Summary: ${passedCount}/${results.length} PASS`);
  console.log(`advancementManifestSha256=${m1.advancementManifestSha256}`);
  console.log(
    "trajectory: " +
      traj
        .map(
          (t) =>
            `${t.label}{caps=${t.state.verifiedCapabilitiesCount}, cumDeltaJ=${t.state.cumulativeVerifiedDeltaJ}, cumVcGain=${t.state.cumulativeVerifiedVcGainSum}, digest=${t.state.stateDigestSha256.slice(0, 12)}}`,
        )
        .join(" -> "),
  );
  if (passedCount !== results.length) process.exit(1);
}

try {
  main();
} catch (err) {
  console.error("M268 check script failed:", err);
  process.exit(1);
}
