/**
 * M690 commercial rule. Pure read-only calculation. No billing writes.
 */
import { PLANE_BOUNDARY } from "./m686-protocol";

export interface CommercialInput {
  readonly verified: boolean;
  readonly answerCheckPassed: boolean;
  readonly inconclusive: boolean;
  readonly choseExistingFreeToolResult: boolean;
  readonly shiyanFullCost: number;
  readonly bestFreeFullCost: number;
  readonly noiseThresholdPct: number;
}

export interface CommercialResult {
  readonly payable: boolean;
  readonly payableValue: number;
  readonly reason: string;
  readonly savingPct: number;
  readonly billingWritesEnabled: false;
  readonly autoBillingAllowed: false;
}

/**
 * Frontier scoring only: scores the optimization test against the best free option.
 * This is not customer pricing. The proposed customer pricing rule is in m692-customer-pricing.ts.
 */
export function computePayableValue(input: CommercialInput): CommercialResult {
  const flags = {
    billingWritesEnabled: PLANE_BOUNDARY.billingWritesEnabled,
    autoBillingAllowed: PLANE_BOUNDARY.autoBillingAllowed,
  };
  if (!input.verified) {
    return { payable: false, payableValue: 0, reason: "UNVERIFIED", savingPct: 0, ...flags };
  }
  if (!input.answerCheckPassed) {
    return { payable: false, payableValue: 0, reason: "FAILED_ANSWER_CHECK", savingPct: 0, ...flags };
  }
  if (input.inconclusive) {
    return { payable: false, payableValue: 0, reason: "INCONCLUSIVE", savingPct: 0, ...flags };
  }
  if (input.choseExistingFreeToolResult) {
    return { payable: false, payableValue: 0, reason: "TIE_FREE_TOOL_RESULT", savingPct: 0, ...flags };
  }
  if (!(input.bestFreeFullCost > 0) || !(input.shiyanFullCost >= 0)) {
    return { payable: false, payableValue: 0, reason: "INVALID_COST", savingPct: 0, ...flags };
  }
  const savingPct = ((input.bestFreeFullCost - input.shiyanFullCost) / input.bestFreeFullCost) * 100;
  if (savingPct <= 0) {
    return { payable: false, payableValue: 0, reason: "TIE_OR_WORSE", savingPct, ...flags };
  }
  if (savingPct < input.noiseThresholdPct) {
    return { payable: false, payableValue: 0, reason: "WITHIN_NOISE", savingPct, ...flags };
  }
  return {
    payable: true,
    payableValue: input.bestFreeFullCost - input.shiyanFullCost,
    reason: "VERIFIED_SAVING_CLEARS_NOISE",
    savingPct,
    ...flags,
  };
}
