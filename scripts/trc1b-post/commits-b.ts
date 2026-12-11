/** Amendment B commit trail and post-run disclosures for the page (written after the run; not sealed). */
export const COMMITS_B: Readonly<Record<string, string>> = {
  smokeDisclosure: "841054c2",
  seal: "ae4d262681759212f3b2fbddf5555d82a59ab858",
  p1: "2ec818169be71a3ed5dac6492a0736443459e423",
  result: "84d00a747ef3ba0612a5a21e2feece10ab30e162",
};
export const NOTES_B: readonly string[] = [
  "The sealed drive ran once, 18:36:15-18:38:12 PST on Dec 10, exit 0, with no interruption. P1 was committed by the launcher (2ec81816) before P2a started; the result and final journals followed (84d00a74).",
  "Pause disclosed: from 18:26:52 PST until just after the drive, another run's check suite for #113 (a runrest.sh process tree) was paused with SIGSTOP on the owner's priority instruction so that the smokes and the drive ran on a quiet box; it was resumed with SIGCONT after the drive. Noise rule passed (mean 0.27, max 0.73 foreign cores).",
  "Break-even (A3, NOT MET): the cumulative primary cost never fell below the cumulative baseline within the 88 measured workloads. Bootstrap: lower bound 31, upper bound censored; not reached in 89.9% of resamples.",
  "M1 and N2 worked as designed: unit-journal LOAD per record 2.32e-6 at P2b (9418 records) and 3.43e-6 at P4 (12072 records), against #113's 3.71e-6 and 3.78e-6; 4781 and 321 deferred first-admission checks. That gain was outweighed elsewhere.",
  "Descriptive, not a gate: learning CREATE rose to 0.116245 (from #113's 0.072562) although calibration fell from 0.03223 to 0.01778; the induced sweep on the fresh development set cost 0.08016 (from 0.03332). The learned tau was 0.15 (#113: 0.7) with development depths 4,3,3,3,0,0, and the depth regret was 11.7% (A9 NOT MET; limit 10%).",
  "Learning-cost accounting, thresholds, gates, streams and seeds were left as sealed after the result. The 5% margin is unchanged. TRC-1 (#112) and #113 stay NOT MET as permanent history.",
];
