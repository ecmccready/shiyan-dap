# M683 demonstration protocol (frozen before measurement)

- Milestone: M683 Customer Proof Kit (Commercial Proof Pipeline)
- Status: frozen before any M683 demonstration measurement
- Label: Shiyan demonstration on its own test machine, not a customer result
- customerSavingsStatus: UNMEASURED_UNTIL_CUSTOMER_RUN
- Measurement budget: at most 30 minutes in total across both demonstrations

## What is demonstrated

Two genuinely different arbitrary programs, neither a built-in Shiyan job family, each with its own answer checker:

1. Python word statistics. Current version: plain lists and dicts (`word_stats_current.py`). Candidate: `collections.Counter` with a grouped checksum (`word_stats_candidate.py`). Answer check: `check_word_stats.py`, which recomputes the expected line independently and requires an exact match. Input size 800000 words.
2. Node.js record aggregation. Current version: parallel arrays and a Map (`records_current.mjs`). Candidate: record objects and plain-object grouping (`records_candidate.mjs`). Answer check: `check_records.mjs`, which recomputes the expected aggregate independently and requires an exact match. Input size 1500000 records.

Both current versions are ordinary, reasonable implementations. Neither is deliberately slowed down.

## Rules fixed in advance

- Configs: `demo-1-word-stats.config.json` and `demo-2-records.config.json` in this folder.
- Search: 3 paired runs per candidate, seed 683001 (demo 1) and 683002 (demo 2). Search only chooses a candidate.
- Confirmation: 8 fresh paired runs, seed offset by 7919 inside the kit. Only confirmation decides the verdict.
- Noise floor: 2.0% (M675 minimum). Cache state NEW_INPUT, lifecycle STEADY_STATE.
- Verdicts come from M675 `runPairedCommandComparison`: BETTER, NO_CLEAR_DIFFERENCE, WORSE, INCONCLUSIVE.
- A candidate that fails any answer check is never recommended.
- Full cost counts the answer precheck, every search attempt, failed attempts, disturbed attempts, and reruns.
- Each demonstration is run once. There is no rerun to obtain a different verdict. Whatever result occurs is reported, including no improvement.
- Runs execute under `flock /tmp/shiyan-quiet.lock`.
