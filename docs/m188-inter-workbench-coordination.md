# M188 — Autonomous Inter-Workbench Coordination (`aethel.inter-workbench-coordination/1`)

## Purpose

M188 establishes the first-vertical internally interacting ecosystem of **four specialized Workbenches coordinated by Workspace A** across the closed eight-stage loop:

`Discover -> Delegate -> Exchange -> Execute -> Verify -> Measure -> Learn -> Recurse`

## Specialized Workbenches & Truth Boundaries

1. **`wb-compute-discovery` (Agent A — `CPU_LIVE`):** Proposes ranked compute workload opportunities with SHA-256 provenance and updates persisted opportunity-ranking priors from verified `CPU_LIVE` outcomes.
2. **`wb-silicon-architecture` (`SIMULATION_ONLY`, `evidenceOnly: true`):** Emits advisory architectural modeling notes strictly tagged `SIMULATION_ONLY`. Never executes live customer compute and never substitutes for `CPU_LIVE` execution or verification.
3. **`wb-execution-optimization` (`CPU_LIVE`):** Executes real host CPU workloads via M180/M172 deterministic kernels with a bounded, hash-chained per-Workbench experience ledger.
4. **`wb-independent-verification` (Agent B — `CPU_LIVE`):** Independently verifies every exchanged execution artifact against the independent M172 reference oracle before any experience admission or cost commitment.

## Modules

- `src/lib/inter-workbench-coordination/contract.ts` — Contract schemas, truth boundaries, human-approval policy, artifact/delegation/audit/evidence types.
- `src/lib/inter-workbench-coordination/registry.ts` — Persistent Workbench identities, cryptographic manifests, sealed `ArtifactEnvelope` verification, RBAC & tenant isolation, isolated failover provisioning, and privileged recovery.
- `src/lib/inter-workbench-coordination/coordinator.ts` — Workspace A 8-stage coordinator, universal failure containment, atomic on-disk persistence with tamper detection, hash-chained audit trail, discovery prior learning, and reconciled portfolio evidence bundle.
- `src/lib/inter-workbench-coordination/index.ts` — Barrel exports.
- `scripts/check-m188-inter-workbench-coordination.ts` — Verification suite (`C1-C8`).

## Verified Gates (`C1-C8`)

- **C1:** Persistent identities & manifests for all 4 Workbenches (`wb-silicon-architecture` strictly `SIMULATION_ONLY`), fail-closed RBAC and cross-tenant delegation refusal (`0` CPU work).
- **C2:** Full 8-stage loop across all `5/5` `CPU_LIVE` families (`int-matmul`, `int-gram`, `int-sort`, `modp-convolution`, `modp-poly-square`) with sealed provenance chains, idempotent replay, and strict `SIMULATION_ONLY` separation.
- **C3:** Sealed artifact exchange tamper (`REJECTED_ARTIFACT_TAMPER`) and cross-tenant (`REJECTED_CROSS_TENANT_ARTIFACT`) rejection with `0` CPU work and `0` charge.
- **C4:** Independent Agent B verification failure containment (corrupted output rejected, `0` bad charge, `0` unverified admission, quarantine + isolated failover `wb-execution-optimization-02` bit-exact commit), unexpected exception containment, and `RECOVERY_OPERATOR`-only recovery.
- **C5:** Durable crash-restart from atomic disk store with `5/5` bit-exact oracle matches, `5/5` lower Run 2 `CPU_LIVE` compute cost, and measurably updated `wb-compute-discovery` ranking priors.
- **C6:** Causal ablation (clearing execution experience returns execution to cold cost while preserving provenance and audit chain integrity).
- **C7:** Provenance completeness, 1-byte tamper detection on persisted store and audit chain, reconciled portfolio `Verified useful outcomes / Total compute cost`, and SHA-256-sealed evidence bundle.
- **C8:** Repo hygiene & honesty boundaries (`0` sealed-path edits, `0` deletions, `0` banned terms, `0` TypeScript `any`, `Acquisition gate LOCKED (0 of 5)`).

## Honest Scope Limits

- Live customer execution substrate is real host CPU only (`CPU_LIVE`); GPU and TPU remain `NOT_AVAILABLE`.
- `wb-silicon-architecture` outputs are strictly `SIMULATION_ONLY` advisory evidence and never substitute for live compute.
- Workloads are controlled, deterministic M180/M172 benchmark families on a single host, not external customer production traffic.
- Persistence uses local filesystem atomic JSON writes with SHA-256 seals; multi-instance cloud persistence is provided by M185 (`aethel.cloud-persistence-neon/1`).
- External communication and external commitments remain disabled by default and require explicit human approval.
- Virtual Silicon remains `SIMULATION_ONLY`, 4D-SCP remains `STUB_ONLY`, physical chip remains `NOT_ESTABLISHED`, acquisition gate remains `LOCKED (0 of 5)`, and physical board remains `"needs real board"`.
