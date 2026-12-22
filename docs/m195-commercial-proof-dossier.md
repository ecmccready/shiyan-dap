# M195: Live Commercial Proof & Acceptance Dossier (`aethel.commercial-proof-dossier/1`)

M195 produces one signed, customer-ready Compute Optimization (front door: `COMPUTE_SILICON`) Proof & Acceptance dossier by executing the live first-vertical services end to end:

- **M188** `InterWorkbenchCoordinator`: four Workbenches coordinated by Workspace A through the 8-stage loop `DISCOVER -> DELEGATE -> EXCHANGE -> EXECUTE -> VERIFY -> MEASURE -> LEARN -> RECURSE`.
- **M189** `ExternalWorkbenchOnboardingService`: Agent B isolated `CPU_LIVE` sandbox validation, human-approved admission, faulty candidate containment, terminal revocation.
- **M190** `AcquisitionIntelligenceService`: Agent A discovery -> Agent B isolated validation -> Workspace A decision -> recursive discovery prior ranking, fail-closed outreach gate.
- **M191** `CommercialProgressionService` (live, closing the M192 caveat): the 7-stage pipeline `COMMERCIAL_ENTRY -> WORKSPACE_A_INTAKE -> WORKBENCH_B_EXECUTION -> PROOF_EVIDENCE -> ACCEPTANCE_REVIEW -> PAID_CONVERSION_APPROVAL -> WORKSPACE_A_ACTIVE_LOOP` for all 5 `CPU_LIVE` families, plus a recursive cycle.

Core metric: **Verified useful outcomes / Total compute cost** (`outcomes/s`).

## Files (strictly additive)

| File | Purpose |
| --- | --- |
| `src/lib/commercial-proof-dossier/contract.ts` | Schema, dossier types, honest boundaries, canonical JSON + SHA-256 |
| `src/lib/commercial-proof-dossier/generator.ts` | `CommercialProofDossierService.generateDossier` / `verifyDossier`, `renderDossierMarkdown` |
| `src/lib/commercial-proof-dossier/http.ts` | Fail-closed HTTP runtime (M184 HMAC-SHA256 bearer identity, RBAC, tenant isolation) |
| `src/lib/commercial-proof-dossier/index.ts` | Public exports |
| `src/app/api/v1/orchestrator/dossier/export/route.ts` | `GET` contract + boundaries, `POST` generate & verify |
| `scripts/check-m195-commercial-proof-dossier.ts` | Verification suite `D1-D8` |

## Dossier contents

`dossierId`, `tenantId`, `vertical: "COMPUTE_SILICON"`, `workloadKind: "CONTROLLED_INTERNAL"`, `generatedAt`, `schemaVersion`, `interWorkbenchEvidence`, `onboardingEvidence`, `acquisitionEvidence`, `progressionEvidence`, `reconciledSummary` (total verified `CPU_LIVE` outcomes, total `CPU_LIVE` compute ms, reconciled `outcomesPerSec`, `unverifiedAdmissions: 0`, `nonCommittedCharges: 0`, `unauthorizedExternalActions: 0`, `acquisitionGate` `LOCKED (0 of 5)`), `honestBoundaries`, `dossierSha256` (canonical SHA-256 over the payload) and `signature` (HMAC-SHA256 over `dossierSha256`).

Only `CONTROLLED_INTERNAL` dossiers can be generated. A request for `EXTERNAL_CUSTOMER` is refused (`UNSUPPORTED_WORKLOAD_KIND`, HTTP 422) because external customer proofs require independent human attestation.

## Virtual Silicon annex

`includeVirtualSiliconAnnex` defaults to `true`. When included, Virtual Silicon evidence (`SIMULATION_ONLY`, `evidenceOnly: true`) is attached by the live M191 service only in `PROOF_EVIDENCE`, each attachment bound to its `CPU_LIVE` proof SHA-256 with `substitutesForCpuLiveProof: false`. With `false`, the dossier is `CPU_LIVE`-only and still verifies, showing Virtual Silicon never substitutes for live execution.

## HTTP API

`/api/v1/orchestrator/dossier/export`

- `GET`: contract schema, export formats, honest boundaries. Requires `orchestrator:read`.
- `POST` body `{ tenantId?, format?: "json" | "markdown", includeVirtualSiliconAnnex?: boolean }`. Requires `orchestrator:evidence`.
- `401` unauthenticated or invalid bearer; `403` cross-tenant; `422` bad format or unsupported workload kind; `503` when `AETHEL_AGENT_TOKEN_SECRET` is not configured.

## Verification

```bash
npx tsx scripts/check-m195-commercial-proof-dossier.ts
npx tsc --noEmit
npm run typecheck
npm run lint
npm run build
npx tsx scripts/check-acv-2-7-scp.ts   # exit 1, NOT MET (unchanged)
npx tsx scripts/check-acv-2-8-predictive.ts  # exit 0, MET (unchanged)
```

| Gate | Check |
| --- | --- |
| D1 | Live M188 + M189 + M190 + M191 in one dossier run; 5/5 `CPU_LIVE` families bit-exact; live M191 reaches `WORKSPACE_A_ACTIVE_LOOP` |
| D2 | Reconciled portfolio accounting; 0 unverified admissions, 0 non-committed charges, 0 unauthorized external actions; `Acquisition gate LOCKED (0 of 5)` |
| D3 | Virtual Silicon annex isolated to Proof/Acceptance; annex off yields a valid `CPU_LIVE`-only dossier |
| D4 | Human-approval fail-closed across M189, M190, M191; `executed: false`, 0 outbound comms, 0 billing writes |
| D5 | `DOSSIER_TAMPER_DETECTED` on content edits, `INVALID_DOSSIER_SIGNATURE` on signature or key mismatch |
| D6 | Deterministic Markdown with exact reconciled numbers and honest boundaries |
| D7 | HTTP `401` / `403` / `200` for `GET` and `POST` (`json`, `markdown`) |
| D8 | Sealed-path, banned-term, TS `any` and honest-scope self-check |

## Honest scope limits

- All measurements are controlled internal `CPU_LIVE` runs on the host CPU, not customer production telemetry; timings vary between runs.
- Each subsystem uses an isolated temporary local store removed after sealing; this dossier does not use cloud persistence.
- M189 external candidates are signed declared sandbox profiles executing real `CPU_LIVE` kernels; no third-party code runs and no outbound call is made.
- Human approval seals are platform HMAC records of authorization; every commitment or outreach remains `executed: false`.
- The HMAC signature proves the dossier was sealed with the platform secret; it is not external identity proof.
- No external customer has been contacted, quoted, billed or accepted.

CPU is the sole live customer execution substrate · GPU/TPU NOT_AVAILABLE · Virtual Silicon SIMULATION_ONLY · 4D-SCP STUB_ONLY · Physical chip NOT_ESTABLISHED · Acquisition gate LOCKED (0 of 5) · Physical board remains "needs real board".
