/**
 * AR-6.1 commit record and post-run notes. Written after the P2 commit; nothing sealed changes. The seal commit holds the
 * preregistration and the sealed code; the calibration commit holds only the P0 calibration artifact; the P1 commit holds
 * only the P1 fixture and the two durable snapshots; the P2 (run) commit holds only the final fixture.
 */
export const AR61_SEAL_COMMIT = "1b911423496300c0b4cb8eeb0ccfea121f8265ed";
export const AR61_CALIBRATION_COMMIT = "0c4635486a2271fc204174bd8df58c49694e733e";
export const AR61_P1_COMMIT = "2c0397ee7ad06ded7d33ff33929eb944c40b7d36";
export const AR61_RUN_COMMIT = "e51bf1d0f2c9422b22748b454aa90726eb30e111";

export type PostRunNoteAR61 = { readonly id: string; readonly found: string; readonly note: string };

export const POST_RUN_NOTES_AR61: readonly PostRunNoteAR61[] = [
  {
    id: "N1",
    found: "during P2, from the orchestration side",
    note: "The tool call that was waiting on the P2 launcher was aborted at about 12:46 PT, during P2 round 1-5. Only the wait was cut off. The P2 process (child pid 668737, spawned 12:45:54 PT) was not killed and was not restarted: it was the single P2 attempt, ran all 76 measured rounds, and exited with code 0 at 13:09 PT. Its two durable loads had the same sha256 as the files committed in the P1 commit (complete 873a9519..., memory-only 882de63c...), and no second P2 was started. Progress was then polled with short waits. P2 round 60 took 15.8 s of trials with 0.08 foreign cores (other rounds took 10-11 s); it is inside the pre-declared noise rule, which passed, and nothing was changed.",
  },
  {
    id: "N2",
    found: "after the run, splitting each gap into its in-round and fixed parts",
    note: "Against memory-only the whole gap is in-round (P1 -29.91, P2 -29.60 cost units; fixed -0.003 / -0.003): both skip recalibration after the restart, so complete has no structural advantage there. Against adaptation-only the in-round gap is -39.68 (P1) and -42.81 (P2); complete's skipped recalibration is worth +13.02 in P2 (fixed), which is far smaller than its in-round deficit. The AR-6 pattern (all margin from skipped recalibration) holds, but here there is no in-round margin to add to it.",
  },
  {
    id: "N3",
    found: "after the run, reading the routing record",
    note: "The unchanged depth chooser, fed by the declared adapter, picked Micro (inline) for 972 of 988 complete decisions in P1 (Meso 11, Macro 5) and for 988 of 988 in P2 (0 Meso, 0 Macro), with no memory-budget fallback. Complete's total is 27.23 above the best fixed baseline (inline) and 59.51 above memory-only, which kept using w4 / w8 on the large jobs (P2: inline 696, w4 210, w8 82). The adapter constants, the chooser and the combine rule were not changed after the seal; nothing was tuned on these results. This run therefore tests the mapping as declared and does not show that a different adapter or a different routing policy would fail.",
  },
  {
    id: "N4",
    found: "after the run, reading the work-unit flow log",
    note: "div X = 0 was recorded as a hypothesis, not a success criterion. Over 1534 (process, round, condition, allocation) cells, inflow minus outflow was exactly 0 in every cell (63,131,202,568 work units in). Outflow counts work units whose output was verified bit-exact, and every output was verified, so the equality is a consequence of the accounting plus the verification result; it is not evidence about whether adaptive routing is divergence-free, and it did not influence the verdict.",
  },
  {
    id: "N5",
    found: "while debugging the check script, after the run (check script only; no sealed file or fixture changed)",
    note: "The check first failed on three rules written too strictly or with a wrong cost form, so only the check was changed: (a) an inline run that exceeds its bound cannot be killed or retried; AR-5 records it as the single attempt outcome inline-overrun and the trial is verified and charged as run (one complete-arm trial); (b) the ROE re-derivation must use the outcome cost without the memoryWrite phase, as the AR-6 check does; (c) memory-only's frozen recall is the first loaded receipts of the job, but the L1 store keeps 32 per job and evicts the oldest as P2 writes, so a loaded receipt can be a store miss later in P2. The consequence is a disclosed property of the run, not a changed result: in P2, 572 of memory-only's 988 decisions had an empty recall (it fell back to the P0 calibrated prediction), mean 6.9 remembered costs per decision, while complete's recall always held 32 (its own newest outcomes). Memory-only therefore became weaker as P2 progressed and still cost less than complete. The check now asserts that every memory-only P2 recall is an ordered subset of the committed snapshot's costs and equals it exactly in P2 round 1.",
  },
  {
    id: "N6",
    found: "after the run, while running the full check suite (tool-call waits only; no run or sealed data involved)",
    note: "The tool call waiting on the background check suites was aborted twice (about 13:35 and 13:37 PT). The check suites were read-only verification and no experiment process was affected. Two runall passes of the branch suite had been started about 8 minutes apart and were writing the same output file, so the older, stale pass was stopped together with its check-agent-runtime-ar6 child, and the branch suite was restarted once on the final tree. The duplicate main pass had already finished. Separately, the first post-run check run found the seed-scan allowlist gaps for the large AR-6.1 fixtures and the three check-rule issues in N5; only check scripts and guard edits changed (commit 73f26c9b).",
  },
];
