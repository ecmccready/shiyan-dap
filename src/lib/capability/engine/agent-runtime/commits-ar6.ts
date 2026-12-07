/**
 * AR-6 commit record and post-run notes. Written after the P2 commit; nothing sealed changes. The seal commit holds the
 * preregistration and the sealed code; the calibration commit holds only the P0 calibration artifact; the P1 commit holds
 * only the P1 fixture and the durable snapshot; the P2 (run) commit holds only the final fixture.
 */
export const AR6_SEAL_COMMIT = "fef415c072e2e71ce601335a6a4716ce234a119c";
export const AR6_CALIBRATION_COMMIT = "d74546fe8f7ff14030bd5864e983208a4330f094";
export const AR6_P1_COMMIT = "c942a29ed9734a9e1c0ee63226ac1db7b70e29dd";
export const AR6_RUN_COMMIT = "7c61a079a6376b17f6b625dcc19b2575f857803b";

export type PostRunNoteAR6 = { readonly id: string; readonly found: string; readonly note: string };

export const POST_RUN_NOTES_AR6: readonly PostRunNoteAR6[] = [
  {
    id: "N1",
    found: "during P1, in the launcher log",
    note: "P1 round 14 (global round 14) spent 50.1 s preparing its inputs and references (every other round took 5-7 s). Preparation is outside every timed trial and is not charged to any system; that round's trials took 11.7 s and its foreign load was 0.21 cores. The likely cause is the virtual machine being descheduled briefly (the AR-5a note N3 saw similar symptoms). Nothing was re-run.",
  },
  {
    id: "N2",
    found: "after the run, while splitting each total into its fixed part and its rounds",
    note: "The whole MET margin comes from the structural advantage that was disclosed before the run: the integrated system skips recalibration after the restart. Inside the rounds it was not cheaper than the AR-5a adaptive baseline without durable memory. P1 rounds: integrated 92.9520 vs adaptive-nm 93.2681. P2 rounds: integrated 94.1161 vs adaptive-nm 91.0860, so the integrated system was 3.0301 MORE expensive per process in its rounds. Fixed costs: integrated P1 15.1348 (P0 calibration 15.1288 + initial persist + load), P2 0.0364 (durable load only); adaptive-nm recalibrated at 14.4490 (P1) and 13.7500 (P2). Total gap 10.3137 = P1 -0.3697 + P2 10.6834. The extra integrated overhead is memory read (recall + A3 audit over a store that grows with the run: 1.85 s vs 0.80 s), durable persists (0.97 s in P1, 1.87 s in P2), and different allocation choices on a few jobs. In P2, t-sort-12m cost 0.634 more and t-matmul-520 0.454 more, while t-chain-96x3000 cost 0.539 less. Against every fixed arm, the integrated system also won inside the rounds (for example, w4: P1 gap 11.7214, P2 gap 25.2450).",
  },
  {
    id: "N3",
    found: "during P2, from the orchestration side",
    note: "The tool call that was waiting on the P2 launcher was aborted at about 13:46 PT, during P2 round 32. Only the wait was cut off. The P2 process itself (pid 446611, spawned 13:37:23 PT) was not killed: it kept running, finished all 47 rounds and the probes, exited 0 at 13:51 PT, and the launcher sealed ar-6.json from it. There was exactly ONE P2 attempt; nothing was retried or re-run. The durable file in /workspace/ar6-run-data changed only through that P2's own per-round persists, which the protocol declares. The final fixture records the loaded sha256 as ac4b9240..., equal to the committed P1 snapshot.",
  },
  {
    id: "N4",
    found: "after the run, reading the ROE decisions",
    note: "1222 ROE decisions over both processes: 1081 retained, 141 rejected, all for zero improvement (I_t = 0, i.e. the posterior was no closer to the measured cost than the prior). None was rejected by the safety, budget or idempotency gate. Mean delta_e 0.0013. No attempt was killed in either process. Noise: mean foreign load 0.238 cores, max 0.533 (passed).",
  },
];
