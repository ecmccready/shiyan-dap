/**
 * M265 verification suite (HC1-HC10): Heterogeneous Allocation & Composition Optimizer.
 */
import assert from "node:assert/strict";
import { execSync } from "node:child_process";
import { readFileSync } from "node:fs";
import path from "node:path";
import {
  allocateHeterogeneousPortfolio,
  evaluateHeterogeneousClassComposition,
  runHeterogeneousCompositionEvaluation,
  verifyCompositionManifestSeal,
} from "../src/lib/virtual-competitiveness/heterogeneous-composition";

const ROOT = process.cwd();

const EXPECTED_HONESTY_FOOTER =
  'CPU is the sole live customer execution substrate · GPU/TPU NOT_AVAILABLE · Virtual Silicon SIMULATION_ONLY · 4D-SCP STUB_ONLY · Physical chip NOT_ESTABLISHED · Acquisition gate LOCKED (0 of 5) · Physical board remains "needs real board".';

const EXPECTED_CLASSES = ["matrix-mult", "memory-hierarchy", "interconnect-network", "llm-inference-runtime"];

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

const NEW_FILES = [
  "src/lib/virtual-competitiveness/heterogeneous-composition.ts",
  "scripts/check-m265-heterogeneous-composition.ts",
];

const HEX64 = /^[0-9a-f]{64}$/;

function run(): void {
  const m1 = runHeterogeneousCompositionEvaluation();
  const m2 = runHeterogeneousCompositionEvaluation();

  // HC1
  const full = m1.fullBudgetPortfolio;
  assert.equal(full.status, "ALLOCATED", "HC1: status");
  assert.equal(full.totalBudgetUnits, 250000, "HC1: budget");
  assert.equal(full.entries.length, 4, "HC1: 4 entries");
  assert.deepEqual([...full.entries.map((e) => e.classId)].sort(), [...EXPECTED_CLASSES].sort(), "HC1: classes");
  for (const e of full.entries) {
    assert.equal(e.admissionStatus, "ADMITTED_COMPOSED", "HC1: admitted " + e.classId);
    assert.equal(e.decision, "ACCEPTED_COMPOSED", "HC1: composed " + e.classId);
    assert.equal(e.exactnessVerified, true, "HC1: exact " + e.classId);
    assert.ok(e.composedVC >= e.baselineVC, "HC1: composedVC >= baselineVC " + e.classId);
    assert.notEqual(e.selectedProfile, "BASELINE_UNCOMPOSED", "HC1: composed profile " + e.classId);
  }
  assert.equal(full.admittedCount, 4, "HC1: admittedCount");
  assert.equal(full.deferredCount, 0, "HC1: deferredCount");
  assert.ok(full.totalSpentUnits <= 250000, "HC1: spent <= budget");
  assert.equal(full.budgetOverrun, false, "HC1: no overrun");
  console.log("HC1 PASS: full-budget portfolio admitted 4/4 ADMITTED_COMPOSED, exact, composedVC >= baselineVC, spent=" + full.totalSpentUnits + " <= 250000");

  // HC2
  assert.ok(full.portfolioVcGainRatio > 1, "HC2: portfolioVcGainRatio > 1");
  for (const sel of m1.classSelections) {
    assert.equal(sel.decision, "ACCEPTED_COMPOSED", "HC2: decision " + sel.classId);
    assert.ok(sel.activeJ <= sel.baselineJ, "HC2: J_{t+1} <= J_t " + sel.classId);
    assert.ok(sel.activeVC >= sel.baselineVC, "HC2: VC_{t+1} >= VC_t " + sel.classId);
    assert.equal(sel.monotoneCostHeld, true, "HC2: monotoneCostHeld");
    assert.equal(sel.monotoneVcHeld, true, "HC2: monotoneVcHeld");
    const chosen = sel.profiles.find((p) => p.selected);
    assert.ok(chosen, "HC2: chosen profile");
    assert.equal(chosen.profileId, sel.activeProfile, "HC2: chosen matches active");
    const bestPassingVc = Math.max(...sel.profiles.filter((p) => p.passesAcceptanceGate).map((p) => p.vc));
    assert.equal(chosen.vc, bestPassingVc, "HC2: highest-VC passing profile " + sel.classId);
  }
  for (const e of full.entries) assert.ok(e.composedJ <= e.baselineJ, "HC2: portfolio monotone " + e.classId);
  assert.equal(full.allAdmittedMonotone, true, "HC2: allAdmittedMonotone");
  console.log("HC2 PASS: portfolioVcGainRatio=" + full.portfolioVcGainRatio + " > 1; monotone J_{t+1} <= J_t and VC_{t+1} >= VC_t on 4/4 classes; highest-VC passing profile selected");

  // HC3
  const tight = m1.tightBudgetPortfolio;
  assert.equal(tight.status, "ALLOCATED", "HC3: status");
  assert.equal(tight.totalBudgetUnits, 100000, "HC3: budget");
  assert.ok(tight.admittedCount >= 1 && tight.admittedCount < 4, "HC3: subset admitted");
  assert.ok(tight.deferredCount >= 1, "HC3: some deferred");
  const admittedRanks = tight.entries.filter((e) => e.admissionStatus === "ADMITTED_COMPOSED").map((e) => e.rank);
  const deferredRanks = tight.entries.filter((e) => e.admissionStatus === "DEFERRED_BUDGET_CAP").map((e) => e.rank);
  assert.ok(Math.max(...admittedRanks) < Math.min(...deferredRanks), "HC3: admitted are the highest-VC-density prefix");
  for (let i = 1; i < tight.entries.length; i++) {
    assert.ok(tight.entries[i - 1].priorityVcGainRatio >= tight.entries[i].priorityVcGainRatio, "HC3: ranking order");
  }
  for (const e of tight.entries) {
    if (e.admissionStatus === "DEFERRED_BUDGET_CAP") {
      assert.equal(e.chargedUnits, 0, "HC3: deferred not charged");
      assert.ok(e.spentBeforeUnits + e.composedJ > 100000, "HC3: deferral justified by budget " + e.classId);
    } else {
      assert.ok(e.spentBeforeUnits + e.composedJ <= 100000, "HC3: admission within budget " + e.classId);
    }
  }
  assert.ok(tight.totalSpentUnits <= 100000, "HC3: spent <= 100000");
  assert.equal(tight.budgetOverrun, false, "HC3: no overrun");
  console.log("HC3 PASS: tight budget admitted [" + tight.entries.filter((e) => e.admissionStatus === "ADMITTED_COMPOSED").map((e) => e.classId).join(", ") + "], deferred [" + tight.entries.filter((e) => e.admissionStatus === "DEFERRED_BUDGET_CAP").map((e) => e.classId).join(", ") + "], spent=" + tight.totalSpentUnits + " <= 100000");

  // HC4
  assert.equal(m1.faultRollbackProbes.length, 3, "HC4: 3 probes");
  assert.deepEqual(m1.faultRollbackProbes.map((p) => p.faultInjection), ["EXACTNESS_FAULT", "COST_REGRESSION", "BUDGET_EXCEEDED"], "HC4: faults");
  for (const p of m1.faultRollbackProbes) {
    assert.equal(p.decision, "ROLLED_BACK_TO_BASELINE", "HC4: decision " + p.faultInjection);
    assert.equal(p.activeProfile, "BASELINE_UNCOMPOSED", "HC4: activeProfile " + p.faultInjection);
    assert.equal(p.failClosed, true, "HC4: failClosed " + p.faultInjection);
  }
  assert.equal(m1.allFaultProbesRolledBack, true, "HC4: allFaultProbesRolledBack");
  for (const c of ["matrix-mult", "memory-hierarchy", "interconnect-network", "llm-inference-runtime"] as const) {
    for (const f of ["EXACTNESS_FAULT", "COST_REGRESSION", "BUDGET_EXCEEDED"] as const) {
      const r = evaluateHeterogeneousClassComposition(c, 250000, f);
      assert.equal(r.decision, "ROLLED_BACK_TO_BASELINE", "HC4: direct " + c + " " + f);
      assert.equal(r.activeProfile, "BASELINE_UNCOMPOSED", "HC4: direct profile " + c + " " + f);
    }
  }
  console.log("HC4 PASS: EXACTNESS_FAULT, COST_REGRESSION, BUDGET_EXCEEDED all ROLLED_BACK_TO_BASELINE / BASELINE_UNCOMPOSED (all 4 classes x 3 faults)");

  // HC5
  for (const bad of [0, -1, -250000, Number.NaN, Number.POSITIVE_INFINITY, Number.NEGATIVE_INFINITY]) {
    const p = allocateHeterogeneousPortfolio(bad);
    assert.equal(p.status, "REJECTED_INVALID_BUDGET", "HC5: status " + String(bad));
    assert.equal(p.failClosed, true, "HC5: failClosed " + String(bad));
    assert.equal(p.admittedCount, 0, "HC5: admitted 0");
    assert.equal(p.totalSpentUnits, 0, "HC5: spent 0");
  }
  assert.equal(m1.allInvalidBudgetsRejected, true, "HC5: manifest invalid probes");
  console.log("HC5 PASS: invalid / non-positive portfolio budgets (0, -1, -250000, NaN, +/-Infinity) rejected fail closed");

  // HC6
  assert.ok(m1.liveCpuSummaryMs.totalMs > 0, "HC6: live totalMs > 0");
  assert.ok(m1.liveCpuSummaryMs.m253LiveMs > 0, "HC6: m253 live ms > 0");
  assert.equal(m1.liveCpuSummaryMs.includedInDigest, false, "HC6: excluded flag");
  assert.equal(verifyCompositionManifestSeal(m1), true, "HC6: seal excludes live ms");
  assert.ok(HEX64.test(m1.compositionManifestSha256), "HC6: hash format");
  assert.equal(m1.compositionManifestSha256, m2.compositionManifestSha256, "HC6: deterministic");
  console.log("HC6 PASS: live CPU_LIVE execution totalMs=" + m1.liveCpuSummaryMs.totalMs + " (m253 runs=" + m1.liveCpuSummaryMs.m253Runs + "), excluded from seal, deterministic");

  // HC7
  const m3 = runHeterogeneousCompositionEvaluation();
  assert.equal(m1.compositionManifestSha256, m3.compositionManifestSha256, "HC7: fresh call identical");
  assert.equal(verifyCompositionManifestSeal(m3), true, "HC7: seal");
  console.log("HC7 PASS: reproducible compositionManifestSha256=" + m1.compositionManifestSha256);

  // HC8
  assert.equal(m1.milestone, "M265", "HC8: milestone");
  assert.equal(m1.substrate, "CPU_LIVE", "HC8: substrate");
  assert.equal(m1.virtualSiliconEvidence.mode, "SIMULATION_ONLY", "HC8: VS mode");
  assert.equal(m1.virtualSiliconEvidence.evidenceOnly, true, "HC8: evidenceOnly");
  assert.equal(m1.virtualSiliconEvidence.canOverrideCpuGate, false, "HC8: canOverrideCpuGate");
  assert.equal(m1.commercialPosture.claimedAchievedSavings, false, "HC8: claimedAchievedSavings");
  assert.equal(m1.commercialPosture.customerSavingsStatus, "UNMEASURED_UNTIL_CUSTOMER_RUN", "HC8: savings status");
  assert.equal(m1.commercialPosture.acquisitionGate, "LOCKED (0 of 5)", "HC8: acquisition gate");
  assert.equal(m1.commercialPosture.coreMetric, "Verified useful outcomes / Total compute cost", "HC8: core metric");
  assert.equal(m1.blackwellPosture.fabricatedHardwareNumbers, false, "HC8: fabricated");
  assert.equal(m1.blackwellPosture.measuredBlackwellMetrics, null, "HC8: measured Blackwell");
  assert.equal(m1.blackwellPosture.gpuAvailability, "NOT_AVAILABLE", "HC8: gpu");
  assert.ok(m1.canonicalAnchors.archiveRootDigest.startsWith("33a3efb3"), "HC8: anchor 1");
  assert.ok(m1.canonicalAnchors.portableModelRefDigest.startsWith("8cd9f51c"), "HC8: anchor 2");
  assert.equal(m1.honestyFooter, EXPECTED_HONESTY_FOOTER, "HC8: footer");
  console.log("HC8 PASS: honesty boundaries verified");

  // HC9
  const bannedPatterns = [
    { label: "banned-l", re: new RegExp("\\b" + "la" + "yer" + "\\b", "i") },
    { label: "banned-d", re: new RegExp("diag" + "nos", "i") },
    { label: "banned-p", re: new RegExp("\\b" + "pati" + "ents?" + "\\b", "i") },
    { label: "ts-any-colon", re: new RegExp(":\\s*" + "an" + "y" + "\\b") },
    { label: "ts-any-as", re: new RegExp("\\bas\\s+" + "an" + "y" + "\\b") },
    { label: "ts-any-generic", re: new RegExp("<" + "an" + "y" + ">") },
  ];
  for (const rel of NEW_FILES) {
    const content = readFileSync(path.join(ROOT, rel), "utf8");
    for (const pat of bannedPatterns) {
      assert.equal(pat.re.test(content), false, "HC9: pattern " + pat.label + " matched in " + rel);
    }
  }
  console.log("HC9 PASS: 0 banned terms and 0 TypeScript any usages");

  // HC10
  const statusOut = execSync("git status --porcelain --untracked-files=all", { cwd: ROOT, encoding: "utf8" });
  const changedPaths = statusOut
    .split("\n")
    .filter((l) => l.trim().length > 0)
    .map((l) => l.slice(3).trim());
  for (const p of changedPaths) {
    for (const frozen of FROZEN_PREFIXES) {
      assert.equal(p === frozen || p.startsWith(frozen), false, "HC10: frozen path modified: " + p);
    }
    assert.ok(NEW_FILES.includes(p), "HC10: unexpected change: " + p);
  }
  console.log("HC10 PASS: zero frozen-path or existing-file modifications");

  for (const sel of m1.classSelections) {
    console.log("  " + sel.classId + " baselineJ=" + sel.baselineJ + " active=" + sel.activeProfile + " activeJ=" + sel.activeJ + " vcGainRatio=" + sel.vcGainRatio + " decision=" + sel.decision +
      " profiles=[" + sel.profiles.map((p) => p.profileId + ":" + p.finalJ + "/" + p.vc.toExponential(4)).join(" ") + "]");
  }
  for (const [label, pf] of [["full", full], ["tight", tight]] as const) {
    console.log("  " + label + " budget=" + pf.totalBudgetUnits + " spent=" + pf.totalSpentUnits + " ranking=" + pf.ranking.join(">") + " portfolioVcGainRatio=" + pf.portfolioVcGainRatio);
    for (const e of pf.entries) console.log("    #" + e.rank + " " + e.classId + " prio=" + e.priorityVcGainRatio + " " + e.admissionStatus + " profile=" + e.selectedProfile + " composedJ=" + e.composedJ + " spentAfter=" + e.spentAfterUnits);
  }
  for (const p of m1.faultRollbackProbes) console.log("  fault " + p.faultInjection + " " + p.classId + " -> " + p.decision + " / " + p.activeProfile + " reason=" + p.rollbackReason + " rejectedComposed=" + p.rejectedComposedProfiles);
  console.log("M265 CHECK SUITE: HC1-HC10 10/10 PASS");
}

try {
  run();
} catch (err) {
  console.error("M265 CHECK SUITE FAILED:", err);
  process.exit(1);
}
