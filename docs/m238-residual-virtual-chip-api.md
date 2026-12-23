# M238 — Read-Only Orchestrator Manifest Route `/api/v1/orchestrator/residual-virtual-chip`

Pass 2, PR 6 of 10 (opens Pass 2). Contract: `aethel.residual-virtual-chip-manifest/1`.

Pass 2 carries the Recursive Residual Virtual Chip sequence (M232–M237) into commercial
proof surfaces, read-only APIs, UI/UX and the Workbench network effect. M238 is the
read-only manifest surface that later Pass 2 milestones (M239–M242) can hydrate.

Every value is a deterministic **SIMULATION_ONLY** modeled quantity. Nothing here claims a
measured GPU, TPU, FPGA, ASIC, Blackwell or physical-silicon advantage.

## Files (strictly additive, zero edits to existing files)

- `src/lib/multiscale-virtual-chip/residual-virtual-chip-manifest.ts` — unified manifest composer
- `src/app/api/v1/orchestrator/residual-virtual-chip/route.ts` — read-only GET route
- `scripts/check-m238-residual-virtual-chip-api.ts` — V1–V10 verification suite
- `docs/m238-residual-virtual-chip-api.md` — this specification

Built directly off `origin/main` (`85246571`, M235 merged). M236 (PR #254) and M237
(PR #255) were still **OPEN** at fetch time, so the composer imports only modules present on
`origin/main` and reports both slots as `PENDING_MERGE`. It never imports them, so merging
#254/#255 cannot conflict with or break this PR.

## Composition (read-only imports)

| Slot | Module | Status | Summary exposed |
|------|--------|--------|-----------------|
| M232 | `recursive-self-optimizer.ts` | PRESENT_ON_MAIN | 12-iteration `self()` run: selected scale/topology, `verified`, modeled total cost, latency, modeled `J = modeledTotalCost + 0.25·modeledLatency`, initial/final score, non-increasing flag, final 11D state |
| M233 | `residual-calibration.ts` | PRESENT_ON_MAIN | ridge residual calibration (feature dimension, λ, train RMSE before/after, model digest), held-out RMSE before/after and improvement ratio, risk-adjusted advantage `A`, 95% coverage, non-degradation, held-out gate verdict/reasons, disjointness, train/held-out provenance counts, M232 parity, preset-specific recursive `self()` calibrated run |
| M234 | `tetrahedral-topology-warping.ts` | PRESENT_ON_MAIN | 12-candidate warped ranking over K1/K2/K4/K8 × CELL/CLUSTER/GLOBAL, top candidate, `bestConnected`, congestion, algebraic connectivity, spectral headroom, warp expansion, top bottleneck and relief axes |
| M235 | `pareto-multiscale-optimizer.ts` | PRESENT_ON_MAIN | Pareto status, feasible/infeasible counts, rank-1 front, knee point, commercial-metric pick, exact hypervolume, non-bypassable verification floor (0.05) and coverage hard floor (0.10), fail-closed reasons |
| M236 | `recursive-experiment-selector.ts` | PENDING_MERGE | slot reserved, `included: false` |
| M237 | `independent-workload-validation.ts` | PENDING_MERGE | slot reserved, `included: false` |

Shared helpers: M194 `contract.ts` (`hashOf`, `CORE_VALUE_METRIC`, `HONEST_BOUNDARIES`) and
tetrahedral fabric `TETRA_FABRIC_PHYSICAL_BOARD_NOTE`.

## Workload presets (strict allowlist)

`?workload=` accepts exactly one of the six named presets taken verbatim from M235's
`M235_SWEEP_WORKLOADS`: `default`, `compute-dense`, `memory-heavy`, `communication-heavy`,
`verification-heavy`, `serial-small`. Omitting the parameter selects `default`.

Fail-closed behaviour (HTTP 400, `ok: false`):

- unknown preset (case-sensitive), empty preset
- duplicate `workload` parameter
- any query parameter other than `workload`

The `communication-heavy` preset has no feasible initial candidate for M233's calibrated
recursive `self()`. The composer records this as
`recursiveSelfOnPreset.status = "FAIL_CLOSED_NO_FEASIBLE_INITIAL_CANDIDATE"` with null
metrics instead of failing the manifest. `serial-small` surfaces M235's
`FEASIBLE_FRONT_EMPTY` status honestly.

## Deterministic digest

`manifestSha256 = hashOf(payload)` over the full canonical manifest (workload preset, module
slots, all per-module summaries, cross-module consistency, commercial framing, competence
level, honesty envelope). Each present module also carries its own `digestSha256`.
`verifyManifestIntegrity` recomputes and compares the digest. No timestamps or randomness
enter the payload, so repeated calls are byte-identical.

## Route contract

`GET /api/v1/orchestrator/residual-virtual-chip[?workload=<preset>]`

- `export const dynamic = "force-dynamic"`, `runtime = "nodejs"`
- Headers: `Cache-Control: no-store`, `X-Shiyan-Substrate: SIMULATION_ONLY`,
  `X-Shiyan-Evidence-Only: true`, `X-Aethel-Contract: aethel.residual-virtual-chip-manifest/1`
- 200: the manifest. 400: fail-closed error with `allowedWorkloads`. 500: composition failure (fail closed).
- `POST`/`PUT`/`PATCH`/`DELETE` are not exported; Next.js answers 405.
- Zero server writes, zero database calls, zero network calls, zero secrets.

## Commercial framing

- First vertical: `COMPUTE_SILICON`
- Core metric: `"Verified useful outcomes / Total compute cost"`
- Pipeline: Commercial Entry → Workspace A → Workbench B → proof → acceptance → paid conversion → back to Workspace A
- Virtual Silicon annex: `SIMULATION_ONLY`, `evidenceOnly: true`, `mixedIntoCpuLiveMetrics: false`, added evidence in proof and acceptance only
- `gateNonOverrideInvariant: true`

## Honesty envelope

`substrateMode: "SIMULATION_ONLY"` · `evidenceOnly: true` · `cpuSoleLiveCustomerSubstrate: true` ·
`measuredHardwareAdvantageClaimed: false` · `measuredHardwareAdvantageEstablished: false` ·
GPU/TPU `NOT_AVAILABLE` · 4D-SCP `STUB_ONLY` · `physicalChipStatus: "NOT_ESTABLISHED"` ·
`physicalBoardStatus: "needs real board"` · `acquisitionGate: "LOCKED (0 of 5)"` ·
Blackwell-class reference only.

Competence level: `RESIDUAL_VIRTUAL_CHIP_MANIFEST_SIMULATION_ONLY_PARTIAL_PENDING_M236_M237`.

## Verification

```
NODE_OPTIONS=--max-old-space-size=8192 npx tsc --noEmit
npx eslint --max-warnings=0 src/lib/multiscale-virtual-chip/residual-virtual-chip-manifest.ts src/app/api/v1/orchestrator/residual-virtual-chip/route.ts scripts/check-m238-residual-virtual-chip-api.ts
npx tsx scripts/check-m238-residual-virtual-chip-api.ts
```

V1 module parity · V2 pending slots · V3 digest determinism/integrity · V4 tamper rejection ·
V5 preset distinctness · V6 GET 200 + headers · V7 preset GET · V8 fail-closed 400s ·
V9 no mutation handlers/writes · V10 honesty + commercial framing.
