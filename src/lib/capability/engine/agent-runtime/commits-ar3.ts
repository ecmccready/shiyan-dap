/**
 * AR-3 seal and run commits, and post-run notes. Written after the pre-registered run; not a sealed file. No sealed AR-3
 * file changed after the seal commit; the committed fixture is reproduced byte for byte by running the exact sealed tree
 * of the seal commit (npm run check:agent-runtime-ar3 does this).
 */
export const AR3_SEAL_COMMIT = "b20a9efea7ef423e522b2792f045f883717dc17b";
export const AR3_RUN_COMMIT = "93531541bdf5d25b79c2362e6505dbb79b708795";

export type PostRunNoteAR3 = { readonly id: string; readonly found: string; readonly note: string };

export const POST_RUN_NOTES_AR3: readonly PostRunNoteAR3[] = [
  {
    id: "N1",
    found: "after the run, while reading the fixture",
    note: "The sealed secondary field evaluation.repayment.decisionReuse.saved subtracts every decision charge booked to a slot-repeat that re-used its decision record, which includes the warm-candidate pricing on that slot-repeat, not only the re-use itself; it therefore reads negative. It is not part of the verdict and the sealed code was not changed. The page shows the decision component split by charge label instead (sums of recorded ledger entries).",
  },
];
