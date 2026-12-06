/**
 * AR-5 commit record and post-run notes. Written after the run commit; nothing sealed changes. The seal commit holds the
 * preregistration and the sealed code; the calibration commit holds only the calibration artifact; the run commit holds
 * only the test fixture.
 */
export const AR5_BASE_COMMIT = "94a22d09b2e9902d184feeca5dba4580763a399c";
export const AR5_SEAL_COMMIT = "6826a991cb79cf84e9117edc4e620da3d6045c41";
export const AR5_CALIBRATION_COMMIT = "26385a72c5e84bd45f0da76dc2a4adea34e61f22";
export const AR5_RUN_COMMIT = "8b76bf74f3f5d2384ee3ef5e8280aaa2712dd6e8";

export type PostRunNoteAR5 = { readonly id: string; readonly found: string; readonly note: string };

export const POST_RUN_NOTES_AR5: readonly PostRunNoteAR5[] = [
  {
    id: "N1",
    found: "after the run, while reading the evaluation",
    note: "Selection alone paid: the adaptive arm's measured trials totalled 19.0644, below every fixed arm (best fixed w4 25.0091), a saving of 5.9448 over the 10 measured rounds. The pre-registered calibration (learning) cost, 14.6014, is larger than that saving, so the adaptive total is 33.6658 and the verdict is NOT MET; the bootstrap 95% CI of (best fixed - adaptive), calibration included, is [-10.4364, -6.6507], entirely below 0. Simple arithmetic on the recorded totals (not a measurement): at the measured saving of about 0.59 per round, the calibration would be repaid after about 25 rounds of this suite.",
  },
  {
    id: "N2",
    found: "after the run, while reading the adaptive decisions",
    note: "The memory rule locked in a worse allocation on t-chain-96x3000. Round 1 chose w4 (calibrated prediction 0.2245); that trial measured 0.3459 (the fixed w4 arm measured 0.2475 in the same round). From round 2 on, the remembered 0.3455 replaced w4's prediction, w8's calibrated 0.2257 won, and w8 stayed chosen through round 10 because the rule never re-tries an allocation remembered as costly. Adaptive total on that job 3.2421 vs fixed w4 2.7391.",
  },
  {
    id: "N3",
    found: "after the run, while reading the adaptive decisions",
    note: "The memory rule corrected a wrong calibrated choice on t-matmul-520: round 1 chose inline (predicted 0.1440 vs w4 0.1665) and measured 0.1800; from round 2 the remembered inline cost made w4 the choice for rounds 2-10. Adaptive total on that job 1.5069 vs inline 2.3940 and fixed w4 1.3643.",
  },
  {
    id: "N4",
    found: "after the run, while reading the per-job totals",
    note: "On the five tiny jobs the adaptive arm always chose inline (the cheapest) but paid its orchestration on top (decision, `.self()` memory read and write): for example t-matmul-48 0.0121 vs inline 0.0032 over 10 rounds. Over all 130 adaptive trials: decision 0.0046 s, memory read 0.0417 s, memory write 0.0568 s of wall-clock.",
  },
  {
    id: "N5",
    found: "after the run, while re-reading the sealed machine inventory",
    note: "The sealed inventory field vulkan_icd = true records only that the directory /etc/vulkan/icd.d exists; it is empty (no ICD manifest), as the sealed GPU statement says. There is no GPU device (no PCI display-class device, no /dev/dri, no /dev/nvidia*, no nvidia-smi). Not a change to any sealed file.",
  },
  {
    id: "N6",
    found: "after the run, while reading the noise and memory fields",
    note: "The noise rule passed (mean foreign load 0.171 cores, max 0.219). Per-trial 1-minute load averages ranged 1.65-3.62; they include this run's own worker threads. The memory budget (1 GiB) never excluded an allocation. Secondary figures (no verdict): pure wall-clock, adaptive with calibration 22.2475 s vs best fixed w4 16.1263 s; core-seconds, inline lowest at 25.1699 vs adaptive with calibration 91.3460.",
  },
];
