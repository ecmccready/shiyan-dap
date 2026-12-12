# aethel.exec/1 — Aethel Node production execution contract (frozen)

Status: FROZEN (owner decisions 1 and 2, turn pt34u). Base: origin/main 355f0aba (#135, ACV-2.8 SEALED_MET).
Scope page: Aethel Node Production Execution Contract — Frozen Scope & Acceptance Gates.

## What it is

A stateless, tenant-authenticated advisory that connects the sealed ACV-2.8 predictive selector to Aethel Node's
execution contract. It is a sibling of `aethel.run/1` and Platform Contract 1.1, which are not changed.

- Library: `src/lib/aethel-exec/` (`adviseEngineSelection`, `selectFrames`, `substrateTable`, `validateExecRequest`).
- Route: `POST /api/v1/exec/advise` (`src/app/api/v1/exec/advise/route.ts`), the single named route exception
  `AETHEL_EXEC_ROUTE` in `scripts/aethel-exec-paths.ts` (AR1_ROUTE precedent).
- Checks: `npm run check:aethel-exec` (gates G1–G9, G11, G13, G14); command runs for G0, G10, G12 are recorded in
  `reports/aethel-exec/gate-runs.json`.

## Request

```json
{ "contract_version": "aethel.exec/1", "request_id": "exec-001", "events_per_frame": [3, 3, 3, 20, 3] }
```

- `request_id`: `^[A-Za-z0-9][A-Za-z0-9_-]{0,63}$`.
- `events_per_frame`: 1..1024 integers, each 0..256 (D = 256, the sealed element count; the largest sealed frame had 243 events).
- Body at most 65,536 bytes. Unknown fields are rejected, including caller-supplied tenant, codes, verdict, hashes, substrates or evidence.

## Response (200)

Per-frame selector code (0 lookahead→N=4, 1 lookahead→K1 replay, 2 K1-direct, 3 K1-direct escaped to N=4), the server-derived
tenant, a six-substrate table copied from `SUBSTRATES` (every `timing_ms` null), the hardware status, all claim flags false,
the cited ACV-2.8 provenance, and `request_sha256` / `response_sha256` over canonical JSON. No clock, randomness,
environment, storage or network is used, so the same request gives the same bytes.

## Errors

503 `AUTH_NOT_CONFIGURED` · 401 `UNAUTHENTICATED` · 400 `INVALID_JSON`, `PAYLOAD_TOO_LARGE`, `INVALID_SUBMISSION`.
Authentication is checked before the body is read; the tenant comes only from the bearer key (`AETHEL_TENANT_KEYS`).

## Boundaries

- CPU is the only substrate that executes customer workloads. GPU and TPU: NOT_AVAILABLE. Virtual Silicon: software simulation only.
  4D-SCP STUB (power: needs real board; acquisition gate LOCKED (0 of 5)). Physical chip: NOT_ESTABLISHED.
- Nothing is executed for a call: `executed: false`, `executed_on: "software-model"`, `delivered_output: null`.
- The selector is a line-for-line port of `selectorModel` in `scripts/acv-2-8-predictive-drive.ts`. It imports nothing; the
  constants are mirrored and parity-checked against the sealed `MECHANISMS` (G3), and it reproduces all 1,440 recorded RTL
  selector codes of the dev and held-out runs (G2). The sealed ACV-2.8 surface stays unimported by app routes.
- Untouched: Level 4 (`src/lib/level4/**`, `src/app/api/level4/**`), RTL (`hw/scp4d/**`), the 26 ACV-1 hash-pinned
  `src/lib/aethel-v1` files, the 12 ACV-2.8 sealed files, the ACV-2.7-SCP residual (7fd9f779…), TRC-1 history, `src/scp/**`,
  `src/core/**`, and every existing page and component.

## Evidence policy

This contract makes no new measurement. Every performance figure it returns is cited from the ACV-2.8 seal
(seal SHA-256 902f03adf9448dc9b43a9395b972ee8364e9e7376ec4e361091de09f0153628d) and is compared with
`reports/acv-2-8/` by `check:aethel-exec`. No new seed block is opened.
