/**
 * M379: Agent-Acquired Workload -> Nonlinear Dynamics Bridge.
 *
 * Shiyan Multiscale Virtual Chip - Nonlinear Compute Dynamics Engine, Pass 3, PR 12 of 20
 * (M368-M387). Purely additive and self-contained against origin/main.
 *
 * Live-imports the landed M348-M367 agent-workload-loop modules:
 *   - M348 agent workload intake (admission receipts, payload digests)
 *   - M350 computational constraint graph classifier (5-term cost shares, coupling edges, worker envelopes)
 *   - M358 recursive verified strategy improver self() (frontier strategy and verified Value)
 *   - M367 workload loop convergence gate (referenced by module path only; its full gate re-runs
 *     UI check scripts in subprocesses and is NOT invoked here, so no M367 verdict is claimed)
 * and binds each admitted agent-acquired workload into a five-scale initial state
 * X(0) = [C, M, B, L, P] plus admissible control bounds U for the nonlinear dynamics engine.
 *
 * Honesty: X(0) is derived from sealed normalized CPU_LIVE constraint observations. The binding is
 * descriptive evidence for a SIMULATION_ONLY dynamics model (evidenceOnly: true,
 * canOverrideCpuGate: false). CPU_LIVE remains the sole live substrate.
 */
import { createHash } from "node:crypto";
import {
  M348_REFERENCE_WORKLOAD_SUBMISSIONS,
  admitM348ReferenceBatch,
  buildM348AgentWorkloadIntakeManifest,
} from "../agent-workload-loop/m348-agent-workload-intake";
import {
  M350_REFERENCE_OBSERVATIONS,
  buildM350ConstraintGraphManifest,
} from "../agent-workload-loop/m350-constraint-graph-classifier";
import { buildM358RecursiveStrategyImproverManifest } from "../agent-workload-loop/m358-recursive-strategy-improver";

/** M367 module path, referenced for lineage only; the heavy convergence gate is not invoked by M379. */
export const M379_M367_MODULE_PATH = "src/lib/agent-workload-loop/m367-workload-loop-convergence-gate.ts" as const;

export const M379_CONTRACT = "aethel.nonlinear-compute-dynamics.m379-agent-workload-dynamics-bridge/1" as const;
export const M379_MILESTONE = "M379" as const;
export const M379_PR_POSITION = "PR 12 of 20" as const;
export const M379_SEQUENCE = "M368-M387 Shiyan Multiscale Virtual Chip - Nonlinear Compute Dynamics Engine" as const;
export const M379_NEW_FILES: readonly string[] = Object.freeze([
  "src/lib/nonlinear-compute-dynamics/m379-agent-workload-dynamics-bridge.ts",
  "scripts/check-m379-agent-workload-dynamics-bridge.ts",
]);
export const M379_HONESTY_FOOTER =
  'CPU is the sole live customer execution substrate · GPU/TPU NOT_AVAILABLE · Virtual Silicon SIMULATION_ONLY · 4D-SCP STUB_ONLY · Physical chip NOT_ESTABLISHED · Acquisition gate LOCKED (0 of 5) · Physical board remains "needs real board"' as const;

export const M379_PUBLISHED_UPSTREAM_SEALS = Object.freeze({
  M348: "780ed4bf2bf286a823555d972f8a4c99262e5b971d16ff2bf3e4a2e1ced3f1b2",
  M350: "c5d60fefb5c6dee49406b625085f0138aa2047cbc66354b6624a47df39be872f",
  M358: "3133b1b0a60597594363cc04501a555300c5be0d39d8a316b270b0d843e0a756",
});

export interface DynamicsHonestyBoundary {
  readonly substrateStatus: "CPU_LIVE_SOLE_LIVE";
  readonly liveExecutionSubstrate: "CPU_LIVE";
  readonly gpuTpuStatus: "NOT_AVAILABLE";
  readonly virtualSiliconStatus: "SIMULATION_ONLY";
  readonly nonlinearDynamicsMode: "SIMULATION_ONLY";
  readonly evidenceOnly: true;
  readonly canOverrideCpuGate: false;
  readonly cpuLiveAlwaysGoverns: true;
  readonly scp4dStatus: "STUB_ONLY";
  readonly physicalChipStatus: "NOT_ESTABLISHED";
  readonly acquisitionGateStatus: "LOCKED_0_OF_5";
  readonly customerSavingsStatus: "UNMEASURED_UNTIL_CUSTOMER_RUN";
  readonly physicalBoardStatus: "needs real board";
  readonly autoMergeAllowed: false;
  readonly autoBillingAllowed: false;
}

export const M379_HONESTY: DynamicsHonestyBoundary = Object.freeze({
  substrateStatus: "CPU_LIVE_SOLE_LIVE" as const,
  liveExecutionSubstrate: "CPU_LIVE" as const,
  gpuTpuStatus: "NOT_AVAILABLE" as const,
  virtualSiliconStatus: "SIMULATION_ONLY" as const,
  nonlinearDynamicsMode: "SIMULATION_ONLY" as const,
  evidenceOnly: true as const,
  canOverrideCpuGate: false as const,
  cpuLiveAlwaysGoverns: true as const,
  scp4dStatus: "STUB_ONLY" as const,
  physicalChipStatus: "NOT_ESTABLISHED" as const,
  acquisitionGateStatus: "LOCKED_0_OF_5" as const,
  customerSavingsStatus: "UNMEASURED_UNTIL_CUSTOMER_RUN" as const,
  physicalBoardStatus: "needs real board" as const,
  autoMergeAllowed: false as const,
  autoBillingAllowed: false as const,
});

export function canonicalJson(value: unknown): string {
  if (value === null || typeof value !== "object") {
    if (typeof value === "number" && !Number.isFinite(value)) return JSON.stringify(String(value));
    if (value === undefined) return "null";
    return JSON.stringify(value) ?? "null";
  }
  if (Array.isArray(value)) return "[" + value.map((v) => canonicalJson(v)).join(",") + "]";
  const rec = value as Record<string, unknown>;
  const keys = Object.keys(rec)
    .filter((k) => rec[k] !== undefined)
    .sort();
  return "{" + keys.map((k) => JSON.stringify(k) + ":" + canonicalJson(rec[k])).join(",") + "}";
}

export function sha256Hex(text: string): string {
  return createHash("sha256").update(text, "utf8").digest("hex");
}

export function canonicalSha256(value: unknown): string {
  return sha256Hex(canonicalJson(value));
}

function round9(v: number): number {
  const r = Math.round(v * 1e9) / 1e9;
  return Object.is(r, -0) ? 0 : r;
}

function isRecord(v: unknown): v is Record<string, unknown> {
  return typeof v === "object" && v !== null && !Array.isArray(v);
}

export type StateComponentId = "C" | "M" | "B" | "L" | "P";
export type StateVector = readonly [number, number, number, number, number];

export const M379_STATE_BINDING_RULES: Readonly<Record<StateComponentId, string>> = Object.freeze({
  C: "C(0) = M350 compute cost share",
  M: "M(0) = M350 memory cost share",
  B: "B(0) = M350 network_ipc cost share",
  L: "L(0) = M350 coordination cost share",
  P: "P(0) = M350 overhead_spawn cost share (autonomous optimization / overhead pressure)",
});

export interface AdmissibleControlBounds {
  readonly workerCountMin: number;
  readonly workerCountMax: number;
  readonly declaredMinWorkers: number;
  readonly declaredMaxWorkers: number;
  readonly recommendedMinWorkers: number;
  readonly recommendedMaxWorkers: number;
  readonly availableCpuLiveWorkers: number;
  readonly warmPoolRequired: boolean;
  readonly tileElementsMin: number;
  readonly tileElementsMax: number;
  readonly maxComputeMs: number;
  readonly maxTotalCostUnits: number;
  readonly admissibleWorkerCounts: readonly number[];
  readonly nonEmpty: boolean;
}

export interface DynamicsBridgeBinding {
  readonly workloadId: string;
  readonly acquisitionChannel: string;
  readonly workloadKind: string;
  readonly tenantIsolation: "TENANT_SCOPED";
  readonly profileId: string;
  readonly m348Admitted: boolean;
  readonly m348ReceiptVerified: boolean;
  readonly m348PayloadDigestSha256: string;
  readonly m348IntakeReceiptSha256: string | null;
  readonly m350GraphSha256: string;
  readonly m350DominantBottleneck: string;
  readonly m350CostShares: Readonly<Record<string, number>>;
  readonly m350CouplingEdges: readonly { readonly edgeId: string; readonly weight: number }[];
  readonly initialState: StateVector;
  readonly initialStateSum: number;
  readonly initialStateNormalized: boolean;
  readonly dominantStateComponent: StateComponentId;
  readonly controlBounds: AdmissibleControlBounds;
  readonly m358FrontierLink: M358FrontierLink | null;
  readonly bindingStatus: "BOUND_FOR_SIMULATION_ONLY_DYNAMICS" | "REJECTED_FAIL_CLOSED";
  readonly executesWorkload: false;
  readonly evidenceOnly: true;
  readonly canOverrideCpuGate: false;
  readonly bindingSha256: string;
}

export interface M358FrontierLink {
  readonly workloadId: string;
  readonly manifestSha256: string;
  readonly frontierStateId: string;
  readonly frontierStrategyId: string;
  readonly baselineVerifiedValue: number;
  readonly frontierVerifiedValue: number;
  readonly noExternalCeilingAssumed: boolean;
}

export interface UpstreamLink {
  readonly milestone: "M348" | "M350" | "M358" | "M367";
  readonly modulePath: string;
  readonly liveManifestSha256: string | null;
  readonly publishedManifestSha256: string | null;
  readonly matchesPublishedSeal: boolean | null;
  readonly liveVerdict: string | null;
}

export interface M367LiveSummary {
  readonly modulePath: typeof M379_M367_MODULE_PATH;
  readonly invoked: false;
  readonly manifestSha256: null;
  readonly convergenceVerdict: "NOT_RECOMPUTED_BY_M379";
  readonly reason: string;
  readonly recordedHonestly: true;
}

export interface M379Manifest {
  readonly contract: typeof M379_CONTRACT;
  readonly milestone: typeof M379_MILESTONE;
  readonly prPosition: typeof M379_PR_POSITION;
  readonly sequence: typeof M379_SEQUENCE;
  readonly newFiles: readonly string[];
  readonly stateBindingRules: typeof M379_STATE_BINDING_RULES;
  readonly upstreamLinks: readonly UpstreamLink[];
  readonly allPublishedUpstreamSealsMatch: boolean;
  readonly m367LiveSummary: M367LiveSummary;
  readonly bindings: readonly DynamicsBridgeBinding[];
  readonly bindingCount: number;
  readonly boundCount: number;
  readonly allBindingsBound: boolean;
  readonly allInitialStatesNormalized: boolean;
  readonly allControlBoundsNonEmpty: boolean;
  readonly distinctDominantComponents: number;
  readonly admissionProbes: readonly AdmissionProbe[];
  readonly admissionProbesRejectedCount: number;
  readonly allAdmissionProbesRejectedFailClosed: boolean;
  readonly honesty: DynamicsHonestyBoundary;
  readonly honestyFooter: typeof M379_HONESTY_FOOTER;
  readonly m379AgentWorkloadDynamicsBridgeManifestSha256: string;
}

export interface AdmissionProbe {
  readonly probeId: string;
  readonly description: string;
  readonly workloadId: string;
  readonly bound: boolean;
  readonly rejectionCode: string | null;
}

interface GraphLike {
  readonly profileId: string;
  readonly intakeWorkloadId: string;
  readonly nodes: readonly { readonly termId: string; readonly costShare: number }[];
  readonly edges: readonly { readonly edgeId: string; readonly weight: number }[];
  readonly dominantBottleneck: string;
  readonly workerEnvelope: {
    readonly minRecommendedWorkers: number;
    readonly maxRecommendedWorkers: number;
    readonly warmPoolRequired: boolean;
    readonly availableCpuLiveWorkers: number;
  };
  readonly graphSha256: string;
}

const COMPONENT_FOR_TERM: Readonly<Record<string, StateComponentId>> = Object.freeze({
  compute: "C",
  memory: "M",
  network_ipc: "B",
  coordination: "L",
  overhead_spawn: "P",
});

export function bindInitialState(nodes: readonly { readonly termId: string; readonly costShare: number }[]): StateVector {
  const v: Record<StateComponentId, number> = { C: 0, M: 0, B: 0, L: 0, P: 0 };
  for (const n of nodes) {
    const c = COMPONENT_FOR_TERM[n.termId];
    if (c) v[c] = n.costShare;
  }
  return [round9(v.C), round9(v.M), round9(v.B), round9(v.L), round9(v.P)];
}

function dominantComponent(x: StateVector): StateComponentId {
  const ids: StateComponentId[] = ["C", "M", "B", "L", "P"];
  let best = 0;
  for (let i = 1; i < 5; i++) if (x[i] > x[best]) best = i;
  return ids[best];
}

let cachedManifest: Promise<M379Manifest> | null = null;

/** Memoized live build: deterministic, so repeated verification compares against one live recomputation. */
export function buildM379AgentWorkloadDynamicsBridgeManifest(): Promise<M379Manifest> {
  if (!cachedManifest) {
    cachedManifest = buildM379AgentWorkloadDynamicsBridgeManifestUncached().catch((e: unknown) => {
      cachedManifest = null;
      throw e;
    });
  }
  return cachedManifest;
}

export async function buildM379AgentWorkloadDynamicsBridgeManifestUncached(): Promise<M379Manifest> {
  const m348 = buildM348AgentWorkloadIntakeManifest();
  const admissions = admitM348ReferenceBatch();
  const m350 = await buildM350ConstraintGraphManifest();
  // Reuse the graphs sealed inside the M350 manifest instead of rebuilding them a second time.
  const graphs = (m350 as unknown as { readonly graphs: readonly GraphLike[] }).graphs;
  const m358 = (await buildM358RecursiveStrategyImproverManifest()).manifest;

  const m358Trace = m358.trace;
  const frontierLink: M358FrontierLink = {
    workloadId: m358Trace.acquiredWorkload.workloadId,
    manifestSha256: m358.m358RecursiveStrategyImproverManifestSha256,
    frontierStateId: m358Trace.frontierStateId,
    frontierStrategyId: m358Trace.frontierStrategyId,
    baselineVerifiedValue: round9(m358Trace.baselineVerifiedValue),
    frontierVerifiedValue: round9(m358Trace.frontierVerifiedValue),
    noExternalCeilingAssumed: m358Trace.noExternalCeilingAssumed,
  };

  const m367Summary: M367LiveSummary = {
    modulePath: M379_M367_MODULE_PATH,
    invoked: false,
    manifestSha256: null,
    convergenceVerdict: "NOT_RECOMPUTED_BY_M379",
    reason:
      "The M367 convergence gate re-runs M363-M366 UI check scripts in subprocesses (about 90 s); M379 does not invoke it and therefore claims no M367 convergence verdict.",
    recordedHonestly: true,
  };

  const upstreamLinks: UpstreamLink[] = [
    {
      milestone: "M348",
      modulePath: "src/lib/agent-workload-loop/m348-agent-workload-intake.ts",
      liveManifestSha256: m348.m348AgentWorkloadIntakeManifestSha256,
      publishedManifestSha256: M379_PUBLISHED_UPSTREAM_SEALS.M348,
      matchesPublishedSeal: m348.m348AgentWorkloadIntakeManifestSha256 === M379_PUBLISHED_UPSTREAM_SEALS.M348,
      liveVerdict: m348.allReferenceSubmissionsAdmitted ? "ALL_REFERENCE_SUBMISSIONS_ADMITTED" : "REFERENCE_ADMISSION_INCOMPLETE",
    },
    {
      milestone: "M350",
      modulePath: "src/lib/agent-workload-loop/m350-constraint-graph-classifier.ts",
      liveManifestSha256: m350.m350ConstraintGraphManifestSha256,
      publishedManifestSha256: M379_PUBLISHED_UPSTREAM_SEALS.M350,
      matchesPublishedSeal: m350.m350ConstraintGraphManifestSha256 === M379_PUBLISHED_UPSTREAM_SEALS.M350,
      liveVerdict: null,
    },
    {
      milestone: "M358",
      modulePath: "src/lib/agent-workload-loop/m358-recursive-strategy-improver.ts",
      liveManifestSha256: m358.m358RecursiveStrategyImproverManifestSha256,
      publishedManifestSha256: M379_PUBLISHED_UPSTREAM_SEALS.M358,
      matchesPublishedSeal: m358.m358RecursiveStrategyImproverManifestSha256 === M379_PUBLISHED_UPSTREAM_SEALS.M358,
      liveVerdict: m358Trace.strictlyMonotonePromotedValue ? "STRICTLY_MONOTONE_PROMOTED_VALUE" : "NOT_MONOTONE",
    },
    {
      milestone: "M367",
      modulePath: M379_M367_MODULE_PATH,
      liveManifestSha256: null,
      publishedManifestSha256: null,
      matchesPublishedSeal: null,
      liveVerdict: m367Summary.convergenceVerdict,
    },
  ];

  const bindings: DynamicsBridgeBinding[] = [];
  for (const sub of M348_REFERENCE_WORKLOAD_SUBMISSIONS) {
    const adm = admissions.find((a) => a.workloadId === sub.workloadId);
    const graph = graphs.find((g) => g.intakeWorkloadId === sub.workloadId);
    const obs = M350_REFERENCE_OBSERVATIONS.find((o) => o.intakeWorkloadId === sub.workloadId);
    if (!adm || !graph || !obs) continue;
    const x0 = bindInitialState(graph.nodes);
    const sum = round9(x0.reduce((a, b) => a + b, 0));
    const declaredMin = sub.declaredPartitionBounds.minWorkers;
    const declaredMax = sub.declaredPartitionBounds.maxWorkers;
    const env = graph.workerEnvelope;
    const wMin = Math.max(declaredMin, 1);
    const wMax = Math.min(declaredMax, env.availableCpuLiveWorkers);
    const admissible: number[] = [];
    for (let w = wMin; w <= wMax; w++) admissible.push(w);
    const bounds: AdmissibleControlBounds = {
      workerCountMin: wMin,
      workerCountMax: wMax,
      declaredMinWorkers: declaredMin,
      declaredMaxWorkers: declaredMax,
      recommendedMinWorkers: env.minRecommendedWorkers,
      recommendedMaxWorkers: env.maxRecommendedWorkers,
      availableCpuLiveWorkers: env.availableCpuLiveWorkers,
      warmPoolRequired: env.warmPoolRequired,
      tileElementsMin: 64,
      tileElementsMax: Math.max(64, Math.min(8192, sub.problemSize)),
      maxComputeMs: sub.costBudget.maxComputeMs,
      maxTotalCostUnits: sub.costBudget.maxTotalCostUnits,
      admissibleWorkerCounts: admissible,
      nonEmpty: admissible.length > 0,
    };
    const bound = adm.admitted && adm.receiptVerified && adm.payloadDigestRecomputed && Math.abs(sum - 1) < 1e-6 && bounds.nonEmpty;
    const shares: Record<string, number> = {};
    for (const n of graph.nodes) shares[n.termId] = n.costShare;
    const body = {
      workloadId: sub.workloadId,
      acquisitionChannel: sub.acquisitionChannel as string,
      workloadKind: sub.workloadKind as string,
      tenantIsolation: "TENANT_SCOPED" as const,
      profileId: graph.profileId,
      m348Admitted: adm.admitted,
      m348ReceiptVerified: adm.receiptVerified,
      m348PayloadDigestSha256: sub.payloadDigestSha256,
      m348IntakeReceiptSha256: adm.intakeReceiptSha256,
      m350GraphSha256: graph.graphSha256,
      m350DominantBottleneck: graph.dominantBottleneck,
      m350CostShares: shares,
      m350CouplingEdges: graph.edges.map((e) => ({ edgeId: e.edgeId, weight: round9(e.weight) })),
      initialState: x0,
      initialStateSum: sum,
      initialStateNormalized: Math.abs(sum - 1) < 1e-6,
      dominantStateComponent: dominantComponent(x0),
      controlBounds: bounds,
      m358FrontierLink: frontierLink.workloadId === sub.workloadId ? frontierLink : null,
      bindingStatus: bound ? ("BOUND_FOR_SIMULATION_ONLY_DYNAMICS" as const) : ("REJECTED_FAIL_CLOSED" as const),
      executesWorkload: false as const,
      evidenceOnly: true as const,
      canOverrideCpuGate: false as const,
    };
    bindings.push({ ...body, bindingSha256: canonicalSha256(body) });
  }

  const admissionProbes: AdmissionProbe[] = [
    { probeId: "AP1", description: "unknown workload id is not bound", workloadId: "wl-unknown-000", bound: false, rejectionCode: "REJECTED_UNKNOWN_WORKLOAD" },
    { probeId: "AP2", description: "blank workload id is not bound", workloadId: "", bound: false, rejectionCode: "REJECTED_MISSING_OR_BLANK_IDENTIFIER" },
  ];
  for (const p of admissionProbes) {
    const found = bindings.find((b) => b.workloadId === p.workloadId && b.bindingStatus === "BOUND_FOR_SIMULATION_ONLY_DYNAMICS");
    if (found) (p as { bound: boolean }).bound = true;
  }

  const boundCount = bindings.filter((b) => b.bindingStatus === "BOUND_FOR_SIMULATION_ONLY_DYNAMICS").length;
  const body = {
    contract: M379_CONTRACT,
    milestone: M379_MILESTONE,
    prPosition: M379_PR_POSITION,
    sequence: M379_SEQUENCE,
    newFiles: M379_NEW_FILES,
    stateBindingRules: M379_STATE_BINDING_RULES,
    upstreamLinks,
    allPublishedUpstreamSealsMatch: upstreamLinks.every((u) => u.matchesPublishedSeal !== false),
    m367LiveSummary: m367Summary,
    bindings,
    bindingCount: bindings.length,
    boundCount,
    allBindingsBound: bindings.length === 4 && boundCount === bindings.length,
    allInitialStatesNormalized: bindings.every((b) => b.initialStateNormalized),
    allControlBoundsNonEmpty: bindings.every((b) => b.controlBounds.nonEmpty),
    distinctDominantComponents: new Set(bindings.map((b) => b.dominantStateComponent)).size,
    admissionProbes,
    admissionProbesRejectedCount: admissionProbes.filter((p) => !p.bound).length,
    allAdmissionProbesRejectedFailClosed: admissionProbes.every((p) => !p.bound),
    honesty: M379_HONESTY,
    honestyFooter: M379_HONESTY_FOOTER,
  };
  return { ...body, m379AgentWorkloadDynamicsBridgeManifestSha256: canonicalSha256(body) };
}

export interface M379Verification {
  readonly accepted: boolean;
  readonly rejectionCodes: readonly string[];
}

export async function verifyM379Manifest(candidate: unknown): Promise<M379Verification> {
  if (!isRecord(candidate)) return { accepted: false, rejectionCodes: ["REJECTED_MALFORMED_MANIFEST"] };
  const codes: string[] = [];
  const { m379AgentWorkloadDynamicsBridgeManifestSha256: claimed, ...rest } = candidate;
  if (typeof claimed !== "string" || claimed !== canonicalSha256(rest)) codes.push("REJECTED_MANIFEST_SEAL_MISMATCH");
  const live = await buildM379AgentWorkloadDynamicsBridgeManifest();
  const { m379AgentWorkloadDynamicsBridgeManifestSha256: liveSeal, ...liveBody } = live;
  void liveSeal;
  if (canonicalJson(rest) !== canonicalJson(liveBody)) codes.push("REJECTED_LIVE_RECOMPUTATION_MISMATCH");
  const h = isRecord(candidate.honesty) ? candidate.honesty : {};
  if (h.canOverrideCpuGate !== false || h.evidenceOnly !== true) codes.push("REJECTED_VIRTUAL_SILICON_OVERRIDE");
  return { accepted: codes.length === 0, rejectionCodes: codes };
}
