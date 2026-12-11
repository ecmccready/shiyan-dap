/** ACV-2.7 page data, pre-seal state (scripts/acv27-finalize.ts regenerates this file from the sealed held-out drive). Do not edit by hand. */
import type { Acv27Data } from "./acv27-data-types";

export const ACV27_DATA: Acv27Data = {
  verdict: "NOT RUN",
  passed: 0,
  failed: 0,
  pending: 24,
  prereg: { sha256: null, sealedAtPt: null, sealCommit: null },
  run: { objectives: 0, seeds: "58007xxx (reserved; not drawn)", startedPt: null, finishedPt: null, processes: null, quietBox: null },
  economics: null,
  checks: [],
  disclosures: [
    "Not sealed: the owner's pre-seal development gate (PLANNING_COORDINATION + VERIFICATION below 90 ms and LEAVE_ALONE fixed overhead below 0.20 ms per objective on 58009xxx development seeds) was not met, so no seal commit was created and no held-out drive ran.",
    "Development overhead: dev-0 (ACV-2.6 engine) 203.3 ms and 0.793 ms per LEAVE_ALONE objective; final pre-seal tree (dev-4, quiet box) 210.6 ms and 0.760 ms per objective; worst development regret 4.46%.",
    "Known limitation on this shared VM: family breadth stays at ACV-2.6's measured 7/10; earlier economic results are unchanged.",
    "ACV-2.6 (#131) through ACV-2 (#125), ACV-1 (#124) and TRC-1 (#112–#123) are unchanged.",
  ],
};
