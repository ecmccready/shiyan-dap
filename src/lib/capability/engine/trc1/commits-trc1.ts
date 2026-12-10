/**
 * TRC-1 + ACVR-1 post-run pins and disclosures (written after the measured run; not sealed, not measurement).
 * All times America/Los_Angeles (PST), 2026-12-10.
 */
export const COMMITS_TRC1 = {
  base: "8a01885e7d26004a9d29975ba4b8f9d71598717f",
  tddFirst: "620b1033",
  implementation: "911d33de",
  seal: "bd6bf950a793e9fa580a951c3480a57232c095ab",
  sealedAtPst: "2026-12-10 14:41:03 PST (prereg written); seal commit 14:41:07 PST",
  p1: "7b17c3f6489175fdfd9fb93312f36e6ce61ca89a",
  p2: "237e8689",
} as const;

export const NOTES_TRC1: readonly string[] = [
  "N1 Test first: 43 architecture guarantee tests were committed (620b1033) before any implementation; three of the tests' own expected values were corrected before implementation ran (matmul counted reductions 16 -> 80, tau tie-case 0.2 -> 0.5, tau = 1.01 cost 14). One snapshot-view test was added before smoke-4 (44 tests).",
  "N2 Smoke runs (3242 seeds only, before the seal): smoke-1 14:34:53-58, smoke-2 14:36:18-23, smoke-3 14:37:50-55, smoke-4 14:40:10-16 PST. Changes before the seal: noise aggregated per round group (same thresholds); implementation overheads removed (no rule change); the stopping-depth sweep changed from D@d to E@d after smoke-3 (sealed SMOKE_DISCLOSURE_TRC1).",
  "N3 Measured run, uninterrupted: P1 (Environment A) 14:41:12-14:41:13, P2a (Environment B) 14:41:14-14:41:21, P2b (restart) 14:41:22-14:41:28, P3 (fresh process, reproduction) ended before the P2 commit at 14:41:41 PST. No executor interruption occurred between the seal and the end of the run.",
  "N4 Verdict NOT MET: G7 and G8 NOT MET; G1-G6 and G9 MET. E costs more than the dev-selected baseline B per correct outcome because the full learning charge (the development E@d sweep plus E's development pass) is added to E's held-out numerator. A descriptive figure without the learning charge is shown on the page and labelled as not preregistered; it is not a result and does not change the verdict.",
  "N5 No threshold, gate, margin, stream, seed or arm was changed after the run; nothing was re-run. Post-run files (this file, the view, the component, the page lines, the check, the paths file, the guard lines) are presentation and guards only.",
  "N6 Seed-scan allow lines for the TRC-1 fixtures were added to earlier checks next to AIR-2A's: measured floats and hashes in those fixtures may contain digits matching earlier seeds; they are not seeds. Declared in scripts/trc1-acvr1-paths.ts. The guard lines carry the comment tag \"agent-runtime family guard\", the convention AIR-1A to AIR-2A used, because check:agent-runtime accepts only tagged additions to earlier checks; the first branch suite run showed check:agent-runtime failing on the untagged lines, the tags were added (comment text only) and check:agent-runtime then passed 33/33.",
  "N7 Evidence boundary: CPU only on one virtual machine (Environment A whole 8-CPU machine, Environment B taskset 0-3); prices are declared proxies; no energy measured (power: needs real board); 4D-SCP STUB (interface analysis only, hw/scp4d/rtl untouched, no hardware claim); acquisition gate LOCKED (0 of 5).",
];
