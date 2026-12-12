/**
 * aethel.exec/1 — adviseEngineSelection: validate, select, attach the honest substrate table and the sealed provenance,
 * and return a canonical, hashed response. Deterministic: no clock, randomness, environment, storage or network.
 * The tenant is supplied by the caller (the route derives it from the bearer key) and is echoed, never taken from the body.
 */
import { canonicalJson, sha256Hex } from "../aethel-v1/sha256";
import { EXEC_CONTRACT_VERSION, EXEC_LIMITS, validateExecRequest, type ExecAdviseRequest } from "./exec-contract";
import { ACV28_EVIDENCE, EXEC_HARDWARE_STATUS } from "./evidence-ref";
import { EXEC_MECHANISMS, SELECTOR_ROUTES, selectFrames, type SelectorCode } from "./frame-selector";
import { substrateTable, type ExecSubstrateEntry } from "./substrate-view";

export const EXEC_SELECTOR_ID = "aethel-exec-frame-selector@1" as const;

export type ExecFrameAdvice = { readonly index: number; readonly events: number; readonly code: SelectorCode; readonly route: string; readonly label: string };

export type ExecAdviseResponse = {
  readonly contract_version: typeof EXEC_CONTRACT_VERSION;
  readonly request_id: string;
  readonly tenant: string;
  readonly advisory: true;
  readonly executed: false;
  readonly executed_on: "software-model";
  readonly delivered_output: null;
  readonly selector: { readonly id: typeof EXEC_SELECTOR_ID; readonly ported_from: string; readonly mechanisms: typeof EXEC_MECHANISMS };
  readonly engine_pair: { readonly id: string; readonly k1: string; readonly n4: string };
  readonly frames: readonly ExecFrameAdvice[];
  readonly summary: { readonly frames: number; readonly by_code: Readonly<Record<"0" | "1" | "2" | "3", number>> };
  readonly substrates: readonly ExecSubstrateEntry[];
  readonly hardware_status: typeof EXEC_HARDWARE_STATUS;
  readonly claims: { readonly timings_reported: false; readonly power_measured: false; readonly board_run: false; readonly physical_chip: false; readonly performance_measured_by_this_call: false };
  readonly evidence: typeof ACV28_EVIDENCE;
  readonly limits: typeof EXEC_LIMITS;
  readonly notice: string;
  readonly request_sha256: string;
  readonly response_sha256: string;
};

export type ExecOutcome =
  | { readonly ok: true; readonly status: 200; readonly body: ExecAdviseResponse }
  | { readonly ok: false; readonly status: 400; readonly body: { readonly contract_version: typeof EXEC_CONTRACT_VERSION; readonly code: "INVALID_SUBMISSION"; readonly error: string; readonly problems: readonly string[] } };

export const EXEC_NOTICE =
  "Advisory only. The frame routes come from a TypeScript port of the sealed ACV-2.8 selector model; no engine, RTL or substrate ran for this call and no timing is reported. CPU is the only substrate that executes customer workloads. 4D-SCP STUB: power needs real board; acquisition gate LOCKED (0 of 5).";

export function adviseEngineSelection(tenant: string, body: unknown): ExecOutcome {
  const problems = validateExecRequest(body);
  if (problems.length > 0) {
    return { ok: false, status: 400, body: { contract_version: EXEC_CONTRACT_VERSION, code: "INVALID_SUBMISSION", error: problems[0], problems } };
  }
  const req = body as ExecAdviseRequest;
  const events = req.events_per_frame.slice();
  const codes = selectFrames(events);
  const byCode: Record<"0" | "1" | "2" | "3", number> = { 0: 0, 1: 0, 2: 0, 3: 0 };
  const frames = codes.map((code, index) => {
    byCode[String(code) as "0" | "1" | "2" | "3"] += 1;
    return { index, events: events[index], code, route: SELECTOR_ROUTES[code].route, label: SELECTOR_ROUTES[code].label };
  });
  const requestSha = sha256Hex(canonicalJson({ contract_version: req.contract_version, request_id: req.request_id, events_per_frame: events }));
  const unsigned = {
    contract_version: EXEC_CONTRACT_VERSION,
    request_id: req.request_id,
    tenant,
    advisory: true as const,
    executed: false as const,
    executed_on: "software-model" as const,
    delivered_output: null,
    selector: { id: EXEC_SELECTOR_ID, ported_from: "scripts/acv-2-8-predictive-drive.ts selectorModel (sealed ACV-2.8)", mechanisms: EXEC_MECHANISMS },
    engine_pair: { id: ACV28_EVIDENCE.engine, k1: "scp4d_ede_coh", n4: "scp4d_fsd_n_coh" },
    frames,
    summary: { frames: frames.length, by_code: byCode },
    substrates: substrateTable(),
    hardware_status: EXEC_HARDWARE_STATUS,
    claims: { timings_reported: false as const, power_measured: false as const, board_run: false as const, physical_chip: false as const, performance_measured_by_this_call: false as const },
    evidence: ACV28_EVIDENCE,
    limits: EXEC_LIMITS,
    notice: EXEC_NOTICE,
    request_sha256: requestSha,
  };
  const response: ExecAdviseResponse = { ...unsigned, response_sha256: sha256Hex(canonicalJson(unsigned)) };
  return { ok: true, status: 200, body: response };
}
