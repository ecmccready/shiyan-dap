/**
 * aethel.scp-stub/1 — 4D-SCP engine-reference stub (docs/scp4d-engine-reference-stub.md).
 *
 * What this is: a pure, deterministic, reusable engine reference that callers and evaluators can inspect or call without waiting on
 * physical hardware. getScpEngineReference() returns an immutable descriptor that cites the sealed ACV-2.7-SCP residual (NOT MET) as the
 * historical baseline and the sealed ACV-2.8 Predictive Selection (MET) as the verified reference. evaluateScpEngineReference() delegates
 * every trace to the software-model shadow (aethel.scp-shadow/1, which asks the frozen aethel.exec/1 selector port) and wraps the result.
 *
 * Boundaries carried by every return value: advisory true, executed false, executed_on "software-model", 4d-scp STUB_ONLY, timing_ms null,
 * power "needs real board", acquisition gate LOCKED (0 of 5). CPU is the only substrate that executes customer workloads. Nothing runs on
 * 4D-SCP, RTL, an FPGA or a board, and no number here is re-measured: every figure is cited from a sealed file and parity-checked offline
 * by scripts/check-scp4d-engine-stub.ts.
 *
 * Isolation: imports only ../aethel-scp-shadow, ../aethel-exec and ../aethel-v1/sha256. No Level 4, no src/scp, no RTL, no sealed
 * reports, no environment, clock, randomness, storage or network. Runs in the browser and in Node.
 */
import { canonicalJson, sha256Hex } from "../aethel-v1/sha256";
import { ACV28_EVIDENCE, EXEC_CONTRACT_VERSION, EXEC_HARDWARE_STATUS, EXEC_SELECTOR_ID, substrateTable, type ExecSubstrateEntry } from "../aethel-exec";
import { SCP_SHADOW_CONTRACT_VERSION, deepCloneAndFreeze, runScpShadowAdvisory, type ScpShadowResponse } from "../aethel-scp-shadow";

export const SCP_ENGINE_STUB_VERSION = "aethel.scp-stub/1" as const;

/** Boundary fields carried, verbatim, by the descriptor, every evaluation and every rejection. */
export const SCP_ENGINE_BOUNDARY = deepCloneAndFreeze({
  advisory: true,
  executed: false,
  executed_on: "software-model",
  substrate: "4d-scp",
  availability: "STUB_ONLY",
  timing_ms: null,
  power: "needs real board",
  acquisition_gate: "LOCKED (0 of 5)",
  live_customer_substrate: "cpu",
} as const);

/** Sealed ACV-2.7-SCP residual: the immutable historical baseline (dev only; held-out seeds never opened). Cited, never recomputed. */
export const SCP_HISTORICAL_BASELINE = deepCloneAndFreeze({
  milestone: "ACV-2.7-SCP",
  status: "SEALED_RESIDUAL_NOT_MET",
  verdict: "NOT MET",
  seal_path: "reports/acv-2-7-scp/residual.json",
  seal_sha256: "7fd9f779927413e25168e3a27c1a2d9836e3b6631890948c25b24ea170988da2",
  result_path: "reports/acv-2-7-scp/dev/result.json",
  engine: "scp4d_hybrid_ff",
  selector: "frame-n to frame-n+1 hybrid selector (PERCENT 8, HOLD 1)",
  evidence_class: "SOFTWARE_SIMULATION_RESEARCH",
  dev: {
    seeds_first: 59009100,
    seeds_last: 59009192,
    instances: 30,
    clocks_hybrid: 147528,
    clocks_pure_n4: 113886,
    clocks_pure_k1: 325470,
    net_saving_vs_pure_n4: -0.295401,
    worst_family_regret: 2.15741,
    worst_regret_family: "alternating",
    families_positive: 3,
    families_measured: 10,
    early_stops: 299,
    tokens_compared: 193248,
    bit_mismatches: 0,
  },
  heldout_opened: false,
  immutable: true,
  note: "Sealed historical baseline. The HOLD 1 hybrid was one frame late on alternating and bursty traffic and missed gates C2 and E3 on dev; held-out seeds were not opened and the residual is not reopened, retuned or edited here.",
} as const);

/** Sealed ACV-2.8 Predictive Selection (MET) plus the software paths that carry it: the verified engine reference. */
export const SCP_VERIFIED_REFERENCE = deepCloneAndFreeze({
  milestone: ACV28_EVIDENCE.milestone,
  status: ACV28_EVIDENCE.status,
  verdict: "MET",
  seal_path: ACV28_EVIDENCE.seal_path,
  seal_sha256: ACV28_EVIDENCE.seal_sha256,
  result_path: "reports/acv-2-8/heldout/result.json",
  engine: ACV28_EVIDENCE.engine,
  selector: ACV28_EVIDENCE.selector,
  evidence_class: ACV28_EVIDENCE.evidence_class,
  heldout: {
    seeds_first: ACV28_EVIDENCE.heldout.seeds_first,
    seeds_last: ACV28_EVIDENCE.heldout.seeds_last,
    instances: ACV28_EVIDENCE.heldout.instances,
    clocks_predictive: ACV28_EVIDENCE.heldout.clocks_predictive,
    clocks_pure_n4: ACV28_EVIDENCE.heldout.clocks_pure_n4,
    clocks_pure_k1: ACV28_EVIDENCE.heldout.clocks_pure_k1,
    clocks_hybrid_ff: 147597,
    net_saving_vs_pure_n4: 0.078984,
    worst_family_regret: ACV28_EVIDENCE.heldout.worst_family_regret,
    worst_regret_family: ACV28_EVIDENCE.heldout.worst_regret_family,
    families_positive: ACV28_EVIDENCE.heldout.families_positive,
    families_measured: ACV28_EVIDENCE.heldout.families_measured,
    early_stops: ACV28_EVIDENCE.heldout.early_stops,
    tokens_compared: ACV28_EVIDENCE.heldout.tokens_compared,
    bit_mismatches: ACV28_EVIDENCE.heldout.bit_mismatches,
  },
  cost_unit: ACV28_EVIDENCE.cost_unit,
  software_paths: {
    exec: { contract_version: EXEC_CONTRACT_VERSION, route: "POST /api/v1/exec/advise", module: "src/lib/aethel-exec", selector: EXEC_SELECTOR_ID },
    shadow: { contract_version: SCP_SHADOW_CONTRACT_VERSION, module: "src/lib/aethel-scp-shadow/index.ts", entry: "runScpShadowAdvisory" },
    stub: { contract_version: SCP_ENGINE_STUB_VERSION, module: "src/lib/aethel-scp-stub/index.ts", entry: "evaluateScpEngineReference" },
  },
} as const);

export const SCP_ENGINE_VALUE_PROPOSITION = deepCloneAndFreeze({
  summary:
    "Measured predictive improvement on the scp4d_hybrid_ff surface in Icarus Verilog software simulation: on sealed held-out seeds the ACV-2.8 predictive selector used 104,866 RTL simulation clocks versus 113,859 for pure N=4 (+7.9% net) and 147,597 for scp4d_hybrid_ff, with 7 of 10 families net-positive and 0 bit mismatches over 257,556 tokens.",
  reuse:
    "The same frozen selector is callable today as a pure software-model reference (aethel.exec/1, aethel.scp-shadow/1, aethel.scp-stub/1), so callers can inspect routes and hashes and plan integration without waiting on physical hardware or on a manual review loop.",
  limits:
    "RTL simulation clocks, not wall time. No board run, no physical chip, no power figure. CPU remains the only substrate that executes customer workloads; 4D-SCP stays STUB_ONLY until the promotion criteria are met.",
} as const);

/** The four conditions that must all be complete and sealed under fresh preregistered gates before 4d-scp can leave STUB_ONLY. */
export const SCP_PROMOTION_CRITERIA = deepCloneAndFreeze([
  "1. Synthesizable RTL for the ACV-2.8 predictive selector, bit-exact in co-simulation (0 mismatches) against the untouched engine pair (scp4d_ede_coh K1 + scp4d_fsd_n_coh N=4, scp4d_hybrid_ff).",
  "2. Physical FPGA board bring-up: real bitstream, host transport, and bit-exact held-out verification on that board.",
  "3. Measured real wall-clock throughput and real board power on that physical board.",
  "4. Explicit owner approval to lift the UnavailableAdapter(\"4d-scp\") refusal and to update the acquisition gate criteria.",
] as const);

export const SCP_ENGINE_NOTICE =
  "Engine-reference stub only. Routes come from the frozen aethel.exec/1 port of the sealed ACV-2.8 selector through the aethel.scp-shadow/1 software-model round trip. No 4D-SCP, RTL, FPGA or board ran. 4D-SCP stays STUB_ONLY, CPU is the only live customer execution substrate, timing_ms is null, power needs real board, acquisition gate LOCKED (0 of 5).";

/** Immutable static descriptor of the 4D-SCP engine reference. */
export const SCP_ENGINE_REFERENCE = deepCloneAndFreeze({
  contract_version: SCP_ENGINE_STUB_VERSION,
  ...SCP_ENGINE_BOUNDARY,
  historical_baseline: SCP_HISTORICAL_BASELINE,
  verified_reference: SCP_VERIFIED_REFERENCE,
  lineage: [
    "ACV-2.7-SCP SEALED_RESIDUAL_NOT_MET (7fd9f779…, historical baseline)",
    "ACV-2.8 SEALED_MET (902f03ad…, verified reference)",
    EXEC_CONTRACT_VERSION + " (POST /api/v1/exec/advise)",
    SCP_SHADOW_CONTRACT_VERSION + " (software-model shadow)",
    SCP_ENGINE_STUB_VERSION + " (engine-reference stub)",
  ],
  value_proposition: SCP_ENGINE_VALUE_PROPOSITION,
  promotion_criteria: SCP_PROMOTION_CRITERIA,
  notice: SCP_ENGINE_NOTICE,
} as const);

export type ScpEngineReference = typeof SCP_ENGINE_REFERENCE & {
  readonly substrates: readonly ExecSubstrateEntry[];
  readonly hardware_status: typeof EXEC_HARDWARE_STATUS;
  readonly reference_sha256: string;
};

/** Returns the canonical descriptor with the honest substrate table and a deterministic reference_sha256. Same bytes on every call; every call returns an independent, recursively frozen deep copy. */
export function getScpEngineReference(): ScpEngineReference {
  const unsigned = { ...SCP_ENGINE_REFERENCE, substrates: substrateTable(), hardware_status: { ...EXEC_HARDWARE_STATUS } };
  return deepCloneAndFreeze({ ...unsigned, reference_sha256: sha256Hex(canonicalJson(unsigned)) });
}

export type ScpEngineEvaluationInput = { readonly request_id: string; readonly events_per_frame: readonly number[] };

export type ScpEngineEvaluation = typeof SCP_ENGINE_BOUNDARY & {
  readonly contract_version: typeof SCP_ENGINE_STUB_VERSION;
  readonly request_id: string;
  readonly reference_sha256: string;
  readonly historical_baseline: typeof SCP_HISTORICAL_BASELINE;
  readonly verified_reference: typeof SCP_VERIFIED_REFERENCE;
  readonly bit_exact: true;
  readonly bit_mismatches: 0;
  readonly shadow: ScpShadowResponse;
  readonly substrates: readonly ExecSubstrateEntry[];
  readonly hardware_status: typeof EXEC_HARDWARE_STATUS;
  readonly notice: string;
  readonly stub_response_sha256: string;
};

/** Structured, deeply frozen rejection (flat, like aethel.exec/1 errors). Never thrown; carries every mandatory boundary field. */
export type ScpEngineRejection = typeof SCP_ENGINE_BOUNDARY & {
  readonly ok: false;
  readonly status: 400 | 500;
  readonly contract_version: typeof SCP_ENGINE_STUB_VERSION;
  readonly code: "INVALID_SUBMISSION" | "ROUNDTRIP_MISMATCH" | "BOUNDARY_MISMATCH";
  readonly error: string;
  readonly problems: readonly string[];
};

export type ScpEngineOutcome = { readonly ok: true; readonly body: ScpEngineEvaluation } | ScpEngineRejection;

function reject(code: ScpEngineRejection["code"], status: 400 | 500, problems: readonly string[]): ScpEngineRejection {
  const list = problems.length > 0 ? problems.slice() : ["submission rejected"];
  return deepCloneAndFreeze({ ok: false, status, contract_version: SCP_ENGINE_STUB_VERSION, ...SCP_ENGINE_BOUNDARY, code, error: list[0], problems: list } as ScpEngineRejection);
}

/** True when a shadow body carries every mandatory boundary field unchanged. */
function shadowHoldsBoundary(b: ScpShadowResponse): boolean {
  return b.advisory === true && b.executed === false && b.executed_on === "software-model" && b.substrate === "4d-scp" && b.availability === "STUB_ONLY" &&
    b.timing_ms === null && b.power === "needs real board" && b.acquisition_gate === "LOCKED (0 of 5)" && b.customer_execution_substrate === "cpu" &&
    b.bit_exact === true && b.bit_mismatches === 0 && b.evidence.seal_sha256 === SCP_VERIFIED_REFERENCE.seal_sha256;
}

/**
 * Evaluates a trace against the engine reference by delegating to aethel.scp-shadow/1. Same input gives byte-identical output.
 * Accepts unknown input and never throws: null, undefined, primitives, arrays, missing or extra fields and malformed traces return a
 * deeply frozen INVALID_SUBMISSION. Every return value is a deep clone, recursively frozen.
 */
export function evaluateScpEngineReference(input: unknown): ScpEngineOutcome {
  const shadow = runScpShadowAdvisory(input);
  if (!shadow.ok) return reject(shadow.code, shadow.status, shadow.problems);
  if (!shadowHoldsBoundary(shadow.body)) return reject("BOUNDARY_MISMATCH", 500, ["shadow response did not carry the mandatory boundary fields"]);
  const ref = getScpEngineReference();
  const unsigned = {
    contract_version: SCP_ENGINE_STUB_VERSION,
    request_id: shadow.body.request_id,
    ...SCP_ENGINE_BOUNDARY,
    reference_sha256: ref.reference_sha256,
    historical_baseline: SCP_HISTORICAL_BASELINE,
    verified_reference: SCP_VERIFIED_REFERENCE,
    bit_exact: true as const,
    bit_mismatches: 0 as const,
    shadow: shadow.body,
    substrates: ref.substrates,
    hardware_status: ref.hardware_status,
    notice: SCP_ENGINE_NOTICE,
  };
  return deepCloneAndFreeze({ ok: true as const, body: { ...unsigned, stub_response_sha256: sha256Hex(canonicalJson(unsigned)) } });
}
