/** TRC-1 + ACVR-2 commit trail and disclosures for the page (written after the run; not sealed). */
export const COMMITS_ACVR2: Readonly<Record<string, string>> = {
  smokeDisclosure: "a2c9613a",
  seal: "519dfa63a2d5d1a0cd898b1b7c7e5856c8be8860",
  p1: "a891a6ada5bf76cda68d9132e5c2e628e4e41eaf",
  result: "c8cc7b1b",
};
export const NOTES_ACVR2: readonly string[] = [
  "Correction to the sealed smoke disclosure (the sealed text is left unchanged): the acvr2-smoke-when-quiet.sh waiter armed at 16:02 PST had not died. At 16:26:19 PST, while smoke-1 (started directly at 16:26:06) was running, it saw the box quiet and tried to start a smoke. The launcher refused at once because the smoke data directory already existed. That refused start overwrote acvr2-smoke-1.log, and its npx start-up added a few seconds of load during smoke-1. smoke-1's summary and its data directory survive. smoke-2 ran 16:27:25-16:27:33 PST, not 16:30. The waiter then exited. No held-out workload ran before the seal at 16:28:19 PST.",
  "The sealed drive ran once, 16:28-16:29:49 PST on Dec 10, with exit 0 and no interruption. P1 was committed by the launcher (a891a6ad) before P2a started; result and final journals followed (c8cc7b1b).",
  "Break-even (A3, NOT MET as preregistered): the cumulative primary cost first fell below the cumulative baseline at n = 23, went back above at n = 24-27, and stayed below from n = 28 through n = 88. The preregistered rule needs the first crossing to hold to n = 88, so A3 is NOT MET. The n = 28 figure is a disclosed observation, not a gate result.",
  "Noise: the rule passed (mean 0.22, max 1.21 foreign cores). The max came from the P1 E″-retention group.",
  "The Workspace drift monitor raised 1 flag: 3 workloads in a row where actual cost was more than 2x off the refined prediction. It is recorded in the audit trail. Decisions use the frozen model and the decision order never flipped (0 flips), so no decision changed.",
  "No mechanism, threshold, gate, stream or seed was changed after the result. The 5% margin is unchanged. The original TRC-1 + ACVR-1 result (NOT MET, prereg e401f48c...) stands as permanent history.",
];
