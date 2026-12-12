# 4D-SCP engine-reference stub — aethel.scp-stub/1

Status: additive, production-positioned engine reference. Base: origin/main a665ed6c (after PR #137 aethel.scp-shadow/1).
This step makes no new measurement. It adds no sealed result, no seed block, no API route and no RTL.

## 1. What the stub is

src/lib/aethel-scp-stub/index.ts is a pure, deterministic TypeScript module that gives callers and evaluators one reusable reference for the
4D-SCP engine work. It can be inspected or called today, in the browser or in Node, without waiting on physical hardware and without a manual
review loop in between. It exposes:

| Export | What it gives |
|---|---|
| SCP_ENGINE_REFERENCE | Immutable (deep-frozen) static descriptor: boundary fields, historical_baseline, verified_reference, lineage, value_proposition, promotion_criteria, notice. |
| getScpEngineReference() | The descriptor plus the honest substrate table, hardware_status and a deterministic reference_sha256 (canonical JSON, SHA-256). |
| evaluateScpEngineReference({ request_id, events_per_frame }) | Delegates the trace to runScpShadowAdvisory (aethel.scp-shadow/1), then attaches historical_baseline, verified_reference, substrates and a deterministic stub_response_sha256. Invalid input fails closed with INVALID_SUBMISSION; the rejection carries the same boundary fields. |

Usage:

    import { getScpEngineReference, evaluateScpEngineReference } from "@/lib/aethel-scp-stub";
    const ref = getScpEngineReference();             // inspect lineage, seals, criteria; ref.reference_sha256
    const out = evaluateScpEngineReference({ request_id: "eval-1", events_per_frame: [3, 40, 2, 44] });
    if (out.ok) out.body.shadow.frames;              // per-frame route codes 0..3, bit_exact true, bit_mismatches 0

Input limits are those of aethel.exec/1: 1..1024 frames, 0..256 events per frame, request_id per the aethel.exec/1 rules.

## 2. Mandatory boundary fields (on the descriptor, every evaluation and every rejection)

| Field | Value |
|---|---|
| advisory | true |
| executed | false |
| executed_on | "software-model" |
| substrate | "4d-scp" |
| availability | "STUB_ONLY" |
| timing_ms | null |
| power | "needs real board" |
| acquisition_gate | "LOCKED (0 of 5)" |
| live_customer_substrate | "cpu" |

CPU is the only substrate that executes customer workloads. No Verilog or RTL runs on production servers or in the browser.

## 3. Lineage

1. ACV-2.7-SCP — SEALED_RESIDUAL_NOT_MET, reports/acv-2-7-scp/residual.json, seal SHA-256
   7fd9f779927413e25168e3a27c1a2d9836e3b6631890948c25b24ea170988da2. Immutable historical baseline. Dev seeds 59009100..59009192 (30 instances):
   scp4d_hybrid_ff 147,528 RTL simulation clocks vs 113,886 pure N=4 (−29.5% net), worst-family regret 2.15741 (alternating), 3 of 10 families
   positive, 299 early stops, 193,248 tokens / 0 mismatches. Held-out seeds were never opened. Not reopened, retuned or edited here.
2. ACV-2.8 Predictive Selection — SEALED_MET, reports/acv-2-8/seal.json, seal SHA-256
   902f03adf9448dc9b43a9395b972ee8364e9e7376ec4e361091de09f0153628d. Verified reference. Held-out seeds 60007300..60007392 (30 instances):
   104,866 predictive vs 113,859 pure N=4 (+7.9% net) vs 147,597 scp4d_hybrid_ff RTL simulation clocks, worst-family regret 0.022181
   (light-steady), 7 of 10 families positive, 273 early stops, 257,556 tokens / 0 mismatches.
3. aethel.exec/1 — POST /api/v1/exec/advise, the frozen TypeScript port of the sealed ACV-2.8 selector (stateless advisory).
4. aethel.scp-shadow/1 — src/lib/aethel-scp-shadow/index.ts, bit-exact software-model round trip of the routed frames against a CPU reference.
5. aethel.scp-stub/1 — this module: one inspectable, callable engine reference over the four above.

The ACV-2.7-SCP and ACV-2.8 figures are cited, not re-measured. They are RTL simulation clocks from Icarus Verilog software simulation (cost unit:
reset release through done, full-cost accounting), not wall time. scripts/check-scp4d-engine-stub.ts compares every cited figure with the sealed
files offline; the stub module itself imports no sealed file.

## 4. Value proposition (evidence-only)

The sealed ACV-2.8 result is a measured predictive improvement on the scp4d_hybrid_ff surface in software simulation. The stub makes that
reference reusable now, for inspection and for future controlled use, while every hardware and safety boundary stays in place. It is added
evidence on the existing Virtual Silicon / Proof surface: a compact lineage strip inside the software-model shadow advisory panel, which links
back to Workspace A (/workspace) and Workbench B (/workbench). Nothing in the customer journey is removed, altered or relocated.

## 5. Untouched surfaces (0 edits, enforced by scripts/check-scp4d-engine-stub.ts)

- src/lib/level4/** (Level 4), hw/scp4d/** (all RTL and testbenches), src/scp/**
- src/app/api/** (aethel.run/1, the aethel.exec/1 route; no new route), src/lib/aethel-v1/**, src/lib/aethel-exec/**
- sealed residuals and results: reports/** (ACV-2.7 20f9a8ea, ACV-2.7-SCP 7fd9f779…, ACV-2.8 902f03ad…), src/acv/**, scripts/check-acv-2-7-scp.ts
- README.md, package.json, package-lock.json, tsconfig.tsbuildinfo

Existing files gain strictly added lines only: two lines in ScpShadowAdvisoryPanel.tsx (import and element), and SCP4D_STUB guard lines in
scripts/scp4d-shadow-paths.ts and scripts/check-scp4d-shadow-wiring.ts that exempt only the declared paths in scripts/scp4d-stub-paths.ts
(the PR #136 / #137 convention). No gate is relaxed. check-acv-2-7-scp still exits 1 (sealed NOT MET intact).

## 6. Promotion criteria out of STUB_ONLY

4d-scp cannot leave STUB_ONLY until all four are complete and sealed under fresh preregistered gates:

1. Synthesizable RTL for the ACV-2.8 predictive selector, bit-exact in co-simulation (0 mismatches) against the untouched engine pair.
2. Physical FPGA board bring-up: real bitstream, host transport, and bit-exact held-out verification on that board.
3. Measured real wall-clock throughput and real board power on that physical board.
4. Explicit owner approval to lift the UnavailableAdapter("4d-scp") refusal and to update the acquisition gate criteria.

This step satisfies none of the four and claims none of them.

## 7. Hardware boundary

Physical FPGA and silicon performance and board power remain unmeasured: "needs real board". CPU stays live, GPU and TPU stay NOT_AVAILABLE,
Virtual Silicon stays software simulation only, 4D-SCP stays STUB_ONLY, Physical chip stays NOT_ESTABLISHED, and the acquisition gate stays
LOCKED (0 of 5).

## 8. Hardening (feat/scp4d-stub-hardening)

This section addresses the review note on the engine-reference interface: nested evaluation data was mutable and malformed input was not handled
explicitly. It changes no number, seal, route or boundary field.

- **Recursive deep-freeze.** `deepCloneAndFreeze<T>(value: T): T` (exported from src/lib/aethel-scp-shadow) is a pure, deterministic recursive clone
  that freezes every nested object and array. It is applied to SCP_ENGINE_REFERENCE at module initialization and to every return value of
  getScpEngineReference(), evaluateScpEngineReference() and runScpShadowAdvisory(), for both ok true and ok false.
- **Defensive deep copy.** Every call returns an independent copy, so a caller can neither mutate the module's constants nor alias state owned
  by aethel.exec/1. In strict mode, writing to or pushing onto any nested field throws TypeError. Caller input is read, never frozen or mutated.
- **Non-throwing validation.** evaluateScpEngineReference(input: unknown) and runScpShadowAdvisory(input: unknown) never throw. null, undefined,
  primitives, arrays, a missing or wrong-typed request_id, a missing or malformed events_per_frame (non-array, empty, more than 1024 frames,
  NaN, Infinity, floats, negatives, values above 256, non-numeric elements), unknown extra fields, class instances and objects that throw while being read
  all return a deeply frozen rejection: ok false, status 400, code INVALID_SUBMISSION, a non-empty error string and non-empty problems, plus every
  boundary field of section 2 (and live_customer_substrate "cpu" on stub responses, customer_execution_substrate "cpu" on shadow responses).
- **Rejection shape.** Rejections are flat (ok, status, code, error, problems, contract_version and the boundary fields), like aethel.exec/1 errors.
  This replaces the nested `error` object that PR #138 returned from the stub; nothing under src consumed it.
- **Enforced by** gate T11 in scripts/check-scp4d-engine-stub.ts.

Unchanged by the hardening: the shadow and stub paths are not a customer execution API, CPU remains the sole customer workload execution substrate,
4d-scp stays STUB_ONLY, timing_ms stays null, the acquisition gate stays LOCKED (0 of 5), and physical board performance and power stay
unmeasured ("needs real board"). This positions the engine reference for later production-grade customer utility work (readiness audit, workload
integration, telemetry, tenant controls, hardware promotion evidence, commercial packaging) without claiming any of it.

## 9. Response schema and compatibility policy (aethel.scp-stub/1)

This section formally documents the value returned by `evaluateScpEngineReference(input: unknown)` in
`src/lib/aethel-scp-stub/index.ts` as merged in PR #139 (head `1e9e947d`). It is documentation only: no code, number, seal, route or
boundary field changes. Field names, types and literals below are taken from that source and from live calls of the merged module.

Every return value is a deep clone that is recursively frozen (section 8). The return type is
`ScpEngineOutcome = { readonly ok: true; readonly body: ScpEngineEvaluation } | ScpEngineRejection`.

### 9.1 Common boundary fields (present on `body` of `ok: true` and on every rejection)

| Field | Type | Literal |
|---|---|---|
| `advisory` | `true` | `true` |
| `executed` | `false` | `false` |
| `executed_on` | `"software-model"` | `"software-model"` |
| `substrate` | `"4d-scp"` | `"4d-scp"` |
| `availability` | `"STUB_ONLY"` | `"STUB_ONLY"` |
| `timing_ms` | `null` | `null` |
| `power` | `"needs real board"` | `"needs real board"` |
| `acquisition_gate` | `"LOCKED (0 of 5)"` | `"LOCKED (0 of 5)"` |
| `live_customer_substrate` | `"cpu"` | `"cpu"` |

### 9.2 Success: `ok: true`

Top level: exactly two fields, `ok: true` (literal) and `body: ScpEngineEvaluation`.

| `body` field | Type | Value / notes |
|---|---|---|
| `contract_version` | `"aethel.scp-stub/1"` | `"aethel.scp-stub/1"` |
| `request_id` | `string` | Echo of the submitted `request_id`. |
| boundary fields | see 9.1 | All nine, verbatim. |
| `reference_sha256` | `string` | SHA-256 (hex) of the canonical JSON of the unsigned engine reference; equals `getScpEngineReference().reference_sha256`. |
| `historical_baseline` | object | Sealed ACV-2.7-SCP residual: `milestone`, `status` `"SEALED_RESIDUAL_NOT_MET"`, `verdict` `"NOT MET"`, `seal_path`, `seal_sha256` `7fd9f779…`, `result_path`, `engine`, `selector`, `evidence_class`, `dev` (sealed dev figures), `heldout_opened` `false`, `immutable` `true`, `note`. |
| `verified_reference` | object | Sealed ACV-2.8 Predictive Selection: `milestone`, `status` `"SEALED_MET"`, `verdict` `"MET"`, `seal_path`, `seal_sha256` `902f03ad…`, `result_path`, `engine`, `selector`, `evidence_class`, `heldout` (sealed held-out figures, including `clocks_hybrid_ff`), `cost_unit`, `software_paths` (`exec`, `shadow`, `stub`). |
| `bit_exact` | `true` | `true` |
| `bit_mismatches` | `0` | `0` |
| `shadow` | `ScpShadowResponse` | The aethel.scp-shadow/1 body (see 9.4). |
| `substrates` | `readonly ExecSubstrateEntry[]` | Honest substrate table (6 entries: `cpu`, `gpu`, `tpu`, `virtual-silicon`, `4d-scp`, `physical-chip`); each entry has `id`, `name`, `status`, `availability`, `evidence_class`, `executes_customer_workloads`, `executed_in_this_advisory` `false`, `timing_ms` `null`, `boundary`. |
| `hardware_status` | object | `cpu` `"live"`, `gpu` `"NOT_AVAILABLE"`, `tpu` `"NOT_AVAILABLE"`, `virtualSilicon` `"software simulation only"`, `scp4d` `"STUB"`, `scp4dPower` `"needs real board"`, `physicalChip` `"NOT_ESTABLISHED"`, `acquisitionGate` `"LOCKED (0 of 5)"`. |
| `notice` | `string` | `SCP_ENGINE_NOTICE`. |
| `stub_response_sha256` | `string` | SHA-256 (hex) of the canonical JSON of `body` without this field. |

Illustrative success (input `{ request_id: "eval-1", events_per_frame: [3, 40, 2, 44] }`; nested objects abbreviated):

```json
{
  "ok": true,
  "body": {
    "contract_version": "aethel.scp-stub/1",
    "request_id": "eval-1",
    "advisory": true,
    "executed": false,
    "executed_on": "software-model",
    "substrate": "4d-scp",
    "availability": "STUB_ONLY",
    "timing_ms": null,
    "power": "needs real board",
    "acquisition_gate": "LOCKED (0 of 5)",
    "live_customer_substrate": "cpu",
    "reference_sha256": "<64 hex>",
    "historical_baseline": { "...": "sealed ACV-2.7-SCP, NOT MET" },
    "verified_reference": { "...": "sealed ACV-2.8, MET" },
    "bit_exact": true,
    "bit_mismatches": 0,
    "shadow": { "contract_version": "aethel.scp-shadow/1", "...": "see 9.4" },
    "substrates": [ "... 6 entries ..." ],
    "hardware_status": { "cpu": "live", "...": "..." },
    "notice": "Engine-reference stub only. ...",
    "stub_response_sha256": "<64 hex>"
  }
}
```

### 9.3 Rejection: flat `ok: false`

Rejections are flat (`ScpEngineRejection`): no nested `error` object, no `body`. Never thrown.

| Field | Type | Value / notes |
|---|---|---|
| `ok` | `false` | `false` |
| `status` | `400 \| 500` | `400` for `INVALID_SUBMISSION`; `500` for `ROUNDTRIP_MISMATCH` and `BOUNDARY_MISMATCH`. |
| `contract_version` | `"aethel.scp-stub/1"` | `"aethel.scp-stub/1"` |
| boundary fields | see 9.1 | All nine, verbatim. |
| `code` | `"INVALID_SUBMISSION" \| "ROUNDTRIP_MISMATCH" \| "BOUNDARY_MISMATCH"` | Malformed input always yields `INVALID_SUBMISSION`. |
| `error` | `string` | Non-empty; equals `problems[0]`. |
| `problems` | `readonly string[]` | Non-empty list of problem strings. |

Exact `INVALID_SUBMISSION` returned for input `null` (field order as emitted):

```json
{
  "ok": false,
  "status": 400,
  "contract_version": "aethel.scp-stub/1",
  "advisory": true,
  "executed": false,
  "executed_on": "software-model",
  "substrate": "4d-scp",
  "availability": "STUB_ONLY",
  "timing_ms": null,
  "power": "needs real board",
  "acquisition_gate": "LOCKED (0 of 5)",
  "live_customer_substrate": "cpu",
  "code": "INVALID_SUBMISSION",
  "error": "input must be an object with request_id and events_per_frame",
  "problems": [
    "input must be an object with request_id and events_per_frame"
  ]
}
```

Malformed inputs covered (gate T11, 35 cases): `null`, `undefined`, primitives, arrays, missing or wrong-typed `request_id`, missing or
malformed `events_per_frame` (non-array, empty, more than 1024 frames, NaN, Infinity, floats, negatives, values above 256, non-numeric
elements), unknown extra fields, class instances, and objects that throw while being read.

### 9.4 Nested `shadow` body (aethel.scp-shadow/1), on `ok: true` only

`contract_version` `"aethel.scp-shadow/1"`, `request_id`, `advisory` `true`, `executed` `false`, `executed_on` `"software-model"`,
`substrate` `"4d-scp"`, `availability` `"STUB_ONLY"`, `timing_ms` `null`, `power` `"needs real board"`, `acquisition_gate` `"LOCKED (0 of 5)"`,
`customer_execution_substrate` `"cpu"`, `exec_contract_version` `"aethel.exec/1"`, `exec_tenant` `"shadow-preview"`, `selector`,
`request_sha256`, `response_sha256`, `frames` (each `{ index: number, events: number, code: 0 | 1 | 2 | 3, route: string, label: string }`),
`summary` (`{ frames: number, by_code: { "0", "1", "2", "3": number } }`), `roundtrip` (`{ method: string, slots_per_frame: number,
tokens_compared: number }`), `bit_exact` `true`, `bit_mismatches` `0`, `roundtrip_sha256`, `substrates`, `hardware_status`, `evidence`
(sealed ACV-2.8 evidence reference), `notice`, `shadow_sha256`. All `*_sha256` fields are lowercase 64-character hex strings.

### 9.5 Compatibility policy

- The flat `INVALID_SUBMISSION` rejection form (retaining schema `aethel.scp-stub/1`), as documented in 9.3, is the stable contract for this
  internal stub. It supersedes the nested `error` object that PR #138 returned; nothing under `src` consumed the nested form.
- External consumers, if and when this schema is ever exposed, should treat the schema documented in this section as authoritative.
  Any future change to field names, types or boundary literals requires a new contract version.
- The stub/shadow path is not a customer execution API. `CPU` remains the sole customer workload execution substrate, `4D-SCP` remains
  `STUB_ONLY`, the acquisition gate remains `LOCKED (0 of 5)`, and physical board performance and power remain `"needs real board"`.
