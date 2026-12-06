/**
 * AR-5a commit record and post-run notes. Written after the run commit; nothing sealed changes. The seal commit holds the
 * preregistration and the sealed code; the calibration commit holds only the fresh calibration artifact; the run commit
 * holds only the test fixture.
 */
export const AR5A_BASE_COMMIT = "438038fd43f30badc5ef1a311c31fd3919402b6e";
export const AR5A_SEAL_COMMIT = "464a80d9a54e8cf9be49dc6fa54a4909c563fa0a";
export const AR5A_CALIBRATION_COMMIT = "2aadee471ef1c3a08231d9bf48321592554e3ca5";
export const AR5A_RUN_COMMIT = "1d9182b61d20072f859d21ee8a63a995862b5adb";

export type PostRunNoteAR5A = { readonly id: string; readonly found: string; readonly note: string };

export const POST_RUN_NOTES_AR5A: readonly PostRunNoteAR5A[] = [
  {
    id: "N1",
    found: "after the run, while reading the evaluation",
    note: "The calibration was repaid, later than predicted. The fresh calibration cost 16.4243 (AR-5's was 14.6014), and the observed mean per-round saving was 0.5033 (AR-5: 0.5945), so break-even arrived at round 34 rather than the C / s = 24.6 rounds the AR-5 numbers implied (16.4243 / 0.5033 = 32.6). The cumulative gap to fixed w4 closed steadily (-2.30 at round 30, -0.49 at round 33), turned positive at round 34 (+0.04), and stayed positive to round 57 (+12.26). The CI lower bound, 1.2586, is modestly above 0; the CI is much wider than the predicted half-width (1.8), mostly because of round 19 (gap -4.18, note N3).",
  },
  {
    id: "N2",
    found: "after the run, while reading the per-job choices",
    note: "The AR-5 note N2 behaviour recurred, as declared (not fixed): t-matmul-520 ran w8 in round 1, inline in round 2, and inline thereafter, because a remembered cost replaces only that allocation's prediction and w4 was never tried (adaptive 10.0437 vs fixed w4 8.0060). After 32 records the store's least-recently-used eviction dropped the round-1 w8 record, which re-exposed the calibrated w8 prediction once (round 35). t-chain-96x3000 likewise tried w8 in rounds 1 and 34 and used w4 otherwise; t-sort-12m used w8 every round (39.8843 vs fixed w4 37.9897).",
  },
  {
    id: "N3",
    found: "after the run, while reading attempts and noise",
    note: "Two attempts were killed and retried, both counted in cost and verified after the retry: round 19 t-sieve-50m on the adaptive arm at w4 (bound 0.9145 s; the kill landed after 2.5772 s; retry at 3.6580 s succeeded) and round 41 t-chain-1x250000 on fixed w8 (bound 2.2906 s; killed after 3.2094 s). Kill latency beyond the bound, and round 19's machine busy seconds from /proc/stat (32.12) being below this process's own CPU seconds (37.06), which clamps that round's foreign load to 0, suggest the virtual machine was briefly descheduled. The noise rule passed (mean 0.226, max 0.500 cores) but cannot see this.",
  },
  {
    id: "N4",
    found: "after the run, while reading the memory events",
    note: "Memory cost grew with the run as declared: recall 0.6429 s and write 0.8755 s of wall-clock over 741 adaptive trials (AR-5: 0.0417 and 0.0568 over 130). The 3977 receipts refused at recall are records evicted from the 32-record store (store miss), plus the probe P1 rejection (witness, faces). 11,260 workers were spawned in total, with none alive afterwards; peak RSS was 1214 MB (process-wide).",
  },
  {
    id: "N5",
    found: "after the run, while reading the secondary figures",
    note: "Secondary figures (no verdict). Pure wall-clock: adaptive 88.51 s, plus calibration 10.32 s, is 98.83 s, against fixed w4 at 99.00 s, nearly equal. Core-seconds: adaptive 292.21, plus calibration 48.85, is 341.06, against inline at 144.67, so by core-seconds alone inline is cheapest. The verdict uses the declared price proxy, under which w4 is the best fixed arm.",
  },
  {
    id: "N6",
    found: "after the run",
    note: "Preparing fresh inputs and references took 338.76 s over the 58 rounds, uncharged and the same for every arm, as in AR-5. The run took 21.0 min (well inside the 2700 s budget; the cap of 177 rounds did not bind). Load average ranged 1.34-3.81 (it includes this run's own threads).",
  },
  {
    id: "N7",
    found: "after the run, while running every check against main",
    note: "The 5.7 MB AR-5a fixture made four older seed text scans fail by coincidence (V0.2, V1.1, V1.1a, V1.2a): some measured floating-point values contain those milestones' seed digits as substrings (for example one V0.2 seed and two V1.1 seeds). Each of the four checks gained one allowlist line for fixtures/capability/ar-5a.json; the V0.2 check is listed in AR5A_PATHS so later diff-scope checks ignore it. No fixture, seed, or sealed file changed.",
  },
];
