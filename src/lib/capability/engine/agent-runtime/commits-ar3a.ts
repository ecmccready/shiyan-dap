/**
 * AR-3a seal and run commits, and post-run notes. Written after the pre-registered run; not a sealed file. No sealed
 * AR-3a file changed after the seal commit; the committed fixture is reproduced byte for byte by running the exact sealed
 * tree of the seal commit (npm run check:agent-runtime-ar3a does this).
 */
export const AR3A_SEAL_COMMIT = "e84817efb3502e92856ecce4923fb1fefad166f4";
export const AR3A_RUN_COMMIT = "ffce1aa313cf28bce4428f9b6d6958fc37321f6a";

export type PostRunNoteAR3A = { readonly id: string; readonly found: string; readonly note: string };

export const POST_RUN_NOTES_AR3A: readonly PostRunNoteAR3A[] = [
  {
    id: "N1",
    found: "after the run, while reading the fixture",
    note: "The new slot a-same-coprime-cycle did not do what its structural reason expected: the sealed AR-2 policy planned it at optimized L0 (L0-recompute, cold prediction 719,616) in every repeat, for the multi-agent system and both baselines, so it never carried memory and the learned belief had no choice to reverse. There were 0 learning revisions; the learning question the slot was built for (which of the two AR-3 readings is right) was not tested. The slot's cost is the same in every system, so it neither helped nor hurt the comparison. Nothing was changed.",
  },
  {
    id: "N2",
    found: "after the run, while reconciling the pricing figures",
    note: "The preregistration cites AR-3's warm-candidate pricing as 232,872 in total. The three AR-3 ledger labels it names ('replay the held memory's chain', 'replay the chain plus this repeat', 'subtract the two chain prices') sum to 232,857 in fixtures/capability/ar-3.json; 232,872 also includes the 1-operation 'compare the warm candidate with the cold plan' charge of each of AR-3's 15 warm candidates (15). The sealed field evaluation.pricing.before.ar3Measured carries 232,872. The like-for-like comparison is the full-chain counterfactual on the AR-3a candidates, 232,857 (predictWarm only), against AR-3a's 23,841 (the compare charge, 15, is unchanged in AR-3a and counted in neither). Nothing was changed.",
  },
  {
    id: "N3",
    found: "after the run, while reading the pricing record",
    note: "The bound D was exceeded once: at repeat 4, a-recur-then-new (seed policy switches to new inputs) was priced from its 'recurring' summary entry at 195,424 and measured 189,348 (error +6,076, an over-estimate; the belief was still 'recurring' until the repeat-4 probe). The full-chain rule predicted 194,164 there and made the same choice (warm). Across all 15 warm candidates the bounded choice equalled the full-chain choice; no choice was mispriced. Five warm blocks ran over their corrected prediction (by 4,816, 529, 683, 1,145, 584); overruns are reported and debited, as in AR-3.",
  },
];
