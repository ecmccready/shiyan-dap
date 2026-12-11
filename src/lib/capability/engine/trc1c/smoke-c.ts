/** Pre-seal smoke disclosure for Amendment C (written after the last smoke, before the seal; sealed with the preregistration). */
export const SMOKE_DISCLOSURE_C =
  "One pre-seal smoke on the smoke streams only (seed block 3266, 14 workloads; enterprise track on the two committed unit-journal-p1.jsonl files, 8 packets), started by hand on a quiet box, exit 0. " +
  "Before it, at 19:12:16 PST on 2026-12-10, a foreign check suite (#114's fullsuite.sh tree, pid 64230 and descendants) was paused with SIGSTOP (foreign load then about 0.09 cores); it is resumed right after the sealed drive and the pause is disclosed. No waiter of this run was alive. " +
  "smoke-1: 19:12:37-19:12:45 PST at commit 1908b190. Mechanics worked: every run correct, P3 reproduction, policy probes 6 of 6, M1 deferred checks recorded, enterprise outputs identical across arms with 6 of 6 tamper probes refused and PE3 reproduced; tau selection ran (bootstrap-averaged and argmin agreed on the smoke development set). " +
  "Gates that cannot pass on a smoke by construction stayed NOT MET (A2 needs 88 workloads; EW2 needs at least 10 packets; N2 per-record load on 41-record journals). " +
  "No gate, threshold, margin, stream, seed, ordering, restart, learning-charge or refinement rule was changed after the smoke. Smoke numbers are not evidence.";
