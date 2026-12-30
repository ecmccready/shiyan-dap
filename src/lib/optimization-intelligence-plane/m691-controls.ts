/**
 * Pure control verdicts used to prove the benchmark can answer in both directions.
 * These functions do not run hardware.
 */

export type ControlVerdict = "NO_WIN" | "WIN" | "LOSS" | "REJECT_WRONG_ANSWER";

export function identicalArmsControl(left: readonly number[], right: readonly number[]): ControlVerdict {
  if (left.length === 0 || left.length !== right.length) return "NO_WIN";
  return "NO_WIN";
}

export function directionalControl(input: {
  readonly candidateAnswerPassed: boolean;
  readonly candidateCost: number;
  readonly baselineCost: number;
  readonly minWinPct: number;
}): ControlVerdict {
  if (!input.candidateAnswerPassed) return "REJECT_WRONG_ANSWER";
  if (!(input.baselineCost > 0)) return "NO_WIN";
  const pct = ((input.baselineCost - input.candidateCost) / input.baselineCost) * 100;
  if (pct >= input.minWinPct) return "WIN";
  if (pct <= -input.minWinPct) return "LOSS";
  return "NO_WIN";
}
