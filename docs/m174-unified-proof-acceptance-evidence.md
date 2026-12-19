# M174 — Unified Proof & Acceptance Evidence Surface (`aethel.unified-proof-evidence/1`)

Base: `origin/main` `9a060fd7` (merge of PR #173). Scope: strictly additive, read-only UI. Zero DB migrations, zero new
API routes, zero sealed-path edits. Physical board remains "needs real board".

## What it shows

One read-only card, `<UnifiedProofEvidenceCard />`, mounted once in the root layout (`src/app/layout.tsx`) after the two
earlier read-only evidence cards (PR #163 and PR #166). Like those cards, it is path-gated with `usePathname()` and renders
only on the exact paths `/workbench/proof` and `/workbench/acceptance`. It never renders on the front page Commercial
Entry (Compute/Silicon owns the front page) and it does not touch any vertical content (Physical AI/Robotics,
Telematics/Governance, Medicare).

- **Panel 1 — Live Customer Execution (`CPU_LIVE`, `liveCustomerEligible: true`)**: the `aethel.execution/1` 9-stage
  protocol (`DECLARE → CHARACTERIZE → SELECT → EXECUTE → VERIFY → MEASURE → COMMIT → GENERALIZE → RECURSE`), the M173
  `CPU_LIVE` operational ledger (23 verified receipts, 64,024 verified useful outcomes, 24,388,505 total compute cost,
  aggregate 0.002625 Verified useful outcomes / Total compute cost, ledger seal `b98986be589bfa1c…`), per-family
  Round 1 → Round 2 Workspace A `self()` progression for all 5 BYOB families, and the M172 (`8ba70d98…`) and M173
  (`f0705078…`, P1–P7 7/7 PASS) bundle references.
- **Panel 2 — Separate Virtual-Silicon Research Evidence (`SIMULATION_ONLY`, Not Live Customer Execution,
  `liveCustomerEligible: false`)**: V1.5 4D-SCP virtual sufficiency proof (G1–G7 7/7 PASS, 14/14 live Icarus Verilog 12.0
  RTL co-sim vectors, cold-restart persistence, clean-env G6 reproducibility, explicit physical-testing boundaries,
  bundle `1568b0c7…`); recursive Sierpiński tetrix (`d = 0..3` → 1, 4, 16, 64 chips; 64/64 bit-exact; 8/8 recursive fault
  recovery; honest crossover: d=0 wins total compute cost across all 4 regimes, `vertex_bridged` wins shallow depth,
  `cavity_hubbed` wins d=3 relational on both cost and latency; bundle `0f25c0bd…`); tetrahedral 1–8 chips
  (`822f611f…`); M173 research ledger seal `00654d4c…`.
- **Footer**: the immutable hardware and commercial boundary strip.

Commercial metric copy: **Verified useful outcomes / Total compute cost**, toward solving the compute cost problem. No
achieved-savings claims and no accelerator performance claims.

## Files

| File | Purpose |
| --- | --- |
| `src/lib/unified-proof-evidence/contract.ts` | Browser-safe contract, immutable snapshot builder, `snapshotSha256` seal, separation guard |
| `src/lib/unified-proof-evidence/snapshot.ts` | Snapshot helper re-exports |
| `src/lib/unified-proof-evidence/index.ts` | Barrel exports |
| `src/components/UnifiedProofEvidenceCard.tsx` | Read-only client card, path-gated to Proof & Acceptance |
| `src/app/layout.tsx` | Two added lines: card import and card element |
| `scripts/check-m174-unified-proof-evidence.ts` | Offline verification gates U1–U7 |
| `scripts/scp4d-stub-paths.ts`, `scripts/uiux-pr2-scope-allowlist.json` | Additive declarations of the new M174 paths |

The client bundle imports only `@/lib/unified-proof-evidence`, which imports the isomorphic `src/lib/aethel-v1/sha256`
helpers and the browser-safe `src/lib/execution-protocol/contract.ts`. No `node:` imports, no storage, no network, no
writes. The displayed figures are the sealed results of M172, M173, V1.5, Tetrix and the tetrahedral fabric; the offline
check re-runs those sealed checks and proves zero drift.

## Gates (U1–U7)

| Gate | Check |
| --- | --- |
| U1 | Contract schema and strict `CPU_LIVE` vs `VIRTUAL_RESEARCH_SIMULATION_ONLY` separation |
| U2 | Exact hash and figure alignment with sealed M172, M173, V1.5, Tetrix and PR #169 bundles |
| U3 | Route scoping to Proof & Acceptance only, read-only, browser-safe client bundle, additive scope |
| U4 | Immutable hardware boundary strip and physical-testing boundaries |
| U5 | Zero banned terms and zero TypeScript untyped annotations |
| U6 | Cross-run determinism of `snapshotSha256` and `certificationBundleSha256` |
| U7 | Zero regression of the PR #163 and PR #166 offline checks against their `origin/main` baseline |

Run:

```bash
npx tsx scripts/check-m174-unified-proof-evidence.ts
npx tsx scripts/check-m174-unified-proof-evidence.ts --json
```

## Boundaries

CPU is the sole live customer execution substrate · GPU/TPU NOT_AVAILABLE · Virtual Silicon SIMULATION_ONLY · 4D-SCP STUB_ONLY · Physical chip NOT_ESTABLISHED · Acquisition gate LOCKED (0 of 5) · Physical board remains "needs real board".
