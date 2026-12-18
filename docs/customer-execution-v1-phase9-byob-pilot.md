# Customer Execution v1 — Phase 9 BYOB reference runner and single-tenant pilot runbook

This runbook covers the outbound BYOB reference CPU runner and the single-tenant pilot smoke test that follow the Phase 9 BYOB implementation ([PR #160](https://github.com/ecmccready/shiyan-dap/pull/160)). It adds scripts and documentation only: no new endpoint, no migration change, no secret, and no billing write. Migration `010` stays unapplied until the database owner applies it.

## What is included

| File | Purpose |
|---|---|
| `scripts/byob-reference-runner.ts` | Outbound-only CPU runner. Per job it claims a lease, regenerates the input and checks `input_sha256`, runs the selected deterministic integer CPU arm, sends a heartbeat, and submits the exact `Int32Array` output (`int32le-base64`) with an `Idempotency-Key`. On an unrecoverable local error it aborts the lease (`INPUT_MISMATCH`, `UNSUPPORTED_FAMILY`, `LOCAL_OOM`, `RUNNER_SHUTDOWN`). |
| `scripts/byob-runner-offline-check.ts` | Offline acceptance check. Starts a loopback HTTP server that dispatches to the real `/api/v1/workloads` and `/api/v1/byob/**` route handlers with temporary filesystem storage. No database, no migration. |
| `scripts/pilot-byob-smoke.ts` | Live single-tenant pilot smoke test across all 5 checked families. Use only after migration `010` is applied. |

Every verified BYOB job carries the provenance label `'output verified, timing customer-reported'` and records 0 Shiyan-hosted metered CPU milliseconds. Customer-reported timings are never treated as Shiyan-measured timings.

## Configuration (environment variables only)

Values are read from the environment and are never printed, logged, or placed in URLs.

| Variable | Used by | Meaning |
|---|---|---|
| `SHIYAN_BYOB_BASE_URL` | runner, pilot | Deployment base URL. Must be https, except http for loopback. |
| `SHIYAN_BYOB_RUNNER_TOKEN` | runner, pilot (optional) | Per-runner bearer token, sent only as `Authorization: Bearer`. |
| `SHIYAN_BYOB_TENANT_KEY` | pilot | API key of the single pilot tenant. |

## 1. Offline acceptance test (run now, no migration needed)

```bash
npx --yes tsx@4 --tsconfig ./tsconfig.json scripts/byob-runner-offline-check.ts
```

It checks, across `int-matmul`, `int-gram`, `int-sort`, `modp-convolution` and `modp-poly-square`: `VERIFIED` status, the `'output verified, timing customer-reported'` label, heartbeat before submit, submit `Idempotency-Key` replay, single-integer mismatch rejection (`BYOB_OUTPUT_MISMATCH`), aborts on `INPUT_MISMATCH` and `UNSUPPORTED_FAMILY`, bearer/idempotency wire discipline, and that runner logs contain no token, key, or base URL.

Runner CLI checks that make no network request:

```bash
npx --yes tsx@4 --tsconfig ./tsconfig.json scripts/byob-reference-runner.ts --help
npx --yes tsx@4 --tsconfig ./tsconfig.json scripts/byob-reference-runner.ts --dry-run
```

## 2. Single-tenant pilot smoke test (after migration 010 is applied)

Prerequisite: the database owner has applied `db/migrations/010_shiyan_customer_byob_runners.sql` to the target database. Agents never apply it.

1. Set `SHIYAN_BYOB_BASE_URL` and `SHIYAN_BYOB_TENANT_KEY` in your shell environment. Optionally set `SHIYAN_BYOB_RUNNER_TOKEN` to reuse an existing runner; otherwise the pilot registers one runner and revokes it at the end (use `--keep-runner` to keep it).
2. Validate configuration without any network request:
   ```bash
   npx --yes tsx@4 --tsconfig ./tsconfig.json scripts/pilot-byob-smoke.ts --dry-run
   ```
3. Run the pilot:
   ```bash
   npx --yes tsx@4 --tsconfig ./tsconfig.json scripts/pilot-byob-smoke.ts
   ```
4. Read the pass/fail summary. Each family must show job `VERIFIED`, outcome `VERIFIED`, label `'output verified, timing customer-reported'`, hosted `metered_cpu_ms` 0, and heartbeat ok. The exit code is 0 only when every line passes.

To run the reference runner on its own against queued jobs:

```bash
npx --yes tsx@4 --tsconfig ./tsconfig.json scripts/byob-reference-runner.ts --max-jobs 5
```

Flags: `--once`, `--max-jobs <N>`, `--idle-exit`, `--poll-ms <ms>`, `--max-idle-polls <N>`, `--dry-run`, `--help`.

If the pilot reports storage unavailable (`503 STORE_UNAVAILABLE`), confirm with the database owner that migration `010` has been applied.

## Boundary strip

- CPU is the sole live customer execution substrate.
- GPU/TPU NOT_AVAILABLE.
- Virtual Silicon SIMULATION_ONLY.
- 4D-SCP STUB_ONLY.
- Physical chip NOT_ESTABLISHED.
- Acquisition gate LOCKED (0 of 5).
- Physical board remains "needs real board".
