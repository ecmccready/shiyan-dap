# M671-M674 offline replay of the M670 search trials

Evidence label: **RETROSPECTIVE_REPLAY**. This is not a new CPU_LIVE result and not held-out evidence. No benchmark was run. Every number comes from the 288 search trials logged in the sealed M670 receipt (PR #690, head `ec964119`).

- Protocol, committed before any comparison: `src/lib/autonomous-heterogeneous-compute/receipts/m671-m674-replay-protocol.json` at commit `6d95bfbc`.
- Replay receipt: `src/lib/autonomous-heterogeneous-compute/receipts/m671-m674-replay-receipt.json`, seal `d4573a9e91c4...`.
- Reproduce (offline, no benchmarks): `npx tsx scripts/check-m671-adaptive-replay.ts`. It verifies the protocol is unchanged since `6d95bfbc`, the M670 receipt is unchanged, and recomputes the replay.

## What the data could and could not support

- 288 trials = 3 models x 4 searching arms x 24 runs, all on one tuning task (medium_extract, one question).
- Within a model the arms barely overlap: smol135-q4 shares 1 setup between arms, smol360-q4 shares 2, qwen05-q4 shares 0. A replay can only stop, reorder or re-rank settings that were actually measured, so it cannot test a policy that would have chosen different settings.
- Exactly 15 setups were measured on all three models. They are the fixed opening probes of EXPERT_SCRIPTED and SHIYAN_EARLY_STOP, and all 15 are disqualified on smol135-q4 by quality failures.
- The search phase waited for an idle host before each arm, but logged no per-trial or post-search load or contamination check. The held-out phase was disturbed by a host process, so the search trials may have been disturbed too. They cannot be shown clean. The measured noise floor is 3.89%.
- Repeat structure: in the 36 confirmation triples, the first of the three repeats is about 2.02x the median of the next two (serving wall; CPU time moves with it), and stage-1 single runs are about 1.83x that warm median. This dwarfs the 3.89% floor. The pre-registered reference score therefore uses the last two repeats of each confirmation triple; a sensitivity using the median of all trials is reported beside it.
- Held-out cases only measured each arm's final selection and were disturbed, so they are not used to score the replay. A setting chosen by an early stop has no held-out measurement.
- Quality failures stay disqualifying: a setup with any failing search trial on a model cannot be selected. Disqualified setups: smol135-q4 39 of 59, smol360-q4 0 of 58, qwen05-q4 6 of 60.
- Three models on one host and one task: any cross-model statement is weak generalization evidence.

Wall time, CPU time, load time and memory are kept separate. Search cost is charged in full (serving wall + load for every trial a policy runs).

## Results against the pre-registered thresholds

| Idea | Verdict | Key numbers |
| --- | --- | --- |
| M671 adaptive budget | PASS on preset gates, but no advantage over fixed 24 | Median 11.5 trials vs 24; median regret 0.15%; 0 quality failures; total cost at 10,000 jobs below patience and below random-order adaptive. Paired against fixed 24, median total-cost change -0.06% at 10,000 jobs (-0.6% at 1,000, +0.1% at 100,000). Regret above the 3.89% floor in 5 of 12 sequences (up to 41.7%). |
| M672 cost-surface model | DROP | Pooled median absolute relative error: surface 42.7%, nearest 50.6%, random 82.0%. Beats nearest on only 1 of 3 models (smol360-q4 30.2% vs 53.2%; smol135-q4 60.4% vs 56.3%; qwen05-q4 53.9% vs 36.6%). Sensitivity: surface 38.0% vs nearest 32.9%. |
| M673 adaptive allocation | SKIPPED | See below. |
| M674 cross-model transfer | DROP | Regret-curve mean, transfer / cold start / scrambled: smol135-q4 0.076 / 0.232 / 0.098; smol360-q4 0.074 / 0.115 / 0.207; qwen05-q4 0.468 / 0.240 / 0.148. Pooled 0.206 / 0.196 / 0.194. |

### M671 detail

The adaptive rule met all five preset gates, and the sensitivity scoring also passes. The gates compared it with patience and random order, not with fixed 24 on total cost. Paired per sequence, its full cost (search charged in full plus jobs times the selected setting's reference score) is essentially the same as fixed 24, and in 5 of 12 sequences it picked a setting more than 3.89% worse. Patience stopped earlier (median 7.5 trials) with median regret 3.6%. One sequence shows negative regret because the fixed-24 selection rule picked a setting whose confirmation median looked best but whose warm reference score was worse. Because the result depends on noisy single-run screening measurements and shows no cost advantage over fixed 24, M671 is not treated as real signal.

### M673

Skipped. M672 was dropped, and M671's preset pass did not come with any full-cost advantage over fixed 24, so neither showed real signal. Replay also cannot evaluate sending trials to settings that were never measured.

## Decision

Drop M672 and M674. Do not carry M671 forward on this evidence. No M675 timed test is recommended for these ideas.

If a timed test is still wanted later, the smallest design that could change the answer is a measurement-quality test, not an adaptive-policy test: on a quiet host, repeat the same setup many times to find out why the first confirmation repeat is about 2x slower, and log load and contamination for every search trial. About 3 setups x 10 repeats x 3 models is roughly 90 short runs, well under an hour of machine time, but only while the host stays idle. Only after search measurements are repeatable within the noise floor would an adaptive-budget comparison be worth timing.

Customer savings remain `UNMEASURED_UNTIL_CUSTOMER_RUN`.

CPU is the sole live customer execution substrate · GPU/TPU NOT_AVAILABLE · Virtual Silicon SIMULATION_ONLY · 4D-SCP STUB_ONLY · Physical chip NOT_ESTABLISHED · Acquisition gate LOCKED (0 of 5) · Physical board remains "needs real board".
