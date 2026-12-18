/**
 * aethel.vs-scp-evidence/1 — Virtual Silicon + 4D-SCP evidence-only suture (docs/virtual-silicon-4d-scp-evidence-suture-design.md,
 * Gates 1–4). Pure, deterministic, read-only composition: it cites already-published Virtual Silicon evidence lines (the same
 * fixture-backed lines VirtualSiliconEvidenceEntry shows, sealed verdicts kept verbatim, including NOT MET) and calls the existing
 * runScpShadowAdvisory (aethel.scp-shadow/1) for one trace. It returns one deeply frozen bundle with a deterministic bundle_sha256,
 * or a deeply frozen rejection. It never throws and never returns a partial bundle.
 *
 * Meaning of "beside": the bundle is placed next to a verified CPU run for display only. It does not reference, modify, re-score or
 * gate that run, and a CPU run's verification never depends on the bundle.
 *
 * Isolation: imports only src/lib/aethel-scp-shadow and the isomorphic src/lib/aethel-v1/sha256 helpers. No node: imports, no storage,
 * no environment, clock, randomness, network or database. Runs in the browser and in Node.
 */
import { canonicalJson, sha256Hex } from "../aethel-v1/sha256";
import {
  SCP_SHADOW_CONTRACT_VERSION,
  SCP_SHADOW_PRESETS,
  SCP_SHADOW_PRESET_IDS,
  deepCloneAndFreeze,
  runScpShadowAdvisory,
  type ScpShadowPresetId,
} from "../aethel-scp-shadow";

export const VS_SCP_EVIDENCE_CONTRACT_VERSION = "aethel.vs-scp-evidence/1" as const;

/** The four mandatory labels (design Section 5), carried verbatim by every bundle, every rejection and the rendered card. */
export const VS_SCP_EVIDENCE_LABELS = deepCloneAndFreeze([
  "Virtual Silicon SIMULATION_ONLY",
  "4D-SCP STUB_ONLY",
  "energy: not measured — needs real board",
  "evidence-only — not live customer execution",
] as const);

export const VS_SCP_EVIDENCE_BESIDE_NOTE =
  "Added evidence only, shown beside the verified run on CPU. It is not part of execution, pricing, metering or any acceptance decision, and a CPU run's verification never depends on it.";

export const VS_SCP_EVIDENCE_SHADOW_NOTE =
  "A bit-exact software-model round trip shows only that the software model agrees with the CPU reference. It is not a hardware result, a timing result or an energy result; timing_ms stays null.";

export type VsScpEvidenceLine = {
  readonly id: string;
  readonly milestone: string;
  readonly verdict: "MET" | "NOT MET";
  /** Sealed verdict of the original milestone when this line is an amendment; null otherwise. */
  readonly original_verdict: "MET" | "NOT MET" | null;
  readonly source: string;
  readonly text: string;
};

const V11_WORKLOADS = [
  { id: "repeat-cycle", choice: "flat-closed-form", proxy: "2812.833333333334", bestFixed: "2811" },
  { id: "hot-cold", choice: "flat-closed-form", proxy: "2812.833333333334", bestFixed: "2811" },
  { id: "no-repeat", choice: "flat-closed-form", proxy: "2812.833333333334", bestFixed: "2811" },
  { id: "cross-run", choice: "flat-closed-form", proxy: "2812.833333333334", bestFixed: "2811" },
  { id: "repeat-cycle-b", choice: "flat-closed-form", proxy: "2813.319444444445", bestFixed: "2811" },
  { id: "no-repeat-b", choice: "flat-closed-form", proxy: "2813.319444444445", bestFixed: "2811" },
] as const;

const V11A_WORKLOADS = [
  { id: "repeat-cycle", choice: "flat-closed-form", proxy: "2811", bestFixed: "2811" },
  { id: "hot-cold", choice: "flat-closed-form", proxy: "2811", bestFixed: "2811" },
  { id: "no-repeat", choice: "flat-closed-form", proxy: "2811", bestFixed: "2811" },
  { id: "cross-run", choice: "flat-closed-form", proxy: "2811", bestFixed: "2811" },
  { id: "repeat-cycle-b", choice: "flat-closed-form", proxy: "2811", bestFixed: "2811" },
  { id: "no-repeat-b", choice: "flat-closed-form", proxy: "2811", bestFixed: "2811" },
] as const;

const workloadText = (rows: readonly { id: string; choice: string; proxy: string; bestFixed: string }[]): string =>
  rows.map((w) => `${w.id} ${w.choice} ${w.proxy} (best fixed ${w.bestFixed})`).join("; ");

/**
 * Virtual Silicon evidence lines, copied verbatim (text as rendered) from src/components/capability/VirtualSiliconEvidenceEntry.tsx,
 * whose numbers are copied from the sealed fixtures/capability/virtual-silicon-v1*.json records. Nothing is recomputed.
 */
export const VS_SCP_EVIDENCE_VS_LINES: readonly VsScpEvidenceLine[] = deepCloneAndFreeze([
  {
    id: "v1.0",
    milestone: "Virtual Silicon V1.0",
    verdict: "MET",
    original_verdict: null,
    source: "fixtures/capability/virtual-silicon-v1.0.json",
    text:
      "Additional evidence: Virtual Silicon V1.0 (software simulation, verdict MET)" +
      " Counted ops per verified outcome: flat 5211, V0.9 4835.763888888889, V1.0 4369.423611111112." +
      " Proxy per verified outcome (proxy, not market price): flat 5435, V0.9 6671.125, V1.0 6441.479166666667." +
      " No proxy saving against flat is claimed." +
      " Supporting evidence only. Power needs real board. No live customer billing is claimed.",
  },
  {
    id: "v1.1",
    milestone: "Virtual Silicon V1.1 autonomous strategy selection",
    verdict: "NOT MET",
    original_verdict: null,
    source: "fixtures/capability/virtual-silicon-v1.1.json",
    text:
      "Additional evidence, Virtual Silicon V1.1 autonomous strategy selection (software simulation, verdict NOT MET). Selected strategy and held-out proxy per verified outcome with every policy operation counted (proxy, not market price): " +
      workloadText(V11_WORKLOADS) +
      "." +
      " The cheapest verified path on every workload was flat + closed-form formulas; it did not use the hierarchy.",
  },
  {
    id: "v1.1a",
    milestone: "V1.1 amendment A offline policy",
    verdict: "MET",
    original_verdict: "NOT MET",
    source: "fixtures/capability/virtual-silicon-v1.1-amendment-a.json",
    text:
      "Additional evidence, V1.1 amendment A offline policy (verdict MET; the original sealed V1.1 result stays NOT MET). Frozen choice and held-out proxy per verified outcome, zero policy operations charged per workload (proxy, not market price): " +
      workloadText(V11A_WORKLOADS) +
      "." +
      " The decision cost is a one-time calibration, proxy numerator 4325979, amortized and not charged per workload.",
  },
  {
    id: "v1.2",
    milestone: "Virtual Silicon V1.2 probabilistic multiscale autonomy",
    verdict: "NOT MET",
    original_verdict: null,
    source: "fixtures/capability/virtual-silicon-v1.2.json",
    text:
      "Additional evidence, Virtual Silicon V1.2 probabilistic multiscale autonomy (software simulation, verdict NOT MET). Expected-cost choice per workload: repeat-cycle: L0-execute; repeat-spread: L0-execute; hot-cold: L0-execute; hot-cold-replay: L0-execute; no-repeat: L0-execute; cross-run: L0-execute." +
      " Aggregate proxy numerator with all learning and policy operations counted (proxy, not market price): adaptive 2124221, of which one-time learning 907871; best fixed arm flat-closed-form 1214352.",
  },
  {
    id: "v1.2a",
    milestone: "V1.2 amendment A offline frozen choice",
    verdict: "MET",
    original_verdict: "NOT MET",
    source: "fixtures/capability/virtual-silicon-v1.2-amendment-a.json",
    text:
      "Additional evidence, V1.2 amendment A offline frozen choice (verdict MET; the original sealed V1.2 result stays NOT MET). Frozen choice and held-out proxy numerator, zero policy operations charged per workload (proxy, not market price): repeat-cycle: L0-execute 202392 (best fixed 202392); repeat-spread: L0-execute 202392 (best fixed 202392); hot-cold: L0-execute 202392 (best fixed 202392); hot-cold-replay: L0-execute 202392 (best fixed 202392); no-repeat: L0-execute 202392 (best fixed 202392); cross-run: L0-execute 202392 (best fixed 202392)." +
      " Learning cost 909869, amortized, not part of the per-workload success condition.",
  },
  {
    id: "v1.3",
    milestone: "V1.3 hierarchy advantage test",
    verdict: "NOT MET",
    original_verdict: null,
    source: "fixtures/capability/virtual-silicon-v1.3.json",
    text:
      "Additional evidence, V1.3 hierarchy advantage test (verdict NOT MET): hard requirement (a) met on shared-clusters (shared-clusters: L1-reuse 355338 vs optimized L0 539712); condition (b) failed on recurring-superclusters. Proxy numerators, proxy, not market price.",
  },
  {
    id: "v1.3a",
    milestone: "V1.3 amendment A measured L1-vs-L2 separation",
    verdict: "MET",
    original_verdict: "NOT MET",
    source: "fixtures/capability/virtual-silicon-v1.3-amendment-a.json",
    text:
      "Additional evidence, V1.3 amendment A measured L1-vs-L2 separation (verdict MET; the original V1.3 result stays NOT MET): requirement (a) met on shared-clusters; condition (b) met on every family; recurring-superclusters confirmed (D_f 600, fresh-seed D_actual 600, tau 0). Constants measured in the original V1.3 run, fresh seeds; proxy, not market price.",
  },
  {
    id: "v1.4",
    milestone: "V1.4 scaled L1 advantage and genuine L2 test",
    verdict: "MET",
    original_verdict: null,
    source: "fixtures/capability/virtual-silicon-v1.4.json",
    text:
      "Additional evidence, V1.4 scaled L1 advantage and genuine L2 test (verdict MET): (a) shared-clusters-scaled: L1-reuse 1020740 vs optimized L0 2158848; (b) met on recurring-superclusters-long-runs, recurring-superclusters-interleaved (recurring-superclusters-long-runs: L2 696130 vs L1 705322 vs optimized L0 1079424; recurring-superclusters-interleaved: L2 550120 vs L1 565216 vs optimized L0 1079424); (c) met on every other family. Fresh seeds, frozen expected-cost choice; proxy numerators, proxy, not market price.",
  },
] as const);

export const VS_SCP_EVIDENCE_VS_LINE_IDS: readonly string[] = deepCloneAndFreeze(VS_SCP_EVIDENCE_VS_LINES.map((l) => l.id));

/** Default illustrative trace for the card: the "alternating" preset of aethel.scp-shadow/1 (not a sealed seed, no measurement). */
export const VS_SCP_EVIDENCE_DEFAULT_INPUT = deepCloneAndFreeze({
  request_id: "vs-scp-evidence-alternating",
  preset: "alternating",
} as const);

export type VsScpEvidenceShadow = {
  readonly contract_version: typeof SCP_SHADOW_CONTRACT_VERSION;
  readonly request_id: string;
  readonly trace: { readonly preset: ScpShadowPresetId | null; readonly frames: number };
  readonly advisory: true;
  readonly executed: false;
  readonly executed_on: "software-model";
  readonly substrate: "4d-scp";
  readonly availability: "STUB_ONLY";
  readonly timing_ms: null;
  readonly power: string;
  readonly acquisition_gate: string;
  readonly customer_execution_substrate: "cpu";
  readonly request_sha256: string;
  readonly response_sha256: string;
  readonly roundtrip_sha256: string;
  readonly shadow_sha256: string;
  readonly bit_exact: true;
  readonly bit_mismatches: 0;
  readonly frames: number;
  readonly by_code: Readonly<Record<"0" | "1" | "2" | "3", number>>;
  readonly route_codes: readonly { readonly index: number; readonly events: number; readonly code: number; readonly route: string }[];
};

export type VsScpEvidenceBundle = {
  readonly contract_version: typeof VS_SCP_EVIDENCE_CONTRACT_VERSION;
  readonly request_id: string;
  readonly labels: readonly string[];
  readonly evidence_only: true;
  readonly live_customer_execution: false;
  readonly beside: string;
  readonly virtual_silicon: {
    readonly status: "SIMULATION_ONLY";
    readonly cited_verbatim: true;
    readonly lines: readonly VsScpEvidenceLine[];
  };
  readonly scp_shadow: VsScpEvidenceShadow;
  readonly shadow_note: string;
  readonly bundle_sha256: string;
};

export type VsScpEvidenceRejection = {
  readonly ok: false;
  readonly status: 400;
  readonly code: "INVALID_SUBMISSION";
  readonly error: string;
  readonly problems: readonly string[];
  readonly contract_version: typeof VS_SCP_EVIDENCE_CONTRACT_VERSION;
  readonly labels: readonly string[];
  readonly evidence_only: true;
  readonly live_customer_execution: false;
};

export type VsScpEvidenceOutcome =
  | { readonly ok: true; readonly bundle: VsScpEvidenceBundle }
  | VsScpEvidenceRejection;

function reject(problems: readonly string[]): VsScpEvidenceRejection {
  const list = problems.length > 0 ? problems.slice() : ["submission rejected"];
  return deepCloneAndFreeze({
    ok: false as const,
    status: 400 as const,
    code: "INVALID_SUBMISSION" as const,
    error: list[0],
    problems: list,
    contract_version: VS_SCP_EVIDENCE_CONTRACT_VERSION,
    labels: VS_SCP_EVIDENCE_LABELS,
    evidence_only: true as const,
    live_customer_execution: false as const,
  });
}

const KNOWN_FIELDS = ["request_id", "preset", "events_per_frame", "virtual_silicon_lines"] as const;

type Parsed = {
  readonly request_id: string;
  readonly preset: ScpShadowPresetId | null;
  readonly events: readonly number[];
  readonly lineIds: readonly string[] | null;
};

function isPresetId(v: unknown): v is ScpShadowPresetId {
  return typeof v === "string" && (SCP_SHADOW_PRESET_IDS as readonly string[]).includes(v);
}

/** Reads an unknown input without throwing. */
function parseInput(input: unknown): { readonly ok: true; readonly value: Parsed } | { readonly ok: false; readonly problems: readonly string[] } {
  try {
    if (typeof input !== "object" || input === null || Array.isArray(input)) {
      return { ok: false, problems: ["input must be an object with request_id and a preset or events_per_frame"] };
    }
    const proto: unknown = Object.getPrototypeOf(input);
    if (proto !== Object.prototype && proto !== null) return { ok: false, problems: ["input must be a plain object"] };
    const rec = input as Record<string, unknown>;
    const problems: string[] = [];
    for (const k of Object.keys(rec)) if (!(KNOWN_FIELDS as readonly string[]).includes(k)) problems.push("unknown field: " + k);
    const requestId = rec.request_id;
    if (typeof requestId !== "string") problems.push("request_id must be a string");

    const hasPreset = Object.prototype.hasOwnProperty.call(rec, "preset") && rec.preset !== undefined;
    const hasEvents = Object.prototype.hasOwnProperty.call(rec, "events_per_frame") && rec.events_per_frame !== undefined;
    let preset: ScpShadowPresetId | null = null;
    let events: readonly number[] = [];
    if (hasPreset === hasEvents) {
      problems.push("provide exactly one of preset or events_per_frame");
    } else if (hasPreset) {
      if (isPresetId(rec.preset)) {
        preset = rec.preset;
        events = SCP_SHADOW_PRESETS[rec.preset].events_per_frame;
      } else {
        problems.push("preset must be one of " + SCP_SHADOW_PRESET_IDS.join(", "));
      }
    } else if (Array.isArray(rec.events_per_frame)) {
      events = (rec.events_per_frame as readonly unknown[]).slice(0, 1025) as readonly number[];
    } else {
      problems.push("events_per_frame must be an array");
    }

    let lineIds: readonly string[] | null = null;
    if (Object.prototype.hasOwnProperty.call(rec, "virtual_silicon_lines") && rec.virtual_silicon_lines !== undefined) {
      const raw = rec.virtual_silicon_lines;
      if (!Array.isArray(raw) || raw.length === 0) {
        problems.push("virtual_silicon_lines must be a non-empty array of line ids");
      } else {
        const ids: string[] = [];
        for (const id of raw as readonly unknown[]) {
          if (typeof id !== "string" || !VS_SCP_EVIDENCE_VS_LINE_IDS.includes(id)) problems.push("unknown virtual_silicon_lines id: " + String(id));
          else if (ids.includes(id)) problems.push("duplicate virtual_silicon_lines id: " + id);
          else ids.push(id);
        }
        lineIds = ids;
      }
    }
    if (problems.length > 0) return { ok: false, problems };
    return { ok: true, value: { request_id: requestId as string, preset, events, lineIds } };
  } catch {
    return { ok: false, problems: ["input could not be read as a plain object"] };
  }
}

/**
 * Composes the read-only aethel.vs-scp-evidence/1 bundle. Same input gives byte-identical output. Invalid input or a shadow
 * rejection returns a deeply frozen rejection carrying every mandatory label.
 */
export function composeVsScpEvidence(input: unknown): VsScpEvidenceOutcome {
  try {
    const parsed = parseInput(input);
    if (!parsed.ok) return reject(parsed.problems);
    const { request_id, preset, events, lineIds } = parsed.value;

    const shadow = runScpShadowAdvisory({ request_id, events_per_frame: events.slice() });
    if (!shadow.ok) return reject(["shadow advisory rejected the trace: " + shadow.code, ...shadow.problems]);
    const s = shadow.body;

    const lines = lineIds === null
      ? VS_SCP_EVIDENCE_VS_LINES
      : VS_SCP_EVIDENCE_VS_LINES.filter((l) => lineIds.includes(l.id));

    const unsigned = {
      contract_version: VS_SCP_EVIDENCE_CONTRACT_VERSION,
      request_id: s.request_id,
      labels: VS_SCP_EVIDENCE_LABELS,
      evidence_only: true as const,
      live_customer_execution: false as const,
      beside: VS_SCP_EVIDENCE_BESIDE_NOTE,
      virtual_silicon: {
        status: "SIMULATION_ONLY" as const,
        cited_verbatim: true as const,
        lines,
      },
      scp_shadow: {
        contract_version: SCP_SHADOW_CONTRACT_VERSION,
        request_id: s.request_id,
        trace: { preset, frames: s.frames.length },
        advisory: s.advisory,
        executed: s.executed,
        executed_on: s.executed_on,
        substrate: s.substrate,
        availability: s.availability,
        timing_ms: s.timing_ms,
        power: s.power,
        acquisition_gate: s.acquisition_gate,
        customer_execution_substrate: s.customer_execution_substrate,
        request_sha256: s.request_sha256,
        response_sha256: s.response_sha256,
        roundtrip_sha256: s.roundtrip_sha256,
        shadow_sha256: s.shadow_sha256,
        bit_exact: s.bit_exact,
        bit_mismatches: s.bit_mismatches,
        frames: s.summary.frames,
        by_code: s.summary.by_code,
        route_codes: s.frames.map((f) => ({ index: f.index, events: f.events, code: f.code, route: f.route })),
      },
      shadow_note: VS_SCP_EVIDENCE_SHADOW_NOTE,
    };
    const bundle_sha256 = sha256Hex(canonicalJson(unsigned));
    return deepCloneAndFreeze({ ok: true as const, bundle: { ...unsigned, bundle_sha256 } });
  } catch {
    return reject(["input could not be composed"]);
  }
}

/** Recomputes bundle_sha256 from the canonical JSON of the bundle without that field. */
export function recomputeVsScpEvidenceSha256(bundle: VsScpEvidenceBundle): string {
  const rest: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(bundle)) if (k !== "bundle_sha256") rest[k] = v;
  return sha256Hex(canonicalJson(rest));
}
