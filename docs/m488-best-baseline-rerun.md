# M488 accumulated-experience wins, rerun against best available baselines

This note records a stricter rerun of the six M488 `CPU_LIVE` workloads. It does not replace or reseal M488. The original proof, sources, and digests are unchanged.

GPU/TPU remains `NOT_AVAILABLE`. Customer savings remain `UNMEASURED_UNTIL_CUSTOMER_RUN`. `billingWritesEnabled`, `autoBillingAllowed`, and `autoMergeAllowed` stay false.

## How to read the published M488 percentages

The figures observed for this task were:

| Workload | Observed published gain |
| --- | --- |
| `m488-int-sort-win` | 70.42% |
| `m488-modp-convolution-win` | 53.66% |
| `m488-modp-poly-square-win` | 50.25% |
| `m488-int-matmul-win` | 17.12% |
| `m488-int-gram-win` | 8.47% |
| `m488-int-matmul-ood-nonwin` | control, baseline retained |

Those percentages, when produced by `scripts/check-m488-accumulated-experience-advantage.ts`, are live `meanNetCostReductionPct` values from one host run. They are **not** committed constants. Read them as:

1. Arm A always executes the family's `baseline_scalar` strategy (insertion sort, i-j-k matmul/Gram, schoolbook convolution/square). That is a weak reference, not the best available implementation.
2. `accumulationFullCostCpuMs` is recorded on the experience artifact and on the proof manifest, but it is **not** added into Arm B `totalFullCostCpuMs`. The published percentages therefore exclude the cost of accumulating experience.
3. If Arm B's chosen strategy is slower than the paired Arm A run, Arm B discards that attempt and re-runs the scalar baseline. The discarded attempt is not charged. That fail-closed replacement prevents a regression from appearing as a loss, and it biases the comparison toward Arm B.
4. The original fingerprint includes the workload seed, so the evaluation inputs are the same seeds used while accumulating experience.
5. A win against insertion sort or schoolbook multiplication is a win against that scalar kernel only.

Correct reading: M488 measured whether reloading a previously chosen in-catalog strategy beat the scalar baseline on the same seeds, after lookup/verification overhead, without charging learning or discarded attempts, and without comparing against V8/native sort, FLINT/NTL, or OpenBLAS.

## Where the repository currently publishes M488

The owner can apply corrected wording later. This rerun does not edit the shared files listed below.

| Location | Current wording / behaviour | Suggested corrected wording |
| --- | --- | --- |
| `README.md` (Accumulated experience, M488–M490) | "The accumulated-experience advantage proof recorded `5/5` repeatable `CPU_LIVE` wins across fresh child-process restarts (M488)." | "M488 recorded repeatable `CPU_LIVE` wins against each family's scalar baseline on the original seeds. Those percentages exclude accumulation cost and discarded fallback attempts, and they are not a comparison against the best available same-language or native implementation. See `docs/m488-best-baseline-rerun.md`." |
| `scripts/check-m488-accumulated-experience-advantage.ts` stdout | Prints `meanNetCostReductionPct` per workload after a live rerun. | Keep the live table, and add: "Percentages are versus `baseline_scalar` only; `accumulationFullCostCpuMs` is excluded from Arm B totals; discarded slower attempts are uncharged." |
| `src/lib/aethel-asset/m488-accumulated-experience-advantage.ts` | Implements the A/B proof. Sealed digest excludes wall-clock samples. | No digest change. A comment pointing at this rerun is optional and owner-applied. |
| `src/lib/aethel-asset/m489-portable-experience-eval.ts` and `/eval` | Reuses the M488 pack (`m488-pack`) and reports portable A/B receipts. | "Portable evaluation reproduces the M488 scalar-baseline A/B protocol; it does not measure best-available baselines." |
| `src/app/api/v1/orchestrator/experience-evaluation/route.ts` | Serves the M489 evaluator. | Same qualification as `/eval`. |
| `src/components/aethel-asset/PortableExperienceEvalStudio.tsx` | Studio for portable accumulated-experience evaluation. | Same qualification as `/eval`. |
| `src/components/production-launch/PilotEvaluationStudioCard.tsx` | "Portable accumulated-experience evaluation" / M488–M490 receipts. | "M488–M490 portable receipts; M488 gains are scalar-baseline A/B results." |
| `src/components/bootstrap-preseed/BootstrapPreSeedStudioCard.tsx` | "Cold Start vs. Persisted Experience measured on CPU_LIVE" (M488–M490). | "Cold start versus persisted experience against the scalar baseline, not against the best available CPU implementation." |
| `src/lib/bootstrap-preseed/m537-compounding-moat-dossier.ts` | MOAT-M488 "Accumulated-experience advantage proof". | "Accumulated-experience A/B versus scalar baseline; learning cost excluded from published percentages." |
| `src/lib/production-launch/m496-pilot-acceptance-engine.ts`, `m498-agent-proof-pack.ts`, `m501-merkle-continuity-auditor.ts` | Treat M488–M490 as verified portable proof digests. | Keep digest verification; qualify that M488 advantage is scalar-baseline A/B. |
| `packages/aethel-experience-evaluator/` | Standalone evaluator of the same A/B protocol. | Document the scalar-baseline scope in the package README when the owner next edits it. |
| `.github/workflows/ci.yml` | Runs the original M488 check. | Optional later step: `npx tsx scripts/check-m488-best-baseline-rerun.ts`. Not wired in this change, to avoid conflicting with parallel work on `ci.yml`. |

The numeric gains 70.42 / 53.66 / 50.25 / 17.12 / 8.47 are host-run observations supplied for this task. They are not stored as sealed constants in the tree. A live M488 check on another host will print different percentages.

## What this rerun does

Documented command:

```bash
npx --yes tsx@4 --tsconfig ./tsconfig.json scripts/run-m488-best-baseline-rerun.ts
npx --yes tsx@4 --tsconfig ./tsconfig.json scripts/check-m488-best-baseline-rerun.ts
```

Protocol:

- Original sizes and predeclared larger sizes.
- Identical inputs for every arm.
- Best same-language and best native baselines chosen on tuning inputs and frozen before the held-out seed is drawn.
- Held-out seed from `crypto.randomInt` after policy, memory, and baselines are hashed.
- Independent verification by the existing JS oracle and `hw/m488-best-baseline-runner/oracle.py`.
- A/A noise floor, interleaved fresh processes, bootstrap 95% confidence intervals, confirmation pass.
- Learning, exploration, lookup, verification, and discarded-attempt cost charged.
- Choosing a best-available candidate offered to Shiyan is a tie, not a win.
- Native libraries are built on the measurement host; no binary is committed.

Receipt: `src/lib/m488-best-baseline-rerun/receipts/m488-best-baseline-rerun-receipt.json`.

## Measured outcome on this host

Held-out seed `989699359` was drawn after freeze. Learning cost was `27634.56` CPU ms. Best native baselines frozen on tuning inputs: `native_radix`, `openblas_dgemm_exact`, `flint_nmod_poly_mul`. Shiyan was offered those implementations and selected them, which is a **tie**, not a win. Surviving wins: **0 / 12**. Every original M488 win candidate therefore **does not survive** once the best available baseline and learning cost are counted.

A live original M488 check on this same host still printed scalar-baseline gains: sort 67.74%, matmul 15.13%, Gram 9.05%, convolution 52.65%, square 55.90%, with the OOD control retained. Those figures remain scalar-baseline A/B results with learning cost excluded.

Shared-file follow-up left for the owner, because another agent is editing them: `README.md`, `.github/workflows/ci.yml`, the `/heterogeneous-compute` payload, and the `/heterogeneous-compute` card.
