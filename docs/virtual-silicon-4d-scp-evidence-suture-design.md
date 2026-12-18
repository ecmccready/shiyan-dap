# Virtual Silicon + 4D-SCP Evidence-Only Suture — Design

> **STATUS: PROPOSAL / DESIGN DOCUMENT ONLY — NOT IMPLEMENTED**
>
> Base commit: `333a89d0` (`main`, after Phase 9 BYOB reference runner PR #161).
> This PR adds **documentation only**: one new file under `docs/`. Zero application code, zero new HTTP endpoints, zero database migrations, zero new secrets, zero billing writes, and zero edits to any existing file, sealed path, or historical check.

---

## 1. Status & Explicit Approval Gates

This document proposes an **evidence-only suture** between Virtual Silicon (`SIMULATION_ONLY`) and the 4D-SCP software-model shadow advisory `aethel.scp-shadow/1` (`STUB_ONLY`). The suture composes the two existing read-only evidence sources into one clearly labeled, read-only evidence bundle that may appear in Proof and Acceptance **beside** verified CPU runs, as added evidence only.

**No code for this proposal may be written or merged until the owner explicitly approves all four gates below.** Approval of this document is not approval to move 4D-SCP out of `STUB_ONLY`, and it changes no sealed result.

| # | Approval Gate | Scope Requiring Explicit Owner Sign-Off |
|---|---|---|
| 1 | **Read-only evidence bundle contract** | A new pure, deterministic composition contract, proposed name `aethel.vs-scp-evidence/1`, in a new module `src/lib/vs-scp-evidence/`. It reads already-published Virtual Silicon evidence and calls the existing `runScpShadowAdvisory` (`aethel.scp-shadow/1`), and returns one deeply frozen bundle with a deterministic SHA-256 (Section 4). It imports existing modules only and edits none of them. |
| 2 | **Proof / Acceptance UI placement** | One new read-only card component, rendered as optional added evidence on the pipeline Proof page (`/workbench/proof`) and Acceptance page (`/workbench/acceptance`), beside the verified CPU result. Whether the card also appears on `/workbench/compute-proof` and `/workbench/pilot`, where the existing `VirtualSiliconEvidenceEntry` already renders, is a separate owner choice. Nothing existing is removed, altered or relocated (Section 4.3). |
| 3 | **Offline determinism & boundary check script** | A new offline check, proposed name `scripts/check-vs-scp-evidence-suture.ts`, that verifies determinism, mandatory labels, fail-closed behavior, import isolation, and zero edits to sealed paths (Section 6.2). |
| 4 | **Zero DB migrations / zero new endpoints / zero live-execution coupling** | The implementation adds no migration, adds no `src/app/api/**` route, writes no storage, and is not imported by any live execution, BYOB, metering or arm-selection path (Section 4.4). |

If implementation later turns out to need any edit to a historical check or a scope allowlist, that need will be reported to the owner as options **before** anything is pushed. This design PR itself edits no check.

---

## 2. Commercial & Product Framing

- **Vertical separation:** Compute/Silicon owns the front page (`/`). Physical AI/Robotics (`/robotics`), Telematics/Governance (`/telematics`) and Medicare (`/medicare`) stay in their own separate vertical areas and are never deleted or merged into the Compute/Silicon pipeline.
- **Core metric:** **Verified useful outcomes / Total compute cost**, framed strictly around **solving the compute cost problem** — a problem being worked on, never presented as a realized result. This proposal states the definition only. It makes no achieved-savings claim and no silicon performance claim.
- **Commercial pipeline:** Commercial Entry (`/`) → Workspace A (`/workspace`) → Workbench B (`/workbench`) → Proof (`/workbench/proof`) → Acceptance (`/workbench/acceptance`) → Paid conversion (`/workbench/convert`) → back to Workspace A (`/workspace`). These are the steps in `src/components/nav/CustomerPathStrip.tsx`.
- **Virtual Silicon rule:** Virtual Silicon strengthens, never sacrifices, the customer pipeline. Virtual Silicon results appear **only as added evidence** in Proof and Acceptance. The measured result on those pages stays the verified run on CPU. The existing pipeline note on Proof and Acceptance (`src/components/nav/PipelineChrome.tsx`) already says this.
- **Why suture now:** Virtual Silicon and the 4D-SCP shadow advisory already sit next to each other on `/workbench/virtual-silicon`, but Proof and Acceptance show Virtual Silicon evidence (through `VirtualSiliconEvidenceEntry`) without the 4D-SCP shadow advisory beside it. One composed, labeled evidence bundle lets a reviewer see both pieces of added evidence together, without either one becoming part of execution, pricing, or acceptance criteria.

---

## 3. Current Repository Baseline

### 3.1 Virtual Silicon V0–V14 (`SIMULATION_ONLY`)

- The Virtual Silicon page is `src/app/workbench/virtual-silicon/page.tsx` (`/workbench/virtual-silicon`). It mounts the Virtual Silicon proposal and milestone sections through V1.4 (`src/components/capability/VirtualSiliconProposal.tsx`, `VirtualSiliconV09Section.tsx` … `VirtualSiliconV14Section.tsx`), plus `ScpShadowAdvisoryPanel`.
- Sealed Virtual Silicon records are under `fixtures/capability/virtual-silicon-v0*.json` and `fixtures/capability/virtual-silicon-v1.*.json` (including the V1.1, V1.2 and V1.3 amendment A records). `fixtures/**` is a zero-edit path.
- `src/lib/capability/virtual-silicon-types.ts` holds the Virtual Silicon proposal types (proposed milestones V0–V4 and the proposed benchmark plan, marked `PROPOSED — NOT YET RUN`).
- `src/components/capability/VirtualSiliconEvidenceEntry.tsx` is the compact "Additional evidence" block. It copies its numbers from the Virtual Silicon fixtures and renders on `/workbench/compute-proof`, `/workbench/acceptance` and `/workbench/pilot`. Its own header comment states: "Additional evidence only. It does not replace any step of the customer journey."

### 3.2 4D-SCP (`STUB_ONLY`) and the existing shadow bridge `aethel.scp-shadow/1`

- `src/lib/aethel-scp-shadow/index.ts` implements `aethel.scp-shadow/1`, described in `docs/scp4d-shadow-wiring-contract.md`. `runScpShadowAdvisory(input)` is pure and deterministic: it asks the frozen `aethel.exec/1` advisory for the sealed ACV-2.8 frame routes and canonical request/response hashes, then compares a software model of each routed path with a direct CPU reference, token by token. Same input gives byte-identical output. Invalid input returns a deeply frozen `INVALID_SUBMISSION` rejection and never throws.
- Every shadow response and rejection carries these boundary fields: `advisory: true`, `executed: false`, `executed_on: "software-model"`, `substrate: "4d-scp"`, `availability: "STUB_ONLY"`, `timing_ms: null`, `power: "needs real board"`, `acquisition_gate: "LOCKED (0 of 5)"`, `customer_execution_substrate: "cpu"`. A successful response also carries `bit_exact: true`, `bit_mismatches: 0`, `roundtrip_sha256` and `shadow_sha256`.
- Preset traces: `alternating`, `bursty`, `sparse-steady`, `phase-shift` (24 frames each). They are illustrative, are not sealed seeds, and carry no measurement.
- `src/components/virtual-silicon/ScpShadowAdvisoryPanel.tsx` renders the advisory read-only, mounted in `src/app/workbench/virtual-silicon/page.tsx`. It links back to Workspace A and Workbench B so the customer journey stays primary.
- `src/lib/aethel-scp-stub/index.ts` (`aethel.scp-stub/1`, `docs/scp4d-engine-reference-stub.md`) is an engine reference that delegates traces to `runScpShadowAdvisory`. This proposal does not depend on it and does not change it.
- Acceptance checks: `scripts/check-scp4d-shadow-wiring.ts` and `scripts/check-scp4d-engine-stub.ts`.

### 3.3 Sealed and zero-edit paths

The suture implementation must leave all of these byte-identical:

- `hw/scp4d/**`, `src/scp/**`, `src/lib/level4/**`
- `src/lib/aethel-v1/**` (import only), `src/lib/aethel-exec/**`
- `src/app/api/**`, including `/api/v1/runs`, `/api/v1/exec/**` and `/api/v1/byob/**`
- `src/lib/customer-execution/**` (frozen), `src/lib/customer-execution-byob/**`, `src/lib/customer-execution-operator/**`
- `src/core/**`, `src/acv/**`, `reports/**`, `fixtures/**`
- `src/lib/aethel-scp-shadow/**`, `src/lib/aethel-scp-stub/**`, `src/components/virtual-silicon/**`, `src/components/capability/VirtualSiliconEvidenceEntry.tsx` (read or imported, never edited)
- `db/migrations/**` (including `010_shiyan_customer_byob_runners.sql`, which stays unapplied until the database owner applies it), `README.md`, `package.json`, `package-lock.json`, `next.config.ts`, `tsconfig.tsbuildinfo`
- All existing historical check scripts and scope allowlists, unless the owner separately approves a strictly additive entry.

Sealed results stay as they are: ACV-2.7-SCP stays `NOT MET` (`7fd9f779…`), and ACV-2.8 stays `MET` (`902f03ad…`).

---

## 4. Proposed Evidence-Only Suture Architecture

### 4.1 Contract: `aethel.vs-scp-evidence/1`

A new module, proposed path `src/lib/vs-scp-evidence/index.ts`, exposes one pure function, proposed signature:

```ts
composeVsScpEvidence(input: unknown): VsScpEvidenceOutcome
```

- **Inputs:** a `request_id`, a shadow trace (a preset id or `events_per_frame`, using the `aethel.scp-shadow/1` limits of 1..1024 frames and 0..256 events per frame), and an optional reference to the Virtual Silicon evidence lines to cite.
- **Virtual Silicon part:** cites already-published Virtual Silicon evidence only, copied from the same fixture-backed lines that `VirtualSiliconEvidenceEntry` shows, with each line's sealed verdict kept verbatim (`MET` or `NOT MET`). It computes no new Virtual Silicon result and re-runs no benchmark.
- **4D-SCP part:** calls `runScpShadowAdvisory` and copies the shadow boundary fields, `request_sha256`, `response_sha256`, `roundtrip_sha256`, `shadow_sha256`, `bit_exact` and `bit_mismatches` verbatim.
- **Output:** one deeply frozen bundle with `contract_version: "aethel.vs-scp-evidence/1"`, the two parts side by side, the mandatory labels (Section 5), and `bundle_sha256` = SHA-256 of the canonical JSON of the bundle without that field, using the existing isomorphic helpers `canonicalJson` and `sha256Hex` from `src/lib/aethel-v1/sha256` (import only).
- **Determinism:** same input gives byte-identical output on any JS runtime. No environment, clock, randomness, storage, network or database.
- **Fail closed:** invalid input, or a shadow rejection, returns a deeply frozen rejection that carries every mandatory label. It never throws and never returns a partial bundle.
- **Meaning of "beside":** the bundle is placed next to a verified CPU run for display only. It does not reference, modify, re-score or gate that run, and a CPU run's verification never depends on the bundle.

### 4.2 Data flow

```
Virtual Silicon sealed fixtures (read-only, cited verbatim)
                                           [no write path in either direction]
         +--> aethel.vs-scp-evidence/1 --> read-only evidence card --> /workbench/proof, /workbench/acceptance
        /                                                             (beside the verified CPU run, added evidence only)
aethel.scp-shadow/1 (runScpShadowAdvisory, software model on CPU)
```

There is no arrow from the bundle into execution, metering, BYOB, arm selection, storage, or any acceptance decision.

### 4.3 UI placement (Gate 2)

- One new card component, proposed path `src/components/proof/VsScpEvidenceCard.tsx`, with a new `data-vs-scp-evidence` attribute.
- Rendered additively on `/workbench/proof` and `/workbench/acceptance`, after the existing content, as optional added evidence. Each page gains only the import and the element; nothing is removed, altered or relocated.
- The card shows the mandatory labels first, then the Virtual Silicon cited lines with their verdicts, then the shadow summary (route codes, `bit_exact`, `bit_mismatches`, `shadow_sha256`), then `bundle_sha256`, then links back to Workspace A and Workbench B.
- The existing `VirtualSiliconEvidenceEntry` and `ScpShadowAdvisoryPanel` stay exactly as they are.

### 4.4 Strict isolation invariants

| Invariant | Requirement |
|---|---|
| Live CPU execution | Zero impact. No import of the new module from `src/lib/customer-execution/**`, `/api/v1/runs` or `/api/v1/exec/**`. |
| BYOB execution (Phase 9) | Zero impact. No import from `src/lib/customer-execution-byob/**` or `/api/v1/byob/**`; BYOB verification and the `'output verified, timing customer-reported'` label are unchanged. |
| Phase 8 hosted metering / CSV | Zero impact. `metered_cpu_ms` and the Phase 8 CSV hosted totals are unchanged; the bundle contributes nothing to them. |
| `aethel.arm-select/2` cohorts | Zero impact. The bundle never enters arm selection or its cohorts. |
| Database | Zero migrations; no reads or writes to any table. |
| HTTP | Zero new API endpoints; the bundle is composed where it is rendered, from existing pure modules. |
| Sealed paths | Zero edits (Section 3.3). |
| Client bundle | The new card must not pull `node:fs`, `pg` or any store module into the browser bundle. |

---

## 5. Honesty, Labeling & Hardware Translation Gates

Every rendered surface and every exported evidence object (bundle and rejection alike) must carry all four labels, verbatim:

1. `Virtual Silicon SIMULATION_ONLY`
2. `4D-SCP STUB_ONLY`
3. `energy: not measured — needs real board`
4. `evidence-only — not live customer execution`

Further honesty rules:

- 4D-SCP remains `STUB_ONLY` and the `Acquisition gate LOCKED (0 of 5)` stays locked until all four sealed hardware/co-simulation gates in `docs/scp4d-shadow-wiring-contract.md` (Section 4) and real board measurements are completed independently: synthesizable RTL bit-exact in co-simulation; physical board bring-up with bit-exact held-out verification; measured real wall-clock throughput and real board power on that board; and explicit owner approval to lift the `UnavailableAdapter("4d-scp")` refusal. This proposal satisfies none of the four and claims none of them.
- A bit-exact software-model round trip shows only that the software model agrees with the CPU reference. It is not a hardware result, a timing result, or an energy result. `timing_ms` stays `null`.
- Virtual Silicon verdicts are cited as sealed, including `NOT MET` verdicts, which are never hidden or reworded.
- No GPU, FPGA, ASIC or silicon performance claim, and no achieved-savings claim, appears on the card or in the bundle.

---

## 6. Non-Goals & Post-Approval Verification Plan

### 6.1 Non-goals

- No live routing of any customer, hosted or BYOB workload to Virtual Silicon or 4D-SCP.
- No RTL edits and no edits under `hw/scp4d/**` or `src/scp/**`.
- No database migrations and no change to migration `010`.
- No metering, CSV or arm-selection changes.
- No new API endpoints, secrets or billing writes.
- No change to any acceptance criterion; the bundle is never a pass/fail input.
- No promotion of 4D-SCP out of `STUB_ONLY` and no change to the acquisition gate.
- No silicon performance claims and no achieved-savings claims.
- No edits to historical checks in this design PR.

### 6.2 Offline acceptance check plan (after approval only)

The proposed `scripts/check-vs-scp-evidence-suture.ts` would verify:

1. **Determinism:** composing the same input twice, and across repeated process runs, gives byte-identical bundles and the same `bundle_sha256`; the hash recomputes from canonical JSON.
2. **Verbatim citation:** each Virtual Silicon line in the bundle equals the fixture-backed line shown by `VirtualSiliconEvidenceEntry`, with its sealed verdict unchanged.
3. **Shadow passthrough:** the shadow fields in the bundle equal the output of `runScpShadowAdvisory` for the same trace, including `bit_exact: true` and `bit_mismatches: 0`.
4. **Labels:** all four mandatory labels (Section 5) are present on every bundle, every rejection and the rendered card.
5. **Fail closed:** `null`, primitives, arrays, unknown fields and malformed traces return a frozen rejection with all labels and never throw.
6. **Isolation:** the new module imports only `src/lib/aethel-scp-shadow`, the Virtual Silicon evidence source and `src/lib/aethel-v1/sha256`; nothing under `src/lib/customer-execution/**`, `src/lib/customer-execution-byob/**`, `src/app/api/**` or the metering and arm-selection modules imports it.
7. **Scope:** compared with the approved base, only the declared new files and the two additive page mounts are added or changed; every path in Section 3.3 is byte-identical; no migration and no route is added.
8. **Wording:** zero banned terms in the new files, and no performance or savings claims.
9. **Regression:** `npm run lint`, `npm run typecheck` and `npm run build` pass; Customer Execution phase checks, UI/UX PR 1–6 checks, `check-scp4d-shadow-wiring`, `check-scp4d-engine-stub` and `check-scp-boundary` keep their results; ACV-2.7-SCP still exits 1 (`NOT MET`, `7fd9f779…`) and ACV-2.8 still exits 0 (`MET`, `902f03ad…`).

**Rollout sequence:**
1. Owner reviews this design and approves Gates 1–4 (or asks for changes).
2. Implementation PR opens with the new module, the card, the two additive mounts and the offline check.
3. If any historical check needs an additive allowlist entry, stop before pushing and present options to the owner.
4. Owner reviews the open PR; nothing is merged by an agent.

---

## 7. Boundary Strip

CPU is the sole live customer execution substrate · GPU/TPU NOT_AVAILABLE · Virtual Silicon SIMULATION_ONLY · 4D-SCP STUB_ONLY · Physical chip NOT_ESTABLISHED · Acquisition gate LOCKED (0 of 5) · Physical board remains "needs real board".
