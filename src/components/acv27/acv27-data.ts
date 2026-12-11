/** ACV-2.7 page data: sealed residual outcome (reports/acv-2-7/residual.json); no held-out drive ran. Do not edit by hand. */
import type { Acv27Data } from "./acv27-data-types";

export const ACV27_DATA: Acv27Data = {
  verdict: "SEALED_RESIDUAL_MET",
  passed: 0,
  failed: 0,
  pending: 24,
  prereg: { sha256: "e2c8e50598a86acb3e242e9ba1c66e6c57c54851e0e18924c747d4e3309fd87b", sealedAtPt: "2026-12-11 15:26:08 PST", sealCommit: "20f9a8eaf09f5bd304bab6531fdec72ba3dc2477" },
  run: { objectives: 0, seeds: "58007xxx (unopened)", startedPt: null, finishedPt: null, processes: null, quietBox: null },
  economics: null,
  checks: [],
  disclosures: [
    "Outcome SEALED_RESIDUAL_MET (owner-directed, 2026-12-11): the pre-seal development overhead gate (PLANNING_COORDINATION + VERIFICATION below 90 ms and LEAVE_ALONE fixed overhead below 0.20 ms per objective on 58009xxx) was not met after one focused hotspot pass, so no ACV-2.7 held-out drive ran and the held-out seeds 58007xxx stay unopened. This is not a 24/24 acceptance pass: ACV-2.7's 24-check verdict is NOT RUN.",
    "Development overhead (58009xxx, 6 seen families): dev-0 (ACV-2.6 engine) 203.3 ms and 0.793 ms per LEAVE_ALONE objective; dev-2 181.3 ms and 0.642; dev-4 (quiet box) 210.6 ms and 0.760; dev-5 (quiet box, final tree) 206.7 ms and 0.584. Worst development regret: dev-4 sort 4.46%, dev-5 linear-solve 9.71%.",
    "Economic destination (immutable ACV-2.6 sealed held-out result, PR #131, 23 of 24 PASS, NOT MET on E3 breadth): +55.2% net over 237 objectives (95% CI of the mean saving 6.628 to 11.28 ms), +89.1% on the 4 unseen families, break-even at objective 31, worst-family regret poly-sq 5.71%, 7 of 10 families net-positive.",
    "Known bounded limitation: on this shared VM, fixed per-objective planning and verification overhead exceeds the saving on sub-millisecond LEAVE_ALONE contexts, so gram, matmul and graph-sp stay net-negative; further breadth optimization is closed.",
    "ACV-2.6 (#131) through ACV-2 (#125), ACV-1 (#124) and TRC-1 (#112–#123) are unchanged.",
  ],
};
