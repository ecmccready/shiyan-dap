# Virtual Silicon V0.8 — Recursive Multiscale Integration Contract

**Status:** engineering specification; implementation and benchmark not yet verified  
**Base:** `0d05294e27eb50661939c50d296edbac93c1a52b`  
**Proposed branch:** `cursor/virtual-silicon-v08-recursive-integration`

## Purpose

V0.8 must establish whether the V0.7 Virtual Silicon unit contract can be composed recursively across two hierarchy boundaries without exposing child-private state, changing the V0.7 experiment, or confusing software operation counts with hardware performance.

V0.8 is an integration and conformance experiment. It is not a claim of a faster processor, a physical chip, a production execution path, or a customer saving.

## Repository facts that constrain this build

1. V0.7 implements a shared `TetrahedralUnit` contract for Level 0 cells and Level 1 clusters in `src/lib/capability/engine/virtual-silicon/tetrahedral-unit-v07.ts`.
2. V0.7's committed fixture records 16 tasks and 16 verified outcomes. The flat arm accounts for 1,176 operations per verified outcome; the hierarchical arm accounts for 1,362. The hierarchical/flat ratio is approximately 1.1582. Its declared accounting bound and bit-exact correctness checks pass. This is a small-scale interface test, not evidence of a speedup.
3. The separate tetrahedral engine already contains `TetrahedralLevel3Cluster` in `src/lib/capability/engine/tetrahedral/level3.ts`. It composes four Level 2 `TetrahedralCluster` instances, with four cells each. Its separate benchmark and fixture are `src/lib/capability/engine/tetrahedral/level3-benchmark.ts` and `fixtures/capability/tetrahedral-cluster-l3-v1.json`.
4. The existing Level 3 engine is related architectural work, but it is not automatically a V0.8 result. It has different types, workload allocation, evidence flow, and accounting. V0.8 must not relabel or silently reuse its results as proof of Virtual Silicon interface conformance.
5. The existing V0.7 source, preregistration, fixture, benchmark, and checker are immutable baselines for this experiment. Do not edit them to make V0.8 pass.

## Proposed V0.8 architecture

Compose four Level 1 Virtual Silicon units beneath one Level 2 parent:

- 16 Level 0 cells total.
- 4 Level 1 child clusters.
- 1 Level 2 parent supercluster.
- Each parent/child boundary uses declared ports, edges, committed views, and explicit message routing.
- The Level 2 parent must use the same public lifecycle contract as its children: load, step, commit, accept, fold, and accounting (or a versioned compatible interface with a documented reason).

The parent may call child methods through the declared interface only. It must not read child-private registers, implementation fields, witnesses, traces, or backing arrays. Seal every child behind an interface guard, as V0.7 does for Level 0 children.

The six tetrahedral bonds at each level must be explicit, deterministic, and frozen in the preregistration. Do not introduce an implicit shared bus, all-to-all communication, or uncounted side channel.

## Interface and state rules

1. Define a versioned recursive interface rather than widening the V0.7 `level: 0 | 1` type in place.
2. Use committed child ports and edge residues as the only parent-visible computational state.
3. Specify the exact backing of every parent port and edge. Do not derive parent outputs from hidden child state.
4. Freeze load, step, commit, route, fold, and aggregation order.
5. Reject duplicate lifecycle calls, invalid residues, undeclared routes, uncommitted reads, and unverified probes.
6. Preserve the V0.7 behavior and exported contracts. Add V0.8 modules alongside V0.7.

## Benchmark design

The benchmark must compare two arms on identical frozen tasks and seeds:

- **Flat reference:** 16 Level 0 units addressed directly through the same public unit contract, with the declared topology and routing performed by the flat driver.
- **Hierarchical arm:** one Level 2 parent addressed only through its public interface; it composes four Level 1 units and 16 Level 0 units internally.

The benchmark must pre-register before either arm runs:

- workload generation and seed schedule;
- cell features and expected reference outputs;
- topology and route order at both hierarchy boundaries;
- operation ledger definitions and all interface-crossing costs;
- correctness and probe-rejection rules;
- acceptance bound and exact integer comparison;
- report schema and fixture hash procedure.

The two arms must receive byte-identical task inputs. The hierarchical arm must match the flat reference for every cell state, edge residue, folded outcome, and committed result. All unverified probes must be rejected.

Count all feature crossings, publications, parent reads, directed routes, child-to-parent and parent-to-child transfers, aggregation operations, verification operations, and local computation. Do not omit an operation because it is inconvenient or label an operation count as elapsed time.

Do not reuse the V0.7 1.1582 ratio as V0.8's acceptance bound. Derive and seal a defensible V0.8 ledger bound from the declared V0.8 operation schedule before running either arm. Report the actual ratio whether it passes or fails.

## Acceptance criteria

V0.8 is **MET** only if all of the following hold:

1. The 16-cell flat and hierarchical arms execute the same pre-registered tasks.
2. All cell states, edge residues, folded outcomes, and committed outputs match exactly.
3. Every unverified probe is refused on both arms.
4. Every inter-level operation is counted and reconciles to the declared ledger.
5. The hierarchical total satisfies the pre-registered integer cost-bound comparison.
6. Repeated runs regenerate the same deterministic fixture bytes and hashes.
7. The V0.7 fixtures and checkers remain unchanged and continue to pass.
8. The separate tetrahedral Level 3 fixture remains unchanged and is not presented as V0.8 evidence.
9. The result clearly states that this is software simulation evidence, not physical hardware validation or a demonstrated speedup.

A correctness mismatch is a failure regardless of operation count. A cost-bound miss is NOT MET, not something to fix by editing the bound after the run.

## Suggested file layout

Add V0.8 files alongside V0.7:

```text
src/lib/capability/engine/virtual-silicon/
  tetrahedral-unit-v08.ts
  suite-v08.ts
  benchmark-v08.ts

fixtures/capability/
  virtual-silicon-v0.8-prereg.json
  virtual-silicon-v0.8.json

scripts/
  virtual-silicon-v0.8-benchmark.ts
  check-virtual-silicon-v0.8.ts
```

Add package scripts:

- `virtual-silicon:v0.8-benchmark`
- `check:virtual-silicon-v0.8`

The checker must rebuild the fixture from source and verify the preregistration hash, fixture hash, operation arithmetic, exact correctness, probe rejection, and regression invariants.

## README and product-surface documentation gate

Do not update the README to say V0.8 is implemented or verified until the V0.8 checker has been run successfully against the committed fixture.

After V0.8 is verified, update the README and the Virtual Silicon workbench page together so they:

- identify V0–V0.8 as implemented software milestones only where committed code, fixtures, and checks exist;
- describe V0.7 accurately as a Level 1 interface conformance experiment with 16 verified outcomes and a 1.1582 hierarchical/flat operation ratio;
- describe V0.8 using its actual measured result and acceptance verdict, including any cost-bound miss;
- distinguish the Virtual Silicon V0.8 path from the separate tetrahedral Level 3 benchmark;
- keep the 4D-SCP stub, production wiring, physical-board validation, power measurement, and acquisition gate accurately labeled;
- never imply that a software operation-count result is a hardware speedup or customer saving.

## Verification commands

Run from a complete local checkout with dependencies installed:

```bash
npm run virtual-silicon:v0.8-benchmark
npm run check:virtual-silicon-v0.8
npm run check:virtual-silicon-v0.7
npm run check:virtual-silicon
npm run check:tetrahedral-cluster-l3
```

Also run TypeScript/lint checks applicable to changed files. Record the exact commands and outcomes in the pull request. If the benchmark cannot be executed in the available environment, leave V0.8 explicitly unverified; do not manufacture a fixture or a MET verdict.

## Non-goals

- No writes to the Level 4 plant.
- No changes to production routes or tenant data.
- No physical-chip, RTL integration, board-power, or silicon-speed claims.
- No customer-savings claim.
- No clinical or PHI functionality.
- No weakening or rewriting prior benchmark fixtures.
