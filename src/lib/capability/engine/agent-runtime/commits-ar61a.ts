/**
 * AR-6.1a (Amendment A) commit record and post-run notes. Written after the P2 commit; nothing sealed changes. The seal
 * commit holds the preregistration, the sealed code and the package scripts; the calibration commit holds only the P0
 * artifact; the P1 commit holds only the P1 fixture and the three durable snapshots; the P2 (run) commit holds only the
 * final fixture. Addendum 1 repeats that order for the redo (addendum -> r1 calibration -> r1 P1 -> run).
 */
export const AR61A_SEAL_COMMIT = "5d83a7aee93a42fe8af48b1f06643a57af7b55f7";
export const AR61A_CALIBRATION_COMMIT = "7bfb453b886a56aec35f8da5be7875d2d6547a65";
export const AR61A_P1_COMMIT = "1aa7b14f8b3e69d6bb3bb856cc5f2fee9abe1b65";
/** Addendum 1 redo (the commits the verdict uses). The two commits above (first-run P0 and P1) are SUPERSEDED history. */
export const AR61A_ADDENDUM_COMMIT = "4fab821952ba675e6658fe0cb2311569304382d4";
export const AR61A_R1_CALIBRATION_COMMIT = "a8f50f5e3790f366f143877c9bc6cea6b484ba63";
export const AR61A_R1_P1_COMMIT = "cc1a659229129c4738afed2746fa1ba3cd36c661";
export const AR61A_RUN_COMMIT = "0ab78dab874aa266a7cccda487a07a1bb093acf9";

export type PostRunNoteAR61A = { readonly id: string; readonly found: string; readonly note: string };

export const POST_RUN_NOTES_AR61A: readonly PostRunNoteAR61A[] = [
  {
    id: "N1",
    found: "during the first-run P1 (SUPERSEDED, commit 1aa7b14f; 2026-12-08 ~14:47:50-14:49:10 PT), from that P1 log",
    note: "First run (superseded, not used for the verdict). Foreign CPU load from my own concurrent work: while the first-run P1 ran I type-checked and linted the (uncommitted) page files, which raised the measured foreign load in P1 development rounds 22 (0.73), 23 (1.17) and 24 (1.87) and E1 round 0 (1.41). Every other P1 round was <= 1.01. The run was not repeated; the preregistered noise rule (mean <= 1.0, max <= 2.0 over all measured rounds) is applied unchanged and would have decided INSUFFICIENT_EVIDENCE if it failed. The extra load is shared by every arm inside a round (interleaved order), but it can still widen the paired differences in those rounds. That first run was later superseded by Addendum 1 (N3, N3b); during the redo no tsc, eslint, build or other heavy command ran while a measured phase ran (N4).",
  },
  {
    id: "N2",
    found: "after P2, page and check wiring (planned, no sealed file touched)",
    note: "Two original AR-6.1 files gained minimal edits so that Amendment A renders and the AR-6.1 check keeps checking only its own range: AgentRuntimeAR61Section.tsx (+2 lines: import and render of the Amendment A section) and check-agent-runtime-ar61.ts (an AR61_END pin; its diff-scope and guard-line rules now read BASE..AR61_END, as AR-6.1 pinned AR-6). Every ar-6.1*.json fixture, the sealed AR-6.1 scripts and routing-ar61.ts are byte-identical to the AR-6.1 head (checked by check:agent-runtime-ar6.1a).",
  },
  {
    id: "N3",
    found: "first-run P2 attempt 1, 2026-12-08 15:09:17 PT (parent pid 838660, child 838757)",
    note: "Attempt 1 of the first-run P2 was killed at E2 round 78 of 88 (~15:27 PT) by the box VM restart and box update. It wrote no raw output, probes or fixture. Its log held only per-round lines: round / segment / index, preparation seconds, trial wall seconds, foreign cores (0.16-0.69), persisted record counts and 'adaptive frozen true'; no costs, picks, outcomes, gaps or verdict. Its tmp dir, its log and the durable files it had modified are kept aside under /workspace/ar61a-attempt1-aside/. The user approved one re-run of P2.",
  },
  {
    id: "N3b",
    found: "first-run P2 attempt 2, 2026-12-08 15:44:42 PT",
    note: "Attempt 2 (the approved re-run) was refused by the sealed machine-fingerprint check, working as designed: the box update moved Node 24.22.1 -> 24.22.3 and the kernel 6.18.66 -> 6.18.67, so the loader rejected the first-run P1 snapshots ('another machine fingerprint') and began the charged fallback recalibration. I killed that process before any trial; no raw output was written; its log (two lines) and tmp dir are kept aside under /workspace/ar61a-attempt1-aside/. The user then approved a single redo of P0 -> P1 -> P2 with fresh seeds (prefix 3220) under the sealed Addendum 1 (ar-6.1a-addendum-1.json); the original preregistration, chooser code, thresholds, success and noise rules are unchanged, and the first-run P0/P1 commits stay in history as superseded.",
  },
  {
    id: "N4",
    found: "redo P0 16:01:34-16:01:48 PT, P1 16:02:06-16:30:03 PT, P2 16:31:12-16:51:27 PT (2026-12-08), from the r1 logs",
    note: "Redo foreign load, sealed noise rule over every measured round of P1 and P2 (200 rounds): mean 0.239, max 0.991 foreign cores, PASS (rule: mean <= 1.0 and max <= 2.0). P1 measured rounds mean 0.251, max 0.99 (dev round 5; dev round 4 0.76); P2 measured rounds mean 0.222, max 0.76 (E2 round 117). A recurring ~2-minute spike of 0.45-0.77 cores comes from box background daemons. No tsc, eslint, build or other heavy command ran during any measured phase; I only polled the logs. One pause: the VM froze for ~119 s between P1 rounds 43 and 44 (E1 18 -> 19, 16:11:18 -> 16:13:18 PT) while I was idle; the process survived and the monotonic per-round timers excluded the freeze (round 44: preparation 7.6 s, trials 10.7 s). P2 showed no log gap above 25 s.",
  },
  {
    id: "N5",
    found: "during redo P2, ~16:40-16:43 PT",
    note: "My own session (the executor polling the run) was interrupted while redo P2 ran. The detached P2 process (child pid 51598) kept running untouched; it was the single P2 attempt of the redo, loaded the committed r1 snapshots (accepted, 1456 / 1196 records, adaptive frozen with policy 68012a6d...), finished all 88 E2 rounds and sealed the fixture. No duplicate was started and no sealed step was re-run.",
  },
  {
    id: "N6",
    found: "after the box update, before the redo (tooling only)",
    note: "The box update removed the shared node_modules; it was restored with npm ci from the identical package-lock (install scripts skipped). Only the tooling (tsx, tsc, eslint) depends on it; the sealed code and its hashes were unchanged and are checked by check:agent-runtime-ar6.1a.",
  },
  {
    id: "N7",
    found: "after P2, by check:agent-runtime-ar6.1a (fresh-inputs check)",
    note: "Not every evaluation input is new to the repository: 52 of the 404 redo sieve instances (u-sieve-120k and u-sieve-40m, 26 seeds; 28 in E1, 24 in E2, none in development) have the same reference output as a sieve instance in the first-run AR-6.1a P1 (superseded), AR-6.1 P1 or the AR-6.1 fixture. The sealed AR-5 sieve kernel reads only seeds[0] % 10000, so a fresh 3220 seed whose last four digits match an earlier run's seed sieves the same range. Every non-sieve instance is new, all 2626 redo instances are distinct, and no evaluation instance equals a development instance. The redo started from empty memories (fresh run-data directory), so no system had seen these ranges; the repeat only weakens the claim that every input is new across milestones. The check was narrowed to state this; the sealed code and seeds were not changed.",
  },
  {
    id: "N8",
    found: "after P2, during the check pass (~17:25-18:02 PT, 2026-12-08)",
    note: "My session was interrupted again (17:33 PT) while the full check pass ran in the background. All measurements were already finished and sealed (fixture 040eceaa..., run commit 0ab78dab); no sealed step was re-run and no measurement process was running. The detached runall pass kept running and was not duplicated; it finished at 18:02 PT. Compared with main it showed 8 new failures, all in check allowlists and none in measurements: seven seed-scan checks (superlinear-leverage, V0, V0.1, V0.2, V0.5, V1.1a, V1.2a) flagged the new fixtures because their measured floats and checksums contain other milestones' seed digits, and check:improvement-engine flagged a Level-4 path literal in the sealed demo-ar61a.ts guard text (the file writes nothing under Level 4). Fixed with one allowlist line per check (listed in the AR-6.1a guard edits). The three extra lint warnings versus main are the AR-6.1 sealed demo-ar61.ts ones already in PR #106; AR-6.1a adds none.",
  },
  {
    id: "N9",
    found: "executor cutoffs during the post-run checks (~17:50 PT and ~18:24 PT, 2026-12-08)",
    note: "Two further executor cutoffs, after the one during redo P2 (N5) and the 17:33 PT one (N8), making three executor cutoffs today. In both, only my session stopped: the detached background check runs kept running and were not duplicated, and no sealed step or measurement ran after P2 sealed at 16:51 PT. No effect on any measurement or on the verdict.",
  },
];
