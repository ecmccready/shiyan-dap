import { readFileSync } from "node:fs";
import path from "node:path";
import {
  buildResultsProtocolSnapshot,
  RESULTS_PROTOCOL_CLASS_ORDER,
  type ResultEvidenceClass,
} from "../src/lib/autonomous-heterogeneous-compute/m679-results-protocol";
import { buildLlmInferenceAdvantageView } from "../src/lib/autonomous-heterogeneous-compute/m663-llm-inference-payload";
import { buildMeasuredAdvantageView } from "../src/lib/autonomous-heterogeneous-compute/m658-measured-advantage-payload";
import { buildMeasuredKernelSearchView } from "../src/lib/autonomous-heterogeneous-compute/m669-kernel-search-payload";
import v03Fixture from "../fixtures/capability/adaptive-compute-v03.json";

const ROOT = process.cwd();
let failures = 0;

function assertCheck(name: string, cond: boolean, detail?: string): void {
  if (!cond) {
    failures += 1;
    console.error(`FAIL [${name}]: ${detail ?? "assertion failed"}`);
  } else {
    console.log(`PASS [${name}]`);
  }
}

const snapshot = buildResultsProtocolSnapshot(ROOT);
const allowedClasses = new Set<ResultEvidenceClass>(RESULTS_PROTOCOL_CLASS_ORDER);

assertCheck("snapshot milestone is M679", snapshot.milestone === "M679");
assertCheck("substrate is CPU_LIVE", snapshot.substrate === "CPU_LIVE");
assertCheck("gpuTpuStatus is NOT_AVAILABLE", snapshot.gpuTpuStatus === "NOT_AVAILABLE");
assertCheck("virtualSiliconStatus is SIMULATION_ONLY", snapshot.virtualSiliconStatus === "SIMULATION_ONLY");
assertCheck("customerSavingsStatus is UNMEASURED_UNTIL_CUSTOMER_RUN", snapshot.customerSavingsStatus === "UNMEASURED_UNTIL_CUSTOMER_RUN");
assertCheck("physicalBoardStatus is needs real board", snapshot.physicalBoardStatus === "needs real board");

const seenIds = new Set<string>();
for (const entry of snapshot.entries) {
  assertCheck(`unique id ${entry.id}`, !seenIds.has(entry.id));
  seenIds.add(entry.id);
  assertCheck(`valid class ${entry.id}`, allowedClasses.has(entry.evidenceClass));
  assertCheck(
    `required fields populated ${entry.id}`,
    entry.title.trim().length > 0 &&
      entry.plainLanguageSummary.trim().length > 0 &&
      entry.comparedWith.trim().length > 0 &&
      entry.host.trim().length > 0 &&
      entry.sampleBasis.trim().length > 0 &&
      entry.fullCostNote.trim().length > 0 &&
      entry.receiptOrSourcePath.trim().length > 0 &&
      entry.customerConclusion.trim().length > 0 &&
      entry.auditReason.trim().length > 0
  );
  if (entry.evidenceClass === "measured_win" && entry.baselineStrength === "naive") {
    assertCheck(
      `naive baseline disclosed in summary (${entry.id})`,
      /naive/i.test(entry.plainLanguageSummary),
      entry.plainLanguageSummary
    );
  }
  if (entry.evidenceClass === "measured_win" && entry.baselineStrength === "defaults") {
    assertCheck(
      `defaults baseline disclosed in summary (${entry.id})`,
      /default/i.test(entry.plainLanguageSummary),
      entry.plainLanguageSummary
    );
  }
}

function byId(id: string) {
  const found = snapshot.entries.find((e) => e.id === id);
  if (!found) throw new Error(`Missing entry ${id}`);
  return found;
}

// Verify exact derivation against committed receipts and fixtures (fail on mismatch)
const llm = buildLlmInferenceAdvantageView();
const defaultsArm = llm.test1.find((r) => r.arm === "DEFAULTS_REPORT_ONLY")!;
const shiyanArm = llm.test1.find((r) => r.arm === "SHIYAN_CHIP_OFF")!;
const expertArm = llm.test1.find((r) => r.arm === "EXPERT_TUNED")!;
const m660Win = byId("m660-llm-memory-vs-defaults");
assertCheck(
  "M660 memory figures match committed receipt",
  m660Win.keyMetrics.defaultsPeakRssKb === defaultsArm.peakRssKb &&
    m660Win.keyMetrics.shiyanPeakRssKb === shiyanArm.peakRssKb &&
    m660Win.keyMetrics.expertPeakRssKb === expertArm.peakRssKb &&
    m660Win.keyMetrics.receiptSha256 === llm.receiptSha256
);

const m655 = buildMeasuredAdvantageView();
const m655Entry = byId("m655-m659-cpu-measured-and-memory");
assertCheck(
  "M655 figures match committed receipt",
  m655Entry.evidenceClass === "measured_no_win" &&
    m655Entry.keyMetrics.workloadsEvaluated === m655.heldOut.length &&
    m655Entry.keyMetrics.memoryConclusion === m655.memoryConclusion &&
    m655Entry.keyMetrics.receiptSha256 === m655.cpuReceiptSha256
);

const m668 = buildMeasuredKernelSearchView(ROOT);
const m668Entry = byId("m668-heldout-kernel-search");
assertCheck(
  "M668 figures match committed receipt",
  m668Entry.evidenceClass === "measured_no_win" &&
    m668Entry.keyMetrics.workloadsEvaluated === m668.workloadsEvaluated &&
    m668Entry.keyMetrics.evolutionaryPromotedCount === m668.evolutionaryPromotedCount &&
    m668Entry.keyMetrics.receiptSha256 === m668.receiptSha256
);

const m488Raw = JSON.parse(
  readFileSync(
    path.join(ROOT, "src/lib/m488-best-baseline-rerun/receipts/m488-best-baseline-rerun-receipt.json"),
    "utf8"
  )
) as { survivingWinCount: number; nonWinsRetained: string[]; receiptSha256: string };
const m488Entry = byId("m488-best-baseline-rerun");
assertCheck(
  "M488 rerun figures match committed receipt",
  m488Entry.evidenceClass === "measured_no_win" &&
    m488Entry.keyMetrics.survivingWinCount === m488Raw.survivingWinCount &&
    m488Entry.keyMetrics.totalWorkloads === m488Raw.nonWinsRetained.length &&
    m488Entry.keyMetrics.receiptSha256 === m488Raw.receiptSha256
);

const v03Entry = byId("scp4d-v03-adaptive-selector");
assertCheck(
  "4D-SCP v0.3 classed as simulated and matches fixture",
  v03Entry.evidenceClass === "simulated" &&
    v03Entry.keyMetrics.improvementUs === v03Fixture.suite.improvement_us_6 &&
    v03Entry.keyMetrics.taskCount === v03Fixture.cells.length
);

// Verify modeled classifications for M595, M596, M610, M627, M629, M631, M641, M645-M651
for (const modeledId of [
  "m595-cross-domain-memory-transfer",
  "m596-autonomous-strategy-discovery",
  "m610-l3-l2-meta-learning",
  "m627-durable-experience-amortization",
  "m629-autonomous-agent-runtime-loop",
  "m631-independent-benchmark-suite",
  "m641-full-system-economics",
  "m645-m646-m650-m651-core-models",
]) {
  assertCheck(`${modeledId} classed as modeled`, byId(modeledId).evidenceClass === "modeled");
}

// Verify M670 is classed measured_no_win, inconclusive overall, as stated from pull request #690
const m670Entry = byId("m670-fair-llm-tuning");
assertCheck(
  "M670 is measured_no_win, inconclusive overall, stated from PR #690",
  m670Entry.evidenceClass === "measured_no_win" &&
    m670Entry.keyMetrics.status === "INCONCLUSIVE" &&
    m670Entry.keyMetrics.statedFromPullRequest === 690 &&
    m670Entry.plainLanguageSummary.includes("8 of 12") &&
    m670Entry.plainLanguageSummary.includes("pull request #690") &&
    !/\b1[0-6](\.\d+)?%/.test(m670Entry.plainLanguageSummary)
);

// Verify withdrawn figures never appear
const serialized = JSON.stringify(snapshot);
assertCheck(
  "withdrawn figures absent from protocol",
  !/10%\s+cheaper|220-run|220\s+runs/i.test(serialized)
);

// Verify VerifiedComputeWin.tsx is titled and classed as simulated
const vcwSource = readFileSync(
  path.join(ROOT, "src/components/capability/VerifiedComputeWin.tsx"),
  "utf8"
);
assertCheck(
  "VerifiedComputeWin titled and classed as simulated",
  vcwSource.includes('data-evidence-class="simulated"') &&
    /Simulated adaptive selector result/i.test(vcwSource) &&
    !vcwSource.includes(">Verified compute win<")
);

// Banned-term scan on new/modified M679 files
for (const rel of [
  "src/lib/autonomous-heterogeneous-compute/m679-results-protocol.ts",
  "src/components/capability/VerifiedComputeWin.tsx",
]) {
  const txt = readFileSync(path.join(ROOT, rel), "utf8");
  assertCheck(`no banned word 'layer' in ${rel}`, !/\blayer\b/i.test(txt));
  assertCheck(`no banned 'diagnos' in ${rel}`, !/diagnos/i.test(txt));
  assertCheck(`no banned 'patient' in ${rel}`, !/\bpatients?\b/i.test(txt));
  assertCheck(`no TypeScript 'any' in ${rel}`, !/:\s*any\b|as\s+any\b|<any>/.test(txt));
}

if (failures > 0) {
  console.error(`M679 results protocol check FAILED with ${failures} failure(s).`);
  process.exit(1);
}
console.log(`M679 results protocol check PASSED (${snapshot.entries.length} entries verified).`);
