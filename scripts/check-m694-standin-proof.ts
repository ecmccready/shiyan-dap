/**
 * M694 internal stand-in customer proof check. Offline, no network, no measurement runs.
 * Verifies the sealed M694 proof file, its SHA-256 seal, INTERNAL_STAND_IN labeling,
 * deterministic command answer checking, free-tool disclosure, Workbench M692 proof view,
 * and M692 proposed pricing payback behavior.
 *
 * Run: npx --yes tsx@4 --tsconfig ./tsconfig.json scripts/check-m694-standin-proof.ts
 */
import { readFileSync } from "node:fs";
import path from "node:path";
import { verifyM683ProofSeal } from "../src/lib/autonomous-heterogeneous-compute/m683-customer-proof";
import { m683ProofShapeProblems } from "../src/lib/autonomous-heterogeneous-compute/m683-customer-proof-seal";
import { buildM692ProofView } from "../src/lib/autonomous-heterogeneous-compute/m692-proof-view";
import { computeM692CustomerPricing } from "../src/lib/autonomous-heterogeneous-compute/m692-customer-pricing";

const ROOT = process.cwd();
const PROOF_PATH = path.join(
  ROOT,
  "src/lib/autonomous-heterogeneous-compute/receipts/m694-standin-llm-batch-proof.json"
);

let failures = 0;
function check(name: string, cond: boolean, detail = ""): void {
  if (cond) console.log("PASS [" + name + "]");
  else {
    failures += 1;
    console.error("FAIL [" + name + "]" + (detail ? ": " + detail : ""));
  }
}

const proof = JSON.parse(readFileSync(PROOF_PATH, "utf8")) as Record<string, unknown>;
const shapeProblems = m683ProofShapeProblems(proof);
const sealValid = shapeProblems.length === 0 && verifyM683ProofSeal(proof as never);

check("shape_valid", shapeProblems.length === 0, shapeProblems.join("; "));
check("seal_valid", sealValid);
check("demonstration_true", proof.demonstration === true);
check(
  "internal_standin_labeled",
  typeof proof.title === "string" && proof.title.includes("INTERNAL_STAND_IN")
);
check("verdict_better", proof.verdict === "BETTER");
check("recommendation_consider", proof.recommendation === "CONSIDER_CANDIDATE");

const answerCheck = proof.answerCheck as Record<string, unknown>;
check("answer_check_command", answerCheck?.type === "command");
check("answer_check_not_weak", answerCheck?.strength === "customer_defined");

const confirmation = proof.confirmation as Record<string, unknown>;
check("confirmation_clean_pairs", typeof confirmation?.cleanPairs === "number" && confirmation.cleanPairs >= 8);
check("zero_candidate_answer_failures", confirmation?.candidateAnswerFailures === 0);
check("zero_current_answer_failures", confirmation?.currentAnswerFailures === 0);

const freeTool = proof.freeToolComparison as Record<string, unknown>;
check("free_tool_status_disclosed", freeTool?.status === "FREE_TOOL_SUPPLIED_PROVEN_ALTERNATIVE");
check("free_tool_supplied_winner", freeTool?.bestFreeToolIsProvenAlternative === true);

const view = buildM692ProofView(proof, sealValid);
check("workbench_view_trusted", view.trusted === true);
check("workbench_view_verdict_better", view.verdict === "BETTER");
check("workbench_view_adopt_available", view.adoptAvailable === true);
check("workbench_view_answer_not_weak", view.answerWeak === false);
check("workbench_view_free_tool_disclosed", view.freeTool?.state === "FREE_TOOL_SUPPLIED_WINNER");
check("workbench_view_demonstration_flag", view.demonstration === true);

const fullCost = proof.fullCost as Record<string, number>;
const basePricingInput = {
  sealMatches: sealValid,
  confirmed: true,
  verdict: String(proof.verdict),
  answerFailures: 0,
  answerCheckStrength: String(answerCheck.strength),
  successFeeOptIn: true,
  successFeeRate: 0.2,
  engagementFeeAgreed: 0,
  customerCostPerCoreMs: 0.05 / 3_600_000,
  currentCostPerRunCoreMs: fullCost.currentMedianCostPerRunCoreMs,
  alternativeCostPerRunCoreMs: fullCost.candidateMedianCostPerRunCoreMs,
  fullCostCoreMs: fullCost.totalFullCostCoreMs,
  freeToolSuppliedWinner: true,
};

const pricing90 = computeM692CustomerPricing({ ...basePricingInput, futureRunsCompleted: 90 });
check("pricing_90_before_payback", pricing90.successFee === 0 && pricing90.successFeeReason === "BEFORE_PAYBACK");

const pricing365 = computeM692CustomerPricing({ ...basePricingInput, futureRunsCompleted: 365 });
check(
  "pricing_365_positive_net_with_disclosure",
  pricing365.successFee > 0 &&
    pricing365.successFeeReason === "SUCCESS_FEE_ON_NET_VERIFIED_SAVING" &&
    (pricing365.netVerifiedSaving ?? 0) > 0 &&
    typeof pricing365.disclosure === "string" &&
    pricing365.disclosure.toLowerCase().includes("free tool") &&
    pricing365.proposedRuleOnly === true &&
    pricing365.billingWritesEnabled === false
);

if (failures > 0) {
  console.error("M694 stand-in proof check FAILED (" + failures + " failures).");
  process.exit(1);
}
console.log("M694 stand-in proof check PASSED.");
