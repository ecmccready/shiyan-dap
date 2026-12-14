# Customer Execution v1 — Phase 3.1: statistically sound CPU arm selection

Phase 3 picked an arm after one sample per arm. Phase 3.1 keeps the same arms, cohort, correctness gate and storage,
and changes only **how much evidence a pick needs** and **how the evidence is kept fresh**. New runs record policy
`aethel.arm-select/2`. Runs recorded under `aethel.arm-select/1` (Phase 3) and Phase 2 runs (no policy) stay valid evidence.

No endpoint, table or migration changes. Everything new lives inside the existing `event_json`. Code:
`src/lib/customer-execution/arm-selection.ts` (`chooseArmV2`, `armSelectionRecordV2`, `armComparison`) and one call site in
`execute.ts`.

## Constants

- `MIN_SAMPLES = 3`: a winner is `settled` only when every eligible arm has at least 3 verified samples.
- `RESAMPLE_EVERY = 5`: once settled, every 5th cohort run is a scheduled resample.

## Cohort run number (exact definition)

`cohort_run_number` = number of completed, executed runs in the arm cohort (VERIFIED plus gate-FAILED, any policy
version, any workload of the cohort) + 1. The arm cohort is unchanged from Phase 3: same tenant, same family, exact same
size (int-sort: same distribution). Runs that never executed (input integrity failure) do not count.

The cadence is per cohort rather than per workload (`run_index`) because selection itself is per cohort: a tenant who
submits many workloads of the same spec still gets a resample every 5th run of that cohort, and the number is derived
from the append-only history, so it is deterministic and reproducible from the events.

## Policy `aethel.arm-select/2` (deterministic, no random numbers)

Eligible arms are as in Phase 3: registry arms in registry order, minus the unsafe arm, minus any arm with a recorded
gate failure in the cohort (permanent). For each run, the first rule that applies decides:

1. **reference-fallback**: no eligible arm, so the reference arm runs.
2. **explore**: an eligible arm has 0 verified samples, so the first such arm in registry order runs.
3. **resample (`trigger: "min_samples"`)**: an eligible arm has fewer than MIN_SAMPLES verified samples, so the eligible arm with
   the fewest verified samples runs (tie goes to registry order). `best_arm_status` is `provisional` during this phase.
4. **resample (`trigger: "scheduled"`)**: settled, and `cohort_run_number % 5 === 0`, so the eligible arm with the fewest verified
   samples runs (tie goes to registry order).
5. **exploit**: the eligible arm with the lowest median `execution_ms` runs (tie goes to registry order). `best_arm_status` is `settled`.

Excluded and unsafe arms are never eligible, so they are never explored, resampled or exploited. Steps 2 and 3 together
are a round-robin in registry order by fewest samples. On a fresh 4-arm cohort the sequence is: cohort runs 1–4
explore, 5–12 min_samples resample (each arm reaches 3), then exploit, with scheduled resamples at cohort runs 15, 20,
25 and so on. A scheduled resample adds one sample to the least-sampled arm, so if that arm's median improves enough it
can take over the exploit pick.

`best_arm_status`: `none` (no verified sample yet), `provisional` (some eligible arm has fewer than 3), `settled` (every eligible
arm has at least 3).

## Evidence fields (new, inside event_json; all optional for readers)

- `SELECTED.selection.arm_policy`: `policy: "aethel.arm-select/2"`, `mode` (now also `resample`), `trigger` (`min_samples` |
  `scheduled`, only for resample), `cohort_run_number`, `min_samples`, `resample_every`, `resample_rule`, `best_arm_status`
  (status **before** this run), and `candidates[]`, which now also carry `samples_needed` and the min/max fields below.
- `execution.arm_comparison` (GET and execute responses), in addition to the Phase 3 fields:
  - `policy` (`aethel.arm-select/2`), `best_arm_status`, `min_samples`, `resample_every`, `cohort_runs`, `spread_note`;
  - per arm: `min_execution_ms`, `max_execution_ms`, `min_metered_cpu_ms`, `max_metered_cpu_ms`, `samples_needed`,
    `overlaps_best`;
  - `next_selection` with `mode`, `trigger` and `cohort_run_number`.
  The medians and `speedup_vs_reference_median` are kept.

`overlaps_best` is true when this arm's observed [min, max] `execution_ms` range intersects the best arm's range (the best
arm overlaps itself). It is null without samples. It compares observed ranges only. It is **not** a significance test, and no
p-values or significance claims are made. Overlapping ranges mean the measured difference is within the observed spread.

## Backward compatibility

- `/1` events and Phase 2 events are read unchanged. Evidence is derived from what actually ran (`EXECUTED.execution.arm` and
  the terminal state), never from the old recorded `candidates`, so every historical run counts. Hashes and the chain are
  unchanged, and new runs append after them.
- `chooseArm` (policy /1) is still exported and unchanged as the record of how past runs were chosen.
- Phase 3 check: its file-scope allowlist gained the two Phase 3.1 files, and its integration expectations that encode the
  /1 post-exploration step now accept the /2 equivalent when the recorded policy is /2. All /1 pure-policy tests are unchanged.
- Verified locally: Phase 2 code (`52ac5a25`) wrote run 1, Phase 3 code (`e395ffaf`) wrote runs 2–6, then this branch wrote
  runs 7–16 on the same store. The chain verified at length 48.

## Expected sequence for the live workload `wl-d379dd4c25a7d65bed1dce534b2f3163`

Known history: run 1 is the Phase 2 reference (`mm-ijk-baseline`). Runs 2–4 are /1 explore (`mm-ikj`, `mm-transpose`,
`mm-blocked32`). Runs 5–6 are /1 exploit, and from the reported `best_arm mm-transpose` and `next_selection exploit mm-transpose`,
we **assume both were `mm-transpose`**. That gives verified counts baseline 1, ikj 1, transpose 3, blocked32 1. We also assume no
other `int-matmul` size-64 workload of that tenant has executed runs (they would share the cohort).

| run | cohort run | mode | arm | counts after (ref/ikj/transpose/blocked32) | best_arm_status after |
| --- | --- | --- | --- | --- | --- |
| 7 | 7 | resample:min_samples | mm-ijk-baseline | 2/1/3/1 | provisional |
| 8 | 8 | resample:min_samples | mm-ikj | 2/2/3/1 | provisional |
| 9 | 9 | resample:min_samples | mm-blocked32 | 2/2/3/2 | provisional |
| 10 | 10 | resample:min_samples | mm-ijk-baseline | 3/2/3/2 | provisional |
| 11 | 11 | resample:min_samples | mm-ikj | 3/3/3/2 | provisional |
| 12 | 12 | resample:min_samples | mm-blocked32 | 3/3/3/3 | **settled** |
| 13, 14 | 13, 14 | exploit | lowest median | | settled |
| 15 | 15 | resample:scheduled | fewest samples (tie goes to registry order) | | settled |

That is **6 more execute calls** (runs 7–12) to reach `settled`. The local compatibility demo below reproduces exactly this sequence.

## Example output (real local runs only; filesystem backend, test tenant, int-matmul size 64 seed 7)

Fresh cohort (Phase 3.1 only). `best` is the `arm_comparison` after each run.

| run | arm | mode | execution_ms | metered_cpu_ms | output | verified | best / status |
| --- | --- | --- | --- | --- | --- | --- | --- |
| 1 | mm-ijk-baseline | explore | 3.298 | 9.055 | 92f4c50f | true | mm-ijk-baseline / provisional |
| 2 | mm-ikj | explore | 8.907 | 30.068 | 92f4c50f | true | mm-ijk-baseline / provisional |
| 3 | mm-transpose | explore | 3.176 | 5.852 | 92f4c50f | true | mm-transpose / provisional |
| 4 | mm-blocked32 | explore | 6.144 | 10.682 | 92f4c50f | true | mm-transpose / provisional |
| 5 | mm-ijk-baseline | resample:min_samples | 2.88 | 7.966 | 92f4c50f | true | mm-ijk-baseline / provisional |
| 6 | mm-ikj | resample:min_samples | 0.584 | 0.605 | 92f4c50f | true | mm-ijk-baseline / provisional |
| 7 | mm-transpose | resample:min_samples | 0.713 | 0.732 | 92f4c50f | true | mm-transpose / provisional |
| 8 | mm-blocked32 | resample:min_samples | 2.412 | 3.495 | 92f4c50f | true | mm-transpose / provisional |
| 9 | mm-ijk-baseline | resample:min_samples | 0.712 | 1.122 | 92f4c50f | true | mm-transpose / provisional |
| 10 | mm-ikj | resample:min_samples | 0.581 | 0.607 | 92f4c50f | true | mm-ikj / provisional |
| 11 | mm-transpose | resample:min_samples | 0.619 | 0.898 | 92f4c50f | true | mm-ikj / provisional |
| 12 | mm-blocked32 | resample:min_samples | 0.68 | 0.981 | 92f4c50f | true | mm-ikj / settled |
| 13 | mm-ikj | exploit | 0.557 | 0.572 | 92f4c50f | true | mm-ikj / settled |
| 14 | mm-ikj | exploit | 0.579 | 0.592 | 92f4c50f | true | mm-ikj / settled |
| 15 | mm-ijk-baseline | resample:scheduled | 2.669 | 2.688 | 92f4c50f | true | mm-ikj / settled |
| 16 | mm-ikj | exploit | 0.639 | 0.653 | 92f4c50f | true | mm-ikj / settled |

`arm_comparison` after run 16 (`best_arm mm-ikj`, `settled`, `cohort_runs 16`, `next_selection exploit` at cohort run 17):

| arm | verified | median ms | min..max ms | median cpu-ms | min..max cpu-ms | speedup vs ref median | overlaps_best |
| --- | --- | --- | --- | --- | --- | --- | --- |
| mm-ijk-baseline | 4 | 2.774 | 0.712..3.298 | 5.327 | 1.122..9.055 | 1 | true |
| mm-ikj | 6 | 0.583 | 0.557..8.907 | 0.606 | 0.572..30.068 | 4.7581 | true |
| mm-transpose | 3 | 0.713 | 0.619..3.176 | 0.898 | 0.732..5.852 | 3.8906 | true |
| mm-blocked32 | 3 | 2.412 | 0.68..6.144 | 3.495 | 0.981..10.682 | 1.1501 | true |

Every range overlaps the best arm's. The spread is dominated by JIT warm-up in one local process (first runs are slow),
which is exactly what the min/max fields are there to show. These are local timings; production numbers will differ.

Compatibility run (Phase 2 run 1, Phase 3 runs 2–6, then Phase 3.1):

| run | policy | arm | mode | execution_ms | metered_cpu_ms | output | verified | best / status |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| 1 | (Phase 2) | mm-ijk-baseline | reference | 2.903 | 7.542 | 92f4c50f | true | n/a |
| 2 | /1 | mm-ikj | explore | 2.881 | 7.599 | 92f4c50f | true | n/a |
| 3 | /1 | mm-transpose | explore | 2.752 | 5.298 | 92f4c50f | true | n/a |
| 4 | /1 | mm-blocked32 | explore | 7.002 | 14.572 | 92f4c50f | true | n/a |
| 5 | /1 | mm-transpose | exploit | 0.419 | 0.432 | 92f4c50f | true | n/a |
| 6 | /1 | mm-transpose | exploit | 2.616 | 5.521 | 92f4c50f | true | n/a |
| 7 | /2 | mm-ijk-baseline | resample:min_samples | 3.259 | 7.396 | 92f4c50f | true | mm-transpose / provisional |
| 8 | /2 | mm-ikj | resample:min_samples | 5.577 | 24.699 | 92f4c50f | true | mm-transpose / provisional |
| 9 | /2 | mm-blocked32 | resample:min_samples | 4.895 | 10.579 | 92f4c50f | true | mm-transpose / provisional |
| 10 | /2 | mm-ijk-baseline | resample:min_samples | 2.587 | 5.068 | 92f4c50f | true | mm-transpose / provisional |
| 11 | /2 | mm-ikj | resample:min_samples | 0.381 | 0.4 | 92f4c50f | true | mm-transpose / provisional |
| 12 | /2 | mm-blocked32 | resample:min_samples | 0.395 | 0.411 | 92f4c50f | true | mm-transpose / settled |
| 13 | /2 | mm-transpose | exploit | 2.754 | 5.346 | 92f4c50f | true | mm-transpose / settled |
| 14 | /2 | mm-transpose | exploit | 0.683 | 0.7 | 92f4c50f | true | mm-transpose / settled |
| 15 | /2 | mm-ijk-baseline | resample:scheduled | 0.746 | 0.761 | 92f4c50f | true | mm-transpose / settled |
| 16 | /2 | mm-transpose | exploit | 0.658 | 0.988 | 92f4c50f | true | mm-transpose / settled |

GET after run 16: run_count 16, verified 16, chain verified, length 48.

## Boundaries (unchanged)

- CPU is the sole live customer execution substrate; arm selection happens only within the CPU (`substrate_routing_changed: false`).
- GPU/TPU NOT_AVAILABLE; Virtual Silicon SIMULATION_ONLY; physical chip NOT_ESTABLISHED.
- 4D-SCP STUB_ONLY; physical board "needs real board"; acquisition gate LOCKED (0 of 5).
- All timings are server CPU measurements. The arm choice is a software implementation choice, and no hardware claim is made. No
  sealed contract (Level 4, `aethel.run/1`, `aethel.exec/1`, TRC-1, ACV-1..2.8) and no migration file is changed.

## Verification

`npx --yes tsx@4 --tsconfig ./tsconfig.json scripts/check-customer-execution-v1-phase3-1.ts` checks the resample cadence,
provisional to settled, min/max and overlaps_best against the stored events, excluded and unsafe arms never resampled, compatibility
with Phase 2 + /1 history, the chain, tenant isolation, boundaries and the file-scope allowlist. The Phase 1, 2 and 3 checks also pass.
