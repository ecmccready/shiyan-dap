# Customer Execution v1 — Phase 3: measured CPU arm selection

Phase 3 completes the original order (submission → lifecycle → **predictive selection** → Workbench execution →
verification → telemetry). Before every `POST /api/v1/workloads/{id}/execute` run, Workspace A now picks one of the
family's existing, checked CPU arms from **this tenant's own measured, verified runs**, records why, and Workbench B runs
it. The output must pass the family certificate **and** equal the reference arm's output for the identical input.

No new endpoint, no new table, no migration. Everything new is stored inside the existing `event_json` of
`shiyan.customer_workload_events` (migration 009, unchanged). Code: `src/lib/customer-execution/arm-selection.ts`
(policy), `execute.ts` (selection, gate, telemetry), `events.ts` (optional fields, `arm_comparison`).

## Arms

The arms come from the read-only registry `FAMILIES[family].arms` (`src/lib/aethel-v1/workloads.ts`, imported, not edited),
in registry order. The reference arm (`baselineArm`) is first in every family. `unsafeArm` is **never eligible**: it is
filtered out of the selectable list, listed in `never_eligible`, and `runCertified` refuses it by id.

| family | arms (registry order) | never eligible |
| --- | --- | --- |
| int-matmul | mm-ijk-baseline (reference), mm-ikj, mm-transpose, mm-blocked32 | mm-ikj-unsafe |
| int-gram | gram-naive-baseline (reference), gram-ikj, gram-transpose, gram-blocked32 | gram-ikj-unsafe |
| int-sort | sort-comparator-baseline (reference), sort-typed, sort-radix | sort-typed-unsafe |
| modp-convolution | conv-schoolbook-baseline (reference), conv-karatsuba32, conv-karatsuba64 | conv-karatsuba-unsafe |
| modp-poly-square | square-schoolbook-baseline (reference), square-karatsuba32, square-karatsuba64 | square-karatsuba-unsafe |

## Arm cohort (exact definition)

`arm_cohort_key = family + "|n=" + size`, plus `"|" + distribution` for int-sort (default `uniform`). Example:
`int-matmul|n=64`. Scope: **same tenant, same family, exact same size** (int-sort: same distribution); seeds may differ.

- Same tenant only: evidence is read from the tenant-scoped workload store and event store (`list()` /
  `listTenant()`). No other tenant's data is ever read.
- The cohort of each stored run is taken from that workload's own Phase 1 record (authoritative spec), so Phase 2 runs
  recorded before this phase count as reference-arm evidence with no rewrite.
- Every workload's events are chain-verified against its stored `record_sha256` before they count; any broken chain in
  the tenant's evidence fails closed (`422 INTEGRITY_FAILED`, nothing appended).
- This is narrower than the Phase 2 learning `cohort_key` (`int-matmul|M`, size class), which keeps its meaning.

## Policy `aethel.arm-select/1` (deterministic, no random numbers)

Per arm, from completed runs in the arm cohort (the arm that actually ran, `EXECUTED.execution.arm`):
`verified_samples`, `failed_runs` (gate failures), `median_execution_ms`, `median_metered_cpu_ms` (median of VERIFIED samples;
even count = mean of the middle two). Runs that never executed (input integrity failure) are ignored.

1. **Eligible** = selectable arms minus any arm with a recorded gate failure (`CERTIFICATE_FAILED` or `REFERENCE_MISMATCH`)
   in the arm cohort. Exclusion is permanent (derived from the append-only history).
2. **explore**: if an eligible arm has no VERIFIED sample, choose the first such arm in registry order. The first run of a
   new cohort therefore always runs the reference arm, and its reason starts with `no evidence: reference`.
3. **exploit**: otherwise choose the eligible arm with the lowest `median_execution_ms`; a tie goes to registry order.
4. **reference-fallback**: if no arm is eligible, the reference arm runs so the output stays checkable.

Every choice cites the measured samples it used (counts and medians in the reason and in `candidates`). Nothing is
predicted without a measured sample. Known limitation: exploit keeps the arm with the best median; with one sample per
arm, a noisy first sample (JIT warm-up, serverless cold start) can decide the pick until the chosen arm's median moves.
There is no periodic re-exploration in this phase.

## Correctness gate

A run is VERIFIED only if the family certificate passes **and** `output_sha256` equals the reference output for the
identical input. The reference output is, in order:

1. `self-reference-arm`: the reference arm itself ran (its own output).
2. `stored-verified-reference-run`: the `output_sha256` of an earlier VERIFIED reference-arm run of the **same workload**
   (same stored spec, same regenerated input, chain-verified evidence; `reference_run_index` names it).
3. `recomputed-reference-arm`: otherwise the reference arm is recomputed now on the regenerated input. That time is recorded
   separately as `reference_check_ms` and is **never** counted in the chosen arm's `execution_ms` / `metered_cpu_ms`.

On failure the run is `SELECTED → EXECUTED → FAILED` with `failure_code` `CERTIFICATE_FAILED` or `REFERENCE_MISMATCH`, and the arm
is excluded from that arm cohort for good. HTTP status: `201` with `run.state: "FAILED"` and `run.verified: false`, the same
contract Phase 2 already uses for a certificate failure (the run was recorded; it is not a verified result). Input
integrity failures stay `422 INTEGRITY_FAILED` as in Phase 2. The check script injects a wrong-output arm (test-only
compute hook on `executeWorkload`, never reachable from the HTTP route) and proves it is gated and never chosen again.

## Evidence fields (all inside event_json; all optional for readers)

- `SELECTED.selection`: `substrate: "cpu"`, `arm` (chosen), `arm_role` `reference` | `candidate`, `routing_changed: false`
  (unchanged meaning: substrate routing), new `substrate_routing_changed: false`, `arm_selection: true`, `arm_policy`
  { `policy`, `mode`, `chosen_arm`, `reason`, `arm_cohort_key`, `arm_cohort_scope`, `reference_arm`, `never_eligible`,
  `evidence_runs`, `candidates[]` (per-arm stats), `exploit_rule` }.
- `EXECUTED.execution`: `arm`, `execution_ms` / `metered_cpu_ms` **of that arm**, `output_sha256`, new `arm_role`, `host`
  (`vercel-serverless` | `local-node`).
- `VERIFIED|FAILED.outcome.telemetry.accuracy.reference_gate`: `reference_arm`, `reference_output_sha256`,
  `reference_source`, `reference_run_index`, `reference_check_ms`, `output_matches_reference`, `certificate_passed`, `passed`.
  `accuracy.status` gains `reference_mismatch`; `failure_code` gains `REFERENCE_MISMATCH`.
- GET and execute responses: `execution.arm_comparison` { per-arm counts and medians, `speedup_vs_reference_median`
  (reference median / arm median, **only** when both have samples, else `null`), `best_arm`, `next_selection`,
  `substrate: "cpu"`, `substrate_routing_changed: false`, `measurement` }.

All timings are server CPU measurements (Vercel serverless node runtime in production, local node in tests). The arm
choice is a software implementation choice on the CPU; no hardware claim is made. Latency/cost/learning fields from
Phase 2 keep their meaning (learning deltas vs the tenant's previous verified run in the size-class cohort).

## Backward compatibility

- Phase 2 events carry none of the new fields. They still parse (`isWorkloadEvent` unchanged), hash to the same
  `event_sha256` and chain-verify; new runs append after them (run_index continues).
- A Phase 2 reference run counts as a reference-arm sample and as the stored reference output for later candidate runs.
- Without a policy, `cpuSelection(spec)` still returns the exact Phase 2 selection; Phase 1 and Phase 2 checks pass unchanged
  (only their file-scope allowlists gained the three Phase 3 files).
- Verified locally: Phase 2 code from `origin/main` (52ac5a25) wrote run 1, then this branch ran 5 more on the same store.

## Example (real local run, filesystem backend, test tenant, int-matmul size 64 seed 7)

| run | arm | mode | execution_ms | metered_cpu_ms | output_sha256 | verified | reference |
| --- | --- | --- | --- | --- | --- | --- | --- |
| 1 | mm-ijk-baseline | explore | 3.183 | 6.266 | 92f4c50f… | true | self-reference-arm |
| 2 | mm-ikj | explore | 3.32 | 6.229 | 92f4c50f… | true | stored-verified-reference-run #1 |
| 3 | mm-transpose | explore | 3.492 | 12.61 | 92f4c50f… | true | stored-verified-reference-run #1 |
| 4 | mm-blocked32 | explore | 5.92 | 9.314 | 92f4c50f… | true | stored-verified-reference-run #1 |
| 5 | mm-ijk-baseline | exploit | 2.589 | 5.021 | 92f4c50f… | true | self-reference-arm |
| 6 | mm-ijk-baseline | exploit | 0.466 | 0.479 | 92f4c50f… | true | self-reference-arm |

Run 6 reason (verbatim): `exploit: mm-ijk-baseline has the lowest median measured execution_ms among eligible arms (...); mm-ijk-baseline (2 verified, median 2.886 ms / 5.643 cpu-ms); mm-ikj (1 verified, median 3.32 ms / 6.229 cpu-ms); mm-transpose (1 verified, median 3.492 ms / 12.61 cpu-ms); mm-blocked32 (1 verified, median 5.92 ms / 9.314 cpu-ms)`

GET `execution.arm_comparison` after run 6 (excerpt):

```json
{
  "status": "measured", "policy": "aethel.arm-select/1", "arm_cohort_key": "int-matmul|n=64", "reference_arm": "mm-ijk-baseline",
  "arms": [
    { "arm": "mm-ijk-baseline", "arm_role": "reference", "verified_samples": 3, "median_execution_ms": 2.589, "median_metered_cpu_ms": 5.021, "speedup_vs_reference_median": 1 },
    { "arm": "mm-ikj", "arm_role": "candidate", "verified_samples": 1, "median_execution_ms": 3.32, "median_metered_cpu_ms": 6.229, "speedup_vs_reference_median": 0.7798 },
    { "arm": "mm-transpose", "arm_role": "candidate", "verified_samples": 1, "median_execution_ms": 3.492, "median_metered_cpu_ms": 12.61, "speedup_vs_reference_median": 0.7414 },
    { "arm": "mm-blocked32", "arm_role": "candidate", "verified_samples": 1, "median_execution_ms": 5.92, "median_metered_cpu_ms": 9.314, "speedup_vs_reference_median": 0.4373 }
  ],
  "best_arm": "mm-ijk-baseline", "substrate": "cpu", "substrate_routing_changed": false
}
```

These are small-matrix timings on one local process with JIT warm-up; production numbers will differ. Which arm wins is
an empirical, per-cohort result and is not claimed in advance.

## Production

No migration is needed. After merge, the live workload `wl-d379dd4c25a7d65bed1dce534b2f3163` (run 1 from Phase 2, reference
arm) continues: runs 2–4 explore mm-ikj, mm-transpose, mm-blocked32 (gate: stored reference run 1, `92f4c50f…15a6`),
run 5 onward exploits. Check with `GET /api/v1/workloads/{id}` → `execution.arm_comparison`.

## Boundaries (unchanged)

- CPU is the sole live customer execution substrate; arm selection happens only within the CPU (`substrate_routing_changed: false`).
- GPU/TPU NOT_AVAILABLE; Virtual Silicon SIMULATION_ONLY; physical chip NOT_ESTABLISHED.
- 4D-SCP STUB_ONLY; physical board "needs real board"; acquisition gate LOCKED (0 of 5).
- Not a hardware execution API; the shadow runner and engine stub stay unreachable. No sealed contract (Level 4,
  `aethel.run/1`, `aethel.exec/1`, TRC-1, ACV-1..2.8) and no migration file is changed.

## Verification

`npx --yes tsx@4 --tsconfig ./tsconfig.json scripts/check-customer-execution-v1-phase3.ts` (explore sequence, exploit choice,
determinism, gate exclusion, unsafe never eligible, Phase 2 backward compatibility, chain verification and tamper,
tenant isolation, boundaries, file-scope allowlist), plus the unchanged Phase 1 and Phase 2 checks.
