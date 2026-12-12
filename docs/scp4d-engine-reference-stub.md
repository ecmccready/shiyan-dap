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
