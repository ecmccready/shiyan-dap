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
    "ACV-2.6 (#131) through ACV-2 (#125), ACV-1 (#124) and TRC-1 (#112–#123) are unchanged.",
  ],
};
