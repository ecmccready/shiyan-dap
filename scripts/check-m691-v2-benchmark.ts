/**
 * M691 v2 offline checks: cost arithmetic, controls, protocol freeze, pilot label.
 * Never runs the held-out benchmark.
 */
import { existsSync, readFileSync } from "node:fs";
import path from "node:path";
import {
  breakEvenJobs,
  labelWorkload,
  oneTimeCost,
  pickBestFreeAtHorizon,
  savingPct,
  totalAtJobs,
  type SeparatedCost,
} from "../src/lib/optimization-intelligence-plane/m691-cost";
import { directionalControl, identicalArmsControl } from "../src/lib/optimization-intelligence-plane/m691-controls";
import { M691_V2_PROTOCOL_BODY, M691_V2_PROTOCOL_SHA256, M691_V2_RECEIPT_REL_PATH, M691_PILOT_RECEIPT_REL_PATH } from "../src/lib/optimization-intelligence-plane/m691-v2-protocol";
import { sha256Canonical } from "../src/lib/optimization-intelligence-plane/m686-hash";
import { buildPlaneView } from "../src/lib/optimization-intelligence-plane/m690-view";
import { deriveWorkloads } from "../src/lib/optimization-intelligence-plane/m691-workloads";

let failures = 0;
function check(name: string, cond: boolean, detail = ""): void {
  if (cond) console.log("PASS [" + name + "]");
  else {
    failures += 1;
    console.error("FAIL [" + name + "]" + (detail ? ": " + detail : ""));
  }
}

const cost = (one: number, per: number): SeparatedCost => ({
  searchCoreMs: one, compileCoreMs: 0, lookupCoreMs: 0, simulatorCoreMs: 0, failedCoreMs: 0, discardedCoreMs: 0, verificationCoreMs: 0,
  executionCoreMs: per, executionWallMs: per,
});

check("one-time cost excludes execution", oneTimeCost(cost(50, 10)) === 50);
check("total(1) = one-time + one execution", totalAtJobs(cost(50, 10), 1) === 60);
check("total(100) does not multiply search by 100", totalAtJobs(cost(50, 10), 100) === 1050);
check("total(10000)", totalAtJobs(cost(50, 10), 10000) === 100050);
check("saving percent", savingPct(90, 100) === 10);
check("break-even", breakEvenJobs(cost(80, 8), cost(10, 10)) === 35);
check("break-even never when per-job is not better", breakEvenJobs(cost(10, 12), cost(10, 10)) === "NEVER");

const best1 = pickBestFreeAtHorizon([
  { arm: "DEFAULTS", answerPassed: true, cost: cost(5, 20) },
  { arm: "FREE_PORTFOLIO", answerPassed: true, cost: cost(80, 10) },
], 1);
const best100 = pickBestFreeAtHorizon([
  { arm: "DEFAULTS", answerPassed: true, cost: cost(5, 20) },
  { arm: "FREE_PORTFOLIO", answerPassed: true, cost: cost(80, 10) },
], 100);
check("best free at 1 job can be DEFAULTS", best1?.arm === "DEFAULTS");
check("best free at 100 jobs can be the portfolio", best100?.arm === "FREE_PORTFOLIO");

check("identical arms do not win", identicalArmsControl([1, 2], [1, 2]) === "NO_WIN");
check("better candidate wins control", directionalControl({ candidateAnswerPassed: true, candidateCost: 80, baselineCost: 100, minWinPct: 3 }) === "WIN");
check("slower candidate loses control", directionalControl({ candidateAnswerPassed: true, candidateCost: 120, baselineCost: 100, minWinPct: 3 }) === "LOSS");
check("wrong answer rejected", directionalControl({ candidateAnswerPassed: false, candidateCost: 50, baselineCost: 100, minWinPct: 3 }) === "REJECT_WRONG_ANSWER");

check("confirmation required for win label", labelWorkload({
  aaFailed: false, confirmationVerdict: "NO_CLEAR_DIFFERENCE", confirmationPassed: true, shiyanAnswerFailed: false,
  choseFreeSetup: false, savingPct: 10, noiseFloorPct: 3, disjointIntervals: true, minWinPct: 3,
}) === "MEASURED_NO_WIN");
check("A/A failure is inconclusive", labelWorkload({
  aaFailed: true, confirmationVerdict: "BETTER", confirmationPassed: true, shiyanAnswerFailed: false,
  choseFreeSetup: false, savingPct: 10, noiseFloorPct: 3, disjointIntervals: true, minWinPct: 3,
}) === "INCONCLUSIVE");
check("choosing a free setup is a tie", labelWorkload({
  aaFailed: false, confirmationVerdict: "BETTER", confirmationPassed: true, shiyanAnswerFailed: false,
  choseFreeSetup: true, savingPct: 10, noiseFloorPct: 3, disjointIntervals: true, minWinPct: 3,
}) === "TIE");
check("confirmed saving beyond noise can win", labelWorkload({
  aaFailed: false, confirmationVerdict: "BETTER", confirmationPassed: true, shiyanAnswerFailed: false,
  choseFreeSetup: false, savingPct: 10, noiseFloorPct: 3, disjointIntervals: true, minWinPct: 3,
}) === "MEASURED_WIN");

const a = deriveWorkloads(111, "heldout");
const b = deriveWorkloads(222, "heldout");
const llmA = a.find((w) => w.family === "cpu_llm_inference");
const llmB = b.find((w) => w.family === "cpu_llm_inference");
check("held-out LLM prompts change with the seed", !!llmA && !!llmB && llmA.family === "cpu_llm_inference" && llmB.family === "cpu_llm_inference" && llmA.prompt !== llmB.prompt);
check("training and held-out ids differ", deriveWorkloads(111, "train")[0]!.workloadId !== deriveWorkloads(111, "heldout")[0]!.workloadId);

check("v2 protocol hash matches", M691_V2_PROTOCOL_SHA256 === sha256Canonical(M691_V2_PROTOCOL_BODY));
check("primary arm is experience", M691_V2_PROTOCOL_BODY.primary.shiyanArm === "PLANE_WITH_EXPERIENCE");
check("primary job count is 100", M691_V2_PROTOCOL_BODY.primary.jobCount === 100);

const view = buildPlaneView(process.cwd());
check("view still labels Virtual Silicon", view.virtualSiliconLabel === "SIMULATION_ONLY");

check("pilot label exists", existsSync(path.join(process.cwd(), "src/lib/optimization-intelligence-plane/receipts/m691-pilot-seed-965759568-label.json")));
if (existsSync(path.join(process.cwd(), "src/lib/optimization-intelligence-plane/receipts/m691-pilot-seed-965759568-label.json"))) {
  const label = JSON.parse(readFileSync(path.join(process.cwd(), "src/lib/optimization-intelligence-plane/receipts/m691-pilot-seed-965759568-label.json"), "utf8")) as { decisionGrade?: boolean };
  check("pilot label is not decision-grade", label.decisionGrade === false);
}
if (existsSync(path.join(process.cwd(), M691_PILOT_RECEIPT_REL_PATH))) {
  const pilot = JSON.parse(readFileSync(path.join(process.cwd(), M691_PILOT_RECEIPT_REL_PATH), "utf8")) as { decisionGrade?: boolean; heldOutSeed?: number };
  check("pilot receipt left unedited without a decision-grade flag", pilot.decisionGrade !== true);
  check("pilot seed preserved", pilot.heldOutSeed === 965759568);
}

if (existsSync(path.join(process.cwd(), M691_V2_RECEIPT_REL_PATH))) {
  const receipt = JSON.parse(readFileSync(path.join(process.cwd(), M691_V2_RECEIPT_REL_PATH), "utf8")) as {
    receiptSha256?: string;
    decisionGrade?: boolean;
    heldOutSeed?: number;
    codeCommit?: string;
    runnerReceiptSha256?: string;
    overallLabel?: string;
    workloads?: Array<{ commercial?: { payableValue?: number; reason?: string } }>;
  };
  const { receiptSha256, ...body } = receipt;
  check("v2 receipt seal", receiptSha256 === sha256Canonical(body));
  check("v2 receipt is the decision-grade record", receipt.decisionGrade === true);
  check("decisive seed", receipt.heldOutSeed === 842164275);
  check("receipt records frozen code commit", receipt.codeCommit === "443201ce2888f5bbcbf4dbff671bd42613df4063");
  check("overall label is the sealed inconclusive result", receipt.overallLabel === "INCONCLUSIVE");
  // Commercial fields are read from the sealed receipt. This check does not recompute them.
  const commercialPresent = (receipt.workloads ?? []).every((w) => typeof w.commercial?.reason === "string" && typeof w.commercial?.payableValue === "number");
  check("sealed commercial fields are present and not recomputed", commercialPresent);
  const runnerPath = path.join(process.cwd(), "src/lib/optimization-intelligence-plane/receipts/m691-v2-heldout-receipt.runner-sealed.json");
  check("runner-sealed receipt preserved", existsSync(runnerPath));
  if (existsSync(runnerPath)) {
    const runner = JSON.parse(readFileSync(runnerPath, "utf8")) as { receiptSha256?: string };
    const { receiptSha256: runnerSeal, ...runnerBody } = runner;
    check("runner receipt seal", runnerSeal === sha256Canonical(runnerBody));
    check("published receipt points at the runner seal", receipt.runnerReceiptSha256 === runnerSeal);
  }
  const checkSrc = readFileSync(path.join(process.cwd(), "scripts/check-m691-v2-benchmark.ts"), "utf8");
  check("receipt check does not import the pricing rule", !checkSrc.includes("from \"../src/lib/optimization-intelligence-plane/m690-commercial\""));
} else {
  console.log("SKIP [v2 receipt not sealed yet]");
}

const ci = readFileSync(path.join(process.cwd(), ".github/workflows/ci.yml"), "utf8");
check("CI wires v2 benchmark check", ci.includes("scripts/check-m691-v2-benchmark.ts"));
check("CI does not run v2 held-out", !ci.includes("run-m691-v2-heldout.ts"));

if (failures > 0) {
  console.error("M691 v2 benchmark check FAILED with " + failures + " failure(s).");
  process.exit(1);
}
console.log("M691 v2 benchmark check PASSED.");
