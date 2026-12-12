/**
 * aethel.scp-shadow/1 — 4D-SCP software-model shadow wiring (first controlled wiring step; docs/scp4d-shadow-wiring-contract.md).
 *
 * What this is: a pure, deterministic advisory that (a) asks the frozen aethel.exec/1 advisory for the sealed ACV-2.8 frame routes
 * and its canonical request/response hashes, and (b) runs a bit-exact software-model round trip of the routed frames against a
 * direct CPU reference. Nothing executes on 4D-SCP, RTL, an FPGA or any board. 4d-scp stays STUB_ONLY; CPU is the only substrate
 * that executes customer workloads; power needs real board; the acquisition gate stays LOCKED (0 of 5).
 *
 * Isolation: imports only the read-only aethel.exec/1 surface and the isomorphic aethel-v1 SHA-256 helper. No Level 4, no src/scp,
 * no RTL, no sealed reports, no environment, clock, randomness, storage or network. Runs in the browser and in Node.
 */
import { canonicalJson, sha256Hex } from "../aethel-v1/sha256";
import {
  ACV28_EVIDENCE,
  EXEC_CONTRACT_VERSION,
  EXEC_HARDWARE_STATUS,
  EXEC_LIMITS,
  EXEC_SELECTOR_ID,
  SELECTOR_ROUTES,
  adviseEngineSelection,
  type ExecFrameAdvice,
  type ExecSubstrateEntry,
  type SelectorCode,
} from "../aethel-exec";

export const SCP_SHADOW_CONTRACT_VERSION = "aethel.scp-shadow/1" as const;
/** The fixed advisory tenant label passed to aethel.exec/1. request_sha256 does not depend on it; response_sha256 does. */
export const SCP_SHADOW_TENANT = "shadow-preview" as const;
/** Slots per frame in the software-model round trip (the sealed element count D = 256, EXEC_LIMITS.maxEvents). */
export const SCP_SHADOW_SLOTS = EXEC_LIMITS.maxEvents;
export const SCP_SHADOW_ACQUISITION_GATE = "LOCKED (0 of 5)" as const;
export const SCP_SHADOW_POWER = "needs real board" as const;

export const SCP_SHADOW_NOTICE =
  "Software-model shadow only. Frame routes come from the frozen aethel.exec/1 port of the sealed ACV-2.8 selector; the round trip compares a software model of each routed path with a direct CPU reference. No 4D-SCP, RTL, FPGA or board ran. 4D-SCP stays STUB_ONLY, CPU is the only live customer execution substrate, timing_ms is null, power needs real board, acquisition gate LOCKED (0 of 5).";

/**
 * Pure, deterministic recursive clone-and-freeze. Arrays and plain objects are cloned (key order preserved) and every nested object and
 * array is frozen, so a returned value never aliases mutable state owned by this module or by aethel.exec/1. Primitives pass through.
 */
export function deepCloneAndFreeze<T>(value: T): T {
  const seen = new WeakMap<object, unknown>();
  const walk = (v: unknown): unknown => {
    if (v === null || typeof v !== "object") return v;
    const hit = seen.get(v);
    if (hit !== undefined) return hit;
    if (Array.isArray(v)) {
      const out: unknown[] = [];
      seen.set(v, out);
      for (const item of v as readonly unknown[]) out.push(walk(item));
      return Object.freeze(out);
    }
    const out: Record<string, unknown> = {};
    seen.set(v, out);
    for (const [k, item] of Object.entries(v as Record<string, unknown>)) out[k] = walk(item);
    return Object.freeze(out);
  };
  return walk(value) as T;
}

/** Boundary fields carried, verbatim, by every shadow response and every shadow rejection. */
const SCP_SHADOW_BOUNDARY = deepCloneAndFreeze({
  advisory: true,
  executed: false,
  executed_on: "software-model",
  substrate: "4d-scp",
  availability: "STUB_ONLY",
  timing_ms: null,
  power: SCP_SHADOW_POWER,
  acquisition_gate: SCP_SHADOW_ACQUISITION_GATE,
  customer_execution_substrate: "cpu",
} as const);

export type ScpShadowPresetId = "alternating" | "bursty" | "sparse-steady" | "phase-shift";

/** Illustrative deterministic preset traces (24 frames, the sealed frames-per-instance). They are not sealed seeds and carry no measurement. */
export const SCP_SHADOW_PRESETS: Readonly<Record<ScpShadowPresetId, { readonly label: string; readonly description: string; readonly events_per_frame: readonly number[] }>> = {
  alternating: {
    label: "Alternating",
    description: "Sparse and dense frames alternate (period 2).",
    events_per_frame: [3, 40, 2, 44, 3, 38, 2, 42, 4, 40, 3, 46, 2, 40, 3, 41, 2, 39, 3, 45, 2, 40, 3, 43],
  },
  bursty: {
    label: "Bursty",
    description: "Mostly sparse frames with a dense burst every sixth frame.",
    events_per_frame: [2, 3, 1, 2, 3, 96, 2, 1, 3, 2, 2, 120, 3, 2, 1, 2, 3, 88, 1, 2, 3, 2, 1, 104],
  },
  "sparse-steady": {
    label: "Sparse steady",
    description: "Every frame stays sparse (at most kReplay events).",
    events_per_frame: [2, 3, 1, 2, 4, 2, 3, 1, 2, 3, 2, 1, 3, 2, 4, 2, 1, 3, 2, 2, 3, 1, 2, 3],
  },
  "phase-shift": {
    label: "Phase shift",
    description: "Period-2 pattern for twelve frames, then a period-3 pattern.",
    events_per_frame: [3, 36, 2, 40, 3, 38, 2, 42, 3, 37, 2, 39, 3, 3, 48, 2, 3, 44, 3, 2, 46, 3, 2, 50],
  },
};
export const SCP_SHADOW_PRESET_IDS: readonly ScpShadowPresetId[] = ["alternating", "bursty", "sparse-steady", "phase-shift"];

export type ScpShadowRequest = { readonly request_id: string; readonly events_per_frame: readonly number[] };

export type ScpShadowResponse = {
  readonly contract_version: typeof SCP_SHADOW_CONTRACT_VERSION;
  readonly request_id: string;
  readonly advisory: true;
  readonly executed: false;
  readonly executed_on: "software-model";
  readonly substrate: "4d-scp";
  readonly availability: "STUB_ONLY";
  readonly timing_ms: null;
  readonly power: typeof SCP_SHADOW_POWER;
  readonly acquisition_gate: typeof SCP_SHADOW_ACQUISITION_GATE;
  readonly customer_execution_substrate: "cpu";
  readonly exec_contract_version: typeof EXEC_CONTRACT_VERSION;
  readonly exec_tenant: typeof SCP_SHADOW_TENANT;
  readonly selector: typeof EXEC_SELECTOR_ID;
  readonly request_sha256: string;
  readonly response_sha256: string;
  readonly frames: readonly ExecFrameAdvice[];
  readonly summary: { readonly frames: number; readonly by_code: Readonly<Record<"0" | "1" | "2" | "3", number>> };
  readonly roundtrip: { readonly method: string; readonly slots_per_frame: number; readonly tokens_compared: number };
  readonly bit_exact: true;
  readonly bit_mismatches: 0;
  readonly roundtrip_sha256: string;
  readonly substrates: readonly ExecSubstrateEntry[];
  readonly hardware_status: typeof EXEC_HARDWARE_STATUS;
  readonly evidence: typeof ACV28_EVIDENCE;
  readonly notice: string;
  readonly shadow_sha256: string;
};

/** Structured, deeply frozen rejection. Never thrown; carries every mandatory boundary field. */
export type ScpShadowRejection = {
  readonly ok: false;
  readonly status: 400 | 500;
  readonly code: "INVALID_SUBMISSION" | "ROUNDTRIP_MISMATCH";
  readonly error: string;
  readonly problems: readonly string[];
  readonly contract_version: typeof SCP_SHADOW_CONTRACT_VERSION;
  readonly advisory: true;
  readonly executed: false;
  readonly executed_on: "software-model";
  readonly substrate: "4d-scp";
  readonly availability: "STUB_ONLY";
  readonly timing_ms: null;
  readonly power: typeof SCP_SHADOW_POWER;
  readonly acquisition_gate: typeof SCP_SHADOW_ACQUISITION_GATE;
  readonly customer_execution_substrate: "cpu";
};

export type ScpShadowOutcome = { readonly ok: true; readonly body: ScpShadowResponse } | ScpShadowRejection;

function shadowReject(code: ScpShadowRejection["code"], status: 400 | 500, problems: readonly string[]): ScpShadowRejection {
  const list = problems.length > 0 ? problems.slice() : ["submission rejected"];
  return deepCloneAndFreeze({ ok: false, status, code, error: list[0], problems: list, contract_version: SCP_SHADOW_CONTRACT_VERSION, ...SCP_SHADOW_BOUNDARY } as ScpShadowRejection);
}

type ShadowRead = { readonly ok: true; readonly request_id: unknown; readonly events: unknown } | { readonly ok: false; readonly problems: readonly string[] };

/** Reads an unknown input without throwing: plain object, only the two known fields, bounded array length. */
function readShadowInput(input: unknown): ShadowRead {
  try {
    if (typeof input !== "object" || input === null || Array.isArray(input)) return { ok: false, problems: ["input must be an object with request_id and events_per_frame"] };
    const proto: unknown = Object.getPrototypeOf(input);
    if (proto !== Object.prototype && proto !== null) return { ok: false, problems: ["input must be a plain object"] };
    const rec = input as Record<string, unknown>;
    const problems: string[] = [];
    for (const k of Object.keys(rec)) if (k !== "request_id" && k !== "events_per_frame") problems.push("unknown field: " + k);
    const ev = rec.events_per_frame;
    let events: unknown = ev;
    if (Array.isArray(ev)) {
      if (ev.length > EXEC_LIMITS.maxFrames) problems.push("events_per_frame must hold " + EXEC_LIMITS.minFrames + ".." + EXEC_LIMITS.maxFrames + " frames");
      else events = ev.slice();
    }
    if (problems.length > 0) return { ok: false, problems };
    return { ok: true, request_id: rec.request_id, events };
  } catch {
    return { ok: false, problems: ["input could not be read as a plain object"] };
  }
}

/** Deterministic slot of the j-th event of frame t: an odd stride over 256 slots, so the first e slots of a frame are distinct. */
function slotOf(t: number, j: number): number {
  return (j * 167 + t * 73) % SCP_SHADOW_SLOTS;
}
/** Deterministic 16-bit payload of a (frame, slot) pair; integer arithmetic only. */
function payloadOf(t: number, slot: number): number {
  return (Math.imul(t + 1, 0x9e3779b1) ^ Math.imul(slot + 1, 0x85ebca6b)) >>> 16;
}
function token(slot: number, value: number): number {
  return ((slot << 16) | value) >>> 0;
}

/** Direct CPU reference: the frame's events emitted in slot order. */
export function referenceFrame(t: number, events: number): number[] {
  const marked = new Uint8Array(SCP_SHADOW_SLOTS);
  for (let j = 0; j < events; j++) marked[slotOf(t, j)] = 1;
  const out: number[] = [];
  for (let s = 0; s < SCP_SHADOW_SLOTS; s++) if (marked[s]) out.push(token(s, payloadOf(t, s)));
  return out;
}

/** Software model of the N=4 full-scan path: four interleaved lanes scan every slot, then a slot-ordered merge. */
function n4ScanFrame(t: number, events: number): number[] {
  const marked = new Uint8Array(SCP_SHADOW_SLOTS);
  for (let j = 0; j < events; j++) marked[slotOf(t, j)] = 1;
  const lanes: number[][] = [[], [], [], []];
  for (let lane = 0; lane < 4; lane++) for (let s = lane; s < SCP_SHADOW_SLOTS; s += 4) if (marked[s]) lanes[lane].push(s);
  const heads = [0, 0, 0, 0];
  const out: number[] = [];
  for (;;) {
    let pick = -1;
    for (let lane = 0; lane < 4; lane++) if (heads[lane] < lanes[lane].length && (pick < 0 || lanes[lane][heads[lane]] < lanes[pick][heads[pick]])) pick = lane;
    if (pick < 0) break;
    const s = lanes[pick][heads[pick]++];
    out.push(token(s, payloadOf(t, s)));
  }
  return out;
}

/** Software model of the K1 event-driven path: events in arrival order, insertion-ordered by slot. */
function k1EventFrame(t: number, events: number): number[] {
  const slots: number[] = [];
  for (let j = 0; j < events; j++) {
    const s = slotOf(t, j);
    let i = slots.length;
    while (i > 0 && slots[i - 1] > s) i--;
    slots.splice(i, 0, s);
  }
  return slots.map((s) => token(s, payloadOf(t, s)));
}

/** Routed software-model output for one frame: codes 0 and 3 take the N=4 scan model, codes 1 and 2 the K1 event model. */
export function routedFrame(t: number, events: number, code: SelectorCode): number[] {
  return code === 0 || code === 3 ? n4ScanFrame(t, events) : k1EventFrame(t, events);
}

/**
 * Runs the software-model shadow advisory. Same input gives byte-identical output on any JS runtime. Accepts unknown input and never
 * throws: null, undefined, primitives, arrays, missing or extra fields and malformed traces return a deeply frozen INVALID_SUBMISSION.
 * Every return value is a deep clone, recursively frozen.
 */
export function runScpShadowAdvisory(input: unknown): ScpShadowOutcome {
  const read = readShadowInput(input);
  if (!read.ok) return shadowReject("INVALID_SUBMISSION", 400, read.problems);
  const execBody = { contract_version: EXEC_CONTRACT_VERSION, request_id: read.request_id, events_per_frame: read.events };
  const advice = adviseEngineSelection(SCP_SHADOW_TENANT, execBody);
  if (!advice.ok) return shadowReject("INVALID_SUBMISSION", 400, advice.body.problems);
  const exec = advice.body;
  let compared = 0;
  let mismatches = 0;
  const routedTokens: number[][] = [];
  for (const f of exec.frames) {
    const got = routedFrame(f.index, f.events, f.code);
    const want = referenceFrame(f.index, f.events);
    const n = Math.max(got.length, want.length);
    for (let k = 0; k < n; k++) {
      compared++;
      if (got[k] !== want[k]) mismatches++;
    }
    routedTokens.push(got);
  }
  if (mismatches !== 0) return shadowReject("ROUNDTRIP_MISMATCH", 500, [mismatches + " of " + compared + " tokens differ from the CPU reference"]);
  const unsigned = {
    contract_version: SCP_SHADOW_CONTRACT_VERSION,
    request_id: exec.request_id,
    advisory: true as const,
    executed: false as const,
    executed_on: "software-model" as const,
    substrate: "4d-scp" as const,
    availability: "STUB_ONLY" as const,
    timing_ms: null,
    power: SCP_SHADOW_POWER,
    acquisition_gate: SCP_SHADOW_ACQUISITION_GATE,
    customer_execution_substrate: "cpu" as const,
    exec_contract_version: EXEC_CONTRACT_VERSION,
    exec_tenant: SCP_SHADOW_TENANT,
    selector: EXEC_SELECTOR_ID,
    request_sha256: exec.request_sha256,
    response_sha256: exec.response_sha256,
    frames: exec.frames,
    summary: exec.summary,
    roundtrip: {
      method: "software-model routed path (N=4 four-lane scan for codes 0 and 3, K1 event order for codes 1 and 2) compared token by token with a direct CPU reference",
      slots_per_frame: SCP_SHADOW_SLOTS,
      tokens_compared: compared,
    },
    bit_exact: true as const,
    bit_mismatches: 0 as const,
    roundtrip_sha256: sha256Hex(canonicalJson(routedTokens)),
    substrates: exec.substrates,
    hardware_status: exec.hardware_status,
    evidence: exec.evidence,
    notice: SCP_SHADOW_NOTICE,
  };
  return deepCloneAndFreeze({ ok: true as const, body: { ...unsigned, shadow_sha256: sha256Hex(canonicalJson(unsigned)) } });
}

/** Parses a comma-separated list of integers for the custom trace input. Returns problems instead of throwing. */
export function parseEventsInput(text: string): { readonly events: number[]; readonly problems: readonly string[] } {
  const parts = text.split(",").map((p) => p.trim()).filter((p) => p.length > 0);
  const problems: string[] = [];
  const events: number[] = [];
  parts.forEach((p, i) => {
    if (!/^\d+$/.test(p)) { problems.push("frame " + i + ": \"" + p + "\" is not a non-negative integer"); return; }
    events.push(Number(p));
  });
  if (problems.length === 0) {
    if (events.length < EXEC_LIMITS.minFrames || events.length > EXEC_LIMITS.maxFrames) problems.push("enter " + EXEC_LIMITS.minFrames + ".." + EXEC_LIMITS.maxFrames + " frames (got " + events.length + ")");
    const bad = events.findIndex((e) => e > EXEC_LIMITS.maxEvents);
    if (bad >= 0) problems.push("frame " + bad + ": " + events[bad] + " events is above " + EXEC_LIMITS.maxEvents);
  }
  return { events, problems };
}

export { SELECTOR_ROUTES };
