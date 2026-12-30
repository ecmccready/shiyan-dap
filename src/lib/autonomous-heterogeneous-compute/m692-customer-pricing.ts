/**
 * M692 proposed customer pricing rule. Pure, read-only calculation. No billing writes.
 *
 * This is a proposed rule for customer engagements, not a contract and not existing revenue.
 * It is separate from the M690 frontier scoring rule (computePayableValue), which scores the
 * optimization test against the best free option and is not customer pricing.
 *
 * Rule:
 * - A fixed engagement fee is owed for the agreed work whatever the verdict. Its amount is
 *   agreed in writing. This module never invents an amount.
 * - An optional success fee applies only to verified savings versus the customer's CURRENT setup,
 *   net of the search and verification cost, and only when the customer opted in and agreed the
 *   rate in writing. A free tool supplying the winning setup does not zero it, but is disclosed.
 * - The success fee is 0, with the reason, when the result is unverified, the seal does not match,
 *   an answer check failed, the verdict is not BETTER, answer checking is weak, the customer gave
 *   no cost basis, the customer did not opt in, or the full cost has not yet been paid back.
 * - Invalid, NaN, or negative inputs fail closed.
 */

export type M692PricingReason =
  | "INVALID_INPUT"
  | "SEAL_MISMATCH"
  | "UNVERIFIED"
  | "FAILED_ANSWER_CHECK"
  | "VERDICT_NOT_BETTER"
  | "WEAK_ANSWER_CHECK"
  | "NOT_OPTED_IN"
  | "NO_SUCCESS_FEE_RATE_AGREED"
  | "NO_CUSTOMER_COST_BASIS"
  | "BEFORE_PAYBACK"
  | "NO_NET_SAVING"
  | "SUCCESS_FEE_ON_NET_VERIFIED_SAVING";

export interface M692PricingInput {
  readonly sealMatches: boolean;
  /** True only when fresh confirmation runs judged the alternative. */
  readonly confirmed: boolean;
  readonly verdict: string;
  readonly answerFailures: number;
  /** "weak" for exit_zero checking, "customer_defined" otherwise. */
  readonly answerCheckStrength: string;
  readonly successFeeOptIn: boolean;
  /** Fraction of net verified savings, agreed in writing. Null when not agreed. No default. */
  readonly successFeeRate: number | null;
  /** Fixed engagement fee agreed in writing. Null when not agreed. No default. */
  readonly engagementFeeAgreed: number | null;
  /** Customer-supplied cost of one core-millisecond, in the customer's currency. Null when not supplied. */
  readonly customerCostPerCoreMs: number | null;
  readonly currentCostPerRunCoreMs: number | null;
  readonly alternativeCostPerRunCoreMs: number | null;
  /** Full cost of the proof, including search, confirmation, and free-tool checks. */
  readonly fullCostCoreMs: number | null;
  /** Future production runs of the alternative completed since the proof. Null when unknown. */
  readonly futureRunsCompleted: number | null;
  readonly freeToolSuppliedWinner: boolean;
}

export interface M692PricingResult {
  readonly engagementFeeOwed: boolean;
  readonly engagementFeeAmount: number | null;
  readonly engagementFeeNote: string;
  readonly successFee: number;
  readonly successFeeReason: M692PricingReason;
  readonly successFeeNote: string;
  readonly netVerifiedSaving: number | null;
  readonly disclosure: string | null;
  readonly proposedRuleOnly: true;
  readonly humanAgreementRequired: true;
  readonly billingWritesEnabled: false;
  readonly autoBillingAllowed: false;
}

const NOTES: Record<M692PricingReason, string> = {
  INVALID_INPUT: "An input was missing, negative, or not a valid number, so no success fee is calculated.",
  SEAL_MISMATCH: "The seal does not match, so no fee is based on this file.",
  UNVERIFIED: "The alternative was not judged on fresh confirmation runs, so there is no verified saving.",
  FAILED_ANSWER_CHECK: "An answer check failed, so there is no verified saving.",
  VERDICT_NOT_BETTER: "The verdict is not Better, so there is no verified saving to share.",
  WEAK_ANSWER_CHECK: "Answer checking only confirmed the program exited without an error, which is too weak for a success fee.",
  NOT_OPTED_IN: "No success fee was agreed, so none applies.",
  NO_SUCCESS_FEE_RATE_AGREED: "The success fee rate was not agreed in writing, so no success fee is calculated.",
  NO_CUSTOMER_COST_BASIS: "You have not supplied what your compute costs, so savings cannot be valued and no success fee is calculated.",
  BEFORE_PAYBACK: "The full cost of searching and verifying has not yet been paid back by later runs, so no success fee applies yet.",
  NO_NET_SAVING: "After counting the full cost of searching and verifying, there is no net verified saving.",
  SUCCESS_FEE_ON_NET_VERIFIED_SAVING: "Success fee on the verified saving versus your current setup, after the full cost of searching and verifying.",
};

function badNumber(v: number | null, allowZero = true): boolean {
  if (v === null) return false;
  if (typeof v !== "number" || !Number.isFinite(v)) return true;
  return allowZero ? v < 0 : v <= 0;
}

export function computeM692CustomerPricing(input: M692PricingInput): M692PricingResult {
  const flags = {
    proposedRuleOnly: true as const,
    humanAgreementRequired: true as const,
    billingWritesEnabled: false as const,
    autoBillingAllowed: false as const,
  };
  const disclosure = input.freeToolSuppliedWinner
    ? "Disclosure: the winning setup was supplied by a free tool. This does not remove a success fee on verified savings versus your current setup, and you should know it before agreeing anything."
    : null;

  const feeValid = !badNumber(input.engagementFeeAgreed);
  const engagementFeeAmount = feeValid && input.engagementFeeAgreed !== null ? input.engagementFeeAgreed : null;
  const sealOk = input.sealMatches === true;
  const engagement = {
    engagementFeeOwed: sealOk,
    engagementFeeAmount: sealOk ? engagementFeeAmount : null,
    engagementFeeNote: !sealOk
      ? "The seal does not match, so no fee is based on this file."
      : engagementFeeAmount === null
        ? "The fixed engagement fee is owed for the agreed work whatever the verdict. Its amount is agreed in writing and is not set here."
        : "The fixed engagement fee agreed in writing is owed for the agreed work whatever the verdict.",
  };

  const zero = (reason: M692PricingReason): M692PricingResult => ({
    ...engagement,
    successFee: 0,
    successFeeReason: reason,
    successFeeNote: NOTES[reason],
    netVerifiedSaving: null,
    disclosure: sealOk ? disclosure : null,
    ...flags,
  });

  const invalid =
    typeof input.sealMatches !== "boolean" ||
    typeof input.confirmed !== "boolean" ||
    typeof input.successFeeOptIn !== "boolean" ||
    typeof input.freeToolSuppliedWinner !== "boolean" ||
    typeof input.verdict !== "string" ||
    typeof input.answerCheckStrength !== "string" ||
    typeof input.answerFailures !== "number" ||
    !Number.isInteger(input.answerFailures) ||
    input.answerFailures < 0 ||
    !feeValid ||
    badNumber(input.successFeeRate) ||
    (input.successFeeRate !== null && input.successFeeRate > 1) ||
    badNumber(input.customerCostPerCoreMs, false) ||
    badNumber(input.currentCostPerRunCoreMs) ||
    badNumber(input.alternativeCostPerRunCoreMs) ||
    badNumber(input.fullCostCoreMs) ||
    badNumber(input.futureRunsCompleted) ||
    (input.futureRunsCompleted !== null && !Number.isInteger(input.futureRunsCompleted));
  if (invalid) return zero("INVALID_INPUT");

  if (!sealOk) return zero("SEAL_MISMATCH");
  if (!input.confirmed) return zero("UNVERIFIED");
  if (input.answerFailures > 0) return zero("FAILED_ANSWER_CHECK");
  if (input.verdict !== "BETTER") return zero("VERDICT_NOT_BETTER");
  if (input.answerCheckStrength === "weak" || input.answerCheckStrength === "exit_zero") return zero("WEAK_ANSWER_CHECK");
  if (input.answerCheckStrength !== "customer_defined") return zero("UNVERIFIED");
  if (!input.successFeeOptIn) return zero("NOT_OPTED_IN");
  if (input.successFeeRate === null) return zero("NO_SUCCESS_FEE_RATE_AGREED");
  if (input.customerCostPerCoreMs === null) return zero("NO_CUSTOMER_COST_BASIS");
  if (
    input.currentCostPerRunCoreMs === null ||
    input.alternativeCostPerRunCoreMs === null ||
    input.fullCostCoreMs === null
  ) {
    return zero("INVALID_INPUT");
  }

  const gainPerRun = input.currentCostPerRunCoreMs - input.alternativeCostPerRunCoreMs;
  if (!(gainPerRun > 0)) return zero("NO_NET_SAVING");
  const runs = input.futureRunsCompleted ?? 0;
  const gross = runs * gainPerRun;
  if (gross < input.fullCostCoreMs || runs === 0) return zero("BEFORE_PAYBACK");
  const netCoreMs = gross - input.fullCostCoreMs;
  const net = netCoreMs * input.customerCostPerCoreMs;
  if (!(net > 0)) return zero("NO_NET_SAVING");
  const fee = net * input.successFeeRate;
  if (!Number.isFinite(fee) || fee < 0) return zero("INVALID_INPUT");
  return {
    ...engagement,
    successFee: fee,
    successFeeReason: "SUCCESS_FEE_ON_NET_VERIFIED_SAVING",
    successFeeNote: NOTES.SUCCESS_FEE_ON_NET_VERIFIED_SAVING,
    netVerifiedSaving: net,
    disclosure,
    ...flags,
  };
}

export const M692_PRICING_PLAIN_RULE: ReadonlyArray<string> = [
  "A fixed engagement fee covers the agreed work, whatever the verdict. The amount is agreed with you in writing.",
  "An optional success fee can be agreed on top. It applies only to verified savings versus your current setup, after the full cost of searching and verifying is counted.",
  "There is no success fee when the result is not verified, the seal does not match, an answer check failed, the verdict is not Better, answer checking is weak, you have not supplied your cost basis, you have not opted in, or the cost has not yet been paid back.",
  "If a free tool supplied the winning setup, that is disclosed to you. It does not by itself remove a success fee on verified savings versus your current setup.",
  "Nothing is billed automatically. Any fee needs a human agreement.",
];
