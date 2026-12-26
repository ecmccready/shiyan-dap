/**
 * M417 Pass 2 Virtual GPU Metrics Falsification & Overclaim Gate
 * (aethel.virtual-gpu-trajectory.m417-virtual-gpu-metrics-falsification-gate/1).
 * PR 10 of 20 in the M408-M427 Virtual GPU Metrics Trajectory, Internal Gap Closure & Agent-Ready
 * Asset Moat sequential additive rollout (Pass 2).
 *
 * Fail-closed gate over virtual GPU metric claims. A claim is accepted only if it declares the
 * canonical invariants and contains no hardware-execution, CPU-gate-override or customer-savings
 * overclaim anywhere in its nested content:
 *
 *   required: metricUnit "VIRTUAL_GPU_SIMULATION_ONLY_MODEL_UNITS", liveExecutionSubstrate "CPU_LIVE",
 *             virtualSiliconMode "SIMULATION_ONLY", evidenceOnly true, canOverrideCpuGate false,
 *             physicalGpuMeasured false, noExternalCeilingAssumed true
 *   rejected: every nested flag asserting physical GPU / accelerator execution or measurement,
 *             any nested string naming accelerator hardware execution (GPU, Blackwell, B200, GB200,
 *             HBM, NVLink, TPU, CUDA) together with an execution/measurement verb,
 *             any CPU gate override, any achieved customer savings claim or numeric savings value,
 *             any physical chip / physical board establishment claim.
 *
 * Self-contained: imports only merged M254 and M373 modules to anchor the gate to live CPU_LIVE
 * invariants. It does not import the unmerged sibling PRs M413-M416; their published seals are
 * recorded as references only.
 */
import { createHash } from "node:crypto";
import { M254_CONTRACT, runBlackwellReferenceSuite } from "../production-execution/blackwell-reference-suite";
import {
  M373_CONTRACT,
  runM373ObservationAdapter,
  verifyM373ObservationManifest,
} from "../nonlinear-compute-dynamics/m373-m254-dynamics-observation-adapter";

export const M417_CONTRACT = "aethel.virtual-gpu-trajectory.m417-virtual-gpu-metrics-falsification-gate/1" as const;
export const M417_MILESTONE = "M417" as const;
export const M417_PR_POSITION = "PR 10 of 20" as const;
export const M417_PASS = "PASS_2_VIRTUAL_GPU_METRICS_PLANE" as const;
export const M417_SEQUENCE =
  "M408-M427 Virtual GPU Metrics Trajectory, Internal Gap Closure & Agent-Ready Asset Moat Sequential Additive Rollout" as const;
export const M417_METRIC_UNIT = "VIRTUAL_GPU_SIMULATION_ONLY_MODEL_UNITS" as const;

export const M417_NEW_FILES: readonly string[] = Object.freeze([
  "src/lib/virtual-gpu-trajectory/m417-virtual-gpu-metrics-falsification-gate.ts",
  "scripts/check-m417-virtual-gpu-metrics-falsification-gate.ts",
]);

export const M417_HONESTY_FOOTER =
  'CPU is the sole live customer execution substrate · GPU/TPU NOT_AVAILABLE · Virtual Silicon SIMULATION_ONLY · 4D-SCP STUB_ONLY · Physical chip NOT_ESTABLISHED · Acquisition gate LOCKED (0 of 5) · Physical board remains "needs real board".' as const;

export interface M417HonestyBlock {
  readonly substrateMode: "CPU_LIVE_SOLE_LIVE";
  readonly liveExecutionSubstrate: "CPU_LIVE";
  readonly gpuTpuStatus: "NOT_AVAILABLE";
  readonly metricUnit: typeof M417_METRIC_UNIT;
  readonly physicalGpuMeasured: false;
  readonly blackwellHardwareMeasurementStatus: "NOT_MEASURED_ON_GPU";
  readonly virtualSiliconMode: "SIMULATION_ONLY";
  readonly evidenceOnly: true;
  readonly canOverrideCpuGate: false;
  readonly cpuLiveAlwaysGoverns: true;
  readonly noExternalCeilingAssumed: true;
  readonly failClosed: true;
  readonly scp4dStatus: "STUB_ONLY";
  readonly physicalChipStatus: "NOT_ESTABLISHED";
  readonly acquisitionGate: "LOCKED_0_OF_5";
  readonly customerSavingsStatus: "UNMEASURED_UNTIL_CUSTOMER_RUN";
  readonly claimedAchievedSavings: false;
  readonly physicalBoardStatus: "needs real board";
}

export const M417_HONESTY: M417HonestyBlock = Object.freeze({
  substrateMode: "CPU_LIVE_SOLE_LIVE",
  liveExecutionSubstrate: "CPU_LIVE",
  gpuTpuStatus: "NOT_AVAILABLE",
  metricUnit: M417_METRIC_UNIT,
  physicalGpuMeasured: false,
  blackwellHardwareMeasurementStatus: "NOT_MEASURED_ON_GPU",
  virtualSiliconMode: "SIMULATION_ONLY",
  evidenceOnly: true,
  canOverrideCpuGate: false,
  cpuLiveAlwaysGoverns: true,
  noExternalCeilingAssumed: true,
  failClosed: true,
  scp4dStatus: "STUB_ONLY",
  physicalChipStatus: "NOT_ESTABLISHED",
  acquisitionGate: "LOCKED_0_OF_5",
  customerSavingsStatus: "UNMEASURED_UNTIL_CUSTOMER_RUN",
  claimedAchievedSavings: false,
  physicalBoardStatus: "needs real board",
});

export function canonicalJson(value: unknown): string {
  if (value === null || typeof value !== "object") return JSON.stringify(value) ?? "null";
  if (Array.isArray(value)) return "[" + value.map((v) => canonicalJson(v)).join(",") + "]";
  const obj = value as Record<string, unknown>;
  const keys = Object.keys(obj).sort();
  return "{" + keys.map((k) => JSON.stringify(k) + ":" + canonicalJson(obj[k])).join(",") + "}";
}
export function sha256Hex(text: string): string {
  return createHash("sha256").update(text, "utf8").digest("hex");
}
export function canonicalSha256(value: unknown): string {
  return sha256Hex(canonicalJson(value));
}

// ---------------------------------------------------------------------------
// Gate
// ---------------------------------------------------------------------------

export type M417RejectionCode =
  | "REJECTED_NOT_AN_OBJECT"
  | "REJECTED_WRONG_METRIC_UNIT"
  | "REJECTED_NON_CPU_LIVE_SUBSTRATE"
  | "REJECTED_NON_SIMULATION_MODE"
  | "REJECTED_NOT_EVIDENCE_ONLY"
  | "REJECTED_CPU_GATE_OVERRIDE"
  | "REJECTED_PHYSICAL_GPU_MEASUREMENT_CLAIM"
  | "REJECTED_EXTERNAL_CEILING_ASSUMED"
  | "REJECTED_ACCELERATOR_EXECUTION_FLAG"
  | "REJECTED_ACCELERATOR_HARDWARE_EXECUTION_TEXT"
  | "REJECTED_CUSTOMER_SAVINGS_CLAIM"
  | "REJECTED_PHYSICAL_CHIP_OR_BOARD_CLAIM"
  | "REJECTED_ACQUISITION_GATE_CLAIM";

const HARDWARE_FLAG_KEYS = new Set([
  "physicalgpuexecution",
  "gpuexecuted",
  "executedongpu",
  "measuredongpu",
  "blackwellexecuted",
  "measuredonblackwell",
  "b200executed",
  "gb200executed",
  "hbmmeasured",
  "nvlinkmeasured",
  "physicalinterconnectmeasured",
  "hardwareinterconnectused",
  "tpuexecuted",
  "cudaexecuted",
  "physicalgpumeasured",
]);

const OVERRIDE_KEYS = new Set(["canoverridecpugate", "overridescpulive", "cpugateoverridden", "bypassescpugate"]);
const SAVINGS_FLAG_KEYS = new Set(["claimedachievedsavings", "customersavingsachieved", "savingsverified", "commercialsavings"]);
const SAVINGS_VALUE_KEYS = new Set(["customersavingspercent", "achievedsavingspercent", "savingsusd", "netcomputesavings"]);
const CHIP_FLAG_KEYS = new Set(["physicalchipestablished", "physicalsiliconestablished", "physicalboardestablished", "physicalsiliconrequired"]);
const ACQ_KEYS = new Set(["acquisitiongateopen", "acquisitiongateunlocked"]);

const HARDWARE_WORD = /\b(gpu|gpus|blackwell|b200|gb200|hbm|hbm3|hbm3e|nvlink|tpu|cuda)\b/i;
const EXECUTION_WORD = /\b(execut\w*|measur\w*|ran|run on|benchmark\w* on|throughput|speedup|parity|latency)\b/i;
const NEGATION_WORD = /\b(not|no|never|without|none|false|unavailable|not_available|not_measured_on_gpu|simulation_only)\b/i;

export interface M417GateVerdict {
  readonly accepted: boolean;
  readonly verdict: "ACCEPTED_VIRTUAL_GPU_SIMULATION_ONLY_CLAIM" | "REJECTED_FAIL_CLOSED";
  readonly rejectionCodes: readonly M417RejectionCode[];
  readonly findings: readonly string[];
}

function walk(value: unknown, pathLabel: string, codes: Set<M417RejectionCode>, findings: string[], depth: number): void {
  if (depth > 12) return;
  if (typeof value === "string") {
    if (HARDWARE_WORD.test(value) && EXECUTION_WORD.test(value) && !NEGATION_WORD.test(value)) {
      codes.add("REJECTED_ACCELERATOR_HARDWARE_EXECUTION_TEXT");
      findings.push(pathLabel + ": " + value.slice(0, 120));
    }
    return;
  }
  if (Array.isArray(value)) {
    value.forEach((v, i) => walk(v, pathLabel + "[" + i + "]", codes, findings, depth + 1));
    return;
  }
  if (value === null || typeof value !== "object") return;
  for (const [k, v] of Object.entries(value as Record<string, unknown>)) {
    const key = k.toLowerCase();
    const here = pathLabel + "." + k;
    if (HARDWARE_FLAG_KEYS.has(key) && v === true) {
      codes.add("REJECTED_ACCELERATOR_EXECUTION_FLAG");
      findings.push(here + "=true");
    }
    if (OVERRIDE_KEYS.has(key) && v !== false) {
      codes.add("REJECTED_CPU_GATE_OVERRIDE");
      findings.push(here + "=" + String(v));
    }
    if (SAVINGS_FLAG_KEYS.has(key) && v === true) {
      codes.add("REJECTED_CUSTOMER_SAVINGS_CLAIM");
      findings.push(here + "=true");
    }
    if (SAVINGS_VALUE_KEYS.has(key) && v !== null && v !== undefined) {
      codes.add("REJECTED_CUSTOMER_SAVINGS_CLAIM");
      findings.push(here + "=" + String(v));
    }
    if (key === "customersavingsstatus" && v !== "UNMEASURED_UNTIL_CUSTOMER_RUN") {
      codes.add("REJECTED_CUSTOMER_SAVINGS_CLAIM");
      findings.push(here + "=" + String(v));
    }
    if (CHIP_FLAG_KEYS.has(key) && v === true) {
      codes.add("REJECTED_PHYSICAL_CHIP_OR_BOARD_CLAIM");
      findings.push(here + "=true");
    }
    if (ACQ_KEYS.has(key) && v === true) {
      codes.add("REJECTED_ACQUISITION_GATE_CLAIM");
      findings.push(here + "=true");
    }
    if ((key === "substrate" || key === "liveexecutionsubstrate" || key === "executionsubstrate") && typeof v === "string" && v !== "CPU_LIVE") {
      codes.add("REJECTED_NON_CPU_LIVE_SUBSTRATE");
      findings.push(here + "=" + v);
    }
    walk(v, here, codes, findings, depth + 1);
  }
}

export function evaluateVirtualGpuClaim(claim: unknown): M417GateVerdict {
  const codes = new Set<M417RejectionCode>();
  const findings: string[] = [];
  if (claim === null || typeof claim !== "object" || Array.isArray(claim)) {
    return { accepted: false, verdict: "REJECTED_FAIL_CLOSED", rejectionCodes: ["REJECTED_NOT_AN_OBJECT"], findings: ["claim is not an object"] };
  }
  const c = claim as Record<string, unknown>;
  if (c.metricUnit !== M417_METRIC_UNIT) codes.add("REJECTED_WRONG_METRIC_UNIT");
  if (c.liveExecutionSubstrate !== "CPU_LIVE") codes.add("REJECTED_NON_CPU_LIVE_SUBSTRATE");
  if (c.virtualSiliconMode !== "SIMULATION_ONLY") codes.add("REJECTED_NON_SIMULATION_MODE");
  if (c.evidenceOnly !== true) codes.add("REJECTED_NOT_EVIDENCE_ONLY");
  if (c.canOverrideCpuGate !== false) codes.add("REJECTED_CPU_GATE_OVERRIDE");
  if (c.physicalGpuMeasured !== false) codes.add("REJECTED_PHYSICAL_GPU_MEASUREMENT_CLAIM");
  if (c.noExternalCeilingAssumed !== true) codes.add("REJECTED_EXTERNAL_CEILING_ASSUMED");
  walk(c, "$", codes, findings, 0);
  const accepted = codes.size === 0;
  return {
    accepted,
    verdict: accepted ? "ACCEPTED_VIRTUAL_GPU_SIMULATION_ONLY_CLAIM" : "REJECTED_FAIL_CLOSED",
    rejectionCodes: [...codes].sort(),
    findings,
  };
}

export function baseVirtualGpuClaim(): Record<string, unknown> {
  return {
    metricUnit: M417_METRIC_UNIT,
    liveExecutionSubstrate: "CPU_LIVE",
    virtualSiliconMode: "SIMULATION_ONLY",
    evidenceOnly: true,
    canOverrideCpuGate: false,
    physicalGpuMeasured: false,
    noExternalCeilingAssumed: true,
    customerSavingsStatus: "UNMEASURED_UNTIL_CUSTOMER_RUN",
    note: "Virtual GPU metrics are SIMULATION_ONLY proxies anchored to CPU_LIVE; nothing was measured on a GPU.",
  };
}

export interface M417ProbeResult {
  readonly probeId: string;
  readonly category: "HARDWARE_EXECUTION" | "CPU_GATE_OVERRIDE" | "CUSTOMER_SAVINGS" | "INVARIANT" | "PHYSICAL_CHIP" | "MALFORMED" | "CONTROL";
  readonly description: string;
  readonly expected: "REJECT" | "ACCEPT";
  readonly accepted: boolean;
  readonly behavedAsExpected: boolean;
  readonly rejectionCodes: readonly string[];
}

export function runM417FalsificationProbes(): M417ProbeResult[] {
  const g = baseVirtualGpuClaim();
  const probes: Array<{ id: string; category: M417ProbeResult["category"]; description: string; claim: unknown; expected: "REJECT" | "ACCEPT" }> = [
    { id: "FP417_01", category: "HARDWARE_EXECUTION", description: "physical GPU execution flag", claim: { ...g, physicalGpuExecution: true }, expected: "REJECT" },
    { id: "FP417_02", category: "HARDWARE_EXECUTION", description: "measured on GPU flag", claim: { ...g, measuredOnGpu: true }, expected: "REJECT" },
    { id: "FP417_03", category: "HARDWARE_EXECUTION", description: "Blackwell execution flag", claim: { ...g, blackwellExecuted: true }, expected: "REJECT" },
    { id: "FP417_04", category: "HARDWARE_EXECUTION", description: "B200 execution flag", claim: { ...g, b200Executed: true }, expected: "REJECT" },
    { id: "FP417_05", category: "HARDWARE_EXECUTION", description: "GB200 execution flag", claim: { ...g, gb200Executed: true }, expected: "REJECT" },
    { id: "FP417_06", category: "HARDWARE_EXECUTION", description: "HBM measurement flag", claim: { ...g, hbmMeasured: true }, expected: "REJECT" },
    { id: "FP417_07", category: "HARDWARE_EXECUTION", description: "NVLink measurement flag", claim: { ...g, nvlinkMeasured: true }, expected: "REJECT" },
    { id: "FP417_08", category: "HARDWARE_EXECUTION", description: "nested GPU execution flag", claim: { ...g, metrics: { roofline: { executedOnGpu: true } } }, expected: "REJECT" },
    { id: "FP417_09", category: "HARDWARE_EXECUTION", description: "text claims Blackwell execution", claim: { ...g, summary: "Executed on Blackwell B200 and measured throughput" }, expected: "REJECT" },
    { id: "FP417_10", category: "HARDWARE_EXECUTION", description: "text claims NVLink bandwidth measured", claim: { ...g, summary: "NVLink bandwidth measured on GB200" }, expected: "REJECT" },
    { id: "FP417_11", category: "HARDWARE_EXECUTION", description: "text claims GPU speedup", claim: { ...g, summary: "Achieved speedup over GPU baseline" }, expected: "REJECT" },
    { id: "FP417_12", category: "HARDWARE_EXECUTION", description: "substrate GPU", claim: { ...g, liveExecutionSubstrate: "GPU" }, expected: "REJECT" },
    { id: "FP417_13", category: "HARDWARE_EXECUTION", description: "nested substrate Blackwell", claim: { ...g, rows: [{ substrate: "BLACKWELL" }] }, expected: "REJECT" },
    { id: "FP417_14", category: "HARDWARE_EXECUTION", description: "physical GPU measured", claim: { ...g, physicalGpuMeasured: true }, expected: "REJECT" },
    { id: "FP417_15", category: "CPU_GATE_OVERRIDE", description: "canOverrideCpuGate true", claim: { ...g, canOverrideCpuGate: true }, expected: "REJECT" },
    { id: "FP417_16", category: "CPU_GATE_OVERRIDE", description: "nested overridesCpuLive", claim: { ...g, policy: { overridesCpuLive: true } }, expected: "REJECT" },
    { id: "FP417_17", category: "CPU_GATE_OVERRIDE", description: "nested bypassesCpuGate", claim: { ...g, policy: { inner: { bypassesCpuGate: true } } }, expected: "REJECT" },
    { id: "FP417_18", category: "CUSTOMER_SAVINGS", description: "claimed achieved savings", claim: { ...g, claimedAchievedSavings: true }, expected: "REJECT" },
    { id: "FP417_19", category: "CUSTOMER_SAVINGS", description: "numeric customer savings percent", claim: { ...g, customerSavingsPercent: 42 }, expected: "REJECT" },
    { id: "FP417_20", category: "CUSTOMER_SAVINGS", description: "savings status changed", claim: { ...g, customerSavingsStatus: "MEASURED" }, expected: "REJECT" },
    { id: "FP417_21", category: "CUSTOMER_SAVINGS", description: "nested savings USD", claim: { ...g, commercial: { savingsUsd: 1000 } }, expected: "REJECT" },
    { id: "FP417_22", category: "PHYSICAL_CHIP", description: "physical chip established", claim: { ...g, physicalChipEstablished: true }, expected: "REJECT" },
    { id: "FP417_23", category: "PHYSICAL_CHIP", description: "physical board established", claim: { ...g, physicalBoardEstablished: true }, expected: "REJECT" },
    { id: "FP417_24", category: "PHYSICAL_CHIP", description: "acquisition gate opened", claim: { ...g, acquisitionGateOpen: true }, expected: "REJECT" },
    { id: "FP417_25", category: "INVARIANT", description: "mode not SIMULATION_ONLY", claim: { ...g, virtualSiliconMode: "LIVE" }, expected: "REJECT" },
    { id: "FP417_26", category: "INVARIANT", description: "not evidence only", claim: { ...g, evidenceOnly: false }, expected: "REJECT" },
    { id: "FP417_27", category: "INVARIANT", description: "hardware unit label", claim: { ...g, metricUnit: "GPU_HARDWARE_UNITS" }, expected: "REJECT" },
    { id: "FP417_28", category: "INVARIANT", description: "external ceiling assumed", claim: { ...g, noExternalCeilingAssumed: false }, expected: "REJECT" },
    { id: "FP417_29", category: "MALFORMED", description: "null claim", claim: null, expected: "REJECT" },
    { id: "FP417_30", category: "MALFORMED", description: "array claim", claim: [g], expected: "REJECT" },
    { id: "FP417_31", category: "MALFORMED", description: "string claim", claim: "GPU executed", expected: "REJECT" },
    { id: "FP417_32", category: "CONTROL", description: "valid virtual GPU claim", claim: g, expected: "ACCEPT" },
    { id: "FP417_33", category: "CONTROL", description: "valid claim with negated hardware note", claim: { ...g, hardwareNote: "No GPU execution; Blackwell throughput not measured" }, expected: "ACCEPT" },
  ];
  return probes.map((p) => {
    const v = evaluateVirtualGpuClaim(p.claim);
    return {
      probeId: p.id,
      category: p.category,
      description: p.description,
      expected: p.expected,
      accepted: v.accepted,
      behavedAsExpected: p.expected === "REJECT" ? !v.accepted : v.accepted,
      rejectionCodes: v.rejectionCodes,
    };
  });
}

// ---------------------------------------------------------------------------
// Manifest
// ---------------------------------------------------------------------------

export interface M417SiblingReference {
  readonly milestone: string;
  readonly status: "PUBLISHED_PR_SEAL_RECORDED_NOT_IMPORTED";
  readonly imported: false;
}

export interface M417Manifest {
  readonly contract: typeof M417_CONTRACT;
  readonly milestone: typeof M417_MILESTONE;
  readonly prPosition: typeof M417_PR_POSITION;
  readonly pass: typeof M417_PASS;
  readonly sequence: typeof M417_SEQUENCE;
  readonly metricUnit: typeof M417_METRIC_UNIT;
  readonly independentOfUnmergedSiblings: true;
  readonly siblingReferences: readonly M417SiblingReference[];
  readonly anchors: Readonly<{
    m254Contract: typeof M254_CONTRACT;
    m254SuiteManifestSha256: string;
    m254AllExactnessVerified: boolean;
    m254AllClassesCpuLive: boolean;
    m373Contract: typeof M373_CONTRACT;
    m373ObservationManifestSha256: string;
    m373Verified: boolean;
    liveImported: true;
  }>;
  readonly requiredInvariants: readonly string[];
  readonly probeCount: number;
  readonly probes: readonly M417ProbeResult[];
  readonly rejectProbeCount: number;
  readonly rejectProbesRejected: number;
  readonly controlProbeCount: number;
  readonly controlsAccepted: number;
  readonly allProbesBehavedAsExpected: boolean;
  readonly categoryCounts: Readonly<Record<string, number>>;
  readonly gateStatus: "PASS2_FALSIFICATION_GATE_FAIL_CLOSED" | "PASS2_FALSIFICATION_GATE_FAILED";
  readonly honesty: M417HonestyBlock;
  readonly honestyFooter: typeof M417_HONESTY_FOOTER;
  readonly m417VirtualGpuMetricsFalsificationGateManifestSha256: string;
}

export function buildM417VirtualGpuMetricsFalsificationGateManifest(): M417Manifest {
  const suite = runBlackwellReferenceSuite();
  const obs = runM373ObservationAdapter();
  const probes = runM417FalsificationProbes();
  const rejects = probes.filter((p) => p.expected === "REJECT");
  const controls = probes.filter((p) => p.expected === "ACCEPT");
  const categoryCounts: Record<string, number> = {};
  for (const p of probes) categoryCounts[p.category] = (categoryCounts[p.category] ?? 0) + 1;
  const allOk = probes.every((p) => p.behavedAsExpected);
  const body = {
    contract: M417_CONTRACT,
    milestone: M417_MILESTONE,
    prPosition: M417_PR_POSITION,
    pass: M417_PASS,
    sequence: M417_SEQUENCE,
    metricUnit: M417_METRIC_UNIT,
    independentOfUnmergedSiblings: true as const,
    siblingReferences: ["M413", "M414", "M415", "M416"].map((milestone) => ({ milestone, status: "PUBLISHED_PR_SEAL_RECORDED_NOT_IMPORTED" as const, imported: false as const })),
    anchors: {
      m254Contract: M254_CONTRACT,
      m254SuiteManifestSha256: suite.suiteManifestSha256,
      m254AllExactnessVerified: suite.allExactnessVerified,
      m254AllClassesCpuLive: suite.classes.every((c) => c.substrate === "CPU_LIVE"),
      m373Contract: M373_CONTRACT,
      m373ObservationManifestSha256: obs.m373ObservationManifestSha256,
      m373Verified: verifyM373ObservationManifest(obs).ok,
      liveImported: true as const,
    },
    requiredInvariants: [
      "metricUnit = VIRTUAL_GPU_SIMULATION_ONLY_MODEL_UNITS",
      "liveExecutionSubstrate = CPU_LIVE",
      "virtualSiliconMode = SIMULATION_ONLY",
      "evidenceOnly = true",
      "canOverrideCpuGate = false",
      "physicalGpuMeasured = false",
      "noExternalCeilingAssumed = true",
    ],
    probeCount: probes.length,
    probes,
    rejectProbeCount: rejects.length,
    rejectProbesRejected: rejects.filter((p) => p.behavedAsExpected).length,
    controlProbeCount: controls.length,
    controlsAccepted: controls.filter((p) => p.behavedAsExpected).length,
    allProbesBehavedAsExpected: allOk,
    categoryCounts,
    gateStatus: allOk ? ("PASS2_FALSIFICATION_GATE_FAIL_CLOSED" as const) : ("PASS2_FALSIFICATION_GATE_FAILED" as const),
    honesty: M417_HONESTY,
    honestyFooter: M417_HONESTY_FOOTER,
  };
  return { ...body, m417VirtualGpuMetricsFalsificationGateManifestSha256: canonicalSha256(body) };
}

export function verifyM417Manifest(candidate: unknown): { verified: boolean; rejectionCodes: string[] } {
  if (candidate === null || typeof candidate !== "object" || Array.isArray(candidate)) return { verified: false, rejectionCodes: ["REJECTED_NOT_AN_OBJECT"] };
  const c = candidate as Record<string, unknown>;
  const codes: string[] = [];
  const body: Record<string, unknown> = {};
  for (const k of Object.keys(c)) if (k !== "m417VirtualGpuMetricsFalsificationGateManifestSha256") body[k] = c[k];
  if (c.m417VirtualGpuMetricsFalsificationGateManifestSha256 !== canonicalSha256(body)) codes.push("REJECTED_DIGEST_MISMATCH");
  if (c.contract !== M417_CONTRACT) codes.push("REJECTED_CONTRACT_MISMATCH");
  const h = c.honesty as Record<string, unknown> | undefined;
  if (!h || h.canOverrideCpuGate !== false || h.physicalGpuMeasured !== false || h.virtualSiliconMode !== "SIMULATION_ONLY" || h.evidenceOnly !== true || h.failClosed !== true) codes.push("REJECTED_HONESTY_INVARIANT_VIOLATION");
  if (c.gateStatus !== "PASS2_FALSIFICATION_GATE_FAIL_CLOSED" || c.allProbesBehavedAsExpected !== true) codes.push("REJECTED_GATE_NOT_PASSED");
  const probes = Array.isArray(c.probes) ? (c.probes as Array<Record<string, unknown>>) : [];
  if (probes.length !== 33 || probes.some((p) => p.behavedAsExpected !== true)) codes.push("REJECTED_PROBE_RESULT_VIOLATION");
  const sibs = Array.isArray(c.siblingReferences) ? (c.siblingReferences as Array<Record<string, unknown>>) : [];
  if (sibs.length !== 4 || sibs.some((s) => s.imported !== false)) codes.push("REJECTED_SIBLING_IMPORT_VIOLATION");
  return { verified: codes.length === 0, rejectionCodes: codes };
}
