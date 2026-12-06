/**
 * AR-4 seal and run commits, and post-run notes. Written after the pre-registered run; not a sealed file. No sealed AR-4
 * file changed after the seal commit; the committed fixture is reproduced byte for byte by running the exact sealed tree
 * of the seal commit (npm run check:agent-runtime-ar4 does this).
 */
export const AR4_SEAL_COMMIT = "daac79359e28cb0026fb7426d8d576db4cffa11e";
export const AR4_RUN_COMMIT = "789a1bc2a7aa04133d45729ece04d736460e441d";

export type PostRunNoteAR4 = { readonly id: string; readonly found: string; readonly note: string };

export const POST_RUN_NOTES_AR4: readonly PostRunNoteAR4[] = [
  {
    id: "N1",
    found: "after the run, while reading the evaluation",
    note: "The best baseline was the learning-disabled control (23,447,494), below fixed optimized L0 (23,524,116) and B2 (23,562,004). The C1 margin, 57,441, is about 0.25% of the total: the verdict rests on a small difference, and almost all of every total is the symmetric verification (15,538,656 in every system).",
  },
  {
    id: "N2",
    found: "after the run, while reading the per-slot costs",
    note: "On b-stream-none (prior already right) learning never switched, as declared, but it paid for observing: 33,126 more than the control over the six repeats (observation records, their reads, and the AR-2 replays on the observed plan).",
  },
  {
    id: "N3",
    found: "after the run, while reading the supervision events",
    note: "The regime change misled learning exactly once: at repeat 4 the stale belief drove a warm L2 order on b-stream-regime onto inputs that no longer recur; it crossed its bound (122,466) after epoch 7 with spend 137,456, was refused, its 32 tasks of work discarded (137,456 charged to refusal), and the block was redone at optimized L0 by the other agent. That slot-repeat cost 144,310 more than the control (the only non-qualifying learning change). Repeats 5-6 were re-learned as optimized L0 (the same choice as the control) and still cost 10,245 and 6,372 more than the control (observation and replay costs).",
  },
  {
    id: "N4",
    found: "after the run, while reconciling per-slot figures",
    note: "The per-slot block costs exclude the observation-production charges made at the end of repeat 6 (their observations are never used); those charges are in each total and in the ledger, only not in any per-slot learning share.",
  },
  {
    id: "N5",
    found: "after the run, while comparing the two arms' supervision events",
    note: "F1 hit a different agent in the two arms (agent-2 in the learning arm, agent-1 in the control) because least-loaded delegation diverged once the loads differed; the planned slots' decisions and costs are otherwise identical in the two arms (no non-learning decision difference).",
  },
];
